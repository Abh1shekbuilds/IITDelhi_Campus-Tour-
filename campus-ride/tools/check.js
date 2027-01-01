// Campus checker. Tests the finished 3D world and draws a map: red = wrong, yellow = look at it, green = fine.
// In the browser console, with the game loaded:  (await import('/tools/check.js')).check()
import { Rider } from '../src/bike.js';
import { closest, inPoly, pairs } from '../src/geo.js';
import { turns } from '../src/environment/turns.js';

const hyp = Math.hypot;
export function check({ floats = true, show = true } = {}) {
  const g = window.game, W = g.W, D = g.D, out = [], add = (level, kind, x, z, note = '') => out.push({ level, kind, x: +x.toFixed(1), z: +z.toFixed(1), note }), inC = (x, z) => inPoly(x, z, W.campus), done = {};
  const roads = W.roadList.filter(r => !r.foot && r.p.some(p => inC(...p)));
  const onRoad = (x, z) => { let e = 0; W.roads.near(x, z, 9, s => { if (!s.r.foot && s.in) e = Math.max(e, s.r.w / 2 - closest(x, z, s).d); }); return e; };
  const along = (r, step, fn) => { for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, n = Math.ceil(l / step); for (let k = 0; k <= n; k++) fn(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, (b[0] - a[0]) / l, (b[1] - a[1]) / l); } };

  { // 1. ride every road both ways, in the middle and near both edges
    const P = new Rider({ ...W, movers: [] }); let n = 0; for (const r of roads) { let last = null; along(r, 0.5, (x, z, ux, uz) => { if (!inC(x, z)) return; for (const o of [0, r.w / 2 - 0.9, 0.9 - r.w / 2]) { const px = x - uz * o, pz = z + ux * o; P.place(px, pz, Math.atan2(ux, uz)); P.collide(); n++; if (hyp(P.x - px, P.z - pz) > 0.001 && (!last || hyp(last[0] - px, last[1] - pz) > 6)) { last = [px, pz]; add(o ? 2 : 3, 'Road blocked', px, pz, o ? 'near the edge' : 'in the middle'); } } }); }
    done['road samples'] = n; }
  { // 2. anything solid between 0.3 and 3 m above a road
    const seen = new Set(), v = new Float32Array(3); let n = 0; W.patch.parent.traverse(m => { if (!m.isMesh || m.isInstancedMesh || !m.geometry.attributes.position || m.material.isShaderMaterial || m.material.transparent) return; const a = m.geometry.attributes.position.array; if (m.position.lengthSq() || a.length < 72 || m.userData.skip) return;
      for (let i = 0; i < a.length; i += 3) { if (a[i + 1] < 0.3 || a[i + 1] > 3) continue; n++; const k = Math.round(a[i] / 3) + ',' + Math.round(a[i + 2] / 3); if (seen.has(k) || !inC(a[i], a[i + 2])) continue; const e = onRoad(a[i], a[i + 2]); if (e > 0.15) { seen.add(k); add(e > 0.6 ? 3 : 2, 'Part over a road', a[i], a[i + 2], e.toFixed(1) + ' m in, ' + a[i + 1].toFixed(1) + ' m up'); } } });
    for (const c of new Set([...W.posts.cells.values()].flat())) if (inC(c.x, c.z) && onRoad(c.x, c.z) > 0.1) add(3, 'Post on a road', c.x, c.z); done['points above ground'] = n; }
  { // 3. footpaths through walls, buildings inside buildings, trees on roads
    for (const r of W.roadList) if (r.foot) { let last = null; along(r, 1, (x, z) => { if (inC(x, z) && W.polys.some(p => inPoly(x, z, p)) && D.buildings.every(b => !b.r.slice(1).some(h => inPoly(x, z, pairs(h)))) && (!last || hyp(last[0] - x, last[1] - z) > 8)) { last = [x, z]; add(2, 'Footpath inside a building', x, z); } }); }
    const B = D.buildings.filter(b => b.in).map(b => ({ b, r: pairs(b.r[0]) })); for (const p of B) for (const q of B) if (p !== q && p.r.every(c => inPoly(...c, q.r)) && !(q.b.r.slice(1).some(h => inPoly(...p.r[0], pairs(h))))) add(3, 'Building inside a building', ...p.r[0], p.b.n || p.b.id);
    for (const t of W.trees) if (inC(t.x, t.z) && onRoad(t.x, t.z) > 0) add(2, 'Plant on a road', t.x, t.z, t.k); done.plants = W.trees.length; }
  { // 4. turns where something hides the other road 20 m away
    const J = turns(W); done.turns = J.length; done['turns with a wall in the way'] = J.filter(j => j.wall).length; done.mirrors = W.mirrors.length;
    for (const j of J) { if (j.wall && !W.mirrors.some(m => hyp(m.x - j.x, m.z - j.z) < 13)) add(2, 'Blind turn without a mirror', j.x, j.z); if (W.trees.some(t => hyp(t.x - j.x, t.z - j.z) < 24 && j.sight.some(s => closest(t.x, t.z, s).d < 1))) add(2, 'Plant hides a turn', j.x, j.z); } }
  for (const s of g.stops) { g.route.to(s.x, s.z); if (g.route.from(...g.home).length < 2) add(3, 'No way to a landmark', s.x, s.z, s.n); } // 5. every landmark can be reached
  if (floats) done['parts tested for floating'] = loose(W, inC, add); // 6. parts that touch neither ground, wall nor another part
  const count = {}; for (const o of out) { const k = ['', 'green', 'yellow', 'red'][o.level] + ': ' + o.kind; count[k] = (count[k] || 0) + 1; }
  if (show) map(W, out); return { count, done, out };
}

