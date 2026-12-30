// First PC of the correlation matrix. Jacobi rotations keep the sign of each loading.
const plSum=xs=>xs.reduce((x,y)=>x+y,0),plMean=xs=>xs.length?plSum(xs)/xs.length:null;
function plPca(rows){
 const n=rows.length,m=rows[0].length,ids=rows[0].map((_,j)=>j);
 const mu=ids.map(j=>plMean(rows.map(r=>r[j])));
 const sd=ids.map(j=>Math.sqrt(plMean(rows.map(r=>(r[j]-mu[j])**2))));
 const z=r=>ids.map(j=>sd[j]>1e-10?(r[j]-mu[j])/sd[j]:0);
 const data=rows.map(z),a=ids.map(i=>ids.map(j=>plMean(data.map(r=>r[i]*r[j]))));
 const v=ids.map(i=>ids.map(j=>+(i===j)));
 for(let iter=0;iter<90;iter++){
  let p=0,q=1;
  for(const i of ids)for(let j=i+1;j<m;j++)if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j}
  if(Math.abs(a[p][q])<1e-10)break;
  const angle=Math.atan2(2*a[p][q],a[q][q]-a[p][p])/2,c=Math.cos(angle),s=Math.sin(angle);
  function rot(row){const x=row[p],y=row[q];row[p]=c*x-s*y;row[q]=s*x+c*y}
  a.forEach(rot);v.forEach(rot);
  for(const i of ids){
   const x=a[p][i],y=a[q][i];a[p][i]=c*x-s*y;a[q][i]=s*x+c*y;
  }
 }
 const best=ids.reduce((i,j)=>a[i][i]>=a[j][j]?i:j);
 const weights=v.map(row=>row[best]);
 if(plSum(weights)<0)weights.forEach((w,j)=>weights[j]=-w);
 const eig=a[best][best],share=eig/(plSum(ids.map(j=>a[j][j]))||1);
 return {weights,share,score:r=>plSum(z(r).map((x,j)=>weights[j]*x))/Math.sqrt(eig||1)};
}
function plPanel(a,span,gross=false){
 const cutoff=window.LAWBOOK.checkedBJ.slice(0,10);
 const all=monthsTech(a,1),spec=a.policy;
 const byMonth=new Map(all.map(r=>[r.month,[]]));
 function push(day,k,title,ref,url,mul=1){
  if(day>cutoff)return;
  const [label,w]=spec.formula[k];
  byMonth.get(day.slice(0,7))?.push({day,k,title,ref,url,label,w:w*mul});
 }
 for(const r of spec.events)push(...r);
 for(const e of techEvents(a)){
  if(e.kind==='限制性提案')push(e.day,'bill',e.title,e.kind,e.url);
  if(e.w&&e.p!==undefined)push(e.day,'watch',e.title,e.kind,e.url,e.w);
 }
 const parts=[['bill','watch','eo','proposal'],['el','uvl','rule',...gross?[]:['del','meu','unverify','relief','delay','carve']]];
 const raw=all.map(r=>{
  const events=byMonth.get(r.month).sort((a,b)=>b.day.localeCompare(a.day)),count={},points=[0,0];
  for(const e of events){
   const key=e.k==='advance'?'proposal':e.k,side=parts.findIndex(p=>p.includes(key));
   if(side<0)continue;
   count[key]=(count[key]||0)+1;
   points[side]+=e.w;
  }
  const pos=plSum(events.filter(e=>['el','uvl','rule'].includes(e.k)).map(e=>e.w));
  const neg=plSum(events.filter(e=>e.w<0).map(e=>e.w));
  const units=(count.el||0)+(count.uvl||0)+(count.rule||0)-(gross?0:events.filter(e=>e.w<0).length);
  return {month:r.month,events,count,points,partial:r.partial,pos,neg,units};
 });
 const rows=[];
 for(let i=span-1;i<raw.length;i++){
  const win=raw.slice(i+1-span,i+1),r=raw[i];
  const features=parts.map(keys=>keys.map(k=>plSum(win.map(t=>t.count[k]||0))));
  const scores=parts.map((_,j)=>plSum(win.map(t=>t.points[j])));
  const split=['pos','neg','units'].map(k=>plSum(win.map(t=>t[k])));
  rows.push({...r,features,scores,split,events:win.flatMap(t=>t.events).sort((a,b)=>b.day.localeCompare(a.day))});
 }
 const train=rows.filter(r=>r.month<'2023-01'&&!r.partial);
 const pcs=parts.map((_,i)=>plPca(train.map(r=>r.features[i])));
 // Hold denominator fixed across gross/net displays, even when net activity is zero.
 const scale=[plMean(train.map(r=>r.scores[0]))||1,plMean(train.map(r=>r.split[0]))||1];
 // Orient the administration PC to positive covariance with the signed policy series.
 const center=plMean(train.map(r=>r.scores[1]));
 if(plSum(train.map(r=>(r.scores[1]-center)*pcs[1].score(r.features[1])))<0){
  const pc=pcs[1];pcs[1]={share:pc.share,weights:pc.weights.map(x=>-x),score:r=>-pc.score(r)};
 }
 for(const r of rows){
  [r.E,r.Y]=r.scores.map((v,j)=>100*v/(Math.abs(v)+scale[j]));
  [r.P,r.Q]=pcs.map((model,j)=>50+50*Math.tanh(model.score(r.features[j])/2));
 }
 return {parts,raw,rows,pcs,scale,gross};
}
// Expanding OLS, train on windows fully observed at each origin, compare to own history.
function plPredict(rows,h,span,equal=false,gross=false){
 const xs=rows.filter(r=>!r.partial),obs=[],test=[];
 for(let t=0;t+h<xs.length;t++){
  const now=xs[t],y=plMean(xs.slice(t+1,t+h+1).map(r=>equal?r.units:r.points[1]));
  obs.push({a:equal?now.split[2]:now.scores[1],E:now.E,P:now.P,y});
  if(now.month<'2023-01')continue;
  const train=obs.slice(0,t-h+1);
  function forecast(key){
   const mean=f=>plMean(train.map(f)),y0=mean(r=>r.y),a0=mean(r=>r.a);
   const aa=mean(r=>(r.a-a0)**2),ay=mean(r=>(r.a-a0)*(r.y-y0));
   let fit=y0+(obs[t].a-a0)*ay/(aa||1);
   if(key){
    const b0=mean(r=>r[key]),slope=mean(r=>(r.a-a0)*(r[key]-b0))/(aa||1);
    const residual=r=>r[key]-b0-slope*(r.a-a0);
    const bb=mean(r=>residual(r)**2);
    if(bb>1e-9)fit+=residual(obs[t])*mean(r=>residual(r)*(r.y-y0))/bb;
   }
   return gross?Math.max(fit,0):fit;
  }
  test.push(['','E','P'].map(k=>(y-forecast(k))**2));
 }
 const mse=[0,1,2].map(j=>plMean(test.map(t=>t[j])));
 return mse.map((x,j)=>{
  const n=test.length,gain=mse[0]-x;
  const stats=hacTech(test.map(r=>(r[0]-r[j]-gain)/n),gain,Math.max(6,h,span),1);
  return {n,rmse:Math.sqrt(x),gain:mse[0]?100*gain/mse[0]:null,p:stats.p};
 });
}
function plGap(panel,series,h,absolute,span){
 const xs=panel.raw.filter(r=>!r.partial),map=new Map(series.map(r=>[r.month,r])),obs=[];
 for(let i=Math.max(span,h);i+h<xs.length;i++){
  const r=map.get(xs[i].month),b=map.get(xs[i-1].month);
  if(!r||!b)continue;
  const dc=+(r.C-b.C).toFixed(1),da=+(r.A-b.A).toFixed(1);
  const change=absolute?Math.abs(r.gap)-Math.abs(b.gap):r.gap-b.gap;
  const up=change>1e-7,reverse=absolute&&r.gap<0;
  const driver=!up?'未扩大':reverse?(dc<0&&da>0?'国会↓且行政↑':dc<0?'国会↓':'行政↑'):(dc>0&&da<0?'国会↑且行政↓':dc>0?'国会↑':'行政↓');
  const before=xs.slice(i-h,i),future=xs.slice(i+1,i+h+1);
  const strength=rs=>plMean(rs.map(x=>x.points[1]));
  const lists=plSum(future.map(x=>(x.count.el||0)+(x.count.uvl||0)));
  obs.push({month:r.month,prevC:b.C,prevA:b.A,old:b.gap,gap:r.gap,dc,da,driver,up,reverse,pre:strength(before),post:strength(future),
   pos:plMean(future.map(x=>x.pos)),neg:plMean(future.map(x=>x.neg)),lists,rules:plSum(future.map(x=>x.count.rule||0)),enter:r.raw.filter(e=>e.kind==='清单新增').length,
   exit:r.raw.filter(e=>e.kind==='清单新增').length+b.admin-r.admin,expired:xs[i-span].month});
 }
 const stats=fn=>{
  const group=obs.filter(fn),n=group.length;
  if(!n)return {n};
  const avg=f=>plMean(group.map(f));
  const delta=avg(x=>x.post-x.pre);
  const within=hacTech(obs.map(x=>fn(x)?(x.post-x.pre-delta)/n:0),delta,Math.max(6,2*h,span),1);
  return {n,pre:avg(x=>x.pre),post:avg(x=>x.post),delta,within,
   pos:avg(x=>x.pos),neg:avg(x=>x.neg),lists:avg(x=>x.lists),rules:avg(x=>x.rules),hit:avg(x=>+(x.post>0)),dc:avg(x=>x.dc),da:avg(x=>x.da)};
 };
 const yes=stats(x=>x.up),no=stats(x=>!x.up);
 function contrast(key){
  if(!yes.n||!no.n)return {};
  const d=yes[key]-no[key];
  const z=obs.map(r=>{
   const group=r.up?yes:no,y=key==='delta'?r.post-r.pre:r[key];
   return (r.up?1:-1)*(y-group[key])/group.n;
  });
  return {d,...hacTech(z,d,Math.max(6,2*h,span),2)};
 }
 const drivers=['国会↑','行政↓','国会↑且行政↓','国会↓','行政↑','国会↓且行政↑'];
 return {obs,yes,no,post:contrast('post'),delta:contrast('delta'),
  groups:drivers.map(k=>[k,stats(x=>x.driver===k)]).filter(x=>x[1].n)};
}

