const projectBook=()=>window.LAWBOOK?.passage;
const probText=p=>!Number.isFinite(p)?'—':p===1?'已通过':p<.0001?'<0.01%':p>.999?'>99.9%':(100*p).toFixed(p<.01?2:1)+'%';
const expectedShare=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'—';
const pdfPct=v=>esc(probText(v));
const pgCache=new WeakMap();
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
 const a=projection(r);
 if(!a)return false;
 const x=a.base[2];
 return f==='irt'?!!a.irt:f==='waiting'?a.waiting:f==='high'?x>=.5:f==='low'?x<.1:f==='mid'?x>=.1&&x<.5:true;
}
function orderProjection(found){
 const k=$('lawOrder').value;
 if(!k)return;
 function get(r){
  const x=projection(r);
  if(!x)return -1;
  return (k==='scenario'?x.scenario?.[2]:k==='house'?x.irt?.[1].share:k==='senate'?x.irt?.[2].share:x.base[k==='both'?1:2])??-1;
 }
 found.sort((a,b)=>get(b)-get(a));
}
function projectionCsv(r){
 const a=projection(r);
 if(!a)return Array(6).fill('');
 return [...a.base,a.scenario?.[2],a.irt?.[1].share,a.irt?.[2].share].map(p=>p==null?'':(p*100).toFixed(4)+'%');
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
 return '<span class="passTag">成法基准 '+pdfPct(x.base[2])+'</span>'+(x.irt?'<small class="irtTag">IRT · '+(x.waiting?'情景 '+pdfPct(x.scenario[2]):'两院已表决')+'</small>':'');
}
function modelNote(){
 const m=projectBook(),v=m.check;
 const compare=v.brier>v.simple?'本次细分模型误差高于只按阶段估计，建议同时参考阶段基准。':'此结果只针对历史留出样本。';
 return '<div class="uDetail passInfo"><h3>本届同号法案的结局</h3><p>按第 '+m.congress+' 届国会 '+m.day+' 的记录，距离换届 '+m.left+' 天。在第 111–118 届分别取距离换届相同天数的在办案，共 '+fmt(m.history)+' 条历史截面。只看原编号能否在该届完成立法，含随后确认的签署。条款被并入其他法案不等于原案成法。截止日不代表仍有同样多的开会日。</p>'+
 '<p>至少一院通过、两院各自通过、最终成法按三个结果分别计数。两院通过版本可能不同。送交总统之后仍有签署和否决等可能。行政规则与修宪不套用此模型，否决后不得简单判为失败。</p>'+
 '<h3>历史分组与回测</h3><p>从阶段开始，依次细分最近行动、提出院、主提人是否属多数党、跨党联署、联署是否达 10 人及案型。每层至少 20 案，最上层加半次成功与失败，逐层向上级收缩，子组权重为 n / [2 × (n + 80)]。联署按当时已出现的签名统计。第 115–117 届逐届向前验证以选择层数，本期最多 '+m.depth+' 层。</p>'+
 (v.n?'<p>第 118 届回测只用前七届拟合，覆盖 '+fmt(v.n)+' 件，实际成法 '+v.hits+' 件，模型期望 '+v.expected+' 件。成法 Brier 误差 '+v.brier+'，只按阶段为 '+v.simple+'，越低越好。'+compare+'罕见结果很多，总体误差小不表示每件预测都准确。</p>':'')+
 '<h3>科技立场 · 单参数 IRT</h3><p>按两院分开估计。赞成收紧的概率为 logistic（议员倾向 + 议题易获支持程度）。倾向与议题参数分别用标准差 1 和 2.5 的正态先验正则化。委员会票只用于估计倾向，同人同案优先保留全院票，排除代理票和本案投票。新案按全院历史议题平均，另给同主题各一份权重，整体均值占三份。当前主提及在册联署人假设支持，无票且未署名者排除。</p>'+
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
 $('modelSummary').textContent=m.day+' · 距换届 '+m.left+' 天。'+fmt(Object.keys(m.matches).length)+' 件有历史基准，'+Object.keys(m.irt.bills).length+' 件对华科技提案另估议员支持。点击法案看分阶段概率。IRT 情景只用于敏感性分析。'+(m.check.brier>m.check.simple?'上届回测中，细分成法基准误差高于仅看阶段，详情可对照。':'');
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
 if(!x)return '<div class="nextCard">'+esc(noProjection(r))+'</div>';
 const m=projectBook(),k=x.key,phase=m.stage[k[0]],labels=[k[0],['近 30 天内行动','上次行动距今 31–120 天','上次行动距今超过 120 天'][k[1]],k[2]?'参院发起':'众院发起',k[3]?'多数党主提':'非多数党主提',k[4]?'跨党联署':'无跨党联署',k[5]?'联署 ≥ 10 人':'联署 < 10 人',k[6]?'联合决议':'法案'];
 const summary=values=>values.map(p=>'<b>'+pdfPct(p)+'</b>').join('');
 return '<section class="passInfo nextCard"><b>第 '+m.congress+' 届 · 通过概率</b>　'+m.day+' · 距换届 '+m.left+' 天'+
 '<div class="passGrid"><span>估计口径</span><span>至少一院</span><span>两院各自</span><span>最终成法</span><span>只看阶段</span>'+summary(phase)+'<span>细分基准</span>'+summary(x.base)+(x.scenario?'<span>IRT 情景</span>'+summary(x.scenario):'')+'</div>'+
 '<p>同期可比 '+fmt(x.n)+' 件，至少一院通过 '+fmt(x.first)+' 件，两院均通过 '+fmt(x.both)+' 件，成法 '+fmt(x.laws)+' 件。细分基准向上级组平滑。'+(x.laws<5?'成法样本稀少，结果不稳定。':'')+'</p><p>'+esc(labels.slice(0,k.length).join(' · '))+'。'+(m.check.brier>m.check.simple?'第 118 届回测中，只看阶段的整体成法误差较低。':'')+'</p>'+
 (x.irt?'<h3>对华科技管制 · '+esc(x.irt[0])+'</h3><div class="chamberGrid">'+x.irt.slice(1).map((a,i)=>{
  const known=a.values.filter(p=>p!=null).length;
  return '<button data-irt="'+i+'">'+(i?'参议院':'众议院')+(x.base[1]===1||x.base[0]===1&&i===Number(r[2].startsWith('s'))?' · 已过院，模拟支持':' · 预估支持占比')+'<strong>'+expectedShare(a.share)+'</strong><small>一般管制 '+expectedShare(a.ref)+' · 覆盖 '+known+' / '+a.values.length+' 人<br>全院参考票 '+a.floor+' 次 · 同主题 '+a.same+' 次<br>查看议员与依据 ›</small></button>';
 }).join('')+'</div><p>仅估计若交付表决时的支持，排除本案已知票型。参院样本少。'+(x.waiting?'立场情景只调整尚未通过的院，尚未经成法回测。':'两院已表决，议员立场不再改变成法估计。')+'</p>':'<p>无匹配的对华科技管制样本，仅按立法进度估计。</p>')+
 (x.irt?relatedPassage(r):'')+'<button id="passHelp">模型、误差与适用范围</button></section>';
}
function bindProjection(r){
 const a=projection(r);
 if(!a||!$('passHelp'))return;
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
