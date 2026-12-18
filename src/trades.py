"""Public noncommercial PTR index. Keep actual trade dates separate from filing dates."""
import json,re,time,sys
from datetime import datetime,timezone,timedelta
from urllib.parse import urljoin
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import holdings as h
from lxml import html
FILE=h.ROOT/'site/trades.js'
PREFIX='window.TRADES='
PTR=h.HOUSE.replace('financial-pdfs','ptr-pdfs')
BASE=2025
def pages(raw):
    import pypdfium2 as pdf
    with pdf.PdfDocument(raw) as doc:
        return [p.get_textpage().get_text_bounded().replace('\r','') for p in doc]

def compact(s):return ' '.join(s.split())
def expiry(text):
    for fmt in ('%Y-%m-%d','%m/%d/%Y','%m/%d/%y','%b %d %Y','%B %d %Y'):
        try:return datetime.strptime(text.replace(',','').replace('.',''),fmt).date().isoformat()
        except ValueError:pass
    return ''

def option(text):
    side=re.search(r'\b(call|put)s?\b',text,re.I)
    strike=re.search(r'(?:strike(?: price)?(?: of)?[: ]*|(?:call|put)\s+)\$?(\d+(?:\.\d+)?)',text,re.I)
    if not strike and re.search('expir|exp ',text,re.I):strike=re.search(r'\$(\d+(?:\.\d+)?)',text)
    exp=re.search(r'(?:expir\w*|exp\.?)(?: date)?(?: of| on)?[: ]*(\d{4}-\d\d-\d\d|\d{1,2}/\d{1,2}/(?:\d{4}|\d\d)|[a-z]+\.? \d{1,2},? \d{4})',text,re.I)
    qty=re.search(r'\b([\d,]+) (?:call|put)(?:s| options?)\b',text,re.I)
    return [side[1][0].upper() if side else '?',str(float(strike[1])).removesuffix('.0') if strike else '',
            expiry(exp[1]) if exp else '',qty[1].replace(',','') if qty else '']

def action_flag(text):
    if re.search(r'\b(merger|spinoff|spin-off|acquisition of)\b',text,re.I):return 'corporate'
    if re.search(r'\bexercis(?:e|ed|ing)\b',text,re.I):return 'exercise'
    if re.search(r'\b(donat\w+|gift\w*|contribution|transfer\w*)\b',text,re.I):return 'transfer'
    if re.search(r'\b(wrote|written|sold to open|sell to open)\b',text,re.I):return 'write'
    if re.search(r'\b(expired|expiration without)\b',text,re.I):return 'expired'
    return ''

def make_row(ticker,name,owner,day,action,amount,page,opts,flag):
    tick=h.symbol(ticker)
    if not tick or not action or not day or not amount:return
    if not opts and not h.selected([[tick,name,owner,amount,page]],False):return
    if not opts and re.search(r'\b(ETF|ETFs|ETN|mutual fund|cash sweep)\b',name,re.I):return
    return [tick,name[:125],owner,day,action,amount,page,*(opts or ['']*4),flag]

