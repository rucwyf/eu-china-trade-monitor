"""Monthly HS6 panels. Keep separate weights and denominators for the two markets."""
from collections import defaultdict
from pathlib import Path
import datetime as dt, json, sys
import monthly, eutariff

ROOT=monthly.ROOT
OUT=ROOT/'flows.json'

def aggregate_us(lines):
    goods=defaultdict(lambda:[0,0,0])
    for code,vals in lines.items():
        if not code.isdigit() or len(code)!=10:raise ValueError(code)
        for i,x in enumerate(vals):goods[code[:6]][i]+=x
    sums=list(map(sum,zip(*goods.values())))
    if sums[0]<10**9 or not 0<=sums[1]<=sums[0] or sums[2]<0:raise ValueError(sums)
    return dict(total=sums[0],rows=dict(goods))

def import_us(month):
    return aggregate_us(monthly.census(month))

def import_eu(month,archives):
    updated,total,amounts=monthly.comext(month)
    version=max(month,'2026-06')
    if version not in archives:
        archives.clear()
        archives[version]=eutariff.read_archive(version)
    rows=eutariff.price(amounts,eutariff.tariff_table(archives[version],month))
    if not total or sum(x[0] for x in rows.values())>total:raise ValueError('Unexpected EU total')
    return dict(total=total,rows=rows,version=version,updated=updated[:10])

def summary(row):
    cols=list(map(sum,zip(*row['rows'].values())))
    return [len(row['rows']),row['total'],round(cols[2]/(cols[1] if 'version' in row else cols[0])*100,3)]

def backfill(market,months):
    archives={}
    for m in months:
        try:
            row=import_us(m) if market=='us' else import_eu(m,archives)
            print(market,m,summary(row),flush=True)
            monthly.save(Path('panels')/(market+m+'.json'),row)
        except Exception as err:print('::warning::',market,m,str(err)[:240],flush=True)

def previous(month,offset):
    n=int(month[:4])*12+int(month[5:7])-1-offset
    return f'{n//12}-{n%12+1:02}'

def refresh():
    data=json.loads(OUT.read_text('utf8'))
    now=dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
    today=now.date().isoformat()
    for market in ['us','eu']:
        last=max(data[market])
        target=previous(today,2)
        if last>=target and data.get('checked',{}).get(market,'')[:7]==today[:7]:continue
        if last<target and data.get('attempt',{}).get(market)==today:continue
        m=previous(last,-1) if last<target else last
        data.setdefault('attempt',{})[market]=today
        try:
            row=import_us(m) if market=='us' else import_eu(m,{})
            print(market,m,summary(row))
            data[market][m]=row
            data.setdefault('checked',{})[market]=today
        except Exception as err:print('::warning::',market,m,'unavailable; keeping previous data',str(err)[:200])
    temp=OUT.with_suffix('.tmp')
    monthly.save(temp,data)
    temp.replace(OUT)

if __name__=='__main__':
    if len(sys.argv)>1:backfill(sys.argv[1],sys.argv[2:])
    else:refresh()
