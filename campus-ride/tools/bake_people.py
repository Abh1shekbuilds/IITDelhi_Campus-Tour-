"""Makes the people: bodies from MPFB (MakeHuman, CC0), movements from the Universal Animation Library (Quaternius, CC0).
   blender -b --python-exit-code 1 -P tools/bake_people.py -- <model-sources folder> <work folder> <body names or 'moves'>      then      python tools/bake_people.py <work folder>
Writes assets/people/: people.json, people.mesh, <name>.webp (colour, cut-out) and <name>_n.webp (folds). The bodies stand in an A pose; the game moves them with the bone turns in people.mesh."""
import json, math, os, sys
TEX, LODS = 1024, (6500, 1800, 420)
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [b + s for s in ('_l', '_r') for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thumb_01', 'thumb_02', 'thumb_03', 'index_01', 'index_02', 'index_03', 'middle_01', 'middle_02', 'middle_03', 'ring_01', 'ring_02', 'ring_03', 'pinky_01', 'pinky_02', 'pinky_03', 'thigh', 'calf', 'foot', 'ball')]
# g gender, a age, m muscle, w weight, h height, skin, tone (times the skin picture), clothes, hair, brows, extra
M, F = 'male_', 'female_'
BODIES = {
  'm1': dict(g=1, a=.47, m=.5, w=.42, h=.5, skin='young_asian_male', tone=(.62, .5, .42), wear=[M + 'casualsuit06', 'shoes05'], hair='short02', brow='001'),
  'm2': dict(g=1, a=.52, m=.48, w=.6, h=.45, skin='jartur69_middleage_slavic_male_with_genitals_and_beard', tone=(.66, .53, .45), wear=[M + 'casualsuit03', 'shoes01'], hair='short04', brow='002'),
  'm3': dict(g=1, a=.5, m=.55, w=.5, h=.58, skin='toigo_light_skin_male_bronze', tone=(.6, .57, .54), wear=['namuhekam_male_polo_shirt', 'toigo_wool_pants', 'shoes04'], hair='short01', brow='003'),
  'm4': dict(g=1, a=.62, m=.55, w=.62, h=.52, skin='middleage_asian_male', tone=(.56, .44, .36), wear=[M + 'casualsuit01', 'shoes03'], hair='short04', brow='002'),
  'w1': dict(g=0, a=.47, m=.45, w=.45, h=.5, skin='cutoff3d_indian_female_skin', tone=(.84, .71, .62), wear=[F + 'casualsuit01', 'shoes05'], hair='ponytail01', brow='008'),
  'w2': dict(g=0, a=.5, m=.42, w=.52, h=.45, skin='callharvey3d_midtoned_female', tone=(.84, .74, .66), wear=['joepal_crude_t-shirt_female', 'kurta', 'toigo_wool_pants', 'shoes06'], hair='braid01', brow='009'),
  'w3': dict(g=0, a=.46, m=.45, w=.4, h=.55, skin='toigo_light_skin_female_bronze', tone=(.74, .64, .57), wear=['joepal_crude_t-shirt_female', 'kurta', 'cortu_cargo_pants', 'shoes04'], hair='long01', brow='008'),
}


def body(src, work, name):
    import bmesh, bpy, importlib
    import numpy as np
    from mathutils import Vector, kdtree
    from mathutils.bvhtree import BVHTree
    X = f'{src}/people/x'; B = BODIES[name]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    key = [k for k in sys.modules if k.endswith('mpfb.services.humanservice')]; root = key[0].rsplit('.', 2)[0]; H = importlib.import_module(root + '.services.humanservice').HumanService; T = importlib.import_module(root + '.services.targetservice').TargetService
    mac = T.get_default_macro_info_dict(); mac.update(gender=B['g'], age=B['a'], muscle=B['m'], weight=B['w'], height=B['h'], proportions=.62, race={'asian': .25, 'caucasian': .55, 'african': .2})
    base = H.create_human(macro_detail_dict=mac); rig = H.add_builtin_rig(base, 'game_engine')
    files = [(f'{X}/eyes/low-poly/low-poly.mhclo', 'Eyes'), (f"{X}/eyebrows/eyebrow{B['brow']}/eyebrow{B['brow']}.mhclo", 'Eyebrows'), (f"{X}/hair/{B['hair']}/{B['hair']}.mhclo", 'Hair')] + [(f'{X}/clothes/{w}/{w}.mhclo', 'Clothes') for w in B['wear'] if w != 'kurta']
    made = [(H.add_mhclo_asset(f, base, asset_type=t, subdiv_levels=0), f, t) for f, t in files]

    def mat_file(d): return [f'{d}/{q}' for q in sorted(os.listdir(d)) if q.endswith('.mhmat')][0]
    def pics(f): d = os.path.dirname(f); return {p[0]: os.path.join(d, p[1].strip()) for p in (l.split(None, 1) for l in open(f, encoding='utf8', errors='replace') if 'Texture ' in l and not l.startswith('shaderParam'))}
    def shade(title, kind, files_, tone=(1, 1, 1), flat=None):  # kind: 'as is', 'plain' = grey with an average of 0.6 (the game gives the colour), 'folds' = only folds, prints are left out
        m = bpy.data.materials.new(title); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); N = lambda k: n.new('ShaderNode' + k); uv = N('UVMap'); uv.uv_map = 'own'; rgb = N('RGB'); rgb.outputs[0].default_value = (*(flat or (1, 1, 1)), 1); col, alpha = rgb.outputs[0], None
        def pic(k, data=False): t = N('TexImage'); t.image = bpy.data.images.load(files_[k], check_existing=True); t.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; l.new(uv.outputs[0], t.inputs[0]); return t
        def mul(a, c): q = N('Mix'); q.data_type = 'RGBA'; q.blend_type = 'MULTIPLY'; q.inputs[0].default_value = 1; l.new(a, q.inputs[6]); (l.new(c, q.inputs[7]) if hasattr(c, 'links') else setattr(q.inputs[7], 'default_value', (*c, 1))); return q.outputs[2]
        d = files_.get('diffuseTexture')
        if d and os.path.exists(d):
            t = pic('diffuseTexture'); alpha = t.outputs[1]
            if kind != 'folds': col = t.outputs[0]
            if kind == 'plain':
                px = np.array(t.image.pixels[:], np.float32).reshape(-1, 4); px = px[px[:, 3] > .5][:, :3]; lin = np.where(px > .04045, ((px + .055) / 1.055) ** 2.4, px / 12.92); g = N('RGBToBW'); l.new(t.outputs[0], g.inputs[0]); k = min(9, .6 / max(.02, float((lin @ [.2126, .7152, .0722]).mean()))); q = N('Math'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = k; l.new(g.outputs[0], q.inputs[0]); c = N('CombineColor'); [l.new(q.outputs[0], c.inputs[i]) for i in range(3)]; col = c.outputs[0]
        if kind == 'folds': col = mul(col, (.62, .62, .62))
        if 'aomapTexture' in files_ and os.path.exists(files_['aomapTexture']): col = mul(col, pic('aomapTexture').outputs[0])
        col = mul(col, tone); ao = N('AmbientOcclusion'); ao.inputs['Distance'].default_value = .09; r = N('MapRange'); r.inputs[3].default_value = .45; l.new(ao.outputs['AO'], r.inputs[0]); q = N('CombineColor'); [l.new(r.outputs[0], q.inputs[i]) for i in range(3)]; col = mul(col, q.outputs[0])
        e, bs, out = N('Emission'), N('BsdfPrincipled'), N('OutputMaterial'); l.new(col, e.inputs[0]); nm = files_.get('normalmapTexture')
        if nm and os.path.exists(nm): k = N('NormalMap'); k.uv_map = 'own'; l.new(pic('normalmapTexture', True).outputs[0], k.inputs[1]); l.new(k.outputs[0], bs.inputs['Normal'])
        v = N('Value'); v.outputs[0].default_value = 1; m['col'], m['a'] = e.name, 0; e2 = N('Emission'); l.new(alpha or v.outputs[0], e2.inputs[0]); m['alpha'] = e2.name; m['bs'] = bs.name; m['out'] = out.name; l.new(e.outputs[0], out.inputs[0]); return m

    T.bake_targets(base); whole = [(v.co.copy(), [(base.vertex_groups[g.group].name, g.weight) for g in v.groups if base.vertex_groups[g.group].name in BONES]) for v in base.data.vertices]; dg = bpy.context.evaluated_depsgraph_get(); parts = []
    def take(o, title):  # what can be seen of an object, with its bone weights, in world space
        dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world); q = bpy.data.objects.new(title, me); bpy.context.scene.collection.objects.link(q); q.vertex_groups.clear() if not me.vertices else None
        if not q.vertex_groups: [q.vertex_groups.new(name=g.name) for g in o.vertex_groups]
        me.uv_layers[0].name = 'own'; me.materials.clear(); [me.uv_layers.remove(u) for u in list(me.uv_layers)[1:]]; return q
    def paint(q, part): me = q.data; a = me.attributes.new('part', 'FLOAT', 'FACE'); a.data.foreach_set('value', [float(part(f)) for f in me.polygons])
    hip = next(b for b in rig.data.bones if b.name == 'thigh_l').head_local.z
    ankle = next(b for b in rig.data.bones if b.name == 'foot_l').head_local.z; neck = next(b for b in rig.data.bones if b.name == 'neck_01').head_local.z
    def pieces(me):  # which faces hang together
        p = list(range(len(me.vertices)))
        def r(i):
            while p[i] != i: p[i] = p[p[i]]; i = p[i]
            return i
        for e in me.edges: p[r(e.vertices[0])] = r(e.vertices[1])
        z = {}; [z.setdefault(r(v.index), []).append(v.co.z) for v in me.vertices]; return lambda f: (min(z[r(f.vertices[0])]), sum(z[r(f.vertices[0])]) / len(z[r(f.vertices[0])]))
    skin = take(base, 'skin'); S = f"{X}/skins/{B['skin']}"; skin.data.materials.append(shade('skin', 'as is', pics(mat_file(S)), B['tone'])); paint(skin, lambda f: 3); parts.append(skin)
    for o, f, t in made:
        d = os.path.dirname(f); n = os.path.basename(d); q = take(o, n); me = q.data
        if t == 'Eyes': me.materials.append(shade(n, 'as is', {'diffuseTexture': f'{X}/eyes/materials/brown_eye.png'}, (.8, .72, .66))); paint(q, lambda f: 0)
        elif t in ('Hair', 'Eyebrows'): me.materials.append(shade(n, 'plain', pics(mat_file(d)))); paint(q, lambda f: 4)
        elif 'shoes' in n:
            b = bmesh.new(); b.from_mesh(me); bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z > ankle + .012], context='FACES'); b.to_mesh(me); b.free(); me.materials.append(shade(n, 'as is', pics(mat_file(d)), (.8, .78, .74))); paint(q, lambda f: 0)
        else:
            z = pieces(me); one = len({z(f) for f in me.polygons}) == 1; up = (lambda f: 2 if f.center.z < hip + .1 else 1) if 'suit' in n and one else (lambda f: 2 if z(f)[1] < hip + .03 else 0 if z(f)[0] > neck - .16 else 1) if 'suit' in n else (lambda f: 2 if 'pants' in n else 1)
            me.materials.append(shade(n, 'folds' if n in (F + 'casualsuit01', M + 'casualsuit06', 'joepal_crude_t-shirt_female') else 'plain', pics(mat_file(d)))); me.materials.append(shade(n + '2', 'plain', pics(mat_file(d)))); paint(q, up)
            for p in me.polygons: p.material_index = 1 if up(p) == 2 else 0
        parts.append(q)
    clad = [q.data for q in parts[1:] if any(a.value in (1, 2) for a in q.data.attributes['part'].data)]; V, P = [], []
    for c in clad: k = len(V); V += [v.co for v in c.vertices]; P += [[k + i for i in p.vertices] for p in c.polygons]
    tree = BVHTree.FromPolygons(V, P)  # skin just under cloth goes 6 mm deeper, so it never shows through
    for v in skin.data.vertices:
        if v.co.z < neck + .03 and tree.ray_cast(v.co - v.normal * .006, v.normal, .03)[0]: v.co -= v.normal * .006
    hair = next(q for q, (_, _, t) in zip(parts[1:], made) if t == 'Hair'); tree = BVHTree.FromPolygons([v.co for v in hair.data.vertices], [p.vertices for p in hair.data.polygons]); b = bmesh.new(); b.from_mesh(skin.data); b.normal_update()  # the scalp under the hair would show through when the model gets simpler
    under = {v for v in b.verts if v.co.z > neck + .06 and tree.ray_cast(v.co - v.normal * .004, v.normal, .05)[0]}; deep = {v for v in under if all(e.other_vert(v) in under for e in v.link_edges)}; bmesh.ops.delete(b, geom=[f for f in b.faces if all(v in deep for v in f.verts)], context='FACES'); b.to_mesh(skin.data); b.free()
    for v in hair.data.vertices: v.co += v.normal * .003
    near = kdtree.KDTree(len(whole)); [near.insert(c, i) for i, (c, _) in enumerate(whole)]; near.balance()
    def weigh(q, rule=None):
        q.vertex_groups.clear(); G = {b: q.vertex_groups.new(name=b) for b in BONES}
        for v in q.data.vertices:
            w = rule(v.co) if rule else {}
            if not rule: [w.__setitem__(b, w.get(b, 0) + k) for _, i, _ in near.find_n(v.co, 3) for b, k in whole[i][1]]
            for b, k in w.items(): G[b].add([v.index], k, 'REPLACE') if k > 0 else None
    def solid(title, V, Fc, uv, part, flat, rule=None):
        me = bpy.data.meshes.new(title); me.from_pydata(V, [], Fc); u = me.uv_layers.new(name='own'); [setattr(u.data[i], 'uv', uv[l.vertex_index]) for i, l in enumerate(me.loops)]; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); q = bpy.data.objects.new(title, me); bpy.context.scene.collection.objects.link(q); me.materials.append(shade(title, 'as is', {}, flat=flat)); paint(q, lambda f: part); weigh(q, rule); parts.append(q); return q
    if 'kurta' in B['wear']:  # the lower half of a kurta: from the hips to above the knee, open at the sides
        sh = next(q for q in parts if 't-shirt' in q.name); me = sh.data; hem = min(v.co.z for v in me.vertices); tree = BVHTree.FromPolygons([v.co for v in me.vertices] , [p.vertices for p in me.polygons]); body_ = BVHTree.FromPolygons([c for c, _ in whole], [list(p.vertices) for p in base.data.polygons if max(p.vertices) < 13380]); V, U, Fc = [], [], []; n, rows, c0 = 40, 9, sum((v.co for v in me.vertices if v.co.z < hem + .03), Vector()) / max(1, sum(v.co.z < hem + .03 for v in me.vertices)); knee = next(b for b in rig.data.bones if b.name == 'calf_l').head_local.z; top, low = hem + .035, knee + .05; R0 = []; legs = next(q for q in parts if 'pants' in q.name); b = bmesh.new(); b.from_mesh(legs.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z > low + .025], context='FACES'); b.to_mesh(legs.data); b.free(); b = bmesh.new(); b.from_mesh(me); bmesh.ops.delete(b, geom=[f for f in b.faces if max(v.co.z for v in f.verts) < top - .004], context='FACES'); b.to_mesh(me); b.free(); skin_ = bmesh.new(); skin_.from_mesh(skin.data); bmesh.ops.delete(skin_, geom=[f for f in skin_.faces if low - .1 < f.calc_center_median().z < top + .05 and abs(f.calc_center_median().x) < .24], context='FACES'); skin_.to_mesh(skin.data); skin_.free()
        for j in range(n + 1):
            t = j / n * math.tau; d = Vector((math.sin(t), -math.cos(t), 0)); best = .1
            col = []
            for i in range(rows):  # never narrower than the row above
                for tr in (tree, body_):
                    h = tr.ray_cast(Vector((c0.x, c0.y, top + (low - top) * i / (rows - 1))) + d * .3, -d, .3)
                    if h[0] is not None and i < 6: best = max(best, .3 - h[3])
                col.append(best + (.003 if i == 0 else .016))
            R0.append(col)
        for _ in range(0): R0 = [max(R0[j], (R0[j - 1 if j else n - 1] + R0[j] + R0[j + 1 if j < n else 1]) / 3) for j in range(n + 1)]
        for i in range(rows):
            k = i / (rows - 1)
            for j in range(n + 1): t = j / n * math.tau; r = sum(R0[(j + e) % n][i] for e in (-2, -1, 0, 1, 2)) / 5 * (1 + .17 * k) + .006 * k * math.sin(t * 9); V.append((c0.x + math.sin(t) * r, c0.y - math.cos(t) * r, top + (low - top) * k)); U.append((j / n, 1 - k))
        for i in range(rows - 1):
            for j in range(n):
                if i > 4 and j in (n // 4, n * 3 // 4): continue  # side slits
                a = i * (n + 1) + j; Fc.append((a, a + n + 1, a + n + 2, a + 1))
        def hang(c): k = min(1, max(0, (top - c.z) / .3)); s = min(1, max(0, c.x / .09 * .5 + .5)); f = k; return {'pelvis': 1 - f, 'thigh_l': f * s, 'thigh_r': f * (1 - s)}
        solid('kurta', V, Fc, U, 1, (.62, .62, .62), hang)
    # backpack: a soft body, a pocket and two straps that follow the shoulders
    top_ = [q for q in parts if q.name not in ('skin',) and any(a.value == 1 for a in q.data.attributes['part'].data)]; V, P = [], []
    for q in top_ + [skin]: k = len(V); V += [v.co for v in q.data.vertices]; P += [[k + i for i in p.vertices] for p in q.data.polygons]
    cloth = BVHTree.FromPolygons(V, P); bone = {b.name: b.head_local for b in rig.data.bones}; sz = bone['upperarm_l'].z; hits = [cloth.ray_cast(Vector((x, .6, z)), Vector((0, -1, 0)))[0] for x in (-.05, .05) for z in (sz - .05, sz - .15, sz - .25)]; back = max(h.y for h in hits if h)
    def blob(x, y, z, a, b, c, n=12, m=9):
        V, U, Fc = [], [], []; p = lambda t, e: math.copysign(abs(t) ** e, t)
        for i in range(m):
            for j in range(n + 1): u, v = j / n * math.tau, (i / (m - 1) - .5) * math.pi; V.append((x + a * p(math.cos(v), .35) * p(math.cos(u), .4), y + b * p(math.cos(v), .35) * p(math.sin(u), .4), z + c * p(math.sin(v), .45))); U.append((j / n, i / (m - 1)))
        for i in range(m - 1):
            for j in range(n): q = i * (n + 1) + j; Fc.append((q, q + 1, q + n + 2, q + n + 1))
        return V, Fc, U
    bs = 1 if B['g'] else .88; stiff = lambda c: {'spine_03': .75, 'spine_02': .25}; solid('bag', *blob(0, back + .075 * bs, sz - .17 * bs, .145 * bs, .075 * bs, .22 * bs), 5, (.6, .6, .6), stiff); solid('pocket', *blob(0, back + .155 * bs, sz - .25 * bs, .115 * bs, .035 * bs, .11 * bs), 5, (.5, .5, .5), stiff)
    for s in (1, -1):
        V, U, Fc = [], [], []; x0 = s * abs(bone['upperarm_l'].x) * (.6 if B['g'] else .74); n = 16; c = Vector((x0, bone['spine_03'].y, sz - .14))
        for i in range(n + 1):
            t = math.radians(62 + (-35 - 62) * i / n + 90) if 0 else math.radians(50 - 215 * 0 + (i / n) * 158); d = Vector((0, math.cos(t), math.sin(t)))
            for e in (-.019, .019):
                o = Vector((x0 + e + s * .02 * max(0, i / n - .7) * 3, c.y, c.z)); h = cloth.ray_cast(o + d * .5, -d, .5); r = (.5 - h[3] if h[0] is not None else .12) + .012; V.append(o + d * r); U.append((.5 + e * 4, i / n))
        for i in range(n): Fc.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) if s < 0 else (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
        solid('strap', V, Fc, U, 5, (.45, .45, .45))
    hand, mid = bone['hand_r'], bone['middle_01_r']; d = (mid - hand).normalized(); side = d.cross(Vector((0, 1, 0))).normalized(); w = d.cross(side).normalized(); c = mid + d * .015 + side * (-.03 if side.x < 0 else .03) * (1 if 1 else 0); V = [c + d * a * .072 + w * b * .036 + side * e * .004 for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)]
    solid('phone', V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], [(i % 2, i // 2 % 2) for i in range(8)], 6, (.02, .02, .025), lambda c: {'hand_r': 1})
    for q in (skin, *[q for q in parts if q.name not in ('kurta', 'bag', 'pocket', 'strap', 'phone') and not q.name.startswith(('strap',))]):
        have = {g.index: g.name for g in q.vertex_groups}; bad = [v.index for v in q.data.vertices if sum(g.weight for g in v.groups if have.get(g.group) in BONES) < .05]
        if bad: print('WEIGHTS copied from the body', name, q.name, len(bad), len(q.data.vertices)); weigh(q) if len(bad) > len(q.data.vertices) * .5 else None
    # one picture for the whole person: face and hands get more room than cloth
    for q in bpy.context.selected_objects: q.select_set(False)
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = skin; bpy.ops.object.join(); o = skin; me = o.data; at = me.uv_layers.new(name='atlas'); u = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['own'].data.foreach_get('uv', u); at.data.foreach_set('uv', u); me.uv_layers.active = at; at.active_render = False
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    at = me.uv_layers['atlas']; part = np.zeros(len(me.polygons), np.float32); me.attributes['part'].data.foreach_get('value', part); size = {0: 1, 1: 1, 2: .8, 3: 1.9, 4: .8, 5: .6, 6: .3}
    for p in me.polygons:
        k = size[round(float(part[p.index]))]
        for i in p.loop_indices: at.data[i].uv *= k
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False, margin=.004, merge_overlap=False); bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.render.bake.margin = 6; pr = bpy.context.preferences.addons['cycles'].preferences
    try: pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d_, 'use', True) for d_ in pr.devices]; sc.cycles.device = 'GPU'
    except TypeError: pass
    for q in bpy.data.objects: q.hide_render = q != o
    loose = {i for p in me.polygons if part[p.index] > 4.5 for i in p.vertices}
    for i in loose: me.vertices[i].co.x += 9  # a bag or phone that is not carried must leave no shade on the shirt
    for what in ('col', 'alpha', 'bs'):
        im = bpy.data.images.new(what, TEX, TEX, alpha=False); im.colorspace_settings.name = 'sRGB' if what == 'col' else 'Non-Color'
        for m in me.materials: n, l = m.node_tree.nodes, m.node_tree.links; t = n.get('bake') or n.new('ShaderNodeTexImage'); t.name = 'bake'; t.image = im; n.active = t; l.new(n[m[what]].outputs[0], n[m['out']].inputs[0])
        me.uv_layers.active = me.uv_layers['atlas']; bpy.ops.object.bake(type='NORMAL' if what == 'bs' else 'EMIT'); im.filepath_raw = f"{work}/{name}_{what}.png"; im.file_format = 'PNG'; im.save()
    for i in loose: me.vertices[i].co.x -= 9
    me.uv_layers.remove(me.uv_layers['own']); out = {'bones': np.array([bone[b] for b in BONES], np.float32)}
    for li, want in enumerate(LODS):
        q = o.copy(); q.data = o.data.copy(); sc.collection.objects.link(q); bpy.context.view_layer.objects.active = q; q.data.validate(); q.data.calc_loop_triangles(); have = len(q.data.loop_triangles)
        b = bmesh.new(); b.from_mesh(q.data); lay = b.faces.layers.float['part']; bmesh.ops.delete(b, geom=[f for f in b.faces if f[lay] == 6], context='FACES'); b.to_mesh(q.data); b.free(); keep = o.data.copy(); b = bmesh.new(); b.from_mesh(keep); lay = b.faces.layers.float['part']; bmesh.ops.delete(b, geom=[f for f in b.faces if f[lay] != 6], context='FACES'); b.to_mesh(keep); b.free()  # the phone is a box of 12 triangles already
        md = q.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, want / have); md.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); m2 = bpy.data.meshes.new_from_object(q.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); names = [g.name for g in o.vertex_groups]; rows = {}; idx = []
        for m2 in [m2] + [keep] * (li < 2):
          m2.calc_loop_triangles(); pt = m2.attributes['part'].data; uvs = m2.uv_layers['atlas'].data; cn = m2.corner_normals
          for tr in m2.loop_triangles:
              pa = pt[tr.polygon_index].value
              for lo in tr.loops:
                  v = m2.vertices[m2.loops[lo].vertex_index]; n = cn[lo].vector; uv = uvs[lo].uv; g = sorted(((w.weight, BONES.index(names[w.group])) for w in v.groups if names[w.group] in BONES), reverse=True)[:3]; s = sum(w for w, _ in g) or 1; g = [(w / s, b) for w, b in g] or [(1, 0)]; g += [(0, 0)] * (3 - len(g))
                  row = (*(round(c, 4) for c in v.co), *(round(c, 2) for c in n), round(uv.x, 4), round(uv.y, 4), *(b for _, b in g), *(round(w, 2) for w, _ in g), round(pa)); idx.append(rows.setdefault(row, len(rows)))
        out[f'v{li}'] = np.array(list(rows), np.float32); out[f'i{li}'] = np.array(idx, np.uint16); print('LOD', name, li, have, '->', len(idx) // 3, 'triangles', len(rows), 'points', flush=True)
    np.savez(f'{work}/{name}.npz', **out); print('BODY', name, 'height', round(max(c.z for c, _ in whole[:13380]), 2), flush=True)


# name: movement, frames kept, seconds, what else. 'phone' lifts the right arm
MOVES = {'walk': ('Walk_Loop', 32, ''), 'walkPhone': ('Walk_Loop', 32, 'phone'), 'idle': ('Idle_Loop', 30, ''), 'talk': ('Idle_Talking_Loop', 35, ''), 'phone': ('Idle_Loop', 30, 'phone'), 'sit': ('Sitting_Idle_Loop', 20, ''), 'sitTalk': ('Sitting_Talking_Loop', 35, '')}


def moves(src, work):
    import bpy
    import numpy as np
    from mathutils import Matrix, Quaternion, Vector
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    d = np.load(f'{work}/m1.npz')['bones']; rest = {b: Vector(d[i]) for i, b in enumerate(BONES)}; bpy.ops.import_scene.gltf(filepath=[f'{r}/{f}' for r, _, fs in os.walk(f'{src}/animation/x') for f in fs if f == 'UAL1_Standard.glb'][0]); rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); sc = bpy.context.scene; A = {b: b if b != 'head' else 'Head' for b in BONES}; W = rig.matrix_world
    kid = lambda b: {'clavicle': 'upperarm', 'upperarm': 'lowerarm', 'lowerarm': 'hand', 'hand': 'middle_01', 'thigh': 'calf', 'calf': 'foot'}.get(b[:-2], b[:-3] + str(int(b[-3]) + 1) if b[-3].isdigit() and b[-3] in '12' else None); rot = lambda m: m.to_quaternion(); R0 = {b: rot(W @ rig.data.bones[A[b]].matrix_local) for b in BONES}; H0 = {b: W @ rig.data.bones[A[b]].head_local for b in BONES}; turn = {}
    for b in BONES:  # from our A pose to the T pose of the movement file
        k = kid(b) + b[-2:] if b[-2:] in ('_l', '_r') and kid(b) else None; turn[b] = (rest[k] - rest[b]).rotation_difference(H0[k] - H0[b]) if k and not b.startswith('clavicle') else Quaternion()
        if b[-4:-2] == '03' and b[:-5] in ('thumb', 'index', 'middle', 'ring', 'pinky'): turn[b] = turn[b[:-4] + '02' + b[-2:]]
    for s in ('_l', '_r'): turn['foot' + s] = turn['ball' + s] = Quaternion()
    out, clips, at = [], {}, 0; hip = H0['pelvis'].z
    for name, (act, n, extra) in MOVES.items():
        a = bpy.data.actions[act]; rig.animation_data.action = a; rig.animation_data.action_slot = a.slots[0]; f0, f1 = a.frame_range; feet = []
        for i in range(n + 1):  # the last row repeats the first, so the game can blend between rows
            f = f0 + (f1 - f0) * (i % n) / n; sc.frame_set(int(f), subframe=f % 1); q = {b: (rot(W @ rig.pose.bones[A[b]].matrix) @ R0[b].inverted()) @ turn[b] for b in BONES}; p = (W @ rig.pose.bones['pelvis'].matrix).translation - H0['pelvis']; feet.append([(W @ rig.pose.bones['ball' + s].matrix).translation[:] for s in ('_l', '_r')])
            if 'Idle' in act and 'Sitting' not in act:  # the movement file stands like a fighter: bring the feet closer
                for s, k in (('_l', 1), ('_r', -1)):
                    for b in ('thigh', 'calf'): q[b + s] = Quaternion((0, 1, 0), k * .1) @ q[b + s]
            if extra == 'phone':
                body_ = q['spine_03'] @ Quaternion()
                def aim(b, to, roll=0): k = kid(b) + '_r'; v = (rest[k] - rest[b]).normalized(); t = Vector(to).normalized(); q[b] = body_ @ (Quaternion(t, roll) @ v.rotation_difference(t))
                aim('upperarm_r', (-.28, -.42, -.86)); aim('lowerarm_r', (.3, -.72, .62), .5); aim('hand_r', (.22, -.55, .8), .6)
                for g in ('thumb', 'index', 'middle', 'ring', 'pinky'):
                    for j, k in enumerate(('01', '02', '03')): ax = q['hand_r'] @ (rest['pinky_01_r'] - rest['index_01_r']).normalized(); q[f'{g}_{k}_r'] = Quaternion(ax, (-.25 if g == 'thumb' else -.45) * (j + 1)) @ q['hand_r']
                q['neck_01'] = Quaternion((1, 0, 0), .18) @ q['neck_01']; q['head'] = Quaternion((1, 0, 0), .42) @ q['head']
            row = [v for b in BONES for v in (q[b].x, q[b].y, q[b].z, q[b].w)] + [v / hip for v in p] + [0]; out.append(row)
        F_ = np.array(feet); low = [min(range(n), key=lambda i: F_[i, s, 1]) for s in (0, 1)]; step = float(F_[:, 0, 1].max() - F_[:, 0, 1].min()) / hip; clips[name] = {'at': at, 'n': n, 's': round((f1 - f0) / sc.render.fps, 3), 'step': round(step, 3)}; at += n + 1
    # riders: hips, hands and feet are fixed to the vehicle, in game metres (x left, y up, z forward). Elbows and knees are worked out
    G = lambda x, y, z: Vector((x, -z, y)); par = {'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}
    for name, n, seat, lean, hands, feet_ in (('scoot', 1, (0, .92, -.4), .14, (.29, 1.05, .2), lambda s, a: (s * .12, .43, .06)), ('auto', 1, (0, .78, .17), .3, (.22, .93, .52), lambda s, a: (s * .17, .36, .52)), ('pedal', 24, (0, .99, -.25), .5, (.25, 1.06, .13), lambda s, a: (s * .13, .3 + s * .16 * math.cos(a) + .11, -.06 + s * .16 * math.sin(a) - .09))):
        for i in range(n + 1):
            q, p = {}, {'pelvis': G(*seat)}; a = i % n / n * math.tau
            for b, k in (('pelvis', .35), ('spine_01', .7), ('spine_02', .9), ('spine_03', 1), ('neck_01', .5), ('head', .1)): q[b] = Quaternion((1, 0, 0), lean * k)
            for b, u in par.items(): p[b] = p[u] + q[u] @ (rest[b] - rest[u])
            def two(b1, b2, b3, to, hint):
                d, l1, l2 = to - p[b1], (rest[b2] - rest[b1]).length, (rest[b3] - rest[b2]).length; L = min(d.length, (l1 + l2) * .995); d.normalize(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - x * x)); side = (hint - d * hint.dot(d)).normalized(); mid = p[b1] + d * x + side * h; q[b1] = (rest[b2] - rest[b1]).rotation_difference(mid - p[b1]); q[b2] = (rest[b3] - rest[b2]).rotation_difference(p[b1] + d * L - mid); p[b2], p[b3] = mid, p[b1] + d * L
            for s, e in (('_l', 1), ('_r', -1)):
                c = 'clavicle' + s; q[c] = q['spine_03']; p[c] = p['spine_03'] + q['spine_03'] @ (rest[c] - rest['spine_03']); u = 'upperarm' + s; p[u] = p[c] + q[c] @ (rest[u] - rest[c]); two(u, 'lowerarm' + s, 'hand' + s, G(hands[0] * e, *hands[1:]), G(e * .8, -.7, -.3)); q['hand' + s] = (rest['middle_01' + s] - rest['hand' + s]).rotation_difference(G(e * -.05, -.1, 1)); ax = (q['hand' + s] @ (rest['pinky_01' + s] - rest['index_01' + s])).normalized()
                for g in ('thumb', 'index', 'middle', 'ring', 'pinky'):
                    for j, k in enumerate(('01', '02', '03')): q[f'{g}_{k}{s}'] = Quaternion(ax, e * (.2 if g == 'thumb' else .62) * (j + 1)) @ q['hand' + s]
                t = 'thigh' + s; p[t] = p['pelvis'] + q['pelvis'] @ (rest[t] - rest['pelvis']); two(t, 'calf' + s, 'foot' + s, G(*feet_(e, a)), G(e * .12, .8, .6)); q['foot' + s] = q['ball' + s] = Quaternion((1, 0, 0), .15 if name == 'pedal' else 0)
            out.append([v for b in BONES for v in (q[b].x, q[b].y, q[b].z, q[b].w)] + list(G(*seat)) + [0])
        clips[name] = {'at': at, 'n': n, 's': 1, 'step': 0, 'seat': 1}; at += n + 1; h = p['head'] + q['head'] @ Vector((0, -.01, .1)); print('HEAD', name, [round(v, 3) for v in (h.x, h.z, -h.y)])
    np.save(f'{work}/moves.npy', np.array(out, np.float32)); json.dump({'clips': clips, 'rows': at}, open(f'{work}/moves.json', 'w')); print('MOVES', clips, 'hip', round(hip, 3), 'fps', sc.render.fps)


