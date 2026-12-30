// Built-in speed test: rides a fixed route and measures every frame. Start it with ?bench in the address, or with B in the speed panel (P).
const ROUTE = [ // [name, stop number (-1 = start), time, rain, what to do]
  ['Start, standing still', -1, 1, 0, []], ['Main Building, riding', 0, 1, 0, ['gas']], ['Dogra Hall, evening', 1, 2, 0, ['gas']], ['Central Library, turning', 2, 1, 0, ['gas', 'left']], ['Lecture halls, full speed', 3, 0, 0, ['gas', 'boost']],
  ['Open Air Theatre', 8, 1, 0, ['gas']], ['Hostels, dense trees', 9, 0, 0, ['gas']], ['Hostels at night', 9, 3, 0, ['gas']], ['Dogra Hall in rain', 1, 1, 1, ['gas']], ['Hostels, night rain', 9, 3, 1, ['gas', 'boost']], ['Time and weather change', 6, 1, 0, ['gas'], 'change'],
];
export function stats(d) { const s = [...d].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0), at = q => s[Math.min(s.length - 1, Math.floor(s.length * q))], worst = s.slice(Math.floor(s.length * 0.99)); return { fps: 1000 * s.length / sum, low1: 1000 * worst.length / worst.reduce((a, b) => a + b, 0), median: at(0.5), p95: at(0.95), p99: at(0.99), max: s.at(-1), frames: s.length }; }
export class Benchmark {
  constructor(game) { this.g = game; this.busy = false; }
  async run({ seconds = 3, only } = {}) {
    if (this.busy) return null; this.busy = true; const g = this.g, wait = ms => new Promise(r => setTimeout(r, ms)), keep = { at: [g.P.x, g.P.z, g.P.h], tick: g.gov.tick, wet: g.fx.wetGoal, time: g.time, done: [...g.done] }, all = [], rows = []; g.gov.tick = () => {}; g.testing = true;
    try { for (const [name, i, time, wet, keys, extra] of only ? ROUTE.filter((_, k) => only.includes(k)) : ROUTE) {
      g.down.clear(); g.setTime(time); g.setWet(wet); if (i < 0) g.P.place(...g.home); else g.jump(g.stops[i]); await wait(500); keys.forEach(k => g.down.add(k)); if (extra) { g.clock(time + 1); g.act.KeyV(); }
      const d = []; let calls = 0, tris = 0; await new Promise(ok => { let l = performance.now(); const end = l + seconds * 1000, f = () => { const q = performance.now(); d.push(q - l); l = q; calls = Math.max(calls, g.pipe.calls); tris = Math.max(tris, g.pipe.tris); q < end ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); d.shift(); all.push(...d); rows.push({ name, ...stats(d), calls, tris });
    } } finally { g.down.clear(); g.gov.tick = keep.tick; g.testing = false; g.done.clear(); keep.done.forEach(n => g.done.add(n)); g.setTime(keep.time); g.setWet(keep.wet); g.P.place(...keep.at); this.busy = false; }
    const c = g.renderer.domElement, gl = g.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return { level: g.level, size: [c.width, c.height], chip: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', total: stats(all), rows, textures: g.renderer.info.memory.textures, geometries: g.renderer.info.memory.geometries };
  }
  async show(o) { // run, then list the result on the page
    const r = await this.run(o); if (!r) return; document.getElementById('bench')?.remove(); const box = document.createElement('section'), t = document.createElement('table'), n = v => v.toFixed(v < 100 ? 1 : 0); box.id = 'bench'; box.className = 'sign'; const row = (cells, tag = 'td') => { const l = document.createElement('tr'); for (const c of cells) { const q = document.createElement(tag); q.textContent = c; l.append(q); } t.append(l); };
    const h = document.createElement('h2'), p = document.createElement('p'); h.textContent = `Speed test: ${n(r.total.fps)} FPS`; p.textContent = `${r.level}, ${r.size.join(' x ')} pixels. Slowest 1%: ${n(r.total.low1)} FPS. Your screen may limit the result.`; row(['Place', 'FPS', '1% low', '95% of frames under', '99% under'], 'th'); for (const q of r.rows) row([q.name, n(q.fps), n(q.low1), n(q.p95) + ' ms', n(q.p99) + ' ms']);
    const b = (x, f) => { const q = document.createElement('button'); q.textContent = x; q.onclick = f; return q; }; box.append(h, p, t, b('Save result', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' })); a.download = `campus-ride-${r.level}.json`; a.click(); URL.revokeObjectURL(a.href); }), b('Close', () => box.remove())); document.body.append(box); return r;
  }
}
