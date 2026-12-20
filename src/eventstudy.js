// Values are in USD. Keep both endpoints for a difference of intervals.
function tradeRange(text){
 const m=/^\$([\d,]+(?:\.\d{1,2})?)(?:\s*[-–—]\s*\$([\d,]+(?:\.\d{1,2})?))?$/.exec(String(text).trim());
 if(!m)return null;
 const lo=Number(m[1].replaceAll(',','')),hi=m[2]?Number(m[2].replaceAll(',','')):lo;
 if(!m[2]&&[1001,15001,50001,100001,250001,500001,1000001,5000001,25000001,50000001].includes(lo))return null;
 return lo>0&&hi>=lo&&Number.isFinite(hi)?[lo,hi]:null;
}
function newFlow(){return {buy:[0,0],sell:[0,0],b:0,s:0,missing:0}}
function addFlow(g,r){
 if(!isBuy(r)&&!isSell(r))return;
 const side=isBuy(r)?'buy':'sell',range=tradeRange(r.amount);
 g[side==='buy'?'b':'s']++;
 if(!range){g.missing++;return}
 g[side][0]+=range[0];g[side][1]+=range[1];
}
const midUSD=pair=>(pair[0]+pair[1])/2;
const netRange=g=>[g.buy[0]-g.sell[1],g.buy[1]-g.sell[0]];
function eventSample(rows,market,clock,mode){
 const dates=market.days,map=new Map(dates.map((day,i)=>[day,i])),groups=new Map();
 const skips={other:0,calendar:0,unknown:0,ties:0};
 let shifted=0;
 for(const r of rows){
  if(r.opt||r.flag||(!isBuy(r)&&!isSell(r))){skips.other++;continue}
  const day=r[clock];
  let index=map.get(day);
  if(index===undefined&&clock==='filed'&&day>=dates[0]&&day<=dates.at(-1)){
   let l=0,h=dates.length;
   while(l<h){const m=(l+h)>>1;if(dates[m]<day)l=m+1;else h=m}
   index=l;shifted++;
  }
  if(index===undefined){skips.calendar++;continue}
  const key=r.ticker+'|'+index;
  if(!groups.has(key))groups.set(key,{...newFlow(),ticker:r.ticker,index});
  addFlow(groups.get(key),r);
 }
 const events=[];
 for(const g of groups.values()){
  const range=netRange(g);
  if(mode!=='count'&&(g.missing||(mode==='strict'&&range[0]<=0&&range[1]>=0))){skips.unknown++;continue}
  const flow=mode==='count'?g.b-g.s:midUSD(range);
  if(Math.abs(flow)<1e-7){skips.ties++;continue}
  events.push({...g,flow});
 }
 return {events,skips,shifted};
}
function studyPrice(m,k,i){
 for(const [a,values] of m.stocks[k]||[]){
  if(i<a)break;
  if(i-a<values.length)return values[i-a];
 }
 return 0;
}
function lagStudy(sample,m,lag,single=false){
 const buys=[],sells=[];
 let missing=0,immature=0;
 for(const e of sample.events){
  const j=e.index+lag,i=single?j-1:e.index;
  if(j>=m.days.length){immature++;continue}
  const a=studyPrice(m,e.ticker,i),b=studyPrice(m,e.ticker,j);
  if(!a||!b||!m.index[i]||!m.index[j]){missing++;continue}
  const ret=(b/a-1)*100,bench=(m.index[j]/m.index[i]-1)*100;
  (e.flow>0?buys:sells).push({...e,start:i,ret,bench,excess:ret-bench});
 }
 function stats(arr){
  const n=arr.length;
  if(!n)return {n};
  const mean=f=>arr.reduce((s,r)=>s+f(r),0)/n;
  return {n,ret:mean(r=>r.ret),avg:mean(r=>r.excess),hit:mean(r=>+(r.excess>0))*100,dates:new Set(arr.map(r=>r.index)).size};
 }
 const buy=stats(buys),sell=stats(sells);
 const out={lag,buy,sell,missing,immature,buys,sells};
 if(!buy.n||!sell.n)return out;
 out.diff=buy.avg-sell.avg;
 // Cluster the influence of all stocks on one session, including zero-event days.
 // Sums over overlapping blocks give Bartlett HAC weights 1 - k/lag.
 if(Math.min(buy.dates,sell.dates)<30)return out;
 const scores=new Float64Array(m.days.length);
 let left=m.days.length,right=0;
 for(const r of [...buys,...sells]){
  const side=r.flow>0?buy:sell;
  scores[r.index]+=(r.flow>0?1:-1)*(r.excess-side.avg)/side.n;
  left=Math.min(left,r.index);right=Math.max(right,r.index);
 }
 if(right-left+1<5*lag)return out;
 let variance=0,sum=0;
 for(let i=left;i<=right+lag-1;i++){
  sum+=scores[i]||0;
  if(i>=left+lag)sum-=scores[i-lag];
  variance+=sum*sum/lag;
 }
 const se=Math.sqrt(variance);
 if(se>1e-10)out.ci=[out.diff-1.96*se,out.diff+1.96*se];
 return out;
}
