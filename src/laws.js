const lawView=(()=>{
 const narrow=matchMedia('(max-width:1099px)');
 function sidebar(open,save=false){
  document.body.classList.toggle('folded',!open);
  $('markets').hidden=!open;$('veil').hidden=!open||!narrow.matches;
  $('directory').setAttribute('aria-expanded',String(open));
  $('directory').setAttribute('aria-label',open?'隐藏目录':'显示目录');
  if(save&&!narrow.matches)try{localStorage.setItem('monitorDir',open?'open':'fold')}catch{}
 }
 function restore(){
  let open=true;try{open=localStorage.getItem('monitorDir')!=='fold'}catch{}
  sidebar(!narrow.matches&&open);
 }
 $('directory').onclick=()=>sidebar($('markets').hidden,true);
 $('veil').onclick=$('fold').onclick=()=>{sidebar(false,true);$('directory').focus()};
 $('markets').onclick=e=>{if(narrow.matches&&e.target.closest('[data-view]'))sidebar(false)};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('veil').hidden&&!$('dialog').open)$('veil').click()});
 narrow.addEventListener('change',restore);restore();

 const kinds={hr:'众议院法案',s:'参议院法案',hjres:'众议院联合决议',sjres:'参议院联合决议',rin:'联邦监管议程',COD:'普通立法',CNS:'征询程序',APP:'同意程序',BUD:'预算程序',BUI:'预算倡议',NLE:'非立法性法案',INL:'议会立法倡议',DEA:'授权法案',RPS:'附审查的监管程序',ACI:'机构间协议',REG:'议事规则',AVC:'同意程序',SYN:'合作程序'};
 const groups={D:'民主党',R:'共和党',I:'独立人士',ID:'ID',NI:'无所属',IND:'独立人士'};
 const party=p=>groups[p]||p||'未注明';
 const wing=p=>['D','S&D','PSE','The Left','GUE/NGL','Greens/EFA','Verts/ALE','The Left - GUE/NGL'].includes(p)?'left':['R','EPP','PPE','PPE-DE','ECR','PfE','ESN','ID','ENF'].includes(p)?'rightWing':['Renew','Renew Europe','ALDE','ELDR'].includes(p)?'center':'none';
 const badge=p=>'<span class="lawChip '+wing(p)+'">'+esc(p==='org'?'机构提案':p==='unknown'?'待核实':party(p))+'</span>';
 const isOrg=r=>r[2]==='rin';
 const epUrl=catalog.urls.ep;
 const official=r=>isOrg(r)?catalog.urls.agendaRule+window.LAWBOOK.agenda.edition+'&RIN='+encodeURIComponent(r[0]):
  kindsUS[r[2]]?catalog.urls.congress+window.LAWBOOK.bills.congress+'th-congress/'+kindsUS[r[2]]+'/'+r[0].split(' ').at(-1):
  epUrl+'procedure-file?reference='+encodeURIComponent(r[0]);
 const kindsUS={hr:'house-bill',s:'senate-bill',hjres:'house-joint-resolution',sjres:'senate-joint-resolution'};
 const people=r=>r[6].map(p=>p[0]+(p[2]?' · '+p[2]:'')).join(' / ');
 const actor=r=>europe?(r[9]?.[0]||'提出方待核实'):people(r)||'未注明';
 const affiliations=r=>isOrg(r)?['org']:r[6].length?[...new Set(r[6].map(p=>p[1]||'unknown'))]:['unknown'];
 const topic=r=>r[9]?.[2]||kinds[r[2]]||r[2];
 const note=r=>europe?[r[9]?.[3],r[9]?.[4]].filter(Boolean).join(' '):r[7];
 const pills=r=>affiliations(r).map(badge).join('');
 const member=r=>r[6].map(([name,g,st])=>'<p>'+esc(name)+(st?' · '+esc(st):'')+'　'+badge(isOrg(r)?'org':g)+'</p>').join('')||'<p>未列明</p>';
 let europe=false,source=[],filtered=[],mode=0,loading;
 /*fields.js*/
 /*votes.js*/
 /*next.js*/
 /*passage.js*/
 const searches=new WeakMap();
 const direct=new URLSearchParams(location.search).get('bill')||'';
 let directUsed=false;
 function helpLaw(){
  modal('法规追踪 · 数据说明','<div class="uDetail"><h3>预计下一步</h3><p>预计下一步根据进度与表决对象推断。美国国会法案的概率另按历届同期样本估计，详见“模型与回测”。议事程序可跳步、搁置或重新启动。</p><h3>美国国会</h3><p>按届收录众参两院法案及联合决议。计划每小时检查，实际运行取决于 GitHub 排队与来源发布时间。GovInfo 为主，辅以白宫否决公告和众议院现场记录。顶部时间是本站检查时间，表中日期为来源记录的行动日。按官方最新行动和历次议事记录归纳进度，排除识别到的已成法和明确终止事项。未结案可能长期搁置，不能据此判断会否通过。列示主提案人，不含联署人。</p>'+
   '<h3>美国联邦机构</h3><p>联邦统一监管议程按发布批次披露。日期为该批数据生成日，计划时间可调整，00 表示未指定具体日。规则所处阶段以议程披露时为准。</p>'+
   '<h3>欧盟</h3><p>筛选欧洲议会立法观察站的在办立法、预算、授权法案及相关程序。日期取档案公布、事件和已匹配表决中最晚的一天。按提案文件或法定程序识别提出机构。标注“准备文件”表示只能确认该文件的提交方，正式提案仍需核实。议会报告员负责审议工作，单独列示其党团。没有依据时保留待核实。</p>'+
   '<h3>领域与表决口径</h3><p>领域标签按国会政策领域、主管委员会、联邦机构及标题关键词归纳，每项最多三个标签，供初筛。医保是医疗卫生中的细分标签。</p>'+
   '<p>美国按议案号关联众参两院点名表决、众议院审议规则、规则委员会记录与部分非点名行动。规则委员会报出后仍需全院审议。逐人票型以当次名单为准。欧盟按程序号关联 '+epCredit()+' 的欧洲议会点名记录，按周更新，党团小计仅在与总票数一致时展示，不含理事会表决。未匹配到记录不代表没有发生表决。</p>'+
   '<h3>颜色说明</h3><p>'+badge('D')+badge('S&D')+badge('Greens/EFA')+badge('The Left')+' 左翼或中左</p><p>'+badge('Renew')+' 中间</p><p>'+badge('R')+badge('EPP')+badge('ECR')+badge('PfE')+badge('ESN')+' 右翼或中右</p><p>颜色为便于浏览的粗略分组，不能据此推定个人或具体议案的立场。机构、独立人士和未知党团用灰色。</p>'+
   '<p>范围限于上述公开登记册，不含美国各州、欧盟成员国本国议案及未进入对应登记册的行政措施。关键节点请以所附官方记录为准。</p></div>');
 }
 function detailLaw(r){
  const agency=isOrg(r);
  const notices=Object.values(datasets().alerts?.items?.[r[0]]||{}).sort((a,b)=>a.date.localeCompare(b.date)||['veto','message','debate','override'].indexOf(a.kind)-['veto','message','debate','override'].indexOf(b.kind));
  const proof=notices.length?'<div class="nextCard"><b>否决与复议 · 官方记录</b>'+notices.map(e=>'<p>'+esc(e.date)+'　'+(e.url?link(e.url,e.label):link(voteURL({key:e.key,number:Number(e.key.slice(6))}),e.label))+'</p>').join('')+'<small>日期按美国东部时间。众院现场页按日滚动，点名结果以表决记录为准。</small></div>':'';
  modal(r[0]+' · '+r[3],'<div class="uDetail lawInfo"><h2>'+esc(r[1])+'</h2><p>'+esc(kinds[r[2]]||r[2])+'　'+esc(r[9]?.[2]||'')+'　'+esc(domains(r).join(' · '))+'</p>'+
   (europe?'<h3>提出机构</h3><p>'+esc(actor(r))+'　'+esc(r[9]?.[1])+'</p><h3>欧洲议会报告员与党团</h3>':'<h3>'+(agency?'主管机构':'主提案人与党派')+'</h3>')+member(r)+'<div id="pLinks"></div>'+
   (r[8]?'<h3>'+(europe?'议会委员会':agency?'监管优先级':'政策领域')+'</h3><p>'+esc(r[8])+'</p>':'')+
   (!europe&&datasets().bills.congress===119&&r[0]==='S. 6088'?'<div class="nextCard"><b>第 2–6 节的行政自由裁量权</b><p>逐项查看强制禁令、推定拒绝、豁免与报告义务。</p><button type="button" id="openDiscretion">查看条款评分</button></div>':'')+
   proof+(europe?'':passageCard(r))+'<h3>'+esc(r[3])+'</h3><p>'+(r[5]?'提出 '+esc(r[5])+'　·　':'')+(agency?'议程生成 ':europe?'最新记录 ':'最新行动 ')+esc(latestDate(r))+'</p>'+
   (note(r)?'<p>'+(agency?'议程时间表（含计划）　':'')+esc(note(r))+'</p>':'')+
   (["已成法","未通过或终止"].includes(r[3])?"":planCard(r))+'<p>'+link(official(r),'查看官方记录与完整进展')+'</p>'+voteSection(r)+'</div>');
  if($('openDiscretion'))$('openDiscretion').onclick=()=>{
   $('dialog').addEventListener('close',()=>requestAnimationFrame(()=>switchView('discretion')),{once:true});
   exitPanel(true);
  };
  bindVotes(r);directory.attach(r,europe);if(!europe)bindProjection(r);
 }
 function exportLaw(){
  if(reviewMode())return exportReview(filtered);
  const h=['编号','名称','类型','领域','最近表决及次数','进展','预计下一步','后续流程说明',...(europe?[]:projectionHeaders()),'提出日','最新记录日期','提出人或机构',...(europe?['议会报告员','报告员党团']:['提案人党派']),'行动或计划','官方链接'];
  saveCsv([h,...filtered.map(r=>[r[0],r[1],kinds[r[2]],domains(r).join(' / '),shortVote(r),r[3],...forecast(r),...(europe?[]:projectionCsv(r)),r[5],latestDate(r),actor(r),...(europe?[people(r)]:[]),affiliations(r).map(p=>p==='org'?'机构':p==='unknown'?'未列明':party(p)).join(' / '),note(r),official(r)])],(europe?'欧盟':'美国')+'法规.csv');
 }
 function segments(){
  if(reviewMode())return [['已成法',()=>true],['有首次预测',r=>!!reviewOf(r).first],['仅有回算',r=>!reviewOf(r).first&&reviewOf(r).p!=null],['标题涉及中国',r=>/\b(china|chinese|PRC)\b/i.test(r[1])]];
  return [['全部记录',()=>true],...(europe?[['普通立法',r=>r[2]==='COD'],['授权与审查',r=>['DEA','RPS'].includes(r[2])]]:
    [['国会提案',r=>!isOrg(r)],['监管议程',isOrg]]),['标题涉及中国',r=>/\b(china|chinese|PRC)\b/i.test(r[1])]];
 }
 function filterLaw(){
  const q=$('lawQ').value.trim().toLowerCase(),kind=$('lawKind').value,stage=$('lawStage').value,group=$('lawParty').value;
  const field=$('lawField').value,ballot=$('lawVote').value;
  const matchVote=r=>!ballot||(ballot==='veto'?!!datasets().alerts?.items?.[r[0]]||r[3].includes('否决'):ballot==='yes'?rolls(r).length||nonRoll(r).length:ballot==='roll'?rolls(r).some(v=>v.count):ballot==='rule'?rolls(r).some(v=>v.rule):blockedRule(r));
  const review=reviewMode();
  $('lawLegend').hidden=review;
  if(!europe&&projectBook()){
   $('lawOrder').hidden=review;
   $('reviewOrder').hidden=$('reviewStats').hidden=!review;
   $('quickReview').textContent=review?'返回在办提案':'已成法 · 预测复盘';
   if(review)reviewSummary(projectBook());
   else $('modelSummary').textContent=$('modelSummary').dataset.standard;
  }
  const extra=!europe&&(review||q||ballot==='veto')?(datasets().bills.archive||[]):[];
  for(const r of extra)if(!searches.has(r))searches.set(r,searchTerms(r));
  const found=(review?extra:source.concat(extra)).filter(r=>(europe||matchProjection(r))&&(!field||domains(r).includes(field))&&matchVote(r)&&(!kind||r[2]===kind)&&(!stage||r[3]===stage)&&(!group||affiliations(r).includes(group))&&
   (!q||searches.get(r).includes(q)));
  if(extra.length)found.sort((a,b)=>Number(b[0].toLowerCase()===q)-Number(a[0].toLowerCase()===q)||latestDate(b).localeCompare(latestDate(a)));
  if(!europe)orderProjection(found);
  if(!europe&&$('lawStage').dataset.review!==String(review)){
   $('lawStage').dataset.review=String(review);
   menu('lawStage','全部进展',(review?extra.filter(reviewOf):source).map(r=>r[3]),s=>s);
   mode=0;
  }
  $('lawStats').innerHTML=segments().map(([label,match],i)=>'<button data-mode="'+i+'" aria-pressed="'+(i===mode)+'">'+label+'<b>'+fmt(found.filter(match).length)+'</b></button>').join('');
  filtered=found.filter(segments()[mode][1]);
  if(review)return reviewTable(filtered);
  table('lawTable',['编号','法规名称','领域','进展 / 表决 / 预计下一步',europe?'提出机构':'提出人 / 机构',europe?'议会报告员 / 党团':'提出人党派'],filtered,r=>[
   '<strong>'+esc(r[0])+'</strong><small>'+esc(kinds[r[2]])+'</small>'+(europe?'':passageLabel(r)),
   '<div class="uClamp">'+esc(r[1])+'</div>',
   domains(r).map(f=>'<span class="fieldTag">'+esc(f)+'</span>').join(''),
   esc(r[3])+'<small>'+esc(latestDate(r))+'</small>'+summaryVote(r)+'<span class="nextLabel">预计 · '+esc(forecast(r)[0])+'</span>',
   '<div class="uClamp">'+esc(actor(r))+'</div>',
   europe?r[6].length?r[6].slice(0,2).map(p=>'<div>'+esc(p[0])+' '+badge(p[1])+'</div>').join('')+(r[6].length>2?'等 '+r[6].length+' 人':''):'<small>暂未列明</small>':pills(r)
  ],detailLaw);
 }
 function menu(id,empty,entries,label){
  $(id).replaceChildren();option(id,'',empty);
  for(const k of [...new Set(entries)].sort())option(id,k,label(k));
 }
 function setup(){
  const {bills,agenda,eu}=window.LAWBOOK;
  setupProjection();
  const sources=europe?[eu]:[bills,agenda];
  source=sources.flatMap(s=>s.rows).filter(r=>!/^Reserved for the Speaker\.?$/i.test(r[1])).sort((a,b)=>latestDate(b).localeCompare(latestDate(a)));
  for(const r of source)if(!searches.has(r))searches.set(r,searchTerms(r));
  for(const row of source)if(row[3]==='Awaiting Council decision, 2nd reading')row[3]='待理事会二读';
  const fails=sources.filter(s=>s.failed||!s.rows.length);
  $('lawWarn').hidden=!fails.length;
  $('lawWarn').textContent=fails.map(s=>(s===eu?'欧洲议会':s===bills?'美国国会':'监管议程')+'更新失败，'+(s.rows.length?'沿用上次数据。':'暂未取得数据。')).join(' ');
  const book=datasets(),incomplete=europe?book.epVotes?.failed:book.usVotes?.failed||book.usVotes?.issues?.length||book.committee?.issues;
  if(incomplete){$('lawWarn').hidden=false;$('lawWarn').textContent+=' 部分表决来源本轮读取不完整，已保留可用记录。'}
  $('lawBody').hidden=!source.length;
  $('asof').textContent=europe?'欧洲议会在办程序　·　核对时间（北京） '+(book.checkedBJ||eu.checked||'—'):
    '第 '+(bills.congress||'—')+' 届国会　·　法规检查（北京） '+(book.checkedBJ||bills.checked||'—')+'　·　监管议程快照 '+(agenda.published||'—');
  const alerts=book.alerts;
  if(!europe&&alerts){
   $('asof').textContent+='　·　否决快讯检查（北京） 白宫 '+(alerts['白宫']||'—')+' / 众院 '+(alerts['众院']||'—')+' / 参院 '+(alerts['参院']||'—');
   if(alerts.failed?.length){$('lawWarn').hidden=false;$('lawWarn').textContent+=' '+alerts.failed.join('、')+'本轮快讯检查失败，保留已核实记录。'}
  }
  $('lawLegend').textContent=europe?'颜色对应议会报告员党团，提出机构单列。':'默认显示在办事项，输入关键词可同时检索结案法案。总统退回否决后，分别跟踪两院复议。监管议程含 '+fmt(agenda.rows.filter(r=>r[3]==='长期计划').length)+' 项长期计划。议程日期为快照生成日。';
  $('lawFoot').innerHTML=europe?'<strong>数据来源</strong><div class="sourceList">'+link(epUrl+'search?procedureStage=PROC_V','欧洲议会立法观察站')+link(catalog.urls.howTheyVote,'欧洲议会表决 · HowTheyVote.eu')+link(catalog.urls.odbl,'表决子集许可 · ODbL 1.0')+'</div>表决数据按周更新。':
   '<strong>数据来源</strong><div class="sourceList">'+link(catalog.urls.billStatus,'美国国会法案状态')+link(catalog.urls.agenda,'统一监管议程')+link(catalog.urls.houseVotes,'众议院')+link(catalog.urls.rulesCommittee,'规则委员会')+link(catalog.urls.senateVotes,'参议院')+'</div>';
  menu('lawKind','全部类型',source.map(r=>r[2]),k=>kinds[k]||k);
  menu('lawField','全部领域',source.flatMap(domains),k=>k);
  $('lawVote').value='';
  for(const o of $('lawVote').options)if(['rule','stop','veto'].includes(o.value))o.hidden=europe;
  $('lawStage').dataset.review='false';
  menu('lawStage','全部进展',source.map(r=>r[3]),s=>s);
  menu('lawParty',europe?'全部报告员党团':'全部党派',source.flatMap(affiliations),p=>p==='org'?'机构':p==='unknown'?'未列明':party(p));
  $('lawQ').value=!europe&&!directUsed?direct:'';directUsed=true;mode=0;filterLaw();
 }
 function show(id){
  europe=id==='laws-eu';
  const title=europe?'欧盟法规进展':'美国法规进展';
  document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
  $('help').onclick=helpLaw;$('export').onclick=exportLaw;$('export').disabled=true;
  $('lawBody').hidden=true;$('lawWarn').hidden=true;$('asof').textContent='正在读取法规数据…';
  if(window.LAWBOOK){setup();return}
  if(loading)return;
  loading=loadData('laws');
  loading.then(()=>{loading=null;if(!$('lawArea').hidden)setup()},()=>{
   loading=null;
   if(!$('lawArea').hidden)$('asof').textContent='法规数据读取失败，请重新选择栏目重试。';
  });
 }
 $('lawStats').onclick=e=>{const b=e.target.closest('[data-mode]');if(b){mode=+b.dataset.mode;filterLaw()}};
 $('lawReset').onclick=setup;
 for(const key of ['lawQ','lawField','lawKind','lawStage','lawParty','lawVote','lawModel','lawOrder','reviewOrder','lawLevel'])$(key).oninput=filterLaw;
 $('lawModel').oninput=()=>{mode=0;$('lawStage').value='';filterLaw()};
 function openRecord(row,isEU){
  const previous=europe;
  try{europe=isEU;detailLaw(row)}finally{europe=previous}
 }
 return {show,openRecord,official,voteURL,voteTitle,outcome,rolls,epCredit};
})();
