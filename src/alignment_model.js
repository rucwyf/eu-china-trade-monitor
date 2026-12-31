// Classify each event on its own date. A change of majority in either chamber never changes presidential alignment.
function agInputs(db,span,solo,noDelay,chamber){
 const terms=db.policy.presidencies;
 const term=day=>terms.findLastIndex(t=>t[0]<=day);
 const base=pfInputs(db,span,noDelay,chamber);
 const raw=monthsTech(db,span,chamber).filter(x=>!x.partial);
 const events=raw.flatMap((r,i)=>i?r.raw:r.all).filter(e=>e.w&&['D','R','RD'].includes(e.p));
 const counts=terms.map((t,i)=>['D','R','RD'].map(k=>events.filter(e=>term(e.day)===i&&e.p===k).length));
 const index=v=>Math.round(1000*v/(v+span*2))/10;
 const windows=base.rows.map((r,i)=>{
  const es=raw[i].all.filter(e=>e.w&&['D','R','RD'].includes(e.p)&&(!solo||e.p!=='RD'));
  const intensity=same=>index(plSum(es.filter(e=>e.p.includes(terms[term(e.day)][1])===same||e.p==='RD').map(e=>e.w)));
  const [d,g]=solo?r.solo:r.normal;
  const month=r.month,first=new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-span,1)).toISOString().slice(0,7);
  return {...r,first,term:term(month+'-31'),normal:[g,d,intensity(true),intensity(false)],joint:r.solo[2]};
 });
 const rows=windows.filter(r=>chamber!=='众院'||r.first>='2023-01');
 const clean=(i,h)=>term(rows[i].first+'-01')===term(rows[i+h].month+'-31');
 return {rows,counts,terms,clean,chamber,minTrain:chamber==='众院'?12:24};
}
function agForecast(input,opts){
 const pf=pfStudy(input,{span:opts.span,minTrain:input.minTrain,extra:agConditional(input,opts),flat:opts.flat,binary:opts.binary});
 const map=new Map(input.rows.map((r,i)=>[r.month,i]));
 return pf.detail.map(r=>{
  const i=map.get(r.month),month=input.rows[i];
  return {...r,term:month.term,clean:input.clean(i,r.h)};
 });
}
function agHolm(rows,key,adjusted){
 let last=0;
 rows.filter(r=>r[key]!=null).sort((a,b)=>a[key]-b[key]).forEach((r,i)=>{
  last=Math.max(last,Math.min(1,r[key]*(rows.length-i)));r[adjusted]=last;
 });
}
function agCompare(rs,h,side,span){
 const n=rs.length,lag=Math.max(h,span,6);
 const errors=j=>rs.map(r=>(r.y-(j===-1?r.base:r.values[j]))**2);
 const baseline=errors(-1),loss=plMean(baseline);
 const ok=n>=6&&loss>0&&new Set(rs.map(r=>r.y)).size>=2;
 function contrast(xs,ys){
  if(!ok)return {};
  const diffs=xs.map((x,i)=>x-ys[i]),d=plMean(diffs);
  return agHac(rs,diffs.map(x=>(x-d)/n),d,lag,1);
 }
 const models=[0,1,2,3].map(j=>{
  const err=errors(j),used=rs.filter(r=>r.beta[j]!=null).length;
  const gain=ok&&used===n?100*(1-plMean(err)/loss):null;
  return {j,gain,used,err,p:gain==null?null:contrast(baseline,err).p};
 });
 const pairs=[2,3].map(j=>{
  const a=models[0],b=models[j],valid=a.gain!=null&&b.gain!=null;
  return {j,d:valid?a.gain-b.gain:null,p:valid?contrast(b.err,a.err).p:null};
 });
 return {h,side,n,models,pairs,loss,from:rs[0]?.month,to:rs.at(-1)?.month,
  split:['D','R'].map(p=>rs.filter(r=>r.party===p).length)};
}
// Full-history interaction test. Project both Republican-pressure columns on the same
// controls first. This also handles the absence of D-only activity in a chamber.
function agInteraction(input,h,side,opts){
 const {rows,terms,clean}=input,obs=[];
 for(let i=0;i+h<rows.length;i++){
  if(!clean(i,h))continue;
  const x=rows[i],f=rows.slice(i+1,i+h+1).flatMap(r=>r.events).map(e=>side?-e.w:e.w).filter(v=>v>0);
  obs.push({month:x.month,x,y:opts.binary?+!!f.length:plSum(f)/h,party:terms[x.term][1]});
 }
 const n=obs.length,ns=['D','R'].map(p=>obs.filter(r=>r.party===p).length),res={n,ns,h,side};
 if(Math.min(...ns)<12)return res;
 const basis=[],dot=(a,b)=>plSum(a.map((v,i)=>v*b[i]));
 function remove(v){
  for(const q of basis){const c=dot(v,q);v=v.map((z,i)=>z-q[i]*c)}
  return v;
 }
 function control(fn){
  const v=remove(obs.map(fn)),norm=Math.sqrt(dot(v,v));
  if(norm>1e-7)basis.push(v.map(x=>x/norm));
 }
 for(let k=0;k<terms.length;k++)control(r=>+(r.x.term===k));
 control(r=>+(r.x.month>='2023-01'));
 for(const p of ['D','R']){
  if(!opts.flat)control(r=>r.party===p?r.x.prior[side]:0);
  control(r=>r.party===p?r.x.normal[1]:0);
  if(opts.solo)control(r=>r.party===p?r.x.joint:0);
 }
 const [a,b]=['D','R'].map(p=>remove(obs.map(r=>r.party===p?r.x.normal[0]/10:0)));
 const y=remove(obs.map(r=>r.y)),aa=dot(a,a),bb=dot(b,b),ab=dot(a,b),det=aa*bb-ab*ab;
 if(det<1e-7||dot(y,y)<1e-8)return res;
 const u=a.map((v,i)=>(v*bb-b[i]*ab)/det),v=b.map((w,i)=>(w*aa-a[i]*ab)/det);
 const dem=dot(u,y),rep=dot(v,y),delta=rep-dem,err=y.map((s,i)=>s-dem*a[i]-rep*b[i]);
 const stat=w=>agHac(obs,err.map((z,i)=>z*w[i]),dot(w,y),Math.max(opts.span,h,6),basis.length+2);
 return {...res,dem,rep,delta,demStats:stat(u),repStats:stat(v),...stat(v.map((z,i)=>z-u[i]))};
}
function agRun(groups,opts){
 const results=[],effects=[];
 for(const {input,tests} of groups){
  for(const side of [0,1])for(const h of [1,3,6,12]){
   const filtered=tests.filter(t=>t.h===h&&t.side===side&&(!opts.clean||t.clean)&&(!opts.party||input.terms[t.term][1]===opts.party));
   const rs=filtered.filter(t=>!opts.common||t.month>=groups[2].tests.find(x=>x.h===h)?.month)
    .map(t=>({...t,party:input.terms[t.term][1]}));
   results.push({chamber:input.chamber,rs,inc:agIncrement(rs,h,opts.span),...agCompare(rs,h,side,opts.span)});
   effects.push({chamber:input.chamber,...agInteraction(input,h,side,opts)});
  }
 }
 agHolm(results.flatMap(x=>x.models),'p','adj');
 agHolm(results.flatMap(x=>x.pairs),'p','adj');
 agHolm(effects,'p','adj');
 agHolm(results.map(r=>r.inc),'p','adj');
 return {results,effects};
}

