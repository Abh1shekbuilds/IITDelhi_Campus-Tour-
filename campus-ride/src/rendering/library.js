// Photo-scanned material library (CC0: Poly Haven, ambientCG). Every set = colour, normal and packed AO/roughness/metal.
// If a file is missing, a flat stand-in is used and the game still runs.
import * as THREE from 'three';

const FALL = { brick: '#a5573f', concrete: '#a9a69c', plaster: '#cfc6bf', pavers: '#6b4f3d', dirt: '#85795c', soil: '#b98b60', bark: '#6b5b4a', grass: '#5d7a2f', asphalt: '#6d6f6c', gravel: '#857b6d' };
export const LIB = {}, stats = { loaded: 0, failed: [] };
let aniso = 4;
const flat = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export function tex(file, { srgb = false, wrap = true, fall } = {}, again = true) {
  return new Promise(ok => new THREE.TextureLoader().load('assets/' + file, t => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; stats.loaded++; ok(t);
  }, undefined, () => { if (again) return setTimeout(() => ok(tex(file, { srgb, wrap, fall }, false)), 600); /* a short network fault: try once more */ stats.failed.push(file); console.warn('Texture missing, using a plain colour: ' + file); const c = new THREE.Color(fall || '#888'); const t = flat(c.r * 255, c.g * 255, c.b * 255); if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }));
}

export async function loadLibrary(renderer, progress) {
  aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); const names = Object.keys(FALL); let n = 0;
  // Everything downloads side by side. Height maps are made by tools/bake_maps.py.
  const high = ['brick', 'pavers', 'gravel'].map(async k => [k, await tex(`textures/${k}_h.webp`, { fall: '#ffffff' })]);
  const flatOnes = [['plants', 'textures/plants.webp'], ['leaf', 'textures/leaf.webp'], ['cover', 'textures/cover.webp'], ['leaves', 'trees/leaves.webp'], ['far', 'trees/far.webp']].map(async ([k, f]) => { LIB[k] = await tex(f, { srgb: true, wrap: false, fall: '#4d6b2c' }); });
  const plain = [['leavesN', 'trees/leaves_n.webp', '#8080ff'], ['farN', 'trees/far_n.webp', '#8080ff'], ...['neem', 'rain', 'peepal'].flatMap(k => [[k + 'Bark', `trees/${k}_bark.webp`, '#6b5b4a', true], [k + 'BarkN', `trees/${k}_bark_n.webp`, '#8080ff']])].map(async ([k, f, fall, srgb]) => { LIB[k] = await tex(f, { srgb, wrap: k.includes('Bark'), fall }); });
  await Promise.all([...flatOnes, ...plain, ...names.map(async k => { const [c, nor, m] = await Promise.all([tex(`textures/${k}_c.webp`, { srgb: true, fall: FALL[k] }), tex(`textures/${k}_n.webp`, { fall: '#8080ff' }), tex(`textures/${k}_m.webp`, { fall: '#ffdd00' })]); LIB[k] = { c, n: nor, m }; progress(++n / names.length); })]);
  for (const [k, t] of await Promise.all(high)) LIB[k].h = t;
}

