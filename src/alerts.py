"""Check official veto and reconsideration notices independently of BILLSTATUS."""
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import json,re
from lxml import html
from defusedxml import ElementTree as ET
import laws,votes

WH="https://www.whitehouse.gov/briefings-statements/feed/"
FLOOR="https://clerk.house.gov/FloorSummary/ViewFloorActions"
BJ=timezone(timedelta(hours=8))
def whitehouse(raw):
    for item in ET.fromstring(raw).findall(".//item"):
        title=item.findtext("title","")
        link=item.findtext("link","")
        m=re.fullmatch(r"(?:Congressional Bill )?(H\.R\.|S\.|H\.J\.Res\.|S\.J\.Res\.)\s*(\d+)\s+Vetoed",title.strip(),re.I)
        if not m or not link.startswith("https://www.whitehouse.gov/"):continue
        date=parsedate_to_datetime(item.findtext("pubDate"))
        try:
            from zoneinfo import ZoneInfo
            day=date.astimezone(ZoneInfo("America/New_York")).date()
        except (ImportError,KeyError):
            day=date.astimezone(timezone(timedelta(hours=-5 if date.month in (1,2,12) else -4))).date()
        yield votes.identifier(*m.groups()),dict(date=str(day),label="白宫 · 总统否决",url=link,stage="否决后审议",kind="veto")

def floor(raw):
    for tr in html.fromstring(raw).xpath("//tr"):
        cells=[" ".join(td.text_content().split()) for td in tr.xpath("./td")]
        if len(cells)!=4:continue
        _,stamp,ref,text=cells
        if not re.search(r"veto message|objections of the President",text,re.I):continue
        if not re.match(r"DEBATE|The Chair laid before",text,re.I):continue
        day=datetime.strptime(stamp[:10],"%m/%d/%Y").date()
        debate=text.upper().startswith("DEBATE")
        yield ref,dict(date=str(day),label="众议院 · "+("开始辩论是否推翻否决" if debate else "收到总统否决咨文"),url=FLOOR,stage="否决后审议",kind="debate" if debate else "message")

def reconsideration(row,us):
    for key in us.get("links",{}).get(row[0],[]):
        v=us["rolls"][key]
        if v.get("rule") or not re.search("over.*rid.*veto|objections of the president|notwithstanding the veto",v["q"],re.I):continue
        result=v.get("result","")
        if not re.search(r"passed|failed|agreed to|rejected|sustained|overridden",result,re.I):continue
        passed=not re.search(r"failed|rejected|not agreed|sustained",result,re.I)
        stage="推翻否决未通过" if not passed else ("众院推翻否决" if key[0]=="H" else "参院推翻否决")
        yield dict(date=v["date"],label=stage,stage=stage,kind="override",key=key)

def senate(data,fetch,year):
    congress=data['bills']['congress']
    session=year-(1789+2*(congress-1))+1
    if session not in (1,2):return
    us=data['usVotes']
    root=ET.fromstring(fetch(f'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_{congress}_{session}.xml',2))
    if root.findtext('congress')!=str(congress) or root.findtext('congress_year')!=str(year):raise ValueError('Senate menu mismatch')
    for node in root.findall('votes/vote'):
        if not re.search(r'overrid.*veto|objections of the president',votes.value(node,'question')+' '+votes.value(node,'title'),re.I):continue
        match=re.fullmatch(r'([A-Za-z.\s]+)\s*(\d+)',votes.value(node,'issue'))
        if not match:continue
        ref=votes.identifier(*match.groups())
        if not ref:continue
        key=f"S{year}-{int(node.findtext('vote_number')):04d}"
        links=us['links'].setdefault(ref,[])
        if not us['rolls'].get(key,{}).get('ballots'):
            date=datetime.strptime(node.findtext('vote_date')+'-'+str(year),'%d-%b-%Y').date().isoformat()
            rec=dict(date=date,q=votes.value(node,'question'),result=votes.value(node,'result'),
                     count=[int(node.findtext('vote_tally/'+x)) for x in ['yeas','nays']]+[None,None])
            us['rolls'][key]=rec
            if key not in links:links.insert(0,key)
            detail=votes.parse_roll(key,fetch(votes.url(key,congress),2))
            if rec['count'][:2]!=detail['count'][:2]:raise ValueError('Senate tally changed')
            codes={tuple(v):i for i,v in enumerate(us['members'])}
            for bucket in detail['ballots']:
                for i,m in enumerate(bucket):
                    if m not in codes:
                        codes[m]=len(us['members']);us['members'].append(m)
                    bucket[i]=codes[m]
            rec.update(detail)
        if key not in links:links.insert(0,key)

