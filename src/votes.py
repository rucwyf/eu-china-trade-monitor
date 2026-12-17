"""Join recorded votes to legislation by official identifier, never by title similarity."""
import china
import csv
import gzip
import io
from zipfile import ZipFile
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from collections import defaultdict
from defusedxml import ElementTree as ET
from lxml import html

EP_URL = "https://github.com/HowTheyVote/data/releases/latest/download/votes.csv.gz"
CLERK = "https://clerk.house.gov/evslegacy/"
LABELS = {"HR":"H.R.", "S":"S.", "HJRES":"H.J.Res.", "SJRES":"S.J.Res.", "HRES":"H.Res."}
CHOICES = {"yea":0,"aye":0,"yes":0,"nay":1,"no":1,"present":2,"not voting":3,"not guilty":1,"guilty":0}


def value(x, key):
    return " ".join((x.findtext(key) or "").split())


def identifier(kind, num):
    key = re.sub(r"[.\s]","",kind).upper()
    return LABELS[key]+" "+num if key in LABELS else ""


def collect(bill, ref, index):
    """Keep structured links and a fallback when the roll-call service is delayed."""
    rules, votes, oral = [], {}, []
    for item in bill.findall("relatedBills/item"):
        if value(item,"type")=="HRES" and any(value(d,"type")=="Procedurally related"
                for d in item.findall("relationshipDetails/item")):
            rules.append("H.Res. "+value(item,"number"))
    for action in bill.findall("actions/item"):
        text, date = value(action,"text"),value(action,"actionDate")
        rule = re.match(r"(?:Rules Committee Resolution|Rule) H\.?\s*Res\.?\s*(\d+)",text,re.I)
        if rule:
            rules.append("H.Res. "+rule[1])
        recorded = action.findall("recordedVotes/recordedVote")
        for v in recorded:
            n = value(v,"rollNumber")
            if n.isdigit() and date:
                k = value(v,"chamber")[:1]+date[:4]+"-"+n.zfill(4)
                if k[0] in "HS":
                    votes[k] = [date,text]
        if not recorded and re.search(r"\b(voice vote|by unanimous consent|without objection|ordered to be reported.*by.*vote)\b",text,re.I):
            if re.search(r"pass|agree|report|reject|adopt",text,re.I) and not re.search(r"reconsider|without objection.*(co)?sponsor|withdraw|committee discharged",text,re.I):
                if text.startswith("ASSUMING FIRST SPONSORSHIP"):
                    continue
                text=re.sub(r"^(?:Passed/agreed to in (?:Senate|House)|Resolving differences -- (?:House|Senate) actions):\s*","",text)
                clean=re.split(r"\s+\((?:text|consideration|CR)[ :]",text)[0]
                if [date,clean] not in oral:
                    oral.append([date,clean])
    if rules or votes or oral:
        index[ref] = [sorted(set(rules)),votes,oral]


def house_entries(raw,year):
    for tr in html.fromstring(raw).xpath("//tr"):
        cells = [" ".join(t.text_content().split()) for t in tr.xpath("./td")]
        if len(cells)!=6 or not cells[0].isdigit():
            continue
        n,day,issue,q,result,title = cells
        hit = re.fullmatch(r"([A-Za-z.\s]+)\s*(\d+)",issue)
        if not hit:
            continue
        ref = identifier(*hit.groups())
        if not ref:
            continue
        targets = set()
        if ref.startswith("H.Res."):
            if not re.search(r"providing for (?:the )?(?:further )?consideration|relating to consideration",title,re.I):
                continue
            for m in re.finditer(r"\b(H\.\s*J\.\s*Res\.|S\.\s*J\.\s*Res\.|H\.\s*R\.|S\.)\s*(\d+)\b",title,re.I):
                targets.add(identifier(*m.groups()))
        else:
            targets.add(ref)
        date = datetime.strptime(day+"-"+str(year),"%d-%b-%Y").date().isoformat()
        yield f"H{year}-{int(n):04d}",ref,targets,dict(date=date,q=q,result={"F":"Failed","P":"Passed","A":"Agreed to"}.get(result,result))


