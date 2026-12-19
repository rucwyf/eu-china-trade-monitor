"""Screen GovInfo BILLSTATUS records for laws.py and archival review.

For archival rescreens, save the zip from /bulkdata/BILLSTATUS/{congress}/{kind}/
BILLSTATUS-{congress}-{kind}.zip as .venv/history/{congress}{kind}.zip and run
this file. The .rows files are keyword candidates, not a replacement for the
reviewed archive in history.json. Its bills use detect() column order, with
field 6 set by review. The site uses the archive in preference to new matches.
"""
from pathlib import Path
import json,re,html,zipfile
from lxml import etree
ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.venv/history'
TECH=re.compile(r'\b(?:advanced computing|compute capacity|AI|artificial intelligence|biotech\w*|genom\w*|dna|genetic data|health data|telecom\w*|communications? (?:networks?|equipment|services?|technology)|5G|6G|spectrum|satellite\w*|technology|technologies|data (?:broker\w*|security|centers?)|(?:personal|genomic|sensitive|consumer|bulk|user|biometric) (?:data|information)|semiconductors?|chips?|microelectronics?|integrated circuits?|computer\w*|cyber\w*|surveillance|routers?|internet|broadband|hardware|software|cloud (?:computing|services)|connected vehicles?|electric vehicles?|autonomous vehicles?|vehicle connectivity|robot\w*|quantum|lidar|drones?|unmanned aircraft|unmanned aerial|aerospace|hypersonic|supercomput\w*|solar (?:panels?|modules?|cells?)|batter(?:y|ies)|technology transfer|research security|industrial espionage|economic espionage|intellectual property|dual.use|export controls?|entity list|critical (?:technology|technologies)|mobile applications?|social media|application store|foreign adversary controlled applications?|biopharma\w*|biological data|facial recognition|rare earth magnets|photovoltaic|inverters?|optical transceivers?|genetic sequencing|platforms?|5g networks?|TikTok|ByteDance|WeChat|Huawei|ZTE|DeepSeek|SMIC|DJI|Hikvision|BGI|WuXi|Tencent|Alibaba|YMTC|Baidu)\b',re.I)
CHINA=re.compile(r'\b(?:China|Chinese|PRC|CCP|Hong Kong|Macau|Macao|Beijing|TikTok|ByteDance|WeChat|Huawei|ZTE|DeepSeek|SMIC|DJI|Hikvision|BGI|WuXi|Tencent|Alibaba|YMTC|Baidu|People.s Liberation Army)\b',re.I)
PROXY=re.compile(r'\b(?:foreign adversar\w*|countries of concern|covered nations?|foreign entit\w* of concern|adversary nations?|foreign countr\w* of concern|covered communications equipment)\b',re.I)
LIMIT=re.compile(r'\b(?:prohibit\w*|ban(?:s|ned|ning)?|bar(?:s|red|ring)?|prevent\w*|restrict\w*|disallow\w*|limiting|limit|sanction\w*|ineligible|not (?:be |enter|use|purchase|procure|permit|issue|authorize|provide|allow|make|acquire|award)|den(?:y|ial|ied)|exclud\w*|export controls?|divest\w*|blacklist\w*|terminate|revoke|block\w*|require a license|add .{1,48} to the entity list|mandat\w* (?:screening|approval)|condition the|cease)\b',re.I)
REVIEW={'117hr3919','118hr8333','118hr7521','118hr7520','119hr8730','119hr5022','119s321','119s5950','119hr1122','119hr3961','119hr7121','119hr10736','119s5548'}
def clean(s):
    return ' '.join(re.sub('<[^>]+>',' ',html.unescape(s or '')).split())
def detect(b,congress,kind,number):
    day=b.findtext('introducedDate','')
    if day<'2018-01-01':return
    title=clean(b.findtext('title'))
    titles=' '.join(dict.fromkeys([title]+[clean(v.text) for v in b.findall('titles/item/title')]))
    abstracts=[clean(t.text) for t in b.findall('summaries/summary//text')]
    text=titles+' '+(' '.join(abstracts))[:6000]
    key=f'{congress}{kind}{number}'
    if key not in REVIEW and (not TECH.search(text) or not (CHINA.search(text) or PROXY.search(text))):return
    if key not in REVIEW and len(titles)>1800 and not CHINA.search(title):return
    # Bill introductions only use the original official or short title for the outcome.
    first=' '.join(dict.fromkeys(clean(v.findtext('title')) for v in b.findall('titles/item') if 'introduced' in v.findtext('titleType','').lower())) or title
    restrict=bool(CHINA.search(first) and TECH.search(first) and LIMIT.search(first))
    if not restrict and not (TECH.search(titles) and (CHINA.search(titles) or PROXY.search(titles))) and key not in REVIEW:
        if not LIMIT.search(text) or not CHINA.search(text):return
    sponsor=b.find('sponsors/item')
    party=sponsor.findtext('party','') if sponsor is not None else ''
    name=sponsor.findtext('fullName','') if sponsor is not None else ''
    label={'hr':'H.R.','s':'S.','hjres':'H.J.Res.','sjres':'S.J.Res.'}[kind]+' '+number
    url='https://www.congress.gov/bill/'+str(congress)+'th-congress/'+{'hr':'house-bill','s':'senate-bill','hjres':'house-joint-resolution','sjres':'senate-joint-resolution'}[kind]+'/'+number
    matches=sorted(set(m[0].lower() for m in TECH.finditer(text)))[:7]
    row=[day,label,title,party,url,key,restrict,', '.join(matches),name, bool(b.find('laws/item') is not None),bool(CHINA.search(text)),first[:380]]
    return row
def parse(path):
    match=re.match(r'(\d+)(\w+)\.zip',path.name)
    i,k=match.groups()
    data=[]
    with zipfile.ZipFile(path) as z:
        for f in z.namelist():
            if not f.endswith('.xml'):continue
            b=etree.fromstring(z.read(f),parser=etree.XMLParser(resolve_entities=False,no_network=True)).find('bill')
            if b is None:continue
            row=detect(b,int(i),k,b.findtext('number'))
            if row:data.append(row)
    return data
def extract():
    for p in sorted(CACHE.glob('*.zip')):
        out=p.with_suffix('.rows')
        if not zipfile.is_zipfile(p) or out.exists() and out.stat().st_mtime>max(Path(__file__).stat().st_mtime,p.stat().st_mtime):continue
        rows=parse(p);print(p.name,len(rows),sum(r[6] for r in rows),flush=True)
        out.write_text(json.dumps(rows,ensure_ascii=False),'utf8')
if __name__=='__main__':extract()
