"""Makes the cars, the auto-rickshaw and the bus from three Sketchfab models (CC BY 4.0, makers in ASSET_CREDITS.md).
   blender -b --factory-startup --python-exit-code 1 -P tools/bake_vehicles.py -- <folder with cars, auto, bus> <work folder> [names]      then      python tools/bake_vehicles.py <work folder> <same folder>
Writes assets/vehicles/: vehicles.json, vehicles.mesh and one picture each. Picture, 1024 x 1536: the body below, above it the wheel (left) and lamps or plain colours (right). Alpha = where the game puts the paint colour; on the auto 0 = window."""
import json, math, os, sys
LODS = (None, 2200, 480); CARS = {'compact': ('Compact', 'Body', 1.1), 'hatch': ('Hatchback', 'Body_1', 1.02), 'sedan': ('Sedan', 'Body_5', 1), 'van': ('minivan', 'Body_2', 1), 'suv': ('SUV', 'Body_7', 1), 'jeep': ('Offroad', 'Body_3', 1.04)}
# kinds of surface: 0 body, 2 glass, 3 lamp, 4 wheel, 5 chrome
FLAT = ['black', 'chrome', 'light', 'material_7', 'metall', 'rezina', 'standard', 'standard1', 'standard11', 'standard111', 'standard1111', 'standard11111', 'standard2', 'standard21', 'glass']


