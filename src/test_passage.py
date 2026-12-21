import unittest
from datetime import date
from xml.etree import ElementTree as Et
import passage as p
import passage_irt as irt
from passage_archive import parse,constitutional,signals

class PassageTests(unittest.TestCase):
    def test_cutoff_and_archive(self):
        self.assertEqual(p.ending(119),date(2027,1,3))
        self.assertEqual(p.ending(118),date(2025,1,3))
        self.assertTrue(constitutional("Proposing an amendment to the Constitution of the United States"))
        xml=Et.fromstring("""<bill><introducedDate>2023-01-03</introducedDate>
        <sponsors><item><party>R</party></item></sponsors>
        <cosponsors><item><bioguideId>A</bioguideId><party>D</party><sponsorshipDate>2024-12-25</sponsorshipDate></item></cosponsors>
        <actions><item><actionDate>2024-12-21</actionDate><actionCode>8000</actionCode></item></actions></bill>""")
        r=parse(xml,118,'hr')
        self.assertEqual(r[3],1)
        self.assertGreater(r[5],(date(2024,12,20)-date(2023,1,3)).days+1)
        self.assertGreater(r[13],r[5])
        self.assertEqual(signals(xml,True),[1,0,['A']])
    def test_no_fabricated_estimates(self):
        self.assertIsNone(p.estimate({('否决',):[6,6,6,0]},('否决',)))
        data={('一院',):[100,100,20,10],('一院',0):[10,10,8,4]}
        probs,depth,*stats=p.estimate(data,('一院',0))
        self.assertEqual(depth,1)
        self.assertEqual(probs[0],1)
        self.assertGreater(probs[1],probs[2])
        self.assertLess(probs[2],.11)
    def test_rasch(self):
        def vote(kind,yes,proxy=None):
            return ['2026-07-01','H.R.1 · Test','设备','',yes,kind,'众院',None,None,1,proxy or []]
        data=irt.clean([vote('政策表决',{'x':1,'y':0}),vote('委员会',{'x':1,'z':1,'u':0},['u'])])
        self.assertEqual(len(data),2)
        self.assertEqual(data[1][1],{'z':1})
        self.assertEqual(irt.key(data[0][0]),'119hr1')
        theta,items,seen=irt.fit(data)
        self.assertGreater(theta['x'],theta['y'])
        self.assertGreater(irt.support(theta['x'],items,''),irt.support(theta['y'],items,''))
        self.assertEqual(irt.support(theta['x'],items,'无同类'),irt.support(theta['x'],items,''))
    def test_historical_prediction_order(self):
        data=p.load('laws')
        if not data.get('passage'):self.skipTest('before first build')
        m=data['passage'];b=data['bills']
        self.assertEqual(m['day'],b['checked'])
        self.assertEqual(m['congress'],b['congress'])
        self.assertFalse(set(m['matches'])&{r[0] for r in b['archive']})
        for key,probs,n,first,both,law in m['groups']:
            self.assertTrue(n>=first>=both>=law>=0)
            self.assertTrue(1>=probs[0]>=probs[1]>=probs[2]>0)
        for topic,h,s in m['irt']['bills'].values():
            for i,a in enumerate([h,s]):
                self.assertEqual(len(a['values']),len(m['irt']['members'][i]))
                self.assertTrue(0<a['ref']<=1 and 0<a['share']<=1)
                self.assertTrue(all(a['values'][j]==1 for j in a['sponsors']))

class ReviewTests(unittest.TestCase):
    def test_same_rank_and_rare_positive(self):
        from passage_review import ranking
        pairs=[(.9,1),(.9,0)]+[(.01,0)]*98
        v=ranking(pairs)
        self.assertEqual(v,ranking(reversed(pairs)))
        self.assertEqual(v['ap'],.5)
        self.assertEqual(v['top'][0]['found'],.5)
        self.assertEqual(v['top'][1]['recall'],1)
        self.assertEqual(v['lift'],50)
        self.assertIsNone(ranking([(0,0)])['ap'])
    def test_no_replacement_or_same_day_hindsight(self):
        from passage_review import remember,first_before
        model=dict(congress=119,matches={'S. 9':0},groups=[[['初审'],[.3,.2,.01]]],
                   irt={'bills':{}},day='2026-10-01')
        reg={}
        remember(reg,model,'2026-10-02')
        model['groups'][0][1][2]=.95
        remember(reg,model,'2026-10-07')
        args=reg['119'],'S. 9','2026-01-02'
        self.assertEqual(first_before(*args,'2026-10-05')[3],.01)
        self.assertIsNone(first_before(*args,'2026-10-02'))
        self.assertIsNone(first_before(*args,'2026-09-20'))
    def test_initial_signatures_only(self):
        from passage_archive import filed
        b=Et.fromstring('<bill><introducedDate>2025-02-03</introducedDate><sponsors><item><party>D</party></item></sponsors><cosponsors><item><party>R</party><sponsorshipDate>2025-02-04</sponsorshipDate></item></cosponsors></bill>')
        self.assertEqual(filed(b)['initial'],[0,0])
        b.find('cosponsors/item/sponsorshipDate').text='2025-02-03'
        self.assertEqual(filed(b)['initial'],[1,0])
    def test_duplicate_law_number(self):
        from laws import bill_record
        xml='<billStatus><bill><type>HR</type><number>766</number><laws><item><number>119-120</number></item></laws><latestAction><text>Referred to committee</text></latestAction></bill></billStatus>'
        self.assertEqual(bill_record(xml)[3],'委员会审议')

class ReferenceBands(unittest.TestCase):
    def test_extremes_and_sparse_data(self):
        from passage_ranges import wilson,share_bands,Z
        lo,hi=wilson(0,28,Z[95])
        self.assertEqual(lo,0)
        self.assertAlmostEqual(hi,.1206433,places=6)
        self.assertEqual(wilson(28,28,Z[95])[1],1.)
        self.assertEqual(share_bands([0.,.2],.7,.1)[95],[.1,1.])
    def test_same_term_draws_and_rare_outcomes(self):
        from passage_ranges import interval_table,sample_terms
        self.assertEqual(sample_terms([111,112]),sample_terms([111,112]))
        rows=[(c,('一院',0),(1,0,0)) for c in range(111,119) for _ in range(10)]
        table=interval_table(rows,[('一院',0)])
        self.assertEqual(table['一院',0][95][0],[1.,1.])
        self.assertGreater(table['一院',0][95][2][1],table['一院',0][80][2][1])
    def test_no_change_for_neutral_odds(self):
        from passage_ranges import propagate
        model={'ref':.75,'band':{95:[.75,.75]}}
        rates=[[1.,1.],[.1,.4],[.05,.2]]
        self.assertEqual(propagate(rates,model,model,95),rates)
