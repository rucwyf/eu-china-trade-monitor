import json, unittest
import holdings as h

class HoldingsTest(unittest.TestCase):
    def test_no_current_value_or_nonstock(self):
        self.assertFalse(h.money("None"))
        self.assertFalse(h.money("$0 - $1,000"))
        self.assertEqual(h.money("$15,001 - $50,000"),"$15,001 – $50,000")
        self.assertIsNone(h.stockrow("Example ETF","XYZ","S","$1,001 - $15,000",1))
        self.assertIsNone(h.stockrow("Example","XYZ","S","None",2))
        self.assertEqual(h.selected([['XYZ','Example','S','$1 – $1,000',1]],True)[0][2],"U")

    def test_house_index_uses_latest_amendment(self):
        docs=h.BytesIO()
        with h.ZipFile(docs,'w') as z:
            z.writestr('2025FD.xml','<root>'+''.join(
            f'<Member><StateDst>XX01</StateDst><Year>2025</Year><Last>Test</Last><DocID>100{k}</DocID><FilingDate>05/1{k}/2026</FilingDate><FilingType>{t}</FilingType></Member>' for k,t in enumerate(['O','A','P']))+'</root>')
        people=[dict(id='T',role='众议员',code='XX01',last='Test',name='Sample Test')]
        self.assertTrue(h.house_files(docs.getvalue(),people,2025)['T']['url'].endswith('/1001.pdf'))

    def test_senate_value_not_income(self):
        text='<h1>Annual Report for Calendar 2025</h1>Part 3.<table>'
        for value in ['None', '$1,001 - $15,000']:
            text+=f'<tr><td>1</td><td><strong>ABC - Example</strong></td><td>Corporate Securities<div>Stock</div></td><td>Joint</td><td>{value}</td><td>$15,001 - $50,000</td></tr>'
        self.assertEqual(h.senate_rows((text+'</table>').encode(),2025),[['ABC','Example','J','$1,001 – $15,000',0]])

    def test_public_snapshot(self):
        if not h.FILE.exists():self.skipTest('no filings')
        for year,reports in json.loads(h.FILE.read_text('utf8')[len(h.PREFIX):].strip()[:-1])['years'].items():
            for key,r in reports.items():
                self.assertRegex(key,r'^[A-Z]\d{6}$')
                self.assertTrue(r['url'].startswith((h.HOUSE,h.HOME)))
                for ticker,name,owner,amount,page in r['rows']:
                    self.assertTrue(h.symbol(ticker) and name and h.money(amount))
                    self.assertIn(owner,'USPCJ')
                    self.assertTrue(page>0 if r['url'].startswith(h.HOUSE) else page==0)

