"""Fill exact historic disclosure and trading-day closes from cached public daily charts."""
import sys,json
from datetime import datetime,timezone
from pathlib import Path
import quotes

def merge(root):
    dates=quotes.requests(True)
    dates['^GSPC']=set().union(*dates.values())
    file=quotes.ROOT/'site/quotes.js'
    db=json.loads(file.read_text('utf8').split('=',1)[1].strip()[:-1])
    for file_in in root.glob('price-*'):
        k=file_in.name[6:].replace('%5E','^')
        if k not in dates:continue
        chart=json.loads(file_in.read_bytes())['chart']['result'][0]
        meta=chart['meta']
        if meta['currency']!='USD' or meta['symbol']!=k.replace('.','-') or meta['instrumentType']!=('INDEX' if k=='^GSPC' else 'EQUITY'):continue
        for ts,p in zip(chart['timestamp'],chart['indicators']['quote'][0]['close']):
            day=datetime.fromtimestamp(ts,timezone.utc).date().isoformat()
            if day in dates[k] and p and p>0:
                db.setdefault(k,{})[day]=round(p,4)
    print('Index coverage',len(set(db['^GSPC'])&dates['^GSPC']),len(dates['^GSPC']))
    print('Matching stock dates',sum(len(dates[k]&set(db.get(k,{}))) for k in dates if k!='^GSPC'))
    file.write_text('window.CLOSES='+json.dumps(db,sort_keys=True,separators=(',',':'))+';\n','utf8',newline='\n')
if __name__=='__main__':merge(Path(sys.argv[1]))
