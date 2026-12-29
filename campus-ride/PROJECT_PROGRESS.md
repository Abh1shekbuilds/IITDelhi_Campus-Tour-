# Graphics overhaul: progress (29 Dec 2026)
Backup of the version before this work: git commit "Checkpoint before graphics overhaul".

## Done and checked in a real browser render
| Area | What exists now |
|---|---|
| Materials | 9 photo-scanned PBR sets (brick, concrete, plaster, pavers, two soils, bark, grass, asphalt), stored in `assets/`. Missing files fall back to plain colours |
| Buildings | Wall shader with recessed windows, frames, curtains, stains and lit rooms. Real geometry nearby: sunshades, sills, balconies, AC units, pipes, plinths, entrances, water tanks |
| Landmarks from your photos | Main Building, Dogra Hall, Central Library, Lecture Hall Complex, Academic Complex East, Mittal Sports Complex, main gate, blue hostel boards |
| Terrain | Raised, uneven lawns (up to 0.26 m), domain-warped noise, one shared height function. Grass, soil and gravel blend by slope, road distance, leaf litter and noise |
| Trees | 12,000+ trees from 3 real tree scans, 5 forms, 3 detail levels. Wind, light through leaves, 4,700 bushes |
| Ground cover | Grass blades and fallen leaves, placed by the GPU around the camera |
| Roads | Worn asphalt, patches, cracks, dusty edges, puddles, markings, 23 zebra crossings, 124 speed breakers, drain covers, painted kerbs |
| Light | 4 real sky images (morning, afternoon, evening, night) for sky, ambient light and reflections. Stable soft shadows |
| Air | Raymarched light shafts with noise density, height fog, ambient occlusion, glow, one final tone-mapping pass |
| Particles | Dust, falling leaves, insects, tyre dust, rain, splashes |
| Bike and camera | Clear-coat paint, dials, mirrors, indicators, tyre blocks, brake light, suspension. Spring camera, look-ahead, zoom, wall avoidance |
| Street life | 197 scooters, 72 bicycles, cars, bus, benches, bins, notice boards, 64 walkers, 9 riders |
| Quality | Low, Medium, High, Ultra, automatic resolution, speed panel (P) |

## Different from the request, and why
- **Shadows:** one stable shadow map plus baked shade far away, not cascades. Cascades draw the scene 2 to 3 more times, which Iris Xe cannot afford.
- **Picture pipeline:** a small custom one, not EffectComposer. Light shafts and occlusion share one low-resolution pass.
- **Tree species:** no free scans of neem, peepal or gulmohar were found. Similar scans are reshaped and recoloured. Banyan is not included.
- **Windows:** the recess is traced in the shader, not modelled. It looks the same and costs far less.

## Not done
- Potholes, tyre-mark decals, moving cloud shadows, screen-space reflections, motion blur, temporal accumulation, KTX2 texture compression, loading the map in chunks, raised flyovers, building interiors.
- Real ground heights: the map source has none.

## Not measured
- Frame rate on Intel Iris Xe. Tests ran on a software renderer. Per frame, including shadows: Low about 700k triangles, Medium 830k, High 1.0M, Ultra 1.4M, 220 to 280 draw calls.

## Known issues
- One screenshot tour is not a full visual check of 302 campus buildings.
- `logos/logos.json` lists files you have not added yet. The browser console shows "not found" for each. This is harmless.
- Sizes of photo-based buildings are read by eye.

## New and changed files
`src/rendering/` library, sky, post. `src/environment/` field, terrain, buildings, vegetation, particles, life. `src/optimization/quality.js`. Changed: world, main, bike, landmarks, signs, textures, geo, `tools/bake.py` data. New tools: `tools/prep_assets.py`, `tools/bake_trees.py`.
