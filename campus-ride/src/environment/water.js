// Pools and ponds. A flow map moves the ripples, a shore map gives the foam, the view line bends into the water and reaches a tiled or muddy bottom,
// and a second camera under the surface draws a true mirror picture (High and Ultra). Places come from the map, the look is an estimate.
import * as THREE from 'three';
import { Geo, inPoly, closest } from '../geo.js';
import { uni, patch, V, F, GLSL, POOL } from '../rendering/library.js';
import { layer } from './terrain.js';

const N = 128, PAD = 2.5, Y = 0.03;
export const mir = { pic: { value: null }, on: { value: 0 }, size: { value: new THREE.Vector2(1, 1) } }; // the mirror picture; wet roads on Ultra use it too

export function buildWater(scene, W, rings, solid) {
  if (!rings.length) return null; const data = new Uint8Array(N * N * rings.length * 4), P = [], U = [], B = [], A = [], rim = new Geo(), list = [];
  rings.forEach((r, k) => {
    const xs = r.map(p => p[0]), zs = r.map(p => p[1]), x0 = Math.min(...xs) - PAD, z0 = Math.min(...zs) - PAD, w = Math.max(...xs) + PAD - x0, h = Math.max(...zs) + PAD - z0, cx = x0 + w / 2, cz = z0 + h / 2, pool = r.length < 6 && w * h < 2500;
    const edges = r.map((p, i) => { const a = r[(i || r.length) - 1]; return { ax: a[0], az: a[1], bx: p[0], bz: p[1] }; }), off = (x, z) => { let d = 1e9; for (const s of edges) d = Math.min(d, closest(x, z, s).d); return inPoly(x, z, r) ? d : -d; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // red, green = where the water drifts (round the basin, along the shore), blue = metres to the shore
      const x = x0 + (i + 0.5) / N * w, z = z0 + (j + 0.5) / N * h, d = off(x, z), gx = off(x + 0.5, z) - d, gz = off(x, z + 0.5) - d, l = Math.hypot(gx, gz) || 1, s = 0.35 + 0.65 * Math.exp(-Math.max(d, 0) / 5); data.set([128 + 127 * s * -gz / l, 128 + 127 * s * gx / l, Math.max(0, Math.min(255, 128 + d * 16)), 255], ((k * N + j) * N + i) * 4); }
    const long = edges.reduce((a, b) => Math.hypot(b.bx - b.ax, b.bz - b.az) > Math.hypot(a.bx - a.ax, a.bz - a.az) ? b : a), L = Math.hypot(long.bx - long.ax, long.bz - long.az), nx = (long.bz - long.az) / L, nz = -(long.bx - long.ax) / L; // lane lines run along the longest side
    for (const t of THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(...p)), [])) { const [a, b, c] = t.map(i => r[i]), up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; for (const p of up ? [a, b, c] : [a, c, b]) { P.push(p[0], Y, p[1]); U.push((p[0] - x0) / w, (k + (p[1] - z0) / h) / rings.length); B.push(1 / w, 1 / h / rings.length, pool ? 1.4 : 1.1, pool ? 1 : 0); A.push(nx, nz, cx * nx + cz * nz); } }
    for (const s of edges) { const l = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / l, uz = (s.bz - s.az) / l, mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2, e = off(mx + uz * 0.1, mz - ux * 0.1) > 0 ? -1 : 1; W.walls.seg({ ...s, h: 0.3 }); if (pool) rim.box(mx + uz * e * 0.25, 0, mz - ux * e * 0.25, l + 0.96, 0.24, 0.48, '#c9cfca', ux, uz); }
    list.push({ x: cx, z: cz, r: Math.hypot(w, h) / 2, pool });
  });
  const t = new THREE.DataTexture(data, N, N * rings.length); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['uv', U, 2], ['body', B, 4], ['axis', A, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.computeVertexNormals();
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.04 }), { flowT: { value: t }, mirT: mir.pic, mirOn: mir.on, mirS: mir.size, time: uni.time, gust: uni.gust, rain: uni.rain }, s => {
    V(s, '#include <common>', '#include <common>\nattribute vec4 body; attribute vec3 axis; varying vec4 vBody; varying vec3 vAxis, wP; varying vec2 vMapAt;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\nvBody = body; vAxis = axis; wP = position; vMapAt = uv;');
    F(s, '#include <common>', '#include <common>\nvarying vec4 vBody; varying vec3 vAxis, wP; varying vec2 vMapAt; uniform sampler2D flowT, mirT; uniform float mirOn, time, gust, rain; uniform vec2 mirS; vec3 wN; float foam, fres;\n' + GLSL + POOL + `
      float chop(vec2 q){ return vn(q * 1.3 + time * .31) * .5 + vn(q * 3.1 - time * .52) * .3 + vn(q * 7.3 + time * .9) * .14; }
      float swell(vec2 p, vec2 f, float a, float b, float k){ return mix(chop(p - f * a), chop(p + 3.7 - f * b), k); }`);
    F(s, '#include <map_fragment>', `vec4 fm = texture2D(flowT, vMapAt); vec2 p = wP.xz, fl = (fm.rg * 2. - 1.) * 2.2; float e = (fm.b * 255. - 128.) / 16., far = length(vViewPosition), a = fract(time * .22), b = fract(time * .22 + .5), k = abs(1. - 2. * a); // two copies of the ripples drift with the flow and fade into each other
      float h = swell(p, fl, a, b, k), hx = swell(p + vec2(.07, 0.), fl, a, b, k), hz = swell(p + vec2(0., .07), fl, a, b, k); vec2 n = (vec2(h) - vec2(hx, hz)) / .07 * mix(.09, .06, vBody.w) * gust * smoothstep(90., 12., far); if (rain > .01) n += drops(p, time) * rain * .2 * smoothstep(26., 6., far);
      wN = normalize(vec3(n.x, 1., n.y)); vec3 I = normalize(wP - cameraPosition), R = refract(I, wN, 1. / 1.33); float down = max(-R.y, .2), way = vBody.z / down; vec2 q = p + R.xz / down * vBody.z; // where the bent view line meets the bottom
      float e2 = (texture2D(flowT, vMapAt + (q - p) * vBody.xy).b * 255. - 128.) / 16., across = dot(q, vAxis.xy) - vAxis.z, near = smoothstep(45., 8., far); vec2 tl = abs(fract(q * 3.3) - .5);
      vec3 tile = vec3(.50, .74, .78) * (1. - .22 * near * smoothstep(.43, .48, max(tl.x, tl.y))) * mix(vec3(1.), vec3(.07, .13, .28), smoothstep(.17, .13, abs(fract(across / 2.5) - .5) * 2.5)); tile *= e2 < 0. ? .72 : 1.;
      float web = pow(1. - abs(vn(q * 2.1 + n * 2. + time * .35) - vn(q * 2.1 + 7.3 - time * .3)), 9.); vec3 deep = tile * (.72 + .75 * web * near) * exp(-vec3(.34, .07, .05) * way), mud = vec3(.045, .058, .03) + vec3(.16, .13, .08) * exp(-vec3(1.5, 1.2, 1.7) * way) * (.6 + .6 * vn(q * 1.9));
      foam = smoothstep(mix(.75, .3, vBody.w), 0., e + (h - .5) * .9) * smoothstep(.42, .62, mix(vn((p - fl * a) * 5.3), vn((p + 3.7 - fl * b) * 5.3), k) * .6 + vn(p * 13. + time * .4) * .4) * mix(.85, .55, vBody.w); // foam gathers at the shore and is torn open by the drift
      fres = .02 + .98 * pow(1. - max(dot(-I, wN), 0.), 5.); diffuseColor.rgb = mix(mix(mud, deep, vBody.w) * (1. - fres), vec3(.8, .83, .82), foam);`);
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.05, .8, foam);'); F(s, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);');
    F(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (mirOn > .5) { vec3 tilt = (viewMatrix * vec4(wN.x, 0., wN.z, 0.)).xyz; vec2 u = gl_FragCoord.xy / mirS; u = vec2(u.x, 1. - u.y) + vec2(tilt.x, tilt.z) * .22; reflectedLight.indirectSpecular = min(texture2D(mirT, clamp(u, .002, .998)).rgb, vec3(8.)) * fres * (1. - foam); }`);
  });
  const mesh = layer(new THREE.Mesh(g, m), -4); scene.add(mesh); const edge = new THREE.Mesh(rim.build(), solid); edge.castShadow = edge.receiveShadow = true; scene.add(edge); return { mesh, list };
}

// The mirror camera: the real one reflected in the water plane. Its picture comes out upside down, so a surface reads it at (x, 1 - y).
export class Mirror {
  constructor(W) { this.W = W; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.look = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.ball = new THREE.Sphere(); this.flat = new THREE.Plane(); this.q = new THREE.Vector4(); this.c = new THREE.Vector4(); }
  sees(cam) { if (!this.W.water || cam.position.y > 90) return false; this.look.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); return this.W.water.list.some(o => { this.ball.center.set(o.x, 0, o.z); this.ball.radius = o.r; return this.ball.distanceToPoint(cam.position) < 130 && this.look.intersectsSphere(this.ball); }); }
  draw(r, scene, cam, w, h, k, roads) { // w, h = size of the scene picture, k = share of it, roads = also needed for wet roads
    mir.on.value = 0; if (!k || cam.position.y < Y + 0.05 || !(roads || this.sees(cam))) return false; const W = Math.round(w * k), H = Math.round(h * k), C = this.cam;
    if (!this.to || this.to.width !== W || this.to.height !== H) { this.to?.dispose(); this.to = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, stencilBuffer: true }); mir.pic.value = this.to.texture; }
    const R = this.m.set(1, 0, 0, 0, 0, -1, 0, 2 * Y, 0, 0, 1, 0, 0, 0, 0, 1); C.matrixWorld.multiplyMatrices(R, cam.matrixWorld).multiply(FLIP); C.matrixWorldInverse.copy(C.matrixWorld).invert(); C.projectionMatrix.copy(cam.projectionMatrix);
    // the near plane is laid on the water, so nothing below the surface can hide the picture (Lengyel's method)
    this.flat.set(UP, -Y - 0.02).applyMatrix4(C.matrixWorldInverse); const c = this.c.set(this.flat.normal.x, this.flat.normal.y, this.flat.normal.z, this.flat.constant), e = C.projectionMatrix.elements, q = this.q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
    const hide = [this.W.water?.mesh, this.W.grass.mesh, this.W.litter.mesh, this.W.patch].filter(o => o?.visible), auto = r.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); r.shadowMap.autoUpdate = false; r.setRenderTarget(this.to); r.render(scene, C); r.shadowMap.autoUpdate = auto; hide.forEach(o => { o.visible = true; });
    mir.on.value = 1; mir.size.value.set(w, h); return true;
  }
}
const FLIP = new THREE.Matrix4().makeScale(1, -1, 1), UP = new THREE.Vector3(0, 1, 0);
