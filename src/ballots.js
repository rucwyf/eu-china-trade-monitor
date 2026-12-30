// Keep the historical electorate separate from the live disclosure/legislation roster.
function congressBook(term){
 const b=window.PEOPLE;
 return b.alternate?.congress===+term?b.alternate:b;
}
function congressMenu(id,selected){
 const el=$(id),b=window.PEOPLE;
 el.replaceChildren();
 for(const book of [b,b.alternate].filter(Boolean).sort((a,b)=>b.congress-a.congress)){
  const label=book.preview?'预编名单':book===b?'在任':'历史快照';
  option(id,book.congress,'第 '+book.congress+' 届 · '+label);
 }
 if(selected)el.value=String(congressBook(selected).congress);
}
function congressCohorts(term){
 const groups=new Map();
 if(+term!==120||congressBook(119).congress!==119)return groups;
 const prior=new Map(congressBook(119).rows.map(x=>[x.id,x.role]));
 for(const x of congressBook(term).rows){
  if(x.role==='州长')continue;
  const role=prior.get(x.id);
  groups.set(x.id,!role?'新增':role!==x.role?'转院':'留任');
 }
 return groups;
}
function congressNote(book){
 const cohort=book.congress===120?'新增含往届回归，转院单列，均与第 119 届名册对照。':'';
 return (book.preview?'第 120 届将于 2027 年 1 月 3 日开会。按选举结果及未改选席位统计，莫里森暂列众院 MN03，明尼苏达、田纳西两州参院后续接替待更新。':'')+cohort;
}
function scoreMember(pool,x,domain){
 const votes=scoredVotes(pool,x.id),n=votes.length;
 let y=0,w=0,s=0;
 for(const v of votes){
  const t=domain&&v[2]===domain?2:1,support=v[9]<0?1-v[4][x.id]:v[4][x.id];
  y+=support;w+=t;s+=t*support;
 }
 return {x,n,y,votes,hawk:n?Math.round(100*y/n):null,score:n?Math.round(100*(s+1)/(w+2)):null};
}
// Sparse evidence is shrunk toward the scale midpoint. A missing record remains null.
// The same measure can have both an attributed statement and a sponsorship.
function policyEstimate(items){
 const topics=new Map();
 for(const e of items){
  if(!topics.has(e.topic))topics.set(e.topic,[]);
  topics.get(e.topic).push(e);
 }
 let sum=0,weight=0;
 const parts=[];
 for(const [topic,group] of topics){
  let points=0,mass=0;
  for(const e of group){
   const w=e.kind==='联署'?0.5:1;
   points+=e.score*w;mass+=w;
  }
  const value=points/mass,units=Math.min(1,mass);
  parts.push({topic,value,units});
  sum+=value*units;weight+=units;
 }
 return {score:weight?(sum+50)/(weight+1):null,weight,parts};
}
function techScores(members,pool,domain,positions,statementsOnly=false){
 const groups=new Map(),index=new Map();
 for(const e of positions?.items||[]){
  if(statementsOnly&&e.ref)continue;
  for(const id of [...e.ids,...Object.keys(e.signed||{})]){
   if(!index.has(id))index.set(id,[]);
   const signed=e.signed?.[id];
   index.get(id).push({...e,day:signed||e.day,kind:e.ref?(signed?'联署':'主提'):e.kind});
  }
 }
 const result=members.map(x=>{
  const vote=scoreMember(pool,x,domain),key=x.role+x.party;
  const ratio=vote.n?100*vote.y/vote.n:null;
  if(vote.n){
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(ratio);
  }
  // A personal vote supersedes sponsorship of that very measure only in the composite.
  const refs=new Set(vote.votes.map(v=>Math.floor((+v[0].slice(0,4)-1789)/2+1)+'-'+v[1].split(' · ')[0]));
  const records=[...(index.get(x.id)||[]),...(x.electionId&&x.electionId!==x.id?index.get(x.electionId)||[]:[])];
  const stated=new Set(records.map(e=>e.measure).filter(Boolean));
  const evidence=records.filter(e=>!e.ref||!stated.has(e.ref))
   .map(e=>({...e,overlap:refs.has(e.ref||e.measure)})).sort((a,b)=>b.day.localeCompare(a.day));
  const estimate=policyEstimate(evidence),speech=estimate.score;
  const independent=policyEstimate(evidence.filter(e=>!e.overlap)).score;
  const combined=ratio==null?speech:independent==null?ratio:(2*ratio+independent)/3;
  const basis=ratio==null?speech==null?'缺少个人证据':'仅言论':independent==null?'仅投票':'投票＋言论';
  const sources=evidence.length===0?'暂无依据':evidence.every(e=>e.kind==='联署')?'仅联署':
   evidence.every(e=>e.ref)?'含主提':evidence.some(e=>e.ref)?'表态及署名':'公开表态';
  return {...vote,ratio,speech,combined,basis,evidence,independent,estimate,sources};
 });
 // Calculate before applying UI filters. Never include peer estimates in personal averages.
 for(const row of result){
  const {x}=row,peers=groups.get(x.role+x.party)||[];
  if(row.combined==null&&peers.length>=10){
   row.peer=peers.reduce((a,b)=>a+b,0)/peers.length;
   row.peerN=peers.length;
   row.basis='同组参考';
  }
 }
 return result;
}
function techNumber(v){return v==null?'—':+v.toFixed(1)}
function techAverage(rows,key){
 const valid=rows.filter(r=>r[key]!=null);
 return valid.length?techNumber(valid.reduce((sum,r)=>sum+r[key],0)/valid.length):'—';
}

