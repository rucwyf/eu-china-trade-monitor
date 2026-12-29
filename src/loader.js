// Only parse data files, never insert them into the document as script.
const dataKeys={laws:'LAWBOOK',people:'PEOPLE',techdata:'TECH',holdings:'FILINGS',
 stockhistory:'STOCKHISTORY',trades:'TRADES',quotes:'CLOSES','impact-prices':'EVENT_PRICES'};
const requests=new Map();
let localFiles=null;
function loadData(name){
 if(requests.has(name))return requests.get(name);
 const task=(async()=>{
  const file=name+'.json';
  let data;
  if(localFiles){
   const item=localFiles.get(file);
   if(!item)throw Error(file);
   data=JSON.parse(await item.text());
  }else{
   const response=await fetch(file,{cache:'no-cache',mode:'same-origin',redirect:'error'});
   if(!response.ok)throw Error(file);
   data=await response.json();
  }
  if(!data||Array.isArray(data)||typeof data!=='object')throw Error(file);
  if(Object.hasOwn(dataKeys,name))window[dataKeys[name]]=data;
  return data;
 })().catch(error=>{requests.delete(name);throw error});
 requests.set(name,task);
 return task;
}
const boot=document.getElementById('boot');
const bootMessage=boot.querySelector('p');
const picker=document.getElementById('localFiles');
const offline=location.protocol==='file:';
async function launch(){
 bootMessage.textContent='正在读取关税和贸易数据…';
 try{
  const core=await Promise.all(['cases','us','flows','catalog'].map(loadData));
  document.body.classList.remove('loading');
  start(...core);
  boot.remove();
 }catch(error){
  console.error(error);
  document.body.classList.add('loading');
  bootMessage.textContent=offline?'请重新选择当前版本 site 目录下的全部 JSON 文件。':'数据暂时无法读取，请稍后重试。';
  document.getElementById('retryData').hidden=offline;
 }
}
if(offline){
 document.getElementById('localPicker').hidden=false;
 bootMessage.textContent='离线查看时，请一次选中 site 文件夹下的全部 JSON 文件。数据仅在本机读取。';
 picker.onchange=()=>{
  if(!picker.files.length)return;
  requests.clear();
  localFiles=new Map(Array.from(picker.files,f=>[f.name,f]));
  if(!['cases','us','flows','catalog',...Object.keys(dataKeys)].every(k=>localFiles.has(k+'.json'))){
   bootMessage.textContent='还有数据文件未选择。请一次选中 site 文件夹下的全部 12 个 JSON 文件。';
   picker.value='';
   return;
  }
  picker.value='';
  launch();
 };
}else{
 document.getElementById('retryData').onclick=launch;
 launch();
}