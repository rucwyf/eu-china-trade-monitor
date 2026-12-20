"""Closing prices for reported trade and disclosure dates. Choice output stays local."""
import json,re,sys,time,os
from pathlib import Path
from datetime import datetime,timezone
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict,Counter
ROOT=Path(__file__).resolve().parents[1]
def requests(archive=False):
    a=json.loads((ROOT/'site/trades.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
    days=defaultdict(set)
    reports=list(a['reports'].values())
    hist=ROOT/'site/stockhistory.js'
    if archive and hist.exists():
        reports.extend(json.loads(hist.read_text('utf8').split('=',1)[1].strip().rstrip(';'))['reports'].values())
    for r in reports:
        for t in r.get('rows',[]):
            if (archive or t[3]>str(a['base'])+'-12-31') and re.fullmatch('[A-Z][A-Z.\\-]{0,7}',t[0]):
                days[t[0]].update([t[3],r['filed']])
    return days
def public(k,dates):
    symbol='%5EGSPC' if k=='^GSPC' else k.replace('.','-')
    span='range=2y' if not dates or min(dates)[:4]>=str(datetime.now().year-1) else 'period1=1325376000&period2='+str(int(time.time()))
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+symbol+'?interval=1d&'+span
    with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0 (TradeMonitor research)'}),timeout=12) as r:
        d=json.load(r)['chart']['result'][0]
    if d['meta']['currency']!='USD' or d['meta']['symbol']!=('^GSPC' if k=='^GSPC' else symbol) or d['meta']['instrumentType']!=('INDEX' if k=='^GSPC' else 'EQUITY'):return {}
    return {day:round(p,4) for ts,p in zip(d['timestamp'],d['indicators']['quote'][0]['close']) if p and p>0 and (day:=datetime.fromtimestamp(ts,timezone.utc).date().isoformat()) in dates}
def iso_day(value):
    return datetime.strptime(str(value).split()[0].replace('/','-'),'%Y-%m-%d').date().isoformat()

def choice_batch(days,db,save):
    from EmQuantAPI import c
    mapping=json.loads(os.getenv('CHOICE_US_MAP','{}'))
    keys=sorted(days)
    for start in range(0,len(keys),90):
        block=keys[start:start+90]
        check=c.cec(','.join(block),"ReturnType=1,SecuType=1,SecuMarket=4")
        if check.ErrorCode:raise RuntimeError('CEC '+str(check.ErrorCode))
        for row in check.Data.values():
            if len(row)==4 and row[1] in block and row[2] and isinstance(row[3],str) and row[3].startswith(row[1]+'.') and ',' not in row[3]:
                mapping.setdefault(row[1],row[3])
    dates=defaultdict(list)
    for k in keys:
        if k in mapping:
            for day in days[k]-db.get(k,{}).keys():
                if datetime.fromisoformat(day).weekday()<5:dates[day].append(k)
    print('symbols',len(mapping),'dates',len(dates),flush=True)
    for i,day in enumerate(sorted(dates,reverse=True)):
        symbols=dates[day]
        for j in range(0,len(symbols),70):
            batch=symbols[j:j+70]
            d=c.csd(','.join(mapping[k] for k in batch),'CLOSE',day,day,'period=1,adjustflag=1,curtype=1,order=1,market=USSE00,filldata=0,RECVtimeout=15')
            if d.ErrorCode:
                print(day,d.ErrorCode,flush=True)
                continue
            if len(d.Dates)!=1 or iso_day(d.Dates[0])!=day:continue
            for k in batch:
                arr=d.Data.get(mapping[k])
                if arr and arr[0] and arr[0][0] and 0<float(arr[0][0])<1e8:
                    db.setdefault(k,{})[day]=round(float(arr[0][0]),4)
        if i%10==0:
            save();print(i,len(db),sum(map(len,db.values())),flush=True)
        time.sleep(.14)
    save()
    print('Choice',len(db),sum(map(len,db.values())))
    if not db:raise RuntimeError('No Choice closing prices')
def local_page(db):
    if not db:return
    html=(ROOT/'site/index.html').read_text('utf8')
    html=html.replace("el.src=s+'.js'", "el.src='../site/'+s+'.js'")
    html=re.sub(r"\.src='([a-z-]+\.js)'",r".src='../site/\1'",html)
    script="<script>window.LOCALCHOICE="+json.dumps(db).replace('<',r'\u003c')+";if(!location.hash)location.hash='trades';</script>"
    html=html.replace('<head>','<head>'+script,1)
    (ROOT/'.venv/Choice.html').write_text(html,'utf8')

def main(local):
    days=requests('--archive' in sys.argv)
    target=ROOT/('.venv/choice-close.json' if local else 'site/quotes.js')
    prefix='' if local else 'window.CLOSES='
    db=json.loads(target.read_text('utf8')[len(prefix):].strip().rstrip(';')) if target.exists() else {}
    if local:
        from EmQuantAPI import c
        login=c.start(logcallback=lambda _:1)
        if login.ErrorCode:raise RuntimeError("Choice login error "+str(login.ErrorCode))
    if not local:days['^GSPC']=set().union(*days.values())
    def save():
        target.write_text(prefix+json.dumps(db,sort_keys=True,separators=(',',':'))+('' if local else ';\n'),'utf8',newline='\n')
    failures=Counter()
    def get(k):
        missing=days[k]-db.get(k,{}).keys()
        if missing:
            time.sleep(.35)
            try:return k,public(k,missing)
            except Exception as e:failures[type(e).__name__]+=1
        return k,{}
    try:
        if local:return choice_batch(days,db,save)
        with ThreadPoolExecutor(4) as pool:
            for i,(k,values) in enumerate(pool.map(get,sorted(days,key=lambda x:-len(days[x])))):
                if values:db.setdefault(k,{}).update(values)
                if i%40==10:save();print(i,len(db),failures,flush=True)
        save()
        print(len(db),sum(map(len,db.values())),failures)
        if not db:raise RuntimeError('No closing prices')
    finally:
        if local:
            c.stop();local_page(db)
if __name__=='__main__':main('--choice' in sys.argv)
