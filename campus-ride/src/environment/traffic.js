// Moving vehicles. They keep left, slow down for bends, queue behind each other and stop for the player. Only the streets round the player have traffic.
import * as THREE from 'three';
import { uni, patch, V } from '../rendering/library.js';
import { clamp } from '../geo.js';
import { painted } from './parts.js';
import { CARS } from './vehicles.js';

// top speed (m/s), half length, half width, share of the traffic, narrowest road, colours
const KINDS = {
  car: { v: 8.5, l: 2.2, w: 0.92, n: 0.3, road: 4.9, cols: ['#f2f2ee', '#b9bdc0', '#8e221d', '#22406b', '#3a3e42', '#8d8472'] },
  scooterRider: { v: 9, l: 0.95, w: 0.4, n: 0.27, road: 3.9, cols: ['#8f1f1c', '#e8e8e4', '#24487a', '#2b2d30', '#1f5f56'] },
  cycleRider: { v: 4, l: 0.9, w: 0.35, n: 0.2, road: 3.9, cols: ['#7c1c1a', '#1d3d63', '#1f4a34', '#232527'] },
  rickshaw: { v: 6.5, l: 1.3, w: 0.68, n: 0.17, road: 4.9, cols: ['#fff'] },
  bus: { v: 7, l: 5.4, w: 1.25, n: 0.06, road: 6.9, cols: ['#fff'] },
};
const TWO = [[0, 1, 0.56], [0, 0.68, -1]]; // lamps of a scooter: from the middle, height, place along it
const OUT = 210, NEAR = 75, M = new THREE.Matrix4(), C = new THREE.Color();

