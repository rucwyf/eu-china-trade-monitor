"""Same-time-to-end historical cohorts. No final bill metadata as a predictor."""
import collections,gzip,json
from datetime import date
from pathlib import Path
from bisect import bisect_right
from passage_archive import MAJ,constitutional
from passage_irt import technology
ROOT=Path(__file__).resolve().parents[1]
def load(name):
    return json.loads((ROOT/f'site/{name}.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
def ending(c):
    return date(1789+2*c,1,3)
def history(left):
    # Keys in decreasing order of pooling. Date values are ordinal days in each Congress.
    for file in sorted((ROOT/'src/passage-data').glob('*.json.gz')):
        c=int(file.name.split('.')[0])
        cut=(ending(c)-ending(c-1)).days+1-left
        for ch,joint,maj,intro,cal,h,s,p,law,veto,stop,failed,floor,cross,ten,acts in json.loads(gzip.decompress(file.read_bytes())):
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
    loss={d:0.0 for d in (1,2,4,7)}
    for period in (115,116,117):
        train_data=train(r for r in rows if r[0]<period)
        scores={}
        for c,key,out in rows:
            if c!=period:continue
            if key not in scores:scores[key]=[estimate(train_data,key,d) for d in loss]
            for d,result in zip(loss,scores[key]):
                if result:loss[d]+=(result[0][2]-out[2])**2
    return min(loss,key=loss.get)

def validate(rows,depth):
    train_rows=[r for r in rows if r[0]<118]
    groups=train(train_rows)
    scores=[]
    for c,key,outcome in rows:
        if c!=118:continue
        pred=estimate(groups,key,depth)
        if not pred:continue
        p=pred[0][2];base=estimate(groups,key[:1])[0][2]
        y=outcome[2]
        scores.append((p,y,(p-y)**2,(base-y)**2))
    if not scores:return {}
    return dict(n=len(scores),hits=sum(x[1] for x in scores),brier=round(sum(x[2] for x in scores)/len(scores),6),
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
    book['passage']=data
    text='window.LAWBOOK='+json.dumps(book,separators=(',',':'),ensure_ascii=False).replace('<',r'\u003c')+';\n'
    target=ROOT/'site/laws.js'
    temp=target.with_suffix('.passage.tmp')
    temp.write_text(text,'utf8',newline='\n')
    temp.replace(target)
if __name__=='__main__':build()
