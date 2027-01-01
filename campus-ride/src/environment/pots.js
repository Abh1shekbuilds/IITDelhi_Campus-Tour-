// Clay pots beside the road that break when the bike hits them. The pieces are Voronoi cells of the pot wall, cut once when the game loads; the flight of each piece is solved in the shader.
import * as THREE from 'three';
import { uni, patch, V } from '../rendering/library.js';
import { rng } from '../geo.js';

const SHAPE = [[0, 0.085], [0.06, 0.13], [0.2, 0.2], [0.42, 0.235], [0.6, 0.215], [0.74, 0.15], [0.83, 0.1], [0.89, 0.095], [0.96, 0.125], [1, 0.13]], TALL = 0.46, THICK = 0.014, BACK = 45; // share of the height, radius in metres
const radius = v => { let i = 1; while (i < SHAPE.length - 1 && SHAPE[i][0] < v) i++; const [a, p] = SHAPE[i - 1], [b, q] = SHAPE[i]; return p + (q - p) * Math.min(1, Math.max(0, (v - a) / (b - a))); };

// Cells on the unrolled wall: u = once round the pot (0 to 1), v = height (0 to 1). Each cell is what is left after cutting along the middle line to every other point.
export function cells(n, seed = 5) {
  const r = rng(seed), K = 1.15 / TALL, S = Array.from({ length: n }, (_, i) => [r(), (i + r()) / n]), area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  return S.map((s, i) => { let P = [[s[0] - 0.5, 0], [s[0] + 0.5, 0], [s[0] + 0.5, 1], [s[0] - 0.5, 1]];
    S.forEach((o, j) => { for (const k of [-1, 0, 1]) { if (i === j && !k) continue; const q = [o[0] + k, o[1]], side = p => ((p[0] - s[0]) ** 2 - (p[0] - q[0]) ** 2) * K * K + (p[1] - s[1]) ** 2 - (p[1] - q[1]) ** 2, out = []; P.forEach((a, m) => { const b = P[(m + 1) % P.length], x = side(a), y = side(b); if (x <= 0) out.push(a); if (x * y < 0) out.push([a[0] + (b[0] - a[0]) * x / (x - y), a[1] + (b[1] - a[1]) * x / (x - y)]); }); P = out; } });
    return { at: s, ring: P, area: area(P) }; });
}

function shards() { // one shape with all pieces: wall outside, wall inside and the broken edges
  const P = [], N = [], C = [], D = [], I = [], on = (u, v, k) => { const a = u * Math.PI * 2, R = radius(v) - k * THICK; return new THREE.Vector3(Math.sin(a) * R, v * TALL, Math.cos(a) * R); };
  cells(20).forEach((c, id) => {
    const ring = []; c.ring.forEach((a, i) => { const b = c.ring[(i + 1) % c.ring.length], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]) / 0.05, Math.abs(b[1] - a[1]) / 0.12))); for (let k = 0; k < n; k++) ring.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
    const mid = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]), hub = on(mid[0], mid[1], 0.5), face = new THREE.Vector3(Math.sin(mid[0] * 6.2832), 0.15, Math.cos(mid[0] * 6.2832)).normalize(), loops = [0.5, 1].map(f => ring.map(p => [mid[0] + (p[0] - mid[0]) * f, mid[1] + (p[1] - mid[1]) * f]));
    const tri = (...q) => { const n = new THREE.Vector3().crossVectors(q[1].clone().sub(q[0]), q[2].clone().sub(q[0])); if (n.lengthSq() < 1e-14) return; n.normalize(); for (const p of q) { I.push(I.length); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(hub.x, hub.y, hub.z); D.push(face.x, face.y, face.z, (id + 0.5) / 20); } };
    for (const k of [0, 1]) { const q = (l, i) => on(...loops[l][i % ring.length], k), m = on(...mid, k); ring.forEach((_, i) => { const A = q(0, i), B = q(0, i + 1), E = q(1, i), G = q(1, i + 1); if (k) { tri(m, B, A); tri(A, B, G); tri(A, G, E); } else { tri(m, A, B); tri(A, G, B); tri(A, E, G); } }); }
    ring.forEach((_, i) => { const a = on(...loops[1][i], 0), b = on(...loops[1][(i + 1) % ring.length], 0), c2 = on(...loops[1][i], 1), d = on(...loops[1][(i + 1) % ring.length], 1); tri(a, c2, b); tri(b, c2, d); });
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['hub', C, 3], ['face', D, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}

