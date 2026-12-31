"""Refresh public EU trade defence data. Run from any directory."""
import argparse, datetime as dt, json, re, subprocess, time, sys
from pathlib import Path
from rates import parse

ROOT=Path(__file__).resolve().parents[1]
DB=ROOT/'cases.json'
API='https://tron.trade.ec.europa.eu/investigations/api/eucase/'
OP='https://publications.europa.eu/resource/celex/'
TRON='https://tron.trade.ec.europa.eu/investigations/case-history?caseId='
TYPES={'Anti-dumping':'反倾销','Anti-subsidy':'反补贴'}
PROCS={'initial investigation':'原始调查','expiry review':'日落复审','partial interim review':'部分期中复审',
       'accelerated review':'加速复审','full interim review':'期中复审','re-opening':'重启调查',
       'anti-circumvention':'反规避调查','new exporter review':'新出口商复审',
       'anti-absorption investigation':'反吸收调查','anti-circumvention investigation':'反规避调查',
       'new exporting producer treatment review':'新出口生产商待遇审查'}
STAGES={'Registration of imports':'进口登记','Provisional measures':'初裁征税',
        'Termination':'终止调查或复审','Expiry':'到期或撤销','Repealing of measures':'到期或撤销',
        'Undertaking':'价格承诺'}
DUTY=['终裁征税','初裁征税','复审裁定','措施变更','反规避裁定']
TODAY=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat()

def day(ms):
    # TRON encodes publication dates at Brussels local midnight, including summer time.
    return (dt.datetime.fromtimestamp(ms/1000,dt.timezone.utc)+dt.timedelta(hours=2)).date().isoformat()

def datefield(s):
    try: return dt.datetime.strptime(s,'%d %B %Y').date().isoformat()
    except (TypeError,ValueError): return ''

class Source:
    def __init__(self,cache=None):
        self.cache=Path(cache) if cache else None
        self.raw={}
    def get(self,name,url):
        if name in self.raw: return self.raw[name]
        if self.cache:
            data=(self.cache/name).read_bytes()
        else:
            time.sleep(.35)
            args=['curl','-fsS','--compressed','--connect-timeout','15','--max-time','120',
                  '--retry','2','--retry-all-errors','--proto','=https']
            if url.startswith(OP):
                # CELLAR frequently advertises http URLs. Keep both requests on TLS.
                args+=['-H','Accept: application/xhtml+xml','-H','Accept-Language: en']
                response=subprocess.check_output(args+['-D','-',url])
                loc=re.search(rb'(?im)^location:\s*https?://publications\.europa\.eu(/resource/cellar/[\w./-]+)\s*$',response)
                if loc:
                    data=subprocess.check_output(args+['https://publications.europa.eu'+loc[1].decode()])
                else: data=response[response.find(b'<'):]
            else: data=subprocess.check_output(args+['-L',url])
        self.raw[name]=data
        return data
    def api(self,name,path):
        return json.loads(self.get(name+'.json',API+path))
    def regulation(self,doc):
        year,num=doc.split('/')
        key='3'+year+'R'+num.zfill(4)
        return self.get(key+'.html',OP+key)

def stage(pub,proc):
    t=pub['typeOfPublication']
    desc=pub['contents'].lower()
    if t=='Initiation':
        if 'circumvention' in desc: return '反规避立案'
        return '立案调查' if proc=='原始调查' else '复审或重启立案'
    if t=='Definitive measures':
        if 'circumvention' in desc or 'extending the definitive' in desc: return '反规避裁定'
        if 'review' in desc: return '复审裁定'
        if 'amending' in desc[:105] and 'imposing a definitive' not in desc[:80]: return '措施变更'
        return '终裁征税' if proc=='原始调查' else '措施变更'
    return STAGES.get(t,'公告待分类')

def enrich(c,d):
    if c['no']!=d['caseNumber']: raise ValueError('Case mismatch')
    c['codes']=sorted({x['cn'] for x in d.get('caseProducts',[]) if x.get('cn')})
    c['milestones']={k:v for k in ('provMeasures','defMeasures','measExpiryDate')
                     if (v:=datefield(d.get(k)))}
    c['detailDate']=day(d['lastPublicationDate']) if d.get('lastPublicationDate') else ''
    c['status']='在查' if d['ongoing'] else '已结案'

