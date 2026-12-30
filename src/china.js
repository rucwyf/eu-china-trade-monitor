// Count each reviewed measure once. A direct final vote supersedes a signature.
const cnCache=new WeakMap();
function chinaIndex(db){
 if(cnCache.has(db))return cnCache.get(db);
 const actions=[],ep=[];
 for(const row of [...db.bills.rows,...db.bills.archive||[]]){
  const data=db.bills.china?.[row[0]];
  if(!data)continue;
  const final=lawView.rolls(row).filter(v=>v.key&&!v.rule&&v.ballots&&/^(on (the )?passage\b|on motion to suspend the rules and pass\b|on (the )?joint resolution\b)/i.test(v.q));
  actions.push({row,...data,final});
 }
 for(const [ref,list] of Object.entries(db.epVotes?.items||{})){
  for(const v of list)if(v.cn&&v.main)ep.push({ref,v});
 }
 const idx={actions,ep,profiles:new Map()};cnCache.set(db,idx);return idx;
}
const signed=n=>n>0?'+'+n:String(n);
function assessment(x){
 const db=window.LAWBOOK;
 if(!db?.bills?.china)return null;
 if(x.last)x=congressBook(db.bills.congress).rows.find(m=>m.id===x.id)||x;
 const {actions,ep,profiles}=chinaIndex(db);
 if(profiles.has(x.id))return profiles.get(x.id);
 const evidence=[];
 function add(code,ref,title,row,v,pos,role,date){
  const [topic,why,exclude]=code.split('|');
  const vote=['赞成','反对',x.mep?'弃权':'出席未表态','未投票'][pos]||'';
  const score=exclude?0:pos===0?2:pos===1?-2:role==='主提案'?2:role==='联署'?1:0;
  evidence.push({ref,title,row,v,role,date,topic,why,vote,score,exclude});
 }
 if(x.mep){
  for(const {ref,v} of ep){
   const pos=v.who?.[x.id];if(Number.isInteger(pos))add(v.cn,ref,v.title,null,v,pos,'',v.date);
  }
 }else if(x.last){
  const us=db.usVotes,ch=x.role==='参议员'?'S':'H';
  const id=us?.members&&us.congress===db.bills.congress&&x.role!=='非投票代表'?voteIndex(x,us):-1;
  for(const {row,code,cosign,final} of actions){
   const role=row[6].some(a=>a[3]===x.id)?'主提案':Object.hasOwn(cosign,x.id)?'联署':'';
   const v=id<0?null:final.find(a=>a.key[0]===ch&&a.date>=x.since&&a.ballots.some(g=>g.includes(id)));
   if(!v&&!role)continue;
   const pos=v?v.ballots.findIndex(g=>g.includes(id)):-1;
   add(code,row[0],row[1],row,v,pos,role,v?.date||cosign[x.id]||row[5]);
  }
 }
 evidence.sort((a,b)=>!!a.exclude-!!b.exclude||b.date.localeCompare(a.date));
 const rated=evidence.filter(e=>e.score),score=rated.reduce((n,e)=>n+e.score,0);
 const yes=rated.filter(e=>e.vote==='赞成').length,no=rated.filter(e=>e.vote==='反对').length;
 const label=!x.mep&&!x.last?'职务不适用':!rated.length?'证据不足':rated.length<3?'少量样本':!yes&&!no?'仅提案或联署':score>0?'较多支持施压':score<0?'较多反对施压':'支持与反对并存';
 const result={evidence,score,yes,no,label,n:rated.length};
 profiles.set(x.id,result);return result;
}
function stanceCell(x){
 const a=assessment(x);
 if(!a)return '<small>等待立法数据</small>';
 return (a.n?'<b class="cnScore">'+signed(a.score)+' 分</b> · '+a.n+' 项':'')+'<small>'+a.label+'</small>';
}
function drawStance(root,x){
 const a=assessment(x);
 if(!a){root.innerHTML='<h3>对华立场</h3><p>当前立法数据不可用。</p>';return}
 const {evidence,score,n,yes,no,label}=a,idx=chinaIndex(window.LAWBOOK);
 const help='<details><summary>指标口径与局限</summary><p>对经核验的涉华限制、制裁或批评议案逐案计分。主提案 +2、未撤回联署 +1、最终票赞成 +2、反对 −2。同案只记一次，明确投票优先。程序票、弃权、未投票本身不计分。观察项仅供参考。</p>'+
  '<p>净分是样本内支持与反对的加权差，受议案数量和任期影响。少于 3 项不归纳倾向。反对一项措施不代表支持中国政府，不能将这些数字解读为个人动机、总体外交倾向或跨院排名。</p><p>'+
  (x.mep?'第十届欧洲议会选取 '+idx.ep.length+' 项涉华全案表决，包含不具约束力的决议，与在办法规范围不同。'+lawView.epCredit():
  '第 '+esc(window.LAWBOOK.bills.congress)+' 届美国国会共筛入 '+idx.actions.length+' 项，其中 '+idx.actions.filter(a=>!a.code.includes('|观察')).length+' 项政策方向已编码。新增标题命中先作观察，方向需复核。联署按国会编号匹配，未计撤回。')+'</p></details>';
 root.innerHTML='<h3>对华立场 · 涉华施压议案</h3>';
 if(!x.mep&&!x.last){root.insertAdjacentHTML('beforeend','<p>该职位不在所收录的议会提案与个人表决范围内，不按党派或国籍推断。</p>');return}
 root.insertAdjacentHTML('beforeend','<div class="cnSummary"><b>'+(n?signed(score)+' 分 · '+label:label)+'</b><small>计分 '+n+' 项　最终票赞成 '+yes+' / 反对 '+no+'　提案或联署计分 '+(n-yes-no)+' 项</small>'+
 (n?'<div class="cnBar"><i style="width:'+100*yes/n+'%"></i><i style="width:'+100*no/n+'%"></i><i style="width:'+100*(n-yes-no)/n+'%"></i></div>':'')+
 '<small>主提案 +2，联署 +1，赞成 +2，反对 −2。同案取一次。'+(!yes&&!no?'暂缺可计分的个人票。':'')+'</small></div>'+help);
 if(!evidence.length){root.insertAdjacentHTML('beforeend','<p>没有匹配记录，不能据此判定中立。</p>');return}
 const card=e=>'<article><span class="cnMark">'+(e.score?signed(e.score):'不计分')+'</span><b>'+esc(e.topic)+'</b>　'+esc([e.role,e.vote,e.exclude].filter(Boolean).join(' · '))+'<div>'+esc(e.why)+'</div>'+
  '<small>'+esc(e.date)+'　'+(e.row?'<button class="cnOpen" data-cn="'+evidence.indexOf(e)+'">'+esc(e.ref)+' ›</button>':link(catalog.urls.epProcedure+encodeURIComponent(e.ref),e.ref))+'　'+
  (e.v?link(lawView.voteURL(e.v),'核对表决')+'　':'')+(e.row?link(lawView.official(e.row),'核对原案'):'')+'</small></article>';
 const primary=evidence.filter(e=>e.score),rest=evidence.filter(e=>!e.score);
 root.insertAdjacentHTML('beforeend',primary.map(card).join('')+(rest.length?'<details><summary>未计分记录 · '+rest.length+'</summary>'+rest.map(card).join('')+'</details>':''));
 for(const b of root.querySelectorAll('[data-cn]'))b.onclick=()=>lawView.openRecord(evidence[+b.dataset.cn].row,false);
}
