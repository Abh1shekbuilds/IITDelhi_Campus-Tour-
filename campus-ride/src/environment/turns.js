// Road corners and junctions: what hides one arm from the other, plants cut back for the view, and round mirrors where a wall is in the way.
import { closest, cross, inPoly } from '../geo.js';

const hyp = Math.hypot, LOOK = 20; // metres of road a rider should see round the corner
export function turns(W) {
  const G = new Map(), key = p => p[0].toFixed(1) + ',' + p[1].toFixed(1), put = (a, b) => { const k = key(a); if (!G.has(k)) G.set(k, { p: a, n: new Map() }); G.get(k).n.set(key(b), b); };
  for (const r of W.roadList) if (!r.foot) for (let i = 1; i < r.p.length; i++) { put(r.p[i - 1], r.p[i]); put(r.p[i], r.p[i - 1]); }
  const walk = (p, q, L) => { for (let k = 0; k < 40; k++) { const l = hyp(q[0] - p[0], q[1] - p[1]); if (l >= L) return [p[0] + (q[0] - p[0]) * L / l, p[1] + (q[1] - p[1]) * L / l]; L -= l; const nx = [...G.get(key(q)).n.values()].filter(m => key(m) !== key(p)); if (nx.length !== 1) return q; [p, q] = [q, nx[0]]; } return q; }, out = [];
  for (const { p, n } of G.values()) {
    if (!inPoly(p[0], p[1], W.campus)) continue; const arm = [...n.values()].map(q => walk(p, q, LOOK)).filter(a => hyp(a[0] - p[0], a[1] - p[1]) > 12), sight = []; let wall = false;
    for (let i = 0; i < arm.length; i++) for (let j = 0; j < i; j++) { const u = [arm[i][0] - p[0], arm[i][1] - p[1]], v = [arm[j][0] - p[0], arm[j][1] - p[1]]; if ((u[0] * v[0] + u[1] * v[1]) / hyp(...u) / hyp(...v) < -0.82) continue; const s = { ax: arm[i][0], az: arm[i][1], bx: arm[j][0], bz: arm[j][1] }; sight.push(s); if (W.walls.near((s.ax + s.bx) / 2, (s.az + s.bz) / 2, LOOK + 1, w => w.h > 1.5 && cross(s, w) >= 0)) wall = true; }
    if (sight.length && !out.some(o => hyp(o.x - p[0], o.z - p[1]) < 14)) out.push({ x: p[0], z: p[1], arm, sight, wall });
  }
  return out;
}

export function clearTurns(W, list) { // no trunk or bush inside the triangle between the corner and the two arms
  return W.trees.filter(t => !list.some(j => Math.abs(t.x - j.x) < LOOK && Math.abs(t.z - j.z) < LOOK && j.sight.some(s => closest(t.x, t.z, s).d < 1.3 || inPoly(t.x, t.z, [[j.x, j.z], [s.ax, s.az], [s.bx, s.bz]]))));
}

export function placeMirrors(W, list) { // on the outside of the turn, facing the corner
  const out = []; for (const j of list) { if (!j.wall) continue; let sx = 0, sz = 0; for (const a of j.arm) { const l = hyp(a[0] - j.x, a[1] - j.z); sx -= (a[0] - j.x) / l; sz -= (a[1] - j.z) / l; }
    const base = Math.atan2(sz, sx), free = (x, z) => !W.polys.some(p => inPoly(x, z, p)) && !W.walls.near(x, z, 2, s => closest(x, z, s).d < 0.45) && !W.posts.near(x, z, 2, p => hyp(p.x - x, p.z - z) < p.r + 0.3) && !W.roads.near(x, z, 9, s => closest(x, z, s).d < s.r.w / 2 + 0.35) && !W.corners.list.some(c => hyp(x - c.c[0], z - c.c[1]) < 9 && inPoly(x, z, [c.c, ...c.arc]));
    let best = null; for (let d = 3.5; d < 12 && !best; d += 0.5) for (const o of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8]) { const x = j.x + Math.cos(base + o) * d, z = j.z + Math.sin(base + o) * d; if (free(x, z)) { best = { x, z, a: Math.atan2(j.x - x, j.z - z) }; break; } } if (best) out.push(best); }
  return out;
}
