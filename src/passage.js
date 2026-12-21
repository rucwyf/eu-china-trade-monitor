const projectBook=()=>window.LAWBOOK?.passage;
const probText=p=>!Number.isFinite(p)?'—':p===1?'已通过':p<.0001?'<0.01%':p>.999?'>99.9%':(100*p).toFixed(p<.01?2:1)+'%';
const expectedShare=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'—';
const pdfPct=v=>esc(probText(v));
const pgCache=new WeakMap();
const rangeLevel=()=>document.getElementById('lawLevel')?.value||'95';
function pctBound(p){
 return p===0?'0':p>=1?'100':p<.0001?'＜0.01':p>.999?'＞99.9':(100*p).toFixed(p<.01?2:1);
}
function bandText(b){
 if(!b)return '';
 const low=pctBound(b[0]),high=pctBound(b[1]);
 return low===high?low+'%':low+'–'+high+'%';
}
function bandLabel(b){
 return b?'<small class="passRange">'+bandText(b)+'</small>':'';
}
function bandPoint(p,b){
 if(!b||p===1)return '<b>'+pdfPct(p)+'</b>';
 const clamp=n=>Math.max(0,Math.min(n*100,100)).toFixed(3)+'%';
 return '<b>'+pdfPct(p)+'<span class="probTrack" aria-hidden="true"><i style="left:'+clamp(b[0])+';right:'+clamp(1-b[1])+'"></i><em style="left:'+clamp(p)+'"></em></span>'+bandLabel(b)+'</b>';
}
function bandsFor(r,level){
 const m=projectBook(),d=m?.ranges,key=projection(r)?.key[0];
 if(!key||!d)return {};
 return {phase:d.stage[key]?.[level],base:d.groups[m.matches[r[0]]]?.[level],scenario:d.irt[r[0]]?.[level]};
}
const reviewMode=()=>!europe&&$('lawModel').value==='enacted';
const reviewOf=r=>projectBook()?.review?.items[r[0]];
const ratePct=p=>p==null?'—':(100*p).toFixed(2)+'%';
function validationSummary(v,title,base){
 if(!v?.n)return '';
 const lead='<h3>'+title+'</h3><p>第 118 届留出 '+fmt(v.n)+' 件，成法 '+v.hits+' 件（'+ratePct(v.hits/v.n)+'）。';
 if(!v.hits)return lead+'无正例，无法评价召回和平均精确率。</p>';
 return lead+'平均精确率（AP）'+ratePct(v.ap)+'，相当于样本成法率的 '+v.lift+' 倍。'+
 (v.brier!=null?'模型预计 '+v.expected+' 件，Brier 误差 '+v.brier+'。'+base+'的 AP 为 '+ratePct(v.baseAP)+'，Brier 为 '+v.simple+'。':'')+'</p>'+
 v.top.map((x,j)=>'<p>排名前 '+[1,5][j]+'%（'+fmt(x.n)+' 件） · 精确率 '+ratePct(x.precision)+' · 召回率 '+ratePct(x.recall)+(x.tie?' · 边界同分按比例计入':'')+'</p>').join('');
}
function reviewNote(m){
 const d=m.review;
 if(!d)return '';
 const v=d.check;
 return '<h3>稀少成法事件如何评价</h3><p>训练保留真实成法比例，不复制正例。第 115–117 届各自只用更早届次训练，以三届平均 AP 最高选择层数，同分优先 Brier 更小、层数更少。第 118 届独立评价，第 119 届在办提案不当作负例。精确率看入选案件中多少成法，召回率看捕获了多少成法案件。AP 按各分数档的召回增量加权精确率，同分合并计算。Brier 衡量概率的均方误差，越小越好。</p>'+
 validationSummary(m.check,'距离换届 '+m.left+' 天 · 全部在办案','只看阶段')+
 validationSummary(m.check.early,'同一时点 · 尚未通过两院')+
 validationSummary(v,'提出日 · 全部历史提案','统一历史比例')+
 '<p>提出日回算使用第 111–118 届 '+fmt(d.n)+' 件历史提案，其中 '+fmt(d.hits)+' 件成法。从总体依次按主提人是否属多数党、提出日跨党联署、当日联署达 10 人、案型、提出院、提出时间（每 92 天一档）分组，最多 '+d.depth+' 层，沿用相同的平滑和区间方法。未使用后续进度、投票或最终署名数。回算依据事后整理的档案，不能当作当日发布记录。</p>'+
 (v.buckets?'<p>提出日回测中，'+v.buckets+' 个至少有 20 件的组里，实际成法率落入 80% 和 95% 概率参考区间的分别为 '+v.inside[80]+' 和 '+v.inside[95]+' 组。范围未涵盖所有跨届变化及新一届抽样波动。</p>':'');
}
function firstLabel(f){
 return f?'<b>'+ratePct(f[3])+'</b><small>'+esc(f[0])+' · '+esc(f[2])+'</small>'+(f[4]!=null?'<small>IRT 情景 '+ratePct(f[4])+'</small>':''):'<small>无事前存档</small>';
}
function reviewBand(x,lv,small=false){
 const b=x.bands?.[lv];
 if(!b)return '';
 const s=ratePct(b[0])+'–'+ratePct(b[1]);
 return small?'<small class="passRange">'+s+'</small>':s;
}
function reviewCard(x){
 if(!x)return '';
 const lv=rangeLevel(),k=x.key||[];
 const labels=['总体',k[1]?'多数党主提':'非多数党主提',k[2]?'跨党联署':'无跨党联署',k[3]?'联署 ≥ 10 人':'联署 < 10 人',k[4]?'联合决议':'法案',k[5]?'参院发起':'众院发起','本届第 '+(k[6]*92+1)+'–'+(k[6]*92+92)+' 天'];
 return '<section class="nextCard reviewCard"><b>成法复盘 · '+esc(x.day||'日期待核对')+'</b><p>首次公开预测　'+firstLabel(x.first)+'</p>'+
 (x.p!=null?'<p>提出日回算　<b>'+ratePct(x.p)+'</b>　'+lv+'% 参考区间 '+reviewBand(x,lv)+'</p><p>历史同组 '+fmt(x.n)+' 件，成法 '+x.hits+' 件。按上级组平滑。'+labels.slice(0,k.length).join(' · ')+'。</p>':'')+
 '<p>回算只使用提出时的特征。首次预测仅列成法日前的存档，日期按 UTC 记录。已成法清单只含成功案例，整体表现见“模型与回测”。</p></section>';
}
function reviewSummary(m){
 const a=Object.values(m.review.items),n=a.filter(x=>x.first).length,v=m.review.check,s=v.top[1];
 $('modelSummary').textContent='第 '+m.congress+' 届 · '+a.length+' 件已成法，'+n+' 件有成法日前的首次预测。'+(n<a.length?'无事前存档时不补填。':'')+'提出日回算只使用当日特征，不能代替原始预测。筛选后可导出 CSV。';
 $('reviewStats').innerHTML='<b>提出日模型 · 第 118 届全部提案回测</b><div class="reviewGrid">'+
 [['实际成法率',ratePct(v.hits/v.n),fmt(v.hits)+' / '+fmt(v.n)+' 件'],['平均精确率 AP',ratePct(v.ap),'成法率的 '+v.lift+' 倍'],['前 5% 精确率',ratePct(s?.precision),'入选提案中成法比例'],['前 5% 召回率',ratePct(s?.recall),'覆盖全部成法案的比例']].map(([name,value,hint])=>'<div>'+name+'<strong>'+value+'</strong>'+hint+'</div>').join('')+'</div><small>预计 '+Math.round(v.expected)+' 件成法，实际 '+v.hits+' 件。'+(v.expected>v.hits?'整体高估，低概率提案也可能成法。':'')+'边界同分按比例计入。下表只列成法案，不能单独用于评价模型。</small>';
}
function reviewTable(rows){
 const lv=rangeLevel();
 table('lawTable',['编号 / 提出日','法规名称','成法日期','首次预测 · 成法','提出日回算 · '+lv+'% 区间','历史成法 / 同组'],rows,r=>{
  const x=reviewOf(r);
  return ['<strong>'+esc(r[0])+'</strong><small>'+esc(r[5])+'</small>','<div class="uClamp">'+esc(r[1])+'</div>'+pills(r),esc(x.day||'待核对'),firstLabel(x.first),'<b>'+ratePct(x.p)+'</b>'+reviewBand(x,lv,true),x.n?x.hits+' / '+fmt(x.n):'—'];
 },detailLaw);
}
function exportReview(rows){
 const lv=rangeLevel();
 saveCsv([['编号','名称','提出日','成法日','首次预测日期 UTC','当时数据日','当时阶段','首次预测成法概率','首次 IRT 情景','提出日回算概率',lv+'% 回算下限',lv+'% 回算上限','同组历史成法','历史组样本','官方链接'],...rows.map(r=>{
 const x=reviewOf(r),f=x.first||[],s=p=>p==null?'':(100*p).toFixed(6)+'%';
 return [r[0],r[1],r[5],x.day,f[0]||'',f[1]||'',f[2]||'',s(f[3]),s(f[4]),s(x.p),...(x.bands?.[lv]||[null,null]).map(s),x.hits??'',x.n??'',official(r)];
 })],'美国已成法预测复盘.csv');
}
let directReview=new URLSearchParams(location.search).get('model')==='enacted';
let directIrt=new URLSearchParams(location.search).get('model')==='irt';
function projection(r){
 const m=projectBook();
 if(!m||m.congress!==window.LAWBOOK.bills.congress||m.day!==window.LAWBOOK.bills.checked?.slice(0,10)||isOrg(r))return;
 if(pgCache.has(r))return pgCache.get(r);
 const row=m.groups[m.matches[r[0]]];
 if(!row)return;
 const [key,base,n,first,both,laws]=row;
 const irt=m.irt.bills[r[0]],waiting=!!irt&&base[1]<1;
 let scenario=null;
 if(waiting){
  // Separate conditional transitions keep P(law) <= P(both) <= P(first).
  // The relative support multiplier is a sensitivity assumption, not fitted to outcomes.
  const origin=r[2].startsWith('s')?2:1;
  const scale=(p,side)=>p===1||!side.ref?p:p*side.share/(p*side.share+(1-p)*side.ref);
  const a=scale(base[0],irt[origin]),b=a*scale(base[1]/base[0],irt[3-origin]);
  scenario=[a,b,b*base[2]/base[1]];
 }
 const result={key,base,n,first,both,laws,irt,waiting,scenario};
 pgCache.set(r,result);return result;
}
function matchProjection(r){
 const f=$('lawModel').value;
 if(!f)return true;
 if(f==='enacted')return !!reviewOf(r);
 const a=projection(r);
 if(!a)return false;
 const x=a.base[2];
 return f==='irt'?!!a.irt:f==='waiting'?a.waiting:f==='high'?x>=.5:f==='low'?x<.1:f==='mid'?x>=.1&&x<.5:true;
}
function orderProjection(found){
 if(reviewMode()){
  const k=$('reviewOrder').value;
  const score=x=>k==='first'?x.first?.[3]??-1:x.p==null?-1:k==='rare'?-x.p:x.p;
  found.sort((a,b)=>k?score(reviewOf(b))-score(reviewOf(a)):reviewOf(b).day.localeCompare(reviewOf(a).day));return;
 }
 const k=$('lawOrder').value;
 if(!k)return;
 function get(r){
  const x=projection(r);
  if(!x)return -1;
  return (k==='scenario'?x.scenario?.[2]:k==='house'?x.irt?.[1].share:k==='senate'?x.irt?.[2].share:x.base[k==='both'?1:2])??-1;
 }
 found.sort((a,b)=>get(b)-get(a));
}
function projectionHeaders(){
 const fields=['只看阶段','细分基准','IRT情景'].flatMap(t=>['至少一院通过','两院均通过','同号成法'].map(k=>t+' · '+k));
 return ['概率区间口径',...[...fields,'众院 IRT 支持占比','参院 IRT 支持占比'].flatMap(s=>[s,s+'下限',s+'上限'])];
}
function projectionCsv(r){
 const a=projection(r);
 if(!a)return Array(projectionHeaders().length).fill('');
 const lv=rangeLevel(),d=bandsFor(r,lv),row=[];
 function push(p,b){
  row.push(p,...(p===1||!b?[null,null]:b));
 }
 for(const [values,intervals] of [[projectBook().stage[a.key[0]],d.phase],[a.base,d.base],[a.scenario,d.scenario]]){
  for(let j=0;j<3;j++)push(values?.[j],intervals?.[j]);
 }
 for(const v of [a.irt?.[1],a.irt?.[2]])push(v?.share,v?.band?.[lv]);
 return [lv+'%',...row.map(p=>p==null?'':(p*100).toFixed(6)+'%')];
}
function noProjection(r){
 if(isOrg(r))return '行政监管议程由主管机构推进，不适用国会表决模型。';
 if(/已成法|后成法|未通过或终止|口袋否决|推翻否决未通过/.test(r[3]))return '已有结案结果，停止预测。';
 if(r[2].endsWith('jres')&&/constitution/i.test(r[1]))return '修宪提案需要特别程序，不适用普通成法模型。';
 return /否决/.test(r[3])?'否决与复议路径的同期样本不足，暂不报概率。':'缺少足够的同期样本或数据正在同步。';
}
function passageLabel(r){
 const x=projection(r);
 if(!x)return !isOrg(r)&&r[2].endsWith('jres')&&/constitution/i.test(r[1])?'<small>修宪 · 不适用</small>':'';
 const b=bandsFor(r,rangeLevel());
 return '<span class="passTag">成法基准 '+pdfPct(x.base[2])+'</span>'+bandLabel(b.base?.[2])+(x.irt?'<small class="irtTag">IRT · '+(x.waiting?'情景 '+pdfPct(x.scenario[2]):'两院已表决')+'</small>'+bandLabel(b.scenario?.[2]):'');
}
function modelNote(){
 const m=projectBook(),v=m.check;
 const compare=v.brier>v.simple?'本次细分模型误差高于只按阶段估计，建议同时参考阶段基准。':'此结果只针对历史留出样本。';
 return '<div class="uDetail passInfo"><h3>本届同号法案的结局</h3><p>按第 '+m.congress+' 届国会 '+m.day+' 的记录，距离换届 '+m.left+' 天。在第 111–118 届分别取距离换届相同天数的在办案，共 '+fmt(m.history)+' 条历史截面。只看原编号能否在该届完成立法，含随后确认的签署。条款被并入其他法案不等于原案成法。截止日不代表仍有同样多的开会日。</p>'+
 '<p>至少一院通过、两院各自通过、最终成法按三个结果分别计数。两院通过版本可能不同。送交总统之后仍有签署和否决等可能。行政规则与修宪不套用此模型，否决后不得简单判为失败。</p>'+
 '<h3>历史分组与回测</h3><p>从阶段开始，依次细分最近行动、提出院、主提人是否属多数党、跨党联署、联署是否达 10 人及案型。每层至少 20 案，最上层加半次成功与失败，逐层向上级收缩，子组权重为 n / [2 × (n + 80)]。联署按当时已出现的签名统计。第 115–117 届逐届向前验证以选择层数，本期最多 '+m.depth+' 层。</p>'+
 (v.n?'<p>第 118 届回测只用前七届拟合，覆盖 '+fmt(v.n)+' 件，实际成法 '+v.hits+' 件，模型期望 '+v.expected+' 件。成法 Brier 误差 '+v.brier+'，只按阶段为 '+v.simple+'，越低越好。'+compare+'罕见结果很多，总体误差小不表示每件预测都准确。</p>':'')+
 (m.ranges?'<h3>80% 与 95% 概率参考区间</h3><p>先按国会届次整组有放回抽样 '+fmt(m.ranges.reps)+' 次，同一届的法案一起保留。每次重新计算已经选定层数内的平滑概率，取中间 80% 或 95% 的结果。再与同组原始通过率的 Wilson 区间取外包范围，并保留点估计。这样即使同类法案从未成法，也能给出非零上限。</p>'+
 (v.buckets?'<p>第 118 届按训练期匹配规则划分互不重叠的组，每组至少 20 件。在 '+v.buckets+' 组中，实际成法率落入 80% 区间的有 '+v.inside[80]+' 组，落入 95% 区间的有 '+v.inside[95]+' 组。实际比例还受当届样本量影响，不能据此检验单个法案的真实成法概率。</p>':'')+
 '<p>每院按整场留出投票的“实际赞成比例减去预测比例”估计新表决的误差。假设残差独立且近似正态，以残差均值为中心，加减 t 临界值 × 样本标准差 × √(1+1/场数)，限制在已假设支持的人数占比至 100% 之间。少于 3 场或无法估计波动时展示全部可行范围。参院仅有 3 场，尤其需要谨慎。</p><p>IRT 情景把历史概率区间和两院支持范围同时代入尚未完成的步骤，固定一般支持水平，按最不利和最有利的边界估算。该范围未作联合覆盖校准。这里的百分比是计算口径，不保证同等命中率，也未计入制度变化、临时排期和所有模型误差。</p>':'')+
 reviewNote(m)+'<h3>科技立场 · 单参数 IRT</h3><p>按两院分开估计。赞成收紧的概率为 logistic（议员倾向 + 议题易获支持程度）。倾向与议题参数分别用标准差 1 和 2.5 的正态先验正则化。委员会票只用于估计倾向，同人同案优先保留全院票，排除代理票和本案投票。新案按全院历史议题平均，另给同主题各一份权重，整体均值占三份。当前主提及在册联署人假设支持，无票且未署名者排除。</p>'+
 m.irt.validation.map((q,i)=>q.items?'<p>'+(i?'参院':'众院')+'逐案留出 '+q.items+' 次全院投票，'+fmt(q.votes)+' 张票。个票 Brier 误差 '+q.brier+'，院内历史均值为 '+q.simple+'。整场赞成占比平均绝对误差 '+q.mae+' 个百分点。</p>':'').join('')+
 '<p>逐案留出允许使用其他年份投票，不能替代按时间的前瞻检验。参院全院样本主要是修正案和决议信号。科技主题仅覆盖已核对限制方向的提案，支持占比不等于达到法定门槛、突破阻挠或获得排期的概率。</p>'+
 '<h3>立场情景如何影响结果</h3><p>每个仍待通过的院，将该步条件概率的赔率乘以“本案支持占比 ÷ 同一批议员对一般科技管制的支持占比”。先算提出院，再算另一院，保留历史两院通过后的成法比例。已经完成的步骤不再调整。这是敏感性假设，没有用历史成法结果校准。没有可比主题时不外推其他议题立场，主要差异来自署名。两院均已通过后只看立法进程。</p><p>'+
 link('https://www.govinfo.gov/bulkdata/BILLSTATUS','GovInfo 历史状态')+'　'+link('https://mc-stan.org/docs/2_31/stan-users-guide/item-response-models.html','IRT 方法')+'</p></div>';
}
function setupProjection(){
 const m=projectBook();
 $('lawModelPanel').hidden=europe||!m;
 $('lawModel').value=$('lawOrder').value='';
 if(europe||!m)return;
 $('reviewOrder').value='';
 $('modelSummary').dataset.standard=m.day+' · 距换届 '+m.left+' 天。'+fmt(Object.keys(m.matches).length)+' 件有历史基准，'+Object.keys(m.irt.bills).length+' 件对华科技提案另估议员支持。点估计下方为概率参考区间，点击法案可切换区间并查看回测。IRT 情景只用于敏感性分析。'+(m.check.brier>m.check.simple?'上届回测中，细分成法基准误差高于仅看阶段，详情可对照。':'');
 if(directReview&&m.review){$('lawModel').value='enacted';directReview=false}
 $('quickReview').hidden=!m.review;
 $('quickReview').onclick=()=>{const open=reviewMode();setup();if(!open){$('lawModel').value='enacted';filterLaw()}};
 if(directIrt){$('lawModel').value='irt';$('lawOrder').value='base';directIrt=false}
 $('modelInfo').onclick=()=>modal('成法概率 · 模型与回测',modelNote());
 $('quickIrt').onclick=()=>{setup();$('lawModel').value='irt';$('lawOrder').value='base';filterLaw()};
}
function relatedPassage(r){
 const book=window.LAWBOOK.bills,ids=book.signals?.[r[0]]?.[3]||[];
 if(!ids.length)return '';
 const rows=[...book.rows,...book.archive].filter(t=>ids.includes(t[0]));
 return rows.length?'<details><summary>相关提案 '+rows.length+' 件 · 各编号独立估计</summary><p>关联不保证文本相同。若条款随其他法案落地，原编号仍可能不成法。</p>'+rows.map(t=>'<button class="irtPerson" data-related-law="'+esc(t[0])+'"><span>'+esc(t[0])+' · '+esc(t[3])+'<small>'+esc(t[1])+'</small></span><b>'+(projection(t)?pdfPct(projection(t).base[2]):'查看')+' ›</b></button>').join('')+'</details>':'';
}
function passageCard(r){
 const x=projection(r);
 if(!x&&!isOrg(r)&&reviewOf(r))return reviewCard(reviewOf(r));
 if(!x)return '<div class="nextCard">'+esc(noProjection(r))+'</div>';
 const m=projectBook(),k=x.key,phase=m.stage[k[0]],labels=[k[0],['近 30 天内行动','上次行动距今 31–120 天','上次行动距今超过 120 天'][k[1]],k[2]?'参院发起':'众院发起',k[3]?'多数党主提':'非多数党主提',k[4]?'跨党联署':'无跨党联署',k[5]?'联署 ≥ 10 人':'联署 < 10 人',k[6]?'联合决议':'法案'];
 const lv=rangeLevel(),bands=bandsFor(r,lv);
 const original=window.LAWBOOK.firstPassage?.[m.congress]?.[r[0]];
 const summary=(values,intervals)=>values.map((p,i)=>bandPoint(p,intervals?.[i])).join('');
 return '<section class="passInfo nextCard"><b>第 '+m.congress+' 届 · 通过概率</b>　'+m.day+' · 距换届 '+m.left+' 天'+
 (bands.base?'<div class="bandKey"><label>概率参考区间 <select id="cardLevel" aria-label="详情预测区间">'+['95','80'].map(v=>'<option value="'+v+'" '+(v===lv?'selected':'')+'>'+v+'%</option>').join('')+'</select></label><span>圆点为估计值，横线为范围 · 0–100%</span></div>':'')+
 '<div class="passGrid"><span>估计口径</span><span>至少一院</span><span>两院各自</span><span>最终成法</span><span>只看阶段</span>'+summary(phase,bands.phase)+'<span>细分基准</span>'+summary(x.base,bands.base)+(x.scenario?'<span>IRT 情景</span>'+summary(x.scenario,bands.scenario):'')+'</div>'+
 (m.check.buckets?'<p class="passDiagnostic">上届回测 · '+m.check.buckets+' 个组中有 '+m.check.inside[lv]+' 组实际成法率落在 '+lv+'% 细分参考区间内。区间不保证覆盖，IRT 情景未经独立成法回测。</p>':'')+
 '<p>同期可比 '+fmt(x.n)+' 件，至少一院通过 '+fmt(x.first)+' 件，两院均通过 '+fmt(x.both)+' 件，成法 '+fmt(x.laws)+' 件。细分基准向上级组平滑。'+(x.laws<5?'成法样本稀少，结果不稳定。':'')+'</p><p>'+esc(labels.slice(0,k.length).join(' · '))+'。'+(m.check.brier>m.check.simple?'第 118 届回测中，只看阶段的整体成法误差较低。':'')+'</p>'+
 (x.irt?'<h3>对华科技管制 · '+esc(x.irt[0])+'</h3><div class="chamberGrid">'+x.irt.slice(1).map((a,i)=>{
  const known=a.values.filter(p=>p!=null).length;
  return '<button data-irt="'+i+'">'+(i?'参议院':'众议院')+(x.base[1]===1||x.base[0]===1&&i===Number(r[2].startsWith('s'))?' · 已过院，模拟支持':' · 预估支持占比')+'<strong>'+expectedShare(a.share)+'</strong>'+(a.band?'<span class="shareRange">'+lv+'% 参考范围 '+bandText(a.band[lv])+'</span>':'')+'<small>一般管制 '+expectedShare(a.ref)+' · 覆盖 '+known+' / '+a.values.length+' 人<br>全院参考票 '+a.floor+' 次 · 同主题 '+a.same+' 次<br>查看议员与依据 ›</small></button>';
 }).join('')+'</div><p>仅估计若交付表决时的支持，排除本案已知票型。参院样本少。'+(x.waiting?'立场情景只调整尚未通过的院，尚未经成法回测。':'两院已表决，议员立场不再改变成法估计。')+'</p>':'<p>无匹配的对华科技管制样本，仅按立法进度估计。</p>')+
 (original?'<p>首次预测（UTC） · '+firstLabel(original)+'　当时数据日 '+esc(original[1])+'</p>':'')+
 (x.irt?relatedPassage(r):'')+'<button id="passHelp">模型、误差与适用范围</button></section>';
}
function bindProjection(r){
 const a=projection(r);
 if(!a||!$('passHelp'))return;
 if($('cardLevel'))$('cardLevel').onchange=e=>{
  const section=e.target.closest('section.passInfo');
  $('lawLevel').value=e.target.value;
  section.outerHTML=passageCard(r);
  bindProjection(r);
  if(!$('lawArea').hidden&&!europe)filterLaw();
 };
 $('passHelp').onclick=()=>modal('本届成法预测 · 模型说明',modelNote());
 for(const b of document.querySelectorAll('#detail [data-related-law]'))b.onclick=()=>{
  const book=window.LAWBOOK.bills;
  const row=[...book.rows,...book.archive].find(t=>t[0]===b.dataset.relatedLaw);
  if(row)openRecord(row,false);
 };
 for(const b of document.querySelectorAll('#detail [data-irt]'))b.onclick=()=>showIrt(r,a.irt,+b.dataset.irt);
}
function showIrt(r,irt,i){
 const model=projectBook().irt,v=irt[i+1],ch=i?'参院':'众院';
 const persons=model.members[i].map(([id,zh,name,g,st],j)=>({id,zh,name,g,st,score:v.values[j],n:v.counts[j],s:v.sponsors.includes(j)}));
 persons.sort((a,b)=>(b.score??-1)-(a.score??-1)||b.n-a.n);
 const groups=['D','R','I'].map(k=>{
  const total=persons.filter(p=>p.g===k),p=total.filter(x=>x.score!=null);
  return total.length?party(k)+' '+(p.length?expectedShare(p.reduce((s,x)=>s+x.score,0)/p.length):'—')+'（'+p.length+'/'+total.length+'）':'';
 }).filter(Boolean);
 const key=projectBook().congress+r[0].toLowerCase().replace(/[.\s]/g,'');
 const evidence=model.samples.filter(t=>t[5]===ch&&t[6]!==key);
 modal(r[0]+' · '+ch+' IRT 支持倾向','<div class="uDetail passInfo"><h3>'+groups.join('　')+'</h3><p>按当前党派统计覆盖人数。主提及联署按支持处理，未观察到投票且未署名者不估。点击姓名查看人物资料。</p>'+
 '<details><summary>参考表决与官方票型</summary>'+evidence.map(v=>'<p>'+v[0]+' · '+esc(v[4])+' · '+esc(v[2])+'　'+link(v[3],v[1])+'</p>').join('')+'</details><input id="irtSearch" type="search" aria-label="检索议员" placeholder="姓名、党派或选区"><div id="irtNames"></div></div>');
 function paint(){
  const q=$('irtSearch').value.trim().toLowerCase();
  const list=persons.filter(p=>[p.zh,p.name,party(p.g),p.st,p.id].join(' ').toLowerCase().includes(q));
  $('irtNames').innerHTML=list.map(p=>'<button class="irtPerson" data-irt-id="'+esc(p.id)+'"><span>'+esc(p.zh)+' · '+esc(p.st)+'<small>'+esc(p.name)+' · '+esc(party(p.g))+'</small></span><b>'+expectedShare(p.score)+'<small>'+(p.s?'主提 / 联署':p.n?p.n+' 次计分票':'无票')+'</small></b></button>').join('')||'没有匹配的议员。';
 }
 $('irtSearch').oninput=paint;
 $('irtNames').onclick=e=>{const b=e.target.closest('[data-irt-id]');if(b)directory.fromIrt(b.dataset.irtId)};
 paint();
}
