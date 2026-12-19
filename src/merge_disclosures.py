"""Merge the public, structured outputs of disclosure-archive.yml, without source files."""
import json,re,sys
from pathlib import Path
from collections import Counter
from urllib.parse import urlsplit
import holdings as h

def seat_for(terms,mid,year,report):
    link=urlsplit(report['url'])
    if link.scheme!='https' or link.hostname not in ('disclosures-clerk.house.gov','efdsearch.senate.gov'):
        raise ValueError('unknown source')
    role='sen' if link.hostname.startswith('efdsearch.') else 'rep'
    return next((seat for a,b,ch,seat in terms.get(mid,[]) if ch==role and
                 a<=str(year)+'-12-31' and b>str(year)+'-01-03'),None)

def clean(r,annual):
    if r.get('paper') or r.get('pending'):
        r['rows']=[]
        return
    out=[]
    for row in r['rows']:
        if len(row)!=(5 if annual else 12) or not h.symbol(row[0]):continue
        if annual and re.search(r'\b(?:checking|account|bond|description|credit union|certificate of deposit|municipal income|income trust|etf|mutual fund|money market|govt bond)\b|\* asset|S b: t cHedule',row[1],re.I):continue
        if not annual:
            if not '2012-01-01'<=row[3]<=min(r['filed'],'2025-12-31'):continue
            if row[4] not in ('buy','sell','partial','full','exchange'):continue
        # Remove any line where a PDF column may contain a field from an unrelated account.
        if re.search(r'[\x00-\x1f]|(?:\d[ -]?){8,}|@|account\s*#|subholding|filing status|owner value',row[1],re.I):continue
        out.append(row)
    r['rows']=out

def main(root,partial=False):
    terms=json.loads((h.ROOT/'src/disclosure_terms.json').read_bytes())
    years,reports={},{}
    files=sorted(root.rglob('*.json'))
    if not partial and len(files)!=10:raise ValueError('expected ten archive shards')
    for file in files:
        data=json.loads(file.read_bytes())
        for year,items in data['years'].items():
            if not items or int(year)>=2025:continue
            for mid,r in items.items():
                seat=seat_for(terms,mid,year,r)
                if not seat:continue
                clean(r,True)
                r['seat']=seat
                old=years.setdefault(year,{}).get(mid)
                if not old or old['filed']<r['filed']:years[year][mid]=r
        for key,r in data['reports'].items():
            seat=seat_for(terms,r['mid'],r['filed'][:4],r)
            if not seat:continue
            clean(r,False)
            r.update(historical=True,seat=seat)
            reports[key]=r
    years={k:v for k,v in years.items() if any(r['rows'] for r in v.values())}
    obj={'years':years,'reports':reports}
    text=json.dumps(obj,ensure_ascii=False,separators=(',',':'),sort_keys=True).replace('<',r'\u003c')
    (h.ROOT/'site/stockhistory.js').write_text('window.STOCKHISTORY='+text+';\n','utf8',newline='\n')
    print('annual:',sorted((y,sum(len(r['rows']) for r in items.values())) for y,items in years.items()))
    print('trades:',sorted(Counter(t[3][:4] for r in reports.values() for t in r['rows']).items()))

if __name__=='__main__':main(Path(sys.argv[1]),'--partial' in sys.argv)
