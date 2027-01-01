// How the motorcycle rides, and its sound. The model is in bike-model.js.
import { clamp, lerp, closest } from './geo.js';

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
    for (const o of this.w.movers || []) { // moving vehicles: circles along their length
      if (Math.abs(o.x - this.x) > 7 || Math.abs(o.z - this.z) > 7) continue; const fx = Math.sin(o.h), fz = Math.cos(o.h), r = o.K.w + 0.35, n = Math.max(0, o.K.l - o.K.w); const t = clamp((this.x - o.x) * fx + (this.z - o.z) * fz, -n, n), dx = this.x - o.x - fx * t, dz = this.z - o.z - fz * t, d = Math.hypot(dx, dz); if (d < r + 0.25 && d > 1e-5) { this.push(dx / d, dz / d, r + 0.25 - d); if (o.v > 1 && o.v > this.v) o.v *= 0.5; } }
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
  chirp(f, to, len, vol, at = 0, pan = 0) { const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.25); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  nature(dt, night, rain) { // birds by day, crickets at night, both quiet in rain. All sounds are made here, there are no recordings
    const c = this.c; if (!c) return; if (!this.cg) { const o = c.createOscillator(), am = c.createGain(), l = c.createOscillator(), d = c.createGain(); this.cg = c.createGain(); this.cg.gain.value = 0; o.frequency.value = 4300; am.gain.value = 0.5; l.type = 'square'; l.frequency.value = 17; d.gain.value = 0.5; l.connect(d).connect(am.gain); o.connect(am).connect(this.cg).connect(this.out); o.start(); l.start(); this.birdT = 2; }
    this.cg.gain.setTargetAtTime(night * (1 - rain) * 0.014 * (Math.sin(c.currentTime * 1.9) > -0.3 ? 1 : 0), c.currentTime, 0.08); if ((this.birdT -= dt) > 0) return; this.birdT = 1.2 + Math.random() * 5; if (night > 0.4 || rain > 0.3) return;
    const pan = Math.random() * 1.6 - 0.8, near = 0.02 + Math.random() * 0.05; if (Math.random() < 0.25) for (let i = 0; i < 4; i++) { this.chirp(820 + i * 45, 1250 + i * 60, 0.32, near, i * 0.62, pan); } else for (let i = 0, n = 2 + Math.random() * 5 | 0, f = 2600 + Math.random() * 1900; i < n; i++) this.chirp(f, f * (0.75 + Math.random() * 0.6), 0.06 + Math.random() * 0.07, near, i * (0.11 + Math.random() * 0.05), pan); // a rising call like a koel, or a quick row of chirps
  }
  horn() { this.tone([410, 515], 0.45, 'square', 0.12); }
  win() { this.tone([523, 659, 784, 1047], 0.5, 'triangle', 0.25, 0.1); }
  bump(f) { this.tone([62, 47], 0.22, 'sawtooth', Math.min(0.5, f * 0.04)); }
  volume(v) { if (this.out) this.out.gain.setTargetAtTime(v * 0.7, this.c.currentTime, 0.05); }
  pause(p) { if (this.c) p ? this.c.suspend() : this.c.resume(); }
}