def tally(entries):
    ballots = [[],[],[],[]]
    party = defaultdict(lambda:[0,0,0,0])
    for name,p,state,v in entries:
        i = CHOICES.get(v.lower())
        if i is None:
            raise ValueError("unknown vote "+v)
        party[p][i]+=1
        ballots[i].append((name,p,state))
    if not party:
        raise ValueError("missing members")
    return dict(count=list(map(len,ballots)),by=dict(party),ballots=ballots)


def parse_roll(key, raw):
    root = ET.fromstring(raw)
    if key[0]=="H":
        m = root.find("vote-metadata")
        if int(value(m,"rollcall-num"))!=int(key[6:]):
            raise ValueError("wrong roll")
        date=datetime.strptime(value(m,"action-date"),"%d-%b-%Y").date().isoformat()
        def members():
            for a in root.findall("vote-data/recorded-vote"):
                leg = a.find("legislator")
                yield (leg.text or leg.get("sort-field",""),leg.get("party",""),leg.get("state",""),value(a,"vote"))
        record = tally(members())
        official = [int(value(m,"vote-totals/totals-by-vote/"+s+"-total") or 0)
                    for s in ["yea","nay","present","not-voting"]]
        if record["count"] != official:
            raise ValueError("inconsistent totals")
        record.update(date=date,q=value(m,"vote-question"),result=value(m,"vote-result"))
    else:
        if int(value(root,"vote_number"))!=int(key[6:]):
            raise ValueError("wrong roll")
        record=tally((value(m,"last_name")+", "+value(m,"first_name"),value(m,"party"),value(m,"state"),value(m,"vote_cast"))
                     for m in root.findall("members/member"))
        record.update(q=value(root,"vote_question_text") or value(root,"question"),result=value(root,"vote_result"))
        tie=value(root,"tie_breaker/by_whom")
        if tie:
            record["tie"]=tie+" · "+value(root,"tie_breaker/tie_breaker_vote")
    return record


def url(key,congress):
    year,n=int(key[1:5]),int(key[6:])
    if key[0]=="H":
        return f"https://clerk.house.gov/evs/{year}/roll{n:03d}.xml"
    session=year-(1789+(congress-1)*2)+1
    return f"https://www.senate.gov/legislative/LIS/roll_call_votes/vote{congress}{session}/vote_{congress}_{session}_{n:05d}.xml"


def backup(date,text):
    rec={"date":date,"q":text}
    m=re.search(r"\b(\d{1,3})\s*[-–]\s*(\d{1,3})(?:,\s*(\d+)\s+Present)?\b(?!\s*[-/])",text)
    if m and re.search("vote|yeas|nays|recorded",text,re.I):
        rec["count"]=[int(m[1]),int(m[2]),int(m[3]) if m[3] else None,None]
    if re.search(r"failed|rejected|not (?:invoked|agreed)",text,re.I):
        rec["result"]="Failed"
    elif re.search(r"passed|agreed|invoked|adopted",text,re.I):
        rec["result"]="Passed"
    return rec


def merge_stage(row,keys,records):
    for key in sorted(keys,reverse=True):
        vote = records[key]
        if vote["date"] < row[4]:
            continue
        q, result,rule=vote["q"],vote.get("result",""),vote.get("rule")
        if rule and "agreeing to the resolution" in q.lower():
            if result not in ("Failed","Passed","Agreed to","Rejected"):
                continue
            if vote["date"]==row[4] and row[3] in ("两院已表决","送交总统","否决后审议"):
                return
            fail=result in ("Failed","Rejected")
            row[3:5]=["程序受阻" if fail else "审议规则通过",vote["date"]]
            row[7]=f"众议院{'未通过' if fail else '通过'}审议规则 {rule}。本次表决针对审议程序。"
            return
        if not rule and vote["date"]>=row[4]:
            if vote["date"]>row[4]:
                row[4]=vote["date"]
                row[7]=q+" · "+result
                if "passage" in q.lower() and result=="Passed":
                    row[3]="两院已表决" if row[2] in ("s","sjres") and row[3]=="一院通过" else "一院通过"
                else:
                    row[3]="全院表决"
            return


