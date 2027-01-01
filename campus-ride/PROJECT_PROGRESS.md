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

## Phase 2: building styles (1 Jan 2027)
| Style | Look | Used for |
|---|---|---|
| Hostel (not changed) | Brick, balconies | Hostels. New: Nalanda and one unnamed building that the map marks as a hostel |
| Lab | Pale green plaster, high window bands, air ducts above the roof | Central Workshop, Textile Technology, Material Science, Pavement Laboratory |
| Office | Tall glass, upright sun fins, dark roof edge | Vishwakarma Bhawan, ISTE, State Bank of India, post office |
| Canteen or shop | Yellow walls, striped awning, counter, bright windows at night | 21 cafes and shops |

- **How a style is chosen:** `tools/bake.py` reads the map tags (cafe, shop, office, bank, post office) and words such as "workshop". Textile Technology, Material Science and one photocopy shop are set by hand in `iitd_extra.json`.
- **Not facts:** the colours, fins, ducts and awnings are our design. They are not copied from photos of these buildings.
- **Checked:** every tree, wall and name board is in the same place as before. New styles must not change the number of `rand()` calls in `world.js` and `wallDetails`, or all trees move.
- **Files:** `buildings.js`, `world.js`, `bake.py`, `iitd_extra.json`.

## Phase 3: smooth picture (1 Jan 2027)
Temporal anti-aliasing with built-in upscaling replaces multisampling on Medium, High and Ultra (`post.js`). Each frame is shifted by part of a pixel and joined with the frames before it. The bike is tracked separately, so it stays sharp. Rain, splashes, dust and falling leaves are marked in the alpha channel and are not averaged.

Flicker while the camera moves slowly (average change of a pixel, lower is better), 1920 x 1080 window:

| Place | High before | High now | Medium before | Medium now |
|---|---|---|---|---|
| Main Building | 2.72 | 1.20 | 2.61 | 1.10 |
| Under trees at Nilgiri Hostel | 12.23 | 7.76 | 11.67 | 6.93 |
| Vishwakarma Bhawan | 7.81 | 2.20 | 6.90 | 1.81 |
| Workshop road | 6.04 | 2.23 | 5.53 | 1.81 |

Milliseconds for each frame, phases 2 and 3 together, old and new in turns. Another program used about half of the RTX 3050, so these are higher than in phase 1. Compare only old with new:

| Chip and level | Before | Now |
|---|---|---|
| RTX 3050, Ultra, 1920 x 1080 | 19.9 | 18.7 |
| RTX 3050, High, 1920 x 1080 | 16.7 | 15.3 |
| RTX 3050, Medium | 10.0 (1600 x 900) | 8.3 (drawn at 1440 x 810, shown at 1920 x 1080) |
| RTX 3050, Low, 1280 x 720 | 4.1 | 4.2 (no real change) |
| Intel UHD, Medium | 73 (1600 x 900) | 73 (shown at 1920 x 1080) |
| Intel UHD, Medium, lowest automatic resolution | 45 | 43 |

The Vishwakarma Bhawan row also includes its new office style, so only part of that gain is from smoothing.

- **Start time:** no clear change. Middle of 3 starts: 9.0 s before, 9.2 s now, with the other program running.
- **Tried and removed:** upscaling on Low. On the Intel chip it gave no speed (38.6 against 39.7 FPS) and a worse picture: the smoothing pass costs several ms, simple stretching costs nothing. Low is the same as before. A smaller colour format (11-11-10 bits) gave no gain. Automatic resolution shrinks the whole picture, because smoothing at full size was too slow on weak chips.
- **Limits:** the picture is slightly softer than before, most of all leaves, and Medium more than High. Fine tyre tread blurs while the wheels turn. People and other moving things can leave a faint trail.
- **Regression test:** 12 landmarks found and saved, 60 rides crossed no wall and end in exactly the same places as before, 4 levels with day, evening, night and rain in all cameras, map, phone layout in emulation. The console is empty.
- **Not tested:** a real phone, Intel Iris Xe, other browsers.
- **Test on the Intel chip:** start Chrome with `--use-adapter-luid=high,low`. The number is `AdapterLuid` in the registry under `HKLM\SOFTWARE\Microsoft\DirectX`.

