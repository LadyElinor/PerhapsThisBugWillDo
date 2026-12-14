# Two preloaded centerline supports — rejected

[Registered before scoring](https://github.com/LadyElinor/PerhapsThisBugWillDo/commit/9299a69ba36e556db138b282ec40791afa05bfac) · [Specification](spec.json) · [Scenario ledger](run/cases.csv) · [Results](run/results.json)

The trial adds two ideal rolling contacts at body x = ±220 mm, y = 0. They transmit normal force only and are already loaded before loss. Forces at the ankle plane are equivalent for these purely vertical reactions. The original five supporting legs retain their complete friction, self-weight, COP, margin, normal and torque limits. Each added roller can also be lost. This ideal static model grants no lateral force or pitch moment at either roller and no credit for soil anchoring. The original 60 kg gross bound and COM corners are assumed unchanged, not remeasured.

| Screen | Nominal rejected / 1,080 | Leg loss rejected / 5,400 | Roller loss rejected / 2,160 | Original failures now passing |
|---|---:|---:|---:|---:|
| Reference replay | 0 | 2,925 | N/A | — |
| 150 N each, survivors unchanged | 0 | 1,080 | 0 | 1,845 |
| Optimistic 20–200 N each | 0 | 378 | 0 | 2,547 |

No original pass regressed. The reference matches all six published phase counts. The 1,080 fixed-pair rejections remain even though all support polygons pass the 40 mm margin test. A larger support polygon alone is insufficient. The interval permits reactions to change separately for each case; it is a relaxation, not a physically implemented controller. Even that relaxation fails. The provisional 1 kg addition to COTS-1.1 also leaves 2.665 kg reserve, 335 g short of the required 3 kg. Do not combine this concept with the guide revision. No new CAD, trajectory qualification or hardware work was authorized by these results.

CSV indices: phase 0–5 swings legs 1,4,2,5,3,6 respectively; sample 0–4; corners in (−,−), (−,+), (+,−), (+,+) order; gravity 0 flat, 1–8 at 5° from +x in 45° steps. Lost 0 means none, 1–6 legs, 7/8 forward/aft roller. P = sampled static pass, M = necessary margin failed before allocation, W = infeasible wrench program, dash = not applicable. The M/W split is order dependent. Counts are not probabilities. Every feasible force vector is rechecked in memory; the ledger stores verdicts, not raw witnesses.

From weevil-lunar: `python verification/cots/screen_support_pair.py --output /tmp/new-pair-study --jobs 4`. The runner requires a fresh destination, verifies source hashes and the reference counts before scoring, and checks that every fixed pass is retained in the relaxed program. No post-result tuning.
