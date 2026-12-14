import unittest
from flows import aggregate_us
from eutariff import price, pct, live

class Flows(unittest.TestCase):
    def test_tariff_weighting(self):
        # A zero-duty line stays in the denominator. Unpriced CN codes do not.
        table={'12345601':[0,0,0,0],'12345602':[10,5,35,6]}
        amounts={'123456':150,'12345601':80,'12345602':20,'12345603':50}
        self.assertEqual(price({**amounts,'010121':400,'01012100':400},
                               {**table,'01012100':[0,0,0,0]})['123456'],[150,100,2,1,7,6])

    def test_us_free_imports(self):
        data=aggregate_us({'1234560000':[800000000,0,0],'1234560900':[200000000,200000000,50000000]})
        value,dutiable,duty=data['rows']['123456']
        self.assertEqual(duty/value,0.05)
        self.assertEqual((value-dutiable)/value,0.8)

    def test_conditions(self):
        self.assertEqual(pct('0.000 % '),0)
        self.assertIsNone(pct('7.500 % + 4.200 EUR DTN'))
        self.assertFalse(live('01-04-2026','31082026','2026-09-15'))
        self.assertTrue(live('01-04-2026','31082026','2026-08-15'))



    def test_monthly_panels(self):
        import json, flows
        f=json.loads(flows.OUT.read_text('utf8'))
        self.assertTrue(set(f['us']) & set(f['eu']) & set(f['fx']))
        for m,x in f['us'].items():
            self.assertTrue(all(len(k)==6 and '01'<=k[:2]<='97' for k in x['rows']))
            value,dutiable,duty=map(sum,zip(*x['rows'].values()))
            self.assertTrue(0<dutiable<=value<=x['total'])
            self.assertTrue(0<duty<=x['allDuty'])
        for m,x in f['eu'].items():
            self.assertGreater(sum(r[1] for r in x['rows'].values()),0)
            for v,matched,base,low,high,flags in x['rows'].values():
                self.assertTrue(0<=matched<=v)
                self.assertTrue(0<=low<=base<=high)

    def test_chinese_labels(self):
        import json, flows
        zh=json.loads((flows.ROOT/'hs-zh.json').read_text('utf8'))
        goods=json.loads(flows.OUT.read_text('utf8'))
        hts=json.loads((flows.ROOT/'us.json').read_text('utf8'))['lines']
        expected={code[:6] for code in hts}
        for market in ('us','eu'):
            for period in goods[market].values():
                expected.update(period['rows'])
        for code in expected:
            with self.subTest(code=code):
                self.assertRegex(zh[code],r'[一-龥]')
        self.assertIn('锂离子',zh['850760'])
