const directory=(()=>{
 let promise,all=[],rows=[],selected='',eu=false,filtered=[];
 let cohorts=new Map();
 const rosterFor=x=>window.PEOPLE.alternate?.rows.includes(x)?window.PEOPLE.alternate.rows:all;
 const short={R:'共和党',D:'民主党',I:'独立人士'};
 const group=x=>x.bloc||x.party;
 const party=x=>short[x.party]||x.party;
 const office=x=>x.office||x.role;
 const district=x=>x.area+(x.code?' · '+x.code:'');
 const heading=x=>x.zh||(x.alias&&x.office?x.alias:x.name);
 const alias=x=>x.zh?x.name:x.alias&&x.alias!==x.name?(x.office?x.name:x.alias):'';
 const keys=x=>(x.groups||[]).map(g=>g[0]);
 const cn={
  HSAG:'农业',HSAP:'拨款',HSAS:'军事',HSBA:'金融服务',HSBU:'预算',HSED:'教育与劳工',HSFA:'外交',HSGO:'监督与政府改革',
  HSHA:'院务管理',HSHM:'国土安全',HSIF:'能源与商务',HSII:'自然资源',HLIG:'情报常设特别',HSJU:'司法',HSPW:'交通与基础设施',
  HSRU:'规则',HSSM:'小企业',HSSO:'道德',HSSY:'科学、空间与技术',HSVR:'退伍军人事务',HSWM:'筹款',
  HSZS:'美中战略竞争特别',HSQJ:'调查一月六日事件遗留问题特别小组',
  SLET:'道德特别',SLIA:'印第安人事务',SLIN:'情报特别',SPAG:'老龄问题特别',SSAF:'农业、营养与林业',SSAP:'拨款',
  SSAS:'军事',SSBK:'银行、住房与城市事务',SSBU:'预算',SSCM:'商务、科学与交通',SSEG:'能源与自然资源',SSEV:'环境与公共工程',
  SSFI:'财政',SSFR:'外交关系',SSGA:'国土安全与政府事务',SSHR:'卫生、教育、劳工与养老金',SSJU:'司法',SSRA:'规则与行政',
  SSSB:'小企业与创业',SSVA:'退伍军人事务',JCSE:'欧洲安全与合作',JSEC:'经济',JSLC:'国会图书馆',JSPR:'印刷',JSTX:'税收'
 };
 const committee=k=>k==='SCNC'?'参议院 · 国际麻醉品管制小组':
  ({H:'众议院',S:'参议院',J:'两院联合'}[k[0]]||'国会')+' · '+(cn[k]?cn[k]+'委员会':'其他委员会');
 const cmTitle=t=>({'Ranking Member':'少数党首席委员',Chairman:'主席',Chair:'主席','Vice Chair':'副主席','Vice Chairman':'副主席','Ex Officio':'当然委员',Cochairman:'联席主席'}[t]||t||'委员');
 const cmSources={senD:'参院民主党团委员名单',senChair:'参院主席名单',houseD:'众院民主党主席名单',houseR:'众院共和党首席委员名单',tracker:'两院委员会负责人汇总'};
 const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const setMenu=(key,label,data,fmt=v=>v)=>{
  $(key).replaceChildren();option(key,'',label);
  for(const k of [...new Set(data.filter(Boolean))].sort((a,b)=>fmt(a).localeCompare(fmt(b),'zh')))option(key,k,fmt(k));
 };
 function load(){
  if(!promise)promise=loadData('people').then(b=>{all=[...b.rows,...b.eu]}).catch(e=>{promise=null;throw e});
  return promise;
 }
 const roleLabel=x=>x.role==='议会委员会'?'欧洲议会':x.role;
 function mark(x){
  const k=group(x),color=['D','PES','S&D','Greens/EFA','The Left'].includes(k)?'left':['R','EPP','PfE','ECR'].includes(k)?'rightWing':['ALDE','Renew'].includes(k)?'center':'none';
  return '<span class="lawChip '+color+'">'+esc(party(x))+'</span>'+(x.bloc&&k!=='—'?'<small>'+esc(k)+'</small>':'');
 }
 function filter(){
  const value=normal($('personQ').value),area=$('pArea').value,p=$('pParty').value,g=$('pGroup').value;
  const policy=$('pChina').value;
  const match=x=>{
   if(!policy)return true;
   const a=assessment(x);
   if(!a)return false;
   return policy==='any'?a.n:policy==='none'?!a.n:policy==='main'?a.evidence.some(e=>e.role==='主提案'):a[policy];
  };
  const cohort=eu?'':$('pCohort').value;
  const found=rows.filter(x=>(!cohort||cohorts.get(x.id)===cohort)&&match(x)&&(!area||x.area===area)&&(!p||party(x)===p)&&(!g||(eu?x.bloc===g:keys(x).includes(g)))&&(!value||x.search.includes(value)));
  const roles=eu?['','欧盟机构','欧委会','议会委员会','成员国']:['','众议员','参议员',...(rows.some(x=>x.role==='州长')?['州长']:[]),'非投票代表'];
  const fits=(x,k)=>!k||x.role===k;
  $('pStats').innerHTML=roles.map(k=>'<button data-role="'+k+'" aria-pressed="'+(selected===k)+'">'+(k||'全部人物')+'<b>'+found.filter(x=>fits(x,k)).length+'</b></button>').join('');
  filtered=found.filter(x=>fits(x,selected));
  $('pParties').hidden=eu;
  if(!eu){
   const parties=[['D','民主党'],['R','共和党'],['I','独立人士']];
   if(rows.some(x=>!short[x.party]))parties.push(['other','其他党派']);
   $('pParties').innerHTML=parties.map(([k,label])=>{
    const count=filtered.filter(x=>k==='other'?!short[x.party]:x.party===k).length;
    return '<div class="partyCount '+k+'"><span>'+label+'</span><b>'+count+'</b></div>';
   }).join('');
  }
  table('pTable',['姓名',eu?'国家 / 现职':'州 / 选区与职务',eu?'党派 / 欧洲归属':'党派','对华立场¹','履历摘要'],filtered,x=>[
   '<strong>'+esc(heading(x))+'</strong><small>'+esc(alias(x))+'</small>'+(x.check?'<small>任职待复核</small>':''),
   esc(district(x))+'<small>'+esc([office(x),cohorts.get(x.id)].filter(Boolean).join(' · '))+'</small>',mark(x)+(g&&!eu?'<small>'+esc(cmTitle(x.groups.find(a=>a[0]===g)[1]))+'</small>':''),stanceCell(x),'<div class="uClamp">'+esc(x.bio?[x.history?.at(-1),x.bio].filter(Boolean).join(" · "):x.prior||x.history?.at(-1))+'</div>'
  ],x=>profile(x));
 }
 function connections(x,y){
  const tags=[];
  if(x.area===y.area)tags.push(x.code?'同州或辖区':'同一国家');
  for(const k of keys(x))if(keys(y).includes(k))tags.push(committee(k));
  if(x.council&&y.council)tags.push('欧洲理事会成员');
  if(x.role==='欧委会'&&y.role===x.role)tags.push('同届欧委会');
  if(x.role==='议会委员会'&&y.role===x.role)tags.push('欧洲议会委员会主席');
  if(x.bloc&&x.bloc!=='—'&&y.bloc===x.bloc)tags.push('欧洲归属 '+x.bloc);
  if(x.area===y.area&&x.party===y.party&&!/无党派|待核|^I$/.test(x.party))tags.push('同党 · '+party(x));
  return tags;
 }
 /*compare.js*/
 /*network.js*/
 /*records.js*/
 /*china.js*/
 /*stocks.js*/
 /*ledger.js*/
 /*rankstats.js*/
 /*ranking.js*/
 function profile(x,from){
  const roster=rosterFor(x),term=roster===all?window.PEOPLE.congress:window.PEOPLE.alternate.congress;
  const neighbors=roster.filter(y=>y!==x&&!!x.office===!!y.office).map(y=>[y,connections(x,y)]).filter(v=>v[1].length).sort((a,b)=>b[1].length-a[1].length);
  const button=([y,tags])=>'<button class="rel" data-person="'+esc(y.id)+'"><span>'+esc(heading(y))+' · '+esc(y.area)+'<small>'+esc(office(y))+' · '+esc(party(y))+'</small><small>'+esc(tags.join(' / '))+'</small></span>›</button>';
  const block=(title,list,open=false)=>list.length?'<details '+(open?'open':'')+'><summary>'+title+' · '+list.length+'</summary>'+list.map(button).join('')+'</details>':'';
  const local=neighbors.filter(([y])=>x.area===y.area),others=neighbors.filter(([y])=>x.area!==y.area);
  const history=x.history||[];
  const sourceBook=roster===all?window.PEOPLE:window.PEOPLE.alternate;
  const groups=(x.groups||[]).map(([k,title])=>'<div class="bioLine">'+esc(committee(k))+' · '+esc(cmTitle(title))+'</div>').join('');
  const groupLinks=[...new Set((x.groups||[]).map(g=>g[2]).filter(Boolean))].map(key=>link(sourceBook.committeeSources[key],cmSources[key])).join('');
  modal(heading(x)+' · '+office(x),'<div class="uDetail personInfo"><h2>'+esc(x.zh?x.zh+' · '+x.name:x.name)+'</h2><p>'+esc([district(x),roleLabel(x),x.office].filter(Boolean).join(' · '))+'</p>'+mark(x)+
   (x.check?'<p>名册已变化，当前职务待复核。</p>':'')+
   (from?'<div class="nextCard"><b>与 '+esc(heading(from))+' 的联系</b><p>'+esc(connections(x,from).join(' / '))+'</p></div>':'')+
   '<div class="profileNav"><button data-jump=".network">关系图</button><button data-jump=".cnPanel">对华立场</button><button data-jump=".records">提案与表决</button><button data-jump=".career">履历</button></div>'+
   (isCongress(x)?'<div class="portLinks">'+(roster===all?'<button class="latestPortfolio">最新持仓推算</button><button class="recentPortfolio">近期买卖</button><button class="openPortfolio">年末持仓</button>':'')+(x.role==='非投票代表'?'':link('?person='+encodeURIComponent(x.id)+'&congress='+term+'#hawk','科技管制投票'))+'</div>':'')+
   '<section class="network"></section><section class="cnPanel"><h3>对华立场</h3>核对涉华记录中…</section><section class="records"><h3>提案与表决</h3>正在核对立法记录…</section>'+
   comparePanel(x,from)+'<h3 class="career">履历</h3>'+history.map(s=>'<div class="bioLine">'+esc(s)+'</div>').join('')+(x.bio?'<p><b>经历摘要</b>　'+esc(x.bio)+'</p>':'')+'<p>'+esc(x.prior)+'</p>'+
   (x.edu?'<h3>教育经历</h3>'+(x.degrees?'<p>'+esc(x.degrees)+'</p>':'')+'<p>'+esc(x.edu)+'</p>':'')+(groups?'<h3>国会委员会</h3>'+groups+(sourceBook.committeeDate?'<small>按已公布人选列示 · '+sourceBook.committeeDate+'</small>'+groupLinks:''):sourceBook.committeeDate&&isCongress(x)?'<h3>国会委员会</h3><p>尚无已核实的委员会任职资料。</p>':'')+
   '<p>'+link(x.url,'任职资料')+'　'+link(x.wiki,'人物履历')+'</p>'+
   '<h3>相关人物</h3><p><small>点姓名查看双方的公开联系。仅反映任职、地区和党派交集，不代表私人关系或投票立场。</small></p>'+
   block(x.office?'同一国家':'同州或辖区',local)+block(x.office?'机构或欧洲政治归属相同':'共同任职委员会',others)+(!neighbors.length?'<p>暂无可匹配的任职交集。</p>':'')+'</div>');
  const root=$('detail').querySelector('.personInfo');
  for(const jump of root.querySelectorAll('[data-jump]'))jump.onclick=()=>root.querySelector(jump.dataset.jump).scrollIntoView({block:'start'});
  drawNetwork(root.querySelector('.network'),x,neighbors);
  const slot=root.querySelector('.cnPanel');
  loadBallots().then(()=>drawStance(slot,x)).catch(()=>{slot.textContent='涉华记录暂不可用'});
  showRecords(root.querySelector('.records'),x);
  if(isCongress(x)&&roster===all){
   root.querySelector('.openPortfolio').onclick=()=>openPortfolio(x);
   root.querySelector('.latestPortfolio').onclick=()=>openActivity(x);
   root.querySelector('.recentPortfolio').onclick=()=>openActivity(x,null,true);
  }
  bindCompare(x);
  for(const b of $('detail').querySelectorAll('[data-person]'))b.onclick=()=>profile(roster.find(y=>y.id===b.dataset.person),x);
 }
 const fullKey=name=>name.trim().split(/\s+/).map(normal).sort().join('|');
 function findPerson([name,p,st,id],euro,k){
  if(!euro&&id)return all.find(x=>x.id===id);
  if(euro){
   const hits=all.filter(x=>x.mep&&fullKey(x.name)===fullKey(name));
   return hits.length===1?hits[0]:null;
  }
  const n=normal(name);
  const found=all.filter(x=>(x.code?.slice(0,2)===st&&x.role===(k.startsWith('h')?'众议员':'参议员'))&&[x.name,x.alias].some(a=>a&&normal(a)===n));
  return found.length===1?found[0]:null;
 }
 function attach(r,euro){
  if(r[2]==='rin'||!r[6].length)return;
  const slot=$('pLinks');
  load().then(()=>{if(!slot)return;for(const a of r[6]){
   const x=findPerson(a,euro,r[2]);if(!x)continue;
   const b=document.createElement('button');b.className='personLink';b.textContent='查看 '+heading(x)+' 的履历与关系 ›';b.onclick=()=>profile(x);slot.append(b);
  }}).catch(()=>{});
 }
 function reset(){
  selected='';for(const id of ['pCohort','personQ','pArea','pParty','pGroup','pChina'])$(id).value='';filter();
 }
 function help(){
  modal('政治人物 · 资料口径','<div class="uDetail"><h3>美国</h3><p>在任两院以官方名册为准，预编名单按选举结果与未届满的参议席位整理，转院按个人编号保留过往表决。州长限五十州。众议院非投票代表另列。国会任期按年份合并连续届次，委员会按公开成员表归纳，可能滞后于人员变更。蓝色为民主党，红色为共和党。</p><h3>欧洲</h3><p>欧盟机构列欧洲理事会主席、欧洲议会议长和欧洲央行行长。欧委会主席与外交高级代表计入欧委会。议会列常设委员会和分委会主席。成员国列欧洲理事会各国代表，并补充法国、立陶宛与罗马尼亚总理。</p><p>欧洲政党、议会党团及政治家族分开理解。颜色按欧洲归属粗分，不能用于推断个人立场。名册定期比对，履历与党派由人工整理，变动需复核。</p><h3>来源</h3><p>美国中文名参考 Wikidata 并补充音译，履历为中文摘要，详情保留英文资料。国会履历和委员会资料参考 UnitedStates/congress-legislators。任前经历、学历和部分党籍摘编自各人物及名单所链接的英文维基百科，改编文本按 '+link(catalog.urls.ccBySa,'CC BY-SA 4.0')+' 提供。名单链接见表尾，条目历史列出贡献者。</p></div>');
 }
 async function show(id){
  $('personBody').hidden=true;
  $('activityPanel').hidden=!['positions','trades'].includes(id);
  if(!$('activityPanel').hidden){eu=false;return showActivity(id)}
  if(id==='ranking'){eu=false;activityMode='ranking';return showRanking()}
  if(id==='holdings'){eu=false;return showStocks()}
  const europe=id==='people-eu';eu=europe;
  const title=europe?'欧洲政治人物':'美国政治人物';
  document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
  $('help').onclick=help;$('export').disabled=true;$('personBody').hidden=true;
  $('asof').textContent='正在读取人物名册…';
  try{await load()}catch{$('asof').textContent='人物名册加载失败，请刷新重试。';return}
  if($('personArea').hidden||!$('activityPanel').hidden||!$('holdings').hidden||!$('ranking').hidden||europe!==eu)return;
  const b=window.PEOPLE;
  $('pCongress').hidden=eu;
  if(!eu)congressMenu('pTerm',$('pTerm').value||new URLSearchParams(location.search).get('congress'));
  function setRoster(){
   const book=eu?b:congressBook($('pTerm').value);
   rows=eu?b.eu:book.rows;
   cohorts=eu?new Map():congressCohorts(book.congress);
   $('pCohort').hidden=!cohorts.size;
   $('pGroup').hidden=false;
   $('pScope').textContent=eu?'':congressNote(book)+(book.preview?' 州长见在任名册。':'')+(book.committeeDate?' 委员会截至 '+book.committeeDate+'，已收录参院民主党团委员和众院两党已公布的负责人。未公布席位暂缺，莫里森按候任委员列示。':'');
   for(const x of rows)x.search=normal([x.name,x.zh,x.bio,x.degrees,x.alias,x.last,x.area,x.code,party(x),office(x),x.bloc,x.prior,x.edu,...keys(x).map(committee),...keys(x).map(k=>b.committees[k])].join(' '));
   $('asof').textContent=(book.preview?'预编名单核对 ':'名单检查（北京） ')+book.checked+(eu?'　·　履历整理 '+b.review:book===b?'　·　众院名册 '+b.houseDate:'');
   $('pNote').textContent=(book===b&&Date.parse(b.checked.replace(' ','T')+'+08:00')<Date.now()-48*3600000?'名册超过 48 小时未刷新，请核对来源。 ':'')+(eu?'覆盖欧盟 27 国。欧委会主席归入欧委会，党派下方标注欧洲政治家族或党团。'+(rows.some(x=>x.check)?'部分任职待复核。':''):(book.preview?'':('众议院空缺 '+book.vacant.length+' 席 '+book.vacant.join('、')+'。'))+'支持中英文检索，点击姓名查看关系图、提案与表决。');
   $('pNote').textContent+=' ¹ 涉华施压议案净分，仅反映所列样本。点击人物查看计分依据，不宜跨院比较。';
   const sources=eu?[['ec','欧委会'],['euc','欧洲理事会成员'],['comm','欧委会党派'],['chairs','议会委员会'],['leaders','政府首脑']]:[['house','众议院'],['sen','参议院'],['nga','州长协会'],['mem','国会履历'],['cm','委员会名册'],['hlist','众院背景'],['slist','参院背景'],['gov','州长履历']];
   $('pFoot').innerHTML='<strong>数据来源</strong><div class="sourceList">'+(book.preview?Object.entries(book.sources).map(([label,url])=>link(url,label)):sources.map(([k,label])=>link(b.sources[k],label))).join('')+Object.entries(book.committeeSources||{}).map(([key,url])=>link(url,cmSources[key])).join('')+link(catalog.urls.ccBySa,'维基百科改编 CC BY-SA 4.0')+'</div>';
   setMenu('pArea',eu?'全部国家':'全部州与辖区',rows.map(x=>x.area));
   setMenu('pParty','全部党派',rows.map(party));
   if(eu)setMenu('pGroup','全部欧洲归属',rows.map(x=>x.bloc));
   else setMenu('pGroup','全部委员会',rows.flatMap(keys),committee);
   $('export').disabled=false;
   $('export').onclick=()=>saveCsv([['名册','成员变动','中文名','原名','别名','职务','地区','党派','欧洲归属','涉华施压净分','计分议案','样本说明','履历','教育','委员会','来源'],...filtered.map(x=>[eu?'欧洲':x.role==='州长'?'州长':'第'+book.congress+'届'+(book.preview?'预编':''),cohorts.get(x.id)||'',x.zh||x.alias||'',x.name,x.alias||'',office(x),district(x),party(x),x.bloc||'',assessment(x)?.n?assessment(x).score:'',assessment(x)?.n||0,assessment(x)?.label||'',[...x.history||[],x.bio,x.prior].join(' / '),[x.degrees,x.edu].filter(Boolean).join(' / '),(x.groups||[]).map(([k,t])=>committee(k)+' · '+cmTitle(t)).join(' / '),x.url])],title+'.csv');
   reset();
  }
  $('pTerm').onchange=setRoster;
  setRoster();
  $('personBody').hidden=false;
  $('pChina').disabled=!window.LAWBOOK;
  if(!window.LAWBOOK)loadBallots().then(()=>{
   if($('activityPanel').hidden&&$('holdings').hidden&&$('ranking').hidden&&!$('personArea').hidden&&europe===eu){$('pChina').disabled=false;filter()}
  }).catch(()=>{$('pNote').textContent+=' 涉华评分数据未加载，请重试。'});
 }
 $('pStats').onclick=e=>{const btn=e.target.closest('[data-role]');if(btn){selected=btn.dataset.role;filter()}};
 for(const id of ['pCohort','personQ','pParty','pGroup','pArea','pChina'])$(id).oninput=filter;
 $('pReset').onclick=reset;
 async function fromIrt(id){
  const slot=$('irtNames');
  try{await load();if(!slot||slot!==$('irtNames'))return;
   const x=all.find(y=>y.id===id);
   if(x)profile(x);else modal('资料暂缺','当前名册未匹配到此议员。');
  }catch{modal('资料暂缺','当前无法读取议员资料。')}
 }
 return {show,attach,fromIrt};
})();
