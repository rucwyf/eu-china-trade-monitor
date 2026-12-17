import unittest
from defusedxml import ElementTree as ET
import alerts,china

class Signals(unittest.TestCase):
    def test_veto_fills_gap_and_cannot_supersede_later_roll(self):
        row=['H.R. 11','test','hr','送交总统','2026-12-04','2026-01-05',[],'']
        data={'bills':dict(congress=119,rows=[row])}
        feed=b'<rss><channel><item><title>Congressional Bill H.R. 11 Vetoed</title><pubDate>Thu, 17 Dec 2026 04:58:36 +0000</pubDate><link>https://www.whitehouse.gov/example</link></item></channel></rss>'
        page=b'<table><tr><td></td><td>12/17/2026 09:13 AM</td><td>H.R. 11</td><td>DEBATE - veto message</td></tr></table>'
        alerts.refresh(data,lambda url,n:feed if url==alerts.WH else page)
        self.assertEqual(data['alerts']['items']['H.R. 11']['veto']['date'],'2026-12-16')
        self.assertEqual(row[3:5],['否决后审议','2026-12-17'])
        key='H2026-0379'
        data['usVotes']=dict(links={row[0]:[key]},rolls={key:dict(date='2026-12-17',q='On Passage, the Objections of the President to the Contrary Notwithstanding',result='Passed')})
        alerts.refresh(data,lambda *_:b'')
        self.assertEqual(row[3],'众院推翻否决')
        row[3]='已成法'
        alerts.refresh(data,lambda *_:b'')
        self.assertEqual(row[3],'已成法')

    def test_china_direction_and_withdrawals(self):
        b=ET.fromstring('<bill><title>China</title><cosponsors><item><bioguideId>A</bioguideId><sponsorshipWithdrawnDate>2025-02-01</sponsorshipWithdrawnDate></item><item><bioguideId>B</bioguideId></item></cosponsors></bill>')
        out={}
        china.collect(b,'H.R. 881',119,out)
        self.assertEqual(list(out['H.R. 881']['cosign']),['B'])
        china.collect(b,'H.R. 881',120,out)
        china.collect(b,'H.R. 999999',119,out)
        self.assertIn('观察',out['H.R. 999999']['code'])
        self.assertNotIn('观察',out['H.R. 881']['code'])

