function agView(db){
 const el=$('alignment'),names=['两院合计','参议院','众议院'],dirs=['收紧','放松'],chambers=['','参院','众院'];
 const cache=new Map(),terms=db.policy.presidencies;
 const perc=x=>x==null?'—':(x>0?'+':'')+x.toFixed(1)+'%';
 const coeff=x=>x==null?'—':(x>0?'+':'')+x.toFixed(3);
 const cell=(v,k='')=>'<span class="agVal '+(v==null?'':v>0?'agGood':v<0?'agBad':'')+'">'+perc(v)+k+'</span>';
 const missing='—';
 const pval=x=>x==null?missing:plP(x);
 const ci=x=>x.lo==null?missing:plNum(x.lo,3)+' 至 '+plNum(x.hi,3);
 const mini=(headers,rows)=>'<div class="plScroll"><table class="plTable agMini"><thead><tr>'+headers.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(t=>'<tr>'+t.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 el.innerHTML='<section class="panel"><div id="agOptions" class="tool">'+
 '<select id="agSide" aria-label="结果方向"><option>行政收紧</option><option>行政放松</option></select>'+
 '<select id="agH" aria-label="预测期限">'+[1,3,6,12].map(h=>'<option value="'+h+'" '+(h===6?'selected':'')+'>未来 '+h+' 个月</option>').join('')+'</select>'+
 '<select id="agSpan" aria-label="压力窗口"><option value="3">滚动 3 个月</option><option value="1">当月压力</option><option value="6">滚动 6 个月</option></select>'+
 '<select id="agSolo" aria-label="联名归属"><option>含两党联合</option><option>仅单党行动</option></select>'+
 '<select id="agDelay" aria-label="延期处理"><option>放松含延期</option><option>放松不含延期</option></select>'+
 '<button id="agReset">恢复默认</button></div><p>执政党按监督行动发生时的总统所属党派确定，在野党指另一党。两院多数席位不参与划分。两党联合行动默认同时计入两党。</p>'+
 '<div id="agCondition"></div></section>'+
 '<section class="panel"><h3>按党派和执政身份分别预测</h3><div id="agCut" class="tool">'+
 '<select id="agPres" aria-label="总统所属党"><option value="">全部总统</option><option value="D">民主党总统</option><option value="R">共和党总统</option></select>'+
 '<select id="agClean" aria-label="任期切换"><option>剔除跨任期窗口</option><option>保留跨任期窗口</option></select>'+
 '<select id="agSame" aria-label="对齐样本"><option>各院可用月份</option><option>对齐共同观察月</option></select></div><div id="agScore"></div></section>'+
 '<section class="panel"><h3>历史上，共和党压力的作用是否随总统党派变化？</h3><div id="agEffect"></div></section>'+
 '<section class="panel" id="agMethods"></section>';
 let pack;
 function compute(){
  const span=+$('agSpan').value,solo=!!$('agSolo').selectedIndex,noDelay=!!$('agDelay').selectedIndex;
  const opts={span,solo,noDelay},key=JSON.stringify(opts);
  if(!cache.has(key)){
   const groups=chambers.map(chamber=>{
    const input=agInputs(db,span,solo,noDelay,chamber);
    return {input,tests:agForecast(input,opts)};
   });
   const clean=agRun(groups,{...opts,clean:true});
   cache.set(key,{opts,groups,clean});
  }
  pack=cache.get(key);
  draw();
 }
 function draw(){
  const {opts,groups,clean}=pack;
  const h=+$('agH').value,side=$('agSide').selectedIndex,party=$('agPres').value;
  const filter={...opts,party,common:!!$('agSame').selectedIndex,clean:!$('agClean').selectedIndex};
  const study=agRun(groups,filter);
  const same=x=>x.side===side&&x.h===h;
  const rows=study.results.filter(same),effect=clean.effects.filter(same);
  const selected=clean.results.filter(same);
  const labels=['共和党','民主党','执政党','在野党'];
  const heading='未来 '+h+' 个月 · 行政'+dirs[side];
  const history=groups[0].input.rows;
  $('agCondition').innerHTML='<h3>按总统党派调整共和党压力的权重，能否更准确地预测'+dirs[side]+'？</h3>'+
   '<p>两种模型都控制总统所属党派和近期行政'+dirs[side]+'。下表衡量让共和党压力在两类总统下使用不同系数后，样本外均方误差降低了多少。每个期限只比较同一任期内的完整窗口。</p>'+
   mini(['预测范围',...[1,3,6,12].map(k=>k+' 个月')],chambers.map((c,k)=>[names[k],...clean.results.filter(x=>x.side===side&&x.chamber===c).map(x=>cell(x.inc.gain,(x.inc.adj<.05?' *':'')+'<small>'+x.inc.n+' 月</small>'))]))+
   '<div class="plNote"><b>'+heading+'</b>　'+selected.map((x,i)=>names[i]+' '+(x.inc.gain==null?'样本不足':perc(x.inc.gain)+'（校正 p '+pval(x.inc.adj)+'）')).join('　')+'</div>'+
   '<p>绿色表示误差下降，橙色表示上升。格内月数为预测起点数，窗口会重叠。星号表示组内 Holm 校正后 p &lt; 0.05。横线表示数据不足、无法识别或结果无变化。</p>'+
   '<h3>同一个共和党压力模型，在谁执政时表现更好？</h3>'+
   '<p>'+heading+'。用同一个滚动模型，将测试月份按总统党派拆分。这里的基准只用近期行政分，未按总统党派分别拟合。剔除换届窗口后，样本外只覆盖拜登和特朗普第二任。</p>'+
   mini(['预测期总统',...names],[['D','民主党'],['R','共和党']].map(([p,name])=>[name,...selected.map(x=>{
    const cut=agCompare(x.rs.filter(r=>r.party===p),h,side,opts.span);
    return cell(cut.models[0].gain,'<small>'+cut.n+' 月</small>');
   })]))+'<p>众院党派记录集中在 2023 年以后，民主党总统期间的可用测试月份较少。不同总统样本长度不同。</p>';
  const baseCols=['范围','期限（月）','方向','样本外月数','民主党总统月数','共和党总统月数','首月','末月'];
  const meta=r=>[names[chambers.indexOf(r.chamber)],r.h,dirs[r.side],r.n,...r.split,r.from||'',r.to||''];
  const gridRows=labels.map((s,j)=>[s,...rows.map((x,k)=>cell(x.models[j].gain,(x.models[j].adj<.05?' *':'')+(k===2&&j===1&&!opts.solo?' †':'')))]);
  const shortRows=study.results.filter(x=>x.side===side);
  const summary=x=>[...meta(x),...x.models.map(m=>perc(m.gain))];
  const pairCols=['范围','期限（月）','方向','身份模型','共和党领先（百分点）','双侧 p','Holm p'];
  const pairs=study.results.flatMap(x=>x.pairs.map(v=>[names[chambers.indexOf(x.chamber)],x.h,dirs[x.side],labels[v.j],coeff(v.d),pval(v.p),pval(v.adj)]));
  $('agScore').innerHTML='<p>上方三个筛选项只影响本区。'+heading+'，逐一将各项压力加入同方向行政历史模型。比较的是预测误差改善率，训练样本不随总统筛选改变。</p>'+
   mini(['国会压力',...names],[...gridRows,['观察月数',...rows.map(x=>x.n)],['民主党 / 共和党总统月数',...rows.map(x=>x.split.join(' / '))]])+
   '<p>† 众院民主党参与记录来自联名，未识别到民主党单独行动。执政党、在野党两列也受此影响。按总统分组后，同一党与其执政身份可对应相同事件，但各模型使用不同的跨届训练历史。</p>'+
   '<details><summary>四个预测期限 · '+dirs[side]+'</summary>'+plTable([...baseCols,...labels],shortRows.map(summary))+'</details>'+
   '<details><summary>直接比较共和党与执政党、在野党模型</summary><p>用同一组月份的预测损失作配对检验。正数表示共和党模型误差更低。</p>'+plTable(pairCols,pairs.filter(r=>r[2]===dirs[side]))+'</details>';
  const intHead=['范围','期限（月）','方向','民主党总统月数','共和党总统月数','民主党总统系数','共和党总统系数','系数差','95% 区间','双侧 p','Holm p'];
  const intRow=r=>[names[chambers.indexOf(r.chamber)],r.h,dirs[r.side],...r.ns,coeff(r.dem),coeff(r.rep),coeff(r.delta),ci(r),pval(r.p),pval(r.adj)];
  $('agEffect').innerHTML='<p>'+heading+'。共和党压力上升 10 点对应的后续月均'+dirs[side]+'原始分差。使用历史完整同任期窗口，包括特朗普第一任。系数差为共和党总统时期减去民主党总统时期。</p>'+
   plTable(['范围','民主党总统','共和党总统','系数差','95% 区间','校正 p'],effect.map(r=>[names[chambers.indexOf(r.chamber)],coeff(r.dem),coeff(r.rep),coeff(r.delta),ci(r),pval(r.adj)]))+
   '<p>控制各届政府的平均差异、2023 年起的来源变化、同方向行政强度和民主党压力。单党模式另控制联名强度。历史回归衡量关联，不能证明总统党派造成差异，也不保证模型能提前预测。</p>'+
   '<details><summary>全部期限及显著性</summary>'+plTable(intHead,clean.effects.map(intRow))+'</details>';
  const ic=['范围','期限（月）','方向','可比较月数','允许斜率变化后改善','双侧 p','校正 p'];
  const ir=clean.results.map(x=>[names[chambers.indexOf(x.chamber)],x.h,dirs[x.side],x.inc.n,perc(x.inc.gain),pval(x.inc.p),pval(x.inc.adj)]);
  const byPresident=clean.results.flatMap(r=>['D','R'].map(p=>{
   const split=agCompare(r.rs.filter(t=>t.party===p),r.h,r.side,opts.span);
   return [names[chambers.indexOf(r.chamber)],dirs[r.side],r.h,p,split.n,perc(split.models[0].gain),pval(split.models[0].p)];
  }));
  const coverage=terms.flatMap((t,i)=>groups.slice(1).map(({input})=>[t[2],t[1]==='R'?'共和党':'民主党',input.chamber,...input.counts[i]]));
  $('agMethods').innerHTML='<details open><summary>样本覆盖及局限</summary><p>截至 '+history.at(-1).month+'，按发布监督记录的机构归院，跨院联名也只按来源计一次。听证、调查函各 1 分，报告和法定监督各 2 分，传票 3 分。未辨明党派的记录不计入党派压力。表中是按来源去重的记录数。</p>'+
   plTable(['任期','总统党派','来源','民主党单独','共和党单独','两党联合'],coverage)+
   '<p>众院资料集中在 2023 年起的中国问题特别委员会，早期只有零星记录。众院单独测算从 2023 年第一个完整压力窗口开始。两院合计保留原有历史以便和分党压力预测对照。来源缺口和历届议程不同都可能改变结果。</p>'+link(db.policy.termSource,'美国国会就职典礼委员会 · 总统任期')+'</details>'+
   '<details><summary>模型与检验方法</summary><p>按监督事件日划分执政身份，就职日按新总统计。总统分组采用观察月末身份。剔除跨任期时，压力窗口首日至预测期末必须在同一届政府内。分党与身份比较的筛选只限制样本外评估，训练使用当时可见的全部已结束窗口。</p>'+
   '<p>2023 年 1 月起逐月扩展训练，预测下月起 1、3、6、12 个月的月均生效分，放松取绝对值。基准为截距和本期同方向行政分。训练至少 24 个月，众院为 12 个月。比较分组时设为对齐共同观察月，可统一起点。估计值下限为零。每项压力均按 100 × 权重 ÷（权重 + 2 × 滚动月数）转换。</p>'+
   '<p>首表使用同任期训练和测试窗口，两类总统各需至少 8 个训练月。共同斜率模型包含总统党派、行政分和共和党压力，另一模型额外加入共和党压力与总统党派的交互项。历史回归每类总统要求至少 12 个月，行政和其他党派控制项也允许按总统党派变化。</p>'+
   '<p>少于 6 个测试月不比较误差。双侧检验采用按自然月排列的 Bartlett HAC，滞后取 6 和预测期限中的较大值。少于 12 个月或两倍滞后不报 p 值。每种设置中，交互预测、历史交互、单项预测和配对比较分别按 24、24、96、48 项做 Holm 校正。长期窗口重叠，只有两次换届，不能排除时代和总统个人因素。</p></details>'+
   '<details><summary>总统党派交互模型全部结果</summary>'+plTable(ic,ir)+'</details>'+
   '<div class="tool"><button data-view="partyforecast">分党压力预测</button><button data-view="pressure">监督事件</button></div>';
  const detail=study.results.flatMap(x=>x.rs.map(r=>[names[chambers.indexOf(x.chamber)],dirs[r.side],r.h,r.month,terms[r.term][2],r.clean?'是':'否',...r.x,r.y,r.base,...r.values,...(r.extra||['',''])]));
  plExport([['压力窗口',opts.span,'联名',!opts.solo?'含联名':'仅单党','放松',opts.noDelay?'剔除延期':'含延期'],ic,...ir,[],['范围','方向','期限（月）','总统党派','同任期测试月数','共和党压力改善','未校正 p'],...byPresident,[],intHead,...clean.effects.map(intRow),[],
   ['以下为分组样本外检验',$('agPres').selectedOptions[0].textContent,$('agClean').selectedOptions[0].textContent,$('agSame').selectedOptions[0].textContent],
   [...baseCols,'因子','改善','原始 p','校正 p'],...study.results.flatMap(x=>x.models.map(m=>[...meta(x),labels[m.j],perc(m.gain),pval(m.p),pval(m.adj)])),[],pairCols,...pairs,[],
   ['范围','方向','期限（月）','观察月','总统','同任期',...labels,'实际','基准',...labels.map(s=>s+'预测'),'共同斜率预测','分总统斜率预测'],...detail],'国会压力与总统党派');
 }
 $('agOptions').onchange=compute;$('agCut').onchange=draw;
 $('agReset').onclick=()=>{el.querySelectorAll('select').forEach(s=>s.selectedIndex=0);$('agH').value='6';compute()};
 compute();
}
