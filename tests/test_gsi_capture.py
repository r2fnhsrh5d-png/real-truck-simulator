import sys, unittest, base64, hashlib, struct
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import map_probe as p

class TestCapture(unittest.TestCase):
    def test_successful_gsi_capture(self):
        png=b'\x89PNG\r\n\x1a\n'+struct.pack('>I',13)+b'IHDR'+struct.pack('>II',256,256)
        records=[]
        def get(url):
            if '/dem_png/' in url: return png
            raise OSError('offline')
        result=p.probe(get, capture=records.append)
        self.assertTrue(result[1]['ok'])
        self.assertEqual(len(records),1)
        record=records[0]
        self.assertEqual(record['tile'],[14,14358,6506])
        self.assertEqual(record['sha256'],hashlib.sha256(png).hexdigest())
        self.assertEqual(base64.b64decode(record['base64']),png)
        self.assertEqual(record['source'],'国土地理院')
    def test_invalid_png_not_captured(self):
        records=[]
        result=p.probe(lambda _: b'<html/>',capture=records.append)
        self.assertFalse(result[1]['ok'])
        self.assertEqual(records,[])
    def test_capture_limit(self):
        png=b'\x89PNG\r\n\x1a\n'+struct.pack('>I',13)+b'IHDR'+struct.pack('>II',256,256)+b'0'*(300*1024)
        records=[]
        result=p.probe(lambda _:png,capture=records.append)
        self.assertTrue(result[1]['ok'])
        self.assertEqual(records,[])
