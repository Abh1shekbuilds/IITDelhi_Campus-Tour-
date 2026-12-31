// Game loop, camera, lighting, controls and on-screen panels.
import * as THREE from 'three';
import { clamp, lerp, closest, cross } from './geo.js';
import { Benchmark } from './optimization/benchmark.js';
import { buildWorld, drawMap } from './world.js';
import { Rider, Sound, TREAD } from './bike.js';
import { bikeModel } from './bike-model.js';
import { loadLibrary, uni, stats as TEX } from './rendering/library.js';
import { Sky, TIMES } from './rendering/sky.js';
import { Pipeline } from './rendering/post.js';
import { SunShadows } from './rendering/shadows.js';
import { Particles } from './environment/particles.js';
import { LEVELS, guess, Governor } from './optimization/quality.js';

const $ = id => document.getElementById(id), KEY = 'campus-ride-v1';
const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: progress lasts for this visit only */ } } };

async function main() {
  const bar = $('bar').firstElementChild, tick = (t, p) => { $('go').textContent = t; bar.style.width = p * 100 + '%'; return new Promise(r => setTimeout(r, 15)); };
  let renderer; const guessLow = store.get().level === 'Low' || matchMedia('(pointer:coarse)').matches; // direct drawing (Low) needs browser smoothing; the other levels smooth inside the pipeline
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: guessLow, stencil: true, powerPreference: 'high-performance' }); }
  catch { $('go').textContent = 'This browser cannot show 3D (WebGL is off)'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.2, 3200); scene.fog = new THREE.FogExp2('#fff', 0.001);
  let Q = LEVELS.Medium, pipe; const gov = new Governor(() => { applySteps(); resize(); });
  const resize = () => { const k = Math.min(devicePixelRatio || 1, Q.h / Math.min(innerHeight, innerWidth * 0.8), 2) * gov.scale; renderer.setPixelRatio(k); renderer.setSize(innerWidth, innerHeight, false); if (pipe) { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); pipe.size(s.x, s.y); } cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', resize);

  await tick('Loading materials', 0.03); const sky = new Sky(renderer, scene); await Promise.all([loadLibrary(renderer, k => { bar.style.width = 3 + k * 25 + '%'; })]);
  await tick('Reading the map', 0.3);
  const res = await fetch('data/campus.json'); if (!res.ok) throw new Error('The map file did not load (' + res.status + ')');
  const D = await res.json(); $('title').textContent = D.title; document.title = 'Campus Ride: ' + D.title;

  // ---- light and world --------------------------------------------------------------------------------------------
  const shade = new SunShadows(scene), sun = shade.sun;
  const W = await buildWorld(scene, D, tick), bike = bikeModel(), P = new Rider(W), snd = new Sound(), fx = new Particles(scene); scene.add(bike.root); pipe = new Pipeline(renderer, scene, cam, sun); W.forest.shade = shade; pipe.head = bike.lamp;
  const spots = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ffc98a', 0, 26, 1.6); scene.add(l); return l; }); // only the three nearest lamps are real lights
  let time = 1;
  // The clock runs smoothly to the chosen time of day, and the weather follows slowly.
  let goal = 13, lightT = 0, started = false; const n1 = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  const applySky = () => { const T = sky.at(sky.hour, sky.over), n = T.night, lampOn = n1(n, 0.5, 0.95); scene.fog.color.copy(T.fog); scene.fog.density = T.density; sun.color.copy(uni.sunCol.value); sun.intensity = 1; renderer.toneMappingExposure = T.exp;
    W.mats.sign.emissiveIntensity = n * 0.4; for (const m of W.boards) m.emissiveIntensity = n * 0.5; for (const o of W.night) o.visible = lampOn > 0.01; W.night[0].material.color.setScalar(9 * lampOn); W.night[1].material.opacity = lampOn;
    bike.lamp.intensity = 190 * n1(n, 0.15, 0.95); bike.lens.emissiveIntensity = 0.5 + n * 5; const f = pipe.fin.uniforms; f.sc.value.copy(uni.sunCol.value).multiplyScalar(T.shaft / 4); f.lampC.value.set('#ffc98a').multiplyScalar(lampOn); pipe.beam = n1(n, 0.15, 0.95); pipe.air.uniforms.haze.value = T.haze; pipe.down.uniforms.th.value = lerp(2.2, 0.8, lampOn); f.grade.value.set(lerp(1.025, 0.94, lampOn), lerp(1, 0.98, lampOn), lerp(0.965, 1.08, lampOn), lerp(1.08, 1, lampOn)); return T; };
  const runSky = dt => { const left = goal - sky.hour, turn = Math.abs(left) > 1e-4, to = fx.wetGoal, dry = sky.over !== to; if (turn) { sky.hour += Math.sign(left) * Math.min(Math.abs(left), dt * Math.max(0.25, Math.min(2.4, Math.abs(left) * 1.6))); shade.dirty = true; } else if (goal >= 24) { goal -= 24; sky.hour = goal; } if (dry) sky.over += clamp(to - sky.over, -dt / 7, dt / 6);
    const move = turn || dry; if (move) { const T = applySky(); if ((lightT -= dt) <= 0) { lightT = 0.3; sky.light(T); } started = true; } else if (started) { started = false; sky.light(applySky()); } sky.tick(dt, move); };
  const label = () => { $('btime').textContent = TIMES[time].n; };
  const setTime = i => { time = (i + TIMES.length) % TIMES.length; goal = TIMES[time].h; while (goal < sky.hour - 1e-3) goal += 24; label(); };
  // For loading and for tests: jump straight to the end of every slow change.
  const settle = () => { sky.hour = goal %= 24; sky.over = fx.wetGoal; uni.rain.value = uni.wet.value = uni.pool.value = fx.wetGoal; shade.dirty = true; sky.light(applySky()); sky.redraw(); started = false; lampT = 0; };
  // ---- quality ------------------------------------------------------------------------------------------------------
  let level = store.get().level || guess(renderer), lampT = 0, detailR = 110;
  const applySteps = () => { const s = gov.step; pipe.steps = s >= 1 ? 0 : Q.steps; pipe.ao = Q.ao && s < 2; pipe.mirror = s >= 1 ? 0 : Q.mirror; const k = s >= 3 ? 0.45 : s >= 2 ? 0.7 : 1; W.grass.set(Q.grass * k | 0, Q.gs); W.litter.set(Q.litter * k | 0, 46); };
  const setLevel = n => { level = LEVELS[n] ? n : 'Medium'; Q = LEVELS[level]; gov.reset(); pipe.on = Q.post; pipe.samples = Q.samples; sky.quality(Q.sky); pipe.glow = Q.glow; pipe.div = Q.div || (level === 'Medium' ? 3 : 2); shade.set(Q.spans, Q.shadow); pipe.sun = shade.wide; W.forest.near = Q.near; W.forest.mid = Q.mid; W.forest.last.set(1e9, 0, 0); fx.amount(Q.fx); W.life.share = Q.life; detailR = Q.detail; pipe.air.uniforms.vD.value = Math.min(95, Q.spans.at(-1) * 1.15); uni.relief.value = Q.relief; applySteps(); resize(); lodT = 0; $('bqual').textContent = level; };

  // ---- tour stops: each sits on the campus road nearest to its building ----------------------------------------------
  const saved = store.get(), done = new Set(saved.done || []);
  const stops = D.stops.map(s => { if (s.view) return { ...s, tx: s.look[0], tz: s.look[1] }; const b = s.b && W.named.find(n => n.id === s.b), x = b ? b.x : s.x, z = b ? b.z : s.z; if (x === undefined) return null; let best = null;
    for (const p of b ? [...b.r, [x, z]] : [[x, z]]) { const q = W.nearestRoad(p[0], p[1]); if (q && (!best || q.d < best.d)) best = q; } if (!best) return null; return { ...s, tx: x, tz: z, x: best.x, z: best.z, s: best.s }; }).filter(Boolean);
  const beam = new THREE.Group(); { const m = o => new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o }), g = new THREE.CylinderGeometry(3.4, 3.4, 60, 40, 1, true).translate(0, 30, 0), c = []; for (let i = 0; i < g.attributes.position.count; i++) { const k = 1 - g.attributes.position.getY(i) / 60; c.push(k, k, k, k * k); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); beam.add(new THREE.Mesh(g, m({ vertexColors: true, opacity: 0.4 })), new THREE.Mesh(new THREE.RingGeometry(3.1, 3.7, 48).rotateX(-Math.PI / 2).translate(0, 0.05, 0), m({ opacity: 0.95 }))); scene.add(beam); }
  let target = null;
  const pick = t => { target = t || stops.filter(s => !done.has(s.n)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || null; beam.visible = !!target; if (target) beam.position.set(target.x, 0, target.z); $('nname').textContent = target ? target.n : 'Tour complete'; };
  const face = (s, x, z) => { let h = Math.atan2(s.bx - s.ax, s.bz - s.az); if (Math.sin(h) * (x - P.x) + Math.cos(h) * (z - P.z) < 0) h += Math.PI; return h; };
  const travel = (x, z, lookX, lookZ) => { const q = W.nearestRoad(x, z, { r: 400 }) || W.nearestRoad(x, z, { r: 900, inside: false }); if (!q) return; let px = q.x, pz = q.z, h = Math.atan2(q.s.bx - q.s.ax, q.s.bz - q.s.az); if (lookX !== undefined && Math.sin(h) * (lookX - px) + Math.cos(h) * (lookZ - pz) < 0) h += Math.PI; P.place(px, pz, h); camH = h; first = true; };
  let toastT = 0; const toast = (a, b) => { const e = $('toast'), t = document.createElement('b'); t.textContent = a; e.replaceChildren(t, b || ''); e.style.opacity = 1; toastT = 4; };

  // ---- input --------------------------------------------------------------------------------------------------------
  const down = new Set(), K = { gas: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], brake: ['Space'], boost: ['ShiftLeft', 'ShiftRight'] }, is = k => down.has(k) || (K[k] || []).some(c => down.has(c));
  let bench = null, zoom = 1, playing = false, mode = 0, camH = 0, first = true, orbit = 0, tilt = 0, drag = null, muted = false, mapOpen = false; const MODES = ['Behind', 'Far', 'Rider', 'Above'];
  const act = { KeyC() { mode = (mode + 1) % MODES.length; first = true; $('bcam').textContent = MODES[mode]; }, KeyT() { setTime(time + 1); }, KeyM() { showMap(!mapOpen); }, KeyR() { travel(P.x, P.z, P.x + Math.sin(P.h), P.z + Math.cos(P.h)); }, KeyH() { snd.horn(); }, KeyV() { fx.wetGoal = fx.wetGoal ? 0 : 1; snd.rainLevel(fx.wetGoal); $('brain').textContent = fx.wetGoal ? 'Rain' : 'Dry'; }, KeyG() { const k = Object.keys(LEVELS); setLevel(k[(k.indexOf(level) + 1) % k.length]); save(); }, KeyP() { $('perf').hidden = !$('perf').hidden; }, KeyB() { if (!$('perf').hidden) bench.show(); }, Escape() { if (mapOpen) showMap(false); } };
  addEventListener('keydown', e => { if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code) && !mapOpen) e.preventDefault(); down.add(e.code); if (!e.repeat && act[e.code] && (!mapOpen || /KeyM|Escape/.test(e.code))) act[e.code](); });
  addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => down.clear()); document.addEventListener('visibilitychange', () => { down.clear(); if (document.hidden) save(); });
  const cv = $('view'); cv.addEventListener('wheel', e => { zoom = clamp(zoom * (1 + e.deltaY * 0.0012), 0.7, 2.4); e.preventDefault(); }, { passive: false }); cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (drag) { orbit -= (e.clientX - drag[0]) * 0.006; tilt = clamp(tilt + (e.clientY - drag[1]) * 0.004, -0.25, 0.9); drag = [e.clientX, e.clientY]; } }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => drag = null);
  const press = (id, f) => $(id).addEventListener('click', e => { f(); e.currentTarget.blur(); }); press('bcam', act.KeyC); press('btime', act.KeyT); press('bmap', act.KeyM); press('brain', act.KeyV); press('bqual', act.KeyG); press('mini', act.KeyM); press('shut', act.KeyM); press('again', () => { done.clear(); pick(); save(); showMap(false); }); press('bsnd', () => { muted = !muted; snd.mute(muted); $('bsnd').textContent = muted ? 'Sound off' : 'Sound on'; });
  for (const b of $('touch').children) { const k = b.dataset.k; b.addEventListener('pointerdown', e => { down.add(k); b.setPointerCapture(e.pointerId); e.preventDefault(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => down.delete(k)); }
  if (matchMedia('(pointer:coarse)').matches) { $('touch').hidden = false; document.body.classList.add('touch'); $('keys').hidden = true; $('how').hidden = false; }
  const save = () => bench?.busy || store.set({ done: [...done], at: [P.x, P.z, P.h], time, level });

  // ---- maps ---------------------------------------------------------------------------------------------------------
  const pic = drawMap(D, W), mini = $('mini').firstElementChild.getContext('2d'), big = $('big'); let view;
  const dot = (g, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -11 * s); g.lineTo(8 * s, 9 * s); g.lineTo(0, 5 * s); g.lineTo(-8 * s, 9 * s); g.closePath(); g.fillStyle = '#e02b20'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * s; g.stroke(); g.fill(); g.restore(); };
  const pin = (g, x, y, r, ok) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = ok ? '#0b5d3a' : '#ffd21f'; g.fill(); g.strokeStyle = '#14231b'; g.lineWidth = r / 4; g.stroke(); };
  function drawMini() { const g = mini, s = 1.15; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e4dfd0'; g.fillRect(0, 0, 380, 380); g.translate(190, 220); g.rotate(P.h - Math.PI); g.scale(s, s); g.drawImage(pic, D.box[0] - P.x, D.box[1] - P.z); for (const q of stops) if (q === target) { let x = q.x - P.x, z = q.z - P.z; const l = Math.hypot(x, z), m = 128; if (l > m) { x *= m / l; z *= m / l; } pin(g, x, z, 9); } g.setTransform(1, 0, 0, 1, 0, 0); dot(g, 190, 220, 0, 1.5); }
  function drawBig() {
    const r = big.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1); big.width = r.width * q; big.height = r.height * q; const g = big.getContext('2d'), xs = W.campus.map(p => p[0]), zs = W.campus.map(p => p[1]), x0 = Math.min(...xs) - 40, z0 = Math.min(...zs) - 40, w = Math.max(...xs) + 40 - x0, h = Math.max(...zs) + 40 - z0, s = Math.min(big.width / w, big.height / h), ox = (big.width - w * s) / 2 - x0 * s, oz = (big.height - h * s) / 2 - z0 * s; view = { s: s / q, ox: ox / q, oz: oz / q };
    g.setTransform(s, 0, 0, s, ox, oz); g.imageSmoothingQuality = 'high'; g.drawImage(pic, D.box[0], D.box[1]); g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; g.font = `600 ${13 * q}px Overpass,Arial`; const used = [];
    const label = (t, x, y, f) => { const w = g.measureText(t).width; if (used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 6 && Math.abs(u[1] - y) < 17 * q)) return; used.push([x, y, w]); g.lineWidth = 4 * q; g.strokeStyle = '#fffdf6'; g.strokeText(t, x, y); g.fillStyle = f; g.fillText(t, x, y); };
    for (const p of stops) { const x = p.x * s + ox, y = p.z * s + oz; pin(g, x, y, 7 * q, done.has(p.n)); label(p.n, x, y - 12 * q, '#0b5d3a'); } if (r.width > 640) for (const b of W.named) if (!b.small && !stops.some(p => p.n === b.n)) label(b.n, b.x * s + ox, b.z * s + oz, '#5b2a1b'); dot(g, P.x * s + ox, P.z * s + oz, Math.PI - P.h, 1.3 * q);
  }
  function showMap(on) { mapOpen = on; $('map').hidden = !on; down.clear(); if (!on) return; $('again').hidden = !done.size; $('count').textContent = `${done.size} of ${stops.length} landmarks`; $('list').replaceChildren(...stops.map(s => { const l = document.createElement('li'), b = document.createElement('button'), i = document.createElement('i'), n = document.createElement('b'), t = document.createElement('span'); i.textContent = done.has(s.n) ? '✓' : '○'; i.style.fontStyle = 'normal'; n.textContent = s.n; t.textContent = s.t || ''; b.append(i, n, t); b.onclick = () => { jump(s); showMap(false); }; l.append(b); return l; })); drawBig(); $('shut').focus(); }
  const jump = s => { if (s.view) { P.place(s.view[0], s.view[1], Math.atan2(s.look[0] - s.view[0], s.look[1] - s.view[1])); camH = P.h; first = true; pick(done.has(s.n) ? null : s); return; } // arrive on a road about 40 m away, with a clear line to the stop
    let b = null, bs = 1e9; W.roads.near(s.x, s.z, 80, q => { if (q.r.foot || !q.in) return; const l = Math.hypot(q.bx - q.ax, q.bz - q.az); for (let k = 0; k <= l; k += 5) { const x = q.ax + (q.bx - q.ax) * k / l, z = q.az + (q.bz - q.az) * k / l, d = Math.hypot(s.x - x, s.z - z); if (d < 14 || d > 80) continue; const ray = { ax: x, az: z, bx: s.x, bz: s.z }; let score = Math.abs(d - 40) + (1 - Math.abs((q.bx - q.ax) * (s.x - x) + (q.bz - q.az) * (s.z - z)) / (l * d)) * 40; if (score < bs && !W.walls.near((x + s.x) / 2, (z + s.z) / 2, d / 2, w => cross(ray, w) >= 0) && !W.walls.near(x, z, 2, w => closest(x, z, w).d < 1.5)) { bs = score; b = [x, z]; } } });
    travel(b ? b[0] : s.x, b ? b[1] : s.z, s.x, s.z); pick(done.has(s.n) ? null : s); };
  big.addEventListener('click', e => { const r = big.getBoundingClientRect(), x = (e.clientX - r.left - view.ox) / view.s, z = (e.clientY - r.top - view.oz) / view.s; travel(clamp(x, D.box[0] + 70, D.box[2] - 70), clamp(z, D.box[1] + 70, D.box[3] - 70)); pick(target); showMap(false); }); addEventListener('resize', () => mapOpen && drawBig());

  // ---- name tags over buildings ---------------------------------------------------------------------------------------
  const tags = Array.from({ length: 7 }, () => { const e = document.createElement('div'); e.className = 'tag'; e.hidden = true; $('hud').prepend(e); return e; }), tv = new THREE.Vector3();
  // A tag shows only for a building you can see from the bike and that is too far for you to read its board.
  const visible = b => { const ray = { ax: P.x, az: P.z, bx: b.x, bz: b.z }, d = Math.hypot(b.x - P.x, b.z - P.z); return !W.walls.near((P.x + b.x) / 2, (P.z + b.z) / 2, d / 2, s => s.id !== b.id && s.h > 3 && s.h > b.h * 0.6 && cross(ray, s) >= 0); }; let seenT = 0;
  function drawTags() {
    if (t > seenT) { seenT = t + 0.25; for (const b of W.named) { const d = Math.hypot(b.x - P.x, b.z - P.z); b.see = d > (b.small ? 14 : 48) && d < 230 && visible(b); } }
    const L = []; if (mode !== 3) for (const b of W.named) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (!b.see || d > (b.small ? 70 : 230)) continue; tv.set(b.x, b.h + 3, b.z).project(cam); if (tv.z > 1 || Math.abs(tv.x) > 0.95 || Math.abs(tv.y) > 0.92) continue; const n = b.n.length > 30 ? b.n.slice(0, 28).trim() + '…' : b.n, w = n.length * 7.4 + 22; L.push([d, clamp((tv.x + 1) / 2 * innerWidth, w / 2 + 8, innerWidth - w / 2 - 8), (1 - tv.y) / 2 * innerHeight, n, w]); } L.sort((a, b) => a[0] - b[0]);
    const put = []; for (const q of L) { const w = q[4]; if (put.length < 7 && q[2] > 100 && !put.some(p => Math.abs(p[1] - q[1]) < (p[4] + w) / 2 && Math.abs(p[2] - q[2]) < 30)) put.push(q); }
    tags.forEach((e, i) => { const q = put[i]; e.hidden = !q; if (!q) return; if (e.textContent !== q[3]) e.textContent = q[3]; e.style.transform = `translate(${q[1].toFixed(1)}px,${q[2].toFixed(1)}px) translate(-50%,-100%)`; e.style.opacity = clamp((230 - q[0]) / 70, 0, 1); });
  }

  // ---- frame ------------------------------------------------------------------------------------------------------------
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), wantE = new THREE.Vector3(), wantL = new THREE.Vector3(), LX = new THREE.Vector3(), LY = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let t = 0, shake = 0, hudT = 0, lodT = 0, sy = 0, vy = 0, cy = 0, lead = 0, perfT = 0, free = null;
  const spring = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function frame(dt) {
    t += dt; uni.time.value = t; uni.gust.value = 0.8 + 0.5 * Math.sin(t * 0.13) + uni.rain.value * 0.7; runSky(dt); const k = { gas: is('gas'), back: is('back'), brake: is('brake'), boost: is('boost'), turn: (is('right') ? 1 : 0) - (is('left') ? 1 : 0) }, live = playing && !mapOpen;
    if (live) { P.feel(); P.update(dt, k); if (P.hit) { shake = Math.min(0.4, P.hit * 0.025); snd.bump(P.hit); P.hit = 0; } }
    snd.update(P.v, k.gas, P.surface === 'grass' && Math.abs(P.v) > 1, live);
    // wheels touch the ground: height is read under each wheel, the body follows on a spring
    const b = bike, v = Math.abs(P.v), sx = Math.sin(P.h), sz = Math.cos(P.h), yf = W.heightAt(P.x + sx * 0.74, P.z + sz * 0.74) + W.bumpAt(P.x + sx * 0.74, P.z + sz * 0.74), yr = W.heightAt(P.x - sx * 0.68, P.z - sz * 0.68) + W.bumpAt(P.x - sx * 0.68, P.z - sz * 0.68), ground = (yf + yr) / 2, rough = P.surface === 'grass' ? (Math.sin(P.dist * 3.1) + Math.sin(P.dist * 7.3) * 0.5) * 0.012 * clamp(v / 8, 0, 1) : 0;
    for (let q = 0, h = Math.min(dt, 0.1) / 4; q < 4; q++) { vy += ((ground + rough - sy) * 260 - vy * 19) * h; sy += vy * h; } if (Math.abs(sy - ground) > 0.12) sy = ground + Math.sign(sy - ground) * 0.12;
    // Lean without sinking: the bike rolls on the edge of its tyres. A turned front wheel also swings to the low side, so the nose lifts by the same amount.
    // When the nose dives under braking or rises under power, the suspension moves and the wheels stay on the road.
    const dip = 0.32 * Math.sin(P.steer * 0.9) * Math.sin(P.lean), travel = clamp(ground - sy, -0.05, 0.05), nose = Math.sin(P.pitch) / Math.cos(P.lean);
    b.root.position.set(P.x, sy, P.z); b.root.rotation.y = P.h; b.body.rotation.z = P.lean; b.body.rotation.x = P.pitch - Math.atan2(yf - yr + dip, 1.42); b.body.position.y = TREAD * Math.abs(Math.sin(P.lean)) + dip * 0.48; b.front.rotation.y = -P.steer * 0.9; b.fw.rotation.x = b.rear.rotation.x = P.spin; b.fw.position.y = 0.327 + travel + 0.74 * nose; b.fw.position.z = 0.74 - 0.33 * nose; b.rear.position.y = 0.327 + travel - 0.68 * nose; b.rider.rotation.z = P.lean * 0.12; b.rider.position.y = clamp((ground - sy) * 0.4, -0.03, 0.03); b.rider.rotation.x = clamp(-P.pitch * 0.8, -0.05, 0.05); b.head.rotation.z = -P.lean * 0.55; b.head.rotation.y = -P.steer * 0.45; b.pose(v * 3.6); b.tail.emissiveIntensity = k.brake || (k.back && P.v > 0) ? 6 : 0.6 + uni.night.value;
    // camera: springs, look-ahead into turns, collision with walls, wider view at speed
    if (!drag && v > 2) { orbit *= Math.exp(-2.2 * dt); tilt *= Math.exp(-2.2 * dt); } const dh = Math.atan2(Math.sin(P.h - camH), Math.cos(P.h - camH)); camH += dh * (1 - Math.exp(-(3 + v * 0.09) * dt)); lead = spring(lead, first ? 0 : -P.steer * clamp(v / 9, 0, 1) * 5, 3, dt); cy = first ? sy : spring(cy, sy, 7, dt); const a = camH + orbit, fx1 = Math.sin(a), fz = Math.cos(a);
    if (!playing) { const T = stops[0] || { tx: 0, tz: 0 }, q = 1.72 + Math.sin(t * 0.045) * 0.5, r = 46; wantE.set(T.tx + Math.sin(q) * r, 5.2, T.tz + Math.cos(q) * r); wantL.set(T.tx - 6, 10, T.tz); first = true; }
    else if (mode === 2) { wantE.set(P.x + sx * 0.05 - sz * P.lean * 1.45, sy + 1.68, P.z + sz * 0.05 + sx * P.lean * 1.45); wantL.set(wantE.x + Math.sin(P.h + orbit) * 10, sy + 0.35 - tilt * 8, wantE.z + Math.cos(P.h + orbit) * 10); }
    else if (mode === 3) { wantE.set(P.x - fx1 * 30 * zoom, 62 * zoom, P.z - fz * 30 * zoom); wantL.set(P.x + fx1 * 12, 0, P.z + fz * 12); }
    else { let d = ((mode ? 9 : 4.6) + v * 0.055) * zoom, h = (mode ? 3.6 : 1.95) * (0.6 + zoom * 0.4) + tilt * 6; const ray = { ax: P.x, az: P.z, bx: P.x - fx1 * d, bz: P.z - fz * d }; let m = 1; W.walls.near((ray.ax + ray.bx) / 2, (ray.az + ray.bz) / 2, d / 2 + 1, s => { if (s.h < h - 0.3) return; const rx = ray.bx - ray.ax, rz = ray.bz - ray.az, qx = s.bx - s.ax, qz = s.bz - s.az, q = rx * qz - rz * qx; if (Math.abs(q) < 1e-9) return; const u = ((s.ax - ray.ax) * qz - (s.az - ray.az) * qx) / q, w = ((s.ax - ray.ax) * rz - (s.az - ray.az) * rx) / q; if (u > 0 && u < m && w >= 0 && w <= 1) m = u; }); d *= Math.max(0.28, m * 0.9); wantE.set(P.x - fx1 * d, cy + h, P.z - fz * d); wantL.set(P.x + fx1 * 4.5 + fz * lead * 0.45, cy + 1.2, P.z + fz * 4.5 - fx1 * lead * 0.45); }
    if (first || mode === 2 || mode === 3) eye.copy(wantE); else { const e = 1 - Math.exp(-14 * dt); eye.x = P.x + (eye.x - P.x) + (wantE.x - eye.x) * Math.max(e, clamp(v * dt * 1.2, 0, 1)); eye.y += (wantE.y - eye.y) * (1 - Math.exp(-6 * dt)); eye.z += (wantE.z - eye.z) * Math.max(e, clamp(v * dt * 1.2, 0, 1)); } look.copy(wantL);
    cam.position.copy(eye); if (shake > 0.01) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-7 * dt); } cam.position.y = Math.max(cam.position.y, W.heightAt(cam.position.x, cam.position.z) + 0.35); const roll = playing ? (mode === 2 ? P.lean * 0.6 : mode === 0 ? P.lean * 0.1 : 0) : 0; cam.up.set(-Math.cos(P.h) * roll, 1, Math.sin(P.h) * roll); cam.lookAt(look); b.head.visible = !(playing && mode === 2); b.rider.visible = b.head.visible; const fov = 57 + (mode === 2 ? 14 : 0) + clamp(v - 6, 0, 27) * 0.6; cam.fov = first ? fov : spring(cam.fov, fov, 2.6, dt); first = false;
    if (free) { cam.position.fromArray(free[0]); cam.up.set(0, 1, 0); cam.lookAt(...free[1]); cam.fov = free[2]; b.root.visible = !free[3]; beam.visible = !!target && !free[3]; } else { b.root.visible = true; beam.visible = !!target; } cam.updateProjectionMatrix(); uni.cam.value.copy(cam.position);
    const vx = free ? free[1][0] - free[0][0] : look.x - cam.position.x, vz = free ? free[1][2] - free[0][2] : look.z - cam.position.z, vl = Math.hypot(vx, vz) || 1; shade.update(cam.position.x, cam.position.z, vx / vl, vz / vl);
    W.patch.position.set(Math.round(cam.position.x / 1.51) * 1.51, 0, Math.round(cam.position.z / 1.51) * 1.51);
    W.forest.update(cam.position); if (live || free) W.life.update(dt, P); fx.update(dt, P, sy);
    if ((lodT -= dt) <= 0) { lodT = 0.25; for (const c of W.near) c.m.visible = Math.hypot(c.x - cam.position.x, c.z - cam.position.z) < detailR * c.r + 92; }
    if ((lampT -= dt) <= 0) { lampT = 0.3; const on = uni.night.value > 0.6; const L3 = on ? W.lamps.map(l => [Math.hypot(l.x - P.x - sx * 6, l.z - P.z - sz * 6), l]).filter(q => q[0] < 45).sort((p, q) => p[0] - q[0]).slice(0, 4) : []; pipe.lamps(L3.map(q => q[1]), n1(uni.night.value, 0.5, 0.95)); spots.forEach((s, i) => { const l = L3[i]; s.intensity = l ? 42 * n1(uni.night.value, 0.6, 0.95) : 0; if (l) s.position.set(l[1].x + Math.sin(l[1].a) * 1.75, 6.4, l[1].z + Math.cos(l[1].a) * 1.75); }); }
    if (playing) {
      if (target) { const d = Math.hypot(target.x - P.x, target.z - P.z); beam.children[0].material.opacity = 0.13 + Math.sin(t * 3) * 0.03; if (d < 6 && !game.testing) { done.add(target.n); snd.win(); const n = target; if (done.size === stops.length) toast('Tour complete', `You found all ${stops.length} landmarks.`); else toast(n.n, n.t); pick(); save(); } }
      hudT -= dt; if (hudT <= 0) { hudT = 0.1; $('speed').textContent = Math.round(v * 3.6); if (target) { const d = Math.hypot(target.x - P.x, target.z - P.z); $('ninfo').textContent = `${d < 1000 ? Math.round(d / 5) * 5 + ' m' : (d / 1000).toFixed(1) + ' km'}, ${done.size} of ${stops.length} found`; $('arrow').style.transform = `rotate(${camH - Math.atan2(target.x - P.x, target.z - P.z)}rad)`; } else $('ninfo').textContent = 'All landmarks found. Ride anywhere.'; let n = '', bd = 1e9; W.roads.near(P.x, P.z, 9, s => { if (s.r.n) { const d = closest(P.x, P.z, s).d; if (d < s.r.w / 2 + 1 && d < bd) { bd = d; n = s.r.n; } } }); $('road').hidden = !n; if (n) $('road').textContent = n; drawMini(); }
      drawTags(); if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
    }
    pipe.render();
    if (!$('perf').hidden && (perfT -= dt) <= 0) { perfT = 0.4; const m = renderer.info.memory, f = gov.fps, s = renderer.getDrawingBufferSize(new THREE.Vector2()); $('perf').textContent = `${f.toFixed(0)} FPS   ${(1000 / (f || 1)).toFixed(1)} ms\n${level}   ${s.x} x ${s.y} px\nDraw calls ${pipe.calls}   triangles ${(pipe.tris / 1000).toFixed(0)}k\nDetail blocks ${W.near.filter(c => c.m.visible).length}/${W.near.length}\nTrees near ${W.forest.shown[0]}   middle ${W.forest.shown[1]}   grass ${W.grass.mesh.geometry.instanceCount}\nTextures ${m.textures}   geometries ${m.geometries}\nSaving step ${gov.step}   scale ${gov.scale.toFixed(2)}\nB: run the speed test`; }
  }
  let last = 0;
  const loop = now => { const raw = (now - last) / 1000; last = now; if (game.auto) { frame(clamp(raw, 0.001, 0.1)); if (playing && !mapOpen) gov.tick(raw); } requestAnimationFrame(loop); };

  // Compile all shaders side by side before the first picture. One after the other, they would freeze the page.
  // Small parts are sent to the graphics card near the title view and the start point only. The rest follow when you ride near them.
  const warm = async () => { const from = [[stops[0]?.tx ?? 0, stops[0]?.tz ?? 0], [P.x, P.z]]; for (const c of W.near) c.m.visible = from.some(p => Math.hypot(c.x - p[0], c.z - p[1]) < detailR * c.r + 92); renderer.setRenderTarget(pipe.main || null); const done = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); await done;
    // draw one hidden frame with night, rain and reflections on, so they do not freeze the ride when they first appear
    const all = [...W.night, fx.rain, fx.splash, fx.dust], was = all.map(o => o.visible), w = uni.wet.value; all.forEach(o => { o.visible = true; }); uni.wet.value = 0.5; shade.dirty = true; pipe.render(); uni.wet.value = w; all.forEach((o, i) => { o.visible = was[i]; }); };

  // ---- start ------------------------------------------------------------------------------------------------------------
  const s0 = D.start; if (s0) { const q = W.nearestRoad(s0[2], s0[3], { inside: false, r: 60 }); P.x = q ? q.x : s0[2]; P.z = q ? q.z : s0[3]; P.h = Math.atan2(s0[0] - P.x, s0[1] - P.z); if (q) P.h = face(q.s, s0[0], s0[1]); } else travel(0, 0); const home = [P.x, P.z, P.h];
  const begin = () => { playing = true; $('menu').hidden = true; $('hud').hidden = false; $('bcam').textContent = MODES[mode]; snd.start(); snd.mute(muted); if (saved.at && done.size) P.place(...saved.at); else P.place(...home); camH = P.h; first = true; pick(); cv.focus?.(); };
  const game = window.game = { P, W, D, down, stops, done, sky, settle, setTime(i) { setTime(i); settle(); }, setWet(k) { if (fx.wetGoal !== k) act.KeyV(); settle(); }, clock: setTime, setLevel, travel, jump, frame, uni, fx, pipe, gov, tex: TEX, times: TIMES.length, shot(a, b, f = 60, hide = true) { free = a ? [a, b, f, hide] : null; if (a) { P.w = P.w; W.forest.last.set(1e9, 0, 0); lodT = 0; for (let i = 0; i < 2; i++) frame(0.03); } }, begin, act, cam, renderer, home, get time() { return time; }, get level() { return level; }, testing: false, auto: true, get target() { return target; }, set mode(m) { mode = m; first = true; } };
  await tick('Warming up the graphics', 0.94); setLevel(level); setTime(saved.time ?? 1); settle(); await warm(); frame(0.016); await tick('Start riding', 1); frame(0.016); $('go').disabled = false; $('go').onclick = begin; $('go').focus(); setInterval(() => playing && save(), 8000); requestAnimationFrame(loop);
  bench = game.bench = new Benchmark(game); if (new URLSearchParams(location.search).has('bench')) { begin(); bench.show(); }
}
main().catch(e => { console.error(e); $('go').textContent = 'Could not load: ' + e.message; });
