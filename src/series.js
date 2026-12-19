// Exact symbol filter; independent of member search. Never substitute a nearby date.
let privateClose=window.LOCALCHOICE||{};
const useChoice=()=>$('quoteSource').value==='choice';
const priceOf=(ticker,day)=>ticker?(useChoice()?privateClose:window.CLOSES)?.[ticker]?.[day]:window.CLOSES?.['^GSPC']?.[day];
function enableChoice(){
 const source=$('quoteSource');
 source.options[1].disabled=false;source.options[1].textContent='Choice · 不复权';source.value='choice';
}
function setupSeries(recent){
 $('tradePlot').hidden=!recent;
 if(!recent)return;
 if(Object.keys(privateClose).length)enableChoice();
 $('quoteSource').onchange=paintActivity;
 const select=$('tradeSymbol');
 select.replaceChildren();option('tradeSymbol','','全部股票 · 标普 500');
 for(const t of [...new Set(ledger.events.map(r=>r.ticker))].sort())option('tradeSymbol',t,t+' '+(cnStock[t]||''));
 select.onchange=()=>{$('tradeTime').value='0';$('tradeClock').value='day';paintActivity()};
 $('localPrice').onchange=async e=>{
  try{
   const obj=JSON.parse(await e.target.files[0].text());
   if(!Object.values(obj).every(days=>Object.values(days).every(p=>Number.isFinite(p)&&p>0)))throw Error();
   privateClose=obj;enableChoice();paintActivity();
  }catch{$('seriesNote').textContent='收盘价文件格式错误，请使用本地 Choice 导出文件。'}
 };
 if(!window.CLOSES&&!document.getElementById('publicClose')){
  const el=document.createElement('script');el.id='publicClose';el.src='quotes.js';el.onload=()=>{if(activityMode==='trades')paintActivity()};document.head.append(el)
 }
}
function seriesPlot(rows){
 const by={},box=$('seriesGraph'),readout=$('seriesDay');
 for(const r of rows){
  const d=by[r.day]??={b:0,s:0,x:0,list:[]};
  d[isBuy(r)?'b':isSell(r)?'s':'x']++;d.list.push(r);
 }
 const dates=Object.keys(by).sort(),n=dates.length,t=$('tradeSymbol').value,prices=dates.map(day=>priceOf(t,day)).filter(Boolean);
 $('lineLabel').textContent=t?'● 标的收盘价（美元，右轴）':'● 标普 500（点，右轴）';
 $('seriesNote').textContent=($('tradeClock').value==='filed'?'先按披露日筛选，再按实际交易日绘制。':'按实际交易日绘制。')+'仅展示有披露交易的日期，等距排列。'+(t?'标的收盘价覆盖 '+prices.length+' / '+n+' 天，美元计，非期权价格。缺值不补。':'标普 500 收盘点位覆盖 '+prices.length+' / '+n+' 天，指数取 Yahoo Finance ^GSPC。来源选择仅用于个股。')+' Choice 使用不复权收盘价，Yahoo 历史收盘价可能经过拆股等调整。每次仅使用选定来源。';
 readout.textContent='';
 if(!n){box.textContent='暂无匹配交易';return}
 const w=Math.max(720,n*17+100),dx=(w-112)/n,X=i=>56+dx*(i+.5),bw=Math.min(22,dx*.64),top=Math.max(1,...Object.values(by).flatMap(d=>[d.b,d.s])),h=88/top;
 const lo=Math.min(...prices),hi=Math.max(...prices),Y=p=>hi===lo?117:205-176*(p-lo)/(hi-lo);
 let svg='<svg role="img" aria-label="每日买卖笔数及收盘价" viewBox="0 0 '+w+' 258" style="min-width:'+w+'px;width:100%">';
 for(const v of [top,0,-top])svg+='<path stroke="#d4dee5" d="M42 '+(117-v*h)+'H'+(w-52)+'"/><text x="14" y="'+(121-v*h)+'">'+Math.abs(v)+'</text>';
 if(prices.length)for(const p of new Set([hi,lo]))svg+='<text x="'+(w-51)+'" y="'+(Y(p)+4)+'">'+p.toFixed(2)+'</text>';
 let last;
 dates.forEach((day,i)=>{
  const x=X(i),{b,s}=by[day],p=priceOf(t,day);
  svg+='<rect x="'+(x-bw/2)+'" y="'+(117-b*h)+'" width="'+bw+'" height="'+b*h+'" fill="#07847c"/><rect x="'+(x-bw/2)+'" y="117" width="'+bw+'" height="'+s*h+'" fill="#d0683f"/>';
  if(i%Math.ceil(66/dx)===0)svg+='<text x="'+x+'" text-anchor="middle" y="238">'+day.slice(5)+'</text>';
  if(p)svg+=(last?'<path d="M'+last+' L'+x+','+Y(p)+'" stroke="#365cb6" stroke-width="2"/>':'')+'<circle fill="#365cb6" stroke="white" cx="'+x+'" cy="'+Y(p)+'" r="4"/>';
  last=p?[x,Y(p)]:null;
 });
 dates.forEach((day,i)=>svg+='<rect class="hoverDay" tabindex="0" data-day="'+day+'" fill="transparent" x="'+(X(i)-dx/2)+'" y="6" width="'+dx+'" height="240"><title>'+day+' · 买 '+by[day].b+' 卖 '+by[day].s+'</title></rect>');
 box.innerHTML=svg+'</svg>';box.scrollLeft=box.scrollWidth;
 function show(day){
  const d=by[day],p=priceOf(t,day);
  readout.textContent=day+'　买入 '+d.b+'　卖出 '+d.s+'　交换 '+d.x+(t?'　收盘 '+(p?'$'+p.toFixed(2)+(useChoice()?' · Choice':' · Yahoo'):'暂无'):'　标普 500 '+(p?p.toFixed(2)+' 点':'暂无'))+'　点击日期查看明细';
 }
 show(dates.at(-1));
 box.onpointerover=box.onfocusin=e=>{if(e.target.dataset.day)show(e.target.dataset.day)};
 box.onclick=e=>{
  const day=e.target.dataset.day;if(!day)return;show(day);
  modal(day+' · 实际交易明细','<div class="uDetail">'+by[day].list.map(r=>'<p>'+tradeTag(r)+' '+esc(heading(r.x))+' · '+instrument(r)+' '+esc(r.amount)+'　'+sourceLine(r)+'</p>').join('')+'</div>');
 };
 box.onkeydown=e=>{if(e.key==='Enter')box.onclick(e)};
}
