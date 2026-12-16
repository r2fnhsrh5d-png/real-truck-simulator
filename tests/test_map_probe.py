import unittest, struct, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import map_probe as p
class TestProbe(unittest.TestCase):
    def test_road(self):
        self.assertEqual(p.validate('OSM',b'<osm><node id="1"/><way><tag k="highway" v="primary"/></way></osm>')['roads'],1)
    def test_empty_road(self):
        with self.assertRaises(ValueError): p.validate('OSM',b'<osm/>')
    def test_invalid_png(self):
        with self.assertRaises(ValueError): p.validate('GSI',b'<html>error</html>')
    def test_png(self):
        self.assertEqual(p.validate('GSI',b'\x89PNG\r\n\x1a\n'+struct.pack('>I',13)+b'IHDR'+struct.pack('>II',256,256))['width'],256)
    def test_catalog(self):
        self.assertEqual(p.validate('PLATEAU',json.dumps({'files':{'bldg':[{'url':'https://example.org/a.gml'}]}}).encode())['building_files'],1)
    def test_city_catalog(self):
        payload = {'cities':[{'cityCode':'27100','files':{'bldg':[{'url':'https://example.org/a.gml'}]}}]}
        self.assertEqual(p.validate('PLATEAU',json.dumps(payload).encode())['building_files'],1)
    def test_invalid_cities(self):
        with self.assertRaises(ValueError): p.validate('PLATEAU',b'{"cities":null}')
    def test_empty_catalog(self):
        with self.assertRaises(ValueError): p.validate('PLATEAU',b'{"files":{}}')
    def test_independent_errors(self):
        def fetch(url): raise OSError('DNS failure')
        result=p.probe(fetch)
        self.assertEqual(len(result),3);self.assertTrue(all(not r['ok'] for r in result))
if __name__=='__main__': unittest.main()
