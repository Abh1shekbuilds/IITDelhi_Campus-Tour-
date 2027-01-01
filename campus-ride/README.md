# Campus Ride

A browser game: ride a motorcycle through a full-size 3D campus. The first campus is IIT Delhi.

## Run on your computer
You need Python 3 (https://www.python.org/downloads/) and Chrome or Edge.

**Windows:** open PowerShell in this folder and run:
```powershell
python -m http.server 8000 --bind 127.0.0.1
```
Open http://127.0.0.1:8000. Press Ctrl+C in PowerShell to stop.

**VS Code:** File > Open Folder, choose this folder, then Terminal > New Terminal. Run the same command and open the same address.

**Mac or Linux:** use `python3` in place of `python`.

Do not double-click `index.html`: browsers block the map file that way. For a file that opens with a double-click, run `python tools/offline.py`. It makes `campus-ride-offline.html` (12 MB).

## Controls
| Key | Job |
|---|---|
| W A S D or arrows | Ride and steer |
| Space, Shift | Brake, go faster |
| C, M, H, R | Camera, map, horn, back to the road |
| T, V | Time of day, weather (clear, cloudy, light rain, heavy rain) |
| F | Photo mode: light, tilt, blur, focus, large picture |
| G, O, P | Graphics level, settings, speed panel |

Graphics levels: Low for integrated graphics, Medium, High for an RTX 3050 class card, Ultra. The game picks one and lowers the resolution by itself when it runs slowly.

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

## Automatic tests
They open the game in real Chrome. You need Node 22 or newer and Chrome. Start the game on port 8000 first.
```powershell
node tools/play.mjs http://127.0.0.1:8000 --level High
```
```powershell
node tools/shots.mjs pictures http://127.0.0.1:8000
```
| Tool | Job |
|---|---|
| `tools/play.mjs` | Plays and checks riding, walls, routes, landmarks, saving, map, cameras, weather, photo mode and levels |
| `tools/validate.mjs` | One test at a time: `keys`, `places`, `ride`, `roads`, `life`, `tech`, `presets`, `weather`, `soak`. Example: `node tools/validate.mjs ride http://127.0.0.1:8000 --level Low` |
| `tools/matrix.mjs` | Speed of all levels at four window sizes |
| `tools/record.mjs` | Records a short ride as a video |
| `tools/shots.mjs` | Takes the same 32 pictures (`tools/shots.json`) |
| `tools/speed.mjs` | Compares the speed of two versions that run on two addresses |
| `tools/check.js`, `tools/traffic-check.js` | Look for blocked roads, floating parts and traffic mistakes |

More: `GRAPHICS_CHANGELOG.md`, `PERFORMANCE_REPORT.md`, `ASSET_CREDITS.md`, `PROJECT_PROGRESS.md`.

## Speed test
Add `?bench` to the address, or press P and then B while riding. It rides a fixed route for about 45 seconds and lists the results. **Save result** downloads them.

| File | Job |
|---|---|
| `src/textures.js`, `src/geo.js` | Lettering and signs, geometry helpers |
| `tools/prep_assets.py` | Makes the files in `assets/textures/` from the original downloads |
| `tools/bake_trees.py`, `tools/bake_plants.py` | Make the trees and the ground plants from Poly Haven scans, with Blender |
| `tools/bake_people.py` | Makes the people in `assets/people/` with Blender and the MPFB add-on |
| `tools/repair_branches.py` | Already used. It made the joined branches that `bake_trees.py` now keeps |
| `tools/bake_maps.py` | Makes the gravel material and the brick and paver height maps |

## Credits
- Map data © OpenStreetMap contributors, Open Database License (https://www.openstreetmap.org/copyright). Keep this credit visible.
- The IIT Delhi extract and the landmark photo notes came from https://github.com/omarekaansh-a11y/iitd-sim (MIT License, © 2026 Stanford Simulator contributors). The game code here is new.
- Materials and trees: Poly Haven and ambientCG, public domain (CC0), taken from the mirror at https://github.com/zuujis-cc0.
- Vehicles, changed for this game, CC BY 4.0: cars by Comrade1280, auto-rickshaw by bhagathartworks, bus by own.guest (Sketchfab). Links in `ASSET_CREDITS.md`. Keep these names visible.
- three.js (MIT License, in `vendor/`). Noto Sans Devanagari font (SIL Open Font License, in `fonts/`).
- Fan project. Not an official IIT Delhi product.
