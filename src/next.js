// Each path is conditional. A procedural vote does not decide final passage.
function forecast(r){
 const s=r[3],k=r[2];
 if(isOrg(r)){
  const plan={
   '长期计划':['等待主管机构重启','跟踪下一期议程或撤回通知，暂无可靠排期。'],
   '预备规则':['前期征询与研究','主管机构评估意见，可能发布拟议规则或终止。'],
   '拟议规则':['核对拟议稿与意见期','公布拟议规则、收集意见后，可能修订、发布最终规则或撤回。'],
   '最终规则制定':['核对最终文本','关注最终规则发布、生效日期与过渡安排，也可能推迟或撤回。']
  };
  return plan[s]||['核对监管议程','以主管机构公告为准。'];
 }
 if(kindsUS[k]){
  const v=rolls(r)[0],q=v?.q||'',out=v&&outcome(v);
  const amendment=/proposing an amendment to the constitution/i.test(r[1]);
  const finish=amendment?'两院各以三分之二多数通过后，交各州批准，不送总统。':'两院文本一致后送交总统，若有差异须协调并重新表决。';
  if(s==='口袋否决')return ['无法复议','因休会阻碍退回，原案不能通过推翻否决程序成法。'];
  if(s==='推翻否决未通过')return ['否决维持','复议未达到三分之二多数。'];
  if(['已成法','未通过或终止'].includes(s))return ['本案已结案','以官方终局记录为准。'];
  if(['两院推翻否决','推翻否决后成法'].includes(s))return ['核对成法登记','两院已推翻总统否决，等待成法编号。'];
  if(['众院推翻否决','参院推翻否决'].includes(s))return ['等待'+(s.startsWith('众')?'参议院':'众议院')+'复议','本院已达到推翻否决门槛，另一院仍需三分之二多数通过。'];
  if(s==='否决后审议')return ['决定是否推翻否决','两院各需三分之二多数方能推翻总统否决，否则可能终止。'];
  if(s==='送交总统')return ['等待总统处理','总统可签署或否决。通常有十日处理期（周日除外），未签署的效力取决于国会是否休会并妨碍退回。'];
  if(s==='两院已表决')return [amendment?'核对批准条件':'核对两院文本',finish];
  if(s==='一院通过')return ['跟踪另一院审议','关注另一院委员会、排期或全院表决。'+finish];
  if(s==='程序受阻'||(v&&v.date>=r[4]&&out==='未通过'&&(v.rule||/cloture|motion to proceed|suspend the rules/i.test(q))))return ['等待重新排期或调整程序','该次路径受阻。可能改用其他规则、修订后再提或搁置，不能据此认定法案已被最终否决。'];
  if(s==='审议规则通过')return ['按规则进入全院审议','关注辩论、获准的修正案及本案表决。规则通过不等于法案通过。'];
  if(s==='全院表决'){
   if(out==='通过'&&!v.rule&&/on passage|passage of|suspend the rules and pass/i.test(q))
    return ['核对送交另一院情况','关注另一院后续行动。'+finish];
   return ['核对表决对象与结果','区分程序动议、修正案和本案。若仅处理程序，继续跟踪本案排期；若通过，核对两院文本。'];
  }
  return ({'已提出':['转交主管委员会','委员会可举行听证、审议修正案或暂不处理。'],'委员会审议':['委员会审议或报出','可能举行听证、逐条审议并表决是否报出。报出后等待全院排期，也可能长期搁置。'],'提交全院':['等待全院排期','视所在院规则安排辩论、修正与表决。'+finish]})[s]||['核对最新行动',finish];
 }
 if(['DEA','RPS'].includes(k))return ['议会与理事会审查','核对授权依据和异议截止日。授权法案在审查期内无异议时可按规定生效，提出异议可能阻止生效。'];
 if(s==='待签署')return ['核对签署和公布','跟踪正式签署、公报刊登、生效日期及适用日期。'];
 if(k==='COD'){
  if(/Council decision, 2nd|理事会二读/.test(s))return ['理事会二读','通常三个月，可延长一个月。接受全部议会修正则通过，否则进入调解。'];
  if(s==='待议会二读')return ['议会二读','通常三个月，可延长一个月。批准或逾期不决则通过；否决则终止；修正后交理事会二读。'];
  if(s==='待理事会一读')return ['理事会确定一读立场','接受议会文本即可通过，否则将理事会立场交议会二读。一读无统一法定期限。'];
  if(s==='待议会一读')return ['议会一读表决','议会通过一读立场后交理事会。一读无统一法定期限，期间可能开展机构间谈判。'];
  return [s==='议会准备'?'确定报告员与草案':'委员会审议报告','主管委员会可审议修正案、授权谈判，随后提交议会一读，再由理事会审议。'];
 }
 if(s==='重新征询意见')return ['议会重新出具意见','就修订文本再次征询议会意见，之后由理事会处理。'];
 if(s==='待最终决定')return ['等待主管机构决定',k==='APP'?'核实议会是否已同意，后续按法律依据完成正式决定。':k==='CNS'?'核实征询是否完成，再由理事会决定是否采纳。':'跟踪有权机构的正式决定及后续公布或通知。'];
 const action=k==='APP'?'议会可同意或拒绝，不能直接改写送审文本。':k==='CNS'?'议会提出咨询意见，最终由理事会决定。':k==='INL'?'全会通过后可要求欧委会提出立法建议，仍须跟踪欧委会回应。':k==='BUI'?'关注议会预算立场及后续正式预算程序。':'后续步骤取决于法律依据，须核对程序档案。';
 return [/待议会表决|待全会辩论或表决/.test(s)?'议会全会表决':'委员会审议后提交全会',action];
}
function planCard(r){
 const [title,body]=forecast(r);
 const ref=isOrg(r)?'https://www.reginfo.gov/public/jsp/eAgenda/StaticContent/UA_About.jsp':!europe?'https://www.house.gov/the-house-explained/the-legislative-process':r[2]==='COD'?'https://www.europarl.europa.eu/infographic/legislative-procedure/index_en.html':official(r);
 return '<div class="nextCard"><b>预计下一步 · '+esc(title)+'</b><p>'+esc(body)+'</p><small>根据当前阶段推断，不代表已排期。'+(isOrg(r)?'议程计划可能已过期，请核对实际公告。':!europe?'本届结束仍未完成的提案通常需重新提出。':'')+' '+link(ref,'程序依据')+'</small></div>';
}
