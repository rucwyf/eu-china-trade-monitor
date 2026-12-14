const flows=/*FLOWS*/;
 const usMonths=Object.keys(flows.us).sort(),euMonths=Object.keys(flows.eu).sort();
 const months=[...new Set([...usMonths,...euMonths])].sort(),common=months.filter(m=>flows.us[m]&&flows.eu[m]&&flows.fx[m]);
 const percent=(v,w)=>w>0&&v!=null?v/w*100:null, fRate=x=>x==null?'—':x>99.995&&x<100?'＞99.99%':x>0&&x<0.005?'＜0.01%':pct(x);
 const money=(x,div=1e6)=>x==null?'—':x>0&&x/div<0.01?'＜0.01':(x/div).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const scenario=()=>+$('scenario').value,scenarioLabel=()=>$('scenario').selectedOptions[0].text;
 const sumRows=rows=>rows.length?rows.reduce((a,r)=>a.map((v,j)=>v+(r[j]||0)),[0,0,0,0,0]):null;
 function metrics(m,u,e){
  const fx=flows.fx[m],us=percent(u?.[2],u?.[0]),eu=percent(e?.[scenario()],e?.[1]),base=e?.[1];
  const both=us!=null&&eu!=null&&fx?percent(u[2]+e[scenario()]*fx,u[0]+base*fx):null;
  return {us,eu,both,fx,cv:percent(base,e?.[0]),free:u?percent(u[0]-u[1],u[0]):null};
 }
 const valuesByMonth=Object.fromEntries(months.map(m=>[m,[sumRows(Object.values(flows.us[m]?.rows||{})),sumRows(Object.values(flows.eu[m]?.rows||{}))]]));
 const statsHtml=items=>items.map(([title,n,sub])=>'<div><small>'+esc(title)+'</small><b>'+esc(n)+'</b><small>'+esc(sub)+'</small></div>').join('');
 function monthRow(m){
  const [u,e]=valuesByMonth[m],v=metrics(m,u,e);
  return [m,u?.[0],v.us,v.free,e?.[0],v.eu,v.cv,v.both,v.fx,u?.[2],e?.[1],e?.[scenario()],flows.eu[m]?.version,flows.us[m]?.total,flows.us[m]?.allDuty,flows.eu[m]?.total];
 }
 let separateRates=false;
 const seriesStyle={us:['美国','#00776d'],eu:['欧盟估算','#7250ad'],both:['合并估算','#b56317']};
 function plotMonthly(){
  const box=$('flowGraph'),keys=Object.keys(seriesStyle),groups=separateRates?keys.map(k=>[k]):[keys];
  const points=months.map(m=>metrics(m,...valuesByMonth[m]));
  box.classList.toggle('split',separateRates);
  box.innerHTML=groups.map(g=>'<div class="plotFrame">'+(separateRates?'<h3 style="color:'+seriesStyle[g[0]][1]+'">'+seriesStyle[g[0]][0]+'</h3>':'')+'<svg tabindex="0" role="img" aria-label="'+g.map(k=>seriesStyle[k][0]).join('与')+'月度自算税率"></svg></div>').join('')+'<output class="reading"></output>';
  const graphs=[];
  box.querySelectorAll('svg').forEach((svg,j)=>{
   const shown=groups[j],w=Math.max(254,svg.clientWidth),h=separateRates?200:260,l=42,r=w-31,t=18,b=h-29;
   const span=months.length-1,x=i=>l+i*(r-l)/Math.max(span,1);
   const peak=Math.max(0,...points.flatMap(p=>shown.map(k=>p[k]||0)));
   const step=[0.25,0.5,1,2,3,5,10,15,20,25,50,100].find(v=>v*4>=peak)||Math.ceil(peak/4);
   const y=v=>b-(b-t)*v/(4*step);
   let body='';
   for(let n=0;n<=4;n++){
    const v=n*step;
    body+='<path d="M'+l+' '+y(v)+'H'+r+'" stroke="#dce6ec"/><text x="'+(l-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'%</text>';
   }
   const ticks=Math.max(1,Math.min(span,Math.floor((r-l)/70)));
   for(let n=0;n<=ticks;n++){
    const i=Math.round(n*span/ticks);
    body+='<text x="'+x(i)+'" y="'+(h-6)+'" text-anchor="middle">'+months[i]+'</text>';
   }
   for(const key of shown){
    let line='',dots='',connected=false;
    const color=seriesStyle[key][1];
    points.forEach((p,i)=>{
     if(p[key]==null){connected=false;return}
     line+=(connected?'L':'M')+x(i)+' '+y(p[key]);connected=true;
     dots+='<circle cx="'+x(i)+'" cy="'+y(p[key])+'" r="3.5" fill="'+color+'" stroke="white" stroke-width="1.25"/>';
    });
    body+='<path d="'+line+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6"/>'+dots;
   }
   svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.innerHTML=body+'<g></g>';
   graphs.push(i=>{
    svg.querySelector('g').innerHTML='<path d="M'+x(i)+' '+t+'V'+b+'" stroke="#819aab" stroke-dasharray="4 3"/>'+shown.filter(k=>points[i][k]!=null).map(k=>'<circle cx="'+x(i)+'" cy="'+y(points[i][k])+'" r="5.5" fill="'+seriesStyle[k][1]+'" stroke="white" stroke-width="2"/>').join('');
   });
   svg.onpointermove=svg.onpointerdown=ev=>{
    const rect=svg.getBoundingClientRect();
    focusMonth(Math.round(((ev.clientX-rect.left)*w/rect.width-l)*span/(r-l)));
   };
   svg.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();focusMonth(index+(ev.key==='ArrowLeft'?-1:1))}};
  });
  let index;
  function focusMonth(i){
   index=Math.min(months.length-1,Math.max(0,i));graphs.forEach(draw=>draw(index));
   box.querySelector('output').innerHTML='<b>'+months[index]+'</b>'+keys.map(k=>'<span style="color:'+seriesStyle[k][1]+'">'+seriesStyle[k][0]+' <b>'+fRate(points[index][k])+'</b></span>').join('');
  }
  focusMonth(months.indexOf(common.at(-1)));
 }
 function panelRates(){
  const m=common.at(-1),a=usMonths.at(-1),b=euMonths.at(-1);
  const v=metrics(m,...valuesByMonth[m]);
  const u=valuesByMonth[a][0],e=valuesByMonth[b][1];
  $('rateStats').innerHTML=statsHtml([['美国 · '+a,fRate(metrics(a,u,null).us),money(u[0],1e8)+' 亿美元'],['欧盟估算 · '+b,fRate(metrics(b,null,e).eu),money(e[0],1e8)+' 亿欧元'],['合并估算 · '+m,fRate(v.both),'€1 = $'+v.fx.toFixed(4)]]);
  plotMonthly();
  $('rateNote').textContent='曲线截至各自最新月份，缺值不补零。移动指针、轻触或使用方向键查看各月数据。分图纵轴刻度不同。2026 年 1–5 月欧盟按 6 月存档回推。'+m+' 美国免税进口占比 '+fRate(v.free)+'，欧盟计税样本覆盖 '+fRate(v.cv)+' 的公开 HS6 商品金额。'+(scenario()===2?'基准不叠加企业双反税。':scenario()===3?'假设每个税号都满足可识别的最低减免条件，实际享惠规模未知。':'假设相关商品适用可识别的双反高档，可能显著高估税负。');
  table('flowMonths',['月份','美国进口 / 亿美元','美国税率','免税额占比','欧盟进口 / 亿欧元','欧盟估算','合并估算'],[...months].reverse(),m=>{
   const [,a,b,c,d,e,,g,,,,,,total,duty,euAll]=monthRow(m);
   const hint=s=>'<small>'+s+'</small>';
   return ['<strong>'+m+'</strong>',money(a,1e8)+(total?hint('全口径 '+money(total,1e8)):''),fRate(b)+(total?hint('全口径 '+fRate(percent(duty,total))):''),fRate(c),money(d,1e8)+(euAll?hint('全口径 '+money(euAll,1e8)):''),fRate(e),fRate(g)];
  },m=>{$('gm').value=m;location.hash='goods'});
 }
 const ratesCsv=()=>[['月份','美国消费进口（美元）','美国税率%','美国免税额占比%','欧盟HS6进口额（欧元）','欧盟估算%','欧盟HS6计税覆盖率%','合并估算%','美元/欧元','美国计算关税（美元）','欧盟计税样本（欧元）','欧盟估算关税（欧元）','TARIC版本','美国全口径进口（美元）','美国全口径计算关税（美元）','欧盟全口径进口（欧元）','情景'],...months.map(m=>[...monthRow(m),scenarioLabel()])];
 const flagsText=f=>[[1,'自主暂停或减税'],[2,'用途、配额等条件减免'],[4,'存在双反关联'],[8,'特殊税额或价格承诺需核对'],[16,'细分税率有差异']].filter(([i])=>i&f).map(x=>x[1]).join('、');
 const zhName=k=>flows.zh[k.slice(0,6)]||'暂无中文名称';
 const zhCell=k=>'<div class="uClamp zhLabel" title="'+esc(zhName(k))+'">'+esc(zhName(k))+'</div>';
 function flowHelp(){
  modal('分商品与税率 · 数据说明','<div class="uDetail"><h3>中英文商品名称</h3><p>中文按 HS 六位编码归并，参考'+link('https://www.censtatd.gov.hk/en/data/stat_report/product/B2XX0023/att/B2XX00232026XXXXB0100.csv','香港政府统计处 2026 年中英文目录')+'，转为简体并简化部分名称。一个六位编码下可能有多种规格，请结合英文说明和进口地税则核实。</p>'+$('flowMethods').innerHTML+'</div>');
 }
 const describe=k=>flows.names[k]||ch(k)||'特殊或统计税号';
 function goodsRows(m){
  const q=normalized($('gq').value),filter=$('gh').value,j=Number($('go').value);
  const us=flows.us[m]?.rows||{},eu=flows.eu[m]?.rows||{};
  const rows=[...new Set([...Object.keys(us),...Object.keys(eu)])].filter(k=>k.startsWith(filter)&&(!q||(aliases[q]?k.startsWith(aliases[q]):normalized(k+' '+ch(k)+' '+zhName(k)+' '+describe(k)).includes(q)))).map(k=>{
   const u=us[k],e=eu[k],v=metrics(m,u,e);return {k,u,e,v,score:[u?.[0],e?.[0],v.us,v.eu][j]??-1};
  }).sort((a,b)=>b.score-a.score||a.k.localeCompare(b.k));
  return rows;
 }
 function goodsPanel(){
  const m=$('gm').value,rows=goodsRows(m);
  const u=sumRows(rows.map(x=>x.u).filter(Boolean)),e=sumRows(rows.map(x=>x.e).filter(Boolean)),v=metrics(m,u,e);
  $('goodsStats').innerHTML=statsHtml([['美国 · '+m,money(u?.[0]),'百万美元 · '+fRate(v.us)],['欧盟 · '+m,money(e?.[0]),'百万欧元 · '+fRate(v.eu)],['所选商品 · '+fmt(rows.length)+' 项',fRate(v.both),'合并估算 · 欧盟覆盖 '+fRate(v.cv)]]);
  table('glist',['商品编码','中文品名','英文商品描述','美国进口','美国税率','欧盟进口','欧盟估算','合并估算'],rows,({k,u,e,v})=>['<strong>'+k+'</strong><small>'+esc(ch(k))+'</small>',zhCell(k),'<div class="uClamp">'+esc(describe(k))+'</div>'+(e?.[5]&4?'<small>欧盟双反线索</small>':''),money(u?.[0]),fRate(v.us),money(e?.[0]),fRate(v.eu),fRate(v.both)],r=>commodity(r.k,m));
 }
 function goodsCsv(m=$('gm').value,selection=listings.glist){return [['月份','HS6','中文品名','英文商品描述','美国进口额（美元）','美国税率%','美国计税货值（美元）','美国计算关税（美元）','美国免税额占比%','欧盟进口额（欧元）','欧盟税率估算%','欧盟匹配金额（欧元）','欧盟估算税额（欧元）','欧盟覆盖率%','欧盟线索','合并估算%','美元/欧元','欧盟情景'],...selection.map(({k,u,e,v})=>[m,k,zhName(k),describe(k),u?.[0],v.us,u?.[1],u?.[2],v.free,e?.[0],v.eu,e?.[1],e?.[scenario()],v.cv,flagsText(e?.[5]),v.both,v.fx,scenarioLabel()])]}
 function commodity(k,m){
  const u=flows.us[m]?.rows[k],e=flows.eu[m]?.rows[k],v=metrics(m,u,e);
  let html='<div class="uDetail"><h2>'+esc(zhName(k))+'</h2><p class="sub">'+esc(ch(k))+' · HS '+k+'</p><p>'+esc(describe(k))+'</p><h3>美国 · '+m+'</h3>';
  html+=u?'<p>消费进口 '+fmt(u[0])+' 美元，计算关税 '+fmt(u[2])+' 美元。税率 '+fRate(v.us)+'，免税进口占比 '+fRate(v.free)+'。</p>':'<p>该月无可用记录。</p>';
  html+='<p>'+link(hts(k),'美国 HTS 税则')+'</p><h3>欧盟 · '+m+'</h3>';
  html+=e?'<p>进口 '+fmt(e[0])+' 欧元，计税样本 '+fmt(e[1])+' 欧元，覆盖率 '+fRate(v.cv)+'。</p><p>常规及适用暂免 '+fRate(percent(e[2],e[1]))+'　条件减免 '+fRate(percent(e[3],e[1]))+'　双反高档压力测试 '+fRate(percent(e[4],e[1]))+'</p><p>'+esc(flagsText(e[5])||'未识别其他可量化条件')+'。实际税负取决于细分税号、用途和企业资格。</p>':'<p>该月无可用记录。</p>';
  html+='<p>'+link('https://ec.europa.eu/taxation_customs/dds2/taric/taric_consultation.jsp?Lang=en&Taric='+k+'&Area=CN','欧盟 TARIC 核对')+'</p><h3>各月对照 · '+esc(scenarioLabel())+'</h3><p class="sub">金额以百万计。美国为美元，欧盟为欧元。</p><div class="flowHistory"><b>月份</b><b>美国进口</b><b>美国税率</b><b>欧盟进口</b><b>欧盟估算</b>';
  for(const t of [...months].reverse()){
   const a=flows.us[t]?.rows[k],b=flows.eu[t]?.rows[k],z=metrics(t,a,b);
   html+=[t,money(a?.[0]),fRate(z.us),money(b?.[0]),fRate(z.eu)].map(x=>'<span>'+x+'</span>').join('');
  }
  modal('分商品 · '+k,html+'</div></div>');
 }


 function setupFlows(){
  $('flowMethods').innerHTML='<p><b>美国</b>　按中国大陆原产、第 01–97 章，逐条汇总消费进口的计算关税额，除以同期消费进口海关价值。含免税进口。免税金额按进口额扣除应税货值计算，无法区分法定零税和单独排除。无需再叠加 301 或 232，计算关税不等于含双反保证金、退税在内的最终实收。'+link('https://www.census.gov/foreign-trade/data/dataproducts.html','美国人口普查局')+'</p>'+
  '<p><b>欧盟</b>　以欧盟 27 国自中国大陆进口的 CN8 金额为权重，取月中适用的 TARIC 从价税率，估算税额合计除以匹配金额。总表与分商品页均采用第 01–97 章公开到 HS6 的金额。从量、复合、保密及无法定价项目不进税率分母。覆盖率以可识别 HS6 金额为基数。'+link('https://ec.europa.eu/eurostat/databrowser/view/ds-045409/default/table?lang=en','Eurostat Comext')+'　'+link('https://github.com/rousseauxy/taric-opendata/releases','欧委会 TARIC 月度存档')+'</p>'+
  '<p><b>减免和双反</b>　常规情景考虑一般税率和可匹配的自主暂停。一个 CN8 对应多档时按常规较高档估算。减免情景假设满足识别到的最低用途、证书或配额等条件。压力测试按基础税加可识别的对华反倾销和反补贴较高档估算，细分商品、企业或豁免差异可能导致高估。三种情景均未测算小包、价格承诺、特定生产商、实际配额余额或全部特殊措施。2026 年 1–5 月缺同期税则快照，以 6 月存档按起止日回推，可能漏掉已失效措施。</p>'+
  '<p><b>合并估算</b>　将欧盟估算税额和可计税进口额按当月平均汇率折成美元，分别与美国计算税额、消费进口额相加后相除。两地进口统计及估值口径不同，仅供研究。缺一方或汇率时不合并。'+link('https://data.ecb.europa.eu/data/datasets/EXR/EXR.M.USD.EUR.SP00.A','欧洲央行月均汇率')+'</p>';
  $('allGoods').onclick=()=>{
   const rows=[goodsCsv('',[])[0]];
   for(const m of months)rows.push(...goodsCsv(m,goodsRows(m)).slice(1));
   saveCsv(rows,'美欧分商品_全部月份_'+today+'.csv');
  };
  $('gs').innerHTML=$('scenario').innerHTML;
  for(const m of [...months].reverse())option('gm',m,m+(flows.eu[m]&&flows.us[m]?'':flows.us[m]?' · 仅美国':' · 仅欧盟'));
  $('gm').value=common.at(-1);
  for(let i=1;i<=97;i++)if(i!==77)option('gh',String(i).padStart(2,'0'),String(i).padStart(2,'0')+' · '+chapters[i]);
  $('plotModes').onclick=ev=>{
   if(!ev.target.dataset.plot)return;
   separateRates=ev.target.dataset.plot==='separate';
   for(const b of $('plotModes').children)b.setAttribute('aria-pressed',String(ev.target===b));
   plotMonthly();
  };
  $('scenario').oninput=()=>{$('gs').value=$('scenario').value;panelRates()};
  $('gs').oninput=()=>{$('scenario').value=$('gs').value;goodsPanel()};
  for(const id of ['gm','gq','gh','go'])$(id).oninput=goodsPanel;
  function find(q){$('gq').value=q;$('gh').value='';goodsPanel()}
  $('gclear').onclick=()=>{$('go').value='0';find('')};
  for(const word of ['手机','锂电池','电动车','光伏','芯片','电脑','钢铁']){
   const b=document.createElement('button');b.textContent=word;b.onclick=()=>find(word);$('gQuick').append(b);
  }
 }