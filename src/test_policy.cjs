const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const ctx={window:{LAWBOOK:{checkedBJ:'2026-12-19',bills:{}}}};
ctx.window.TECH=JSON.parse(read('site/techdata.json'));
const code=read('src/tech.js').replace('/*inference.js*/',read('src/inference.js'));
vm.runInNewContext(read('src/ballots.js'),ctx);
vm.runInNewContext(code.slice(code.indexOf('function techEvents('),code.indexOf('function policyChart(')),ctx);
const db=ctx.window.TECH;
const ids=db.bills.concat(db.policy?.extraBills||[]).map(r=>r[5]);
assert.equal(ids.length,new Set(ids).size);
ctx.window.LAWBOOK.bills.tech=[db.bills[0]];
const events=ctx.techEvents(db);
assert.equal(events.filter(e=>e.kind.endsWith('提案')||e.kind==='法案候选').length,ids.length);
const panel=ctx.monthsTech(db,3);
assert.equal(panel[0].month,'2018-03');
assert.ok(panel.every(r=>r.gap===+(r.C-r.A).toFixed(1)));
assert.equal(panel.at(-1).partial,true);
assert.ok(events.filter(e=>e.kind==='听证会').length>=42);
assert.ok(db.samples.some(s=>s[0].startsWith('2018')));
for(const h of [1,3,6]){
 const s=ctx.compareFuture(panel,h,true,'清单新增');
 assert.equal(s.n,panel.length-h-2);
 assert.equal(s.testN,s.n-35-h);
 assert.ok(s.p>=0&&s.p<=1&&s.lo<s.diff&&s.hi>s.diff);
}
const fake=Array.from({length:80},(_,i)=>({gap:i%2,raw:i%2?[]:[{kind:'k'}]}));
const s=ctx.compareFuture(fake,1,true,'k');
assert.equal(s.diff,1);
assert.equal(s.gain>0,true);
assert.equal(ctx.compareFuture(fake,6,true,'k').p,undefined);
assert.ok(Math.abs(ctx.hacTech([1,-1,1,-1],0,0,1).p-1)<1e-6);
console.log('Policy indicators OK');

const reviewed=[...db.samples,...db.otherVotes];
assert.equal(new Set(reviewed.map(v=>v[3])).size,reviewed.length);
assert.equal(reviewed.filter(v=>v[7]).length,83);
assert.equal(reviewed.filter(v=>v[7]&&v[11]).length,10);
assert.equal(reviewed.filter(v=>v[11]).length,13);
assert.equal(db.samples.filter(v=>v[7]).length,12);
const base=ctx.ballotPool(db,'base'),wide=ctx.ballotPool(db,'wide');
assert.ok(base.length>=19&&wide.length>=25);
assert.ok(base.filter(v=>v[6]==='参院').length>=5);
for(const v of reviewed){
 assert.ok(ctx.voteWhy(v));
 assert.ok(v[10].every(id=>!(id in v[4])));
}
assert.equal(wide.find(v=>v[1].startsWith('S.Amdt.1802'))[9],-1);
const committee=base.find(v=>v[1].startsWith('H.R.1516')&&v[5]==='委员会');
const floor=base.find(v=>v[1].startsWith('H.R.1516')&&v[5]==='政策表决');
const voter=Object.keys(committee[4]).find(id=>id in floor[4]);
assert.equal(ctx.scoredVotes([floor,committee],voter).length,1);
const sen=ctx.monthsTech(db,3,'参院');
assert.ok(sen.every((r,i)=>r.A===panel[i].A&&r.x<=panel[i].x));
assert.equal(sen.flatMap(v=>v.raw).filter(e=>e.kind==='限制性提案').length,panel.flatMap(v=>v.raw).filter(e=>e.kind==='限制性提案').length);
assert.ok(events.filter(e=>e.kind==='听证会'&&e.chamber==='参院').length>=54);
assert.ok(events.filter(e=>e.kind==='调查函'&&e.chamber==='参院').length>=142);
const out=ctx.compareFuture(panel,3,true,'限制性提案');
assert.ok(out.countN>50&&Number.isFinite(out.countP));

vm.runInNewContext(read('src/policy_math.js'),ctx);
const pc=ctx.plPca([[1,2],[2,4],[3,6]]);
assert.ok(Math.abs(pc.share-1)<1e-8&&pc.score([3,6])>0);
const data=ctx.plPanel(db,3);
assert.equal(data.rows[0].month,'2018-03');
assert.equal(new Set(db.policy.events.map(e=>e[1]+':'+e[3])).size,db.policy.events.length);
assert.equal(db.policy.events.find(e=>e[3]==='2026-26009')[0],'2026-12-18');
const gross=ctx.plPanel(db,3,true);
assert(data.rows.some(r=>r.Y<0));
for(const [i,r] of data.rows.entries()){
 for(const score of [r.E,r.P,r.Q])assert(score>=0&&score<=100);
 assert(r.Y>=-100&&r.Y<=100);
 assert.equal(r.scores[1],r.split[0]+r.split[1]);
 assert.equal(gross.rows[i].scores[1],r.split[0]);
 assert.equal(gross.rows[i].E,r.E);
 assert(r.split[1]<=0);
}
assert.equal(data.raw.flatMap(r=>r.events).filter(e=>e.ref==='2024-24562').reduce((s,e)=>s+e.w,0),0);
assert(data.raw.every(r=>r.events.every(e=>e.day<='2026-12-19')));
assert(!data.raw.some(r=>r.events.some(e=>e.ref==='2026-26331')));
for(const h of [1,3,6]){
 const result=ctx.plGap(data,panel,h,false,3);
 assert.equal(result.obs.length,result.yes.n+result.no.n);
 assert.equal(result.groups.reduce((sum,g)=>sum+g[1].n,0),result.yes.n);
 assert(result.obs.every(r=>Math.abs(r.gap-r.old-r.dc+r.da)<1e-6));
 assert.equal(result.obs.at(-1).month,panel.at(-h-2).month);
 const fit=ctx.plProjection(result.obs,h,3);
 assert.equal(fit.length,2);
 assert(fit.every(r=>r.lo<=r.effect&&r.effect<=r.hi&&r.p>=0&&r.p<=1));
 const scores=ctx.plPredict(data.rows,h,3);
 assert.equal(scores[0].n,data.rows.filter(r=>!r.partial&&r.month>='2023-01').length-h);
 assert(scores.every(v=>v.rmse>=0));
}

