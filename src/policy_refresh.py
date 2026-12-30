"""Merge reviewed administration events into the public technology snapshot."""
import json

def apply(root):
    path=root/'site/techdata.json'
    db=json.loads(path.read_bytes())
    book=json.loads((root/'site/laws.json').read_bytes())['bills']
    policy=json.loads((root/'src/policydata.json').read_bytes())
    if book['congress']==119:
        row=next((r for r in book['rows']+book['archive'] if r[0]=='S. 6088'),None)
        if row:policy['status']=[row[3],row[4],row[7]]
    if 'status' not in policy:
        policy['status']=db.get('policy',{}).get('status',['送交总统','2026-12-21','Presented to President.'])
    # Preserve the historical introductions at the turn of a Congress.
    keys={r[5] for r in db['bills']}
    if '119s6088' not in keys:
        db['bills'].insert(0,[policy['billDate'],'S. 6088','Export Controls Modernization Act of 2026','R',
           policy['billURL'],'119s6088',True,'integrated circuits, export controls','Tom Cotton',
           False,True,'License requirements for covered integrated circuits'])
    import admin_feed
    admin_feed.materialize(db,policy)
    known={r[3] for r in policy['events']}
    for r in db['fr']:
        if r[3]=='2026-26009':r[1]='清单新增'
        if r[3] not in known and r[0]>policy['review']:
            policy['notes'].setdefault(r[3],[r[0],r[2],'BIS 目录待核实'])
    previous=db.get('policy',{}).get('extraBills',[])
    saved={r[5]:r for r in previous+book.get('tech',[]) if r[5] not in keys and r[5]!='119s6088'}
    policy['extraBills']=list(saved.values())
    db['policy']=policy
    out=path.with_suffix('.tmp')
    out.write_text(json.dumps(db,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')+'\n','utf8',newline='\n')
    out.replace(path)
