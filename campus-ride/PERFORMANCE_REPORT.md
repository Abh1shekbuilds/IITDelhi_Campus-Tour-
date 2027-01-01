# Speed
Measured on 1 January 2027 on one laptop: NVIDIA RTX 3050 6 GB, Direct3D 11, mains power, Chrome without a window, no frame limit. The graphics card did the drawing, not software.
Repeat: `node tools/matrix.mjs result.json`, `node tools/speed.mjs <old> <new>`.

## Targets
| Target | Result |
|---|---|
| Low: 30 FPS on Intel Iris Xe | ⚪ Not tested, no such laptop here |
| Medium: 45 FPS | 190 FPS at 1080p on this card; not tested on a weaker one |
| High: 60 FPS on RTX 3050 | 101 FPS at 1080p, slowest 1%: 13 |
| Ultra: 60 FPS | 54 FPS at 1440p, slowest 1%: 8 |

## All levels and sizes
Six parts of the ride test, 2 s each: full speed, tree-lined roads, night, rain, and time and weather changing.
| Level | Window | Drawn at | FPS | 1% low | Average ms | 95% under | 99% under | Worst ms | Draw calls | Triangles | Textures | Geometries | Heap MB | Card memory added MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Low | 1280×720 | 1280×720 | 343 | 91 | 2.9 | 5.1 | 7.9 | 33 | 308 | 1.04 M | 55 | 457 | 319 | 619 |
| Low | 1920×1080 | 1280×720 | 347 | 99 | 2.9 | 3.9 | 6.9 | 54 | 310 | 1.07 M | 55 | 457 | 332 | 602 |
| Low | 2560×1440 | 1280×720 | 329 | 112 | 3.0 | 3.8 | 5.5 | 18 | 309 | 1.08 M | 55 | 458 | 333 | 565 |
| Low | 2880×1800 | 1152×720 | 294 | 153 | 3.4 | 4.2 | 5.4 | 13 | 304 | 1.03 M | 55 | 458 | 342 | 598 |
| Medium | 1280×720 | 1280×720 | 239 | 141 | 4.2 | 5.1 | 6.3 | 10 | 323 | 1.35 M | 65 | 468 | 343 | 688 |
| Medium | 1920×1080 | 1920×1080 | 190 | 56 | 5.3 | 6.8 | 12.9 | 29 | 324 | 1.34 M | 65 | 469 | 365 | 807 |
| Medium | 2560×1440 | 1920×1080 | 192 | 59 | 5.2 | 6.7 | 14.6 | 23 | 324 | 1.35 M | 65 | 469 | 332 | 806 |
| Medium | 2880×1800 | 1728×1080 | 189 | 83 | 5.3 | 6.8 | 9.6 | 20 | 320 | 1.33 M | 65 | 470 | 317 | 776 |
| High | 1280×720 | 1280×720 | 159 | 41 | 6.3 | 7.9 | 17.5 | 99 | 335 | 1.68 M | 66 | 486 | 370 | 844 |
| High | 1920×1080 | 1920×1080 | 101 | 13 | 9.9 | 16.5 | 39.7 | 198 | 334 | 1.68 M | 66 | 487 | 333 | 946 |
| High | 2560×1440 | 1920×1080 | 102 | 16 | 9.8 | 16.8 | 42.0 | 114 | 335 | 1.68 M | 66 | 487 | 345 | 943 |
| High | 2880×1800 | 1728×1080 | 110 | 15 | 9.1 | 16.3 | 26.3 | 175 | 330 | 1.68 M | 66 | 487 | 333 | 921 |
| Ultra | 1280×720 | 1280×720 | 114 | 20 | 8.8 | 17.1 | 39.2 | 73 | 360 | 2.14 M | 66 | 508 | 315 | 964 |
| Ultra | 1920×1080 | 1920×1080 | 76 | 10 | 13.1 | 30.2 | 63.2 | 216 | 360 | 2.13 M | 66 | 508 | 309 | 1093 |
| Ultra | 2560×1440 | 2560×1440 | 54 | 8 | 18.4 | 43.5 | 95.5 | 210 | 359 | 2.12 M | 66 | 508 | 324 | 1257 |
| Ultra | 2880×1800 | 2304×1440 | 58 | 7 | 17.2 | 51.0 | 94.8 | 294 | 354 | 2.10 M | 66 | 508 | 347 | 1225 |

- The level sets the largest picture height: Low 720, Medium and High 1080, Ultra 1440. A bigger window is filled by stretching.
- Card memory is the whole card's use minus the use before the start (nvidia-smi), so other programs can move it a little.

## Old against new
Both versions open at once, taking turns. Milliseconds per frame at 1080p. Old = before the graphics overhaul.
| Level | Old | New | Change |
|---|---|---|---|
| Low | 2.6 | 2.7 | +5% |
| Medium | 4.5 | 4.8 | +5% |
| High | 7.6 | 8.0 | +5% |

## Loading and freezes
- 71 files, 8.91 MB. Last file after 2.1 s from a local server.
- First use of a level has to prepare new shaders. Whole wait and longest freeze in ms: Low 33 / 18, Medium 1821 / 240, High 1993 / 183, Ultra 304 / 304. Before this check, the first change from Low to Medium froze the page for 12,004 ms.

## Long run
517 rounds in 5 min: jumps to all landmarks, four cameras, all times, weathers and levels, photo mode and large pictures.
- Textures: 55 near the start, 55 at the end. Shader programs: 186 half way, 186 at the end. Memory: 318 MB early, 326 MB at the end.
- No lost graphics context, no graphics error.

## Stutter
The slowest 1% of frames on High is low (13 FPS at 1080p). Most of it comes from the scene where time and weather change. A separate run of three versions gave the same picture there: the version before the overhaul 6, the version before this check 6 to 8, this version 6 to 7 FPS. So it is old, not new, and still open. While riding in steady weather, the slowest 1% was 20 to 62 FPS.

## Not measured
Processor and card time apart, Intel and AMD graphics, real phones, Firefox, Safari.
