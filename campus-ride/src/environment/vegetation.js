// Trees, bushes, grass and fallen leaves. All are GPU-instanced. Trees use three detail levels that melt into each other.
import * as THREE from 'three';
import { LIB, GLSL, uni, patch, V, F } from '../rendering/library.js';
import { FIELD_GLSL } from './field.js';
import { rng } from '../geo.js';

// row = line in the leaf and far sheets. squeeze reshapes a scanned crown into another tree form.
const SPECIES = {
  neem: { src: 'neem', row: 0, far: 1, tint: [1.42, 1.3, 0.62] }, rain: { src: 'rain', row: 1, far: 1, tint: [1.35, 1.5, 0.8] }, peepal: { src: 'peepal', row: 2, far: 1, tint: [1.12, 1.22, 0.72] },
  gulmohar: { src: 'rain', row: 3, far: 1, tint: [1.35, 1.5, 0.9] }, ashoka: { src: 'neem', row: 0, far: 1, tint: [0.8, 1.02, 0.62], squeeze: [0.3, 1.32, 1.1] }, bush: { src: 'peepal', row: 2, far: 0, tint: [0.95, 1.2, 0.75], bush: 1 }, bloom: { src: 'rain', row: 3, far: 0, tint: [1.3, 1.5, 1.0], bush: 1 },
};
export const KINDS = Object.keys(SPECIES);
const spin = t => t.x * 7.3 + t.z * 3.1; // how far a tree is turned

export async function loadTrees() {
  const [j, b] = await Promise.all([fetch('assets/trees/trees.json').then(r => r.json()), fetch('assets/trees/trees.mesh').then(r => r.arrayBuffer())]); const T = {}; const r = rng(77);
  const f32 = q => new Float32Array(b, q[0], q[1]);
  const solid = ([v, i, n], keep) => { const q = f32(v), g = new THREE.BufferGeometry(), at = new THREE.InterleavedBuffer(q, 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(at, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(at, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(at, 2, 6)); const all = new Uint16Array(b, i[0], i[1]), kept = []; for (let e = 0; e < all.length; e += 3) if (!keep || [0, 1, 2].every(k => keep(q, all[e + k] * 8))) kept.push(all[e], all[e + 1], all[e + 2]); g.setIndex(kept); return g; };
  for (const k of KINDS) {
    const S = SPECIES[k], m = j[S.src], sq = S.squeeze, out = { h: m.h, S };
    const pos = c => sq ? [(c[0] - m.mid[0]) * sq[0], (c[1] - m.mid[1]) * sq[1] + m.h * 0.56, (c[2] - m.mid[2]) * sq[0]] : S.bush ? [(c[0] - m.mid[0]) * 0.2, Math.max(0.1, (c[1] - m.mid[1]) * 0.16 + 0.55), (c[2] - m.mid[2]) * 0.2] : [c[0], c[1], c[2]];
    const mid = S.bush ? [0, 0.2, 0] : sq ? [0, m.h * 0.56, 0] : m.mid, topY = S.bush ? 1.2 : m.h;
    [0, 1].forEach(L => { // leaf cards: near trees have many small sprays, farther ones fewer and larger sprays
      const P = [], N = [], U = [], C = [], I = [], src = f32(S.bush ? m.leaf2 : m['leaf' + L]), skip = S.bush ? 1 + L : sq ? 2 : 1, R = m.tileR[L];
      for (let i = 0; i < src.length; i += 4 * skip) {
        const p = pos([src[i], src[i + 1], src[i + 2]]), half = S.bush ? (L ? 0.62 : 0.45) + r() * 0.2 : Math.min(Math.max(src[i + 3] * 1.75, R * 0.85), R * 1.2) * (0.9 + r() * 0.25) * (sq ? 0.95 : 1); if (!S.bush && p[1] - half * 0.55 < 2.7) continue; // crowns are trimmed above head height, so riders see the road
        const o = new THREE.Vector3(p[0] - mid[0], (p[1] - mid[1]) * 0.8 + (S.bush ? 0.25 : 0.6), p[2] - mid[2]), dist = o.length(); o.normalize();
        const depth = Math.min(1, dist / ((S.bush ? 0.9 : sq ? 2.6 : m.rad) * 0.8)), ao = 0.6 + 0.4 * depth * (0.6 + 0.4 * Math.min(1, p[1] / topY)), cards = 2, a0 = r() * 3.14, t = (r() * 4 | 0) + (L && !S.bush ? 4 : 0);
        for (let q = 0; q < cards; q++) {
          const a = a0 + q * Math.PI / cards + (r() - 0.5) * 0.5, tilt = (r() - 0.5) * 1.3, X = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), Y = new THREE.Vector3(-Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)), b0 = P.length / 3, fl = r() < 0.5 ? 1 : 0;
          for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(p[0] + (X.x * e + Y.x * f) * half, Math.max(0.02, p[1] + (X.y * e + Y.y * f) * half), p[2] + (X.z * e + Y.z * f) * half); const n = o.clone().addScaledVector(X, e * 0.35).addScaledVector(Y, f * 0.35 + 0.15).normalize(); N.push(n.x, n.y, n.z); const u = (e + 1) / 2; U.push((t + 0.01 + 0.98 * (fl ? 1 - u : u)) / 8, 1 - (S.row + 0.99 - 0.98 * (f + 1) / 2) / 4); C.push(ao, ao, ao); }
          I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
        }
      }
      const g = new THREE.BufferGeometry(), A = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('color', C, 3); g.setIndex(I); out['leaf' + L] = g;
      if (S.bush) return;
      if (sq) { out['wood' + L] = new THREE.CylinderGeometry(0.05, 0.17, m.h * 0.9, L ? 5 : 9, L ? 1 : 5).translate(0, m.h * 0.45, 0); return; }
      out['wood' + L] = solid(m['wood' + L], (q, e) => q[e + 1] > 3 || Math.hypot(q[e], q[e + 2]) < 1.3); /* no bare twigs below the trimmed crown */ out['bole' + L] = solid(m['bole' + L]);
    });
    out.half = m.half; T[k] = out;
  }
  return T;
}

