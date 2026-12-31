# Version 3, part 1: defects, shadows, surface depth (29 Dec 2026)
This is the first part of the version 3 graphics work. The rest is listed under "Still to do in version 3".

## Defects fixed
| Defect | Cause and fix |
|---|---|
| Neem, rain, peepal and gulmohar trees had no trunks | The line that stored each trunk sat behind a `//` comment. It now runs. Checked for all five tree forms at both nearby detail levels |
| Game did not load on some computers ("Could not load") | On the test laptop, requests for `trees.bin` were answered with an empty reply before they reached the server. The file is now `trees.mesh` |
| Ground, road and concrete relief was lit the wrong way round on one axis | The normal maps are green-up; the shaders treated them as green-down |
| Leaf shadows stood still while the leaves moved | Shadow materials now use the same wind as the trees |
| Leaves glowed as if backlit even in full shade | The glow now follows the sun shadow |
| 404 messages for logos and the page icon | Logos load only when `_enabled` is `true` in `logos/logos.json`. The page has a built-in icon |
| `.gitignore` and `.vercelignore` were described but missing | Added |

## Techniques
| Technique | Before | Now | Files | Speed | Tested | Limits |
|---|---|---|---|---|---|---|
| Cascaded shadow maps | One map, 85 m each way on High | Up to 3 maps (16, 48 and 130 m) with blended borders and whole-pixel steps. Wide maps redraw every 2nd or 4th frame. Low keeps one map | `rendering/shadows.js`, `main.js`, `optimization/quality.js` | Part of the total below | All four levels, day, evening, night, rain | Same softness at every distance (no PCSS). Trees beyond the middle detail distance cast no live shadow |
| Parallax occlusion mapping | None | Pavers (3 cm) and bricks (1.6 cm) are ray-marched near the camera, with sun shadow inside the joints. 8, 14 or 24 steps; off on Low | `rendering/library.js`, `environment/terrain.js`, `environment/buildings.js` | Part of the total below | Close-up views on Low, Medium and High | Outlines stay straight. Asphalt and bark have no depth yet |
| Height-aware blending | Noise and slope only | Stones on road shoulders and bare soil appear by height, so soil fills the gaps between them | `environment/terrain.js` | Part of the total below | Close-up views | One stone type |
| Procedural material | None | Gravel set built from 2,600 random stones. Height maps for brick and pavers recovered from their normal maps | `tools/bake_maps.py` | Adds 0.7 MB to the download | Brick height checked against the mortar in the photo | |
| Shader loading | One after the other | Compiled side by side before the first picture | `main.js` | Load 10 s, was 11 to 15 s | 2 runs each | Shadow shaders still compile at the first frame |

## Speed: old and new version, same rides, one after the other
RTX 3050 Laptop, 1920 x 1080, riding at 4 places. Another program used up to 19% of the graphics card, so treat these as close estimates.

| Level | Old | New |
|---|---|---|
| High, no frame limit | 150 FPS | 105 FPS |
| Medium, no frame limit | 165 FPS | 150 FPS |
| Low, no frame limit | 296 FPS | 275 FPS |
| High, normal display timing | 113 FPS, slowest 5% of frames 12.1 ms | 82 FPS, slowest 5% of frames 15.0 ms |

Not measured: Intel Iris Xe, phones, Ultra. The runs that were meant for the Intel chip used the RTX 3050.

## Regression test
All 12 landmarks register and are saved. 60 random rides crossed no wall. Every tree checked has its collision point on its trunk. Camera, time, rain, map and all four levels work with an empty console.

## Bike lean
The bike tipped to 41 degrees in every turn above about 15 km/h, and its front wheel sank up to 12 cm into the road. It now leans up to 25 degrees, eases in over about half a second, and rolls on the edge of its tyres (within about 1.5 cm of the road). Steering is unchanged: 24 rides with the same key presses end in exactly the same place as before. Files: `bike.js`, `main.js`.

## Wheels stay on the road
Hard braking, and riding fast onto grass, tilted the whole bike and pushed the front wheel up to 6.5 cm into the road. The suspension now moves instead. In seven tests (steady, hard brake, brake in a turn, boost, fast onto grass) both wheels stay within 0.6 cm of the ground. File: `main.js`.

## Tree branches rebuilt
The tree file itself was damaged: `bake_trees.py` had broken the upper branches into 200 to 460 loose slivers for each tree. The missing trunks had hidden this. `tools/repair_branches.py` keeps the sound part of each trunk and regrows joined, tapering branches from it to the leaf clusters, using the slivers as a guide.

| Tree | Loose pieces before | Now | Triangles near (before) | Triangles middle (before) |
|---|---|---|---|---|
| Neem | 218 | Trunk and 46 joined branches | 1,962 (2,788) | 366 (461) |
| Rain tree, gulmohar | 215 | Trunk and 74 joined branches | 2,349 (1,974) | 430 (195) |
| Peepal | 466 | Trunk and 78 joined branches | 3,092 (2,680) | 523 (388) |

