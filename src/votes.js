const datasets=()=>window.LAWBOOK;
const epCredit=()=>link('https://howtheyvote.eu/','HowTheyVote.eu')+'（欧洲议会表决子集，沿用 '+link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')+'）';
const castNames=['赞成','反对','出席未表态','未投票'];
const caucus=p=>({majority:'多数党',minority:'少数党'}[p]||party(p));
const historyCache=new WeakMap();
function rolls(r){
 if(historyCache.has(r))return historyCache.get(r);
 const db=datasets(),us=db.usVotes||{},id=r[0];
 const votes=[...(db.epVotes?.items?.[id]||[]),...(db.committee?.items?.[id]||[])];
 for(const key of us.links?.[id]||[]){
  const v=us.rolls[key];
  votes.push({...v,key,number:Number(key.slice(6))});
 }
 votes.sort((a,b)=>b.date.localeCompare(a.date)||Number(!!b.key)-Number(!!a.key)||Number(b.number||b.id)-Number(a.number||a.id));
 historyCache.set(r,votes);return votes;
}
const nonRoll=r=>datasets().usVotes?.voice?.[r[0]]||[];
function voteURL(v){
 if(v.committee)return 'https://rules.house.gov'+v.committee;
 if(v.id)return 'https://howtheyvote.eu/votes/'+v.id;
 const year=+v.key.slice(1,5),c=datasets().bills.congress,s=year-(1789+2*(c-1))+1;
 return v.key[0]==='H'?'https://clerk.house.gov/evs/'+year+'/roll'+String(v.number).padStart(3,'0'):
  'https://www.senate.gov/legislative/LIS/roll_call_votes/vote'+c+s+'/vote_'+c+'_'+s+'_'+String(v.number).padStart(5,'0')+'.htm';
}
function epSubject(v){
 const q=v.q||'';
 if(/proposal for rejection|· rejection$|· rejet\b/i.test(q))return '否决提案动议';
 if(/provisional agreement|accord provisoire/i.test(q))return '临时协议';
 if(/négociations interinstitutionnelles/i.test(q))return '启动机构间谈判';
 if(/proposition de la commission/i.test(q))return /amendement/i.test(q)?'委员会提案及修正案':'欧委会提案';
 if(/projet.*(du conseil|conseil européen)/i.test(q))return '理事会草案';
 return v.main?'主要表决':'分项表决';
}
function latestDate(r){
 if(!europe)return r[4];
 return [r[4],r[9]?.[3],rolls(r)[0]?.date].filter(Boolean).sort().at(-1)||'';
}
function voteTitle(v){
 if(v.committee)return '规则委员会 · '+(v.report?'报出审议规则':'程序动议');
 if(v.id)return '欧洲议会'+(v.stage==='OLP_FIRST_READING'?'一读':'')+' · '+epSubject(v);
 const chamber=v.key[0]==='H'?'众议院':'参议院',q=v.q;
 let tag=v.rule?'审议规则':'全院表决';
 if(/overrid.*veto|objections of the president/i.test(q))tag='推翻总统否决';
 else if(/previous question/i.test(q))tag='结束辩论动议';
 else if(/cloture/i.test(q))tag='终止辩论动议';
 else if(/motion to proceed/i.test(q))tag='启动审议动议';
 else if(/motion to discharge/i.test(q))tag='解除委员会审议动议';
 else if(/motion to recommit/i.test(q))tag='退回委员会动议';
 else if(/motion to table/i.test(q))tag='搁置动议';
 else if(/suspend the rules/i.test(q))tag='暂停规则并表决';
 else if(/on passage|passage of/i.test(q))tag='法案通过表决';
 else if(/amendment/i.test(q))tag='修正案表决';
 return chamber+' · '+tag;
}
function outcome(v){
 const s=v.result||'';
 if(/reject|fail|defeat|not agreed|veto sustained/i.test(s))return '未通过';
 if(/adopt|pass|agreed to|veto overridden/i.test(s))return '通过';
 return s||'未列结果';
}
function blockedRule(r){
 return rolls(r).find(v=>v.rule&&v.key&&/agreeing to the resolution/i.test(v.q)&&outcome(v)==='未通过');
}
function summaryVote(r){
 const overrides=rolls(r).filter(v=>v.key&&/overrid.*veto|objections of the president/i.test(v.q));
 if(overrides.length)return overrides.map(v=>'<span class="voteSummary">'+(v.key[0]==='H'?'众院':'参院')+'复议 '+(v.count?v.count.slice(0,2).join('∶')+' ':'')+esc(outcome(v))+'</span>').join('');
 const prior=blockedRule(r);
 const extra=prior&&prior!==rolls(r)[0]?'<span class="oldRule">规则曾被否决 '+(prior.count?prior.count.slice(0,2).join('∶'):'')+'</span>':'';
 return '<span class="voteSummary">'+esc(shortVote(r))+'</span>'+extra;
}
function shortVote(r){
 const list=rolls(r),v=list[0];
 if(!v)return nonRoll(r).length?'非点名记录':isOrg(r)?'不适用':'';
 return (v.date!==latestDate(r)?v.date+' ':'')+(v.id?epSubject(v)+' ':'')+(v.count?v.count.slice(0,2).map(n=>n??'—').join('∶')+' ':'')+outcome(v)+' · 共 '+list.length+' 次';
}
function voteHTML(v,i){
 const result=outcome(v),yes=result==='通过',no=result==='未通过';
 const labels=v.id?['赞成','反对','弃权','未投票']:castNames;
 const vec=a=>a.map(n=>'<span>'+(n??'—')+'</span>').join('');
 const by=Object.entries(v.by||{}).sort(([a],[b])=>b.localeCompare(a)).map(([p,counts])=>'<div><span>'+(europe||['D','R','I'].includes(p)?badge(p):esc(caucus(p)))+'</span>'+vec(counts)+'</div>').join('');
 return '<article class="lawVote"><div class="voteHead"><small>'+esc(v.date)+'　'+esc(v.rule||'')+'</small><b class="'+(yes?'votePass':no?'voteFail':'')+'">'+esc(result)+'</b></div>'+
  '<b>'+esc(voteTitle(v))+'</b>　'+link(voteURL(v),v.number?'第 '+v.number+' 次':'表决原文')+
  (v.count?'<div class="voteGrid"><div><span>票型</span>'+vec(labels)+'</div><div><b>合计</b>'+vec(v.count)+'</div>'+by+'</div>':'')+
  '<small>'+esc(v.q)+(v.tie?'　决胜票 '+esc(v.tie):'')+'</small>'+
  (v.ballots?'<details class="vNames" data-vote="'+i+'"><summary>查看议员投票明细</summary><div class="vTools"><input type="search" placeholder="议员姓名或州" aria-label="检索投票议员"><select aria-label="议员票型"><option value="">全部票型</option>'+castNames.map((x,j)=>'<option value="'+j+'">'+x+'</option>').join('')+'</select><button type="button">导出名单</button></div><div class="vRoster"></div></details>':'')+'</article>';
}
function voteSection(r){
 if(isOrg(r))return '<p class="sub">联邦机构规则制定不适用国会表决。</p>';
 const list=rolls(r),events=nonRoll(r);
 const entries=list.map((v,i)=>[v.date,voteHTML(v,i)]);
 for(const [date,txt] of events)entries.push([date,'<article class="lawVote"><small>'+esc(date)+'</small><h4>'+(/postponed proceedings/i.test(txt)?'初步口头表决，转待后续点名':/voice vote/i.test(txt)?'口头表决':/unanimous consent/i.test(txt)?'一致同意':/without objection/i.test(txt)?'无异议':'委员会记录')+'</h4><div>'+esc(txt)+'</div></article>']);
 return '<div class="vSection"><h3>历次表决与动议'+(entries.length?' · '+entries.length:'')+'</h3>'+
  (entries.length?'<small>按日期倒序。结果对应当次议题，程序动议和修正案的结果不能代替法案终局。空缺票数用“—”表示。</small>'+
  (list.length?'<button class="exportVotes">导出逐次表决</button>':'')+entries.sort((a,b)=>b[0].localeCompare(a[0])).map(x=>x[1]).join(''):
  '<p class="sub">暂未匹配到表决记录，可能尚未表决或来源未收录。</p>')+
  (europe?'<p class="sub">'+epCredit()+'</p>':'')+'</div>';
}
function bindVotes(r){
 const isEP=europe;
 const root=$('detail'),list=rolls(r),down=root.querySelector('.exportVotes');
 if(down)down.onclick=()=>saveCsv([['编号','日期','阶段','关联规则','议题','结果','合计或党派','赞成','反对',isEP?'弃权':'出席未表态','未投票','来源'],...list.flatMap(v=>
  [['合计',v.count||Array(4).fill(null)],...Object.entries(v.by||{})].map(([p,a])=>[r[0],v.date,voteTitle(v),v.rule,v.q,outcome(v),caucus(p),...a,voteURL(v)])),
  ...(isEP?[['来源 HowTheyVote.eu · ODbL 1.0','https://howtheyvote.eu/data']]:[])],r[0].replaceAll('/','-')+'_表决.csv');
 for(const box of root.querySelectorAll('.vNames')){
  const v=list[+box.dataset.vote],search=box.querySelector('input'),choice=box.querySelector('select');
  const rows=v.ballots.flatMap((ids,index)=>ids.map(id=>[...(Array.isArray(id)?id:datasets().usVotes.members[id]),index]));
  const paint=()=>{
   const query=search.value.trim().toLowerCase();
   const subset=rows.filter(([name,p,state,idx])=>(choice.value===''||idx===+choice.value)&&[name,caucus(p),state].join(' ').toLowerCase().includes(query));
   box.querySelector('.vRoster').innerHTML=subset.length?subset.map(([name,p,state,idx])=>'<div><span>'+esc(name)+'</span><span>'+esc(state)+'</span><span>'+esc(caucus(p))+'</span><b>'+castNames[idx]+'</b></div>').join(''):'无匹配议员';
   box.querySelector('button').onclick=()=>saveCsv([['编号','日期','阶段','议员','党派','州','票型','来源'],...subset.map(([n,p,s,j])=>[r[0],v.date,voteTitle(v),n,caucus(p),s,castNames[j],voteURL(v)])],r[0]+'_'+v.number+'_议员票型.csv');
  };
  box.ontoggle=()=>{if(box.open)paint()};search.oninput=choice.oninput=paint;
 }
}