// Nested out-of-sample comparison. Both models include the president main effect.
// Compare a common R slope with R-by-president, with identical training windows.
function agConditional(input,options){
 return function(train,row,h){
  const party=t=>+(input.terms[input.rows[t.i].term][1]==='R');
  if(!input.clean(row.i,h))return null;
  const past=train.filter(t=>input.clean(t.i,h));
  if([0,1].some(p=>past.filter(t=>party(t)===p).length<8))return null;
  const cols=[()=>1,party,...options.flat?[]:[r=>r.a],r=>r.x[0],r=>party(r)*r.x[0]];
  const basis=[],values=[];
  let yhat=0;
  for(const f of cols){
   const v=past.map(f);let q=f(row);
   for(const [X,x] of basis){
    const slope=plSum(v.map((u,i)=>u*X[i]));
    v.forEach((u,i)=>v[i]=u-slope*X[i]);q-=slope*x;
   }
   const norm=Math.sqrt(plSum(v.map(u=>u*u)));
   if(norm<1e-7)return null;
   basis.push([v.map(x=>x/norm),q/norm]);
   yhat+=plSum(v.map((u,i)=>u*past[i].y))*q/(norm*norm);
   values.push(Math.max(0,options.binary?Math.min(1,yhat):yhat));
  }
  return values.slice(-2);
 };
}
function agIncrement(rs,h,span){
 const ok=rs.filter(r=>r.extra),n=ok.length;
 const base=ok.map(r=>(r.y-r.extra[0])**2),alt=ok.map(r=>(r.y-r.extra[1])**2);
 if(n<6||!plMean(base)||new Set(ok.map(r=>r.y)).size<2)return {n};
 const d=plMean(base)-plMean(alt);
 return {n,gain:100*d/plMean(base),...agHac(ok,base.map((v,i)=>(v-alt[i]-d)/n),d,Math.max(6,h,span),1)};
}

// Preserve calendar distances when transition months or presidential periods are excluded.
function agHac(rows,z,d,lag,df){
 const n=rows.length;
 if(n<Math.max(12,lag*2)||n<=df+lag)return {};
 const months=rows.map(r=>Number(r.month.slice(0,4))*12+Number(r.month.slice(5,7)));
 const N=months.at(-1)-months[0]+1;
 const values=Array(N).fill(0),scale=Math.sqrt(n/(n-df)*(N-df)/N);
 months.forEach((m,i)=>values[m-months[0]]=z[i]*scale);
 return hacTech(values,d,lag,df);
}
