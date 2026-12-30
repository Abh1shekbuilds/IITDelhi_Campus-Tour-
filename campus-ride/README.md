# Campus Ride

A browser game: ride a motorcycle through a full-size 3D campus. The first campus is IIT Delhi.

## Run on your computer
```sh
python3 -m http.server 8000
```
Open http://localhost:8000. Do not double-click `index.html`: browsers block the map file that way.

## Deploy
The game is a static site. It needs no build step and no server.
- **Vercel:** run `npx vercel --prod` in this folder. Accept the defaults.
- **GitHub Pages or Netlify:** upload this folder as it is.

## Change the campus (for example IIT Hyderabad)
1. Open https://www.openstreetmap.org/export#map=15/17.5930/78.1240 and export the area as `map.osm`.
2. Run:
   ```sh
   python3 tools/bake.py map.osm --title "IIT Hyderabad" --campus "Indian Institute of Technology Hyderabad"
   ```
   If the campus name is different in the map, the tool lists the names it found.
3. Reload the page. In `index.html`, also change the `<title>`, the search description and the disclaimer text.
4. Optional: copy `data/iitd_extra.json`, then add building heights, landmarks and a gate. Pass it with `--extra`.

## Add logos (private copy)
The project contains no official logos, because they belong to their owners.
1. Save your logo images in the `logos` folder. Use the file names in `logos/logos.json`.
2. In `logos/logos.json`, change `"_enabled": false` to `true`.
3. Start the game again. The Main Building logo covers the round plaque. Other logos appear above the name boards.

`.vercelignore` and `.gitignore` keep this folder out of public copies. Get each owner's permission before you change that.

## Files
| File | Job |
|---|---|
| `tools/bake.py` | Map file in, `data/campus.json` out |
| `data/iitd_extra.json` | Hand-made facts: floors, styles, tour stops, gate |
| `src/world.js` | Roads, buildings, trees, lamps, ground |
| `src/landmarks.js` | Hand-built models |
| `src/signs.js` | Name boards and logo slots |
| `src/bike-model.js` | Bike and rider model |
| `src/bike.js` | Bike physics and sound |
| `src/main.js` | Camera, light, controls, panels |
| `src/rendering/` | Materials, sky, sun shadows, light shafts and final picture |
| `src/environment/` | Ground, walls, trees, grass, particles, street life |
| `src/optimization/` | Quality levels, automatic speed control and the speed test |

## Speed test
Add `?bench` to the address, or press P and then B while riding. It rides a fixed route for about 45 seconds and lists the results. **Save result** downloads them.

| File | Job |
|---|---|
| `src/textures.js`, `src/geo.js` | Lettering and signs, geometry helpers |
| `tools/prep_assets.py`, `tools/bake_trees.py` | Make the files in `assets/` from the original downloads |
| `tools/repair_branches.py` | Rebuilds broken branches. Run it once after `bake_trees.py` |
| `tools/bake_maps.py` | Makes the gravel material and the brick and paver height maps |

## Credits
- Map data © OpenStreetMap contributors, Open Database License (https://www.openstreetmap.org/copyright). Keep this credit visible.
- The IIT Delhi extract and the landmark photo notes came from https://github.com/omarekaansh-a11y/iitd-sim (MIT License, © 2026 Stanford Simulator contributors). The game code here is new.
- Materials and trees: Poly Haven and ambientCG, public domain (CC0), taken from the mirror at https://github.com/zuujis-cc0.
- three.js (MIT License, in `vendor/`). Noto Sans Devanagari font (SIL Open Font License, in `fonts/`).
- Fan project. Not an official IIT Delhi product.
