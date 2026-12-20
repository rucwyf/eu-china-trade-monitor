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
 setupStudy();$('amountFilter').onchange=paintActivity;$('flowUnit').onchange=paintActivity;
 $('quoteSource').onchange=paintActivity;
 const select=$('tradeSymbol');
 select.replaceChildren();option('tradeSymbol','','全部股票 · 标普 500');
 for(const t of [...new Set(ledger.events.map(r=>r.ticker))].sort())option('tradeSymbol',t,t+' '+(cnStock[t]||''));
 select.onchange=paintActivity;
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
function seriesPlot(rows,cutoff,until){
 const clock=$('tradeClock').value,label=clock==='filed'?'披露日':'交易日';
 const scale=$('flowUnit').value==='amount',unit=scale?' 万美元':' 笔';
 renderFlow(rows);refreshStudy(rows);
 $('seriesHeading').textContent='按'+label+' · '+(scale?'买卖规模（万美元）':'买卖笔数');
 $('netLabel').textContent=scale?'━ 净买入估算（左轴）':'━ 净买入笔数（左轴）';
 const by={},box=$('seriesGraph'),readout=$('seriesDay');
 for(const r of rows){
  const d=by[r[clock]]??={...newFlow(),x:0,list:[]};
  addFlow(d,r);if(r.action==='exchange')d.x++;d.list.push(r);
 }
 if(scale)for(const d of Object.values(by)){
  d.b=midUSD(d.buy)/10000;d.s=midUSD(d.sell)/10000;
 }
 const display=n=>scale?n.toLocaleString('zh-CN',{maximumFractionDigits:2}):n;
 const dates=Object.keys(by).sort(),n=dates.length,t=$('tradeSymbol').value,prices=dates.map(day=>priceOf(t,day)).filter(Boolean);
 $('lineLabel').textContent=t?'● 标的收盘价（美元，右轴）':'● 标普 500（点，右轴）';
 $('seriesNote').textContent=(cutoff?cutoff+' 至 '+until+' · ':'')+'筛选、横轴及图中收盘价均按'+label+'。'+(scale?'左轴按区间中点估算，单位为万美元，交换和缺失金额不计。':'净买入笔数 = 买入 − 卖出，交换不计。')+'仅展示有记录的日期，等距排列。'+(clock==='filed'?'明细另列实际交易日及其收盘价。':'')+(t?'标的收盘价覆盖 '+prices.length+' / '+n+' 天，美元计，非期权价格。缺值不补。':'标普 500 收盘点位覆盖 '+prices.length+' / '+n+' 天，指数取 Yahoo Finance ^GSPC。来源选择仅用于个股。')+' Choice 使用不复权收盘价，Yahoo 历史收盘价可能经过拆股等调整。每次仅使用选定来源。';
 readout.textContent='';
 if(!n){box.textContent='暂无匹配交易';return}
 const w=Math.max(720,n*17+150),dx=(w-150)/n,X=i=>84+dx*(i+.5),bw=Math.min(22,dx*.64),top=Math.max(scale?0.01:1,...Object.values(by).flatMap(d=>[d.b,d.s])),h=88/top;
 const lo=Math.min(...prices),hi=Math.max(...prices),Y=p=>hi===lo?117:205-176*(p-lo)/(hi-lo);
 let svg='<svg role="img" aria-label="买入、卖出、净买入'+unit+'及收盘价" viewBox="0 0 '+w+' 258" style="min-width:'+w+'px;width:100%">';
 for(const v of [top,0,-top])svg+='<path stroke="#d4dee5" d="M76 '+(117-v*h)+'H'+(w-52)+'"/><text text-anchor="end" x="73" y="'+(121-v*h)+'">'+display(v)+'</text>';
 if(prices.length)for(const p of new Set([hi,lo]))svg+='<text x="'+(w-51)+'" y="'+(Y(p)+4)+'">'+p.toFixed(2)+'</text>';
 let last;
 const net=d=>d.b-d.s,sign=v=>(v>0?'+':'')+display(v);
 const long=dates[0].slice(0,4)!==dates.at(-1).slice(0,4);
 const dots=[];
 dates.forEach((day,i)=>{
  const x=X(i),{b,s}=by[day],p=priceOf(t,day);
  svg+='<rect x="'+(x-bw/2)+'" y="'+(117-b*h)+'" width="'+bw+'" height="'+b*h+'" fill="#07847c"/><rect x="'+(x-bw/2)+'" y="117" width="'+bw+'" height="'+s*h+'" fill="#d0683f"/>';
  if(i%Math.ceil((long?96:66)/dx)===0)svg+='<text x="'+x+'" text-anchor="middle" y="238">'+(long?day:day.slice(5))+'</text>';
  dots.push([x,117-net(by[day])*h]);
  if(p)svg+=(last?'<path d="M'+last+' L'+x+','+Y(p)+'" stroke="#365cb6" stroke-width="2"/>':'')+'<circle fill="#365cb6" stroke="white" cx="'+x+'" cy="'+Y(p)+'" r="4"/>';
  last=p?[x,Y(p)]:null;
 });
 svg+='<polyline class="netLine" points="'+dots.join(' ')+'" stroke="#882678" stroke-width="2.4" stroke-linejoin="round" fill="none"/>'+dots.map(([x,y],i)=>'<circle class="netMark" data-net="'+net(by[dates[i]])+'" cx="'+x+'" cy="'+y+'" r="3" stroke="white" fill="#882678"/>').join('');
 dates.forEach((day,i)=>svg+='<rect class="hoverDay" tabindex="0" data-day="'+day+'" fill="transparent" x="'+(X(i)-dx/2)+'" y="6" width="'+dx+'" height="240"><title>'+day+' · 买 '+display(by[day].b)+' 卖 '+display(by[day].s)+' 净买入 '+sign(net(by[day]))+unit+'</title></rect>');
 box.innerHTML=svg+'</svg>';box.scrollLeft=box.scrollWidth;
 function show(day){
  const d=by[day],p=priceOf(t,day);
  readout.textContent=label+' '+day+'　买入 '+display(d.b)+'　卖出 '+display(d.s)+'　净买入 '+sign(net(d))+unit+(scale?'（区间 '+wan(netRange(d)[0])+' 至 '+wan(netRange(d)[1])+'）':'')+'　交换 '+d.x+' 笔'+(t?'　收盘 '+(p?'$'+p.toFixed(2)+(useChoice()?' · Choice':' · Yahoo'):'暂无'):'　标普 500 '+(p?p.toFixed(2)+' 点':'暂无'))+'　点击日期查看明细';
 }
 show(dates.at(-1));
 box.onpointerover=box.onfocusin=e=>{if(e.target.dataset.day)show(e.target.dataset.day)};
 box.onclick=e=>{
  const day=e.target.dataset.day;if(!day)return;show(day);
  modal(day+' · '+label+'明细','<div class="uDetail">'+by[day].list.map(r=>'<p>'+tradeTag(r)+' '+esc(heading(r.x))+' · '+instrument(r)+' '+esc(r.amount)+'<br>交易 '+esc(r.day)+' · 披露 '+esc(r.filed)+'　'+sourceLine(r)+'</p>').join('')+'</div>');
 };
 box.onkeydown=e=>{if(e.key==='Enter')box.onclick(e)};
}
