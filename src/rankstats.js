// Observations are individual reported stock trades, not aggregated net flows.
function rankP(z){
 // Two-sided normal tail via erfc (A&S 7.1.26).
 const x=Math.abs(z)/Math.SQRT2,t=1/(1+.3275911*x);
 return Math.min(1,(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x));
}
function rankHolm(tests){
 const sorted=tests.slice().sort((a,b)=>a.p-b.p);
 let previous=0;
 sorted.forEach((m,i)=>{m.adjusted=previous=Math.max(previous,Math.min(1,m.p*(sorted.length-i)))});
}
function rankSummary(items){
 let weight=0,sum=0,hits=0;
 for(const e of items){
  weight+=e.weight;sum+=e.weight*e.score;
  if(e.score>0)hits+=e.weight;
 }
 return {n:items.length,weight,avg:weight?sum/weight:null,win:weight?100*hits/weight:null};
}
function rankInference(items,lag){
 const agg=rankSummary(items),days=new Map();
 let start=Infinity,end=-1;
 for(const e of items){
  const part=e.weight/agg.weight;
  if(!days.has(e.i))days.set(e.i,[0,0,0]);
  const row=days.get(e.i);
  row[0]+=part;
  row[1]+=part*(e.score-agg.avg);
  row[2]+=part*((e.score>0?100:0)-agg.win);
  start=Math.min(start,e.i);end=Math.max(end,e.i);
 }
 const effective=days.size?1/[...days.values()].reduce((s,v)=>s+v[0]*v[0],0):0;
 const span=days.size?end-start+1:0;
 const reason=days.size<30?'基准日不足 30 天':effective<20-1e-8?'权重集中，等效日期不足 20 天':span<5*lag?'样本跨度不足 5 倍滞后期':'';
 const r={...agg,days:days.size,effective,span,reason};
 if(reason)return r;
 // Bartlett HAC over calendar time after day clustering, retaining zero-event dates.
 const width=Math.max(6,lag);
 for(const [k,index,nullValue] of [['avg',1,0],['win',2,50]]){
  let rolling=0,ss=0;
  for(let i=start;i<end+width;i++){
   rolling+=(days.get(i)?.[index]||0)-(days.get(i-width)?.[index]||0);
   ss+=rolling*rolling;
  }
  const se=Math.sqrt(ss/width*days.size/(days.size-1));
  if(se<1e-9)continue;
  const value=r[k];
  r[k+'Test']={se,low:k==='win'?Math.max(0,value-1.96*se):value-1.96*se,
   high:k==='win'?Math.min(100,value+1.96*se):value+1.96*se,p:rankP((value-nullValue)/se)};
 }
 if(!r.avgTest)r.reason='收益波动不足，无法估计';
 return r;
}
function rankCompute(input,market,config){
 const {lag,clock,weight,from,until,owner,chamber,side}=config;
 const groups=new Map(),map=new Map(market.days.map((d,i)=>[d,i]));
 function baseline(date){
  if(map.has(date))return map.get(date);
  if(clock==='day'||date<market.days[0]||date>market.days.at(-1))return -1;
  let a=0,b=market.days.length;
  while(a<b){const i=(a+b)>>1;if(market.days[i]<date)a=i+1;else b=i}
  return a;
 }
 for(const r of input){
  const buy=isBuy(r),d=r[clock];
  if(r.opt||r.flag||(!buy&&!isSell(r))||d<from||d>until||
     owner&&owner!==r.owner||chamber&&chamber!==stockParty(r.x)||side&&side!==(buy?'buy':'sell'))continue;
  const id=r.x.id;
  if(!groups.has(id))groups.set(id,{id,x:r.x,items:[],raw:0,missing:0,immature:0,unknown:0});
  const g=groups.get(id);g.raw++;
  const range=tradeRange(r.amount);
  if(weight==='amount'&&!range){g.unknown++;continue}
  const i=baseline(d),j=i+lag;
  if(d>market.days.at(-1)||j>=market.days.length){g.immature++;continue}
  if(i<0){g.missing++;continue}
  const a=studyPrice(market,r.ticker,i),b=studyPrice(market,r.ticker,j);
  if(!a||!b||!market.index[i]||!market.index[j]){g.missing++;continue}
  const ret=100*(b/a-1),bench=100*(market.index[j]/market.index[i]-1);
  g.items.push({r,i,j,buy,ret,bench,score:(buy?1:-1)*(ret-bench),weight:weight==='amount'?midUSD(range):1});
 }
 const results=[],tests=[];
 for(const g of groups.values()){
  const x=Object.assign(g,rankInference(g.items,lag));
  x.buy=rankSummary(x.items.filter(e=>e.buy));x.sell=rankSummary(x.items.filter(e=>!e.buy));
  if(!x.reason){
   tests.push(x.avgTest);
   if(x.winTest)tests.push(x.winTest);
  }
  results.push(x);
 }
 rankHolm(tests);
 return {results,tests:tests.length};
}
