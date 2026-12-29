// The motorcycle: its model, how it rides, and its sound.
import * as THREE from 'three';
import { clamp, lerp, closest } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export function bikeModel() {
  const mat = (color, roughness = 0.5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const red = new THREE.MeshPhysicalMaterial({ color: '#8f1512', roughness: 0.38, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 }), amber = new THREE.MeshStandardMaterial({ color: '#d77a10', emissive: '#ff8a10', emissiveIntensity: 0.25, roughness: 0.3 }), dialM = new THREE.MeshStandardMaterial({ map: dial(), emissive: '#fff', emissiveIntensity: 0.12, roughness: 0.25 }); dialM.emissiveMap = dialM.map; const mirror = mat('#dfe5ea', 0.02, 1), steel = mat('#c9ccd0', 0.16, 1), black = mat('#1b1c1f', 0.6, 0.2), rubber = mat('#141415', 0.95), seat = mat('#3a2a20', 0.8), denim = mat('#33466b', 0.9), shirt = mat('#e9e4d6', 0.9), bag = mat('#1f6b57', 0.85), skin = mat('#9a6a48', 0.7), helm = mat('#f2c21b', 0.2, 0.1), visor = mat('#11161c', 0.05, 0.8);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const put = (g, m, p, parent = body, s) => { const o = new THREE.Mesh(g, m); o.position.copy(p); if (s) o.scale.copy(s); o.castShadow = true; parent.add(o); return o; };
  const limb = (a, b, r, m, parent = body, r2 = r) => { const d = b.clone().sub(a), o = put(new THREE.CylinderGeometry(r2, r, d.length(), 10), m, a.clone().add(b).multiplyScalar(0.5), parent); o.quaternion.setFromUnitVectors(UP, d.normalize()); return o; };
  const ball = (p, r, m, s, parent = body) => put(new THREE.SphereGeometry(r, 18, 14), m, p, parent, s);
  const wheel = (parent, z, y) => {
    const w = new THREE.Group(); w.position.set(0, y, z); parent.add(w); const t = put(new THREE.TorusGeometry(0.265, 0.062, 12, 30), rubber, V(0, 0, 0), w); t.rotation.y = Math.PI / 2; const r = put(new THREE.TorusGeometry(0.215, 0.016, 8, 30), steel, V(0, 0, 0), w); r.rotation.y = Math.PI / 2;
    for (let i = 0; i < 14; i++) { const a = i / 7 * Math.PI, q = i % 2 ? 0.03 : -0.03; limb(V(q, 0, 0), V(0, Math.sin(a) * 0.21, Math.cos(a) * 0.21), 0.004, steel, w); }
    const h = put(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), steel, V(0, 0, 0), w); h.rotation.z = Math.PI / 2; const d = put(new THREE.RingGeometry(0.075, 0.13, 28).rotateY(Math.PI / 2), steel, V(0.062, 0, 0), w); const d2 = put(new THREE.RingGeometry(0.075, 0.13, 28).rotateY(-Math.PI / 2), steel, V(0.058, 0, 0), w); for (let i = 0; i < 46; i++) { const a = i / 23 * Math.PI, q = put(new THREE.BoxGeometry(i % 2 ? 0.05 : 0.034, 0.012, 0.024), rubber, V(i % 2 ? 0.02 : -0.026, Math.sin(a) * 0.326, Math.cos(a) * 0.326), w); q.rotation.x = -a + Math.PI / 2; } return w;
  };
  const R = 0.327, rear = wheel(body, -0.68, R);
  // frame, engine, tank, seat
  limb(V(0, 0.92, 0.42), V(0, 0.42, 0.28), 0.028, black); limb(V(0, 0.9, 0.4), V(0, 0.72, -0.5), 0.028, black); for (const s of [-1, 1]) { limb(V(s * 0.09, 0.42, -0.1), V(s * 0.09, R, -0.68), 0.022, black); limb(V(s * 0.13, 0.72, -0.5), V(s * 0.11, R + 0.02, -0.68), 0.026, steel); limb(V(s * 0.1, 0.4, 0.28), V(s * 0.1, 0.36, -0.2), 0.022, black); }
  put(new THREE.BoxGeometry(0.26, 0.24, 0.42), black, V(0, 0.44, 0.04)); for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(0.27 - i * 0.008, 0.014, 0.24), steel, V(0, 0.575 + i * 0.03, 0.12)); put(new THREE.CylinderGeometry(0.09, 0.09, 0.19, 14), steel, V(0, 0.64, 0.12)); const cs = put(new THREE.CylinderGeometry(0.105, 0.105, 0.31, 18), steel, V(0, 0.42, -0.06)); cs.rotation.z = Math.PI / 2;
  ball(V(0, 0.89, 0.17), 0.2, red, V(0.82, 0.72, 1.5)); ball(V(0, 0.99, 0.2), 0.04, steel, V(1, 0.5, 1)); put(new THREE.BoxGeometry(0.29, 0.07, 0.62), seat, V(0, 0.84, -0.36)); ball(V(0, 0.86, -0.64), 0.145, seat, V(1, 0.42, 1)); for (const s of [-1, 1]) { put(new THREE.BoxGeometry(0.03, 0.2, 0.26), red, V(s * 0.14, 0.68, -0.26)); ball(V(s * 0.155, 0.9, 0.22), 0.055, steel, V(0.35, 1, 1.5)); }
  const fender = (parent, z, y, a0, len, m) => { const f = put(new THREE.TorusGeometry(0.35, 0.075, 6, 16, len), m, V(0, y, z), parent, V(1, 1, 0.9)); f.rotation.set(0, Math.PI / 2, 0); f.rotation.z = a0; f.rotation.order = 'YXZ'; return f; };
  fender(body, -0.68, R + 0.03, 0.15, 2.3, red); const tail = put(new THREE.BoxGeometry(0.13, 0.07, 0.05), new THREE.MeshStandardMaterial({ color: '#ff2a1c', emissive: '#ff1d10', emissiveIntensity: 0.6 }), V(0, 0.72, -0.98)); put(new THREE.BoxGeometry(0.2, 0.13, 0.01), mat('#f4f4ef'), V(0, 0.58, -1));
  const ex = [V(0.09, 0.6, 0.24), V(0.13, 0.42, 0.33), V(0.17, 0.28, 0.16), V(0.18, 0.29, -0.3), V(0.19, 0.34, -0.95)]; put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ex), 30, 0.026, 8), steel, V(0, 0, 0)); limb(V(0.185, 0.295, -0.35), V(0.2, 0.37, -1.02), 0.045, steel, body, 0.055);
  // steering part
  const front = new THREE.Group(), rake = 0.44; front.position.set(0, 0.95, 0.42); body.add(front); const fk = new THREE.Group(); front.add(fk); fk.position.set(0, -0.95, -0.42); const axle = V(0, R, 0.74), top = V(0, 1.0, 0.44);
  for (const s of [-1, 1]) { limb(axle.clone().setX(s * 0.085), top.clone().setX(s * 0.085), 0.024, steel, fk); limb(V(s * 0.02, 1.03, 0.42), V(s * 0.3, 1.1, 0.33), 0.014, steel, fk); limb(V(s * 0.3, 1.1, 0.33), V(s * 0.4, 1.08, 0.22), 0.02, rubber, fk); limb(V(s * 0.27, 1.1, 0.34), V(s * 0.33, 1.27, 0.34), 0.007, steel, fk); ball(V(s * 0.36, 1.3, 0.345), 0.064, black, V(1, 0.75, 0.35), fk); const mr = put(new THREE.CircleGeometry(0.055, 20).scale(1, 0.75, 1), mirror, V(s * 0.36, 1.3, 0.318), fk); mr.rotation.y = Math.PI; limb(V(s * 0.09, 0.93, 0.55), V(s * 0.19, 0.93, 0.55), 0.008, black, fk); ball(V(s * 0.21, 0.93, 0.555), 0.028, amber, V(1.2, 1, 1), fk); limb(V(s * 0.05, 0.68, -0.96), V(s * 0.15, 0.68, -0.98), 0.008, black); ball(V(s * 0.17, 0.68, -0.985), 0.026, amber, V(1.2, 1, 1)); limb(V(s * 0.085, 0.62, 0.62), V(s * 0.085, 0.86, 0.5), 0.034, black, fk); limb(V(s * 0.12, 0.36, 0.02), V(s * 0.24, 0.35, 0.02), 0.016, rubber); }
  const fw = wheel(fk, 0.74, R); fender(fk, 0.74, R + 0.02, 0.45, 1.9, red); const hl = put(new THREE.CylinderGeometry(0.095, 0.07, 0.13, 20), black, V(0, 0.98, 0.58), fk); hl.rotation.x = Math.PI / 2; const lens = put(new THREE.CircleGeometry(0.085, 20), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff3d0', emissiveIntensity: 0.5 }), V(0, 0.98, 0.648), fk); for (const s of [-1, 1]) { const g = put(new THREE.CylinderGeometry(0.052, 0.045, 0.05, 20), black, V(s * 0.058, 1.1, 0.44), fk); g.rotation.x = -0.75; const f = put(new THREE.CircleGeometry(0.045, 24).rotateX(-Math.PI / 2).rotateY(Math.PI), dialM, V(s * 0.058, 1.12, 0.422), fk); f.rotation.x = -0.75; } limb(V(0.02, 1.03, 0.42), V(0.1, 0.7, 0.3), 0.009, black, fk); limb(V(-0.03, 1.03, 0.42), V(-0.1, 0.62, 0.7), 0.007, black, fk); limb(V(-0.12, 0.4, -0.08), V(-0.115, 0.34, -0.68), 0.02, black); limb(V(-0.12, 0.47, -0.08), V(-0.115, 0.36, -0.66), 0.008, steel);
  // rider
  const rider = new THREE.Group(); body.add(rider); const hip = V(0, 0.95, -0.3), chest = V(0, 1.4, -0.12), neck = V(0, 1.5, -0.08);
  limb(hip, chest, 0.16, shirt, rider, 0.19); ball(chest, 0.195, shirt, V(1.08, 0.75, 0.8), rider); ball(hip, 0.17, denim, V(1.05, 0.7, 1), rider); limb(neck, V(0, 1.58, -0.05), 0.055, skin, rider);
  const head = new THREE.Group(); head.position.set(0, 1.68, -0.02); rider.add(head); ball(V(0, 0, 0), 0.145, helm, V(1, 1.05, 1.12), head); ball(V(0, 0.005, 0.035), 0.135, visor, V(0.95, 0.5, 1.03), head); 
  for (const s of [-1, 1]) { const knee = V(s * 0.21, 0.82, 0.16), foot = V(s * 0.2, 0.4, -0.12), sh = V(s * 0.2, 1.42, -0.1), el = V(s * 0.36, 1.2, 0.08), hand = V(s * 0.37, 1.1, 0.25); limb(hip.clone().setX(s * 0.09), knee, 0.085, denim, rider, 0.07); ball(knee, 0.072, denim, V(1, 1, 1), rider); limb(knee, foot, 0.065, denim, rider, 0.045); put(new THREE.BoxGeometry(0.09, 0.08, 0.25), black, foot.clone().add(V(0, -0.04, 0.06)), rider); limb(sh, el, 0.062, shirt, rider, 0.05); ball(el, 0.05, shirt, V(1, 1, 1), rider); limb(el, hand, 0.045, skin, rider, 0.036); ball(hand, 0.048, black, V(1, 1, 1), rider); }
  const bp = put(new THREE.BoxGeometry(0.3, 0.42, 0.17), bag, V(0, 1.24, -0.4), rider); bp.rotation.x = 0.35; const bq = put(new THREE.BoxGeometry(0.24, 0.2, 0.07), bag, V(0, 1.14, -0.52), rider); bq.rotation.x = 0.35;
  const lamp = new THREE.SpotLight('#ffe9c0', 0, 70, 0.5, 0.6, 1.2); lamp.position.set(0, 1, 0.7); lamp.target.position.set(0, -0.6, 14); body.add(lamp, lamp.target);
  for (const g of [body, fk, fw, rear, rider, head]) mergeGroup(g);
  return { root, body, front, fw, rear, rider, head, lamp, lens: lens.material, tail: tail.material };
}

