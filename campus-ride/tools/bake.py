#!/usr/bin/env python3
"""Turn an OpenStreetMap export into data/campus.json for the game. Standard library only.

  python3 tools/bake.py map.osm --title "IIT Hyderabad" --campus "Indian Institute of Technology Hyderabad"
  python3 tools/bake.py data/iitd_osm_raw.json --title "IIT Delhi" \
      --campus "Indian Institute of Technology Delhi" --extra data/iitd_extra.json --center 28.545,77.18975

Input:  .osm (XML, from openstreetmap.org > Export) or .json (Overpass API).
Units:  metres. +x = east, +z = south, origin = map centre. The ground is flat.
Extra:  optional JSON with hand-made facts: {"buildings": {id: {...}}, "stops": [...], "start": [...], "gate": {...}}
"""
import argparse, json, math, re, sys
import xml.etree.ElementTree as ET

LEVEL_M = 3.6
ROAD_W = {'motorway': 14, 'trunk': 12, 'primary': 11, 'secondary': 10, 'tertiary': 8, 'residential': 7, 'unclassified': 6,
          'service': 5, 'living_street': 5, 'pedestrian': 5, 'footway': 2.4, 'path': 1.8, 'cycleway': 2.4, 'track': 3, 'steps': 2.4}
for k in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'): ROAD_W[k + '_link'] = 7
FOOT = {'pedestrian', 'footway', 'path', 'cycleway', 'steps', 'track'}
NOT_SOLID = {'roof', 'construction', 'no', 'ruins', 'collapsed'}


def load(path):
    """Return (nodes, ways, relations) from either file format."""
    if path.endswith('.json'):
        els = json.load(open(path, encoding='utf-8'))['elements']
    else:
        els = []
        for e in ET.parse(path).getroot():
            if e.tag not in ('node', 'way', 'relation'): continue
            d = {'type': e.tag, 'id': int(e.get('id')), 'tags': {t.get('k'): t.get('v') for t in e.findall('tag')}}
            if e.tag == 'node':
                if e.get('lat') is None: continue
                d['lat'], d['lon'] = float(e.get('lat')), float(e.get('lon'))
            if e.tag == 'way': d['nodes'] = [int(n.get('ref')) for n in e.findall('nd')]
            if e.tag == 'relation':
                d['members'] = [{'type': m.get('type'), 'ref': int(m.get('ref')), 'role': m.get('role')} for m in e.findall('member')]
            els.append(d)
    by = {'node': {}, 'way': {}, 'relation': {}}
    for e in els:
        old = by[e['type']].get(e['id'])
        if old and old.get('tags') and not e.get('tags'): continue
        by[e['type']][e['id']] = e
    return by['node'], by['way'], by['relation']


def number(s):
    m = re.search(r'\d+(\.\d+)?', str(s or ''))
    return float(m.group()) if m else None

def area(r): return sum(r[i-1][0] * r[i][1] - r[i][0] * r[i-1][1] for i in range(len(r))) / 2

def inside(p, r):
    c = False
    for i in range(len(r)):
        (ax, az), (bx, bz) = r[i-1], r[i]
        if (az > p[1]) != (bz > p[1]) and p[0] < (bx - ax) * (p[1] - az) / (bz - az) + ax: c = not c
    return c

def simplify(p, tol):
    if len(p) < 3: return p
    (ax, az), (bx, bz) = p[0], p[-1]
    L = math.hypot(bx - ax, bz - az)
    def off(q): return abs((bx-ax)*(az-q[1]) - (ax-q[0])*(bz-az)) / L if L > 1e-6 else math.hypot(q[0]-ax, q[1]-az)
    i = max(range(1, len(p) - 1), key=lambda k: off(p[k]))
    if off(p[i]) <= tol: return [p[0], p[-1]]
    return simplify(p[:i+1], tol)[:-1] + simplify(p[i:], tol)

def ring(r, tol, positive=True):
    if r[0] == r[-1]: r = r[:-1]
    if len(r) < 3: return None
    r = simplify(r + [r[0]], tol)[:-1]
    if len(r) < 3 or abs(area(r)) < 8: return None
    return r if (area(r) > 0) == positive else r[::-1]

def stitch(parts):
    parts, out = [list(p) for p in parts if len(p) > 1], []
    while parts:
        cur = parts.pop()
        while cur[0] != cur[-1]:
            for i, w in enumerate(parts):
                if w[0] == cur[-1]: cur += w[1:]
                elif w[-1] == cur[-1]: cur += w[::-1][1:]
                else: continue
                parts.pop(i); break
            else: break
        if cur[0] == cur[-1] and len(cur) > 3: out.append(cur)
    return out

