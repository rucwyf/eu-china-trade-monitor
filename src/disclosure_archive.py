"""One-time backfill of current members' prior filings. Never persist source PDFs or account text."""
import json,re,sys,time,os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import holdings as h
import trades as t

def load(name):
    return json.loads((h.ROOT/'site'/(name+'.js')).read_text('utf8').split('=',1)[1].strip()[:-1])

def roster(year,chamber):
    people=load('people')['rows']
    out=[]
    for person in people:
        if person['role'] not in ('众议员','非投票代表','参议员'):continue
        for a,b,role,seat in terms.get(person['id'],[]):
            if chamber!=role or a>f'{year}-12-31' or b<=f'{year}-01-03':continue
            out.append(dict(person,code=seat,role='参议员' if role=='sen' else '众议员',since=min(start for start,_,_,_ in terms[person['id']])))
            break
    return out

def index_sen(sen,lo,hi,kind):
    out=[]
    for start in range(0,20000,100):
        fields=dict(start=start,length=100,draw=1,report_types=kind,filer_types='[1]',
            submitted_start_date=f'01/01/{lo} 00:00:00',submitted_end_date=f'12/31/{hi} 23:59:59',
            candidate_state='',senator_state='',office_id='',first_name='',last_name='')
        fields.update({'search[value]':'','search[regex]':'false','order[0][column]':4,'order[0][dir]':'desc'})
        data=json.loads(sen.request(h.HOME+'report/data/',fields)[1])
        out+=data['data']
        if len(out)>=int(data['recordsFiltered']) or not data['data']:return out
        time.sleep(.5)
    raise ValueError('pagination limit')

def legacy(texts):
    # Only explicit symbols immediately followed by the transaction type and two dates.
    out=[]
    for i,text in enumerate(texts,1):
        for m in re.finditer(r'(?:^|\n)([^\n]{0,110}?)\(([A-Za-z.-]{1,6})\)\s+(P|S|E)(\s*\(partial\))?\s+(\d+/\d+/\d{4})\s+\d+/\d+/\d{4}\s+(\$[\d,]+\s*-\s*\$[\d,]+)',text):
            if re.search(r'\b(fund|option|bond|ETF|ETN|put|call|trust)\b',m[1],re.I):continue
            if m[2].upper() in ('EIF','IRA','LLC','NYSE','NASDAQ','MUTUAL','TRUST','NA'):continue
            owner={'SP':'P','JT':'J','DC':'C'}.get(m[1].strip().split(' ')[0],'U')
            act={'P':'buy','S':'partial' if m[4] else 'sell','E':'exchange'}[m[3]]
            row=t.make_row(m[2],'',owner,h.date(m[5]),act,h.money(m[6]),i,None,'')
            if row:out.append(row)
    return out

def build(group):
    role,low,high=group.split('-')
    lo,hi=int(low),int(high)
    house=role=='rep'
    root=Path('archive-output');root.mkdir(exist_ok=True)
    target=root/(group+'.json')
    db=json.loads(target.read_bytes()) if target.exists() else dict(years={},reports={})
    retry=os.getenv('BACKFILL_RETRY')=='true'
    if retry:
        if not target.exists():raise ValueError('missing prior output')
        for key,report in list(db['reports'].items()):
            if report.get('paper'):continue
            # Earlier PDF forms use mixed-case ticker fonts. Check January filings
            # again so continuing members' December trades survive a term boundary.
            if (house and report['filed']<'2019') or (int(report['filed'][:4])%2 and report['filed'][5:7]<'04'):
                report['pending']=True
    if not house:
        sen=h.Senate()
        annual=[] if retry else index_sen(sen,lo+1,hi+1,'[7]')
        ptr=[] if retry else index_sen(sen,lo,hi,'[11]')
        print('Senate indexes',len(annual),len(ptr),flush=True)
    for year in range(hi,lo-1,-1):
        members=roster(year,role)
        if house:
            raw=h.fetch(h.HOUSE+str(year)+'FD.zip',3)
            positions=h.house_files(raw,members,year) if year<2025 else {}
            reports=t.house_index(raw,members,year)
            # Early unstructured and scanned reports are kept as links only.
            for v in positions.values():
                if not v['url'].split('/')[-1].startswith('10'):v['paper']=True
        else:
            positions=h.senate_files(annual,members,year) if year<2025 else {}
            reports=t.senate_index([r for r in ptr if r[-1].endswith(str(year))],members)
        if retry and not house:
            positions={mid:{k:r[k] for k in ('filed','url','amend') if k in r} for mid,r in db['years'].get(str(year),{}).items() if r.get('pending')}
            reports={key:{k:v for k,v in r.items() if k not in ('pending','rows')} for key,r in db['reports'].items() if r['filed'][:4]==str(year) and r.get('pending')}
        persons={m['id']:m for m in members}
        reports={k:v for k,v in reports.items() if v['filed']>=persons[v['mid']]['since'] and v['filed'][:4]==str(year)}
        if year==2026:
            current=load('trades')['reports']
            reports={k:v for k,v in reports.items() if k not in current or v['filed']<'2026-04-01'}
        def download(job):
            kind,key,v=job
            if v.get('paper'):return job,None
            try:
                time.sleep(.3 if house else (1.2 if retry else .65))
                return job,h.fetch(v['url'],2) if house else sen.request(v['url'])[1]
            except Exception:return job,None
        jobs=[]
        for kind,index in [('annual',positions),('ptr',reports)]:
            dest=db['years'].setdefault(str(year),{}) if kind=='annual' else db['reports']
            for key,v in index.items():
                if key in dest and not dest[key].get('pending'):continue
                jobs.append((kind,key,v))
        def save():
            target.write_text(json.dumps(db,separators=(',',':'),ensure_ascii=False),'utf8')
        print(group,year,len(positions),len(reports),'to check',len(jobs),flush=True)
        with ThreadPoolExecutor(3 if house else 1) as pool:
            for idx,((kind,key,v),raw) in enumerate(pool.map(download,jobs)):
                try:
                    if v.get('paper'):rows=[]
                    elif not raw:raise ValueError('unavailable')
                    elif kind=='annual':
                        rows=h.selected(h.house_rows(raw,year) if house else h.senate_rows(raw,year),house)
                    else:
                        if house:
                            texts=t.pages(raw)
                            rows=t.house_trades(texts)
                            if not rows and year<=2019:rows=legacy(texts)
                        else:rows=t.senate_trades(raw)
                        rows=[r for r in rows if max('2012-01-01',persons[v['mid']]['since'])<=r[3]<=min(v['filed'],'2025-12-31')]
                    item=dict(v,rows=rows)
                except Exception:
                    previous=(db['years'][str(year)] if kind=='annual' else db['reports']).get(key)
                    if previous and previous.get('rows'):
                        item={k:v for k,v in previous.items() if k!='pending'}
                    else:item=dict(v,rows=[],pending=True)
                if kind=='annual':db['years'][str(year)][key]=item
                elif year<2026 or item['rows']:db['reports'][key]=item
                if idx%100==99:save()
        for record in db['reports'].values():
            if record['filed'][:4]==str(year) and record['rows']:record.pop('pending',None)
        save()
        for name,items in [('annual',db['years'][str(year)]),('PTR',db['reports'])]:
            print(year,name,len(items),sum(len(v['rows']) for v in items.values()),'pending',sum(bool(v.get('pending')) for v in items.values()),flush=True)

if __name__=='__main__':
    terms=json.loads((h.ROOT/'src/disclosure_terms.json').read_bytes())
    build(sys.argv[1])
