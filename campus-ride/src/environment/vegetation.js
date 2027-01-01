// Trees, bushes, grass and fallen leaves. All are GPU-instanced. Trees use four detail levels.
import * as THREE from 'three';
import { LIB, GLSL, uni, patch, V, F } from '../rendering/library.js';
import { FIELD_GLSL } from './field.js';
import { rng } from '../geo.js';

// row = line in the leaf sheet. far = picture index in the far sheet. squeeze reshapes a scanned crown into another tree form.
const SPECIES = {
  neem: { src: 'neem', row: 0, far: 0, tint: [1.42, 1.3, 0.62] }, rain: { src: 'rain', row: 1, far: 2, tint: [1.65, 1.8, 0.85] }, peepal: { src: 'peepal', row: 2, far: 4, tint: [1.12, 1.22, 0.72] },
  gulmohar: { src: 'rain', row: 3, far: 6, tint: [1.4, 1.6, 1.0] }, ashoka: { src: 'neem', row: 0, far: 0, tint: [0.8, 1.02, 0.62], squeeze: [0.3, 1.32, 1.1] }, bush: { src: 'peepal', row: 2, far: -1, tint: [0.95, 1.2, 0.75], bush: 1 }, bloom: { src: 'rain', row: 3, far: -1, tint: [1.3, 1.5, 1.0], bush: 1 },
};
export const KINDS = Object.keys(SPECIES);

export async function loadTrees() {
  const [j, b] = await Promise.all([fetch('assets/trees/trees.json').then(r => r.json()), fetch('assets/trees/trees.mesh').then(r => r.arrayBuffer())]); const T = {}; const r = rng(77);
  const f32 = q => new Float32Array(b, q[0], q[1]);
  for (const k of KINDS) {
    const S = SPECIES[k], m = j[S.src], sq = S.squeeze, out = { h: m.h, S };
    const pos = c => sq ? [(c[0] - m.mid[0]) * sq[0], (c[1] - m.mid[1]) * sq[1] + m.h * 0.56, (c[2] - m.mid[2]) * sq[0]] : S.bush ? [(c[0] - m.mid[0]) * 0.2, Math.max(0.1, (c[1] - m.mid[1]) * 0.16 + 0.55), (c[2] - m.mid[2]) * 0.2] : [c[0], c[1], c[2]];
    const mid = S.bush ? [0, 0.2, 0] : sq ? [0, m.h * 0.56, 0] : m.mid, topY = S.bush ? 1.2 : m.h;
    [0, 1].forEach(L => { // leaf cards
      const c = f32(m['leaf' + L]), P = [], N = [], U = [], C = [], I = [], step = S.bush ? (L ? 2 : 5) : 1;
      const src = S.bush ? f32(m.leaf1) : c;
      for (let i = 0; i < src.length; i += 4 * (S.bush && L ? 2 : 1)) {
        const p = pos([src[i], src[i + 1], src[i + 2]]), rad = S.bush ? 0.62 : sq ? src[i + 3] * (L ? 0.72 : 0.95) : src[i + 3], half = S.bush ? 0.5 + r() * 0.25 : Math.max(rad * (L ? 1.3 : 1.55), m.tileR * (L ? 1 : 0.8)); if (!S.bush && p[1] - half * 0.55 < 2.7) continue; /* crowns are trimmed above head height, so riders see the road */ const o = new THREE.Vector3(p[0] - mid[0], (p[1] - mid[1]) * 0.8 + (S.bush ? 0.25 : 0.6), p[2] - mid[2]), dist = o.length(); o.normalize();
        const depth = Math.min(1, dist / ((S.bush ? 0.9 : sq ? 2.6 : m.rad) * 0.8)), ao = 0.62 + 0.38 * depth * (0.6 + 0.4 * Math.min(1, p[1] / topY)), cards = L ? 2 : 3, a0 = r() * 3.14, t = r() * 4 | 0;
        for (let q = 0; q < cards; q++) {
          const a = a0 + q * Math.PI / cards, tilt = (r() - 0.5) * 0.9, X = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), Y = new THREE.Vector3(-Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)), b0 = P.length / 3, fl = r() < 0.5 ? 1 : 0;
          for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(p[0] + (X.x * e + Y.x * f) * half, Math.max(0.02, p[1] + (X.y * e + Y.y * f) * half), p[2] + (X.z * e + Y.z * f) * half); const n = o.clone().addScaledVector(X, e * 0.35).addScaledVector(Y, f * 0.35 + 0.15).normalize(); N.push(n.x, n.y, n.z); const u = (e + 1) / 2; U.push((t + 0.01 + 0.98 * (fl ? 1 - u : u)) / 4, 1 - (S.row + 0.99 - 0.98 * (f + 1) / 2) / 4); C.push(ao, ao, ao); }
          I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
        }
      }
      const g = new THREE.BufferGeometry(), A = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('color', C, 3); g.setIndex(I); out['leaf' + L] = g;
      if (S.bush) return; // wood
      if (sq) { out['wood' + L] = new THREE.CylinderGeometry(0.05, 0.17, m.h * 0.9, L ? 5 : 9, L ? 1 : 5).translate(0, m.h * 0.45, 0); return; }
      const [v, i, n] = m['wood' + L], q = f32(v), w = new THREE.BufferGeometry(), wp = new Float32Array(n * 3), wn = new Float32Array(n * 3), wu = new Float32Array(n * 2); for (let e = 0; e < n; e++) { wp.set(q.subarray(e * 8, e * 8 + 3), e * 3); wn.set(q.subarray(e * 8 + 3, e * 8 + 6), e * 3); wu.set(q.subarray(e * 8 + 6, e * 8 + 8), e * 2); }
      w.setAttribute('position', new THREE.BufferAttribute(wp, 3)); w.setAttribute('normal', new THREE.BufferAttribute(wn, 3)); w.setAttribute('uv', new THREE.BufferAttribute(wu, 2)); const all = n < 65536 ? new Uint16Array(b, i[0], i[1]) : new Uint32Array(b, i[0], i[1]), low = e => wp[e * 3 + 1] < 3 && Math.hypot(wp[e * 3], wp[e * 3 + 2]) > 1.3, kept = []; for (let e = 0; e < all.length; e += 3) if (!low(all[e]) && !low(all[e + 1]) && !low(all[e + 2])) kept.push(all[e], all[e + 1], all[e + 2]); w.setIndex(kept); // no bare twigs below the trimmed crown
      out['wood' + L] = w;
    });
    out.half = m.half; T[k] = out;
  }
  return T;
}

