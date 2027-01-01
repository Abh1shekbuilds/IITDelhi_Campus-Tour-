// The sides of all roads as long unbroken lines: straight edges and round corners are found first, then joined end to end.
// Kerb stones, the sand along them and the white edge line all follow these lines, so nothing stops short at a corner.
import { Geo, clamp, closest } from '../geo.js';

const OUT = 0.16, hyp = Math.hypot, FULL = 0.15, LOW = 0.03; // middle of the kerb stands 16 cm outside the asphalt

export function roadSides(roads, W, inside, hard) { // returns [{ p: points, main: wide road on the piece before each point, in: inside the campus, loop }]. The land is always on the same hand
  const runs = [], covered = (x, z) => W.roads.near(x, z, 9, s => !s.r.foot && closest(x, z, s).d < s.r.w / 2 + OUT - 0.04), cut = (x, z) => W.corners.grid.near(x, z, 1, c => c.edge.some(q => { const k = closest(x, z, q); return k.d < 0.3 && k.t < 0.9999; }));
  const trace = (at, L, step, ok, main, round) => { // keeps the parts of a line that really are the edge, cut exactly where they end
    const n = Math.max(1, Math.ceil(L / step)), test = s => ok(...at(s)), edge = (a, b) => { for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (test(m)) a = m; else b = m; } return a; }; let from = null, was = null;
    for (let i = 0; i <= n; i++) { const s = L * i / n, on = test(s); if (on && from === null) from = was === null ? 0 : edge(s, was); if (from !== null && (!on || i === n)) { const to = on ? s : edge(was, s); const p = at(from), q = at(to); const m = at((from + to) / 2); if (hyp(q[0] - p[0], q[1] - p[1]) > 0.5 && !(round && runs.some(r => r.round && hyp(r.mid[0] - m[0], r.mid[1] - m[1]) < 0.4))) runs.push({ from, to, at, main, round, mid: m }); from = null; } was = s; }
  };
  for (const r of roads) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 0.01) continue; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, o = r.w / 2 + OUT, pv = r.p[i - 2], nx = r.p[i + 1];
    const turn = (p, q) => p && q ? Math.tan(clamp(Math.atan2(ux * q[1] - uz * q[0], ux * q[0] + uz * q[1]), -1.2, 1.2) / 2) * o : 0, t0 = turn(pv, pv && [a[0] - pv[0], a[1] - pv[1]]), t1 = turn(nx, nx && [nx[0] - b[0], nx[1] - b[1]]); // longer outside a bend, shorter inside
    for (const e of [-1, 1]) { const s0 = -e * t0, L = l - e * t1 - s0; if (L < 0.1) continue; trace(s => { const k = s0 + (e > 0 ? s : L - s); return [a[0] + ux * k - uz * o * e, a[1] + uz * k + ux * o * e]; }, L, 0.4, (x, z) => !covered(x, z) && !cut(x, z), r.w >= 7); } }
  for (const r of roads) for (const [b, a] of [[r.p[0], r.p[1]], [r.p.at(-1), r.p.at(-2)]]) { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1, g = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, o = r.w / 2 + OUT, n = Math.ceil(o * 7); trace(s => [b[0] + Math.cos(g - s / n * Math.PI) * o, b[1] + Math.sin(g - s / n * Math.PI) * o], n, 1, (x, z) => !covered(x, z) && !cut(x, z) && !hard(x, z), false, true); } // round the end of a road, open where it ends in a car park
  for (const c of W.corners.list) { const A = c.flip ? [...c.arc].reverse() : c.arc, P = push(A, OUT), at = s => { const q = clamp(s, 0, P.length - 1), i = Math.min(P.length - 2, q | 0), f = q - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; }; trace(at, P.length - 1, 0.5, (x, z) => !covered(x, z), c.main, true); }
  for (const r of runs) { const p = [r.at(r.from)]; if (r.round) for (let k = Math.floor(r.from + 1.001); k < r.to - 0.001; k++) p.push(r.at(k)); p.push(r.at(r.to)); r.p = p; const q = p[p.length >> 1]; r.in = inside((p[0][0] + q[0]) / 2, (p[0][1] + q[1]) / 2); }
  // join each end to the start that follows it: first those that touch, then small steps where roads of different width meet
  const grid = new Map(), key = (x, z) => Math.round(x / 4) + ',' + Math.round(z / 4), unit = (a, b) => { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }; for (const r of runs) { const k = key(...r.p[0]); grid.get(k)?.push(r) || grid.set(k, [r]); }
  for (const R of [0.3, 3.2]) for (const r of runs) { if (r.next) continue; const e = r.p.at(-1), d = unit(r.p.at(-2), e), gx = Math.round(e[0] / 4), gz = Math.round(e[1] / 4); let best = null, bd = R;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(gx + i + ',' + (gz + j)) || []) { if (q.prev || (q === r && r.p.length < 4) || q.in !== r.in) continue; const s = q.p[0], l = hyp(s[0] - e[0], s[1] - e[1]); if (l >= bd) continue; if (l > 1.2 && Math.abs((s[0] - e[0]) * d[1] - (s[1] - e[1]) * d[0]) > 0.6) { const w = unit(e, s), f = unit(s, q.p[1]), mx = (s[0] + e[0]) / 2, mz = (s[1] + e[1]) / 2; if (w[0] * d[0] + w[1] * d[1] < -0.1 || w[0] * f[0] + w[1] * f[1] < -0.1 || W.roads.near(mx, mz, 9, k => !k.r.foot && closest(mx, mz, k).d < k.r.w / 2 - 0.5)) continue; } best = q; bd = l; }
    if (best) { r.next = best; best.prev = r; } }
  const out = [], seen = new Set(), walk = r => { const c = { p: [], main: [], in: r.in, loop: false }; for (let q = r; q; q = q.next) { if (seen.has(q)) { c.loop = q === r; break; } seen.add(q); while (c.p.length > 1) { const [y, z] = c.p.slice(-2), s = q.p[0], d = unit(y, z); if ((s[0] - z[0]) * d[0] + (s[1] - z[1]) * d[1] > -0.02) break; c.p.pop(); c.main.pop(); if ((s[0] - y[0]) * d[0] + (s[1] - y[1]) * d[1] > 0) break; } q.p.forEach((v, i) => { const l = c.p.at(-1); if (l && hyp(l[0] - v[0], l[1] - v[1]) < 0.3 && !i) return; c.p.push(v); c.main.push(q.main && (i > 0 || (q.prev && q.prev.main))); }); } if (c.loop) { c.p.push(c.p[0]); c.main.push(r.main && r.prev.main); } if (c.p.length > 1) out.push(c); };
  for (const r of runs) if (!r.prev) walk(r); for (const r of runs) if (!seen.has(r)) walk(r); return out;
}

