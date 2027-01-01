// Runs the traffic for some simulated minutes round every landmark and counts what goes wrong.
// In the browser console, with the game loaded:  (await import('/tools/traffic-check.js')).run()
import { closest } from '../src/geo.js';
export function run(seconds = 60) {
  const g = window.game, W = g.W, T = W.life.traffic, P = { x: 0, z: 0, h: 0 }, r = { samples: 0, overlap: 0, offRoad: 0, inWall: 0, still: 0, mean: 0, turned: 0, n: 0 }, pairs = new Set(), worst = [];
  for (const s of g.stops) { P.x = s.x + 30; P.z = s.z + 30; for (let t = 0; t < seconds * 30; t++) { T.update(1 / 30, P); if (t < 90 || t % 10) continue; r.n++; r.mean += T.list.length;
    for (const o of T.list) { r.samples++; if (o.v < 0.2) r.still++; let e = 9; W.roads.near(o.x, o.z, 12, q => { if (!q.r.foot) e = Math.min(e, closest(o.x, o.z, q).d - q.r.w / 2); }); if (e > 0.1) { r.offRoad++; if (worst.length < 6) worst.push([o.kind, +o.x.toFixed(), +o.z.toFixed(), +e.toFixed(1)]); } if (W.walls.near(o.x, o.z, 1, q => closest(o.x, o.z, q).d < 0.3)) r.inWall++;
      for (const q of T.list) if (q !== o && Math.hypot(q.x - o.x, q.z - o.z) < o.K.l + q.K.l) { const at = (v, k) => [v.x + Math.sin(v.h) * v.K.l * k, v.z + Math.cos(v.h) * v.K.l * k]; let hit = 0; for (const a of [-0.7, 0, 0.7]) for (const b of [-0.7, 0, 0.7]) { const A = at(o, a), B = at(q, b); if (Math.hypot(A[0] - B[0], A[1] - B[1]) < (o.K.w + q.K.w) * 0.8) hit = 1; } r.overlap += hit; } } } }
  r.mean = +(r.mean / r.n).toFixed(1); for (const k of ['overlap', 'offRoad', 'inWall', 'still']) r[k] = (100 * r[k] / r.samples).toFixed(2) + ' %'; delete r.turned; delete r.n; return { ...r, worst };
}
