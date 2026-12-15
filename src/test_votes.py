import unittest
import gzip
import committee
import votes


class VoteTests(unittest.TestCase):
    def test_rule_with_two_bills(self):
        raw=b"""<table><tr><td>351</td><td>10-Dec</td><td>H RES 1691</td>
        <td>On Agreeing to the Resolution</td><td>F</td><td>Providing for consideration
        of the bill (H.R. 11244) and of the bill (H.R. 11245)</td></tr></table>"""
        key,ref,targets,v=next(votes.house_entries(raw,2026))
        self.assertEqual(targets,{"H.R. 11244","H.R. 11245"})
        self.assertEqual(ref,"H.Res. 1691")
        row=["H.R. 11244","","hr","委员会审议","2026-12-09","","",""]
        v["rule"]=ref
        votes.merge_stage(row,[key],{key:v})
        self.assertEqual(row[3:5],["程序受阻","2026-12-10"])
        row[3:5]=["规则委员会报出","2026-12-14"]
        votes.merge_stage(row,[key],{key:v})
        self.assertEqual(row[3],"规则委员会报出")

    def test_procedural_motion_is_not_rule_adoption(self):
        row=["H.R. 11244","","hr","委员会审议","2026-12-09","","",""]
        key="H2026-0350"
        votes.merge_stage(row,[key],{key:dict(date="2026-12-10",rule="H.Res. 1691",
                          q="On Ordering the Previous Question",result="Passed")})
        self.assertNotEqual(row[3],"审议规则通过")

    def test_revised_rule(self):
        raw=b"""<p>H. Res. 1691 PDF</p><p>H. Res. 1699 PDF</p>
        <p>RULE I COMMITTEE ACTION:REPORTED BY A RECORD VOTE of 7-5 on December 9, 2026.</p>
        <p>RULE II COMMITTEE ACTION:REPORTED BY A RECORD VOTE of 8-3 on December 14, 2026.</p>"""
        rows=committee.extract(raw,"/bill/119/test")
        self.assertEqual([(r["date"],r["rule"],r["count"][:2]) for r in rows],
                         [("2026-12-14","H.Res. 1699",[8,3]),("2026-12-09","H.Res. 1691",[7,5])])

    def test_members(self):
        result=votes.tally([("A","D","IL","Nay"),("B","R","AZ","Aye"),("C","I","ME","Present"),("D","R","CA","Not Voting")])
        self.assertEqual(result["count"],[1,1,1,1])
        self.assertEqual(result["by"]["R"],[1,0,0,1])
        self.assertTrue(votes.url("S2026-0298",119).endswith("vote_119_2_00298.xml"))

    def test_group_check(self):
        raw=gzip.compress(b"vote_id,group_short_label,position\n1,EPP,FOR\n1,S&D,ABSTENTION\n2,EPP,FOR\n")
        data={"2026/0001(COD)":[dict(id="1",count=[1,0,1,0]),dict(id="2",count=[0,1,0,0])]}
        votes.european_groups(data,{},lambda *_:raw)
        a,b=next(iter(data.values()))
        self.assertEqual(a["by"]["S&D"],[0,0,1,0])
        self.assertNotIn("by",b)

    def test_snapshot_reconciles(self):
        import laws,json
        if not laws.TARGET.exists():
            self.skipTest("No local snapshot")
        db=json.loads(laws.TARGET.read_text("utf8")[len(laws.PREFIX):].strip().rstrip(";"))
        us=db.get("usVotes",{})
        for v in us.get("rolls",{}).values():
            if "by" in v:
                self.assertEqual([len(bucket) for bucket in v["ballots"]],v["count"])
                self.assertEqual(list(map(sum,zip(*v["by"].values()))),v["count"])
        if us.get("congress")==119 and "H2026-0351" in us["rolls"] and any(r[0]=="H.R. 11244" for r in db["bills"]["rows"]):
            self.assertIn("H2026-0351",us["links"]["H.R. 11244"])
            self.assertEqual(us["rolls"]["H2026-0351"]["count"],[197,224,0,11])

