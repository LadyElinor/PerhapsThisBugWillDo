# Abyss 01 · Can Lunar Weevil park without motor torque?

**Carry one mechanically restrained wheel limb into a bench comparison.** Keep the six-legged walker as the reference for deliberate foot placement. No field model, simulator geometry, or release gate changes. The interesting result is where the backup mass sits. A restraint can solve its own joint's problem and make a different joint fail.

![Comparison of parked equilibrium](parking.png)

[Initial plan](spec.json) · [Post-result questions](diagnostic.json) · [Runner](../../verification/cots/abyss.py) · [Summary](run/summary.json) · [Search history](run/evolution.json) · [Earlier wheel study](../mobility_01/README.md)

## What we took from the ocean

| Evidence | Engineering translation | Decision |
|---|---|---|
| [Davis & Chakrabarty, tripodfish landing](https://repository.lsu.edu/biosci_pubs/808/): in the recorded sequence the pelvic elements touched before the caudal support came down. | Separate travel and parking. Verify each contact while the original support system still carries the rover. | Keep the handoff idea. Reject the literal tripod: losing one point leaves no area. The observed fish was buoyant; no claim of mechanical locking. |
| [MBARI, Scotoplanes](https://www.mbari.org/gallery/deep-sea-wallpapers/sea-pig/): elongated tube feet help a sea pig move on mud. | Test many individually compliant contacts instead of a single skid. | Evolve number, spread and stiffness. Reject the best sampled passive array as a sole parking system. Mud is not lunar soil. |
| [NOAA deep brittle star observation](https://oceanexplorer.noaa.gov/multimedia/brittle-star/) and a [separate brittle-star robotics experiment](https://pubmed.ncbi.nlm.nih.gov/29308250/). | Let individual limbs report contact and health, then check the whole support set before transferring weight. | Simulated veto only. Local arm coordination in the robot paper is not an experiment on the individual NOAA observed. No implementable controller or recovery demonstrated. |
| [Glass sponge lattice experiments](https://aizenberglab.seas.harvard.edu/publications/mechanically-robust-lattices-inspired-deep-sea-glass-sponges) compared diagonal patterns at equal material. | Test a short braced carrier for the heavier proximal restraint, with the same mass, end attachments and manufacturing process as plain web and single-diagonal controls. | Future coupon: compare first buckling, permanent set, torsional compliance and fatigue. No assumed mass saving. |

## Parked wheel limb

The [original short stance](../mobility_01/followup.json) uses six straight 55 mm radius wheels at 190 mm radial reach, rigid yaw brackets and 3 Nm axle brakes. The contact-to-hip arm with allowance is 395.1 mm. Model **already engaged** bidirectional locks at the hip pitch and knee; no motor torque. Their 43.2 Nm limit is a study target inherited from the drive torque screen, not a part rating. An open lock contributes zero torque. The free coordinate must balance the signed gravitational torque of its mass proxies. For a locked coordinate reserve the entire sum of absolute gravity moments. A missing contact removes its force; the limb mass remains on the rover. No dangling-limb motion is evaluated.

| Primary restraint, updated proxy gravity | Intact contacts | One wheel contact missing |
|---|---:|---:|
| Pitch only | 24 / 36 | 28 / 216 |
| Knee only | 36 / 36 | 200 / 216 |
| Both | 36 / 36 | 216 / 216 |
| Both; one surviving pitch lock unavailable | 216 / 216 | 1,080 / 1,080 |
| Both; one surviving knee lock unavailable | 216 / 216 | 1,024 / 1,080 |

These are **feasible static allocations**, not physical hold tests. The initial screen grants arbitrary free-joint gravity cancellation up to a bound, before adding lock mass. That replays the original 0/252 free and 252/252 supported cases, but overstates single-axis feasibility. The signed follow-up adds 0.30 kg at each of 12 pivots. The 56 combined failures still all involve a missing knee restraint.

### Secondary knee restraint

At 0.25 kg entirely at each knee, a 20 Nm backup covers all 1,080 knee-plus-contact losses. The largest minimum required secondary moment was 11.9285 Nm (wheel 1 absent, leg 2 knee failed, +x downslope, +x/+y COM). The code minimizes the absolute signed knee reaction case by case, then separately checks the fixed limit. Four **pitch** failures appear because the extra mass acts outboard. The mass-location sensitivity holds total mass constant, splitting each 250 g between the hip pitch and knee. No remote linkage is modeled.


| Modeled mass at knee / pitch per limb | Contact loss + pitch fault | Contact loss + knee fault |
|---|---:|---:|
| 250 / 0 g | 1,076 / 1,080 | 1,080 / 1,080 |
| 200 / 50 g | 1,080 / 1,080 | 1,080 / 1,080 |
| 150 / 100, 100 / 150, 50 / 200, 0 / 250 g | 1,080 / 1,080 each | 1,080 / 1,080 each |

All six splits satisfy the 432 single-lock cases with all contacts. The smallest tested shift was 50 g toward the pitch pivot; that is **not** a tolerance threshold. The model does not charge a remote transmission reaction to a separate bracket. These are centers of mass, not a routed mechanism. Budget: 51.615 + 12×0.30 + 6×0.25 = **56.715 kg**, 3.285 kg reserve; only 285 g above the required reserve. Assumed masses include mounts and drives. Neither the mass nor the COM box is verified.

**Test priority:** fit one short limb with an independent mechanical load path across the knee. Compare a distal package with a lighter knee latch and proximal release hardware under the same restrained loads. Measure mass centers, preload, backlash, backdrive, release under load, coupled six-axis reactions and any shared failure between locks. Verify park engagement before removing support. A physical hinge fracture, an unsupported swinging leg, loss during driving and arrest energy are outside this study. Keep [physical release gates](../cots_v1/acceptance.md).

## Passive rocker-bogie

[NASA/JPL's design history](https://ntrs.nasa.gov/citations/20040084284) motivates the comparator, not its dimensions. In the small-angle travel model, a ±30 mm excursion of one wheel gives ±5 mm center heave. Fitting one rigid plane leaves a maximum 12.5–20 mm wheel-height residual depending on location. This is geometry only; it does not prove the wheels can climb a step.

In a separate planar parked model the middle and rear wheels share a massless free bogie at x = −167.5, z = 110 mm. Each side rocks about x = 0, z = 220 mm. Differential motion is equal and opposite; the difference of the two moments is conjugate to that coordinate. With free pivots, **36/36** all-contact cases balance and **0/216** single-contact losses maintain that exact pose. Removing one bogie wheel would require |Fx|/N = 167.5/110 at its partner, exceeding the friction constraint. A real suspension may rotate to another pose.

Locking just the differential at 43.2 Nm recovers zero losses, the two bogies alone 110, and all three 152. Minimizing the largest of the three reaction magnitudes in each case gives a worst value of 102.80 Nm. This is a generalized moment, not a specified brake rating. No rocker assembly mass, strength or stops have been designed. Do not discard passive articulation for travel based on these parking tests.

## Evolving the parking feet

Seed 1712, four fixed comparisons and twelve random candidates, then six rounds of twelve single-coordinate mutations of the four best designs seen. The search visited 46 of 320 discrete tuples. Rank reserve compliance first, then rejection fraction, then peak demanded normal and mass. Training and challenge grids weight cases, not natural terrain likelihood. No claim of global optimality. The training terrain is a plane or one ±10 mm irregularity. Missing-contact scenarios retain the full terrain index, including duplicates when the missing pad is over the feature.

| Layout (pad count, half-length, half-width, N/mm) | Intact pass | One pad missing pass | Allocated |
|---|---:|---:|---:|
| 3, 260, 180, 8 | 14/252 | 0/756 | 53.965 kg |
| 4, 260, 180, 8 | 292/324 | 36/1,296 | 54.615 kg |
| 6, 260, 180, 8 | 464/468 | 2,088/2,808 | 55.915 kg |
| 8, 260, 180, 8 | 520/612 | 3,868/4,896 | 57.215 kg |
| Selected: 6, 290, 210, 8 | 468/468 | 2,184/2,808 | 55.915 kg |
| Selected, unseen terrain patterns | 552/648 | 2,584/3,888 | 55.915 kg |

The fixed winner faced individual ±20 mm and diagonal ±15 mm disturbances after selection. A stricter check asks if all six possible losses also pass for that same terrain, slope and COM. Just **20/468** training and **8/648** challenge conditions qualify. A limb health signal could veto an unsafe transfer, but cannot create a support reaction. On planar ground alone, the selected array passes 168/216 loss cases. These parked arrays are alternatives to the joint locks, not additions to their budget.

For each pad, compression = body settlement + two linear tilt terms + local height. Normal = stiffness × compression. Shear is proportional to normal so all reactions oppose gravity. Project actual contacts along gravity for moment balance and margin, including the change in COM height from mean settlement. Recheck full 3D force and moment residuals. A negative or <20 N required normal rejects the assumed contact set; no tension or automatic unloading credit. Enforce 50 mm stroke and 5° additional tilt. At the 300 N cap, a 90 mm disc with full area would average 47.2 kPa. That is not a sinkage or pressure-distribution prediction. The assumed 0.65 kg per slide plus 0.4 kg common linkage is unverified. Vertical spring axes and COM horizontal coordinates are idealized, wheel reactions are absent after transfer, and packaging, dust, soil mechanics and impact are open.

## Reproduce and audit

From weevil-lunar run `OPENBLAS_NUM_THREADS=1 python verification/cots/abyss.py --output /tmp/new-abyss-study` with a fresh directory. CSV hashes in summary.json are for uncompressed data. [Wheels](run/wheels.csv.gz) · [Signed forces and suspension](run/sensitivity.csv.gz) · [Backup](run/backup.csv.gz) · [Mass sweep](run/location.csv.gz) · [Pads](run/pads.csv.gz). The initial plan was frozen locally before scoring. Later diagnostics answer failures on the same cases. They are not independent confirmations.

All comparisons use 60 kg × 1.3 Earth sizing, four COM corners (−−, −+, +−, ++), flat (0) plus eight 5° headings from +x (1–8), 40 mm stability reserve and L1 friction coefficient 0.5. Each intended surviving contact must carry 20–300 N. Wheel and leg IDs start at 1, front left to rear left then rear right to front right; 0 denotes no loss. Joint 1 = pitch, 2 = knee. Terrain IDs specify pad(s) and signed height in mm. Loss of contact never removes mass. A pass establishes only that an admissible static force distribution exists under the specified assumptions. Wheel-load compatibility with actual stiffness, instantaneous redistribution, steering, energy, progression and lunar qualification are not inferred.
