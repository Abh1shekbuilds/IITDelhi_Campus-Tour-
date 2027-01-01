// Turns data/campus.json into the 3D campus. Nothing in this file is specific to one college.
import * as THREE from 'three';
import { Geo, Grid, pairs, rng, inPoly, closest, cross, clamp, inset } from './geo.js';
import * as TX from './textures.js';
import { buildSigns } from './signs.js';
import { MODELS, gate, theatre } from './landmarks.js';
import { LIB, GLSL, uni, grain, patch, V, F } from './rendering/library.js';
import { buildField } from './environment/field.js';
import { layer, groundMaterial, roadMaterial } from './environment/terrain.js';
import { STYLES, TRIM, FLOOR, BAY, wallMaterial, wallDetails, entrance, sideDoor } from './environment/buildings.js';
import { Forest, loadTrees, grass, litter } from './environment/vegetation.js';
import { streetLife } from './environment/life.js';
import { loadParts, scatter } from './environment/parts.js';
import { loadPeople } from './environment/people.js';
import { loadVehicles } from './environment/vehicles.js';
import { buildCircles } from './environment/circles.js';
import { turns, clearTurns, placeMirrors } from './environment/turns.js';

const CHUNK = 260, SMALL = 130;
const HOUSE = ['#fff4e2', '#f3dfc2', '#f6e3cf', '#e9d9d0', '#dfe5e2', '#f2cfae', '#e7c3a8', '#fbf3df'];
const AREA = { pitch: '#79a052', track: '#a9533a', water: '#2f6f80', parking: '#77746e', paving: '#a08a74' };