// Both outcomes use the same monthly origins and the same benchmark for all parties.
vm.runInNewContext(read('src/party_model.js'),ctx);
const inputs=ctx.pfInputs(db,3),pf=ctx.pfStudy(inputs);
assert.equal(pf.out.length,24);
assert.equal(inputs.rows.at(-1).month,panel.at(-2).month);
assert(pf.out.every(r=>r.p==null||r.p<=r.adj&&r.adj<=1));
for(const h of [1,3,6,12])for(const side of [0,1]){
 const set=pf.out.filter(r=>r.h===h&&r.side===side);
 assert.equal(set.length,3);
 const tests=pf.detail.filter(r=>r.h===h&&r.side===side);
 assert(set.every(r=>r.n===tests.length&&r.mse===set[0].mse));
 for(const r of tests){
  const i=inputs.rows.findIndex(o=>o.month===r.month);
  assert.equal(r.n,i-h+1);
  assert.equal(r.end,inputs.rows[i+h].month);
  assert.equal(r.y,inputs.rows.slice(i+1,i+h+1).flatMap(o=>o.events).reduce((s,e)=>s+Math.max(0,(side?-1:1)*e.w),0)/h);
  assert(r.values.every(v=>v>=0));
 }
}
const probability=ctx.pfStudy(inputs,{binary:true,delta:true});
assert(probability.detail.every(r=>[0,1].includes(r.y)&&r.values.every(v=>v>=0&&v<=1)));
assert(probability.out.filter(r=>r.hits===r.n||!r.hits).every(r=>r.gain===null));
const unique=ctx.pfStudy(ctx.pfInputs(db,3,true),{solo:true,flat:true});
assert(unique.detail.every(r=>r.a===0));
assert(unique.detail.every((r,i)=>r.side?r.y<=pf.detail[i].y:r.y===pf.detail[i].y));
// Revising the next month's result must never change a forecast already issued.
const altered=JSON.parse(JSON.stringify(inputs)),sample=pf.detail[0];
altered.rows.find(o=>o.month===sample.end).events.push({from:sample.end,w:300});
const check=ctx.pfStudy(altered).detail[0];
assert.deepEqual([...check.values],[...sample.values]);
assert.equal(check.y,sample.y+300);
console.log('Party forecasts, sign splits, publication timing and Holm tests passed');

vm.runInNewContext(read('src/alignment_model.js'),ctx);
const agOpts={span:3,clean:true};
const agGroups=['','参院','众院'].map(ch=>{
 const input=ctx.agInputs(db,3,false,false,ch);
 return {input,tests:ctx.agForecast(input,agOpts)};
});
const gov=ctx.agRun(agGroups,agOpts);
assert.equal(gov.results.length,24);
assert.equal(gov.effects.length,24);
for(const {input,tests} of agGroups){
 assert.equal(input.rows.find(r=>r.month==='2025-03').first,'2025-01');
 assert.equal(input.rows.find(r=>r.month==='2025-04').first,'2025-02');
 assert(!tests.find(t=>t.month==='2025-03').clean);
 assert(tests.find(t=>t.month==='2025-04').clean);
 for(const r of tests){
  const origin=input.rows.findIndex(v=>v.month===r.month);
  const isTransition=['2021-01','2025-01'].some(m=>input.rows[origin].first<=m&&r.end>=m);
  assert.equal(r.clean,!isTransition);
  if(!r.clean)assert.equal(r.extra,null);
  if(r.clean){
   const republican=input.terms[r.term][1]==='R';
   assert.equal(r.x[0],r.x[republican?2:3]);
   assert.equal(r.x[1],r.x[republican?3:2]);
  }
  if(r.extra)assert(r.extra.every(v=>Number.isFinite(v)&&v>=0));
 }
}
for(const x of gov.results){
 assert(x.rs.every(r=>r.clean));
 assert.equal(x.split[0]+x.split[1],x.n);
 assert(x.inc.n<=x.n);
 if(!x.chamber){
  const initial=pf.detail.filter(r=>r.h===x.h&&r.side===x.side);
  for(const r of x.rs){
   const old=initial.find(t=>t.month===r.month);
   assert.equal(r.values[0],old.values[1]);
   assert.equal(r.values[1],old.values[0]);
  }
 }
}
for(const ef of gov.effects){
 if(ef.delta!=null)assert(Math.abs(ef.rep-ef.dem-ef.delta)<1e-9);
 if(ef.adj!=null)assert(ef.adj>=ef.p&&ef.adj<=1);
}
const common=ctx.agRun(agGroups,{...agOpts,common:true});
for(const x of common.results)assert.equal(x.n,common.results.find(r=>r.side===x.side&&r.h===x.h).n);
console.log('Presidential calendar, chambers, common observations and slope comparisons passed');