export class Traffic {
  constructor(scene, W, route, parts, paint) {
    this.W = W; this.nodes = route.nodes; this.links = route.nodes.map(() => []); this.edges = []; this.max = 32; this.share = 1; this.list = []; this.horn = null; this.px = this.pz = 1e9; this.kinds = {};
    const seen = new Set(), ends = new Map(); for (const c of route.edges.cells.values()) for (const e of c) { if (seen.has(e) || e.foot || e.w < 3.9) continue; seen.add(e); const l = Math.hypot(e.bx - e.ax, e.bz - e.az); this.links[e.a].push({ to: e.b, l, w: e.w }); if (!e.oneway) this.links[e.b].push({ to: e.a, l, w: e.w }); this.edges.push(e); }
    const mat = patch(painted(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: paint.roughness, metalness: paint.metalness, clearcoat: paint.clearcoat, clearcoatRoughness: paint.clearcoatRoughness })), {}, s => { V(s, '#include <common>', '#include <common>\nattribute vec2 limb; attribute float spin;'); V(s, '#include <begin_vertex>', `#include <begin_vertex>
      if (limb.y > .1) { float zc = limb.x / 40. - 3., turn = limb.y < .32 && limb.y > .29 ? spin * .4 : spin, y = transformed.y - limb.y, z = transformed.z - zc, c = cos(turn), s = sin(turn); transformed.y = limb.y + y * c - z * s; transformed.z = zc + y * s + z * c; } // wheels turn, pedals more slowly`); });
    for (const k of ['scooterRider', 'cycleRider']) { const g = parts[k], n = 20, m = new THREE.InstancedMesh(g, mat, n); m.spin = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('spin', m.spin); m.setColorAt(0, C.set('#fff')); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); this.kinds[k] = m; }
    this.lampAt = new THREE.BufferAttribute(new Float32Array(this.max * 4 * 3), 3); const col = new Float32Array(this.max * 4 * 3).map((_, i) => (i % 12 < 6 ? [1, 0.93, 0.75] : [0.6, 0.03, 0.02])[i % 3]), g = new THREE.BufferGeometry(); g.setAttribute('position', this.lampAt); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.lamps = new THREE.Points(g, new THREE.PointsMaterial({ map: W.night[1].material.map, size: 0.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.lamps.frustumCulled = false; scene.add(this.lamps); W.night.push(this.lamps); this.beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 13).rotateX(-Math.PI / 2).translate(0, 0.03, 7), W.night[0].material, this.max); this.beam.renderOrder = 11; this.beam.frustumCulled = false; this.beam.count = 0; scene.add(this.beam); W.night.push(this.beam); W.movers = this.list;
  }
  next(from, at, w) { // the next road: mostly straight on, never back unless the road ends
    const all = this.links[at].filter(l => l.w >= w), way = all.filter(l => l.to !== from); if (!way.length) return all[0] || null; const a = this.nodes[from], b = this.nodes[at], ux = b[0] - a[0], uz = b[1] - a[1], ul = Math.hypot(ux, uz) || 1;
    const score = way.map(l => { const c = this.nodes[l.to], vx = c[0] - b[0], vz = c[1] - b[1]; return Math.max(0.02, 1.15 + (ux * vx + uz * vz) / ul / (l.l || 1)) ** 2; }); let q = Math.random() * score.reduce((s, v) => s + v, 0); return way[score.findIndex(v => (q -= v) <= 0)] || way[0];
  }
  spawn(P, fresh) {
    let q = Math.random(), kind = 'car'; for (const k of Object.keys(KINDS)) if ((q -= KINDS[k].n) <= 0) { kind = k; break; } const K = KINDS[kind]; if (this.list.filter(o => o.kind === kind).length >= (kind === 'bus' ? 2 : 14)) return;
    const near = this.edges.filter(e => { const d = Math.hypot(e.ax - P.x, e.az - P.z); return e.w >= K.road && d < OUT * 0.85 && d > (fresh ? 22 : NEAR); }); if (!near.length) return; const e = near[Math.random() * near.length | 0], back = !e.oneway && Math.random() < 0.5, from = back ? e.b : e.a, to = back ? e.a : e.b, a = this.nodes[from], b = this.nodes[to], h = Math.atan2(b[0] - a[0], b[1] - a[1]), off = this.lane(e.w, K), x = a[0] + Math.cos(h) * off, z = a[1] - Math.sin(h) * off;
    if (!fresh) { const dx = x - P.x, dz = z - P.z; if (Math.hypot(dx, dz) < 130 && dx * Math.sin(P.h) + dz * Math.cos(P.h) > 0) return; } if (this.list.some(o => Math.hypot(o.x - x, o.z - z) < 14)) return;
    this.list.push({ id: this.count = (this.count || 0) + 1, kind, K, from, to, w: e.w, path: [], x, z, h, v: K.v * 0.6, spin: 0, wait: 0, go: 0, col: K.cols[Math.random() * K.cols.length | 0] });
  }
  lane(w, K) { return w < 4.5 ? 0.9 : Math.min(w / 2 - K.w - 0.35, w / 4 + (K.l < 1 ? 0.55 : 0)); }
  aim(o, ahead) { // the point this far ahead on the left lane, and how much the road bends before it
    const N = this.nodes; let a = N[o.from], b = N[o.to], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = clamp(((o.x - a[0]) * (b[0] - a[0]) + (o.z - a[1]) * (b[1] - a[1])) / l, 0, l) + ahead, i = 0, w = o.w;
    while (s > l) { if (!o.path[i]) { const from = i ? o.path[i - 1].to : o.to, prev = i > 1 ? o.path[i - 2].to : i ? o.to : o.from, n = this.next(prev, from, o.K.road); if (!n) break; o.path[i] = n; } s -= l; a = b; b = N[o.path[i].to]; w = o.path[i].w; l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; i++; }
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, f = Math.min(s, l), q = this.lane(w, o.K); return { x: a[0] + ux * f + uz * q, z: a[1] + uz * f - ux * q, h: Math.atan2(ux, uz) };
  }
  update(dt, P) {
    const L = this.list, N = this.nodes, jump = Math.hypot(P.x - this.px, P.z - this.pz) > 60, want = Math.round(this.max * 0.94 * this.share); this.px = P.x; this.pz = P.z; dt = Math.min(dt, 0.1); if (jump) L.length = 0;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].dead || Math.hypot(L[i].x - P.x, L[i].z - P.z) > OUT) L.splice(i, 1); while (L.length > want) L.pop(); for (let k = jump ? 150 : 1; k-- && L.length < want;) this.spawn(P, jump);
    const turn = a => Math.atan2(Math.sin(a), Math.cos(a)); this.honk = 0;
    for (const o of L) {
      const K = o.K, a = N[o.from], b = N[o.to], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = ((o.x - a[0]) * (b[0] - a[0]) + (o.z - a[1]) * (b[1] - a[1])) / l; if (s > l - 0.3) { const n = o.path.shift() || this.next(o.from, o.to, K.road); if (!n) { o.dead = 1; continue; } o.from = o.to; o.to = n.to; o.w = n.w; }
      const p = this.aim(o, 2.2 + K.l * 0.8 + o.v * 0.35), far = this.aim(o, 7 + o.v * 1.5), bend = Math.max(Math.abs(turn(far.h - o.h)), Math.abs(turn(p.h - o.h))), fx = Math.sin(o.h), fz = Math.cos(o.h); let top = K.v * (1 - 0.68 * clamp(bend / 1.3, 0, 1)), block = 0;
      const ahead = (x, z, r, side, who) => { const dx = x - o.x, dz = z - o.z, f = dx * fx + dz * fz, c = Math.abs(dx * fz - dz * fx); if (f < 0 || f > K.l + r + 15 || c > K.w + side + 0.3) return; const gap = f - K.l - r - 1.2, lim = Math.max(0, gap * 0.7); if (lim < top) { top = lim; if (lim < 0.4) block = who; } };
      ahead(P.x, P.z, 1.1, 1, 'P'); if (o.go <= 0) for (const q of L) { if (q === o || Math.abs(q.x - o.x) > 24 || Math.abs(q.z - o.z) > 24) continue; const c = Math.abs(Math.cos(q.h - o.h)), s = Math.abs(Math.sin(q.h - o.h)), long = c * q.K.l + s * q.K.w, side = c * q.K.w + s * q.K.l; ahead(q.x, q.z, long, side, c > 0.8 && Math.cos(q.h - o.h) > 0 ? 'Q' : 'V'); // Q = a queue in the same lane: wait, never squeeze
        if (s > 0.5 && q.v > 0.5 && (q.id < o.id || o.v < 0.5)) for (const t of [0.7, 1.4, 2.1]) ahead(q.x + Math.sin(q.h) * q.v * t, q.z + Math.cos(q.h) * q.v * t, long, side, 'V'); } // at a crossing the newer vehicle gives way
      for (const q of this.W.folk || []) if (!q.still && !q.off_ && Math.abs(q.x - o.x) < 20 && Math.abs(q.z - o.z) < 20) ahead(q.x, q.z, 0.25, 0.25, 'W'); // people crossing go first
      o.go -= dt;
      o.wait = o.v < 0.3 ? o.wait + dt : 0; if (block === 'V' && o.wait > 7 + o.id % 5) { if (Math.hypot(o.x - P.x, o.z - P.z) > 60 || (o.x - P.x) * Math.sin(P.h) + (o.z - P.z) * Math.cos(P.h) < -8) o.dead = 1; else o.go = 1.6; o.wait = 0; } // stuck behind each other: leave if nobody looks, else squeeze past
      if (block === 'P' && o.wait > 1.6 && K.l > 0.92) { o.wait = -4; this.honk = 1; }
      o.v += clamp(top - o.v, -9 * dt, 2.2 * dt); const dh = clamp(turn(Math.atan2(p.x - o.x, p.z - o.z) - o.h), -0.9, 0.9); o.h += dh * Math.min(1, dt * (0.6 + o.v * (K.l > 3 ? 0.34 : 0.5))); o.x += Math.sin(o.h) * o.v * dt; o.z += Math.cos(o.h) * o.v * dt; o.spin += o.v * dt / (K.l > 3 ? 0.48 : 0.3); o.lean = K.l < 1 ? (o.lean || 0) + (clamp(-dh * o.v * 0.09, -0.3, 0.3) - (o.lean || 0)) * Math.min(1, dt * 4) : 0;
    }
    if (this.honk && this.horn) this.horn(); this.draw();
  }
  draw() {
    let nb = 0; const n = {}, A = this.lampAt.array; A.fill(-999); for (const k in KINDS) n[k] = 0; const { motors, crowd } = this.W.life, cam = uni.cam.value;
    this.list.forEach((o, i) => { const m = this.kinds[o.kind], j = n[o.kind]++, K = o.K, name = o.kind === 'car' ? CARS[o.id * 3 % 8] : o.kind === 'rickshaw' ? 'auto' : o.kind, lamps = motors.lamps[name] || TWO, dist = Math.hypot(o.x - cam.x, o.z - cam.z), fx = Math.sin(o.h), fz = Math.cos(o.h), y = this.W.heightAt(o.x, o.z) + this.W.bumpAt(o.x, o.z) * 0.6; M.makeRotationFromEuler(E.set(0, o.h, o.lean, 'YXZ')).setPosition(o.x, y, o.z); (o.m ||= new THREE.Matrix4()).copy(M); if (m) { m.setMatrixAt(j, M); m.setColorAt(j, C.set(o.col)); m.spin.setX(j, o.spin); crowd.ride(o.kind === 'cycleRider' ? 'pedal' : 'scoot', M, o.id, o.spin * 0.4 / 6.2832 % 1, dist); } else { motors.draw(name, M, C.set(o.col), o.spin * (K.l > 3 ? 0.48 : 0.3), dist); if (o.kind === 'rickshaw') crowd.ride('auto', M, o.id, 0, dist); } if (o.kind === 'cycleRider') return;
      M.makeRotationY(o.h).setPosition(o.x + fx * K.l, y, o.z + fz * K.l); this.beam.setMatrixAt(nb++, M);
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([f, e], q) => { const [w, up, at] = lamps[f > 0 ? 0 : 1], d = at + f * 0.08; A.set([o.x + fx * d + fz * w * e, y + up, o.z + fz * d - fx * w * e], (i * 4 + q) * 3); }); });
    for (const k in this.kinds) { const m = this.kinds[k]; m.count = n[k]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.spin.needsUpdate = true; } this.lampAt.needsUpdate = this.beam.instanceMatrix.needsUpdate = true; this.beam.count = nb;
  }
}
const E = new THREE.Euler();
