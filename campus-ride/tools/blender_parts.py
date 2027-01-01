"""Builds the small 3D parts of the game in Blender and writes assets/parts.mesh + assets/parts.json.

Run:  blender -b --factory-startup -P tools/blender_parts.py
Everything is modelled here from simple shapes, so nothing is downloaded. Sizes are estimates in metres, in the axes of the game: x right, y up, z forward.
White surfaces take the colour of each copy. Soft corner shadows are baked into the colours.
Data of a part: int16 position (mm) and 1 for painted surfaces, int8 normal, uint8 colour (square root of linear light), optional uint8 person code, then uint16 triangles.
"""
import bpy, bmesh, json, math, os, random, struct
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
W, K, GLASS, STEEL, TYRE = '#ffffff', '#17181a', '#10161b', '#a9adb0', '#141517'
cur = []
SEG = 2  # rounding steps on box edges; 1 for parts that are used thousands of times


def lin(c): return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in (int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)))
def put(verts, faces, col, bevel=0, smooth=None, code=(0, 0), cut=()):
    """Adds one solid. col = a colour, or a function (face middle, face normal) -> colour."""
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in verts], [], faces); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob)
    for c in cut: m = ob.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = c
    if bevel: m = ob.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = SEG; m.limit_method = 'ANGLE'; m.angle_limit = 0.6; m.harden_normals = False
    if smooth and smooth[0]: m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = smooth[0]
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); f = bpy.data.meshes.new_from_object(e); ang = smooth[1] if smooth else 0.7
    for p in f.polygons: p.use_smooth = True
    f.set_sharp_from_angle(angle=ang); cur.append((f, col, code)); bpy.data.objects.remove(ob); return f
def box(x, y, z, a, b, c, col, bevel=0.012, rx=0, **k):
    """Box round the middle point. rx turns it about the x axis."""
    v = []
    for i in (-1, 1):
        for j in (-1, 1):
            for l in (-1, 1): q, r = j * b / 2, l * c / 2; v.append((x + i * a / 2, y + q * math.cos(rx) - r * math.sin(rx), z + q * math.sin(rx) + r * math.cos(rx)))
    put(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], col, min(bevel, min(a, b, c) * 0.45), **k)
def loft(rings, col, cap=True, **k):
    n = len(rings[0]); f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    if cap: f += [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return put([v for r in rings for v in r], f, col, **k)
def tube(pts, rad, col, n=8, **k):
    """Round bar through points. rad = one radius, or one for each point, or (a, b) pairs for an oval."""
    P = [Vector(p) for p in pts]; R = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))).normalized(); w = d.cross(u); r = rad[i] if isinstance(rad, (list, tuple)) else rad; a, b = r if isinstance(r, tuple) else (r, r)
        R.append([p + u * math.cos(t) * a + w * math.sin(t) * b for t in (j / n * math.tau for j in range(n))])
    return loft(R, col, **k)
def ball(x, y, z, a, b, c, col, n=10, m=7, **k): loft([[(x + a * math.sin(q) * math.cos(t), y + b * math.cos(q), z + c * math.sin(q) * math.sin(t)) for t in (j / n * math.tau for j in range(n))] for q in ((i + 0.35) / (m - 0.3) * math.pi for i in range(m))], col, smooth=(0, 3), **k)
def wheel(x, z, r, w, hub=STEEL, n=20):
    s = 1 if x >= 0 else -1; f = lambda q, o: [(x + o * s, r + math.cos(t) * q, z + math.sin(t) * q) for t in (j / n * math.tau for j in range(n))]
    spin = (round((z + 3) * 40), r)  # the game turns points with this code round the axle
    loft([f(r * .6, -w / 2), f(r * .95, -w / 2), f(r, -w * .3), f(r, w * .3), f(r * .95, w / 2), f(r * .66, w / 2)], TYRE, smooth=(0, 0.9), code=spin); loft([f(r * .66, w * .2), f(r * .64, w * .46), f(r * .2, w * .36), f(r * .16, w * .52)], lambda c, v: '#3a3d40' if 0.3 < math.hypot(c.y - r, c.z - z) / r < .55 and int(math.atan2(c.y - r, c.z - z) / math.tau * 10 + 10) % 2 else hub, smooth=(0, 0.5), code=spin)
