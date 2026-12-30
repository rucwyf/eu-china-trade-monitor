// Invert the same bill and roll snapshots used in 法规, including closed US bills.
const indexes=new WeakMap();
function recordIndex(db){
 if(indexes.has(db))return indexes.get(db);
 const proposals=new Map(),reports=new Map(),refs=new Map(),us=new Map();
 function add(map,key,value){
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(value);
 }
 for(const row of [...db.bills.rows,...db.bills.archive||[]]){
  us.set(row[0],row);
  for(const a of row[6])if(a[3])add(proposals,a[3],row);
 }
 for(const [id,keys] of Object.entries(db.usVotes?.links||{})){
  if(us.has(id))for(const key of keys)add(refs,key,us.get(id));
 }
 for(const row of db.eu.rows){
  for(const name of new Set(row[6].map(a=>fullKey(a[0]))))add(reports,name,row);
 }
 const idx={proposals,reports,refs};indexes.set(db,idx);return idx;
}
function personalRolls(x,db,idx){
 const result=[];
 if(x.mep){
  for(const r of db.eu.rows)for(const v of db.epVotes?.items?.[r[0]]||[]){
   const pos=v.who?.[x.id];
   if(Number.isInteger(pos))result.push({v,pos,rows:[r]});
  }
 }else if(db.usVotes?.members&&db.usVotes.congress===db.bills.congress){
  const id=voteIndex(x,db.usVotes),ch=x.role==='参议员'?'S':'H';
  if(id<0)return [];
  for(const [key,roll] of Object.entries(db.usVotes.rolls)){
   if(key[0]!==ch||!roll.ballots||roll.date<x.since||!idx.refs.has(key))continue;
   const pos=roll.ballots.findIndex(a=>a.includes(id));
   if(pos>=0)result.push({v:{...roll,key,number:+key.slice(6)},pos,rows:idx.refs.get(key)});
  }
 }
 return result.sort((a,b)=>b.v.date.localeCompare(a.v.date)||(b.v.number||+b.v.id)-(a.v.number||+a.v.id));
}
async function showRecords(root,x){
 const head='<h3>提案与表决</h3>';
 if(x.role==='州长'||(x.office&&!x.mep)){
  const text=x.role==='州长'?'州长可以签署或否决州法案。本站收录联邦国会提案与表决，未收录州议会记录。':
   x.role==='欧委会'?'欧委会以机构名义提出立法建议。本站未把集体提案归到单个委员名下。':
   x.role==='成员国'?'国家领导人参与本国决策，理事会的国家票不能直接推定为个人投票。本站未收录各国议会记录。':'本站收录欧洲议会立法记录，该职务没有欧洲议会议员的个人表决记录。';
  root.innerHTML=head+'<p>'+text+'</p><small>仅按当前职务列示，不追溯此前任职。 '+link(x.url,'任职资料')+'</small>';return;
 }
 try{
  await loadBallots();
  const db=window.LAWBOOK,idx=recordIndex(db),euro=!!x.mep,delegate=x.role==='非投票代表';
  if(!euro)x=congressBook(db.bills.congress).rows.find(m=>m.id===x.id)||x;
  const bills=[...(euro?idx.reports.get(fullKey(x.name)):idx.proposals.get(x.id))||[]].sort((a,b)=>(b[5]||b[4]).localeCompare(a[5]||a[4]));
  const votes=delegate?[]:personalRolls(x,db,idx);
  const scope=euro?'欧洲议会在跟踪程序中的报告员职责，不等同于提出法案。个人票仅列已核对的全会点名表决。 '+lawView.epCredit():
   '第 '+esc(db.bills.congress)+' 届美国国会法案与联合决议（含已结案），按主提案人统计，不含共同提案。'+(delegate?'非投票代表无众院全院最终表决权。':'仅列本站收录、能匹配到本人的同院点名记录，含程序动议。');
  const missing=euro?Object.values(db.epVotes?.items||{}).flat().filter(v=>!v.who).length:
   Object.entries(db.usVotes?.rolls||{}).filter(([key,v])=>key[0]===(x.role==='参议员'?'S':'H')&&!v.ballots&&v.date>=x.since).length;
  const gap=missing&&!delegate?'另有 '+missing+' 次表决缺少个人明细，未计入。':'';
  const labels=['赞成','反对',euro?'弃权':'出席未表态','未投票'];
  const btn=(key,name,count)=>'<button data-rec="'+key+'">'+name+' <b>'+count+'</b></button>';
  root.innerHTML=head+'<div class="recTabs">'+btn('bill',euro?'担任报告员':'主提案',bills.length)+(delegate?'':btn('vote','个人表决',votes.length))+'</div><div class="recSearch"><input type="search" placeholder="搜索编号、标题、日期或议题" aria-label="筛选立法记录"><select aria-label="筛选个人票型"><option value="">全部票型</option>'+labels.map((s,i)=>'<option value="'+i+'">'+s+' '+votes.filter(a=>a.pos===i).length+'</option>').join('')+'</select></div><div class="recRows"></div><small>'+scope+gap+' 数据快照 '+esc(db.checkedBJ||'')+'</small>';
  const box=root.querySelector('.recRows'),search=root.querySelector('input'),select=root.querySelector('select');
  let voting=!bills.length&&!!votes.length,start=0;
  const size=5;
  function render(){
   for(const b of root.querySelectorAll('[data-rec]'))b.setAttribute('aria-pressed',String((b.dataset.rec==='vote')===voting));
   select.hidden=!voting;
   const q=normal(search.value);
   const active=(voting?votes:bills).filter(a=>{
    if(voting&&select.value!==''&&+select.value!==a.pos)return false;
    if(!q)return true;
    const data=voting?[a.v.q,a.v.date,a.v.rule,lawView.voteTitle(a.v),...a.rows.flatMap(r=>r.slice(0,2))]:a.slice(0,6);
    return normal(data.join(' ')).includes(q);
   });
   const rows=[];
   function open(r){
    const i=rows.push(r)-1;
    return '<button class="recOpen" data-law="'+i+'"><b>'+esc(r[0])+'</b>　'+esc(r[1])+' ›</button>';
   }
   const ballot=a=>'<span class="position pos'+a.pos+'">'+labels[a.pos]+'</span>';
   function card(a){
    if(voting){
     const v=a.v;
     return '<article>'+ballot(a)+' '+link(lawView.voteURL(v),v.date+' · '+lawView.voteTitle(v))+'<small>　'+esc(lawView.outcome(v))+'</small>'+
      '<small class="question">'+esc([v.rule,v.q].filter(Boolean).join(' · '))+'</small>'+a.rows.map(open).join('')+'</article>';
    }
    const own=votes.filter(v=>v.rows.includes(a)),n=lawView.rolls(a).length;
    return '<article><small>'+esc(a[5]?'提出 '+a[5]:'更新 '+a[4])+'　·　'+esc(a[3])+'　·　'+link(lawView.official(a),'原文')+'</small>'+open(a)+
     (n?'<small>关联表决 '+n+' 次</small>':'')+own.map(v=>'<div>'+ballot(v)+' '+link(lawView.voteURL(v.v),v.v.date+' · '+lawView.voteTitle(v.v))+'</div>').join('')+'</article>';
   }
   box.innerHTML=active.slice(start,start+size).map(card).join('')+pager(start,active.length,size)||
    '<p>'+(q||select.value&&voting?'没有符合筛选条件的记录。':voting?'本期未匹配到个人记录，不能据此认定缺席或未投票。':'本期未匹配到相关提案。')+'</p>';
   for(const b of box.querySelectorAll('[data-law]'))b.onclick=()=>lawView.openRecord(rows[+b.dataset.law],euro);
  bindPageJump(box,n=>{start=(n-1)*size;render();root.scrollIntoView({block:'start'})});
   for(const b of box.querySelectorAll('[data-step]'))b.onclick=()=>{start+=+b.dataset.step*size;render();root.scrollIntoView({block:'start'})};
  }
  for(const b of root.querySelectorAll('[data-rec]'))b.onclick=()=>{voting=b.dataset.rec==='vote';start=0;search.value=select.value='';render()};
  search.oninput=select.onchange=()=>{start=0;render()};render();
 }catch(err){console.error(err);root.innerHTML=head+'<p>立法记录读取失败，请刷新重试。</p>'}
}
