// Real sky pictures (Poly Haven HDR skies, CC0). The same sky lights the scene and appears in reflections.
import * as THREE from 'three';
import { tex, uni } from './library.js';

export const TIMES = [
  { n: 'Morning', sky: 'morning', az: 2.2, el: 20, c: '#ffd9ae', i: 3.3, gain: 1.05, fog: '#d3d3cb', density: 0.0022, exp: 1.02, night: 0, env: 0.85, haze: 1.5, tint: '#fff2e0', shaft: 0.62 },
  { n: 'Afternoon', sky: 'day', az: 2.55, el: 47.9, c: '#fff0d6', i: 4.2, gain: 1.25, fog: '#c6d1d6', density: 0.0013, exp: 0.88, night: 0, env: 1.05, haze: 0.8, tint: '#ffffff', shaft: 0.42 },
  { n: 'Evening', sky: 'evening', az: -2.3, el: 15, c: '#ffb878', i: 3.9, gain: 1.1, fog: '#d3c0a8', density: 0.0018, exp: 0.92, night: 0.3, env: 1.15, haze: 1.4, tint: '#ffeed8', shaft: 0.45 },
  { n: 'Night', sky: 'night', az: 0.8, el: 42, c: '#9db4e6', i: 1.5, gain: 0.2, fog: '#1b2336', density: 0.0017, exp: 1.5, night: 1, env: 1.5, haze: 0.8, tint: '#7f9be0', shaft: 0.06 },
];
export class Sky {
  constructor(renderer, scene) {
    this.info = null; this.cache = {}; this.scene = scene; this.pm = new THREE.PMREMGenerator(renderer);
    const U = this.U = { map: { value: null }, rows: { value: 0.5078 }, rot: { value: 0 }, gain: { value: 1 }, tint: { value: new THREE.Color() }, gnd: { value: new THREE.Color() }, fog: { value: new THREE.Color() }, night: uni.night, cap: { value: 1000 }, over: { value: 0 } };
    const mk = (cap, tm) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: tm, uniforms: { ...U, cap: { value: cap } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); }', fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float rows, rot, gain, night, cap, over; uniform vec3 tint, gnd, fog;
      void main(){ vec3 v = normalize(d); vec2 u = vec2(fract(atan(v.x, v.z) / 6.2831853 + rot), acos(clamp(v.y, 0.003, 1.)) / 3.14159265); vec3 s = texture2D(map, vec2(u.x, 1. - u.y / rows)).rgb; s = min(s / max(1.004 - s, .004), vec3(40.)); if (night > .9) s = pow(s, vec3(1.75)) * 1.1;
        vec3 c = s * gain * tint; c = min(c, vec3(cap)); c = mix(c, fog * (.75 + .35 * dot(s, vec3(.3)) / (1. + dot(s, vec3(.3)))), over * .88); c = mix(c, fog, smoothstep(.10, -.005, v.y) * .85); c = mix(c, gnd, smoothstep(.0, -.12, v.y)); gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const g = new THREE.SphereGeometry(10, 48, 32); this.dome = new THREE.Mesh(g, mk(60, true)); this.dome.renderOrder = -20; this.dome.frustumCulled = false; scene.add(this.dome); this.es = new THREE.Scene(); this.es.add(new THREE.Mesh(g, mk(5, false))); // the sun itself is left out of the ambient light: the directional light supplies it
  }
  async load(progress) { this.info = await fetch('assets/sky/sky.json').then(r => r.json()).catch(() => ({})); let n = 0; await Promise.all(TIMES.map(async T => { const t = await tex(`sky/${T.sky}.webp`, { srgb: true, fall: '#7fa3c8' }); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.cache[T.sky] = t; progress?.(++n / 4); })); }
  set(T) {
    const U = this.U, f = this.info[T.sky] || { sunU: 0.5, rows: 0.5078 }; U.map.value = this.cache[T.sky]; U.rows.value = f.rows; U.gain.value = T.gain; U.over.value = T.over || 0; U.tint.value.set(T.tint); U.fog.value.set(T.fog); U.gnd.value.set(T.night > 0.9 ? '#10131a' : '#6b6a4c').multiplyScalar(T.night > 0.9 ? 1 : 0.75);
    const el = T.el * Math.PI / 180; uni.sunDir.value.set(Math.sin(T.az) * Math.cos(el), Math.sin(el), Math.cos(T.az) * Math.cos(el)); U.rot.value = f.sunU - T.az / (2 * Math.PI) + 2; uni.sunCol.value.set(T.c).multiplyScalar(T.i); uni.night.value = T.night;
    const old = this.env; this.env = this.pm.fromScene(this.es, 0.02); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.env; old?.dispose();
  }
}