def update(db,src,backfill=False):
    byno={c['no']:c for c in db['cases']}
    live=src.api('on','list/ongoing')
    if not live or not all('caseNumber' in x for x in live): raise ValueError('Invalid TRON list')
    active={o['caseNumber']:o for o in live}
    last=src.api('last','lastUpdate')
    if last<db.get('sourceTimestamp',0) or day(last)<db['baseline']: raise ValueError('Stale source')
    year=int(TODAY[:4])
    first=max(int(db['baseline'][:4]),int(db.get('checked',db['baseline'])[:4])-1)
    notices=src.api('year',f'notices/{first}/{year}')
    if not notices or max(day(x['publicationDate']) for x in notices)<db['cases'][0]['events'][0]['date']:
        raise ValueError('Missing TRON notices')
    changed=set()
    warnings=[]
    for p in reversed(notices):
        date=day(p['publicationDate'])
        if date<=db['baseline'] or p['typeOfPublication']=='Corrigendum': continue
        no=p['caseNumber']
        if not no or re.match('SAFE|RF',no,re.I): continue
        desc=p.get('contents') or ''
        cn=any('Republic of China' in x for x in p.get('countryList') or [])
        if no not in byno and not cn and not re.search(r'\bChina\b|\bPRC\b',desc,re.I): continue
        link=p.get('url') or ''
        nept='request for nept' in p['typeOfPublication'].lower()
        if nept:
            doc=no if 'Rejection' not in p['typeOfPublication'] else no+' (rejected)'
            url='https://tron.trade.ec.europa.eu/investigations/case-view?caseId='+str(int(p['caseID']))
        else:
            if 'eur-lex.europa.eu/' not in link:
                if p['typeOfPublication'] in (*STAGES,'Initiation','Definitive measures'):
                    warnings.append(no+' 缺少公报链接')
                continue
            m=re.search(r'OJ(?::|%3A)([CL])_(\d{4})(\d+)',link)
            if not m:
                warnings.append(no+' 公告链接待核对')
                continue
            series,y,n=m.groups()
            doc=('C/' if series=='C' else '')+y+'/'+str(int(n))
            url='https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:'+series+'_'+y+n
        if no not in byno:
            cid=str(int(p['caseID']))
            d=src.api(cid,'details/'+cid)
            if d['category'] not in TYPES:
                warnings.append(no+' 类型待核对')
                continue
            en=d['shortName'].strip()
            similar=next((o for o in byno.values() if o['en'].strip()==en),{})
            cnname,industry=CATALOG.get(en,[similar.get('cn',''),similar.get('industry','待分类')])
            c=dict(no=no,kind=TYPES[d['category']],en=en,cn=cnname,industry=industry,
                   proc=PROCS.get(d['caseType'].lower(),d['caseType']),scope='原产中国' if cn else '涉华范围待核',
                   url=TRON+cid,events=[])
            enrich(c,d)
            byno[no]=c
        c=byno[no]
        if any(e['doc']==doc for e in c['events']): continue
        tag=stage(p,c['proc'])
        if nept: tag='新出口商申请' if doc==no else '申请被驳回'
        c['events'].append(dict(date=date,doc=doc,stage=tag,url=url,note=desc))
        c['events'].sort(key=lambda e:e['date'],reverse=True)
        changed.add(no)
        if tag=='公告待分类': warnings.append(no+' 公告待分类')
    for no,o in active.items():
        if no not in byno and not re.match('RF|SAFE',no,re.I) and any('Republic of China' in x['countryName'] for x in o['caseCountries']):
            warnings.append(no+' 在查清单新增，待核对公告')
    for no,c in byno.items():
        cid=c['url'].split('=')[-1]
        if no in active or no in changed or c['status']=='在查' or backfill:
            try:
                enrich(c,src.api(cid,'details/'+cid))
            except (OSError,subprocess.SubprocessError,ValueError,KeyError) as exc:
                if no in changed or (c['status']=='在查' and no not in active): raise
                if no in active:
                    c['status']='在查'
                    warnings.append(no+' 详情刷新失败')
        latest=c['events'][0]
        if latest['stage'] in ('终裁征税','终止调查或复审','复审裁定','反规避裁定') and c['status']=='在查':
            c['status']='已结案'
            c['statusNote']='案卷仍显示在查，此处依据已发布的裁定标为已结案。'
        else:
            c.pop('statusNote',None)
        for e in c['events']:
            if e['stage'] not in DUTY or not re.fullmatch(r'\d{4}/\d+',e['doc']): continue
            if 'rate' in e or (not backfill and e.get('reviewed')): continue
            if not backfill and e['date']<=db['baseline'] and e['stage'] in ['措施变更','反规避裁定']: continue
            try:
                rate=parse(src.regulation(e['doc']),c['kind'])
                if rate: e['rate']=rate
                e['reviewed']=True
            except (OSError,ValueError,subprocess.SubprocessError):
                if e['date']>db['baseline']: warnings.append(no+' 法规下载失败')
    db.update(cases=sorted(byno.values(),key=lambda c:c['events'][0]['date'],reverse=True),
              checked=TODAY,sourceTimestamp=last,warnings=sorted(set(warnings)))
    if not src.cache:db['checkedAt']=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime('%Y-%m-%d %H:%M')
    return db