export async function buildWorld(scene, D, tick) {
  const [x0, z0, x1, z1] = D.box, campus = pairs(D.campus); let rand = rng(7); const local = (x, z) => { rand = rng(Math.round(x * 73 + z * 9176)); }; // each road, block and patch of trees has its own random numbers, so a change in one place moves nothing elsewhere
  const loading = loadParts(), folk = loadPeople(), fleet = loadVehicles(), trees = loadTrees(); const W = { walls: new Grid(12), posts: new Grid(12), roads: new Grid(24), named: [], box: D.box, campus, mats: {}, night: [], trees: [], roadList: [], near: [], bumps: [], boards: [], parts: { ac: [], meter: [], door: [], rail: [], tank: [], solar: [], roof: (x, z) => chunk(x, z).solid }, seats: [] };
  const solid = grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), LIB.concrete), pane = W.mats.pane = paneMaterial(), kerbM = grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), LIB.concrete, 0.7, 0.8); patch(kerbM, {}, s => F(s, '#include <color_fragment>', `#include <color_fragment>
    { float n = fbm(gU * 2.3), f = vn(gU * 27.) * .6 + vn(gU * 61.) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .275, .235) * (.7 + .6 * f), smoothstep(.56, .63, n * .55 + f * .45) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .27, .19) * (.75 + .5 * f), smoothstep(.09, -.01, gP.y + (f - .5) * .07) * .7); } // paint worn to the concrete, dust at the foot`));
  const wallSeg = (a, b, h, id) => W.walls.seg({ ax: a[0], az: a[1], bx: b[0], bz: b[1], h, id });
  const small = new Map(), detail = (x, z, k = 'd') => { const q = k + Math.floor(x / SMALL) + ',' + Math.floor(z / SMALL); let c = small.get(q); if (!c) small.set(q, c = { g: new Geo(), k, x: (Math.floor(x / SMALL) + 0.5) * SMALL, z: (Math.floor(z / SMALL) + 0.5) * SMALL }); return c.g; };

  // ---- buildings -------------------------------------------------------------------------------------------------
  await tick('Raising the buildings', 0.35);
  for (const s of STYLES) W.mats[s] = wallMaterial(s);
  const chunks = new Map(), chunk = (x, z) => { const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let c = chunks.get(k); if (!c) { chunks.set(k, c = { solid: new Geo(), pane: new Geo() }); for (const s of STYLES) c[s] = new Geo(); } return c; };
  const plane = (map, T, h, o = {}) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(T.w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, ...o })); q.position.set(T.p[0], T.y + h / 2, T.p[1]); q.rotation.y = Math.atan2(T.n[0], T.n[1]); q.receiveShadow = true; scene.add(q); return q; }, banner = async T => { const t = await TX.banner(T.text, T.bg, T.fg), q = plane(t, T, T.w * 160 / 2048, { emissive: '#fff', emissiveMap: t, emissiveIntensity: 0 }); W.boards.push(q.material); };
  W.polys = [];
  for (const b of D.buildings) {
    const rings = b.r.map(pairs), out = rings[0], cx = out.reduce((s, p) => s + p[0], 0) / out.length, cz = out.reduce((s, p) => s + p[1], 0) / out.length;
    const C = chunk(cx, cz), H = b.lv * FLOOR + 0.5; let keep = true;
    for (const r of rings) r.forEach((p, i) => wallSeg(r[(i || r.length) - 1], p, H, b.id));
    W.polys.push(out);
    if (b.m) {
      const m = MODELS[b.m](rings, C.solid, C.pane); keep = !!m.keep; if (b.n) W.named.push({ n: b.n, id: b.id, x: cx, z: cz, h: m.h, r: out, model: b.m, boards: m.boards });
      if (m.text) { const T = m.text, q = new THREE.Mesh(new THREE.PlaneGeometry(T.w, T.w * 400 / 2048), new THREE.MeshStandardMaterial({ map: await TX.lettering(T.lines), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })); q.position.set(T.p[0], T.y + T.w * 200 / 2048, T.p[1]); q.rotation.y = Math.atan2(T.n[0], T.n[1]); q.receiveShadow = true; scene.add(q); }
      if (m.sign) await banner(m.sign);
      if (m.plants) (W.plants ||= []).push(...m.plants);
      if (m.emblem) W.emblem = m.emblem; for (const p of m.posts || []) W.posts.add({ x: p[0], z: p[1], r: p[2] }, p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1); for (const [p, q] of m.walls || []) wallSeg(p, q, 3);
    } else if (b.n && b.in) W.named.push({ n: b.n, id: b.id, x: cx, z: cz, h: H, r: out, s: b.s });
    if (!keep) continue;
    const G = C[b.s], tint = b.s === 'house' ? HOUSE[rand() * HOUSE.length | 0] : ['#ffffff', '#f1ebe1', '#fff6e8', '#e9e4da'][rand() * 4 | 0], seed = rand(), trim = b.s === 'house' ? '#' + new THREE.Color(tint).multiplyScalar(0.8).getHexString() : TRIM[b.s] || '#bdb4a4';
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const a = r[(i || r.length) - 1], p = r[i], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 0.05) continue;
      const n = l < 1.9 ? 0 : Math.max(1, Math.round(l / BAY)), ux = (p[0] - a[0]) / l, uz = (p[1] - a[1]) / l, v = H / FLOOR, bw = n ? l / n : 0, u = n || l;
      G.quad([p[0], 0, p[1]], [a[0], 0, a[1]], [a[0], H, a[1]], [p[0], H, p[1]], tint, [u, 0, 0, 0, 0, v, u, v]); for (let q = 0; q < 4; q++) G.w.push(bw || 0.4, seed);
      if (b.in && l > 3.5) {
        const mx = (a[0] + p[0]) / 2, mz = (a[1] + p[1]) / 2, nx = uz, nz = -ux, col = b.s === 'hostel' ? '#cdbfa8' : b.s === 'stone' ? '#dbc49d' : '#c4bbab';
        if (b.s !== 'glass') for (let k = 1; k <= b.lv; k++) C.solid.box(mx + nx * 0.14, k * FLOOR - 0.12, mz + nz * 0.14, l + 0.63, 0.2, 0.36, col, ux, uz); // long enough to meet round the corner
        if ((b.s === 'academic' || b.s === 'glass') && l > 9) for (let k = 0; k <= n; k += b.s === 'glass' ? 3 : 1) C.solid.box(a[0] + ux * l * k / n + nx * 0.25, 0, a[1] + uz * l * k / n + nz * 0.25, 0.26, H, 0.56, col, ux, uz);
        const post = (s, y, o, w, h, d, c) => C.solid.box(a[0] + ux * s + nx * o, y, a[1] + uz * s + nz * o, w, h, d, c, ux, uz);
        if (b.s === 'office') for (let k = 0; k <= n * 2; k++) post(l * k / n / 2, 0.42, 0.3, 0.09, H - 0.42, 0.6, '#d5d8d6'); // upright sun fins
        if (b.s === 'lab' && l > 9) for (let k = 3; k < n; k += 6) { post(l * k / n, 0, 0.3, 0.55, H + 2.1, 0.62, '#a9b2b4'); post(l * k / n, H + 2.1, 0.4, 0.85, 0.14, 0.8, '#7d8789'); } // air ducts that end above the roof
        wallDetails(detail(mx, mz), a, p, b, n, rand, W.parts);
      }
    }
    C.solid.cap(rings, H, b.s === 'house' ? '#a39480' : '#8f897d');
    for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[(i || r.length) - 1], p = r[i], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l > 0.3) { const ux = (p[0] - a[0]) / l, uz = (p[1] - a[1]) / l, mx = (a[0] + p[0]) / 2, mz = (a[1] + p[1]) / 2; C.solid.box(mx, H - 0.05, mz, l + 0.23, 0.95, 0.24, trim, ux, uz); if (b.in) C.solid.box(mx + uz * 0.03, H + 0.88, mz - ux * 0.03, l + 0.45, 0.1, 0.4, '#d0c7b6', ux, uz); } }
    for (let k = 0, m = b.in ? 5 : 2; k < m; k++) { // stair room, black water tanks on stands, vents
      const x = cx + (rand() - 0.5) * 18, z = cz + (rand() - 0.5) * 18; if (!inPoly(x, z, inset(out, 1.8)) || rings.slice(1).some(h => inPoly(x, z, h))) continue; const u = dir(out);
      if (!k) { C.solid.box(x, H, z, 3.6, 2.7, 4.2, trim, ...u); C.solid.box(x, H + 2.7, z, 4.2, 0.16, 4.8, '#c9c0af', ...u); } else if (k < 4 && b.in) { const ang = Math.atan2(u[0], u[1]); if (k === 3 && (out.length + b.lv) % 3 === 0) { for (let j = 0; j < 4; j++) { const sx = x + u[0] * (j - 1.5) * 2.3, sz = z + u[1] * (j - 1.5) * 2.3; if (inPoly(sx, sz, inset(out, 1.4)) && !rings.slice(1).some(h => inPoly(sx, sz, h))) W.parts.solar.push({ x: sx, z: sz, y: H + 0.02, a: u[0] < 0 === u[1] < 0 ? 0 : 0.0001 }); } } else W.parts.tank.push({ x, z, y: H, a: ang }); } else if (k < 4) { const q = f => Array.from({ length: 12 }, (_, i) => [x + Math.cos(i / 6 * Math.PI) * f, z + Math.sin(i / 6 * Math.PI) * f]); C.solid.box(x, H, z, 1.5, 0.5, 1.5, '#9a9184', ...u); C.solid.prism([q(0.72)], H + 0.5, H + 1.9, '#1d1e20'); C.solid.prism([q(0.5)], H + 1.9, H + 2.1, '#1d1e20'); C.solid.prism([q(0.2)], H + 2.1, H + 2.25, '#2b2c2e'); } else C.solid.box(x, H, z, 0.9, 0.8, 0.9, '#8f9698', ...u);
    }
  }

  for (const b of D.buildings) { // more equipment on large flat roofs. Own random numbers, so nothing else changes
    const out = pairs(b.r[0]), size = Math.abs(out.reduce((s, p, i) => { const q = out[(i || out.length) - 1]; return s + q[0] * p[1] - p[0] * q[1]; }, 0) / 2); if (!b.in || size < 500 || ['main', 'dogra', 'library'].includes(b.m)) continue; const r = rng(Math.round(out[0][0] * 31 + out[0][1] * 7)), xs = out.map(p => p[0]), zs = out.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0, top = b.m === 'mainFront' ? 11 : b.lv * FLOOR + 0.5, ring = inset(out, 2.4), a = Math.atan2(...dir(out)), used = []; if (b.m === 'mainFront') continue;
    for (let k = 0, left = Math.min(14, size / 160); k < 90 && left > 0; k++) { const x = x0 + r() * w, z = z0 + r() * h, q = r(); if (!inPoly(x, z, ring) || b.r.slice(1).some(o => inPoly(x, z, inset(pairs(o), -2))) || used.some(p => Math.hypot(p[0] - x, p[1] - z) < 4) || [...W.parts.tank, ...W.parts.solar].some(p => Math.hypot(p.x - x, p.z - z) < 3.4) || Math.hypot(x - xs.reduce((s, v) => s + v, 0) / xs.length, z - zs.reduce((s, v) => s + v, 0) / zs.length) < 13) continue; used.push([x, z]); left--; if (q < 0.3) W.parts.tank.push({ x, z, y: top, a }); else if (q < 0.65) W.parts.solar.push({ x, z, y: top + 0.02, a: 0 }); else { const g = chunk(x, z).solid, u = [Math.sin(a), Math.cos(a)]; g.box(x, top, z, 1.9, 1.15, 1.1, '#b9bdbb', ...u); g.box(x, top + 1.15, z, 1.2, 0.12, 0.8, '#585d5f', ...u); g.box(x + u[0] * 2.2, top + 0.25, z + u[1] * 2.2, 2.8, 0.35, 0.4, '#a6abaa', ...u); } }
  }
  // ---- roads -----------------------------------------------------------------------------------------------------
  await tick('Laying the roads', 0.45);
  const R = D.roads.map(r => ({ ...r, p: pairs(r.p), foot: r.k === 'foot' })); W.roadList = R; const areas = D.areas.map(a => ({ ...a, r: a.r.map(pairs) }));
  R.forEach(r => { for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]]; W.roads.seg({ ax: a[0], az: a[1], bx: b[0], bz: b[1], r, in: inPoly((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, campus) }); } });
  W.corners = corners(R.filter(r => !r.foot), W);
  // ---- lookups used by the game ------------------------------------------------------------------------------------
  W.nearestRoad = (x, z, { r = 200, inside = true, named = false } = {}) => { let best = null, bd = r; W.roads.near(x, z, r, s => { if (s.r.foot || (inside && !s.in) || (named && !s.r.n)) return; const c = closest(x, z, s); if (c.d < bd) { bd = c.d; best = { ...c, s }; } }); return best; };
  W.bumpAt = (x, z) => { let h = 0; for (const b of W.bumps) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue; const s = Math.abs(dx * b.ux + dz * b.uz), o = Math.abs(-dx * b.uz + dz * b.ux); if (s < 0.5 && o < b.w) h = Math.max(h, 0.07 * (1 - (s / 0.5) ** 2)); } return h; };
  const field = W.field = buildField(D, W, areas); W.heightAt = field.height;
  const strip = (list, extra) => { // ribbons with round joints, so bends have no gaps or sharp corners
    const p = [], ix = [], put = (x, z) => p.push(x, 0, z);
    for (const r of list) { const w = r.w / 2 + extra; for (let i = 0; i < r.p.length; i++) {
      const [x, z] = r.p[i], o = p.length / 3; const K = w > 3 ? 16 : w > 1.5 ? 12 : 8, pv = r.p[i - 1], nx0 = r.p[i + 1], bend = pv && nx0 ? Math.abs(Math.atan2((x - pv[0]) * (nx0[1] - z) - (z - pv[1]) * (nx0[0] - x), (x - pv[0]) * (nx0[0] - x) + (z - pv[1]) * (nx0[1] - z))) : 9; if (bend > 0.012) { put(x, z); for (let k = 0; k < K; k++) put(x + Math.cos(k / K * 2 * Math.PI) * w, z + Math.sin(k / K * 2 * Math.PI) * w); for (let k = 0; k < K; k++) ix.push(o, o + 1 + (k + 1) % K, o + 1 + k); }
      if (!i) continue; const [a, c] = r.p[i - 1], l = Math.hypot(x - a, z - c) || 1, nx = -(z - c) / l * w, nz = (x - a) / l * w, q = p.length / 3; put(a + nx, c + nz); put(x + nx, z + nz); put(x - nx, z - nz); put(a - nx, c - nz); ix.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); return g;
  };
  const roads = R.filter(r => !r.foot), feet = R.filter(r => r.foot), paint = new Geo(), mark = new Geo();
  const other = (x, z, r, e, kerb) => W.roads.near(x, z, 12, q => q.r !== r && !q.r.foot && (r.on?.has(q.r) ? kerb && closest(x, z, q).d < q.r.w / 2 - 0.1 : closest(x, z, q).d < q.r.w / 2 + e)), seg = (r, i) => { const [a, b] = [r.p[i - 1], r.p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, l, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, in: inPoly((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, campus) }; };
  const flatQ = (g, x, z, ux, uz, L, B, c) => { const P = (i, j) => [x + ux * L / 2 * i - uz * B / 2 * j, 0, z + uz * L / 2 * i + ux * B / 2 * j]; g.quad(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1), c); };
  for (const r of roads) for (let i = 1; i < r.p.length; i++) {
    const { a, b, l, ux, uz, in: inn } = seg(r, i); local(...a);
    if (r.w >= 6.5) { for (let s = 2.5; s < l - 2; s += 7) { const x = a[0] + ux * s, z = a[1] + uz * s; if (!other(x, z, r, 1.4)) flatQ(paint, x, z, ux, uz, 2.8, 0.13, '#e2ded2'); } if (r.w >= 7) for (let s = 1.5; s < l - 1; s += 3) for (const e of [-1, 1]) { const o = r.w / 2 - 0.35, x = a[0] + ux * s - uz * o * e, z = a[1] + uz * s + ux * o * e; if (!other(x, z, r, 1)) flatQ(paint, x, z, ux, uz, 3.02, 0.1, '#d8d3c4'); } }
    if (!inn) continue;
    const o = r.w / 2 + 0.16, turn = (p, q) => p && q ? Math.tan(clamp(Math.atan2(ux * q[1] - uz * q[0], ux * q[0] + uz * q[1]), -1.2, 1.2) / 2) * o : 0, pv = r.p[i - 2], nx = r.p[i + 1], from = -turn(pv, pv && [a[0] - pv[0], a[1] - pv[1]]), to = turn(nx, nx && [nx[0] - b[0], nx[1] - b[1]]); // kerbs reach the corner: longer outside a bend, shorter inside
    for (const e of [-1, 1]) for (let s0 = e * from, L = l - e * to - s0, k = 0, m = Math.max(1, Math.round(L / 1.5)), st = L / m; k < m && L > 0.05; k++) { const s = s0 + (k + 0.5) * st; // raised kerbs in black and white
      const x = a[0] + ux * s - uz * o * e, z = a[1] + uz * s + ux * o * e, d = field.roadDist(x, z); if (d < -1.6 || other(x, z, r, 0.7, 1) || W.corners.grid.near(x, z, 1, c => c.edge.some(q => closest(x, z, q).d < 0.5)) || W.roads.near(x, z, 8, q => q.r.foot && closest(x, z, q).d < q.r.w / 2 + 0.3)) continue; detail(x, z, 'k').box(x, -0.04, z, st + 0.02, 0.19, 0.2, r.w >= 4.9 ? ((l > 3 ? k : i) % 2 ? '#d2cdc0' : '#2b2b2d') : '#aba396', ux, uz);
    }
    if (l > 46 && r.w >= 4.5) for (let s = 30 + rand() * 12; s < l - 14; s += 120) { const x = a[0] + ux * s, z = a[1] + uz * s; if (other(x, z, r, 7)) continue; W.bumps.push({ x, z, ux, uz, w: r.w / 2 }); for (let q = 0; q < Math.floor(r.w / 0.5); q++) { const o = -r.w / 2 + 0.25 + q * 0.5, bx = x - uz * o, bz = z + ux * o, g = detail(bx, bz, 'k'), P = (i, y, j) => [bx + ux * i - uz * j, y, bz + uz * i + ux * j], c = q % 2 ? '#c79a20' : '#232326'; for (const [i0, y0, i1, y1] of [[-0.45, 0, -0.18, 0.065], [-0.18, 0.065, 0.18, 0.065], [0.18, 0.065, 0.45, 0]]) g.quad(P(i0, y0, 0.25), P(i1, y1, 0.25), P(i1, y1, -0.25), P(i0, y0, -0.25), c); } } // speed breakers
    for (let s = 8 + rand() * 30; s < l; s += 55 + rand() * 40) { const o = (rand() - 0.5) * r.w * 0.5, x = a[0] + ux * s - uz * o, z = a[1] + uz * s + ux * o; const P = (i, j) => [x + (ux * i - uz * j) * 0.36, 0, z + (uz * i + ux * j) * 0.36]; mark.quad(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1), '#ffffff'); }
  }
  const turnings = new Geo(); for (const c of W.corners.list) { const n = c.arc.length; for (let i = 1; i < n; i++) { const [p, q] = [c.arc[i - 1], c.arc[i]], x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l; const A = [c.c[0], 0, c.c[1]], B = [p[0], 0, p[1]], E = [q[0], 0, q[1]]; c.flip ? turnings.quad(A, E, B, A, '#ffffff') : turnings.quad(A, B, E, A, '#ffffff'); // rounded corner: asphalt, then its kerb
    const k = c.flip ? -0.16 : 0.16, kx = x + uz * k, kz = z - ux * k; if (!W.roads.near(kx, kz, 8, s => closest(kx, kz, s).d < s.r.w / 2 + (s.r.foot ? 0.3 : 0))) detail(kx, kz, 'k').box(kx, -0.04, kz, l + 0.03, 0.19, 0.2, i % 2 ? '#d2cdc0' : '#2b2b2d', ux, uz); } }
  if (D.gate) { const { x, z, dx, dz } = D.gate; for (const e of [-1, 1]) { const at = (a, b) => [x - dz * a + dx * b, z + dx * a + dz * b], P = (a, b) => { const q = at(e * 5.2 + a, e * b); return [q[0], 0, q[1]]; }; flatQ(paint, ...at(e * 5.2, e * 3.4), dx, dz, 0.35, 5.6, '#e6e2d8'); flatQ(paint, ...at(e * 5.2, e * 9), dx, dz, 2, 0.16, '#e6e2d8'); paint.quad(P(-0.45, 8), P(0.45, 8), P(0, 6.7), P(-0.45, 8), '#e6e2d8'); paint.quad(P(0.45, 8), P(-0.45, 8), P(0, 6.7), P(0.45, 8), '#e6e2d8'); } } // stop lines and arrows at the gate
  const zeb = []; for (const f of feet) for (let i = 1; i < f.p.length; i++) W.roads.near((f.p[i - 1][0] + f.p[i][0]) / 2, (f.p[i - 1][1] + f.p[i][1]) / 2, 40, q => { if (q.r.foot || !q.in || q.r.w < 4.5) return; const t = cross({ ax: q.ax, az: q.az, bx: q.bx, bz: q.bz }, { ax: f.p[i - 1][0], az: f.p[i - 1][1], bx: f.p[i][0], bz: f.p[i][1] }); if (t < 0) return; const x = q.ax + (q.bx - q.ax) * t, z = q.az + (q.bz - q.az) * t; if (zeb.some(p => Math.hypot(p[0] - x, p[1] - z) < 24)) return; zeb.push([x, z]); const l = Math.hypot(q.bx - q.ax, q.bz - q.az), ux = (q.bx - q.ax) / l, uz = (q.bz - q.az) / l; for (let o = -q.r.w / 2 + 0.45; o < q.r.w / 2 - 0.2; o += 0.9) flatQ(paint, x - uz * o, z + ux * o, ux, uz, 3, 0.45, '#e6e2d8'); }); // zebra crossings where a footpath meets a road
  for (const a of areas) if (a.k === 'parking') { const r = a.r[0], [ux, uz] = dir(r), xs = r.map(p => p[0]), zs = r.map(p => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2; if (D.oat && Math.hypot(mx - D.oat.x, mz - D.oat.z) < 40) continue; for (let i = -60; i < 60; i += 9) for (let j = -60; j < 60; j += 2.9) { const x = mx + ux * i - uz * (j + 1.45), z = mz + uz * i + ux * (j + 1.45); if (inPoly(x, z, inset(r, 2.2)) && !W.roads.near(x, z, 9, q => closest(x, z, q).d < q.r.w / 2 + 2)) flatQ(paint, x, z, ux, uz, 4.6, 0.1, '#ded9cc'); } }
  scene.add(layer(new THREE.Mesh(strip(feet, 0), roadMaterial('foot')), -8), layer(new THREE.Mesh(strip(roads, 0.42), roadMaterial('kerb')), -7), layer(new THREE.Mesh(strip(roads, 0), roadMaterial('road')), -6), layer(new THREE.Mesh(turnings.build(), roadMaterial('road')), -6.1), layer(new THREE.Mesh(paint.build(), roadMaterial('paint')), -5), layer(new THREE.Mesh(mark.build(), new THREE.MeshStandardMaterial({ map: LIB.cover, alphaTest: 0.5, roughness: 0.8, metalness: 0.2 })), -4.8));

  // campus wall, open where a road passes through
  const G0 = D.gate && chunk(D.gate.x, D.gate.z);
  campus.forEach((b, i) => {
    const a = campus[(i || campus.length) - 1], S = { ax: a[0], az: a[1], bx: b[0], bz: b[1] }, l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, cuts = [];
    for (const r of R) for (let k = 1; k < r.p.length; k++) { const t = cross(S, { ax: r.p[k - 1][0], az: r.p[k - 1][1], bx: r.p[k][0], bz: r.p[k][1] }); if (t >= 0) cuts.push([t * l, r.w / 2 + 2.5]); }
    if (D.gate) { const q = closest(D.gate.x, D.gate.z, S); if (q.d < 24) cuts.push([q.t * l, 32]); }
    for (let s = 0; s < l; s += 6) {
      const e = Math.min(l, s + 6), m = (s + e) / 2; if (cuts.some(c => Math.abs(c[0] - m) < c[1] + 1)) continue;
      const x = a[0] + ux * m, z = a[1] + uz * m; if (W.polys.some(p => inPoly(x, z, p)) || [s, m, e].some(k => W.roads.near(a[0] + ux * k, a[1] + uz * k, 10, q => closest(a[0] + ux * k, a[1] + uz * k, q).d < q.r.w / 2 + 0.6))) continue;
      const g = chunk(x, z).solid; g.box(x, -0.1, z, e - s, 2.1, 0.28, '#a55d42', ux, uz); g.box(x, 2, z, e - s, 0.14, 0.42, '#cdc2ae', ux, uz); g.box(a[0] + ux * s, -0.1, a[1] + uz * s, 0.46, 2.55, 0.46, '#c7bca8', ux, uz);
      const f = detail(x, z); for (let k = 0.75; k < e - s; k += 0.75) f.box(a[0] + ux * (s + k), 2.1, a[1] + uz * (s + k), 0.03, 0.75, 0.03, '#3d4245', ux, uz); for (const y of [2.35, 2.75]) f.box(x, y, z, e - s, 0.03, 0.03, '#3d4245', ux, uz);
      wallSeg([a[0] + ux * s, a[1] + uz * s], [a[0] + ux * e, a[1] + uz * e], 2);
    }
  });
  if (D.gate) {
    const q = gate(D.gate, G0.solid, G0.pane); (W.plants ||= []).push(...q.plants); for (const [a, b] of q.walls) wallSeg(a, b, 6);
    plane(await TX.lettering(D.gate.lines || [D.gate.sign, '']), q.text, q.text.w * 400 / 2048, { transparent: true }); plane(TX.plate(D.gate.number || '1'), q.plate, q.plate.w);
  }
  if (D.oat) for (const [a, b] of theatre(D.oat, chunk(D.oat.x, D.oat.z).solid)) wallSeg(a, b, 3);
  if (D.oat) { const r = rng(3), A = Math.atan2(D.oat.dz, D.oat.dx); for (let i = 0; i < 26; i++) { const k = 1 + r() * 7 | 0, a = A + (r() - 0.5) * 2, R = 11 + k * 2 + 0.25; W.seats.push({ x: D.oat.x + Math.cos(a) * R, z: D.oat.z + Math.sin(a) * R, y: 0.4 + k * 0.42 - 0.45, a: Math.atan2(-Math.cos(a), -Math.sin(a)) }); } } // an audience on the steps

  // ---- what covers each square metre (used to place trees and lamps safely) ----------------------------------------
  const mw = Math.ceil(x1 - x0), mh = Math.ceil(z1 - z0), mk = document.createElement('canvas'); mk.width = mw; mk.height = mh;
  const mg = mk.getContext('2d', { willReadFrequently: true }), trace = (g, rs, s) => { g.beginPath(); for (const r of rs) r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] - x0) * s, (p[1] - z0) * s)); g.closePath(); };
  mg.lineJoin = mg.lineCap = 'round';
  for (const a of areas) if (['wood', 'pitch', 'track', 'water', 'parking', 'paving'].includes(a.k)) { trace(mg, a.r, 1); mg.fillStyle = a.k === 'wood' ? '#00ff00' : '#ff0000'; mg.fill('evenodd'); }
  mg.strokeStyle = mg.fillStyle = '#ff0000';
  for (const r of R) { mg.beginPath(); r.p.forEach((p, i) => mg[i ? 'lineTo' : 'moveTo'](p[0] - x0, p[1] - z0)); mg.lineWidth = r.w + 2.4; mg.stroke(); }
  for (const c of W.corners.list) { trace(mg, [[c.c, ...c.arc]], 1); mg.lineWidth = 2.4; mg.fill(); mg.stroke(); }
  for (const p of W.polys) { trace(mg, [p], 1); mg.lineWidth = 5; mg.fill(); mg.stroke(); }
  if (D.oat) { mg.beginPath(); mg.arc(D.oat.x - x0, D.oat.z - z0, 32, 0, 7); mg.fill(); }
  if (D.gate) { mg.beginPath(); mg.arc(D.gate.x - x0, D.gate.z - z0, 22, 0, 7); mg.fill(); }
  for (const [x, z, r] of D.clear || []) { mg.beginPath(); mg.arc(x - x0, z - z0, r, 0, 7); mg.fill(); }
  const mask = mg.getImageData(0, 0, mw, mh).data, cover = (x, z) => { const i = Math.floor(x - x0), j = Math.floor(z - z0); if (i < 0 || j < 0 || i >= mw || j >= mh) return 1; const o = (j * mw + i) * 4; return mask[o] > 90 ? 1 : mask[o + 1] > 90 ? 2 : 0; };
  W.cover = cover;

  // ---- colour picture of the ground areas --------------------------------------------------------------------------
  await tick('Rolling out the lawns', 0.55);
  const gs = 4096 / (x1 - x0), gc = document.createElement('canvas'); gc.width = 4096; gc.height = Math.round((z1 - z0) * gs); const g = gc.getContext('2d');
  g.fillStyle = '#8f8468'; g.fillRect(0, 0, gc.width, gc.height); g.lineJoin = 'round'; for (const p of W.polys) { trace(g, [p], gs); g.strokeStyle = '#8d8577'; g.lineWidth = 4 * gs; g.stroke(); g.fillStyle = '#6d675c'; g.fill(); }
  const ordered = ['wood', 'park', 'grass', 'paving', 'parking', 'pitch', 'track', 'water'];
  for (const a of [...areas].sort((p, q) => ordered.indexOf(p.k) - ordered.indexOf(q.k))) {
    if (!AREA[a.k]) continue; // lawns and woods: the ground shader grows the grass, and bare soil shows beside paths
    trace(g, a.r, gs); g.fillStyle = AREA[a.k]; g.fill('evenodd'); if (a.k === 'water') { g.strokeStyle = '#bdb6a6'; g.lineWidth = 1.6 * gs; g.stroke(); }
    if (a.k === 'track') { for (let k = 1; k < 7; k++) { trace(g, [inset(a.r[0], k * 1.2)], gs); g.strokeStyle = 'rgba(255,245,235,.75)'; g.lineWidth = 0.9; g.stroke(); } trace(g, [inset(a.r[0], 8.4)], gs); g.fillStyle = '#5f8038'; g.fill(); }
    if (a.k === 'pitch') { const r = a.r[0], big = Math.abs(r.reduce((s, p, i) => { const q = r[(i || r.length) - 1]; return s + q[0] * p[1] - p[0] * q[1]; }, 0) / 2); if (big < 1100) { trace(g, [r], gs); g.fillStyle = big < 700 ? '#3f6b62' : '#97563d'; g.fill(); trace(g, [inset(r, 1)], gs); g.strokeStyle = '#f2efe6'; g.lineWidth = 1; g.stroke(); } else { g.save(); trace(g, [r], gs); g.clip(); g.fillStyle = 'rgba(255,255,220,.06)'; for (let y = 0; y < gc.height; y += 20) g.fillRect(0, y, gc.width, 10); g.restore(); trace(g, [inset(r, 2)], gs); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.stroke(); } }
  }
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 8;

  // ---- trees -----------------------------------------------------------------------------------------------------
  await tick('Planting trees', 0.65);
  const tall = (x, z, R) => !W.walls.near(x, z, R, s => s.h > 2.5 && closest(x, z, s).d < R), tree = (x, z, s, k) => W.trees.push({ x, z, s, k }), pickK = (x, z, avenue) => { const q = rand(); if (q < (avenue ? 0.34 : 0.16) && tall(x, z, 6.5)) return rand() < 0.24 ? 'gulmohar' : 'rain'; if (tall(x, z, 3.8)) return rand() < 0.62 ? 'neem' : 'peepal'; return tall(x, z, 1.7) ? 'ashoka' : null; };
  for (const [x, z, s] of D.bigTrees || []) tree(x, z, s / 1.4, 'neem');
  pairs(D.trees).forEach((p, i) => tree(p[0], p[1], 0.72 + rand() * 0.22, tall(p[0], p[1], 3) ? (i % 9 === 4 ? 'peepal' : 'neem') : 'ashoka'));
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { // avenue trees: crowns meet over the road
    const { a, l, ux, uz, in: inn } = seg(r, i); local(...a); for (let s = rand() * 9; s < l; s += 8.5 + rand() * 5) for (const q of [-1, 1]) { const o = r.w / 2 + 2.3 + rand() * 1.3, x = a[0] + ux * s - uz * o * q, z = a[1] + uz * s + ux * o * q; if (rand() < (inn ? 0.86 : 0.35) && !cover(x, z)) { const k = pickK(x, z, true); if (k) tree(x, z, 0.82 + rand() * 0.42, k); } }
  }
  for (let z = z0; z < z1; z += 11) for (let x = x0; x < x1; x += 11) {
    local(x, z); const px = x + rand() * 11, pz = z + rand() * 11, c = cover(px, pz), q = rand(); if (c === 1) continue; const cl = 0.35 + 1.1 * (Math.sin(px * 0.021) * Math.cos(pz * 0.027) * 0.5 + 0.5); // natural clusters
    if (c === 2 ? q < 0.8 : q < (inPoly(px, pz, campus) ? 0.32 : 0.12) * cl) { const k = pickK(px, pz); if (k) tree(px, pz, (c === 2 ? 0.7 : 0.72) + rand() * 0.5, k); }
  }
  // Keep the approach to the library and the theatre floor free of mapped trunks.
  W.trees = W.trees.filter(t => !(D.oat && Math.hypot(t.x-D.oat.x,t.z-D.oat.z)<30) &&
    !(D.entranceClear || []).some(([x,z,r]) => Math.hypot(t.x-x,t.z-z)<r));
  const seen = new Grid(8), gap = { neem: 3.6, peepal: 3.8, rain: 5, gulmohar: 5, ashoka: 2.2 }; W.trees = W.trees.filter(t => { if (seen.near(t.x, t.z, 6, o => Math.hypot(o.x - t.x, o.z - t.z) < (gap[o.k] + gap[t.k]) / 2)) return false; seen.add(t, t.x, t.z, t.x, t.z); return true; });
  for (const t of W.trees) for (let k = 0; k < 3; k++) { let hit = null; W.roads.near(t.x, t.z, 14, s => { const c = closest(t.x, t.z, s), need = s.r.w / 2 + 0.7; if (c.d < need && (!hit || need - c.d > hit[0])) hit = [need - c.d, c, need, s]; }); if (!hit) break; const [, c, need, s] = hit; let nx = t.x - c.x, nz = t.z - c.z; const l = Math.hypot(nx, nz); if (l < 0.05) { nx = -(s.bz - s.az); nz = s.bx - s.ax; } const q = Math.hypot(nx, nz) || 1; t.x = c.x + nx / q * need; t.z = c.z + nz / q * need; } // a mapped tree that lands on a road moves to its edge
  W.trees = W.trees.filter(t => !W.corners.list.some(c => Math.hypot(t.x - c.c[0], t.z - c.c[1]) < 9 && inPoly(t.x, t.z, [c.c, ...c.arc])));
  const circles = D.circles || []; W.trees = W.trees.filter(t => !circles.some(c => Math.hypot(t.x - c.x, t.z - c.z) < c.r)); // open islands, so a roundabout is seen from far
  W.turns = turns(W); W.trees = clearTurns(W, W.turns);
  for (const t of W.trees) W.posts.add({ x: t.x, z: t.z, r: (t.k === 'peepal' ? 0.5 : t.k === 'neem' ? 0.24 : 0.3) * t.s }, t.x - 0.7, t.z - 0.7, t.x + 0.7, t.z + 0.7);
  field.litter(W.trees); const woods = W.trees.length; for (const p of W.plants || []) tree(...p);
  for (const r of W.polys) if (inPoly(r[0][0], r[0][1], campus)) r.forEach((p, i) => { const a = r[(i || r.length) - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 7) return; local(...a); const nx = (p[1] - a[1]) / l, nz = -(p[0] - a[0]) / l; for (let s = 1.5; s < l - 1.5; s += 1.5 + rand() * 1.6) { if (Math.sin(s * 0.35 + a[0]) < 0.1) continue; const o = 1.5 + rand() * 0.9, x = a[0] + (p[0] - a[0]) * s / l + nx * o, z = a[1] + (p[1] - a[1]) * s / l + nz * o; if (field.at(x, z, 3) > 25 && field.roadDist(x, z) > 1.4) tree(x, z, 0.7 + rand() * 0.5, rand() < 0.14 ? 'bloom' : 'bush'); } });
  W.trees = clearTurns(W, W.turns); field.finish();
  W.forest = new Forest(scene, await trees, W.trees, field); W.grass = grass(scene); W.litter = litter(scene);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), groundMaterial(gt, false)); base.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); const far = new THREE.Mesh(new THREE.CircleGeometry(6000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f6a4e', roughness: 1 })); scene.add(layer(far, -10), layer(base, -9));
  W.patch = layer(new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 106, 106).rotateX(-Math.PI / 2), groundMaterial(gt, true)), -8.5); scene.add(W.patch);

  // ---- street lamps and parked cars --------------------------------------------------------------------------------
  await tick('Switching on the lamps', 0.8);
  rand = rng(11); const lamps = circles.flatMap(c => [0, 1, 2].map(i => ({ x: c.x, z: c.z, a: i * 2.094 }))), cars = [],  M = new THREE.Matrix4();
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { const { a, l, ux, uz } = seg(r, i); for (let s = 12; s < l; s += 34) { const o = r.w / 2 + 1, x = a[0] + ux * s - uz * o, z = a[1] + uz * s + ux * o; if (inPoly(x, z, campus) && !(D.gate && Math.hypot(x - D.gate.x, z - D.gate.z) < 20) && !(D.oat && Math.hypot(x - D.oat.x, z - D.oat.z) < 30) && !W.roads.near(x, z, 9, q => closest(x, z, q).d < q.r.w / 2 + 0.7) && !W.polys.some(p => inPoly(x, z, p)) && !lamps.some(q => Math.hypot(q.x - x, q.z - z) < 20) && !W.posts.near(x, z, 1.2, p => Math.hypot(p.x - x, p.z - z) < 1)) lamps.push({ x, z, a: Math.atan2(uz, -ux) }); } }
  for (const a of areas) if (a.k === 'parking') { const r = a.r[0], [ux, uz] = dir(r), xs = r.map(p => p[0]), zs = r.map(p => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2; for (let i = -60; i < 60; i += 9) for (let j = -60; j < 60; j += 2.9) { const x = mx + ux * i - uz * j, z = mz + uz * i + ux * j; if (rand() < 0.6 && !(D.oat && Math.hypot(x - D.oat.x, z - D.oat.z) < 36) && inPoly(x, z, inset(r, 2.6)) && !W.roads.near(x, z, 9, q => closest(x, z, q).d < q.r.w / 2 + 2)) cars.push({ x, z, a: Math.atan2(ux, uz) + (rand() < 0.5 ? Math.PI : 0) }); } }
  const under = D.gate ? [-1, 1].map(e => ({ x: D.gate.x - D.gate.dz * e * 5.2, z: D.gate.z + D.gate.dx * e * 5.2 - 1.75, a: 0, y: 5.1 })) : []; // lights under the gate beam
  const lg = new Geo(); const oct = (r, y0, y1, c, x = 0, z = 0) => lg.prism([Array.from({ length: 8 }, (_, i) => [x + Math.cos(i / 4 * Math.PI) * r, z + Math.sin(i / 4 * Math.PI) * r])], y0, y1, c); oct(0.17, 0, 0.5, '#4a5150'); oct(0.085, 0.5, 3.6, '#5b6361'); oct(0.065, 3.6, 7, '#5b6361'); lg.box(0, 6.92, 0.85, 0.07, 0.07, 1.8, '#5b6361'); lg.box(0, 6.86, 1.75, 0.26, 0.1, 0.62, '#3e4544'); lg.box(0, 6.84, 1.75, 0.2, 0.03, 0.5, '#f4efdc');
  const inst = (geo, mat, list, f) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length; list.forEach((o, i) => { M.makeRotationY(o.a || 0); M.setPosition(o.x, 0, o.z); m.setMatrixAt(i, M); f && f(m, i, o); }); m.computeBoundingSphere(); m.frustumCulled = false; scene.add(m); return m; };
  { const g = lg.build(), cells = new Map(); for (const l of lamps) { const k = Math.floor(l.x / SMALL) + ',' + Math.floor(l.z / SMALL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(l); } for (const [k, list] of cells) { const m = inst(g, solid, list), [i, j] = k.split(',').map(Number); m.castShadow = true; m.frustumCulled = true; W.near.push({ m, x: (i + 0.5) * SMALL, z: (j + 0.5) * SMALL, r: 1.6 }); } } for (const l of lamps) W.posts.add({ x: l.x, z: l.z, r: 0.15 }, l.x - 0.3, l.z - 0.3, l.x + 0.3, l.z + 0.3);
  const tx = TX.glow(), pool = inst(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(0, 0.03, 1.7), new THREE.MeshBasicMaterial({ map: TX.glow('#000'), depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor }), [...lamps, ...under]); pool.renderOrder = 11; pool.material.color.multiplyScalar(9); // lamp light multiplies the ground colour, so it looks lit and not painted
  const bp = []; for (const l of [...lamps, ...under]) bp.push(l.x + Math.sin(l.a) * 1.75, l.y || 6.78, l.z + Math.cos(l.a) * 1.75);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); const bulbs = new THREE.Points(pg, new THREE.PointsMaterial({ map: tx, size: 2.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); bulbs.frustumCulled = false; scene.add(bulbs); W.night.push(pool, bulbs); W.lamps = [...lamps, ...under];
  for (const c of cars) for (const k of [-1, 1]) { const x = c.x + Math.sin(c.a) * k, z = c.z + Math.cos(c.a) * k; W.posts.add({ x, z, r: 0.95 }, x - 1, z - 1, x + 1, z + 1); }

  await tick('Hanging the name boards', 0.88); const parts = await loading;
  // Private copies only: logos/logos.json links a building or cafe name to an image file in the logos folder.
  try { const r = await fetch('logos/logos.json'); if (r.ok) { const L = await r.json(); if (L._enabled) for (const o of [...D.buildings, ...(D.places || [])]) if (o.n && L[o.n]) o.logo = 'logos/' + L[o.n]; } } catch { /* no logos folder: plain name boards */ }
  const signs = buildSigns(scene, D, W, solid, (x, z, nx, nz, w, flush) => entrance(detail(x, z), W.parts, x, z, nx, nz, w, flush));
  for (const s of W.signs) if (s.nx !== undefined) { let d = 0; while (d < 26 && field.roadDist(s.x + s.nx * d, s.z + s.nz * d) > 0) d++; if (d < 26) field.wear(s.x + s.nx, s.z + s.nz, s.x + s.nx * d, s.z + s.nz * d); } // worn paths: from doors to the road, and across corners
  W.corners.list.forEach((c, i) => { if (i % 3) return; const e = q => { const x = q[0] - c.c[0], z = q[1] - c.c[1], l = Math.hypot(x, z) || 1; return [q[0] + x / l * 6, q[1] + z / l * 6]; }; field.wear(...e(c.arc[0]), ...e(c.arc.at(-1))); }); field.tex.needsUpdate = true;
  for (const b of D.buildings) { // buildings without a board: one door on the wall that faces the nearest road
    if (!b.in || b.m || b.n) continue; const r = pairs(b.r[0]); let best = null; r.forEach((p, i) => { const a = r[(i || r.length) - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 3.6) return; const n = Math.max(1, Math.round(l / BAY)), s = n > 1 ? (n >> 1) / n : 0.5, x = a[0] + (p[0] - a[0]) * s, z = a[1] + (p[1] - a[1]) * s, nx = (p[1] - a[1]) / l, nz = -(p[0] - a[0]) / l, q = W.nearestRoad(x + nx * 2, z + nz * 2, { r: 60 }); if (W.polys.some(o => inPoly(x + nx * 1.5, z + nz * 1.5, o)) || W.roads.near(x + nx * 1.1, z + nz * 1.1, 9, s => closest(x + nx * 1.1, z + nz * 1.1, s).d < s.r.w / 2 + 0.9)) return; const d = q ? q.d : 99; if (!best || d < best.d) best = { d, x, z, nx, nz }; }); if (best) sideDoor(detail(best.x, best.z), W.parts, best.x, best.z, best.nx, best.nz);
  }
  { const lit = W.signs.filter(s => s.nx !== undefined).map(s => ({ x: s.x + s.nx * 1.6, z: s.z + s.nz * 1.6 - 1.7, a: 0 })), q = inst(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2).translate(0, 0.03, 1.7), pool.material, lit), p = new THREE.BufferGeometry(); // a light over each entrance
    q.renderOrder = 11; p.setAttribute('position', new THREE.Float32BufferAttribute(W.signs.filter(s => s.nx !== undefined).flatMap(s => [s.x + s.nx * 1.7, 2.7, s.z + s.nz * 1.7]), 3)); const b = new THREE.Points(p, bulbs.material); b.frustumCulled = false; scene.add(b); W.night.push(q, b); }
  const beds = circles.length ? buildCircles(scene, W, circles, solid) : [];
  W.mirrors = placeMirrors(W, W.turns); for (const m of W.mirrors) W.posts.add({ x: m.x, z: m.z, r: 0.12 }, m.x - 0.2, m.z - 0.2, m.x + 0.2, m.z + 0.2);
  W.gate = D.gate; W.life = streetLife(scene, W, { cars, rand, areas, parts, folk: await folk, fleet: await fleet }); scatter(scene, W, parts.flowers, W.life.matt, beds, { r: 0.6 });
  W.stats = { signs, buildings: D.buildings.length, trees: woods, bushes: W.trees.length - woods, lamps: lamps.length, cars: cars.length, roads: R.length, crossings: zeb.length, bumps: W.bumps.length };

  for (const C of chunks.values()) for (const k of Object.keys(C)) if (!C[k].empty) { const m = new THREE.Mesh(C[k].build(), k === 'solid' ? solid : W.mats[k]); m.castShadow = m.receiveShadow = true; m.layers.enable(3); scene.add(m); } // layer 3: counts as a roof in the rain
  for (const c of small.values()) { const m = new THREE.Mesh(c.g.build(), c.k === 'k' ? kerbM : solid); m.castShadow = c.k === 'd'; m.receiveShadow = true; scene.add(m); W.near.push({ m, x: c.x, z: c.z, r: c.k === 'k' ? 0.9 : 1 }); c.g = null; }
  for (const k of ['ac', 'meter']) W.parts[k] = W.parts[k].filter(o => o.y > 2.3 || !W.parts.door.some(d => Math.hypot(d.x - o.x, d.z - o.z) < 1.8)); // nothing in front of a door
  for (const [k, r] of [['ac', 0.35], ['meter', 0.3], ['door', 0.5], ['rail', 0.4], ['tank', 1.2], ['solar', 1]]) scatter(scene, W, parts[k], k === 'door' ? W.life.paint : W.life.matt, W.parts[k], { r, shadow: k !== 'meter' });
  W.partsOf = parts; chunks.clear(); small.clear(); // the graphics card has its own copy now

  return W;
}

