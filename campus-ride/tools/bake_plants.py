"""Takes the pictures for assets/textures/plants.webp from scanned plants (Poly Haven, CC0).
   blender -b --factory-startup -P tools/bake_plants.py -- <folder with the scans> <work folder>      then      python tools/bake_plants.py <work folder>
8 x 2 pictures. Top line: lawn grass, short to tall, each 0.5 m wide. Bottom line: five wild plants (1.3, 1.3, 0.5, 0.6 and 0.9 m wide), tall grass, then twigs and weeds from above."""
import json, math, os, random, sys
SIZE = 512
# name, pieces (folder: name parts), how many, spread in metres, picture width in metres, seen from above
TILES = [('0', {'grass_bermuda_01': ['small', 'medium', 'flattened']}, 120, .46, .5, 0), ('1', {'grass_bermuda_01': ['medium', 'small', 'single']}, 130, .46, .5, 0), ('2', {'grass_medium_01': ['small', 'tiny'], 'grass_bermuda_01': ['medium']}, 26, .42, .5, 0), ('3', {'grass_medium_01': ['mid', 'small']}, 8, .36, .5, 0),
  ('4', {'grass_bermuda_01': ['seedling', 'medium']}, 60, .44, .5, 0), ('5', {'grass_medium_01': ['mid', 'tall']}, 8, .36, .5, 0), ('6', {'grass_medium_02': ['_a', '_b', '_c'], 'grass_medium_01': ['small']}, 9, .34, .5, 0), ('7', {'grass_medium_02': ['_c', '_d'], 'grass_medium_01': ['tall']}, 6, .28, .5, 0),
  ('8', {'shrub_02': ['_a', '_d']}, 2, .3, 1.7, 0), ('9', {'shrub_02': ['_c', '_b']}, 2, .3, 1.7, 0), ('10', {'shrub_03': ['shrub']}, 6, .34, .5, 0), ('11', {'shrub_04': ['shrub']}, 4, .3, .9, 0), ('12', {'weed_plant_02': ['weed']}, 9, .55, .8, 0), ('13', {'grass_medium_02': ['_d', '_e']}, 4, .2, .7, 0),
  ('14', {'dry_branches_medium_01': ['dry']}, 2, .2, 1.1, 1), ('15', {'weed_plant_02': ['weed'], 'grass_bermuda_01': ['flattened', 'dead']}, 9, .5, .8, 1)]


def shoot(src, work):
    import bpy
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; kinds = {}
    for f in {f for t in TILES for f in t[1]}:
        bpy.ops.import_scene.gltf(filepath=f'{src}/{f}/model.gltf'); kinds[f] = [o for o in bpy.context.selected_objects if o.type == 'MESH']
        for o in kinds[f]:  # stand each piece on its own origin
            o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); v = [q.co for q in o.data.vertices]; low = sorted(v, key=lambda q: q.z)[:max(3, len(v) // 20)]; c = sum(low, Vector()) / len(low); o.data.transform(Matrix.Translation((-c.x, -c.y, -min(q.z for q in v)))); o.hide_render = True
            for s in o.material_slots:  # plain colour, darker where little light gets in. The space round a leaf is black in these scans
                m = s.material
                if m.get('done'): continue
                m['done'] = 1; n, l = m.node_tree.nodes, m.node_tree.links; pic = [q.image for q in n if q.type == 'TEX_IMAGE' and '_diff' in q.image.name][0]; n.clear(); N = lambda k: n.new('ShaderNode' + k)
                t, sep, big, cut, ao, mul, e, clear, mix, out = N('TexImage'), N('SeparateColor'), N('Math'), N('Math'), N('AmbientOcclusion'), N('Mix'), N('Emission'), N('BsdfTransparent'), N('MixShader'), N('OutputMaterial')
                t.image = pic; big.operation = 'MAXIMUM'; cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = .004; ao.inputs['Distance'].default_value = .12; mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = .75
                for a, b in ((t.outputs[0], sep.inputs[0]), (sep.outputs[0], big.inputs[0]), (sep.outputs[1], big.inputs[1]), (big.outputs[0], cut.inputs[0]), (t.outputs[0], mul.inputs[6]), (ao.outputs['AO'], mul.inputs[7]), (mul.outputs[2], e.inputs[0]), (cut.outputs[0], mix.inputs[0]), (clear.outputs[0], mix.inputs[1]), (e.outputs[0], mix.inputs[2]), (mix.outputs[0], out.inputs[0])): l.new(a, b)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 48; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.resolution_x = sc.render.resolution_y = SIZE
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = True
            sc.cycles.device = 'GPU'; break
        except TypeError: pass
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam; R = random.Random(5)
    for name, want, count, spread, wide, above in TILES:
        pool = [o for f, parts in want.items() for o in kinds[f] if any(q in o.name for q in parts)]; made = []
        for i in range(count):
            o = bpy.data.objects.new('i', pool[i % len(pool)].data); sc.collection.objects.link(o); x = (i + .5 + R.uniform(-.5, .5)) / count - .5 if not above else R.uniform(-.5, .5); s = R.uniform(.75, 1.15)
            o.matrix_world = Matrix.Translation((x * spread, R.uniform(-.5, .5) * (spread if above else .12), 0)) @ Matrix.Rotation(R.uniform(0, 6.28), 4, 'Z') @ Matrix.Scale(s, 4); made.append(o)
        cam.data.ortho_scale = wide
        if above: cam.matrix_world = Matrix.Translation((0, 0, 5))
        else: cam.matrix_world = Matrix.Translation((0, -5, wide * .5 - .02 * wide)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        sc.render.filepath = f'{work}/plant{name}.png'; bpy.ops.render.render(write_still=True); print('TILE', name, [o.name for o in pool][:3], len(pool), flush=True)
        for o in made: bpy.data.objects.remove(o)


def pack(work):
    import numpy as np
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    out = []
    for i in range(16):
        a = np.asarray(Image.open(f'{work}/plant{i}.png')).astype(np.float32); al = a[..., 3] / 255; c, w = a[..., :3] * (al > .5)[..., None], (al > .5).astype(np.float32); print(i, 'filled', round(float((al > .5).mean()), 2))
        for q in (1.5, 3, 6, 12, 24, 48, 96):  # the clear area gets the colour of nearby leaves, so edges do not turn dark
            bw = gaussian_filter(w, q); use = (w < .05) & (bw > .004)
            if use.any(): bc = np.dstack([gaussian_filter(c[..., k], q) for k in range(3)]); c[use] = (bc / np.maximum(bw, 1e-4)[..., None])[use]; w[use] = 1
        out.append(np.dstack([c, a[..., 3]]).clip(0, 255).astype(np.uint8))
    Image.fromarray(np.vstack([np.hstack(out[:8]), np.hstack(out[8:])])).save('assets/textures/plants.webp', quality=84, method=4, exact=True); print(os.path.getsize('assets/textures/plants.webp') // 1024, 'KB')


if __name__ == '__main__':
    if '--' in sys.argv: shoot(*sys.argv[sys.argv.index('--') + 1:][:2])
    else: pack(sys.argv[1])