def american(snapshot,old,fetch,today):
    idx=snapshot.pop("_index")
    congress=snapshot["congress"]
    old=old if old.get("congress")==congress else {}
    members=old.get("members",[])
    codes={tuple(m):i for i,m in enumerate(members)}
    active={r[0] for r in snapshot["rows"]+snapshot.get("archive",[])}
    links=defaultdict(set)
    linked=defaultdict(set)
    base,voice={},{}
    for ref,(rules,items,oral) in idx.items():
        for rule in rules:
            linked[rule].add(ref)
        for key,action in items.items():
            links[ref].add(key)
            base[key]=backup(*action)
        if oral:
            voice[ref]=oral
    issues=[]
    try:
        archive=fetch(f"https://www.govinfo.gov/bulkdata/BILLSTATUS/{congress}/hres/BILLSTATUS-{congress}-hres.zip")
        with ZipFile(io.BytesIO(archive)) as z:
            for name in z.namelist():
                if not name.endswith(".xml"):
                    continue
                b=ET.fromstring(z.read(name)).find("bill")
                rule="H.Res. "+value(b,"number")
                if rule not in linked or "consideration" not in value(b,"title").lower():
                    continue
                tmp={}
                collect(b,rule,tmp)
                for key,action in tmp.get(rule,([],{},[]))[1].items():
                    base[key]=dict(backup(*action),rule=rule)
                    for ref in linked[rule]:
                        links[ref].add(key)
    except Exception as e:
        print("GPO rule supplement",str(e)[:120],flush=True)
        issues.append("H.Res.")
    for year in range(1789+(congress-1)*2,today.year+1):
        root=CLERK+str(year)+"/"
        try:
            pages=sorted(set(re.findall(r'ROLL_\d+\.asp',fetch(root+"index.asp").decode(errors="ignore"),re.I)),reverse=True)
            if not pages:
                raise ValueError("no pages in Clerk index")
            for page in pages:
                for key,ref,targets,item in house_entries(fetch(root+page),year):
                    if ref.startswith("H.Res."):
                        item["rule"]=ref
                        targets=linked.get(ref) or targets
                    targets=targets & active
                    if targets:
                        for target in targets:
                            links[target].add(key)
                        base.setdefault(key,{}).update(item)
        except Exception as e:
            issues.append(str(year))
            print("House index",year,str(e)[:100],flush=True)
    for ref,keys in old.get("links",{}).items():
        if ref in active:
            for key in keys:
                if key not in base or old["rolls"][key].get("rule"):
                    links[ref].add(key)
                    base.setdefault(key,old["rolls"][key])
    rolls={}
    deadline=time.monotonic()+420
    def get_roll(key):
        cached=old.get("rolls",{}).get(key)
        if cached and cached.get("ballots"):
            return cached
        record=base[key].copy()
        if time.monotonic()<deadline:
            try:
                time.sleep(.18)
                record.update(parse_roll(key,fetch(url(key,congress),1)))
            except Exception as e:
                print("roll fallback",key,str(e)[:90],flush=True)
        return record
    keys=sorted(base,key=lambda k:(k[1:5],k[0]=="H",k[6:]),reverse=True)
    with ThreadPoolExecutor(5) as pool:
        for key,rec in zip(keys,pool.map(get_roll,keys)):
            for bucket in rec.get("ballots",[]):
                for i,m in enumerate(bucket):
                    if isinstance(m,int):
                        continue
                    if m not in codes:
                        codes[m]=len(members)
                        members.append(m)
                    bucket[i]=codes[m]
            rolls[key]=rec
    out={ref:sorted(keys,key=lambda k:(rolls[k]["date"],k),reverse=True) for ref,keys in links.items()}
    for r in snapshot["rows"]:
        if r[0] in out:
            merge_stage(r,out[r[0]],rolls)
    snapshot["rows"].sort(key=lambda r:r[4],reverse=True)
    print("US votes",len(rolls),"with ballots",sum("ballots" in x for x in rolls.values()),"bills",len(out),flush=True)
    return dict(congress=congress,rolls=rolls,links=out,voice=voice,members=members,issues=issues,checked=today.isoformat())


