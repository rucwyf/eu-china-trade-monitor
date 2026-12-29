// Only parse data files, never insert them into the document as script.
const dataKeys={laws:'LAWBOOK',people:'PEOPLE',techdata:'TECH',holdings:'FILINGS',
 stockhistory:'STOCKHISTORY',trades:'TRADES',quotes:'CLOSES','impact-prices':'EVENT_PRICES'};
const requests=new Map();
function loadData(name){
 if(requests.has(name))return requests.get(name);
 const task=(async()=>{
  const data=await readData(name);
  if(!data||Array.isArray(data)||typeof data!=='object')throw Error(name+'.json');
  if(Object.hasOwn(dataKeys,name))window[dataKeys[name]]=data;
  return data;
 })().catch(error=>{requests.delete(name);throw error});
 requests.set(name,task);
 return task;
}
const boot=document.getElementById('boot');
const bootMessage=boot.querySelector('p');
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
  dataFailure();
 }
}
/*reader.js*/
