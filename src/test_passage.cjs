const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const book=JSON.parse(fs.readFileSync('site/laws.js','utf8').trim().slice(15,-1));
const ctx={URLSearchParams,location:{search:''},window:{LAWBOOK:book},isOrg:r=>r[2]==='rin'};
vm.runInNewContext(fs.readFileSync('src/passage.js','utf8'),ctx);
let level='95';
ctx.document={getElementById(){return {value:level}}};
function checkBands(point,wide,narrow){
 for(let j=0;j<point.length;j++){
  const p=point[j],a=wide[j],b=narrow[j];
  assert.ok(a[0]>=0 && a[1]<=1 && a[0]<=b[0] && b[1]<=a[1] && b[0]<=p+1e-9 && p<=b[1]+1e-9,JSON.stringify([point,wide,narrow]));
  if(j)for(const k of [0,1])assert(a[k]<=wide[j-1][k]&&b[k]<=narrow[j-1][k]);
  if(p===1)assert(a[0]===1&&a[1]===1);
 }
}
let count=0,adjusted=0;
for(const r of book.bills.rows){
 const result=ctx.projection(r);
 if(!result)continue;
 count++;
 const {base,scenario,waiting}=result;
 const wide=ctx.bandsFor(r,'95'),narrow=ctx.bandsFor(r,'80');
 checkBands(base,wide.base,narrow.base);
 checkBands(book.passage.stage[result.key[0]],wide.phase,narrow.phase);
 if(waiting)checkBands(scenario,wide.scenario,narrow.scenario);
 if(result.irt)for(const s of result.irt.slice(1)){
   assert(s.band[95][0]<=s.band[80][0]&&s.band[80][0]<=s.share&&s.share<=s.band[80][1]&&s.band[80][1]<=s.band[95][1]);
 }
 assert.equal(ctx.projectionHeaders().length,ctx.projectionCsv(r).length);
 for(const p of [base,scenario].filter(Boolean)){
  assert.ok(1>=p[0]&&p[0]>=p[1]&&p[1]>=p[2]&&p[2]>0);
  if(['一院通过','两院已表决','送交总统'].includes(r[3]))assert.equal(p[0],1);
  if(['两院已表决','送交总统'].includes(r[3])){assert.equal(p[1],1);assert.equal(scenario,null)}
 }
 if(waiting){
  adjusted++;
  assert(Math.abs(scenario[2]/scenario[1]-base[2]/base[1])<1e-10);
 }
}
assert.equal(count,Object.keys(book.passage.matches).length);
for(const r of [...book.bills.archive,...book.agenda.rows])assert.equal(ctx.projection(r),undefined);
const reviewOf=vm.runInNewContext('reviewOf',ctx);
for(const r of book.bills.archive){
 const x=reviewOf(r);
 if(!['已成法','推翻否决后成法'].includes(r[3])){assert.equal(x,undefined);continue}
 assert.ok(x);
 if(x.first)assert.ok(x.first[0]<x.day);
 if(x.p!=null){
  assert.ok(x.n>=20 && x.n>=x.hits);
  assert.ok(x.bands[95][0]<=x.bands[80][0] && x.bands[80][0]<=x.p && x.p<=x.bands[80][1] && x.bands[80][1]<=x.bands[95][1]);
 }
}
console.log(count,'in-scope forecasts;',adjusted,'remaining IRT scenarios');
