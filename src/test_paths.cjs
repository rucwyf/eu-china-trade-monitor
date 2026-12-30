const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const book=JSON.parse(read('site/laws.json'));
const ctx={catalog:JSON.parse(read('site/catalog.json')),window:{LAWBOOK:book},kindsUS:{hr:1,s:1,hjres:1,sjres:1},isOrg:r=>r[2]==='rin'};
vm.runInNewContext(read('src/votes.js')+'\n'+read('src/next.js'),ctx);
for(const key of ['bills','agenda','eu']){
 ctx.europe=key==='eu';
 for(const r of book[key].rows){
  const [title,note]=ctx.forecast(r);
  assert.ok(title&&note,r[0]);
  if(r[3]==='程序受阻')assert.match(title,/重新排期/);
 }
 console.log(key,book[key].rows.length);
}
ctx.europe=false;
assert.match(ctx.forecast(['','','hjres','两院已表决'])[1],/总统/);
assert.match(ctx.forecast(['','Proposing an amendment to the Constitution','hjres','两院已表决'])[1],/不送总统/);

