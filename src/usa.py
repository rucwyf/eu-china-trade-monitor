"""Public US tariff lines, chapter 99 references and independent time series."""
import argparse, datetime as dt, hashlib, io, json, re, subprocess, sys
from pathlib import Path
from lxml import html, etree

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'us.json'
NOW=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat()
ARCH='https://www.usitc.gov/harmonized_tariff_information/hts/archive/list'
PDF='https://hts.usitc.gov/reststop/file?release=currentRelease&filename='
WITS='https://wits.worldbank.org/API/V1/SDMX/V21/rest/data/DF_WITS_TradeStats_Tariff/A.{}.CHN.Total.AHS-WGHTD-AVRG/?format=JSON'
ETRX='https://etrxindex.com/series/etrx-cn.json'
SNAP='https://www.dutytrade.com'
FR='https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D=China&conditions%5Bagencies%5D%5B%5D=international-trade-administration&per_page=1000&order=newest'
CACHE=None

def fetch(name,url):
    if CACHE:return (CACHE/name).read_bytes()
    if not url.startswith('https://'):raise ValueError(url)
    return subprocess.check_output(['curl','--proto','=https','--compressed','--max-time','170','--connect-timeout','20','--retry','2','--retry-all-errors','-fsSL',url])

def clean(s):
    return ' '.join(re.sub('<[^>]+>','',s or '').split())

def archive(raw):
    tree=html.fromstring(raw.decode('utf8'))
    entries=[]
    for a in tree.xpath('//a[contains(@href,".json")]'):
        if not a.get('href').startswith('/sites/default/files/'):continue
        parent=a.getparent().getparent().getparent()
        label=clean(parent[0].text_content())
        date=dt.datetime.strptime(label.split('(')[-1].strip(')'),'%B %d, %Y').date().isoformat()
        sources=[]
        for item in parent.xpath('.//div[contains(@class,"field__item") and not(contains(@class,"field__items"))]'):
            links=item.xpath('.//a/@href')
            if links and links[0].startswith('https://'):
                sources.append([clean(item.text_content()),links[0]])
        entries.append(dict(version=label.split(' (')[0],date=date,url='https://www.usitc.gov'+a.get('href'),sources=sources))
    if not entries:raise ValueError('USITC archive not found')
    return entries

def tariff_lines(hts):
    stack=[];rates={};lines={};special={}
    for item in hts:
        code=item['htsno'].replace('.','')
        if code.startswith('99'):
            if len(code)==8:special[item['htsno']]=[clean(item['general']),clean(item['description'])]
            continue
        level=int(item['indent'] or 0)
        stack=stack[:level]+[clean(item['description']).strip(' :')]
        if not code or code[:2]>='98':continue
        rate=clean(item['general'])
        if rate:rates[code]=rate
        if len(code)!=10:continue
        rate=rate or rates.get(code[:8])
        if not rate:raise ValueError('Missing MFN '+code)
        lines[code]=[' › '.join(filter(None,stack)),rate]
    if not 18000<len(lines)<30000:raise ValueError('Unexpected number of tariff lines')
    return lines,special

def chapter():
    import pypdf
    pdf=pypdf.PdfReader(io.BytesIO(fetch('hts99.pdf',PDF+'Chapter%2099')))
    plain=[p.extract_text() for p in pdf.pages]
    def find(marker):
        return next(i for i,p in enumerate(plain) if marker in p)
    start=find('16. (a) Except as provided in headings 9903.82.01')
    stop=find('(k) Except as provided in heading 9903.85.68')
    later=find('(b) The rates of duty set forth in headings 9903.94.01')
    aircraft=find('(4) Unmanned aircraft without thermal imaging')
    labor=find('(b) As provided in heading 9903.05.86')
    end=find('(f) As provided in heading 9903.05.90')
    pages=[*range(start,stop+1),*range(later-1,aircraft+1),*range(labor,end+1)]
    layout='\n'.join(' '.join(l.split()) for i in pages for l in pdf.pages[i].extract_text(extraction_mode='layout').splitlines() if l.strip())
    return '\n'.join(plain),layout

def between(t,start,end):
    a=t.index(start)
    return t[a:t.index(end,a+len(start))]