def ring(x, y, z, R, r, col, n=20, m=6, **k): v = [(x, y + math.cos(a) * (R + r * math.cos(b)), z + math.sin(a) * (R + r * math.cos(b))) if 0 else (x + r * math.sin(b), y + math.cos(a) * (R + r * math.cos(b)), z + math.sin(a) * (R + r * math.cos(b))) for a in (i / n * math.tau for i in range(n)) for b in (j / m * math.tau for j in range(m))]; put(v, [(i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j) for i in range(n) for j in range(m)], col, smooth=(0, 3), **k)
HEAD = (0, 1.649, -0.275)  # middle of the scooter rider's head, printed by bake_people.py
def scooter(rider=False):
    for z in (-.6, .62): wheel(0, z, .23, .1)
    loft([[(x * w, y0 + (y1 - y0) * q, z) for x, q in ((-.7, 0), (-1, .35), (-.85, .8), (-.4, 1), (.4, 1), (.85, .8), (1, .35), (.7, 0))] for z, w, y0, y1 in ((-.98, .06, .56, .68), (-.85, .15, .42, .76), (-.5, .19, .36, .77), (-.2, .17, .34, .75), (-.1, .12, .36, .7))], W, smooth=(1, 3))
    loft([[(x * w, y, z + (1 - abs(x)) * .05) for x in (-1, -.5, 0, .5, 1)] + [(x * w * .9, y, z - .03) for x in (1, 0, -1)] for y, w, z in ((.3, .15, .36), (.55, .2, .44), (.85, .17, .42), (.98, .1, .39))], W, smooth=(1, 3)); box(0, .3, .12, .32, .06, .5, '#2a2c2e', .02); box(0, .8, -.48, .25, .09, .66, '#1b1b1c', .04)
    loft([[(x * .062, .23 + r * math.sin(q), .62 + r * math.cos(q)) for x, r in ((-1, .238), (-1, .255), (-.5, .275), (.5, .275), (1, .255), (1, .238))] for q in (.2, .55, .95, 1.35, 1.75, 2.15, 2.55, 2.9)], W, smooth=(1, 3)); ball(0, 1.0, .44, .15, .1, .12, W); ball(0, 1.0, .53, .075, .065, .05, '#f1f3f0'); box(0, .68, -.99, .16, .08, .05, '#8d1a15', .02); tube([(.16, .3, -.25), (.19, .34, -.6), (.2, .4, -.9)], [.03, .05, .05], STEEL); tube([(0, .3, .62), (0, .95, .42)], .025, STEEL)
    for s in (-1, 1): tube([(s * .06, 1.03, .42), (s * .22, 1.05, .38), (s * .34, 1.03, .3)], .016, K, 6); tube([(s * .2, 1.05, .4), (s * .3, 1.2, .42)], .006, STEEL, 5); ball(s * .31, 1.23, .42, .06, .04, .015, K); ball(s * .13, .93, .47, .035, .025, .03, '#e09a30')
    if rider: x, y, z = HEAD; ball(x, y, z, .12, .136, .143, '#26282b', 16, 12); ball(x, y - .012, z + .052, .1, .05, .102, '#0c0f12', 14, 8)  # the helmet. The rider is one of the people of bake_people.py
    else: tube([(-.08, .25, -.15), (-.26, .02, -.1)], .011, STEEL, 5)