// Where rain collects on roads: low spots first, then the gutters. The road, its reflections and the tyre spray all use this.
export const POOL = `
float pool(vec2 p, float e, float level){ float n = fbm(p * .21 + 9.) * .78 + vn(p * .85 + 31.) * .22 + smoothstep(1.2, .3, e) * .07; return smoothstep(0., .06, n - mix(.86, .535, level)) * smoothstep(-.05, .35, e) * step(.01, level); }
vec2 drops(vec2 p, float t){ vec2 o = vec2(0.); for (int k = 0; k < 3; k++) { vec2 q = p * (3.1 + float(k) * 1.3) + float(k) * 7.7, c = floor(q); float r = h21(c + float(k) * 13.), a = t * 1.15 + r, f = fract(a); vec2 j = vec2(h21(c + floor(a) * 1.7), h21(c + 5. + floor(a) * 2.3)) * .6 + .2, d = fract(q) - j; float l = length(d); o += d / max(l, .02) * sin((l - f * .42) * 60.) * smoothstep(.07, .0, abs(l - f * .42)) * (1. - f) * step(l, .45); } return o; }
`;
// Shared GLSL helpers.
export const GLSL = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
#ifndef CLOUD_T
#define CLOUD_T
uniform sampler2D cloudT;
#endif
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3.-2.*f); return textureLod(cloudT, (i + f + .5) / 256., 0.).g; } // smooth noise in one read: green holds random dots
float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.03+7.1)*.27 + vn(p*4.1+3.7)*.15 + vn(p*8.3)*.08; }
`;
// Parallax occlusion mapping: walks the view line through a height map, so joints and stones have real depth.
// slope = how far the texture shifts over the full depth. hollow() darkens points that the relief hides from the sun.
export const RELIEF = `
uniform float relief;
vec2 sink(sampler2D hm, vec2 uv, vec2 dx, vec2 dy, vec2 slope){
  float st = 1. / relief, t = 0., h = 1. - textureGrad(hm, uv, dx, dy).r, ph = h; vec2 d = slope * st;
  for (int i = 0; i < 24; i++) { if (t >= h || float(i) >= relief) break; ph = h - t; uv += d; t += st; h = 1. - textureGrad(hm, uv, dx, dy).r; }
  float a = max(t - h, 0.); return uv - d * a / max(a + ph, 1e-4);
}
float hollow(sampler2D hm, vec2 uv, vec2 dx, vec2 dy, vec2 toSun){
  float h = textureGrad(hm, uv, dx, dy).r, o = 0.; for (int i = 1; i <= 5; i++) { float k = float(i) / 5.; o = max(o, textureGrad(hm, uv + toSun * k * (1. - h), dx, dy).r - h - k * (1. - h)); }
  return 1. - clamp(o * 3., 0., 1.) * .5;
}
`;
export const uni = { rain: { value: 0 }, pool: { value: 0 }, over: { value: 0 }, fogS: { value: new THREE.Color() }, fogA: { value: new THREE.Color() }, cloudT: { value: null }, cloudO: { value: new THREE.Vector2(0.31, 0.12) }, cloudK: { value: new THREE.Vector4(0.6, 0, 0, 0) }, time: { value: 0 }, wet: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 }, cam: { value: new THREE.Vector3() }, look: { value: new THREE.Vector3() }, gust: { value: 1 }, relief: { value: 0 }, rider: { value: new THREE.Vector3() }, treeEdge: { value: 105 }, field: { value: null }, roof: { value: null }, fbox: { value: new THREE.Vector4() } };

// Well behind the camera: no need to draw it. 15 m are left for shadows that fall forward.
export const behind = (x, z) => (x - uni.cam.value.x) * uni.look.value.x + (z - uni.cam.value.z) * uni.look.value.z < -15;
// For a model with three levels of detail: with three shadow maps, the simplest is never inside the sharpest one, and the best is never needed in the widest.
export function thrifty(m, level, shade) { let n = 0; m.onBeforeShadow = (r, o, c, sc) => { n = m.count; const i = shade().indexOf(sc), skip = level === 2 ? 0 : level === 0 ? 2 : -1; if (shade().count === 3 && i === skip) m.count = 0; }; m.onAfterShadow = () => { m.count = n; }; return m; }

// Patch helper: chains onBeforeCompile and gives the material its own program key.
let keyN = 0;
export function patch(m, u, fn) {
  const old = m.onBeforeCompile; const id = 'p' + keyN++, prev = m.customProgramCacheKey ? m.userData.key || '' : '';
  m.userData.key = prev + id; m.customProgramCacheKey = () => m.userData.key;
  m.onBeforeCompile = (s, r) => { old.call(m, s, r); Object.assign(s.uniforms, u); fn(s); }; return m;
}
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error('shader part not found: ' + a); return s.replace(a, b); };
export const V = (s, a, b) => { s.vertexShader = rep(s.vertexShader, a, b); }, F = (s, a, b) => { s.fragmentShader = rep(s.fragmentShader, a, b); };

// World-space detail for painted/solid parts: real concrete grain, stains and small bumps on every face, without UVs.
export function grain(m, set, scale = 0.45, amount = 0.55, bump = 0.5) {
  return patch(m, { gC: { value: set.c }, gN: { value: set.n }, wet: uni.wet }, s => {
    V(s, '#include <common>', '#include <common>\nvarying vec3 gP, gW;'); V(s, '#include <fog_vertex>', '#include <fog_vertex>\n vec4 gq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n gq = instanceMatrix * gq;\n#endif\n gP = (modelMatrix * gq).xyz; gW = inverseTransformDirection(transformedNormal, viewMatrix);');
    F(s, '#include <common>', '#include <common>\nvarying vec3 gP, gW; uniform sampler2D gC, gN; uniform float wet;\n' + GLSL);
    F(s, '#include <map_fragment>', `#include <map_fragment>
      vec3 gA = abs(normalize(gW)); vec2 gU = gA.y > .7 ? gP.xz : gA.x > gA.z ? gP.zy : gP.xy; vec3 gT = texture2D(gC, gU * ${scale.toFixed(3)}).rgb; float gL = dot(gT, vec3(.33)) / .36;
      float gS = gA.y < .5 ? smoothstep(.45, .95, vn(vec2((gP.x + gP.z) * 1.7, gP.y * .16))) : 0.;
      diffuseColor.rgb *= mix(1., clamp(gL, .45, 1.45), ${amount.toFixed(2)}) * (1. - gS * .16) * mix(1., .8, smoothstep(.9, 0., gP.y) * step(gA.y, .5) * .8);`);
    F(s, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 gn = texture2D(gN, gU * ${scale.toFixed(3)}).xyz * 2. - 1.; vec3 t = gA.y < .7 && gA.x > gA.z ? vec3(0, 0, 1) : vec3(1, 0, 0), b = gA.y > .7 ? vec3(0, 0, 1) : vec3(0, 1, 0); normal = normalize(normal + (viewMatrix * vec4((t * gn.x + b * gn.y) * ${bump.toFixed(2)}, 0.)).xyz); }`);
  });
}

