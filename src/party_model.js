// Congressional signals only. Use the same origins and administration-only benchmark for all three.
function pfInputs(db,span,noDelay=false,chamber=''){
 const series=monthsTech(db,span,chamber).filter(r=>!r.partial),all=plPanel(db,1).raw;
 const admin=all.map(r=>r.events.filter(e=>!(noDelay&&e.k==='delay')).filter(e=>e.w<0||['rule','el','uvl'].includes(e.k)).map(e=>({
   from:(db.policy.meta[e.ref]?.[0]||e.day).slice(0,7),w:e.w
 })));
 const rows=series.map((r,i)=>{
  const count=p=>plSum(r.all.filter(e=>e.w&&e.p===p).map(e=>e.w));
  const index=v=>Math.round(1000*v/(v+span*2))/10;
  const prior=admin.slice(i,i+span).flat().filter(e=>e.from<=r.month);
  return {month:r.month,normal:[r.D,r.R,r.joint],solo:['D','R','RD'].map(p=>index(count(p))),
   prior:[1,-1].map(sign=>plSum(prior.map(e=>Math.max(0,sign*e.w)))),
   events:admin[i+span-1]};
 });
 const events=series.flatMap((r,i)=>i?r.raw:r.all).filter(e=>e.p!==undefined&&e.w);
 return {rows,counts:['D','R','RD'].map(p=>events.filter(e=>e.p===p).length),n:events.length};
}
function pfFit(train,now){
 // Frisch–Waugh–Lovell. Missing consensus has zero residual and leaves the benchmark intact.
 const n=train.length,mean=f=>plSum(train.map(f))/n;
 const a0=mean(r=>r.a),y0=mean(r=>r.y);
 const b=mean(r=>(r.a-a0)*(r.y-y0))/(mean(r=>(r.a-a0)**2)||1);
 const base=r=>y0+b*(r.a-a0);
 const preds=now.x.map((v,j)=>{
  const obs=train.filter(r=>r.x[j]!=null),m=obs.length;
  if(m<8||v==null)return {value:base(now),beta:null};
  const mu=f=>plSum(obs.map(f))/m;
  const x0=mu(r=>r.x[j]),ma=mu(r=>r.a);
  const slope=mu(r=>(r.a-ma)*(r.x[j]-x0))/(mu(r=>(r.a-ma)**2)||1);
  const z=r=>r.x[j]==null?0:r.x[j]-x0-slope*(r.a-ma);
  const ss=mean(r=>z(r)**2);
  if(ss<1e-9)return {value:base(now),beta:null};
  const beta=mean(r=>z(r)*(r.y-base(r)))/ss;
  return {value:base(now)+beta*z(now),beta};
 });
 return {base:base(now),preds};
}
function pfStudy(inputs,{span=3,solo=false,delta=false,binary=false,flat=false,minTrain=24,extra=null}={}){
 const rows=inputs.rows,out=[],detail=[];
 const signal=r=>solo?r.solo:r.normal;
 const bound=v=>Math.max(0,binary?Math.min(1,v):v);
 for(const h of [1,3,6,12])for(const side of [0,1]){
  const sample=[];
  for(let t=+delta;t+h<rows.length;t++){
   const now=rows[t],x=signal(now).map((v,j)=>{
    if(!delta)return v;
    const p=signal(rows[t-1])[j];
    return v==null||p==null?null:v-p;
   });
   const next=rows.slice(t+1,t+h+1),events=next.flatMap(r=>r.events).filter(e=>side?e.w<0:e.w>0);
   const target=asof=>{
    const active=events.filter(e=>!asof||e.from<=asof);
    return binary?+!!active.length:plSum(active.map(e=>Math.abs(e.w)))/h;
   };
   sample.push({i:t,month:now.month,end:next.at(-1).month,a:flat?0:now.prior[side],x,target,y:target()});
  }
  const tests=[];
  for(const row of sample){
   if(row.month<'2023-01')continue;
   const train=sample.filter(o=>o.end<=row.month).map(o=>({...o,y:o.target(row.month)}));
   if(train.length<minTrain)continue;
   const fit=pfFit(train,row);
   const r={h,side,month:row.month,end:row.end,n:train.length,a:row.a,x:row.x,y:row.y,base:bound(fit.base),
    values:fit.preds.map(p=>bound(p.value)),beta:fit.preds.map(p=>p.beta)};
   if(extra)r.extra=extra(train,row,h);
   tests.push(r);detail.push(r);
  }
  const n=tests.length,loss=tests.map(r=>(r.base-r.y)**2),mse=plMean(loss);
  const hits=tests.filter(r=>r.y>0).length;
  const degenerate=new Set(tests.map(r=>r.y)).size<2;
  for(let j=0;j<(inputs.rows[0]?.normal.length||0);j++){
   const errors=tests.map(r=>(r.values[j]-r.y)**2);
   const model=plMean(errors),diff=mse-model;
   const used=tests.filter(r=>r.beta[j]!=null);
   const gain=degenerate||!mse||!used.length?null:100*diff/mse;
   const lag=Math.max(h,span,6);
   const stats=gain==null?{}:hacTech(loss.map((v,i)=>(v-errors[i]-diff)/n),diff,lag,1);
   // Descriptive robustness to which month starts a sequence of disjoint outcome windows.
   let wins=0;
   for(let phase=0;phase<h;phase++){
    if(plSum(loss.map((v,i)=>i%h===phase?v-errors[i]:0))>1e-12)wins++;
   }
   out.push({j,h,side,n,hits,mse,model,gain,lag,used:used.length,wins,from:tests[0]?.month,to:tests.at(-1)?.month,
    beta:used.length?plMean(used.map(r=>10*r.beta[j])):null, ...stats});
  }
 }
 // Holm family includes all 3 sources × 4 horizons × 2 targets in this specification.
 let max=0;
 out.filter(v=>v.p!=null).sort((a,b)=>a.p-b.p).forEach((r,i)=>{
  r.adj=max=Math.min(1,Math.max(max,(out.length-i)*r.p));
 });
 return {out,detail};
}