// Flight: thrown outwards and along the hit, one bounce, then flat on the ground with the curved side up. hit = [time, speed along x and z, own number].
const FLY = `attribute vec3 hub; attribute vec4 face, hit; uniform float time;
  mat3 turnTo(vec3 a, float w){ float c = cos(w), s = sin(w), d = 1. - c; return mat3(c + a.x * a.x * d, a.y * a.x * d + a.z * s, a.z * a.x * d - a.y * s, a.x * a.y * d - a.z * s, c + a.y * a.y * d, a.z * a.y * d + a.x * s, a.x * a.z * d + a.y * s, a.y * a.z * d - a.x * s, c + a.z * a.z * d); }
  vec3 dice(){ return fract(sin(vec3(1.1, 2.3, 3.7) * (face.w * 91.7 + hit.w * 13.1)) * 43758.5); }
  float fly(out vec3 at){ vec3 r = dice(); float t = max(time - hit.x, 0.), up = 1. + r.x * 2.2 * (.4 + hub.y * 1.6), h = max(hub.y - .025, .01), t1 = (up + sqrt(up * up + 19.62 * h)) / 9.81, v2 = (9.81 * t1 - up) * .28, t2 = v2 / 4.905; vec2 go = (face.xz * (.5 + r.y * 1.3) + hit.yz * (.25 + .45 * r.z));
    float y = t < t1 ? hub.y + up * t - 4.905 * t * t : t < t1 + t2 ? .025 + v2 * (t - t1) - 4.905 * (t - t1) * (t - t1) : .025, run = min(t, t1) + (1. - exp(-max(t - t1, 0.) * 4.)) * .12; at = vec3(hub.x + go.x * run, y, hub.z + go.y * run); return clamp(t / (t1 + t2), 0., 1.); }
  mat3 spun(float k){ vec3 r = dice(), a = cross(face.xyz, vec3(0., 1., 0.)); float l = length(a); return turnTo(a / l, (atan(l, face.y) + 6.2832 * floor(r.y * 2.6)) * k); }`;

export class Pots {
  constructor(scene, W, list) { // list = [{ x, z, a, s }]
    this.list = list; this.W = W; this.broken = 0; const clay = new THREE.MeshStandardMaterial({ roughness: 0.88, color: '#d8a88c' }), wall = [...SHAPE.map(([v, r]) => new THREE.Vector2(r, v * TALL)), ...[...SHAPE].reverse().slice(0, 4).map(([v, r]) => new THREE.Vector2(r - THICK, v * TALL))], g = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...wall, new THREE.Vector2(0.001, 0.3)], 20);
    this.mesh = new THREE.InstancedMesh(g, clay, list.length); this.M = new THREE.Matrix4(); this.put = (i, k) => { const o = list[i]; this.mesh.setMatrixAt(i, this.M.makeRotationY(o.a).scale(new THREE.Vector3().setScalar(o.s * k || 1e-6)).setPosition(o.x, o.y, o.z)); this.mesh.instanceMatrix.needsUpdate = true; }; list.forEach((o, i) => { o.y = W.heightAt(o.x, o.z); this.mesh.setColorAt(i, new THREE.Color().setHSL(0.045 + (i * 0.618 % 1) * 0.02, 0.5, 0.42 + (i * 0.37 % 1) * 0.14).multiplyScalar(1.15)); this.put(i, 1); });
    const parts = shards(), fly = m => patch(m, { time: uni.time }, s => { V(s, '#include <common>', '#include <common>\n' + FLY); V(s, '#include <begin_vertex>', 'vec3 at; float kf = fly(at); vec3 transformed = at + spun(kf) * (position - hub);'); });
    const bits = patch(fly(new THREE.MeshStandardMaterial({ roughness: 0.92, color: '#9a5a3c' })), {}, s => V(s, '#include <beginnormal_vertex>', 'vec3 at0; vec3 objectNormal = spun(fly(at0)) * normal;')); this.bits = new THREE.InstancedMesh(parts, bits, 24); this.bits.customDepthMaterial = fly(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); this.hit = new THREE.InstancedBufferAttribute(new Float32Array(24 * 4), 4); parts.setAttribute('hit', this.hit); this.bits.count = 0; this.slots = [];
    for (const m of [this.mesh, this.bits]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  }
  smash(i, vx, vz) {
    const o = this.list[i]; if (o.gone) return; o.gone = uni.time.value; this.put(i, 0); this.broken++; const k = this.slots.length < 24 ? this.slots.length : this.slots.reduce((a, s, j, S) => S[a].gone < s.gone ? a : j, 0); this.slots[k] = o; this.bits.count = this.slots.length;
    this.bits.setMatrixAt(k, this.M.makeScale(o.s, o.s, o.s).setPosition(o.x, o.y, o.z)); this.hit.setXYZW(k, uni.time.value, vx, vz, i); this.bits.instanceMatrix.needsUpdate = this.hit.needsUpdate = true; this.sound?.();
  }
  update(P) {
    const sx = Math.sin(P.h), sz = Math.cos(P.h), v = Math.abs(P.v); this.list.forEach((o, i) => { const dx = o.x - P.x, dz = o.z - P.z; if (o.gone) { if (uni.time.value - o.gone > BACK && dx * dx + dz * dz > 6400) { o.gone = 0; this.put(i, 1); const k = this.slots.indexOf(o); if (k >= 0) { this.hit.setX(k, 1e9); this.bits.setMatrixAt(k, this.M.makeScale(1e-6, 1e-6, 1e-6)); this.bits.instanceMatrix.needsUpdate = this.hit.needsUpdate = true; } } return; } // a new pot stands there when you come back later
      if (v > 1.2 && Math.abs(dx * sx + dz * sz) < 1.05 && Math.abs(dx * sz - dz * sx) < 0.48) { this.smash(i, sx * P.v, sz * P.v); P.v *= 0.94; } });
  }
}