// Glass for the hand-made landmarks: window grid, dark rooms behind, some lit at night.
function paneMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  return patch(m, { night: uni.night }, s => {
    V(s, '#include <common>', '#include <common>\nvarying vec3 wP, wN;'); V(s, '#include <fog_vertex>', '#include <fog_vertex>\n wP = position; wN = normal;');
    F(s, '#include <common>', '#include <common>\nvarying vec3 wP, wN; uniform float night; float fr; vec3 pE;\n' + GLSL);
    F(s, '#include <color_fragment>', `vec3 N = normalize(wN); vec2 u = vec2(dot(wP.xz, vec2(-N.z, N.x)), wP.y) / vec2(1.25, 1.35); vec2 c = floor(u), f = abs(fract(u) - .5), w = fwidth(u); fr = abs(N.y) > .6 ? 0. : max(smoothstep(.5 - .035 - w.x, .5 - .02, f.x), smoothstep(.5 - .03 - w.y, .5 - .015, f.y)) * smoothstep(.6, .2, max(w.x, w.y)); float r = h21(c), room = h21(floor(u / vec2(4., 2.8)) + 3.);
      vec3 G = mix(vec3(.02, .026, .032), vec3(.10, .095, .08), step(.7, r) * .7) + vec3(.02, .035, .045); diffuseColor.rgb = mix(G, vec3(.34, .31, .27), fr); pE = mix(vec3(1., .74, .42), vec3(.85, .93, 1.), step(.6, room)) * step(.52, room) * night * (1. - fr) * (.35 + .4 * r);`);
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.07, .6, fr);'); F(s, '#include <metalnessmap_fragment>', 'float metalnessFactor = mix(.55, 0., fr);'); F(s, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += pE;');
  });
}

