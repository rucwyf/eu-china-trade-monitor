const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const book=JSON.parse(fs.readFileSync('site/laws.js','utf8').trim().slice(15,-1));
const ctx={URLSearchParams,location:{search:''},window:{LAWBOOK:book},isOrg:r=>r[2]==='rin'};
vm.runInNewContext(fs.readFileSync('src/passage.js','utf8'),ctx);
let count=0,adjusted=0;
for(const r of book.bills.rows){
 const result=ctx.projection(r);
 if(!result)continue;
 count++;
 const {base,scenario,waiting}=result;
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
console.log(count,'in-scope forecasts;',adjusted,'remaining IRT scenarios');
