# Status (29 Dec 2026)
Version 3 graphics work has started: part 1 is done. Details, limits and open work: `PROJECT_PROGRESS.md`.
## Done and tested
- Converter for `.osm` and Overpass `.json`. Both give the same result for IIT Delhi.
- 812 buildings, 779 roads and paths, 12 tour stops. All stops are reachable from the start.
- 150 random rides: no wall was crossed.
- Desktop and phone layouts, map, quick travel, saved progress.
- Name boards on all named campus buildings, cafes and shops, except two private homes.
- Logo slot: tested with a sample image.
- Main Building rebuilt from a photo of the east front (29 Dec 2026): front wing, lettering, stairs, rooftop rooms, planting.
## Partial
- 267 of 302 campus buildings have estimated heights. Heights of the newer blocks set in `iitd_extra.json` are estimates too.
- Eight places are hand-modelled. All other buildings use generated walls.
- Main Building: sizes are read from one photo. The west side and the north end of the roof are guesses.
## Not done
- Hills and flyovers (all roads are at ground level), interiors.
- Frame rate on a real laptop: not measured. Tests used a software renderer.
- IIT Hyderabad: needs `map.osm`.
## Decisions
- No official logos in the project. The IIT Delhi emblem and brand logos belong to their owners. A slot loads files that the owner of this project has permission to use.
- three.js without a framework: smallest download, simple deploy.
- One mesh per material per 260 m block, and simple trees at a distance: keeps draw calls between about 220 and 280.
