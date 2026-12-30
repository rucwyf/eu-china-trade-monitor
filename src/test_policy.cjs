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