function dial() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 128, 128); g.translate(64, 64); g.strokeStyle = '#e9ecec'; for (let i = 0; i <= 24; i++) { const a = 2.36 + i / 24 * 4.71; g.lineWidth = i % 4 ? 1.5 : 3.5; g.beginPath(); g.moveTo(Math.cos(a) * (i % 4 ? 50 : 45), Math.sin(a) * (i % 4 ? 50 : 45)); g.lineTo(Math.cos(a) * 57, Math.sin(a) * 57); g.stroke(); } g.strokeStyle = '#ff4a26'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(-30, 26); g.stroke(); g.fillStyle = '#ff4a26'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function mergeGroup(group) { // one mesh per material: about 20 draw calls for the whole bike, down from about 250
  const by = new Map(); for (const o of [...group.children]) if (o.isMesh) { o.updateMatrix(); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); }
  for (const [m, list] of by) { const P = [], N = [], U = [], nm = new THREE.Matrix3(), v = V(0, 0, 0); for (const o of list) { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; nm.getNormalMatrix(o.matrix); const flip = o.matrix.determinant() < 0; for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); } group.remove(o); o.geometry.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; group.add(q); }
}

// How far the bike tips over in a turn. This is only for show: steering does not read it.
// A held key always asks for the tightest turn (8.6 m/s2 sideways), which would mean 41 degrees. Campus riding looks right at 25.
const MAX_LEAN = 25 * Math.PI / 180, LEAN_SHARE = MAX_LEAN / Math.atan(8.6 / 9.81), LEAN_PACE = 8; // pace 8: nearly full lean after about half a second
export const TREAD = 0.045; // metres from the middle of the tyre to the edge of its tread

