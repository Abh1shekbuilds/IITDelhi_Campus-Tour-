// The ground field: for each square metre it stores lawn height, distance to the road edge, leaf litter and grass amount.
// Terrain, grass, roads, fallen leaves and the bike all read this one source, so they always agree.
import * as THREE from 'three';
import { pairs, rng, clamp } from '../geo.js';
import { uni } from '../rendering/library.js';

export const HMAX = 0.5; // metres stored in the 0-255 height channel

function distance(w, h, inside, cap) { // two-pass distance transform (metres)
  const d = new Float32Array(w * h), D = 1.4142; for (let i = 0; i < d.length; i++) d[i] = inside[i] ? 0 : cap;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x) v = Math.min(v, d[i + w - 1] + D); } d[i] = v; }
  return d;
}

export function buildField(D, W, areas) {
  const [x0, z0, x1, z1] = D.box, w = Math.ceil(x1 - x0), h = Math.ceil(z1 - z0), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  const path = rs => { g.beginPath(); for (const r of rs) { r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] - x0, p[1] - z0)); g.closePath(); } }, read = ch => { const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + ch] > 110 ? 1 : 0; return o; };
  g.lineJoin = g.lineCap = 'round'; const line = (r, e) => { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] - x0, p[1] - z0)); g.lineWidth = r.w + e; g.stroke(); };
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f00'; for (const r of W.roadList) if (!r.foot) line(r, 0); g.fillStyle = '#f00'; path(W.corners.list.map(c => [c.c, ...c.arc])); g.fill(); g.lineWidth = 1; for (const c of W.corners.list) for (const q of c.edge) { g.beginPath(); g.moveTo(q.ax - x0, q.az - z0); g.lineTo(q.ax + (q.bx - q.ax) * 0.75 - x0, q.az + (q.bz - q.az) * 0.75 - z0); g.stroke(); } const road = read(0); // red = roads
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#0f0'; for (const r of W.roadList) line(r, r.foot ? 0.6 : 1); for (const c of W.corners.list) { path([[c.c, ...c.arc]]); g.lineWidth = 1; g.fill(); g.stroke(); } for (const a of areas) if (['water', 'parking', 'paving', 'track', 'pitch'].includes(a.k)) { path(a.r); g.fill('evenodd'); } for (const p of W.polys) { path([p]); g.lineWidth = 1.6; g.fill(); g.stroke(); } const hard = read(1);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#00f'; path([W.campus]); g.fill(); const camp = read(2);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#f00'; for (const a of areas) if (a.k === 'park' || a.k === 'grass') { path(a.r); g.fill('evenodd'); } const lawn = read(0);
  const out = distance(w, h, road, 15), notRoad = road.map(v => 1 - v), inn = distance(w, h, notRoad, 15), dh = distance(w, h, hard, 12), data = new Uint8Array(w * h * 4), r = rng(5);
  const N = 256, noise = new Float32Array(N * N).map(() => r()), vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, k = y - j, u = f * f * (3 - 2 * f), v = k * k * (3 - 2 * k), q = (a, b) => noise[((b & 255) << 8) | (a & 255)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4, d = dh[i]; data[o + 1] = clamp(128 + (road[i] ? -inn[i] : out[i]) * 8, 0, 255); if (hard[i]) continue; // hard ground is flat and bare
    const qx = x + vn(x / 40, y / 40) * 30, qy = y + vn(x / 37 + 9, y / 43) * 30; // domain warping
    const f = vn(qx / 26, qy / 26) * 0.55 + vn(qx / 9, qy / 9) * 0.3 + vn(x / 3.1, y / 3.1) * 0.15, rise = clamp((d - 0.4) / 3.2, 0, 1), s = rise * rise * (3 - 2 * rise);
    data[o] = clamp(s * (lawn[i] ? 0.13 + f * 0.13 : -0.0 + 0.04 + f * 0.24) / HMAX * 255, 0, 255);
    data[o + 3] = clamp((lawn[i] ? 1 : camp[i] ? 0.35 + f * 0.75 : 0.05 + f * 0.6) * clamp((d - 0.3) / 1.5, 0, 1) * 255, 0, 255);
  }
  const F = { w, h, x0, z0, data, at: (x, z, c) => { const i = clamp(Math.floor(x - x0), 0, w - 1), j = clamp(Math.floor(z - z0), 0, h - 1); return data[(j * w + i) * 4 + c]; } };
  F.height = (x, z) => { const u = clamp(x - x0 - 0.5, 0, w - 1.01), v = clamp(z - z0 - 0.5, 0, h - 1.01), i = u | 0, j = v | 0, a = u - i, b = v - j, o = (j * w + i) * 4, q = w * 4; return ((data[o] * (1 - a) + data[o + 4] * a) * (1 - b) + (data[o + q] * (1 - a) + data[o + q + 4] * a) * b) / 255 * HMAX; };
  F.roadDist = (x, z) => (F.at(x, z, 1) - 128) / 8;
  F.litter = trees => { for (const t of trees) { const R = 4.2 * t.s, i0 = Math.floor(t.x - x0 - R), j0 = Math.floor(t.z - z0 - R); for (let j = Math.max(0, j0); j < Math.min(h, j0 + 2 * R + 1); j++) for (let i = Math.max(0, i0); i < Math.min(w, i0 + 2 * R + 1); i++) { const q = 1 - Math.hypot(i + x0 + 0.5 - t.x, j + z0 + 0.5 - t.z) / R; if (q > 0) { const o = (j * w + i) * 4; data[o + 2] = Math.max(data[o + 2], Math.min(255, q * 330)); if (data[o + 3]) data[o + 3] *= 1 - q * q * 0.75; } } } };
  F.wear = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L * 2); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n - x0 + Math.sin(k * 0.19) * 0.5, z = az + (bz - az) * k / n - z0; for (let j = Math.floor(z) - 1; j <= z + 1; j++) for (let i = Math.floor(x) - 1; i <= x + 1; i++) { if (i < 0 || j < 0 || i >= w || j >= h) continue; const o = (j * w + i) * 4 + 3, q = Math.hypot(i + 0.5 - x, j + 0.5 - z); data[o] = Math.min(data[o], 20 + q * 110); } } }; // feet have worn the grass away
  F.finish = () => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; uni.field.value = t; uni.fbox.value.set(x0, z0, w, h); F.tex = t; };
  return F;
}
export const FIELD_GLSL = `uniform sampler2D field, roof; uniform vec4 fbox; vec4 fld(vec2 p){ return texture2D(field, (p - fbox.xy) / fbox.zw); }\nfloat roofAt(vec2 p){ return texture2D(roof, (p - fbox.xy) / fbox.zw).r * 50.; } float open(vec2 p){ return 1. - .9 * smoothstep(1., 3.2, roofAt(p)); }\n#define HMAX ${HMAX.toFixed(3)}\n`;

// Height of the roof over each square metre, drawn once from above. Rain stops there and the ground below stays dry. Parts of buildings are on layer 3.
export function roofMap(renderer, scene) {
  const b = uni.fbox.value, T = new THREE.WebGLRenderTarget(b.z, b.w, { format: THREE.RedFormat, type: THREE.UnsignedByteType }), cam = new THREE.OrthographicCamera(-4e3, 4e3, 4e3, -4e3, 1, 999); cam.position.y = 500; cam.rotation.x = -Math.PI / 2; cam.layers.set(3);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { fbox: uni.fbox }, vertexShader: 'uniform vec4 fbox; varying float y; void main(){ vec3 p = (modelMatrix * vec4(position, 1.)).xyz; y = p.y / 50.; gl_Position = vec4((p.xz - fbox.xy) / fbox.zw * 2. - 1., -y, 1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(y); }' });
  const keep = [scene.overrideMaterial, scene.background, renderer.shadowMap.autoUpdate], c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha(); scene.overrideMaterial = m; scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(T); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); [scene.overrideMaterial, scene.background, renderer.shadowMap.autoUpdate] = keep; renderer.setClearColor(c, a); m.dispose(); uni.roof.value = T.texture; return T;
}
