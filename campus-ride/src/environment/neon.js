// Neon tubes over the tea stalls. At night they shine far above white, so the glow pass spreads their colour, and they light the ground in front.
import * as THREE from 'three';
import { uni, patch, V, F } from '../rendering/library.js';

const TEXT = ['CHAI', 'CHAI + SNACKS'], COLS = ['#ff3a6e', '#28e0ff', '#ffb020', '#b65cff'];
export function neon(scene, W, stalls) {
  if (!stalls.length) return; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 768; c.height = 384; g.fillStyle = '#000'; g.fillRect(0, 0, 768, 384); g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  TEXT.forEach((t, i) => { const y = i * 192; for (const [w, a] of [[22, 0.1], [13, 0.25], [6, 1]]) { g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = w; g.beginPath(); g.roundRect(22, y + 20, 724, 152, 30); g.stroke(); g.font = `600 ${i ? 78 : 104}px Overpass, Arial, sans-serif`; g.strokeText(t, 384, y + 102); } g.globalAlpha = 1; g.fillStyle = '#000'; g.lineWidth = 1; }); // tubes: a bright core in a soft halo on the board
  const map = new THREE.CanvasTexture(c); map.anisotropy = 4; const geo = new THREE.BoxGeometry(2.1, 0.52, 0.06), row = new THREE.InstancedBufferAttribute(new Float32Array(stalls.length).map((_, i) => i % 2), 1); geo.setAttribute('row', row);
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.45 }), { tubes: { value: map }, night: uni.night, time: uni.time }, s => {
    V(s, '#include <common>', '#include <common>\nattribute float row; varying vec3 vN2; varying vec3 vT; varying vec3 vTube;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\nvT = vec3(uv.x, (uv.y + 1. - row) * .5, row); vN2 = normal; vTube = instanceColor;');
    F(s, '#include <common>', '#include <common>\nvarying vec3 vN2, vT, vTube; uniform sampler2D tubes; uniform float night, time;'); F(s, '#include <color_fragment>', 'diffuseColor.rgb = vec3(.02);');
    F(s, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (abs(vN2.z) > .5) { float q = texture2D(tubes, vT.xy).r, hum = 1. - .06 * step(.97, fract(sin(floor(time * 14.) + vT.z * 9.) * 437.5)); totalEmissiveRadiance += (vTube * q + vec3(.5) * smoothstep(.75, 1., q)) * mix(.5, 2.6, night) * hum; }'); });
  const m = new THREE.InstancedMesh(geo, mat, stalls.length), M = new THREE.Matrix4(), C = new THREE.Color(), pool = W.night[0].material.clone(), lit = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.03, 2.6), pool, stalls.length);
  stalls.forEach((s, i) => { M.makeRotationY(s.a).setPosition(s.x + Math.sin(s.a) * 1.02, 2.98, s.z + Math.cos(s.a) * 1.02); m.setMatrixAt(i, M); m.setColorAt(i, C.set(COLS[i % 4])); M.setPosition(s.x, 0, s.z); lit.setMatrixAt(i, M); lit.setColorAt(i, C); });
  W.neon = stalls.map((s, i) => ({ x: s.x, z: s.z, a: s.a, y: 2.5, col: COLS[i % 4] })); m.castShadow = true; lit.renderOrder = 11; lit.frustumCulled = false; lit.onBeforeRender = () => pool.color.setScalar(5 * uni.night.value); m.computeBoundingSphere(); scene.add(m, lit); W.night.push(lit); return m;
}
