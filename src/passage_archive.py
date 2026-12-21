"""Compress dated GovInfo milestones. Rebuild with the public BULKDATA archives, never with current outcomes as training data."""
import gzip,json,re,sys,zipfile
from datetime import date
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
KINDS={'hr':'H.R.','s':'S.','hjres':'H.J.Res.','sjres':'S.J.Res.'}
MAJ={111:'DD',112:'RD',113:'RD',114:'RR',115:'RR',116:'DR',117:'DD',118:'RD',119:'RR'}
def constitutional(title):
    return bool(re.search(r'amendment[s]? to (?:the )?(?:United States )?Constitution|proposing (?:a |an )?constitutional amendment',title,re.I))
def coalition(b):
    party=b.findtext('sponsors/item/party','')
    dates=[];other=[]
    for x in b.findall('cosponsors/item'):
        d=x.findtext('sponsorshipDate','')
        if d:
            dates.append(d)
            if {party,x.findtext('party','')}=={'D','R'}:other.append(d)
    return [min(other,default=''),sorted(dates)[9] if len(dates)>=10 else '']
def filed(b):
    day=b.findtext("introducedDate","")
    signed=min((a.findtext("actionDate") for a in b.findall("actions/item")
                if a.findtext("actionDate") and (a.findtext("text") or "").strip().lower().startswith(
                    ("became public law","became private law","signed by president","became law without"))),default="")
    return dict(initial=[int(bool(d and d<=day)) for d in coalition(b)],signed=signed)

def signals(b,collect_ids):
    cross,ten=coalition(b)
    ids=[s.findtext('bioguideId') for s in b.findall('cosponsors/item') if collect_ids and s.findtext('bioguideId') and not s.findtext('sponsorshipWithdrawnDate')] if collect_ids else []
    links=[]
    if collect_ids:
        for v in b.findall('relatedBills/item'):
            k=v.findtext('type','').lower()
            n=v.findtext('number','')
            if k in KINDS and n.isdigit() and v.findtext('congress')==b.findtext('congress'):
                links.append(KINDS[k]+' '+n)
    return [int(bool(cross)),int(bool(ten)),ids]+([sorted(set(links))] if links else []) if cross or ten or ids or links else []

def parse(b,c,k):
    start=date(1787+2*c,1,3)
    def num(day):
        return max(1,(date.fromisoformat(day[:10])-start).days+1) if day else 9999
    intro=b.findtext('introducedDate','')
    if not intro or constitutional(b.findtext('title','')):return
    chamber=int(k.startswith('s'))
    party=b.findtext('sponsors/item/party','')
    dates=set()
    out=[9999]*9
    for a in b.findall('actions/item'):
        d=num(a.findtext('actionDate',''))
        if d==9999:continue
        dates.add(d)
        t=(a.findtext('text','') or '').strip().lower()
        code=a.findtext('actionCode','')
        def mark(j):
            out[j]=min(d,out[j])
        if code in ('H12100','H12200') or t.startswith(('placed on ','reported')):mark(0)
        if code=='8000' or t.startswith(('passed house','passed the house','on passage passed','passed/agreed to in house','on agreeing to the resolution agreed to')):mark(1)
        if code=='17000' or t.startswith(('passed senate','passed the senate','passed/agreed to in senate','resolution agreed to in senate')):mark(2)
        if code=='E20000' or t.startswith('presented to president'):mark(3)
        if t.startswith(('became public law','became private law','signed by president','became law without')):mark(4)
        if t.startswith(('vetoed by','pocket veto')):mark(5)
        if re.search(r'^(on motion to suspend .*failed|motion to (?:discharge|proceed).*rejected|rule h\. res\. .*failed passage)',t):mark(6)
        if t.startswith(('failed of passage','on passage failed','on agreeing to the resolution failed','on the motion to override the veto failed')):mark(7)
        if code in ('H8D000','H30000') or t.startswith(('considered by','considered under','measure laid before senate')):mark(8)
    if b.find('laws/item') is not None and out[4]==9999:out[4]=num(b.findtext('latestAction/actionDate',''))
    return [chamber,int(k.endswith('jres')),int(party==MAJ[c][chamber]),num(intro),*out,*map(num,coalition(b)),sorted(dates)]
def extract(c,k,folder):
    from lxml import etree
    rows=[]
    with zipfile.ZipFile(folder/f'{c}{k}.zip') as z:
        for name in z.namelist():
            if not name.endswith('.xml'):continue
            b=etree.fromstring(z.read(name)).find('bill')
            r=parse(b,c,k)
            if r:rows.append(r)
    print(c,k,len(rows),sum(r[8]<9999 for r in rows),flush=True)
    return rows
if __name__=='__main__':
    folder=Path(sys.argv[1])
    for c in range(111,119):
        rows=[r for k in KINDS for r in extract(c,k,folder)]
        if len(rows)<6000 or sum(r[8]<9999 for r in rows)<100:raise ValueError(c)
        dest=ROOT/'src/passage-data'
        dest.mkdir(exist_ok=True)
        (dest/f'{c}.json.gz').write_bytes(gzip.compress(json.dumps(rows,separators=(',',':')).encode(),mtime=0))
