const plNum=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
const plPct=v=>plNum(100*v,1)+'%',plDiff=v=>(v>0?'+':'')+plNum(v);
const plP=v=>!Number.isFinite(v)?'—':v<.001?'＜0.001':v.toFixed(3);
const plCI=r=>r?.lo==null?'—':plNum(r.lo)+' 至 '+plNum(r.hi);
function plTable(headers,rows){
 return '<div class="plScroll"><table class="plTable"><thead><tr>'+headers.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(k=>'<td>'+esc(k)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function plExport(rows,file){
 $('export').hidden=false;$('export').disabled=false;$('export').onclick=()=>saveCsv(rows,file+'.csv');
}
function plGapView(a,series,h,absolute,span){
 const gross=!!$('gapBasis').selectedIndex,basis=gross?'新增收紧':'净管制';
 const panel=plPanel(a,span,gross),s=plGap(panel,series,h,absolute,span),out=$('plGap');
 const {yes,no,post,delta}=s;
 if(!yes.n||!no.n){out.textContent='当前可比较月份不足。';return}
 const name=absolute?'绝对分歧扩大':'有向差值上升',sig=post.p==null?'未能估计误差':post.p*6<.05?'校正后差异显著':'校正后未见显著差异';
 const groups=[[name,yes],...s.groups,['其余月份',no]];
 const cols=['信号来源','月数','前期月均分','后期月均分','前后变化','后期正项/月','后期负项/月','清单新增/窗','规则收紧/窗',gross?'收紧占比':'净收紧占比'];
 const values=groups.map(([k,v])=>[k,v.n,plNum(v.pre),plNum(v.post),plDiff(v.delta),plNum(v.pos),plNum(v.neg),plNum(v.lists),plNum(v.rules),plPct(v.hit)]);
 const cols2=['观察月','驱动项','原差值','新差值','国会变化','行政变化','移出月份','移出公告','进入公告','前期月均分','后期月均分','后期正项/月','后期负项/月','后续清单','后续规则'];
 const rows=s.obs.slice().reverse().map(r=>[r.month,r.driver,r.old,r.gap,r.dc,r.da,r.expired,r.exit,r.enter,plNum(r.pre),plNum(r.post),plNum(r.pos),plNum(r.neg),r.lists,r.rules]);
 const contrib=100*yes.dc/(yes.dc-yes.da);
 const regCols=['同时纳入两项变化','后续月均分差','95% 区间','双侧 p','校正 p'];
 const regRows=plProjection(s.obs,h,span).map((r,j)=>[j?'行政清单 A 下降 10 点':'国会压力 C 上升 10 点',plDiff(r.effect),plNum(r.lo,3)+' 至 '+plNum(r.hi,3),plP(r.p),plP(Math.min(1,r.p*6))]);
 out.innerHTML='<div class="plNote"><strong>'+name+'后 '+h+' 个月，'+basis+'月均 '+plNum(yes.post)+' 分，其余月份 '+plNum(no.post)+' 分。</strong><br>差值 '+plDiff(post.d)+' 分，95% 区间 '+plCI(post)+'，双侧 p = '+plP(post.p)+'。'+sig+'。</div>'+
 nums([['完整观察月',s.obs.length],['信号月',yes.n],['信号前后变化',plDiff(yes.delta)],['组间变化差',plDiff(delta.d)]])+
 '<p>按原指标 G = 国会监督 C − 行政清单 A 分组。'+(absolute?'绝对分歧包括行政领先继续扩大。按期末方向区分，箭头显示当月推动距离增加的一侧。':'G 上升也包括行政领先幅度缩小。信号月平均 ΔC 为 '+plDiff(yes.dc)+'，−ΔA 为 '+plDiff(-yes.da)+'。按两项合计净变化，国会贡献 '+plNum(contrib,1)+'%，行政贡献 '+plNum(100-contrib,1)+'%，反向抵消时贡献可为负。')+'</p>'+
 plTable(cols,values)+'<p>前后各取 '+h+' 个完整月，不含观察月。信号组自身前后变化的 95% 区间为 '+plCI(yes.within)+'。'+(gross?'只用正项计算，负项列仅作参考。':'正项与负项相加得到净分。')+'清单和规则为窗口累计新增动作数的组内均值。同一文件可同时新增和移出，净分大于零的窗口计为净收紧。</p>'+
 '<p>单箭头表示仅这一项推动差值变化，另一项可持平或抵消。行政下降说明近 '+span+' 个月的新增清单文件减少，常因旧文件移出，不能推断既有措施撤销。两组前后变化差 '+plDiff(delta.d)+'，95% 区间 '+plCI(delta)+'，p = '+plP(delta.p)+'，六项校正后 '+plP(Math.min(1,6*delta.p))+'。</p>'+
 '<h3>控制前期差异后，两种变化分别意味着什么？</h3>'+
  (regRows.length?plTable(regCols,regRows):'<p>样本不足或变量共线。</p>')+
  '<p>使用全部 '+s.obs.length+' 个观察月，以未来 '+h+' 个月'+basis+'月均分为结果。控制上月 C 和 A、过去 '+h+' 个月同口径月均分、线性时间趋势及 2023 年起来源变化。这里始终按 C 升、A 降两个方向估计，不依赖上面的分组方式。HAC 双侧检验按 2 个变量 × 3 个期限校正。样本只能识别关联，无法判定因果关系。</p>'+
  '<details><summary>逐月核对驱动与公告进出 · '+s.obs[0].month+' 至 '+s.obs.at(-1).month+'</summary><p>清单进出按原指标的公告月，实际收紧按首次生效月。组间对比及前后变化差均使用 Bartlett HAC，滞后 '+Math.max(6,h*2,span)+' 个月。按两种差值 × 三个期限对每类检验分别作 Bonferroni 校正。组内分项仅作描述，前后变化受均值回归和滚动窗口重叠影响。</p>'+plTable(cols2,rows)+'</details>'+
 '<div class="tool"><button id="plGapSave">导出分解明细</button><button data-view="signals">核对预期与实际管制</button></div>';
 $('plGapSave').onclick=()=>saveCsv([[name,basis,'滚动月数',span,'前后月数',h,'来源',$('tSource').value||'全部'],cols,...values,[],regCols,...regRows,[],cols2,...rows],'府会分歧分解.csv');
}
function plSignals(a){
 const spec=a.policy;
 $('signals').innerHTML='<section class="panel"><div class="tool"><b>月度管制观察</b><select id="plSpan" aria-label="指标窗口"><option value="3">滚动 3 个月</option><option value="1">当月</option><option value="6">滚动 6 个月</option></select><select id="plBasis" aria-label="管制方向"><option>净管制（含放松）</option><option>只计新增收紧</option></select><select id="plMethod" aria-label="权重口径"><option>政策权重</option><option>主成分 PCA</option><option>两种预期压力</option><option>两种实际强度</option></select><select id="plMonth" aria-label="月份"></select></div>'+
 '<p id="plStatus"></p><div id="plHeadline"></div><div id="plChart"></div><p>点击月份查看该窗口的政策文件。预期压力衡量政策信号，实际强度按生效日累计。政策权重下，负分表示放松多于收紧，零表示没有变化或两者抵消。两者分别定标，分值不等于概率，也不直接相减。最后一个月未完，回测排除。</p><div id="plWeights"></div></section>'+
 '<section class="panel"><div class="tool"><b>预期能否预测后续管制变化？</b><select id="plTarget" aria-label="验证目标"><option>生效加权分数</option><option>等权动作数</option></select><button data-view="gap">分解府会分歧</button></div><div id="plTest"></div></section>'+
 '<section class="panel"><div class="tool"><b id="plEventsTitle"></b><select id="plType" aria-label="事件类别"><option value="">全部类别</option></select><select id="plRange"><option>观察窗口</option><option>全部历史</option></select><input type="search" id="plQuery" placeholder="检索标题、编号"><button id="plEventSave">导出事件</button></div><div id="plEvents"></div><div id="plScope"></div></section>';
 let panel;
 const month=$('plMonth'),specNames=spec.formula;
 for(const [k,[label]] of Object.entries(specNames))option('plType',k,label);
 function test(){
  const hds=['预测期限','样本外月数','历史基准 RMSE','政策权重 RMSE','误差改善 / p','PCA 预期 RMSE','误差改善 / p'];
  const rows=[1,3,6].map(h=>{
   const [b,m,p]=plPredict(panel.rows,h,+$('plSpan').value,!!$('plTarget').selectedIndex,panel.gross);
   const improvement=x=>plNum(x.gain,1)+'% / '+plP(x.p);
   return [h+' 个月',b.n,plNum(b.rmse,3),plNum(m.rmse,3),improvement(m),plNum(p.rmse,3),improvement(p)];
  });
  $('plTest').innerHTML=plTable(hds,rows)+'<p>当前口径为「'+$('plBasis').value+'」。用本期管制指标原始值预测未来窗口月均结果，再分别加入两种预期分数。RMSE 越低越好，改善指相对基准的均方误差降幅，负值代表变差。双侧 p 基于预测损失差的 HAC 误差，属于探索性比较。</p>'+
  '<details><summary>训练时间和局限</summary><p>2018–2022 年固定标准化参数及 PCA 权重。2023 年 1 月起逐月滚动预测，每次线性回归只使用结果窗口已结束的样本，使用截距和同期管制原始分。仅在只计收紧时把负预测截为零。等权时，基准和目标均按每种文件动作 ±1 计算，预期信号不变。历史档案可能事后修订，回测按事件日回填。各期限窗口重叠，HAC 滞后至少 6 个月，未对多重比较作校正。</p></details>';
 }
 function events(){
  const row=panel.rows[month.selectedIndex],q=$('plQuery').value.toLowerCase().trim(),kind=$('plType').value;
  const found=($('plRange').selectedIndex?panel.raw.flatMap(r=>r.events).sort((a,b)=>b.day.localeCompare(a.day)):row.events).filter(e=>(!kind||kind===e.k)&&[e.ref,e.title,spec.meta[e.ref]?.[2]].join(' ').toLowerCase().includes(q));
  const side=e=>e.w<0?(panel.gross?'放松·未计':'放松'):panel.parts[1].includes(e.k)?'收紧':'预期';
  $('plEventsTitle').textContent=($('plRange').selectedIndex?'全部历史':row.month+' 窗口')+' · '+found.length+' 条';
  const headers=['日期','归属','事件','政策分值','内容','来源'];
  const cells=e=>[e.day,side(e),e.label,e.w,e.title,a.adminFeed?.records[e.ref]?'自动识别':spec.meta[e.ref]||e.ref.startsWith('DOE ')||e.ref.startsWith('DA ')?'历史核对':'目录'];
  table('plEvents',headers,found,e=>cells(e).map(esc),e=>modal(e.label,'<div class="uDetail"><h2>'+esc(e.title)+'</h2><p>'+esc(e.day+' · '+e.ref+' · '+side(e)+' '+e.w+' 分')+'</p>'+(spec.meta[e.ref]?'<p>'+esc(spec.meta[e.ref][2])+'</p><p>公报发布 '+esc(spec.meta[e.ref][0])+' · '+esc(spec.meta[e.ref][1])+'</p>':'')+(a.adminFeed?.records[e.ref]?'<p>'+esc(a.adminFeed.records[e.ref][2])+'</p><p>'+esc(a.adminFeed.records[e.ref][6])+'</p>':'')+link(e.url,'依据原文')+'</div>'));
  $('plEventSave').onclick=()=>saveCsv([[...headers,'来源编号或类别','网址','公报发布时间','公报类型','公报标题'],...found.map(e=>[...cells(e),e.ref,e.url,...(spec.meta[e.ref]||['','',''])])],'管制事件.csv');
  $('export').disabled=false;
 }
 function detail(){
  const r=panel.rows[month.selectedIndex];
  const keys=[['E','Y'],['P','Q'],['E','P'],['Y','Q']][$('plMethod').selectedIndex];
  const label={E:'预期压力',Y:panel.gross?'收紧强度':'实际净强度',P:'预期 PCA',Q:'实际 PCA'};
  $('plHeadline').innerHTML=nums([...keys.map(k=>[label[k],plNum(r[k],1)]),['收紧原始分','+'+r.split[0]],[panel.gross?'负项（未计）':'放松原始分',plNum(r.split[1],0)],['净原始分',r.split[0]+r.split[1]]]);
  document.querySelectorAll('#plChart [data-i]').forEach(el=>el.classList.toggle('plOn',+el.dataset.i===month.selectedIndex));
  $('plRange').selectedIndex=0;events();
 }
 function chart(){
  const keys=[['E','Y'],['P','Q'],['E','P'],['Y','Q']][$('plMethod').selectedIndex];
  $('plChart').innerHTML=policyChart(panel.rows,keys);
  const box=$('policyScroll');box.scrollLeft=box.scrollWidth;
  box.onclick=e=>{if(e.target.dataset.i!=null){month.selectedIndex=+e.target.dataset.i;detail()}};
  box.onkeydown=e=>{if(e.key==='Enter')box.onclick(e)};detail();
 }
 function draw(){
  const prev=month.value,span=+$('plSpan').value;
  panel=plPanel(a,span,!!$('plBasis').selectedIndex);month.replaceChildren();
  for(const r of panel.rows)option('plMonth',r.month,r.month+(r.partial?' · 未完':''));
  month.value=panel.rows.some(r=>r.month===prev)?prev:panel.rows.at(-2).month;
  const w=panel.parts.flatMap((keys,i)=>keys.map((k,j)=>[i?'实际':'预期',k==='proposal'?'拟议前征询 / 拟议规则':specNames[k][0],k==='watch'?'1–3':k==='proposal'?'1 / 3':specNames[k][1],plNum(panel.pcs[i].weights[j],3),plSum(panel.raw.map(r=>r.count[k]||0))]));
  $('plWeights').innerHTML='<div class="plNote">主表采用政策权重。PCA 第一主成分分别解释预期端 '+plPct(panel.pcs[0].share)+'、实际端 '+plPct(panel.pcs[1].share)+' 的波动。'+(panel.pcs.some(v=>v.weights.some(x=>x<0))?'PCA 的载荷未施加方向约束。':'')+'PCA 用作稳健性对照。</div>'+
  '<details><summary>查看分项权重、PCA 载荷与样本量</summary>'+plTable(['指数','分项','政策权重','PC1 系数','事件数'],w)+
  '<p>按距可执行限制的远近分档。听证与调查函各 1，调查报告与法定监督各 2，传票 3。限制性提案按独立编号在提出日记 2，规则前征询 1、正式拟议 3、行政令签署 4。实体清单新增 2，未经核实名单新增 1，其他已生效约束 3。行政令的签署和义务生效可在两条序列分别出现。移出实体或军事最终用户清单 −2，移出未经核实名单 −1。解除或显著放宽限制 −3，局部许可例外及延期各 −1。延期不按时长重复扣分。暂缓执法的行政令按负项计，不同时增加预期。</p>'+
  '<p>政策分数 = 100 × 窗口分值 ÷（窗口分值绝对值 + 2018–2022 同窗口正项均值）。净强度范围为 −100 至 100，预期为 0 至 100。预期、实际校准均值分别为 '+panel.scale.map(x=>plNum(x)).join('、')+'。PCA 对窗口事件件数标准化，在相关矩阵上提取第一主成分，预期以系数和为正、实际以与原始分协方差非负定向，得分按训练标准差缩放后用 50 + 50 × tanh(z/2) 映射，中心值为 50，校准期无变化的分项系数为零。</p></details>';
  const feed=a.adminFeed||{},dates=Object.values(feed.through||{}).sort(),meta=Object.values(spec.meta);
  const counts=['Presidential Document','Proposed Rule','Rule'].map(t=>meta.filter(m=>m[1]===t).length);
  const annual=new Map(),future=spec.events.filter(r=>r[0]>window.LAWBOOK.checkedBJ.slice(0,10));
  for(const [doc,[pub,typ]] of Object.entries(spec.meta)){
   const year=pub.slice(0,4);
   if(!annual.has(year))annual.set(year,[0,0,0,0,0]);
   const cells=annual.get(year);
   cells[['Presidential Document','Proposed Rule','Rule'].indexOf(typ)]++;
   if(feed.records?.[doc])cells[3]++;
  }
  for(const [day,k] of spec.events)if(spec.formula[k][1]<0&&annual.has(day.slice(0,4)))annual.get(day.slice(0,4))[4]++;
  const pending=Object.entries(spec.notes).sort((x,y)=>y[1][0].localeCompare(x[1][0]));
  const failed=feed.failed||[],auto=Object.values(feed.records||{}).filter(x=>x[1]).length;
  $('plStatus').innerHTML='<span>联邦公报 · '+(dates.length===feed.count?esc(dates[0]):spec.review)+'　行政令 '+counts[0]+'　拟议及预征询 '+counts[1]+'　正式规则 '+counts[2]+'　负项 '+spec.events.filter(e=>spec.formula[e[1]][1]<0&&e[0]<=window.LAWBOOK.checkedBJ).length+' 笔</span>'+
   (failed.length?'<strong>　部分查询失败，旧记录已保留，详见下方覆盖说明。</strong>':'');
  $('plScope').innerHTML='<h3>公报更新与样本覆盖</h3><p>最近查询 '+esc(feed.run||spec.review)+'，成功 '+((feed.count||0)-failed.length)+' / '+(feed.count||0)+'。自动识别已采纳 '+auto+' 份。'+(failed.length?'待补查 '+esc(failed.join('、'))+'。':'')+'每日计划北京时间 09:43 启动，按来源续查并回看 14 天。自动分值来自公报标题、摘要和日期字段的规则判断，可能误判。对方向、生效日或适用国家不明确的候选保留待查，暂不评分。</p>'+
   '<p>2018 年至 '+spec.review+' 从美国《联邦公报》检索 '+spec.baseCount+' 份去重文件，覆盖行政令全集、BIS 和 FCC 的规则及跨部门关键词检索。按涉华科技、对外投资、通信设备及关键技术等范围筛选，含适用于中国的多国措施及港澳。可能遗漏正文才写明对象的文件、未刊登公报的许可指导及个案。另计 FCC 华为、中兴认定及美国能源部大电网设备禁令和撤回。</p>'+
   '<p>文件按公报号去重。分数按文件中的动作计，同一清单文件同时增删时分别计正负两项。仅转入更严名单、修改地址或别名、延长评论期不视为放松。正式规则按首个生效日、行政令按签署日、拟议按发布日计入。新增限制在明示延期后再次生效需另行核实。未对名单内企业数量或交易规模加权。</p>'+
   '<details><summary>逐年公报覆盖与负项</summary>'+plTable(['年份','行政令','拟议及预征询','正式规则','其中自动采纳','生效负项'],[...annual].sort().map(([y,v])=>[y,...v]))+'<p>公报按发布年，负项按执行年。正式规则含清单及已公布待生效规则。国会监督数据在 2023 年新增特别委员会来源。</p>'+link('https://www.federalregister.gov/api/v1/documents.json','Federal Register API')+'</details>'+
   '<details><summary>已公布待生效 · '+future.length+'</summary>'+future.map(e=>link(e[4],e[0]+' '+e[2])).join('')+'</details>'+
   '<details><summary>待核对及排除示例 · '+pending.length+'</summary>'+pending.map(([k,[pub,title,why]])=>link('https://www.federalregister.gov/d/'+k,pub+' · '+why+' · '+title)).join('')+'</details>';
  plExport([['月份','窗口月数','未完月','预期分','实际分','预期 PCA','实际 PCA','窗口预期原始分','窗口实际原始分','当月预期原始分','当月实际原始分','口径','窗口正项','窗口负项','窗口等权动作分','当月正项','当月负项',...panel.parts.flat().map(k=>specNames[k][0]+'窗口件数'+(k==='proposal'?'含预征询':''))],...panel.rows.map(r=>[r.month,span,r.partial?'是':'否',r.E,r.Y,r.P,r.Q,...r.scores,...r.points,$('plBasis').value,...r.split,r.pos,r.neg,...r.features.flat()])],'预期与实际管制');
  chart();test();
 }
 $('plTarget').onchange=test;$('plBasis').onchange=$('plSpan').onchange=draw;$('plMethod').onchange=chart;month.onchange=detail;
 $('plType').onchange=$('plRange').onchange=$('plQuery').oninput=events;draw();
}
function plLaw(a){
 const d=a.policy,levels=['硬性禁止或必拒','固定法定要求','附条件执行','实质认定空间','可选择采取措施','只要求评估或报告'];
 const [status,date]=d.status;
 $('asof').textContent='第 119 届国会 · Export Controls Modernization Act of 2026 · 送签文本核对 '+d.review;
 $('discretion').innerHTML='<div class="panel"><div class="tool"><b>第 119 届 · 出口管制现代化法案</b><span class="fieldTag">'+esc(status)+' · '+esc(date)+'</span></div><p>按最终送签稿对第 2–6 节评分。第 1 节为简称，第 7 节为芬太尼制裁延期。所有期限相对于成法日，除非另有说明。下表衡量行政部门对实质结果的选择空间，分数越高，可选择空间越大。</p>'+
 '<div class="tool"><label>评分权重 <select id="plLawWeight"><option>核心义务双倍</option><option>各项等权</option><option>仅看核心义务</option></select></label><button id="plDefault">恢复原评分</button></div><div id="plBars"></div><p>每节按列出的义务加权平均。核心义务指直接改变交易许可、技术要求、制裁决定或法定执法边界的规定，默认权重为 2，其余为 1。条款分组选取和权重属于研究判断，分数不代表获批概率。</p>'+
 '<details open><summary>评分标尺</summary><div class="plScale">'+levels.map((x,i)=>'<span><b>'+20*i+'</b>'+x+'</span>').join('')+'</div><p>报告义务本身可以是强制的。给 100 分表示该义务未直接限定交易结果。程序性义务和实体禁令分别打分，可在下方修改单项分值并导出。</p></details>'+link(d.billURL,'GovInfo · S.6088 送签全文')+'</div><div id="plSections"></div>';
 const editable=d.sections.map(([id,title,desc,clauses])=>clauses.map(r=>r[1]));
 function rows(){
  $('plSections').innerHTML=d.sections.map(([id,title,desc,clauses],j)=>'<section class="panel" id="plSec'+id+'"><h3>§'+id+'　'+esc(title)+' <span class="plBadge" id="plMark'+id+'"></span></h3><p>'+esc(desc)+'</p>'+
  clauses.map(([cite,base,w,why],k)=>'<div class="plClause"><div><b>'+esc(cite)+'</b><small>'+(w===2?'核心义务':'配套义务')+' · 初始 '+base+'</small></div><span>'+esc(why)+'</span><select aria-label="'+esc(cite)+' 裁量分" data-pl="'+j+','+k+'">'+levels.map((s,i)=>'<option value="'+i*20+'" '+(editable[j][k]===i*20?'selected':'')+'>'+i*20+' · '+s+'</option>').join('')+'</select></div>').join('')+'</section>').join('');
 }
 function score(){
  const mode=$('plLawWeight').selectedIndex;
  const output=[['送签稿','章节','主题','义务','条款依据','初始评分','当前评分','当前权重','节得分','说明','来源']];
  $('plBars').innerHTML=d.sections.map(([id,title,desc,clauses],j)=>{
   const weights=clauses.map(r=>mode===1?1:mode===2?+(r[2]===2):r[2]);
   const mean=plSum(clauses.map((_,k)=>editable[j][k]*weights[k]))/plSum(weights);
   clauses.forEach(([cite,base,w,why],k)=>output.push(['119 S.6088',id,title,w===2?'核心':'配套',cite,base,editable[j][k],weights[k],plNum(mean,1),why,d.billURL]));
   $('plMark'+id).textContent=plNum(mean,1)+' / 100';
   return '<button class="plBar" data-sec="'+id+'"><span>§'+id+'　'+esc(title)+'</span><span class="plTrack"><i style="width:'+mean+'%"></i></span><strong>'+plNum(mean,1)+'</strong></button>';
  }).join('');
  plExport(output,'S6088_行政裁量权');
 }
 $('plBars').onclick=e=>{const el=e.target.closest('[data-sec]');if(el)$('plSec'+el.dataset.sec).scrollIntoView({block:'start'})};
 $('plSections').onchange=e=>{const [j,k]=e.target.dataset.pl.split(',');editable[j][k]=+e.target.value;score()};
 $('plDefault').onclick=()=>plLaw(a);$('plLawWeight').onchange=score;
 rows();score();
}
