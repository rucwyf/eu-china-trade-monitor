"""Noncommercial annual report stock index, restricted to public filing facts."""
from pathlib import Path
from urllib.request import Request,build_opener,HTTPCookieProcessor
from http.cookiejar import CookieJar
from urllib.parse import urlencode,urljoin
from zipfile import ZipFile
from io import BytesIO
from datetime import datetime,timezone,timedelta
from concurrent.futures import ThreadPoolExecutor
from defusedxml import ElementTree as ET
from lxml import html
import re,time,sys,json,unicodedata,logging,os
from laws import fetch
logging.getLogger("pdfminer").setLevel(logging.ERROR)
ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/'site/holdings.js'
HOUSE='https://disclosures-clerk.house.gov/public_disc/financial-pdfs/'
HOME='https://efdsearch.senate.gov/search/'
PREFIX='window.FILINGS='
YEAR=2025
def norm(name):
    return re.sub('[^a-z]','',unicodedata.normalize('NFKD',name).lower())
def date(raw):return datetime.strptime(raw,'%m/%d/%Y').date().isoformat()
def house_files(raw,people,year):
    with ZipFile(BytesIO(raw)) as z:
        records=ET.fromstring(z.read(f'{year}FD.xml'))
    aliases={'AS00':'Amata','IA02':'Arenholz','MD06':'Delaney','FL13':'Paulina Luna',
             'NJ12':'Coleman','PR00':'Hernandez Rivera','WA03':'Gluesenkamp Perez'}
    matched={}
    for r in records:
        kind=r.findtext('FilingType')
        if kind not in ('O','A') or r.findtext('Year')!=str(year):continue
        seat=r.findtext('StateDst') or ''
        last=norm(r.findtext('Last') or '')
        if not last:continue
        candidates=[x for x in people if x['role'] in ('众议员','非投票代表') and
                    (x['code']==seat or (x['code'] in ('GA06','GA07') and seat in ('GA06','GA07'))) and
                    (norm(x['last'])==last or (norm(aliases.get(seat,''))==last and
                     norm((r.findtext('First') or '').split(' ')[0]) in norm(x['name'])))]
        if len(candidates)!=1:continue
        x=candidates[0]
        if x.get('since','')>f'{year}-12-31':continue
        doc=r.findtext('DocID')
        if not doc or not doc.isdigit():continue
        matched.setdefault(x['id'],[]).append((date(r.findtext('FilingDate')),doc,kind))
    result={}
    for key,files in matched.items():
        if not any(f[2]=='O' for f in files):continue
        filed,doc,kind=max(files,key=lambda f:(f[0],f[2]=='A',f[1]))
        result[key]=dict(filed=filed,url=HOUSE+f'{year}/{doc}.pdf',amend=kind=='A',paper=doc.startswith('91'))
    return result

def money(text):
    text=re.sub(r'\s+',' ',text).replace('–','-').strip()
    m=re.fullmatch(r'\$([\d,]+)\s*-\s*\$([\d,]+)',text)
    if m:
        lo,hi=[int(a.replace(',','')) for a in m.groups()]
        if 0<lo<=hi:return '$'+format(lo,',')+' – $'+format(hi,',')
    if re.fullmatch(r'Over \$[0-9,]+',text,re.I):return text
    return ''

def symbol(t):
    t=t.upper().strip().replace('BRK-B','BRK.B').replace('BRK-A','BRK.A')
    if t=='GOOG?':return t
    return t if t not in ('NONE','PRIVATE','EIF','IRA','N/A','CASH','STOCK','NA','N A') and re.fullmatch(r'[A-Z]{1,5}(?:[.-][A-Z]{1,2})?',t) else ''

def stockrow(name,ticker,owner,value,page):
    value=money(value)
    name=' '.join(name.split()).strip(' -')
    if not value or not symbol(ticker) or not name:return
    if re.search(r'\b(ETF|index fund|call options?|put options?|mutual fund)\b',name,re.I):return
    return [symbol(ticker),name[:135],owner,value,page]