## Main gate, and phases 4 to 7 (1 Jan 2027)
**Main gate.** The map has one 5 m road that ran straight into the centre pillar. `iitd_extra.json` now replaces it (`roads`: `skip` and `add`) with an entry lane and an exit lane, 6 m wide, and the pillar stands on an island between them. The gate model was rebuilt. Lane shapes and all gate sizes are estimates. Kerbs now meet at every bend on the campus.

**Trees moved once.** Each road, block and patch of trees now has its own random numbers (`local()` in `world.js`). A later road change moves only the trees next to it.

**Phase 4, guided tour.** `src/guide.js` finds the shortest way along 3,640 road pieces (about 20 ms to build, 3 ms for a new goal). 40 mapped road pieces that pass through a wall in the game are left out. Arrows on the road, route on both maps, search over 76 places, a card at each landmark. The Open Air Theatre stamp was behind its seats, where nobody could ride. It now lies in front of the stage.

**Phase 5, campus life.** Every person has their own skin, hair, clothes and bag colour (before, the shirt colour also darkened skin and trousers). Pairs, groups that talk, students on benches, flocks of birds, kites. Bird, cricket and engine sounds are made in code. Grass has softer edges and is lighter.

**Phase 6, accuracy.** `roofMap()` in `field.js` draws roof heights once from above (1 m per pixel). Rain stops at roofs, and roads and lawns below stay almost dry. Small parts such as canopies over doors are not in it. Matching the 12 landmarks to photos was not done: no photos were given.

**Phase 7, finish.** Settings (O), photo mode (F), two-finger zoom, scrolling on phones, space for the notch. Sound now stops when the tab is hidden.

Speed, ms per frame, before and after this work, alternating runs. The theatre is left out because its view changed:

| Level | Before | After |
|---|---|---|
| High, RTX 3050, 1080p | 8.3 | 8.7 |
| Medium, Intel UHD, 1080p | 66.0 | 68.2 |
| Low, Intel UHD, 720p | 31.0 | 33.2 |

Checked: an automatic rider followed the arrows from the gate to all 12 landmarks; 12 of 12 saved; 60 rides entered no building; all levels by morning, evening and night, dry and rain, with an empty console; phone layout in emulation, tall and wide. Not tested: a real phone, Safari and Firefox, and how the new sounds are heard.

## Roads, traffic and campus life (1 Jan 2027)
Ten steps, all on `my-feature`.

| Check | Before | Now |
|---|---|---|
| Campus road width (estimate) | 5 m | 7 m on 96% of the length |
| Road running through buildings | 651 m, 35 buildings | 0 |
| Footpaths inside buildings | 558 m | 0 |
| Posts on roads | 22 | 0 |
| Building pairs that overlap | 9 | 6, not examined one by one |
| Turns hidden by a wall | 24 of 164 | 31 of 191, each with a mirror |

- **Roads:** `bake.py` widens and shifts roads where walls leave room. Junctions have rounded corners and joined kerbs.
- **Parts:** `tools/blender_parts.py` makes AC units, doors, rails, tanks, vehicles, people, stalls and flower beds (`assets/parts.mesh`, 0.9 MB).
- **Traffic:** about 30 vehicles near the player. They keep left, queue, give way, stop for the player and honk. In a simulated minute at each landmark, about 1.3% of samples overlap another vehicle and 1.4% cut a kerb.
- **Turns:** plants removed from corners, tree crowns trimmed to 2.7 m, leaves in front of the rider fade, the camera looks into bends.
- **Life and ground:** tea stalls, groups, sitting students, theatre audience, dogs, worn paths, lights at doors and on vehicles.

Speed, ms per frame, RTX 3050, 1080p, 8 places, old and new open together and run in turn:

| Level | Before | Now |
|---|---|---|
| High | 8.4 | 8.1 |
| Medium | 4.3 | 5.0 |
| Low | 3.1 | 3.9 |

Single places differ: on High the Main Building is about 2 ms slower, others are faster.

