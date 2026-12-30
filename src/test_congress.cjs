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

// Speech, sponsorship, and peer means must remain distinguishable from personal votes.
const positions=require('./techpositions.json');
assert.equal(JSON.stringify(positions),JSON.stringify(tech.positions));
for(const e of positions.items){
 assert.ok(/^https:\/\//.test(e.url)&&e.topic&&e.day&&e.summary);
 assert.ok(Number.isFinite(e.score)&&e.score>=0&&e.score<=100);
 assert.ok(!e.ids.some(id=>e.signed?.[id]));
}
const members=Array.from({length:13},(_,i)=>({id:'id'+i,role:'众议员',party:i===12?'D':'R'}));
const voters=Object.fromEntries(members.slice(0,10).map((x,i)=>[x.id,i%2]));
const roll=['2026-10-01','H.R.5 · test','设备','',voters,'政策表决','众院',null,null,1,[]];
const word={topic:'芯片出口',kind:'竞选政纲',day:'2026',ids:['id0','id10'],score:100};
const bill={topic:'应用',ref:'119-H.R.5',ids:['id1'],signed:{id0:'2026-04-03'},day:'2026-04-01',score:0};
const evidence={items:[word,bill]};
const result=api.techScores(members,[roll],'',evidence);
// id0 has a direct statement and one cosignature on a voted measure.
assert.equal(result[0].speech,60);
assert.equal(result[0].independent,75);
assert.equal(result[0].combined,25);
assert.equal(result[1].speech,25);
assert.equal(result[1].combined,100);
assert.equal(result[10].ratio,null);
assert.equal(result[10].combined,75);
assert.equal(result[11].combined,null);
assert.equal(result[11].peer,50);
assert.equal(result[12].peer,undefined);
assert.equal(api.techAverage(result.slice(10),'combined'),75);
assert.equal(api.techScores(members,[roll],'',evidence,true)[1].speech,null);
assert.equal(api.policyEstimate([]).score,null);
assert.equal(api.policyEstimate([word,word,bill]).score,50);
assert.equal(api.techScores([{id:'new',electionId:'id10'}],[],'',evidence)[0].speech,75);
const sign={kind:'联署',score:85,topic:'设备采购'};
assert.equal(api.techNumber(api.policyEstimate([sign]).score),61.7);
assert.equal(api.policyEstimate([{...sign,kind:'主提'}]).score,67.5);
assert.equal(api.policyEstimate([sign,sign,sign]).score,67.5);
assert.equal(api.policyEstimate([sign,{...sign,topic:'应用'},{...sign,topic:'芯片'}]).score,71);
const duplicate=api.techScores(members,[roll],'',{items:[{...word,measure:bill.ref},bill]})[0];
assert.equal(duplicate.evidence.length,1);
assert.equal(duplicate.speech,75);
assert.equal(duplicate.independent,null);
assert.equal(duplicate.combined,0);
for(const book of [people,people.alternate].filter(Boolean)){
 const eligible=book.rows.filter(x=>['众议员','参议员'].includes(x.role));
 const rows=api.techScores(eligible,pool,'',positions);
 for(const r of rows){
  assert.equal(r.hawk,api.scoreMember(pool,r.x,'').hawk);
  assert.equal(r.speech==null,!r.evidence.length);
  if(r.speech!=null)assert(r.speech>0&&r.speech<100);
 }
}
console.log('Verified weights, topic cap, vote overlap, deduplication, missing evidence and reference groups');