ROW=re.compile(r'\[([A-Z]{2,4})\]\s*(P|S|E)(\s*\(partial\))?\s+(\d{1,2}/\d{1,2}/\d{4})\s+(?:\d{1,2}/\d{1,2}/\d{4}\s+)?((?:\$[\d,]+\s*-\s*\$[\d,]+)|(?:Over\s+\$[\d,]+)|(?:\$[\d,]+(?:\.\d{1,2})?))',re.I)
def house_trades(texts):
    rows=[]
    # Strip repeated page headings. Keep the page of the asset, including wrapped rows.
    blocks=[]
    for text in texts:
        text=re.sub(r'Filing ID #\d+','',text)
        text=re.split(r'\$200\?',text,maxsplit=1)[-1]
        blocks.append(text.split('* For the complete')[0])
    raw='\f'.join(blocks)
    if not raw.strip():raise ValueError('scan')
    found=list(ROW.finditer(raw))
    for i,m in enumerate(found):
        if m[1] not in ('ST','OP'):continue
        before=raw[found[i-1].end() if i else 0:m.start()]
        # Never publish description, account or trust fields.
        lines=[a.strip() for a in before.splitlines() if a.strip()]
        start=max((j+1 for j,l in enumerate(lines) if re.match(r'^(?:F S|S O|D|L|C):',l)),default=0)
        left=compact(' '.join(lines[max(len(lines)-4,start):]))
        left=re.sub(r'^\d{8,12}\s+','',left)
        match=re.search(r'\(([A-Za-z.\-]{1,9})\)\s*$',left)
        if not match:continue
        owner=next(({'SP':'P','DC':'C','JT':'J'}[a[1]] for line in reversed(lines[start:]) if (a:=re.match(r'^(?:\d+ )?(SP|DC|JT) ',line))), 'U')
        ticker=match[1]
        # PDF descriptions can continue on the next line. Use the symbol, not the
        # leading text, for company display when a separate security name is absent.
        end=found[i+1].start() if i+1<len(found) else len(raw)
        rest=raw[m.end():end]
        if re.search(r'F S:\s*Deleted',rest):continue
        desc=re.search(r'(?:^|\n)D:\s*([^\n]+(?:\n(?:\d{1,2}/\d{1,2}/\d{2,4}\.?|date of [^\n]+))?)',rest)
        note=compact(desc[1]) if desc else ''
        flag=action_flag(note)
        act={'P':'buy','S':'partial' if m[3] else 'sell','E':'exchange'}[m[2]]
        opts=option(note) if m[1]=='OP' else None
        row=make_row(ticker,'',owner,h.date(m[4]),act,h.money(m[5]) or m[5],raw.count('\f',0,m.start())+1,opts,flag)
        if row:rows.append(row)
    return rows

def senate_trades(raw):
    tree=html.fromstring(raw)
    if not tree.xpath('//table//th[contains(.,"Ticker")]'):raise ValueError('missing table')
    rows=[]
    for tr in tree.xpath('//tbody/tr'):
        c=[compact(td.text_content()) for td in tr.xpath('./td')]
        if len(c)!=9 or c[5] not in ('Stock','Stock Option'):continue
        action={'Purchase':'buy','Sale (Full)':'full','Sale (Partial)':'partial','Sale':'sell','Exchange':'exchange'}.get(c[6])
        owner={'Self':'S','Joint':'J','Spouse':'P','Child':'C'}.get(c[2],'U')
        opt=option(c[4]+' '+c[8]) if c[5]=='Stock Option' else None
        r=make_row(c[3],c[4].split('Option Type:')[0].strip(),owner,h.date(c[1]),action,h.money(c[7]),0,opt,action_flag(c[8]))
        if r:rows.append(r)
    return rows

def house_index(raw,people,year):
    with h.ZipFile(h.BytesIO(raw)) as z:doc=h.ET.fromstring(z.read(str(year)+'FD.xml'))
    out={}
    for r in doc:
        if r.findtext('FilingType')!='P':continue
        last=h.norm(r.findtext('Last',''));district=r.findtext('StateDst')
        candidates=[p for p in people if p.get('last') and (p['code']==district and h.norm(p['last'])==last or
                    (p['code'],district,last) in [('MD06','MD06','delaney'),('GA07','GA06','mccormick')] and last in h.norm(p['name']) or
                    p['id']=='H001082' and district=='OK01' and last=='hern')]
        if len(candidates)!=1:continue
        key=r.findtext('DocID')
        if not key.isdigit():continue
        out[key]=dict(mid=candidates[0]['id'],filed=h.date(r.findtext('FilingDate')),url=PTR+str(year)+'/'+key+'.pdf',paper=not key.startswith('20'))
    return out

def senate_index(data,people):
    out={}
    for first,last,_,anchor,filed in data:
        a=html.fromstring(anchor);path=a.get('href','')
        if not re.fullmatch(r'/search/view/(ptr|paper)/[0-9a-f-]{36}/',path):continue
        cand=[x for x in people if x['role']=='参议员' and h.norm(last.split(',')[0])==h.norm(x['last'])]
        if len(cand)>1:cand=[x for x in cand if h.norm(x['name']).startswith(h.norm(first.split()[0]))]
        if len(cand)!=1:continue
        key=path.split('/')[-2]
        label=a.text_content()
        original=re.search(r'for (\d+/\d+/\d+)',label)
        out[key]=dict(mid=cand[0]['id'],filed=h.date(filed),url=urljoin(h.HOME,path),paper='/paper/' in path,
                      original=h.date(original[1]) if original else '',amend='Amendment' in label)
    return out



