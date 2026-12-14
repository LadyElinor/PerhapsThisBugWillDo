# COTS-1.2-G · landing guide packaging study

**Retain COTS-1.1 as the frozen reference. Carry the telescoping guides into mechanical review only. Reject the separate preloaded roller proposal. No fabrication, walking or recovery release.**

## Why this revision

- The coupled helical foot and the later [parametric fixtures](../../cad/PARAMETRIC_WORKFLOW.md) investigated engagement and travel. No soil anchoring credit transfers to the independently actuated legs.
- [COTS-1](../cots_v1/decisions.md) moved to six rotary legs, instrumented passive feet and independent shaft support. The rail mass correction (4330551) made the chassis allowance credible enough to screen, not to release.
- [COTS-1.1](../cots_v1_1/README.md) opened four passages, raised the equipment and rails, and preserved the 60 unresolved leg interfaces. Its 310 mm COM assumption increases additional-loss rejections from 2,921 to 2,925. The later evidence checker improves provenance, not mobility.
- The separate [support-region study](https://github.com/LadyElinor/PerhapsThisBugWillDo/blob/543ebb1829c74d1c1f7792c6e8c363f518b42831/weevil-lunar/verification/cots/support_region_02/README.md) bounds one same-side case at ≥303.638 N against the 300 N cap, even granting favorable positions under its stated hip, shaft, posture and ankle-plane assumptions. Gait order alone cannot solve that family. This is not a bound on arbitrary redesigns.
- The [two-support comparison](../support_pair_01/README.md) tests a different contact set. Its failed outcome is separate from this guide correction. **The landing shoes are unloaded during normal travel.** Neither a catch deployed after a fault nor a nominally nearby shoe supplies a pre-loss reaction.

## What changed

The previous 120 mm solid guide volumes ended at z = 85 mm, 5 mm above the shoe tops. They represented neither a connected slide nor a compression sweep. Translating those entire envelopes by the 25 mm stroke would exceed the 8 mm equipment gap. This is a packaging omission, not evidence of a physical failure.

The [registered geometry](spec.json) replaces each placeholder with a stationary 36/32 mm sleeve, two 12 mm bushing envelopes and a 30/26 mm hollow moving stem seated against the existing shoe. The sleeve top stays at z = 205 mm. The stem runs from 80–175 mm unloaded to 105–200 mm compressed. Both bushings remain engaged along the ideal straight stroke. At full stroke there is 5 mm between shoe top and sleeve bottom, and 5 mm from stem top to sleeve end. The nominal 0.1 mm radial running gap has no tolerance, dust, temperature or deflection allowance yet.

[STEP model](guide_candidate.step) · [Check results](guide_results.json) · [Generator](../../cad/scripts/build_landing_guides.py)

The full axial unions of the translating solids were compared to other bodies at 31 discrete leg poses. The only excluded swept-union pair is each stem with its own shoe: they move together and their end faces coincide throughout. Neutral geometry is also checked without exclusions. All 60 inherited overlap pairs remain; no new pairs appeared. Reimport retained 98 valid solids. No claim covers continuous leg motion, bearing fit, cable routing or completed damper mounting.

## Mass and next decision

At the declared densities, the four guide assemblies model 199.612 g each, above the old 150 g allocation. Replace GUIDE only with 4 × 260 g, including each shoe, stem, sleeve, bushings and mounting allowance. Keep the separate LAND absorber allocation. This adds 440 g to 56.335 kg: **56.775 kg allocated, 3.225 kg reserve**, only 225 g above the 5% minimum reserve. No credit for deck cutouts. Roughly 60 g per guide remains for omitted details; it may be insufficient. Mass, actual COM and load cases must be rechecked before adoption. No new force or impact result is inferred.

Next: resolve the stem-to-shoe joint, fixed sleeve flange, frame reinforcement, separate damper body and linkage, side loading, retention and park stop. Measure actual travel, breakaway force, lateral binding and mass in a restrained guide fixture. The nominal stroke cannot establish damping or peak load. Keep the independent restraint and the [release gates](../cots_v1/acceptance.md), including the instrumented single-leg experiment.

Rebuild from weevil-lunar with CAD dependencies: `python cad/scripts/build_landing_guides.py --output /tmp/new-guide-study`. Use a fresh directory. STEP headers contain export time; compare geometry, not regenerated file timestamps.
