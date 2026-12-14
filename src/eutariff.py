"""Map the public DG TAXUD TARIC extract to declared CN8 lines, preserving uncertainty."""
import io, zipfile, re, datetime as dt
from collections import defaultdict
from monthly import fetch

MIRROR='https://github.com/rousseauxy/taric-opendata/releases/download/eu-{0}/eu-taric-{0}.zip'
DUTIES={'103','105','112','115','117','119','122','123','551','552','553','554','555'}

def rows(content):
    from openpyxl import load_workbook
    w=load_workbook(io.BytesIO(content),read_only=True,data_only=True)
    try:yield from w.worksheets[0].iter_rows(min_row=2,values_only=True)
    finally:w.close()

def iso(d):
    if not d:return ''
    if re.fullmatch(r'\d{8}',str(d)):
        s=str(d)
        return s[4:]+'-'+s[2:4]+'-'+s[:2]
    if isinstance(d,str):return '-'.join(d.split('-')[::-1]) if re.fullmatch(r'\d\d-\d\d-\d{4}',d) else d[:10]
    return d.isoformat()[:10]

def live(start,end,date):
    return iso(start)<=date and (not end or iso(end)>=date)

def pct(s):
    m=re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*%\s*',s or '')
    return float(m[1].replace(',','.')) if m else None

def read_archive(version):
    data=fetch(MIRROR.format(version))
    z=zipfile.ZipFile(io.BytesIO(data))
    def get(key):
        name=next(n for n in z.namelist() if key in n.lower() and n.lower().endswith('.xlsx'))
        if z.getinfo(name).file_size>100_000_000:raise ValueError(name)
        return list(rows(z.read(name)))
    return get('duties import'),get('declarable codes'),get('nomenclature en')

def paths(declarable,nomen,date):
    leaves={c for c,_,start,isleaf,end in declarable if str(isleaf)=='1' and live(start,end,date)}
    grouped=defaultdict(list)
    stack=[]
    for row in nomen:
        k,start,end,_,level,indent=row[:6]
        if not live(start,end,date):continue
        code,suffix=k.split()
        depth=0 if int(level)==2 else 1+(indent or '').count('-')
        while stack and stack[-1][0]>=depth:stack.pop()
        stack.append((depth,code,suffix))
        if k in leaves and suffix=='80':
            grouped[code[:8]].append([c for _,c,s in stack if s=='80'])
    return grouped

def tariff_table(archive,month):
    duties,decl,nomen=archive
    date=month+'-15'
    idx=defaultdict(lambda:defaultdict(set))
    for code,extra,order,start,end,red,area,name,law,expr,geo,kind in duties:
        if geo not in ('1011','CN') or kind not in DUTIES or not live(start,end,date):continue
        if kind.startswith('55') and geo!='CN':continue
        if kind=='103' and extra and extra not in ('2500','2501'):continue
        idx[code][kind].add(expr or '')
    def leaf(path):
        acts={}
        for k in path:
            if k in idx:acts.update(idx[k])
        normal={pct(e) for e in acts.get('103',acts.get('105',[]))}
        if not normal or None in normal:return None
        mfn=max(normal)
        def reduced(keys,base):
            return min([base]+[pct(x) for k in keys for x in acts.get(k,[]) if pct(x)!=None])
        regular=reduced(['112'],mfn)
        low=min(min(normal),reduced(['105','115','117','119','122','123'],regular))
        ad=0;flags=(1 if regular<mfn else 0)|(2 if low<regular else 0)
        for group in [('552','551'),('554','553')]:
            rates=next((acts[k] for k in group if k in acts),None)
            if not rates:continue
            flags|=4
            nums=[float(n.replace(',','.')) for x in rates for n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%',x)]
            if not nums or any('EUR' in x for x in rates):flags|=8
            ad+=max(nums,default=0)
        if '555' in acts:flags|=8
        return regular,low,mfn+ad,flags
    table={}
    for cn,sub in paths(decl,nomen,date).items():
        lines=[leaf(path) for path in sub]
        if None in lines:continue
        reg,lo,hi,flags=zip(*lines)
        # Multiple TARIC splits within one CN8 have no public weights.
        # Use the general tier unless the suspension covers the entire CN line.
        bits=0
        for f in flags:bits|=f
        if len(set(lines))>1:bits|=16
        table[cn]=[max(reg),min(lo),max(hi),bits]
    if len(table)<6500:raise ValueError(('TARIC coverage',len(table)))
    return table

def price(amounts,table):
    # Include only additive, numeric HS6 product rows. Confidential residuals have no duty estimate.
    hs={c:[v,0,0,0,0,0] for c,v in amounts.items() if len(c)==6 and c.isdigit() and '01'<=c[:2]<='97' and v>0}
    for c,v in amounts.items():
        if len(c)!=8 or not c.isdigit() or c[:6] not in hs or c not in table or v<=0:continue
        entry=hs[c[:6]]
        reg,lo,hi,flags=table[c]
        entry[1]+=v
        for i,r in enumerate([reg,lo,hi]):entry[2+i]+=r*v/100
        entry[5]|=flags
    for k,row in hs.items():
        if row[1]>row[0]:
            raise ValueError(('CN total exceeds HS6',k,row[:2]))
        row[2:5]=[round(x,2) for x in row[2:5]]
    included=sum(x[1] for x in hs.values())
    if included<sum(x[0] for x in hs.values())*.8:raise ValueError('EU matched value under 80%')
    return hs