const WIND = `float wx = instanceMatrix[3].x, wz = instanceMatrix[3].z, hh = max(0., transformed.y - 1.5); float sw = sin(time * .9 + wx * .07 + wz * .05) * .6 + sin(time * 1.7 + wx * .21) * .4; transformed.xz += vec2(.8, .6) * sw * hh * hh * .0011 * gust;`;

const FLUTTER = ' { float k = time * 4.3 + transformed.x * 2.1 + transformed.z * 1.7 + wx; transformed += normal * sin(k) * .035 * gust; transformed.y += sin(k * 1.3) * .02 * gust; }';
// Shadow versions of the tree materials. They bend with the same wind, so a shadow always matches its tree.
function shadowMaterial(kind) { // 'leaf' | 'lite' | 'wood'
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...(kind !== 'wood' && { map: LIB.leaves, alphaTest: 0.4 }) });
  return patch(m, { time: uni.time, gust: uni.gust }, s => { V(s, '#include <common>', '#include <common>\nuniform float time, gust;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n ' + WIND + (kind === 'leaf' ? FLUTTER : '')); });
}

function leafMaterial(lite) {
  const m = new THREE.MeshStandardMaterial({ map: LIB.leaves, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.36 });
  patch(m, { time: uni.time, gust: uni.gust, sunCol: uni.sunCol, wet: uni.wet, rider: uni.rider, relief: uni.relief }, s => {
    V(s, '#include <common>', '#include <common>\nuniform float time, gust; varying float vH;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n vH = transformed.y; ' + WIND + (lite ? '' : FLUTTER));
    F(s, '#include <common>', '#include <common>\nuniform vec3 sunCol, rider; uniform float wet, relief; varying float vH;');
    F(s, '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 p = -vViewPosition, r = (viewMatrix * vec4(rider, 1.)).xyz; float t = clamp(dot(p, r) / dot(r, r), 0., .93), see = smoothstep(.5, 1.7, distance(p, r * t)); if (see < .99 && see < fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard; } // leaves between the camera and the rider fade out`); F(s, '#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    // every leaf catches the light in its own way: bright and dark parts of the picture stand in for leaves that face up or down. Off on Low (relief 0): it costs 1.5 ms under trees
    F(s, '#include <map_fragment>', '#include <map_fragment>\n float leafK = 1.; if (relief > .5) { const vec3 Y = vec3(.3, .59, .11); vec4 mean = textureLod(map, vMapUv, 5.); leafK = clamp(dot(sampledDiffuseColor.rgb, Y) / max(dot(mean.rgb, Y) / max(mean.a, .3), .004), .25, 2.2); diffuseColor.rgb *= mix(1., leafK, .55); diffuseColor.a *= smoothstep(.12, .42, leafK); }');
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .45, wet);'); F(s, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .3; material.specularF90 = .12;');
    F(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float thru = sunSeen * (pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.), 3.) * .55 + max(dot(-normal, directionalLights[0].direction), 0.) * .22); // sunlight passing through leaves
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.05, 1.15, .5) * directionalLights[0].color * thru * .3 * vColor.r * leafK;
      #endif`);
  }); return m;
}
function barkMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  return patch(m, { bc: { value: LIB.bark.c }, bn: { value: LIB.bark.n }, time: uni.time, gust: uni.gust }, s => {
    V(s, '#include <common>', '#include <common>\nuniform float time, gust; varying vec3 oP, oN;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n oP = position; oN = normal; ' + WIND);
    F(s, '#include <common>', '#include <common>\nuniform sampler2D bc, bn; varying vec3 oP, oN;'); F(s, '#include <map_fragment>', 'vec3 aN = abs(oN); vec2 bu = (aN.x > aN.z ? oP.zy : oP.xy) * vec2(1.1, .55); diffuseColor.rgb = texture2D(bc, bu).rgb * vec3(1.05, .98, .9) * mix(.6, 1., smoothstep(0., .8, oP.y));');
    F(s, '#include <normal_fragment_maps>', '{ vec3 q = texture2D(bn, bu).xyz * 2. - 1.; vec3 t = normalize(dFdx(-vViewPosition)), b2 = normalize(dFdy(-vViewPosition)); normal = normalize(normal + (t * q.x + b2 * q.y) * .5); }');
  });
}