CATALOG=json.loads((ROOT/'products.json').read_text('utf8'))

def render(db):
    events=[e for c in db['cases'] for e in c['events']]
    if len(db['cases'])<236 or len(events)<458: raise ValueError('Incomplete history')
    for c in db['cases']:
        if not c['url'].startswith(TRON) or not all(e['url'].startswith(('https://eur-lex.europa.eu/','https://tron.trade.ec.europa.eu/')) for e in c['events']):
            raise ValueError('Unexpected link '+c['no'])
    page=(ROOT/'src/page.html').read_text('utf8')
    for asset in ('views.css', 'views.html', 'views.js', 'usa.css', 'usa.html', 'usa.js', 'flows.js', 'laws.css', 'laws.html', 'laws.js', 'fields.js', 'votes.js', 'next.js', 'passage.js', 'person.js', 'person.css', 'person.html', 'compare.js', 'network.js', 'records.js', 'china.js', 'stocks.js', 'stocks.css', 'ledger.js', 'ledger.css', 'series.js', 'eventstudy.js', 'impact.js', 'rankstats.js', 'ranking.js', 'tech.js','ballots.js','inference.js','tech.css','policy_math.js','policy_ui.js','party_model.js','party_ui.js','alignment_model.js','alignment_ui.js','loader.js','sources.js','sources.css'):
        page=page.replace('/*'+asset+'*/',(ROOT/'src'/asset).read_text('utf8'))
    us=json.loads((ROOT/'us.json').read_text('utf8'))
    if len(us['lines'])<18000:raise ValueError('Incomplete US schedule')
    flows=json.loads((ROOT/'flows.json').read_text('utf8'))
    flows['zh']=json.loads((ROOT/'hs-zh.json').read_text('utf8'))
    if not flows['us'] or not flows['eu']:raise ValueError('Empty monthly data')
    for name,payload in [('cases',db),('us',us),('flows',flows)]:
        out=ROOT/'site'/f'{name}.json'
        temp=out.with_suffix('.tmp')
        temp.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'))+'\n','utf8',newline='\n')
        temp.replace(out)
    import portable,policy_refresh
    policy_refresh.apply(ROOT)
    portable.build(ROOT/'site',page)
    page=page.replace('/*reader.js*/',(ROOT/'src/reader.js').read_text('utf8'))
    target=ROOT/'site/index.html'
    target.with_suffix('.tmp').write_text(page,'utf8')
    DB.with_suffix('.tmp').write_text(json.dumps(db,ensure_ascii=False,indent=1)+'\n','utf8')
    DB.with_suffix('.tmp').replace(DB)
    target.with_suffix('.tmp').replace(target)
    print(db.get('checked'),len(db['cases']),'cases',len(events),'events',sum('rate' in e for e in events),'rate tables')
    for w in db.get('warnings',[]): print('::warning::'+w)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--build-only',action='store_true')
    parser.add_argument('--backfill',action='store_true')
    parser.add_argument('--cache')
    args=parser.parse_args()
    db=json.loads(DB.read_text('utf8'))
    if not args.build_only: update(db,Source(args.cache),args.backfill)
    if all((ROOT/'site'/f'{name}.json').exists() for name in ('laws','people','techdata')):
        import passage
        passage.build()
    render(db)