Checked: empty console, all three levels, day, night, rain, one ride into a wall, map, 12 of 12 landmarks saved, phone size in emulation. Not tested: real phone, Safari, Firefox, Intel graphics, how the horn sounds, a full ride to all 12 landmarks.

**Mistake to avoid:** never put a `//` comment in the middle of a long line. It switches off the rest of the line without an error. This happened three times in this project.

## Graphics overhaul (1 Jan 2027)
This file is also the PROGRESS file that the request asked for. What changed: `GRAPHICS_CHANGELOG.md`. Speed: `PERFORMANCE_REPORT.md`. Problems found first: `GRAPHICS_AUDIT.md`.

| Check | Result |
|---|---|
| `tools/play.mjs` on Low, Medium, High, Ultra and the offline file | 18 of 18 checks each, console empty |
| Full-speed rides into walls | 13,155 tries from both sides, none went through |
| Routes from the start to the 12 landmarks | All reach the landmark |
| `check.js` | 1 yellow note, the same as before (x 446, z 146) |
| `traffic-check.js`, 20 s at each landmark | Touching 0.7% (was 0.8%), cutting a kerb 1.0% (was 1.8%) |
| 32 fixed pictures, old and new | Console empty |
| Speed, ms per frame | Low 3.9 to 3.8, Medium 4.9 to 5.3, High 7.8 to 8.2 |
| Phone size in emulation | Ride view and photo mode fit, upright and sideways |

Learned:
- Gaps cut into leaves make more leaves visible behind them. That cost 1.5 ms under trees on Low, so it is off there.
- Noise for a wall or kerb needs coordinates along the face. Noise from x and z plus height makes slanted streaks.
- `python -m http.server` refuses files when two browsers load at once. Start test browsers 11 seconds or more apart.
- The last 60 m of the map move the bike back. Wall tests must leave them out.

Not tested: real phone, Safari, Firefox, Intel or AMD graphics, sound, a full ride by hand to all 12 landmarks.

## New trees and ground (1 Jan 2027)
| What | Before | Now |
|---|---|---|
| Leaf sprays on a near tree | 230 large | 720 small, cut from real twigs, with a direction and light map for each leaf |
| Trunk | One flat bark for all | The scanned trunk with its own bark, 2,600 to 5,200 triangles |
| Far trees | 2 directions | 8 directions, lit like the near ones |
| Change of detail | Jumps | Both levels share the pixels for 6 to 10 m |
| Ground plants | 1 grass picture | 8 grasses, 5 wild plants, twigs and flat weeds |
| Size of `assets/trees` | 1.9 MB | 6.4 MB, plants 0.5 MB |

Speed, ms per frame at 1080p on the RTX 3050, old to new: Low 3.8 to 3.8, Medium 4.8 to 5.4, High 8.1 to 8.7.

Learned:
- **The old speed tool was unfair.** The page opened second ran up to 26% slower, even with the same version. `tools/speed.mjs` now measures in both orders. The same version against itself gives about 2%. Percentages written before this date can be wrong.
- The glTF files have no see-through map: the black between leaves is cut away.
- Dense fern-like leaves (rain tree) must be thinned to 42%, or each spray becomes a solid mat.
- Blender cannot simplify the jacaranda trunk before `validate()` removes its double faces.

## New people (1 Jan 2027)
Seven real bodies (4 men, 3 women) replace the block figures: walkers, groups, phone users, people on benches and in the theatre, gate guards. `tools/bake_people.py` makes them, `src/environment/people.js` draws them.
- 3 detail levels: 6,500, 1,800 and 420 triangles, changing at 9 and 30 m from the camera. Low uses simpler ones.
- 7 recorded movements. Steps follow the real distance walked, so feet do not slide. The graphics card bends the bodies.
- Each person gets their own clothes, hair and skin colours, and about half carry a bag.
- New files: 2.2 MB. The old figures left `parts.mesh` (915 to 776 KB).

Speed against the live version, trees, ground and people together, ms per frame: Low 2.6 to 2.7 (4%), High 8.4 to 9.1 (8%). Medium and Ultra were not measured again.

