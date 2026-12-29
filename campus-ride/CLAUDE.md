# Rules for this project
- Static site. No build step. three.js 0.180.0 loads from `vendor/` through the import map in `index.html`.
- `data/campus.json` is generated. Change `data/iitd_extra.json` or `tools/bake.py`, then bake again.
- Units: metres. +x east, +z south, y up. Roads and floors are at y = 0. Lawns rise up to 0.26 m: always read `W.heightAt(x, z)`.
- `src/world.js` must stay free of facts about one college. Put those in the extra file.
- Ground layers use `layer()`: drawn in order, each one always wins. This prevents flicker.
- Rebake: `python3 tools/bake.py data/iitd_osm_raw.json --title "IIT Delhi" --campus "Indian Institute of Technology Delhi" --extra data/iitd_extra.json --center 28.545,77.18975`
- Test in the browser console: `game.jump(game.stops[0])`, `game.setTime(2)`, `game.renderer.info.render`.
- Change materials with `patch()` from `src/rendering/library.js`. It keeps earlier patches.
- Read `PROJECT_PROGRESS.md` before graphics work.
