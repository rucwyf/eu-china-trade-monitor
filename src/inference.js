// Linear probability contrast. Bartlett HAC on the influence function of the contrast.
function hacTech(z,effect,lag,df){
 const n=z.length;
 if(n<=df+lag)return {};
 let v=z.reduce((s,x)=>s+x*x,0);
 for(let k=1;k<=lag;k++){
  let c=0;
  for(let j=k;j<n;j++)c+=z[j]*z[j-k];
  v+=2*(1-k/(lag+1))*c;
 }
 if(v<1e-14)return {};
 const se=Math.sqrt(v*n/(n-df)),x=Math.abs(effect)/se,t=1/(1+.2316419*x);
 const p=Math.min(1,2*Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t)))));
 return {se,p,lo:effect-1.96*se,hi:effect+1.96*se};
}
function compareFuture(series,h,abs,kind,span=3){
 const measure=r=>abs?Math.abs(r.gap):r.gap;
 const obs=[],groups=[{n:0,hits:0,total:0},{n:0,hits:0,total:0}];
 for(let i=1;i+h<series.length;i++){
  const future=series.slice(i+1,i+1+h);
  if(series[i].partial||future.some(r=>r.partial))continue;
  const x=+(measure(series[i])>measure(series[i-1]));
  const total=future.reduce((s,r)=>s+r.raw.filter(e=>e.kind===kind).length,0),y=+(total>0);groups[x].total+=total;
  groups[x].n++;groups[x].hits+=y;obs.push({x,y,total});
 }
 for(const g of groups)g.p=g.n?g.hits/g.n:null;
 const [b,u]=groups,lag=Math.max(6,h,span),n=obs.length;
 if(!b.n||!u.n)return {groups,n,lag};
 const diff=u.p-b.p,delta=u.total/u.n-b.total/b.n;
 const volume=hacTech(obs.map(({x,total})=>(x?1:-1)*(total-groups[x].total/groups[x].n)/groups[x].n),delta,lag,2);
 const stats=hacTech(obs.map(({x,y})=>(x?1:-1)*(y-groups[x].p)/groups[x].n),diff,lag,2);
 // At origin i, only outcomes ending by i are known. Compare to an expanding base rate.
 const losses=[],countsLoss=[],count=[0,0],hits=[0,0],totals=[0,0],outcomes=new Set();
 for(let i=h;i<n;i++){
  const past=obs[i-h]; count[past.x]++;hits[past.x]+=past.y;totals[past.x]+=past.total;
  if(i-h+1<36)continue;
  const {x,y}=obs[i],baseline=(hits[0]+hits[1]+1)/(count[0]+count[1]+2),forecast=(hits[x]+1)/(count[x]+2);
  outcomes.add(y);
  const avg=(totals[0]+totals[1])/(count[0]+count[1]);
  if(count[x])countsLoss.push((avg-obs[i].total)**2-(totals[x]/count[x]-obs[i].total)**2);
  losses.push((baseline-y)**2-(forecast-y)**2);
 }
 const testN=losses.length,gain=testN?losses.reduce((s,v)=>s+v,0)/testN:null;
 const countN=countsLoss.length,countGain=countN?countsLoss.reduce((s,v)=>s+v,0)/countN:null;
 const countTest=countN?hacTech(countsLoss.map(v=>(v-countGain)/countN),countGain,lag,1):{};
 const test=gain==null||stats.p==null||outcomes.size<2?{}:hacTech(losses.map(v=>(v-gain)/testN),gain,lag,1);
 return {groups,n,lag,diff,delta,volume,...stats,testN,gain,testP:test.p,countN,countGain,countP:countTest.p};
}
function reportTech(series,h,abs,span,k){
 const s=compareFuture(series,h,abs,k,span),[b,u]=s.groups;
 const rate=g=>g.n?g.hits+' / '+g.n+'（'+(100*g.p).toFixed(1)+'%）':'样本不足';
 const fmt=v=>v==null?'—':v<.001?'＜0.001':v.toFixed(3);
 const adjust=p=>p==null?null:Math.min(1,6*p);
 const pp=v=>(100*v).toFixed(1);
 const title='<h3>'+(k==='清单新增'?'行政':'国会')+' · '+k+'　'+s.n+' 个观察月</h3>';
 if(s.diff==null)return title+'可比较月份不足';
 const note=s.p==null?'结果缺乏变异，无法判断预测力':s.testP==null?'样本外差异无法检验':adjust(s.testP)>=.05?'未检出显著的样本外预测改善':s.gain>0?'样本外预测显著改善':'样本外预测显著变差';
 return title+nums([['分歧上升月',rate(u)],['其余月份',rate(b)],['差异 · 百分点',(s.diff>0?'+':'')+pp(s.diff)],['95% 区间 · 百分点',s.p==null?'—':pp(s.lo)+' 至 '+pp(s.hi)],['双侧 p / 校正后',fmt(s.p)+' / '+fmt(adjust(s.p))]])+
 '<p>窗口内平均件数　上升组 '+(u.total/u.n).toFixed(2)+' · 其余组 '+(b.total/b.n).toFixed(2)+' · 数量差 '+s.delta.toFixed(2)+' · p '+fmt(s.volume.p)+'（校正后 '+fmt(adjust(s.volume.p))+'）</p>'+
 '<p>件数回测 '+s.countN+' 期 · 均方误差改善 '+(s.countGain==null?'—':s.countGain.toFixed(4))+' · p '+fmt(s.countP)+'（校正后 '+fmt(adjust(s.countP))+'）</p>'+
 '<p>概率回测 '+s.testN+' 期 · Brier 得分改善 '+(s.gain==null?'—':s.gain.toFixed(4))+' · p '+fmt(s.testP)+'（校正后 '+fmt(adjust(s.testP))+'）　<b>'+note+'</b></p>';
}
