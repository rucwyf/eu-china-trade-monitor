import unittest
from rates import parse
from update import day,stage

def sample(rows,kind='anti-dumping'):
    body=''.join('<tr>'+''.join('<td>'+v+'</td>' for v in row)+'</tr>' for row in rows)
    return ('<html><div id="art_1"><table><tr><td>Country</td><td>Company</td><td>Definitive '+kind+' duty (%)</td><td>TARIC additional code</td></tr>'+body+'</table></div></html>').encode()

class TestUpdate(unittest.TestCase):
    def test_country(self):
        raw=sample([['China','A','4,7','C100'],['Mexico','B','77','X101']])
        self.assertEqual(parse(raw,'反倾销')['rows'],[['A',4.7,'C100']])
        self.assertIsNone(parse(raw,'反补贴'))
    def test_malformed(self):
        with self.assertRaises(ValueError): parse(b'<html>','反倾销')
        self.assertIsNone(parse(sample([['China','A','see annex','A100']]),'反倾销'))
    def test_date(self):
        self.assertEqual(day(1796943600000),'2026-12-11')
    def test_progress(self):
        self.assertEqual(stage({'contents':'expiry review','typeOfPublication':'Initiation'},'日落复审'),'复审或重启立案')

