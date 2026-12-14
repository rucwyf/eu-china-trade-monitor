import unittest
from unittest.mock import patch
import laws


class TrackerTest(unittest.TestCase):
    def bill(self, act="", extra=""):
        return laws.bill_record(f"""<billStatus><bill><type>S</type><number>9</number>
        <title>Example</title><sponsors><item><firstName>A</firstName><lastName>B</lastName>
        <party>D</party><state>WA</state></item></sponsors>
        <actions><item><text>{act}</text></item></actions>
        <latestAction><text>{act}</text></latestAction>{extra}</bill></billStatus>""")

    def test_sponsor_and_passage(self):
        row = self.bill("Passed Senate with an amendment")
        self.assertEqual(row[3], "一院通过")
        self.assertEqual(row[6], [["A B","D","WA"]])

    def test_terminal_and_nonterminal(self):
        self.assertIsNone(self.bill("Became Public Law No: 119-1"))
        self.assertIsNone(self.bill(extra="<laws><item/></laws>"))
        self.assertIsNotNone(self.bill("Amendment failed in Senate"))

    @patch("laws.fetch",return_value=b'<procedureList><items count="2"><item/></items></procedureList>')
    def test_truncated_list(self,_):
        with self.assertRaises(ValueError):
            laws.ep_list("procedureStage=472")

    @patch("laws.time.sleep")
    @patch("laws.fetch",return_value=b"""<main><div id="es_accordion-item-doc-gateway-EC">
    <table><tr><td>Legislative proposal</td><td>COM(2026)1</td></tr></table></div>
    <table><tr><td>Legislative instrument</td><td>Regulation</td></tr></table></main>""")
    def test_commission_proposal(self,*_):
        self.assertEqual(laws.ep_detail("2026/0001(COD)")[:3], ["欧盟委员会","COM(2026)1","Regulation"])

    @patch("laws.fetch",side_effect=[b"REGINFO_RIN_DATA_202510.xml",b"""
    <REGINFO_RIN_DATA RUN_DATE="2026-07-03-04:00">
    <RIN_INFO><RIN>0000-AB01</RIN><RULE_STAGE>Proposed Rule Stage</RULE_STAGE></RIN_INFO>
    <RIN_INFO><RIN>0000-AB02</RIN><RULE_STAGE>Completed Actions</RULE_STAGE></RIN_INFO>
    </REGINFO_RIN_DATA>"""])
    def test_agenda_omits_completed(self,_):
        snap = laws.agenda({})
        self.assertEqual(len(snap["rows"]),1)
        self.assertEqual(snap["rows"][0][3:5],["拟议规则","2026-07-03"])

