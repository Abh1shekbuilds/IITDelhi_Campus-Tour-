// The sky: sunlight scattered by air and Delhi haze, with raymarched clouds. One clock drives the sky, sunlight, fog and reflections,
// so they always agree and every change of time or weather is gradual.
import * as THREE from 'three';
import { uni } from './library.js';
import { rng, clamp, lerp } from '../geo.js';

export const TIMES = [{ n: 'Morning', h: 7.5 }, { n: 'Afternoon', h: 13 }, { n: 'Evening', h: 17 }, { n: 'Night', h: 21.5 }];
// Settings through the day; values in between are blended. az and el place the sun (degrees up for el).
const DAY = [
  { h: 0, az: 0.9, el: -40, exp: 1.5, density: 0.0017, haze: 0.8, shaft: 0.06, env: 1.9, night: 1 }, { h: 5, az: 1.8, el: -9, exp: 1.45, density: 0.0021, haze: 1.2, shaft: 0.06, env: 1.4, night: 1 },
  { h: 6, az: 1.95, el: 3, exp: 1.2, density: 0.0024, haze: 1.6, shaft: 0.4, env: 1.1, night: 0.3 }, { h: 7.5, az: 2.2, el: 20, exp: 0.98, density: 0.0021, haze: 1.2, shaft: 0.24, env: 1.5, night: 0 },
  { h: 13, az: 2.55, el: 47.9, exp: 0.84, density: 0.0013, haze: 0.8, shaft: 0.3, env: 1.5, night: 0 }, { h: 17, az: 3.98, el: 11, exp: 1.2, density: 0.0018, haze: 1.2, shaft: 0.26, env: 1.6, night: 0.2 },
  { h: 18.1, az: 4.2, el: 1, exp: 1.15, density: 0.0019, haze: 1.3, shaft: 0.3, env: 1.2, night: 0.6 }, { h: 19, az: 4.4, el: -9, exp: 1.45, density: 0.0018, haze: 1, shaft: 0.06, env: 1.8, night: 1 }, { h: 24, az: 6.2, el: -40, exp: 1.5, density: 0.0017, haze: 0.8, shaft: 0.06, env: 1.9, night: 1 },
];
const RAY = [5.8e-3, 13.5e-3, 33.1e-3], MIE = 0.013, HR = 8, HM = 1.2, OZONE = [0.0195, 0.0564, 0.0026], POWER = 6.2, MOON = [0.62, 0.72, 1]; // scattering for each km; layer heights in km
const ray = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], airmass = s => { const e = Math.asin(clamp(s, -1, 1)) * 57.296; return e > -3 ? 1 / (Math.max(s, -0.05) + 0.15 * (e + 3.885 + 0.6) ** -1.253) : 60 + (-3 - e) * 40; };
const through = s => { const m = airmass(s); return RAY.map((b, i) => Math.exp(-m * (b * HR + MIE * 1.1 * HM + OZONE[i] * Math.min(1, m) / Math.max(1, m * 0.08)))); };
// The same scattering sum as the shader below, for the few colours the rest of the game needs.
function scatter(d, s) {
  const y = Math.max(d[1], 0.012), top = Math.min(60 / y, 400), mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], pr = 0.0597 * (1 + mu * mu), g = 0.76, pm = 0.1194 * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5), m = airmass(s[1]), out = [0, 0, 0], N = 24; let oR = 0, oM = 0, last = 0;
  for (let i = 0; i < N; i++) { const q = ((i + 0.5) / N) ** 2 * top, e = ((i + 1) / N) ** 2 * top, dt = e - last, h = q * y + q * q / 12720, a = Math.exp(-h / HR), b = Math.exp(-h / HM); last = e; oR += a * dt / 2; oM += b * dt / 2;
    for (let k = 0; k < 3; k++) { const T = Math.exp(-(RAY[k] * oR + MIE * 1.1 * oM)), sun = Math.exp(-m * (RAY[k] * HR * a + MIE * 1.1 * HM * b)), many = 0.075 * clamp(s[1] * 3 + 0.22, 0, 1); out[k] += T * dt * (sun * (RAY[k] * a * pr + MIE * b * pm) + many * (RAY[k] * a + MIE * b)); } oR += a * dt / 2; oM += b * dt / 2; }
  return out.map(v => v * POWER);
}

