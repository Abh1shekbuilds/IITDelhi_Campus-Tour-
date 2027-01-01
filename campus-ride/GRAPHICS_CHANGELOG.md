# Graphics overhaul, 1 January 2027
The campus layout, the 12 landmarks, riding and collisions are unchanged. Before and after pictures come from the same 32 cameras (`tools/shots.mjs`).

## Changed
| Area | Before | Now | File |
|---|---|---|---|
| Light | Shade almost black | More sky light and ground light, softer contrast, less colour | `rendering/sky.js`, `post.js`, `main.js` |
| Sky | Navy blue, one cloud type with hard edges | Delhi haze, finer cloud edges, a thin high layer | `rendering/sky.js` |
| Evening | Dim | Lower, warmer and brighter sun | `rendering/sky.js` |
| Weather | Dry or rain | Clear, cloudy, light rain, heavy rain, all changing slowly. Roads still dry slowly after rain | `main.js`, `particles.js` |
| Trees | Leaf cards lit as one sheet | Each leaf has its own light, gaps between leaves, more sunlight through them. Off on Low | `vegetation.js` |
| Grass and lawns | Neon green | Drier, mixed colours, more bare patches. Grass bends away from the bike | `vegetation.js`, `terrain.js` |
| Windows | Flat by day, white at night | Rooms with walls, floor, furniture and a ceiling light that move with the view | `buildings.js` |
| Kerbs | Clean paint | Chipped paint, dust at the foot | `world.js` |
| People | No faces, one-colour clothes | Eyes, brows, mouth, collars, hems, phones, stripes, checks and folds | `blender_parts.py`, `life.js` |
| Cars | No door lines | Door seams | `blender_parts.py` |
| Dust in sunlight | Looked like white dots | Dimmer | `particles.js` |
| Photo mode | Look, zoom, save | Also light, tilt, background blur with focus, time, weather, and a large picture (up to 3840 pixels wide) | `post.js`, `main.js`, `index.html` |

## New tools
| Tool | Job |
|---|---|
| `tools/shots.mjs`, `shots.json` | The same 32 pictures of any version |
| `tools/play.mjs` | Plays the game and checks it: riding, walls, routes, landmarks, saving, map, cameras, weather, photo mode, levels |
| `tools/speed.mjs` | Old and new version run in turn |
| `tools/offline.py` | The whole game in one HTML file |

They need Chrome and Node 22 or newer, and nothing else.

## Already in the game, kept
Physical materials, 3 shadow maps, ambient occlusion, light shafts, wet-road reflections, temporal smoothing, parallax bricks and pavers, tree detail levels, GPU grass and particles, raymarched clouds, traffic, automatic resolution.

## Asked for, not done
| Item | Why |
|---|---|
| Scanned or bone-animated people, scanned vehicles | No suitable file is in the project, and nothing was downloaded. People are still simple models with moving limbs |
| Landmarks copied from photos | Needs real photos. The supplied pictures are screenshots of the game |
| Real ground heights | The map source has none |
| Real global illumination | Too slow for laptops. Light from the sky and the ground is estimated |
| KTX2 textures, loading the map in pieces | The whole download is about 10 MB and memory stays flat, so there is little to win |
| Motion blur, film camera mode | Optional in the request. Left out to keep long rides comfortable |

## Fixed in the check afterwards
- Clouds: no dots at the edges, no seams. Beside paths: no flat green slabs.
- Houses no longer stand in town roads. Vehicles stop for people, and people step aside for each other.
- Changing the level no longer freezes the page for 12 seconds. It loads for about 2 seconds the first time.
- New: indicators, two guards at the gate, oil stains and painted potholes, north mark on the small map, switches for reflections, light rays, glow and grass.
- Rain and lamp glow can be seen better.

## Known issues
- On High and Ultra the picture stutters while time or weather changes, as it did before the overhaul.
- All levels take about 5% more time per frame than before. See `PERFORMANCE_REPORT.md`.
- On Medium and High, far trees still look a little flat.
- The map check has one yellow note, as before: a road edge is tight at x 446, z 146.
- Traffic: in about 1% of checks two vehicles touch or one cuts a kerb, as before.
- `python -m http.server` can refuse files when two browsers load the game at the same moment. Reload the page.
- Most building heights and all road widths are estimates.
- Not tested: real phone, Safari, Firefox, Intel or AMD graphics, sound of light rain.
