"""Same-time-to-end historical cohorts. No final bill metadata as a predictor."""
import collections,gzip,json
from datetime import date,datetime,timezone
from passage_review import ranking,remember,first_before
from pathlib import Path
from bisect import bisect_right
from passage_archive import MAJ,constitutional
from passage_irt import technology
from passage_ranges import interval_table,rates,propagate,LEVELS,REPS
ROOT=Path(__file__).resolve().parents[1]
def load(name):
    return json.loads((ROOT/f'site/{name}.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
def ending(c):
    return date(1789+2*c,1,3)
def filing_key(ch,joint,maj,day,flags):
    return ('提出日',maj,*flags,joint,ch,(day-1)//92)
def history(left):
    # Keys in decreasing order of pooling. Date values are ordinal days in each Congress.
    for file in sorted((ROOT/'src/passage-data').glob('*.json.gz')):
        c=int(file.name.split('.')[0])
        cut=(ending(c)-ending(c-1)).days+1-(left or 0)
        for ch,joint,maj,intro,cal,h,s,p,law,veto,stop,failed,floor,cross,ten,acts in json.loads(gzip.decompress(file.read_bytes())):
            if left is None:
                both=min(max(h,s),p,law)<9999
                yield c,filing_key(ch,joint,maj,intro,(int(cross<=intro),int(ten<=intro))),(
                    int(min(h,s)<9999 or both),int(both),int(law<9999))
                continue
            if intro>cut or min(law,failed)<=cut:continue
            last=bisect_right(acts,cut)
            age=cut-max(intro,acts[last-1] if last else intro)
            if veto<=cut:stage='否决'
            elif p<=cut:stage='呈送'
            elif max(h,s)<=cut:stage='两院'
            elif min(h,s)<=cut:stage='一院'
            elif stop<=cut and (not last or stop==acts[last-1]):stage='受阻'
            elif cal<=cut:stage='全院'
            else:stage='初审'
            key=features(stage,ch,age,maj,cross<=cut,ten<=cut,joint)
            both=min(max(h,s),p,law)<9999
            yield c,key,(int(min(h,s)<9999 or both),int(both),int(law<9999))
def features(stage,ch,age,major,cross,ten,joint):
    if stage in ('呈送','否决'):return (stage,)
    age_bucket=int(age>30)+int(age>120)
    return (stage,age_bucket,ch,major,int(cross),int(ten),joint)
def train(rows):
    groups=collections.defaultdict(lambda:[0,0,0,0])
    for c,key,targets in rows:
        for j in range(1,len(key)+1):
            g=groups[key[:j]]
            g[0]+=1
            for t,x in enumerate(targets):g[t+1]+=x
    return groups
def estimate(groups,key,depth=7):
    stage=key[0]
    if key[:1] not in groups or groups[key[:1]][0]<20:return
    parent=None
    for j in range(1,min(depth,len(key))+1):
        g=groups.get(key[:j])
        if not g or (j>1 and g[0]<20):break
        n,*hits=g
        rates=[(y+.5)/(n+1) for y in hits] if parent is None else [x+(y-n*x)/(2*(n+80)) for x,y in zip(parent,hits)]
        if stage in ('一院','两院','呈送','否决'):rates[0]=1.
        if stage in ('两院','呈送','否决'):rates[1]=1.
        parent=rates
        match=[rates,j,n,*hits]
    return match
def select(rows):
    # Fit the grouping depth only on completed Congresses before the evaluation set.
    depths=(1,2,3,4,5,6,7)
    ap={d:0. for d in depths};loss=ap.copy()
    for period in (115,116,117):
        train_data=train(r for r in rows if r[0]<period)
        scores={};pairs={d:[] for d in depths}
        for c,key,out in rows:
            if c!=period:continue
            if key not in scores:scores[key]=[estimate(train_data,key,d) for d in loss]
            for d,result in zip(loss,scores[key]):
                if not result:continue
                p=result[0][2]
                pairs[d].append((p,out[2]))
                loss[d]+=(p-out[2])**2
        for d in depths:
            ap[d]+=ranking(pairs[d])['ap'] or 0.
    return min(depths,key=lambda d:(-ap[d],loss[d],d))

def validate(rows,depth):
    train_rows=[r for r in rows if r[0]<118]
    groups=train(train_rows)
    scores=[]
    buckets=collections.defaultdict(list)
    hits={}
    for c,key,outcome in rows:
        if c!=118:continue
        pred=estimate(groups,key,depth)
        if not pred:continue
        p=pred[0][2];base=estimate(groups,key[:1])[0][2]
        y=outcome[2]
        scores.append((p,y,(p-y)**2,(base-y)**2,base,key[0]))
        group=key[:pred[1]]
        buckets[group].append(y)
        hits[group]=pred[0]
    if not scores:return {}
    # Out-of-term diagnostic: realized rates for non-overlapping held-out cohorts.
    large={k:v for k,v in buckets.items() if len(v)>=20}
    bands=interval_table(train_rows,large)
    inside={level:0 for level in LEVELS}
    for k,ys in large.items():
        for level,spans in rates(bands[k],hits[k]).items():
            lo,hi=spans[2]
            inside[level]+=int(lo<=sum(ys)/len(ys)<=hi)
    return dict(buckets=len(large),inside=inside,**ranking((x[0],x[1]) for x in scores),
                baseAP=ranking((x[4],x[1]) for x in scores)['ap'],
                early=ranking((x[0],x[1]) for x in scores if x[5] in ('初审','全院','受阻','一院')),brier=round(sum(x[2] for x in scores)/len(scores),6),
                simple=round(sum(x[3] for x in scores)/len(scores),6),expected=round(sum(x[0] for x in scores),2))
def livekey(r,b,today):
    ref,title,k,status,last,intro,sponsors=r[:7]
    if k.endswith('jres') and constitutional(title):return
    if re_reserved(title):return
    stage={'委员会审议':'初审','已提出':'初审','提交全院':'全院','审议规则通过':'全院','程序受阻':'受阻',
           '一院通过':'一院','两院已表决':'两院','送交总统':'呈送','否决后审议':'否决'}.get(status)
    if not stage or not (last or intro):return
    ch=int(k.startswith('s'))
    majority=MAJ.get(b['congress'],'??')[ch]
    party=sponsors[0][1] if sponsors else ''
    sig=b.get('signals',{}).get(ref,[0,0,[]])
    key=features(stage,ch,(today-date.fromisoformat(last or intro)).days,int(party==majority),*sig[:2],int(k.endswith('jres')))
    if not party or majority=='?':return key[:3]
    if 'signals' not in b or ref in b.get('signalsPending',[]):return key[:4]
    return key
def re_reserved(title):
    return title.lower().rstrip('.')=='reserved for the speaker'
def review(b,register):
    c=b['congress']
    records=register.get(str(c),{})
    rows=list(history(None))
    depth=select(rows)
    check=validate(rows,depth)
    groups=train(rows)
    output={};assign={}
    for r in b['archive']:
        if r[3] not in ('已成法','推翻否决后成法'):continue
        ref,_,k,_,last,intro,sponsors=r[:7]
        info=r[9] if len(r)>9 and isinstance(r[9],dict) else {}
        closed=info.get('signed') or (last if r[7].lower().startswith(('became ','signed by ')) or r[3]=='推翻否决后成法' else '')
        item=output[ref]=dict(day=closed,first=first_before(records,ref,intro,closed))
        ch=int(k.startswith('s'))
        if not intro or not sponsors or not sponsors[0][1] or c not in MAJ:continue
        day=(date.fromisoformat(intro)-ending(c-1)).days+1
        key=filing_key(ch,int(k.endswith('jres')),int(sponsors[0][1]==MAJ[c][ch]),day,info.get('initial',[0,0]))
        if 'initial' not in info:key=key[:2]
        result=estimate(groups,key,depth)
        if result:assign[ref]=(key[:result[1]],result)
    table=interval_table(rows,{key for key,_ in assign.values()})
    for ref,(key,(ps,j,n,_,_,hits)) in assign.items():
        output[ref].update(p=round(ps[2],9),key=key,n=n,hits=hits,
                           bands={lv:span[2] for lv,span in rates(table[key],ps).items()})
    return dict(items=output,check=check,depth=depth,n=len(rows),hits=groups['提出日',][3])

def build():
    book=load('laws');b=book['bills']
    c=b['congress'];today=date.fromisoformat(b['checked'][:10])
    left=(ending(c)-today).days
    if left<=0 or c<=118:raise ValueError('invalid Congress cutoff')
    rows=list(history(left));groups=train(rows)
    depth=select(rows)
    val=validate(rows,depth);print('depth',depth,flush=True)
    print('cohorts',len(rows),val)
    print({k:v for k,v in groups.items() if len(k)==1})
    table=[];lookup={};indices={}
    for r in b['rows']:
        key=livekey(r,b,today)
        if not key:continue
        if key not in lookup:
            result=estimate(groups,key,depth)
            if not result:continue
            probs,used,*stats=result
            lookup[key]=len(table)
            table.append([list(key[:used]),[round(p,8) for p in probs],*stats])
        indices[r[0]]=lookup[key]
    irt=technology(b,load('techdata'),load('people')['rows'],today)
    data=dict(congress=c,day=str(today),end=str(ending(c)),left=left,check=val,history=len(rows),groups=table,
              matches=indices,irt=irt,depth=depth)
    print('matched',len(indices),'groups',len(table),'IRT',len(irt['bills']),irt['validation'])
    data['stage']={k[0]:[round(x,8) for x in estimate(groups,k,1)[0]] for k,v in groups.items() if len(k)==1 and v[0]>=20}
    keys=[tuple(g[0]) for g in table]
    bands=interval_table(rows,keys+[(stage,) for stage in data['stage']])
    data['ranges']={'reps':REPS,'groups':[rates(bands[k],row[1]) for k,row in zip(keys,table)],
                    'stage':{stage:rates(bands[stage,],ps) for stage,ps in data['stage'].items()},'irt':{}}
    for ref,(_,house,senate) in irt['bills'].items():
        if ref not in indices:continue
        idx=indices[ref]
        if table[idx][1][1]==1:continue
        first,second=(senate,house) if ref.startswith('S.') else (house,senate)
        data['ranges']['irt'][ref]={level:propagate(bounds,first,second,level)
            for level,bounds in data['ranges']['groups'][idx].items()}
    register=book.setdefault('firstPassage',{})
    remember(register,data,str(datetime.now(timezone.utc).date()))
    data['review']=review(b,register)
    print('filing',data['review']['depth'],data['review']['check'])
    book['passage']=data
    text='window.LAWBOOK='+json.dumps(book,separators=(',',':'),ensure_ascii=False).replace('<',r'\u003c')+';\n'
    target=ROOT/'site/laws.js'
    temp=target.with_suffix('.passage.tmp')
    temp.write_text(text,'utf8',newline='\n')
    temp.replace(target)
if __name__=='__main__':build()
