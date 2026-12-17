import gzip
import unittest

import laws
import people
import votes


class ProfileTest(unittest.TestCase):
    def test_closed_bills_stay_off_tracker_but_keep_sponsor(self):
        archive=[]
        row=laws.bill_record("""<billStatus><bill><type>HR</type><number>3</number>
        <title>Sample</title><sponsors><item><bioguideId>A000001</bioguideId>
        <firstName>A</firstName><lastName>B</lastName><state>WA</state>
        <party>D</party></item></sponsors><laws><item/></laws></bill></billStatus>""",{},archive)
        self.assertIsNone(row)
        self.assertEqual(archive[0][3],"已成法")
        self.assertEqual(archive[0][6],[["A B","D","WA","A000001"]])

    def test_successor_does_not_inherit_governor_profile(self):
        row=dict(id="govTX",role="州长",name="Other Person",history=["January 1, 2027 起任州长"])
        legislator=dict(id="P000197",role="众议员",name="Nancy Pelosi",edu="Example (BA)")
        people.localize([row,legislator])
        self.assertNotIn("zh",row)
        self.assertEqual(row["history"],["2027年1月1日起任州长"])
        self.assertIn("佩洛西",legislator["zh"])
        self.assertEqual(legislator["degrees"],"文学学士")

    def test_individual_votes_only_when_totals_reconcile(self):
        raw=gzip.compress(b"vote_id,member_id,group_short_label,position\n1,197697,S&D,AGAINST\n2,197697,S&D,FOR\n")
        data={"ref":[dict(id="1",count=[0,1,0,0]),dict(id="2",count=[0,1,0,0])]}
        votes.european_groups(data,{},lambda *_:raw)
        self.assertEqual(data["ref"][0]["who"],{"aurorelalucq":1})
        self.assertNotIn("who",data["ref"][1])
        refreshed={"ref":[dict(id="1",count=[0,1,0,0])]}
        votes.european_groups(refreshed,dict(items=data),lambda *_:self.fail("cached"))
        self.assertEqual(refreshed["ref"][0]["who"],{"aurorelalucq":1})
