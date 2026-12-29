// A row is one notice for one case. Filter rows before counting distinct cases.
const historyRows=cases.flatMap(c=>c.events.map(e=>({c,e,kind:c.kind,industry:c.industry,stage:e.stage})))
  .sort((a,b)=>b.e.date.localeCompare(a.e.date));
const filters=[
  {id:'kind',title:'措施类型'},
  {id:'stage',title:'进度类型'},
  {id:'industry',title:'所属行业'}
];
const firstDay=historyRows.at(-1).e.date.slice(0,4)+'-01-01';
const distinct=(rows,key)=>new Set(rows.map(key)).size;
const countCases=rows=>distinct(rows,r=>r.c.no);
let matches=[],measure='cases',limit=10;
const expanded=new Set();
const countRows=rows=>measure==='cases'?countCases(rows):rows.length;
const split=rows=>['反倾销','反补贴'].map(k=>countRows(rows.filter(r=>r.kind===k)));

function buildFilters(){
  for(const f of filters){
    const box=document.createElement('details');
    box.id='pick-'+f.id;
    box.className='picker';
    box.innerHTML='<summary></summary><div class="menu"><div class="flex"><button class="clear">不限</button><button class="clear right">完成</button></div></div>';
    const menu=box.lastElementChild;
    for(const val of new Set(historyRows.map(r=>r[f.id]))){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox'; input.value=val;
      label.append(input,document.createTextNode(val)); menu.append(label);
    }
    f.box=box;
    f.checks=[...box.querySelectorAll('input')];
    menu.querySelector('button').onclick=()=>{f.checks.forEach(i=>i.checked=false);refreshStats()};
    menu.querySelector('.right').onclick=()=>{box.open=false;box.firstElementChild.focus()};
    box.ontoggle=()=>{if(box.open)for(const other of filters)if(other!==f)other.box.open=false};
    box.onchange=()=>refreshStats();
    $('facets').append(box);
  }
  for(const input of [$('from'),$('to')]){
    input.min=firstDay;input.max=db.checked;
    input.onchange=()=>{preset('custom');refreshStats()};
  }
  document.addEventListener('click',ev=>filters.forEach(f=>{if(!f.box.contains(ev.target))f.box.open=false}));
  document.addEventListener('keydown',ev=>{if(ev.key==='Escape')filters.forEach(f=>f.box.open=false)});
}
function preset(period){
  for(const b of $('periods').children)b.setAttribute('aria-pressed',b.dataset.p===period);
  if(period==='custom')return;
  const year=end.getUTCFullYear();
  let from=period==='all'?firstDay:period==='year'?year+'-01-01':
    new Date(Date.UTC(year,end.getUTCMonth()+1-Number(period),1)).toISOString().slice(0,10);
  $('from').value=from<firstDay?firstDay:from;
  $('to').value=db.checked;
}
function resetStats(){
  for(const f of filters)for(const i of f.checks)i.checked=false;
  preset('12');expanded.clear();measure='cases';$('interval').value='auto';refreshStats();
}
function refreshStats(){
  $('picks').replaceChildren();
  for(const f of filters){
    const checked=f.checks.filter(i=>i.checked);
    f.values=new Set(checked.map(i=>i.value));
    f.box.classList.toggle('selected',!!checked.length);
    f.box.firstElementChild.textContent=f.title+(checked.length?' · '+checked.length:'');
    for(const i of checked){
      const b=document.createElement('button'); b.textContent=i.value+' ×';
      b.onclick=()=>{i.checked=false;refreshStats()};$('picks').append(b);
    }
  }
  const from=$('from').value,to=$('to').value;
  const invalid=!from||!to||from>to||from<firstDay||to>db.checked;
  matches=invalid?[]:historyRows.filter(r=>r.e.date>=from&&r.e.date<=to&&filters.every(f=>!f.values.size||f.values.has(r[f.id])));
  $('statsEmpty').hidden=!!matches.length;$('statsContent').hidden=!matches.length;
  $('statsEmpty').textContent=invalid?'请选择 '+firstDay+' 至 '+db.checked+' 之间的日期，起始日期不能晚于结束日期。':'没有匹配的公告，请扩大时间范围或重置筛选。';
  if(!$('analysis').hidden)$('export').disabled=!matches.length;
  if(!matches.length)return;
  const n=countCases(matches),ad=countCases(matches.filter(r=>r.kind==='反倾销'));
  $('totals').innerHTML=metric('涉及案件',n,'按案号去重','green')+
    metric('程序事件',matches.length,'含同案不同进度')+
    metric('反倾销 / 反补贴',ad+' / '+(n-ad),'按案号统计')+
    metric('涉及行业',distinct(matches,r=>r.industry),'按行业分类统计');
  limit=10;paintCharts();renderRows();
}
function showRows(rows,heading){
  modal(heading,'<h2>'+countCases(rows)+' 个案件 · '+rows.length+' 条事件</h2><p class="sub">选择一条公告，查看该案完整进度。</p><div id="subset"></div>');
  for(const r of rows){
    const b=document.createElement('button');
    b.className='drill';b.innerHTML='<small>'+esc(r.e.date)+'　'+esc(r.c.no)+'　'+esc(r.stage)+'</small><br><b>'+esc(nameOf(r.c))+'</b>';
    b.onclick=()=>show(r.c);$('subset').append(b);
  }
}
function renderRows(){
  $('matches').replaceChildren();
  for(const r of matches.slice(0,limit)){
    const b=document.createElement('button');b.className='match';
    b.innerHTML='<span>'+esc(r.e.date)+'</span><span class="code">'+esc(r.c.no)+'</span><strong>'+esc(nameOf(r.c))+'</strong><span class="sector">'+esc(r.industry)+'</span>'+tag(r.c)+'<span class="phase">'+esc(r.stage)+'　›</span>';
    b.onclick=()=>show(r.c);$('matches').append(b);
  }
  $('more').hidden=matches.length<=limit;
  $('matchCount').textContent=matches.length+' 条';
}
function exportMatches(){
  saveCsv([['公告日期','案号','商品','行业','措施类型','本次进度','程序类型','本次公告税率或税额','法规号','公告链接','案卷'],
    ...matches.map(({c,e})=>[e.date,c.no,nameOf(c),c.industry,c.kind,e.stage,c.proc,rate(e),e.doc,e.url,c.url])]);
}
function monthKey(date){return +date.slice(0,4)*12+Number(date.slice(5,7))-1}
function series(){
  const start=monthKey($('from').value),stop=monthKey($('to').value);
  const step=Number($('interval').value)||(stop-start<15?1:stop-start<48?3:12);
  const plot=document.createElement('div');plot.className='plot';
  const buckets=[];
  for(let m=start-start%step;m<=stop;m+=step){
    const rows=matches.filter(r=>{const v=monthKey(r.e.date);return v>=m&&v<m+step});
    const year=Math.floor(m/12),month=m%12+1;
    const title=year+(step===1?'-'+String(month).padStart(2,'0'):step===3?' Q'+Math.ceil(month/3):' 年');
    buckets.push({title,rows,parts:split(rows)});
  }
  plot.style.minWidth=buckets.length*58+'px';
  const peak=Math.max(1,...buckets.map(b=>countRows(b.rows)));
  for(const {title,rows,parts:[a,s]} of buckets){
    const b=document.createElement('button');
    b.title=title+' · 反倾销 '+a+' · 反补贴 '+s;
    b.setAttribute('aria-label',b.title);b.disabled=!rows.length;
    b.innerHTML='<strong>'+(a+s)+'</strong><i class="asBar" style="height:'+s*142/peak+'px"></i><i class="adBar" style="height:'+a*142/peak+'px"></i><em>'+title+'</em>';
    b.onclick=()=>showRows(rows,title+' · 匹配公告');plot.append(b);
  }
  $('series').replaceChildren(plot);
  $('modeHint').textContent=(step===1?'按月':step===3?'按季度':'按年')+'显示，首尾仅计所选日期。'+
    (measure==='cases'?'每个时段、每种进度内分别按案号去重。同一案件可能跨期或经历多个阶段，分组数不能直接相加。':'同一案件的每次公告分别计数，同一法规涉及多个案号时分案统计。')+' 点击图中条形查看公告。';
}
function rankings(id,key){
  const box=$(id);box.replaceChildren();
  const bins=new Map();
  for(const row of matches){
    if(!bins.has(row[key]))bins.set(row[key],[]);
    bins.get(row[key]).push(row);
  }
  const sorted=[...bins].sort((a,b)=>countRows(b[1])-countRows(a[1]));
  const total=countRows(matches),peak=countRows(sorted[0][1]);
  for(const [name,rows] of sorted.slice(0,expanded.has(id)?undefined:7)){
    const [a,s]=split(rows),n=a+s,b=document.createElement('button');b.className='rank';
    b.title=name+' · 反倾销 '+a+' · 反补贴 '+s;
    b.innerHTML='<span>'+esc(name)+'</span><span class="track"><i class="adBar" style="width:'+100*a/peak+'%"></i><i class="asBar" style="width:'+100*s/peak+'%"></i></span><b>'+n+'</b>'+
      (key==='industry'?'<small>'+(100*n/total).toFixed(1)+'%</small>':'');
    b.onclick=()=>showRows(rows,name+' · 匹配公告');box.append(b);
  }
  if(sorted.length>7){
    const b=document.createElement('button');b.className='clear expand';b.textContent=expanded.has(id)?'收起 ↑':'展开全部 '+sorted.length+' 项 ↓';
    b.onclick=()=>{if(expanded.has(id))expanded.delete(id);else expanded.add(id);rankings(id,key)};
    box.append(b);
  }
}
function paintCharts(){
  if(!matches.length)return;
  for(const b of $('basis').children)b.setAttribute('aria-pressed',b.dataset.mode===measure);
  const unit=measure==='cases'?'案件数':'事件数';
  $('industryHint').textContent=unit+' / 占比';$('stageHint').textContent=unit;
  series();rankings('industries','industry');rankings('stages','stage');
}
function drawGuide(){
  $('lanes').innerHTML=[['反倾销',8,14,'adBar'],['反补贴',9,13,'asBar']].map(([kind,max,deadline,color])=>
    '<div class="lane"><strong>'+kind+'</strong><div class="rail"><em style="left:0">立案</em><div class="window '+color+'" style="left:14.286%;width:'+(max-2)*100/14+'%">临时税窗口</div><em style="left:14.286%">60 天</em><em style="left:'+max*100/14+'%">'+max+' 个月</em><b class="deadline" style="left:'+deadline*100/14+'%">'+deadline+' 个月</b></div></div>'
  ).join('');
  const output=$('duration');
  output.innerHTML='<div class="durRow"><b>立案至对应节点</b><b>反倾销</b><b>反补贴</b></div>';
  for(const stage of ['进口登记','初裁征税','终裁征税','复审裁定']){
    const review=stage==='复审裁定',proc=review?'日落复审':'原始调查';
    let row='<b>'+(review?'日落复审裁定':stage)+'</b>';
    for(const kind of ['反倾销','反补贴']){
      const days=[];
      for(const c of cases){
        if(c.kind!==kind||c.proc!==proc)continue;
        const hist=[...c.events].reverse(),first=hist.find(e=>e.stage===(review?'复审或重启立案':'立案调查'));
        if(!first)continue;
        const last=hist.find(e=>e.stage===stage&&e.date>=first.date);
        if(last)days.push((Date.parse(last.date)-Date.parse(first.date))/86400000);
      }
      days.sort((a,b)=>a-b);
      const n=days.length,median=(days[Math.floor((n-1)/2)]+days[Math.floor(n/2)])/2;
      row+='<div>'+(n?'<b>'+median+' 天</b><span>'+n+' 案</span>':'暂无样本')+'</div>';
    }
    output.innerHTML+='<div class="durRow">'+row+'</div>';
  }
}
function switchView(target=location.hash.slice(1)||document.body.dataset.defaultView){
  const tabs=document.querySelectorAll('#views [data-view],#usnav [data-view],#markets [data-view]');
  const pageId=Array.from(tabs).some(b=>b.dataset.view===target)?target:'us';
  for(const b of tabs){
    const id=b.dataset.view;$(id).hidden=id!==pageId;
    if(id===pageId)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  $('export').hidden=pageId==='guide';
  $('export').disabled=pageId==='analysis'?!matches.length:!results.length;
  if(pageId==='analysis')paintCharts();
  usa.render(pageId);
  window.scrollTo(0,0);
}
$('periods').onclick=ev=>{if(ev.target.dataset.p){preset(ev.target.dataset.p);refreshStats()}};
$('basis').onclick=ev=>{if(ev.target.dataset.mode){measure=ev.target.dataset.mode;paintCharts()}};
$('interval').onchange=paintCharts;
$('more').onclick=()=>{limit+=20;renderRows()};
$('downloadEvents').onclick=exportMatches;
$('resetStats').onclick=resetStats;
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-view]');
 if(button)switchView(button.dataset.view);
});
window.addEventListener('hashchange',()=>switchView());
buildFilters();resetStats();drawGuide();switchView();
