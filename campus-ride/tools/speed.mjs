// Compares the speed of two versions. Both are open at the same time and take turns, because separate runs on a laptop can differ by 30%.
// node tools/speed.mjs <old address> <new address> [--level High] [--size 1920x1080] [--rounds 5]
import { chrome, options } from './chrome.mjs';
const o = options(['level', 'size', 'rounds']), C = await chrome(); let code = 0;
const PLACES = [['gate', 660, -78, -1.13, 1, 0], ['main building', 322, -19, 0.26, 1, 0], ['library', 129, 15, 2.26, 1, 0], ['trees', 430, 164, 4.34, 1, 0], ['hostel', -420, -499, 4.29, 1, 0], ['sports', 149, 91, 0.99, 1, 0], ['hostel, night', -420, -499, 4.29, 3, 0], ['library, rain', 129, 15, 2.26, 1, 1]];
try {
  const V = []; for (const u of o.rest) V.push(await C.game(u, o.level, (o.size || '1920x1080').split('x').map(Number)));
  const sum = [0, 0]; console.log('ms per frame'.padEnd(18), 'old'.padStart(7), 'new'.padStart(7));
  for (const [n, x, z, h, t, w] of PLACES) {
    for (const g of V) await g.run(`game.setTime(${t}); game.setWet(${w}); game.P.place(${x}, ${z}, ${h}); game.mode = 0; window.ride = k => { const c = game.renderer.getContext(), b = new Uint8Array(4), P = game.P, T = performance.now(); for (let i = 0; i < k; i++) { P.x += Math.sin(P.h) * .1; P.z += Math.cos(P.h) * .1; game.frame(.016); } c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, b); P.place(${x}, ${z}, ${h}); return (performance.now() - T) / k; }; ride(20)`); // readPixels waits for the graphics card
    const R = [[], []]; for (let r = 0; r < (o.rounds || 5); r++) for (const i of r % 2 ? [1, 0] : [0, 1]) R[i].push(await V[i].run('ride(30)')); const mid = R.map(a => a.sort((p, q) => p - q)[a.length >> 1]); mid.forEach((m, i) => { sum[i] += m / PLACES.length; }); console.log(n.padEnd(18), ...mid.map(m => m.toFixed(1).padStart(7)));
  }
  console.log('average'.padEnd(18), ...sum.map(m => m.toFixed(1).padStart(7)), `  ${((sum[1] / sum[0] - 1) * 100).toFixed(0)}%`);
  for (const [i, g] of V.entries()) console.log(['old', 'new'][i], JSON.stringify(await g.run(`({ calls: game.pipe.calls, triangles: game.pipe.tris, textures: game.renderer.info.memory.textures, geometries: game.renderer.info.memory.geometries })`)), g.bad.length ? 'console: ' + g.bad.slice(0, 3).join('\n') : 'console empty');
} catch (e) { code = 1; console.error(e.message); }
await C.close(); process.exit(code);
