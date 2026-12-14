# Abyss 02 · Shorter wheel limbs, cross-braced rails

**Advance the compact geometry to a restrained limb and rail coupon study only.** The cheapest motion trace exceeded the shaft-arm envelope in depressions. The compact alternative cleared the sampled parked loads but needs longer than the target time on the hard trace. The packaging study still has 40 overlap pairs. No hardware, walking, power-loss recovery or lunar qualification.

![CAD-derived view of the compact study](compact.png)

[Pre-scoring specification](spec.json) · [All candidates and lineage of elites](run/search.json) · [Results](run/results.json) · [Case ledger, gzip CSV](run/ledger.csv.gz) · [STEP, gzip](run/compact.step.gz) · [Overlap inventory](run/package.json)

## Decision

The seeded search visited 118 distinct designs; 35 met the initial gates. Two were frozen before terrain challenge, one selected by estimated actuation work, one by rail stiffness with mass as tiebreak. Seven mutation rounds varied deck dimensions, hip station and height, limb arrangement, reach, three segment lengths, bracing and knee backup mass location. Limb layout here means three ways to arrange the same six serial limbs; the search did not evolve link connectivity, steering or control.

| Quantity | [Abyss 01](../abyss_01/README.md) corrected control | Low work | Compact |
|---|---:|---:|---:|
| Deck L × W, mm | 620 × 400 | 620 × 420 | 620 × 400 |
| End hip x magnitude / height, mm | 240 / 300 | 240 / 300 | 260 / 265 |
| End limb angle from lateral | 30° | 45° | 45° |
| Reach / fixed link / thigh / shank, mm | 190 / 120 / 180 / 220 | 170 / 100 / 200 / 220 | 150 / 100 / 160 / 200 |
| Backup at knee / pitch, g per limb | 200 / 50 | 150 / 100 | 50 / 200 |
| Rail | Solid | Zigzag | Cross |
| Estimated kg | 57.372 | 55.810 | 55.672 |
| Peak arm incl. allowance, withheld poses, mm | 416.46 | 406.78 | 366.50 |
| Level, feasible / 2,844 | 2,844 | 2,844 | 2,844 |
| Alternating ±20 mm, feasible / 2,844 | Not scored | 0, rejected on geometry | 2,844 |
| Other 19 new profiles, nominal only | Not scored | 216 / 684 | 684 / 684 |
| Initial trace, drive index J | 103.60 | 96.11 | 110.50 |

The earlier 56.715 kg budget allowed 1.2 kg for tubes and ends. Full spans at 25 × 25 × 2 mm and 2,700 kg/m³ require 1.550 kg stock alone. Use another 0.300 kg for ends, and 5.007 kg for the original frame. This raises that candidate above 57 kg allocated. Compact retains 4.328 kg to 60 kg gross, **1.328 kg above minimum reserve**. This is an estimate using placeholder mounts, locks, wheel modules and sensors, without mass credit for deck holes. Geometry and actual centers of mass must be measured.

## What was tested

Each full matrix covers four COM corners × nine gravity vectors × 79 support states. Per environment: intact, six single wheel losses, twelve single primary-lock faults, sixty combined losses of a wheel and a surviving primary. Support sets are fixed. The control matches all 2,592 previous 200 g knee-mass lock verdicts plus 252 intact-lock cases. No level failures are suppressed by a separate reserve failure. In the ledger, ID zero means no loss; axes 1 and 2 mean pitch and knee. Level means coplanar patches, including simulated tilts to 5°. Arm failures stop force allocation and are not LP failures.

The sizing case is 60 kg on Earth ×1.3. Retain COM z=310 mm with ±40/30 mm horizontal uncertainty even on shorter hips. All surviving normals 20–300 N, L1 friction 0.5, 40 mm support margin projected along gravity, 55 mm radius and 3 Nm axle brake. Pitch and knee locks already engaged at each pose: 43.2 Nm less conservative gravity allowance. Failed pitch has zero restraint, failed knee has 20 Nm secondary restraint, both with signed gravity. The solver rechecks force, moment and direct joint torques. Whole-body stiffness compatibility, changes in COM, wheel unloading transients, secondary independence and actual engagement at different angles remain unverified.