def bicycle(rider=False):
    for z in (-.52, .52): ring(0, .34, z, .32, .017, TYRE, 24, 5); ring(0, .34, z, .3, .008, STEEL, 24, 4); tube([(-.04, .34, z), (.04, .34, z)], .02, STEEL, 6); [tube([(0, .34 + math.cos(a) * .3, z + math.sin(a) * .3), (0, .34 - math.cos(a) * .3, z - math.sin(a) * .3)], .0022, STEEL, 3, code=(round((z + 3) * 40), .34)) for a in (i / 6 * math.pi for i in range(6))]
    for a, b in (((0, .34, -.52), (0, .3, -.06)), ((0, .3, -.06), (0, .86, -.2)), ((0, .78, -.18), (0, .82, .36)), ((0, .3, -.06), (0, .72, .39)), ((0, .34, -.52), (0, .78, -.18)), ((0, .34, .52), (0, .96, .33))): tube([a, b], .016, W, 7)
    tube([(-.27, 1.0, .18), (-.2, 1.02, .3), (0, 1.0, .33), (.2, 1.02, .3), (.27, 1.0, .18)], .012, K, 6); box(0, .9, -.22, .14, .05, .25, K, .02); ring(.03, .3, -.06, .085, .008, STEEL, 14, 4); box(0, .7, -.52, .14, .015, .34, STEEL, .004)
    for s in (-1, 1): tube([(s * .05, .3, -.05), (s * .07, .3 + s * .16, -.05)], .01, STEEL, 5, code=(118, .3)); box(s * .12, .3 + s * .16, -.05, .09, .02, .07, K, .005, code=(118, .3)); tube([(s * .04, .34, .52), (s * .03, .7, .4)], .008, W, 5)

def dog():
    F = '#a9855a'; oval = lambda rows: loft([[(a * math.cos(t), y + b * math.sin(t), z) for t in (j / 10 * math.tau for j in range(10))] for z, y, a, b in rows], F, smooth=(1, 3))
    oval([(-.36, .47, .05, .06), (-.3, .46, .09, .1), (-.1, .45, .085, .095), (.12, .44, .1, .125), (.28, .48, .085, .11), (.38, .55, .06, .07)]); oval([(.3, .52, .055, .07), (.4, .62, .055, .065), (.45, .67, .065, .07), (.53, .66, .058, .058), (.58, .635, .035, .035), (.68, .62, .028, .026)]); ball(0, .63, .69, .016, .014, .012, K, 6, 4); tube([(0, .5, -.34), (0, .6, -.46), (0, .74, -.47), (0, .8, -.4)], [.03, .024, .018, .01], F, 6)
    for s in (-1, 1):
        loft([[(s * .035, .71, .44), (s * .065, .7, .44), (s * .05, .7, .475)], [(s * .06, .79, .43), (s * .066, .79, .43), (s * .062, .79, .44)]], F); ball(s * .034, .68, .55, .009, .01, .008, K, 6, 4); tube([(s * .06, .42, .2), (s * .065, .24, .19), (s * .065, .03, .2)], [.045, .025, .02], F, 7, code=(s, .42)); tube([(s * .065, .44, -.26), (s * .07, .25, -.32), (s * .07, .14, -.36), (s * .07, .03, -.33)], [.06, .034, .021, .02], F, 7, code=(-s, .42)); box(s * .065, .02, .225, .045, .035, .07, F, .012, code=(s, .42)); box(s * .07, .02, -.305, .045, .035, .07, F, .012, code=(-s, .42))

