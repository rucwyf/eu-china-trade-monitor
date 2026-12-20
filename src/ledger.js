// Projection is per member, reported owner and security. No cross-owner netting.
let tradeReady,ledger,activityMode;
const actionName={buy:'买入',partial:'部分卖出',sell:'卖出',full:'全部卖出',exchange:'交换'};
const flags={exercise:'行权',write:'卖出开仓',transfer:'转让或捐赠',expired:'到期',corporate:'公司行动'};
const states={base:'沿用年报',added:'买入后推定持有',reduced:'部分卖出后推定持有',closed:'已申报售清',unknown:'余量待确认',expired:'合约已到期'};
const activePosition=p=>['base','added','reduced'].includes(p.state);
const sideName={C:'看涨',P:'看跌','?':'期权'};
const isBuy=r=>r.action==='buy',isSell=r=>['sell','partial','full'].includes(r.action);
const asDate=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function contract(r){
 return r.opt?[sideName[r.opt],r.strike?'$'+r.strike:'行权价未列',r.exp||'到期日未列'].join(' · '):'股票';
}
const tradeLabel=r=>[actionName[r.action],flags[r.flag]].filter(Boolean).join(' · ');
function limits(value){
 const a=String(value).replaceAll(',','').match(/\d+(?:\.\d+)?/g)?.map(Number);
 return !a||/^Over/i.test(value)?null:[a[0],a[1]??a[0]];
}
function estimate(p,today){
 const last=p.events[0],same=last?p.events.filter(r=>r.day===last.day):[];
 if(p.opt&&p.exp&&p.exp<today)return 'expired';
 if(!last)return 'base';
 if(p.opt&&(!p.exp||!p.strike||p.opt==='?'))return 'unknown';
 if(same.some(r=>['transfer','write','corporate','expired'].includes(r.flag)||r.action==='exchange'))return 'unknown';
 if(new Set(same.map(r=>r.action)).size>1)return 'unknown';
 if(isBuy(last))return 'added';
 if(last.action==='partial')return 'reduced';
 if(last.action==='full'&&p.base.length<=1)return 'closed';
 return 'unknown';
}
function estimateRange(p){
 if(p.opt||!p.base.length||!p.events.length||!activePosition(p)||p.gap)return '';
 let low=0,high=0;
 for(const r of [...p.base,...p.events]){
  const b=limits(r.amount);if(!b||['exchange','full','sell'].includes(r.action)||r.flag&&r.flag!=='exercise'||r.amend)return '';
  if(isSell(r)){low-=b[1];high-=b[0]}else{low+=b[0];high+=b[1]}
 }
 if(high<=0)return '';
 const usd=n=>'$'+Math.max(0,n).toLocaleString('en-US',{maximumFractionDigits:2});
 return usd(low)+' – '+usd(high);
}
function buildLedger(data){
 const annual=stockIndex(String(data.base)),people=new Map(annual.members.map(x=>[x.id,x]));
 const positions=new Map(),events=[],names=new Map(),missing=[],gaps=new Set();
 const today=asDate(),date=data.base+'-12-31';
 const history=Object.values(stockArchive.reports);
 const reports=[...Object.values(data.reports),...history];
 // A single filing may contain both pre-baseline and current-year trades.
 // An empty current-year extract must never suppress a historical filing.
 const replacements=new Map(),amendmentKey=(r,date)=>[r.historical?'past':'live',r.mid,date].join('|');
 for(const r of reports){
  if(r.amend&&r.original&&!r.pending&&!r.paper){
   const k=amendmentKey(r,r.original);
   if(!replacements.has(k)||r.filed>replacements.get(k).filed)replacements.set(k,r);
  }
 }
 function append(a,base=false){
  const key=[a.x.id,a.owner,a.ticker,a.opt,a.strike,a.exp,a.opt&&(!a.strike||!a.exp)?a.report.url+'|'+a.seq:''].join('|');
  if(!positions.has(key))positions.set(key,{key,x:a.x,owner:a.owner,ticker:a.ticker,opt:a.opt,strike:a.strike,exp:a.exp,base:[],events:[]});
  const p=positions.get(key);
  if(a.name&&!names.has(a.ticker))names.set(a.ticker,a.name);
  if(base)p.base.push(a);
  else{p.events.push(a);events.push(a)}
  a.position=p;
 }
 for(const a of annual.rows)append({...a,day:date,opt:''},true);
 for(const [id,ticker,owner,opt,strike,exp,qty,page] of data.options){
  if(people.has(id)&&annual.items[id])append({ticker,owner,opt,strike,exp,qty,page,x:people.get(id),day:date,report:annual.items[id]},true);
 }
 for(const r of reports){
  const member=people.get(r.mid);if(!member)continue;
  const x=historicalMember(member,r);
  if(r.pending||r.paper){missing.push({x,report:r});if(!r.historical)gaps.add(x.id);continue}
  const newer=replacements.get(amendmentKey(r,r.original||r.filed));
  if(r.original&&newer&&newer!==r)continue;
  r.rows.forEach(([ticker,name,owner,day,action,amount,page,opt,strike,exp,qty,flag],seq)=>{
   if(day>today||day>r.filed||r.filed>today)return;
   const event={x,ticker,name,owner,day,action,amount,page,opt,strike,exp,qty,flag,seq,report:r,filed:r.filed,amend:r.amend};
   if(r.historical){
    if(day<=date)events.push({...event,historical:true,search:normal([ticker,cnStock[ticker],name,x.name,x.alias,x.zh,x.area,x.code].join(' '))});
   }else if(day>date)append(event);
  });
 }
 const byDay=(a,b)=>b.day.localeCompare(a.day)||b.filed.localeCompare(a.filed);
 const list=[...positions.values()];
 for(const p of list){
  p.events.sort(byDay);
  p.day=p.events[0]?.day||date;p.filed=p.events[0]?.filed||'';
  p.gap=gaps.has(p.x.id);
  p.state=estimate(p,today);
  p.range=estimateRange(p);
  p.title=names.get(p.ticker)||'';
  p.search=normal([p.ticker,cnStock[p.ticker],p.title,p.x.name,p.x.alias,p.x.zh,p.x.area,p.x.code].join(' '));
 }
 list.sort(byDay);
 return {base:data.base,checked:data.checked,issues:data.issues,annual,events:events.sort(byDay),list,missing};
}
async function getLedger(){
 if(ledger)return ledger;
 if(!tradeReady)tradeReady=new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src='trades.js';
  el.onload=()=>window.TRADES?resolve():reject();
  el.onerror=()=>{tradeReady=null;reject()};document.head.append(el);
 });
 await Promise.all([load(),readStocks(),tradeReady]);
 return ledger||=(buildLedger(window.TRADES));
}
const tradeTone=r=>isBuy(r)?'purchase':isSell(r)?'sold':'neutral';
const tag=(title,tone)=>'<span class="tradeBadge '+tone+'">'+esc(title)+'</span>';
const stateTag=p=>tag(states[p.state],activePosition(p)?'purchase':p.state==='unknown'?'review':'neutral');
const tradeTag=r=>tag(tradeLabel(r),tradeTone(r));
const instrument=r=>'<strong>'+esc(tickerName(r.ticker))+'</strong> '+esc(cnStock[r.ticker]||'')+'<small>'+esc(contract(r))+'</small>';
const tradeMember=r=>'<b>'+esc(heading(r.x))+'</b><small>'+esc(r.x.role+' · '+r.x.code+' · '+party(r.x))+'</small>';
const summaryAmount=p=>p.base.length===1&&p.base[0].amount?esc(p.base[0].amount):p.opt?'按合约核对':p.base.length?p.base.length+' 笔年报记录':'无匹配基准';
const sourceLine=a=>assetSource(a)+(a.amend?' · 修订':'');
function addActivityLinks(root,x,ticker){
 const box=document.createElement('div');box.className='portLinks';
 box.innerHTML='<button>最新持仓推算</button><button>近期买卖</button>';
 root.querySelector('h2').after(box);
 box.children[0].onclick=()=>openActivity(x,ticker);
 box.children[1].onclick=()=>openActivity(x,ticker,true);
}
function tradeDetails(r){
 if(!r.historical)return revealPosition(r.position);
 modal('历史交易 · '+r.day,'<div class="uDetail txDetail"><h2>'+instrument(r)+'</h2><p>'+tradeMember(r)+'</p><p>'+tradeTag(r)+'　'+esc(r.amount)+' · '+esc(stockOwner[r.owner])+'</p><p>交易日 '+r.day+' · 披露日 '+r.filed+'　'+sourceLine(r)+'</p><p>该笔交易早于最新持仓推算期，未重复计入年末基准。</p></div>');
 addActivityLinks($('detail').querySelector('.txDetail'),r.x,r.ticker);
}
function revealPosition(p){
 const x=p.x;
 const main=p.events.map(a=>'<article>'+tradeTag(a)+' <b>'+esc(a.amount)+'</b><p>'+esc(a.day+' 交易 · '+a.filed+' 披露')+(a.qty?' · '+esc(a.qty)+' 份合约':'')+'　'+sourceLine(a)+'</p></article>').join('');
 const why={base:'仅沿用年末记录，未匹配到后续交易。',added:'最近交易为买入，可能仍持有。',reduced:'最近交易标注为部分卖出，当时应有剩余。',closed:'最近交易明确标注为全部卖出，按该披露持有人处理。',unknown:'卖出范围、同日方向、合约要素或其他信息不足，暂不认定持仓或售清。',expired:'已过合约到期日。没有自动推定期权行权产生正股。'};
 modal(heading(x)+' · '+tickerName(p.ticker),'<div class="uDetail txDetail"><h2>'+instrument(p)+'</h2><p>'+esc(p.title)+'</p><p>'+tradeMember(p)+'　持有人 · '+esc(stockOwner[p.owner])+'</p>'+
  '<div class="portLinks"><button class="sameMember">该议员全部推算</button><button class="sameTicker">该标的全部议员</button></div>'+
  '<div class="stockStrip">'+stateTag(p)+'<p>'+why[p.state]+'</p>'+(p.gap?'<small>有报告尚无明细，推算可能遗漏交易。</small>':'')+
  (p.range?'<p><b>未计涨跌的金额试算</b>　'+p.range+'</p><small>年末申报区间加买入、减部分卖出。下限减卖出上限，上限减卖出下限，最低列零。忽略价格变化、费用和未披露交易，不能当作市值或股数。</small>':'')+'</div>'+
  '<h3>'+ledger.base+' 年末基准</h3>'+(p.base.map(a=>'<p>'+esc(a.amount||(a.qty?a.qty+' 份合约':'合约见原文'))+'　'+sourceLine(a)+'</p>').join('')||'<p>未匹配到同一持有人及标的的年末记录，期初数量未知。</p>')+
  '<h3>后续交易 · '+p.events.length+'</h3>'+main+'<p class="stockNote">未注明持有人、同一持有人多账户及更换代码均可能影响关联。期权买卖不等于正股买卖，也不必然代表开仓或平仓。</p></div>');
 const box=$('detail').querySelector('.txDetail');
 box.querySelector('.sameMember').onclick=()=>openActivity(x);
 box.querySelector('.sameTicker').onclick=()=>openActivity(null,p.ticker);
}
async function openActivity(x,ticker,recent=false){
 let db;
 try{db=await getLedger()}catch{modal('交易披露','读取失败，请刷新重试。');return}
 const matches=a=>(!x||x.id===a.x.id)&&(!ticker||a.ticker===ticker);
 const list=(recent?db.events:db.list).filter(matches);
 const title=(x?heading(x):tickerName(ticker))+' · '+(recent?'近期买卖':'最新持仓推算');
 modal(title,'<div class="uDetail txDetail"><h2>'+esc(title)+'</h2><p>自 '+(recent?(db.events.at(-1)?.day||'').slice(0,4):db.base+1)+' 年起 · '+list.length+' 条 · '+esc(db.checked)+' 核对</p><div class="portLinks"><button class="toggleActivity">'+(recent?'查看推算持仓':'查看全部交易')+'</button>'+(x?'<button class="annualLink">年末股票</button>':'')+'</div>'+
 '<input type="search" placeholder="筛选股票、期权或议员" aria-label="筛选交易明细"><div class="txEntries"></div><div class="txMissing"></div><p class="stockNote">推算按最近披露的交易方向归类。点击记录核对年末基准和后续交易，未披露不代表没有持仓。</p></div>');
 const root=$('detail').querySelector('.txDetail'),box=root.querySelector('.txEntries'),q=root.querySelector('input');
 root.querySelector('.toggleActivity').onclick=()=>openActivity(x,ticker,!recent);
 if(x)root.querySelector('.annualLink').onclick=()=>memberStocks(x,db.annual);
 const pending=x?db.missing.filter(a=>a.x.id===x.id):[];
 if(pending.length)root.querySelector('.txMissing').innerHTML='<details><summary>待核对的报告 · '+pending.length+'</summary>'+pending.map(a=>'<p>'+link(a.report.url,a.report.filed+' · '+(a.report.paper?'扫描件':'待提取'))+'</p>').join('')+'</details>';
 let start=0;
 function paint(){
  const results=list.filter(a=>(a.position||a).search.concat(normal([contract(a),a.opt?'期权':'',recent?tradeLabel(a):states[a.state]].join(' '))).includes(normal(q.value)));
  box.innerHTML=results.slice(start,start+10).map((a,i)=>'<article><button data-pos="'+(start+i)+'" class="stockJump">'+instrument(a)+'<span>›</span></button>'+
    (x?'':tradeMember(a))+'<div class="stockRow">'+(recent?tradeTag(a):stateTag(a))+' <b>'+ (recent?esc(a.amount):esc(a.day))+'</b> '+esc(stockOwner[a.owner])+'</div>'+
    (recent?'<small>交易 '+esc(a.day)+' · 披露 '+esc(a.filed)+'　'+sourceLine(a)+'</small>':'')+'</article>').join('')+pager(start,results.length,10)||'<p>未找到匹配记录。</p>';
  for(const b of box.querySelectorAll('[data-pos]'))b.onclick=()=>{const a=results[+b.dataset.pos];recent?tradeDetails(a):revealPosition(a)};
  bindPageJump(box,n=>{start=(n-1)*10;paint();q.scrollIntoView({block:'center'})});
  for(const b of box.querySelectorAll('[data-step]'))b.onclick=()=>{start+=+b.dataset.step*10;paint();q.scrollIntoView({block:'center'})};
 }
 q.oninput=()=>{start=0;paint()};paint();
}