// Rounded road corners. Each has the sharp corner point c, the curve arc, and the two straight edges it replaces. Also notes which roads run straight on into each other.
function corners(roads, W) {
  const list = [], grid = new Grid(24), done = new Grid(12);
  for (const r of roads) for (const p of r.p) {
    const [x, z] = p; if (!inPoly(x, z, W.campus) || done.near(x, z, 1, q => Math.hypot(q.x - x, q.z - z) < 0.5)) continue; done.add({ x, z }, x, z, x, z); const arm = [];
    W.roads.near(x, z, 1, s => { if (s.r.foot || closest(x, z, s).d > 0.35) return; for (const [qx, qz] of [[s.ax, s.az], [s.bx, s.bz]]) { const l = Math.hypot(qx - x, qz - z); if (l > 0.6 && !arm.some(a => a.ux * (qx - x) + a.uz * (qz - z) > l * 0.995)) arm.push({ r: s.r, l, h: s.r.w / 2, ux: (qx - x) / l, uz: (qz - z) / l, a: Math.atan2(qz - z, qx - x) }); } });
    for (const a of arm) for (const b of arm) if (a.r !== b.r && a.ux * b.ux + a.uz * b.uz < -0.87) (a.r.on ||= new Set()).add(b.r);
    arm.sort((a, b) => a.a - b.a); if (arm.length > 1) arm.forEach((a, i) => {
      const b = arm[(i + 1) % arm.length], t = (b.a - a.a + Math.PI * 2) % (Math.PI * 2); if (t < 0.45 || t > 2.6) return; const s = Math.sin(t), da = (b.h + a.h * Math.cos(t)) / s, db = (a.h + b.h * Math.cos(t)) / s, c = [x + a.ux * da - a.uz * a.h, z + a.uz * da + a.ux * a.h], k = Math.tan(t / 2);
      for (let R = Math.min(5, (a.l - da) * k * 0.95, (b.l - db) * k * 0.95); R > 0.8; R *= 0.75) { const T = R / k, p0 = [c[0] + a.ux * T, c[1] + a.uz * T], p1 = [c[0] + b.ux * T, c[1] + b.uz * T], o = [p0[0] - a.uz * R, p0[1] + a.ux * R], g0 = Math.atan2(p0[1] - o[1], p0[0] - o[0]), dg = Math.atan2(Math.sin(Math.atan2(p1[1] - o[1], p1[0] - o[0]) - g0), Math.cos(Math.atan2(p1[1] - o[1], p1[0] - o[0]) - g0)), n = Math.max(3, Math.round(Math.abs(dg) * R / 0.8)), arc = Array.from({ length: n + 1 }, (_, i) => [o[0] + Math.cos(g0 + dg * i / n) * R, o[1] + Math.sin(g0 + dg * i / n) * R]);
        if (arc.some(q => W.walls.near(q[0], q[1], 2, w => closest(q[0], q[1], w).d < 0.9))) continue; const edge = [p0, p1].map(q => ({ ax: c[0], az: c[1], bx: q[0], bz: q[1] })), area = (arc[0][0] - c[0]) * (arc[n][1] - c[1]) - (arc[n][0] - c[0]) * (arc[0][1] - c[1]), v = { c, arc, edge, flip: area > 0 }; list.push(v); grid.add(v, Math.min(c[0], p0[0], p1[0]), Math.min(c[1], p0[1], p1[1]), Math.max(c[0], p0[0], p1[0]), Math.max(c[1], p0[1], p1[1])); break; } });
  }
  return { list, grid };
}

