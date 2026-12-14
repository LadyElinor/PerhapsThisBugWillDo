# Abyss 03 · What can the camera actually see?

**Decision:** use a centered virtual eye 800 mm above the nominal ground for perception experiments on the [Abyss 02 compact wheel concept](../abyss_02/README.md). Keep direct force sensing. No mast or wheel redesign is released. The 40 unresolved mechanical overlaps, other packaging risks and the restrained test requirement remain.

## Camera and stance search

[screen.py](screen.py) changes radial reach in the compact stiffness gene, rebuilds the 90 mm sensor-offset side-mount layout with modeled rails and tests segments against the actual CAD solids using OpenCascade. Coordinates in mm: x forward, y left, z up. Grid: reach 150/175/200 × eye x −150/−75/0/75/150 × eye z 500:100:1000, centered laterally. The 18 targets are points 100, 200 and 300 mm straight ahead of each of six nominal contacts, at the respective contact height. No terrain or lens occlusion in this screen.

Rank on level ground by maximizing worst distance count, then total count, then minimizing height, absolute offset and reach; remaining ties use enumeration order. Recheck finalists on alternating and inverse ±20 mm profiles without retuning. These profiles are held out of camera selection, not new validation data for the mechanical study.

| Reach / centered eye (mm) | Clear at 100 / 200 / 300 mm | Alternating | Inverse |
|---|---|---|---|
|150 / 500|2 / 2 / 2|—|—|
|150 / 800|6 / 5 / 6|6 / 5 / 6|6 / 5 / 6|
|175 / 700|6 / 5 / 6|6 / 5 / 6|6 / 5 / 6|

[All 90 trials](screen.json). The wider alternative saves eye height but changes limb geometry; it needs a new mechanical review. No mass, vibration, camera support, thermal or wiring analysis here. The selected eye height is relative to ground, not mast length.

## Reproduce

From this directory with Node 24 (no npm packages):

```sh
node verify.mjs > replay.json
diff -u results.json replay.json
python -m http.server 8000 --directory lab
```

Open [the local sensor lab](http://localhost:8000/vision.html) or start from [the local terrain drive](http://localhost:8000/index.html) and use **Sensor lab** at the desired pose. The drive is the separate COTS walker. Only location and heading transfer. The bundled static lab mirrors the site's Apollo directory; links back to the main notebook assume the hosted parent. To rebuild the CAD data install the repository CAD dependencies and run `python screen.py` before replaying. The browser consumes the compact triangulation (1 mm mesher tolerance parameter, 0.45 rad angular setting; vertices stored in mm rounded to 0.01). Visibility near boundaries can differ from the CAD test.

## Spherical experiment

Synthetic 64 m square patches inspired by [Apollo 17 geology](https://www.apollojournals.org/alsj/a17/a17profpaper.htm), not surveyed terrain. The frozen level rover uses center terrain height; wheels can float or intersect slopes. Triangles reproduce the drive heightfield, props, ridges and nearby gravel (5 m). Shading is illustrative. No learned model, photometric calibration or inference. This is a geometry baseline inspired by [360°-JEPA](https://deepcybo-physai.github.io/360-JEPA/).

**Export pair** provides row-major RGB8, first-hit radial depth in meters (zero for no hit), viewing-side unit normals in east/north/up, class IDs, both camera poses and A→B continuous normalized UV and visibility. A 512 × 256 pixel center (u,v) maps to azimuth 2π(u−½) and elevation π(½−v). Yaw is clockwise from north, pitch positive upward. Transform the A hit into B, wrap longitude, then trace that exact ray from B. A surface more than 0.1 mm nearer means occluded. No return in tolerance means unresolved. This is ideal correspondence, not a match recovered from noisy sampled B. Angular errors measure ignoring translation for mutually visible points, including rover surfaces, weighted per source pixel.

[Recorded results](results.json): each area's origin facing north, 800 mm eye, B rotated 30° and moved 240 mm right, level; six future wheel patches 300 mm ahead.

| Area | Occluded A pixels | Error <2 m / >5 m | Firm MAE (N) | Soft L1 MAE (N) |
|---|---:|---:|---:|---:|
|Landing|5790|16.70° / 0.61°|0.18|33.74|
|Shorty|5958|16.45° / 0.56°|0.41|32.58|
|Camelot|5963|16.82° / 0.73°|0.75|33.80|
|North Massif|5817|16.91° / 0.68°|0.84|33.85|

[Tests](verify.mjs) check a quarter-turn against actual pixel ranges and classes, seam and pitch round trips, foreground interception, depth reconstruction, reprojection, blind-camera abstention and force/moment closure.

## Identical images, different loads

The predictor averages the three closest labeled soil samples within 35 mm of each target from A, using first-hit range up to 2 m. It abstains if any patch has fewer than three returns. An independent scene obstacle buffer suppresses soil-only comparisons. Small gravel can hide soil but does not carry load here. Center visibility and patch visibility are different tests.

The comparator uses exact heightfield values under the translated contacts. Both solve vertical equilibrium with a centered 60 kg Earth test mass, g = 9.80665 m/s². For contact i at (x,y), F = k max(0, z + heave + a x + b y); solve heave and two tilt terms for total weight and zero horizontal-axis moments, updating the set of active supports. Reject singular or unconverged solutions. The predictor assumes all k = 4000 N/m. The invisible soft patch changes one simulated k to 1000 N/m. These are illustrative constants. Low firm error measures sampling agreement under shared assumptions. It does not establish load accuracy, traction, sinkage, available stroke or safe motion.

Next experiment: fix the camera over a restrained wheel, repeat identical visible profiles with independently characterized support compliance, and log force, displacement and camera timestamps. Evaluate prediction and abstention on held-out patches before any closed-loop use.