def build(src, work, *only):
    import bmesh, bpy
    import numpy as np
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    rays = []; n = 40
    for i in range(n): z = (i + .5) / n; a = i * 2.39996; r = math.sqrt(1 - z * z); rays.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    def load(f): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o.type == 'MESH']
    def save(name, parts, M, wheels):  # parts: (object, kind, (u scale, v scale, u, v) or a function of the material name); wheels: [(centre, radius, test)] after M
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('a'); kl = bm.faces.layers.int.new('kind'); wl = bm.faces.layers.int.new('wheel')
        for o, kind, place in parts:
            t = bmesh.new(); t.from_mesh(o.data); t.transform(M @ o.matrix_world); u0 = t.loops.layers.uv.active; vs = {}
            for f in t.faces:
                try: g = bm.faces.new([vs.get(v) or vs.setdefault(v, bm.verts.new(v.co)) for v in f.verts])
                except ValueError: continue
                g.smooth = True; g[kl] = kind; mat = o.data.materials[f.material_index].name.split('.')[0]; s = place(mat) if callable(place) else place
                for a, b in zip(f.loops, g.loops): uv = a[u0].uv if u0 else (0, 0); b[uvl].uv = (s[2] + (uv[0] % 1.00001) * s[0], s[3] + (uv[1] % 1.00001) * s[1])
                c = sum((v.co for v in g.verts), Vector()) / len(g.verts)
                for i, (p, r, test) in enumerate(wheels):
                    if test(o, g, p, r): g[wl] = i + 1
            t.free()
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); 
        if M.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.validate(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); out = {'wheels': np.array([(p.x, p.y, p.z, r) for p, r, _ in wheels], np.float32)}
        sm = ob.modifiers.new('e', 'EDGE_SPLIT'); sm.split_angle = math.radians(38)
        for li, want in enumerate(LODS):
            me.calc_loop_triangles(); have = len(me.loop_triangles); ob.modifiers.clear()
            if want or (have > 9500): d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, (want or 9500) / have); d.use_collapse_triangulate = True
            sm = ob.modifiers.new('e', 'EDGE_SPLIT'); sm.split_angle = math.radians(38 if li < 2 else 60); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); m = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg); m.calc_loop_triangles(); tree = BVHTree.FromPolygons([v.co for v in m.vertices], [p.vertices for p in m.polygons]); shade = {}; rows = {}; idx = []; uvs = m.uv_layers['a'].data; K, W = m.attributes['kind'].data, m.attributes['wheel'].data; cn = m.corner_normals
            for tr in m.loop_triangles:
                k, w = K[tr.polygon_index].value, W[tr.polygon_index].value
                for lo in tr.loops:
                    vi = m.loops[lo].vertex_index; v = m.vertices[vi].co; no = cn[lo].vector
                    if vi not in shade:  # how open the place is, with the road below
                        q = Vector((0, 0, 1)).rotation_difference(no) if no.length > .1 else None; free = 0; o_ = v + no * .012
                        for r in rays:
                            d = (q @ r) if q else r; hit = tree.ray_cast(o_, d, .9)[0] is not None; free += 0 if hit else (1 if d.z > -.02 else min(1, .35 + .6 * (o_.z / -d.z)) if o_.z > 0 else .2)
                        shade[vi] = free / len(rays)
                    row = (*(round(c, 4) for c in v), *(round(c, 2) for c in no), round(uvs[lo].uv.x, 4), round(uvs[lo].uv.y, 4), k, w, round(shade[vi], 2)); idx.append(rows.setdefault(row, len(rows)))
            out[f'v{li}'] = np.array(list(rows), np.float32); out[f'i{li}'] = np.array(idx, np.uint16); print('LOD', name, li, have, '->', len(idx) // 3, len(rows), flush=True)
        lo, hi = out['v0'][:, :3].min(0), out['v0'][:, :3].max(0); print('SIZE', name, 'wide long high', np.round(hi - lo, 2), 'from', np.round(lo, 2), 'wheels', np.round(out['wheels'], 2).tolist(), flush=True); np.savez(f'{work}/v_{name}.npz', **out)
    body, left, right = (1, 2 / 3, 0, 0), (.5, 1 / 3, 0, 2 / 3), (.5, 1 / 3, .5, 2 / 3)
    for name, (title, _, scale) in CARS.items():
        if only and name not in only: continue
        obs = load(f'{src}/cars/scene.gltf'); mid = lambda o: sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8
        mine = [o for o in obs if o.name.startswith(title + ' ')]; c = mid(next(o for o in mine if '_Body_' in o.name)); rolls = sorted((o for o in obs if o.name.startswith('Wheel_') and '_Body_' not in o.name), key=lambda o: (mid(o) - c).xy.length)[:4]; extra = [o for o in obs if o.name.startswith('Wheel_') and '_Body_' in o.name and (mid(o) - c).xy.length < 2.4] if name == 'suv' else []
        P = [mid(o) for o in rolls]; far = max(P[1:], key=lambda p: (p - P[0]).length); rest = [p for p in P[1:] if p is not far]; side = max(rest, key=lambda p: (p - P[0]).length); ax = (side - P[0]).to_3d(); ax.z = 0; ax.normalize(); m = sum(P, Vector()) / 4; m.z = 0
        if ax.dot(-m) < 0: ax = -ax  # every car looks at the middle of the ring
        M = Matrix.Scale(scale, 4) @ Matrix.Rotation(-math.pi / 2 - math.atan2(ax.y, ax.x), 4, 'Z') @ Matrix.Translation(-m); wheels = [(M @ p, (M @ p).z, (lambda o2: lambda o, g, p, r: o is o2 or (o in extra and (mid(o) - mid(o2)).length < .35))(o)) for o, p in zip(rolls, P)]
        save(name, [(o, 2 if 'Glass' in o.name else 3 if 'Optics' in o.name else 0, right if 'Optics' in o.name else (0, 0, .01, .01) if 'Glass' in o.name else body) for o in mine] + [(o, 4, left) for o in rolls] + [(o, 4, body) for o in extra], M, wheels)
    if only and not {'auto', 'bus'} & set(only): return
    o = load(f'{src}/auto/scene.gltf')[0]; M = Matrix.Scale(1.06, 4) @ Matrix.Rotation(math.pi, 4, 'Z'); inside = lambda o, g, p, r: all(math.hypot(v.co.y - p.y, v.co.z - p.z) < r + .012 and abs(v.co.x - p.x) < .085 for v in g.verts)
    save('auto', [(o, 0, body)], M, [(M @ Vector((x, y, z)), r * 1.06, inside) for x, y, z, r in ((0, 1.055, .195, .195), (.58, -.66, .2, .2), (-.58, -.66, .2, .2))])
    # the minus turns the doors to the left side, as in India
    obs = [o for o in load(f'{src}/bus/scene.gltf') if o.data.materials[0].name not in ('seat', 'wood', 'light')]; k = .084; M = Matrix.Diagonal((-k, k, k, 1)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation((-1, 0, 1.46)); tyre = ('material', 'material_4')
    for o in obs:  # the tyres have 35,000 triangles: far more than the rest of the bus
        if o.data.materials[0].name in tyre: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .09; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); o.data = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); o.modifiers.clear()
    swatch = lambda m: body if m in tyre else left if m == '1616862037160' else (0, 0, .5 + (FLAT.index(m) + .5) / 64, 2 / 3 + .02)
    save('bus', [(o, 2 if o.data.materials[0].name == 'glass' else 4 if o.data.materials[0].name in tyre else 5 if o.data.materials[0].name == 'chrome' else 0, swatch) for o in obs], M, [(M @ Vector((x, 0, 4.34)), 5.8 * k, (lambda x0: lambda o, g, p, r: o.data.materials[0].name in tyre and abs(g.calc_center_median().y - p.y) < 1.2)(x)) for x in (36, -24.6)])