def land(t):
    lu, le, na, am = (t.get(k) for k in ('landuse', 'leisure', 'natural', 'amenity'))
    if na == 'water' or lu in ('reservoir', 'basin') or le == 'swimming_pool': return 'water'
    if na in ('wood', 'scrub') or lu == 'forest': return 'wood'
    if le == 'track' or ('track' in t.get('name', '').lower() and le): return 'track'
    if le in ('pitch', 'stadium'): return 'pitch'
    if le in ('park', 'garden', 'common', 'playground'): return 'park'
    if lu in ('grass', 'meadow', 'village_green', 'recreation_ground') or na == 'grassland': return 'grass'
    if am == 'parking': return 'parking'
    if t.get('place') == 'square' or (t.get('highway') and t.get('area') == 'yes'): return 'paving'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('input'); ap.add_argument('--title', required=True); ap.add_argument('--campus', required=True, help='exact OSM name of the campus outline')
    ap.add_argument('--extra'); ap.add_argument('--center', help='lat,lon'); ap.add_argument('--out', default='data/campus.json')
    a = ap.parse_args()
    nodes, ways, rels = load(a.input)
    extra = json.load(open(a.extra, encoding='utf-8')) if a.extra else {}

    outline = [w['nodes'] for w in ways.values() if w.get('tags', {}).get('name') == a.campus and w['nodes'][0] == w['nodes'][-1]]
    for r in rels.values():
        if r.get('tags', {}).get('name') == a.campus:
            outline += stitch([ways[m['ref']]['nodes'] for m in r['members'] if m['ref'] in ways and m.get('role') != 'inner'])
    if not outline:
        names = sorted({e['tags']['name'] for e in [*ways.values(), *rels.values()] if e.get('tags', {}).get('amenity') in ('university', 'college') and 'name' in e['tags']})
        sys.exit(f'ERROR: no closed outline named "{a.campus}". University outlines in this file: {names}')
    outline = max(outline, key=len)
    known = [nodes[i] for i in outline if i in nodes]
    if a.center: lat0, lon0 = map(float, a.center.split(','))
    else:
        la, lo = [n['lat'] for n in known], [n['lon'] for n in known]
        lat0, lon0 = (min(la) + max(la)) / 2, (min(lo) + max(lo)) / 2
    kx, kz = 111320 * math.cos(math.radians(lat0)), 110574
    xz = lambda ids: [((nodes[i]['lon'] - lon0) * kx, (lat0 - nodes[i]['lat']) * kz) for i in ids if i in nodes]
    campus = ring(xz(outline), 0.8)
    m = 230  # metres of city kept around the campus
    xs, zs = [p[0] for p in campus], [p[1] for p in campus]
    box = [min(xs) - m, min(zs) - m, max(xs) + m, max(zs) + m]
    near = lambda p: box[0] <= p[0] <= box[2] and box[1] <= p[1] <= box[3]
    flat = lambda r: [round(v, 1) for p in r for v in p]

    B, R, A, T = [], [], [], []
    def feature(fid, t, rings):
        outer = ring(rings[0], 0.35) if len(rings[0]) > 3 else None
        if not outer or not any(near(p) for p in outer): return
        holes = [h for h in (ring(r, 0.35, False) for r in rings[1:] if len(r) > 3) if h]
        if t.get('building') and t['building'] not in NOT_SOLID:
            o = extra.get('buildings', {}).get(fid, {})
            if o.get('skip'): return
            c = (sum(p[0] for p in outer) / len(outer), sum(p[1] for p in outer) / len(outer))
            ar, lv, h = abs(area(outer)), number(t.get('building:levels')), number(t.get('height'))
            est = not (lv or h)
            if not lv: lv = round(h / LEVEL_M) if h else (1 if ar < 45 else 2 if ar < 260 else 3 if ar < 900 else 4)
            b = {'id': fid, 'lv': int(max(1, o.get('lv', lv))), 'r': [flat(outer)] + [flat(x) for x in holes]}
            if est and 'lv' not in o: b['est'] = 1
            if inside(c, campus): b['in'] = 1
            name = o.get('name', t.get('name'))
            if name: b['n'] = name
            kind = o.get('style')
            if not kind:
                s = f"{name or ''} {t['building']}".lower()
                food = t.get('amenity') in ('cafe', 'restaurant', 'fast_food', 'food_court') or t.get('shop') or re.search('canteen|cafeteria', s)
                desk = t['building'] == 'office' or t.get('office') or t.get('amenity') in ('bank', 'post_office')
                work = re.search(r'\blab\b|laborator|workshop', s)
                kind = 'hostel' if re.search('hostel|dormitory', s) or (b.get('in') and t.get('tourism') == 'hostel') else 'canteen' if b.get('in') and food \
                    else 'office' if b.get('in') and desk else 'lab' if b.get('in') and work else 'academic' if b.get('in') and ar > 900 else 'house'
            b['s'] = kind
            if o.get('model'): b['m'] = o['model']
            if o.get('sign') is False: b['nosign'] = 1
            if o.get('logo'): b['logo'] = o['logo']
            B.append(b); return
        k = land(t)
        if k:
            d = {'k': k, 'r': [flat(outer)] + [flat(x) for x in holes]}
            if t.get('name'): d['n'] = t['name']
            A.append(d)

    fix = extra.get('roads', {})
    for w in ways.values():
        t = w.get('tags') or {}
        if not t or w['id'] in fix.get('skip', []): continue
        p = xz(w['nodes'])
        if len(p) < 2: continue
        closed = w['nodes'][0] == w['nodes'][-1] and len(p) > 3
        if t.get('highway') in ROAD_W and not (closed and t.get('area') == 'yes'):
            if t.get('tunnel') == 'yes' or not any(near(q) for q in p): continue
            hw = t['highway']
            d = {'k': 'foot' if hw in FOOT else 'road', 'w': number(t.get('width')) or ROAD_W[hw], 'p': flat(simplify(p, 0.25))}
            if t.get('name'): d['n'] = t['name']
            if t.get('oneway') == 'yes': d['o'] = 1
            R.append(d)
        elif t.get('natural') == 'tree_row':
            for (ax, az), (bx, bz) in zip(p, p[1:]):
                n = max(1, int(math.hypot(bx - ax, bz - az) / 8))
                T += [(ax + (bx - ax) * i / n, az + (bz - az) * i / n) for i in range(n)]
        elif closed: feature(f"w{w['id']}", t, [p])
    for r in rels.values():
        t = r.get('tags') or {}
        if t.get('type') != 'multipolygon': continue
        get = lambda roles: [xz(q) for q in stitch([ways[m['ref']]['nodes'] for m in r['members'] if m['type'] == 'way' and m['ref'] in ways and m.get('role', '') in roles])]
        inner = get(('inner',))
        for i, o in enumerate(get(('outer', ''))): feature(f"r{r['id']}", t, [o] + (inner if i == 0 else []))
    for o in extra.get('add', []):  # outlines missing from the map, drawn from photos
        B.append({'id': o['id'], 'lv': o['lv'], 'r': [o['r']], 'in': 1, 's': o.get('style', 'stone'), 'est': 1, 'm': o['model']})
    R += [{**r, 'p': flat(r['p'])} for r in fix.get('add', [])]  # roads redrawn by hand
    A += [{**o, 'r': [flat(o['r'])]} for o in extra.get('areas', [])]
    places = []
    for n in nodes.values():  # cafes, shops and banks mapped as a single point inside the campus
        t = n.get('tags') or {}
        if t.get('name') and (t.get('shop') or t.get('amenity') in ('cafe', 'restaurant', 'fast_food', 'bank', 'pharmacy')):
            p = xz([n['id']])[0]
            if inside(p, campus): places.append({'n': extra.get('places', {}).get(t['name'], t['name']), 'x': round(p[0], 1), 'z': round(p[1], 1)})
    T += [q for n in nodes.values() if (n.get('tags') or {}).get('natural') == 'tree' for q in xz([n['id']])]

    out = {'title': a.title, 'center': [lat0, lon0], 'box': [round(v, 1) for v in box], 'campus': flat(campus), 'buildings': B, 'roads': R,
           'areas': A, 'trees': flat([p for p in T if near(p)]), 'places': places, 'bigTrees': extra.get('bigTrees', []), 'clear': extra.get('clear', []), 'stops': extra.get('stops', []), 'start': extra.get('start'), 'gate': extra.get('gate'), 'oat': extra.get('oat')}
    if not out['stops']:  # no hand-made list: use the largest named campus buildings
        big = sorted((b for b in B if b.get('in') and b.get('n')), key=lambda b: -abs(area(list(zip(b['r'][0][::2], b['r'][0][1::2])))))
        out['stops'] = [{'n': b['n'], 'b': b['id']} for b in big[:12]]
    with open(a.out, 'w', encoding='utf-8') as f:  # one record per line, so it stays readable
        f.write('{\n' + ',\n'.join(f'"{k}": ' + ('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in v) + '\n]'
                if isinstance(v, list) and v and isinstance(v[0], dict) else json.dumps(v, ensure_ascii=False, separators=(',', ':'))) for k, v in out.items()) + '\n}\n')
    ins = [b for b in B if b.get('in')]
    print(f"{a.out}: {len(B)} buildings ({len(ins)} on campus, {sum('n' in b for b in ins)} named, {sum('est' in b for b in ins)} with estimated height), "
          f"{len(R)} roads/paths, {len(A)} areas, {len(T)} mapped trees, {len(out['stops'])} tour stops")

if __name__ == '__main__': main()