const WIND = `float wx = instanceMatrix[3].x, wz = instanceMatrix[3].z, hh = max(0., transformed.y - 1.5); float sw = sin(time * .9 + wx * .07 + wz * .05) * .6 + sin(time * 1.7 + wx * .21) * .4; transformed.xz += vec2(.8, .6) * sw * hh * hh * .0011 * gust;`;

const FLUTTER = ' { float k = time * 4.3 + transformed.x * 2.1 + transformed.z * 1.7 + wx; transformed += normal * sin(k) * .035 * gust; transformed.y += sin(k * 1.3) * .02 * gust; }';
const DOTS = 'fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))';
// Each tree melts from one detail level into the next: both are drawn for a few metres and share the pixels.
const edges = { nearE: { value: 42 }, midE: { value: 105 } };
function melt(m, L) {
  return patch(m, { ...edges, cam: uni.cam }, s => { V(s, '#include <common>', '#include <common>\nuniform vec3 cam; uniform float nearE, midE; varying vec2 vMelt;'); V(s, '#include <fog_vertex>', '#include <fog_vertex>\n { float q = distance(cam.xz, instanceMatrix[3].xz); vMelt = vec2(smoothstep(nearE - 6.01, nearE - .01, q), smoothstep(midE - 10., midE, q)); }');
    F(s, '#include <common>', '#include <common>\nvarying vec2 vMelt;'); F(s, '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n { float q = ${DOTS}; if (${L ? 'q >= vMelt.x || q < vMelt.y' : 'q < vMelt.x'}) discard; }`); });
}
// Shadow versions of the tree materials. They bend with the same wind, so a shadow always matches its tree.
function shadowMaterial(kind) { // 'leaf' | 'lite' | 'wood'
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...(kind !== 'wood' && { map: LIB.leaves, alphaTest: 0.4 }) });
  return patch(m, { time: uni.time, gust: uni.gust }, s => { V(s, '#include <common>', '#include <common>\nuniform float time, gust;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n ' + WIND + (kind === 'leaf' ? FLUTTER : '')); });
}

function leafMaterial(lite) {
  const m = new THREE.MeshStandardMaterial({ map: LIB.leaves, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.36 });
  patch(m, { time: uni.time, gust: uni.gust, sunCol: uni.sunCol, wet: uni.wet, rider: uni.rider, relief: uni.relief, leafN: { value: LIB.leavesN } }, s => {
    V(s, '#include <common>', '#include <common>\nuniform float time, gust;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n ' + WIND + (lite ? '' : FLUTTER));
    F(s, '#include <common>', '#include <common>\nuniform sampler2D leafN; uniform vec3 sunCol, rider; uniform float wet, relief;');
    F(s, '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 p = -vViewPosition, r = (viewMatrix * vec4(rider, 1.)).xyz; float t = clamp(dot(p, r) / dot(r, r), 0., .93), see = smoothstep(.5, 1.7, distance(p, r * t)); if (see < .99 && see < ${DOTS}) discard; } // leaves between the camera and the rider fade out`);
    // small pictures of thin leaves lose their see-through edge: give some back, so crowns stay full in the distance
    F(s, '#include <map_fragment>', '#include <map_fragment>\n { vec2 a = dFdx(vMapUv) * vec2(4096., 2048.), b = dFdy(vMapUv) * vec2(4096., 2048.); diffuseColor.a *= 1. + .16 * clamp(.5 * log2(max(dot(a, a), dot(b, b))), 0., 4.); }');
    // every leaf catches the light in its own way: the sheet holds the direction of each leaf and how open it lies. Off on Low (relief 0)
    F(s, '#include <normal_fragment_begin>', `float faceDirection = 1., open = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;
      if (relief > .5) { vec3 d = texture2D(leafN, vMapUv).xyz, px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), face = normalize(cross(px, py)); vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); float k = sign(ux.x * uy.y - ux.y * uy.x); vec3 X = normalize((px * uy.y - py * ux.y) * k), Y = normalize((py * ux.x - px * uy.x) * k); d.xy = d.xy * 2. - 1.;
        open = d.z; normal = normalize(normal * .8 + X * d.x + Y * d.y + face * sqrt(max(0., 1. - dot(d.xy, d.xy))) * .6); }`);
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .42, wet);'); F(s, '#include <lights_physical_fragment>', 'diffuseColor.rgb *= mix(.4, 1.12, open);\n#include <lights_physical_fragment>\n material.specularColor *= .45; material.specularF90 = .2;');
    F(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float thru = sunSeen * (pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.), 3.) * .55 + max(dot(-normal, directionalLights[0].direction), 0.) * .3); // sunlight passing through leaves
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.15, .5) * directionalLights[0].color * thru * .34 * vColor.r;
      #endif`);
  }); return m;
}
function barkMaterial(tint) { // branches
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, color: tint });
  return patch(m, { bc: { value: LIB.bark.c }, bn: { value: LIB.bark.n }, time: uni.time, gust: uni.gust }, s => {
    V(s, '#include <common>', '#include <common>\nuniform float time, gust; varying vec3 oP, oN;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n oP = position; oN = normal; ' + WIND);
    F(s, '#include <common>', '#include <common>\nuniform sampler2D bc, bn; varying vec3 oP, oN;'); F(s, '#include <map_fragment>', 'vec3 aN = abs(oN); vec2 bu = (aN.x > aN.z ? oP.zy : oP.xy) * vec2(1.1, .55); diffuseColor.rgb *= texture2D(bc, bu).rgb * vec3(1.05, .98, .9) * mix(.6, 1., smoothstep(0., .8, oP.y));');
    F(s, '#include <normal_fragment_maps>', '{ vec3 q = texture2D(bn, bu).xyz * 2. - 1.; vec3 t = normalize(dFdx(-vViewPosition)), b2 = normalize(dFdy(-vViewPosition)); normal = normalize(normal + (t * q.x + b2 * q.y) * .5); }');
  });
}
function boleMaterial(src) { // the scanned trunk with its own bark; damp and darker where it meets the soil
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, map: LIB[src + 'Bark'], normalMap: LIB[src + 'BarkN'], normalScale: new THREE.Vector2(1.2, 1.2), color: src === 'peepal' ? '#e6d9c2' : '#ffffff' });
  return patch(m, { time: uni.time, gust: uni.gust, wet: uni.wet }, s => { V(s, '#include <common>', '#include <common>\nuniform float time, gust; varying float oY;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n oY = position.y; ' + WIND); F(s, '#include <common>', '#include <common>\nvarying float oY; uniform float wet;'); F(s, '#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 1.15 * mix(.5, 1., smoothstep(-.05, .7, oY)) * mix(1., .62, wet);'); F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .6, wet);'); });
}

