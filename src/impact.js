const wan=v=>(v/10000).toLocaleString('zh-CN',{maximumFractionDigits:2});
function renderFlow(rows){
 const total=newFlow();
 for(const r of rows)addFlow(total,r);
 const item=(label,p)=>'<div>'+label+'<strong>'+wan(midUSD(p))+'</strong><small>区间 '+wan(p[0])+' 至 '+wan(p[1])+'</small></div>';
 $('flowTotals').innerHTML=item('买入规模',total.buy)+item('卖出规模',total.sell)+item('净买入规模',netRange(total))+
 '<small>'+(netRange(total)[0]<0&&netRange(total)[1]>0?'<b>净额区间跨零，无法确定净买卖方向。</b> ':'')+'单位为万美元，粗体为披露区间中点估算。净额下限 = 买入下限 − 卖出上限，上限反向计算。交换不计，期权按申报金额计，不折算标的市值。'+(total.missing?'另有 '+total.missing+' 笔金额不完整，未计入规模。':'')+'</small>';
}
let lagRows=[],studyLoad,lagVersion=0,lagSignature='';
function loadStudy(){
 if(window.EVENT_PRICES)return Promise.resolve(window.EVENT_PRICES);
 if(!studyLoad)studyLoad=new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src='impact-prices.js';
  el.onload=()=>window.EVENT_PRICES?resolve(window.EVENT_PRICES):reject();
  el.onerror=reject;document.head.append(el)
 }).catch(e=>{studyLoad=null;throw e});
 return studyLoad;
}
function refreshStudy(rows){
 lagRows=rows;
 const signature=JSON.stringify(['tradeQ','tradeKind','tradeAction','tradeTime','tradeClock','tradeChamber','tradeOwner','tradeSymbol','amountFilter','lagDays','lagMode','lagWindow'].map(k=>$(k).value));
 if(signature===lagSignature)return;
 lagSignature=signature;lagVersion++;
 const filed=$('tradeClock').value==='filed';
 $('lagScope').textContent=($('tradeSymbol').value||'全部股票')+' · '+$('tradeTime').selectedOptions[0].textContent+' · '+(filed?'按披露日':'按交易日')+' · '+fmt(rows.length)+' 笔筛选记录。仅分析正股，比较净买入和净卖出后 1–252 个交易日的表现。';
 $('lagResult').textContent=rows.some(r=>!r.opt&&!r.flag&&(isBuy(r)||isSell(r)))?'':'当前没有可用的正股买卖。请检查资产类型或其他筛选条件。';
}
function setupStudy(){
 for(const id of ['lagMode','lagDays','lagWindow'])$(id).oninput=()=>refreshStudy(lagRows);
 $('lagForm').onsubmit=e=>{e.preventDefault();calculateLag()};
 $('lagAll').onclick=()=>{
  if(!$('lagForm').reportValidity())return;
  $('tradeTime').value='0';paintActivity();calculateLag();
 };
}
const lagNumber=(x,suffix='%')=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(3)+suffix:'—';
function groupBox(name,g){
 return '<div>'+name+' · '+fmt(g.n)+' 个事件<strong>'+lagNumber(g.avg,' 个百分点')+'</strong>'+
 (g.n?'<small>平均涨跌 '+lagNumber(g.ret)+'　跑赢率 '+g.hit.toFixed(1)+'%</small>':'<small>缺少可用样本</small>')+'</div>';
}
function lagDetails(s,m,mode){
 const list=[...s.buys,...s.sells].sort((a,b)=>b.index-a.index||a.ticker.localeCompare(b.ticker));
 if(!list.length)return;
 let offset=0;
 function show(){
  const html=list.slice(offset,offset+30).map(e=>'<div class="lagEvent"><b>'+esc(e.ticker)+' · '+(e.flow>0?'净买入':'净卖出')+' '+(mode==='count'?Math.abs(e.flow)+' 笔':wan(Math.abs(e.flow))+' 万美元（估）')+'</b><br>'+(e.start===e.index?'':'基准 '+m.days[e.index]+'　')+m.days[e.start]+' → '+m.days[e.index+s.lag]+'　个股 '+lagNumber(e.ret)+'　标普 '+lagNumber(e.bench)+'　超额 '+lagNumber(e.excess,' 个百分点')+'</div>').join('');
  if(!$('lagBody'))modal('滞后 '+s.lag+' 个交易日 · 事件明细','<div id="lagBody" class="uDetail"></div>');
  $('lagBody').innerHTML='<div class="lagNav"><button id="lagPrev" '+(offset?'':'disabled')+'>上一页</button> '+(offset+1)+'–'+Math.min(list.length,offset+30)+' / '+list.length+' <button id="lagNext" '+(offset+30<list.length?'':'disabled')+'>下一页</button><input type="number" min="1" max="'+Math.ceil(list.length/30)+'" value="'+(1+offset/30)+'" id="lagPage" aria-label="跳转页码"><button id="lagGo">跳转</button></div>'+html;
  $('lagBody').closest('dialog')?.scrollTo(0,0);
  $('lagPrev').onclick=()=>{offset-=30;show()};
  $('lagNext').onclick=()=>{offset+=30;show()};
  $('lagGo').onclick=()=>{if($('lagPage').reportValidity()){offset=30*(Math.max(1,+$('lagPage').value)-1);show()}};
  $('lagPage').onkeydown=e=>{if(e.key==='Enter')$('lagGo').click()};
 }
 show();
}
async function calculateLag(){
 const result=$('lagResult'),lag=+$('lagDays').value,mode=$('lagMode').value,clock=$('tradeClock').value;
 if(!Number.isInteger(lag)||lag<1||lag>252||!lagRows.some(r=>!r.opt&&!r.flag&&(isBuy(r)||isSell(r))))return;
 const single=$('lagWindow').value==='one';
 const version=++lagVersion;
 result.textContent='正在载入交易日行情并计算…';
 try{
  const market=await loadStudy();
  if(version!==lagVersion)return;
  const sample=eventSample(lagRows,market,clock,mode),sk=sample.skips;
  const study=[...new Set([1,5,10,20,60,lag])].sort((a,b)=>a-b).map(n=>lagStudy(sample,market,n,single));
  const s=study.find(r=>r.lag===lag);
  const ciText=r=>r.ci?r.ci.map(n=>lagNumber(n,'')).join(' 至 '):'—';
  const span=Math.max(.001,...study.flatMap(r=>r.ci||[Math.abs(r.diff||0)]).map(Math.abs));
  const coord=n=>(50+47*n/span).toFixed(2)+'%';
  function strip(r){
   if(!Number.isFinite(r.diff))return '<span>—</span>';
   const line=r.ci?'<i style="left:'+coord(r.ci[0])+';right:'+coord(-r.ci[1])+'"></i>':'';
   return '<span class="lagError" aria-hidden="true">'+line+'<em style="left:'+coord(r.diff)+'"></em></span>';
  }
  const adjusted=s.ci&&Math.abs(s.diff)>(study.length===5?2.576:2.639)*((s.ci[1]-s.ci[0])/3.92);
  const finding=s.ci?(s.ci[0]<=0&&s.ci[1]>=0?'区间包含零，未观察到明确差异。':adjusted?'本表各期限同时检验后，差异仍达到 5% 显著水平。':'单个期限的区间不含零，但同时检验本表各期限后未达 5% 显著水平。'):s.diff===undefined?'需要同时有净买入和净卖出事件才能比较。':'有效日期或样本跨度不足，暂不判断显著性。';
  result.innerHTML='<p><b>第 '+lag+' 个交易日'+(single?'单日':'累计')+' · 相对标普 500 的平均超额收益</b>　行情截至 '+esc(market.days.at(-1))+'</p><div class="flowGrid lagCards">'+
   groupBox('净买入组',s.buy)+groupBox('净卖出组',s.sell)+'<div>买入组 − 卖出组<strong>'+lagNumber(s.diff,' 个百分点')+'</strong><small>95% 区间 '+ciText(s)+'</small></div></div>'+
   '<p>'+finding+' 只能说明样本关联，不能证明议员交易影响了股价。</p>'+
   '<div class="lagScroll"><div class="lagGrid"><b>交易日</b><b>买入组</b><b>卖出组</b><b>差值</b><b class="lagScale">负　 0　 正</b><b>95% 区间</b><b>事件数（买 / 卖）</b>'+
   study.map(r=>'<div class="lagRow '+(r===s?'chosen':'')+'"><button data-horizon="'+r.lag+'">+'+r.lag+' 日</button><span>'+lagNumber(r.buy.avg,'')+'</span><span>'+lagNumber(r.sell.avg,'')+'</span><b>'+lagNumber(r.diff,'')+'</b>'+strip(r)+'<span>'+ciText(r)+'</span><span>'+fmt(r.buy.n)+' / '+fmt(r.sell.n)+'</span></div>').join('')+'</div></div>'+
   '<p>单位为百分点。圆点为差值，横线为 95% 区间，竖线为零。点击期限可切换。'+(s.buy.n+s.sell.n?'<button id="lagOpen">查看 '+fmt(s.buy.n+s.sell.n)+' 个事件</button>':'')+'</p>'+
   '<p>剔除非正股买卖或特殊交易 '+fmt(sk.other)+' 笔，基准日无效 '+fmt(sk.calendar)+' 笔，非交易日披露顺延 '+fmt(sample.shifted)+' 笔。合并后剔除方向不确定或金额缺失 '+fmt(sk.unknown)+' 组、净额为零 '+fmt(sk.ties)+' 组。剩余 '+fmt(sample.events.length)+' 组中，尚未到期 '+fmt(s.immature)+' 组、缺少行情 '+fmt(s.missing)+' 组。</p>';
  result.querySelectorAll('[data-horizon]').forEach(btn=>btn.onclick=()=>{$('lagDays').value=btn.dataset.horizon;refreshStudy(lagRows);calculateLag()});
  if($('lagOpen'))$('lagOpen').onclick=()=>lagDetails(s,market,mode);
 }catch(e){console.error(e);if(version===lagVersion)result.textContent='交易日行情未能载入或计算失败，请重试。'}
}
