# Abyss 04 — Predictive traverse

**Simulation-only research.** No fabrication, motion or hardware-release gate has changed. This study builds on the 86-solid compact wheel concept (40 unresolved CAD overlaps) and [Abyss 03](../abyss_03/README.md), not the COTS walker.

## Upstream inspection

[Roll-JEPA at 511aa34d191219a7b58aa67f7926df131a60f659](https://github.com/teee000/Roll-JEPA/tree/511aa34d191219a7b58aa67f7926df131a60f659):
- [policy.py](https://github.com/teee000/Roll-JEPA/blob/511aa34d191219a7b58aa67f7926df131a60f659/models/policy.py) advances encoded visual features through a shared predictor conditioned on consecutive chunks of expert actions.
- [losses.py](https://github.com/teee000/Roll-JEPA/blob/511aa34d191219a7b58aa67f7926df131a60f659/models/losses.py) supervises the final predicted feature against a future encoded image, plus action prediction at both window ends. Both encoders share parameters.
- [eval_roll_jepa.py](https://github.com/teee000/Roll-JEPA/blob/511aa34d191219a7b58aa67f7926df131a60f659/eval_roll_jepa.py) uses the current visual representation, state and task ID to emit action chunks. It does not run the future predictor for planning.

The warranted transfer is factorization of a horizon into short reusable action-conditioned transitions. Online preview, independent constraints and replanning are our proposed extensions. No upstream code or weights are included or executed. Manipulation benchmark performance is not evidence of rover locomotion.

## Reproduce

Serve the static lab, then visit http://localhost:8000/rollout.html (no package installation required for Node tests):

```sh
node verify.mjs > replay.json
diff -u results.json replay.json
python -m http.server 8000 --directory lab
```

The lab mirrors the hosted Apollo directory and links from the panorama page with terrain, pose and camera height. Choose a fault, a two/four/six-step horizon, a repeat action or auto, then execute one step at a time. The planner refreshes the panorama after each executed step, but retains an explicit hold after large residuals. Inspect/replan clears the simulation hold; drive loss stays latched until reset. Export the trial JSON including proposed and executed poses, modeled loads, residuals, limits and configuration. All coordinates are local ENU; yaw radians clockwise from north.

## Architecture

- Encode the shared 512×256 ERP range/class frame into 50 mm bins of actual observed soil returns up to 4 m, and rock/hardware point returns; omit rover and background ridge points. For a future contact, average the nearest three soil samples within 50 mm or mark unknown.
- Apply a shared constant-curvature planar transition for each proposed 100 mm forward/reverse or ±8° arc, using a gain initially equal to one. The map stays frozen during the preview and the updated pose feeds the next transition. It is an explicit representation rather than a learned latent. Auto compares four repeated-action sequences by admissible prefix then forward progress. It is local, not waypoint optimization or global path planning.
- Estimate support using the Abyss 03 vertical spring solver (60 kg Earth test mass; 4 kN/m nominal). The comparator uses the ground heightfield and optionally 1 kN/m for L1. Use the measured current force vector as a persistence baseline. Kinematic-only uses the same prescribed action (forward for Auto) without the observation veto, while retaining the truth guard.
- Apply a limited simulation screen: grade of fitted contact plane ≤5°, maximum absolute height residual ≤25 mm (not solved actuator travel), each normal ≥20 N and 1.3× normal ≤300 N. A conservative 0.72 m circular envelope is swept at five locations. Preview checks elevated rock/hardware points against this envelope using measured center height or initial ground height as fallback. Unknown wheel contact causes abstention. The truth guard uses exact synthetic heightfield contacts at each of five samples and supplied rock envelope radii. It is a privileged simulator guard, not a deployable safety sensor.
- Execute at most one step, calculate matched force MAE and position residual; hold when either exceeds 20 N or 25 mm. Slip applies a fixed 0.55 gain to distance and yaw. A matched post-motion observation updates gain and tests seven stiffness hypotheses (all firm or exactly one soft wheel). Switch hypothesis only if candidate MAE <5 N and improves by >15 N, with valid predictions and small pose residual. This is deliberately small discrete model selection, not calibrated uncertainty or general system identification.
- Energy index = 110 W × 1 s + 60 kg × 9.80665 × 0.04 × distance / 0.70. This omits wheel/limb actuation and thermal/steering/slip/braking losses; no range claims.

## Recorded tests

[results.json](results.json) is deterministic at the four scene origins, yaw north. With 800 mm eye and four forward actions, landing admits three before a wheel patch becomes unobserved. Shorty, Camelot and North Massif origins are rejected by the 5° grade screen. This does not reject the entire terrain. At 500 mm, the temporal planner abstains on the first landing action; the nominal comparator executes under the simulator's privileged guard.

| Landing single step | First error | Response | Next step after refit |
|---|---:|---|---:|
| Firm | 0.21 N load MAE (2.40 N persistence) | Advance | — |
| Soft L1 | 33.87 N load MAE | Hold and inspect | 0.11 N |
| Slip | 45 mm pose error | Hold and inspect | 0 mm |
| Drive loss | no motion | Latched stop | reset only |

The soft and slip refits are matched, noiseless tests with fixed synthetic hypotheses. They establish internal consistency, not real-world predictive generalization. The regression script checks ordered transitions, moment/force balance, blind-camera abstention versus kinematic baseline, obstacle/boundary gating and fault behavior.

## Next evidence

Collect synchronized images, camera extrinsics and timing, wheel/joint encoders, IMU, force readings, action requests/actuals, current and temperature, fault/guard disposition and independent pose truth in a restrained rolling-limb rig. Record failed attempts as well as success. Split by terrain/compliance episode before training; compare a persistence, kinematic and explicit geometry baseline against a recurrent learned feature predictor, then ablate recurrence, depth and force inputs. Evaluate forecast error by horizon, occlusion/abstention coverage, false admissions, residuals, and energy under held-out terrain and disturbances. Model confidence cannot waive a mechanical constraint.

The full [Abyss 02](../abyss_02/README.md) friction, torque, COM, support loss and lock contingency matrices are not rerun by this browser lab. No physical stop, stable parking, slope/wheel steering, actual suspension, traction, slip physics or actuator-loss mechanics demonstrated. Those gates and all hardware tests remain open.