def rules(plain,layout):
    # Keep the layout of HTS lists: ordinary text extraction merges adjacent codes.
    targets={}
    def mark(tag,block,table=True):
        if table:
            lines=[l for l in block.splitlines() if re.match(r'^\d{4}(?:[. ]|$)',l) and not l.startswith(('990','980'))]
            nums=[s.rstrip('.,;') for l in lines for s in l.split() if re.fullmatch(r'\d{4}(?:\.\d{2}(?:\.\d{2,4})?)?[,;.]?',s)]
        else:
            nums=re.findall(r'(?<!\d)\d{4}\.\d\d\.\d{2,4}(?!\d)',block)
        if not nums:raise ValueError('Empty code list '+tag)
        for raw in nums:
            code=raw.replace('.','')
            if code[:2]<'98':targets.setdefault(code,set()).add(tag)
    for tag,left,right in [
        ('M50','(i) Articles of aluminum:', '(vi) Derivative aluminum articles:'),
        ('M25','(vi) Derivative aluminum articles:', '(ix) Derivative aluminum articles:'),
        ('M15','(ix) Derivative aluminum articles:', '(xi) Derivative steel articles:'),
        ('M25','(xi) Derivative steel articles:', '(d) Headings 9903.82.04'),
        ('CAR','(b) The rates of duty set forth in headings 9903.94.01','(c) Heading 9903.94.02'),
        ('PART',"(g) Subject to a manufacturer",'(h) Heading 9903.94.06'),
        ('WOOD','(b) The rates of duty set forth in heading 9903.76.01','(c) Heading 9903.76.02'),
        ('FURN','(d) The rates of duty set forth in headings 9903.76.02','(g) Heading 9903.76.04'),
        ('TRUCK','(b) The rate of duty set forth in heading 9903.74.01','(c) Heading 9903.74.02'),
        ('BUS','(c) Heading 9903.74.02','(d) Heading 9903.74.03'),
        ('TPART','(i) Subject to a manufacturer','(j) Heading 9903.74.09'),
        ('CHIP','(b) For the purposes of this note, “semiconductor articles”','(c) Heading 9903.79.02'),
        ('RX','(c) The headings provided in subdivision (a) of this note and the defined terms','(i) “Pharmaceutical articles”'),
        ('UAS','(1) Unmanned aircraft, docking stations','(4) Unmanned aircraft without thermal imaging'),
        ('UAS25','(4) Unmanned aircraft without thermal imaging','(d) Headings 9903.08.23'),
        ('B','(b) As provided in heading 9903.05.86','(c) As provided in heading 9903.05.87'),
        ('D','(d) As provided in heading 9903.05.88','(e) As provided in heading 9903.05.89'),
        ('E','(e) As provided in heading 9903.05.89','(f) As provided in heading 9903.05.90')
    ]:mark(tag,between(layout,left,right))
    mark('C',between(layout,'(c) As provided in heading 9903.05.87','(d) As provided in heading 9903.05.88'),False)
    mark('QUARTZ',between(layout,'(a) Headings 9903.45.30','(b) Imported goods provided for under headings 9903.45.30'),False)
    mark('EX69',between(plain,'(vvv) (i) The U.S.','(www) The U.S.'),False)
    mark('EX70',between(plain,'(www) The U.S.','(21)(a) Except'),False)
    return targets

def make_products(hts,plain,layout,china):
    lines,spec=tariff_lines(hts)
    mapping={k.replace('.',''):v for k,v in re.findall(r'(\d{4}\.\d\d\.\d{2,4})\s+(9903\.\d\d\.\d\d)',china)}
    if len(mapping)<9800:raise ValueError('Incomplete USITC China schedule')
    targets=rules(plain,layout)
    for n in ('9903.45.40','9903.45.43','9903.45.44','9903.45.45','9903.45.46'):
        for key in re.findall(r'\b(?:2804|3818|8541)\.\d\d\.\d{2,4}\b',spec[n][1]):
            targets.setdefault(key.replace('.',''),set()).add('PV')
    for c in ['5503200025']:targets.setdefault(c,set()).add('FIBER')
    rates={}
    for n in set(mapping.values())|{'9903.05.31'}:
        rates[n]=float(re.search(r'([\d.]+)\s*%',spec[n][0])[1])
    for k,info in lines.items():
        tags=sorted(set().union(*(targets.get(k[:d],set()) for d in (4,6,8,10))))
        legal=mapping.get(k,mapping.get(k[:8],''))
        if k.startswith('84261900'):tags.append('CRANE')
        info.extend([legal,tags])
    if len([k for k in lines if lines[k][2]])<12000:raise ValueError('Incomplete 301 mapping')
    if rates.get('9903.05.31')!=12.5:raise ValueError('New global 301 tier requires review')
    if not all('CAR' in v[3] for k,v in lines.items() if k.startswith('870380')):raise ValueError('Vehicle coverage')
    relevant={k:v for k,v in spec.items() if k in rates or k.startswith(('9903.82','9903.74','9903.76','9903.94','9903.79','9903.45','9903.04.6','9903.08.2','9903.91','9903.05.9','9903.05.8','9903.88.69','9903.88.70','9903.55'))}
    return dict(lines=lines,rates=rates,legal=relevant,chinaDate=re.search(r'Last Updated ([^)]+)',china)[1])