def stall():  # tea stall: counter, stove, kettle, jars, cloth roof and stools
    box(0, .5, 0, 2.2, .9, .8, '#3f6f8a', .02); box(0, .97, 0, 2.35, .06, .95, '#b9bcbe', .012); [box(-.74 + i * .74, .5, .41, .64, .72, .02, '#4b8099', .01) for i in range(3)]
    for s in (-1, 1): [tube([(s * 1.12, 0, z), (s * 1.12, 2.35 + z * .2, z)], .022, STEEL, 6) for z in (-.42, .42)]; wheel(s * .8, -.3, .2, .06)
    loft([[(x, 2.3 + .18 * math.cos(t) * 1.3 + (.04 if int(i) % 2 else 0), math.sin(t) * .95 + .2) for t in (q / 8 * 2.4 - 1.2 for q in range(9))] + [(x, 2.28, 1.02), (x, 2.28, -.62)] for i, x in enumerate(-1.3 + j * .26 for j in range(11))], lambda c, n: '#c0392b' if int((c.x + 1.3) / .26) % 2 else '#f0e6d2', smooth=(0, .9))
    ball(.55, 1.17, 0, .15, .12, .15, '#c9cccd'); tube([(.68, 1.15, 0), (.8, 1.24, 0)], [.03, .015], '#c9cccd'); tube([(.45, 1.25, 0), (.55, 1.38, 0), (.65, 1.25, 0)], .01, K, 5); box(.55, 1.03, 0, .42, .07, .4, '#2b2d30', .02)
    for i in range(5): x = -.95 + i * .2; tube([(x, 1.0, .22), (x, 1.17, .22)], .065, ['#c98a3a', '#d8c08a', '#8a4a2a', '#caa45a', '#b0562f'][i], 10); tube([(x, 1.17, .22), (x, 1.2, .22)], .055, '#b3261e', 10)
    for i in range(8): tube([(-.1 + i % 4 * .09, 1.0, .1 + i // 4 * .1), (-.1 + i % 4 * .09, 1.08, .1 + i // 4 * .1)], [.022, .028], '#d6cfc0', 7)
    for x, z in ((-.9, 1.5), (0, 1.7), (.9, 1.45)): tube([(x, .4, z), (x, .44, z)], .17, '#b3261e', 12); [tube([(x + math.cos(a) * .1, .4, z + math.sin(a) * .1), (x + math.cos(a) * .16, 0, z + math.sin(a) * .16)], .012, '#8f1f18', 5) for a in (0, 2.1, 4.2)]
    text('CHAI', 0, 2.06, 1.16, .2, '#8c1f17'); box(0, 2.13, 1.13, 1.3, .3, .03, '#f6e7c0', .008)

def text(t, x, y, z, size, col):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = .006; c.align_x = 'CENTER'; c.resolution_u = 2; ob = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for v in me.vertices: v.co = (v.co.x + x, v.co.y + y, v.co.z + z)
    cur.append((me, col, (0, 0))); bpy.data.objects.remove(ob)

def ac():  # outdoor unit, back at z = 0
    G = '#dcdcd6'; box(0, .3, .22, .84, .56, .3, G, .02); ring_z(-.13, .3, .375, .2, .012, '#8d9191', 4); disc_z(-.13, .3, .372, .19, '#2b2e30'); [ring_z(-.13, .3, .378, r, .004, '#9da1a1', 3) for r in (.1,)]; [box(-.13, .3, .379, .4, .008, .006, '#9da1a1', .001), box(-.13, .3, .379, .008, .4, .006, '#9da1a1', .001)]; [box(.28, .14 + i * .08, .373, .2, .03, .008, '#b6b7b1', 0) for i in range(5)]
    for s in (-1, 1): box(s * .3, -.0, .2, .04, .04, .4, '#4b4f52', .004); tube([(s * .3, -.02, .36), (s * .3, -.24, .01)], .014, '#4b4f52', 5)
    tube([(.38, .1, .2), (.47, .05, .12), (.47, -.45, .03)], .018, '#ded9cc', 6)
def ring_z(x, y, z, R, r, col, m=5): n = 20; put([(x + math.cos(a) * (R + r * math.cos(b)), y + math.sin(a) * (R + r * math.cos(b)), z + r * math.sin(b)) for a in (i / n * math.tau for i in range(n)) for b in (j / m * math.tau for j in range(m))], [(i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j) for i in range(n) for j in range(m)], col, smooth=(0, 3))
def disc_z(x, y, z, R, col): loft([[(x + math.cos(t) * R, y + math.sin(t) * R, q) for t in (i / 20 * math.tau for i in range(20))] for q in (z - .02, z)], col)

def tank():  # ribbed plastic water tank on a brick stand
    box(0, .22, 0, 1.35, .44, 1.35, '#a5785d', .02); rows = [(.44, .62)] + [(.5 + i * .085, .66 if i % 2 else .63) for i in range(12)] + [(1.52, .6), (1.66, .42), (1.72, .24)]; loft([[(math.cos(t) * r, y, math.sin(t) * r) for t in (i / 18 * math.tau for i in range(18))] for y, r in rows], '#1c1d1f', smooth=(0, .8)); tube([(0, 1.7, 0), (0, 1.8, 0)], .22, '#2b2c2e', 14); tube([(.62, .6, 0), (.8, .6, 0), (.8, 0, 0)], .03, '#d8d8d2', 6)
def solar():  # two panels on a tilted frame
    for s in (-1, 1): box(s * .53, .62, 0, 1.0, .035, 1.7, lambda c, n: '#c9cdd0' if n.y < .5 else '#16233f', .006, rx=.42); [box(s * .53 + (i - 2.5) * .16, .642, 0, .006, .006, 1.64, '#6f7f9a', .001, rx=.42) for i in range(6)]; [tube([(s * .9, 0, z), (s * .9, .6 - z * .44, z)], .02, STEEL, 5) for z in (-.65, .65)]
def meter():  # meter box with its pipe down to the ground and up the wall, back at z = 0
    box(0, 1.15, .09, .46, .62, .18, '#8b9396', .015); box(0, 1.15, .184, .38, .54, .01, '#a2aaad', .004); box(0, 1.28, .19, .2, .14, .008, '#20262a', .003); box(.15, 1.05, .195, .03, .07, .012, K, .004); tube([(0, .05, .05), (0, .85, .05)], .03, '#3b3d3f', 7); tube([(0, 1.45, .05), (0, 3.2, .05)], .022, '#3b3d3f', 7); [box(0, y, .035, .12, .03, .07, '#6b675f', .004) for y in (.35, 1.75, 2.5)]
def door():  # glazed double door, 1.8 m wide, back at z = 0
    F = '#5b4634'
    for s in (-1, 1): box(s * .94, 1.2, .07, .1, 2.4, .16, F, .012); box(s * .45, 1.15, .06, .86, 2.26, .05, GLASS, .004); [box(s * .45 + o * .4, 1.15, .075, .07, 2.26, .07, F, .01) for o in (-1, 1)]; [box(s * .45, y, .075, .86, h, .07, F, .01) for y, h in ((.12, .24), (1.02, .09), (2.24, .09))]; tube([(s * .1, .92, .11), (s * .1, .92, .17), (s * .1, 1.3, .17), (s * .1, 1.3, .11)], .013, STEEL, 6)
    box(0, 2.42, .07, 1.98, .12, .18, F, .012)
def mirror():  # round traffic mirror on a pole, looks along +z
    tube([(0, 0, 0), (0, 2.75, 0)], .038, STEEL, 9); tube([(0, .0, 0), (0, .06, 0)], .1, '#7d8184', 10); box(0, 2.38, .05, .06, .06, .14, '#54585a', .01)
    n = 24; f = lambda R, z: [(math.cos(t) * R, 2.38 + math.sin(t) * R, z) for t in (i / n * math.tau for i in range(n))]; loft([f(.2, .1), f(.43, .13), f(.45, .17), f(.43, .2), f(.39, .18)], '#e8641b', smooth=(0, .9)); loft([f(.39, .17), f(.3, .215), f(.18, .24), f(.06, .25)], lambda c, v: '#dfeaf2' if c.y > 2.42 + .05 * math.sin(c.x * 20) else '#7f9468' if c.y > 2.3 else '#8d8f92', smooth=(0, 3)); box(0, 2.84, .17, .8, .04, .3, '#e8641b', .01)
def bench():
    for i in range(4): box(0, .45, -.17 + i * .115, 1.6, .035, .095, '#7a5636', .008)
    for i in range(3): box(0, .6 + i * .12, -.25 - i * .025, 1.6, .095, .03, '#84603d', .008, rx=-.2)
    for x in (-.62, .62): tube([(x, 0, .2), (x, .42, .17), (x, .43, -.2), (x, .93, -.32)], .022, '#2d3134', 6); tube([(x, .43, -.15), (x, 0, -.25)], .022, '#2d3134', 6); tube([(x, .43, .16), (x, .64, .15), (x, .66, -.22)], .016, '#2d3134', 6)
def binn():
    loft([[(math.cos(t) * r, y, math.sin(t) * r) for t in (i / 16 * math.tau for i in range(16))] for y, r in ((.14, .19), (.82, .24), (.86, .26), (.9, .24), (.98, .16), (1.0, .06))], lambda c, n: '#2f6b46' if c.y < .84 else '#1e4730', smooth=(0, .6)); tube([(0, 0, -.28), (0, 1.0, -.28)], .025, '#3b3f41', 6); box(0, .5, -.25, .1, .06, .1, '#3b3f41'); box(0, .55, .228, .2, .2, .012, '#e8e8e0', .003)
def board():
    box(0, 1.4, 0, 1.8, 1.1, .07, '#5b4634', .012); box(0, 1.4, .038, 1.64, .94, .014, '#a98a5b', .004); rnd = random.Random(4)
    for i in range(12): box(-.66 + i % 6 * .265, 1.63 - i // 6 * .45, .05, .19 + rnd.random() * .05, .28 + rnd.random() * .1, .004, ['#f3f0e4', '#e8d9a0', '#cfe0e8', '#f0c9bd', '#d5e6c8', '#f7d5dd'][rnd.randrange(6)], .001); box(-.66 + i % 6 * .265, 1.68 - i // 6 * .45, .054, .14, .04, .003, ['#2c4a7a', '#a5281f', '#2e6b3c'][i % 3], .001); [box(-.66 + i % 6 * .265, 1.6 - i // 6 * .45 - j * .03, .054, .13, .008, .003, '#55534d', 0) for j in range(4)]
    for x in (-.84, .84): tube([(x, 0, 0), (x, 2.0, 0)], .035, '#4a3a2b', 7)
    loft([[(x, 2.0, .42), (x, 2.2, 0), (x, 2.0, -.34), (x, 1.96, -.34), (x, 2.15, 0), (x, 1.96, .42)] for x in (-1.05, 1.05)], '#6b2f23')
def rail():  # 2 m of steel railing
    for y in (.45, .92): tube([(-1, y, 0), (1, y, 0)], .02, STEEL, 7)
    for x in (-1, 0, 1): tube([(x, 0, 0), (x, .92, 0)], .02, STEEL, 7)
def planter():
    loft([[(math.cos(t) * r, y, math.sin(t) * r) for t in (i / 14 * math.tau for i in range(14))] for y, r in ((0, .17), (.36, .25), (.42, .28), (.46, .28), (.45, .24), (.38, .23))], lambda c, n: '#a5512f' if n.y < .9 or c.y > .44 else '#3d2c1d', smooth=(0, .6)); rnd = random.Random(2)
    for i in range(34): a = i * 2.4; l = .25 + rnd.random() * .25; h = .45 + rnd.random() * .3; c = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-c.z, 0, c.x)) * .055; p = [Vector((0, .4, 0)) + c * .03, Vector((0, h, 0)) + c * l * .6, Vector((0, h + .04, 0)) + c * l]; put([p[0], p[1] + s, p[2], p[1] - s, p[0] - Vector((0, .004, 0)), p[1] + s - Vector((0, .006, 0)), p[2] - Vector((0, .004, 0)), p[1] - s - Vector((0, .006, 0))], [(0, 1, 2, 3), (7, 6, 5, 4)], ['#3f7a2c', '#568f35', '#2f6425'][i % 3], smooth=(0, 1))

def flowers():  # a small bed of marigolds in a brick edge
    for s in (-1, 1): box(0, .07, s * .4, 1.9, .16, .09, '#9a5238', .01); box(s * .92, .07, 0, .09, .16, .72, '#9a5238', .01)
    box(0, .05, 0, 1.76, .1, .72, '#4a3625', 0); rnd = random.Random(5)
    for i in range(46):
        x, z, h = rnd.uniform(-.8, .8), rnd.uniform(-.3, .3), rnd.uniform(.2, .34); a = rnd.random() * 3
        for q in (0, 1.57): c, s = math.cos(a + q) * .1, math.sin(a + q) * .1; put([(x - c, .1, z - s), (x + c, .1, z + s), (x + c * .7, h, z + s * .7), (x - c * .7, h, z - s * .7), (x - c, .1, z - s), (x + c, .1, z + s), (x + c * .7, h, z + s * .7), (x - c * .7, h, z - s * .7)], [(0, 1, 2, 3), (7, 6, 5, 4)], '#3c6b28')
        if i % 3: r = .045; put([(x, h + .05, z)] + [(x + math.cos(t) * r, h + .02, z + math.sin(t) * r) for t in (j / 6 * math.tau for j in range(6))] + [(x, h - .01, z)], [(0, 1 + j, 1 + (j + 1) % 6) for j in range(6)] + [(7, 1 + (j + 1) % 6, 1 + j) for j in range(6)], ['#f08a12', '#f5c021', '#d9481c'][i % 5 % 3], smooth=(0, 3))


def finish(name):
    """Joins the solids of one part, bakes soft shadows from nearby faces, and packs the numbers."""
    V, tri = [], []
    for me, col, code in cur:
        me.calc_loop_triangles(); base = len(V); V += [v.co.copy() for v in me.vertices]; tri += [tuple(base + i for i in t.vertices) for t in me.loop_triangles]
    tree = BVHTree.FromPolygons(V, tri); rnd = random.Random(1); dirs = []
    while len(dirs) < 40:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if .1 < d.length < 1: dirs.append(d.normalized())
    size = max(max(v[i] for v in V) - min(v[i] for v in V) for i in range(3)); reach = min(.6, size * .3); memo, out, seen, ix = {}, [], {}, []
    def light(p, n):
        k = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if k not in memo:
            hit = tot = 0
            for d in dirs:
                c = d.dot(n)
                if c < .05: continue
                tot += c; q = tree.ray_cast(p + n * .004, d, reach)
                if q[0] is not None: hit += c * (1 - q[3] / reach)
            memo[k] = 1 - .7 * hit / (tot or 1)
        return memo[k]
    people = any(c[0] or c[1] for _, _, c in cur)
    for me, col, code in cur:
        norms = me.corner_normals; memoC = {}
        for t in me.loop_triangles:
            f = me.polygons[t.polygon_index]; c = memoC.get(f.index)
            if c is None: h = col(f.center, f.normal) if callable(col) else col; c = memoC[f.index] = (*lin(h), int(h == W))
            T = []
            for li, vi in zip(t.loops, t.vertices):
                p, n = me.vertices[vi].co, norms[li].vector; a = light(p, n); q = (*(round(x * 1000) for x in p), *(round(x * 127) for x in n), *(round(math.sqrt(x * a) * 255) for x in c[:3]), code[0] + 1, round(code[1] * 100), c[3])
                if q not in seen: seen[q] = len(out); out.append(q)
                T.append(seen[q])
            if len(set(T)) == 3: ix.append(T)
    if len(out) > 65535: raise SystemExit(name + ' is too large')
    b = b''.join(struct.pack('<4h', *q[:3], q[11]) for q in out); b += b''.join(struct.pack('<3b', *q[3:6]) for q in out); b += b''.join(struct.pack('<3B', *q[6:9]) for q in out)
    if people: b += b''.join(struct.pack('<2B', *q[9:11]) for q in out)
    b += b'\0' * (-len(b) % 2); b += b''.join(struct.pack('<3H', *t) for t in ix); b += b'\0' * (-len(b) % 4); cur.clear(); print(f'PART {name}: {len(out)} points, {len(ix)} triangles'); return {'v': len(out), 'i': len(ix) * 3, **({'who': 1} if people else {})}, b


PARTS = {'scooter': scooter, 'scooterRider': lambda: scooter(True), 'cycle': bicycle, 'cycleRider': lambda: bicycle(True), 'dog': dog, 'stall': stall, 'ac': ac, 'tank': tank, 'solar': solar, 'meter': meter, 'door': door, 'mirror': mirror, 'bench': bench, 'bin': binn, 'board': board, 'rail': rail, 'planter': planter, 'flowers': flowers}
index, data = {}, b''
for name, make in PARTS.items(): SEG = 1 if name in ('ac', 'meter', 'door', 'solar', 'tank', 'board', 'stall') else 2; make(); info, b = finish(name); index[name] = {'at': len(data), **info}; data += b
open(os.path.join(ROOT, 'parts.mesh'), 'wb').write(data); json.dump(index, open(os.path.join(ROOT, 'parts.json'), 'w'), separators=(',', ':')); print('DONE', len(data) // 1024, 'kB')
