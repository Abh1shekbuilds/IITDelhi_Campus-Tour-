// Small geometry helpers. World units are metres: +x east, +z south, y up.
import * as THREE from 'three';

export const pairs = f => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Seeded random numbers: every player gets the same trees.
export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function inPoly(x, z, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}

export function closest(x, z, s) { // closest point on a segment {ax,az,bx,bz}
  const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz;
  const t = L ? clamp(((x - s.ax) * dx + (z - s.az) * dz) / L, 0, 1) : 0;
  const px = s.ax + dx * t, pz = s.az + dz * t;
  return { x: px, z: pz, t, d: Math.hypot(x - px, z - pz) };
}

export function cross(a, b) { // where two segments cross, as t along a; -1 if they do not
  const rx = a.bx - a.ax, rz = a.bz - a.az, sx = b.bx - b.ax, sz = b.bz - b.az, d = rx * sz - rz * sx;
  if (Math.abs(d) < 1e-9) return -1;
  const t = ((b.ax - a.ax) * sz - (b.az - a.az) * sx) / d, u = ((b.ax - a.ax) * rz - (b.az - a.az) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}

// Spatial grid: lets the game test 10 nearby walls and not all 6,000.
export class Grid {
  constructor(size = 16) { this.size = size; this.cells = new Map(); this.mark = 0; }
  key(i, j) { return i * 100003 + j; }
  add(o, x0, z0, x1, z1) {
    const s = this.size; o._m = 0;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) {
      const k = this.key(i, j); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(o);
    }
  }
  seg(o) { this.add(o, Math.min(o.ax, o.bx), Math.min(o.az, o.bz), Math.max(o.ax, o.bx), Math.max(o.az, o.bz)); }
  near(x, z, r, fn) {
    const s = this.size, m = ++this.mark;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) {
      const c = this.cells.get(this.key(i, j)); if (c) for (const o of c) if (o._m !== m) { o._m = m; if (fn(o) === true) return true; }
    }
    return false;
  }
}

const tmp = new THREE.Color(), paints = new Map();
const paint = c => { if (typeof c !== 'string') return tmp.set(c).toArray(); let k = paints.get(c); if (!k) paints.set(c, k = tmp.set(c).toArray()); return k; }; // each colour name is worked out once
const NONE = new Float32Array(0), grow = (a, n) => { const b = new a.constructor(n); b.set(a); return b; }, UV = [0, 0, 1, 0, 1, 1, 0, 1];
// Collects coloured quads, boxes and prisms into one mesh, so hundreds of parts cost one draw call.
export class Geo {
  // w = two extra wall numbers for each point. The other lists are typed buffers that double when full: the campus has almost 5 million points.
  constructor() { this.w = []; this.p = this.n = this.u = this.c = NONE; this.i = new Uint32Array(0); this.v = this.k = 0; } // v = points, k = index entries used
  get empty() { return !this.k; }
  room(v, k) {
    if ((this.v + v) * 3 > this.p.length) { const n = Math.max(32, this.v * 2, this.v + v); this.p = grow(this.p, n * 3); this.n = grow(this.n, n * 3); this.c = grow(this.c, n * 3); this.u = grow(this.u, n * 2); }
    if (this.k + k > this.i.length) this.i = grow(this.i, Math.max(48, this.k * 2, this.k + k));
  }
  put(x, y, z, nx, ny, nz, s, t, c) { const o = this.v++, q = o * 3, h = o * 2; this.p[q] = x; this.p[q + 1] = y; this.p[q + 2] = z; this.n[q] = nx; this.n[q + 1] = ny; this.n[q + 2] = nz; this.c[q] = c[0]; this.c[q + 1] = c[1]; this.c[q + 2] = c[2]; this.u[h] = s; this.u[h + 1] = t; }
  tri(a, b, c) { this.i[this.k++] = a; this.i[this.k++] = b; this.i[this.k++] = c; }
  quad(a, b, c, d, col, uv, col2) {
    this.room(4, 6); const o = this.v, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], e = d[0] === a[0] && d[1] === a[1] && d[2] === a[2] ? c : d, vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]; // d = a makes a triangle
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const lo = paint(col), hi = col2 ? paint(col2) : lo, t = uv || UV;
    this.put(a[0], a[1], a[2], nx, ny, nz, t[0], t[1], lo); this.put(b[0], b[1], b[2], nx, ny, nz, t[2], t[3], lo); this.put(c[0], c[1], c[2], nx, ny, nz, t[4], t[5], hi); this.put(d[0], d[1], d[2], nx, ny, nz, t[6], t[7], hi);
    this.tri(o, o + 1, o + 2); this.tri(o, o + 2, o + 3);
  }
  // Box: centre x,z; bottom y0; sizes; (ux,uz) is the direction of its local x side.
  box(x, y0, z, sx, sy, sz, col, ux = 1, uz = 0) {
    const hx = sx / 2, hz = sz / 2, P = (a, y, b) => [x + ux * a - uz * b, y0 + y, z + uz * a + ux * b];
    const A = P(-hx, 0, hz), B = P(hx, 0, hz), C = P(hx, 0, -hz), D = P(-hx, 0, -hz), E = P(-hx, sy, hz), F = P(hx, sy, hz), G = P(hx, sy, -hz), H = P(-hx, sy, -hz);
    this.quad(A, B, F, E, col); this.quad(B, C, G, F, col); this.quad(C, D, H, G, col); this.quad(D, A, E, H, col); this.quad(E, F, G, H, col); this.quad(D, C, B, A, col);
  }
  // Vertical wall around a ring (outer rings face out, holes face in).
  wall(r, y0, y1, col, col2) { r.forEach((b, i) => { const a = r[(i || r.length) - 1]; this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], col, null, col2); }); }
  cap(rings, y, col, down) {
    const v = rings.map(r => r.map(p => new THREE.Vector2(p[0], p[1]))), all = rings.flat(), o = this.v, k = paint(col), faces = THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)); this.room(all.length, faces.length * 3);
    for (const p of all) this.put(p[0], y, p[1], 0, down ? -1 : 1, 0, p[0] / 6, p[1] / 6, k);
    for (const [a, b, c] of faces) {
      const s = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[c][0] - all[a][0]) * (all[b][1] - all[a][1]);
      (s > 0) !== !!down ? this.tri(o + a, o + c, o + b) : this.tri(o + a, o + b, o + c);
    }
  }
  prism(rings, y0, y1, col, top) { for (const r of rings) this.wall(r, y0, y1, col); this.cap(rings, y1, top || col); }
  build() {
    const g = new THREE.BufferGeometry(), V = this.v, f = (a, n) => new THREE.BufferAttribute(a.slice(0, V * n), n), ix = this.i.subarray(0, this.k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3));
    if (this.w.length) g.setAttribute('wall', new THREE.Float32BufferAttribute(this.w, 2));
    g.setIndex(new THREE.BufferAttribute(V > 65535 ? ix.slice() : new Uint16Array(ix), 1));
    return g;
  }
}

export const circle = (x, z, r, n = 24, hole) => Array.from({ length: n }, (_, i) => { const a = (hole ? -1 : 1) * i / n * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
export function inset(r, d) { // move every edge of a ring inwards by d (negative = outwards)
  return r.map((p, i) => {
    const a = r[(i || r.length) - 1], b = r[(i + 1) % r.length];
    const n1 = norm(p[1] - a[1], a[0] - p[0]), n2 = norm(b[1] - p[1], p[0] - b[0]), k = d / Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] - (n1[0] + n2[0]) * k, p[1] - (n1[1] + n2[1]) * k];
  });
}
const norm = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