Learned:
- Read the body shape only after `bake_targets()`. Before that every body has the same size.
- Pack each picture piece separately (`merge_overlap=False`), or pieces of different clothes land on top of each other.
- Scalp under the hair, skin just under cloth and socks must be removed or moved in, or they show through on the simpler models.
- Move the bag away while the shade is baked, or people without a bag get dark strap marks.

Still the old models: dogs, and the player's own bike and rider.

## New vehicles (1 Jan 2027)
Six car models, an auto-rickshaw and a bus from Sketchfab (CC BY 4.0, makers named on the start screen), parked and moving. Scooter riders, cyclists and auto drivers are now the real bodies, and cyclists pedal. `tools/bake_vehicles.py` makes the vehicles, `src/environment/vehicles.js` draws them.
- 3 detail levels: 6,500 to 9,500, about 2,200 and 480 to 1,240 triangles, changing at 22 and 60 m. Low starts at the second.
- Left out of the ten cars: sports car, coupe, pickup, wagon. The bus is mirrored (doors on the left) and has no seats inside.
- New files: 2.9 MB. The old vehicles left `parts.mesh` (776 to 444 KB).

Speed against the live version, trees, ground, people and vehicles together, ms per frame:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| live | 2.6 | 4.6 | 7.9 | 10.0 |
| new | 2.7 (4%) | 5.3 (15%) | 8.6 (9%) | 10.8 (8%) |

Tests: play High and Low, keys 26, life 11, presets 11, places 6, ride 4, roads 3, weather 7, 5-minute soak 6: all pass. tech: 20 of 21. "38 bloom" fails, but the glow is the same as in the live version (0.40 to 0.48 against 0.40 to 0.45): moving leaves change the picture almost as much, so that test is too weak.

Learned:
- The first version cost about 30% on Low and Medium (measured while the laptop ran slower). Empty groups, things behind the camera and needless shadow copies were the waste, on the processor and not the graphics card.
- Lamp glow must use the lamp places of each model (`lamps` in `vehicles.json`).

Known: the cars are general models, not Indian makes. Driver seats in cars and buses look empty, behind dark glass.

## Roundabouts seen from far (1 Jan 2027)
SAC Circle, S.S. Bhattnagar Circle and Himadri Circle (names and places from OpenStreetMap, listed under `circles` in `iitd_extra.json`) were flat and hidden among filler trees. `src/environment/circles.js` gives each a low yellow and black rim, arrow boards with the name towards every road, flower beds and a lamp with three heads. A roundabout warning sign stands 24 to 48 m before it. Filler trees on the islands are gone. The look is an estimate, not copied from photos.
- The rim is solid: the bike can no longer ride over these islands.
- Groups of people and vehicles are drawn empty for the first frames, so their models load at the start and not during a ride.
- Speed of everything since the last version, High: 8.4 to 9.2 ms per frame (10% slower).
- Checks: all pass but two. The High play test wants at most 2 extra shapes on a second tour and gets 3; over six tours the count stops growing after the second, so it is late loading and not a leak. The glow check (38) stays borderline, as in the version before.

## 31 graphics features (1 Jan 2027)
The user asked for 31 features by name. Checked in the code first: most were there already.
- **There before:** hard surface models (bike, vehicles), clear coat, god rays, volumetric light shafts and scattering, small building parts ("greebling"), displacement (parallax bricks and pavers), GPU instancing, sky reflections, HDR sky as light source, HDR bloom, procedural noise, normal maps, roughness maps, ambient occlusion, soft shadows, colour grade, vertex displacement (wind), particles, PBR textures, scanned trees and grass, light through leaves.
- **New:** `water.js` (flow map, foam, refraction to a tiled or muddy bottom, planar reflections with a second camera), `pots.js` (242 clay pots, 20 Voronoi pieces each), `neon.js` (signs over the tea stalls that also light people and grass), motion blur for the camera and for the bike and the 8 nearest vehicles (`post.js`), a second wider glow, brushed metal on brake discs and engine, light under the skin of people.
- **By level:** motion blur and mirror picture on High and Ultra, mirror picture on wet roads on Ultra only. Low and Medium water reflects the sky only.
- **Limits:** the sky is calculated and not a photographed HDRI, because a photo cannot change with the time of day. Walking people get no motion blur of their own. Pool, ponds: places from the map, look is an estimate. Pots and neon are decoration, not campus facts.
- **Tried and removed:** brushed metal on the chrome silencer: it lost its reflections and turned flat white.
- **Speed against the live version, standing:** Low 4.6 to 4.8, Medium 6.6 to 6.8, High 9.0 to 9.5, Ultra 11.4 to 12.3 ms. Ultra in rain 10.9 to 14.9 (wet road mirror). On top on High: motion blur 0.25 ms while riding, mirror 0.6 ms beside the pool.
- **Checks:** new suite `effects` (9 of 9). An early version of its motion blur check passed with blur switched off: it now compares edges with blur on and off. Motion blur is on by default, even where Windows animations are off; the switch is in Settings.