// Local projection of average future tightening, with monthly HAC influence functions.
function plProjection(obs,h,span){
 const design=obs.map((r,i)=>[1,r.dc/10,-r.da/10,r.prevC/10,r.prevA/10,r.pre,+(r.month>='2023-01'),i/12]);
 const n=design.length,m=8,ids=Array.from({length:m},(_,i)=>i);
 if(n<3*m)return [];
 const mat=ids.map(i=>[...ids.map(j=>plSum(design.map(x=>x[i]*x[j]))),...ids.map(j=>+(i===j))]);
 for(const j of ids){
  const pivot=ids.slice(j).reduce((best,i)=>Math.abs(mat[i][j])>Math.abs(mat[best][j])?i:best,j);
  if(Math.abs(mat[pivot][j])<1e-9)return [];
  [mat[j],mat[pivot]]=[mat[pivot],mat[j]];
  const scale=mat[j][j];mat[j]=mat[j].map(x=>x/scale);
  for(const i of ids)if(i!==j){
   const v=mat[i][j];
   mat[i]=mat[i].map((x,k)=>x-v*mat[j][k]);
  }
 }
 const weights=mat.map(row=>design.map(x=>plSum(x.map((v,j)=>v*row[m+j]))));
 const beta=weights.map(row=>plSum(row.map((v,i)=>v*obs[i].post)));
 const resid=design.map((x,i)=>obs[i].post-plSum(x.map((v,j)=>v*beta[j])));
 return [1,2].map(j=>({effect:beta[j],...hacTech(resid.map((u,i)=>u*weights[j][i]),beta[j],Math.max(h,span,6),m)}));
}
