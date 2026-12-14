import json
import re
import unittest
from unittest.mock import patch
import usa


class Tariffs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = json.loads(usa.OUT.read_text('utf8'))

    def test_tariff_rows(self):
        d = self.d
        self.assertGreater(len(d['lines']), 18000)
        for k, (path, base, tech, tags) in d['lines'].items():
            self.assertRegex(k, r'^\d{10}$')
            self.assertTrue(base and path)
            self.assertLess(max(path), len(d['names']))
            if tech:
                self.assertIn(tech, d['rates'])
                self.assertIn(tech, d['legal'])
        if d['version'] == '2026 HTS Revision 24':
            self.assertEqual(len(d['lines']), 19831)
            self.assertEqual(d['lines']['8703800020'][1:], ['2.5%', '9903.91.03', ['CAR']])
            self.assertIn('B', d['lines']['8517130000'][3])
            self.assertIn('PV', d['lines']['8541420010'][3])

    def test_periods(self):
        for key in ['USA', 'EUN', 'ETRX']:
            periods = [x[0] for x in self.d[key]]
            self.assertEqual(periods, sorted(set(periods)))
            self.assertTrue(all(0 <= x[1] <= 200 for x in self.d[key]))

    def test_revision_diff(self):
        now = ({'0101000000':['Live', '5%']}, {'9903.00.00':['10%', 'new']})
        old = ({'0101000000':['Live', 'Free']}, {'9903.00.00':['10%', 'old']})
        with patch.object(usa, 'tariff_lines', side_effect=[now, old]):
            rows = usa.compare(None, None)
        self.assertEqual(rows[0][1:3], ['Free', '5%'])
        self.assertEqual(rows[1][-1], 'new')

    def test_orders(self):
        for date, doc, title, ids in self.d['notices']:
            self.assertTrue(ids and title)
            self.assertTrue(all(re.fullmatch('[AC]-570-[0-9]{3}', k) for k in ids))
            self.assertRegex(doc, '^[A-Za-z0-9-]+$')


    def test_order_and_partial_revocation(self):
        docs = [
            dict(publication_date='2026-11-01', document_number='2026-10000',
                 title='Widgets From China: Antidumping Duty Order and Countervailing Duty Order',
                 docket_ids=['A-570-999, C-570-999']),
            dict(publication_date='2026-12-01', document_number='2026-10001',
                 title='Widgets From China: Partial Revocation of the Order',
                 docket_ids=['C-570-999'])
        ]
        db = dict(orderDate='2026-10-18')
        with patch.object(usa, 'fetch', return_value=json.dumps({'results':docs})), patch.object(usa, 'NOW','2026-12-14'):
            usa.notices(db)
            usa.notices(db)
        self.assertEqual(len(db['notices']), 2)
        self.assertEqual(set(db['supplement']), {'A-570-999','C-570-999'})
        self.assertEqual(set(db['scopeAlerts']), {'C-570-999'})