function voteSource(url){
 if(/\.senate\.gov\/|CHRG-\d+shrg|CRPT-\d+srpt|\/senate-(bill|joint)/.test(url))return '参院';
 if(/\.house\.gov\/|CHRG-\d+hhrg|CRPT-\d+hrpt|\/house-(bill|joint)/.test(url))return '众院';
 return '';
}
function ballotPool(a,mode){
 const extra=(a.otherVotes||[]).filter(r=>mode==='wide'&&['间接信号','程序信号'].includes(r[5]));
 return [...a.samples.filter(r=>mode!=='floor'||r[5]!=='委员会'),...extra].sort((a,b)=>b[0].localeCompare(a[0]));
}
function scoredVotes(pool,id){
 // When both records exist, the chamber vote supersedes reporting the same bill.
 const ref=v=>Math.floor((+v[0].slice(0,4)-1789)/2)+'/'+v[1].split(' · ')[0];
 const valid=pool.filter(v=>v[4][id]!=null);
 const floor=new Set(valid.filter(v=>v[5]==='政策表决').map(ref));
 return valid.filter(v=>v[5]!=='委员会'||!floor.has(ref(v)));
}
function voteWhy(v){
 return {'政策表决':'默认计分。表决涉及可辨认的限制、采购条件或审查要求，含政策代理。','委员会':'默认计分。赞成向全院报出视为支持推进，同人同案已有全院票时只用全院票。','程序表决':'不计分。只表决推进程序、终止辩论、发回委员会等，无法据此判断对管制条款的态度。','非专项':'不计分。议题涉及中国或科技，但该票无法辨认对科技限制的支持方向。','综合法案':'不计分。整案涉及多项政策，赞成整案不能归因于其中一项涉华条款。','间接信号':'仅扩展口径。涉及一般资助限制、风险评估或防护协作，缺少单独的科技限制条款。','程序信号':v[9]<0?'仅扩展口径。反对搁置计为支持推进，未直接表决修正案。':'仅扩展口径。赞成豁免计为支持推进，未直接表决修正案。'}[v[5]];
}
function voteAudit(a){
 const all=[...a.samples,...(a.otherVotes||[])].sort((x,y)=>y[0].localeCompare(x[0]));
 const source=$('vGroup');
 for(const k of new Set(all.map(r=>r[5])))option('vGroup',k,k);
 function draw(){
  const q=$('vSearch').value.trim().toLowerCase(),scope=$('vScope').value;
  const rows=all.filter(v=>(!q||[v[0],v[1],v[8],v[3]].join(' ').toLowerCase().includes(q))&&(!source.value||source.value===v[5])&&(!$('vHouse').value||$('vHouse').value===v[6])&&(!scope||({old:v[7],prev:v[11],core:a.samples.includes(v),out:!a.samples.includes(v)})[scope]));
  $('vSize').textContent='匹配 '+rows.length+' 次 · 票数为正式赞成与反对，点开查看原始问题、计分原因和官方名单';
  table('vRows',['日期','院别','表决事项','赞成 / 反对','分类'],rows,v=>{
   const values=Object.values(v[4]),yes=values.reduce((a,b)=>a+b,0);
   return [v[0],v[6],esc(v[1]),yes+' / '+(values.length-yes),v[5]];
  },v=>modal('表决依据','<div class="uDetail"><h2>'+esc(v[1])+'</h2><p>'+v[0]+' · '+v[6]+' · '+v[5]+'</p><p>'+esc(v[8])+'</p><p>'+voteWhy(v)+'</p><p>'+(v[7]?'原 83 次关联表决':'另行检索')+' · '+(v[11]?'原指数已计入':'原指数未计入')+(v[10].length?' · 另有 '+v[10].length+' 张仅供记录的代理票，未计分':'')+'</p>'+link(v[3],'官方票型与原文')+'</div>'));
 }
 for(const k of ['vScope','vHouse','vGroup','vSearch'])$(k).oninput=draw;
 draw();
}
