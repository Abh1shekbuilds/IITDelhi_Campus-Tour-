// Roundabouts that can be seen from far: an open island with a painted rim, arrow boards with the name, flower beds, and a warning sign before it on every road.
// The names and places come from the map. The look of the islands is an estimate.
import * as THREE from 'three';
import { Geo, inPoly, closest } from '../geo.js';
import { uni, patch, F } from '../rendering/library.js';

const hyp = Math.hypot, LOW = 1.35, STEEL = '#70777a';

function sheet(names) { // arrows on top, then one line for each name, then the triangle
  const c = document.createElement('canvas'), H = c.height = 512 + names.length * 128, g = c.getContext('2d'); c.width = 1024; g.fillStyle = '#f7c21a'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#151515';
  for (let i = 0; i < 4; i++) { const x = 20 + i * 256; g.beginPath(); for (const [a, b] of [[0, 128], [110, 14], [200, 14], [90, 128], [200, 242], [110, 242]]) g.lineTo(x + a, b); g.fill(); } // traffic keeps left, so the arrows point left
  g.textAlign = 'center'; g.textBaseline = 'middle'; names.forEach((n, i) => { const y = 256 + i * 128; g.fillStyle = '#0b5d3a'; g.fillRect(0, y, 1024, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 6; g.strokeRect(10, y + 10, 1004, 108); let s = 84; do g.font = `800 ${s}px Overpass, Arial, sans-serif`; while (g.measureText(n).width > 940 && --s > 30); g.fillText(n, 512, y + 68); });
  const y = H - 256; g.lineJoin = 'round'; g.beginPath(); g.moveTo(128, y + 24); g.lineTo(238, y + 222); g.lineTo(18, y + 222); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#c8201c'; g.lineWidth = 26; g.stroke();
  g.strokeStyle = g.fillStyle = '#151515'; g.lineWidth = 12; for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.57, e = a + 1.35, x = 128 + Math.cos(e) * 38, z = y + 152 + Math.sin(e) * 38; g.beginPath(); g.arc(128, y + 152, 38, a, e); g.stroke(); g.beginPath(); for (const [u, v] of [[22, 0], [-4, 17], [-4, -17]]) g.lineTo(x - Math.sin(e) * u + Math.cos(e) * v, z + Math.cos(e) * u + Math.sin(e) * v); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const uv = (x0, y0, x1, y1) => [x0 / 1024, 1 - y1 / H, x1 / 1024, 1 - y1 / H, x1 / 1024, 1 - y0 / H, x0 / 1024, 1 - y0 / H];
  return { map: t, arrows: uv(0, 0, 1024, 256), name: i => uv(0, 256 + i * 128, 1024, 384 + i * 128), warn: uv(0, H - 256, 256, H) };
}

export function buildCircles(scene, W, list, solid) { // list = [{ n: name, x, z, r: radius of the middle of the road }]. Returns the places for flower beds
  const beds = [], names = [...new Set(list.map(c => c.n))], art = sheet(names), faces = new Geo(), body = new Geo(), road = (x, z, e) => W.roads.near(x, z, 12, s => !s.r.foot && closest(x, z, s).d < s.r.w / 2 + e) || W.corners.list.some(c => hyp(x - c.c[0], z - c.c[1]) < 9 && inPoly(x, z, [c.c, ...c.arc]));
  const post = (x, z, h) => { body.box(x, 0, z, 0.07, h, 0.07, STEEL); W.posts.add({ x, z, r: 0.08 }, x - 0.1, z - 0.1, x + 0.1, z + 0.1); };
  const plate = (x, y, z, nx, nz, w, h, uv) => { const ux = nz, uz = -nx, P = (a, b, o) => [x + ux * a * w / 2 + nx * o, y + b * h, z + uz * a * w / 2 + nz * o]; faces.quad(P(-1, 0, 0.07), P(1, 0, 0.07), P(1, 1, 0.07), P(-1, 1, 0.07), '#fff', uv); };
  for (const c of list) { const W1 = c.r > 10 ? 4.2 : 3; // width of the boards
    const edge = a => { let d = 1; while (d < c.r + 6 && !road(c.x + Math.sin(a) * (d + 0.1), c.z + Math.cos(a) * (d + 0.1), 0.65)) d += 0.1; return d - 0.2; }, at = (a, d) => [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
    const n = Math.max(20, Math.round(c.r * 3)), ring = Array.from({ length: n }, (_, i) => at(i / n * Math.PI * 2, edge(i / n * Math.PI * 2))), y = W.heightAt(c.x, c.z); // the rim follows the real edge of the road
    ring.forEach((b, i) => { const a = ring[(i || n) - 1], l = hyp(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; body.box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, l + 0.1, 0.5, 0.28, i % 2 ? '#f0b91c' : '#1c1c1e', ux, uz); W.walls.seg({ ax: a[0], az: a[1], bx: b[0], bz: b[1], h: 0.5 }); });
    const seen = [], gap = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
    for (const r of W.roadList) { if (r.foot) continue; const ends = [r.p[0], r.p.at(-1)].map(p => hyp(p[0] - c.x, p[1] - c.z) < c.r + 3); if (ends[0] === ends[1] || (r.o && ends[0])) continue; // only roads that lead to the circle
      const p = ends[0] ? r.p : [...r.p].reverse(), along = s => { let i = 1, l = 0; for (;; i++) { l = hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s <= l || i === p.length - 1) break; s -= l; } const u = [(p[i][0] - p[i - 1][0]) / l, (p[i][1] - p[i - 1][1]) / l]; return s > l ? null : [p[i - 1][0] + u[0] * s, p[i - 1][1] + u[1] * s, ...u]; };
      const a = Math.atan2(p[0][0] - c.x, p[0][1] - c.z); if (!seen.some(q => gap(a, q) < 0.6)) {
        seen.push(a); const [x, z] = at(a, edge(a) - 0.95), f = along(14) || [p.at(-1)[0], p.at(-1)[1]], l = hyp(f[0] - x, f[1] - z), nx = (f[0] - x) / l, nz = (f[1] - z) / l, h = W1 / 4; // the board looks down the road
        plate(x, y + LOW, z, nx, nz, W1, h, art.arrows); plate(x, y + LOW + 0.05 + h, z, nx, nz, W1, W1 / 8, art.name(names.indexOf(c.n))); body.box(x, y + LOW - 0.03, z, W1 + 0.06, h + W1 / 8 + 0.11, 0.08, '#3c4144', nz, -nx); for (const e of [-1, 1]) post(x + nz * e * W1 * 0.36, z - nx * e * W1 * 0.36, y + LOW); }
      for (const s of [40, 36, 44, 32, 48, 28, 24]) { const q = along(s); if (!q) continue; const [qx, qz, ux, uz] = q, o = r.w / 2 + 0.95, x = qx - uz * o, z = qz + ux * o; // the rider comes along (-ux, -uz) and keeps left
        if (road(x, z, 0.6) || W.polys.some(k => inPoly(x, z, k)) || W.walls.near(x, z, 2, k => closest(x, z, k).d < 0.6) || W.posts.near(x, z, 2, k => hyp(k.x - x, k.z - z) < k.r + 0.7)) continue;
        const g = W.heightAt(x, z); post(x, z, g + 2.9); plate(x, g + 2, z, ux, uz, 1, 1, art.warn); body.box(x - ux * 0.01, g + 2.15, z - uz * 0.01, 0.5, 0.06, 0.06, STEEL, uz, -ux); break; } }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, d = edge(a) - 1; if (d > 1.6 && !seen.some(q => gap(a, q) < (W1 / 2 + 1) / d) && !beds.some(b => hyp(b.x - at(a, d)[0], b.z - at(a, d)[1]) < 2.6)) beds.push({ x: at(a, d)[0], z: at(a, d)[1], a }); }
  }
  const mat = patch(new THREE.MeshStandardMaterial({ map: art.map, alphaTest: 0.5, roughness: 0.55, side: THREE.DoubleSide }), { night: uni.night }, s => { F(s, '#include <common>', '#include <common>\nuniform float night;'); F(s, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (gl_FrontFacing) totalEmissiveRadiance += diffuseColor.rgb * night * .35; else diffuseColor.rgb = vec3(.12);'); }); // road signs shine back at night
  for (const [g, m] of [[faces, mat], [body, solid]]) { const q = new THREE.Mesh(g.build(), m); q.castShadow = q.receiveShadow = true; scene.add(q); } return beds;
}
