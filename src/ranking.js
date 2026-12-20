let rankingData;
const rankScore=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(3):'—';
const rankHit=v=>Number.isFinite(v)?v.toFixed(1)+'%':'—';
const rankProb=v=>v==null?'—':v<.001?'&lt;0.001':v.toFixed(3);
const rankSig=x=>x.avgTest?.adjusted<.05||x.winTest?.adjusted<.05;
function rankInterval(t,win=false){
 const f=win?rankHit:rankScore;
 return t?f(t.low)+' 至 '+f(t.high):'—';
}
function rankTestCell(t){
 if(!t)return '<small>未检验</small>';
 return '<small class="'+(t.adjusted<.05?'rankSig':'')+'">校正 p '+rankProb(t.adjusted)+(t.adjusted<.05?' · 显著':'')+'</small>';
}
function rankTable(){
 if(!rankingData)return;
 const {results,config}=rankingData;
 const key=$('rankSort').value,range=$('rankGroup').value,q=normal($('rankSearch').value);
 const score=r=>key==='floor'?r.avgTest?.low:r[key];
 const sorted=[...results].sort((a,b)=>Number(!!a.excluded)-Number(!!b.excluded)||
   (a.excluded?b.n-a.n:score(b)-score(a))||b.n-a.n||a.id.localeCompare(b.id));
 sorted.forEach((r,i)=>{r.place=r.excluded?null:i&&score(r)===score(sorted[i-1])?sorted[i-1].place:i+1});
 const show=sorted.filter(r=>(!q||r.query.includes(q))&&(!range||(range==='in'?!r.excluded:range==='out'?!!r.excluded:!r.excluded&&rankSig(r))));
 $('rankCaption').textContent='共 '+fmt(show.length)+' 人 · '+config.title+'。点击议员查看买入、卖出和逐笔收益。收益单位为百分点，未上榜者按笔数排列。';
 table('rankTable',['排名','议员 / 当前席位','有效笔数','基准日 / 等效日','方向超额收益','胜率','收益 95% 区间'],show,r=>[
  r.place?'<b class="rankNum">'+r.place+'</b>':'—',
  '<b>'+esc(heading(r.person))+'</b><small>'+esc(alias(r.person))+'</small><small>'+esc(r.person.role+' · '+r.person.code+' · '+party(r.person))+'</small>',
  '<b>'+fmt(r.n)+'</b><small>买 '+fmt(r.buy.n)+'　卖 '+fmt(r.sell.n)+'</small>',
  fmt(r.days)+' / '+r.effective.toFixed(1),
  '<b class="'+(r.avg>0?'rankUp':r.avg<0?'rankDown':'')+'">'+rankScore(r.avg)+'</b>'+rankTestCell(r.avgTest),
  '<b>'+rankHit(r.win)+'</b>'+rankTestCell(r.winTest),
  rankInterval(r.avgTest)+(r.excluded?'<small>'+esc(r.excluded)+'</small>':'')
 ],rankDetail);
}
function rankRun(){
 const form=$('rankForm');
 if(!form.checkValidity()){
  $('rankSummary').textContent='请输入 1–252 的整数交易日数和至少 30 的整数笔数。';
  $('rankCaption').textContent='';$('rankTable').replaceChildren();rankingData=null;return;
 }
 const config={},year=$('rankYear').value;
 for(const k of ['Clock','Weight','Owner','Side','Chamber'])config[k.toLowerCase()]=$('rank'+k).value;
 config.from=year?year+'-01-01':'';config.until=year?year+'-12-31':asDate();
 config.lag=+$('rankLag').value;
 config.title=[year||'全部历史',config.clock==='day'?'交易日':'披露日',config.lag+' 个交易日',config.weight==='count'?'笔数等权':'金额加权',config.side==='buy'?'仅买入':config.side==='sell'?'仅卖出':'买卖合计',config.chamber||'两院',stockOwner[config.owner]||'全部持有人'].join(' · ');
 const minimum=+$('rankMin').value;
 const {results,tests}=rankCompute(ledger.events,window.EVENT_PRICES,config);
 const current=new Map(ledger.annual.members.map(x=>[x.id,x]));
 for(const r of results){
  r.person=current.get(r.id)||r.x;
  r.query=normal([r.person.name,r.person.alias,r.person.zh,r.person.code,r.person.area,r.id,party(r.person)].join(' '));
  r.excluded=!r.n?'暂无有效行情或交易':r.n<minimum?'不足 '+minimum+' 笔':r.reason;
 }
 rankingData={results,tests,config};
 const ranked=results.filter(r=>!r.excluded);
 const sum=k=>results.reduce((a,b)=>a+b[k],0);
 $('rankSummary').innerHTML='<div class="nums">'+[['有相关申报的议员',results.length],['达到上榜门槛',ranked.length],['可计算交易',sum('n')],['上榜者收益显著',ranked.filter(r=>r.avgTest?.adjusted<.05).length],['上榜者胜率显著',ranked.filter(r=>r.winTest?.adjusted<.05).length]].map(([name,value])=>'<div>'+name+'<b>'+fmt(value)+'</b></div>').join('')+'</div>'+
 '<p><b>买入后跑赢、卖出后跑输标普 500 算胜。</b> 同日交易合并估计误差。'+(tests?'共校正 '+fmt(tests)+' 项检验。':'当前样本不足以检验显著性。')+
 (ranked.length?'排名靠前不代表有稳定优势。':'当前条件下无人上榜，仍可查看样本。')+
 ' '+[['immature','未到期'],['missing','缺行情或日期'],['unknown','缺金额']].filter(([key])=>sum(key)).map(([key,text])=>fmt(sum(key))+' 笔'+text+'，未计入。').join('')+(stockArchive.failed?'历史文件加载失败，当前仅含近期数据。':'')+'</p>';
 rankTable();
}
function rankDetail(r){
 const {config}=rankingData,days=window.EVENT_PRICES.days;
 const stat=(label,x)=>'<div>'+label+' · '+fmt(x.n)+' 笔<strong>'+rankScore(x.avg)+'</strong><small>胜率 '+rankHit(x.win)+'</small></div>';
 const test=(label,m,win)=>'<p>'+label+' 95% 区间 '+rankInterval(m,win)+'　原始 p '+rankProb(m?.p)+'　校正 p '+rankProb(m?.adjusted)+'</p>';
 modal(heading(r.person)+' · 交易表现','<div class="uDetail txDetail rankDetail"><p>'+esc(config.title)+'</p>'+
 '<p>'+esc(r.person.name+' · '+(r.excluded?'未上榜，'+r.excluded:'第 '+r.place+' 名'))+'　<button id="rankProfile">查看人物资料 ›</button></p>'+
 '<div class="flowGrid">'+stat('买入',r.buy)+stat('卖出',r.sell)+stat('合计',r)+'</div>'+
 '<p>方向超额收益，单位为百分点。卖出取相反数。'+(config.weight==='amount'?'有效申报金额合计约 '+wan(r.weight)+' 万美元。':'')+'</p>'+
 '<p>可用 '+fmt(r.n)+' / '+fmt(r.raw)+' 笔，涉及 '+fmt(new Set(r.items.map(e=>e.r.ticker)).size)+' 只股票、'+r.days+' 个基准日，等效 '+r.effective.toFixed(1)+' 天，样本跨度 '+fmt(r.span)+' 个交易日。未到期 '+r.immature+' 笔，缺行情或日期 '+r.missing+' 笔，缺金额 '+r.unknown+' 笔。</p>'+
 (r.reason?'<p>未检验 · '+esc(r.reason)+'</p>':test('收益',r.avgTest,false)+test('胜率',r.winTest,true))+
 '<h3>有效交易明细</h3><div id="rankEvents"></div></div>');
 $('rankProfile').onclick=()=>profile(r.person);
 const items=r.items.slice().sort((a,b)=>b.i-a.i||b.r.day.localeCompare(a.r.day));
 const box=$('rankEvents'),total=Math.ceil(items.length/10);
 function draw(page){
  const off=(page-1)*10;
  box.innerHTML=(total>1?'<div class="lagNav"><button id="rankPrev" '+(page===1?'disabled':'')+'>上一页</button>'+pageJump(page,total)+'<button id="rankNext" '+(page===total?'disabled':'')+'>下一页</button></div>':'')+
   (items.length?items.slice(off,off+10).map(e=>'<article>'+tradeTag(e.r)+' <b>'+esc(e.r.ticker)+' · '+esc(e.r.amount)+'</b> · '+esc(stockOwner[e.r.owner]||'未注明')+'　'+sourceLine(e.r)+
   '<p>交易 '+esc(e.r.day)+' · 披露 '+esc(e.r.filed)+' · 权重 '+(100*e.weight/r.weight).toFixed(3)+'%</p><p>'+days[e.i]+' → '+days[e.j]+'　个股 '+lagNumber(e.ret)+'　标普 '+lagNumber(e.bench)+'　<b class="'+(e.score>0?'rankUp':'rankDown')+'">方向超额 '+rankScore(e.score)+' · '+(e.score>0?'胜':e.score<0?'负':'平')+'</b></p></article>').join(''):'<p>无有效交易。</p>');
  if(total>1){
   $('rankPrev').onclick=()=>draw(page-1);$('rankNext').onclick=()=>draw(page+1);
   bindPageJump(box,draw);
  }
 }
 draw(1);
}
async function showRanking(){
 document.querySelector('h1').textContent='议员投资能力榜';document.title='议员投资能力榜 · 贸易防御观察';
 $('export').hidden=true;$('help').onclick=()=>modal('排行榜计算方法','<div class="uDetail">'+[...$('rankRules').querySelectorAll('p')].map(p=>p.outerHTML).join('')+'</div>');
 $('asof').textContent='正在读取交易与历史收盘价…';
 try{await Promise.all([getLedger(),loadStudy()])}catch(e){
  if(!$('ranking').hidden)$('asof').textContent='交易或收盘价加载失败，请刷新后重试。';return;
 }
 if($('ranking').hidden)return;
 $('asof').textContent='行情截至 '+window.EVENT_PRICES.days.at(-1)+'　·　交易检查（北京） '+ledger.checked;
 if(!$('rankForm').dataset.ready){
  for(const y of [...new Set(ledger.events.flatMap(r=>[r.day.slice(0,4),r.filed.slice(0,4)]))].sort().reverse())option('rankYear',y,y+' 年');
  for(const [value,label] of Object.entries(stockOwner))option('rankOwner',value,label);
  $('rankForm').onsubmit=e=>{e.preventDefault();rankRun()};
  $('rankForm').onchange=rankRun;
  $('rankForm').oninput=e=>{if(e.target.type==='number')rankRun()};
  $('rankSearch').oninput=rankTable;
  $('rankSort').onchange=$('rankGroup').onchange=rankTable;
  $('rankReset').onclick=()=>{$('rankForm').reset();$('rankSearch').value='';$('rankGroup').value='';$('rankSort').value='floor';rankRun()};
  $('rankForm').dataset.ready='1';
 }
 rankRun();
}