def refresh(data,fetch):
    bills=data["bills"]
    signals=data.setdefault("alerts",{})
    if signals.get("congress")!=bills["congress"]:
        signals=dict(congress=bills["congress"],items={})
        data["alerts"]=signals
    items=signals["items"]
    rows={r[0]:r for r in bills["rows"]+bills.get("archive",[])}
    failures=[]
    now=datetime.now(BJ).strftime("%Y-%m-%d %H:%M")
    for name,url,parse in (("白宫",WH,whitehouse),("众院",FLOOR,floor)):
        try:
            raw=fetch(url,2)
            if name=="白宫" and not ET.fromstring(raw).findall(".//item"):raise ValueError("Empty feed")
            if name=="众院" and b"Floor Activity" not in raw and b"<tr" not in raw:raise ValueError("Empty floor page")
            for ref,event in parse(raw):
                if ref in rows and event["date"]>=rows[ref][5]:
                    items.setdefault(ref,{})[event["kind"]]=event
            signals[name]=now
        except Exception as exc:
            print(name,"notice unavailable",str(exc)[:110]);failures.append(name)
    if data.get('usVotes',{}).get('members'):
        try:
            senate(data,fetch,datetime.now(timezone(timedelta(hours=-5))).year)
            signals['参院']=now
        except Exception as exc:
            print('Senate veto menu',str(exc)[:100]);failures.append('参院')
    signals["failed"]=failures
    for ref,row in rows.items():
        for event in reconsideration(row,data.get("usVotes",{})):
            items.setdefault(ref,{})[event["key"]]=event
    for ref,events in items.items():
        if ref not in rows:continue
        row=rows[ref]
        if row[3] in ("已成法","口袋否决","推翻否决后成法") or "pocket veto" in row[7].lower():continue
        ordered=sorted(events.values(),key=lambda e:(e["date"],["veto","message","debate","override"].index(e["kind"])))
        event=ordered[-1]
        if row[3]=="推翻否决未通过" and row[4]>event["date"]:continue
        if event["kind"]!="override" and row[4]>event["date"] and row[3] not in ("送交总统","两院已表决"):continue
        if event["kind"]!="override" and row[3] in ("推翻否决未通过","众院推翻否决","参院推翻否决","两院推翻否决"):continue
        stage=event["stage"]
        if {"众院推翻否决","参院推翻否决"}<={e["stage"] for e in ordered}:stage="两院推翻否决"
        if row[3]=="两院推翻否决" and stage!="推翻否决未通过":stage=row[3]
        if stage=="两院推翻否决":stage="推翻否决后成法"
        row[3:5]=[stage,max(row[4],event["date"])]
        row[7]="最新核验："+("两院推翻总统否决，法案已成法" if stage=="推翻否决后成法" else event["label"])+"。"
    closed={"推翻否决后成法","已成法","口袋否决","未通过或终止","推翻否决未通过","两院推翻否决"}
    bills["rows"]=sorted((r for r in rows.values() if r[3] not in closed),key=lambda r:r[4],reverse=True)
    bills["archive"]=sorted((r for r in rows.values() if r[3] in closed),key=lambda r:r[0])
    print("Veto records",len(items),"failed",failures)

if __name__=="__main__":
    data=json.loads(laws.TARGET.read_text("utf8")[len(laws.PREFIX):].strip().rstrip(";"))
    refresh(data,laws.fetch)
    laws.TARGET.write_text(laws.PREFIX+json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("<",r"\u003c")+";\n",encoding="utf8",newline="\n")
