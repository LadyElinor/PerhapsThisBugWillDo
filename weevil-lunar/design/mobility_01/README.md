# Lunar Weevil · Which design should carry the chassis?

**Keep COTS-1.1 as the walking reference. Test a short, fixed-yaw wheel limb against a passive suspension before choosing a second chassis.** The wheel concept solves a specific parked equilibrium problem while powered. Opening one wheel brake is tolerable in the model. Removing pitch and knee holding torque is not. The walking options sampled here do not clear all requirements.

![Four contact layouts at the same scale](layouts.png)

[Initial plan](spec.json) · [Exploratory follow-up](followup.json) · [Results](run/results.json) · [51,624 verdicts (gzip CSV)](run/cases.csv.gz) · [2,556 wheel checks including controls](run/diagnostics.csv) · [Runner](../../verification/cots/mobility_trade.py)

## Walking comparison

Each row gives **rejections / cases**. Each leg-loss column removes one supporting leg while another swings. Each roller-loss column instead removes one roller during swing. No landing shoe supplies support. All rows use the same 60 kg design load, even when the mass budget already excludes the design. Counts are not failure probabilities.

| Layout | Nominal | Leg loss | Roller loss | Allocation, kg |
|---|---:|---:|---:|---:|
| Six legs, reference gait | 0 / 1,080 | 2,925 / 5,400 | — | 56.775 with guide candidate |
| Eight legs | 0 / 1,440 | 113 / 10,080 | — | 69.217 |
| Six legs + four fixed rollers | 0 / 1,080 | 1,080 / 5,400 | 6 / 4,320 | 59.775 |
| Six legs + four variable rollers | 0 / 1,080 | 0 / 5,400 | 0 / 4,320 | 59.775 minimum at target |
| Four legs + four fixed rollers | 362 / 720 | 2,160 / 2,160 | 1,438 / 2,880 | 47.733 |
| Four legs + four variable rollers | 0 / 720 | 1,078 / 2,160 | 326 / 2,880 | 47.733 minimum at target |

- Eight legs buy redundancy but the two inner pads on a side approach to 128.57 mm center spacing. Their 160 mm projected discs overlap by 31.43 mm against a required 20 mm gap. This excludes the sampled stride and layout; it is not a 3D collision analysis.
- Four vertical reactions at x = ±220, y = ±110 mm can do something the [centerline pair](../support_pair_01/README.md) could not. Independently choosing 20–200 N per remaining roller for each case makes the six-leg statics feasible. The four fixed 100 N reactions fail. This difference warrants testing actual suspension force coupling. It does **not** exclude every common preload or prove that independent active control is necessary. A passive spring at a fixed compression cannot simply choose a different reaction for every loss.
- Dropping the middle two legs saves mass, but even free redistribution within that interval leaves failures. There is no traction credit from rollers. No geometry check covers roller mounts, steering or conflicts with the guides.

## Six wheel limbs · parked comparison only

Replace each 160 mm pad with a forward-facing 110 mm diameter wheel. Keep two powered joints per limb; replace the yaw assembly by a fixed bracket. There are still six wheel drives to provide, so the design does not necessarily cut the motor count. No limb swings in this comparison. A lost wheel leaves **five** supports; a loss during a six-leg step leaves **four**. These are different tasks.

A wheel transmits force at ground level. Counting to its axle understates the longest load arm. At 240 mm radial reach the hip-to-ground distance plus the inherited 40 mm allowance is **424.19 mm**. The exploratory 190 mm reach reduces this to **395.11 mm**, within the 400 mm screen by only 4.89 mm. Both neutral poses pass inverse kinematics. This is not a shaft stress or bearing check.

| 190 mm reach, stationary | All contacts: pass / cases | One contact gone: pass / cases |
|---|---:|---:|
| 3 Nm wheel brakes, joints holding | 36 / 36 | 216 / 216 |
| One surviving wheel brake open, joints holding | 216 / 216 | 1,080 / 1,080 |
| All wheel brakes open, joints holding | 12 / 36 | 72 / 216 |
| Wheel brakes engaged, no pitch or knee hold | 0 / 36 | 0 / 216 |

The free-wheel passes are flat or exactly cross-slope. With a longitudinal slope component, zero brake torque cannot supply the necessary longitudinal force. The last row grants either sign of gravity cancellation up to the sum of the absolute self-weight moments per unpowered joint. Even this optimistic bound fails. A brake at the wheel stops rotation about the axle; a separate structure must resist folding at the joints. No backdrive friction, hard stop, latch or damper force is assumed.

