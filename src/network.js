// Each edge is a shared public affiliation. Keep the full evidence on the destination card.
function pager(start,total,size){
 const page=Math.floor(start/size)+1,pages=Math.ceil(total/size);
 return pages<2?'':'<div class="recPager"><button data-step="-1" '+(!start?'disabled':'')+'>上一页</button>'+pageJump(page,pages)+'<button data-step="1" '+(page>=pages?'disabled':'')+'>下一页</button></div>';
}
function drawNetwork(root,x,neighbors){
 root.innerHTML='<h3>人物关系图</h3>';
 if(!neighbors.length){root.insertAdjacentHTML('beforeend','<p>当前名册暂无可核实的任职交集。</p>');return}
 const area=x.office?'同一国家':'同州或辖区';
 const kind=t=>t===area?area:t.startsWith('同党')?'同地区同党':t.startsWith('欧洲归属')?'欧洲政治归属':x.office?'同一机构':'共同委员会';
 const cats=[...new Set(neighbors.flatMap(([,a])=>a.map(kind)))];
 root.insertAdjacentHTML('beforeend','<div class="netTools"><select aria-label="关系类型"><option value="">全部关系</option>'+cats.map(a=>'<option>'+a+'</option>').join('')+'</select><span></span></div><div class="netView"></div><small>点击外围人物切换中心，返回可回到此图。连线仅表示公开任职、地域或党派交集。</small>');
 const select=root.querySelector('select'),view=root.querySelector('.netView');
 let start=0;
 const compact=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
 function render(){
  const list=neighbors.filter(([,a])=>!select.value||a.some(t=>kind(t)===select.value));
  const nodes=list.slice(start,start+6);
  root.querySelector('.netTools span').textContent=list.length+' 位关联人物';
  const center='<div class="hub"><b>'+esc(heading(x))+'</b><span>'+esc(x.area+' · '+roleLabel(x))+'</span></div>';
  let lines='',cards='';
  nodes.forEach(([y,tags],i)=>{
   const col=i%2,row=Math.floor(i/2),cy=50+row*100,cx=col?475:125;
   const tag=tags.find(t=>kind(t)===select.value)||tags[0];
   const label=kind(tag)==='共同委员会'?'同委 · '+tag.split(' · ')[0].replace(/^(House|Senate) (Committee on )?/,''):tag.replace('欧洲理事会成员','欧洲理事会').replace('欧洲议会委员会主席','议会委员会主席');
   lines+='<path d="M300 150 Q300 '+cy+' '+cx+' '+cy+'"/>';
   const title=heading(y)+' · '+office(y)+' · '+tags.join(' / ');
   cards+='<button class="leaf" data-node="'+i+'" style="grid-area:'+(row+1)+'/'+(col?3:1)+'" title="'+esc(title)+'" aria-label="'+esc(title)+'"><b>'+esc(heading(y))+'</b><span>'+esc((y.code||y.area)+' · '+(y.office?y.bloc:party(y)))+'</span><em>'+esc(compact(label,12))+(tags.length>1?' +'+(tags.length-1):'')+'</em></button>';
  });
  view.innerHTML='<div class="netPlot"><svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg>'+center+cards+'</div>'+pager(start,list.length,6);
  for(const b of view.querySelectorAll('[data-node]'))b.onclick=()=>profile(nodes[+b.dataset.node][0],x);
  bindPageJump(view,n=>{start=(n-1)*6;render()});
  for(const b of view.querySelectorAll('[data-step]'))b.onclick=()=>{start+=+b.dataset.step*6;render()};
 }
 select.onchange=()=>{start=0;render()};render();
}