export class Rider {
  constructor(world) { this.w = world; this.x = 0; this.z = 0; this.h = 0; this.v = 0; this.steer = 0; this.lean = 0; this.leanV = 0; this.pitch = 0; this.hit = 0; this.spin = 0; this.surface = 'road'; this.dist = 0; }
  place(x, z, h) { this.x = x; this.z = z; this.h = h; this.v = this.steer = this.lean = this.leanV = 0; }
  update(dt, k) { let t = Math.min(dt, 0.1); while (t > 1e-6) { const s = Math.min(t, 1 / 120); this.step(s, k); t -= s; } }
  step(dt, k) {
    const max = (k.boost ? 33 : 21) * (this.surface === 'grass' ? 0.55 : 1), a = this.v; // metres per second: 21 = 76 km/h
    if (k.brake || (k.back && this.v > 0.4)) this.v = Math.max(0, this.v - (k.brake ? 15 : 11) * dt);
    else if (k.back) this.v = Math.max(-2.6, this.v - 4 * dt);
    else if (k.gas) this.v += (this.v < max ? (k.boost ? 10 : 7.5) * (1 - Math.max(0, this.v) / max * 0.82) : -5) * dt;
    if (!k.gas && !k.back) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), (0.9 + Math.abs(this.v) * 0.09) * dt);
    if (this.v > max) this.v -= 6 * dt;
    // Steering gets gentler with speed, so side force stays under about 1 g, like a real bike.
    const lim = Math.min(0.62, Math.atan(1.42 * 8.6 / Math.max(1, this.v * this.v))), want = k.turn * lim;
    this.steer += clamp(want - this.steer, -2.6 * dt, 2.6 * dt) * (Math.abs(want) < Math.abs(this.steer) ? 1.6 : 1); this.steer = clamp(this.steer, -0.62, 0.62);
    const yaw = this.v / 1.42 * Math.tan(this.steer); this.h -= yaw * dt; // turn right = heading goes down
    this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt; this.dist += Math.abs(this.v) * dt; this.spin += this.v / 0.327 * dt;
    const tip = clamp(Math.atan(this.v * yaw / 9.81) * LEAN_SHARE, -MAX_LEAN, MAX_LEAN); // a spring without overshoot: starts gently, settles gently
    this.leanV += ((tip - this.lean) * LEAN_PACE * LEAN_PACE - this.leanV * 2 * LEAN_PACE) * dt; this.lean += this.leanV * dt;
    this.pitch = lerp(this.pitch, clamp((this.v - a) / dt * -0.006, -0.05, 0.08), 1 - Math.exp(-7 * dt));
    this.collide();
  }
  push(nx, nz, depth) { // move out of an obstacle and lose the speed that was going into it
    this.x += nx * depth; this.z += nz * depth; const fx = Math.sin(this.h), fz = Math.cos(this.h), into = -(fx * nx + fz * nz) * Math.sign(this.v || 1); if (into <= 0) return;
    const f = Math.abs(this.v) * into; if (f > 2.5) this.hit = Math.max(this.hit, f); this.v *= Math.max(0, 1 - into * 1.15); if (f > 5 && into > 0.75) this.v = -Math.min(2.2, f * 0.12);
    const t = Math.sign(fx * -nz + fz * nx) || 1; if (into < 0.92) { const th = Math.atan2(-nz * t, nx * t), d = Math.atan2(Math.sin(th - this.h), Math.cos(th - this.h)); this.h += d * 0.12; }
  }
  collide() {
    for (const o of [0.75, -0.7]) {
      const at = () => [this.x + Math.sin(this.h) * o, this.z + Math.cos(this.h) * o], R = 0.42;
      let [x, z] = at(); this.w.walls.near(x, z, 1, s => { const c = closest(x, z, s); if (c.d < R && c.d > 1e-5) { this.push((x - c.x) / c.d, (z - c.z) / c.d, R - c.d); [x, z] = at(); } });
      this.w.posts.near(x, z, 1.5, p => { const d = Math.hypot(x - p.x, z - p.z), m = R + p.r; if (d < m && d > 1e-5) { this.push((x - p.x) / d, (z - p.z) / d, m - d); [x, z] = at(); } });
    }
    const [x0, z0, x1, z1] = this.w.box, m = 60, x = clamp(this.x, x0 + m, x1 - m), z = clamp(this.z, z0 + m, z1 - m); if (x !== this.x || z !== this.z) { this.x = x; this.z = z; this.v *= 0.96; this.edge = true; } else this.edge = false;
  }
  feel() { let on = 'grass'; this.w.roads.near(this.x, this.z, 9, s => { if (closest(this.x, this.z, s).d < s.r.w / 2 + 0.6) { on = 'road'; return true; } }); if (on === 'grass' && this.w.cover(this.x, this.z) === 1) on = 'road'; return this.surface = on; }
}