export class Forest {
  constructor(scene, T, trees, field) {
    this.trees = trees; this.scene = scene; this.T = T; this.near = 42; this.mid = 105; this.lod = {}; this.last = new THREE.Vector3(1e9, 0, 0); this.shown = [0, 0];
    const lm = [leafMaterial(false), leafMaterial(true)], bm = barkMaterial(), depth = [shadowMaterial('leaf'), shadowMaterial('lite')], woodDepth = shadowMaterial('wood');
    this.leafMats = lm; this.cells = new Map(); this.CS = 40;
    trees.forEach((t, i) => { t.y = field.height(t.x, t.z) - 0.04; t.m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.x * 7.3 + t.z * 3.1), new THREE.Vector3(t.s, t.s * (0.88 + (Math.abs(t.x * 3.7) % 1) * 0.26), t.s)); const v = Math.abs(t.x * 13.1 + t.z * 7.7) % 1, S = SPECIES[t.k].tint, l = 0.82 + v * 0.36, warm = (v * 7 % 1) * 0.2; t.c = new THREE.Color(S[0] * l * (1 + warm), S[1] * l, S[2] * l * (1 - warm)); const k = Math.floor(t.x / this.CS) + ',' + Math.floor(t.z / this.CS); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(t); });
    for (const k of KINDS) this.lod[k] = [0, 1].map(L => { const cap = L ? 620 : 130, mk = (g, mat) => { if (!g) return null; const m = new THREE.InstancedMesh(g, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; }; const leaf = mk(T[k]['leaf' + L], lm[L]), wood = mk(T[k]['wood' + L], bm); leaf.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); leaf.customDepthMaterial = depth[L]; if (wood) wood.customDepthMaterial = woodDepth;
      const q = { leaf, wood, cap, n: 0, cut: [0, 0, 0] }; // cut = how many trees (nearest first) can reach each shadow map
      for (const m of [leaf, wood]) if (m) { m.onBeforeShadow = (r, o, c, sc) => { m.count = Math.min(q.n, q.cut[Math.max(0, this.shade?.indexOf(sc) ?? 2)] ?? q.n); }; m.onAfterShadow = () => { m.count = q.n; }; } return q; });
    // far trees: camera-facing pictures, baked from the full scans. The GPU hides those that are near.
    const groups = new Map(); for (const t of trees) if (SPECIES[t.k].far >= 0) { const k = Math.floor(t.x / 260) + ',' + Math.floor(t.z / 260); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    this.farU = { mid: { value: 105 }, cam: uni.cam }; const fm = new THREE.MeshStandardMaterial({ map: LIB.far, alphaTest: 0.42, roughness: 0.8, envMapIntensity: 0.6 });
    patch(fm, this.farU, s => { V(s, '#include <common>', '#include <common>\nattribute vec4 ip; attribute vec4 iq; attribute vec3 ic; uniform float mid; uniform vec3 cam; varying vec3 vC;');
      V(s, '#include <uv_vertex>', '#include <uv_vertex>\n vC = ic; vMapUv = vec2((iq.x + mix(.01, .99, iq.w > .5 ? 1. - uv.x : uv.x)) / 8., mix(iq.z, .995, uv.y));'); V(s, '#include <beginnormal_vertex>', 'vec2 tc = normalize(cam.xz - ip.xy); vec3 rt = vec3(tc.y, 0., -tc.x); vec3 objectNormal = normalize(rt * (uv.x - .5) * 1.5 + vec3(tc.x, 0., tc.y) * .55 + vec3(0., .25 + uv.y * .7, 0.));');
      V(s, '#include <begin_vertex>', 'float dd = distance(cam.xz, ip.xy); float on = step(mid - 3., dd); vec3 transformed = vec3(ip.x, ip.w - .1, ip.y) + (rt * (uv.x - .5) * iq.y * 2. + vec3(0., uv.y * ip.z, 0.)) * on;');
      F(s, '#include <common>', '#include <common>\nvarying vec3 vC;'); F(s, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .3; material.specularF90 = .12;'); F(s, '#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vC;'); });
    const q = new THREE.PlaneGeometry(1, 1); this.far = [];
    for (const list of groups.values()) { const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal); g.setAttribute('uv', q.attributes.uv); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4), c = new Float32Array(list.length * 3); let X = 0, Z = 0;
      list.forEach((t, i) => { const S = SPECIES[t.k], h = T[t.k], sq = S.squeeze, H = h.half * 2 * t.s; a.set([t.x, t.z, sq ? h.h * t.s * 1.08 : H, t.y], i * 4); b.set([S.far + (i % 2), sq ? 2 * t.s : h.half * t.s, sq ? 0.42 : 0.002, i % 3 ? 0 : 1], i * 4); c.set([t.c.r, t.c.g, t.c.b], i * 3); X += t.x; Z += t.z; });
      g.setAttribute('ip', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iq', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('ic', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = list.length; X /= list.length; Z /= list.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X, 6, Z), 215); const m = new THREE.Mesh(g, fm); m.receiveShadow = false; scene.add(m); this.far.push(m); }
  }
  update(cam, force) { // choose the detail level of nearby trees; runs only after the camera has moved 3 m
    if (!force && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 3) return; this.last.copy(cam); this.farU.mid.value = this.mid; for (const k of KINDS) for (const l of this.lod[k]) { l.n = 0; l.cut.fill(0); }
    uni.treeEdge.value = this.mid; const L3 = uni.sunDir.value, low = Math.min(70, 14 * Math.hypot(L3.x, L3.z) / Math.max(0.05, L3.y)), reach = (this.shade?.span || [1e3]).map(s => s * 1.62 * 1.42 + low + 8); // map corner + longest tree shadow + crown
    const R = this.mid, c = this.CS, near = []; for (let i = Math.floor((cam.x - R) / c); i <= Math.floor((cam.x + R) / c); i++) for (let j = Math.floor((cam.z - R) / c); j <= Math.floor((cam.z + R) / c); j++) { const L = this.cells.get(i + ',' + j); if (L) for (const t of L) { const d = Math.hypot(t.x - cam.x, t.z - cam.z); if (d < R) near.push([d, t]); } }
    near.sort((a, b) => a[0] - b[0]); this.shown = [0, 0];
    for (const [d, t] of near) { let l = d < this.near ? 0 : 1, q = this.lod[t.k][l]; if (q.n >= q.cap) q = this.lod[t.k][l = 1]; if (q.n >= q.cap) continue; q.leaf.setMatrixAt(q.n, t.m); q.leaf.setColorAt(q.n, t.c); if (q.wood) q.wood.setMatrixAt(q.n, t.m); q.n++; this.shown[l]++; for (let i = 0; i < 3; i++) if (d < (reach[i] ?? 1e9)) q.cut[i] = q.n; }
    for (const k of KINDS) for (const q of this.lod[k]) for (const m of [q.leaf, q.wood]) if (m) { m.count = q.n; m.visible = q.n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, q.n * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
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
export function grass(scene) {
  const P = [], U = [], I = []; for (let q = 0; q < 3; q++) { const a = q * Math.PI / 3, b = P.length / 3; for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(Math.cos(a) * e * 0.27 + (f ? Math.sin(a) * 0.05 : 0), f * 0.3, Math.sin(a) * e * 0.27); U.push((e + 1) / 2, 0.1 + f * 0.86); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return carpet(scene, { count: 60000, size: 60, geo: g, map: LIB.blades, pick: '', body: `float w = smoothstep(.22, .8, f.a + (vn(bp * .35) - .5) * .55 + (ir.w - .5) * .3) * edge; float tall = .4 + .42 * vn(bp * .21 + 4.) * (1.3 - f.a * .6); transformed.xz = ro * transformed.xz * (.7 + ir.w * .7); transformed.y *= tall * (.6 + ir.w * .7); transformed *= w > .12 ? w : 0.; float b2 = position.y / .3; transformed.x += b2 * (sin(time * 1.8 + bp.x * .5 + bp.y * .3) * .05 + sin(time * 5. + ir.z * 30.) * .012) * gust * w; vec2 by = bp - rider.xz; float ride = smoothstep(.95, .25, length(by)) * b2; transformed.xz += by / max(length(by), .05) * ride * .2; transformed.y *= 1. - ride * .6; /* bends away from the bike */ gC = mix(vec3(1.02, .98, .62), vec3(1.75, 1.42, .92), smoothstep(.42, .8, vn(bp * .13 + 1.) * .6 + vn(bp * 1.1) * .2 + ir.w * .3)) * mix(.75, 1.45, b2);` });
}
export function litter(scene) {
  const g = new THREE.PlaneGeometry(1, 0.6).rotateX(-Math.PI / 2);
  return carpet(scene, { count: 16000, size: 46, geo: g, map: LIB.leaf, mat: { roughness: 0.75 }, pick: 'vMapUv = vec2((floor(ir.w * 2.) + uv.x) / 2., (floor(fract(ir.w * 7.) * 3.) + uv.y) / 3.);', body: `float w = step(ir.w, f.b * 1.15 + .035) * edge; float curl = (abs(position.x) * .5 + ir.z * .1) * .12; transformed.xz = ro * transformed.xz * (.085 + ir.w * .06) * w; transformed.y = (.012 + curl) * w; gC = mix(vec3(.95, .8, .55), vec3(.6, .42, .26), fract(ir.w * 31.));` });
}
