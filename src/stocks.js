// An annual asset record is a date-specific disclosure, never a calculated live balance.
const isCongress=x=>['参议员','众议员','非投票代表'].includes(x.role);
const stockOwner={S:'本人',P:'配偶',J:'共同持有',C:'受抚养子女',U:'未注明'};
const cnStock={'GOOG?':'谷歌（类别未注明）',NVDA:'英伟达',AAPL:'苹果',MSFT:'微软',AMZN:'亚马逊',GOOG:'谷歌 C',GOOGL:'谷歌 A',META:'脸书',TSLA:'特斯拉',AMD:'超威半导体',AVGO:'博通',INTC:'英特尔',QCOM:'高通',JPM:'摩根大通',GS:'高盛',MS:'摩根士丹利',BAC:'美国银行',V:'维萨',MA:'万事达',NFLX:'奈飞',DIS:'迪士尼',WMT:'沃尔玛',LLY:'礼来',PFE:'辉瑞',XOM:'埃克森美孚',KO:'可口可乐',PG:'宝洁',JNJ:'强生',ORCL:'甲骨文',COST:'好市多',CSCO:'思科',BABA:'阿里巴巴',TSM:'台积电',PLTR:'帕兰提尔',CRM:'赛富时','BRK.B':'伯克希尔 B',BA:'波音',LMT:'洛克希德马丁',MU:'美光',NKE:'耐克',HD:'家得宝',T:'美国电话电报',IBM:'国际商业机器',CAT:'卡特彼勒',CVX:'雪佛龙',ABBV:'艾伯维',UNH:'联合健康',MCD:'麦当劳',SBUX:'星巴克',WFC:'富国银行',ADBE:'奥多比',UBER:'优步'};
const stockPortal=x=>x.role==='参议员'?'https://efdsearch.senate.gov/search/':'https://disclosures-clerk.house.gov/FinancialDisclosure';
const tickerName=k=>k==='GOOG?'?'Alphabet（未分股类）':k;
const stockName=a=>[a.ticker,cnStock[a.ticker],a.name].filter(Boolean).join(' · ');
const stockParty=x=>x.role==='参议员'?'参议院':'众议院';
const stockNote='仅反映申报年末的股票。金额为申报的美元区间，不代表当前余额。按原件区分本人、配偶、共同持有、子女及未注明，同一议员多笔记录按人去重。';
let stockReady,stockView='stock',stockYear,stockData,stockDirect=false;
let historicReady,stockArchive={years:{},reports:{}};
function readArchive(){
 if(!historicReady)historicReady=new Promise(resolve=>{
  const el=document.createElement('script');el.src='stockhistory.js';
  el.onload=()=>{if(window.STOCKHISTORY)stockArchive=window.STOCKHISTORY;resolve()};
  el.onerror=()=>{stockArchive.failed=true;resolve()};document.head.append(el)
 });
 return historicReady;
}
function historicalMember(x,r){
 if(!r?.seat)return x;
 return {...x,code:r.seat,role:r.seat.length===2?'参议员':'众议员'};
}
function readStocks(){
 if(!stockReady)stockReady=new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src='holdings.js';
  el.onload=()=>{if(window.FILINGS){stockData=window.FILINGS;stockYear=Object.keys(stockData.years).sort().at(-1);resolve()}
   else{stockReady=null;reject()}};
  el.onerror=()=>{stockReady=null;reject()};document.head.append(el);
 });
 return Promise.all([stockReady,readArchive()]);
}
function stockIndex(year){
 const items=stockData.years[year]||stockArchive.years[year]||{},members=all.filter(isCongress).map(x=>historicalMember(x,items[x.id])),rows=[];
 for(const x of members){
  const report=items[x.id];
  if(!report)continue;
  for(const [ticker,name,owner,amount,page] of report.rows){
   rows.push({ticker,name,owner,amount,page,x,report});
  }
 }
 return {year,members,items,rows};
}
function stockGroup(list,key){
 const map=new Map();
 for(const a of list){const k=key(a);if(!map.has(k))map.set(k,[]);map.get(k).push(a)}
 return [...map.values()];
}
const distinct=(rows,f)=>new Set(rows.map(f)).size;
const assetSource=a=>link(a.report.url+(a.page?'#page='+a.page:''),a.page?'原件第 '+a.page+' 页':'申报原件');
function stockCard(title,summary,groups,header,body,action){
 modal(title,'<div class="uDetail stockCard">'+summary+
  (groups.length?'<input type="search" placeholder="'+esc(header)+'" aria-label="'+esc(header)+'"><div class="stockMatches"></div>':'')+
  '<p class="stockNote">'+stockNote+'</p></div>');
 const root=$('detail').querySelector('.stockCard'),box=root.querySelector('.stockMatches'),q=root.querySelector('input');
 if(box){
  let start=0;
  function paint(){
   const f=groups.filter(g=>g.search.includes(normal(q.value)));
   box.innerHTML='<div class="stockCount">匹配 '+fmt(f.length)+' 项</div>'+f.slice(start,start+10).map((g,i)=>'<article><button class="stockJump" data-jump-stock="'+(start+i)+'">'+g.label+' <span>›</span></button>'+body(g)+'</article>').join('')+pager(start,f.length,10);
   for(const btn of box.querySelectorAll('[data-jump-stock]'))btn.onclick=()=>action(f[+btn.dataset.jumpStock]);
  bindPageJump(box,n=>{start=(n-1)*10;paint();q.scrollIntoView({block:'center'})});
   for(const btn of box.querySelectorAll('[data-step]'))btn.onclick=()=>{start+=+btn.dataset.step*10;paint();q.scrollIntoView({block:'center'})};
  }
  q.oninput=()=>{start=0;paint()};paint();
 }
 return root;
}
const positionList=g=>g.list.map(a=>'<div class="stockRow"><small>'+esc(stockOwner[a.owner]||a.owner)+'</small><b>'+esc(a.amount)+'</b>'+assetSource(a)+'</div>').join('');
function memberStocks(x,idx){
 const report=idx.items[x.id],positions=idx.rows.filter(a=>a.x.id===x.id);
 const groups=stockGroup(positions,a=>a.ticker).map(list=>({list,search:normal(list.map(stockName).join(' ')),label:'<strong>'+esc(tickerName(list[0].ticker))+'</strong> '+esc(cnStock[list[0].ticker]||list[0].name)})).sort((a,b)=>a.list[0].ticker.localeCompare(b.list[0].ticker));
 const content='<h2>'+esc(heading(x))+'</h2><p>'+esc(x.name+' · '+district(x)+' · '+party(x))+'</p><button class="toBio">查看人物履历 ›</button>'+
  '<div class="stockStrip"><b>'+idx.year+' 年末 · '+(groups.length?groups.length+' 只股票':'暂无可列股票')+'</b><p>'+
  (report?esc(report.filed)+(report.amend?' 修订':' 申报')+'　'+link(report.url,'原始报告'):link(stockPortal(x),'到官方系统核对'))+'</p>'+
  (report?.note?'<small>'+esc(report.note)+'</small>':'')+
  (!groups.length?'<p>'+(report?'该报告未提取到符合条件的股票。':'当前数据没有匹配到本年度报告。')+'不能据此认定没有持股。</p>':'')+'</div>';
 const root=stockCard(heading(x)+' · 股票持仓',content,groups,'查找持仓中的股票',positionList,g=>ownersOf(g.list[0].ticker,idx));
 root.querySelector('.toBio').onclick=()=>profile(all.find(m=>m.id===x.id)||x);
 addActivityLinks(root,x);
}
async function openPortfolio(x){
 try{await readStocks()}catch{modal('年度股票持仓','数据暂未加载。'+link(stockPortal(x),'前往官方披露系统'));return}
 memberStocks(x,stockIndex(stockYear));
}
function ownersOf(ticker,idx,subset=null){
 const rows=(subset||idx.rows).filter(a=>a.ticker===ticker);
 const groups=stockGroup(rows,a=>a.x.id).map(list=>{
  const x=list[0].x;
  return {list,x,search:normal([heading(x),x.name,x.alias,x.area,x.code,party(x)].join(' ')),label:'<strong>'+esc(heading(x))+'</strong> '+esc(x.name)};
 }).sort((a,b)=>a.x.name.localeCompare(b.x.name));
 const content='<h2>'+esc(cnStock[ticker]||ticker)+'</h2><p>'+esc(rows[0].name)+'</p><div class="stockStrip"><b>'+idx.year+' 年末 · '+groups.length+' 名议员披露</b><p>众议院 '+groups.filter(g=>stockParty(g.x)==='众议院').length+' 人　参议院 '+groups.filter(g=>stockParty(g.x)==='参议院').length+' 人</p>'+(subset?'<small>沿用列表中的院别、党派及持有人筛选。</small>':'')+'</div>';
 const root=stockCard(tickerName(ticker)+' · 申报议员',content,groups,'在持有人中查找议员',g=>'<small>'+esc([g.x.role,g.x.area,party(g.x),g.list[0].report.filed+' 申报'].join(' · '))+'</small>'+positionList(g),g=>memberStocks(g.x,idx));
 addActivityLinks(root,null,ticker);
}
function stocksHelp(){
 modal('议员持仓 · 统计口径','<div class="uDetail"><h3>如何解读</h3><p>'+stockNote+'</p><p>众议院读取 Schedule A，参议院读取 Part 3。采用匹配到的最新年度报告或修订本，只计有正值区间的股票。代码按申报原文保留，少量按公司名匹配的股票会注明，Alphabet 未区分类别的记录单列。众议院持有人栏为选填，留空归入“未注明”。基金、期权、债券、无法明确识别的条目不纳入。交易披露不能单独证明期末仍持有。</p><h3>覆盖与缺失</h3><p>使用当前名册，部分历史任职、纸质申报、修正申报及缺失字段可能未覆盖。申报或识别不完整的议员可能出现在“按议员查”，但未必能出现在反向持有人名单。详情可核对来源。</p><p>披露报告使用受限，请遵守官方规定，勿用于商业用途、个人信用评级或募资。</p></div>');
}
function stockList(){
 const idx=stockIndex(stockYear),byTicker=stockView==='stock',q=normal($('stockQ').value),house=$('stockHouse').value,p=$('stockParty').value,owner=$('stockOwner').value;
 const match=x=>(!house||stockParty(x)===house)&&(!p||x.party===p);
 const eligible=idx.rows.filter(a=>match(a.x)&&(!owner||a.owner===owner));
 const matchedTickers=new Set(eligible.filter(a=>!q||normal(stockName(a)).includes(q)).map(a=>a.ticker));
 const filtered=eligible.filter(a=>!q||(byTicker?matchedTickers.has(a.ticker):normal([a.x.zh,a.x.name,a.x.alias,a.x.code,a.x.area].join(' ')).includes(q)));
 for(const b of $('stockFilters').querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===stockView));
 $('stockQ').placeholder=byTicker?'股票代码或公司名，如 NVDA、英伟达':'中英文姓名、州或选区';
 $('stockSummary').textContent='当前匹配 '+distinct(filtered,a=>a.ticker)+' 只股票 · '+distinct(filtered,a=>a.x.id)+' 名申报议员。'+(byTicker?'点股票查持有人，点姓名可查看完整持仓。':'可查全部在任议员。未匹配不表示零持仓。');
 if(byTicker){
  const groups=stockGroup(filtered,a=>a.ticker).map(list=>({list,a:list[0],n:distinct(list,a=>a.x.id)})).sort((a,b)=>b.n-a.n||a.a.ticker.localeCompare(b.a.ticker));
  const max=groups[0]?.n||1;
  table('stockTable',['股票代码','公司','披露议员数','众议院','参议院','申报议员示例'],groups,({a,list,n})=>[
   '<strong>'+esc(tickerName(a.ticker))+'</strong>',esc(cnStock[a.ticker]||a.name)+(cnStock[a.ticker]?'<small>'+esc(a.name)+'</small>':''),
   '<b>'+n+' 人</b><div class="stockMeter"><i style="width:'+n/max*100+'%"></i></div>',
   ...['众议院','参议院'].map(k=>distinct(list.filter(r=>stockParty(r.x)===k),r=>r.x.id)+' 人'),
   esc([...new Set(list.map(r=>heading(r.x)))].slice(0,2).join('、'))+(n>2?' 等':'')
  ],g=>ownersOf(g.a.ticker,idx,(owner||p||house)?eligible:null));
 }else{
  const map=new Map(stockGroup(eligible,a=>a.x.id).map(list=>[list[0].x.id,list]));
  const groups=idx.members.filter(x=>match(x)&&(!owner||map.has(x.id))&&normal([x.zh,x.name,x.alias,x.code,x.area].join(' ')).includes(q)).map(x=>{
   const list=map.get(x.id)||[];return {x,list,n:distinct(list,r=>r.ticker),report:idx.items[x.id]};
  }).sort((a,b)=>b.n-a.n||Number(!!b.report)-Number(!!a.report)||a.x.name.localeCompare(b.x.name));
  table('stockTable',['议员姓名','院别 / 选区','党派','披露股票数','股票代码示例','申报日期'],groups,({x,list,n,report})=>[
   '<strong>'+esc(heading(x))+'</strong><small>'+esc(x.name)+'</small>',esc(x.role)+'<small>'+esc(district(x))+'</small>',mark(x),n?n+' 只':report?.paper?'扫描件':report?.pending?'待提取':report?'未提取到':'未匹配报告',esc([...new Set(list.map(a=>tickerName(a.ticker)))].slice(0,4).join(' · '))||'—',esc(report?.filed||'—')
  ],g=>memberStocks(g.x,idx));
 }
}
function historyCounts(id,rows,unit,select){
 const box=$(id).querySelector('div');
 box.innerHTML='<p>按'+unit+'汇总全部可识别记录，不随下方筛选变化。点击年份切换。早年样本少，空白或零笔不能推断议员没有持股或交易。</p><div class="historyGrid"><b>年份</b><b>众议院</b><b>参议院</b><b>合计</b>'+
 Object.keys(rows).sort().reverse().map(y=>{
  const [h,s]=rows[y];
  return '<button type="button" data-y="'+esc(y)+'">'+esc(y)+'</button><span>'+fmt(h)+'</span><span>'+fmt(s)+'</span><strong>'+fmt(h+s)+'</strong>';
 }).join('')+'</div>';
 for(const b of box.querySelectorAll('[data-y]'))b.onclick=()=>{select(b.dataset.y);$(id).open=false};
}
function stockOverview(){
 const idx=stockIndex(stockYear);
 $('stockScope').textContent=stockYear+' 年 12 月 31 日 · 美元';
 $('stockMetrics').innerHTML=[['匹配年报',idx.members.filter(x=>idx.items[x.id]).length],['披露股票的议员',distinct(idx.rows,a=>a.x.id)],['不同股票',distinct(idx.rows,a=>a.ticker)],['持仓记录',idx.rows.length]].map(([label,n])=>'<span>'+label+'<b>'+fmt(n)+'</b></span>').join('');
 $('stockNotice').textContent=stockNote+(stockArchive.failed?' 历史文件读取失败，请刷新。':' 历史回溯以现任议员为范围，党派按当前名册。早年部分报告未标代码或无法识别，年份之间覆盖不同。')+' '+idx.members.filter(x=>idx.items[x.id]?.paper).length+' 份扫描件仅链接原件，'+idx.members.filter(x=>idx.items[x.id]?.pending).length+' 份待提取。未匹配报告或未提取的条目不计入反查。'+(stockData.issues?.length?' 本次未完整更新：'+stockData.issues.join('、'):'');
 $('stockSources').innerHTML='官方披露　'+link(stockPortal({}),'众议院')+'　'+link(stockPortal({role:'参议员'}),'参议院')+'　·　公开研究查阅，使用前请核对官方用途限制。';
 stocksRefresh();
}
function stocksRefresh(){
 for(const id of ['stockQ','stockHouse','stockParty','stockOwner'])$(id).value='';
 stockList();
}
async function showStocks(){
 document.querySelector('h1').textContent='美国国会议员持仓';document.title='美国国会议员持仓 · 贸易防御观察';
 $('export').hidden=true;$('help').onclick=stocksHelp;$('asof').textContent='正在核对年度股票披露…';
 try{await Promise.all([load(),readStocks()])}catch{if(!$('holdings').hidden)$('asof').textContent='持仓数据加载失败，请刷新重试。';return}
 if($('holdings').hidden)return;
 $('asof').textContent='数据检查（北京） '+stockData.checked+'　·　当前名册匹配 · 年末快照';
 $('stockYear').replaceChildren();for(const year of Object.keys({...stockArchive.years,...stockData.years}).sort().reverse())option('stockYear',year,year+' 年报');
 $('stockYear').value=stockYear;
 $('stockOwner').replaceChildren();option('stockOwner','','全部持有人');for(const [k,label] of Object.entries(stockOwner))option('stockOwner',k,label);
 $('stockYear').onchange=()=>{stockYear=$('stockYear').value;stockOverview()};
 const coverage={};
 for(const opt of $('stockYear').options){
  const counts=coverage[opt.value]=[0,0];
  for(const r of stockIndex(opt.value).rows)counts[+(r.x.role==='参议员')]++;
 }
 historyCounts('annualCoverage',coverage,'年末持仓条目',y=>{$('stockYear').value=y;$('stockYear').onchange()});
 for(const id of ['stockQ','stockOwner','stockParty','stockHouse'])$(id).oninput=stockList;
 for(const b of $('stockFilters').querySelectorAll('[data-view]'))b.onclick=()=>{stockView=b.dataset.view;$('stockQ').value='';stockList()};
 $('stockReset').onclick=stocksRefresh;stockOverview();
 if(!stockDirect){
  stockDirect=true;
  const params=new URLSearchParams(location.search);
  const q=params.get('ticker')||params.get('member');
  if(q){stockView=params.has('ticker')?'stock':'member';$('stockQ').value=q;stockList()}
 }
}
