let localFiles=null;
async function readData(name){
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
  return data;
}
const picker=document.getElementById('localFiles');
const offline=location.protocol==='file:';
function dataFailure(){
  bootMessage.textContent=offline?'请重新选择当前版本 site 目录下的全部 JSON 文件。':'数据暂时无法读取，请稍后重试。';
  document.getElementById('retryData').hidden=offline;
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
if(!offline&&!document.getElementById('profile')){
 const download=document.createElement('button');
 download.id='saveSnapshot';
 download.type='button';
 download.textContent='下载单文件版';
 download.title='包含所有公开数据，可离线打开或上传到其他网站';
 download.setAttribute('aria-live','polite');
 document.querySelector('#markets .dirTitle').after(download);
 download.onclick=async()=>{
  download.disabled=true;
  download.textContent='正在下载…';
  try{
   const response=await fetch('portable/index.html',{cache:'no-cache',mode:'same-origin',redirect:'error'});
   if(!response.ok)throw Error(response.status);
   const blob=await response.blob();
   if(!(await blob.slice(0,1024*1024).text()).includes('id="snapshot-data"'))throw Error('Incomplete snapshot');
   const item=document.createElement('a');
   item.download='index.html';
   item.href=URL.createObjectURL(blob);
   item.click();
   setTimeout(()=>URL.revokeObjectURL(item.href),60000);
   download.textContent='已请求保存';
  }catch{download.textContent='下载失败，请重试'}
  finally{
   setTimeout(()=>{download.disabled=false;download.textContent='下载单文件版'},2200);
  }
 };
}