const SIZE = 6000, BASE = 1300; // one repeat of the cloud map, and cloud height, in metres
function cloudMap(n = 256) { // where clouds are; the sky and the shadows on the ground read the same map
  const r = rng(41), grid = Array.from({ length: 6 }, (_, o) => { const c = 4 << o; return { c, v: new Float32Array(c * c).map(() => r()) }; }), d = new Uint8Array(n * n * 4), f = new Float32Array(n * n); let lo = 9, hi = -9;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0.5; for (const { c, v } of grid) { const u = x / n * c, t = y / n * c, i = u | 0, j = t | 0, a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (t - j) ** 2 * (3 - 2 * (t - j)), q = (p, k) => v[(k % c) * c + p % c]; s += w * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); w *= 0.52; } f[y * n + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); }
  f.forEach((v, i) => { d[i * 4] = (v - lo) / (hi - lo) * 255; d[i * 4 + 1] = r() * 256; d[i * 4 + 3] = 255; }); // red = clouds, green = random dots for all surface noise
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function puffs(n = 48) { // 3D noise that eats the cloud edges into billows
  const r = rng(43), d = new Uint8Array(n ** 3), sets = [4, 8, 16].map(c => ({ c, p: new Float32Array(c ** 3 * 3).map(() => r()) }));
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0.58; for (const { c, p } of sets) { const X = x / n * c, Y = y / n * c, Z = z / n * c, i = X | 0, j = Y | 0, k = Z | 0; let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const o = (((k + e + c) % c) * c + (j + b + c) % c) * c + (i + a + c) % c, q = (i + a + p[o * 3] - X) ** 2 + (j + b + p[o * 3 + 1] - Y) ** 2 + (k + e + p[o * 3 + 2] - Z) ** 2; if (q < m) m = q; } s += w * Math.max(0, 1 - Math.sqrt(m)); w *= 0.45; } d[(z * n + y) * n + x] = clamp(s * 1.15, 0, 1) * 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const FS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', MAP = `
  vec2 toMap(vec3 v){ return vec2(fract(atan(v.x, v.z) / 6.2831853), sqrt(clamp(asin(clamp(v.y, 0., 1.)) / 1.5707963, 0., 1.))); }
  vec3 toDir(vec2 u){ float a = u.x * 6.2831853, e = u.y * u.y * 1.5707963; return vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)); }`;
const v3 = a => `vec3(${a.join(',')})`;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.pm = new THREE.PMREMGenerator(renderer); this.hour = 13; this.over = 0; this.strip = 0; this.wait = 0; this.wide = 0;
    this.tri = new THREE.Mesh(new THREE.BufferGeometry(), null); this.tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri.frustumCulled = false; this.s2 = new THREE.Scene(); this.s2.add(this.tri); this.c2 = new THREE.Camera();
    uni.cloudT.value = cloudMap(); this.air = new THREE.WebGLRenderTarget(192, 96, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    const V = () => ({ value: new THREE.Vector3() }), U = this.U = { air: { value: this.air.texture }, c0: { value: null }, c1: { value: null }, mixC: { value: 1 }, sun: V(), sunC: uni.sunCol, amb: V(), grey: V(), over: uni.over, night: uni.night, gnd: V(), haze: V(), time: uni.time };
    this.airM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { sun: U.sun, m: { value: 1 } }, vertexShader: FS, fragmentShader: `varying vec2 vUv; uniform vec3 sun; uniform float m; ${MAP}
      void main(){ vec3 d = toDir(vUv); float y = max(d.y, .012), top = min(60. / y, 400.), mu = dot(d, sun), pr = .0597 * (1. + mu * mu), pm = .1194 * .4224 * (1. + mu * mu) / (2.5776 * pow(1.5776 - 1.52 * mu, 1.5)), oR = 0., oM = 0., last = 0.; vec3 B = ${v3(RAY)}, o = vec3(0.); float many = .075 * clamp(sun.y * 3. + .22, 0., 1.);
        for (int i = 0; i < 24; i++) { float q = (float(i) + .5) / 24., e = (float(i) + 1.) / 24.; q *= q * top; e *= e * top; float dt = e - last, h = q * y + q * q / 12720., a = exp(-h / ${HR}.), b = exp(-h / ${HM}); last = e; oR += a * dt * .5; oM += b * dt * .5; vec3 T = exp(-(B * oR + ${MIE * 1.1} * oM)), S = exp(-m * (B * ${HR}. * a + ${MIE * 1.1 * HM} * b)); o += T * dt * (S * (B * a * pr + ${MIE} * b * pm) + many * (B * a + ${MIE} * b)); oR += a * dt * .5; oM += b * dt * .5; }
        gl_FragColor = vec4(o * ${POWER}, 1.); }` });
    this.cloudM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: uni.cloudT, puff: { value: puffs() }, L: uni.sunDir, wind: { value: new THREE.Vector2() }, thr: uni.cloudK, size: { value: new THREE.Vector2() } }, vertexShader: FS, fragmentShader: `precision highp sampler3D; uniform sampler2D map; uniform sampler3D puff; uniform vec3 L; uniform vec2 wind, size; uniform vec4 thr; ${MAP}
      float den(vec3 p, bool fine){ float h = (p.y - ${BASE}.) / 1000.; if (h < 0. || h > 1.) return 0.; float c = smoothstep(thr.x, thr.x + .34, texture2D(map, p.xz / ${SIZE}. + wind).r); float shape = smoothstep(0., .1, h) * smoothstep(c * .95 + .08, c * .25, h); float d = c * shape; if (d <= .01) return 0.; vec3 q = p / 1500. + vec3(wind.x, 0., wind.y) * 4.; float n = texture(puff, q).r; if (fine) n = n * .56 + texture(puff, q * 3.7 + n * .12).r * .28 + texture(puff, q * 11.3).r * .16; return clamp(d * 1.55 - (1. - n) * .95, 0., 1.) * mix(.45, 1., h); }
      float veil(vec2 p){ vec2 w = vec2(texture2D(map, p * .31 + .2).r, texture2D(map, p * .27 + .6).r) * .5; p = (p + w * .35) * vec2(1., 3.1); return texture2D(map, p).r * .55 + texture2D(map, p * 2.3 + w).r * .3 + texture2D(map, p * 5.1 - w).r * .15; } // thin ice clouds, drawn out by the wind
      void main(){ vec2 u = gl_FragCoord.xy / size; vec3 d = toDir(u); if (d.y < .025) { gl_FragColor = vec4(0.); return; } float n = .5 + .5 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5), k = d.y + .02, t0 = ${BASE}. / k, t1 = ${BASE + 1000}. / k, dt = (t1 - t0) / 44.; float T = 1., lit = 0., sky = 0., mu = dot(d, L), ph = .55 + .9 * pow(max(mu, 0.), 6.) + .8 * pow(max(mu, 0.), 40.);
        for (int i = 0; i < 44; i++) { vec3 p = d * (t0 + (float(i) + n) * dt); p.y = ${BASE}. + (float(i) + n) / 44. * 1000.; float s = den(p, true); if (s > .003) { float o = 0.; for (int j = 1; j <= 4; j++) o += den(p + L * float(j * j) * 34., false) * float(2 * j - 1) * 34.; float a = 1. - exp(-s * min(dt, 90.) * .032), S = (exp(-o * .02) + .35 * exp(-o * .005)) * (1. - .6 * exp(-s * 9.)); lit += T * a * S * ph; sky += T * a * mix(.45, 1., (p.y - ${BASE}.) / 1000.); T *= 1. - a; if (T < .02) break; } }
        float ice = smoothstep(.46, .82, veil(d.xz / (d.y + .12) * .12 + wind * 2.)) * .42 * T; lit = lit * .3 + ice * .16 * (1. + 2. * pow(max(mu, 0.), 8.)); sky += ice * .8; gl_FragColor = vec4(lit, sky, 0., (1. - T + ice) * smoothstep(.025, .1, d.y)); }` });
    const dome = env => new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: !env, depthWrite: false, fog: false, toneMapped: !env, uniforms: U, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);' + (env ? '' : ' gl_Position.z = gl_Position.w;') + ' }', fragmentShader: `varying vec3 d; uniform sampler2D air, c0, c1; uniform float mixC, over, night, time; uniform vec3 sun, sunC, amb, grey, gnd, haze; ${MAP}
      vec4 soft(sampler2D t, vec2 u){ vec2 p = 1. / vec2(textureSize(t, 0)); return (textureLod(t, u + p * vec2(.5, 1.5), 0.) + textureLod(t, u + p * vec2(-1.5, .5), 0.) + textureLod(t, u + p * vec2(-.5, -1.5), 0.) + textureLod(t, u + p * vec2(1.5, -.5), 0.)) * .25; } // averages out the dots that the cloud steps leave
      float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      void main(){ vec3 v = normalize(d); vec2 u = toMap(v); vec3 c = texture2D(air, vec2(u.x, clamp(u.y, .006, .994))).rgb + night * mix(vec3(.022, .032, .062), vec3(.007, .012, .03), smoothstep(0., .7, v.y));
        ${env ? '' : `float s = dot(v, sun); c += sunC * (smoothstep(.99995, .99998, s) * 60. + pow(max(s, 0.), 900.) * .5) * smoothstep(-.04, .02, sun.y) * (1. - over);
        if (night > .3 && v.y > .02) { vec3 g = v * 170., i = floor(g); float r = h2(i.xy + i.z * 17.31); vec3 f = g - i - .5 - (vec3(h2(i.yz + 3.), h2(i.zx + 7.), h2(i.xy + 11.)) - .5) * .5; c += step(.984, r) * smoothstep(.26, .02, length(f)) * (.2 + fract(r * 733.) * .8) * (.8 + .2 * sin(time * 3. + r * 900.)) * (night - .3) * smoothstep(.02, .25, v.y) * mix(vec3(.75, .85, 1.), vec3(1., .85, .7), fract(r * 97.)); vec3 M = normalize(vec3(.533, .669, .518)); float m = dot(v, M); c += (smoothstep(.99985, .99991, m) * vec3(2.6, 2.7, 2.9) * (.8 + .2 * sin(v.x * 700.) * sin(v.z * 610.)) + pow(max(m, 0.), 500.) * vec3(.10, .12, .17)) * (night - .3) * 1.4; }`}
        vec4 q = mix(soft(c0, u), soft(c1, u), mixC); vec3 cl = sunC * q.r * mix(1.25, .45, night) + amb * q.g * 1.5 + haze * .12 * q.a; cl = mix(haze * q.a, cl, smoothstep(.03, .3, v.y) * .85 + .1); c = c * (1. - q.a) + cl;
        c = mix(c, grey * (.82 + .3 * q.g - .1 * q.r) * mix(1.12, .9, v.y), over); c = mix(c, haze, (smoothstep(.07, -.01, v.y) * .75 + .2 * (1. - night) * smoothstep(1.1, .1, v.y))); c = mix(c, gnd, smoothstep(0., -.12, v.y)); ${env ? 'c = min(c, vec3(5.));' : ''} gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const g = new THREE.SphereGeometry(10, 48, 32); this.dome = new THREE.Mesh(g, dome(false)); this.dome.renderOrder = 12; /* last, at the greatest depth: only open sky is coloured */ this.dome.frustumCulled = false; scene.add(this.dome); this.es = new THREE.Scene(); this.es.add(new THREE.Mesh(g, dome(true))); // the sun itself is left out of the ambient light: the directional light supplies it
  }
  quality(w) { if (this.wide === w) return; this.wide = w; for (const t of this.maps || []) t.dispose(); this.maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(w, w / 4, { depthBuffer: false, wrapS: THREE.RepeatWrapping })); this.cloudM.uniforms.size.value.set(w, w / 4); this.redraw(); }
  pass(m, to) { const r = this.r, old = r.getRenderTarget(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.tri.material = m; r.setRenderTarget(to); r.render(this.s2, this.c2); r.setRenderTarget(old); r.shadowMap.autoUpdate = au; }
  draw(n) { // clouds are drawn a few strips at a time, then blended in, so they drift for almost no cost
    const all = 48, [a, b, old] = this.maps, w = this.wide / all; /* b is never on screen while it is drawn */ if (!this.strip) this.cloudM.uniforms.wind.value.copy(uni.cloudO.value); b.scissorTest = true; b.scissor.set(Math.floor(this.strip * w), 0, Math.ceil(w * n) + 1, this.wide / 4); const c = this.r.autoClear; this.r.autoClear = false; this.pass(this.cloudM, b); this.r.autoClear = c; this.strip += n;
    if (this.strip >= all) { this.strip = 0; this.maps = [b, old, a]; this.U.c0.value = this.U.c1.value; this.U.c1.value = b.texture; this.turn = true; } this.U.mixC.value = this.turn ? this.strip / all : 1;
  }
  redraw() { this.strip = 0; this.draw(48); this.strip = 0; this.draw(48); this.U.mixC.value = 1; }
  // Everything that follows from the hour and the weather.
  at(hour, over) {
    const h = ((hour % 24) + 24) % 24; let i = 0; while (DAY[i + 1].h < h) i++; const a = DAY[i], b = DAY[i + 1], f = (h - a.h) / (b.h - a.h), T = {}; for (const k of ['az', 'el', 'exp', 'density', 'haze', 'shaft', 'env', 'night']) T[k] = lerp(a[k], b[k], f);
    const U = this.U, s = ray(T.az, T.el * Math.PI / 180), day = clamp((T.el + 1.5) / 4, 0, 1), moon = clamp((-T.el - 3) / 6, 0, 1), dark = 1 - 0.8 * over; T.moon = moon; this.hour = hour; this.over = over; uni.over.value = over; uni.night.value = T.night = Math.max(T.night, over * 0.22);
    U.sun.value.set(...s); const l = moon > 0 ? [0.533, 0.669, 0.518] : ray(T.az, Math.max(T.el, 1.5) * Math.PI / 180); uni.sunDir.value.set(...l).normalize(); const t = through(Math.max(s[1], 0.02)); uni.sunCol.value.setRGB(...(moon > 0 ? MOON.map(c => c * 1.5 * moon) : t.map(c => c * POWER * day))).multiplyScalar(dark);
    const nightAir = T.moon * 0.03, col = d => scatter(d, s).map((v, k) => v + nightAir * [0.7, 1, 1.9][k]), flat = Math.hypot(s[0], s[2]) || 1, near = [s[0] / flat, 0.03, s[2] / flat], up = col([0, 1, 0]), side = col([s[2] / flat, 0.3, -s[0] / flat]), sunny = uni.sunCol.value, lum = (sunny.r + sunny.g + sunny.b) / dark / 3 * Math.max(0.15, l[1]) * 0.085 + (up[0] + up[1] + up[2]) / 3 * 0.75, cloudy = lerp(1, lerp(2.9, 1.5, clamp(T.el / 48, 0, 1)), day), G = [0.93, 1, 1.06].map(c => c * lum * cloudy); // a grey sky spreads light everywhere
   
    const mixG = c => c.map((v, k) => lerp(v, G[k] * 1.05, over)); U.amb.value.set(...mixG(up.map((v, k) => v * 0.55 + side[k] * 0.45))); U.grey.value.set(...G); uni.fogS.value.setRGB(...mixG(col(near))); uni.fogA.value.setRGB(...mixG(col([-near[0], 0.03, -near[2]]))); T.fog = uni.fogA.value.clone().lerp(uni.fogS.value, 0.4); U.haze.value.set(T.fog.r, T.fog.g, T.fog.b); T.density *= 1 + over; T.haze *= 1 - over * 0.6; T.shaft *= 1 - over * 0.9; T.exp *= 1 + over * (T.el > 0 ? lerp(0.95, 0.35, clamp(T.el / 30, 0, 1)) : 0.2);
    const gl = (sunny.r * 0.4 + sunny.g * 0.4 + sunny.b * 0.2) * l[1] * 0.045 + lum * 0.16; U.gnd.value.set(gl * 1.9, gl * 1.7, gl * 1.2); uni.cloudK.value.set(lerp(0.54, 0.3, over), clamp(l[1] * 6, 0, 1) * 0.72 * (1 - over) * (moon > 0 ? 0.5 : 1), 0, 0); this.airM.uniforms.m.value = airmass(s[1]); this.pass(this.airM, this.air); return T;
  }
  tick(dt, moving) { uni.cloudO.value.x -= dt * 7 / SIZE; uni.cloudO.value.y -= dt * 3 / SIZE; this.draw(moving ? 6 : 1); }
  light(T) { const old = this.env; this.env = this.pm.fromScene(this.es, 0, 0.1, 100, { size: 128 }); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.env; old?.dispose(); }
}
