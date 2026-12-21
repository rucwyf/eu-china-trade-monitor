"""Out-of-term diagnostics and append-only original forecast register."""
import math
from collections import defaultdict

def ranking(pairs):
    # AP integrates precision over the recall increments of entire score ties.
    groups=defaultdict(lambda:[0,0])
    for p,y in pairs:
        group=groups[p]
        group[0]+=1
        group[1]+=y
    n=sum(t for t,h in groups.values())
    hits=sum(h for t,h in groups.values())
    if not hits:return dict(n=n,hits=0,ap=None,top=[])
    total=true=0
    ap=0.
    cutoffs=[math.ceil(n*q/100) for q in (1,5)]
    top=[]
    for p,(count,k) in sorted(groups.items(),reverse=True):
        # Expected true positives if tied cases at the screening limit are sampled uniformly.
        for cutoff in cutoffs:
            if total<cutoff<=total+count:
                found=true+(cutoff-total)*k/count
                top.append(dict(n=cutoff,found=round(found,2),precision=round(found/cutoff,6),
                                recall=round(found/hits,6),tie=total+count>cutoff))
        total+=count
        true+=k
        ap+=k/hits*true/total
    return dict(n=n,hits=hits,ap=round(ap,7),lift=round(ap*n/hits,2),top=top)

def remember(register,model,issued):
    """Keep the first model vintage per Congress and ID. Never replace it with hindsight."""
    records=register.setdefault(str(model['congress']),{})
    for ref,i in model['matches'].items():
        if ref in records:continue
        key,probs=model['groups'][i][:2]
        row=[issued,model['day'],key[0],probs[2]]
        irt=model['irt']['bills'].get(ref)
        if irt and probs[1]<1:
            first=2 if ref.startswith('S.') else 1
            def scale(x,a):
                return x if x==1 or not a['ref'] else x*a['share']/(x*a['share']+(1-x)*a['ref'])
            a,b,z=probs
            row.append(round(scale(a,irt[first])*scale(b/a,irt[3-first])*z/b,10))
        records[ref]=row

def first_before(records,ref,intro,closed):
    row=records.get(ref)
    if row and intro and closed and intro<=row[1]<=row[0]<closed:return row
