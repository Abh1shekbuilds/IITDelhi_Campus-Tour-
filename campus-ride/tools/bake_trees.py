#!/usr/bin/env python3
"""Turns three photo-scanned trees (Poly Haven, CC0, millions of triangles) into light game trees.
   python tools/bake_trees.py <folder with the scans> <blender program> <work folder> [prepare,blender,pack]
Needs NumPy, SciPy, scikit-learn, Pillow and Blender 5. The script starts Blender itself to take the pictures.
Writes leaves.webp / leaves_n.webp (4 tree kinds x 8 leaf sprays), far.webp / far_n.webp (4 kinds x 8 directions), <kind>_bark*.webp,
and puts new leaf places and trunks into trees.mesh. The joined branches made by repair_branches.py stay as they are.
In the _n pictures red and green hold the surface direction as the camera sees it, blue holds how open the place is to light."""
import json, os, subprocess, sys
import numpy as np

KINDS = {'neem': ('tree_small_02', 10.5, 'trunk'), 'rain': ('jacaranda_tree', 13.5, 'trunk'), 'peepal': ('island_tree_01', 11.5, '')}
SPRAY, FAR, CLEAR = 512, 512, 2.7  # picture sizes; height of the lowest leaves over a road


def blender(work):
    import bpy
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = True
            sc.cycles.device = 'GPU'; break
        except TypeError: pass
    sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.dither_intensity = 0
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.clip_end = 200; sc.collection.objects.link(cam); sc.camera = cam

    def mesh(name, P, F, U, red=None):
        m = bpy.data.meshes.new(name); m.vertices.add(len(P)); m.vertices.foreach_set('co', P.astype(np.float32).ravel())
        m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
        m.uv_layers.new(name='uv').data.foreach_set('uv', U.astype(np.float32).ravel()); m.update(calc_edges=True); m.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        if red is not None: m.attributes.new('red', 'FLOAT', 'FACE').data.foreach_set('value', red.astype(np.float32))
        o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o

    def material(image, leaf, reach):  # one material, two switches: the plain colour, or direction and openness
        m = bpy.data.materials.new('m'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); 
        def N(k, **a):
            q = n.new('ShaderNode' + k)
            for x, y in a.items(): setattr(q, x, y)
            return q
        tex = N('TexImage', image=bpy.data.images.load(image)); red = N('Attribute', attribute_name='red'); mix = N('Mix', data_type='RGBA'); mix.inputs[7].default_value = (.42, .022, .006, 1); l.new(red.outputs['Fac'], mix.inputs[0]); l.new(tex.outputs[0], mix.inputs[6])
        geo = N('NewGeometry'); ao = N('AmbientOcclusion', samples=16); ao.inputs['Distance'].default_value = reach; rgb = N('CombineXYZ')
        for k, ax in enumerate('xy'):
            d = N('VectorMath', operation='DOT_PRODUCT', name='axis_' + ax); a = N('Math', operation='MULTIPLY_ADD'); a.inputs[1].default_value = a.inputs[2].default_value = .5; l.new(geo.outputs['Normal'], d.inputs[0]); l.new(d.outputs['Value'], a.inputs[0]); l.new(a.outputs[0], rgb.inputs[k])
        l.new(ao.outputs['AO'], rgb.inputs[2]); which = N('Mix', data_type='RGBA', name='which'); l.new(mix.outputs[2], which.inputs[6]); l.new(rgb.outputs[0], which.inputs[7]); e = N('Emission'); l.new(which.outputs[2], e.inputs[0]); out = N('OutputMaterial')
        if leaf:  # the scans have no see-through map in the glTF file: the space between leaves is black
            s = N('SeparateColor'); big = N('Math', operation='MAXIMUM'); cut = N('Math', operation='GREATER_THAN'); cut.inputs[1].default_value = .0045; l.new(tex.outputs[0], s.inputs[0]); l.new(s.outputs[0], big.inputs[0]); l.new(s.outputs[1], big.inputs[1]); l.new(big.outputs[0], cut.inputs[0])
            clear = N('BsdfTransparent'); ms = N('MixShader'); l.new(cut.outputs[0], ms.inputs[0]); l.new(clear.outputs[0], ms.inputs[1]); l.new(e.outputs[0], ms.inputs[2]); l.new(ms.outputs[0], out.inputs[0])
        else: l.new(e.outputs[0], out.inputs[0])
        return m

    def shoot(name, objs, at, back, half, size):
        z = Vector(back).normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); y = z.cross(x)
        cam.matrix_world = Matrix.Translation(Vector(at) + z * 60) @ Matrix((x, y, z)).transposed().to_4x4(); cam.data.ortho_scale = half * 2; sc.render.resolution_x = sc.render.resolution_y = size
        for o in sc.objects:
            if o.type == 'MESH': o.hide_render = o not in objs
        for data in (0, 1):
            for m in {s.material for o in objs for s in o.material_slots}:
                n = m.node_tree.nodes; n['axis_x'].inputs[1].default_value = x; n['axis_y'].inputs[1].default_value = y; n['which'].inputs[0].default_value = data
            sc.view_settings.view_transform = 'Raw' if data else 'Standard'; sc.render.filepath = f'{work}/{name}{"_n" if data else ""}.png'; bpy.ops.render.render(write_still=True)

    up = lambda P: np.c_[P[:, 0], -P[:, 2], P[:, 1]]  # game axes (y up) to Blender axes (z up)
    for name, m in json.load(open(work + '/meta.json')).items():
        Z = np.load(f'{work}/{name}.npz'); mats = {k: material(m['tex'][k], k == 'leaves', .9) for k in ('leaves', 'branches', 'trunk')}
        def part(k, sel, red=None):
            F = Z[k + '_f'][sel]; o = mesh(k, up(Z[k + '_p']) if sel is None else up(Z[k + '_p'][F.ravel()]), F.reshape(-1, 3) if sel is None else np.arange(F.size).reshape(-1, 3), Z[k + '_u'][F.ravel()], red); o.data.materials.append(mats[k]); return o
        for look, red, redt in [(name, None, None)] + ([('gulmohar', Z['red'], Z['redt'])] if name == 'rain' else []):
            for t in range(8):
                if os.path.exists(f'{work}/{look}_t{t}_n.png'): continue  # a stopped run goes on where it was
                x, y, z, R = m['tiles'][t]; s, b = Z[f'leaves_{t}'], Z[f'branches_{t}']; objs = [part('leaves', s, None if red is None or t % 4 == 0 else redt[s]),  # one spray in four stays green
                    part('branches', b)]
                d = np.array([x, y, z]) - m['mid']; shoot(f'{look}_t{t}', objs, (x, -z, y), (d[0], -d[2], d[1] * .4), R, SPRAY)
                for o in objs: bpy.data.meshes.remove(o.data)
            if os.path.exists(f'{work}/{look}_far7_n.png'): continue
            high = Z['high']; objs = [part('leaves', high, None if red is None else red[high]), part('branches', Z['bhigh']), part('trunk', np.arange(len(Z['trunk_f'])))]
            for v in range(8): shoot(f'{look}_far{v}', objs, (0, 0, m['half']), (np.sin(v * np.pi / 4), -np.cos(v * np.pi / 4), 0), m['half'], FAR)
            for o in objs: bpy.data.meshes.remove(o.data)
        # the trunk: joined where the scan is cut for its picture, then simplified with its picture places kept
        u, inv = np.unique(np.round(Z['trunk_p'], 4), axis=0, return_inverse=True); F = inv.ravel()[Z['trunk_f']]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); got = {}
        for L, want in enumerate((5200, 700)):
            o = mesh('bole', up(u), F[ok], Z['trunk_u'][Z['trunk_f'][ok].ravel()]); o.data.validate(); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = want / ok.sum(); q.use_collapse_triangulate = True
            e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); k = len(e.loop_triangles); vi, li = np.empty(k * 3, np.int32), np.empty(k * 3, np.int32); e.loop_triangles.foreach_get('vertices', vi); e.loop_triangles.foreach_get('loops', li)
            co = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', co); no = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('normal', no); uv = np.empty(len(e.loops) * 2, np.float32); e.uv_layers[0].data.foreach_get('uv', uv)
            back = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]; got[f'v{L}'] = np.hstack([back(co.reshape(-1, 3))[vi], back(no.reshape(-1, 3))[vi], uv.reshape(-1, 2)[li]]); bpy.data.objects.remove(o)
        np.savez(f'{work}/{name}_bole.npz', **got); print('BAKED', name, {k: len(v) // 3 for k, v in got.items()}, flush=True)


def scan(path):
    g = json.load(open(path)); d = os.path.dirname(path); raw = [np.fromfile(f'{d}/{b["uri"]}', np.uint8) for b in g['buffers']]; T = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return raw[v['buffer']][o:o + a['count'] * n * np.dtype(T[a['componentType']]).itemsize].view(T[a['componentType']]).reshape(-1, n)
    out = {}
    for m in g['meshes']:
        for p in m['primitives']:
            q = g['materials'][p['material']]; f = lambda t: os.path.abspath(f'{d}/{g["images"][g["textures"][t["index"]]["source"]]["uri"]}'); k = 'leaves' if 'leaves' in q['name'] else 'branches' if 'branch' in q['name'] else 'trunk'
            uv = acc(p['attributes']['TEXCOORD_0']).astype(np.float32).copy(); uv[:, 1] = 1 - uv[:, 1]; out[k] = (acc(p['attributes']['POSITION']).astype(np.float32).copy(), acc(p['indices']).reshape(-1, 3).astype(np.int64), uv, f(q['pbrMetallicRoughness']['baseColorTexture']), f(q['normalTexture']))
    return out


def prepare(src, work):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from sklearn.cluster import MiniBatchKMeans
    meta, old = {}, json.load(open('assets/trees/trees.json'))
    for name, (folder, height, _) in KINDS.items():
        rnd = np.random.default_rng(4); S = scan(f'{src}/{folder}/model.gltf'); s = height / max(v[0][:, 1].max() for v in S.values()); save = {}
        for k, v in S.items(): save[k + '_p'], save[k + '_f'], save[k + '_u'] = v[0] * s, v[1], v[2]
        P, F = save['leaves_p'], save['leaves_f']; n = len(P); lab = connected_components(coo_matrix((np.ones(len(F) * 2, np.int8), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (n, n)), False)[1][F[:, 0]]  # whole leaves
        count = np.bincount(lab); mid3 = np.stack([np.bincount(lab, P[F].mean(1)[:, i]) for i in range(3)], 1) / np.maximum(count, 1)[:, None]; at = mid3[lab]
        mid = np.array(old[name]['mid']); w = at[rnd.choice(len(at), 90000)]; w = w[w[:, 1] > CLEAR]; made = []
        for k in (720, 330, 64):
            km = MiniBatchKMeans(k, random_state=1, n_init=2, batch_size=8192).fit(w); made.append(np.c_[km.cluster_centers_, [np.percentile(np.linalg.norm(w[km.labels_ == i] - q, axis=1), 85) if (km.labels_ == i).any() else .3 for i, q in enumerate(km.cluster_centers_)]])
        tiles = []; bc = save['branches_p'][save['branches_f']].mean(1); jit, thin = rnd.random(len(count))[lab], rnd.random(len(count))[lab]  # thin: the fern-like leaves of the rain tree would fill their picture completely
        for c, grow in ((made[0], 1.5), (made[1], 1.45)):  # sprays 0-3 are small, 4-7 large. Cut from full places near the outside of the crown, with a ragged edge of whole leaves
            R = float(np.median(c[:, 3])) * grow; near = np.array([(np.linalg.norm(w - q[:3], axis=1) < R * .8).sum() for q in c]); out = np.linalg.norm((c[:, :3] - mid) * [1, .6, 1], axis=1); edge = out > np.percentile(out, 65); good = np.argsort(-near * edge)[:max(8, len(c) // 14)]
            for i in good[[0, len(good) // 3, 2 * len(good) // 3, -1]]:
                q = c[i, :3]; t = len(tiles); d = np.linalg.norm(at - q, axis=1); save[f'leaves_{t}'] = np.flatnonzero((d < R * (.45 + .53 * jit)) & (thin < (.42 if name == 'rain' else 1))); save[f'branches_{t}'] = np.flatnonzero(np.linalg.norm(bc - q, axis=1) < R * .8); tiles.append([*map(float, q), R * 1.14])
        save['high'] = np.flatnonzero(at[:, 1] > CLEAR); save['bhigh'] = np.flatnonzero(bc[:, 1] > CLEAR)
        if name == 'rain':  # gulmohar: the same crown in flower, in patches, mostly on top
            g = lambda q, e: np.modf(np.abs(np.sin(np.floor(q / e) @ [12.9898, 78.233, 37.719]) * 43758.5453))[0]; save['red'] = (g(at, 1.1) * .55 + jit * .45 < .2 + .42 * np.clip((at[:, 1] - mid[1] + 2) / 4, 0, 1)).astype(np.float32); save['redt'] = (g(at, .4) * .6 + jit * .4 < .5).astype(np.float32)
        half = float(max(np.abs(P[:, [0, 2]]).max(), height / 2) * 1.02); np.savez(f'{work}/{name}.npz', **save); meta[name] = {'mid': mid.tolist(), 'half': half, 'tiles': tiles, 'c': [c.round(3).tolist() for c in made], 'tex': {k: v[3] for k, v in S.items()}, 'nor': S['trunk'][4]}
        print(name, 'spray sizes', round(tiles[0][3], 2), round(tiles[4][3], 2), 'leaves', len(count), 'triangles in sprays', [len(save[f'leaves_{t}']) for t in range(8)], flush=True)
    json.dump(meta, open(work + '/meta.json', 'w'))


def pack(work):
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    meta = json.load(open(work + '/meta.json')); T = 'assets/trees/'; rows = ['neem', 'rain', 'peepal', 'gulmohar']
    def image(n, data):
        a = np.asarray(Image.open(f'{work}/{n}{"_n" if data else ""}.png').convert('RGBA')).astype(np.float32); al = a[..., 3] / 255; c, w = a[..., :3] * (al > .5)[..., None], (al > .5).astype(np.float32)
        for q in (1.5, 3, 6, 12, 24, 48):  # the clear area gets the colour of nearby leaves, so edges do not turn dark
            bw = gaussian_filter(w, q); use = (w < .05) & (bw > .004)
            if use.any(): bc = np.dstack([gaussian_filter(c[..., i], q) for i in range(3)]); c[use] = (bc / np.maximum(bw, 1e-4)[..., None])[use]; w[use] = 1
        c[w < .05] = (128, 128, 200) if data else a[al > .5][:, :3].mean(0); return np.dstack([c, a[..., 3]]).clip(0, 255).astype(np.uint8)
    for file, part, size in (('leaves', 't', SPRAY), ('far', 'far', FAR)):
        if os.path.exists(f'{T}{file}_n.webp') and os.path.getmtime(f'{T}{file}_n.webp') > max(os.path.getmtime(f'{work}/{r}_{part}7_n.png') for r in rows): continue  # nothing new
        for data in (0, 1):
            im = Image.fromarray(np.vstack([np.hstack([image(f'{r}_{part}{i}', data) for i in range(8)]) for r in rows]))
            if data: im = im.convert('RGB')
            if data and file == 'far': im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
            im.save(f'{T}{file}{"_n" if data else ""}.webp', quality=80 if data else 84, method=6, exact=True)
    for n, m in meta.items():
        Image.open(m['tex']['trunk']).convert('RGB').save(f'{T}{n}_bark.webp', quality=84, method=6); Image.open(m['nor']).convert('RGB').save(f'{T}{n}_bark_n.webp', quality=84, method=6)
    J, blob = json.load(open(T + 'trees.json')), open(T + 'trees.mesh', 'rb').read(); out, size, new = [], 0, {'repaired': True}
    def put(a):
        nonlocal size
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); at = [size, int(a.size)]; out.append(b); size += len(b); return at
    for n in KINDS:
        o, m = J[n], meta[n]; e = new[n] = {k: o[k] for k in ('h', 'mid', 'rad')}; e['half'] = m['half']; e['tileR'] = [m['tiles'][0][3], m['tiles'][4][3]]; B = np.load(f'{work}/{n}_bole.npz')
        for L in range(3): e[f'leaf{L}'] = put(np.array(m['c'][L], np.float32))
        for L in range(2):
            v, i, k = o[f'wood{L}']; V = np.frombuffer(blob, np.float32, v[1], v[0]).reshape(-1, 8); I = np.frombuffer(blob, np.uint16, i[1], i[0]).reshape(-1, 3).astype(np.int64)
            if not o.get('bole0'):  # first time: take the old trunk out of the branch model. It is the joined piece that touches the ground
                from scipy.sparse import coo_matrix
                from scipy.sparse.csgraph import connected_components
                _, same = np.unique(V[:, :3].round(3), axis=0, return_inverse=True); W = same.ravel()[I]; lab = connected_components(coo_matrix((np.ones(len(W) * 2, np.int8), (np.r_[W[:, 0], W[:, 1]], np.r_[W[:, 1], W[:, 2]]))), False)[1]; I = I[lab[W[:, 0]] != lab[W.ravel()[V[I.ravel(), 1].argmin()]]]
            used, I = np.unique(I, return_inverse=True); e[f'wood{L}'] = [put(V[used].astype(np.float32)), put(I.astype(np.uint16).ravel()), len(used)]
            b, I = np.unique(B[f'v{L}'].round(4), axis=0, return_inverse=True); e[f'bole{L}'] = [put(b.astype(np.float32)), put(I.astype(np.uint16).ravel()), len(b)]
    open(T + 'trees.mesh', 'wb').write(b''.join(out)); json.dump(new, open(T + 'trees.json', 'w'), separators=(',', ':')); print({f: os.path.getsize(T + f) // 1024 for f in os.listdir(T)}, 'KB')


if __name__ == '__main__':
    if '--' in sys.argv: blender(sys.argv[sys.argv.index('--') + 1])
    else:
        src, prog = sys.argv[1:3]; work = os.path.abspath(sys.argv[3]); os.makedirs(work, exist_ok=True); step = sys.argv[4] if len(sys.argv) > 4 else 'prepare,blender,pack'
        if 'prepare' in step: prepare(src, work)
        if 'blender' in step: subprocess.run([prog, '-b', '--factory-startup', '--python-exit-code', '1', '-P', os.path.abspath(__file__), '--', work], check=True)
        if 'pack' in step: pack(work)
