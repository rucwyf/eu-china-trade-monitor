const usa=(()=>{
 const d=/*USA*/;
 const chapters='全部 活动物 肉及杂碎 鱼虾水产 乳蛋蜂蜜 其他动物产品 活树花卉 蔬菜 水果坚果 咖啡茶香料 谷物 制粉淀粉 油籽植物 胶树脂 编结材料 动植物油脂 肉鱼制品 糖及糖食 可可巧克力 谷物食品 果蔬制品 杂项食品 饮料酒醋 食品残渣饲料 烟草 盐硫水泥 矿砂矿渣 煤炭石油能源 无机化学品 有机化学品 药品 肥料 染料颜料 香料化妆品 洗涤剂 润滑胶酶 火药火柴 摄影材料 杂项化学品 塑料 橡胶 生皮皮革 箱包皮具 毛皮 木材木制品 软木 编织品 纸浆 纸及纸板 印刷品 丝 毛 棉 其他植物纤维 化纤长丝 化纤短纤 无纺布绳索 地毯 特种织物 浸涂织物 针织物 针织服装 梭织服装 其他纺织品 鞋靴 帽 雨伞手杖 羽毛人造花 石料制品 陶瓷 玻璃 珠宝贵金属 钢铁 钢铁制品 铜及制品 镍及制品 铝及制品 保留 铅及制品 锌及制品 锡及制品 其他贱金属 工具刀具 五金制品 机械设备 电子电气 铁路设备 汽车车辆 航空航天 船舶 光学医疗仪器 钟表 乐器 军品 家具灯具 玩具运动 杂项制品 艺术品'.split(' ');
 const aliases={电动车:'870380',新能源汽车:'870380',电动汽车:'870380',锂电池:'850760',锂离子电池:'850760',手机:'851713',智能手机:'851713',电脑:'8471',光伏:'85414',太阳能电池:'85414',多晶硅:'280461',集成电路:'8542',半导体:'854',芯片:'8542',无人机:'8806',汽车零件:'8708',轮胎:'4011',稀土:'2846',永磁体:'850511',风电:'850231'};
 const sectors={
 M50:['金属 +50%','82.02'],M25:['金属衍生品 +25%','82.09'],M15:['金属衍生品 15% 下限','82.10 82.11'],
 CAR:['乘用车及轻卡 +25%','94.01'],PART:['汽车零件 +25%','94.05'],TRUCK:['中重型车 +25%','74.01'],BUS:['客车 +10%','74.02'],TPART:['中重型车零件 +25%','74.08'],
 WOOD:['软木材 +10%','76.01'],FURN:['木制家具 +25%','76.02 76.03'],CHIP:['特定先进芯片 +25%','79.01'],RX:['专利药品 100% 等','04.60 04.61 04.62 04.63 04.64 04.65 04.66 04.67 04.68 04.69 04.70'],PV:['多晶硅与光伏 · 分档','45.40 45.41 45.42 45.43 45.44 45.45 45.46 45.47 45.48 45.49 45.50 45.51 45.52 45.53']
 };
 const other={UAS:['无人机等 +100%','08.20 08.21 08.23 08.24 08.25 08.26'],UAS25:['特定无人机 +25%','08.22'],QUARTZ:['石英配额 25% / 50%','45.30 45.31'],FIBER:['涤纶短纤 · 暂准进口配额','55.01']};
 const exceptions={B:['税号排除','05.86'],C:['特定品目排除','05.87'],D:['民用航空用途排除','05.88'],E:['药品用途排除','05.89'],EX69:['特定商品排除','88.69'],EX70:['特定商品排除','88.70']};
 const tags={...sectors,...other,...exceptions},fmt=n=>n.toLocaleString('zh-CN'),pct=n=>n.toFixed(2)+'%',option=(el,v,t)=>$(el).add(new Option(t,v));
 const pdf='https://hts.usitc.gov/reststop/file?release=currentRelease&filename=',reg=n=>'https://www.federalregister.gov/d/'+encodeURIComponent(n),hts=k=>'https://hts.usitc.gov/search?query='+encodeURIComponent(k);
 const orders={...d.supplement,...d.orders},byCode=new Map(),orderIds=Object.keys(orders).sort((a,b)=>orders[b][1].localeCompare(orders[a][1]));
 for(const id of orderIds)for(const c of orders[id][2]){if(!byCode.has(c))byCode.set(c,[]);byCode.get(c).push(id)}
 const lengths=[...new Set([...byCode.keys()].map(x=>x.length))].filter(x=>x>=4&&x<=10);
 const codes=Object.keys(d.lines).sort(),name=k=>d.lines[k][0].map(i=>d.names[i]).join(' › '),ch=k=>chapters[+k.slice(0,2)],dotted=k=>k.replace(/^(\d{4})(\d\d)(\d{4})$/,'$1.$2.$3');
 const mapped=k=>[...new Set(lengths.flatMap(n=>byCode.get(k.slice(0,n))||[]))];
 const note52=t=>t.some(x=>x in sectors),condition=t=>t.some(x=>'CDE'.includes(x))||note52(t),exclude=t=>t.some(x=>x.startsWith('EX'));
 const labor=t=>t.includes('B')?'排除':condition(t)?'0 或 12.5%':'12.5%';
 const tech=(l,t)=>!l?'—':d.rates[l]+'%'+(exclude(t)?' · 核排除':t.includes('CRANE')?' · 核规格':'');
 const add=t=>t.filter(x=>sectors[x]||other[x]).map(x=>tags[x][0]).join('、');
 const is232=x=>Object.hasOwn(sectors,x)||x==='UAS'||x==='UAS25';
 const section232=t=>t.filter(is232).map(x=>tags[x][0]).join('、');
 const remaining=t=>t.filter(x=>Object.hasOwn(other,x)&&!is232(x)).map(x=>tags[x][0]).join('、');
 const base=b=>b==='Free'?'免税':b;
 const numeric=b=>b==='Free'?0:/^\d+(?:\.\d+)?%$/.test(b)?parseFloat(b):null;
 function subtotal(k){
  const [,b,l,t]=d.lines[k],n=numeric(b);
  if(n===null||exclude(t)||t.includes('CRANE')||add(t)||(!t.includes('B')&&condition(t)))return '';
  return +(n+(d.rates[l]||0)+(t.includes('B')?0:12.5)).toFixed(4)+'%';
 }
 const listings={};
 function table(id,headers,rows,draw,open,idx=0){
  const box=$(id),pages=Math.max(1,Math.ceil(rows.length/15)),offset=idx*15;
  box.innerHTML=rows.length?'<div class="scroll"><table class="uTable"><thead><tr>'+[...headers,''].map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(offset,offset+15).map((r,i)=>'<tr tabindex="0" data-r="'+i+'">'+draw(r).map((s,j)=>'<td data-label="'+headers[j]+'">'+s+'</td>').join('')+'<td>›</td></tr>').join('')+'</tbody></table></div><div class="bottom"><span>'+fmt(offset+1)+' – '+fmt(Math.min(offset+15,rows.length))+' / '+fmt(rows.length)+'</span><div class="group"><button '+(!idx?'disabled':'')+' data-p="-1">上一页</button>'+pageJump(idx+1,pages)+'<button '+(idx+1===pages?'disabled':'')+' data-p="1">下一页</button></div></div>':'<div class="uEmpty">未找到匹配项，请调整筛选条件。</div>';
  bindPageJump(box,n=>{table(id,headers,rows,draw,open,n-1);box.scrollIntoView({block:'start'})});
  box.onclick=e=>{
   const r=e.target.closest('[data-r]'),p=e.target.closest('[data-p]');
   if(r)open(rows[offset+Number(r.dataset.r)]);
   if(p){table(id,headers,rows,draw,open,idx+Number(p.dataset.p));box.scrollIntoView({block:'start'})}
  };
  box.onkeydown=e=>{if(e.target.matches('tr')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}};
  listings[id]=rows;
  $('export').disabled=!rows.length;
 }
 function refs(keys){
  return [...new Set(keys)].filter(k=>d.legal[k]).map(k=>'<details><summary>'+esc(k)+'　'+esc(d.legal[k][0])+'</summary><p>'+esc(d.legal[k][1])+'</p>'+link(hts(k),'查阅税则')+'</details>').join('');
 }
 function orderLink(id){
  const [title,date,,doc]=orders[id],alert=d.scopeAlerts?.[id],recent=news.find(n=>n.ids.includes(id));
  return '<p>'+esc(id+' · '+date+'　'+title)+'　'+(doc?link(reg(doc),'范围公告'):'')+'</p>'+
   (alert?'<p class="uNote">有撤销相关公告，须核对是否仅部分撤销。'+link(reg(alert[1]),alert[0])+'</p>':'')+
   (recent?'<p>最近公告　'+link(reg(recent.doc),recent.date+' · '+recent.stage)+'</p>':'');
 }
 function detail(k){
  const [,b,l,t]=d.lines[k],ids=mapped(k),sum=subtotal(k);
  const keys=[l,'9903.05.31',...t.flatMap(x=>tags[x]?tags[x][1].split(' ').map(s=>'9903.'+s):[]),...(note52(t)?['9903.05.90']:[])];
  let html='<div class="uDetail"><h2>'+esc(zhName(k))+' · '+dotted(k)+'</h2><p>'+esc(name(k))+'</p>'+link(hts(k),'USITC 商品原文')+'　'+link(pdf+'Chapter%2099','第 99 章')+'<h3>税率拆分</h3><p>一般基础税　<b>'+esc(base(b))+'</b></p><p>2018年301　<b>'+(l?tech(l,t)+'　'+l:'清单未匹配')+'</b></p>';
  if(exclude(t))html+='<p class="uNote">排除清单仅按编码匹配。核对排除期限和商品规格后才能扣减。</p>';
  if(t.includes('CRANE'))html+='<p>岸桥条款仅针对符合描述的岸边集装箱起重机。</p>';
  html+='<p>强迫劳动301　<b>'+labor(t)+'</b>　9903.05.31</p><p>'+t.filter(x=>exceptions[x]&&!x.startsWith('EX')).map(x=>exceptions[x][0]).join('、')+'</p>';
  if(note52(t))html+='<p>如实际适用注 52(f) 所列 232 措施，核对 9903.05.90 排除条款，避免重复计税。</p>';
  html+='<p>232关税（候选）　<b>'+(section232(t)||'未匹配')+'</b></p>';
  if(remaining(t))html+='<p>其他措施　<b>'+remaining(t)+'</b></p>';
  if(add(t))html+='<p class="uNote">须核对用途、成分、规格、企业、配额及生效日期。多个税号可能互斥。'+(t.includes('PV')?'光伏等产品应分别核对从价税和最低进口价差额税。':'')+(t.some(x=>x.startsWith('M'))?'金属类还需核对重量占比和第 99 章注 16。':'')+'</p>';
  if(t.includes('PV'))html+='<h3>光伏与多晶硅 · 232</h3><p>2026 年 12 月 4 日起，适用 9903.45.43–46 时，最低进口价差额税为最低单价乘数量，减去申报货值，最低为零。例如光伏电池 1,000 瓦、申报 200 美元，按每瓦 0.22 美元计算，差额税为 20 美元。另查从价税、认证条件及排除。'+link('https://content.govdelivery.com/accounts/USDHSCBP/bulletins/434f9d4','美国海关计税指引')+'</p>';
  if(t.includes('UAS'))html+='<h3>无人机 · 232</h3><p>2026 年 9 月 3 日起适用。须核对注 43 对最大起飞重量、热成像、用途及关键零部件来源的规定。部分税号同时列出 100% 和 25% 两档，按实际规格择一核对。'+link('https://content.govdelivery.com/accounts/USDHSCBP/bulletins/4281ea7','美国海关指引')+'</p>';
  if(sum)html+='<p>基础税与上述两类 301 常规小计　<b>'+sum+'</b>（未计双反及其他特别条款）</p>';
  if(t.length===1&&t[0]==='CAR'&&l&&numeric(b)!==null)html+='<p>若适用 25% 汽车附加税及对应排除，基础税、2018年301 和汽车税合计 <b>'+ +(numeric(b)+d.rates[l]+25).toFixed(4)+'%</b>，未计双反及其他措施。</p>';
  html+='<h3>双反征税令线索 · '+ids.length+'</h3>'+(ids.map(orderLink).join('')||'<p>无税号匹配。部分征税令没有完整的税号索引，仍须核对商品范围。</p>')+'<h3>第 99 章关联条款</h3>'+refs(keys)+'<p class="sub">以进口日有效条文为准。特殊进口、捐赠、信息材料等另有规定。</p></div>';
  modal('美国商品详情',html);
 }
 const normalized=s=>s.toLowerCase().replaceAll('.','').trim();
 let searchIndex;
 function products(){
  const q=normalized($('uq').value),prefix=$('uch').value,m=$('ume').value,counts={};let techCount=0,adCount=0;
  if(q&&!searchIndex)searchIndex=new Map(codes.map(k=>[k,normalized(k+' '+ch(k)+' '+zhName(k)+' '+name(k)+' '+d.lines[k][2]+' '+add(d.lines[k][3]))]));
  const rows=codes.filter(k=>{
   if(!k.startsWith(prefix))return false;
   if(q&&!(aliases[q]?k.startsWith(aliases[q]):searchIndex.get(k).includes(q)))return false;
   const [,b,l,t]=d.lines[k],ad=lengths.some(n=>byCode.has(k.slice(0,n)));
   if(m&&!({tech:!!l,except:exclude(t),labor:labor(t)==='12.5%',sector:t.some(is232),ad,complex:numeric(b)===null,UAS:t.includes('UAS')||t.includes('UAS25')}[m]??t.includes(m)))return false;
   counts[ch(k)]=(counts[ch(k)]||0)+1;if(l)techCount++;if(ad)adCount++;return true;
  });
  const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3);
  $('usStats').innerHTML=[['匹配税号',rows.length,'十位 HTS'],['2018年301',techCount,'排除前'],['关联双反',adCount,'按税号初筛']].map(([s,n,f])=>'<div>'+s+'<b>'+fmt(n)+'</b><small>'+f+'</small></div>').join('')+'<div>商品章节分布 <small> · 前三</small>'+top.map(([s,n])=>'<div class="uBar"><span>'+s+'</span><i style="width:'+100*n/top[0][1]+'%"></i>'+fmt(n)+'</div>').join('')+'</div>';
  table('ulist',['美国 HTS','中文品名（HS6）','英文商品描述','基础税','2018年301','强迫劳动301','232关税','其他措施及双反'],rows,k=>{
   const [idx,b,l,t]=d.lines[k],ids=mapped(k);
   return ['<strong>'+dotted(k)+'</strong><small>'+ch(k)+'</small>',zhCell(k),'<div class="uClamp">'+esc(idx.slice(-3).map(i=>d.names[i]).join(' › '))+'</div>',esc(base(b)),tech(l,t)+'<small>'+l+'</small>',labor(t),section232(t)||'—',[remaining(t),ids.length?'双反 '+ids.length+' 项':''].filter(Boolean).join(' · ')||'—'];
  },detail);
 }



 const changesList=d.changes.flatMap(x=>x.diff.map(([k,b,a,desc])=>({x,k,b,a,desc,kind:!b&&a?'新增税号':!a&&b?'删除税号':b===a?'条文调整':'税率变更',scope:k.includes('.')?'第 99 章':'普通商品'})));
 const short=s=>esc(s.replace(/^The duty provided in the applicable subheading/i,'原税率')||'—');
 function changes(){
  const q=normalized($('cq').value),v=$('cv').value,t=$('ct').value,s=$('cs').value;
  const rows=changesList.filter(r=>(!v||v===r.x.version)&&(!t||t===r.kind)&&(!s||s===r.scope)&&normalized(r.k+' '+r.desc).includes(q));
  table('clist',['修订日期','税号与类型','修订前','修订后','税则条文'],rows,({x,k,b,a,kind,desc})=>[x.date+'<small>'+esc(x.version)+'</small>','<strong>'+dotted(k)+'</strong><small>'+kind+'</small>',short(b),short(a),'<div class="uClamp">'+esc(desc)+'</div>'],
  ({x,k,b,a,kind,desc})=>modal('税则变动 · '+x.date,'<div class="uDetail"><h2>'+dotted(k)+'　'+kind+'</h2><p>'+esc(desc)+'</p><h3>修订前</h3><p>'+esc(b||'—')+'</p><h3>修订后</h3><p>'+esc(a||'—')+'</p><h3>'+esc(x.version)+' · 整版依据</h3>'+x.sources.map(([s,u])=>'<p>'+link(u,s)+'</p>').join('')+link(x.url,'该版税则 JSON')+'　'+link(hts(k),'现行税则')+'</div>'));
 }
 function stage(s){
  for(const [re,label] of [[/rescission|termination|revocation/i,'撤销或终止'],[/postponement|extension/i,'延期'],[/initiation/i,'立案'],[/preliminary/i,'初裁或初步结果'],[/review/i,'复审'],[/duty orders?$/i,'征税令'],[/final/i,'终裁或最终结果'],[/circumvention/i,'反规避']])if(re.test(s))return label;
  return '其他公告';
 }
 const news=d.notices.map(([date,doc,title,ids])=>({date,doc,title,ids,stage:stage(title)}));
 const roll=orderIds.map(id=>{const [title,date,,doc]=orders[id],recent=news.find(n=>n.ids.includes(id));return {title,date,doc,ids:[id],stage:d.scopeAlerts?.[id]?'核对撤销范围':recent?.stage||'征税令'}});
 const kind=ids=>[...new Set(ids.map(s=>s.startsWith('A')?'反倾销':'反补贴'))].join('、');
 function investigate(){
  const q=normalized($('oq').value),m=$('om').value==='news',k=$('ok').value,s=$('os').value;
  $('os').hidden=!m;
  $('oInfo').textContent=m?'2026 年起可识别 A-570 / C-570 案号的公告，按标题归类，一份公告可涉及多案。点击查看原文和同案记录。':'底表截至 '+d.orderDate+'（'+fmt(Object.keys(d.orders).length)+' 项），按官方公报补入 '+fmt(Object.keys(d.supplement).length)+' 项新令。公告分类反映最近进展，撤销范围及企业税率须查原文。';
  const rows=(m?news:roll).filter(r=>r.date>=$('od').value&&(!m||!s||s===r.stage)&&r.ids.some(x=>x.startsWith(k))&&normalized([r.title,r.doc,...r.ids,...r.ids.flatMap(i=>orders[i]?.[2]||[])].join(' ')).includes(q));
  table('olist',[m?'公告日':'征税令日期',m?'联邦公报标题':'商品','案号','措施','公告分类'],rows,r=>[r.date,esc(r.title),'<strong>'+r.ids.map(esc).join('<br>')+'</strong>',kind(r.ids),r.stage],
  r=>modal('双反 · '+r.ids.join(' / '),'<div class="uDetail"><h3>'+esc(r.title)+'</h3><p>'+r.date+'　'+(r.doc?link(reg(r.doc),m?'阅读公告':'范围文件'):'')+'</p><p class="uNote">企业现金保证金率可能因生产商、出口商及复审结果而异。税号仅辅助识别，请查阅公告的产品范围及企业税率表。</p>'+r.ids.filter(i=>orders[i]).map(i=>'<h3>'+esc(i)+'</h3>'+orderLink(i)+'<details><summary>涉及税号 · '+orders[i][2].length+'</summary>'+orders[i][2].map(dotted).join('、')+'</details>').join('')+'<h3>同案公告</h3>'+news.filter(n=>n.ids.some(i=>r.ids.includes(i))).map(n=>'<p>'+n.date+' · '+n.stage+'<br>'+link(reg(n.doc),n.title)+'</p>').join('')+'</div>'));
 }
 /*flows.js*/
 function chart(id,rows,names){
  const el=$(id),w=Math.max(285,el.clientWidth),h=220,n=rows.length,colors=['#00796e','#7751b6','#c17322'],max=Math.ceil(Math.max(...rows.flatMap(r=>r.slice(1)))/4)*4||4;
  const x=i=>39+i*(w-66)/Math.max(1,n-1),y=v=>h-28-v*(h-46)/max,last=rows[n-1];
  let svg='';
  for(let i=0;i<=4;i++){
   let v=max*i/4;
   svg+='<path d="M39 '+y(v)+'H'+(w-24)+'" stroke="#e1e9eb"/><text x="32" y="'+(y(v)+4)+'" text-anchor="end">'+v+'%</text>';
  }
  const nt=Math.max(1,Math.min(n-1,Math.floor((w-66)/85)));
  for(let j=0;j<=nt;j++){const i=Math.round((n-1)*j/nt);svg+='<text x="'+x(i)+'" y="'+(h-5)+'" text-anchor="middle">'+rows[i][0]+'</text>'}
  names.forEach((name,j)=>{
   let path=rows.map((r,i)=>(i?'L':'M')+x(i)+' '+y(r[j+1])).join(' ');
   if(!j)svg+='<path fill="#0798810e" d="'+path+'V'+y(0)+'H39Z"/>';
   svg+='<path stroke="'+colors[j]+'" stroke-linejoin="round" stroke-width="2.5" fill="none" d="'+path+'"/>';
  });
  el.innerHTML='<div class="uPlot"><div class="uHead"><span>'+last[0]+'　'+names.map((name,i)=>name+' <b style="color:'+colors[i]+'">'+pct(last[i+1])+'</b>').join('　')+'</span><small>在图上移动或使用方向键查看历史</small></div><svg role="img" tabindex="0" aria-label="'+names.join('与')+'有效税率走势图" viewBox="0 0 '+w+' '+h+'">'+svg+'<g></g></svg><output></output></div>';
  const graph=el.querySelector('svg');let index=n-1;
  function point(i){
   index=Math.min(n-1,Math.max(0,i));const r=rows[index];
   graph.querySelector('g').innerHTML='<path d="M'+x(index)+' 14V'+y(0)+'" stroke="#8fabbc" stroke-dasharray="4 3"/>'+names.map((_,j)=>'<circle cx="'+x(index)+'" cy="'+y(r[j+1])+'" r="4.5" stroke="white" fill="'+colors[j]+'"/>').join('');
   el.querySelector('output').textContent=r[0]+'　'+names.map((s,j)=>s+' '+pct(r[j+1])+(index?'（较上期 '+(r[j+1]-rows[index-1][j+1]).toFixed(2)+' 个百分点）':'')).join('　');
  }
  graph.onpointerdown=graph.onpointermove=e=>point(Math.round(((e.clientX-graph.getBoundingClientRect().left)*w/graph.clientWidth-39)*(n-1)/(w-66)));
  graph.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();point(index+(e.key==='ArrowLeft'?-1:1))}};
  point(index);
 }
 function plots(){
  chart('monthly',d.ETRX.slice(-Number($('spanUS').value)),['美国']);
  panelRates();
 }
 function download(id){
  const data={
   us:()=>[['美国 HTS','章节','中文品名（HS6）','英文品名','一般基础税','2018年301税号','2018年301','强迫劳动301','232关税','其他措施候选','双反关联','常规小计（不含双反及特别措施）'],...listings.ulist.map(k=>{const [,b,l,t]=d.lines[k];return [k,ch(k),zhName(k),name(k),b,l,tech(l,t),labor(t),section232(t),remaining(t),mapped(k).join(' '),subtotal(k)]})],
   changes:()=>[['修订日','版本','税号','变更','原税率','新税率','描述','税则'],...listings.clist.map(r=>[r.x.date,r.x.version,r.k,r.kind,r.b,r.a,r.desc,r.x.url])],
   usorders:()=>[['日期','案号','标题','措施','分类','文件','关联税号'],...listings.olist.map(r=>[r.date,r.ids.join(' '),r.title,kind(r.ids),r.stage,r.doc?reg(r.doc):'',r.ids.flatMap(i=>orders[i]?.[2]||[]).join(' ')])],
   rates:ratesCsv,goods:goodsCsv
  };
  saveCsv(data[id](),document.querySelector('#usnav a[href="#'+id+'"],#markets a[href="#'+id+'"]').textContent+'_'+today+'.csv');
 }


 const eu={asof:$('asof').innerHTML,help:$('help').onclick,export:$('export').onclick,title:document.querySelector('h1').textContent};
 const sources={'HTS':'美国税则','AD/CVD':'历史底表（不定期）','FR':'联邦公报','ETRX':'美国月度'};
 function help(){
  modal('美国数据说明','<div class="uDetail"><h2>中国原产商品进口美国</h2><h3>关税口径</h3><p>收录 '+esc(d.version)+' 第 01–97 章的十位税号，含免税、从量和复合税。第 98 章特殊进口、具体配额余额、贸易方式、企业税率及个别排除须另行核定。中文为章节简称及常用关键词，完整商品描述使用税则原文。</p><p>2018年301 包含此后税率调整，按 '+esc(d.chinaDate)+' 的 '+link(pdf+'China%20Tariffs','中国清单')+' 匹配。强迫劳动301 依据 9903.05.31 与注 52。行业措施仅按税号初筛，税率拆分未覆盖第 99 章全部特殊情形。'+link(pdf+'Chapter%2099','查阅第 99 章')+'</p><h3>双反与有效税率</h3><p>征税令索引取自 '+link('https://www.dutytrade.com/tools/us-adcvd','DutyTrade 整理的美国商务部数据')+'，底表截至 '+d.orderDate+'，每天从官方公报补入识别到的新令并提示撤销线索。公告通过美国联邦公报的案号筛选，标题自动分类，可能遗漏或误分。'+link('https://www.trade.gov/data-visualization/adcvd-orders-and-suspension-agreements','官方征税令清单')+'</p><p>月度进口与税率按中国大陆原产统计。在“有效税率”栏目查看计税情景、减免条件与可计税覆盖率。</p><h3>各来源最近成功检查 · 北京时间</h3>'+Object.entries(d.checks).map(([k,v])=>'<p>'+esc(sources[k]||k)+'　'+esc(v)+'</p>').join('')+'</div>');
 }
 const panels={us:products,changes,usorders:investigate,rates:plots,goods:goodsPanel};
 /*person.js*/
 /*laws.js*/
 /*tech.js*/
 function render(id){
  const laws=id==='laws-us'||id==='laws-eu';
  $('lawArea').hidden=!laws;
  const profiles=id==='people-us'||id==='people-eu'||id==='holdings'||id==='trades'||id==='ranking'||id==='positions';
  $('personArea').hidden=!profiles;
  const tech=['controls','hawk','pressure','gap'].includes(id);
  $('techArea').hidden=!tech;
  if(laws||profiles||tech){
   for(const key of ['views','euFoot','alert','usnav','usFoot','flowFoot','usWarning'])$(key).hidden=true;
   if(tech){showTech(id);return}
   (profiles?directory:lawView).show(id);return;
  }
  const us=Object.hasOwn(panels,id);
  $('views').hidden=$('euFoot').hidden=$('alert').hidden=us;
  const shared=id==='goods'||id==='rates';
  $('usnav').hidden=$('usFoot').hidden=!us||shared;
  $('flowFoot').hidden=!shared;
  const market=shared?id:us?'us':'cases';
  [...$('markets').querySelectorAll('a')].forEach(a=>{if(a.hash==='#'+market)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const title=us?(id==='rates'?'美欧对华有效税率':id==='goods'?'美欧分商品对照':'美国对华关税追踪'):eu.title;
  document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
  $('help').onclick=shared?flowHelp:us?help:eu.help;$('export').onclick=us?()=>download(id):eu.export;
  const check=['rates','goods'].includes(id)?'ETRX':id==='usorders'?'FR':'HTS';
  const stamp=['goods','rates'].includes(id)?Object.values(flows.checked).sort()[0]:us?d.checks[check]:db.checkedAt||db.checked;
  const label=['rates','goods'].includes(id)?'美国进口 '+usMonths.at(-1)+'　·　欧盟进口 '+euMonths.at(-1):id==='usorders'?'最新公告 '+d.notices[0][0]:'税则 '+d.date+'　'+d.version;
  $('asof').innerHTML=us?'<span class="dot"></span>检查时间（北京） '+esc(stamp)+'<span class="dateLine">'+esc(label)+'</span>':eu.asof;
  const warnings=us&&!shared?d.warnings.map(k=>sources[k]+' 刷新失败，沿用上次数据。'):[];
  if(!['goods','rates'].includes(id)&&stamp.slice(0,10)<today&&new Date(Date.now()+28800000).getUTCHours()>=10)warnings.push('今日尚未完成检查。');
  $('usWarning').hidden=!warnings.length;$('usWarning').textContent=warnings.join(' ');
  if(us){$('export').disabled=false;panels[id]()}
 }
 for(const c of [...new Set(codes.map(k=>k.slice(0,2)))])option('uch',c,c+' · '+chapters[+c]);
 for(const [k,[label]] of Object.entries({...sectors,...other}))if(k!=='UAS25')option('ume',k,k==='UAS'?'无人机及零部件':label);
 for(const x of d.changes)option('cv',x.version,x.date+' · '+x.diff.length+' 项');
 for(const s of new Set(news.map(n=>n.stage)))option('os',s,s);
 function search(q='',tag=''){
  $('uq').value=q;$('uch').value='';$('ume').value=tag;
  if(location.hash!=='#us')location.hash='us';else products();
 }
 for(const word of ['电动车','锂电池','手机','光伏','芯片','钢铁','无人机']){
  const button=document.createElement('button');button.textContent=word;button.onclick=()=>search(word);$('uQuick').append(button);
 }
 $('uKey').onclick=e=>{const b=e.target.closest('[data-tag]');if(b)search('',b.dataset.tag)};
 $('ureset').onclick=()=>search();
 $('oreset').onclick=()=>{for(const i of ['oq','ok','os','od'])$(i).value='';investigate()};
 for(const [f,ids] of [[products,['uq','uch','ume']],[changes,['cq','cv','ct','cs']],[investigate,['oq','om','ok','os','od']],[plots,['spanUS']]])for(const i of ids)$(i).oninput=f;
 setupFlows();
 window.addEventListener('resize',()=>{if(!$('rates').hidden)plots()});
 return {render};
})();