def house_rows(raw,year):
    import pdfplumber
    rows=[]
    with pdfplumber.open(BytesIO(raw)) as pdf:
        seen=False
        for page in pdf.pages:
            w=page.extract_words(x_tolerance=1.5,y_tolerance=2)
            page.close()
            if page.page_number==1:
                head=' '.join(t['text'] for t in w[:150])
                if f'filing year: {year}' not in head.lower() or 'status: member' not in head.lower():raise ValueError("unrecognized report")
            header=next((i for i,t in enumerate(w) if t['text'].lower()=='owner' and i+4<len(w) and w[i+1]['text'].lower()=='value' and w[i+2]['text'].lower()=='of' and w[i+3]['text'].lower()=='asset'),None)
            if header is None:
                if seen or page.page_number>1:break
                if 'None disclosed.' in head:seen=True
                continue
            seen=True
            own,val,inc=[w[header+i]['x0'] for i in (0,1,4)]
            if not 120<own<val<inc<490:raise ValueError('unrecognized columns')
            lines=[]
            for word in w[header+4:]:
                if not lines or abs(lines[-1][0]['top']-word['top'])>2:lines.append([])
                lines[-1].append(word)
            current=None
            for line in lines:
                def field(start,end):return ' '.join(a['text'] for a in line if start-2<=a['x0']<end-2)
                left=field(0,own)
                value=field(val,inc)
                tag=field(own,val)
                if '\0' in left:
                    if re.search(r' B: | C: | D: ',left):break
                    current=None
                    continue
                if current and current[2].endswith(('-', 'Over')) and re.fullmatch(r'\$[\d,]+',value):
                    current[2]+=' '+value
                elif re.fullmatch(r'(?:None|Over(?: \$[\d,]+)?|\$[\d,]+(?:\s*-\s*(?:\$[\d,]+)?)?)',value):
                    current=['',{'SP':'P','DC':'C','JT':'J','':'S'}.get(tag,'U'),value]
                if not current:continue
                current[0]+=' '+left
                if (('[ST]' in current[0]) or (year<=2017 and re.search(r'\([A-Z.\-]{1,6}\)$',current[0]) and not re.search(r'\b(?:bonds?|options?|trust|notes?|fund|ETF|call|put|LP)\b',current[0],re.I))) and money(current[2]):
                    asset=current[0].split('[ST]')[0].split('⇒')[-1].strip()
                    result=re.search(r'\(([A-Za-z.-]{1,9})\)\s*$',asset)
                    if result:
                        item=stockrow(asset[:result.start()],result[1],current[1],current[2],page.page_number)
                        if item:rows.append(item)
                    current=None
                elif re.search(r'\[[A-Z]{2,4}\]',current[0]) and '[ST]' not in current[0]:current=None
        if not seen:raise ValueError("asset schedule unavailable")
    return rows


# Only unambiguous name-only rows are mapped, and annotated separately.
ISSUERS={'AMERICAN AIRLS GROUP':'AAL','APPLE INC':'AAPL','AT&T INC':'T','AVGO':'AVGO',
    'BOEING CO':'BA','DELTA AIR LINES INC DEL':'DAL','DUPONT DE NEMOURS INC':'DD',
    'FORD MOTOR CO':'F','INTERNATIONAL BUSINESS MACHINES CORPORATION (IBM)':'IBM',
    'JPMORGAN CHASE CO.':'JPM','NEXTERA ENERGY, INC.':'NEE','PROCTOR & GAMBLE':'PG',
    'TARGET CORP':'TGT','THE COCA-COLA CO':'KO','TESLA INC':'TSLA'}
def senate_files(data,people,year):
    result={}
    for first,last,_,anchor,when in data:
        a=html.fromstring(anchor)
        path=a.get('href','')
        if not re.fullmatch('/search/view/annual/[0-9a-f-]{36}/',path) or f'Annual Report for CY {year}' not in a.text_content():continue
        matches=[x for x in people if x['role']=='参议员' and norm(last.split(',')[0])==norm(x['last']) and x.get('since','')<=f'{year}-12-31']
        if len(matches)>1:matches=[x for x in matches if norm(x['name']).startswith(norm(first.split()[0]))]
        if len(matches)!=1:continue
        key=matches[0]['id']
        entry=dict(filed=date(when),url=urljoin(HOME,path),amend='Amendment' in a.text_content())
        if key not in result or entry['filed']>result[key]['filed']:result[key]=entry
    return result

def senate_rows(raw,year):
    doc=html.fromstring(raw)
    if not any(f'Calendar {year}' in t.text_content() for t in doc.xpath('//h1')) or b'Part 3.' not in raw:raise ValueError('wrong report')
    rows=[]
    for tr in doc.xpath('//tr[td/div[normalize-space(.)="Stock"]]'):
        cells=tr.xpath('./td')
        if len(cells)<5 or 'Corporate Securities' not in cells[2].text_content():continue
        owner={'Self':'S','Spouse':'P','Joint':'J','Child':'C'}.get(cells[3].text_content().strip(),'U')
        tags=cells[1].xpath('.//strong')
        if not tags:continue
        title=' '.join(tags[0].text_content().split())
        m=re.match(r'^([A-Z.]{1,6})\s*-\s*(.+)',title)
        if m:tick,name=m.groups()
        elif title.upper()=='ALPHABET INC':
            tick,name='GOOG?','Alphabet Inc.（类别未注明）'
        elif title.upper() in ISSUERS:
            tick,name=ISSUERS[title.upper()],title+'（按名称匹配）'
        else:continue
        item=stockrow(name,tick,owner,cells[4].text_content(),0)
        if item:rows.append(item)
    return rows

