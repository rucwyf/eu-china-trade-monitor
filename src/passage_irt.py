"""One-parameter logistic (Rasch) model for the curated, direction-coded China technology votes."""
from collections import defaultdict
from functools import lru_cache
from math import exp
from statistics import mean
from passage_ranges import share_bands
import re
# Issue coding is deliberately explicit. Do not treat a mention, a delay or a
# repeal of an existing restriction as support for further technology controls.
TOPICS={
 '设备':'119hr10860 119hr10736 119s5548 119s4710 119hr9162 119hr8730 119s4429 119hr6576 119s2259 119s1962 119hr2458',
 '软件':'119hr10670 119hr7121 119s2177 119hr4142 119hr3961 119s765 119hr1121 119hr1730',
 '科研':'119hr9789 119s5024 119hr6447 119s330',
 '采购':'119s3320 119hr1167 119s3301 119hr6207',
 'AI 技术转移':'119s5950 119s321',
 '出口管制':'119s3374 119hr5022 119s1754 119hr2503 119hr1122',
 '技术制裁':'119s2657'
}
TOPIC={k:v for v,codes in TOPICS.items() for k in codes.split()}
def logistic(x):
    return 1/(1+exp(-x))
def key(v):
    c=(int(v[0][:4])-1789)//2+1
    return str(c)+re.sub(r'[.\s]','',v[1].split(' · ')[0]).lower()
def clean(items):
    floor={key(v):set(v[4]) for v in items if v[5]=='政策表决'}
    output=[]
    for v in items:
        skip=floor.get(key(v),set()) if v[5]=='委员会' else set()
        y={k:(1-z if v[9]<0 else z) for k,z in v[4].items() if z in (0,1) and k not in skip and k not in v[10]}
        if y:output.append((v,y))
    return output
def fit(data):
    # Penalized likelihood. theta ~ N(0,1), easiness ~ N(0,2.5^2).
    personal=defaultdict(list)
    for j,(_,votes) in enumerate(data):
        for k,y in votes.items():personal[k].append((j,y))
    theta=dict.fromkeys(personal,0.)
    ease=[0.]*len(data)
    for step in range(50):
        delta=0
        for j,(_,votes) in enumerate(data):
            grad=-.16*ease[j];h=.16
            for k,y in votes.items():
                p=logistic(theta[k]+ease[j])
                grad+=y-p;h+=p*(1-p)
            dx=grad/h;ease[j]+=dx;delta=max(delta,abs(dx))
        for k,observations in personal.items():
            grad=-theta[k];h=1.
            for j,y in observations:
                p=logistic(theta[k]+ease[j])
                grad+=y-p;h+=p*(1-p)
            dx=grad/h;theta[k]+=dx;delta=max(delta,abs(dx))
        # Center the additive effects at their joint penalized optimum.
        shift=(sum(theta.values())-.16*sum(ease))/(len(personal)+.16*len(ease))
        for k in theta:theta[k]-=shift
        ease=[x+shift for x in ease]
        if delta<.00001:break
    return theta,[(v[2],e) for (v,y),e in zip(data,ease) if v[5]=='政策表决'],personal
def support(theta,items,topic):
    all_p=[logistic(theta+e) for _,e in items]
    same=[p for p,(t,e) in zip(all_p,items) if topic and t==topic]
    return (3*mean(all_p)+sum(same))/(3+len(same))
def validate(pool):
    errors=[];naive=[];margins=[]
    for target in pool:
        if target[5]!='政策表决':continue
        data=clean([v for v in pool if key(v)!=key(target)])
        if not any(v[5]=='政策表决' for v,y in data):continue
        theta,items,obs=fit(data)
        base=mean(mean(y.values()) for v,y in data if v[5]=='政策表决')
        votes=clean([target])[0][1]
        pred={k:support(theta.get(k,0),items,target[2]) for k in votes}
        errors.extend((pred[k]-y)**2 for k,y in votes.items())
        naive.extend((base-y)**2 for y in votes.values())
        margins.append(mean(votes.values())-mean(pred.values()))
    if not errors:return {}
    return dict(items=len(margins),votes=len(errors),brier=round(mean(errors),4),simple=round(mean(naive),4),mae=round(mean(map(abs,margins))*100,1),errors=margins)
def technology(b,tech,people,today):
    pools={ch:[v for v in tech['samples'] if v[6]==ch and v[0]<=str(today)] for ch in ['众院','参院']}
    byid={v[1]:v for v in tech['bills'] if v[5] in TOPIC and v[6] and v[5].startswith(str(b['congress']))}
    members={ch:sorted([x for x in people if x['role']==ch[0]+'议员'],key=lambda x:x['id']) for ch in pools}
    @lru_cache(None)
    def fitted(ch,exclude):
        return fit(clean([v for v in pools[ch] if key(v)!=exclude]))
    @lru_cache(None)
    def diagnostic(ch,exclude):
        return validate([v for v in pools[ch] if key(v)!=exclude])
    output={}
    for r in b['rows']:
        if r[0] not in byid:continue
        ref=byid[r[0]][5];topic=TOPIC[ref]
        ids={p[3] for p in r[6] if len(p)>3}|set(b.get('signals',{}).get(r[0],[0,0,[]])[2])
        parts=[]
        for ch,pool in pools.items():
            if not members[ch] or len([1 for v in pool if v[5]=='政策表决' and key(v)!=ref])<2:break
            theta,items,obs=fitted(ch,ref if any(key(v)==ref for v in pool) else '')
            pred=[];base=[];counts=[];names=[]
            for j,x in enumerate(members[ch]):
                k=x['id']
                n=len(obs.get(k,[]));counts.append(n)
                if k in ids:names.append(j)
                if not n and k not in ids:
                    pred.append(None);continue
                t=theta.get(k,0.)
                base.append(support(t,items,''))
                pred.append(1.0 if k in ids else round(support(t,items,topic),5))
            known=[p for p in pred if p is not None]
            if not known:break
            # Exclude this bill from the model AND from the uncertainty diagnostics.
            test=diagnostic(ch,ref if any(key(v)==ref for v in pool) else '')
            errors=test.get('errors',[])
            share=round(mean(known),6)
            band=share_bands(errors,share,len(names)/len(known))
            parts.append(dict(values=pred,counts=counts,sponsors=names,share=share,band=band,errorN=len(errors),
                              ref=round(mean(base),6),floor=len(items),same=sum(t==topic for t,e in items)))
        if len(parts)==2:output[r[0]]=[topic,*parts]
    return dict(bills=output,validation=[{k:v for k,v in diagnostic(ch,'').items() if k!='errors'} for ch in pools],
        members=[[[x['id'],x.get('zh') or x['name'],x['name'],x.get('party',''),x['code']] for x in m] for m in members.values()],
        samples=[[v[0],v[1],v[2],v[3],v[5],v[6],key(v)] for pool in pools.values() for v in pool])
