const techTitle={alignment:'总统党派与参众两院',partyforecast:'国会压力 · 分党预测',signals:'对华科技管制 · 预期与实际',discretion:'S.6088 · 行政自由裁量权',controls:'美国对华科技管制',hawk:'对华科技管制鹰派指数',pressure:'国会压力与行政管制强度',gap:'国会与行政部门政策分歧'};
const listNames={EL:'实体清单',UVL:'未经核实名单',MEU:'军事最终用户',CMIC:'涉军工复合体企业',DPL:'被拒绝人员'};
const partyText={R:'共和党',D:'民主党',RD:'两党',I:'独立人士','':'归属未核实'};
const nums=items=>'<div class="nums">'+items.map(([a,b])=>'<div>'+esc(a)+'<b>'+esc(String(b))+'</b></div>').join('')+'</div>';
const techLink=(url,label)=>/^https:\/\//.test(url)?link(url,label):'';
const committeeUrl=catalog.urls.letters,screenUrl=catalog.urls.screening;
const howTech='<h3>口径与来源</h3><p>行政端使用 '+link(screenUrl,'商务部 CSL')+' 当前名录和 '+link(catalog.urls.bis,'BIS 联邦公报')+'。名单以地址国家代码筛选，包含港澳，按记录计数。名单用途不同，许可、证券投资和最终用途限制须分别核对。</p><p>国会端汇总 2018 年以来的 '+link(catalog.urls.hearings,'GovInfo 听证记录')+'、议员与委员会公开信，并从 '+link(committeeUrl,'众院中国问题特别委员会')+' 的函件、调查报告和听证目录按科技词筛选，补查参院银行、商务、国土安全与政府事务等委员会、议员公开信和听证全文。新增参院银行、商务委员会听证和银行委员会两党新闻页按日筛查，其他参院来源为历史补录。含涉及出口管制、投资审查和技术安全的综合听证。按网址去重，听证采用召开日，函件优先使用公开日。部分更早听证在事后才公布全文。党派按标题、摘要中的议员名、党籍或 bipartisan 字样归类，未核实归属只计入总压力。跨机构重复、漏抓及委员会选样偏差均可能影响结果。</p><p>样本计量监督活动和清单扩张。行政清单存量、放松措施和许可个案不计入扩张分数。议员投票样本与新增规则方向须人工复核。所有指数均为本站研究口径。</p>';
let tReady;
async function showTech(id){
 const title=techTitle[id];document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
 $('export').hidden=true;$('help').onclick=()=>modal('科技管制 · 数据说明','<div class="uDetail">'+howTech+'</div>');
 $('asof').textContent='正在读取官方记录与样本…';
 if(!tReady)tReady=Promise.all(['techdata','people','laws'].map(loadData));
 try{await tReady}catch{tReady=null;$('asof').textContent='数据加载失败，请重试';return}
 if($(id).hidden||$('techArea').hidden)return;
 const a=window.TECH;
 $('asof').textContent='北京核对时间　清单 '+a.cslTime+' · 公报 '+a.frTime+' · 监督目录 '+a.eventsTime+' · 参院目录 '+(a.senateTime||'2026-12-19')+(a.failed.length?' · 部分源沿用上次记录 '+a.failed.join(' / '):'');
 for(const k in techTitle)$(k).replaceChildren();
 if(id==='discretion')return plLaw(a);
 if(id==='signals')return plSignals(a);
 if(id==='alignment')return agView(a);
 if(id==='partyforecast')return pfView(a);
 if(id==='controls')return controlView(a);
 const book=window.LAWBOOK.bills;
 const bills=[...book.rows,...book.archive].filter(r=>book.china?.[r[0]]?.code.startsWith('科技')).map(r=>({r,code:book.china[r[0]].code.split('|'),sign:book.china[r[0]].cosign}));
 if(id==='hawk')return hawkView(a,bills);
 panelView(id,a);
}
function controlView(a){
 $('controls').innerHTML='<div class="panel"><h3>限制名单 · 中国内地及港澳</h3>'+nums(Object.entries(listNames).map(([k,v])=>[v,a.csl.filter(r=>r[1]===k).length]))+
 '<p>按地址代码筛选，已剔除列有截止日且到期的记录。可能有多条记录对应同一主体。EL、UVL、MEU 与 DPL 涉及出口合规，CMIC 涉及证券投资。列名不代表全面禁止交易。'+link(screenUrl,'下载官方清单')+'</p><details><summary>其他行政部门与管制范围</summary><p>'+link(catalog.urls.treasury,'财政部 · 对外投资安全')+'　关注半导体、微电子、量子与人工智能领域的投资禁止及申报要求。</p><p>'+link(catalog.urls.justice,'司法部 · 数据安全计划')+'　关注大规模敏感个人数据和政府相关数据交易限制。</p><p>'+link(catalog.urls.fcc,'联邦通信委员会 · Covered List')+'　关注通信及视频监控设备与服务。另见 '+link(catalog.urls.defense,'国防部门 · 1260H 中国军事企业名录')+'。上述专题链接供查阅，未计入 BIS 强度指数。</p></details></div>'+
 '<div class="panel"><div class="tool"><select id="ctView"><option>当前清单</option><option>规则与变动</option></select><input type="search" id="ctQ" placeholder="英文名称、别名、公告号或摘要"><select id="ctKind"></select><select id="ctRegion"><option value="">所有地区</option><option value="CN">中国内地</option><option value="HK">香港</option><option value="MO">澳门</option></select></div><p id="ctInfo"></p><div id="ctRows"></div></div>';
 function render(reset=false){
  const list=!$('ctView').selectedIndex,raw=list?a.csl:a.fr.concat(a.frHistory||[]);
  if(reset){$('ctKind').replaceChildren();option('ctKind','','全部类型');for(const k of new Set(raw.map(r=>r[1])))option('ctKind',k,list?listNames[k]:k)}
  $('ctRegion').hidden=!list;
  const q=$('ctQ').value.toLowerCase().trim(),kind=$('ctKind').value;
  const rows=raw.filter(r=>(!kind||r[1]===kind)&&(!list||r[3].includes($('ctRegion').value))&&r.join(' ').toLowerCase().includes(q));
  $('ctInfo').textContent=rows.length+' 条 · '+(list?'日期取清单起始字段。点开查看别名和许可条款。':'2018 年以来 BIS 对华科技规则样本，另列部分半导体、车联网和关联实体规则，适用范围以原文为准。日期为公布日，含调整及移除。');
  table('ctRows',list?['清单起始日','类别','名称','地区','公报引文']:['公布日','类别','规则','公报编号'],rows,r=>[r[0]||'—',list?listNames[r[1]]:r[1],esc(r[2]),esc(r[3]),...(list?[esc(r[5]||'—')]:[])],r=>modal(list?listNames[r[1]]:r[1],'<div class="uDetail"><h2>'+esc(r[2])+'</h2><p>'+esc((r[0]||'未列日期')+' · '+r[3])+'</p>'+(list?['别名','公报引文','许可要求','许可政策','截止日'].map((s,i)=>'<h3>'+s+'</h3><p>'+esc(r[i+4]||'请核对原清单')+'</p>').join('')+link(screenUrl,'官方清单与检索入口'):'<p>'+esc(r[4])+'</p>'+techLink(r[5],'联邦公报原文'))+'</div>'));
 }
 $('ctView').onchange=()=>{$('ctQ').value='';render(true)};
 for(const k of ['ctQ','ctKind','ctRegion'])$(k).oninput=()=>render();render(true);
}
/*ballots.js*/
function hawkView(a,bills){
 const params=new URLSearchParams(location.search),person=params.get('person');
 const bands=['全部','低于 40','40 至不足 50','50 至不足 60','60 至不足 70','70 及以上','无资料'];
 let band=0;
 function scoreBand(r){
  if(r.speech==null)return 6;
  const v=techNumber(r.speech);
  return v<40?1:v<50?2:v<60?3:v<70?4:5;
 }
 const plans=bills.filter(b=>b.code.length===2&&!['已成法','未通过或终止'].includes(b.r[3]));
 $('hawk').innerHTML='<div class="panel"><h3>对华科技立场 · 投票、言论与综合指数</h3><div class="tool"><select id="hTerm" aria-label="国会届次"></select><select id="hCohort" aria-label="议员变动"><option value="">全部议员</option><option>新增</option><option>转院</option><option>留任</option></select><select id="hMode" aria-label="计分范围"><option value="base">默认 · 全院与委员会</option><option value="floor">仅全院政策表决</option><option value="wide">扩展 · 含间接与程序信号</option></select><select id="hSpeech" aria-label="言论口径"><option value="all">言论与主张 · 联署降权</option><option value="words">排除法案主提与联署</option></select><select id="hPlan"  aria-label="拟议政策"><option value="">全部科技管制政策</option></select></div><p id="hRoster"></p><p id="hExplain"></p><div id="hStats"></div><div id="hBands" role="group" aria-label="按言论分筛选"></div><p id="hCoverage"></p><p id="vNote"></p><details><summary>查看三项指数的算法与局限</summary>'+
 '<p><b>言论鹰派指数</b>　先给每条主张标注方向分。整体技术脱钩 100，特定行业或产品禁限 85，政府采购、许可或特定场所限制 75，审查追责 65，强调技术竞争 60，强调合作或反对竞赛 40，反对特定限制方案或要求延期 25，明确要求撤销禁令 0。具体分值体现本站的研究判断。</p>'+
 '<p>直接表态与主提权重为 1，联署为 0.5。同案既有直接表态又有署名时优先使用表态。同主题先加权平均，主题总权重最多为 1。为降低单条材料的影响，加入一份 50 分的基准，再求加权平均。例如仅联署一项方向分为 85 的议案，言论指数为（85 × 0.5 + 50）÷ 1.5 = 61.7。无材料留空。相同证据同分，未署名不代表反对。</p>'+
 '<p><b>综合鹰派指数</b>　投票占 2/3，言论占 1/3。综合时排除已计入个人投票的同案表态和署名，重算言论分。仅一项有依据时直接采用该项。权重与分档为研究假设，单条表态、面向外国对手的主张和一般技术竞争表态的解释力有限。合作倡议不代表反对具体限制。三项指数均为 0–100 分，不代表投票概率。</p>'+
 '<p><b>同组参考</b>　两项均缺时，另列同届、同院、同党且有投票记录者的投票均值，至少 10 人。基于本页投票口径、筛选前的名册计算。它无法识别个人差异，不计入个人排名或均值。资料未覆盖全部发言，未表态留空。所选议案偏重限制措施，主提与联署能观察到支持，未署名不代表反对，言论均值可能偏高。</p>'+
 '<p><b>投票鹰派指数</b> = 100 × 支持票 / 有效票。默认计入政策方向可判读的全院表决，以及委员会是否报出法案的点名表决。包含以外国对手为对象的限制、外资审查、拨款条件、谈判指示和预算修正案等代理指标。同人同案优先全院票。扩展模式加入间接和程序信号，搁置动议按反向计分。缺席、未表态、仅供记录的代理票和口头表决不计分。</p><p>所选提案支持倾向分 = 100 ×（加权支持 + 1）/（加权有效 + 2），同领域权重 2，其他为 1。无票不估计。跨届按议员身份合并，不能解读为通过概率。参院样本仍少，尤其是未参加相关委员会的议员。</p></details></div>'+
 '<div class="panel"><div class="tool"><input id="hQ" placeholder="议员姓名、州或选区"><select id="hRole"><option value="">两院</option><option>众议员</option><option>参议员</option></select><select id="hParty"><option value="">全部党派</option><option value="D">民主党</option><option value="R">共和党</option><option value="I">独立人士</option></select><select id="hScope" aria-label="证据覆盖"><option value="">全部证据类型</option><option value="noVote">无投票记录</option><option value="onlySpeech">无票但有言论或主张</option><option value="speech">有言论或主张</option><option value="sign">仅有联署</option><option value="direct">有个人依据</option><option value="missing">缺少个人证据</option></select><select id="hSort" aria-label="排序指标"><option value="both">双项齐全优先</option><option value="combined">综合指数优先</option><option value="ratio">投票指数优先</option><option value="speech">言论指数优先</option><option value="n">票数优先</option><option value="score">支持倾向分优先</option></select><select id="hMin"><option value="0">全部样本</option><option value="1">至少 1 票</option><option value="2">至少 2 票</option><option value="3">至少 3 票</option></select><label><input type="checkbox" id="hPeers" checked> 显示同组参考</label></div><div id="hRows"></div></div>'+
 '<div class="panel"><h3>逐票核对 · 哪些表决进入指数？</h3><p>原 83 次关联记名表决由法案号匹配。复核后，12 次计入默认指数，39 次是程序表决，20 次是综合法案，9 次非专项，3 次仅作间接信号。原指数的 13 次中有 10 次来自此表，其余 3 次是另查的参院决议和修正案。复核新增两项众院政策票，涉及中国物流平台和电信设备。另补查委员会、修正案及综合法案。新票需核实方向后计分。</p><div class="tool"><select id="vScope"><option value="">全部核对记录</option><option value="old">原 83 次关联表决</option><option value="prev">原指数 13 次</option><option value="core">现默认计分</option><option value="out">默认排除</option></select><select id="vHouse"><option value="">两院</option><option>参院</option><option>众院</option></select><select id="vGroup"><option value="">全部分类</option></select><input type="search" id="vSearch" placeholder="年份、法案号或表决事项"></div><p id="vSize"></p><div id="vRows"></div></div>';
 voteAudit(a);
 for(const b of plans)option('hPlan',b.r[0],b.r[0]+' · '+b.code[1]);
 function draw(){
  const book=congressBook($('hTerm').value),cohorts=congressCohorts(book.congress);
  const members=book.rows.filter(x=>['众议员','参议员'].includes(x.role));
  $('hCohort').hidden=!cohorts.size;
  if(!cohorts.size)$('hCohort').value='';
  const pool=ballotPool(a,$('hMode').value),sen=pool.filter(v=>v[6]==='参院').length;
  $('asof').textContent='第 '+book.congress+' 届 · '+(book.preview?'预编名单':'名册')+'核对 '+book.checked+'　·　最新计分表决 '+(pool[0]?.[0]||'无');
  $('hRoster').textContent=congressNote(book)+' 仅统计有表决权的两院议员，按本人历史记录跨届、跨院计分。言论与政策主张核对至 '+(a.positions?.checked||'暂无数据')+'。';
  $('vNote').textContent='计分范围共 '+pool.length+' 次 · 参院 '+sen+' 次 · 众院 '+(pool.length-sen)+' 次。参院委员会表决只覆盖委员。页面下方可核对完整表决库。';
  const plan=plans.find(b=>b.r[0]===$('hPlan').value),q=$('hQ').value.trim().toLowerCase();
  const domain=!plan?'':/软件|应用程序/.test(plan.code[1])?'软件':/采购|光收发器|电脑/.test(plan.code[1])?'设备':'';
  $('hExplain').textContent=plan?plan.code[1]+'。'+(domain?'提高'+domain+'类表决的权重。':'无同领域直接投票，沿用一般科技管制倾向。'):'点击议员查看原始出处、逐票记录及计分依据。默认优先展示有投票和独立言论依据的议员。下方可按言论分筛选。';
  const scored=techScores(members,pool,domain,a.positions,$('hSpeech').value==='words');
  const matches=[],scope=$('hScope').value,peers=$('hPeers').checked;
  for(const result of scored){
   const {x,n,speech,combined}=result;
   if($('hCohort').value&&cohorts.get(x.id)!==$('hCohort').value)continue;
   if($('hRole').value&&x.role!==$('hRole').value||$('hParty').value&&x.party!==$('hParty').value||![x.name,x.zh,x.alias,x.code,x.area].join(' ').toLowerCase().includes(q))continue;
   if(n<+$('hMin').value||scope==='noVote'&&n||scope==='onlySpeech'&&(n||speech==null)||
      scope==='sign'&&result.sources!=='仅联署'||scope==='speech'&&speech==null||scope==='missing'&&combined!=null||scope==='direct'&&combined==null)continue;
   const role=plan?.r[6].some(p=>p[3]===x.id)?'主提':plan?.sign[x.id]?'联署':'—';
   matches.push({...result,role});
  }
  const counts=bands.map(()=>0);
  for(const r of matches)counts[scoreBand(r)]++;
  counts[0]=matches.length;
  $('hBands').innerHTML='<b>言论分布</b>'+bands.map((title,i)=>'<button type="button" data-band="'+i+'" aria-pressed="'+(i===band)+'">'+title+' <strong>'+counts[i]+'</strong></button>').join('');
  const rows=band?matches.filter(r=>scoreBand(r)===band):matches;
  const both=$('hSort').value==='both',key=both?'combined':$('hSort').value;
  const rank=r=>both&&r.n&&r.independent!=null?1:0;
  rows.sort((a,b)=>rank(b)-rank(a)||(b[key]??-1)-(a[key]??-1)||b.n-a.n||b.evidence.length-a.evidence.length);
  const covered=rows.filter(r=>r.n),speechOnly=rows.filter(r=>!r.n&&r.speech!=null);
  const missing=rows.filter(r=>r.combined==null).length;
  $('hStats').innerHTML=nums([['筛选议员',rows.length],['有票 / 无票',covered.length+' / '+(rows.length-covered.length)],
   ['有言论或主张',rows.filter(r=>r.speech!=null).length],['无票但有主张',speechOnly.length],['缺少个人证据',missing],
   ['投票均值',techAverage(rows,'ratio')],['言论均值',techAverage(rows,'speech')],['综合均值',techAverage(rows,'combined')]]);
  $('hCoverage').textContent=['众议员','参议员'].map(role=>{
   const group=rows.filter(r=>r.x.role===role);
   return group.length?role+'有个人依据 '+group.filter(r=>r.combined!=null).length+' / '+group.length+' 人':'';
  }).filter(Boolean).concat('各列按有相应证据的议员等权计算，不含同组参考。两院表决议题不同，宜分院查看。').join('　·　');
  const basis=r=>!peers&&r.peer!=null?'缺少个人证据':r.basis;
  function detail(r){
   const words=r.evidence.map(e=>'<article class="techEvidence"><b>'+esc(e.topic)+' · 方向分 '+e.score+'</b>　'+esc(e.kind)+' × '+(e.kind==='联署'?'0.5':'1')+' · '+esc(e.day)+
    '<p>'+esc(e.summary)+(e.overlap?' 同案已有个人投票，综合分不再重复计入。':'')+'</p>'+link(e.url,e.ref||'表态出处')+'</article>').join('');
   const note=r.peer!=null&&peers?'同组参考 '+techNumber(r.peer)+' 分，取本届同院同党 '+r.peerN+' 名有票议员的投票指数均值。没有可核实的个人证据，不参与综合排名及均值。':
    r.combined==null?'当前口径缺少个人证据。':r.basis+' · 综合 '+techNumber(r.combined)+' 分。'+
    (r.n&&r.independent!=null?'投票 '+techNumber(r.ratio)+' 分占 2/3，剔除同案署名后的言论 '+techNumber(r.independent)+' 分占 1/3。':'仅采用有独立证据的一项。');
   const parts=r.estimate.parts;
   const calculation=parts.length?'<p>'+esc(r.sources)+' · '+parts.map(p=>esc(p.topic)+' '+techNumber(p.value)+' × '+p.units).join('，')+
    '。加上 50 分基准一份，总权重 '+(r.estimate.weight+1)+'，加权平均得 '+techNumber(r.speech)+' 分。</p>':'';
   modal(r.x.zh||r.x.name,'<div class="uDetail"><h3>'+esc(r.x.name+' · '+r.x.code)+'</h3><p>'+note+'</p>'+
    (r.evidence.length===1?'<p>仅一条言论或政策主张，样本有限。</p>':'')+'<h3>言论与政策主张 · '+techNumber(r.speech)+'</h3>'+calculation+(words||'<p>暂未收录可判定方向的公开材料，不能据此判断为中立。</p>')+
    '<h3>投票依据 · '+techNumber(r.ratio)+'</h3>'+(r.n?'':'<p>本口径无有效投票。</p>')+
    pool.map(v=>'<p>'+v[0]+' · '+v[6]+' · '+v[5]+' · '+(['反对','赞成'][v[4][r.x.id]]||(v[10].includes(r.x.id)?'代理票 · 不计':'无有效票'))+
     (v[4][r.x.id]!=null&&!r.votes.includes(v)?' · 已采用全院票':'')+'　'+link(v[3],v[1])+'</p>').join('')+
    (plan?'<p>'+link('?bill='+encodeURIComponent(plan.r[0])+'#laws-us',plan.r[0]+' '+plan.code[1])+' · '+r.role+' · 提案支持倾向分 '+(r.score??'—')+'</p>':'')+'</div>');
  }
  const headers=['议员','党派 / 选区','投票鹰派指数','言论鹰派指数','综合鹰派指数','计分依据'];
  if(plan)headers.push('倾向 / 署名');
  table('hRows',headers,rows,r=>[
   '<b>'+esc(r.x.zh||r.x.name)+'</b><small>'+esc(r.x.name)+'</small>',
   esc((partyText[r.x.party]||r.x.party)+' · '+r.x.code)+'<small>'+esc([r.x.role,cohorts.get(r.x.id)].filter(Boolean).join(' · '))+'</small>',
   techNumber(r.ratio)+'<small>'+(r.n?'支持 '+r.y+' / 反对 '+(r.n-r.y):'无有效票')+'</small>',
   techNumber(r.speech)+'<small>'+(r.evidence.length?r.sources+' · '+r.evidence.length+' 条':'暂无依据')+'</small>',
   '<b class="composite">'+techNumber(r.combined)+'</b>',
   esc(basis(r))+(peers&&r.peer!=null?'<small>约 '+techNumber(r.peer)+' 分 · 低置信度</small>':''),
   ...(plan?[(r.score??'—')+' / '+r.role]:[])
  ],detail);
  $('export').hidden=false;$('export').disabled=!rows.length;
  $('export').onclick=()=>saveCsv([['国会','姓名','英文名','党派','院别','选区','投票口径','言论口径','支持票','反对票','投票鹰派指数','言论鹰派指数','综合鹰派指数','计分依据','同组参考值','同组样本数','言论及主张条数','言论来源类型','主题有效权重','公开资料','所选提案','提案支持倾向分','署名'],
   ...rows.map(r=>[book.congress,r.x.zh,r.x.name,partyText[r.x.party],r.x.role,r.x.code,$('hMode').selectedOptions[0].text,$('hSpeech').selectedOptions[0].text,r.y,r.n-r.y,
    ...[r.ratio,r.speech,r.combined].map(v=>v==null?'':techNumber(v)),basis(r),peers&&r.peer!=null?techNumber(r.peer):'',peers?r.peerN:'',r.evidence.length,r.sources,r.estimate.weight,
    r.evidence.map(e=>[e.day,e.kind,e.topic,'方向分'+e.score,e.summary,e.overlap?'同案不重复计入综合分':'',e.url].join(' ')).join(' | '),plan?.r[0],plan?r.score:'',r.role])],'第'+book.congress+'届议员科技立场.csv');
 }
 congressMenu('hTerm',params.get('congress'));
 if(person){
  let direct=congressBook($('hTerm').value).rows.find(x=>x.id===person||x.electionId===person);
  if(!direct){
   const book=[window.PEOPLE,window.PEOPLE.alternate].find(b=>b?.rows.some(x=>x.id===person));
   if(book){$('hTerm').value=book.congress;direct=book.rows.find(x=>x.id===person)}
  }
  if(direct)$('hQ').value=direct.name;
 }
 for(const k of ['hTerm','hCohort','hMode','hPlan','hQ','hParty','hMin','hRole','hSpeech','hSort','hScope','hPeers'])$(k).oninput=()=>{if(k!=='hSort'&&k!=='hPeers')band=0;draw()};
 $('hBands').onclick=e=>{
  const btn=e.target.closest('[data-band]');if(!btn)return;
  band=+btn.dataset.band===band?0:+btn.dataset.band;draw();
  $('hBands').querySelector('[aria-pressed=true]').focus({preventScroll:true});
 };
 draw();
}
function techEvents(a){
 const weights={'听证会':1,'调查函':1,'调查报告':2,'立法监督':2,'传票':3};
 const oversight=new Map([...a.historyEvents,...a.events,...(a.senateEvents||[])].map(r=>[r[4].replace(/\/$/,''),r]));
 const events=[...oversight.values()].map(([day,kind,title,p,url])=>({day,kind,title,p,url,w:weights[kind]}));
 for(const r of a.fr.concat(a.frHistory))events.push({day:r[0],kind:r[1],title:r[2],url:r[5],w:r[1]==='清单新增'?1:0});
 const bills=new Map(a.bills.map(r=>[r[5],r]));
 for(const r of [...(a.policy?.extraBills||[]),...(window.LAWBOOK.bills.tech||[])])if(!bills.has(r[5]))bills.set(r[5],r);
 for(const [day,ref,title,p,url,key,restrict,words,name,law,direct,first] of bills.values()){
  const note=[name,first!==title?first:'',words,direct?'命中涉华词':'扩展筛选 · 可能涉及外国对手或关注国',law?'已成法':''].filter(Boolean).join(' · ');
  events.push({day,kind:restrict?'限制性提案':'法案候选',title:ref+' · '+title,url,note,p,w:0});
 }
 for(const [day,kind,title,url] of a.actions)events.push({day,kind,title,url,w:0});
 for(const v of [...a.samples,...(a.otherVotes||[])])events.push({day:v[0],kind:a.samples.includes(v)?'鹰派指数表决':'其他记名表决',title:v[1],url:v[3],note:v[5]+' · '+voteWhy(v),w:0});
 for(const e of events)e.chamber=voteSource(e.url);
 return events;
}
function monthsTech(a,span,chamber=""){
 const series=[],stop=[a.eventsTime,a.frTime,window.LAWBOOK.checkedBJ].sort()[0].slice(0,7);
 const events=techEvents(a).filter(e=>!chamber||!e.w||e.p===undefined||e.chamber===chamber);
 for(let i=0;i<600;i++){
  const month=new Date(Date.UTC(2018,i,1)).toISOString().slice(0,7);if(month>stop)break;
  const raw=events.filter(e=>e.day.startsWith(month)),all=series.slice(Math.max(0,i-span+1)).flatMap(r=>r.raw).concat(raw);
  const sum=fn=>all.reduce((n,e)=>n+(fn(e)?e.w:0),0),x=sum(e=>e.p!==undefined),r=sum(e=>e.p?.includes('R')),d=sum(e=>e.p?.includes('D')),j=sum(e=>e.p==='RD'),admin=sum(e=>e.kind==='清单新增');
  const score=(v,base)=>Math.round(1000*v/(v+base*span))/10,C=score(x,2),A=score(admin,2/3),gap=+(C-A).toFixed(1);
  series.push({month,raw,all,C,A,gap,R:score(r,2),D:score(d,2),joint:r+d-j?Math.round(100*j/(r+d-j)):null,x,admin,partial:month===stop,first:i<span-1});
 }
 return series.filter(r=>!r.first);
}
/*inference.js*/
/*policy_math.js*/
/*policy_ui.js*/
/*party_model.js*/
/*party_ui.js*/
/*alignment_model.js*/
/*alignment_ui.js*/
function policyChart(series,keys){
 const palette={E:['预期压力','#096f68'],Y:[series.some(r=>r.Y<0)?'实际净管制':'实际收紧','#b55428'],P:['预期 PCA','#5454b1'],Q:['实际 PCA','#ae7310'],C:['国会','#137f78'],R:['共和党','#b64b37'],D:['民主党','#3469bb'],joint:['共识','#8a67ab'],A:['行政','#bb7e18'],gap:['分歧','#215978']};
 const compact=['E','Y','P','Q'].includes(keys[0]),w=Math.max(740,series.length*(compact?9:24)+60),dx=(w-80)/(series.length-1||1),x=i=>42+i*dx,isGap=keys.length===1||keys.includes('Y')&&series.some(r=>r.Y<0),y=v=>isGap?134-v*1.1:236-v*2.14;
 let out='<div class="tool">'+keys.map(k=>'<b style="color:'+palette[k][1]+'">━ '+palette[k][0]+'</b>').join('')+'</div><div id="policyScroll" class="chartScroll"><svg role="img" aria-label="按月指标" style="min-width:'+w+'px;width:100%" viewBox="0 0 '+w+' 277">';
 for(const v of (isGap?[-100,-50,0,50,100]:[0,25,50,75,100]))out+='<path stroke="'+(v?'#dce6eb':'#869aa9')+'" d="M40 '+y(v)+'H'+(w-22)+'"/><text x="7" y="'+(y(v)+4)+'">'+v+'</text>';
 for(const k of keys){
  let last;
  series.forEach((r,i)=>{
   const v=r[k],p=[x(i),y(v)],color=palette[k][1];
   if(v==null){last=null;return}
   if(last)out+='<path d="M'+last+' L'+p+'" stroke="'+color+'" stroke-width="2.3"/>';
   out+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.4" fill="'+color+'"/>';last=p;
  })
 }
 series.forEach((r,i)=>{if(compact?r.month.endsWith('-01'):i%4===0)out+='<text x="'+x(i)+'" text-anchor="middle" y="264">'+r.month+'</text>';
  out+='<rect tabindex="0" class="hoverDay" x="'+(x(i)-dx/2)+'" y="15" width="'+dx+'" height="232" data-i="'+i+'" fill="transparent"><title>'+r.month+' '+keys.map(k=>palette[k][0]+' '+(r[k]==null?'—':+r[k].toFixed(2))).join(' · ')+'</title></rect>'});
 return out+'</svg></div>';
}
function coverageTable(events){
 const columns=['限制性提案','法案候选','鹰派指数表决','其他记名表决','听证会','调查函','调查报告','立法监督','传票','清单新增'];
 const years=[...new Set(events.map(e=>e.day.slice(0,4)))].sort();
 return '<details><summary>逐年样本量与来源范围</summary><div class="scroll"><table class="uTable"><thead><tr>'+['年份',...columns].map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+years.map(y=>'<tr><td>'+esc(y)+'</td>'+columns.map(k=>'<td data-label="'+k+'">'+events.filter(e=>e.day.startsWith(y)&&e.kind===k).length+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p>0 表示该年样本未检出。2018 至 2022 年主要来自 GovInfo 听证记录及议员公开信，2023 年起另纳入众院中国问题特别委员会目录。法案、历史补录和新增清单按各自口径计数。最新年份尚未结束。</p></details>';
}
function panelView(id,a){
 const gap=id==='gap';
 $(id).innerHTML='<div class="panel"><div class="tool"><b>月度观察</b><select id="tSpan"><option value="3">滚动 3 个月</option><option value="1">当月</option><option value="6">滚动 6 个月</option></select><select id="tSource" aria-label="国会压力样本"><option value="">国会压力 · 全部来源</option><option value="参院">压力仅取参院来源</option><option value="众院">压力仅取众院来源</option></select><select id="tMonth"  aria-label="观察月"></select>'+(gap?'':'<select id="tLines"><option>总体与行政</option><option>两党与共识</option></select><button data-view="partyforecast">分党预测</button>')+'</div><div id="tNumbers"></div><div id="policyChart"></div><p>点击图中月份查阅窗口内的原始事件。最后一个月可能不完整。来源筛选只改变监督事件与国会压力，预测目标仍为两院提案和行政新增。</p>'+coverageTable(techEvents(a))+'<details><summary>计分公式与样本范围</summary><p>国会压力 C 按听证、调查函各 1，调查报告、法定监督各 2，传票 3 加总。共和党、民主党分别计入可识别的本党和联名事件。共识 = 两党共同事件权重 / 可辨党派事件权重 × 100，无分母留空。只反映样本内共同参与度。</p><p>行政强度 A 取 BIS 公报中确认有对华 EL 或 UVL 新增的文件数，同一文件多主体只计 1。含增删并行文件，不计撤销、纯修订及待核候选，零分表示未识别到新增。两侧均按 100 × 月均值 /（月均值 + 基准）缩放，国会基准 2，行政基准 2/3，属人为设定，分数对权重敏感。分歧 G = C − A，正值表示国会分数更高。</p>'+howTech+'</details></div>'+
 (gap?'<div class="panel"><h3>分歧扩大之后，行政管制如何变化？</h3><div class="tool"><select id="gapBasis" aria-label="结果口径"><option>净管制（含放松）</option><option>只计新增收紧</option></select><select id="gapType"><option>绝对分歧 |G| 扩大</option><option selected>国会相对行政走强 · G 上升</option></select><select id="gapH"><option value="1">未来 1 个月</option><option value="3" selected>未来 3 个月</option><option value="6">未来 6 个月</option></select></div><div id="plGap"></div><h3>原口径 · 立法及清单事件</h3><div id="gapCompare"></div><p>按月对比上月，分别计算两组在随后完整窗口内至少出现一次指定事件的月份比例。国会端统计提出限制性法案，行政端统计 BIS 清单新增公告。提案不等于成法。剔除未完月和未来窗口不足的月份。</p><details><summary>如何判断显著性和预测力</summary><p>差异为上升组减去其余组。区间与双侧 p 值按线性概率模型和 Newey–West 标准误计算，Bartlett 权重、滞后 6 个月、正态近似。每种分歧定义和滚动期内，对两类事件 × 三个预测期做 Bonferroni 校正，显著性阈值 5%。默认滚动 3 个月、绝对分歧，其他设置供敏感性分析。区间未校正。另按窗口内件数做同口径辅助检验，避免长窗口内每月均有提案时无法比较，按件数检验单独校正。</p><p>逐月回测从 36 个已知结果开始，只使用截至预测月已经走完后续窗口的历史记录，分别用所在组和全样本历史频率预测，均加一平滑。Brier 改善 = 基准均方误差 − 分组均方误差，正值代表加入分歧信号后误差下降。对两者逐期损失差单独做同口径检验。件数预测比较分组和总体历史平均件数，不做平滑，均方误差改善同样是正值较好。回测期内结果恒定时不报告概率改善的显著性。各检验分组校正，未对切换来源等全部探索性选择统一校正。</p></details><p class="warn">回测按事件日回填，历史披露时滞、2023 年起委员会来源扩展及不同阶段覆盖差异都可能影响结果。重叠窗口减少独立信息量。组间关联不等于因果，回测也不代表实时预测表现。</p></div>':'')+
 '<div class="panel"><div class="tool"><b id="eTitle"></b><select id="eScope"><option>当前窗口</option><option>全部历史</option></select><input id="eSearch" type="search" aria-label="检索历史" placeholder="标题、法案号、议员或年份"><select id="eKind"><option value="">全部事件</option></select><select id="eChamber"><option value="">全部来源</option><option>参院</option><option>众院</option></select><select id="eParty"><option value="">全部归属</option><option value="R">共和党参与</option><option value="D">民主党参与</option><option value="RD">两党共同</option></select></div><p id="eInfo"></p><details><summary>样本与计数说明</summary><p>2018 年起筛查 GovInfo 第 115 至 119 届两院法案与联合决议的标题、摘要，覆盖涉华主体和外国对手等间接条款。限制性提案按提出日计，每个案号一次，含不同届、两院平行版本。候选可能只在背景提及，方向未核，不计入收紧事件。历史分类固定，新提案按原始标题同时命中涉华、技术和限制用语初筛。</p><p>记名票按官方表决去重，程序票和综合法案可在鹰派指数页查看分类。来源按发布机构或听证文号标识，跨院联名未必有两条记录。议员指数只用选定点名票。法案归属取主提人，法案和投票均不重复计入国会压力。早年函件、非记名行动与未刊发听证覆盖有限，零值表示本样本未检出。</p></details><div id="eventRows"></div></div>';
 const archive=techEvents(a),count=k=>archive.filter(e=>e.kind===k).length;
 let series;
 function detail(){
  const r=series[$('tMonth').selectedIndex];if(!r)return;
  $('tNumbers').innerHTML=nums([['国会压力',r.C],['共和党',r.R],['民主党',r.D],['两党共识',r.joint??'—'],['行政强度',r.A],['政策分歧',r.gap]]);
  const full=$('eScope').selectedIndex,q=$('eSearch').value.toLowerCase().trim();
  const events=(full?archive:r.all).filter(e=>(!$('eChamber').value||e.chamber===$('eChamber').value)&&(!q||[e.day,e.title,e.note,e.kind].join(' ').toLowerCase().includes(q))&&(!$('eKind').value||e.kind===$('eKind').value)&&(!$('eParty').value||e.p?.includes($('eParty').value))).sort((a,b)=>b.day.localeCompare(a.day));
  $('eInfo').textContent='当前匹配 '+events.length+' 条　·　历史样本含 '+count('限制性提案')+' 件限制性提案、'+count('法案候选')+' 件候选、'+count('听证会')+' 场听证、'+count('调查函')+' 封函件、'+count('清单新增')+' 份新增公告';
  $('eTitle').textContent=full?'2018 年以来':r.month+' 窗口 · 监督权重 '+r.x+' / 新增公告 '+r.admin;
  table('eventRows',['日期','事件','归属','内容','计入指标'],events,e=>[esc(e.day),esc(e.kind),[e.chamber,partyText[e.p]].filter(Boolean).join(' · ')||'—',esc(e.title),e.w?(e.p===undefined?'行政 +':'国会 +')+e.w:e.kind==='限制性提案'?'国会结果':e.kind==='鹰派指数表决'?'议员计分':'仅展示'],e=>modal(e.kind,'<div class="uDetail"><h2>'+esc(e.title)+'</h2><p>'+e.day+' · '+(partyText[e.p]||e.kind)+'</p>'+(e.note?'<p>'+esc(e.note)+'</p>':'')+link(e.url,'查看记录')+'</div>'));
 }
 function test(){
  if(!gap)return;
  plGapView(a,series,+$('gapH').value,!$('gapType').selectedIndex,+$('tSpan').value);
  $('gapCompare').innerHTML=['限制性提案','清单新增'].map(k=>reportTech(series,+$('gapH').value,!$('gapType').selectedIndex,+$('tSpan').value,k)).join('');
 }
 function draw(){
  const sel=$('tMonth'),prev=sel.value;sel.replaceChildren();
  series=monthsTech(a,+$('tSpan').value,$('tSource').value);
  series.forEach(r=>option('tMonth',r.month,r.month+(r.partial?' · 未完':'')));
  sel.value=series.some(r=>r.month===prev)?prev:series.at(-2).month;
  $('policyChart').innerHTML=policyChart(series,gap?['gap']:$('tLines').selectedIndex?['R','D','joint']:['C','A']);
  const box=$('policyScroll');box.scrollLeft=box.scrollWidth;
  box.onclick=e=>{if(e.target.dataset.i!=null){sel.selectedIndex=+e.target.dataset.i;$('eScope').selectedIndex=0;detail()}};
  box.onkeydown=e=>{if(e.key==='Enter')box.onclick(e)};
  if($('eKind').options.length===1)for(const k of new Set(series.flatMap(r=>r.all.map(e=>e.kind))))option('eKind',k,k);
  detail();test()
 }
 $('tSource').onchange=$('tSpan').onchange=draw;if(!gap)$('tLines').onchange=draw;else $('gapBasis').onchange=$('gapH').onchange=$('gapType').onchange=test;
 $('eChamber').onchange=$('eScope').onchange=$('eSearch').oninput=detail;
  $('tMonth').onchange=()=>{$('eScope').selectedIndex=0;detail()};$('eKind').onchange=$('eParty').onchange=detail;draw();
}
