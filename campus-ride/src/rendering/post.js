// Picture pipeline: scene -> (small) light shafts + ambient occlusion -> glow -> final colour.
// One combined small pass is much cheaper on integrated graphics than a chain of separate effects.
// Tone mapping and sRGB conversion happen once, in the final pass.
import * as THREE from 'three';
import { uni } from './library.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Pipeline {
  constructor(renderer, scene, cam, sun) {
    Object.assign(this, { r: renderer, scene, cam, sun, on: true, samples: 4, steps: 12, ao: true, glow: true, div: 4 }); this.q = new THREE.Mesh(new THREE.BufferGeometry(), null); this.q.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.q.frustumCulled = false; this.s2 = new THREE.Scene(); this.s2.add(this.q); this.c2 = new THREE.Camera(); this.frame = 0;
    const M = (u, fs, def = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, defines: def, depthTest: false, depthWrite: false, toneMapped: false });
    this.air = M({ dT: { value: null }, sm: { value: null }, sM: { value: new THREE.Matrix4() }, iP: { value: new THREE.Matrix4() }, cW: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, sd: uni.sunDir, px: { value: new THREE.Vector2() }, fr: { value: 0 }, haze: { value: 1 }, time: uni.time, useS: { value: 1 }, useA: { value: 1 }, vD: { value: 80 } }, `
      #include <packing>
      varying vec2 vUv; uniform sampler2D dT, sm; uniform mat4 sM, iP, cW, P; uniform vec3 sd; uniform vec2 px; uniform float fr, haze, time, useS, useA, vD;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      vec3 vp(vec2 u){ float d = texture2D(dT, u).x; vec4 q = iP * vec4(vec3(u, d) * 2. - 1., 1.); return q.xyz / q.w; }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec4 a = fract(sin(vec4(0., 57., 113., 170.) + dot(i, vec3(1., 57., 113.))) * 43758.5), b = fract(sin(vec4(1., 58., 114., 171.) + dot(i, vec3(1., 57., 113.))) * 43758.5); vec4 c = mix(a, b, f.x); vec2 e = mix(c.xz, c.yw, f.y); return mix(e.x, e.y, f.z); }
      void main(){ vec3 v = vp(vUv); float L = length(v), n = ign(gl_FragCoord.xy + fr * 5.588); float shaft = 0., ao = 1.;
        if (useS > .5) { vec3 o = cW[3].xyz, d = normalize((cW * vec4(v, 0.)).xyz); float end = min(L, vD), dt = end / float(STEPS); float acc = 0., tr = 1.;
          for (int i = 0; i < STEPS; i++) { vec3 p = o + d * (float(i) + n) * dt; vec4 s = sM * vec4(p, 1.); s.xyz /= s.w; float lit = 1.; if (s.x > .001 && s.x < .999 && s.y > .001 && s.y < .999 && s.z < 1.) lit = step(s.z - .002, unpackRGBAToDepth(texture2D(sm, s.xy)));
            float den = haze * exp(-max(p.y, 0.) * .055) * (.55 + .9 * n3(p * .11 + vec3(time * .12, 0., time * .05))); acc += lit * tr * den * dt; tr *= exp(-den * dt * .006); if (tr < .05) break; }
          float g = dot(d, sd); shaft = acc / vD * (.12 + 1.5 * pow(max(g, 0.), 5.) + .35 * max(g, 0.)); }
        if (useA > .5 && L < 90.) { vec3 N = normalize(cross(dFdx(v), dFdy(v))); float R = .9, occ = 0.; for (int i = 0; i < 8; i++) { float a = (float(i) + n) * 2.399, r = sqrt((float(i) + .5) / 8.) * R; vec3 s = v + N * .06 + normalize(vec3(cos(a), sin(a), 0.) + N * 1.1) * r; vec4 q = P * vec4(s, 1.); vec2 u = q.xy / q.w * .5 + .5; float z = vp(u).z; occ += step(s.z + .03, z) * smoothstep(R * 2.5, R * .5, abs(v.z - z)); } ao = 1. - occ / 8. * smoothstep(90., 40., L); }
        gl_FragColor = vec4(shaft, ao, clamp(L / 200., 0., 1.), 1.); }`, { STEPS: 12 });
    this.down = M({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1 } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += min(texture2D(t, vUv + vec2(float(i), float(j)) * px * 2.).rgb, vec3(12.)); c /= 9.; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th * 2.2, l), 1.); }');
    this.blur = M({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * .2; for (int i = 1; i <= 5; i++) { float w = .2 * exp(-float(i * i) * .13); c += (texture2D(t, vUv + d * float(i)).rgb + texture2D(t, vUv - d * float(i)).rgb) * w; } gl_FragColor = vec4(c * .57, 1.); }');
    this.fin = M({ t: { value: null }, a: { value: null }, b: { value: null }, dT: { value: null }, px: { value: new THREE.Vector2() }, ap: { value: new THREE.Vector2() }, ex: { value: 1 }, sc: { value: new THREE.Color() }, useAir: { value: 1 }, useB: { value: 1 }, sharp: { value: 0.35 }, grade: { value: new THREE.Vector4(1, 1, 1, 1.06) }, nf: { value: new THREE.Vector2(0.1, 3000) } }, `
      varying vec2 vUv; uniform sampler2D t, a, b, dT; uniform vec2 px, ap, nf; uniform float ex, useAir, useB, sharp; uniform vec3 sc; uniform vec4 grade;
      vec3 rrt(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c){ const mat3 I = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), O = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); return clamp(O * rrt(I * c * (1. / .6)), 0., 1.); }
      float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){ vec3 c = texture2D(t, vUv).rgb;
        if (sharp > 0.) { vec3 s = texture2D(t, vUv + vec2(px.x, 0.)).rgb + texture2D(t, vUv - vec2(px.x, 0.)).rgb + texture2D(t, vUv + vec2(0., px.y)).rgb + texture2D(t, vUv - vec2(0., px.y)).rgb; vec3 e = c - s * .25; c = max(c + clamp(e * sharp, -c * .25, c * .25), 0.); }
        if (useAir > .5) { float z = min(lin(texture2D(dT, vUv).x) / 200., 1.), w = 0.; vec2 r = vec2(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -.75 : .75, i < 2 ? -.75 : .75); vec3 q = texture2D(a, vUv + o * ap).xyz; float k = 1. / (.01 + abs(q.z - z) / (z + .02)); r += q.xy * k; w += k; } r /= w; c *= mix(1., r.y, .72); c += sc * r.x; }
        if (useB > .5) c += texture2D(b, vUv).rgb * .22;
        c = aces(c * ex); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, grade.w) * grade.rgb; c = mix(c, c * c * (3. - 2. * c), .22); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .3;
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.067, .0058)))) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`);
  }
  size(w, h) {
    for (const k of ['main', 'airT', 'b0', 'b1']) this[k]?.dispose(); this.main?.depthTexture?.dispose(); if (!this.on) { this.main = null; return; } const t = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = t(w, h, { samples: this.samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(Math.max(2, w | 0), Math.max(2, h | 0), THREE.UnsignedIntType) }); this.airT = t(w / this.div, h / this.div); this.b0 = t(w / 8, h / 8); this.b1 = t(w / 8, h / 8);
    this.fin.uniforms.px.value.set(1 / w, 1 / h); this.fin.uniforms.ap.value.set(this.div / w, this.div / h); this.down.uniforms.px.value.set(1 / w, 1 / h);
  }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s2, this.c2); }
  render() {
    const r = this.r; if (!this.on || !this.main) { r.setRenderTarget(null); r.render(this.scene, this.cam); this.count(); return; }
    r.setRenderTarget(this.main); r.render(this.scene, this.cam); this.count(); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; this.frame = (this.frame + 1) % 32;
    const A = this.air, f = this.fin.uniforms, sh = this.sun.shadow, useS = this.steps > 0 && sh.map && this.sun.castShadow, air = useS || this.ao; f.useAir.value = air ? 1 : 0; f.useB.value = this.glow ? 1 : 0;
    if (air) { const u = A.uniforms; if (A.defines.STEPS !== Math.max(1, this.steps)) { A.defines.STEPS = Math.max(1, this.steps); A.needsUpdate = true; } u.dT.value = this.main.depthTexture; u.sm.value = useS ? sh.map.texture : null; u.sM.value.copy(sh.matrix); u.iP.value.copy(this.cam.projectionMatrixInverse); u.P.value.copy(this.cam.projectionMatrix); u.cW.value.copy(this.cam.matrixWorld); u.fr.value = this.frame; u.useS.value = useS ? 1 : 0; u.useA.value = this.ao ? 1 : 0; this.pass(A, this.airT); }
    if (this.glow) { this.down.uniforms.t.value = this.main.texture; this.pass(this.down, this.b0); const b = this.blur.uniforms; b.t.value = this.b0.texture; b.d.value.set(1.3 / this.b0.width, 0); this.pass(this.blur, this.b1); b.t.value = this.b1.texture; b.d.value.set(0, 1.3 / this.b0.height); this.pass(this.blur, this.b0); }
    f.t.value = this.main.texture; f.a.value = this.airT.texture; f.b.value = this.b0.texture; f.dT.value = this.main.depthTexture; f.ex.value = r.toneMappingExposure; f.nf.value.set(this.cam.near, this.cam.far); this.pass(this.fin, null); r.shadowMap.autoUpdate = auto;
  }
  count() { const i = this.r.info.render; this.calls = i.calls; this.tris = i.triangles; }
}