def compare(now,old):
    a,s=tariff_lines(now);b,t=tariff_lines(old)
    diff=[]
    for k in sorted(set(a)|set(b)):
        if k not in a or k not in b or a[k][1]!=b[k][1]:
            diff.append([k,b.get(k,['',''])[1],a.get(k,['',''])[1],(a.get(k) or b[k])[0]])
    for k in sorted(set(s)|set(t)):
        if s.get(k)!=t.get(k) and k.startswith(('9903.','9902.')):
            before=t.get(k,['','']);after=s.get(k,['',''])
            diff.append([k,before[0],after[0],after[1] or before[1]])
    return diff



def series():
    data=json.loads(fetch('etrx.json',ETRX))
    monthly=[[k,round(v*100,4)] for k,v in data['history'] if k<=NOW[:7]]
    if len(monthly)<190 or monthly[-1][0]!=data['data_month']:raise ValueError('ETRX series')
    return monthly

def annual(country):
    root=etree.fromstring(fetch('wits2' if country=='EUN' else 'witsUS',WITS.format(country)),etree.XMLParser(resolve_entities=False,no_network=True))
    ids={x.get('id'):x.get('value') for x in root.findall('.//{*}SeriesKey/{*}Value')}
    if ids.get('REPORTER')!=country or ids.get('PARTNER')!='CHN' or ids.get('INDICATOR')!='AHS-WGHTD-AVRG':raise ValueError('Wrong series')
    a=sorted([[x.find('{*}ObsDimension').get('value'),round(float(x.find('{*}ObsValue').get('value')),4)] for x in root.findall('.//{*}Obs')])
    if len(a)<15:raise ValueError('Annual data')
    return a

def get_orders(db):
    page=fetch('dutytrade.html',SNAP+'/tools/us-adcvd').decode()
    path=re.search(r'/data/us-adcvd/[a-z0-9]+/manifest.json',page)[0]
    meta=json.loads(fetch('manifestD',SNAP+path))
    if db.get('orderDate','')>=meta['checkedOn']:return
    raw=fetch('orders.json',SNAP+path.replace('manifest','orders'))
    if hashlib.sha256(raw).hexdigest()!=meta['assets']['orders.json']['sha256']:raise ValueError('Order digest')
    orders={x['caseNumber']:[x['product'],x['orderDate'],x['hts'],x['scope']['document_number'],(x.get('review') or {}).get('document_number','')] for x in json.loads(raw)['orders'] if x['country']=='China'}
    if len(orders)<220:raise ValueError('Orders missing')
    db.update(orderDate=meta['checkedOn'],orders=orders,
              supplement={k:v for k,v in db.get('supplement',{}).items() if v[1]>meta['checkedOn']})

def notices(db):
    fields=['title','document_number','publication_date','docket_ids','html_url','full_text_xml_url']
    docs=json.loads(fetch('fr-fields.json',FR+''.join('&fields%5B%5D='+x for x in fields)))['results']
    merged={x[1]:x for x in db.get('notices',[])}
    supplement=dict(db.get('supplement',{}))
    flagged=dict(db.get('scopeAlerts',{}))
    for doc in docs:
        date=doc['publication_date'];no=doc['document_number'];title=clean(doc['title'])
        ids=re.findall(r'[AC]-570-\d{3}',' '.join(doc.get('docket_ids') or []))
        if not ids or date>NOW or date<'2026-01-01':continue
        merged[no]=[date,no,title,ids]
        if date>db.get('orderDate','') and re.search(r'\b(revocation|revoke|rescinding the order)\b',title,re.I):
            for k in ids:
                if k not in flagged or flagged[k][0]<date:flagged[k]=[date,no,title]
        if date>db.get('orderDate','') and re.search(r': (?:Amended .*? and )?(?:Antidumping|Countervailing) Duty (?:Order and Countervailing Duty |and Countervailing Duty )?Orders?$',title,re.I):
            if all(k in supplement for k in ids):continue
            link=doc.get('full_text_xml_url') or ''
            codes=[]
            if link.startswith('https://www.federalregister.gov/documents/full_text/xml/'):
                try:
                    xml=fetch(no+'.xml',link).decode()
                    codes=sorted(set(re.findall(r'\b\d{4}\.\d\d\.\d{2,4}\b',xml)))
                except (OSError,subprocess.SubprocessError):pass
            for k in ids:supplement[k]=[re.split(' from ',title,flags=re.I)[0],date,[s.replace('.','') for s in codes],no,'']
    if not docs or not merged:raise ValueError('No Federal Register data')
    db.update(notices=sorted(merged.values(),reverse=True)[:1000],supplement=supplement,
              scopeAlerts={k:v for k,v in flagged.items() if v[0]>db.get('orderDate','')})

