// The motorcycle and its rider. Front is +z, the ground is y = 0, sizes are in metres.
// Parts that share a finish are merged into one mesh with vertex colours, so the detail costs few draw calls.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const AXLE = 0.327, FRONT = 0.74, REAR = -0.68; // wheel centres; main.js moves the wheels around these

// ---- shapes ---------------------------------------------------------------------------------------------------------
// Skin over a row of cross-sections [centre, half width vector, half height vector, squareness (2 = round, 5 = box)].
function loft(rows, n = 20) {
  const P = [], U = [], I = [], pw = (x, e) => Math.sign(x) * Math.abs(x) ** (2 / e);
  const cap = r => [r[0], r[1].clone().multiplyScalar(0.02), r[2].clone().multiplyScalar(0.02), r[3]], all = [cap(rows[0]), ...rows, cap(rows.at(-1))];
  all.forEach(([c, u, v, e = 2], i) => { for (let k = 0; k <= n; k++) { const a = k % n / n * TAU, p = c.clone().addScaledVector(u, pw(Math.cos(a), e)).addScaledVector(v, pw(Math.sin(a), e)); P.push(p.x, p.y, p.z); U.push(k / n, i / (all.length - 1)); } });
  for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + n + 1; I.push(a, a + 1, b + 1, a, b + 1, b); }
  let vol = 0; const at = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let i = 0; i < I.length; i += 3) vol += at(I[i]).dot(at(I[i + 1]).cross(at(I[i + 2])));
  if (vol < 0) I.reverse(); // faces must look outwards
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal, q = V(0, 0, 0), w = V(0, 0, 0); for (let i = 0; i < all.length; i++) { const a = i * (n + 1), b = a + n; q.fromBufferAttribute(N, a).add(w.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); } // no seam
  return g;
}
// Limb or pipe through points; r(t) = radius from start to end; flat < 1 squashes it sideways.
function sweep(pts, r, { n = 14, m = 20, flat = 1 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts), f = c.computeFrenetFrames(m, false), R = typeof r === 'function' ? r : () => r;
  return loft(Array.from({ length: m + 1 }, (_, i) => { const t = i / m, k = R(t); return [c.getPointAt(t), f.normals[i].clone().multiplyScalar(k), f.binormals[i].clone().multiplyScalar(k * flat)]; }), n);
}
const block = (w, h, d, e = 5) => loft([[-1, 0.8], [-0.8, 1], [0.8, 1], [1, 0.8]].map(([z, k]) => [V(0, 0, z * d / 2), V(w / 2 * k, 0, 0), V(0, h / 2 * k, 0), e]), 20); // box with soft edges
const coil = (len, r, wire, turns) => { const p = []; for (let i = 0; i <= turns * 10; i++) { const a = i / 10 * TAU; p.push(V(Math.cos(a) * r, i / (turns * 10) * len, Math.sin(a) * r)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), turns * 10, wire, 5); };
// Mudguard: a thin curved shell around the wheel, from angle a0 to a1 (0 = forward, 90 degrees = up).
function guard(R, half, deep, a0, a1) {
  const P = [], U = [], I = [], m = 30, n = 12; for (let i = 0; i <= m; i++) for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * i / m, f = (k / n - 0.5) * 2.7, end = Math.min(1, Math.min(i, m - i) / 2 + 0.75), r = R - deep * (1 - Math.cos(f)); P.push(half * Math.sin(f) / Math.sin(1.35) * end, Math.sin(a) * r, Math.cos(a) * r); U.push(k / n, i / m); }
  for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + n + 1; I.push(a, a + 1, b + 1, a, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (g.attributes.normal.getY(15 * (n + 1) + 6) < 0) { g.setIndex(I.reverse()); g.computeVertexNormals(); } return g;
}

