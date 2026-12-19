import json,unittest
import trades as t

class TransactionTests(unittest.TestCase):
    def test_options_keep_strike_and_price_separate(self):
        self.assertEqual(t.option("Purchased 5 call options with a strike price of $100 and an expiration date of 1/15/27."),['C','100','2027-01-15','5'])
        self.assertEqual(t.option("10 puts at $11.80"),['P','','','10'])
        self.assertEqual(t.option("Option Type: Put Strike price: $75.00 Expires: 2026-09-18")[:3],['P','75','2026-09-18'])

    def test_ptr_owner_sale_and_date(self):
        rows=t.house_trades(["SP Company (ABCD) [ST] S (partial) 01/14/2026 01/15/2026 $1,001 -\n$15,000\nF S: New\nD: Sold\nCompany (ABCD) [OP] P 12/29/2025 01/02/2026 $15,001 - $50,000\nF S: New\nD: Bought 2 call options with strike price $20 expiring on 3/19/27."])
        self.assertEqual(rows[0][2:6],['P','2026-01-14','partial','$1,001 – $15,000'])
        self.assertEqual(rows[1][3],'2025-12-29')
        self.assertEqual(rows[1][7:11],['C','20','2027-03-19','2'])

    def test_senate_full_sale(self):
        row=['1','08/05/2026','Joint','ABCD','Example','Stock','Sale (Full)','$1,001 - $15,000','--']
        html='<table><thead><tr><th>Ticker</th></tr></thead><tbody><tr>'+''.join('<td>'+q+'</td>' for q in row)+'</tr></tbody></table>'
        self.assertEqual(t.senate_trades(html.encode())[0][2:5],['J','2026-08-05','full'])

    def test_historical_form(self):
        from disclosure_archive import legacy
        lines=["SP Example (AbCd) S (partial) 01/02/2014 01/03/2014 $1,001 - $15,000"]
        self.assertEqual(legacy(lines)[0][:5],['ABCD','','P','2014-01-02','partial'])
        for code in ['IRA','EIF']:
            self.assertFalse(t.h.symbol(code))
            self.assertFalse(legacy([lines[0].replace('AbCd',code)]))

    def test_archive_cutoff(self):
        from disclosure_archive import load
        if not (t.h.ROOT/'site/stockhistory.js').exists():self.skipTest('archive not present')
        archive=load('stockhistory')
        self.assertTrue(all(int(y)<2025 for y in archive['years']))
        for report in archive['reports'].values():
            self.assertTrue(report['historical'])
            self.assertTrue(report['url'].startswith((t.PTR,t.h.HOME)))
            for row in report['rows']:
                self.assertEqual(len(row),12)
                self.assertTrue('2012-01-01'<=row[3]<=min(report['filed'],'2025-12-31'))

    def test_snapshot_nonoverlap(self):
        if not t.FILE.exists():self.skipTest('no snapshot')
        db=json.loads(t.FILE.read_text('utf8')[len(t.PREFIX):].strip()[:-1])
        for report in db['reports'].values():
            self.assertTrue(report['url'].startswith((t.PTR,t.h.HOME)))
            for row in report['rows']:
                self.assertEqual(len(row),12)
                self.assertTrue(str(db['base']+1)<=row[3]<=report['filed'])
                self.assertIn(row[4],['buy','sell','partial','full','exchange'])
                self.assertIn(row[7],['','C','P','?'])