function activityHelp(){
 modal('交易与持仓推算 · 口径','<div class="uDetail"><h3>如何推算</h3><p>从 2025 年 12 月 31 日的股票记录和已核对的期权合约出发，按实际交易日纳入 2026 年以来的定期交易报告。按议员、持有人类别、股票代码分别匹配，期权再区分看涨或看跌、行权价及到期日。</p><p>最近买入、部分卖出和沿用年报归入推定持有。仅明确标注全部卖出的记录列为售清。普通卖出、交换、同日多方向交易或合约字段不足时列为待确认。已过到期日的合约单列。交易表可按年查询历史记录。选择披露日时，迟报的旧交易归入披露当天。选择交易日时，按实际成交日计数。净买入笔数只衡量笔数差，不能替代成交金额或持仓市值。</p><h3>金额与缺口</h3><p>披露有时间差与申报门槛。部分卖出不代表清仓，未注明的多笔记录可能来自不同账户。年报金额与交易金额都是当时披露值，不能还原准确股数或最新市值。仅对能匹配年报、收支方向明确的部分股票试算，点击行查看公式。</p><p>扫描件、未解析行、无代码证券及修订申报可能导致遗漏或重复。2025 年期权基准仅含人工核对的部分合约。期权的披露金额、方向及张数不代表标的股票的市值和股数。</p><p>'+link(stockPortal({}),'众议院')+'　'+link(stockPortal({role:'参议员'}),'参议院')+'　仅限非商业公开研究，遵守官方用途限制。</p></div>');
}
/*eventstudy.js*/
/*impact.js*/
/*series.js*/
function paintActivity(){
 const recent=activityMode==='trades',q=normal($('tradeQ').value),kind=$('tradeKind').value,status=$('tradeAction').value,days=+$('tradeTime').value,clock=$('tradeClock').value;
 const chamber=$('tradeChamber').value,owner=$('tradeOwner').value;
 const today=asDate(),year=days>1900?String(days):'';
 const cutoff=year?year+'-01-01':days?new Date(Date.parse(today)-(days-1)*86400000).toISOString().slice(0,10):'';
 const until=year?year+'-12-31':today;
 const rows=(recent?ledger.events:ledger.list).filter(r=>{
  const p=r.position||r;
  if(owner&&r.owner!==owner||chamber&&stockParty(r.x)!==chamber||q&&!p.search.includes(q))return false;
  if(kind&&!(kind==='stock'?!r.opt:kind==='option'?!!r.opt:kind===r.opt))return false;
  if(recent&&+$('amountFilter').value){
   const amount=tradeRange(r.amount);
   if(!amount||midUSD(amount)<+$('amountFilter').value)return false;
  }
  if(recent)return (!$('tradeSymbol').value||r.ticker===$('tradeSymbol').value)&&r[clock]>=cutoff&&r[clock]<=until&&(!status||(status==='sales'?isSell(r):r.action===status));
  return !status||(status==='active'?activePosition(r):status==='change'?r.events.length>0:r.state===status);
 });
 if(recent){
  seriesPlot(rows,cutoff,until);
  if($('txCoverage').dataset.clock!==clock){
   const counts={};
   for(const e of ledger.events)(counts[e[clock].slice(0,4)]??=[0,0])[+(e.x.role==='参议员')]++;
   historyCounts('txCoverage',counts,(clock==='filed'?'披露日':'交易日')+'的交易笔数（含交换）',y=>{$('tradeTime').value=y;paintActivity()});
   $('txCoverage').dataset.clock=clock;
  }
 }
 if(recent)rows.sort((a,b)=>b[clock].localeCompare(a[clock])||b.day.localeCompare(a.day));
 const count=fn=>rows.filter(fn).length;
 const summary=recent?[['买入笔数',count(isBuy)],['卖出笔数',count(isSell)],['净买入笔数',count(isBuy)-count(isSell)],['其中期权',count(r=>r.opt)],['涉及议员',distinct(rows,r=>r.x.id)]]:
  [['推定持有',count(activePosition)],['余量待确认',count(r=>r.state==='unknown')],['售清或到期',count(r=>['closed','expired'].includes(r.state))],['涉及议员',distinct(rows,r=>r.x.id)]];
 $('activityMetrics').innerHTML=summary.map(([label,n])=>'<span'+(label==='净买入笔数'?' class="netMetric"':'')+'>'+label+'<b>'+(label==='净买入笔数'&&n>0?'+':'')+fmt(n)+'</b></span>').join('');
 $('tradeCaption').textContent=recent?'按'+(clock==='filed'?'披露日':'交易日')+'倒序 · 另有 '+count(r=>r.action==='exchange')+' 笔交换。点击记录查看交易依据。':'当前筛选 '+fmt(rows.length)+' 条，按议员、持有人与标的分别计算。点开可查看依据和金额试算。';
 if(recent)table('activityTable',['披露 / 交易日','议员','标的 / 合约','方向','持有人','交易金额（美元）','交易日收盘价'],rows,r=>[
  '<b>'+esc(r.filed)+'</b><small>交易 '+esc(r.day)+'</small>',tradeMember(r),instrument(r),tradeTag(r)+(r.qty?'<small>'+esc(r.qty)+' 份合约</small>':''),esc(stockOwner[r.owner]),esc(r.amount),priceOf(r.ticker,r.day)?'$'+priceOf(r.ticker,r.day).toFixed(2)+'<small>'+(useChoice()?'Choice':'Yahoo')+'</small>':'—'
 ],tradeDetails);
 else table('activityTable',['标的 / 合约','议员','持有人','年末基准（美元）','最近交易','推算状态'],rows,p=>[
  instrument(p),tradeMember(p),esc(stockOwner[p.owner]),summaryAmount(p),p.events.length?esc(tradeLabel(p.events[0]))+'<small>'+esc(p.day)+' · '+p.events.length+' 笔</small>':'—',stateTag(p)+(p.gap?'<small>有未核对报告</small>':'')
 ],revealPosition);
}
async function showActivity(id){
 const keep=activityMode&&activityMode!==id?['tradeQ','tradeKind','tradeChamber','tradeOwner'].map(k=>[k,$(k).value]):[];
 activityMode=id;
 const recent=id==='trades',title=recent?'议员近期买卖':'议员最新持仓推算';
 document.querySelector('h1').textContent=title;document.title=title+' · 贸易防御观察';
 $('export').hidden=true;$('help').onclick=activityHelp;$('asof').textContent='正在读取两院交易披露…';
 $('activityTable').replaceChildren();
 try{await getLedger()}catch(err){console.error(err);if(activityMode===id)$('asof').textContent='交易披露加载失败，请刷新重试。';return}
 if(activityMode!==id||$('activityPanel').hidden)return;
 $('asof').textContent='交易检查（北京） '+ledger.checked+'　·　年度基准 '+ledger.base+'-12-31';
 $('activityLead').textContent=recent?'股票与期权交易':'2025 年末持仓与后续交易';
 $('activityDates').textContent='最新可识别交易 '+(ledger.events[0]?.day||'—')+' · 最新相关披露 '+(ledger.events.map(r=>r.filed).sort().at(-1)||'—');
 $('activityAlt').textContent=recent?'查看持仓推算 ›':'查看近期买卖 ›';
 $('activityAlt').onclick=()=>{location.hash=recent?'positions':'trades'};
 $('activityNote').textContent=(recent?(stockArchive.failed?'历史文件未加载。':'交易最早可查到 '+(ledger.events.at(-1)?.day||'—')+'。')+' 以现任议员为范围，按申报方向计笔数，期权买卖不代表买卖正股。早期数据覆盖有限。':'持仓按最近交易方向推断，未计市价变化。普通卖出不直接判为清仓。年末期权仅含可核对的部分合约。')+
  ' '+ledger.missing.filter(a=>(recent||!a.report.historical)&&a.report.paper).length+' 份交易扫描件、'+ledger.missing.filter(a=>(recent||!a.report.historical)&&!a.report.paper).length+' 份待提取报告未纳入。'+(ledger.issues.length?'本轮读取不完整：'+ledger.issues.join('、'):'');
 $('tradeSources').innerHTML='数据来源　'+link(stockPortal({}),'众议院 PTR')+'　'+link(stockPortal({role:'参议员'}),'参议院 eFD')+'　·　仅供非商业公开研究。';
 for(const key of ['tradeTime','tradeClock'])$(key).hidden=!recent;
 const entries=recent?{'':'全部方向',buy:'买入',sales:'全部卖出方向',partial:'部分卖出',full:'明确售清',sell:'一般卖出',exchange:'交换'}:{'':'全部状态',active:'推定持有',change:'有交易变动',...states};
 $('tradeAction').replaceChildren();for(const [k,label] of Object.entries(entries))option('tradeAction',k,label);
 $('tradeOwner').replaceChildren();option('tradeOwner','','全部持有人');for(const [k,label] of Object.entries(stockOwner))option('tradeOwner',k,label);
 if(recent){
  const menu=$('tradeTime');menu.querySelectorAll('[data-year]').forEach(n=>n.remove());
  const years=new Set(ledger.events.flatMap(r=>[r.day.slice(0,4),r.filed.slice(0,4)]));
  for(const y of [...years].sort().reverse()){option('tradeTime',y,y+' 年');menu.lastElementChild.dataset.year=y}
 }
 $('txCoverage').hidden=!recent;
 setupSeries(recent);
 const fields=['tradeQ','tradeKind','tradeAction','tradeChamber','tradeOwner','tradeTime','tradeClock'];
 for(const k of fields)$(k).oninput=paintActivity;
 $('tradeReset').onclick=()=>{$('lagDays').value='5';$('lagWindow').value='cum';$('lagMode').value='count';$('amountFilter').value='0';$('flowUnit').value='count';$('tradeSymbol').value='';for(const k of fields)$(k).value='';$('tradeTime').value='30';$('tradeClock').value='filed';paintActivity()};
 $('tradeReset').onclick();
 for(const [k,v] of keep)$(k).value=v;
 const params=new URLSearchParams(location.search);
 const initial=params.get('ticker')||params.get('member');
 if(recent&&params.has('ticker')&&[...$('tradeSymbol').options].some(o=>o.value===initial)&&!keep.length){$('tradeSymbol').value=initial;$('tradeTime').value='0';$('tradeClock').value='day'}
 else if(initial&&!keep.length){$('tradeQ').value=initial;$('tradeTime').value='0'}
 if(!keep.length&&params.get('asset')==='option'){$('tradeKind').value='option';$('tradeTime').value='0'}
 paintActivity();
}
