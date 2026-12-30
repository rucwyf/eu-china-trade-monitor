"""Join current officeholders to public records. Never export contact fields."""
import argparse,csv,json,re,unicodedata
from pathlib import Path
from datetime import datetime,timedelta,timezone
from urllib.parse import urljoin
from concurrent.futures import ThreadPoolExecutor
from lxml import html
from defusedxml import ElementTree as ET
from laws import fetch
ROOT=Path(__file__).resolve().parents[1]
TARGET=ROOT/'site/people.json'
URLS={
  "mem": "https://unitedstates.github.io/congress-legislators/legislators-current.json",
  "cm": "https://unitedstates.github.io/congress-legislators/committee-membership-current.json",
  "co": "https://unitedstates.github.io/congress-legislators/committees-current.json",
  "nga": "https://www.nga.org/governors/",
  "ec": "https://commission.europa.eu/about/organisation/college-commissioners_en",
  "gov": "https://en.wikipedia.org/wiki/List_of_current_United_States_governors",
  "house": "https://clerk.house.gov/xml/lists/MemberData.xml",
  "sen": "https://www.senate.gov/general/contact_information/senators_cfm.xml",
  "hlist": "https://en.wikipedia.org/wiki/List_of_current_United_States_representatives",
  "slist": "https://en.wikipedia.org/wiki/List_of_current_United_States_senators",
  "comm": "https://en.wikipedia.org/wiki/Second_von_der_Leyen_Commission",
  "chairs": "https://en.wikipedia.org/wiki/Committees_of_the_European_Parliament",
  "leaders": "https://en.wikipedia.org/wiki/List_of_current_heads_of_state_and_government",
  "euc": "https://en.wikipedia.org/wiki/European_Council"
}
STATES=dict(zip('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC AS GU MP PR VI'.split(),
'阿拉巴马 阿拉斯加 亚利桑那 阿肯色 加利福尼亚 科罗拉多 康涅狄格 特拉华 佛罗里达 佐治亚 夏威夷 爱达荷 伊利诺伊 印第安纳 艾奥瓦 堪萨斯 肯塔基 路易斯安那 缅因 马里兰 马萨诸塞 密歇根 明尼苏达 密西西比 密苏里 蒙大拿 内布拉斯加 内华达 新罕布什尔 新泽西 新墨西哥 纽约 北卡罗来纳 北达科他 俄亥俄 俄克拉何马 俄勒冈 宾夕法尼亚 罗得岛 南卡罗来纳 南达科他 田纳西 得克萨斯 犹他 佛蒙特 弗吉尼亚 华盛顿 西弗吉尼亚 威斯康星 怀俄明 哥伦比亚特区 美属萨摩亚 关岛 北马里亚纳 波多黎各 美属维京群岛'.split()))
def norm(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',s.lower()))
def txt(e):
    return re.sub(r'\[[^\]]{1,12}\]','',' '.join(e.text_content().split())).strip()
def split(e):
    for x in e.xpath('.//br|.//hr|.//li'):
        x.tail=(' · ' if x.tag in ('br','hr') else '')+(x.tail or '')
        if x.tag=='li':x.text=' · '+(x.text or '')
    return txt(e).strip(' ·')
def wiki(e):
    links=e.xpath('.//a[contains(@href,"wiki/") or starts-with(@href,"./")]/@href')
    links=[a for a in links if 'File:' not in a and 'File%3A' not in a]
    return urljoin('https://en.wikipedia.org/wiki/',links[0]) if links else ''
def table(data,k,header):
    for el in data[k].xpath('//table'):
        rows=el.xpath('./tbody/tr|./tr')
        if rows and header in txt(rows[0]) and len(rows)>5:yield rows[1:]
DEGREES=dict(AA="文科副学士",AAS="应用科学副学士",AS="理科副学士",BA="文学学士",AB="文学学士",
    BS="理学学士",BBA="工商管理学士",BSBA="工商管理理学学士",BSN="护理学学士",JD="法律职业博士",
    LLB="法学学士",LLM="法学硕士",MA="文学硕士",MS="理学硕士",MSc="理学硕士",MBA="工商管理硕士",
    MPA="公共管理硕士",MPP="公共政策硕士",MPH="公共卫生硕士",MEd="教育学硕士",MFA="艺术硕士",
    MDiv="神学硕士",MMAS="军事艺术与科学硕士",MPhil="哲学硕士",MUP="城市规划硕士",MIA="国际事务硕士",
    MSN="护理学硕士",MAcc="会计学硕士",MHRM="人力资源管理硕士",MSt="研究硕士",ThM="神学硕士",
    MD="医学博士",PhD="哲学博士",DPhil="哲学博士",EdD="教育学博士",DDS="牙科博士",DMD="牙科医学博士",
    PharmD="药学博士",DSW="社会工作博士",DNP="护理实践博士",OD="视光学博士",DMin="教牧学博士")

def localize(rows):
    labels={}
    for line in Path(__file__).with_name('us-names.tsv').read_text('utf8').splitlines():
        if not line or line.startswith('#'):continue
        key,name,zh,bio=line.split('\t')
        if key in labels or not zh or not bio or '?' in zh or '�' in zh:raise ValueError(key)
        labels[key]=(name,zh,bio)
    for r in rows:
        if r['role']=='州长':
            try:
                day=datetime.strptime(r['history'][0].split(' 起任')[0],'%B %d, %Y')
                r['history']=[f'{day.year}年{day.month}月{day.day}日起任州长']
            except ValueError:pass
        if r.get('edu'):
            codes=[a for block in re.findall(r'\(([^)]+)\)',r['edu']) for a in block.split(', ')]
            names=[DEGREES.get(a.replace('.',''),a) for a in codes]
            if names:r['degrees']='、'.join(dict.fromkeys(names))
            r['edu']=re.sub(r'\)(?=[A-Z])',') · ',r['edu'])
        name,zh,bio=labels.get(r['id'],('','',''))
        # Governor keys identify offices, not their holders.
        if zh and (r['role']!='州长' or norm(name)==norm(r['name'])):
            r.update(zh=zh,bio=bio)
        else:print('Translation pending:',r['id'],r['name'])

ELECTION_SOURCES={
    '众院书记员名单':'https://clerk.house.gov/member_info/UTTD-120.pdf',
    '参院当选名单':'https://www.dailypress.senate.gov/2027-senators-elect/',
    '两院名单核对':'https://www.brynodc.com/congress/120/members',
    '第120届名册':'https://en.wikipedia.org/wiki/120th_United_States_Congress',
    '新成员履历':'https://en.wikipedia.org/wiki/List_of_new_members_of_the_120th_United_States_Congress',
    '明尼苏达州接任安排':'https://dfl.org/governor-elect-klobuchar-appoints-congresswoman-kelly-morrison-to-u-s-senate-seat/'
}

def election_roster():
    with Path(__file__).with_name('congress120.tsv').open(encoding='utf8') as f:
        return list(csv.DictReader((line for line in f if not line.startswith('#')),delimiter='\t'))

def committee_preview(book):
    info=json.loads(Path(__file__).with_name('committees120.json').read_text('utf8'))
    people={x['id']:x for x in book['rows']}
    aliases={x.get('electionId'):x for x in book['rows'] if x.get('electionId')}
    listed=set()
    for code,items in info['groups'].items():
        for uid,title,source,name in items:
            x=people.get(uid) or aliases.get(uid)
            if not x:
                if book.get('preview'):raise ValueError('Unmatched committee member '+name)
                continue
            if (uid,code) in listed:raise ValueError('Duplicate assignment '+name)
            listed.add((uid,code))
            if title=='候任委员' and x['role']=='参议员':title='委员'
            x['groups'].append([code,title,source])
    book['committeeDate']=info['checked']
    book['committeeSources']=info['sources']

def add_congress(book,previous):
    # Keep the live roster untouched for filings, roll calls and passage models.
    term=book['congress']
    election=election_roster()
    if term==119:
        known={x['id']:x for x in previous.get('rows',[])+book['rows']}
        labels={line.split('\t')[0]:line.split('\t')[2:] for line in
                Path(__file__).with_name('us-names.tsv').read_text('utf8').splitlines()
                if line and not line.startswith('#')}
        rows=[]
        for entry in election:
            code,uid,name=entry['code'],entry['bioguide'],entry['name']
            st=code[:2]
            role='参议员' if len(code)==2 else '众议员' if st in list(STATES)[:50] else '非投票代表'
            old=known.get(uid)
            if old and old['code'][:2]!=st:raise ValueError(name)
            zh,bio=labels.get(uid,(entry['zh'],entry['bio']))
            if not old and not zh:raise ValueError('Missing profile '+name)
            # Never transfer a predecessor's votes or committee assignments by seat.
            row=dict(old or {},id=uid or 'elect120-'+code+'-'+norm(name),
                     role=role,code=code,area=STATES[st],party=entry['party'],groups=[],
                     wiki='https://en.wikipedia.org/wiki/'+entry['wiki'])
            if not old:
                row.update(name=name,zh=zh,bio=bio,last=name.split()[-1],
                           since='2027-01-03',history=[],prior='',alias='',
                           url='https://bioguide.congress.gov/search/bio/'+uid if uid else
                           ELECTION_SOURCES['参院当选名单' if len(code)==2 else '众院书记员名单'])
            elif name!=old['name'] and not old.get('alias'):row['alias']=name
            row['history']=[s.replace('在任','2027') for s in row['history']]+[
                f"第120届 · {code} · {role}（预编名册）"]
            rows.append(row)
        if (len({x['id'] for x in rows})!=541 or len(rows)!=541 or
            {k:sum(x['role']==k for x in rows) for k in ('参议员','众议员','非投票代表')}!=
            {'参议员':100,'众议员':435,'非投票代表':6}):raise ValueError('Invalid election roster')
        book['alternate']=dict(congress=120,rows=rows,checked='2026-12-30',preview=True,
                               sources=ELECTION_SOURCES,vacant=[])
        committee_preview(book['alternate'])
    elif term==120:
        if previous and previous.get('congress',119)==119:
            book['alternate']=dict(congress=119,checked=previous['checked'],vacant=previous['vacant'],
                rows=[x for x in previous['rows'] if x['role']!='州长'],sources={})
        elif 'alternate' in previous:book['alternate']=previous['alternate']
        # Match first-time members to their official IDs only after the switchover.
        for x in book['rows']:
            if x['role']=='州长':continue
            def matches(e):
                if e['bioguide']:return e['bioguide']==x['id']
                if e['code']!=x['code']:return False
                parts=norm(e['name'].split()[0]),norm(e['name'].split()[-1])
                return any(norm(e['name'])==norm(a) or
                           (norm(a).startswith(parts[0]) and norm(a).endswith(parts[1]))
                           for a in (x['name'],x.get('alias','')))
            hits=[e for e in election if e['zh'] and matches(e)]
            if len(hits)==1:
                e=hits[0]
                if not x.get('zh'):x.update(zh=e['zh'],bio=e['bio'])
                if not e['bioguide']:x['electionId']='elect120-'+e['code']+'-'+norm(e['name'])
        # A House rollover can precede the separate membership feed.
        if book.pop('pendingCommittees',False):
            for x in book['rows']:
                if x['role']!='州长':x['groups']=[]
            committee_preview(book)

def us(data):
    house=ET.fromstring(data['house'])
    senators=ET.fromstring(data['sen'])
    mem={p['id']['bioguide']:p for p in data['mem']}
    com={p['thomas_id']:p['name'] for p in data['co']}
    assignments={}
    for code,ms in data['cm'].items():
        if code in com:
            for m in ms:assignments.setdefault(m['bioguide'],[]).append([code,m.get('title','')])
    gov=next(table(data,'gov','Prior public experience'))
    states={txt(r[0]).split(' (')[0]:k for k,r in zip(STATES,gov)}
    assert len(states)==50 and states.get('Wyoming')=='WY'
    states.update({'American Samoa':'AS','Guam':'GU','District of Columbia':'DC','Puerto Rico':'PR','Northern Mariana Islands':'MP','U.S. Virgin Islands':'VI','Virgin Islands':'VI','United States Virgin Islands':'VI'})
    careers={}
    for group in table(data,'hlist','Prior experience'):
        for r in group:
            if len(r)<8 or 'Vacant' in txt(r):continue
            st,n=txt(r[0]).rsplit(' ',1)
            careers[states.get(st,st)+('00' if n=='at-large' else n.zfill(2))]=(txt(r[1]),split(r[5]),split(r[6]),wiki(r[1]))
    senate=[]
    for r in next(table(data,'slist','Occupation')):
        if len(r)==13:state=states[txt(r[0])]
        if len(r)<12:continue
        senate.append((state,txt(r[-11]),' · '.join(split(x) for x in [r[-7],r[-6]] if txt(x)!='None'),split(r[-5]),wiki(r[-11])))
    rows=[];vacant=[]
    for ishouse,roster in [(True,house),(False,senators)]:
        for m in roster.findall('.//member'):
            if ishouse:
                seat=m.findtext('statedistrict')
                info=m.find('member-info')
                id=info.findtext('bioguideID')
                if not id:vacant.append(seat);continue
                seat=seat.replace("AQ","AS");state=seat[:2];party=info.findtext('party')
                name=info.findtext('official-name');last=info.findtext('lastname')
                career=careers.get(seat,('','','',''))
                role='众议员' if state in list(STATES)[:50] else '非投票代表'
            else:
                state=m.findtext('state');seat=state;id=m.findtext('bioguide_id')
                party=m.findtext('party');last=m.findtext('last_name')
                name=m.findtext('first_name')+' '+last
                role='参议员'
                career=next((x[1:] for x in senate if x[0]==state and norm(last) in norm(x[1])),('','','',''))
            if not id or not name:raise ValueError(seat)
            person=mem.get(id,{})
            terms=person.get('terms',[])
            periods=[]
            for term in terms:
                typ,place,start,end=term['type'],term['state'],term['start'],term['end']
                if periods and periods[-1][:2]==[typ,place] and abs((datetime.fromisoformat(start)-datetime.fromisoformat(periods[-1][3])).days)<40:periods[-1][3]=end
                else:periods.append([typ,place,start,end])
            history=[f"{STATES[s]} · {'参议员' if k=='sen' else '众议院'}  {a[:4]} — {b[:4] if i<len(periods)-1 else '在任'}" for i,(k,s,a,b) in enumerate(periods)]
            if not history and ishouse and info.findtext('sworn-date'):history=[info.findtext('sworn-date')+' 宣誓就职']
            alias,prior,edu,url=career
            if norm(last).replace('jr','') not in norm(alias) and norm(person.get('name',{}).get('last') or last) not in norm(alias):
                print('profile unmatched',seat,name,alias)
                alias=prior=edu=url=''
            groups=assignments.get(id,[])
            if ishouse and not groups:
                groups=[['HS'+n.get('comcode','')[:2],n.get('leadership','')] for n in m.findall('committee-assignments/committee') if 'HS'+n.get('comcode','')[:2] in com] or groups
            rows.append(dict(last=last,id=id,since=periods[-1][2] if periods else "",role=role,name=name,alias=alias,area=STATES[state],code=seat,party=party,history=history,prior=prior,edu=edu,groups=groups,url='https://bioguide.congress.gov/search/bio/'+id,wiki=url))
    links={txt(a).split(' Gov. ')[0]:a.get('href') for a in data['nga'].xpath('//a[contains(.," Gov. ")]')}
    # During a rollover either chamber's feed may lag the other.
    congress=int(house.findtext('title-info/congress-num'))
    if congress==120:
        expected={e['bioguide'] for e in election_roster() if len(e['code'])==2 and e['bioguide']}
        seated={r['id'] for r in rows if r['role']=='参议员'}
        if len(expected-seated)>4 and datetime.now().date().isoformat()<'2027-01-15':
            raise ValueError('Senate roster has not yet switched to the 120th Congress')
    assert len(links)>=50 and len(rows)+len(vacant)==541
    for r in gov:
        state=txt(r[0]).split(' (')[0]
        k=states[state]
        rows.append(dict(id='gov'+k,role='州长',name=txt(r[2]),area=STATES[k],code=k,party=txt(r[4])[0],history=[txt(r[7])+' 起任州长'],prior=split(r[6]),url=links[state],wiki=wiki(r[2])))
    assert len({r['id'] for r in rows})==len(rows)
    localize(rows)
    book=dict(congress=congress,rows=rows,committees=com,vacant=vacant,houseDate=house.get('publish-date'))
    if congress==120:
        # The public committee feed can roll over later than the two official rosters.
        # Check several incoming chairs in each chamber before replacing the preview.
        chairs={'SSBK':'W000817','SSFI':'W000779','SSFR':'C001088',
                'HSFA':'M001137','HSJU':'R000606','HSBA':'W000187'}
        def updated(code):
            return any(m.get('bioguide')==chairs[code] and (m.get('title') or '').startswith('Chair')
                       for m in data['cm'].get(code,[]))
        book['pendingCommittees']=any(sum(updated(k) for k in chairs if k.startswith(c))<2 for c in 'HS')
    return book

def load(k):
    raw=(cache/k).read_bytes() if cache else fetch(URLS[k])
    if k in ('mem','cm','co'):return json.loads(raw)
    if k in ('house','sen'):return raw
    return html.fromstring(raw.decode('utf8'))

def europe(data):
    import urllib.parse
    base='https://en.wikipedia.org/wiki/'
    sites={norm(txt(a)):urljoin(URLS['ec'],a.get('href')) for a in data['ec'].xpath('//a[@href]')}
    ref={}
    def register(kind,e):
        ref[kind,norm(txt(e))]=wiki(e) if e.tag!='a' else urljoin(base,e.get('href'))
    for row in next(table(data,'comm','Portfolio Portrait Name')):
        register('欧委会',row[2])
    for row in next(table(data,'euc','State Member State Member')):
        for i in range(2,len(row),3):
            a=[a for a in row[i].xpath('.//a') if txt(a)]
            register('成员国',a[1])
    for row in next(table(data,'chairs','Committee Members Chair')):
        if len(row)>7:register('议会委员会',row[5])
    for row in next(table(data,'leaders','State Head of state Head of government')):
        for a in row.xpath('.//a[@href]'):register('政府首脑',a)
    rows=[];changes=[]
    for line in (ROOT/'src/europe.tsv').read_text('utf8').splitlines():
        if line.startswith('@'):kind=line[1:];continue
        if not line or line.startswith('#'):continue
        name,alias,area,office,party,bloc,prior=line.split('|')
        slug=norm(name)
        url=ref.get((kind,slug))
        if not url and kind!='欧盟机构' or kind=='欧委会' and slug not in sites:changes.append(name)
        key=office[:4]
        if kind=='议会委员会':
            official='https://www.europarl.europa.eu/committees/en/'+key.lower()+'/home/members'
            office+=('' if office.endswith('分委会') else '委员会')+'主席'
        elif kind=='欧委会':official=sites.get(slug,URLS['ec'])
        elif kind=='成员国' or alias=='科斯塔':official='https://www.consilium.europa.eu/en/european-council/members/'
        elif alias=='梅措拉':official='https://www.europarl.europa.eu/the-president/en/'
        elif alias=='拉加德':official='https://www.ecb.europa.eu/ecb/decisions/eb/html/index.en.html'
        else:official=URLS['leaders']
        rows.append(dict(id=slug,name=name,alias=alias,area=area,office=office,party=party,bloc=bloc,prior=prior,role='成员国' if kind=='政府首脑' else kind,council=kind=='成员国' or alias in ('科斯塔','冯德莱恩'),url=official,wiki=url or base+urllib.parse.quote(name.replace(' ','_')),check=name in changes))
    assert len(rows)==len({r['id'] for r in rows})==84
    print('EU review',changes)
    return rows

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path)
    cache=parser.parse_args().cache
    with ThreadPoolExecutor(5) as pool:data=dict(zip(URLS,pool.map(load,URLS)))
    book=us(data)
    add_congress(book,json.loads(TARGET.read_text('utf8')) if TARGET.exists() else {})
    book['eu']=europe(data)
    from votes import EP_MEMBERS
    for r in book['eu']:
        if r['id'] in EP_MEMBERS.values():r['mep']=True
    book['checked']=datetime.now(timezone(timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
    book['sources']=URLS
    book['review']='2026-12-17'
    print(len(book['rows']),book['vacant'])
    for x in book['rows']+book['eu']:
        if not x['url'].startswith('https://') or x['wiki'] and not x['wiki'].startswith('https://en.wikipedia.org/wiki/'):
            raise ValueError('Unexpected source URL')
        if not x['party'] or not (x.get('prior') or x.get('history')):raise ValueError('Missing identity')
    TARGET.write_text(json.dumps(book,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
