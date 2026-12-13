"""Read only duty tables in the operative articles, never recital percentages."""
import re
from lxml import html

def tables(raw):
    if not raw.rstrip().endswith(b'</html>'):
        raise ValueError('Incomplete regulation')
    root = html.fromstring(raw, parser=html.HTMLParser(encoding='utf-8'))
    for table in root.xpath('//div[starts-with(@id,"art_")]//table'):
        rows,spans=[],{}
        for i,row in enumerate(table.xpath('./tbody/tr|./tr|./thead/tr')):
            values=[]
            for cell in row.xpath('./td|./th'):
                while (i,len(values)) in spans:
                    values.append(spans[i,len(values)])
                value=' '.join(cell.text_content().split())
                for offset in range(1,min(500,int(cell.get('rowspan','1')))):
                    spans[i+offset,len(values)]=value
                values.append(value)
            while (i,len(values)) in spans: values.append(spans[i,len(values)])
            rows.append(values)
        if len(rows) >= 2 and len(rows[0]) >= 3:
            yield rows,table.xpath('ancestor::div[starts-with(@id,"art_")][1]/@id')[0]

def parse(raw, kind):
    matches=[]
    article=html.fromstring(raw,parser=html.HTMLParser(encoding='utf-8')).xpath('//*[@id="art_1"]')
    text=' '.join(article[0].text_content().split()) if article else ''
    single=bool(re.search(r'originating in (?:the )?(?:(?:People(?:.s)? Republic of )?China|PRC)(?:\.|,? currently| and produced by|, not consigned)',text,re.I))
    for rows,section in tables(raw):
        headers,*body=rows
        cols=[s.lower() for s in headers]
        country='country' in cols[0]
        if len(cols)!=3+country or 'taric' not in cols[-1] or 'company' not in cols[-3]:
            continue
        h=cols[-2]
        ad='anti-dumping' in h or 'antidumping' in h
        cv='countervailing' in h or 'anti-subsidy' in h
        if (ad and kind!='反倾销') or (cv and kind!='反补贴'):
            continue
        unit='%'
        if 'eur' in h:
            if 'kg' in h or 'kilogram' in h: unit='欧元/千克'
            elif 'tonne' in h: unit='欧元/吨'
            else: continue
        elif not (ad or cv or 'duty' in h): continue
        if not country and not single and not re.search(r'\bChina\b|Chinese|\bPRC\b',' '.join(str(r) for r in body),re.I):
            continue
        china=not country
        items=[]
        for r in body:
            if country and len(r)==4:
                china=bool(re.search(r'\bChina\b|\bPRC\b',r.pop(0),re.I))
            if not china: continue
            if len(r)!=3: break
            name,value,code=r
            if unit=='%' and '%' not in value+h and not (ad or cv): break
            if not value and not code and name.endswith(':'): continue
            value=value.replace(',','.').replace('%','').replace(' ','').rstrip('.')
            if not re.fullmatch(r'\d+(?:\.\d+)?',value): break
            items.append([name,float(value),code.strip('’')])
        else:
            if items:
                matches.append(dict(unit=unit,rows=items,section=section))
    first=[m for m in matches if m['section']=='art_1']
    if len(first)==1: return first[0]
    if len(matches)==1:
        return matches[0]
    if not matches and (single or 'originating in the PRC shall be' in text):
        name='anti-dumping' if kind=='反倾销' else 'countervailing'
        rates=re.findall(r'rates? of the (?:definitive|provisional) '+name+r' duty [^.]{0,340}?shall be (\d+(?:,\d+)?)\s*%',text,re.I)
        if len(rates)==1:
            return dict(unit='%',rows=[['法规所列适用产品',float(rates[0].replace(',','.')),'—']],section='art_1')

