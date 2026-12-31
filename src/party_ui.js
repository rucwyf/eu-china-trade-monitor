function pfView(db){
 const el=$('partyforecast');
 el.innerHTML='<section class="panel"><div class="tool" id="pfForm">'+
 '<select id="pfSpan" aria-label="压力窗口"><option value="3">滚动 3 个月</option><option value="1">当月压力</option><option value="6">滚动 6 个月</option></select>'+
 '<select id="pfMode" aria-label="联名处理"><option>党派参与及共识占比</option><option>单党与联名分开计</option></select>'+
 '<select id="pfChange" aria-label="信号形式"><option>压力水平</option><option>环比变化</option></select>'+
 '<select id="pfTarget" aria-label="预测目标"><option>月均政策强度</option><option>至少一次的概率</option></select>'+
 '<select id="pfRelief" aria-label="延期计入"><option>放松含延期</option><option>放松不含延期</option></select>'+
 '<select id="pfBase" aria-label="基准"><option>对比行政历史模型</option><option>对比历史均值</option></select>'+
 '<button id="pfReset">恢复默认</button><button type="button" data-view="alignment">总统党派与两院</button></div><p id="pfSample"></p>'+
 '<div class="pfPair" id="pfGrid"></div><p id="pfLegend"></p><div id="pfFinding" class="plNote"></div></section>'+
 '<section class="panel" id="pfDetail"></section><section class="panel" id="pfMore"></section>';
 const form=$('pfForm'),horizons=[1,3,6,12],sides=['收紧','放松'],cache=new Map();
 let selected;
 const gain=v=>v==null?'—':(v>0?'+':'')+v.toFixed(1)+'%';
 const sign=v=>v==null?'—':(v>0?'+':'')+v.toFixed(3);
 function draw(){
  const on=id=>!!$(id).selectedIndex;
  const span=+$('pfSpan').value,solo=on('pfMode'),delta=on('pfChange'),binary=on('pfTarget'),flat=on('pfBase'),noDelay=on('pfRelief');
  const opts={span,solo,delta,binary,flat},names=solo?['民主党单独','共和党单独','两党联合强度']:['民主党参与','共和党参与','两党共识占比'];
  const key=span+'-'+noDelay;
  if(!cache.has(key))cache.set(key,pfInputs(db,span,noDelay));
  const data=cache.get(key),{out,detail}=pfStudy(data,opts);
  const score=binary?'Brier 分数':'均方误差',metric=binary?'发生概率':'月均强度';
  const best=rs=>rs.filter(x=>x.gain!=null).sort((a,b)=>b.gain-a.gain)[0];
  const leader=best(out);
  if(selected==null)selected=leader?out.indexOf(leader):0;
  const [d,r,j]=data.counts;
  $('pfSample').textContent='2018 年起至 '+data.rows.at(-1).month+' 完整月　·　监督记录 '+data.n+' 条　·　民主党单独 '+d+'　共和党单独 '+r+'　两党联合 '+j+'　排除归属不明或其他 '+(data.n-d-r-j);
  $('pfGrid').innerHTML=sides.map((name,side)=>{
   const rs=out.filter(x=>x.side===side),bestRow=best(rs);
   const top=bestRow?.gain>0?names[bestRow.j]+' · '+bestRow.h+' 个月 '+gain(bestRow.gain):'暂无正改善';
   return '<div><h3>行政'+name+'<small>'+top+'</small></h3><div class="pfMatrix"><span>预测期限</span>'+
    horizons.map(h=>'<span>'+h+' 个月</span>').join('')+names.map((label,j)=>'<b class="pfName'+j+'">'+label+'</b>'+
    horizons.map(h=>{
     const x=rs.find(x=>x.h===h&&x.j===j),v=x.gain;
     const a=v==null?'#f0f3f6':v===0?'#f7f9fa':'rgba('+(v>0?'15,144,119':'202,101,56')+','+Math.min(.35,.065+Math.abs(v)*.009)+')';
     return '<button type="button" aria-label="'+name+' '+label+' '+h+' 个月 '+gain(v)+'" data-pf="'+out.indexOf(x)+'" style="background:'+a+';color:'+(v>0?'#034f46':v<0?'#853912':'#52687b')+'">'+gain(v)+(x.adj<.05?' *':'')+'</button>';
    }).join('')).join('')+'</div><div class="pfFoot"><span>样本外月数</span>'+horizons.map(h=>'<span>'+rs.find(x=>x.h===h).n+'</span>').join('')+'</div></div>';
  }).join('');
  $('pfLegend').innerHTML='<b style="color:#087662">绿色代表改善</b>，<b style="color:#9c4522">橙色代表变差</b>。数值为相对基准的'+score+'降幅，越高越好。星号表示 24 项 Holm 校正后 p &lt; 0.05。横线表示结果没有变化或样本不足。点击任意格查看明细。';
  const wins=out.filter(r=>r.gain>0&&r.adj<.05);
  $('pfFinding').textContent=sides.map((title,s)=>{
   const rows=horizons.map(h=>best(out.filter(x=>x.side===s&&x.h===h))).filter(x=>x&&x.gain>0);
   return title+'方面，'+(rows.length?names.map((n,j)=>[n,rows.filter(x=>x.j===j).map(x=>x.h)]).filter(x=>x[1].length).map(([n,hs])=>n+'在 '+hs.join('、')+' 个月表现最好').join('，'):'未见正改善')+'。';
  }).join('')+(wins.length?'校正后有 '+wins.length+' 项正改善显著。':'校正后没有显著改善。');
  const statCols=['方向','期限（月）','因子','样本外月数','有事件月窗','有效预测','基准'+score,'加入因子后','改善率','原始 p','Holm p','每 10 点平均系数','胜出起点数','首月','末月'];
  const statRows=out.map(x=>[sides[x.side],x.h,names[x.j],x.n,x.hits,x.used,plNum(x.mse,5),plNum(x.model,5),gain(x.gain),plP(x.p),plP(x.adj),sign(x.beta),x.wins,x.from,x.to]);
  const cols=['观察月','结果截至','训练月数','本期同向分','因子值','实际'+metric,'基准预测','加入因子后','误差平方降幅','每 10 点系数'];
  const row=(r,j)=>[r.month,r.end,r.n,flat?'—':r.a,plNum(r.x[j],1),plNum(r.y,4),plNum(r.base,4),plNum(r.values[j],4),sign((r.base-r.y)**2-(r.values[j]-r.y)**2),r.beta[j]==null?'—':sign(r.beta[j]*10)];
  plExport([['当前口径',...[...form.querySelectorAll('select')].map(e=>e.selectedOptions[0].textContent)],statCols,...statRows,[],['方向','期限（月）','因子',...cols],...detail.flatMap(r=>names.map((name,j)=>[sides[r.side],r.h,name,...row(r,j)]))],'国会压力分党预测');
  function focus(i){
   selected=i;
   el.querySelectorAll('[data-pf]').forEach(e=>e.setAttribute('aria-pressed',String(+e.dataset.pf===i)));
   const x=out[i],j=x.j,rs=detail.filter(r=>r.h===x.h&&r.side===x.side);
   const text=x.gain==null?'窗口结果没有变化或可用样本不足，无法比较预测能力。':(x.gain>0?'误差下降':'误差未下降')+'，'+(x.adj==null?'样本不足以计算显著性。':x.adj<.05?'经多重检验校正后仍显著。':'经多重检验校正后未达 5% 显著水平。');
   let sum=0;
   const values=rs.map(r=>sum+=(r.base-r.y)**2-(r.values[j]-r.y)**2);
   const max=Math.max(1e-9,...values.map(Math.abs)),px=i=>32+i*834/(values.length-1||1),py=v=>77-v*54/max;
   const points=values.map((v,i)=>px(i)+','+py(v)).join(' ');
   const plot='<svg viewBox="0 0 900 162" role="img" aria-label="相对基准累计减少的平方误差"><path d="M32 77H866" stroke="#8ea4b0" stroke-dasharray="4 4"/><text x="9" y="81">0</text><polyline points="'+points+'" fill="none" stroke="#276a99" stroke-width="2.7"/>'+
   values.map((v,i)=>'<circle r="3.2" cx="'+px(i)+'" cy="'+py(v)+'" fill="'+(v<0?'#ae4b25':'#087662')+'"><title>'+rs[i].month+'　'+sign(v)+'</title></circle>'+(!i||i===values.length-1||i%8===0&&i<values.length-4?'<text x="'+px(i)+'" y="155" text-anchor="middle">'+rs[i].month+'</text>':'')).join('')+'</svg>';
   $('pfDetail').innerHTML='<h3>'+names[j]+' · 未来 '+x.h+' 个月行政'+sides[x.side]+metric+'</h3>'+
    nums([['样本外改善',gain(x.gain)],['基准'+score,plNum(x.mse,4)],['加入因子后',plNum(x.model,4)],['双侧 p',plP(x.p)],['Holm 校正 p',plP(x.adj)]])+
    '<p>'+text+' 观察月 '+x.from+' 至 '+x.to+'，有事件的窗口 '+x.hits+' / '+x.n+'。其中 '+x.used+' 个月可用该因子。'+
    (x.beta==null||x.gain==null?'':'滚动模型平均每增加 10 点，'+sides[x.side]+metric+'变化 '+(binary?sign(100*x.beta)+' 个百分点':sign(x.beta)+' 分')+'，系数只反映模型关联。')+'</p>'+
    (x.gain==null?'':'<div class="pfPlot"><b>累计减少的平方误差</b><small>上升表示这一期优于基准</small>'+plot+'</div>'+
     '<p>每隔 '+x.h+' 个月取一次预测，'+x.h+' 个起始位置中有 '+x.wins+' 个优于基准。每组只有 '+Math.floor(x.n/x.h)+(x.n%x.h?'–'+Math.ceil(x.n/x.h):'')+' 个互不重叠的窗口，不同起点的结果仍有关联。</p>')+
    '<details><summary>查看 '+rs.length+' 个观察月的预测与结果</summary>'+plTable(cols,rs.slice().reverse().map(r=>row(r,j)))+'</details>';
  }
  $('pfGrid').onclick=e=>{const cell=e.target.closest('[data-pf]');if(cell)focus(+cell.dataset.pf)};
  $('pfMore').innerHTML='<details><summary>全部 24 组结果与显著性</summary>'+plTable(statCols,statRows)+'</details>'+
   '<details open><summary>数据、基准与解读</summary><p>只用听证、调查函、报告、立法监督和传票构建国会因子，权重依次为 1、1、2、2、3。联名计入两党参与，原共识为联名权重占可辨党派权重的比例。切换分开计时，两党各自剔除联名，第三项改为联合行动强度。压力分为 100 × 权重 ÷（权重 + 2 × 窗口月数）。环比为与上月的点差。</p>'+
   '<p>收紧和放松按各自的生效原始分计算，放松取绝对值。同一窗口可以同时发生两者。强度目标为未来 1、3、6、12 个月的月均分，概率目标为窗口内是否至少发生一次。均排除当月及未完月。无可辨事件时共识占比留空，预测沿用基准。早期党派信息不齐，2023 年新增特别委员会来源。</p>'+
   '<p>从 2023 年 1 月开始逐月扩展训练，只用结果窗口已结束的月份。基准按当期同方向行政分和截距做线性回归，也可只用历史均值。分别加入一个国会因子，缺失时其对基准的增量为零。强度预测最低为零，概率截在 0 至 1。回测按公报发布时间限制行政记录可见性，历史档案仍可能事后修订。</p>'+
   '<p>改善率 = 1 − 模型均方误差 ÷ 基准均方误差。双侧检验使用逐月平方误差差值和 Bartlett HAC 标准误，滞后取期限、压力窗口和 6 个月三者最大值。Holm 校正覆盖当前设置的 24 项，不覆盖反复切换设置。长期窗口重叠，显著性仅供探索。排名比较各自相对基准的表现，不检验两个因子之间的差距。</p></details>'+
   '<div class="tool"><button data-view="pressure">核对国会监督记录</button><button data-view="signals">查看管制事件与权重</button></div>';
  focus(selected);
 }
 form.onchange=draw;
 $('pfReset').onclick=()=>{form.querySelectorAll('select').forEach(e=>e.selectedIndex=0);selected=null;draw()};
 draw();
}