## Road sides (1 Jan 2027)
The user reported that the sides of the roads do not look real. Cause: kerbs were separate blocks with gaps at every corner, white edge lines ran straight across junctions, and road ends had no kerb.
- `kerbs.js` now finds the real edge of all roads, joins it into unbroken lines (37.6 km inside the campus) and lays everything along them: bevelled kerb stones, sand in the gutter, the white line. Kerbs bend with the corner, go round road ends and dip where a footpath crosses.
- **Check:** `checkSides(W)`, part of the `roads` suite: at most 3 breaks (now 2, both under 2.5 m) and no kerb or line across a road.
- **Speed against the version before it:** High 9.5 to 9.7 ms, Low the same. Medium and Ultra not measured.
- **Estimate:** stone length, colours and where kerbs are lowered are typical for such roads, not measured on the campus.

## Full check against the request (1 Jan 2027)
282 requirements: 199 done (70.6%), 37 partly, 43 missing, 3 could not be checked. 17 bugs found and fixed.

| Check (`tools/validate.mjs`) | Result |
|---|---|
| keys, places, ride, roads, life, tech, presets, weather, soak | 95 of 95 |
| 24 real rides to the landmarks | All arrive, 6 light bumps with vehicles |
| 5 minutes of stress, 517 rounds | Memory, textures and shaders flat, console empty |
| Speed, ms per frame, old to new | Low 2.6 to 2.7, Medium 4.5 to 4.8, High 7.6 to 8.0 |
| FPS at 1080p | Low 347, Medium 190, High 101, Ultra 76. Ultra at 1440p: 54 |

Learned:
- Never draw into a cloud picture that is still on screen: it makes seams. Three pictures take turns.
- The old road checker looks only inside the campus. Use the `places` test and check walls against all roads after a bake.
- A laptop on battery makes speed numbers useless. Check the charger first.
- Stutter while time or weather changes is old (slowest 1%: 6 to 7 FPS on High). Still open.
- The test driver must brake and keep left, or it rams slow cyclists.

Not tested: real phone, Safari, Firefox, Intel or AMD graphics, sound by ear.

## Still to do
Match landmarks to photos (needs the photos), choose a licence (the owner decides), test on a real phone.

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
- Tyre marks, motion blur, KTX2 texture compression, loading the map in chunks, raised flyovers, building interiors, people with a skeleton.
- Real ground heights: the map source has none.

## Not measured
- Frame rate on Intel Iris Xe. Tests ran on a software renderer. Per frame, including shadows: Low about 700k triangles, Medium 830k, High 1.0M, Ultra 1.4M, 220 to 280 draw calls.

## Known issues
- One screenshot tour is not a full visual check of 302 campus buildings.
- `logos/logos.json` lists files you have not added yet. The browser console shows "not found" for each. This is harmless.
- Sizes of photo-based buildings are read by eye.

## New and changed files
`src/rendering/` library, sky, post. `src/environment/` field, terrain, buildings, vegetation, particles, life. `src/optimization/quality.js`. Changed: world, main, bike, landmarks, signs, textures, geo, `tools/bake.py` data. New tools: `tools/prep_assets.py`, `tools/bake_trees.py`.
