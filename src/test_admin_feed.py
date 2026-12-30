import json
import unittest
from unittest.mock import patch
import admin_feed as af

class AdminFeedTests(unittest.TestCase):
    def event(self,title,abstract='',typ='Rule',day='2027-01-10'):
        return dict(title=title,abstract=abstract,type=typ,publication_date='2027-01-03',
                    document_number='2027-12345',effective_on=day,signing_date='2027-01-02')

    def test_removal(self):
        for name,kind in [('Entity List','del'),('Unverified List','unverify'),('Military End-User List','meu')]:
            event=self.event('Removal from the '+name,'BIS removes one entity under the destination of China from the '+name)
            self.assertEqual(af.classify(event)[:2],['2027-01-10',kind])
        event=self.event('Revisions to the Entity List','BIS removes two addresses in China.')
        self.assertFalse(af.classify(event)[1])
        event=self.event('Entity List','BIS adds two entities from China and removes one from Turkey.')
        self.assertFalse(af.classify(event)[1])
        event=self.event('Entity List','BIS removes two entities from Turkey.')
        self.assertFalse(af.classify(event)[1])

    def test_multi_country(self):
        item=self.event('Additions and Revisions to the Entity List',
            'BIS is adding 47 entities to the Entity List, under the destinations of Brazil, China, France, and Japan.')
        self.assertEqual(af.classify(item)[1],'el')
        item['abstract']+=' BIS removes one entity from the list.'
        self.assertFalse(af.classify(item)[1])

    def test_directions(self):
        for title,typ,expected in [
            ('Delay of Compliance Date for Advanced Computing Export Controls to China','Rule','delay'),
            ('Export Controls for Advanced Computing in China; Extension of Comment Period','Rule',''),
            ('Rescission of the Rule on Advanced Computing in China','Rule','relief'),
            ('Prohibiting the Export of Advanced Computing Chips to China','Proposed Rule','proposal'),
            ('Prohibiting the Export of Advanced Computing Chips to China','Presidential Document','eo'),
            ('Prohibiting the Export of Advanced Computing Chips to China','Rule','rule')]:
            self.assertEqual(af.classify(self.event(title,typ=typ))[1],expected)
        self.assertFalse(af.classify(self.event('Prohibiting exports of advanced computing chips to China',day=None))[1])

    def test_merge_outage_and_retry(self):
        db={}
        event=self.event('Prohibiting the Export of Advanced Computing Chips to China')
        def load(key,start,end):
            if key=='fcc':raise ValueError('test outage')
            return [event]
        with patch.object(af,'FEEDS',{'bis':'','fcc':''}):
            feed=af.refresh(db,load,'2027-01-09')
            self.assertEqual(feed['failed'],['fcc'])
            self.assertNotIn('fcc',feed['through'])
            af.refresh(db,lambda *args:[event],'2027-01-15')
            af.refresh(db,lambda *args:[],'2027-01-16')
            self.assertEqual(len(feed['records']),1)
            self.assertEqual(feed['failed'],[])
            policy=json.loads((af.ROOT/'src/policydata.json').read_bytes())
            af.materialize(db,policy)
            self.assertEqual([r[0] for r in policy['events'] if r[3]=='2027-12345'],['2027-01-10'])