class Senate:
    def __init__(self):
        self.cookies=CookieJar()
        self.opener=build_opener(HTTPCookieProcessor(self.cookies))
        url,page=self.request(HOME)
        token=html.fromstring(page).xpath('//input[@name="csrfmiddlewaretoken"]/@value')[0]
        self.request(url,dict(csrfmiddlewaretoken=token,prohibition_agreement='1'),url)

    def request(self,url,fields=None,ref=HOME):
        req=Request(url,data=urlencode(fields).encode() if fields else None,headers={
            'User-Agent':'TradeMonitor/1.0 (public noncommercial research; https://github.com/rucwyf/eu-china-trade-monitor)',
            'Referer':ref,'Origin':'https://efdsearch.senate.gov'})
        if url.endswith("/data/"):
            req.add_header("X-CSRFToken",next(c.value for c in self.cookies if c.name=="csrftoken"))
            req.add_header("X-Requested-With","XMLHttpRequest")
        with self.opener.open(req,timeout=45) as f:return f.geturl(),f.read()

    def search(self,year,types='[7]'):
        entries=[]
        for offset in range(0,1500,100):
            fields=dict(start=offset,length=100,draw=1,report_types=types,filer_types='[1]',submitted_start_date=f'01/01/{year+1} 00:00:00',submitted_end_date='',candidate_state='',senator_state='',office_id='',first_name='',last_name='')
            fields.update({'search[value]':'','search[regex]':'false','order[0][column]':4,'order[0][dir]':'desc'})
            result=json.loads(self.request(HOME+'report/data/',fields)[1])
            entries+=result['data']
            if len(entries)>=int(result['recordsFiltered']):break
        return entries



def selected(rows,house):
    result=[]
    for ticker,name,owner,value,page in rows:
        if re.search(r'\b(Fund|ETF|ETN|SPDR|PowerShares|iShares|mutual funds?)\b',name,re.I):continue
        if ticker in {'QQQ','TZA','FEMS','FNK','FYT','XLE','XLI','XLK','PKB','MLPI','SPY','MDY','PCY','FSSL','EIPI','IVV','SPYM','PTA'}:continue
        if len(ticker)==5 and ticker.endswith('X'):continue
        # Schedule A's owner field is optional. Empty does not prove sole ownership.
        if house and owner=='S':owner='U'
        result.append([ticker,name,owner,value,page])
    return result

def build(cache=None):
    people=json.loads((ROOT/'site/people.js').read_text('utf8')[len('window.PEOPLE='):].strip().rstrip(';'))['rows']
    now=datetime.now(timezone(timedelta(hours=8)))
    db=json.loads(FILE.read_text('utf8')[len(PREFIX):].strip().rstrip(';')) if FILE.exists() else {'years':{}}
    issues=[]
    years=[YEAR]
    if not cache and now.year-1>YEAR and now.month>=5:years=[now.year-1]
    for year in years:
        old=db['years'].get(str(year),{})
        reports={}
        def ingest(pair):
            mid,info=pair
            prev=old.get(mid)
            if prev and prev['url']==info['url'] and not prev.get('pending'):return prev
            if info.get('paper'):return dict(info,rows=[],note='纸质扫描报告，仅提供原件，未计入股票明细。')
            house=info['url'].startswith(HOUSE)
            try:
                if cache and house:
                    key=info['url'].split('/')[-1].split('.')[0]
                    rows=json.loads((cache/('out'+key)).read_text('utf8'))
                elif house:
                    time.sleep(.6)
                    rows=house_rows(fetch(info['url'],2),year)
                else:
                    if cache:raw=(cache/info['url'].split('/')[-2]).read_bytes()
                    else:
                        time.sleep(1)
                        raw=sen.request(info['url'])[1]
                    rows=senate_rows(raw,year)
                return dict(info,rows=selected(rows,house))
            except Exception as exc:
                print('Pending',mid,type(exc).__name__)
                if prev and not prev.get('pending'):return dict(prev,note='修订报告暂未能核验，保留原申报并等待下次检查。')
                return dict(info,rows=[],pending=True,note='识别或读取尚未完成，仅提供年报原件。')
        for chamber in ('众议院','参议院'):
            try:
                if chamber=='众议院':
                    raw=(cache/'idx25').read_bytes() if cache else fetch(HOUSE+str(year)+'FD.zip')
                    files=house_files(raw,people,year)
                else:
                    if cache:entries=json.loads((cache/'senall').read_text('utf8'))['data']
                    else:
                        sen=Senate()
                        entries=sen.search(year)
                    files=senate_files(entries,people,year)
                if not files:raise ValueError('empty annual index')
                with ThreadPoolExecutor(2 if chamber=='众议院' else 1) as pool:
                    reports.update(zip(files,pool.map(ingest,files.items())))
            except Exception as exc:
                print(chamber,type(exc).__name__)
                issues.append(chamber)
        if len(reports)<len(old)*.8:
            issues.append('年报覆盖下降')
        combined={**old,**reports}
        if combined:db['years'][str(year)]=dict(sorted(combined.items()))
    if not db['years']:raise ValueError('No annual filings')
    db.update(checked=now.strftime('%Y-%m-%d %H:%M'),issues=issues)
    for y,group in db['years'].items():
        print(y,'reports',len(group),'positions',sum(len(r['rows']) for r in group.values()),'pending',sum(bool(r.get('pending')) for r in group.values()))
    FILE.write_text(PREFIX+json.dumps(db,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')+';\n',encoding='utf8',newline='\n')
    if issues:sys.exit('Incomplete annual refresh: '+str(issues))

if __name__=='__main__':build()