// ---- pictures -------------------------------------------------------------------------------------------------------
function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const DIAL0 = 2.36, DIAL1 = 4.71, TOP = 120; // dial start angle, sweep, highest speed (km/h)
const dial = () => picture(256, 256, g => {
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#eef0ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 21px Arial';
  for (let i = 0; i <= 24; i++) { const a = DIAL0 + i / 24 * DIAL1, big = i % 4 === 0, x = Math.cos(a), y = Math.sin(a); g.lineWidth = big ? 6 : 2.5; g.beginPath(); g.moveTo(x * (big ? 94 : 102), y * (big ? 94 : 102)); g.lineTo(x * 115, y * 115); g.stroke(); if (big) g.fillText(i * 5, x * 74, y * 74); }
  g.font = '600 17px Arial'; g.fillText('km/h', 0, 46);
});
const plate = () => picture(256, 128, g => { g.fillStyle = '#f3f2ea'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#1a1a1a'; g.lineWidth = 6; g.strokeRect(8, 8, 240, 112); g.fillStyle = '#1a1a1a'; g.font = '800 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CAMPUS', 128, 68); });

const beamGlass = () => picture(256, 256, g => {
  const f = g.createRadialGradient(128, 128, 6, 128, 128, 128); f.addColorStop(0, '#ffffff'); f.addColorStop(0.16, '#f2ead2'); f.addColorStop(0.24, '#6f7579'); f.addColorStop(0.6, '#a9b0b4'); f.addColorStop(0.9, '#5b6165'); f.addColorStop(1, '#33383b'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  for (let x = 8; x < 256; x += 16) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, 0, 5, 256); g.fillStyle = 'rgba(20,26,30,.2)'; g.fillRect(x + 5, 0, 3, 256); } g.fillStyle = 'rgba(20,26,30,.35)'; g.fillRect(0, 150, 256, 3);
});

export function bikeModel() {
  const M = (o, K = THREE.MeshStandardMaterial) => new K({ vertexColors: true, ...o });
  const cloth = M({ roughness: 0.92 }), hard = M({ roughness: 0.5, metalness: 0.05 }), rubber = M({ roughness: 0.88 }), steel = M({ roughness: 0.2, metalness: 1 }), alloy = M({ roughness: 0.42, metalness: 0.85, anisotropy: 0.55 }, THREE.MeshPhysicalMaterial) /* brushed metal: highlights stretch across the grain */;
  const paint = M({ roughness: 0.36, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }, THREE.MeshPhysicalMaterial), shell = M({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }, THREE.MeshPhysicalMaterial), glass = M({ roughness: 0.06, metalness: 0.6 });
  const signal = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: '#d77a10', emissive: '#ff8a10', emissiveIntensity: 0.25, roughness: 0.3 })), lens = new THREE.MeshStandardMaterial({ map: beamGlass(), emissive: '#fff3d0', emissiveIntensity: 0.5, roughness: 0.08, metalness: 0.35 }), tail = new THREE.MeshStandardMaterial({ color: '#ff2a1c', emissive: '#ff1d10', emissiveIntensity: 0.6, roughness: 0.25 });
  const dialM = new THREE.MeshStandardMaterial({ map: dial(), emissive: '#fff', emissiveIntensity: 0.14, roughness: 0.25 }), plateM = new THREE.MeshStandardMaterial({ map: plate(), roughness: 0.6 }); dialM.emissiveMap = dialM.map;
  const RED = '#8f1512', CREAM = '#e6d9b8', CHROME = '#d2d5d8', GREY = '#8d9194', DARK = '#1b1c1f', TYRE = '#19191a', LEATHER = '#3a2a20', JACKET = '#c9c5b8', PANEL = '#2b3038', DENIM = '#2f4164', BAG = '#1f6b57', BAG2 = '#174f41', GLOVE = '#1c1b1b', HELMET = '#f2bd18';

  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const put = (g, m, c, p, parent = body, rot, s) => { const o = new THREE.Mesh(g, m); o.userData.c = c; if (p) o.position.copy(p); if (rot) o.rotation.set(...rot); if (s) o.scale.set(...s); parent.add(o); return o; };
  const rod = (a, b, r, m, c, parent = body, r2 = r, n = 12) => { const d = b.clone().sub(a), o = put(new THREE.CylinderGeometry(r2, r, d.length(), n), m, c, a.clone().add(b).multiplyScalar(0.5), parent); o.quaternion.setFromUnitVectors(UP, d.normalize()); return o; };
  const ball = (p, r, m, c, s, parent = body) => put(new THREE.SphereGeometry(r, 20, 14), m, c, p, parent, null, s);
  const disc = (p, r, w, m, c, parent = body, n = 28) => put(new THREE.CylinderGeometry(r, r, w, n), m, c, p, parent, [0, 0, Math.PI / 2]); // round face looks sideways
  const bolt = (p, r = 0.006, parent = body) => disc(p, r, 0.012, steel, CHROME, parent, 6);
  const wire = (pts, r, parent = body, c = DARK, m = rubber) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, r, 6), m, c, null, parent);

  // ---- wheels ---------------------------------------------------------------------------------------------------------
  const wheel = (parent, z) => {
    const w = new THREE.Group(); w.position.set(0, AXLE, z); parent.add(w); put(new THREE.TorusGeometry(0.265, 0.06, 16, 52), rubber, TYRE, null, w, [0, Math.PI / 2, 0]);
    put(new THREE.LatheGeometry([[0.205, -0.034], [0.226, -0.036], [0.229, -0.03], [0.21, -0.02], [0.205, 0], [0.21, 0.02], [0.229, 0.03], [0.226, 0.036], [0.205, 0.034], [0.198, 0], [0.205, -0.034]].map(p => new THREE.Vector2(...p)), 52), steel, CHROME, null, w, [0, 0, Math.PI / 2]);
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, q = i % 2 ? 0.032 : -0.032, b = a + (i % 4 < 2 ? 0.34 : -0.34); rod(V(q, Math.sin(b) * 0.036, Math.cos(b) * 0.036), V(q * 0.2, Math.sin(a) * 0.204, Math.cos(a) * 0.204), 0.0019, steel, CHROME, w, 0.0019, 4); }
    disc(V(0, 0, 0), 0.034, 0.1, alloy, GREY, w); for (const s of [-1, 1]) disc(V(s * 0.036, 0, 0), 0.046, 0.008, alloy, GREY, w); disc(V(0, 0, 0), 0.012, 0.17, steel, CHROME, w, 12);
    const ring = new THREE.Shape(); ring.absarc(0, 0, 0.13, 0, TAU); const hole = (x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, TAU, true); ring.holes.push(h); }; hole(0, 0, 0.082); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = 0.097 + (i % 3) * 0.009; hole(Math.cos(a) * r, Math.sin(a) * r, 0.0034); }
    put(new THREE.ExtrudeGeometry(ring, { depth: 0.004, bevelEnabled: false, curveSegments: 18 }), alloy, '#b9bdc0', V(0.054, 0, 0), w, [0, Math.PI / 2, 0]); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; rod(V(0.055, Math.sin(a) * 0.04, Math.cos(a) * 0.04), V(0.056, Math.sin(a + 0.2) * 0.088, Math.cos(a + 0.2) * 0.088), 0.006, alloy, '#2a2c2f', w, 0.005, 6); }
    for (let i = 0; i < 44; i++) for (const s of [-1, 0, 1]) { const a = (i + (s ? 0.5 : 0)) / 44 * TAU, r = s ? 0.3225 : 0.3262, o = put(new THREE.BoxGeometry(s ? 0.024 : 0.02, 0.011, s ? 0.024 : 0.034), rubber, '#222223', V(s * 0.03, Math.sin(a) * r, Math.cos(a) * r), w); o.rotation.set(-a + Math.PI / 2, s * 0.35, 0, 'XYZ'); }
    return w;
  };
  const rear = wheel(body, REAR);

  // ---- frame, engine, tank, seat --------------------------------------------------------------------------------------
  wire([V(0, 0.93, 0.4), V(0, 0.62, 0.33), V(0, 0.34, 0.24), V(0, 0.3, 0.05), V(0, 0.32, -0.2)], 0.021, body, DARK, hard); rod(V(0, 0.9, 0.4), V(0, 0.76, -0.2), 0.026, hard, DARK); rod(V(0, 0.76, -0.2), V(0, 0.36, -0.22), 0.022, hard, DARK); rod(V(0, 0.86, 0.45), V(0, 1.01, 0.385), 0.034, hard, DARK);
  for (const s of [-1, 1]) {
    rod(V(s * 0.085, 0.37, -0.2), V(s * 0.092, AXLE, REAR), 0.019, hard, DARK); rod(V(s * 0.08, 0.76, -0.2), V(s * 0.105, 0.77, -0.78), 0.015, hard, DARK); disc(V(s * 0.095, AXLE, REAR), 0.02, 0.025, steel, CHROME, body, 6);
    const lo = V(s * 0.125, AXLE + 0.045, REAR + 0.02), hi = V(s * 0.125, 0.75, -0.55), d = hi.clone().sub(lo); rod(lo, lo.clone().addScaledVector(d, 0.55), 0.017, steel, CHROME); rod(lo, hi, 0.009, steel, CHROME); rod(lo.clone().addScaledVector(d, 0.82), hi, 0.03, hard, DARK); // rear shock with its spring
    put(coil(d.length() * 0.68, 0.027, 0.0055, 9), steel, CHROME, lo.clone().addScaledVector(d, 0.15)).quaternion.setFromUnitVectors(UP, d.clone().normalize());
    rod(V(s * 0.1, 0.355, 0.0), V(s * 0.17, 0.35, 0.0), 0.011, steel, CHROME); rod(V(s * 0.17, 0.35, 0), V(s * 0.245, 0.35, 0), 0.016, rubber, DARK); // foot peg
    put(block(0.2, 0.2, 0.022), paint, RED, V(s * 0.128, 0.665, -0.27), body, [0, Math.PI / 2, 0]); put(block(0.1, 0.022, 0.006), steel, CHROME, V(s * 0.142, 0.675, -0.27), body, [0, Math.PI / 2, 0]); bolt(V(s * 0.14, 0.6, -0.2)); bolt(V(s * 0.14, 0.6, -0.34));
  }
  put(loft([[-0.2, 0.05, 0.07], [-0.17, 0.082, 0.1], [0.02, 0.09, 0.115], [0.15, 0.085, 0.1], [0.2, 0.05, 0.06]].map(([z, a, b]) => [V(0, 0.42, z), V(a, 0, 0), V(0, b, 0), 3.4]), 28), alloy, '#7f8386');
  for (const s of [-1, 1]) { put(new THREE.SphereGeometry(0.105, 28, 10, 0, TAU, 0, Math.PI / 2), steel, '#c3c7ca', V(s * 0.085, 0.42, 0.07), body, [0, 0, -s * Math.PI / 2], [1, 0.34, 1]); put(new THREE.SphereGeometry(0.082, 24, 8, 0, TAU, 0, Math.PI / 2), alloy, GREY, V(s * 0.08, 0.41, -0.12), body, [0, 0, -s * Math.PI / 2], [1, 0.4, 1]); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; bolt(V(s * 0.091, 0.42 + Math.sin(a) * 0.098, 0.07 + Math.cos(a) * 0.098), 0.0055); } }
  rod(V(0, 0.52, 0.09), V(0, 0.76, 0.135), 0.066, alloy, '#6f7376', body, 0.066, 20); const fin = block(0.21, 0.19, 0.0085, 4); for (let i = 0; i < 9; i++) put(fin, alloy, i > 6 ? '#aeb2b4' : '#9a9ea1', V(0, 0.55 + i * 0.022, 0.095 + i * 0.0042), body, [Math.PI / 2 - 0.18, 0, 0], [i > 6 ? 0.92 : 1, 1, 1]); put(block(0.13, 0.15, 0.05), alloy, '#b4b8ba', V(0, 0.765, 0.137), body, [Math.PI / 2 - 0.18, 0, 0]); for (const x of [-0.05, 0.05]) for (const z of [0.085, 0.185]) rod(V(x, 0.77, z), V(x, 0.8, z), 0.007, steel, CHROME, body, 0.007, 6);
  disc(V(0, 0.68, -0.07), 0.035, 0.09, alloy, GREY); rod(V(0, 0.69, 0.02), V(0, 0.675, -0.16), 0.026, rubber, DARK); put(block(0.17, 0.17, 0.14), hard, DARK, V(0, 0.64, -0.2)); wire([V(0.02, 0.77, 0.21), V(0.05, 0.8, 0.26), V(0.03, 0.84, 0.2)], 0.004);
  // tank along z: teardrop with a cream panel, knee pads and a filler cap
  const tank = k => loft([[0.445, 0.04, 0.045, 0.905], [0.42, 0.085, 0.075, 0.9], [0.34, 0.128, 0.1, 0.9], [0.22, 0.143, 0.112, 0.895], [0.08, 0.13, 0.1, 0.88], [-0.05, 0.095, 0.075, 0.862], [-0.12, 0.06, 0.045, 0.85]].map(([z, a, b, y]) => [V(0, y, z), V(a * k, 0, 0), V(0, b * k, 0), 2.5]), 32); put(tank(1), paint, RED);
  for (const s of [-1, 1]) { put(block(0.15, 0.062, 0.012, 2.6), paint, CREAM, V(s * 0.137, 0.915, 0.27), body, [0, s * (Math.PI / 2 - 0.02), 0]); put(block(0.09, 0.022, 0.006, 2.4), steel, CHROME, V(s * 0.1435, 0.915, 0.27), body, [0, s * (Math.PI / 2 - 0.02), 0]); put(block(0.14, 0.085, 0.014, 2.8), rubber, DARK, V(s * 0.119, 0.878, 0.05), body, [0, s * (Math.PI / 2 + 0.24), 0]); }
  put(new THREE.CylinderGeometry(0.032, 0.036, 0.018, 24), steel, CHROME, V(0, 1.006, 0.24)); put(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), steel, GREY, V(0, 1.02, 0.24));
  // seat with stitched ribs
  const seat = [[-0.05, 0.07, 0.03, 0.845], [-0.12, 0.115, 0.043, 0.842], [-0.25, 0.14, 0.047, 0.838], [-0.38, 0.145, 0.05, 0.845], [-0.46, 0.135, 0.056, 0.862], [-0.58, 0.128, 0.056, 0.872], [-0.7, 0.115, 0.05, 0.876], [-0.77, 0.075, 0.03, 0.872]]; put(loft(seat.map(([z, a, b, y]) => [V(0, y, z), V(a, 0, 0), V(0, b, 0), 2.9]), 30), cloth, LEATHER);
  for (const z of [-0.5, -0.55, -0.6, -0.65]) wire(Array.from({ length: 7 }, (_, i) => { const x = (i / 6 - 0.5) * 0.2; return V(x, 0.927 + (z + 0.5) * -0.01 - Math.abs(x) ** 3 * 9, z); }), 0.0022, body, '#8a6a48', cloth); for (const s of [-1, 1]) wire([V(s * 0.13, 0.822, -0.14), V(s * 0.147, 0.82, -0.35), V(s * 0.13, 0.842, -0.6), V(s * 0.085, 0.85, -0.77)], 0.004, body, CHROME, steel);
  wire([V(0.11, 0.8, -0.6), V(0.12, 0.83, -0.8), V(0.08, 0.86, -0.92), V(0, 0.865, -0.95), V(-0.08, 0.86, -0.92), V(-0.12, 0.83, -0.8), V(-0.11, 0.8, -0.6)], 0.009, body, CHROME, steel); // grab rail
  // rear mudguard, light, plate
  put(guard(0.412, 0.083, 0.06, 0.75, 2.95), paint, RED, V(0, AXLE, REAR)); for (const s of [-1, 1]) rod(V(s * 0.1, AXLE, REAR), V(s * 0.08, AXLE + 0.2, REAR - 0.33), 0.006, steel, CHROME);
  put(block(0.1, 0.07, 0.06), hard, DARK, V(0, 0.705, -0.955)); put(block(0.09, 0.058, 0.04, 3), tail, null, V(0, 0.71, -0.99)); put(block(0.2, 0.012, 0.03), hard, DARK, V(0, 0.655, -0.99)); put(block(0.2, 0.112, 0.008), hard, DARK, V(0, 0.585, -1.012)); put(new THREE.PlaneGeometry(0.186, 0.098), plateM, null, V(0, 0.585, -1.0175), body, [0, Math.PI, 0]);
  // exhaust on the +x side, chain on the other
  put(sweep([V(0.05, 0.7, 0.2), V(0.09, 0.66, 0.3), V(0.12, 0.5, 0.345), V(0.145, 0.33, 0.25), V(0.155, 0.285, 0.08), V(0.165, 0.29, -0.28)], 0.022, { m: 36 }), steel, '#c4bba8'); const mf = [V(0.165, 0.29, -0.25), V(0.17, 0.3, -0.34), V(0.18, 0.325, -0.65), V(0.19, 0.352, -0.98)]; put(sweep(mf, t => t < 0.12 ? 0.022 + t * 0.2 : 0.046 + Math.sin(Math.min(1, t) * Math.PI) * 0.004, { m: 22, n: 20 }), steel, CHROME); rod(V(0.19, 0.352, -0.975), V(0.1905, 0.3535, -0.9865), 0.034, hard, '#0c0c0d'); put(new THREE.TorusGeometry(0.044, 0.005, 8, 24), steel, CHROME, V(0.17, 0.302, -0.36)); put(block(0.2, 0.032, 0.007), alloy, GREY, V(0.222, 0.33, -0.52), body, [0.0, Math.PI / 2, 0]);
  rod(V(-0.105, 0.465, -0.12), V(-0.105, AXLE + 0.062, REAR), 0.0065, alloy, '#55585a'); rod(V(-0.105, 0.36, -0.12), V(-0.105, AXLE - 0.062, REAR), 0.0065, alloy, '#55585a'); disc(V(-0.105, AXLE, REAR), 0.065, 0.006, alloy, '#55585a'); put(block(0.5, 0.05, 0.02), steel, CHROME, V(-0.118, 0.455, -0.42), body, [0, -Math.PI / 2, 0.0]);
  rod(V(0.12, 0.33, 0.02), V(0.2, 0.33, 0.13), 0.007, steel, CHROME); ball(V(0.205, 0.33, 0.135), 0.012, rubber, DARK); rod(V(-0.12, 0.33, 0.02), V(-0.19, 0.345, 0.14), 0.007, steel, CHROME); rod(V(-0.19, 0.345, 0.14), V(-0.235, 0.345, 0.14), 0.01, rubber, DARK); rod(V(-0.09, 0.3, -0.1), V(-0.13, 0.27, -0.33), 0.009, hard, DARK); // brake pedal, gear lever, side stand

  // ---- steering part --------------------------------------------------------------------------------------------------
  const front = new THREE.Group(), PIVOT = V(0, 0.95, 0.42); front.position.copy(PIVOT); body.add(front); const fk = new THREE.Group(); front.add(fk); fk.position.copy(PIVOT).negate();
  const HUB = V(0, AXLE, FRONT), HEAD = V(0, 1.02, 0.43), GRIP = V(0.355, 1.095, 0.265), DIR = V(0.1, -0.02, -0.11).normalize();
  for (const s of [-1, 1]) {
    const a = HUB.clone().setX(s * 0.088), b = HEAD.clone().setX(s * 0.088), at = t => a.clone().lerp(b, t); rod(a, at(0.42), 0.027, alloy, '#a9adb0', fk, 0.025, 18); rod(at(0.36), b, 0.0185, steel, CHROME, fk, 0.0185, 18); for (let i = 0; i < 8; i++) { const o = put(new THREE.TorusGeometry(0.026 - i * 0.0006, 0.0075, 8, 18), rubber, DARK, at(0.44 + i * 0.022), fk); o.quaternion.setFromUnitVectors(V(0, 0, 1), b.clone().sub(a).normalize()); } disc(V(s * 0.09, AXLE, FRONT), 0.021, 0.03, steel, CHROME, fk, 6);
    const bar = [V(s * 0.03, 1.06, 0.415), V(s * 0.13, 1.075, 0.42), V(s * 0.23, 1.115, 0.37), V(s * 0.3, 1.107, 0.327), V(s * 0.41, 1.084, 0.205)]; wire(bar, 0.0115, fk, CHROME, steel); const g0 = V(s * 0.305, 1.106, 0.322), g1 = V(s * 0.412, 1.0835, 0.203); rod(g0, g1, 0.0175, rubber, DARK, fk); for (let i = 1; i < 9; i++) { const o = put(new THREE.TorusGeometry(0.0175, 0.002, 5, 14), rubber, '#262627', g0.clone().lerp(g1, i / 9), fk); o.quaternion.setFromUnitVectors(V(0, 0, 1), g1.clone().sub(g0).normalize()); } rod(g1, g1.clone().add(V(s * 0.012, -0.0025, -0.013)), 0.019, steel, CHROME, fk);
    put(block(0.05, 0.035, 0.04), hard, DARK, V(s * 0.285, 1.108, 0.338), fk, [0, s * 0.8, 0]); wire([V(s * 0.28, 1.105, 0.36), V(s * 0.33, 1.1, 0.375), V(s * 0.4, 1.088, 0.3), V(s * 0.44, 1.08, 0.245)], 0.0055, fk, CHROME, steel); wire([V(s * 0.28, 1.1, 0.365), V(s * 0.2, 1.05, 0.5), V(s * 0.08, 0.95, 0.52), V(s * 0.03, 0.82, 0.42)], 0.0045, fk);
    wire([V(s * 0.265, 1.115, 0.35), V(s * 0.3, 1.2, 0.36), V(s * 0.345, 1.29, 0.355)], 0.006, fk, CHROME, steel); put(new THREE.SphereGeometry(0.062, 24, 14), hard, DARK, V(s * 0.36, 1.31, 0.36), fk, [0, 0, 0], [1.12, 0.78, 0.36]); put(new THREE.CircleGeometry(0.056, 28), glass, '#cfd8df', V(s * 0.36, 1.31, 0.3365), fk, [0, Math.PI, 0], [1.12, 0.78, 1]);
    rod(V(s * 0.09, 0.93, 0.53), V(s * 0.185, 0.93, 0.54), 0.008, steel, CHROME, fk); put(new THREE.SphereGeometry(0.03, 16, 12), hard, DARK, V(s * 0.205, 0.93, 0.535), fk, null, [1, 1, 0.9]); put(new THREE.SphereGeometry(0.0265, 16, 12), signal[s < 0 ? 0 : 1], null, V(s * 0.205, 0.93, 0.55), fk); rod(V(s * 0.05, 0.69, -0.94), V(s * 0.145, 0.69, -0.965), 0.008, steel, CHROME); put(new THREE.SphereGeometry(0.03, 16, 12), hard, DARK, V(s * 0.165, 0.69, -0.965), body, null, [1, 1, 0.9]); put(new THREE.SphereGeometry(0.0265, 16, 12), signal[s < 0 ? 0 : 1], null, V(s * 0.165, 0.69, -0.98));
    rod(V(s * 0.088, AXLE + 0.05, FRONT - 0.02), V(s * 0.082, AXLE + 0.17, FRONT - 0.33), 0.005, steel, CHROME, fk); rod(V(s * 0.055, 0.985, 0.47), V(s * 0.088, 0.97, 0.56), 0.012, hard, DARK, fk);
  }
  for (const [t, h] of [[0.98, 0.03], [0.8, 0.03]]) put(block(0.235, 0.07, h), alloy, '#54585b', HUB.clone().lerp(HEAD, t), fk, [Math.PI / 2 - 0.42, 0, 0]);
  put(block(0.036, 0.085, 0.055), alloy, '#c0a23a', V(0.07, AXLE + 0.085, FRONT - 0.085), fk, [0.8, 0, 0]); wire([V(0.075, AXLE + 0.13, FRONT - 0.1), V(0.1, 0.62, 0.55), V(0.06, 0.88, 0.5), V(-0.18, 1.06, 0.44), V(-0.27, 1.11, 0.36)], 0.0045, fk); // brake caliper and hose
  const fw = wheel(fk, FRONT); put(guard(0.412, 0.08, 0.06, 0.55, 2.75), paint, RED, HUB, fk);
  put(loft([[0.47, 0.03], [0.485, 0.062], [0.53, 0.09], [0.59, 0.1], [0.63, 0.101]].map(([z, r]) => [V(0, 0.985, z), V(r, 0, 0), V(0, r, 0)]), 32), hard, DARK, null, fk); put(new THREE.TorusGeometry(0.098, 0.009, 12, 40), steel, CHROME, V(0, 0.985, 0.634), fk); const dome = new THREE.SphereGeometry(0.17, 28, 10, 0, TAU, 0, 0.6), fp = dome.attributes.position; for (let i = 0; i < fp.count; i++) dome.attributes.uv.setXY(i, 0.5 + fp.getX(i) / 0.195, 0.5 - fp.getZ(i) / 0.195); put(dome, lens, null, V(0, 0.985, 0.505), fk, [Math.PI / 2, 0, 0]);
  lens.emissiveMap = lens.map; const face = [-0.75, 0, 0], needles = []; for (const s of [1, -1]) { const p = V(s * 0.056, 1.118, 0.425), up = V(0, Math.cos(0.75), -Math.sin(0.75)); rod(p.clone().addScaledVector(up, -0.055), p, 0.044, hard, DARK, fk, 0.05, 28); put(new THREE.TorusGeometry(0.049, 0.0045, 8, 32).rotateX(Math.PI / 2), steel, CHROME, p, fk, face); put(new THREE.CircleGeometry(0.046, 32).rotateX(-Math.PI / 2).rotateY(Math.PI), dialM, null, p.clone().addScaledVector(up, 0.002), fk, face); const hold = new THREE.Group(); hold.position.copy(p).addScaledVector(up, 0.005); hold.rotation.set(...face); fk.add(hold); const n = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.002, 0.0032).translate(0.014, 0, 0), new THREE.MeshStandardMaterial({ color: '#ff4a26', emissive: '#ff3a18', emissiveIntensity: 0.6 })); hold.add(n); needles.push(n); }

  // ---- rider: legs stay on the pegs; torso, head and arms follow the handlebar -------------------------------------------
  const rider = new THREE.Group(), torso = new THREE.Group(), HIP = V(0, 0.95, -0.32); body.add(rider); rider.add(torso); torso.position.copy(HIP);
  const T = (g, m, c, p, rot, s) => put(g, m, c, p, torso, rot, s), row = (y, z, a, b, e = 2.3, tilt = 0.35) => [V(0, y, z), V(a, 0, 0), V(0, -Math.sin(tilt) * b, Math.cos(tilt) * b), e];
  T(loft([row(-0.05, 0, 0.15, 0.12), row(0.0, 0.005, 0.166, 0.13), row(0.05, 0.02, 0.158, 0.124), row(0.09, 0.03, 0.163, 0.126), row(0.18, 0.07, 0.172, 0.126), row(0.3, 0.13, 0.19, 0.13), row(0.4, 0.175, 0.2, 0.125, 2.5), row(0.46, 0.2, 0.19, 0.11, 2.6), row(0.5, 0.215, 0.145, 0.088, 2.4), row(0.53, 0.225, 0.085, 0.072), row(0.565, 0.235, 0.066, 0.068)], 32), cloth, JACKET);
  T(loft([row(0.405, 0.177, 0.2035, 0.1285, 2.5), row(0.46, 0.2, 0.1935, 0.1135, 2.6), row(0.5, 0.215, 0.1485, 0.0915, 2.4), row(0.53, 0.225, 0.092, 0.079), row(0.56, 0.234, 0.074, 0.076)], 32), cloth, PANEL); T(loft([row(-0.055, 0, 0.158, 0.128), row(-0.01, 0.004, 0.172, 0.137), row(0.015, 0.012, 0.17, 0.135)], 32), cloth, PANEL); T(loft([row(0.53, 0.222, 0.073, 0.077), row(0.585, 0.236, 0.07, 0.074)], 24), cloth, PANEL); T(sweep([V(0, 0.52, 0.225), V(0, 0.64, 0.26)], 0.052, { m: 4 }), cloth, '#9a6a48');
  for (const s of [-1, 1]) {
    const S = p => V(p[0] * s, p[1], p[2]), fold = (t, at, k) => 1 + k * Math.exp(-(((t - at) / 0.11) ** 2)) * (0.6 + 0.4 * Math.sin(t * 95));
    put(sweep([[0.085, 0.93, -0.33], [0.13, 0.925, -0.16], [0.18, 0.88, 0.03], [0.205, 0.815, 0.145]].map(S), t => (0.098 - t * 0.03) * fold(t, 0.08, 0.06), { m: 28, n: 20 }), cloth, DENIM, null, rider); put(sweep([[0.202, 0.83, 0.135], [0.212, 0.77, 0.14], [0.207, 0.62, 0.05], [0.2, 0.47, -0.05]].map(S), t => (0.071 - t * 0.017) * fold(t, 0.12, 0.08) * fold(t, 0.95, 0.1), { m: 28, n: 20 }), cloth, DENIM, null, rider);
    put(new THREE.SphereGeometry(0.0725, 20, 16), cloth, DENIM, V(s * 0.205, 0.818, 0.138), rider);
    put(sweep([[0.2, 0.52, -0.018], [0.198, 0.45, -0.062], [0.196, 0.405, -0.068]].map(S), t => 0.049 + t * 0.002, { m: 8, n: 18 }), hard, '#2b2019', null, rider); // boot shaft, foot and sole
    put(loft([[-0.105, 0.03, 0.03, 0.392], [-0.085, 0.04, 0.045, 0.4], [-0.03, 0.042, 0.052, 0.402], [0.04, 0.045, 0.036, 0.391], [0.095, 0.044, 0.029, 0.386], [0.13, 0.03, 0.02, 0.382]].map(([z, a, b, y]) => [V(s * 0.197, y, z), V(a, 0, 0), V(0, b, 0), 2.6]), 22), hard, '#2b2019', null, rider); put(loft([[-0.11, 0.032], [-0.08, 0.043], [0, 0.043], [0.08, 0.046], [0.13, 0.034]].map(([z, a]) => [V(s * 0.197, 0.361, z), V(a, 0, 0), V(0, 0.011, 0), 3]), 20), rubber, '#0f0f10', null, rider);
  }
  // backpack, tilted like the back it lies on
  const bag = new THREE.Group(); bag.position.set(0, 0.292, -0.095); bag.rotation.x = 0.4; torso.add(bag); const B = (g, m, c, p, rot, s) => put(g, m, c, p, bag, rot, s), box = (rows, n = 28) => loft(rows.map(([y, z, a, b, e = 3.6]) => [V(0, y, z), V(a, 0, 0), V(0, 0, b), e]), n);
  B(box([[-0.225, 0, 0.115, 0.055], [-0.205, -0.002, 0.14, 0.078], [-0.1, -0.006, 0.15, 0.09], [0.05, -0.004, 0.148, 0.086], [0.15, 0.004, 0.136, 0.072], [0.205, 0.014, 0.108, 0.05], [0.228, 0.022, 0.07, 0.03]]), cloth, BAG); B(box([[-0.19, -0.088, 0.095, 0.02], [-0.17, -0.094, 0.112, 0.032], [-0.07, -0.096, 0.114, 0.034], [0.0, -0.089, 0.106, 0.026], [0.018, -0.084, 0.09, 0.016]]), cloth, BAG2); B(box([[-0.232, 0, 0.12, 0.06], [-0.2, -0.002, 0.1435, 0.0815], [-0.185, -0.003, 0.1445, 0.0825]]), cloth, '#2a2d2f');
  wire([V(-0.142, -0.06, -0.035), V(-0.142, 0.08, -0.045), V(-0.115, 0.172, -0.036), V(0, 0.207, -0.032), V(0.115, 0.172, -0.036), V(0.142, 0.08, -0.045), V(0.142, -0.06, -0.035)], 0.004, bag, '#121414'); wire([V(-0.103, -0.02, -0.112), V(-0.05, -0.004, -0.114), V(0.05, -0.004, -0.114), V(0.103, -0.02, -0.112)], 0.0035, bag, '#121414'); rod(V(0.1, -0.02, -0.114), V(0.102, -0.05, -0.119), 0.004, steel, CHROME, bag);
  B(block(0.17, 0.016, 0.004), hard, '#dfe3e0', V(0, -0.075, -0.1315)); B(block(0.06, 0.03, 0.006), hard, LEATHER, V(0, 0.09, -0.0905), [0.05, 0, 0]); wire([V(-0.035, 0.215, 0.02), V(-0.022, 0.25, 0.022), V(0.022, 0.25, 0.022), V(0.035, 0.215, 0.02)], 0.007, bag, '#2a2d2f', cloth); rod(V(0.158, -0.19, 0), V(0.158, -0.03, 0), 0.03, hard, '#4f7f9c', bag, 0.03, 18); rod(V(0.158, -0.03, 0), V(0.158, 0.005, 0), 0.02, hard, DARK, bag, 0.018, 18); B(box([[-0.2, 0, 0.034, 0.034, 2.4], [-0.1, 0, 0.036, 0.036, 2.4]], 18), cloth, '#2a2d2f', V(0.156, 0, 0));
  for (const s of [-1, 1]) T(sweep([V(s * 0.085, 0.45, 0.065), V(s * 0.1, 0.515, 0.135), V(s * 0.115, 0.505, 0.235), V(s * 0.12, 0.42, 0.29), V(s * 0.14, 0.27, 0.25), V(s * 0.165, 0.15, 0.13), V(s * 0.13, 0.1, 0.0)], 0.02, { m: 30, n: 10, flat: 0.45 }), cloth, '#2a2d2f');

  // full-face helmet: one shape function bends the shell, the visor and its seal alike
  const head = new THREE.Group(); head.position.set(0, 0.73, 0.3); torso.add(head);
  const bend = (g, k = 1) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const low = Math.max(0, -y), f = Math.max(0, z); x *= 0.131 * (1 - low * 0.1); z *= 0.158; z += low * f * 0.034 * (1 + low) - (z < 0 ? low * low * -0.02 : 0); y = y < -0.72 ? -0.72 - (-0.72 - y) * 0.3 : y; p.setXYZ(i, x * k, y * 0.152 * k, z * k); } g.computeVertexNormals(); return g; }, cut = (a, b, t0, t1) => new THREE.SphereGeometry(1, 36, 14, Math.PI / 2 - a, a + b, t0, t1 - t0);
  const H = (g, m, c, p, rot, s) => put(g, m, c, p, head, rot, s); H(bend(new THREE.SphereGeometry(1, 48, 34)), shell, HELMET); H(bend(cut(1.12, 1.12, 1.1, 1.84), 1.012), rubber, '#111213'); H(bend(cut(1.05, 1.05, 1.15, 1.79), 1.024), glass, '#1a232c'); H(bend(cut(0.09, 0.09, 0.12, 1.02), 1.008), shell, '#f4f1e6'); { const g = cut(0.09, 0.09, 0.12, 2.2); g.rotateY(Math.PI); H(bend(g, 1.008), shell, '#f4f1e6'); }
  for (const s of [-1, 1]) { disc(V(s * 0.134, -0.005, 0.028), 0.021, 0.01, hard, DARK, head); H(block(0.03, 0.012, 0.01), rubber, '#111213', V(s * 0.045, 0.127, 0.066), [-1.0, 0, 0]); const g = cut(0.13, 0.13, 1.45, 1.6); g.rotateY(Math.PI + s * 0.55); H(bend(g, 1.012), hard, '#c93020'); } for (const t of [2.03, 2.12]) H(bend(cut(0.3, 0.3, t, t + 0.055), 1.01), rubber, '#111213'); H(new THREE.TorusGeometry(0.098, 0.011, 8, 32), rubber, '#18191a', V(0, -0.115, 0.004), [Math.PI / 2, 0, 0], [1, 1.15, 1]);

  // arms: two bones each, solved every frame so the hands stay on the grips
  const UPPER = 0.3, FORE = 0.285, wrinkle = (t, a, b) => (a + (b - a) * t) * (1 + 0.05 * Math.sin(t * 60) * Math.exp(-(((t - 0.9) / 0.2) ** 2)));
  const bone = (len, a, b, stripe) => { const g = new THREE.Group(); rider.add(g); put(sweep([V(0, stripe ? -0.015 : -0.062, 0), V(0, len / 2, 0), V(0, len + 0.012, 0)], t => wrinkle(t, a, b) * (stripe ? 1 : Math.sqrt(1 - Math.max(0, 1 - t / 0.17) ** 2 * 0.97)), { m: 34, n: 20 }), cloth, JACKET, null, g); if (stripe) put(new THREE.CylinderGeometry(b * 1.1, b * 1.13, 0.028, 18), cloth, PANEL, V(0, len - 0.012, 0), g); else put(new THREE.CylinderGeometry(a * 1.0, a * 1.03, 0.03, 18), cloth, PANEL, V(0, len * 0.42, 0), g); return g; };
  const arms = [-1, 1].map(s => {
    const hand = new THREE.Group(); rider.add(hand); const d = DIR.clone().setX(DIR.x * s), back = V(-s * 0.3, 0.1, -0.95).normalize(); // glove, modelled around the grip centre
    put(sweep([d.clone().multiplyScalar(-0.04), V(0, 0, 0), d.clone().multiplyScalar(0.04)].map(p => p.add(V(0, 0.017, 0)).addScaledVector(back, 0.018)), t => 0.024 + 0.006 * Math.sin(t * Math.PI), { m: 10, n: 14 }), cloth, GLOVE, null, hand);
    for (let i = 0; i < 4; i++) { const c = d.clone().multiplyScalar(-0.033 + i * 0.022), k = (a, r) => c.clone().add(V(0, Math.sin(a) * r, 0)).addScaledVector(back, -Math.cos(a) * r); put(sweep([k(2.3, 0.03), k(1.4, 0.031), k(0.4, 0.031), k(-0.6, 0.029)], 0.0105, { m: 9, n: 8 }), cloth, GLOVE, null, hand); } put(sweep([V(0, 0.015, 0).addScaledVector(back, 0.055), V(0, 0.017, 0).addScaledVector(back, 0.015)], t => 0.036 - t * 0.008, { m: 5, n: 14 }), cloth, PANEL, null, hand);
    return { s, hand, wrist: back.clone().multiplyScalar(0.045).add(V(0, 0.016, 0)), upper: bone(UPPER, 0.066, 0.052, false), fore: bone(FORE, 0.052, 0.036, true), elbow: put(new THREE.SphereGeometry(0.0535, 18, 14), cloth, JACKET, null, rider) };
  });
  const lamp = new THREE.SpotLight('#ffe9c0', 0, 70, 0.5, 0.6, 1.2); lamp.position.set(0, 1, 0.7); lamp.target.position.set(0, -0.6, 14); body.add(lamp, lamp.target);

  for (const g of [body, fk, fw, rear, rider, torso, bag, head, ...arms.flatMap(a => [a.hand, a.upper, a.fore])]) mergeGroup(g, a => arms.some(q => q.elbow === a));
  for (const a of arms) mergeGroup(rider, () => false, a.elbow);
  root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); needles.forEach(n => { n.castShadow = false; });

  // Puts the hands on the turned grips and the needle on the speed. Only for show: riding does not read any of this.
  const inv = new THREE.Matrix4(), turn = new THREE.Matrix4(), S = V(0, 0, 0), W = V(0, 0, 0), D = V(0, 0, 0), E = V(0, 0, 0), pole = V(0, 0, 0);
  const pose = kmh => {
    const a = front.rotation.y; torso.rotation.y = a * 0.4; torso.updateMatrix(); rider.updateMatrix(); inv.copy(rider.matrix).invert(); turn.makeRotationY(a);
    needles[0].rotation.y = Math.PI - DIAL0 - Math.min(1, Math.abs(kmh) / TOP) * DIAL1; needles[1].rotation.y = Math.PI - DIAL0 - DIAL1 * 0.6;
    for (const q of arms) {
      q.hand.position.copy(GRIP).setX(GRIP.x * q.s).sub(PIVOT).applyMatrix4(turn).add(PIVOT).applyMatrix4(inv); q.hand.rotation.set(0, a, 0); W.copy(q.wrist).applyMatrix4(turn).add(q.hand.position); S.set(q.s * 0.178, 0.452, 0.195).applyMatrix4(torso.matrix);
      D.subVectors(W, S); let l = D.length(); D.divideScalar(l); const most = UPPER + FORE - 0.012; if (l > most) { S.addScaledVector(D, l - most); l = most; } // the shoulder reaches forward when the grip is far away
      const x = (UPPER * UPPER - FORE * FORE + l * l) / (2 * l), h = Math.sqrt(Math.max(0, UPPER * UPPER - x * x)); pole.set(q.s * 0.75, -0.6, -0.25); pole.addScaledVector(D, -pole.dot(D)).normalize(); E.copy(S).addScaledVector(D, x).addScaledVector(pole, h);
      q.elbow.position.copy(E); q.upper.position.copy(S); q.upper.quaternion.setFromUnitVectors(UP, D.subVectors(E, S).normalize()); q.fore.position.copy(E); q.fore.quaternion.setFromUnitVectors(UP, D.subVectors(W, E).normalize());
    }
  };
  pose(0);
  return { root, body, front, fw, rear, rider, head, lamp, lens, tail, signal, pose };
}

// One mesh for each material in a group. Part colours move into the vertices.
function mergeGroup(group, skip, only) {
  const by = new Map(), white = new THREE.Color('#fff'), col = new THREE.Color(); for (const o of only ? [only] : [...group.children]) if (o.isMesh && !skip(o)) { o.updateMatrix(); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); }
  for (const [m, list] of by) {
    const P = [], N = [], U = [], C = [], nm = new THREE.Matrix3(), v = V(0, 0, 0);
    for (const o of list) { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (o.userData.c) col.set(o.userData.c); else col.copy(white); nm.getNormalMatrix(o.matrix); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (!only) v.applyMatrix4(o.matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u.getX(i), u.getY(i)); C.push(col.r, col.g, col.b); } if (!only) group.remove(o); }
    const g = new THREE.BufferGeometry(), A = (k, d, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('color', C, 3); if (only) only.geometry = g; else group.add(new THREE.Mesh(g, m));
  }
}
