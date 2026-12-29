// Exercise the actual browser decoder and compare all fields, including every price.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(name,'utf8');
const file=read('site/portable/index.html');
assert.doesNotMatch(file,/\bfetch\(|<a\s+[^>]*href|<script\s+[^>]*src=/);
const marker='<script id="snapshot-data" type="application/json">';
const begin=file.indexOf(marker);
assert.ok(begin>0);
const textContent=file.slice(begin+marker.length,file.indexOf('</script>',begin));
const context={atob,Blob,Response,DecompressionStream,document:{getElementById:id=>{
 assert.equal(id,'snapshot-data');return {textContent,remove(){}};
}},launch(){}};
const reader=read('src/portable.js').replaceAll('\r\n','\n').trim();
assert.ok(file.includes(reader));
vm.runInNewContext(reader,context);
(async()=>{
 const files=fs.readdirSync('site').filter(s=>s.endsWith('.json')).sort();
 assert.deepEqual(Object.keys(JSON.parse(textContent)).map(k=>k+'.json').sort(),files);
 for(const name of files){
  const actual=await context.readData(name.slice(0,-5));
  const expected=JSON.parse(read('site/'+name));
  assert.ok(JSON.stringify(actual)===JSON.stringify(expected),name+' did not round-trip');
 }
 console.log(files.length+' embedded JSON files verified');
})().catch(e=>{console.error(e);process.exitCode=1});