def schedule(db,backfill=False):
    entries=archive(fetch('archive.html',ARCH))
    latest=entries[0]
    if latest['date']<db.get('date',''):raise ValueError('Stale HTS')
    if not backfill and db.get('version')==latest['version']:return
    def read(entry):
        ver=entry['version'].split()[-1]
        return json.loads(fetch('hts'+(ver if ver.isdigit() else '0')+'.json',entry['url']).decode('utf-8-sig'))
    curr=read(latest)
    if CACHE and (CACHE/'layout.txt').exists():
        plain,layout=[(CACHE/f).read_text('utf8') for f in ('hts99.txt','layout.txt')]
        china=(CACHE/'china.txt').read_text('utf8')
    else:
        import pypdf
        plain,layout=chapter()
        china='\n'.join(p.extract_text() for p in pypdf.PdfReader(io.BytesIO(fetch('china.pdf',PDF+'China%20Tariffs'))).pages)
    if 'Revision' in latest['version'] and latest['version'].split('HTS ')[1]+' ('+latest['version'][:4]+')' not in plain[:3000]:
        raise ValueError('HTS and Chapter 99 versions differ')
    result=make_products(curr,plain,layout,china)
    for key,old in db.get('legal',{}).items():
        if key.startswith(('9903.82.', '9903.74.', '9903.76.', '9903.94.', '9903.79.', '9903.45.', '9903.04.6', '9903.08.2', '9903.55.')):
            new=result['legal'].get(key)
            if not new or new[0]!=old[0]:
                raise ValueError('Review sector labels and rules for '+key)
    # Intern description components shared by many statistical suffixes.
    names={}
    for value in result['lines'].values():
        value[0]=[names.setdefault(s,len(names)) for s in value[0].split(' › ')]
    result['names']=list(names)
    past={x['version']:x for x in db.get('changes',[])}
    for i,entry in enumerate(entries[:-1]):
        if not backfill and entry['version'] in past:break
        prev=read(entries[i+1])
        entry['diff']=compare(curr,prev)
        past[entry['version']]=entry
        curr=prev
    result.update(version=latest['version'],date=latest['date'],changes=sorted(past.values(),key=lambda x:x['date'],reverse=True)[:40])
    db.update(result)

def main():
    global CACHE
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--backfill',action='store_true')
    parser.add_argument('--refresh-baseline',action='store_true',help='Optionally replace the historical order index before replaying official updates')
    args=parser.parse_args();CACHE=args.cache
    db=json.loads(OUT.read_text('utf8')) if OUT.exists() else {}
    checks=db.setdefault('checks',{});warnings=[]
    jobs=[('HTS',lambda:schedule(db,args.backfill))]
    if args.refresh_baseline or not db.get('orders'):
        jobs.append(('AD/CVD',lambda:get_orders(db)))
    jobs.extend([('FR',lambda:notices(db)),('ETRX',series),('EUN',lambda:annual('EUN')),('USA',lambda:annual('USA'))])
    for label,job in jobs:
        try:
            value=job()
            if value:
                if db.get(label) and value[-1][0]<db[label][-1][0]:raise ValueError('Stale data')
                db[label]=value
            if not CACHE:checks[label]=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
        except Exception as err:
            if not OUT.exists() or CACHE:raise
            warnings.append(label)
            print('::warning::',label,str(err)[:180])
    db['warnings']=warnings
    tmp=OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps(db,ensure_ascii=False,separators=(',',':'))+'\n','utf8')
    tmp.replace(OUT)
    print(db['version'],len(db['lines']),len(db['orders']),len(db['notices']),db['ETRX'][-1],db['EUN'][-1])

if __name__=='__main__':main()
