"""Read official Census merchandise archives and Eurostat Comext monthly imports."""
import csv, io, json, re, subprocess, sys, zipfile
from collections import defaultdict
from pathlib import Path

CENSUS='https://www.census.gov/trade/downloads/{}/Merch/im_m/IMDB{}.ZIP'
EU='https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/DS-045409?freq=M&reporter=EU27_2020&partner=CN&flow=1&indicators=VALUE_IN_EUROS&time='
ROOT=Path(__file__).resolve().parents[1]

def fetch(url):
    return subprocess.check_output(['curl','--proto','=https','--compressed','-fsSL','--connect-timeout','18','--max-time','160','--retry','2',url])

def census(month):
    data=fetch(CENSUS.format(month[:4],month[2:].replace('-','')))
    z=zipfile.ZipFile(io.BytesIO(data))
    names={Path(i).name.lower():i for i in z.namelist()}
    rows=defaultdict(lambda:[0,0,0])
    target=month.replace('-','').encode()
    with z.open(names['imp_detl.txt']) as f:
        for r in f:
            if r[10:14]!=b'5700':continue
            if r[22:28]!=target:raise ValueError(str(r[:28]))
            code=r[:10].decode()
            values=rows[code]
            for i in range(3):values[i]+=int(r[73+i*15:88+i*15])
    control=next(r for r in z.read(names['imp_cty.txt']).splitlines() if r.startswith(b'5700'))
    sums=list(map(sum,zip(*rows.values())))
    if sums!=[int(control[55+i*15:70+i*15]) for i in range(3)] or len(rows)<6000:
        raise ValueError((sums,control[:100]))
    print('Census',month,len(rows),sums,sums[2]/sums[0],flush=True)
    return {k:v for k,v in rows.items() if any(v)}

def comext(month):
    j=json.loads(fetch(EU+month))
    dim={k.lower():v['category']['index'] for k,v in j['dimension'].items()}
    if dim['time']!={month:0} or dim['partner']!={'CN':0} or sum(n>1 for n in j['size'])!=1:
        raise ValueError(j['size'])
    amounts={code:j['value'][str(i)] for code,i in dim['product'].items() if str(i) in j['value']}
    lines={k:v for k,v in amounts.items() if len(k)==8 and k.isdigit() and v}
    if len(lines)<4000:raise ValueError(len(lines))
    print('Comext',month,len(lines),sum(lines.values()),amounts.get('TOTAL'),flush=True)
    return [j['updated'],amounts.get('TOTAL'),{k:v for k,v in amounts.items() if len(k) in (6,8) and k.isdigit() and v}]

def save(path,data):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),'utf8')

if __name__=='__main__':
    market,month=sys.argv[1:3]
    result={'us':census,'eu':comext}[market](month)
    save(Path('imports')/(market+month+'.json'),result)

