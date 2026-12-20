"""Trading-day calendar and split-adjusted public closes for post-event studies."""
import bisect,json,sys,time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone,timedelta
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import quote
from zoneinfo import ZoneInfo
from quotes import ROOT,requests

PATH=ROOT/'site/impact-prices.js'
PREFIX='window.EVENT_PRICES='
MAX_LAG=252
INDEX='^GSPC'
def read_market(symbol,cache,cutoff):
    key=quote(symbol.replace('.','-'),safe='')
    if cache:
        raw=(cache/('price-'+quote(symbol,safe=''))).read_bytes()
    else:
        time.sleep(.5)
        url='https://query1.finance.yahoo.com/v8/finance/chart/'+key+'?interval=1d&period1=1325376000&period2='+str(int(time.time()))
        with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0 (TradeMonitor research)'}),timeout=14) as f:raw=f.read()
    chart=json.loads(raw)['chart']['result'][0]
    meta=chart['meta']
    if meta['currency']!='USD' or meta['symbol']!=symbol.replace('.','-') or meta['instrumentType']!=('INDEX' if symbol==INDEX else 'EQUITY'):
        raise ValueError('unexpected instrument')
    return {d:round(p*10000) for t,p in zip(chart['timestamp'],chart['indicators']['quote'][0]['close'])
            if p and 0<p<1e8 and (d:=datetime.fromtimestamp(t,timezone.utc).date().isoformat())<=cutoff}

def windows(days,events):
    first,end=0,-1
    for day in sorted(events):
        start=bisect.bisect_left(days,day)
        if start>=len(days):break
        if start>end+1:
            if end>=0:yield first,end
            first=start
        end=min(start+MAX_LAG,len(days)-1)
    if end>=0:yield first,end

def pack(days,events,prices):
    parts=[]
    for left,right in windows(days,events):
        vals=[prices.get(days[i],0) for i in range(left,right+1)]
        if not any(vals):continue
        offset=next(i for i,p in enumerate(vals) if p)
        while not vals[-1]:vals.pop()
        parts.append([left+offset,vals[offset:]])
    return parts

def build(cache=None):
    events=requests(True)
    if cache:
        cutoff=datetime.now(timezone.utc).date().isoformat()
    else:
        now=datetime.now(ZoneInfo('America/New_York'))
        cutoff=(now.date()-timedelta(days=int((now.hour,now.minute)<(16,30)))).isoformat()
    old=json.loads(PATH.read_text('utf8')[len(PREFIX):].strip()[:-1]) if PATH.exists() else {}
    market=read_market(INDEX,cache,cutoff)
    days=sorted(market)
    if len(days)<3000 or (old and days[-1]<old['days'][-1]):raise ValueError('incomplete benchmark')
    data=dict(days=days,index=[market[d] for d in days],stocks={})
    unchanged=days[:len(old.get('days',[]))]==old.get('days',[])
    prev=old.get('days',[])
    def make(symbol):
        prior=old.get('stocks',{}).get(symbol,[])
        if cache and not (cache/('price-'+symbol)).is_file():return symbol,prior,False
        if not cache and unchanged and prior and (max(events[symbol])<days[-MAX_LAG-2] or prior[-1][0]+len(prior[-1][1])>=len(days)):
            return symbol,prior,False
        if not unchanged and prior:
            prior=pack(days,events[symbol],{prev[i+j]:p for i,values in prior for j,p in enumerate(values) if p})
        if not cache and not prior and max(events[symbol])<days[-MAX_LAG-2]:
            return symbol,[],False
        try:
            series=read_market(symbol,cache,cutoff)
            fresh=pack(days,events[symbol],series)
            if not fresh or sum(len(part) for _,part in fresh)<sum(len(part) for _,part in prior):
                raise ValueError('short time series')
            return symbol,fresh,True
        except Exception:
            return symbol,prior,False
    count=0
    with ThreadPoolExecutor(4) as pool:
        for k,parts,fetched in pool.map(make,sorted(events)):
            if parts:data['stocks'][k]=parts
            count+=fetched
    print('Calendar end',days[-1],'symbols',len(data['stocks']),'updated',count,flush=True)
    if not data['stocks'] or (not count and prev and prev[-1]<days[-1]):raise ValueError('no fresh history')
    PATH.write_text(PREFIX+json.dumps(data,separators=(',',':'),sort_keys=True)+';\n','utf8',newline='\n')

if __name__=='__main__':build(Path(sys.argv[1]) if len(sys.argv)>1 else None)
