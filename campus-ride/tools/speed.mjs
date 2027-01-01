// Compares the speed of two versions. Both are open at the same time and take turns, because separate runs on a laptop can differ by 30%.
// The page that opens second can run up to 26% slower, even with the same version. So everything is measured twice, with the order swapped.
// node tools/speed.mjs <old address> <new address> [--level High] [--size 1920x1080] [--rounds 3]      Check: the same address twice must give about 0%.
import { chrome, options } from './chrome.mjs';
const o = options(['level', 'size', 'rounds']); let code = 0; const sum = [[], []];
const PLACES = [['gate', 660, -78, -1.13, 1, 0], ['main building', 322, -19, 0.26, 1, 0], ['library', 129, 15, 2.26, 1, 0], ['trees', 430, 164, 4.34, 1, 0], ['hostel', -420, -499, 4.29, 1, 0], ['sports', 149, 91, 0.99, 1, 0], ['hostel, night', -420, -499, 4.29, 3, 0], ['library, rain', 129, 15, 2.26, 1, 1]];
for (const order of [[0, 1], [1, 0]]) {
  const C = await chrome();
  try {
    const V = []; for (const i of order) V[i] = await C.game(o.rest[i], o.level, (o.size || '1920x1080').split('x').map(Number));
    for (const [p, [, x, z, h, t, w]] of PLACES.entries()) {
      for (const g of V) await g.run(`game.setTime(${t}); game.setWet(${w}); game.P.place(${x}, ${z}, ${h}); game.mode = 0; window.ride = k => { const c = game.renderer.getContext(), b = new Uint8Array(4), P = game.P, go = n => { for (let i = 0; i < n; i++) { P.x += Math.sin(P.h) * .05; P.z += Math.cos(P.h) * .05; game.frame(.016); } c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, b); }; go(15); const T = performance.now(); go(k); P.place(${x}, ${z}, ${h}); return (performance.now() - T) / k; }; ride(20)`); // readPixels waits for the graphics card; the first 15 frames wake it up
      const R = [[], []]; for (let r = 0; r < (o.rounds || 3); r++) for (const i of r % 2 ? [1, 0] : [0, 1]) R[i].push(await V[i].run('ride(60)')); R.forEach((a, i) => (sum[i][p] ||= []).push(a.sort((q, s) => q - s)[a.length >> 1]));
    }
    if (order[0]) for (const [i, g] of V.entries()) console.log(['old', 'new'][i], JSON.stringify(await g.run(`({ calls: game.pipe.calls, triangles: game.pipe.tris, textures: game.renderer.info.memory.textures, geometries: game.renderer.info.memory.geometries })`)), g.bad.length ? 'console: ' + g.bad.slice(0, 3).join('\n') : 'console empty');
  } catch (e) { code = 1; console.error(e.message); }
  await C.close();
}
if (!code) { const mid = sum.map(s => s.map(a => (a[0] + a[1]) / 2)), all = mid.map(m => m.reduce((a, b) => a + b) / m.length), line = (n, a, b) => console.log(n.padEnd(18), a.toFixed(1).padStart(7), b.toFixed(1).padStart(7), `${((b / a - 1) * 100).toFixed(0)}%`.padStart(6)); console.log('ms per frame'.padEnd(18), 'old'.padStart(7), 'new'.padStart(7)); PLACES.forEach(([n], p) => line(n, mid[0][p], mid[1][p])); line('average', ...all); }
process.exit(code);