def pack(work):
    import numpy as np
    from PIL import Image
    d, out, raw = 'assets/people', {'bones': BONES, 'bodies': {}}, bytearray(); os.makedirs(d, exist_ok=True); turn3 = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)  # Blender has z up, the game has y up
    def add(a): at = len(raw); raw.extend(a.tobytes()); raw.extend(b'\0' * (-len(raw) % 4)); return at
    for n in BODIES:
        z = np.load(f'{work}/{n}.npz'); e = {'rest': np.round(turn3(z['bones']), 4).ravel().tolist(), 'lod': []}
        for li in range(len(LODS)):
            v, i = z[f'v{li}'], z[f'i{li}']; e['lod'].append({'v': len(v), 'i': len(i), 'p': add(np.round(turn3(v[:, :3]) * 1e4).astype('<i2')), 'n': add(np.round(turn3(v[:, 3:6]) * 127).astype('i1')), 'uv': add(np.round(v[:, 6:8].clip(0, 1) * 65535).astype('<u2')), 'b': add(v[:, 8:11].astype('u1')), 'w': add(np.round(v[:, 11:14] * 255).astype('u1')), 'k': add(v[:, 14].astype('u1')), 'f': add(i.astype('<u2'))})
        out['bodies'][n] = e; col = Image.open(f'{work}/{n}_col.png').convert('RGB'); col.putalpha(Image.open(f'{work}/{n}_alpha.png').convert('L')); col.save(f'{d}/{n}.webp', quality=82, method=6, exact=True); Image.open(f'{work}/{n}_bs.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{d}/{n}_n.webp', quality=82, method=6)
    m, j = np.load(f'{work}/moves.npy'), json.load(open(f'{work}/moves.json')); q = m[:, :len(BONES) * 4].reshape(len(m), -1, 4); q = np.concatenate([turn3(q[..., :3]), q[..., 3:]], -1); q /= np.linalg.norm(q, axis=-1, keepdims=True); out.update(j, turns=add(np.round(q * 32767).astype('<i2')), hips=add(np.round(turn3(m[:, -4:-1]) * 1e4).astype('<i2')))
    json.dump(out, open(f'{d}/people.json', 'w'), separators=(',', ':')); open(f'{d}/people.mesh', 'wb').write(raw); print({f: os.path.getsize(f'{d}/{f}') // 1024 for f in os.listdir(d)}, 'KB')


if __name__ == '__main__':
    if '--' in sys.argv:
        src, work, *names = sys.argv[sys.argv.index('--') + 1:]
        for n in names: moves(src, work) if n == 'moves' else body(src, work, n)
    else: pack(sys.argv[1])