def base_options(mid,report):
    # Manually reconciled year-end contracts. Never split a combined value among series.
    doc=report['url'].split('/')[-1].split('.')[0]
    if doc=='10075701':
        entries=[('GOOGL',1,150,150),('AMZN',2,150,120),('AAPL',2,None,100),('NVDA',5,80,100),('TEM',6,20,None),('VST',6,50,None)]
        for k,page,old,new in entries:
            if old:yield [mid,k,'P','C',str(old),'2026-01-16','50',page]
            if new:yield [mid,k,'P','C',str(new),'2027-01-15','20',page]
    elif doc=='10074410':
        yield [mid,'MSFT','J','C','325','2026-06-18','',7]
    elif report['url'].endswith('/d5b10a7a-5b87-4bac-b9d5-169ef0498fe9/'):
        for tick,strike,exp in [('BATRK','37.45','2030-12-11'),('LLYVK','33.97','2030-12-08'),('LLYVK','45.33','2027-12-10'),('LLYVK','20.03','2027-12-10')]:
            yield [mid,tick,'P','?',strike,exp,'',0]

def build(cache=None):
    now=datetime.now(timezone(timedelta(hours=8)))
    start=str(BASE+1)+'-01-01'
    roster=json.loads((h.ROOT/'site/people.js').read_text('utf8')[14:].strip()[:-1])['rows']
    annual=json.loads(h.FILE.read_text('utf8')[len(h.PREFIX):].strip()[:-1])['years'][str(BASE)]
    prev=json.loads(FILE.read_text('utf8')[len(PREFIX):].strip()[:-1]) if FILE.exists() else {}
    old={} if cache else prev.get('reports',{})
    issues=[]
    records={}
    def ingest(item):
        key,meta=item
        if meta['paper']:return dict(meta,rows=[])
        saved=old.get(key)
        if saved and saved['filed']==meta['filed'] and not saved.get('pending'):return dict(meta,rows=saved['rows'])
        try:
            if meta['url'].startswith(PTR):
                if cache:text=json.loads((cache/('t'+key)).read_text('utf8'))
                else:
                    time.sleep(.5)
                    text=pages(h.fetch(meta['url'],2))
                rows=house_trades(text)
            else:
                if cache:raw=(cache/key).read_bytes()
                else:
                    time.sleep(.85)
                    raw=sen.request(meta['url'])[1]
                rows=senate_trades(raw)
            return dict(meta,rows=[r for r in rows if start<=r[3]<=meta['filed']])
        except Exception as e:
            print('PTR pending',key,type(e).__name__)
            return dict(meta,rows=[],pending=True)
    for source in ('众议院','参议院'):
        try:
            if source=='众议院':
                index={}
                for y in range(BASE+1,now.year+1):
                    raw=(cache/'index').read_bytes() if cache else h.fetch(h.HOUSE+str(y)+'FD.zip')
                    index.update(house_index(raw,roster,y))
            else:
                if cache:data=json.loads((cache/'sen').read_text('utf8'))
                else:
                    sen=h.Senate()
                    data=sen.search(BASE,'[11]')
                index=senate_index(data,roster)
            if not index:raise ValueError('no index')
            # PDFium and the Senate session both require sequential access.
            for key,meta in index.items():records[key]=ingest((key,meta))
        except Exception as exc:
            issues.append(source)
            print(source,type(exc).__name__)
    if not records and not old:raise ValueError('no reports')
    db=dict(base=BASE,checked=now.strftime('%Y-%m-%d %H:%M'),issues=issues,
            options=[o for mid,r in annual.items() for o in base_options(mid,r)],
            reports=dict(sorted({**old,**records}.items())))
    FILE.write_text(PREFIX+json.dumps(db,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')+';\n',encoding='utf8',newline='\n')
    print('PTR reports',len(db['reports']),'pending',sum(bool(r.get('pending')) for r in db['reports'].values()))
    if issues:sys.exit('Source missing: '+str(issues))

if __name__=='__main__':build()