function push(p, d, loop) { // the same line moved sideways towards the land by d metres
  const n = p.length, N = p.map((a, i) => { const b = p[i + 1] || (loop ? p[1] : null), q = b ? [a, b] : [p[i - 1], a], l = hyp(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1; return [-(q[1][1] - q[0][1]) / l, (q[1][0] - q[0][0]) / l]; });
  return p.map((a, i) => { const m = i ? N[i - 1] : loop ? N[n - 2] : N[0], k = N[i], x = m[0] + k[0], z = m[1] + k[1], f = 2 / Math.max(0.5, x * x + z * z); return [a[0] + x * f * d, a[1] + z * f * d]; });
}

export function layKerbs(sides, W, detail) { // kerb stones go into the detail groups; returns the flat sand strip and the white edge lines
  const sand = new Geo(), lines = new Geo(), SHAPE = [[-0.105, -0.2], [-0.09, 0.84], [-0.06, 1], [0.085, 1], [0.1, -0.2]];
  const flat = (g, A, B, i, lo, hi) => g.quad([A[i][0], 0, A[i][1]], [A[i - 1][0], 0, A[i - 1][1]], [B[i - 1][0], 0, B[i - 1][1]], [B[i][0], 0, B[i][1]], lo, null, hi);
  for (const c of sides) { const a = push(c.p, -OUT - 0.4, c.loop), b = push(c.p, -OUT - 0.3, c.loop); for (let i = 1; i < c.p.length; i++) if (c.main[i]) flat(lines, a, b, i, '#d8d3c4'); if (!c.in) continue;
    const at = [0]; for (let i = 1; i < c.p.length; i++) at.push(at[i - 1] + hyp(c.p[i][0] - c.p[i - 1][0], c.p[i][1] - c.p[i - 1][1])); const L = at.at(-1), n = Math.max(1, Math.round(L / 1.1)), st = L / n, P = [], S = []; // stones about 1.1 m long
    const low = (x, z, ux, uz) => { let d = 9; W.roads.near(x, z, 5, q => { if (!q.r.foot) return; const k = hyp(q.bx - q.ax, q.bz - q.az) || 1; if (Math.abs(ux * (q.bz - q.az) - uz * (q.bx - q.ax)) / k > 0.4) d = Math.min(d, closest(x, z, q).d - q.r.w / 2); }); return d; }; // distance to a footpath that crosses
    const put = (x, z, s, ux, uz) => { const d = low(x, z, ux, uz), e = c.loop ? 9 : Math.min(s, L - s), k = clamp((d - 0.1) / 0.7, 0, 1); P.push([x, z]); S.push({ h: (LOW + (FULL - LOW) * k) * clamp(e / 0.5, 0.02, 1), s, worn: k < 0.6 }); return d; };
    for (let i = 1, k = 1; i < c.p.length; i++) { const [A, B] = [c.p[i - 1], c.p[i]], l = at[i] - at[i - 1]; if (l < 1e-4) continue; const ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, xy = s => [A[0] + ux * (s - at[i - 1]), A[1] + uz * (s - at[i - 1])]; if (!P.length) put(...A, 0, ux, uz);
      const marks = []; if (!c.loop) for (const e of [0.5, L - 0.5]) if (e > at[i - 1] + 0.05 && e < at[i] - 0.05) marks.push(e); while (k * st < at[i] - 0.02) { if (k * st > at[i - 1] + 0.02) marks.push(k * st); k++; } for (let s = at[i - 1] + 0.3; s < at[i] - 0.1; s += 0.35) if (low(...xy(s), ux, uz) < 1.2) marks.push(s); marks.sort((p, q) => p - q); for (const s of marks) put(...xy(s), s, ux, uz); put(...B, at[i], ux, uz); }
    const Q = SHAPE.map(q => push(P, q[0], c.loop)), D0 = push(P, -OUT - 0.75, c.loop), D1 = push(P, -0.02, c.loop);
    for (let i = 1; i < P.length; i++) { const m = (S[i].s + S[i - 1].s) / 2, k = Math.floor(m / st), tone = (k * 7919 % 13) / 13, col = S[i].worn && S[i - 1].worn ? '#a59d8e' : k % 2 ? ['#d2cdc0', '#c6c0b1', '#d8d4c9'][tone * 3 | 0] : ['#2b2b2d', '#333234', '#262628'][tone * 3 | 0], g = detail(P[i][0], P[i][1], 'k');
      for (let j = 1; j < SHAPE.length; j++) { const A = Q[j - 1], B = Q[j], y0 = SHAPE[j - 1][1], y1 = SHAPE[j][1]; g.quad([A[i][0], y0 * S[i].h, A[i][1]], [A[i - 1][0], y0 * S[i - 1].h, A[i - 1][1]], [B[i - 1][0], y1 * S[i - 1].h, B[i - 1][1]], [B[i][0], y1 * S[i].h, B[i][1]], col); }
      flat(sand, D0, D1, i, '#000000', '#ffffff'); } }
  return { sand, lines };
}

export function checkSides(W) { // for the tests: breaks in the kerb where two open ends nearly meet, white lines that run into the road, and the length built
  const s = W.sides.filter(c => c.in), ends = s.flatMap((c, k) => c.loop ? [] : [[c.p[0], k], [c.p.at(-1), k]]), breaks = [], astray = []; ends.forEach(([a, i], m) => ends.forEach(([b, j], n) => { const d = hyp(a[0] - b[0], a[1] - b[1]); if (n > m && i !== j && d > 0.02 && d < 2.5) breaks.push(a.map(Math.round)); }));
  for (const c of s) c.p.forEach((a, i) => { const b = c.p[i + 1]; if (!b) return; const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (W.roads.near(x, z, 9, q => !q.r.foot && closest(x, z, q).d < q.r.w / 2 - 0.5)) astray.push([Math.round(x), Math.round(z)]); });
  return { km: +(s.reduce((t, c) => t + c.p.reduce((l, p, i) => i ? l + hyp(p[0] - c.p[i - 1][0], p[1] - c.p[i - 1][1]) : 0, 0), 0) / 1000).toFixed(1), lines: s.length, loops: s.filter(c => c.loop).length, breaks, astray };
}