The wheel solver uses ground point forces without free moments, parallel lateral axles, |Fx| × 0.055 m ≤ available brake torque, 20–300 N per surviving wheel, and an additional 0.55 kg per ankle in the gravity proxy. It retains the original yaw torque constraint as a bracket design target. It rechecks ground-force balance, moment balance, rim torque and direct moment projections at the joints. Forces may redistribute immediately; no controller, stopping transient or suspension compatibility is proven. Neither wheel height variation nor soil sinkage, turns, skid losses, obstacle climbing, travel, speed or energy was tested.

## Mass decisions

The [guide budget](../cots_v1_2/README.md) starts at 56.775 kg. The 60 kg ceiling and 5% reserve allow **57 kg allocated**. [BOM](../cots_v1/bom.csv) arithmetic gives 1.660 kg per complete rotary axis including two bearings and 6.021 kg per three-axis leg including pad and sensing, before tube stock. Keep frame, existing tube stock, power, wiring, guides and absorbers. Two extra legs add at least 0.4 kg tube stock beyond the axes and sensing. Four roller modules target 0.75 kg each; keeping six legs would instead allow only 56 g per roller without further savings.

Six wheel modules at a hypothetical 0.80 kg each replacing 0.25 kg pads give **60.075 kg** if all yaw drives remain. Replacing six yaw axes with 0.25 kg brackets gives **51.615 kg**, leaving **5.385 kg beyond reserve**. Break-even is 1.6975 kg per complete wheel module with those brackets, before any other growth. Heavier wheels require new torque calculations. No module, brake or steering package has been sourced at these targets. Actual COM must be rebuilt. Using the original mass proxies for the over-budget octopod is a diagnostic abstraction, not a realizable mass distribution.

## What would change the decision?

1. Compare a two-joint wheel limb with a mechanically supported park position against a passive rocker-bogie bench section. Measure deflection, reaction distribution and loss of contact when one wheel climbs a block or drops into a hollow. Require a structure that holds without powered joint torque; retain independent test restraint. Recheck peak loads and bracket strength before a hardware decision.
2. If precise stepping is essential, keep the six-pad walker and measure a four-point equalizer's reaction vs travel. Use measured force relationships in the loss cases and identify at least 2.775 kg of real savings before further packaging. Do not reuse the emergency shoes as rolling supports.
3. For either rolling design, first solve steering and actual wheel-module mass. Compare energy per meter, slip, sinkage, obstacle clearance and immobilized recovery on the same measured terrain. A passive rocker-bogie is an **untested comparator**, not represented by arbitrary independent wheel reactions.

[JPL ATHLETE](https://www-robotics.jpl.nasa.gov/how-we-do-it/systems/the-athlete-rover/) illustrates distinct rolling and stepping modes. [NASA's Mars 2020 suspension](https://www.nasa.gov/missions/mars-2020-perseverance/perseverance-rover/mars-2020-rover-gets-its-wheels/) motivates the passive comparison. No performance numbers transfer to Lunar Weevil.

## Reproduction

From weevil-lunar with repository dependencies, run `python verification/cots/mobility_trade.py --jobs 4 --output /tmp/new-mobility-study` into a fresh directory. Compare the uncompressed cases.csv digest to results.json. The input checks bind the old study and replay all 6,480 reference verdicts exactly. The initial ledger was unchanged after adding the follow-up. These are local exploratory runs on reused scenarios, not independent validation.

Five samples per wave phase; four COM corners in (−,−), (−,+), (+,−), (+,+) order; flat then 5° in eight 45° increments from +x. Earth gravity ×1.3, L1 friction coefficient 0.5, 43.2 Nm joint cap, 40 mm stability margin, 70 mm usable pad COP radius. Pose is zero-based phase ×5 + sample. Lost and open-brake IDs are one-based, zero means none. Rollers follow limbs in specification order. Four-leg IDs map to original 1,3,4,6. Eight-leg IDs start front left, run aft and return forward on the right. P = sampled pass, M = support margin rejected first, W = no feasible force allocation after margin screen. Ledgers store verdicts; force vectors are checked in memory. Wheel diagnostics include repeats of the original wheel controls. No fabrication, motion, automatic recovery or flight qualification follows from this study.
