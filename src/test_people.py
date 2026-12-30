from pathlib import Path
import unittest,json,subprocess,shutil

ROOT=Path(__file__).resolve().parents[1]
class People(unittest.TestCase):
    def test_roster(self):
        b=json.loads((ROOT/'site/people.json').read_text('utf8'))
        self.assertEqual(len(b['rows'])+len(b['vacant']),591)
        self.assertEqual(len({r['area'] for r in b['rows'] if r['role']=='州长'}),50)
        self.assertEqual(len({r['area'] for r in b['eu'] if r['role']=='成员国'}),27)
        self.assertEqual(len([r for r in b['eu'] if r['role']=='欧委会']),27)
        for r in b['rows']+b['eu']:
            self.assertTrue(r['name'] and r['party'] and (r['prior'] or r.get('history')))
            self.assertTrue(r['url'].startswith('https://'))
            self.assertNotIn('/File:',r['wiki'])
    def test_election(self):
        from people import add_congress
        b=json.loads((ROOT/'site/people.json').read_text('utf8'))
        if b['congress']!=119:return
        add_congress(b,b)
        preview=b['alternate']
        rows=preview['rows']
        self.assertEqual(len({r['code'] for r in rows if r['role']!='参议员'}),441)
        for state in {r['code'] for r in rows if r['role']=='参议员'}:
            self.assertEqual(sum(x['code']==state for x in rows),2)
        self.assertTrue(all(x['zh'] and x['bio'] for x in rows))
        self.assertEqual(sum(len(x['groups']) for x in rows),267)
        self.assertEqual(sum(any(g[0]=='SSBK' for g in x['groups']) for x in rows),13)
        self.assertTrue(any(g[:2]==['SSBK','主席'] for x in rows if x['last']=='Warren' for g in x['groups']))
        fresh=next(x for x in rows if x['code']=='AZ01')
        self.assertTrue(fresh['id'].startswith('elect120-'))
        current=dict(congress=120,rows=[dict(fresh,id='official',zh='',bio='')])
        add_congress(current,b)
        self.assertEqual(current['rows'][0]['zh'],fresh['zh'])
        self.assertEqual(current['alternate']['congress'],119)
        self.assertFalse(any(x['role']=='州长' for x in current['alternate']['rows']))
        newer=dict(congress=120,rows=[])
        add_congress(newer,current)
        self.assertEqual(newer['alternate'],current['alternate'])

    @unittest.skipUnless(shutil.which('node'),'needs Node')
    def test_congress_votes(self):
        subprocess.run(['node','src/test_congress.cjs'],cwd=ROOT,check=True)

    @unittest.skipUnless(shutil.which('node'),'needs Node')
    def test_paths(self):
        subprocess.run(['node','src/test_paths.cjs'],cwd=ROOT,check=True)

