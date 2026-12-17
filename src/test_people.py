from pathlib import Path
import unittest,json,subprocess,shutil

ROOT=Path(__file__).resolve().parents[1]
class People(unittest.TestCase):
    def test_roster(self):
        b=json.loads((ROOT/'site/people.js').read_text('utf8').removeprefix('window.PEOPLE=').strip().removesuffix(';'))
        self.assertEqual(len(b['rows'])+len(b['vacant']),591)
        self.assertEqual(len({r['area'] for r in b['rows'] if r['role']=='州长'}),50)
        self.assertEqual(len({r['area'] for r in b['eu'] if r['role']=='成员国'}),27)
        self.assertEqual(len([r for r in b['eu'] if r['role']=='欧委会']),27)
        for r in b['rows']+b['eu']:
            self.assertTrue(r['name'] and r['party'] and (r['prior'] or r.get('history')))
            self.assertTrue(r['url'].startswith('https://'))
            self.assertNotIn('/File:',r['wiki'])
    @unittest.skipUnless(shutil.which('node'),'needs Node')
    def test_paths(self):
        subprocess.run(['node','src/test_paths.cjs'],cwd=ROOT,check=True)

