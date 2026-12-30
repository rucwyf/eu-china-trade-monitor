const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const people=require('../site/people.json'),tech=require('../site/techdata.json');
const api={window:{PEOPLE:people}};
vm.runInNewContext(fs.readFileSync('src/ballots.js','utf8'),api);
const pool=api.ballotPool(tech,'base');
const fresh=api.scoreMember(pool,{id:'elect120-unmatched'},'');
assert.equal(fresh.n,0);
assert.equal(fresh.score,null);
assert.equal(fresh.hawk,null);
const next=api.congressBook(120);
if(next.preview){
 const members=next.rows.filter(x=>x.role!=='非投票代表');
 assert.equal(members.length,535);
 const groups=api.congressCohorts(120);
 const score=id=>api.scoreMember(pool,members.find(x=>x.id===id),'');
 assert.equal(groups.get('M001212'),'转院');
 assert.equal(score('M001212').x.role,'参议员');
 assert.ok(score('M001212').votes.some(v=>v[6]==='众院'));
 assert.equal(groups.get('P000619'),'新增');
 assert.ok(score('P000619').n>=3);
 assert.equal(groups.get('B001287'),'留任');
 assert.equal(score('B001287').x.code,'CA03');
 assert.ok(members.filter(x=>x.id.startsWith('elect120-')).every(x=>score(x.id).score===null));
}
console.log('Congress roster and cross-term scoring passed');
