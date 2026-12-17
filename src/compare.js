// Roll calls are stored by name/party/state. Exclude ambiguous roster matches.
let ballotsReady;
async function loadBallots(){
 if(window.LAWBOOK)return;
 if(!ballotsReady)ballotsReady=new Promise((resolve,reject)=>{
  const js=document.createElement('script');js.src='laws.js';
  js.onload=resolve;js.onerror=()=>{ballotsReady=null;reject()};document.head.append(js);
 });
 await ballotsReady;
}
const chamberLists=new WeakMap();
function voteIndex(z,votes){
 if(!chamberLists.has(votes)){
  const ids={H:new Set(),S:new Set()};
  for(const [key,v] of Object.entries(votes.rolls))for(const bucket of v.ballots||[])for(const id of bucket)ids[key[0]].add(id);
  chamberLists.set(votes,ids);
 }
 const chamber=z.role==='参议员'?'S':'H',key=normal(z.last),st=z.code.slice(0,2);
 if(!key||all.filter(a=>a.role===z.role&&a.code.startsWith(st)&&normal(a.last)===key).length!==1)return -1;
 const ids=[];
 for(const id of chamberLists.get(votes)[chamber]){
  const [n,p,state]=votes.members[id];
  if(st!==state||z.party!==p)continue;
  const parts=n.replace(/\s*\([A-Z]{2}\)$/,'').split(',');
  if(normal(parts[0])!==key)continue;
  if(parts[1]){
   const first=normal(parts[1].trim().split(' ')[0]);
   const formal={K000384:'timothy',R000122:'john',T000476:'thomas'};
   if(![z.name,z.alias].some(full=>normal(full).startsWith(first))&&!(chamber==='S'&&formal[z.id]===first))continue;
  }
  ids.push(id);
 }
 return ids.length===1?ids[0]:-1;
}
function comparePanel(x,from){
 const choices=all.filter(y=>y!==x&&x.role===y.role).sort((a,b)=>a.name.localeCompare(b.name));
 if(!['众议员','参议员'].includes(x.role))return '';
 return '<h3>同院表决对比</h3><select aria-label="选择同院议员" class="compareWith"><option value="">选择一名议员…</option>'+choices.map(y=>'<option value="'+esc(y.id)+'" '+(from===y?'selected':'')+'>'+esc(heading(y)+' · '+y.name+' · '+y.code+' · '+party(y))+'</option>').join('')+'</select><div class="compareResult"></div>';
}
function bindCompare(x){
 const sel=$('detail').querySelector('.compareWith');
 if(!sel)return;
 const box=sel.nextElementSibling;
 sel.onchange=async()=>{
  const y=all.find(v=>v.id===sel.value);
  if(!y){box.textContent='';return}
  box.textContent='正在核对点名表决…';
  try{await loadBallots()}catch{box.textContent='表决数据暂不可用。';return}
  if(sel.value!==y.id)return;
  const votes=window.LAWBOOK?.usVotes,chamber=x.role==='众议员'?'H':'S';
  if(!votes?.members){box.textContent='本期没有可供比较的记录。';return}
  const identify=z=>voteIndex(z,votes);
  const a=identify(x),b=identify(y);
  if(a<0||b<0){box.textContent='姓名、州与党籍未能唯一匹配，暂不统计。';return}
  let same=0,n=0,examples=[];
  for(const [id,v] of Object.entries(votes.rolls).sort((a,b)=>b[0].localeCompare(a[0]))){
   if(id[0]!==chamber||!v.ballots||v.date<x.since||v.date<y.since)continue;
   const vote=i=>v.ballots.slice(0,2).findIndex(list=>list.includes(i));
   const l=vote(a),m=vote(b);if(l<0||m<0)continue;
   n++;if(l===m)same++;
   else if(examples.length<3){
    const num=Number(id.slice(6)),year=Number(id.slice(1,5)),c=window.LAWBOOK.bills.congress,s=year-1789-2*(c-1)+1;
    const href=chamber==='H'?'https://clerk.house.gov/evs/'+year+'/roll'+String(num).padStart(3,'0'):'https://www.senate.gov/legislative/LIS/roll_call_votes/vote'+c+s+'/vote_'+c+'_'+s+'_'+String(num).padStart(5,'0')+'.htm';
    examples.push('<p>'+link(href,v.date+' #'+num)+'　'+esc(x.last)+' '+(l?'反对':'赞成')+' / '+esc(y.last)+' '+(m?'反对':'赞成')+'<br>'+esc(v.q)+'</p>');
   }
  }
  box.innerHTML=n?'<div class="nextCard"><b>同票率 '+(100*same/n).toFixed(1)+'%</b><p>共同明确投票 '+n+' 次 · 同票 '+same+' 次 · 分歧 '+(n-same)+' 次</p><small>仅统计本站收录的第 '+esc(window.LAWBOOK.bills.congress)+' 届同院点名表决，含程序动议。按姓名、州与党籍匹配，排除缺席与未明确表态。不能据此判定结盟。</small></div>'+(examples.length?'<b>近期分歧</b>'+examples.join(''):''):'未匹配到共同明确投票的记录。';
 };
 if(sel.value)sel.onchange();
}
