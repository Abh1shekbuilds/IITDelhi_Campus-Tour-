#!/usr/bin/env python3
"""Packs the whole game into one HTML file that opens with a double-click, without a server or internet.
Usage: python tools/offline.py [output file]. Default: campus-ride-offline.html in the current folder."""
import base64, json, pathlib, posixpath, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('campus-ride-offline.html')
b64 = lambda b: base64.b64encode(b).decode()
font = {f'fonts/{p.name}': 'data:font/woff2;base64,' + b64(p.read_bytes()) for p in (root / 'fonts').glob('*.woff2')}
mods = {}
for p in [*(root / 'src').rglob('*.js'), *(root / 'vendor').glob('*.js')]:
    name = p.relative_to(root).as_posix(); s = p.read_text(encoding='utf8')
    s = re.sub(r'''(\bfrom\s*|\bimport\s*)(['"])(\.{1,2}/[^'"]+)\2''', lambda m: m[1] + m[2] + 'game/' + posixpath.normpath(posixpath.join(posixpath.dirname(name), m[3])) + m[2], s)
    for k, v in font.items(): s = s.replace('./' + k, v).replace(k, v)
    mods['game/' + name] = b64(s.encode('utf8'))
files = {p.relative_to(root).as_posix(): b64(p.read_bytes()) for d in ('assets', 'data') for p in (root / d).rglob('*') if p.is_file() and p.name not in ('iitd_osm_raw.json', 'iitd_extra.json')}
files['logos/logos.json'] = b64(b'{}')  # private logos never go into a copy for other people
boot = '''<script>{ const M = %s, F = window.packed = %s, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), imports = {};
for (const k in M) imports[k] = URL.createObjectURL(new Blob([bytes(M[k])], { type: 'text/javascript' })); imports.three = imports['game/vendor/three.module.min.js'];
const m = document.createElement('script'); m.type = 'importmap'; m.textContent = JSON.stringify({ imports }); document.head.append(m);
const net = window.fetch; window.fetch = (u, o) => F[u] ? Promise.resolve(new Response(bytes(F[u]))) : net(u, o); }</script>''' % (json.dumps(mods), json.dumps(files))
main = '''<script type="module">import { DefaultLoadingManager } from 'three'; DefaultLoadingManager.setURLModifier(u => packed[u] ? 'data:image/webp;base64,' + packed[u] : u); await import('game/src/main.js');</script>'''
h = (root / 'index.html').read_text(encoding='utf8')
h = re.sub(r'<link rel="(?:modulepreload|preload)"[^>]*>\n?', '', h)
for k, v in font.items(): h = h.replace(k, v)
for old, new in ((r'<script type="importmap">.*?</script>', boot), (r'<script type="module" src="src/main.js"></script>', main)):
    h, n = re.subn(old, lambda m: new, h, flags=re.S); assert n == 1, old
out.write_text(h, encoding='utf8', newline='\n'); print(out, round(out.stat().st_size / 1e6, 1), 'MB')