function loose(W, inC, add) { // joins quads that share corners into parts, then looks for parts that hang in the air
  let total = 0; for (const { m } of W.near) { if (m.isInstancedMesh || !m.geometry.index) continue; const a = m.geometry.attributes.position.array, ix = m.geometry.index.array, n = a.length / 3, up = new Int32Array(n).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map();
    for (let i = 0; i < n; i++) { const k = Math.round(a[i * 3] * 50) + ',' + Math.round(a[i * 3 + 1] * 50) + ',' + Math.round(a[i * 3 + 2] * 50), o = at.get(k); if (o === undefined) at.set(k, i); else up[find(i)] = find(o); } for (let i = 0; i < ix.length; i += 3) { up[find(ix[i])] = find(ix[i + 1]); up[find(ix[i])] = find(ix[i + 2]); }
    const box = new Map(); for (let i = 0; i < n; i++) { const f = find(i); let b = box.get(f); if (!b) box.set(f, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], a[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], a[i * 3 + k]); } }
    const L = [...box.values()], e = 0.05, grid = new Map(); L.forEach(b => { for (let i = Math.floor(b[0] / 4); i <= Math.floor(b[3] / 4); i++) for (let j = Math.floor(b[2] / 4); j <= Math.floor(b[5] / 4); j++) { const k = i + ',' + j; grid.has(k) ? grid.get(k).push(b) : grid.set(k, [b]); } });
    for (const b of L) { total++; const x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2; if (b[1] < 0.32 || !inC(x, z)) continue; const r = hyp(b[3] - b[0], b[5] - b[2]) / 2; if (W.walls.near(x, z, r + 1, s => { const q = closest(x, z, s); return q.x > b[0] - 0.1 && q.x < b[3] + 0.1 && q.z > b[2] - 0.1 && q.z < b[5] + 0.1; })) continue;
      const near = []; for (let i = Math.floor(b[0] / 4); i <= Math.floor(b[3] / 4); i++) for (let j = Math.floor(b[2] / 4); j <= Math.floor(b[5] / 4); j++) near.push(...(grid.get(i + ',' + j) || [])); if (near.some(q => q !== b && q[0] < b[3] + e && q[3] > b[0] - e && q[1] < b[4] + e && q[4] > b[1] - e && q[2] < b[5] + e && q[5] > b[2] - e)) continue; add(2, 'Floating part', x, z, `${b[1].toFixed(1)} m up, ${(b[3] - b[0]).toFixed(1)} x ${(b[4] - b[1]).toFixed(1)} x ${(b[5] - b[2]).toFixed(1)}`); } }
  return total;
}

function map(W, out) {
  document.getElementById('checkmap')?.remove(); const c = document.createElement('canvas'), g = c.getContext('2d'), xs = W.campus.map(p => p[0]), zs = W.campus.map(p => p[1]), x0 = Math.min(...xs) - 20, z0 = Math.min(...zs) - 20, s = 1; c.id = 'checkmap'; c.width = (Math.max(...xs) + 20 - x0) * s; c.height = (Math.max(...zs) + 20 - z0) * s; c.style.cssText = 'position:fixed;inset:0;margin:auto;max-width:98vw;max-height:96vh;z-index:99;background:#f4f2ea;border:2px solid #222'; c.title = 'Click to close'; c.onclick = () => c.remove();
  const path = r => { g.beginPath(); r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] - x0) * s, (p[1] - z0) * s)); }; path(W.campus); g.closePath(); g.fillStyle = '#dfeccf'; g.fill(); g.fillStyle = '#b9b2a6'; for (const p of W.polys) { path(p); g.fill(); } for (const r of W.roadList) { path(r.p); g.lineWidth = r.w; g.strokeStyle = r.foot ? '#d8b48f' : '#2f9e55'; g.stroke(); }
  for (const o of [...out].sort((a, b) => a.level - b.level)) { g.beginPath(); g.arc((o.x - x0) * s, (o.z - z0) * s, o.level === 3 ? 9 : 6, 0, 7); g.fillStyle = o.level === 3 ? '#e02020' : '#ffc400'; g.fill(); g.strokeStyle = '#222'; g.lineWidth = 1; g.stroke(); } document.body.append(c);
}
