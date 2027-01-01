// Cars, auto-rickshaws and buses (tools/bake_vehicles.py), parked and moving. Three levels of detail, chosen by the distance to the camera.
import * as THREE from 'three';
import { uni, patch, V, F, tex, behind, thrifty } from '../rendering/library.js';

const FAR = [22, 60], CAP = 160, white = new THREE.Color('#fff'), C = new THREE.Color();
export const CARS = ['hatch', 'sedan', 'compact', 'suv', 'hatch', 'van', 'sedan', 'jeep']; // how often each car is seen

export async function loadVehicles() {
  const [j, b] = await Promise.all([fetch('assets/vehicles/vehicles.json').then(r => r.json()), fetch('assets/vehicles/vehicles.mesh').then(r => r.arrayBuffer())]);
  await Promise.all(Object.entries(j).map(async ([name, B]) => {
    B.geo = B.lod.map(L => { const g = new THREE.BufferGeometry(), A = (k, a, s, c) => g.setAttribute(k, new THREE.BufferAttribute(a, s, c)), k = new Uint8Array(b, L.k, L.v * 3), w = new Float32Array(L.v * 3); for (let i = 0; i < L.v; i++) { const q = B.wheels[k[i * 3 + 1] - 1]; if (q) w.set([q[1], q[2], q[3]], i * 3); }
      A('position', Float32Array.from(new Int16Array(b, L.p, L.v * 3), q => q / 4000), 3); A('normal', Float32Array.from(new Int8Array(b, L.n, L.v * 3), q => q / 127), 3); A('uv', new Uint16Array(b, L.uv, L.v * 2), 2, true); A('what', Float32Array.from({ length: L.v * 2 }, (_, i) => i % 2 ? k[(i >> 1) * 3 + 2] / 100 : k[(i >> 1) * 3]), 2); A('wheel', w, 3); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, L.f, L.i), 1)); return g; });
    B.map = await tex(`vehicles/${name}.webp`, { srgb: true, wrap: false, fall: '#889' });
  })); return j;
}

export class Vehicles {
  constructor(scene, set, shade) {
    this.mesh = {}; this.parked = []; this.lamps = Object.fromEntries(Object.entries(set).map(([k, B]) => [k, B.lamps]));
    // what = [kind of surface, how open to the sky], wheel = [height, place along the vehicle, radius]. Alpha of the picture = paint; on the auto 0 = window
    const roll = m => patch(m, {}, s => { V(s, '#include <common>', '#include <common>\nattribute vec3 wheel; attribute float spin;\nvec3 rolled(vec3 p){ float c = cos(spin / wheel.z), q = sin(spin / wheel.z); return vec3(p.x, p.y * c - p.z * q, p.y * q + p.z * c); }'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\nif (wheel.z > 0.) transformed = vec3(0., wheel.xy) + rolled(transformed - vec3(0., wheel.xy));'); });
    for (const [name, B] of Object.entries(set)) {
      const auto = name === 'auto', mat = roll(new THREE.MeshPhysicalMaterial({ map: B.map, roughness: 0.6, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: auto || name === 'jeep' ? THREE.DoubleSide : THREE.FrontSide })), deep = roll(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
      patch(mat, { night: uni.night }, s => { V(s, '#include <common>', '#include <common>\nattribute vec2 what; varying vec2 vWhat;'); V(s, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWhat = what; if (wheel.z > 0.) objectNormal = rolled(objectNormal);'); F(s, '#include <common>', '#include <common>\nvarying vec2 vWhat; uniform float night; float paint, kind;');
        F(s, '#include <map_fragment>', `#include <map_fragment>\nkind = floor(vWhat.x + .5); ${auto ? 'if (diffuseColor.a < .85) discard; paint = 0.;' : 'paint = kind < .5 ? diffuseColor.a : 0.;'} diffuseColor.a = 1.; if (kind == 2.) diffuseColor.rgb = vec3(.012, .016, .018);`);
        F(s, '#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.), vColor * 1.35, paint) * (.25 + .75 * vWhat.y);');
        F(s, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kind == 2. ? .06 : kind == 3. ? .18 : kind == 4. ? .7 : kind == 5. ? .22 : mix(.55, .38, paint);'); F(s, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = kind == 5. ? .9 : 0.;');
        F(s, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= paint;'); F(s, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (kind == 3.) totalEmissiveRadiance += diffuseColor.rgb * night * .6;'); });
      this.mesh[name] = B.geo.map((g, L) => { const m = new THREE.InstancedMesh(g, mat, CAP); m.spin = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1); g.setAttribute('spin', m.spin); m.setColorAt(0, white); m.customDepthMaterial = deep; m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return thrifty(m, L, shade); });
    }
  }
  park(name, o, y, col) { this.parked.push({ name, x: o.x, z: o.z, col: new THREE.Color(col), m: new THREE.Matrix4().makeRotationY(o.a).setPosition(o.x, y, o.z) }); }
  draw(name, M, col, spin, dist) { if (behind(M.elements[12], M.elements[14])) return; const m = this.mesh[name][(uni.relief.value ? dist < FAR[0] : 0) ? 0 : dist < FAR[1] ? 1 : 2], i = m.count; if (i >= CAP) return; m.count++; m.setMatrixAt(i, M); m.setColorAt(i, col); m.spin.setX(i, spin); }
  begin() { for (const k in this.mesh) for (const m of this.mesh[k]) m.count = 0; const c = uni.cam.value; for (const o of this.parked) { const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < 330) this.draw(o.name, o.m, o.col, 0, d); } }
  end() { this.runs = (this.runs || 0) + 1; for (const k in this.mesh) for (const m of this.mesh[k]) if (m.visible = m.count > 0 || this.runs < 4) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.spin.needsUpdate = true; }
}
