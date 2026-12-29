"""Build a self-contained index.html from the public JSON snapshots only."""
from base64 import b64encode
import gzip
import json
from pathlib import Path

SOURCES = ('cases','us','flows','catalog','laws','people','techdata','holdings',
           'stockhistory','trades','quotes','impact-prices')
SRC = Path(__file__).resolve().parent


def price_parts(prices):
    # Source prices are integers in 1/10000 dollar units. Most are whole cents.
    # Split into cent differences and the exact sub-cent residual, including zeros.
    cents = [(x+50)//100 for x in prices]
    delta = [x-y for x,y in zip(cents,[0]+cents)]
    residual = [x-100*y for x,y in zip(prices,cents)]
    return [delta,residual]


def compress(name, raw):
    obj = json.loads(raw)
    if not isinstance(obj,dict) or not obj:
        raise ValueError(f'Invalid {name} snapshot')
    if name == 'impact-prices':
        obj['index'] = price_parts(obj['index'])
        for parts in obj['stocks'].values():
            for part in parts:
                part[1] = price_parts(part[1])
        raw = json.dumps(obj,separators=(',',':'),ensure_ascii=False).encode()
    return b64encode(gzip.compress(raw,compresslevel=6,mtime=0)).decode('ascii')


def build(site, template):
    if template.count('/*reader.js*/')!=1 or template.count('<script>')!=1:
        raise ValueError('Expected a single dashboard entry point')
    packed = {name:compress(name,(site/(name+'.json')).read_bytes()) for name in SOURCES}
    payload = json.dumps(packed,separators=(',',':'))
    # Base64 avoids HTML parsing of any raw third-party text inside the data block.
    block = '<script id="snapshot-data" type="application/json">'+payload+'</script>\n'
    html = template.replace('/*reader.js*/',(SRC/'portable.js').read_text('utf8'))
    html = html.replace('<script>',block+'<script>',1)
    out = site/'portable'/'index.html'
    out.parent.mkdir(exist_ok=True)
    temp = out.with_suffix('.tmp')
    temp.write_text(html,'utf8',newline='\n')
    temp.replace(out)
    print('Single HTML:',out.name,out.stat().st_size,'bytes,',len(packed),'datasets')
