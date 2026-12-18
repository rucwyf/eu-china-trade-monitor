const techTitle={controls:'美国对华科技管制',hawk:'对华科技管制鹰派指数',pressure:'国会压力与行政管制强度',gap:'国会与行政部门政策分歧'};
const listNames={EL:'实体清单',UVL:'未经核实名单',MEU:'军事最终用户',CMIC:'涉军工复合体企业',DPL:'被拒绝人员'};
const partyText={R:'共和党',D:'民主党',RD:'两党',I:'独立人士','':'归属未核实'};
const nums=items=>'<div class="nums">'+items.map(([a,b])=>'<div>'+esc(a)+'<b>'+esc(String(b))+'</b></div>').join('')+'</div>';
const techLink=(url,label)=>/^https:\/\//.test(url)?link(url,label):'';
const committeeUrl='https://chinaselectcommittee.house.gov/media/letters',screenUrl='https://www.trade.gov/consolidated-screening-list';
const howTech='<h3>口径与来源</h3><p>行政端使用 '+link(screenUrl,'商务部 CSL')+' 当前名录和 '+link('https://www.federalregister.gov/agencies/industry-and-security-bureau','BIS 联邦公报')+'。名单以地址国家代码筛选，包含港澳，按记录计数。名单用途不同，许可、证券投资和最终用途限制须分别核对。</p><p>国会端从 '+link(committeeUrl,'众院中国问题特别委员会')+' 的函件、调查报告和听证目录按科技词筛选，另补录部分参院银行委员会函件及传票。按发布网址去重，采用目录日期。党派按标题、摘要中的议员名、党籍或 bipartisan 字样归类，未核实归属只计入总压力。跨机构重复、漏抓及委员会选样偏差均可能影响结果。</p><p>样本计量监督活动和清单扩张。行政清单存量、放松措施和许可个案不计入扩张分数。议员投票样本与新增规则方向须人工复核。所有指数均为本站研究口径。</p>';
let tReady;
async function showTech(id){
 const title=techTitle[id];document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
 $('export').hidden=true;$('help').onclick=()=>modal('科技管制 · 数据说明','<div class="uDetail">'+howTech+'</div>');
 $('asof').textContent='正在读取官方记录与样本…';
 if(!tReady)tReady=Promise.all(['techdata','people','laws'].map((s,i)=>new Promise((resolve,reject)=>{
  if(window[['TECH','PEOPLE','LAWBOOK'][i]])return resolve();
  const el=document.createElement('script');el.src=s+'.js';el.onload=resolve;el.onerror=reject;document.head.append(el)
 })));
 try{await tReady}catch{tReady=null;$('asof').textContent='数据加载失败，请重试';return}
 if($(id).hidden||$('techArea').hidden)return;
 const a=window.TECH;
 $('asof').textContent='北京核对时间　清单 '+a.cslTime+' · 公报 '+a.frTime+' · 监督目录 '+a.eventsTime+(a.failed.length?' · 部分源沿用上次记录 '+a.failed.join(' / '):'');
 for(const k in techTitle)$(k).replaceChildren();
 if(id==='controls')return controlView(a);
 const book=window.LAWBOOK.bills;
 const bills=[...book.rows,...book.archive].filter(r=>book.china?.[r[0]]?.code.startsWith('科技')).map(r=>({r,code:book.china[r[0]].code.split('|'),sign:book.china[r[0]].cosign}));
 if(id==='hawk')return hawkView(a,bills);
 panelView(id,a);
}
function controlView(a){
 $('controls').innerHTML='<div class="panel"><h3>限制名单 · 中国内地及港澳</h3>'+nums(Object.entries(listNames).map(([k,v])=>[v,a.csl.filter(r=>r[1]===k).length]))+
 '<p>按地址代码筛选，已剔除列有截止日且到期的记录。可能有多条记录对应同一主体。EL、UVL、MEU 与 DPL 涉及出口合规，CMIC 涉及证券投资。列名不代表全面禁止交易。'+link(screenUrl,'下载官方清单')+'</p><details><summary>其他行政部门与管制范围</summary><p>'+link('https://home.treasury.gov/policy-issues/international/outbound-investment-program/','财政部 · 对外投资安全')+'　关注半导体、微电子、量子与人工智能领域的投资禁止及申报要求。</p><p>'+link('https://www.justice.gov/nsd/data-security','司法部 · 数据安全计划')+'　关注大规模敏感个人数据和政府相关数据交易限制。</p><p>'+link('https://www.fcc.gov/supplychain/coveredlist','联邦通信委员会 · Covered List')+'　关注通信及视频监控设备与服务。另见 '+link('https://www.war.gov/News/Releases/Release/Article/4511232/dow-releases-list-of-chinese-military-companies-in-accordance-with-section-1260/','国防部门 · 1260H 中国军事企业名录')+'。上述专题链接供查阅，未计入 BIS 强度指数。</p></details></div>'+
 '<div class="panel"><div class="tool"><select id="ctView"><option>当前清单</option><option>规则与变动</option></select><input type="search" id="ctQ" placeholder="英文名称、别名、公告号或摘要"><select id="ctKind"></select><select id="ctRegion"><option value="">所有地区</option><option value="CN">中国内地</option><option value="HK">香港</option><option value="MO">澳门</option></select></div><p id="ctInfo"></p><div id="ctRows"></div></div>';
 function render(reset=false){
  const list=!$('ctView').selectedIndex,raw=list?a.csl:a.fr;
  if(reset){$('ctKind').replaceChildren();option('ctKind','','全部类型');for(const k of new Set(raw.map(r=>r[1])))option('ctKind',k,list?listNames[k]:k)}
  $('ctRegion').hidden=!list;
  const q=$('ctQ').value.toLowerCase().trim(),kind=$('ctKind').value;
  const rows=raw.filter(r=>(!kind||r[1]===kind)&&(!list||r[3].includes($('ctRegion').value))&&r.join(' ').toLowerCase().includes(q));
  $('ctInfo').textContent=rows.length+' 条 · '+(list?'日期取清单起始字段。点开查看别名和许可条款。':'2023 年以来 BIS 对华科技规则样本，另列部分半导体、车联网和关联实体规则，适用范围以原文为准。日期为公布日，含调整及移除。');
  table('ctRows',list?['清单起始日','类别','名称','地区','公报引文']:['公布日','类别','规则','公报编号'],rows,r=>[r[0]||'—',list?listNames[r[1]]:r[1],esc(r[2]),esc(r[3]),...(list?[esc(r[5]||'—')]:[])],r=>modal(list?listNames[r[1]]:r[1],'<div class="uDetail"><h2>'+esc(r[2])+'</h2><p>'+esc((r[0]||'未列日期')+' · '+r[3])+'</p>'+(list?['别名','公报引文','许可要求','许可政策','截止日'].map((s,i)=>'<h3>'+s+'</h3><p>'+esc(r[i+4]||'请核对原清单')+'</p>').join('')+link(screenUrl,'官方清单与检索入口'):'<p>'+esc(r[4])+'</p>'+techLink(r[5],'联邦公报原文'))+'</div>'));
 }
 $('ctView').onchange=()=>{$('ctQ').value='';render(true)};
 for(const k of ['ctQ','ctKind','ctRegion'])$(k).oninput=()=>render();render(true);
}
function hawkView(a,bills){
 const members=window.PEOPLE.rows.filter(x=>['众议员','参议员'].includes(x.role));
 const plans=bills.filter(b=>b.code.length===2&&!['已成法','未通过或终止'].includes(b.r[3]));
 $('hawk').innerHTML='<div class="panel"><h3>过往表决与潜在政策支持</h3><div class="tool"><select id="hPlan" aria-label="拟议政策"><option value="">全部科技管制政策</option></select></div><p id="hExplain"></p><div id="hStats"></div><p>表决样本包括 4 次众院、2 次参院点名投票。票数较少，尤其是参院，请结合逐票明细阅读。</p><details><summary>查看投票样本及算法</summary><p>鹰派指数 = 100 × 赞成票 / 有效票。仅取经核对的单项点名表决，含以外国对手或高风险供应商为对象的政策代理，以及一项不直接设禁的预算修正案。缺席和未表态不计。倾向分使用加一平滑，同领域票权重 2，其他票权重 1，即 100 ×（加权赞成 + 1）/（加权有效 + 2）。无票不估计。主提、联署另列，不重复加分。跨届按议员身份合并，样本少，不能解读为通过概率。</p>'+a.samples.map(s=>'<p>'+s[0]+'　'+link(s[3],s[1])+'</p>').join('')+'</details></div>'+
 '<div class="panel"><div class="tool"><input id="hQ" placeholder="议员姓名、州或选区"><select id="hRole"><option value="">两院</option><option>众议员</option><option>参议员</option></select><select id="hParty"><option value="">全部党派</option><option value="D">民主党</option><option value="R">共和党</option><option value="I">独立人士</option></select><select id="hMin"><option value="0">全部样本</option><option value="1">至少 1 票</option><option value="2">至少 2 票</option><option value="3">至少 3 票</option></select></div><div id="hRows"></div></div>';
 for(const b of plans)option('hPlan',b.r[0],b.r[0]+' · '+b.code[1]);
 function draw(){
  const plan=plans.find(b=>b.r[0]===$('hPlan').value),q=$('hQ').value.trim().toLowerCase();
  const domain=!plan?'':/软件|应用程序/.test(plan.code[1])?'软件':/采购|光收发器|电脑/.test(plan.code[1])?'设备':'';
  $('hExplain').textContent=plan?plan.code[1]+'。'+(domain?'提高'+domain+'类表决的权重。':'无同领域直接投票，沿用一般科技管制倾向。'):'选择一项拟议政策查看议员支持倾向。点开议员可核对每张票。';
  const rows=[];
  for(const x of members){
   if($('hRole').value&&x.role!==$('hRole').value||$('hParty').value&&x.party!==$('hParty').value||![x.name,x.zh,x.alias,x.code,x.area].join(' ').toLowerCase().includes(q))continue;
   const votes=a.samples.filter(v=>v[4][x.id]!=null),n=votes.length;
   if(n<+$('hMin').value)continue;
   let y=0,w=0,s=0;
   for(const v of votes){const t=v[2]===domain?2:1;y+=v[4][x.id];w+=t;s+=t*v[4][x.id]}
   rows.push({x,n,y,votes,hawk:n?Math.round(100*y/n):null,score:n?Math.round(100*(s+1)/(w+2)):null,role:plan?.r[6].some(p=>p[3]===x.id)?'主提':plan?.sign[x.id]?'联署':'—'});
  }
  rows.sort((a,b)=>(b.score??-1)-(a.score??-1)||b.n-a.n);
  $('hStats').innerHTML=nums([['当前议员',rows.length],['有投票样本',rows.filter(r=>r.n).length],['仅一票',rows.filter(r=>r.n===1).length],['无可比票',rows.filter(r=>!r.n).length]]);
  table('hRows',['议员','党派 / 选区','赞成 / 反对','鹰派指数','支持倾向分','所选提案'],rows,r=>['<b>'+esc(r.x.zh||r.x.name)+'</b><small>'+esc(r.x.name)+'</small>',esc((partyText[r.x.party]||r.x.party)+' · '+r.x.code),r.n?r.y+' / '+(r.n-r.y):'无样本',r.hawk??'—',r.score??'—',r.role],r=>modal(r.x.zh||r.x.name,'<div class="uDetail"><h3>逐票依据</h3>'+a.samples.map(v=>'<p>'+v[0]+' · '+(['反对','赞成'][v[4][r.x.id]]||'无有效票')+'　'+link(v[3],v[1])+'</p>').join('')+(plan?'<p>'+link('?bill='+encodeURIComponent(plan.r[0])+'#laws-us',plan.r[0]+' '+plan.code[1])+' · '+r.role+'</p>':'')+'</div>'));
 }
 const directMember=members.find(x=>x.id===new URLSearchParams(location.search).get('person'));if(directMember)$('hQ').value=directMember.name;
 for(const k of ['hPlan','hQ','hParty','hMin','hRole'])$(k).oninput=draw;draw();
}
function monthsTech(a,span){
 const series=[],stop=[a.eventsTime,a.frTime,window.LAWBOOK.checkedBJ].sort()[0].slice(0,7);
 const weights={'听证会':1,'调查函':1,'调查报告':2,'立法监督':2,'传票':3};
 const events=a.events.map(([day,kind,title,p,url])=>({day,kind,title,p,url,w:weights[kind]}));
 for(const r of a.fr)events.push({day:r[0],kind:r[1],title:r[2],url:r[5],w:r[1]==='清单新增'?1:0});
 for(const [day,ref,desc] of a.bills119||[])events.push({day,kind:'限制性提案',title:ref+' '+desc,url:'https://www.congress.gov/bill/119th-congress/'+(ref.startsWith('H')?'house':'senate')+'-bill/'+ref.split(' ')[1],w:0});
 for(let i=0;i<600;i++){
  const month=new Date(Date.UTC(2023,i,1)).toISOString().slice(0,7);if(month>stop)break;
  const raw=events.filter(e=>e.day.startsWith(month)),all=series.slice(Math.max(0,i-span+1)).flatMap(r=>r.raw).concat(raw);
  const sum=fn=>all.reduce((n,e)=>n+(fn(e)?e.w:0),0),x=sum(e=>e.p!==undefined),r=sum(e=>e.p?.includes('R')),d=sum(e=>e.p?.includes('D')),j=sum(e=>e.p==='RD'),admin=sum(e=>e.kind==='清单新增');
  const score=(v,base)=>Math.round(1000*v/(v+base*span))/10,C=score(x,2),A=score(admin,2/3),gap=+(C-A).toFixed(1);
  series.push({month,raw,all,C,A,gap,R:score(r,2),D:score(d,2),joint:r+d-j?Math.round(100*j/(r+d-j)):null,x,admin,partial:month===stop,first:i<span-1});
 }
 return series.filter(r=>!r.first);
}
function compareFuture(series,h,abs,kind){
 const delta=(r,p)=>abs?Math.abs(r.gap)-Math.abs(p.gap):r.gap-p.gap;
 const groups=[[],[]];
 for(let i=1;i+h<series.length;i++){
  const r=series[i],future=series.slice(i+1,i+1+h);
  if(r.partial||future.some(u=>u.partial)||kind==='限制性提案'&&(future[0].month<'2025-01'||future.at(-1).month>'2026-12'))continue;
  const n=future.flatMap(u=>u.raw).filter(e=>e.kind===kind).length;
  groups[+(delta(r,series[i-1])>0)].push(n);
 }
 return groups.map(v=>({n:v.length,hits:v.filter(Boolean).length,p:v.length?100*v.filter(Boolean).length/v.length:null}));
}
function policyChart(series,keys){
 const palette={C:['国会','#137f78'],R:['共和党','#b64b37'],D:['民主党','#3469bb'],joint:['共识','#8a67ab'],A:['行政','#bb7e18'],gap:['分歧','#215978']};
 const w=Math.max(740,series.length*24+60),dx=(w-80)/(series.length-1||1),x=i=>42+i*dx,isGap=keys.length===1,y=v=>isGap?134-v*1.1:236-v*2.14;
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
 series.forEach((r,i)=>{if(i%4===0)out+='<text x="'+x(i)+'" text-anchor="middle" y="264">'+r.month+'</text>';
  out+='<rect tabindex="0" class="hoverDay" x="'+(x(i)-dx/2)+'" y="15" width="'+dx+'" height="232" data-i="'+i+'" fill="transparent"><title>'+r.month+' '+keys.map(k=>palette[k][0]+' '+(r[k]??'—')).join(' · ')+'</title></rect>'});
 return out+'</svg></div>';
}
function panelView(id,a){
 const gap=id==='gap';
 $(id).innerHTML='<div class="panel"><div class="tool"><b>月度观察</b><select id="tSpan"><option value="3">滚动 3 个月</option><option value="1">当月</option><option value="6">滚动 6 个月</option></select><select id="tMonth" aria-label="观察月"></select>'+(gap?'':'<select id="tLines"><option>总体与行政</option><option>两党与共识</option></select>')+'</div><div id="tNumbers"></div><div id="policyChart"></div><p>点击图中月份查阅窗口内的原始事件。最后一个月可能不完整。</p><details><summary>计分公式与样本范围</summary><p>国会压力 C 按听证、调查函各 1，调查报告、法定监督各 2，传票 3 加总。共和党、民主党分别计入可识别的本党和联名事件。共识 = 两党共同事件权重 / 可辨党派事件权重 × 100，无分母留空。只反映样本内共同参与度。</p><p>行政强度 A 取 BIS 公报中确认有对华 EL 或 UVL 新增的文件数，同一文件多主体只计 1。含增删并行文件，不计撤销、纯修订及待核候选，零分表示未识别到新增。两侧均按 100 × 月均值 /（月均值 + 基准）缩放，国会基准 2，行政基准 2/3，属人为设定，分数对权重敏感。分歧 G = C − A，正值表示国会分数更高。</p>'+howTech+'</details></div>'+
 (gap?'<div class="panel"><h3>分歧上升后，收紧事件是否更常见？</h3><div class="tool"><select id="gapType"><option>绝对分歧 |G| 扩大</option><option>有向差值 G 上升</option></select><select id="gapH"><option value="1">未来 1 个月</option><option value="3">未来 3 个月</option><option value="6">未来 6 个月</option></select></div><div id="gapCompare"></div><p>按月对比上月，分别计算两组在随后完整窗口内至少出现一次指定事件的月份比例。国会端只统计第 119 届人工核对的限制性科技提案，样本从 2025 年开始，统计提案日，不能据此推断法案最终通过。行政端统计对华清单新增公告。排除未完月份及右侧观察期不足的月份。</p><p class="warn">样本有限，滚动窗口可能重叠，且存在共同冲击和均值回归。组间差不能证明分歧引起收紧，也未验证预测能力。</p></div>':'')+
 '<div class="panel"><div class="tool"><b id="eTitle"></b><select id="eKind"><option value="">全部事件</option></select><select id="eParty"><option value="">全部归属</option><option value="R">共和党参与</option><option value="D">民主党参与</option><option value="RD">两党共同</option></select></div><div id="eventRows"></div></div>';
 let series;
 function detail(){
  const r=series[$('tMonth').selectedIndex];if(!r)return;
  $('tNumbers').innerHTML=nums([['国会压力',r.C],['共和党',r.R],['民主党',r.D],['两党共识',r.joint??'—'],['行政强度',r.A],['政策分歧',r.gap]]);
  const events=r.all.filter(e=>(!$('eKind').value||e.kind===$('eKind').value)&&(!$('eParty').value||e.p?.includes($('eParty').value))).sort((a,b)=>b.day.localeCompare(a.day));
  $('eTitle').textContent=r.month+' 窗口 · 监督权重 '+r.x+' / 新增公告 '+r.admin;
  table('eventRows',['日期','事件','归属','内容','计入指标'],events,e=>[esc(e.day),esc(e.kind),partyText[e.p]||'—',esc(e.title),e.w?(e.p===undefined?'行政 +':'国会 +')+e.w:'仅展示'],e=>modal(e.kind,'<div class="uDetail"><h2>'+esc(e.title)+'</h2><p>'+e.day+' · '+(partyText[e.p]||e.kind)+'</p>'+link(e.url,'查看记录')+'</div>'));
 }
 function test(){
  if(!gap)return;
  $('gapCompare').innerHTML=['限制性提案','清单新增'].map(k=>{
   const [b,u]=compareFuture(series,+$('gapH').value,!$('gapType').selectedIndex,k);
   const rate=g=>g.n?g.hits+' / '+g.n+'（'+g.p.toFixed(1)+'%）':'样本不足';
   const diff=u.n&&b.n?u.p-b.p:null;
   return '<h3>'+(k==='清单新增'?'行政':'国会')+' · '+k+'</h3>'+nums([['分歧上升月',rate(u)],['其余月份',rate(b)],['差异 · 百分点',diff==null?'—':(diff>0?'+':'')+diff.toFixed(1)]]);
  }).join('');
 }
 function draw(){
  const sel=$('tMonth'),prev=sel.value;sel.replaceChildren();
  series=monthsTech(a,+$('tSpan').value);
  series.forEach(r=>option('tMonth',r.month,r.month+(r.partial?' · 未完':'')));
  sel.value=series.some(r=>r.month===prev)?prev:series.at(-2).month;
  $('policyChart').innerHTML=policyChart(series,gap?['gap']:$('tLines').selectedIndex?['R','D','joint']:['C','A']);
  const box=$('policyScroll');box.scrollLeft=box.scrollWidth;
  box.onclick=e=>{if(e.target.dataset.i!=null){sel.selectedIndex=+e.target.dataset.i;detail()}};
  box.onkeydown=e=>{if(e.key==='Enter')box.onclick(e)};
  if($('eKind').options.length===1)for(const k of new Set(series.flatMap(r=>r.all.map(e=>e.kind))))option('eKind',k,k);
  detail();test()
 }
 $('tSpan').onchange=draw;if(!gap)$('tLines').onchange=draw;else $('gapH').onchange=$('gapType').onchange=test;
 $('tMonth').onchange=$('eKind').onchange=$('eParty').onchange=detail;draw();
}