export class Sound {
  start() {
    if (this.c) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), g = this.out = c.createGain(); g.gain.value = 0.5; g.connect(c.destination);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.eg = c.createGain(); this.eg.gain.value = 0; this.lp.connect(this.eg).connect(g); this.o = ['sawtooth', 'square', 'triangle'].map((t, i) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = [0.35, 0.22, 0.6][i]; o.connect(a).connect(this.lp); o.start(); return o; });
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = n; s.loop = true; this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.Q.value = 0.6; this.ng = c.createGain(); this.ng.gain.value = 0; s.connect(this.nf).connect(this.ng).connect(g); s.start();
  }
  update(v, gas, grass, on) {
    if (!this.c) return; const t = this.c.currentTime, s = Math.abs(v), gears = [0, 6, 11, 16, 22, 40]; let i = 1; while (s > gears[i]) i++; const rpm = 0.28 + 0.72 * (s - gears[i - 1]) / (gears[i] - gears[i - 1]) * (i > 1 ? 0.8 : 1) + (i > 1 ? 0.12 : 0), f = 26 + rpm * 62;
    this.o.forEach((o, k) => o.frequency.setTargetAtTime(f * [1, 2.01, 0.5][k], t, 0.06)); this.lp.frequency.setTargetAtTime(240 + rpm * 900 + (gas ? 500 : 0), t, 0.08); this.eg.gain.setTargetAtTime(on ? (gas ? 0.3 : 0.15) : 0, t, 0.1); this.nf.frequency.setTargetAtTime(grass ? 260 : 500 + s * 34, t, 0.1); this.ng.gain.setTargetAtTime(on ? Math.min(0.3, s * (grass ? 0.03 : 0.009)) : 0, t, 0.1);
  }
  tone(fs, len, type = 'triangle', vol = 0.25, gap = 0) { if (!this.c) return; fs.forEach((f, i) => { const t = this.c.currentTime + i * gap, o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.05); }); }
  rainLevel(k) { if (!this.c) return; if (!this.rg) { const n = this.c.createBuffer(1, this.c.sampleRate * 2, this.c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(); s.buffer = n; s.loop = true; f.type = 'highpass'; f.frequency.value = 1800; this.rg = this.c.createGain(); this.rg.gain.value = 0; s.connect(f).connect(this.rg).connect(this.out); s.start(); } this.rg.gain.setTargetAtTime(k * 0.09, this.c.currentTime, 0.4); }
  horn() { this.tone([410, 515], 0.45, 'square', 0.12); }
  win() { this.tone([523, 659, 784, 1047], 0.5, 'triangle', 0.25, 0.1); }
  bump(f) { this.tone([62, 47], 0.22, 'sawtooth', Math.min(0.5, f * 0.04)); }
  mute(m) { if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.c.currentTime, 0.05); }
}
