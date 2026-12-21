"""Build a separate, lazily loaded legislation snapshot from public US and EP registers."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from io import BytesIO
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile
import gzip
import json
import re
import time
import sys
import votes
import china
import history
import passage_archive
import committee
from defusedxml import ElementTree as ET
from lxml import html

TARGET = Path(__file__).resolve().parents[1] / "site/laws.js"
PREFIX = "window.LAWBOOK="
EP = "https://oeil.europarl.europa.eu/oeil/en/"
GPO = "https://www.govinfo.gov/bulkdata/BILLSTATUS/"
KINDS = {"hr":"H.R.", "s":"S.", "hjres":"H.J.Res.", "sjres":"S.J.Res."}
TODAY = datetime.now(timezone.utc).date()
CONGRESS = (TODAY.year - 1789 - int((TODAY.month, TODAY.day)<(1,3))) // 2 + 1


def fetch(url, attempts=3):
    for n in range(attempts):
        try:
            req = Request(url, headers={"User-Agent":"TradeMonitor/1.0 (+https://github.com/rucwyf/eu-china-trade-monitor)",
                                        "Accept-Encoding":"gzip"})
            with urlopen(req, timeout=65) as r:
                data = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    data = gzip.decompress(data)
                if not data:
                    raise ValueError("empty response")
                return data
        except Exception:
            if n + 1 == attempts:
                raise
            time.sleep(2 ** n)


def clean(s):
    return " ".join((s or "").split())


def val(x, key):
    return clean(x.findtext(key))


def bill_record(xml,index=None,archive=None,cn=None,tech=None,signals=None):
    b = ET.fromstring(xml).find("bill")
    k = val(b, "type").lower()
    number = val(b, "number")
    latest = val(b, "latestAction/text")
    row=None
    if tech is not None:
        row=history.detect(b,CONGRESS,k,number)
        if row:tech.append(row)
    if signals is not None:
        sig=passage_archive.signals(b,bool(row))
        if sig:signals[KINDS[k]+" "+number]=sig
    if cn is not None:china.collect(b,KINDS[k]+" "+number,CONGRESS,cn)
    people = []
    for s in b.findall("sponsors/item"):
        name = clean(" ".join(val(s,part) for part in ("firstName","middleName","lastName")))
        people.append([name or val(s,"fullName"),val(s,"party"),val(s,"state")]+([val(s,"bioguideId")] if val(s,"bioguideId") else []))
    def close(status=None):
        if archive is not None:
            status=status or ("已成法" if b.find("laws/item") is not None or re.search(r"^(Became |Signed by President)",latest,re.I) else "未通过或终止")
            archive.append([KINDS[k]+" "+number,val(b,"title"),k,status,val(b,"latestAction/actionDate"),
                            val(b,"introducedDate"),people,latest,val(b,"policyArea/name"),passage_archive.filed(b)])
            if index is not None:votes.collect(b,KINDS[k]+" "+number,index)
    # PLAW-119publ120 identifies S.766. The House file repeats that number without enactment.
    conflict=k=="hr" and number=="766" and val(b,"laws/item/number")=="119-120"
    if (not conflict and b.find("laws/item") is not None) or re.search(r"^(Became (Public|Private) Law|Signed by President)", latest, re.I):
        return close()
    acts = "\n".join(val(i,"text") for i in b.findall("actions/item"))+"\n"+latest
    if re.search(r"^(Became (?:Public|Private) Law|Signed by President)",acts,re.M|re.I):return close("已成法")
    if re.search(r"^Pocket Veto",acts,re.M|re.I):return close("口袋否决")
    if re.search(r"^Veto sustained",acts,re.M|re.I):return close("推翻否决未通过")
    if re.search(r"^(Failed of passage|Failed to pass (House|Senate)|On passage Failed|Veto sustained|On (the )?motion to override .*Failed)", latest, re.I) and not re.search("veto|objections of the President",acts,re.I):
        return close()
    codes = {val(i,"actionCode") for i in b.findall("actions/item")}
    versions = {val(i,"type").lower() for i in b.findall("textVersions/item")}
    house = "engrossed in house" in versions or re.search(r"^(Passed (?:the )?House|On passage Passed|Passed/agreed to in House|On agreeing to the resolution Agreed to)", acts, re.M|re.I)
    senate = "engrossed in senate" in versions or re.search(r"^(Passed (?:the )?Senate|Passed/agreed to in Senate|Resolution agreed to in Senate)", acts, re.M|re.I)
    override={x.lower() for x in re.findall(r"^Passed (House|Senate) over veto",acts,re.M|re.I)}
    if override:
        stage="两院推翻否决" if len(override)>1 else ("众院推翻否决" if next(iter(override)).lower()=="house" else "参院推翻否决")
    elif re.search(r"^Failed of passage in .* over veto|^On (the )?motion to override .*Failed",acts,re.M|re.I):
        return close("推翻否决未通过")
    elif "E30000" in codes or re.search(r"^Vetoed by (the )?President",acts,re.M|re.I):
        stage="否决后审议"
    elif re.search(r"^(On motion to suspend .*Failed|Motion to (?:discharge|proceed).*rejected|Rule H\. Res\. .*failed passage)", latest, re.I):
        stage = "程序受阻"
    elif "E20000" in codes or latest.startswith("Presented to President"):
        stage = "送交总统"
    elif (house and senate) or "enrolled bill" in versions:
        stage = "两院已表决"
    elif house or senate:
        stage = "一院通过"
    elif codes & {"H12100","H12200"} or re.search("^Placed on .*Calendar|^Reported", acts, re.M):
        stage = "提交全院"
    elif b.find("committees/item") is not None or "referred" in latest.lower():
        stage = "委员会审议"
    else:
        stage = "已提出"
    if index is not None:
        votes.collect(b,KINDS[k]+" "+number,index)
    return [KINDS[k]+" "+number, val(b,"title"), k, stage, val(b,"latestAction/actionDate"),
            val(b,"introducedDate"),people,latest,val(b,"policyArea/name")]


def bills(old):
    index,archive_rows,cn,tech,signals = {},[],{},[],{}
    def read_kind(k):
        z = fetch(f"{GPO}{CONGRESS}/{k}/BILLSTATUS-{CONGRESS}-{k}.zip")
        with ZipFile(BytesIO(z)) as archive:
            rows = [r for f in archive.namelist() if f.endswith(".xml") and (r:=bill_record(archive.read(f),index,archive_rows,cn,tech,signals))]
        print(k, len(rows), flush=True)
        if not rows and TODAY.month != 1:
            raise ValueError(k+" no bills")
        return rows
    with ThreadPoolExecutor(2) as pool:
        rows = sum(pool.map(read_kind, KINDS), [])
    return {"congress":CONGRESS, "rows":rows, "signals":dict(sorted(signals.items())), "tech":sorted(tech,reverse=True), "china":dict(sorted(cn.items())), "archive":sorted(archive_rows,key=lambda r:r[0]), "_index":index}


def agenda(old):
    base = "https://www.reginfo.gov/public/do/"
    try:
        index = fetch(base+"eAgendaXmlReport", 1)
    except Exception:
        base = base.replace("www.", "mobile.")
        index = fetch(base+"eAgendaXmlReport")
    edition = max(re.findall(r"REGINFO_RIN_DATA_(\d{6})\.xml", index.decode(errors="replace")))
    if old.get("edition") == edition and old.get("rows"):
        return old
    root = ET.fromstring(fetch(base+"XMLViewFileAction?f=REGINFO_RIN_DATA_"+edition+".xml"))
    stamp = root.get("RUN_DATE","")[:10]
    stages = {"Prerule Stage":"预备规则","Proposed Rule Stage":"拟议规则","Final Rule Stage":"最终规则制定","Long-Term Actions":"长期计划"}
    rows = []
    for r in root.findall("RIN_INFO"):
        stage = val(r,"RULE_STAGE")
        if stage not in stages:
            continue
        agency = val(r,"AGENCY/NAME")
        parent = val(r,"PARENT_AGENCY/NAME")
        dates = [val(t,"TTBL_DATE")+" "+val(t,"TTBL_ACTION") for t in r.findall("TIMETABLE_LIST/TIMETABLE")]
        rows.append([val(r,"RIN"),val(r,"RULE_TITLE"),"rin",stages[stage],stamp,"",
                     [[agency,"",parent if parent != agency else ""]]," · ".join(dates),val(r,"PRIORITY_CATEGORY")])
    return {"edition":edition,"published":stamp,"rows":rows}



EP_STAGES = {"452":"议会准备","472":"待委员会决定","13160":"重新征询意见","475":"待议会表决",
             "594000":"待议会一读","595000":"待全会辩论或表决","478":"待理事会一读","479":"待议会二读",
             "497":"待签署","496":"待最终决定"}
REG_TYPES = set("COD CNS APP BUD BUI NLE INL DEA RPS ACI REG AVC SYN".split())


def ep_list(query):
    items = ET.fromstring(fetch(EP+"search/export/XML?"+query)).find("items")
    total = int(items.get("count"))
    if total != len(items) and total <= 500:
        raise ValueError(f"Incomplete EP response {query}: {len(items)}/{total}")
    return total, list(items)


def ep_detail(ref):
    time.sleep(.45)
    tree = html.fromstring(fetch(EP+"procedure-file?reference="+ref, 1), parser=html.HTMLParser(encoding="utf-8"))
    instrument, actor, doc, date, event = "", "", "", "", ""
    preparatory = ""
    for tr in tree.xpath("//tr"):
        cells = [clean(t.text_content()) for t in tr.xpath("./td|./th")]
        if len(cells)<2:
            continue
        if cells[0]=="Legislative instrument":
            instrument = cells[1]
        if re.fullmatch(r"\d\d/\d\d/\d{4}", cells[0]):
            dt = "-".join(cells[0].split("/")[::-1])
            if dt <= TODAY.isoformat() and dt >= date:
                date, event = dt, cells[1]
        if cells[0] == "Preparatory document" and cells[1].startswith("COM(") and tr.xpath("ancestor::div[@id='es_accordion-item-doc-gateway-EC']"):
            preparatory = cells[1]
        if cells[0] in ("Legislative proposal","Non-legislative basic document","Legislative initiative",
                        "Draft delegated act","Delegated act","Draft implementing act","Draft budget","Draft legislative act"):
            section = tr.xpath("ancestor::div[starts-with(@id,'es_accordion-item-doc-gateway-')][1]/@id")
            if section:
                who = section[0].split("-")[-1]
                org = {"EC":"欧盟委员会","CSL":"欧盟理事会","EP":"欧洲议会","ECB":"欧洲央行"}.get(who)
                if org and not actor:
                    actor, doc = org, cells[1]
    if not tree.xpath("//main"):
        raise ValueError("EP procedure missing")
    if not actor and preparatory:
        actor, doc = "欧盟委员会（准备文件）", preparatory
    return [actor,doc,instrument,date,event]


def parliament(old):
    facets = json.loads(fetch(EP+"search/facets"))["fields"]
    fields = {x["name"]:x["availableValues"] for x in facets if "availableValues" in x}
    ongoing = next(g for g in fields["procedureStage"] if g["value"]=="PROC_V")
    types = [t for g in fields["procedureType"] for t in g.get("children",[]) if t["label"].split()[0] in REG_TYPES]
    rows = {}
    for status in ongoing["children"]:
        code = status["value"]
        stage = EP_STAGES.get(code, status["label"].rsplit(" (",1)[0])
        if stage=="Awaiting Council decision, 2nd reading":stage="待理事会二读"
        query = "procedureStage="+code
        total, items = ep_list(query)
        if total>500:
            items = []
            for t in types:
                n, part = ep_list(query+"&procedureType="+t["value"])
                if n != len(part):
                    raise ValueError("EP type export overflow")
                items.extend(part)
        for i in items:
            ref = val(i,"reference")
            kind = ref.split("(")[-1].rstrip(")")
            if kind not in REG_TYPES:
                continue
            date = val(i,"lastpubdate")
            date = datetime.strptime(date,"%a %b %d %Y").date().isoformat() if date else ""
            people = []
            for p in i.findall("rapporteur/rapporteur"):
                person = clean(p.text)
                match = re.fullmatch(r"(.*) \(([^()]+)\)",person)
                people.append(list(match.groups()) if match else [person,""])
            rows[ref]=[ref,val(i,"title"),kind,stage,date,"",people,"",val(i,"committee/committee")]
    print("OEIL",len(rows),flush=True)
    cache = {r[0]:r for r in old.get("rows",[]) if len(r)>9 and r[9]}
    deadline = time.monotonic()+900
    def enrich(row):
        prev = cache.get(row[0])
        if prev and prev[3:5]==row[3:5] and (prev[9][0] or len(prev[9])>5):
            row.append(prev[9])
        elif row[2] in {"INL","REG","BUI"}:
            row.append(["欧洲议会","","","",""])
        elif time.monotonic()>deadline:
            row.append(None)
        else:
            try:
                detail = ep_detail(row[0])
                if not detail[0]:
                    detail.append("checked")
                row.append(detail)
            except Exception as e:
                print("EP detail", row[0], str(e)[:90], flush=True)
                row.append(None)
        if row[2]=="DEA" and (not row[9] or not row[9][0]):
            row[9]=["欧盟委员会","按授权法案程序识别","","",""]
        return row
    with ThreadPoolExecutor(3) as pool:
        records = list(pool.map(enrich, rows.values()))
    print("EP actor",sum(bool(r[9] and r[9][0]) for r in records),flush=True)
    return {"rows":records}


def main():
    data = json.loads(TARGET.read_text(encoding="utf8")[len(PREFIX):].strip().rstrip(";")) if TARGET.exists() else {}
    jobs = {"bills":bills,"agenda":agenda,"eu":parliament}
    errors = []
    with ThreadPoolExecutor(3) as pool:
        pending = {key:pool.submit(fn, data.get(key,{})) for key,fn in jobs.items()}
        for key,task in pending.items():
            try:
                snapshot = task.result()
                rows = snapshot["rows"]
                ids = {r[0] for r in rows}
                if not rows or len(ids)!=len(rows) or any(not r[0] or not r[1] for r in rows):
                    raise ValueError("missing or duplicate records")
                if len(rows)<len(data.get(key,{}).get("rows",[]))*.65 and (key!="bills" or data[key].get("congress")==CONGRESS):
                    raise ValueError("unusual decline in coverage")
                snapshot.update(checked=TODAY.isoformat(),failed=False)
                rows.sort(key=lambda r:(r[4],r[0]),reverse=True)
                data[key]=snapshot
                print(key,len(rows),rows[0][4],flush=True)
            except Exception as e:
                import traceback
                traceback.print_exc()
                errors.append(key)
                data.setdefault(key,{"rows":[]})["failed"]=True
    if "bills" not in errors:
        try:
            data["usVotes"]=votes.american(data["bills"],data.get("usVotes",{}),fetch,TODAY)
        except Exception as exc:
            print("US votes error",repr(exc),flush=True)
            data["bills"].pop("_index",None)
            errors.append("usVotes")
            data.setdefault("usVotes",{})["failed"]=True
    if "bills" not in errors:
        try:
            data["committee"]=committee.refresh(data["bills"],data.get("committee",{}),fetch)
        except Exception as exc:
            print("Committee refresh",repr(exc),flush=True)
            data.setdefault("committee",{})["issues"]=1
    try:
        items=votes.european(fetch(votes.EP_URL),data["eu"]["rows"])
        try:
            votes.european_groups(items,data.get("epVotes",{}),fetch)
        except Exception as e:
            print("Group tally fallback",repr(e),flush=True)
        data["epVotes"]=dict(items=items,checked=TODAY.isoformat())
    except Exception as exc:
        print("EP votes error",repr(exc),flush=True)
        errors.append("epVotes")
        data.setdefault("epVotes",{})["failed"]=True
    data["checkedBJ"]=datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M")
    TARGET.parent.mkdir(exist_ok=True)
    raw = json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("<",r"\u003c")
    TARGET.write_text(PREFIX+raw+";\n",encoding="utf-8",newline="\n")
    if errors:
        sys.exit("Failed sources: "+",".join(errors))


if __name__=="__main__":
    main()