function dir(r) { let b = 0, u = [1, 0]; r.forEach((p, i) => { const a = r[(i || r.length) - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l > b) { b = l; u = [(p[0] - a[0]) / l, (p[1] - a[1]) / l]; } }); return u; }

// Small top-down picture used by the minimap and the big map (1 px = 1 m).
export function drawMap(D, W) {
  const [x0, z0, x1, z1] = D.box, c = document.createElement('canvas'); c.width = x1 - x0; c.height = z1 - z0; const g = c.getContext('2d'); g.translate(-x0, -z0); g.lineJoin = g.lineCap = 'round';
  const path = rs => { g.beginPath(); for (const r of rs) { r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); } };
  g.fillStyle = '#e4dfd0'; g.fillRect(x0, z0, c.width + 1, c.height + 1); path([W.campus]); g.fillStyle = '#d3deb5'; g.fill();
  for (const a of D.areas) { path(a.r.map(pairs)); g.fillStyle = { wood: '#a9c48a', park: '#b4d094', grass: '#b9d49a', pitch: '#9cc58a', track: '#d98e6d', water: '#7fc0dc', parking: '#cfcabd', paving: '#dccbb4' }[a.k]; g.fill('evenodd'); }
  for (const r of W.roadList) if (r.foot) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.strokeStyle = '#c9a888'; g.lineWidth = 2; g.stroke(); }
  for (const [ex, cl] of [[3, '#a39c8c'], [0, '#ffffff']]) for (const r of W.roadList) if (!r.foot) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.strokeStyle = cl; g.lineWidth = r.w + ex; g.stroke(); }
  for (const b of D.buildings) { path(b.r.map(pairs)); g.fillStyle = !b.in ? '#bdb5a5' : b.n ? '#a9583f' : '#c08a6d'; g.fill('evenodd'); }
  if (D.oat) {
    const {x,z,dx,dz}=D.oat, a=Math.atan2(dz,dx);
    g.save(); g.translate(x,z); g.rotate(a); g.fillStyle='#944932'; g.fillRect(-8.5,-10,9,20);
    for (let r=12;r<30;r+=4) { g.beginPath(); g.arc(0,0,r,-1.15,1.15); g.strokeStyle='#9a7659'; g.lineWidth=2.6; g.stroke(); }
    g.restore();
  }
  path([W.campus]); g.strokeStyle = '#0b5d3a'; g.lineWidth = 4; g.setLineDash([14, 8]); g.stroke(); return c;
}
