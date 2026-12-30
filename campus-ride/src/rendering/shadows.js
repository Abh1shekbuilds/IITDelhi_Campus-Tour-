// Cascaded sun shadows. Up to three square shadow maps follow the camera: a sharp one around the bike,
// a middle one, and a wide one. Each pixel uses the sharpest map that contains it, and neighbours blend.
import * as THREE from 'three';
import { uni } from './library.js';

const DEPTH = 420, BACK = 220; // metres covered along the light, and how far the light camera sits from the ground

export class SunShadows {
  constructor(scene) {
    this.scene = scene; this.tick = 0; this.count = 0; this.span = [16, 48, 130]; this.px = this.pz = 1e9;
    // Lights 1 and 2 exist only for their shadow maps. The shader chunk below lights the scene once, with light 0.
    this.lights = [0, 1, 2].map(i => {
      const l = new THREE.DirectionalLight('#fff', i ? 0 : 3); l.castShadow = true; l.visible = i === 0;
      l.shadow.autoUpdate = false; l.shadow.bias = -0.0002 - i * 0.0001;
      scene.add(l, l.target); return l;
    });
    this.sun = this.lights[0]; this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }

  // spans = half widths in metres, one for each map. size = pixels of each map.
  set(spans, size) {
    this.span = spans; this.count = spans.length; this.size = size;
    this.lights.forEach((l, i) => {
      l.visible = i < spans.length; const s = l.shadow, S = spans[i];
      if (s.mapSize.x !== size || !l.visible) { s.map?.dispose(); s.map = null; s.mapSize.set(size, size); }
      if (!l.visible) return;
      Object.assign(s.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: DEPTH }); s.camera.updateProjectionMatrix();
      s.normalBias = Math.min(0.12, 0.012 + 2 * S / size * 1.1); // about one shadow pixel, so walls neither stripe nor leak
    });
    this.dirty = true;
  }

  get wide() { return this.lights[this.count - 1]; } // the light shafts read this one
  indexOf(camera) { return this.lights.findIndex(l => l.shadow.camera === camera); }

  // (x, z) = camera, (dx, dz) = unit view direction on the ground
  update(x, z, dx, dz) {
    const L = uni.sunDir.value; this.x.crossVectors(this.up, L).normalize(); this.y.crossVectors(L, this.x); this.tick++;
    if (Math.hypot(x - this.px, z - this.pz) > 8) this.dirty = true; this.px = x; this.pz = z; // after a jump, redraw all maps at once
    for (let i = 0; i < this.count; i++) {
      if (!this.dirty && i && this.tick % (i * 2) !== i - 1) continue; // wide maps change slowly: every 2nd and 4th frame
      const S = this.span[i], l = this.lights[i], cx = x + dx * S * 0.62, cz = z + dz * S * 0.62, px = 2 * S / this.size;
      // move in whole shadow pixels, measured across the light, so edges do not shimmer
      const ux = this.x.x * cx + this.x.z * cz, uy = this.y.x * cx + this.y.z * cz;
      l.target.position.set(cx, 0, cz).addScaledVector(this.x, Math.round(ux / px) * px - ux).addScaledVector(this.y, Math.round(uy / px) * px - uy);
      l.position.copy(l.target.position).addScaledVector(L, BACK); l.shadow.needsUpdate = true;
    }
    this.dirty = false;
  }
}

// One sun, several maps. Replaces the loop over directional lights in every lit material.
const loop = THREE.ShaderChunk.lights_fragment_begin, from = loop.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), to = loop.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
if (from < 0 || to < 0) throw new Error('three.js light code has changed: check src/rendering/shadows.js');
THREE.ShaderChunk.lights_fragment_begin = loop.slice(0, from) + `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  float sunSeen = 1.;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if ( receiveShadow ) sunSeen = sunShadow();
  #endif
  sunSeen *= cloudShade( ground( vViewPosition ), sunDir ); // clouds pass over the campus
  directLight.color *= sunSeen;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + loop.slice(to);

const tap = i => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
const level = i => `float cascade${i}() {
    vec2 q = abs( vDirectionalShadowCoord[ ${i} ].xy - .5 ) * 2.; float e = max( q.x, q.y ), s = 1.;
    if ( e < 1. ) s = ${tap(i)};
    #if NUM_DIR_LIGHT_SHADOWS > ${i + 1}
      if ( e > .84 ) s = mix( s, cascade${i + 1}(), smoothstep( .84, .98, e ) );
    #else
      s = mix( s, 1., smoothstep( .86, 1., e ) );
    #endif
    return s;
  }`;
// Reading at a fixed mip level lets the graphics card really skip the maps a pixel does not need.
const read = 'unpackRGBAToDepth( texture2D( depths, uv ) )';
if (!THREE.ShaderChunk.shadowmap_pars_fragment.includes(read)) throw new Error('three.js shadow code has changed: check src/rendering/shadows.js');
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(read, 'unpackRGBAToDepth( textureLod( depths, uv, 0. ) )') + `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #if NUM_DIR_LIGHT_SHADOWS > 2
  ${level(2)}
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 1
  ${level(1)}
  #endif
  ${level(0)}
  float sunShadow() { return cascade0(); }
#endif`;
