"""The deployment must work as a JSON reader, without navigation anchors."""
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import unittest

SITE=Path(__file__).resolve().parents[1]/'site'


class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]
        self.sources=set()
        self.views=set()
        self.ids=set()

    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag in ('a','area','iframe') or 'href' in attrs or tag=='script' and 'src' in attrs:
            self.links.append(tag)
        if 'data-source' in attrs:self.sources.add(attrs['data-source'])
        if 'data-view' in attrs:self.views.add(attrs['data-view'])
        if 'id' in attrs:self.ids.add(attrs['id'])


class Site(unittest.TestCase):
    def test_standalone_json(self):
        for name in ('catalog','cases','us','flows','holdings','stockhistory','trades',
                     'quotes','impact-prices','people','laws','techdata'):
            with self.subTest(name=name):
                data=json.loads((SITE/(name+'.json')).read_bytes())
                self.assertIsInstance(data,dict)
                self.assertTrue(data)
                self.assertFalse((SITE/(name+'.js')).exists())

    def test_sources_and_in_place_controls(self):
        page=(SITE/'index.html').read_text('utf8')
        doc=Markup()
        doc.feed(page)
        self.assertFalse(doc.links)
        self.assertTrue(doc.views and doc.views<=doc.ids)
        self.assertNotRegex(page,r'<a\s+[^>]*href|window\.open\s*\(|location(?:\.hash|\.href)?\s*=(?!=)')
        self.assertIn('navigator.clipboard.writeText',page)
        self.assertIn('class="copyUrl"',page)
        data=json.loads((SITE/'catalog.json').read_bytes())
        self.assertTrue(doc.sources<=data['sources'].keys())
        for key in re.findall(r'catalog\.urls\.(\w+)',page):
            self.assertTrue(data['urls'][key].startswith('https://'),key)
