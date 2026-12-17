// Official policy area / responsible committee, with supplementary title labels.
const policyNames={
 'Health':'医疗卫生','Public Health':'医疗卫生','Armed Forces and National Security':'国防安全','Security and Defence':'国防安全',
 'Taxation':'税收','Government Operations and Politics':'政府治理','Crime and Law Enforcement':'司法执法',
 'International Affairs':'国际关系','Foreign Affairs':'国际关系','Finance and Financial Sector':'金融','Agriculture and Food':'农业食品',
 'Transportation and Public Works':'交通基建','Immigration':'移民边境','Education':'教育','Public Lands and Natural Resources':'自然资源',
 'Science, Technology, Communications':'科技通信','Commerce':'工商业','Environmental Protection':'环境气候','Energy':'能源',
 'Labor and Employment':'劳动就业','Housing and Community Development':'住房与社区','Foreign Trade and International Finance':'贸易与国际金融',
 'Native Americans':'原住民事务','Emergency Management':'应急管理','Law':'法律事务','Congress':'议会事务',
 'Economics and Public Finance':'经济财政','Social Welfare':'社会保障','Civil Rights and Liberties, Minority Issues':'公民权利',
 'Families':'家庭事务','Water Resources Development':'水资源','Animals':'动物保护','Sports and Recreation':'体育休闲',
 'Arts, Culture, Religion':'文化宗教','Economic and Monetary Affairs':'经济与货币','Civil Liberties, Justice and Home Affairs':'司法与内政',
 'Industry, Research and Energy':'工业科研与能源','Environment, Climate and Food Safety':'环境与食品安全',
 'International Trade':'贸易与国际金融','Legal Affairs':'法律事务','Transport and Tourism':'交通旅游','Fisheries':'渔业',
 'Internal Market and Consumer Protection':'市场与消费者','Budgets':'经济财政','Employment and Social Affairs':'就业与社会事务',
 'Agriculture and Rural Development':'农业食品','Constitutional Affairs':'宪法事务','Culture and Education':'文化教育',
 'Environment, Public Health and Food Safety':'环境与公共卫生','Budgetary Control':'经济财政','Regional Development':'区域发展',
 'Development':'发展合作','Regional Policy, Transport and Tourism':'区域与交通','Foreign Affairs, Human Rights, Common Security, Defense':'外交与安全'
};
const titleAreas=[
 ['医保',/\b(medicare|medicaid|health (?:care )?(?:insurance|coverage)|CHIP program|affordable care act|prescription drug plans?|health benefits|health plans?|medical assistance)\b/i],
 ['科技通信',/\b(artificial intelligence|AI|semiconductors?|computing|digital|data cent(?:er|re)s?|quantum|broadband|telecommunications?|cybersecurity|robotics?|satellites?|wireless|technology|technologies|machine learning|microelectronics|internet)\b/i],
 ['国防安全',/\b(military|national (?:security|defen[cs]e)|armed forces|air force|navy|army|defen[cs]e authori[sz]ation)\b/i],
 ['贸易与国际金融',/\b(imports?|exports?|tariffs?|customs|trade agreement|antidumping|anti-dumping|countervailing|trade preferences?|duty-free|sanctions)\b/i],
 ['医疗卫生',/\b(cancer|disease|hospital|medical|health|vaccin\w*|pharmaceuticals?|public health|healthcare|patient[s]?|medicine)\b/i],
 ['能源',/\b(energy|electricity|grid|petroleum|solar|wind power|natural gas|biofuels?|nuclear power)\b/i],
 ['环境气候',/\b(environmental|climate|pollution|emissions?|wastewater|endangered species|clean air|carbon)\b/i],
 ['金融',/\b(banking|banks?|securities|credit unions?|crypto\w*|financial institutions?|digital assets|mortgage)\b/i],
 ['税收',/\b(taxes|tax|internal revenue code|taxation|taxpayers?)\b/i],
 ['教育',/\b(education|educational|schools?|students?|teachers?|colleges?|universities|university)\b/i],
 ['农业食品',/\b(farming|agricultur\w*|livestock|food|crops?|farmers?|pesticides?)\b/i],
 ['交通基建',/\b(aviation|airworthiness|railroad|highway|vehicles?|transportation|railways?|aircraft)\b/i],
 ['移民边境',/\b(immigration|immigrants?|visas?|asylum|border security|citizenship)\b/i],
 ['社会保障',/\b(social security|pensions?|retirement benefits?|disability benefits?)\b/i],
 ['劳动就业',/\b(workers?|workforce|labor|employment|wages?)\b/i],
 ['住房与社区',/\b(housing|homelessness)\b/i],['渔业',/\b(fishery|fishing|fisheries)\b/i],
 ['经济财政',/\b(budget|appropriations|public debt|financial framework)\b/i],
 ['国际关系',/\b(international agreement|cooperation agreement|foreign affairs|foreign assistance|diplomatic)\b/i],
 ['司法执法',/\b(criminal|courts?|law enforcement|penalt\w+|crimes?|justice)\b/i],
 ['政府治理',/\b(federal (?:employees|agency|agencies)|executive order|postal service|post office|elections?)\b/i]
];
const agencies=[
 ['医保',/medicare|medicaid/i],['渔业',/marine fisheries/i],['交通基建',/transportation|maritime|aviation/i],
 ['金融',/financial|reserve system|securities|deposit insurance|credit|futures trading/i],['税收',/internal revenue/i],
 ['科技通信',/communications|science foundation|aeronautics/i],['农业食品',/agriculture/i],['能源',/energy|nuclear/i],
 ['国防安全',/war\b|defense|homeland|veterans|selective service/i],['医疗卫生',/health|drug control/i],
 ['环境气候',/environmental|ecosystem/i],['自然资源',/interior|presidio/i],['国际关系',/department of state|peace corps/i],
 ['社会保障',/pension|retirement|social security/i],['劳动就业',/labor|employment|mediation/i],
 ['司法执法',/justice|court services/i],['经济财政',/treasury/i],['工商业',/commerce|trade commission|business|consumer product/i],
 ['住房与社区',/housing/i],['教育',/education/i],['文化宗教',/arts|humanities|museum|media|historic/i]
];
const fallbackAreas=[
 ['科技通信',/research|technological|science|communications|\bFCC\b/i],
 ['环境气候',/toxic substances|hazardous|chemical safety/i],
 ['工商业',/product act|dependencies|internal market|small business|trade secrets/i],
 ['能源',/liquid fuels|energy and commerce/i],
 ['贸易与国际金融',/international trade|investment facilitation|trade rules|foreign trade/i],
 ['移民边境',/border control|border management|border and coast guard/i],
 ['国防安全',/armed services|secretary of defense|maritime security|coast guard|homeland security|veterans|intelligence/i],
 ['文化纪念',/gold medal|memorial|commemorat|to designate the facility/i],
 ['应急管理',/wildland fire|emergency management/i],
 ['教育',/education/i],['农业食品',/agriculture|nutrition/i],
 ['国际关系',/neighbourhood policy|EU[-/].+agreement|foreign affairs|foreign relations|international affairs/i],
 ['金融',/banking|financial services|currency|counterfeiting/i],
 ['经济财政',/amounts of funds|appropriations|finance|ways and means|budget/i],
 ['原住民事务',/tribal|Indian Affairs/i],['自然资源',/natural resources|interior|wildlife|native habitats|seed and restoration|salt lake solutions/i],
 ['交通基建',/transportation|infrastructure/i],['医疗卫生',/health/i],
 ['司法执法',/judiciary|justice|law enforcement/i],
 ['政府治理',/oversight|governmental|civil service|title 5, united states code/i],
 ['议会事务',/european parliament|house administration|committee on rules/i],
 ['工商业',/commerce|industry|business/i],['社会保障',/social security|pension/i]
];
const fieldsCache=new WeakMap();
function domains(r){
 if(fieldsCache.has(r))return fieldsCache.get(r);
 const admin=isOrg(r),base=admin?'':policyNames[r[8]],tags=titleAreas.filter(([,test])=>test.test(r[1])).map(([name])=>name);
 const agency=admin&&agencies.find(([,test])=>test.test(people(r)))?.[0];
 const names=[...new Set([base,...tags,agency].filter(Boolean))].slice(0,3);
 if(!names.length){
  const guess=s=>fallbackAreas.find(([,test])=>test.test(s))?.[0];
  names.push(guess(r[1])||guess(r[7])||(admin?'政府治理':'其他／待分类'));
 }
 fieldsCache.set(r,names);
 return names;
}
function searchTerms(r){
 const acronym=/national defense authorization act/i.test(r[1])?'NDAA 国防授权法案':'';
 return [r[0],r[0].replace(/[. ]/g,''),r[1],/epstein files/i.test(r[1])?'epstein act 爱泼斯坦':'',r[3],actor(r),people(r),r[8],r[9]?.[1],topic(r),kinds[r[2]],acronym,...domains(r),...rolls(r).map(v=>v.rule||'')].join(' ').toLowerCase();
}