export class Forest {
  constructor(scene, T, trees, field) {
    this.trees = trees; this.scene = scene; this.T = T; this.near = 42; this.mid = 105; this.lod = {}; this.last = new THREE.Vector3(1e9, 0, 0); this.shown = [0, 0];
    const lm = [leafMaterial(false), leafMaterial(true)].map(melt), depth = [shadowMaterial('leaf'), shadowMaterial('lite')], woodDepth = shadowMaterial('wood'), wood = { neem: '#ffffff', rain: '#8d7a6c', peepal: '#d6d8d6' }, bark = {}, bole = {}; for (const k in wood) { bark[k] = [0, 1].map(L => melt(barkMaterial(wood[k]), L)); bole[k] = [0, 1].map(L => melt(boleMaterial(k), L)); }
    this.leafMats = lm; this.cells = new Map(); this.CS = 40;
    trees.forEach(t => { t.y = field.height(t.x, t.z) - 0.04; t.m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin(t)), new THREE.Vector3(t.s, t.s * (0.88 + (Math.abs(t.x * 3.7) % 1) * 0.26), t.s)); const v = Math.abs(t.x * 13.1 + t.z * 7.7) % 1, S = SPECIES[t.k].tint, l = 0.82 + v * 0.36, warm = (v * 7 % 1) * 0.2; t.c = new THREE.Color(S[0] * l * (1 + warm), S[1] * l, S[2] * l * (1 - warm)); const k = Math.floor(t.x / this.CS) + ',' + Math.floor(t.z / this.CS); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(t); });
    for (const k of KINDS) this.lod[k] = [0, 1].map(L => { const cap = L ? 620 : 130, src = SPECIES[k].src, mk = (g, mat, dm) => { if (!g) return null; const m = new THREE.InstancedMesh(g, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = dm; scene.add(m); return m; }; const leaf = mk(T[k]['leaf' + L], lm[L], depth[L]), wood = mk(T[k]['wood' + L], bark[src][L], woodDepth), trunk = mk(T[k]['bole' + L], bole[src][L], woodDepth); leaf.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      const q = { leaf, all: [leaf, wood, trunk].filter(Boolean), cap, n: 0, cut: [0, 0, 0] }; // cut = how many trees (nearest first) can reach each shadow map
      for (const m of q.all) { m.onBeforeShadow = (r, o, c, sc) => { m.count = Math.min(q.n, q.cut[Math.max(0, this.shade?.indexOf(sc) ?? 2)] ?? q.n); }; m.onAfterShadow = () => { m.count = q.n; }; } return q; });
    // far trees: camera-facing pictures of the full scans, taken from 8 directions. The GPU hides those that are near.
    const groups = new Map(); for (const t of trees) if (SPECIES[t.k].far) { const k = Math.floor(t.x / 260) + ',' + Math.floor(t.z / 260); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const fm = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.8, envMapIntensity: 0.7 });
    patch(fm, { ...edges, cam: uni.cam, far: { value: LIB.far }, farN: { value: LIB.farN }, relief: uni.relief }, s => { V(s, '#include <common>', '#include <common>\nattribute vec4 ip; attribute vec4 iq; attribute vec3 ic; uniform float midE; uniform vec3 cam; varying vec3 vC, vX, vY, vZ; varying vec4 vT; varying float vOn;');
      V(s, '#include <beginnormal_vertex>', 'vec2 tc = normalize(cam.xz - ip.xy); vec3 rt = vec3(tc.y, 0., -tc.x); vec3 objectNormal = normalize(rt * (uv.x - .5) * 1.5 + vec3(tc.x, 0., tc.y) * .55 + vec3(0., .25 + uv.y * .7, 0.)); vX = (viewMatrix * vec4(rt, 0.)).xyz; vY = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; vZ = (viewMatrix * vec4(tc.x, 0., tc.y, 0.)).xyz; vC = ic; vT = vec4(uv.x, mix(iq.z, .995, uv.y), iq.x, mod((atan(tc.x, tc.y) - iq.w) / .7853982, 8.));');
      V(s, '#include <begin_vertex>', 'float dd = distance(cam.xz, ip.xy); vOn = smoothstep(midE - 10., midE, dd); vec3 transformed = vec3(ip.x, ip.w - .1, ip.y) + (rt * (uv.x - .5) * iq.y * 2. + vec3(0., uv.y * ip.z, 0.)) * step(.001, vOn);');
      F(s, '#include <common>', '#include <common>\nvarying vec3 vC, vX, vY, vZ; varying vec4 vT; varying float vOn; uniform sampler2D far, farN; uniform float relief;'); F(s, '#include <lights_physical_fragment>', 'diffuseColor.rgb *= mix(.45, 1.1, fn.z);\n#include <lights_physical_fragment>\n material.specularColor *= .3; material.specularF90 = .12;');
      F(s, '#include <map_fragment>', `float dq = ${DOTS}; if (dq >= vOn) discard; vec2 fs = vec2(1. / 8., 1. / 4.), fu = (vec2(mod(floor(vT.w + fract(dq * 7.3)), 8.), 3. - vT.z) + vec2(.004 + .992 * vT.x, vT.y)) * fs, fx = dFdx(vT.xy) * fs, fy = dFdy(vT.xy) * fs; vec4 ft = textureGrad(far, fu, fx, fy); vec3 fn = relief > .5 ? textureGrad(farN, fu, fx, fy).xyz : vec3(.5, .5, .8); vec2 fa = fx * vec2(4096., 2048.), fb = fy * vec2(4096., 2048.); diffuseColor *= vec4(ft.rgb * vC, ft.a * (1. + .25 * max(0., .5 * log2(max(dot(fa, fa), dot(fb, fb))))));`);
      F(s, '#include <normal_fragment_maps>', '{ vec2 d = fn.xy * 2. - 1.; normal = normalize(normal * .8 + vX * d.x + vY * d.y + vZ * sqrt(max(0., 1. - dot(d, d))) * .6); }'); });
    const q = new THREE.PlaneGeometry(1, 1); this.far = [];
    for (const list of groups.values()) { const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal); g.setAttribute('uv', q.attributes.uv); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4), c = new Float32Array(list.length * 3); let X = 0, Z = 0;
      list.forEach((t, i) => { const S = SPECIES[t.k], h = T[t.k], sq = S.squeeze, H = h.half * 2 * t.s; a.set([t.x, t.z, sq ? h.h * t.s * 1.08 : H, t.y], i * 4); b.set([S.row, sq ? 2 * t.s : h.half * t.s, sq ? 0.42 : 0.002, spin(t)], i * 4); c.set([t.c.r, t.c.g, t.c.b], i * 3); X += t.x; Z += t.z; });
      g.setAttribute('ip', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iq', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('ic', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = list.length; X /= list.length; Z /= list.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X, 6, Z), 215); const m = new THREE.Mesh(g, fm); m.receiveShadow = false; scene.add(m); this.far.push(m); }
  }
  update(cam, force) { // choose the detail level of nearby trees; runs only after the camera has moved 3 m
    if (!force && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 3) return; this.last.copy(cam); for (const k of KINDS) for (const l of this.lod[k]) { l.n = 0; l.cut.fill(0); }
    uni.treeEdge.value = this.mid; const L3 = uni.sunDir.value, low = Math.min(70, 14 * Math.hypot(L3.x, L3.z) / Math.max(0.05, L3.y)), reach = (this.shade?.span || [1e3]).map(s => s * 1.62 * 1.42 + low + 8); // map corner + longest tree shadow + crown
    const R = this.mid + 3, c = this.CS, list = []; for (let i = Math.floor((cam.x - R) / c); i <= Math.floor((cam.x + R) / c); i++) for (let j = Math.floor((cam.z - R) / c); j <= Math.floor((cam.z + R) / c); j++) { const L = this.cells.get(i + ',' + j); if (L) for (const t of L) { const d = Math.hypot(t.x - cam.x, t.z - cam.z); if (d < R) list.push([d, t]); } }
    list.sort((a, b) => a[0] - b[0]); this.shown = [0, 0]; const edge = [this.near, this.mid], full = [0, 1].map(l => { const n = {}; for (const [d, t] of list) if (d > (l ? edge[0] - 9 : 0) && (n[t.k] = (n[t.k] || 0) + 1) > this.lod[t.k][l].cap) return edge[l] = Math.min(edge[l], d - 3); return edge[l]; }); // a full list moves the change-over closer
    edges.nearE.value = full[0]; edges.midE.value = full[1];
    for (const [d, t] of list) for (let l = 0; l < 2; l++) { if (l ? d < full[0] - 9 || d > full[1] + 3 : d > full[0] + 3) continue; const q = this.lod[t.k][l]; if (q.n >= q.cap) continue; for (const m of q.all) m.setMatrixAt(q.n, t.m); q.leaf.setColorAt(q.n, t.c); q.n++; this.shown[l]++; for (let i = 0; i < 3; i++) if (d < (reach[i] ?? 1e9)) q.cut[i] = q.n; }
    for (const k of KINDS) for (const q of this.lod[k]) for (const m of q.all) { m.count = q.n; m.visible = q.n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, q.n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

// Grass blades and fallen leaves follow the camera on the GPU: positions wrap around, so a small set covers the whole campus.
function carpet(scene, { count, size, geo, map, body, pick, frag = '', mat }) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geo.attributes[k]); const r = rng(count), a = new Float32Array(count * 4).map(() => r()); g.setAttribute('ir', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.6, ...mat }), U = { S: { value: size }, cam: uni.cam, rider: uni.rider, time: uni.time, gust: uni.gust, field: uni.field, roof: uni.roof, fbox: uni.fbox, wet: uni.wet };
  patch(m, U, s => { V(s, '#include <common>', '#include <common>\nattribute vec4 ir; uniform float S, time, gust; uniform vec3 cam, rider; varying vec3 gC;\n' + FIELD_GLSL + GLSL);
    V(s, '#include <uv_vertex>', '#include <uv_vertex>\n' + pick); V(s, '#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
    V(s, '#include <begin_vertex>', `vec2 bp = ir.xy * S; bp += S * floor((cam.xz - bp) / S + .5); vec4 f = fld(bp); float d = distance(bp, cam.xz), edge = smoothstep(S * .5, S * .36, d); float an = ir.z * 6.283; mat2 ro = mat2(cos(an), sin(an), -sin(an), cos(an)); vec3 transformed = position; ${body} transformed.xz += bp; transformed.y += f.r * HMAX;`);
    F(s, '#include <common>', '#include <common>\nvarying vec3 gC; uniform float wet;'); F(s, '#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); F(s, '#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= gC * mix(1., .75, wet);' + frag); F(s, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .25; material.specularF90 = .1;'); });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.receiveShadow = true; scene.add(q); return { mesh: q, size: U.S, max: count, set(n, s) { g.instanceCount = Math.min(count, n); q.visible = n > 0; U.S.value = s; } };
}
// Cards that stand up, turned against each other. Height runs from 0 to 1.
function cards(n, wide) { const P = [], U = [], I = []; for (let q = 0; q < n; q++) { const a = q * Math.PI / n, b = P.length / 3; for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(Math.cos(a) * e * wide / 2, f, Math.sin(a) * e * wide / 2); U.push((e + 1) / 2, f); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
const both = (a, b, k) => ({ ...a, set(n, s) { a.set(n, s); b.set(n > 1500 && uni.relief.value ? Math.round(n * k) : 0, s * 1.25); } }); // none on Low
export function grass(scene) { // pictures 0-7 of plants.webp: short lawn grass where the lawn is thick, taller and mixed kinds where it thins out
  const lawn = carpet(scene, { count: 60000, size: 60, geo: cards(3, 0.5), map: LIB.plants, pick: '', body: `float w = smoothstep(.22, .8, f.a + (vn(bp * .35) - .5) * .55 + (ir.w - .5) * .3) * edge, rough = step(.62, (1. - f.a) * .9 + (vn(bp * .17 + 9.) - .5) * .9 + ir.w * .22), h2 = fract(ir.w * 57.), kind = rough > .5 ? 3. + floor(h2 * 5.) : floor(h2 * 2.6), up = kind > 4.5 ? 1. : .5;
    vMapUv = vec2((kind + .01 + .98 * uv.x) / 8., .508 + .488 * uv.y * up); float b2 = position.y, big = w > .12 ? w * (rough > .5 ? .75 + ir.w * .45 : 1.05 + ir.w * .45) : 0.; transformed.y *= .5 * up; transformed.xz = ro * transformed.xz; transformed *= big;
    transformed.x += b2 * up * (sin(time * 1.8 + bp.x * .5 + bp.y * .3) * .05 + sin(time * 5. + ir.z * 30.) * .012) * gust * w; vec2 by = bp - rider.xz; float ride = smoothstep(.95, .25, length(by)) * b2; transformed.xz += by / max(length(by), .05) * ride * .2; transformed.y *= 1. - ride * .6; /* bends away from the bike */ gC = mix(vec3(2.4, 2.7, 1.5), vec3(3.3, 3.05, 1.85), smoothstep(.42, .8, vn(bp * .13 + 1.) * .6 + vn(bp * 1.1) * .2 + ir.w * .3)) * mix(.9, 1.15, b2); if (kind > 5.5) gC *= .5;` });
  // wild plants at the thin edges of lawns and under trees: pictures 8-13
  const wild = carpet(scene, { count: 4200, size: 75, geo: cards(2, 1), map: LIB.plants, pick: '', body: `float thin = smoothstep(.12, .3, f.a) * smoothstep(.85, .55, f.a), w = step(ir.w, thin * .8 * smoothstep(.42, .62, vn(bp * .09 + 3.)) + .015 * step(.3, f.a)) * edge, h2 = fract(ir.w * 91.), kind = floor(h2 * 5.); if (kind > 3.5) kind = 5.; /* picture 12 is for looking down on */ float wide = kind < 1.5 ? 1.15 : kind < 2.5 ? .42 : kind < 3.5 ? .9 : .7;
    vMapUv = vec2((kind + .01 + .98 * uv.x) / 8., .008 + .488 * uv.y); float b2 = position.y; transformed.xz = ro * transformed.xz; transformed *= wide * (.75 + fract(ir.w * 23.) * .5) * w; transformed.x += b2 * b2 * sin(time * 1.5 + bp.x * .5) * .05 * gust * w; gC = vec3(1.9, 2.1, 1.35) * mix(.75, 1.2, b2);` });
  return both(lawn, wild, 0.07);
}
export function litter(scene) {
  const g = new THREE.PlaneGeometry(1, 0.6).rotateX(-Math.PI / 2);
  const twigs = carpet(scene, { count: 1800, size: 58, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), map: LIB.plants, pick: '', body: `float h2 = fract(ir.w * 37.), stick = step(h2, .6), w = step(ir.w, stick > .5 ? f.b * .5 : smoothstep(.1, .3, f.a) * smoothstep(.8, .5, f.a) * .6) * edge; vMapUv = vec2((7. - stick + .01 + .98 * uv.x) / 8., .002 + .496 * uv.y); transformed.xz = ro * transformed.xz * (stick > .5 ? .3 + h2 * .7 : .55 + h2 * .3) * w; transformed.y = .022 * w; gC = stick > .5 ? vec3(1.1, 1., .85) : vec3(2.2, 2.5, 1.6);` }); // fallen twigs under trees, flat weeds at lawn edges
  const leaves = carpet(scene, { count: 16000, size: 46, geo: g, map: LIB.leaf, mat: { roughness: 0.75 }, pick: 'vMapUv = vec2((floor(ir.w * 2.) + uv.x) / 2., (floor(fract(ir.w * 7.) * 3.) + uv.y) / 3.);', body: `float w = step(ir.w, f.b * 1.15 + .035) * edge; float curl = (abs(position.x) * .5 + ir.z * .1) * .12; transformed.xz = ro * transformed.xz * (.085 + ir.w * .06) * w; transformed.y = (.012 + curl) * w; gC = mix(vec3(.95, .8, .55), vec3(.6, .42, .26), fract(ir.w * 31.));` });
  return both(leaves, twigs, 0.11);
}
