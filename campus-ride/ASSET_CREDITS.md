# Where everything comes from
The graphics overhaul of 1 January 2027 used no downloads. The trees and plants were made again on the same day from the original Poly Haven scans below.

| Files | Source | Licence |
|---|---|---|
| `data/campus.json`, `data/iitd_osm_raw.json` | © OpenStreetMap contributors. Keep this credit visible | Open Database License |
| IIT Delhi extract and landmark photo notes | https://github.com/omarekaansh-a11y/iitd-sim, © 2026 Stanford Simulator contributors | MIT |
| `assets/textures/`: asphalt, bark, brick, concrete, dirt, grass, pavers, plaster, soil, leaf and grass pictures | Poly Haven and ambientCG, from the mirror https://github.com/zuujis-cc0 | CC0 |
| `assets/textures/gravel_*`, `brick_h`, `pavers_h` | Made in this project by `tools/bake_maps.py` | Project licence |
| `assets/trees/` | Poly Haven: [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree), [Island Tree 01](https://polyhaven.com/a/island_tree_01), made light by `tools/bake_trees.py` | CC0 |
| `assets/textures/plants.webp` | Poly Haven: grass_bermuda_01, grass_medium_01, grass_medium_02, weed_plant_02, shrub_02, shrub_03, shrub_04, dry_branches_medium_01, pictures taken by `tools/bake_plants.py` | CC0 |
| `assets/people/`: bodies, skin, hair, clothes | [MakeHuman](https://static.makehumancommunity.org/) system assets and the packs skins01, skins02, shirts01, pants01, put together with MPFB by `tools/bake_people.py`. Kurta, bag and phone made in this project | CC0 |
| `assets/people/`: movements | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library), Standard, by Quaternius | CC0 |
| `assets/vehicles/`: six cars | [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by [Comrade1280](https://sketchfab.com/comrade1280) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The maker must stay named |
| `assets/vehicles/`: auto-rickshaw | [Autorikshaw - Indian Tuk Tuk](https://sketchfab.com/3d-models/autorikshaw-indian-tuk-tuk-5775d012693741008acff9dad410e92d) by [bhagathartworks](https://sketchfab.com/bhagathartworks) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The maker must stay named |
| `assets/vehicles/`: bus | [Generic Town Bus](https://sketchfab.com/3d-models/generic-town-bus-14fe03d792914d51b6c6250b393c44fd) by [own.guest](https://sketchfab.com/own.guest) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The maker must stay named |
| `assets/parts.*`: dogs, scooters, bicycles, stalls, doors, AC units | Made in this project by `tools/blender_parts.py` | Project licence |
| Motorcycle and rider, landmarks, signs, sky, clouds, particles, sounds | Made by code in `src/` | Project licence |
| `vendor/` three.js 0.180.0 | https://threejs.org | MIT, text in `vendor/LICENSE-three.txt` |
| `fonts/` Noto Sans Devanagari | The Noto Project Authors | SIL Open Font License, text in `fonts/LICENSE-OFL.txt` |

- **Project licence:** not chosen yet. The owner of the repository decides.
- **Changes to the vehicles** (`tools/bake_vehicles.py`): resized, made lighter in three levels, wheels turn, shade added, cars can have any paint colour, seats left out of the bus and the bus mirrored so its doors are on the left.
- **Logos:** no official logos are included. See `logos/README.txt`.
- **Shop and building names** are used only to say what stands where on the map.
- Fan project. Not an official IIT Delhi product.
