"""Bounded, read-only connectivity probe for the three RTS map sources."""
import hashlib
import json
import struct
import xml.etree.ElementTree as ET
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import URLError

OSM_FALLBACK = "https://overpass.private.coffee/api/interpreter"

LIMIT = 2 * 1024 * 1024
SOURCES = {
    'OSM': 'https://overpass-api.de/api/interpreter?' + urlencode({'data': '[out:xml][timeout:15];way[highway](34.689,135.499,34.691,135.501);out geom;'}),
    'GSI': 'https://cyberjapandata.gsi.go.jp/xyz/dem_png/14/14358/6506.png',
    'PLATEAU': 'https://api.plateauview.mlit.go.jp/datacatalog/citygml/m:52350420?types=bldg',
}

def fetch(url):
    req = Request(url, headers={'User-Agent': 'RTS-map-connectivity-test/1.0'})
    with urlopen(req, timeout=25) as response:
        data = response.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError('Response exceeds 2 MiB limit')
    return data

def validate(kind, data):
    if not data or len(data) > LIMIT:
        raise ValueError('Invalid response size')
    if kind == 'OSM':
        root = ET.fromstring(data)
        if root.tag != 'osm' or root.find('remark') is not None:
            raise ValueError('Invalid OSM response')
        roads = sum(1 for way in root.findall('way') if any(tag.get('k') == 'highway' for tag in way.findall('tag')))
        if not roads:
            raise ValueError('No highway ways returned')
        return {'roads': roads}
    if kind == 'GSI':
        if len(data) < 24 or data[:8] != b'\x89PNG\r\n\x1a\n' or data[12:16] != b'IHDR':
            raise ValueError('PNG header missing')
        width, height = struct.unpack('>II', data[16:24])
        if (width, height) != (256, 256):
            raise ValueError('Unexpected tile dimensions')
        return {'width': width, 'height': height, 'validation': 'PNG header only'}
    if kind == 'PLATEAU':
        obj = json.loads(data)
        records = obj if isinstance(obj, list) else [obj]
        count = 0
        for record in records:
            if not isinstance(record, dict) or not isinstance(record.get('files'), dict):
                raise ValueError('Invalid CityGML catalog')
            items = record['files'].get('bldg', [])
            if not isinstance(items, list):
                raise ValueError('Invalid building list')
            count += sum(1 for item in items if isinstance(item, dict) and isinstance(item.get('url'), str) and item['url'].startswith('https://'))
        if not count:
            raise ValueError('No building files listed')
        return {'building_files': count, 'validation': 'catalog only'}
    raise ValueError('Unknown source')

def probe(get=fetch):
    result = []
    for kind, url in SOURCES.items():
        urls = [url]
        if kind == 'OSM':
            urls.append(OSM_FALLBACK + '?' + url.split('?', 1)[1])
        attempts = []
        for endpoint in urls:
            try:
                data = get(endpoint)
                info = validate(kind, data)
                attempts.append({'endpoint': endpoint, 'ok': True})
                result.append({'source': kind, 'ok': True, 'endpoint': endpoint, 'attempts': attempts, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), **info})
                break
            except Exception as exc:
                attempts.append({'endpoint': endpoint, 'ok': False, 'error': type(exc).__name__, 'detail': str(exc)[:300]})
                timeout = isinstance(exc, TimeoutError) or (isinstance(exc, URLError) and isinstance(exc.reason, TimeoutError))
                if kind == 'OSM' and endpoint == url and timeout:
                    continue
                result.append({'source': kind, 'ok': False, 'endpoint': endpoint, 'attempts': attempts, 'error': type(exc).__name__, 'detail': str(exc)[:300]})
                break
    return result

if __name__ == '__main__':
    results = probe()
    print(json.dumps(results, ensure_ascii=False, indent=2))
    raise SystemExit(0 if all(r['ok'] for r in results) else 1)
