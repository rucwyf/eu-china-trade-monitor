"""Federal Register executive orders and export/security rulemaking."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
from urllib.parse import quote
from laws import fetch

ROOT=Path(__file__).resolve().parents[1]
API='https://www.federalregister.gov/api/v1/documents.json?'
FIELDS='title type abstract document_number publication_date effective_on dates signing_date executive_order_number action'.split()
RULES='conditions[type][]=RULE&conditions[type][]=PRORULE'
def agency(a):
    return RULES+'&conditions[agencies][]='+a
def term(s):
    return RULES+'&conditions[term]='+quote(s)
FEEDS={
    'eo':'conditions[presidential_document_type][]=executive_order',
    'bis':agency('industry-and-security-bureau'),
    'fcc':agency('federal-communications-commission'),
    'china':term('China'),
    **{key:term('"'+v+'"') for key,v in {
    'fa':'foreign adversary','cc':'country of concern','ccs':'countries of concern',
    'tel':'covered telecommunications','ict2':'information and communications technology and services',
    'semi':'semiconductor','compute':'advanced computing','huawei':'Huawei','zte':'ZTE','tick':'TikTok',
    'out':'outbound investment','cmic':'Chinese Military','drone':'covered unmanned','byte':'ByteDance','cloud':'Infrastructure as a Service','power':'bulk-power system','cfius':'critical technologies','drones':'unmanned aircraft systems','comm':'national security agreement','procure':'telecommunications equipment','ch':'Chinese','supply':'supply chain security'
    }.items()},
}
def pull(key,start,end):
    url=API+FEEDS[key]+'&conditions[publication_date][gte]='+start+'&conditions[publication_date][lte]='+end
    url+='&per_page=500&order=oldest'+''.join('&fields[]='+f for f in FIELDS)
    rows={}
    for page in range(1,41):
        result=json.loads(fetch(url+'&page='+str(page),2))
        if result['count']==0:return []
        for r in result['results']:
            rows[r['document_number']]=r
        if page>=result['total_pages']:break
    if len(rows)!=result['count']:raise ValueError(f'{key}: incomplete response {len(rows)}/{result["count"]}')
    return list(rows.values())

# Use the title and agency abstract, not incidental references in the full text.
PRC=r'\b(?:china|chinese|PRC|hong kong|maca[ou]|huawei|zte|bytedance|tiktok|wechat|SMIC)\b'
SEC=r'foreign adversar|countr(?:y|ies) of concern|national security|covered (?:telecommunications|equipment)|CFIUS|military end.use|entity list|unverified list|export control|covered foreign entit'
TECH=r'telecom|communication[s]? (?:supply chain|network|equipment)|emerging technolog|quantum|drone|unmanned (?:aircraft|aerial)|infrastructure as a service|integrated circuit|semiconduct|advanced comput|artificial intelligence|model weights|critical technolog|data cent(?:er|re)|supercomput|chips act|cloud computing|sensitive (?:personal )?data|investment security|outbound investment|software application|ICTS|supply chain through|submarine cable|bulk.power system|testing laborator|equipment authorization|military.industrial complex|telecommunication certification|military intelligence|foreign adversary controlled application|biotechnology equipment|export administration regulation|video surveillance|end.use and end.user|information and communications technology'
CORE=r'advanced computing|semiconductor manufacturing|advanced integrated circuit|covered semiconductor|entity list|unverified list|covered telecommunications|military.end.user list|outbound investment|equipment authorization.*security|communications supply chain|military.industrial complex|information and communications technology and services|tiktok|weChat|bytedance|huawei|bulk.power system|CHIPS Act Funding'
IGNORE=r'exten(?:sion|ding) of (?:the )?(?:reply )?comment|reopen(?:ing)? (?:of )?(?:the )?comment|extension of time to (?:file|submit)|comment period extension|correction[s]?\b|errat[au]m?|public briefing|public hearing|judicial review|OMB approval|technical amendment|steel and aluminum|anti.?dumping|tariff|countervailing|airworthiness|section 232|information collection.*approval'
REDUCE=r'(?:relax|eas(?:e|ing)|loosen|lift|rescind|revok|withdraw|eliminat|remov)\w* (?:the |certain |a |an |its |of )*(?:licens(?:e|ing) requirement|ban|restrict|control|prohibition|sanction|requirement|rule|executive order)|case.by.case (?:review|basis)|rescission of (?:the )?(?:rule|prohibition|restriction)'
DELAY=r'delay\w* (?:of |in |to |the |this |a |its )*(?:effective|compliance|enforcement|implementation|applicability)|enforcement delay|suspension of (?:the )?(?:rule|requirements|enforcement|expansion)|extend\w* (?:of |the |its |a )*(?:validity|compliance date|suspension|effective date|deadline for compliance)|temporary suspension of'
HARD=r'\b(?:prohibit\w*|ban(?:s|ning)?|restrict(?:s|ing|ion|ions)?|requir(?:es?|ing) (?:a |an |new |additional |all |export |prior )*(?:licen[sc]|authoriz|report|notif|disclos)|impos\w* (?:a |new |additional |export |national security )*(?:licen|control|sanction|restrict)|establish\w* (?:a |new |additional )*(?:licen|control|prohib|restric)|tighten\w*|expand\w* (?:the )?(?:controls|restrictions)|denial polic|presumption of denial|blocking property)'
def matches(pattern,s):
    return re.search(pattern,s,re.I) is not None

def classify(r):
    """Return None when out of scope, otherwise [date, category, reason].
    A blank category is a visible review candidate, never a scored zero."""
    title=r['title']; abstract=r.get('abstract') or ''
    text=title+'. '+abstract
    typ=r['type']; published=r['publication_date']
    cn=matches(PRC,text)
    # Scope signals can be explicit in the title even if the FR abstract is empty (EOs).
    topic=matches(r'covered foreign entities.*unmanned|foreign participation in the united states telecommunications|military compan|semiconductor|integrated circuit|advanced computing|unmanned aircraft systems from|critical technologi|telecommunications and video surveillance|telecommunications equipment|securing the information and communications|chip[s]? act funding|national security technologies|sensitive personal data|infrastructure as a service|united states bulk.power system|equipment authorization program|export controls on.*quantum|military end.use|end.user controls|authorized integrated circuit|international authorizations to assess|telecommunications certification bodies|national security threats in domestic telecommunications|connected vehicles|submarine cable landing.*national security|foreign adversary controlled application|U\.S\. investments in certain national security',title)
    foreign_review=matches(r'certain investments in the united states by foreign persons|review of certain FCC applications|malicious cyber.enabled activities|foreign investments? in the united states|committee on foreign investment|infrastructure.as.a.service',text)
    eo_review=typ=='Presidential Document' and matches(PRC+'|'+TECH+r'|military companies|foreign adversar|foreign investment|national security technolog|export control|bulk.power|malicious cyber',title)
    if not (topic or matches(CORE,text) or (cn or matches(SEC,text)) and matches(TECH,text)
            or cn and matches(r'licens|export controls?|military compan|defen[cs]e telecom',text)):
        if foreign_review or eo_review:return [published,'','涉外科技或投资审查，核实对华适用性']
        return None
    if matches(r'personal protective equipment|consulting services|privacy act exemption|water cannon|redesignation of regulations|without change',text):
        return None
    if matches(r'(?:controls for cambodia|sanctions against russia|controls against russia|sanctions against belarus|russia and belarus)',title) and not matches(PRC,title):
        return [published,'','第三国管制，待核对涉华范围']
    if not cn and matches(r'\brussia\b|iranian|belarus|north korea|iran\b|syria|venezuela',title):
        return None
    def review(why):return [published,'',why]
    action=r.get('action') or ''
    if matches(r'correction|extension of comment|withdrawal of proposed',action):return review('程序性变更，待核实')
    if matches(r'extend(?:ing|s)? the (?:comment|period for public)|extension .{0,50}(?:comment|filing deadline)|deadline for .*comments is being extended|SDN List|to clarify controls on|^Identification of Prohibited Transactions',text):
        return review('评论期、澄清或需核实生效状态')
    if matches('rescission of identification of prohibited|artificial intelligence diffusion',title):return review('核实是否实际执行')
    if matches(IGNORE,title) or matches(r'this document corrects|correcting (?:a|an|the)|extension of (?:the )?(?:filing|comment)|extends? the comment|announces that (?:the )?Office of Management',abstract):
        return review('勘误、程序或评论期调整')
    eo=typ=='Presidential Document'
    day=r.get('signing_date') if eo else r.get('effective_on')
    proposal=typ=='Proposed Rule'
    if proposal:day=published
    if not day and not proposal and not eo:
        md=re.search(r'(?:effective(?: date)?[: ]+|take effect )([A-Z][a-z]+ [0-9]{1,2}, [0-9]{4})',r.get('dates') or '',re.I)
        if md:
            try:day=datetime.strptime(md[1],'%B %d, %Y').date().isoformat()
            except ValueError:pass
    if not day:return review('待核对签署或生效日期')
    if not proposal and not eo and matches('entity list|unverified list',title) and cn:
        # Recognize unambiguous enumerations, not a country mentioned only in a revision.
        addition=matches(r'add(?:ing|s)? [^.;]{0,85}(?:entities|persons|entries)[^.;]{0,60}(?:to the (?:entity list|unverified list)|under the destination)',abstract)
        countries=matches(r'(?:under the destinations? of|listed (?:on the entity list )?under the destinations? of|persons being added:|entities (?:are|being) added)[^.;]{0,220}'+PRC,abstract)
        if addition and countries and not matches(r'remov|delet|transfer|conforming change|correct|revise.{0,85}'+PRC,abstract):
            return [day,'uvl' if matches('unverified list',title) else 'el','新增目的地明确含中国或港澳']
    if not eo and not proposal and matches(r'entity list|unverified list|military.end.user list',title) and not matches(r'entity list modification|implementation of additional',title):
        if matches(r'under the destinations of|and (?:revis|modif)|and (?:one|two|three|four) (?:entit|persons)',abstract):
            return review('清单涉及多目的地、混合修订')
        if not cn:return review('待核对清单适用国家')
        if matches(r'(?:remov\w*|delet\w*).{0,45}(?:alias|address|duplicate)|conforming change|transferr?ed to|(?:from (?:the )?UVL|unverified list).{0,100}(?:add|transfer).{0,50}entity list',abstract):
            return review('转列、地址或别名调整')
        add=matches(r'\badd(?:s|ing|ition of)?\b',abstract)
        remove=matches(r'\bremov(?:es?|ing|al of)\b',abstract)
        if add==remove or matches(r'under (?:the )?destinations of|(?:china|hong kong) and [A-Z]',abstract):
            return review('混合清单或多目的地')
        if not matches(r'(?:add\w*|remov\w*)[^.;]{0,240}'+PRC,abstract):
            return review('待核实涉华动作')
        if matches('unverified list',title):kind='uvl' if add else 'unverify'
        elif matches('military.end.user list',title):kind='meu' if remove else ''
        else:kind='el' if add else 'del'
        return [day,kind,'摘要明确的清单动作']
    if not proposal and not eo:
        if matches(r'from a presumption of denial to a case.by.case',text) and cn:
            return [day,'relief','拒绝推定转为个案审查']
        if matches(r'from (?:a )?case.by.case.{0,40}to a presumption of denial',text) and cn:
            return [day,'rule','个案审查转为拒绝推定']
        if matches('extension of .*suspension|extension of authorized integrated circuit|extension of .*compliance date',title) and topic:
            return [day,'delay','延长管制过渡期']
        if matches('suspension of expansion of end.user controls',title):
            return [day,'relief','暂停已生效的最终用户扩围限制']
    if not (cn or topic or matches(r'foreign adversar|countr(?:y|ies) of concern|covered (?:telecommunications|equipment|foreign entit)|outbound investment|military.industrial complex|communications supply chain|ICTS|CHIPS Act Funding',text)
            or matches(r'semiconductor|advanced computing|quantum',text) and matches('export control|export administration',text)):
        return review('需要核对对华适用范围')
    # Do not interpret removal of an exception as regulatory easing.
    if matches(r'(?:revok|remov|withdraw|suspend|eliminat)\w*.{0,35}(?:exemption|exception|general license|authorization)|revis\w* and clarif|delay.{0,60}(?:relief|exemption)',text):
        return review('例外变化或复合修订')
    delay=matches(DELAY,text) or matches('temporary general license.*extension|tiktok.*delay|delay.*tiktok',title)
    carve=matches(r'(?:grant|creat|authoriz|expand|establish)\w*.{0,30}(?:license exception|exemption|general license)|temporary general license',text)
    relief=matches(REDUCE,text)
    strict=matches(r'worldwide licensing requirement|requirement for .*licens|implementing export controls|expansion of .*controls|imposition of .*controls|by limiting recognition|preventing access to|provisions pertaining to .*investments in certain national security|assess.*national security.*foreign policy|requires all recognized|establishes rules to publish a list of covered|rules requiring|new restrictions|requirement to obtain|introduces .*control',text) or matches(HARD,text) or matches(r'addressing the threat|protecting .* from|securing the .* supply chain|prohibition on',title)
    if proposal:
        if delay or carve or relief or matches(r'withdrawal|repeal|pre-clearance',text):return review('潜在放松，尚未落地')
        if not strict:return review('拟议方向待核实')
        return [day,'advance' if matches('advance notice|preliminary rulemaking|ANPRM',action or title+' '+abstract[:100]) else 'proposal','拟议限制']
    if delay and not matches(r'comment|filing deadline',title):return [day,'delay','推迟管制生效或执行']
    if relief and matches(r'report|filing',text) and matches('eliminates the requirement .*report',text):
        return review('报告豁免与其他动作并存')
    if relief or carve:
        if strict and not matches(r'licens.*exception|general license|withdrawal|rescission|relax|easing|case.by.case',title):return review('方向混合，核实放松范围')
        if matches(r'and (?:add|impos|prohibit|restrict|expand|establish)',text):return review('同文含多项不同方向措施')
        return [day,'carve' if carve else 'relief','放宽许可或解除限制']
    if eo and matches(r'(?:application of|saving) .*tiktok',title):return review('应用处置过渡期需核实')
    if strict:return [day,'eo' if eo else 'rule','签署限制性行政令' if eo else '限制条款及生效日期']
    return review('方向或适用范围待核实')

def refresh(db, load=pull, end=None):
    base=json.loads((ROOT/'src/policydata.json').read_bytes())
    today=end or str(datetime.now(timezone(timedelta(hours=8))).date())
    feed=db.setdefault('adminFeed',{'records':{},'through':{},'failed':[]})
    def scan(key):
        cursor=feed['through'].get(key,base['review'])
        start=max(base['review'],str(date.fromisoformat(cursor)-timedelta(days=14)))
        try:return key,load(key,start,today)
        except Exception as e:
            print('Federal Register',key,str(e)[:160]);return key,None
    found={};feed['failed']=[]
    with ThreadPoolExecutor(3) as pool:
        for key,rows in pool.map(scan,FEEDS):
            if rows is None:
                feed['failed'].append(key)
                continue
            feed['through'][key]=today
            for r in rows:found[r['document_number']]=r
    for k,r in sorted(found.items()):
        if r['publication_date']<=base['review'] or k in base['meta']:continue
        result=classify(r)
        if result is None:continue
        title=r['title']
        if r.get('executive_order_number'):title='EO '+str(r['executive_order_number'])+' · '+title
        feed['records'][k]=result+[r['publication_date'],r['type'],title,(r.get('abstract') or '')[:1200]]
    feed['run']=today
    feed['count']=len(FEEDS)
    print('Federal Register',today,len(found),'retrieved;',len(feed['records']),'tracked;',len(feed['failed']),'failed')
    return feed

def materialize(db,policy):
    feed=db.get('adminFeed',{})
    # Each new record survives a later outage and every offline HTML rebuild.
    for k,row in feed.get('records',{}).items():
        day,kind,why,pub,typ,title,abstract=row
        if k in policy['meta'] or k in policy['notes']:continue
        if kind:
            policy['events'].append([day,kind,title,k,'https://www.federalregister.gov/d/'+k])
            policy['meta'][k]=[pub,typ,title]
        else:policy['notes'][k]=[pub,title,why]
    policy['events'].sort(key=lambda x:x[0])
