"""Create a verified RTS v0.9 regional import bundle from private GitHub.
GH_TOKEN is read from the environment; it is never included in the bundle.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

LIMIT = 512 * 1024
KINDS = {'road', 'building', 'dem'}

def valid(pattern, value):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None

def build(repo, region, fetch):
    if not valid(r'[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+', repo) or not valid(r'[a-z0-9_-]{1,64}', region):
        raise ValueError('Invalid repository or region')
    raw = fetch(repo, f'rts/regions/{region}/manifest.json', 'main')
    if len(raw) > 32768:
        raise ValueError('Manifest too large')
    m = json.loads(raw)
    if not isinstance(m, dict) or type(m.get('schema')) is not int or m['schema'] != 1 or m.get('region') != region or type(m.get('version')) is not int or not 1 <= m['version'] <= 2**53-1:
        raise ValueError('Invalid manifest')
    files = m.get('files')
    if not isinstance(files, list) or len(files) != 3:
        raise ValueError('Expected three file definitions')
    seen = set(); total = 0
    for f in files:
        if not isinstance(f, dict) or f.get('kind') not in KINDS or f['kind'] in seen or not valid(r'packs/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*\.[A-Za-z0-9]+', f.get('path')) or not valid(r'[a-f0-9]{40}', f.get('commit')) or not valid(r'[a-f0-9]{64}', f.get('sha256')) or type(f.get('bytes')) is not int or not 1 <= f['bytes'] <= LIMIT:
            raise ValueError('Invalid file definition')
        if f['kind'] == 'dem':
            tile = f.get('tile')
            if not isinstance(tile, list) or len(tile) != 3 or any(type(n) is not int for n in tile):
                raise ValueError('Invalid DEM tile')
            z, x, y = tile
            if not 0 <= z <= 18 or not 0 <= x < 2**z or not 0 <= y < 2**z:
                raise ValueError('Invalid DEM tile')
        seen.add(f['kind']); total += f['bytes']
    if total > LIMIT:
        raise ValueError('Region exceeds prototype size limit')
    data = {}
    for f in files:
        payload = fetch(repo, f['path'], f['commit'])
        if len(payload) != f['bytes'] or hashlib.sha256(payload).hexdigest() != f['sha256']:
            raise ValueError('Byte count or SHA-256 mismatch: ' + f['kind'])
        data[f['kind']] = payload.decode('utf-8', errors='strict')
    return {'repo': repo, 'manifest': m, 'data': data}

def github_fetch(repo, path, ref):
    token = os.environ.get('GH_TOKEN')
    if not token:
        raise ValueError('GH_TOKEN is required in the authorized environment')
    url = 'https://api.github.com/repos/' + quote(repo, safe='/') + '/contents/' + quote(path, safe='/') + '?' + urlencode({'ref': ref})
    req = Request(url, headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'RTS-pack-fetch/1.0'})
    # Contents API returns base64 for files below 1 MiB. Never follow redirects carrying credentials.
    from urllib.request import build_opener, HTTPRedirectHandler
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    with build_opener(NoRedirect()).open(req, timeout=30) as response:
        raw = response.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError('API response too large')
    obj = json.loads(raw)
    if obj.get('type') != 'file' or obj.get('encoding') != 'base64' or type(obj.get('size')) is not int or not 0 <= obj['size'] <= LIMIT:
        raise ValueError('Unsupported GitHub response')
    payload = base64.b64decode(''.join(obj['content'].split()), validate=True)
    if len(payload) != obj['size']:
        raise ValueError('GitHub response size mismatch')
    return payload

def write_pack(path, pack):
    path = Path(path)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            json.dump(pack, f, ensure_ascii=False, separators=(',', ':'))
            f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if tmp is not None and tmp.exists(): tmp.unlink()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo'); parser.add_argument('region'); parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        pack = build(args.repo, args.region, github_fetch)
        write_pack(args.output, pack)
    except Exception as e:
        parser.exit(1, f'Pack creation failed: {type(e).__name__}: {e}\n')
    print(f"Verified region {args.region} v{pack['manifest']['version']}; {args.output}")

if __name__ == '__main__': main()
