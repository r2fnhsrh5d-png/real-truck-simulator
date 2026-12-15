import json
import struct
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import map_probe as p

class TestRetry(unittest.TestCase):
    def test_mesh_url(self):
        self.assertIn('/m:52350420?types=bldg', p.SOURCES['PLATEAU'])
    def test_osm_timeout_fallback(self):
        calls = []
        def get(url):
            calls.append(url)
            if 'overpass-api.de' in url: raise TimeoutError('read timed out')
            if 'overpass.private.coffee' in url: return b'<osm><way><tag k="highway" v="primary"/></way></osm>'
            if 'gsi.go.jp' in url: return b'\x89PNG\r\n\x1a\n'+struct.pack('>I',13)+b'IHDR'+struct.pack('>II',256,256)
            return json.dumps({'files':{'bldg':[{'url':'https://example.org/a.gml'}]}}).encode()
        results = p.probe(get)
        self.assertTrue(all(r['ok'] for r in results))
        self.assertIn('overpass.private.coffee', results[0]['endpoint'])
        self.assertEqual(len(results[0]['attempts']), 2)
    def test_no_fallback_on_bad_payload(self):
        calls = []
        def get(url):
            calls.append(url)
            return b'<html/>'
        results = p.probe(get)
        self.assertFalse(results[0]['ok'])
        self.assertEqual(sum('overpass' in u for u in calls),1)
    def test_gsi_url_unchanged(self):
        self.assertEqual(p.SOURCES['GSI'],'https://cyberjapandata.gsi.go.jp/xyz/dem_png/14/14358/6506.png')
if __name__=='__main__': unittest.main()
