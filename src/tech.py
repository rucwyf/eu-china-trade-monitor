"""BIS & congressional event panel. Sources are independently replaceable."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
import json,csv,re,io,sys
from lxml import html
from laws import fetch
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1]
BIS='https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv'
FR='https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=industry-and-security-bureau&conditions[publication_date][gte]=2023-01-01&per_page=1000' + ''.join('&fields[]='+k for k in ('title','type','abstract','document_number','html_url','publication_date','effective_on'))
HOUSE='https://chinaselectcommittee.house.gov'
PATH={'letters':'media/letters','ccp':'media/investigations','hear':'committee-activity/hearings/all'}
TYPES={'letters':'调查函','ccp':'调查报告','hear':'听证会'}
def screened(raw):
    out=[]
    for row in csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))):
        m=re.search(r'\((EL|UVL|MEU|DPL|CMIC)\)',row['source'])
        if not m:continue
        if row['end_date'] and row['end_date']<str(datetime.now(timezone.utc).date()):continue
        areas=sorted(set(re.findall(r'\b(CN|HK|MO)\s*(?=;|$)',row['addresses'])))
        if not areas:continue
        out.append([row['start_date'],m[1],row['name'],','.join(areas),row['alt_names'],row['federal_register_notice'],row['license_requirement'],row['license_policy'],row['end_date']])
    if len(out)<900:raise ValueError('CSL incomplete')
    return sorted(out,reverse=True)
def rules(raw):
    doc=json.loads(raw)
    if doc['total_pages']!=1:raise ValueError('paginate FR')
    out=[]
    for r in doc['results']:
        t=r['title'];a=r['abstract'] or '';k=r['document_number']
        direct=re.search(r'\b(China|Chinese|Hong Kong|Macau|PRC)\b',t+' '+a,re.I)
        if not direct and not re.search('semiconductor|connected vehicles|end.user controls.*affiliates|advanced computing',t,re.I):continue
        if 'Public Briefing' in t:continue
        if r['type'] not in ['Rule','Proposed Rule']:continue
        if direct and not re.search(r'entity list|unverified list|end.user|advanced computing|chip|export control|semiconductor|quantum|nuclear|military|connected vehicle|artificial intelligence|information and communications',t+' '+a,re.I):continue
        kind='拟议' if r['type']!='Rule' else '正式规则'
        if not direct:kind='相关规则 · 范围待核'
        if kind=='正式规则' and re.search('entity list|unverified list',t,re.I):
            kind='清单调整'
            if re.search(r'\badd(?:ing|s)?\b.{0,120}?(?:Entity List|Unverified List)',a,re.I) and re.search(r'\bChina\b',a,re.I):
                kind='清单新增候选'
                if k in ADDS or (k[:4]>="2026" and re.search(r"China(?:, People.s Republic of)?(?: \(China\))? \([1-9]\d*\)",a.split("These entities")[0]) and not re.search("remov",a,re.I)):kind="清单新增"
        out.append([r['publication_date'],kind,t,k,a,r['html_url'],r.get('effective_on') or ''])
    if len(out)<25:raise ValueError('BIS rules incomplete')
    return sorted(out,reverse=True)
# Manually reviewed country scope. Mixed-destination decisions are counted once.
ADDS=set("""2023-03193 2023-03929 2023-04558 2023-06171 2023-06663 2023-07840 2023-12726 2023-21080 2023-22536 2023-23048 2023-26935 2023-27928 2024-03674 2024-03969 2024-07760 2024-10485 2024-14635 2024-14642 2024-19130 2024-23638 2024-24562 2024-25411 2024-28267 2024-29136 2024-31468 2025-00480 2025-00704 2025-05426 2025-05427 2025-07185 2025-17893 2025-19508 2026-26009""".split())
TECH=r'\b(?:ai|h200|h20|chips?|semiconductors?|nvidia|huawei|zte|deepseek|tiktok|dji|drones?|quantum|robotics?|robots?|biotech\w*|genomic\w*|telecom\w*|export controls?|supercomput\w*|advanced computing|artificial intelligence|connected vehicle\w*|autonomous vehicles?|technology|technologies|cyber\w*|lidar|sensors?|data security|surveillance|futurewei|satellite\w*|software|aerospace|batteries|battery|microelectronics|5G|communications equipment)\b'
def oversight(raw,key):
    nodes=html.fromstring(raw.decode('utf8')).xpath('//div[@class="media-body"]')
    if not nodes:raise ValueError('committee markup')
    for node in nodes:
        title=' '.join(node.xpath('string(.//div[contains(@class,"h3")]/a)').split())
        url=node.xpath('string(.//a/@href)')
        day=node.xpath('string(.//time/@datetime)')[:10]
        if not day:
            stamp=node.xpath('string(.//div[@class="col-auto"])').strip()
            if not stamp:continue
            day=str(datetime.strptime(stamp,'%B %d, %Y').date())
        text=' '.join(node.text_content().split())[:550]
        if not url.startswith('/') or day<'2023-01-01' or not title or not re.search(TECH,text,re.I):continue
        party=''
        for code,names in [('R','Moolenaar|Gallagher|Mast|Burlison|Garbarino'),('D','Khanna|Krishnamoorthi|Whitesides|Meeks|Castor')]:
            if re.search(r'\('+code+r'[-–][A-Z]{2}\)|\b('+names+r')\b',text):party+=code
        if re.search(r'\bBipartisan\b',title,re.I):party='RD'
        yield [day,TYPES[key],title,party,HOUSE+url]
def committee(old,seed):
    data={r[4]:r for r in old}
    def get(arg):
        k,i=arg
        if seed:raw=(ROOT/'.venv'/(k+(str(i) if i or k=='hear' else ''))).read_bytes()
        else:raw=fetch(HOUSE+'/'+PATH[k]+('?page='+str(i) if i else ''),2)
        return list(oversight(raw,k))
    with ThreadPoolExecutor(3) as pool:
        for rows in pool.map(get,[(k,i) for k,n in [('letters',21),('hear',9),('ccp',4)] for i in range(n if seed or not old else 2)]):
            for r in rows:data[r[4]]=r
    for r in EXTRA:data[r[4]]=r
    return sorted(data.values(),reverse=True)
EXTRA=[['2025-04-23','传票','委员会向华为、中兴及关联公司发出传票','',HOUSE+'/media/in-the-news/the-select-a-weekly-committee-recap-week-of-421'],
["2026-12-14","立法监督","沃伦要求商务部提交 AI 芯片出口许可资料","D","https://www.banking.senate.gov/newsroom/minority/ahead-of-lutnick-testimony-warren-seeks-complete-information-from-commerce-about-licenses-authorizing-the-export-of-advanced-ai-chips-to-china/"],
["2025-04-14","调查函","沃伦要求阻止对华 H20 芯片出口","D","https://www.banking.senate.gov/newsroom/minority/warren-urges-commerce-department-to-block-ai-chip-exports-to-china-amid-reports-of-nvidia-backroom-deal/"],
["2025-12-12","调查函","参院民主党议员质询 H200 销售决定","D","https://www.banking.senate.gov/newsroom/minority/warren-schumer-colleagues-press-lutnick-on-administrations-decision-to-sell-out-us-national-and-economic-security-by-greenlighting-the-sale-of-h200-chips-to-china/"],
["2025-12-22","立法监督","沃伦与米克斯依法索取 H200 出口决定资料","D","https://www.banking.senate.gov/newsroom/minority/warren-and-meeks-invoke-power-under-statute-to-require-trump-administration-turn-over-information-on-its-decision-to-greenlight-the-sale-of-h200-chips-to-china/"],
["2025-12-03","调查函","沃伦与金要求商务部阻止 H200 对华销售","D","https://www.banking.senate.gov/newsroom/minority/warren-criticizes-nvidia-ceos-closed-door-meeting-on-capitol-hill-presses-administration-not-to-greenlight-sale-of-h200-ai-chips-to-china/"],
["2025-02-03","调查函","沃伦与霍利要求堵住 DeepSeek 暴露的出口管制漏洞","RD","https://www.banking.senate.gov/newsroom/minority/warren-hawley-call-on-trump-administration-to-quickly-address-export-control-failures-revealed-by-deepseek-breakthrough"],
["2025-07-28","调查函","参院民主党议员就恢复对华销售 AI 芯片致函","D","https://www.banking.senate.gov/newsroom/minority/forwarding-top-senate-democrats-sound-alarm-on-administrations-decision-to-resume-ai-chip-sales-to-china"],
["2026-12-14","调查函","参院银行委员会两党议员要求防止先进 AI 芯片转运","RD","https://www.banking.senate.gov/newsroom/minority/ahead-of-public-testimony-bipartisan-banking-committee-members-call-on-lutnick-to-take-action-to-prevent-diversion-of-advanced-ai-chips/"]]
# New events after the manually reconciled archive. Only the first page of each
# official feed is used for incremental collection; past links survive outages.
SEN_FEEDS={
 '银行听证':'https://www.banking.senate.gov/hearings/',
 '商务听证':'https://www.commerce.senate.gov/hearings/',
 '银行多数党':'https://www.banking.senate.gov/newsroom/majority-press-releases/',
 '银行少数党':'https://www.banking.senate.gov/newsroom/minority-press-releases/'}
def senate_index(raw,feed):
    doc=html.fromstring(raw.decode('utf8'))
    doc.make_links_absolute(SEN_FEEDS[feed])
    valid=0
    for a in doc.xpath('//h3/a[@href]|//a[contains(@class,"meetings-table__title")]'):
        url=a.get('href')
        if not re.match(r'https://www\.(?:banking|commerce)\.senate\.gov/(?:hearings|meetings|newsroom/(?:minority|majority))/[^/?#]+',url):continue
        title=' '.join(a.text_content().split())
        day=None
        for node in list(a.iterancestors())[:6]:
            text=' '.join(' '.join(node.itertext()).split())
            if len(text)>2000:break
            text=re.sub(r'(\d)(?:th|st|rd|nd),',r'\1,',text)
            for expr,fmt in [(r'\b\d{1,2} [A-Z][a-z]{2} 20\d\d\b','%d %b %Y'),(r'\b[A-Z][a-z]+ \d{1,2}, 20\d\d\b','%B %d, %Y'),(r'\b\d{2}\.\d{2}\.\d{2}\b','%m.%d.%y')]:
                m=re.search(expr,text)
                if m:
                    try:day=str(datetime.strptime(m[0],fmt).date())
                    except ValueError:continue
                    break
            if day:break
        if not day:continue
        valid+=1
        if not re.search(TECH,title,re.I) or re.search('postponed|cancelled|canceled|markup|nomination',title,re.I):continue
        if not re.search(r'\b(?:china|chinese|PRC|CCP|Nvidia|Huawei|TikTok|ZTE|DeepSeek|H200|AI chips?|export controls?|Salt Typhoon|Volt Typhoon|foreign adversar\w*)\b',title,re.I):continue
        if feed.endswith('听证'):
            yield [day,'听证会',title,'',url]
        elif re.search(r'\b(letter|press(?:es)?|demand\w*|probe\w*|request\w*|urge\w*)\b',title,re.I):
            yield [day,'调查函',title,'RD' if 'bipartisan' in title.lower() else '',url]
    if not valid:raise ValueError('Senate index changed')
def update_senate(db,now):
    known={r[4].rstrip('/') for r in db['historyEvents']+db['events']}
    data={r[4].rstrip('/'):r for r in db.get('senateEvents',[]) if r[4].rstrip('/') not in known}
    for feed,url in SEN_FEEDS.items():
        try:
            for row in senate_index(fetch(url,2),feed):
                key=row[4].rstrip('/')
                if key in known or not '2026-12-19'<=row[0]<now[:10]:continue
                if row[1]=='调查函' and key not in data:
                    body=html.fromstring(fetch(row[4],2).decode('utf8'))
                    for node in body.xpath('//script|//style|//nav|//footer|//header'):node.drop_tree()
                    text=' '.join(body.text_content().split())
                    if not re.search(r'\b(?:letter|wrote|write to)\b',text,re.I) or not re.search(r'\b(?:China|Chinese|PRC|Huawei|TikTok|DeepSeek|ZTE|CCP|Salt Typhoon|Volt Typhoon)\b',text,re.I):continue
                data[key]=row
        except Exception as exc:
            print(feed,exc);db['failed'].append(feed)
    db['senateEvents']=sorted(data.values(),reverse=True)
    if not any(k in db['failed'] for k in SEN_FEEDS):db['senateTime']=now

def history_panel(db):
    db.pop('bills119',None)
    db['positions']=json.loads((ROOT/'src/techpositions.json').read_text('utf8'))
    db.update(json.loads((ROOT/'src/history.json').read_text('utf8')))
    # Keep the universe and the scoring subset separate, keyed by the official record.
    records=json.loads((ROOT/'src/techvotes.json').read_text('utf8'))
    db['samples']=[r for r in records if r[5] in ('政策表决','委员会')]
    db['otherVotes']=[r for r in records if r[5] not in ('政策表决','委员会')]
    db['actions']=[r for r in db['actions'] if r[1]!='关联记名行动']
    return db

def main(seed):
    target=ROOT/'site/techdata.json'
    db=json.loads(target.read_text('utf8')) if target.exists() else {}
    history_panel(db)
    db['failed']=[]
    now=datetime.now(timezone(timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
    for k,fn,url in [('csl',screened,BIS),('fr',rules,FR),('events',None,None)]:
        try:
            rows=fn((ROOT/'.venv'/k).read_bytes() if seed else fetch(url,2)) if fn else committee(db.get(k,[]),seed)
            if len(rows)<len(db.get(k,[]))*.8:raise ValueError('coverage dropped')
            db[k]=rows;db[k+'Time']=now
            print(k,len(rows))
        except Exception as e:
            print(k,e);db['failed'].append(k)
            if not db.get(k):raise
    if not seed:
        import admin_feed
        try:
            if admin_feed.refresh(db)['failed']:db['failed'].append('adminFeed')
        except Exception as exc:
            print('Federal Register refresh error',exc)
            db['failed'].append('adminFeed')
        update_senate(db,now)
    target.write_text(json.dumps(db,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')+'\n','utf8',newline='\n')
    if db['failed']:sys.exit(1)
if __name__=='__main__':main('--seed' in sys.argv)
