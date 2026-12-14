"""House Rules Committee reports, including successive rules for the same bill."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import re
import time
from lxml import html
from votes import identifier, tally

HOME = "https://rules.house.gov"


def document(raw):
    return html.fromstring(raw,parser=html.HTMLParser(encoding="utf-8"))


def text(node):
    return " ".join(node.text_content().split())


def listing(raw,congress):
    items={}
    for a in document(raw).xpath("//a[@href]"):
        url=a.get("href").strip()
        if not re.fullmatch(rf"/bill/{congress}/[\w.-]+",url):
            continue
        m=re.match(r"^((?:H|S)\.\s*(?:R\.|J\.\s*Res\.)?)\s*(\d+)\b",text(a),re.I)
        if m and (ref:=identifier(*m.groups())):
            items[ref]=url
    return items


def roll(h):
    motion=h.xpath("following-sibling::div[1]")
    if not motion:
        return
    q=text(motion[0])
    result=re.search(r"(Adopted|Defeated|Agreed to|Failed):\s*(\d+)\s*[-–—]\s*(\d+)",q,re.I)
    if not result:
        return
    data=dict(q=q[:result.start()].strip(),number=text(h).split()[-1],result=result[1],
              count=[int(result[2]),int(result[3]),None,None])
    entries=[]
    for j,col in enumerate(h.xpath("following-sibling::div[3]/div")):
        side="minority" if j==1 else "majority"
        for name in col.xpath(".//span[@class='member-name']"):
            vote=name.xpath("../following-sibling::div[1]/span")
            if vote:
                choice=text(vote[0])
                entries.append((text(name),side,"","Not Voting" if choice in ("No Vote","") else choice))
    if entries:
        try:
            full=tally(entries)
            if full["count"][:2]==data["count"][:2]:
                data.update(full)
        except ValueError:
            pass
    return data


def extract(raw,path):
    d=document(raw)
    paragraphs=[text(x) for x in d.xpath("//p")]
    ids=[m[1] for p in paragraphs if (m:=re.match(r"H\.\s*Res\.\s*(\d+|_+)\s*PDF",p,re.I))]
    reports=[]
    txt=" ".join(paragraphs)
    for m in re.finditer(r"COMMITTEE ACTION:\s*REPORTED (?:BY )?(?:A )?RECORD VOTE (?:OF )?(\d+)\s*[–—-]\s*(\d+)\s+ON\s+(\w+ \d{1,2}, \d{4})",txt,re.I):
        try:
            stamp=datetime.strptime(m[3],"%B %d, %Y").date().isoformat()
        except ValueError:
            continue
        pos=len(reports)
        rid=ids[pos] if pos<len(ids) else ""
        reports.append(dict(date=stamp,rule="H.Res. "+rid if rid.isdigit() else "第 "+str(pos+1)+" 版规则",
                       count=[int(m[1]),int(m[2]),None,None],q="Motion to report the rule",result="Adopted",committee=path,report=True))
    out=[]
    pending=[]
    idx=0
    for h in d.xpath("//h3[contains(@class,'committee-record')]"):
        item=roll(h)
        if not item or idx>=len(reports):
            continue
        if re.search(r"\bto report (the|a) (rule|resolution)",item["q"],re.I) and item["count"][:2]==reports[idx]["count"][:2]:
            report=reports[idx]
            report.update(item)
            for event in pending:
                event.update(date=report["date"],rule=report["rule"],committee=path)
                out.append(event)
            pending=[]
            idx+=1
        else:
            pending.append(item)
    return sorted(out+reports,key=lambda a:(a["date"],a.get("report",False),int(a.get("number",0))),reverse=True)


def refresh(snapshot,old,fetch):
    congress=snapshot["congress"]
    rows={r[0]:r for r in snapshot["rows"]}
    keep={k:v for k,v in old.get("items",{}).items() if k in rows} if old.get("congress")==congress else {}
    urls={}
    issues=0
    for page in range(36):
        try:
            items=listing(fetch(HOME+"/legislation"+(f"?page={page}" if page else ""),2),congress)
            if not items:
                if page==0:
                    issues+=1
                break
            for ref,url in items.items():
                if ref in rows and (page<2 or ref not in keep):
                    urls.setdefault(ref,url)
            if page>=2 and old.get("scanned"):
                break
        except Exception:
            issues+=1
            break
    deadline=time.monotonic()+250
    def inspect(item):
        ref,path=item
        if time.monotonic()<deadline:
            try:
                time.sleep(.4)
                return ref,extract(fetch(HOME+path,1),path)
            except Exception:
                pass
        return ref,None
    with ThreadPoolExecutor(3) as pool:
        for ref,items in pool.map(inspect,urls.items()):
            if items is None:
                issues+=1
            elif items and len(items)>=len(keep.get(ref,[])):
                keep[ref]=items
    for ref,items in keep.items():
        last=next((v for v in items if v.get("report")),None)
        row=rows[ref]
        if last and last["date"]>row[4]:
            row[3:5]=["规则委员会报出",last["date"]]
            row[7]=f'众议院规则委员会以 {last["count"][0]} 票赞成、{last["count"][1]} 票反对报出审议规则（{last["rule"]}）。该票数仅指委员会表决。'
    snapshot["rows"].sort(key=lambda r:r[4],reverse=True)
    print("Rules Committee",len(keep),"issues",issues,flush=True)
    return dict(items=keep,congress=congress,issues=issues,scanned=not issues)

