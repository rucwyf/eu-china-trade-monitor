import unittest
import alerts,laws,tech
class TechTests(unittest.TestCase):
    def test_veto_codes(self):
        def stage(text,actions=''):
            archive=[]
            row=laws.bill_record(f'<billStatus><bill><type>HR</type><number>99</number><actions><item><actionCode>E30000</actionCode><text>Vetoed by President.</text></item>{actions}</actions><latestAction><text>{text}</text></latestAction></bill></billStatus>',archive=archive)
            return (row or archive[0])[3]
        self.assertEqual(stage('Vetoed by President.'),'否决后审议')
        self.assertEqual(stage('Pocket Vetoed by President.'),'口袋否决')
        self.assertEqual(stage('Passed House over veto','<item><text>Failed of passage in House over veto</text></item>'),'众院推翻否决')
        self.assertEqual(stage('Failed of passage in House over veto'),'推翻否决未通过')
        self.assertEqual(stage('Became Public Law No: 1'),'已成法')
    def test_override_reopens_legacy_archive(self):
        row=['S. 55','test','s','未通过或终止','2026-01-02','2025-01-01',[],'Vetoed by President.']
        data={'bills':dict(congress=119,rows=[],archive=[row]),'usVotes':dict(links={'S. 55':[]},rolls={})}
        def roll(key,expected):
            data['usVotes']['links'][row[0]].append(key)
            data['usVotes']['rolls'][key]=dict(date='2026-01-03',q='On passage, objections of the President notwithstanding',result='Passed')
            alerts.refresh(data,lambda *_:b'<table><tr/></table>')
            self.assertEqual(row[3],expected)
        roll('S2026-0001','参院推翻否决')
        self.assertEqual(data['bills']['rows'],[row])
        roll('H2026-0002','推翻否决后成法')
        self.assertEqual(data['bills']['archive'],[row])
    def test_party(self):
        raw=b'<div class="media-body"><div class="h3"><a href="/a">Khanna and Moolenaar on AI chips</a></div><time datetime="2026-01-01"></time></div>'
        self.assertEqual(list(tech.oversight(raw,'letters'))[0][3],'RD')
    def test_skip_unrelated(self):
        raw=b'<div class="media-body"><div class="h3"><a href="/a">Condolences</a></div><time datetime="2026-01-01"></time></div>'
        self.assertEqual(list(tech.oversight(raw,'letters')),[])

    def test_unpadded_dates(self):
        import quotes
        self.assertEqual(quotes.iso_day('2026/9/2'),'2026-09-02')

    def test_senate_menu(self):
        data=dict(bills=dict(congress=119),usVotes=dict(members=[],rolls={},links={}))
        menu=b'<vote_summary><congress>119</congress><congress_year>2026</congress_year><votes><vote><issue>H.R. 1</issue><question>On Overriding the Veto</question><result>Veto Overridden</result><vote_date>1-Jun</vote_date><vote_number>00316</vote_number><vote_tally><yeas>1</yeas><nays>0</nays></vote_tally></vote></votes></vote_summary>'
        roll=b'<roll_call_vote><vote_number>316</vote_number><vote_question_text>On Overriding the Veto</vote_question_text><vote_result>Veto Overridden</vote_result><members><member><last_name>Doe</last_name><first_name>Jane</first_name><vote_cast>Yea</vote_cast></member></members></roll_call_vote>'
        alerts.senate(data,lambda url,_:menu if 'vote_menu' in url else roll,2026)
        event=next(alerts.reconsideration(['H.R. 1'],data['usVotes']))
        self.assertEqual(event['stage'],'参院推翻否决')
