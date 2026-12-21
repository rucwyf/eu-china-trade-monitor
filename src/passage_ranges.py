"""Reference bands for the legislative forecasts. Standard library, repeatable on Pages."""
from collections import Counter,defaultdict
from math import sqrt
from random import Random
from statistics import NormalDist,mean,stdev

LEVELS=(80,95)
REPS=1200
Z={level:NormalDist().inv_cdf(.5+level/200) for level in LEVELS}

def wilson(hits,n,z):
    p=hits/n
    den=1+z*z/n
    center=(p+z*z/(2*n))/den
    radius=z*sqrt((p*(1-p)+z*z/(4*n))/n)/den
    return (max(0.,center-radius) if hits else 0.,min(1.,center+radius) if hits<n else 1.)

def sample_terms(terms):
    # Identical cluster draws at all depths and all three milestones.
    rng=Random(1192026)
    return [tuple(Counter(rng.choices(terms,k=len(terms))).items()) for _ in range(REPS)]

def interval_table(rows,keys):
    paths={key[:j] for key in keys for j in range(1,len(key)+1)}
    history={k:defaultdict(lambda:[0,0,0,0]) for k in paths}
    terms=set()
    for congress,key,targets in rows:
        terms.add(congress)
        for n in range(1,len(key)+1):
            prefix=key[:n]
            if prefix not in paths:break
            g=history[prefix][congress]
            g[0]+=1;g[1]+=targets[0];g[2]+=targets[1];g[3]+=targets[2]
    sets=sample_terms(sorted(terms))
    out={};cache={}
    for key in sorted(paths,key=lambda k:(len(k),k)):
        stage=key[0]
        reached=(stage in ('一院','两院','呈送','否决'),stage in ('两院','呈送','否决'),False)
        bag=history[key]
        raw=[sum(col) for col in zip(*bag.values())]
        if not raw:continue
        prior=cache.get(key[:-1])
        draws=[]
        for i,picks in enumerate(sets):
            n=a=b=c=0
            for term,w in picks:
                row=bag.get(term)
                if row:
                    n+=row[0]*w;a+=row[1]*w;b+=row[2]*w;c+=row[3]*w
            if not prior:
                draws.append(((a+.5)/(n+1),(b+.5)/(n+1),(c+.5)/(n+1)) if n else None)
            elif n<20 or prior[i] is None:
                draws.append(prior[i])
            else:
                x,y,z=prior[i];den=2*(n+80)
                draws.append((x+(a-n*x)/den,y+(b-n*y)/den,z+(c-n*z)/den))
        cache[key]=draws
        valid=[r for r in draws if r is not None]
        if not valid:continue
        cols=[sorted(c) for c in zip(*valid)]
        out[key]={}
        for level in LEVELS:
            tail=int(len(valid)*(100-level)/200)
            band=[]
            for j,values in enumerate(cols):
                if reached[j]:
                    band.append([1.,1.]);continue
                lo,hi=wilson(raw[j+1],raw[0],Z[level])
                band.append([min(lo,values[tail]),max(hi,values[-1-tail])])
            out[key][level]=band
    return out

def bounded(band,point):
    # Displayed envelope always includes the original estimate, even at boundaries.
    return [round(min(point,band[0]),10),round(max(point,band[1]),10)]

def rates(bands,point):
    return {level:[bounded(span,p) for span,p in zip(items,point)] for level,items in bands.items()}

def share_bands(errors,point,floor=0):
    # Predict a new vote share from signed whole-roll-call holdout residuals.
    # Student-t 0.90 / 0.975 quantiles (df=1..15). Round df down above 15.
    crit={80:[6.314,2.920,2.353,2.132,2.015,1.943,1.895,1.860,1.833,1.812,1.796,1.782,1.771,1.761,1.753],
          95:[12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.160,2.145,2.131]}
    n=len(errors)
    if n<3 or not stdev(errors):return {level:[floor,1.] for level in LEVELS}
    center=point+mean(errors)
    result={}
    for level in LEVELS:
        spread=crit[level][min(n,16)-2]*stdev(errors)*sqrt(1+1/n)
        result[level]=bounded([max(floor,center-spread),min(1.,center+spread)],point)
    return result

def propagate(base,origin,other,level):
    # Enclose the odds tilt over the entire range of input rates, preserving
    # nested outcomes. Ratio of tilted rate to raw rate = k / (1 + (k-1)p).
    x,y,z=base
    def factors(bounds,model):
        if bounds==[1.,1.] or not model['ref']:return 1.,1.
        ratios=[q/model['ref'] for q in model['band'][level]]
        def mul(k,p):
            if p==1:return 1.
            return k/(1+(k-1)*p)
        return min(mul(ratios[0],v) for v in bounds),max(mul(ratios[1],v) for v in bounds)
    a=factors(x,origin)
    b=factors([y[0]/x[1] if x[1] else 0.,min(1.,y[1]/x[0]) if x[0] else 1.],other)
    envelope=[]
    for values,adjust in [(x,a),(y,[a[0]*b[0],a[1]*b[1]]),(z,[a[0]*b[0],a[1]*b[1]])]:
        limit=envelope[-1] if envelope else [1.,1.]
        envelope.append([round(min(values[i]*adjust[i],limit[i]),10) for i in (0,1)])
    return envelope
