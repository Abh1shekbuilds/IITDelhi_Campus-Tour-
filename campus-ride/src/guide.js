// Finds the way along the roads of the map and draws it on the ground as yellow arrows.
import * as THREE from 'three';
import { Grid, closest, cross } from './geo.js';
import { layer } from './environment/terrain.js';

const FOOT = 3, STEP = 5, SHOWN = 36; // a metre of footpath counts as three, arrows every 5 m, 36 arrows
export class Route {
  constructor(scene, W) {
    this.W = W; this.pts = []; this.length = 0; this.nodes = []; this.links = []; this.edges = new Grid(24);
    const cell = new Map(), key = (i, j) => i * 100003 + j, node = (x, z) => { // points closer than 0.7 m are one junction
      const i = Math.round(x), j = Math.round(z); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const n of cell.get(key(a, b)) || []) if (Math.hypot(this.nodes[n][0] - x, this.nodes[n][1] - z) < 0.7) return n;
      const n = this.nodes.push([x, z]) - 1; this.links.push([]); const k = key(i, j); cell.has(k) ? cell.get(k).push(n) : cell.set(k, [n]); return n; };
    for (const r of W.roadList) for (let i = 1; i < r.p.length; i++) { // cut every road piece where another one touches or crosses it
      const [a, b] = [r.p[i - 1], r.p[i]], S = { ax: a[0], az: a[1], bx: b[0], bz: b[1] }, l = Math.hypot(b[0] - a[0], b[1] - a[1]), cuts = [0, 1];
      W.roads.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 1, q => { const t = cross(S, q); if (t > 0) cuts.push(t); for (const [x, z] of [[q.ax, q.az], [q.bx, q.bz]]) { const c = closest(x, z, S); if (c.d < 0.6) cuts.push(c.t); } });
      cuts.sort((p, q) => p - q); let last = -1; for (const t of cuts) { const n = node(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); if (last >= 0 && n !== last) { const [ax, az] = this.nodes[last], [bx, bz] = this.nodes[n]; if (W.walls.near((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2 + 1, w => cross({ ax, az, bx, bz }, w) >= 0)) { last = n; continue; } /* the map has covered ways here, the game has a wall */ const cost = Math.hypot(bx - ax, bz - az) * (r.foot ? FOOT : 1); this.links[last].push([n, cost]); this.links[n].push([last, cost]); this.edges.seg({ ax, az, bx, bz, a: last, b: n, cost, foot: r.foot, w: r.w, oneway: !!r.o }); } last = n; }
    }
    // keep only the largest connected part, so there is always a way
    const part = new Int32Array(this.nodes.length).fill(-1); let big = 0, size = 0; for (let i = 0; i < part.length; i++) { if (part[i] >= 0) continue; const q = [i]; part[i] = i; for (const n of q) for (const [m] of this.links[n]) if (part[m] < 0) { part[m] = i; q.push(m); } if (q.length > size) { size = q.length; big = i; } }
    const all = this.edges; this.edges = new Grid(24); const seen = new Set(); for (const c of all.cells.values()) for (const e of c) if (!seen.has(e) && part[e.a] === big) { seen.add(e); this.edges.seg(e); }
    const s = new THREE.Shape([[-0.55, -0.5], [0, 0.1], [0.55, -0.5], [0.55, 0], [0, 0.6], [-0.55, 0]].map(p => new THREE.Vector2(...p))), g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI); // tip towards +z
    this.mesh = layer(new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffd21f', fog: false }), SHOWN), -4.5); this.mesh.receiveShadow = false; this.mesh.count = 0; scene.add(this.mesh);
  }
  nearest(x, z) { for (const r of [12, 50, 200, 900]) { let best = null; this.edges.near(x, z, r, e => { const c = closest(x, z, e), d = c.d + (e.foot ? 3 : 0); if (!best || d < best.d) best = { ...c, d, e }; }); if (best) return best; } return null; }
  to(x, z) { // cost from every junction to this place. Worked out once for each new goal
    this.goal = null; this.pts = []; this.length = 0; const g = this.nearest(x, z); if (!g) return; this.goal = { ...g, end: [x, z] }; const N = this.nodes.length, cost = this.cost = new Float64Array(N).fill(Infinity), next = this.next = new Int32Array(N).fill(-1), heap = [];
    const push = (c, n) => { let i = heap.push([c, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
    for (const [n, k] of [[g.e.a, g.t], [g.e.b, 1 - g.t]]) { cost[n] = g.e.cost * k; push(cost[n], n); }
    while (heap.length) { const [c, n] = pop(); if (c > cost[n]) continue; for (const [m, d] of this.links[n]) if (c + d < cost[m]) { cost[m] = c + d; next[m] = n; push(c + d, m); } }
  }
  from(x, z) { // the way from here, as points. Empty if there is none
    const G = this.goal, s = G && this.nearest(x, z); this.pts = []; this.length = 0; if (!s) return this.pts; const p = [[s.x, s.z]];
    if (s.e !== G.e) { const a = this.cost[s.e.a] + s.e.cost * s.t, b = this.cost[s.e.b] + s.e.cost * (1 - s.t); if (Math.min(a, b) === Infinity) return this.pts; for (let n = a < b ? s.e.a : s.e.b; n >= 0; n = this.next[n]) p.push(this.nodes[n]); }
    p.push([G.x, G.z], G.end); for (let i = 1; i < p.length; i++) this.length += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return this.pts = p;
  }
  look(x, z, h, m) { // the point m metres further along the road, going the way you face and straight on at junctions
    let b = null; this.edges.near(x, z, 9, e => { if (e.foot) return; const c = closest(x, z, e); if (!b || c.d < b.d) b = { ...c, e }; }); if (!b || b.d > 7) return null; const N = this.nodes, { e } = b, fwd = (e.bx - e.ax) * Math.sin(h) + (e.bz - e.az) * Math.cos(h) > 0; let p = [b.x, b.z], from = fwd ? e.a : e.b, to = fwd ? e.b : e.a;
    for (let k = 0; k < 30; k++) { const q = N[to], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (m <= l) return [p[0] + (q[0] - p[0]) * m / l, p[1] + (q[1] - p[1]) * m / l]; m -= l; const a = N[from], ux = q[0] - a[0], uz = q[1] - a[1], ul = Math.hypot(ux, uz) || 1; let best = -0.2, nx = -1; for (const [n] of this.links[to]) { if (n === from) continue; const vx = N[n][0] - q[0], vz = N[n][1] - q[1], c = (ux * vx + uz * vz) / ul / (Math.hypot(vx, vz) || 1); if (c > best) { best = c; nx = n; } } if (nx < 0) return q; p = q; from = to; to = nx; } return p;
  }
  ahead(m) { const p = this.pts; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (m <= l && l) return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * m / l, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * m / l]; m -= l; } return p.at(-1); }
  draw(on) {
    let n = 0; if (on) { const M = new THREE.Matrix4(), p = this.pts; let left = 6 + (STEP - 6 % STEP + this.length) % STEP; // measured from the goal, so the arrows stand still while you ride
      for (let i = 1; i < p.length && n < SHOWN; i++) { const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l && n < SHOWN; left += STEP) { const x = a[0] + (b[0] - a[0]) * left / l, z = a[1] + (b[1] - a[1]) * left / l; M.makeRotationY(Math.atan2(b[0] - a[0], b[1] - a[1])).setPosition(x, this.W.heightAt(x, z) + 0.02, z); this.mesh.setMatrixAt(n++, M); } left -= l; } }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
