# Graphics audit (1 Jan 2027)
Based on the code, 3,183 supplied screenshots (contact sheets from every category) and 32 new fixed views of the current game.
The supplied screenshots are older than the roads, people and vehicles work of the same day, so the new views decide.

## Problems and causes
| Problem | Cause | Plan | File |
|---|---|---|---|
| Shade is almost black, colours too strong | Weak ambient light, little light from the ground, extra contrast curve after ACES | More sky and ground light, gentler curve | `rendering/sky.js`, `rendering/post.js` |
| Evening is dim, not golden | Exposure and ambient light too low for a low sun | New evening values | `rendering/sky.js` |
| Clouds look like cut-outs, one kind only | Coarse edge noise, dense edges | Finer noise, softer edges, a thin high layer | `rendering/sky.js` |
| Sky too navy for Delhi | No haze mixed into the upper sky | Haze | `rendering/sky.js` |
| Trees look like olive sheets | Each leaf card is lit as one surface | Light and holes for each leaf, more light through leaves | `environment/vegetation.js` |
| Neon lawns | Saturated green tint | Drier, more varied colours, grass bends at the bike | `terrain.js`, `vegetation.js` |
| Kerbs too clean | Flat colours | Worn paint and dust | `world.js` |
| Windows flat by day, plain white at night | One colour behind the glass | Rooms with real depth behind the glass, window bars | `environment/buildings.js` |
| People have no faces, clothes are plain | Simple model | Faces, collars, sleeves, patterns | `tools/blender_parts.py`, `life.js` |
| Cars have no door lines | Simple model | Door seams, grille, wipers | `tools/blender_parts.py` |

## Already in the game (improved, not built again)
PBR, linear HDR light, one ACES step, sky reflections (PMREM), 3 shadow maps with soft edges, ambient occlusion, light shafts, screen-space reflections, temporal smoothing with upscaling, automatic resolution, parallax brick and pavers, 4 tree detail levels, GPU grass and particles, raymarched clouds, wet roads, rain stopped by roofs, traffic, 4 quality levels.

## Limits on speed
High takes about 8.4 ms per frame at 1080p on the RTX 3050. Leaf and window shaders and shadow maps cost most.

## Tests
`tools/shots.mjs` takes the same 32 pictures of any version in real Chrome. Speed: old and new run in turn on the same computer. Map: `tools/check.js`, `tools/traffic-check.js`. All levels, times and rain with an empty console.

## Result
All rows are done, except: no new car grille or wipers, and window bars stay as they were. Details: `GRAPHICS_CHANGELOG.md`.