Initial score: level intact cases, 12 individual ±12 mm poses and 12 historical pitch adversaries. Challenge: individual ±25 mm, diagonals ±18 mm, and both alternating ±20 mm patterns. Only the first alternating pattern gets the full failure matrix in addition to level. Stationary patches of different heights share one normal. There is no continuous terrain, soil or wheel approach model. Cases are not independent measurements or failure probabilities.

## Rail and energy trade

The [sponge-inspired question](../abyss_01/README.md) was whether concentrating diagonals into alternating bays helps. Six bays, center clamp, 335.41 N at either end separately. The 620 mm cross and paired rails each budget 0.578 kg including 150 g for joints. The uniform cross gives **1.306 mm** displacement and 47.5 MPa nominal peak stress. The paired version gives **3.623 mm** and 165.8 MPa; reject at 2 mm and 120 MPa. This is a test of our two layouts only. The 2D rigid-node frame treats crossing diagonals as independent between end nodes and uses isolated pinned member Euler checks. No lateral buckling, weld, fatigue or full-chassis torsional proof. The STEP fuses crossing members; that differs from the analysis and needs a joint detail.

The drive index is (60 × 9.80665 × 0.04 × 1 m + assumed resisting torque × summed absolute angular travel) / 0.70. Each pose returns to neutral; no regeneration. At the central 15 Nm, compact costs 14.39 J more on the initial trace. The assumed 110 W auxiliaries alone add 2,200 J over 20 s. See results for 5/30 Nm sensitivity. On the longer withheld sequence, compact needs **at least 20.75 s** even at the joint speed limit without acceleration or dwell. Budget at least 2,282 J of auxiliary use at that lower time bound, not just the common 20 s comparator. Do not convert this index to battery range.

## Physical next step

The 86-solid neutral STEP reimported with relative volume error below 10⁻⁸. An inherited 28 mm sensor offset produced six wheel/sensor and six wheel/tube intersections. Placing the sensor 90 mm up the shank removed the first six. Moving the uncut shank stock to an outboard path 49 mm laterally from its axis at the axle removed the other six at neutral, both alternating poses and all wheels at +25 or −25 mm. Full rectangular rail envelopes leave 46 overlap pairs in each sampled pose. The actual fused rails leave 40 in the neutral STEP: 20 carrier/link, 12 motor/carrier, six bracket/link and two link/link. No overlap waiver. Missing connections also matter: the shifted tubes, force sensors, wheel bearings, bracket flanges, secondary releases and motor cabling still need load paths. No detailed lock solids. The 42 mm wheel width is provisional. Lateral offsets were not incorporated into the centerline statics; **do not infer that the offset CAD arrangement passed those checks**.

Resolve the offset axle clevis and instrumented shank first. Recalculate bearing and shaft loads with actual eccentricities and weigh the mechanism. Compare a cross rail coupon with the solid control, then test the restrained limb through the two height extremes, including power removal only after support engagement is verified. Keep the original [release criteria](../cots_v1/acceptance.md).

## Reproduction

From weevil-lunar with repository dependencies, use fresh output directories:

```sh
OPENBLAS_NUM_THREADS=1 python verification/cots/evolve_abyss.py --jobs 5 --output /tmp/new-abyss-search
python cad/scripts/build_abyss.py --source /tmp/new-abyss-search/results.json --output /tmp/new-abyss-cad
```

The second command requires CadQuery. Hashes refer to uncompressed CSV. The search and ledger reproduced byte-for-byte locally. Compare STEP by geometry rather than export timestamp. The image is a CAD illustration of envelopes, not a fabrication drawing.