Limits: the thinnest twigs are left out of the middle-distance trees. Branches above the sound part of the trunk are a reconstruction, not the original scan.

## Rider and bike rebuilt
New file `bike-model.js`; `bike.js` keeps only riding and sound. Riding and cameras are unchanged: 24 rides with the same key presses end in exactly the same place.
- **Rider:** full-face helmet with visor and vents, jacket, gloves with fingers, jeans, boots, and a backpack with pockets, straps and a bottle. The arms bend so the hands stay on the grips when the handlebar turns.
- **Bike:** spoked wheels with tread and drilled brake discs, springs, finned engine, shaped tank and seat, thin mudguards, cables, levers, reflector headlight, and a speedometer needle that shows the real speed.
- **Speed (RTX 3050, 1080p, no frame limit, one run each):** High 99 FPS (was 105), Medium 144 (158), Low 256 (276).
- **Limits:** the rider is hidden in the Rider camera, as before. The mirrors do not show the road behind. The legs do not move.

## Sky, light and rain
| Technique | Now | Files | Limits |
|---|---|---|---|
| Physical sky | Sunlight scattered by air and haze (Rayleigh and Mie), sun, moon and stars. Replaces four sky photos | `rendering/sky.js` | The sun's path is chosen to light the buildings well. It is not Delhi's real path |
| Clouds | Raymarched, drifting, with moving shadows on the ground from the same cloud map | `rendering/sky.js`, `shadows.js` | One cloud type |
| Time and weather | T and V now change gradually. Fog, sunlight, reflections and exposure follow one clock | `main.js`, `sky.js` | |
| Light in the air | Sun rays use the sharp shadow map near the bike. Glow around lamps and in the headlight beam | `rendering/post.js` | No light from lamps through leaves |
| Wet roads | Roads darken in seconds, puddles fill in about 30 seconds and dry last. Ripples and tyre spray | `terrain.js`, `particles.js`, `library.js` | Puddles on roads only. Rain also falls under roofs |
| Screen-space reflections | Puddles and wet asphalt mirror the scene; the sky map fills the gaps. Off on Low | `rendering/post.js` | Things outside the picture are not mirrored |

## Release checks (30 Dec 2026)
Built-in speed test, normal display timing (120 Hz):

| Chip and level | Average | Slowest place while riding |
|---|---|---|
| RTX 3050, Ultra, 1920 x 1080 | 74 FPS | 56 FPS |
| RTX 3050, High, 1920 x 1080 | 96 FPS | 81 FPS |
| RTX 3050, Medium, 1600 x 900 | 117 FPS | near the screen limit |
| RTX 3050, Low, 1280 x 720 | 120 FPS | screen limit |
| Intel UHD, Low, automatic resolution (878 x 494) | 36 FPS (original: 37) | one place tested |

- Surface noise now comes from a texture, and ground hidden by roads is skipped. This paid for the new effects.
- Fixed: a 295 ms freeze when night or rain first appeared.
- All 12 landmarks checked by eye. Landmark saving, wall collisions and steering are unchanged.
- Phone layout and touch buttons checked in emulation, upright and sideways.
- Not done: a real phone, Intel Iris Xe, other browsers.

## Phase 1: speed (31 Dec 2026)
RTX 3050 Laptop, no frame limit, old and new version open side by side in alternating runs. Milliseconds for each frame, average of 4 places:

| Level | Before | Now |
|---|---|---|
| Ultra settings, 1920 x 1080 | 12.6 | 10.7 |
| High, 1920 x 1080 | 10.0 | 8.4 |
| Medium, 1600 x 900 | 5.8 | 4.8 |
| Low, 1280 x 720 | 2.7 | 2.8 (no real change: the processor is the limit) |

| Other result | Before | Now |
|---|---|---|
| Start time, files on the same computer, 4 starts each | 6.2 s | 4.6 s |
| Longest frame while jumping to 30 places on High | 316 ms | 51 ms |

- **Hidden ground and sky:** drawn after everything else, top layer first, each pixel once (`terrain.js`, `sky.js`, `world.js`, `post.js`).
- **Loading:** typed buffers for building parts (`geo.js`), no lawn maths on hard ground (`field.js`), all downloads side by side (`index.html`, `library.js`), only nearby small parts are sent to the graphics card at the start (`main.js`).
- **Checked:** 16 views from identical clocks differ in at most 0.05% of pixels. All fixed 3D parts, tree places and the ground field are identical to before.
- **Tried and removed:** skipping off-screen trees (no gain, 0.5 ms more processor work) and keeping wide shadow maps longer (1 to 3%, but moving shadows would step).
- **Not measured:** Intel chips, phones, start time over the internet.

## Still to do in version 3
Temporal anti-aliasing, new grass and tree detail changes, reflection probes, new building types, camera and photo modes, walkers, sound, new settings menu.

---

# Version 2: graphics overhaul (29 Dec 2026)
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
- **Shadows:** version 2 used one stable shadow map. Version 3 adds cascades on Medium and above.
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