// Air between the camera and distant things, coloured like the sky behind them. Every lit material gets the shared weather values.
export const WEATHER = `
uniform vec3 fogS, fogA;
#ifndef SUN_DIR
#define SUN_DIR
uniform vec3 sunDir;
#endif
#ifndef CLOUD_T
#define CLOUD_T
uniform sampler2D cloudT;
#endif
uniform vec2 cloudO; uniform vec4 cloudK;
vec3 ground(vec3 v){ return cameraPosition + (vec4(-v, 0.) * viewMatrix).xyz; }
float cloudShade(vec3 w, vec3 L){ vec2 p = (w.xz + L.xz / max(L.y, .12) * 1500.) / 6000. + cloudO; return 1. - cloudK.y * smoothstep(cloudK.x + .04, cloudK.x + .26, texture2D(cloudT, p).r); }
`;
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function (s) { for (const k of ['fogS', 'fogA', 'cloudT', 'cloudO', 'cloudK', 'sunDir']) s.uniforms[k] = uni[k]; };
THREE.ShaderChunk.fog_pars_fragment += `
#ifdef STANDARD
` + WEATHER + `
#endif`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  vec3 fogC = fogColor;
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    vec3 fW = normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz), fL = normalize((vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz); fogFactor *= mix(1., .5, smoothstep(0., .5, fW.y));
    float fk = dot(normalize(fW.xz + 1e-4), normalize(fL.xz + 1e-4)) * .5 + .5; fogC = mix(fogA, fogS, fk * fk * fk);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
#endif`;