def european(raw,rows):
    active={r[0] for r in rows}
    out=defaultdict(list)
    with gzip.open(io.BytesIO(raw),"rt",encoding="utf-8-sig") as f:
        for x in csv.DictReader(f):
            ref=x["procedure_reference"]
            if ref not in active and x["id"] not in china.EP:
                continue
            count=[int(x["count_"+p]) if x["count_"+p] else None for p in ("for","against","abstention","did_not_vote")]
            label=" · ".join(filter(None,[x["reference"],x["description"],x["amendment_subject"]]))
            out[ref].append(dict(date=x["timestamp"][:10],id=x["id"],q=label or x["display_title"],
                         main=x["is_main"]=="True",stage=x["procedure_stage"],count=count,result=x["result"]))
            if x["id"] in china.EP:
                out[ref][-1].update(cn=china.EP[x["id"]],title=x["display_title"])
    for items in out.values():
        items.sort(key=lambda r:(r["date"],int(r["id"])),reverse=True)
    if not out:
        raise ValueError("no matching European votes")
    print("EP votes",sum(map(len,out.values())),len(out),flush=True)
    return dict(out)



# Stable European Parliament member IDs for the president and committee chairs.
EP_MEMBERS = dict(zip(
    "118859 124806 256926 197500 204332 1909 125106 197412 197697 257133 256805 257727 197517 257047 86793 125065 197658 197552 257034 256964 124866 197606 197426 197702 197545".split(),
    ("robertametsola davidmcallister marieagnesstrackzimmermann mounirsatouri barryandrews "
     "berndlange johanvanovertveldt niclasherbst aurorelalucq pasqualetridico liandersson "
     "pierfrancescomaran adamjarubas borysbudka annacavazzini elissavetvozembergvrionidi "
     "dragosbenea veronikavrecionova carmencrespodiaz nelariehl ilhankyuchyuk javierzarzalejos "
     "svensimon linagalvez bogdanrzonca").split(), strict=True))

def european_groups(items,old,fetch):
    """Reuse a group breakdown only if the roll id and aggregate counts still agree."""
    cache = {v["id"]:v for seq in old.get("items",{}).values() for v in seq if v.get("by")}
    missing = {}
    for seq in items.values():
        for v in seq:
            prev=cache.get(v["id"])
            if prev and prev["count"]==v["count"] and "who" in prev:
                v.update(by=prev["by"],who=prev["who"])
            else:
                missing[v["id"]]=v
    if not missing:
        return
    raw=fetch(EP_URL.replace("votes.csv.gz","member_votes.csv.gz"),2)
    individuals=defaultdict(dict)
    buckets=defaultdict(lambda:defaultdict(lambda:[0,0,0,0]))
    choices={"FOR":0,"AGAINST":1,"ABSTENTION":2,"DID_NOT_VOTE":3}
    with gzip.open(io.BytesIO(raw),"rt",encoding="utf-8-sig") as f:
        rows=csv.reader(f)
        header=next(rows)
        im=header.index("member_id") if "member_id" in header else None
        ix,ig,ip=[header.index(k) for k in ("vote_id","group_short_label","position")]
        for row in rows:
            if row[ix] in missing:
                if im is not None and row[im] in EP_MEMBERS:
                    individuals[row[ix]][EP_MEMBERS[row[im]]]=choices[row[ip]]
                buckets[row[ix]][row[ig] or "未列明"][choices[row[ip]]]+=1
    for id,by in buckets.items():
        if list(map(sum,zip(*by.values())))==missing[id]["count"]:
            missing[id].update(by=dict(by),who=individuals[id])
    print("EP group totals",sum("by" in r for r in missing.values()),"of",len(missing),flush=True)
