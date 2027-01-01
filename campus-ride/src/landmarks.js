// Hand-built models for buildings a plain extrusion cannot show. Each gets the real footprint ring from the map.
// Solid parts go in S (matte), glass goes in G (reflective).
import { circle, inset, rng } from './geo.js';

const STONE = '#d3bc95', CONC = '#c4bba9', PALE = '#ddd5c5', DARK = '#6d675d', GLASS = '#34474f';

// Local frame along the longest edge of a footprint.
function frame(r) {
  let best = 0, u = [1, 0];
  r.forEach((b, i) => { const a = r[(i || r.length) - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
  const pr = r.map(p => [p[0] * u[0] + p[1] * u[1], -p[0] * u[1] + p[1] * u[0]]), xs = pr.map(p => p[0]), zs = pr.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return { L: x1 - x0, W: z1 - z0, u, at: (a, b) => [(cx + a) * u[0] - (cz + b) * u[1], (cx + a) * u[1] + (cz + b) * u[0]] };
}
const boxer = (F, g) => (a, y, b, sx, sy, sz, c) => { const [x, z] = F.at(a, b); g.box(x, y, z, sx, sy, sz, c, F.u[0], F.u[1]); };

export const MODELS = {
  // Main Building, tall block. Modelled from a photo of the east front: tan vertical fins, dark recessed windows,
  // two finned rooftop rooms with a curved shaft between them. a() counts metres from the south end.
  main(rings, S, G) {
    const F = frame(rings[0]), s = boxer(F, S), g = boxer(F, G), L = F.L, W = F.W, fl = 3.7, y0 = 5, top = y0 + 6 * fl, r = rng(12);
    const FIN = '#e4bd95', BAND = '#d0a27a', WALL = '#dfb991', LIGHT = '#f0d0ae', south = F.at(L / 2, 0)[1] > F.at(-L / 2, 0)[1] ? 1 : -1, east = F.at(0, 1)[0] > F.at(0, -1)[0] ? 1 : -1, a = m => south * (L / 2 - m);
    s(0, 0, 0, L, 0.35, W, PALE); g(0, 0.35, 0, L - 14, y0 - 0.35, W - 11, GLASS);
    for (let k = 1.2; k <= L; k += (L - 2.4) / 18) for (const b of [-W / 2 + 1, 0, W / 2 - 1]) s(a(k), 0.3, b, 1, y0 - 0.3, 1, WALL);
    g(0, y0, 0, L - 1.6, 6 * fl, W - 3.4, '#2c3236'); s(0, y0 - 0.35, 0, L, 0.6, W - 0.4, WALL);
    for (let k = 0; k < 6; k++) for (const q of [-1, 1]) {
      const y = y0 + k * fl; s(0, y + 0.2, q * (W / 2 - 1.45), L - 1, 1.25, 0.35, BAND); s(0, y + fl - 0.5, q * (W / 2 - 1.3), L - 1, 0.4, 0.8, WALL); s(0, y + 2.45, q * (W / 2 - 1.62), L - 1, 0.09, 0.1, '#8c6f55');
      for (let m = 2.6; m < L - 2; m += 1.55) if (r() < 0.13) s(a(m), y + 1.45, q * (W / 2 - 1.3), 0.85, 0.6, 0.5, '#e9e6df'); // air conditioners
    }
    for (let m = 1.4; m <= L - 1; m += 1.55) for (const q of [-1, 1]) { s(a(m), y0 - 0.4, q * (W / 2 - 0.55), 0.24, 6 * fl + 2.1, 1.1, FIN); s(a(m), y0 - 0.4, q * (W / 2 - 0.06), 0.34, 6 * fl + 2.1, 0.12, LIGHT); }
    for (const q of [-1, 1]) { s(0, top + 0.9, q * (W / 2 - 0.9), L, 0.35, 0.5, FIN); s(q * (L / 2 - 0.4), y0, 0, 0.8, 6 * fl + 1.7, W, WALL); for (let k = 0; k < 6; k++) for (const b of [-W / 4, 0, W / 4]) g(q * (L / 2 + 0.02), y0 + k * fl + 1.2, b, 0.12, 1.5, W / 6, '#26343a'); }
    s(0, top - 0.1, 0, L - 1, 0.3, W - 1, '#b9a68d');
    const room = (m0, m1, h) => { // rooftop room: fins rise past the roof line, window strips between
      const w = m1 - m0, c = a((m0 + m1) / 2), D = W * 0.62; s(c, top, 0, w, h, D, WALL);
      for (const q of [-1, 1]) { for (const y of [0.9, h * 0.55]) g(c, top + y, q * (D / 2 - 0.02), w - 1, h * 0.24, 0.2, '#3a4044'); s(c, top + h - 0.5, q * (D / 2 + 0.25), w + 0.4, 0.5, 0.7, LIGHT); s(c, top + h * 0.42, q * (D / 2 + 0.2), w, 0.4, 0.5, LIGHT); for (let m = m0; m <= m1 + 0.1; m += w / 5) s(a(m), top, q * (D / 2 + 0.35), 0.4, h + 1, 0.9, LIGHT); }
    };
    room(7.5, 21.5, 5); room(36, 48.5, 6.2); room(70, 84, 5);
    { // curved shaft: straight on the north side, rounded towards the south
      const p = [[26.6, 0], [30.2, 0], [30.2, 8.4]]; for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI / 2; p.push([29.6 - Math.sin(t) * 3, 5.6 + Math.cos(t) * 2.8]); }
      const P = (q, b) => { const v = F.at(a(q[0]), b); return [v[0], top + q[1], v[1]]; }, c = '#f0d2b0';
      p.forEach((q, i) => { const n = p[(i + 1) % p.length]; S.quad(P(q, -2.4), P(n, -2.4), P(n, 2.4), P(q, 2.4), c); S.quad(P(q, 2.4), P(n, 2.4), P(n, -2.4), P(q, -2.4), c); });
      for (const b of [-2.4, 2.4]) for (let i = 1; i < p.length - 1; i++) { S.quad(P(p[0], b), P(p[i], b), P(p[i + 1], b), P(p[i + 1], b), c); S.quad(P(p[0], b), P(p[i + 1], b), P(p[i], b), P(p[i], b), c); }
    }
    for (const [m, h] of [[38, 5], [38.6, 4], [44.5, 4.4], [45, 3.4]]) { s(a(m), top + 6, east * 3, 0.12, h, 0.12, '#8b8d8f'); for (let k = 0; k < 3; k++) s(a(m), top + 6 + h - 1.6 - k * 0.1, east * 3 + (k - 1) * 0.45, 0.3, 1.3, 0.16, '#d5d7d8'); }
    { const m = 33.4, C = (t, R, o) => { const v = F.at(a(m + Math.cos(t) * R), east * (4 + o)); return [v[0], top + 2.6 + Math.sin(t) * R, v[1]]; }; s(a(m), top, east * 3.6, 0.2, 2.4, 0.2, '#8b8d8f'); for (let k = 0; k < 14; k++) { const t = k / 7 * Math.PI, n = (k + 1) / 7 * Math.PI, z = C(0, 0, 0); S.quad(z, C(t, 1.3, 0.5), C(n, 1.3, 0.5), z, '#d9dadb'); S.quad(z, C(n, 1.3, 0.5), C(t, 1.3, 0.5), z, '#d9dadb'); } }
    const v = [-F.u[1], F.u[0]], w = F.at(0, -east * (W / 2 + 0.35)); return { h: top + 6, boards: [[w[0], y0 + 0.1, w[1], -v[0] * east, -v[1] * east, 17]] }; // name board on the west side only: the east front has its own lettering
  },
  // Main Building, front wing: sandstone wall, ribbon windows, lettering, pink stairs, planting. First ring edge = the front.
  // s = metres along the front from its north end, t = metres out from the wall.
  mainFront(rings, S, G) {
    const R = rings[0], n = R.length, A = R[0], B = R[1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], o = [d[1], -d[0]], H = 11, r = rng(31);
    const at = (s, t) => [A[0] + d[0] * s + o[0] * t, A[1] + d[1] * s + o[1] * t], box = (s, y, t, sx, sy, sz, c, g = S) => { const p = at(s, t); g.box(p[0], y, p[1], sx, sy, sz, c, d[0], d[1]); };
    const PINK = '#f0b9a2', TAN = '#dcb08a', tones = ['#e0b18a', '#d8a67e', '#e6bb97', '#dba982', '#e9c3a2', '#d3a079'], win = [7, 8.6];
    S.cap([R], H, '#b9a58c'); S.wall(inset(R, 0.35), 0, H, '#c79a74');
    for (let i = 0; i < n; i++) { // sandstone slabs, one by one, leaving a gap for the ribbon windows
      const a = R[i], b = R[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], N = [u[1], -u[0]], front = !i, face = i < 2 || i === n - 1; if (!face) continue;
      const P = (s, y, k = 0) => [a[0] + u[0] * s + N[0] * k, y, a[1] + u[1] * s + N[1] * k], cols = Math.round(l / 1.5), cw = l / cols, ys = [0, 0.9, 1.75, 2.6, 3.5, 4.35, 5.25, 6.1, 7, 8.6, 9.4, 10.2, H];
      const open = (s, y) => (y >= win[0] && y < win[1]) || (front && s > 8.5 && s < 21.6 && y < 2.6);
      for (let c = 0; c < cols; c++) for (let y = 0; y < ys.length - 1; y++) if (!open(c * cw + cw / 2, ys[y])) S.quad(P((c + 1) * cw - 0.02, ys[y] + 0.015), P(c * cw, ys[y] + 0.015), P(c * cw, ys[y + 1]), P((c + 1) * cw - 0.02, ys[y + 1]), tones[r() * 6 | 0]);
      G.quad(P(l, win[0], -0.33), P(0, win[0], -0.33), P(0, win[1], -0.33), P(l, win[1], -0.33), '#3b4a55'); const m = (s, y, w, h, c, k = -0.2) => { const p = P(s, 0, k); S.box(p[0], y, p[2], w, h, 0.22, c, u[0], u[1]); };
      for (let s = 0.6; s < l; s += 1.15) { m(s, win[0], 0.09, 1.6, '#e8dccb'); if (r() < 0.22) m(s + 0.55, win[0] + 0.12, 0.8, 0.55, '#eceae4', -0.12); } m(l / 2, win[1] - 0.5, l, 0.06, '#e8dccb'); m(l / 2, win[0] - 0.1, l, 0.12, '#c99f79', -0.02); m(l / 2, win[1], l, 0.12, '#c99f79', -0.02); m(l / 2, H, l + 0.2, 0.35, '#e8c6a4', -0.02);
    }
    // dark ground-floor glass under the lettering, slot windows further south
    { const p = (s, y) => { const q = at(s, -0.3); return [q[0], y, q[1]]; }; G.quad(p(21.6, 0.2), p(8.4, 0.2), p(8.4, 2.6), p(21.6, 2.6), '#23324a'); for (let s = 8.5; s <= 21.7; s += 1.2) box(s, 0, -0.12, 0.14, 2.6, 0.3, '#d9c3a6'); box(15, 0, -0.1, 13.2, 0.3, 0.4, '#d9c3a6'); box(33, 1.75, 0.02, 18, 0.6, 0.08, '#2a2f36', G); box(33, 2.38, 0.05, 18.4, 0.14, 0.2, TAN); }
    // pink stair: rises northwards to a landing and the upper door
    { const y1 = 3.3, s0 = 9.6, s1 = 5.2; box(2.9, 0, 1.7, 4.6, y1, 3.4, PINK); const k = 11; for (let i = 0; i < k; i++) { const s = s0 + (s1 - s0) * (i + 0.5) / k; box(s, 0, 1.9, (s0 - s1) / k + 0.01, y1 * (i + 1) / k, 2.6, '#e2a78f'); }
      for (const t of [0.45, 3.3]) { const P = (s, y, e) => { const q = at(s, t + e); return [q[0], y, q[1]]; }; for (const [e, f] of [[0.14, 1], [-0.14, -1]]) { const q = [P(s0 + 0.5, 0, e), P(s1, 0, e), P(s1, y1 + 1, e), P(s0 + 0.5, 0.95, e)]; f > 0 ? S.quad(...q, PINK) : S.quad(...q.reverse(), PINK); } S.quad(P(s0 + 0.5, 0.95, 0.14), P(s1, y1 + 1, 0.14), P(s1, y1 + 1, -0.14), P(s0 + 0.5, 0.95, -0.14), '#f8cdb9'); S.quad(P(s0 + 0.5, 0, -0.14), P(s0 + 0.5, 0, 0.14), P(s0 + 0.5, 0.95, 0.14), P(s0 + 0.5, 0.95, -0.14), PINK); }
      box(2.9, y1, 3.3, 4.6, 1, 0.28, PINK); box(0.7, y1, 1.8, 0.28, 1, 3.2, PINK); box(3.4, y1, 0.02, 1.7, 2.3, 0.12, '#5a1f1d'); box(3.4, y1 + 2.4, 0.9, 3, 0.22, 1.9, '#e8c6a4'); }
    // round plaque: left plain. The institute's emblem is a logo slot (see README).
    { const c = at(15, 0.03), y = 5.75; for (const [R0, e, col] of [[0.8, 0.05, '#4b4038'], [0.66, 0.09, '#8b7a68']]) for (let k = 0; k < 28; k++) { const P = t => [c[0] + d[0] * Math.cos(t) * R0 + o[0] * e, y + Math.sin(t) * R0, c[1] + d[1] * Math.cos(t) * R0 + o[1] * e], z = [c[0] + o[0] * e, y, c[1] + o[1] * e], t0 = k / 14 * Math.PI, t1 = (k + 1) / 14 * Math.PI; S.quad(z, P(t1), P(t0), z, col); } }
    // Instance leaves from the existing forest atlas. A low stone edge outlines each bed.
    const plants = [];
    for (const [start,end,t] of [[11,L-1,2.6], [9,L-14,10.6]]) {
      if (end <= start) continue;
      for (const side of [-0.53, 0.53]) box((start+end)/2,0,t+side,end-start,0.23,0.10,'#aa8666');
      for (let s=start+0.35; s<end; s+=0.82) {
        const [x,z]=at(s,t+(r()-0.5)*0.17);
        plants.push([x,z,0.52+r()*0.15, t>5 && r()<0.09 ? 'bloom':'bush']);
      }
    }
    for (const s of [10.4,15.6,22.6,30,38]) plants.push([...at(s,4.4),1.06,'bush']);
    { const c = at(10.2, 9), T = 7.6; for (let k = 0; k < 8; k++) { const q = 0.34 - k * 0.018 + (k === 0 ? 0.1 : 0); S.prism([circle(c[0], c[1], q, 10)], k * T / 8, (k + 1) * T / 8, k % 2 ? '#a39684' : '#978a78'); }
      for (let f = 0; f < 17; f++) { const an = f * 2.4, up = 0.95 - (f / 17) * 1.15, len = 4.7 + r() * 0.8, cx = Math.cos(an), cz = Math.sin(an), Q = v => { const h = len * v; return [c[0] + cx * h * (1 - 0.12 * v), T + up * h - 0.62 * h * h * (0.13 + 0.05 * (1 - up)), c[1] + cz * h * (1 - 0.12 * v)]; };
        for (let k = 1; k < 22; k++) { const p = Q(k / 22), q = Q((k + 0.62) / 22), w = 1.05 * Math.sin(Math.PI * Math.min(1, 0.16 + k / 22 * 0.84)) + 0.1; for (const e of [-1, 1]) { const tip = z => [z[0] - cz * e * w + cx * 0.4, z[1] - w * 0.38, z[2] + cx * e * w + cz * 0.4], a1 = tip(p), col = k % 3 ? '#4d7f35' : '#6a9a48'; S.quad(p, q, a1, a1, col); S.quad(q, p, a1, a1, col); } } } }
    return { plants, h: H, text: { p: at(15, 0.06), n: o, y: 2.75, w: 11.6, lines: ['भारतीय प्रौद्योगिकी संस्थान दिल्ली', 'INDIAN INSTITUTE OF TECHNOLOGY DELHI'] }, emblem: [...at(15, 0), o[0], o[1], 5.75, 1.6], posts: [[...at(10.2, 9), 0.4]], walls: [[at(0.6, 3.5), at(5.2, 3.5)], [at(5.2, 3.5), at(10.1, 3.5)], [at(10.1, 3.5), at(10.1, 0)], [at(0.6, 0), at(0.6, 3.5)]] };
  },
  // Dogra Hall, from photos: three-storey sandstone base with ribbon windows, brick and turquoise at the ground,
  // and one large shell roof that climbs from the low north-west corner to a sharp point in the south-west.
  dogra(rings, S, G) {
    const R = rings[0], [NW, NE, SE, SW] = R, H = 11, mid = [(NW[0] + SE[0]) / 2, (NW[1] + SE[1]) / 2], core = inset(R, 2.2);
    S.prism([inset(R, 0.9)], 0, 0.3, '#b7ab98'); S.wall(core, 0.3, 1, '#4fa3a0'); S.wall(core, 1, 3.4, '#b4583a'); S.cap([R], 3.4, '#8d7a66', true); clad(S, G, R, 3.4, H, [[5, 6.5], [8.2, 9.7]], 5); S.cap([R], H, '#a8957b');
    R.forEach((b, i) => { const a = R[(i || 4) - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [u[1], -u[0]]; for (let s = 2; s < l; s += 5.4) { const x = a[0] + u[0] * s - n[0] * 0.8, z = a[1] + u[1] * s - n[1] * 0.8; S.prism([circle(x, z, 0.32, 10)], 0.9, 3.4, '#cdb796'); S.prism([circle(x, z, 0.36, 10)], 0, 0.9, '#4fa3a0'); if (s + 3 < l) { const g = [a[0] + u[0] * (s + 2.7) - n[0] * 2.12, a[1] + u[1] * (s + 2.7) - n[1] * 2.12]; G.box(g[0], 1.1, g[1], 3.4, 1.9, 0.1, GLASS, u[0], u[1]); } } });
    const C = [12, 17.2, 14.6, 29], E = [NW, NE, SE, SW].map(p => [mid[0] + (p[0] - mid[0]) * 1.03, mid[1] + (p[1] - mid[1]) * 1.03]), P = (u, v, d = 0) => { const w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], sag = 1.7 * (Math.sin(Math.PI * u) + Math.sin(Math.PI * v)) * 0.5; return [0, 1, 2].map(q => q === 1 ? w.reduce((s, k, i) => s + k * C[i], 0) - sag - d : w.reduce((s, k, i) => s + k * E[i][q ? 1 : 0], 0)); }; // u: north-west to north-east, v: north to south
    const n = 30, m = 44, r = rng(9); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = i / n, v = j / m, U = (i + 1) / n, W = (j + 1) / m, g = 0.9 + r() * 0.16, c = (r() < 0.05 ? [0.36, 0.42, 0.5] : [0.6 * g, 0.59 * g, 0.57 * g]).map(x => Math.round(x * 255)); S.quad(P(u, W), P(U, W), P(U, v), P(u, v), '#3f3e3c'); const e = 0.09 / n, f = 0.09 / m; S.quad(P(u + e, W - f, -0.05), P(U - e, W - f, -0.05), P(U - e, v + f, -0.05), P(u + e, v + f, -0.05), `rgb(${c})`); S.quad(P(u, v, 0.42), P(U, v, 0.42), P(U, W, 0.42), P(u, W, 0.42), '#8b7459'); }
    for (let i = 0; i < m; i++) { const a = i / m, b = (i + 1) / m; for (const u of [0, 1]) { const q = [P(u, a, 0.42), P(u, b, 0.42), P(u, b), P(u, a)]; S.quad(...(u ? q.reverse() : q), '#c9a981'); S.quad(...[...q].reverse(), '#c9a981'); } } for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; for (const v of [0, 1]) { const q = [P(a, v, 0.42), P(b, v, 0.42), P(b, v), P(a, v)]; S.quad(...q, '#c9a981'); S.quad(...[...q].reverse(), '#c9a981'); } }
    for (let i = 1; i < 16; i++) { const v = i / 16; for (let k = 0; k < 12; k++) { const a = P(k / 12, v, 0.42), b = P((k + 1) / 12, v, 0.42); S.quad([a[0], a[1] - 0.5, a[2]], [b[0], b[1] - 0.5, b[2]], b, a, '#a88a66'); S.quad([b[0], b[1] - 0.5, b[2]], [a[0], a[1] - 0.5, a[2]], a, b, '#a88a66'); } } // ribs under the shell
    const q = (u, v) => { const p = P(u, v, 0.6); return p; }, wallTo = (a, b, k, c, g) => { for (let i = 0; i < k; i++) { const s = t => q(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), p = s(i / k), e = s((i + 1) / k); (g || S).quad([e[0], H, e[2]], [p[0], H, p[2]], p, e, c); (g || S).quad([p[0], H, p[2]], [e[0], H, e[2]], e, p, c); } }; // hall walls rise to meet the roof
    wallTo([0.1, 0.12], [0.9, 0.12], 10, '#b98f69'); wallTo([0.9, 0.12], [0.9, 0.78], 12, '#b98f69'); wallTo([0.9, 0.78], [0.12, 0.78], 10, '#a87d5a'); wallTo([0.12, 0.78], [0.1, 0.12], 12, '#b98f69');
    for (const [u, v] of [[0.03, 0.96], [0.14, 0.95], [0.03, 0.84], [0.14, 0.84], [0.05, 0.3], [0.05, 0.45], [0.05, 0.6], [0.05, 0.72], [0.3, 0.95], [0.5, 0.95], [0.7, 0.95], [0.25, 0.05], [0.5, 0.05], [0.75, 0.05], [0.95, 0.06], [0.95, 0.35], [0.95, 0.65], [0.95, 0.94]]) { const p = P(u, v, 0.4); S.box(p[0], H, p[2], 0.6, Math.max(0.3, p[1] - H), 0.6, '#c9a27a', ...unit(NW, NE)); }
    { const p = P(0.09, 0.9), u = unit(NW, SW); for (const y of [14.8, 18.6, 22.2]) S.box(p[0], y, p[2], 9, 0.45, 5.6, '#d0ab84', ...u); } // balconies under the point
    { const u = unit(NW, SW), o = [-u[1], u[0]], sg = (o[0] * (NW[0] - NE[0]) + o[1] * (NW[1] - NE[1])) > 0 ? 1 : -1, L = 25, at = (s, t) => [NW[0] + u[0] * (4 + s) + o[0] * sg * t, NW[1] + u[1] * (4 + s) + o[1] * sg * t]; // pink ramps up the west side
      for (let f = 0; f < 3; f++) { const t0 = 1.3 + (f % 2) * 2.7, y0 = f * 3.4, y1 = (f + 1) * 3.4, fwd = f % 2 === 0; for (let i = 0; i < 12; i++) { const a = i / 12, b = (i + 1) / 12, sa = (fwd ? a : 1 - a) * L, sb = (fwd ? b : 1 - b) * L, ya = y0 + (y1 - y0) * a, yb = y0 + (y1 - y0) * b, Q = (s, t, y) => { const p = at(s, t); return [p[0], y, p[1]]; }, two = (...q) => { const c = q.pop(); S.quad(...q, c); S.quad(...q.reverse(), c); }; two(Q(sa, t0, ya), Q(sb, t0, yb), Q(sb, t0 + 2.5, yb), Q(sa, t0 + 2.5, ya), '#a39a8c'); for (const t of [t0, t0 + 2.5]) two(Q(sa, t, ya - 0.3), Q(sb, t, yb - 0.3), Q(sb, t, yb + 1.05), Q(sa, t, ya + 1.05), '#e3aa94'); }
        const e = at(fwd ? L + 1 : -1, 3.9), c = circle(e[0], e[1], 2.9, 18); S.prism([c], y1 - 0.3, y1, '#d79f89', '#a39a8c'); S.wall(c, y1 - 0.3, y1 + 1.05, '#e3aa94'); S.wall([...c].reverse(), y1, y1 + 1.05, '#e3aa94'); S.prism([circle(e[0], e[1], 0.4, 10)], 0, y1, '#d79f89'); } }
    return { h: 29 };
  },
  none() { return { h: 11 }; }, // drawn as part of another model
  // Central Library, from photos: raised entrance with a pink ramp and stairs, name beam, two sandstone floors, ribbed soffit between them.
  library(rings, S, G) {
    const R = rings[0], NAVY = '#1c2433', PINK = '#e2ad97', t0 = inset(R, 5), t1 = inset(R, 1.6), A = R[0], B = R[1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = unit(A, B), o = [u[1], -u[0]], at = (s, t) => [A[0] + u[0] * s + o[0] * t, A[1] + u[1] * s + o[1] * t], box = (s, y, t, a, h, d, c, g = S) => { const p = at(s, t); g.box(p[0], y, p[1], a, h, d, c, u[0], u[1]); }, F = 2.7;
    S.prism([inset(R, 3)], 0, 0.25, '#9b9184'); S.wall(t0, 0.25, F, '#8a6a55'); S.prism([t1], F - 0.35, F, '#a99a86'); G.wall(t0, F, 6, GLASS); for (let s = 3; s < L; s += 5.6) for (const t of [-2.4]) box(s, 0, t, 0.6, F, 0.6, '#b99a7c'); S.cap([t1], 6, '#6d5b4a', true); clad(S, G, t1, 6, 10, [[7.5, 9]], 9, true);
    S.cap([t1], 10, '#8a7863'); S.cap([inset(R, -1.2)], 11.2, '#5d4e40', true); S.wall(inset(R, 4), 10, 11.2, '#54483c'); R.forEach((b, i) => { const a = R[(i || 4) - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), v = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [v[1], -v[0]]; for (let s = 1.5; s < l; s += 3) S.box(a[0] + v[0] * s - n[0] * 1.6, 10.35, a[1] + v[1] * s - n[1] * 1.6, 0.35, 0.85, 5.2, '#8c7660', v[0], v[1]); }); // ribbed soffit
    clad(S, G, inset(R, -1.2), 11.2, 15.2, [[12.9, 14.2]], 3, true); S.cap([inset(R, -1.2)], 15.2, '#a2937c'); S.prism([inset(R, 12)], 15.2, 17.6, '#c7a888');
    const m = L * 0.5; box(m, F, -2.6, 13, 0.1, 5, '#8b8f8a'); box(m, 5.05, 0.15, 12.4, 0.95, 0.5, NAVY); for (const s of [-5.9, 5.9]) box(m + s, F, -1.2, 0.35, 2.4, 2.6, PINK); box(m, F, -3.9, 4.4, 2.35, 0.12, '#22303a', G); for (const s of [-2.2, -1.1, 0, 1.1, 2.2]) box(m + s, F, -3.8, 0.09, 2.35, 0.12, '#b9b4a6'); for (const s of [-3.6, 3.6]) { box(m + s, F + 0.7, -3.8, 1.5, 1.4, 0.08, '#c9a245'); box(m + s, F, 0.1, 3.6, 1, 0.2, PINK); }
    const T = 15, Q = (s, t, y) => { const p = at(m + s, t); return [p[0], y, p[1]]; }, two = (...q) => { const c = q.pop(); S.quad(...q, c); S.quad(...q.reverse(), c); }; for (let i = 0; i < 10; i++) { const a = i / 10, b = (i + 1) / 10, ya = F * (1 - a), yb = F * (1 - b); two(Q(-2.1, a * T, ya), Q(2.1, a * T, ya), Q(2.1, b * T, yb), Q(-2.1, b * T, yb), i % 2 ? '#8d928c' : '#979b94'); for (const s of [-2.35, 2.35]) { const w = 0.22; two(Q(s - w, a * T, ya - 0.35), Q(s - w, b * T, Math.max(0, yb - 0.35)), Q(s - w, b * T, yb + 0.85), Q(s - w, a * T, ya + 0.85), PINK); two(Q(s + w, a * T, ya - 0.35), Q(s + w, b * T, Math.max(0, yb - 0.35)), Q(s + w, b * T, yb + 0.85), Q(s + w, a * T, ya + 0.85), PINK); two(Q(s - w, a * T, ya + 0.85), Q(s - w, b * T, yb + 0.85), Q(s + w, b * T, yb + 0.85), Q(s + w, a * T, ya + 0.85), '#efc0ac'); } for (const h of [0.55, 0.95]) two(Q(0, a * T, ya + h), Q(0, b * T, yb + h), Q(0, b * T, yb + h + 0.05), Q(0, a * T, ya + h + 0.05), '#6f757a'); box(m, ya - 0.05, a * T + 0.7, 0.05, 1, 0.05, '#6f757a'); }
    const st = m + 11; for (let i = 0; i < 16; i++) box(st, 0, 0.6 + (16 - i) * 0.42, 5.2, F * (i + 1) / 16, 0.43, i % 2 ? '#c3bcae' : '#b5ae9f'); box(st, F - 0.3, 0, 5.4, 0.3, 1.6, '#b5ae9f'); box(m + 7.5, F - 0.3, 0.1, 4, 0.3, 1.5, '#b5ae9f'); for (const e of [-2.8, 2.8]) for (let i = 0; i < 4; i++) { const a = [0.4, 2.6, 3.4, 5.6, 7.6], h = [F + 1, F + 0.6, 1.95, 1.65, 0.75], q = (t, y) => { const p = at(st + e, t); return [p[0], y, p[1]]; }; two(q(a[i], h[i] - 0.85), q(a[i + 1], Math.max(0.05, h[i + 1] - 0.85)), q(a[i + 1], h[i + 1]), q(a[i], h[i]), PINK); const z = 0.26, e2 = (t, y, k) => { const p = at(st + e + k, t); return [p[0], y, p[1]]; }; two(e2(a[i], h[i], -z), e2(a[i + 1], h[i + 1], -z), e2(a[i + 1], h[i + 1], z), e2(a[i], h[i], z), '#efc0ac'); two(e2(a[i], h[i] - 0.85, z), e2(a[i + 1], Math.max(0.05, h[i + 1] - 0.85), z), e2(a[i + 1], h[i + 1], z), e2(a[i], h[i], z), PINK); }
    for (const [s, t] of [[-6.2, 4.5], [-5.6, 8.5], [6.0, 11]]) void 0;
    const w = (a, b, c, d) => [at(a, b), at(c, d)]; return { h: 17, sign: { p: at(m, 0.42), n: o, y: 5.1, w: 11.8, text: 'केन्द्रीय पुस्तकालय        CENTRAL LIBRARY', bg: NAVY, fg: '#efe6cf' }, walls: [w(m - 2.6, 0, m - 2.6, T), w(m + 2.6, 0, m + 2.6, T), w(st - 2.8, 0, st - 2.8, 7.4), w(st + 2.8, 0, st + 2.8, 7.4), w(m - 2.6, T * 0.55, m + 2.6, T * 0.55), w(st - 2.8, 6, st + 2.8, 6)] };
  },
  // Lecture Hall Complex, from photos: pale stone wings, taller middle, two curved glass bands at the entrance, white frames on the roof.
  lhc(rings, S, G) {
    const c = rings[1], cx = c.reduce((a, p) => a + p[0], 0) / c.length, cz = c.reduce((a, p) => a + p[1], 0) / c.length, R = 5, q = [[-R, -R], [R, -R], [R, R], [-R, R]].map(p => [cx + p[0], cz + p[1]]), ST = '#d9c4ab';
    q.forEach((b, i) => { const a = q[(i || 4) - 1]; G.quad([b[0], 0.6, b[1]], [a[0], 0.6, a[1]], [cx, 5.2, cz], [cx, 5.2, cz], '#5b8a94'); }); S.prism([inset(q, -0.5)], 0, 0.6, PALE);
    const u = unit([315.2, 195.3], [339.7, 184.9]), n = [u[1], -u[0]], o = [329, 192], at = (s, t) => [o[0] + u[0] * s + n[0] * t, o[1] + u[1] * s + n[1] * t], box = (s, y, t, a, h, d, k, g = S) => { const p = at(s, t); g.box(p[0], y, p[1], a, h, d, k, u[0], u[1]); }, arc = (r, t0) => Array.from({ length: 21 }, (_, i) => { const a = -0.92 + 1.84 * i / 20; return at(Math.sin(a) * r, t0 + Math.cos(a) * r); });
    const back = [at(13, -9), at(-13, -9)].reverse(), band = (r, y0, y1, g, k, top) => { const p = [...arc(r, -7).reverse(), ...[]], poly = [at(-Math.sin(0.92) * r, -9), at(Math.sin(0.92) * r, -9), ...p]; const pos = poly.reduce((s, e, i) => { const b = poly[(i || poly.length) - 1]; return s + b[0] * e[1] - e[0] * b[1]; }, 0) > 0 ? poly : poly.slice().reverse(); if (top) { g.prism([pos], y0, y1, k); S.cap([pos], y0, k, true); } else g.wall(pos, y0, y1, k); };
    band(17.6, 0.2, 3.3, G, '#2c4a4e'); band(19, 3.3, 4.2, S, ST, true); band(18, 4.2, 7.6, G, '#24505a'); band(19.4, 7.6, 8.6, S, ST, true); band(18.6, 8.6, 8.75, S, '#b9ad98', true); for (const p of arc(18.9, -7)) S.box(p[0], 8.6, p[1], 0.05, 1, 0.05, '#8f9290'); for (let i = 0; i < 20; i += 4) { const p = arc(18.2, -7)[i]; S.prism([circle(p[0], p[1], 0.35, 10)], 0, 3.3, ST); }
    const T = 21.5; box(0, 8.6, -6, 30, T - 8.6, 16, ST); for (const e of [-1, 1]) { for (let f = 0; f < 3; f++) { for (const s of [9.4, 12.6]) box(e * s, 10.2 + f * 3.9, 2.02, 2, 1.7, 0.12, '#24424d', G); for (const s of [5.6, 6.6]) box(e * s, 9.6 + f * 3.9, 2.02, 0.45, 2.9, 0.12, '#2a3b42', G); } box(e * 3.6, 9, 1.2, 1.9, 11.5, 2, '#3c3a37'); for (let f = 0; f < 3; f++) { G.box(...(() => { const p = at(e * 3.6, 2.2); return [p[0], 9.8 + f * 3.9, p[1]]; })(), 1.8, 2.2, 0.1, '#24424d', u[0], u[1]); box(e * 3.6, 9.1 + f * 3.9, 2.3, 2, 0.7, 0.3, ST); } }
    for (let f = 0; f < 3; f++) for (let i = -2; i <= 2; i++) for (const y of [0, 1.35]) box(i * 0.62, 9.8 + f * 3.9 + y, 2.05, 0.34, 1.1, 0.12, '#2a3b42', G); box(0, T, -6, 30.6, 0.5, 16.6, '#e6d6c0'); for (let s = -14; s < 14; s += 1.4) { box(s, T + 0.5, 2, 0.06, 1, 0.06, '#c4bdb0'); } box(0, T + 1.45, 2, 28, 0.08, 0.08, '#c4bdb0'); for (const s of [-8, 6]) box(s, T, -6, 5, 2.4, 5, '#dccab2');
    for (const e of [-1, 1]) { const s0 = e * 25; box(s0, 22, -9, 21, 0.55, 10, '#f0e6da'); for (const s of [-9, -4.5, 0, 4.5, 9]) box(s0 + s, 14.6, -4.6, 0.7, 7.4, 0.7, '#f0ddd0'); for (const y of [17, 19.6]) box(s0, y, -4.6, 19, 0.45, 0.5, '#f0ddd0'); box(s0, 14.6, -10.5, 18, 7.4, 6, '#e3c9b8'); }
    return { h: 24, keep: true };
  },
  // Academic Complex East, from a photo: round glass corner under a wide disc roof, slanted entrance columns.
  round(rings, S, G) {
    const c = [451.5, 68], r = 12.6, ST = '#dcc3b3', dir = [-0.62, -0.78], side = [-dir[1], dir[0]], sw = (y0, y1, R, g, k) => g.wall(circle(c[0], c[1], R, 36), y0, y1, k);
    S.prism([circle(c[0], c[1], r, 36)], 3.9, 7.2, ST); sw(7.2, 9.4, r - 0.15, G, '#1d4350'); S.prism([circle(c[0], c[1], r, 36)], 9.4, 11.4, ST); sw(11.4, 13.6, r - 0.15, G, '#1d4350'); S.prism([circle(c[0], c[1], r, 36)], 13.6, 16.4, ST); sw(16.4, 22.4, r - 1, G, '#173a47'); S.cap([circle(c[0], c[1], r, 36)], 16.4, '#b7a596'); sw(0.2, 3.9, r - 2.4, G, '#1c2b31'); S.cap([circle(c[0], c[1], r, 36)], 3.9, '#a8958a', true);
    S.prism([circle(c[0], c[1], r + 3.2, 44)], 22.9, 23.5, '#cfd0ae'); S.cap([circle(c[0], c[1], r + 3.2, 44)], 22.9, '#d8c6bb', true); S.prism([circle(c[0], c[1], r - 0.4, 36)], 22.4, 22.9, '#d8c6bb'); for (let i = 0; i < 18; i++) { const a = i / 9 * Math.PI, x = c[0] + Math.cos(a) * 7, z = c[1] + Math.sin(a) * 7; S.box(x, 23.5, z, 0.25, 1.7, 0.25, '#b98f7c'); } for (const y of [24.3, 25.1]) S.prism([circle(c[0], c[1], 7.3, 30), circle(c[0], c[1], 6.8, 30, true)], y, y + 0.2, '#c49a86');
    for (const e of [-6.5, -2.2, 2.2, 6.5]) { const f = [c[0] + dir[0] * (r - 1.6) + side[0] * e, c[1] + dir[1] * (r - 1.6) + side[1] * e], t = [c[0] + dir[0] * (r + 0.6) + side[0] * e * 1.35, c[1] + dir[1] * (r + 0.6) + side[1] * e * 1.35], w = 0.45, P = (p, y, k) => [p[0] + side[0] * k, y, p[1] + side[1] * k], Q = (p, y, k) => [p[0] + side[0] * k + dir[0] * 0.8, y, p[1] + side[1] * k + dir[1] * 0.8]; for (const [a, b] of [[P, P], [Q, Q]]) { S.quad(a(f, 0, -w), a(f, 0, w), b(t, 7.4, w), b(t, 7.4, -w), ST); S.quad(a(f, 0, w), a(f, 0, -w), b(t, 7.4, -w), b(t, 7.4, w), ST); } for (const k of [-w, w]) { S.quad(P(f, 0, k), Q(f, 0, k), Q(t, 7.4, k), P(t, 7.4, k), ST); S.quad(Q(f, 0, k), P(f, 0, k), P(t, 7.4, k), Q(t, 7.4, k), ST); } }
    { const p = [c[0] + dir[0] * (r + 3), c[1] + dir[1] * (r + 3)]; S.box(p[0], 6.4, p[1], 13, 0.3, 6.5, '#e6d6b6', side[0], side[1]); } return { h: 25, keep: true };
  },
  // Mittal Sports Complex, from a photo: brick hall with a tall glass front and a magenta name band.
  sports(rings, S, G) {
    const R = rings[0]; let best = null; R.forEach((b, i) => { const a = R[(i || R.length) - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = unit(a, b), n = [u[1], -u[0]]; const s = l + n[0] * 12; if (!best || s > best.s) best = { s, l, u, n, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }); const { l, u, n, m } = best, w = Math.min(20, l * 0.7), at = (s, t) => [m[0] + u[0] * s + n[0] * t, m[1] + u[1] * s + n[1] * t], box = (s, y, t, a, h, d, c, g = S) => { const p = at(s, t); g.box(p[0], y, p[1], a, h, d, c, u[0], u[1]); };
    box(0, 3.4, 1.6, w, 6.2, 3.2, '#2a5560', G); box(0, 3.1, 1.6, w + 0.8, 0.4, 3.8, '#c9b9a6'); box(0, 9.6, 1.6, w + 1, 1.7, 3.8, '#93452f'); for (const s of [-w / 2 + 0.6, 0, w / 2 - 0.6]) box(s, 0, 2.6, 0.7, 3.1, 0.7, '#93452f'); return { h: 13, keep: true, sign: { p: at(0, 3.56), n, y: 9.95, w: w * 0.8, text: 'मित्तल स्पोर्ट्स कॉम्प्लेक्स   MITTAL SPORTS COMPLEX', bg: '#b3134f', fg: '#ffffff' } };
  },
};

const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
// Sandstone slabs laid one by one on every edge of a ring, with ribbon windows left open.
function clad(S, G, R, y0, y1, wins, seed, posts) {
  const r = rng(seed), tones = ['#dcb18c', '#d3a37d', '#e3bd9b', '#d8a985', '#e6c4a5', '#cb9a76', '#dcae90'], ys = [y0]; for (const [a, b] of [...wins, [y1, y1]]) { const s = ys[ys.length - 1], k = Math.max(1, Math.round((a - s) / 0.75)); for (let i = 1; i <= k; i++) ys.push(s + (a - s) * i / k); if (b > a) ys.push(b); }
  R.forEach((b, i) => { const a = R[(i || R.length) - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = unit(a, b), n = [u[1], -u[0]], P = (s, y, k = 0) => [a[0] + u[0] * s + n[0] * k, y, a[1] + u[1] * s + n[1] * k], c = Math.max(1, Math.round(l / 1.35)), w = l / c;
    for (let y = 0; y < ys.length - 1; y++) { const win = wins.find(q => q[0] === ys[y]); if (win) { G.quad(P(l, win[0], -0.4), P(0, win[0], -0.4), P(0, win[1], -0.4), P(l, win[1], -0.4), '#33444d'); S.quad(P(l, win[0], 0), P(0, win[0], 0), P(0, win[0], -0.4), P(l, win[0], -0.4), '#cfa582'); S.quad(P(0, win[1], 0), P(l, win[1], 0), P(l, win[1], -0.4), P(0, win[1], -0.4), '#8f6f55'); for (let s = 0.7; s < l; s += posts ? 2.9 : 1.25) { const p = P(s, 0, -0.2); S.box(p[0], win[0], p[2], posts ? 0.42 : 0.1, win[1] - win[0], 0.36, posts ? '#d6ac88' : '#d9cdb9', u[0], u[1]); if (posts && s + 1 < l) { const q = P(s + 1, 0, -0.3); S.box(q[0], win[0], q[2], 0.07, win[1] - win[0], 0.12, '#5c4a3c', u[0], u[1]); } if (r() < 0.12) { const q = P(s + 0.6, 0, -0.1); S.box(q[0], win[0] + 0.1, q[2], 0.85, 0.55, 0.5, '#e4e0d6', u[0], u[1]); } } continue; }
      for (let k = 0; k < c; k++) S.quad(P((k + 1) * w - 0.02, ys[y] + 0.015), P(k * w, ys[y] + 0.015), P(k * w, ys[y + 1]), P((k + 1) * w - 0.02, ys[y + 1]), tones[r() * 7 | 0]); }
    S.quad(P(l, y0, -0.45), P(0, y0, -0.45), P(0, y1, -0.45), P(l, y1, -0.45), '#8c6a50'); for (let y = 0; y < ys.length - 1; y++) if (!wins.some(q => q[0] === ys[y])) S.quad(P(l, ys[y], -0.03), P(0, ys[y], -0.03), P(0, ys[y + 1], -0.03), P(l, ys[y + 1], -0.03), '#9c7658'); const p = P(l / 2, 0, 0); S.box(p[0], y1 - 0.02, p[2], l + 0.3, 0.3, 0.5, '#dcb797', u[0], u[1]); });
}

// Main gate, from photos: tall pillar, long beam over both lanes, two round guard rooms, stone wall with name bands. Sizes are estimates.
// (dx,dz) points into campus. a = metres to the right, b = metres into campus. The entry lane is at a = -5.2, the exit lane at a = 5.2.
export function gate(d, S, G) {
  const u = [-d.dz, d.dx], at = (a, b) => [d.x + u[0] * a + d.dx * b, d.z + u[1] * a + d.dz * b], s = (a, y, b, sx, sy, sz, c) => { const p = at(a, b); S.box(p[0], y, p[1], sx, sy, sz, c, u[0], u[1]); }, drum = (a, b, q, y0, y1, c) => S.prism([circle(...at(a, b), q, 32)], y0, y1, c), walls = [], plants = [], r = rng(3);
  const C = '#cfb5a2', C2 = '#dcc7b6', DK = '#a58a78', CAP = '#e6d8ca', ST = '#8a8071', block = (a, b, w, l) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(a + i * w / 2, b + j * l / 2)); q.forEach((p, i) => walls.push([q[(i || 4) - 1], p])); };
  // pillar on a planted island between the lanes
  s(0, 0, 0, 2.5, 0.5, 9, ST); s(0, 0.5, 0, 2.7, 0.1, 9.2, CAP); s(0, 0.6, 0, 2.1, 0.04, 8.6, '#5b4a35'); s(0, 0.6, 0, 1.9, 0.35, 2.5, DK); block(0, 0, 2.7, 9.2);
  for (const b of [-3.6, -2.7, -1.9, 1.9, 2.7, 3.6]) { const p = at((r() - 0.5) * 0.4, b); plants.push([...p, 0.85 + r() * 0.15, Math.abs(b) === 2.7 ? 'bush' : 'bloom']); }
  s(0, 0.6, 0, 1.2, 10.6, 1.8, DK); for (const e of [-1, 1]) s(e * 0.53, 0.6, 0, 0.5, 10.8, 2.1, C2); s(0, 11.4, 0, 1.8, 0.16, 2.3, CAP); // two slabs with a dark joint between them
  s(0, 2.15, -1.08, 1.34, 1.34, 0.1, CAP); s(0, 2.27, -1.14, 1.1, 1.1, 0.06, '#1f4fa3');
  // beam: body, shadow line, top slab, recessed underside with lights
  s(0, 5.45, 0, 29, 1.1, 3.4, C); s(0, 5.3, 0, 28.4, 0.15, 2.8, DK); s(0, 6.55, 0, 28.7, 0.1, 3.1, DK); s(0, 6.65, 0, 29.4, 0.18, 3.8, CAP);
  for (const e of [-1, 1]) for (const k of [3, 5.2, 7.4]) s(e * k, 5.26, 0, 0.9, 0.05, 0.9, '#fbf6e6');
  for (const e of [-1, 1]) {
    // guard room: base, sill, glass with frames, roof
    s(e * 11.7, 0, 0.7, 6.4, 0.06, 7.6, '#a79d8e'); drum(e * 12.4, 0.4, 2.15, 0, 0.95, C); drum(e * 12.4, 0.4, 2.28, 0.95, 1.05, CAP); const g = circle(...at(e * 12.4, 0.4), 1.98, 32); G.wall(g, 1.05, 2.55, '#2d3a40'); for (let k = 0; k < 32; k += 4) S.prism([circle(...g[k], 0.06, 6)], 1.05, 2.55, '#4a4f50'); drum(e * 12.4, 0.4, 2.35, 2.55, 2.68, DK); drum(e * 12.4, 0.4, 2.6, 2.68, 3.05, C2);
    for (const k of [-0.85, 0.85]) s(e * 12.4 + k, 3.05, 0.4, 0.55, 2.3, 1.7, C); s(e * 12.4, 3.05, 0.4, 1.2, 2.3, 1.3, DK); block(e * 12.4, 0.4, 4.6, 4.6);
    // open barrier on the outer side of each lane, and bollards
    s(e * 9, 0, 2.9, 0.42, 1.05, 0.5, '#e0a526'); s(e * 9, 1.05, 2.9, 0.48, 0.07, 0.56, '#2b2b2d'); for (let k = 0; k < 8; k++) s(e * 9, 1.12 + k * 0.62, 2.62, 0.1, 0.62, 0.1, k % 2 ? '#f4f1ea' : '#c8322b'); block(e * 9, 2.9, 0.5, 0.6);
    for (const b of [-2.6, -1.2, 0.2, 1.6]) { drum(e * 9, b, 0.09, 0, 0.8, '#3b4143'); drum(e * 9, b, 0.1, 0.6, 0.7, '#f4f1ea'); } block(e * 9, -0.5, 0.2, 4.4);
    // stone wall between two piers, in rows of uneven blocks
    const tones = ['#7d7467', '#6d665c', '#8a8071', '#756a5b', '#928775', '#665f57']; for (let row = 0; row < 9; row++) for (let m = 15.6, n = 0; m < 31; n++) { const w = Math.min(31 - m, n ? 0.55 + r() * 0.5 : 0.4 + (row % 2) * 0.35); s(e * (m + w / 2), row * 0.34, 0.15 + r() * 0.05, w - 0.02, 0.325, 0.5, tones[r() * 6 | 0]); m += w; } s(e * 23.3, 0, 0.15, 15.4, 3.05, 0.42, '#575047'); s(e * 23.3, 3.06, 0.15, 15.6, 0.16, 0.7, CAP);
    for (const a of [15.4, 31.2]) { s(e * a, 0, 0.15, 0.9, 3.45, 0.9, C); s(e * a, 3.45, 0.15, 1.15, 0.16, 1.15, CAP); } block(e * 23.3, 0.15, 16.8, 0.9);
  }
  for (let m = 17; m < 30.5; m += 1.1) { const p = at(m, -1 - r() * 0.3); plants.push([...p, 0.8 + r() * 0.3, r() < 0.4 ? 'bloom' : 'bush']); }
  for (const [y, h] of [[2.3, 0.42], [1.35, 0.78], [0.42, 0.78]]) s(-23.2, y, -0.26, 13, h, 0.34, '#e6dcc6');
  return { walls, plants, text: { p: at(-23.2, -0.45), n: [-d.dx, -d.dz], y: 0.16, w: 11.6 }, plate: { p: at(0, -1.18), n: [-d.dx, -d.dz], y: 2.27, w: 1.1 } };
}

export function theatre(d, S) { // open air theatre: stage at (x,z), curved rows fanning along (dx,dz)
  const A = Math.atan2(d.dz, d.dx), n = 22; S.box(d.x - d.dx * 4, 0, d.z - d.dz * 4, 20, 1, 9, STONE, -d.dz, d.dx); S.box(d.x - d.dx * 8, 0, d.z - d.dz * 8, 20, 6, 0.6, '#a9583f', -d.dz, d.dx);
  for (let k = 0; k < 9; k++) {
    const r0 = 11 + k * 2, r1 = r0 + 2, y = 0.4 + k * 0.42, P = (r, i, h) => { const a = A - 1.15 + 2.3 * i / n; return [d.x + Math.cos(a) * r, h, d.z + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { S.quad(P(r0, i + 1, y), P(r1, i + 1, y), P(r1, i, y), P(r0, i, y), k % 2 ? '#cbb893' : '#d8c8a8'); S.quad(P(r0, i, 0), P(r0, i + 1, 0), P(r0, i + 1, y), P(r0, i, y), '#a8977a'); if (k === 8) S.quad(P(r1, i + 1, 0), P(r1, i, 0), P(r1, i, y), P(r1, i + 1, y), '#a9583f'); }
  }
  // Slatted stage backdrop, stone coping, steps and timber fascia.
  const X = (u,v) => [d.x + d.dx*u - d.dz*v, d.z + d.dz*u + d.dx*v];
  const beam = (u,v,y,w,h,depth,col) => {
    const [x,z]=X(u,v);
    S.box(x,y,z,w,h,depth,col,-d.dz,d.dx);
  };
  for (let i=-16;i<=16;i++) {
    beam(-7.60,i*.59,1,.21,4.95,.22,i%3?'#853b27':'#99482d');
    beam(-8.40,i*.59,.05,.18,5.94,.21,'#8d412d');
  }
  beam(-8,0,5.99,20.6,.24,1.42,'#ebd2ac');
  beam(-8.37,0,.02,20,0.57,.4,'#aa8466');
  for (let i=0;i<5;i++) beam(.69+.39*i,0,0,6.2,1-(i+1)/6,.4,i%2?'#bb9f80':'#cfb697');
  for (const v of [-9.65,9.65]) beam(-7.35,v,1,.62,5,1.05,'#d8b995');
  const out = [];
  const stage=[X(-8.6,-10),X(-8.6,10),X(.5,10),X(.5,3.1),X(2.5,3.1),X(2.5,-3.1),X(.5,-3.1),X(.5,-10)];
  stage.forEach((p,i)=>out.push([p,stage[(i+1)%stage.length]]));
  for(const a of [A-1.15, A+1.15]) {
    const P = (r,y) => [d.x+Math.cos(a)*r, y, d.z+Math.sin(a)*r];
    out.push([11,29].map(r=>[d.x+Math.cos(a)*r,d.z+Math.sin(a)*r]));
    for(let i=0;i<9;i++){
      const r=11+i*2,h=.4+i*.42;
      const face=[P(r,0),P(r,h),P(r+2,h),P(r+2,0)];
      S.quad(...face,'#b89574'); S.quad(...face.reverse(),'#b89574');
    }
  }
  for (let i = 0; i < n; i++) for (const r of [11, 29]) { const p = j => { const a = A - 1.15 + 2.3 * j / n; return [d.x + Math.cos(a) * r, d.z + Math.sin(a) * r]; }; out.push([p(i), p(i + 1)]); }
  return out;
}