def pack(work, src):
    import numpy as np
    from PIL import Image
    d, out, raw = 'assets/vehicles', {}, bytearray(); os.makedirs(d, exist_ok=True); turn = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    def add(a): at = len(raw); raw.extend(a.tobytes()); raw.extend(b'\0' * (-len(raw) % 4)); return at
    pic = lambda f, n: np.asarray(Image.open(f'{src}/{f}').convert('RGBA').resize((n, n), Image.LANCZOS)).astype(np.float32)
    g = json.load(open(f'{src}/cars/scene.gltf')); mats = {m['name']: m for m in g['materials']}; uri = lambda m: g['images'][g['textures'][mats[m]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['uri']; wheel = {'compact': 'Wheel', 'hatch': 'Wheek', 'sedan': 'Wheel_4', 'van': 'Wheel_1', 'suv': 'Wheel_6', 'jeep': 'Wheel_2'}
    for name in [*CARS, 'auto', 'bus']:
        z = np.load(f'{work}/v_{name}.npz'); w = turn(z['wheels'][:, :3]); e = {'wheels': [[*np.round(p, 3).tolist(), round(float(r), 3)] for p, r in zip(w, z['wheels'][:, 3])], 'lod': []}
        for li in range(len(LODS)):
            v, i = z[f'v{li}'], z[f'i{li}']; p = turn(v[:, :3]); e['lod'].append({'v': len(v), 'i': len(i), 'p': add(np.round(p * 4000).astype('<i2')), 'n': add(np.round(turn(v[:, 3:6]) * 127).astype('i1')), 'uv': add(np.round(v[:, 6:8].clip(0, 1) * 65535).astype('<u2')), 'k': add(np.stack([v[:, 8], v[:, 9], v[:, 10] * 100], 1).astype('u1')), 'f': add(i.astype('<u2'))})
        q = turn(z['v0'][:, :3]); lamp = q[z['v0'][:, 8] == 3]; lamp = lamp[lamp[:, 1] > .45]; f = lambda s: [float(np.median(abs(s[:, 0]))), float(np.median(s[:, 1])), float(np.percentile(abs(s[:, 2]), 85)) * float(np.sign(s[0, 2]))]  # front and back lamps: from the middle, height, place along the vehicle
        e['lamps'] = {'auto': [[.36, .73, 1.1], [.52, .62, -1.24]], 'bus': [[.98, .72, 5.44], [1.1, .8, -5.44]]}.get(name) or [np.round(f(lamp[lamp[:, 2] * s > 0]), 2).tolist() for s in (1, -1)]; out[name] = e; a = np.zeros((1536, 1024, 4), np.float32)
        if name == 'auto': a[512:] = pic('auto/textures/Autorickshaw_baseColor.png', 1024)
        elif name == 'bus':
            bg = json.load(open(f'{src}/bus/scene.gltf')); a[512:] = pic('bus/textures/material_baseColor.png', 1024); a[512:, :, 3] = 0; a[:512, :512] = pic('bus/textures/1616862037160_baseColor.png', 512)[:, ::-1]
            for m in bg['materials']:
                if m['name'] in FLAT: k = FLAT.index(m['name']); c = np.array(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])[:3]).clip(.012, .82); a[:512, 512 + k * 16:528 + k * 16, :3] = np.where(c > .0031308, 1.055 * c ** (1 / 2.4) - .055, c * 12.92) * 255
            a[:512, :, 3] = 0
        else:
            b = pic('cars/textures/' + CARS[name][1] + '_baseColor.png', 1024); rgb = b[..., :3]; hi, lo = rgb.max(-1), rgb.min(-1)
            if name == 'suv': on = (hi > 19) & (hi < 72) & (hi - lo < 14); full = 33
            else: on = (hi - lo) / (hi + 1) > .45; on &= hi > 14; full = np.percentile(hi[on], 80)
            s = (np.minimum(hi / full, 1.15) ** .6 * 205).clip(0, 255); b[on, :3] = s[on][:, None]; b[..., 3] = on * 255; a[512:] = b; a[:512, :512] = pic('cars/' + uri(wheel[name]), 512); a[:512, 512:] = pic('cars/' + uri('Optics'), 512); a[:512, :, 3] = 0
        Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(f'{d}/{name}.webp', quality=82, method=6, exact=True)
    json.dump(out, open(f'{d}/vehicles.json', 'w'), separators=(',', ':')); open(f'{d}/vehicles.mesh', 'wb').write(raw); print({f: os.path.getsize(f'{d}/{f}') // 1024 for f in os.listdir(d)}, 'KB')


if __name__ == '__main__':
    if '--' in sys.argv: build(*sys.argv[sys.argv.index('--') + 1:])
    else: pack(*sys.argv[1:3])
