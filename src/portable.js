// Read only this file. Restore each JSON snapshot when its section is first used.
const embedded=JSON.parse(document.getElementById('snapshot-data').textContent);
document.getElementById('snapshot-data').remove();
function restorePrices([steps,remainder]){
 if(steps.length!==remainder.length)throw Error('Incomplete price series');
 let cents=0;
 return steps.map((x,i)=>{cents+=x;return cents*100+remainder[i]});
}
async function readData(name){
 const raw=atob(embedded[name]);
 const buffer=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)buffer[i]=raw.charCodeAt(i);
 const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
 const data=await new Response(stream).json();
 if(name==='impact-prices'){
  data.index=restorePrices(data.index);
  for(const parts of Object.values(data.stocks)){
   for(const part of parts)part[1]=restorePrices(part[1]);
  }
 }
 delete embedded[name];
 return data;
}
function dataFailure(){
 bootMessage.textContent='单文件版读取失败，请确认文件完整，并使用新版 Chrome、Edge、Safari 或 Firefox 打开。';
}
launch();