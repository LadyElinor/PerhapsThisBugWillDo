# Abyss 06 · Grounded prediction

18 December 2026. Research continuation of Abyss 03 sensing, Abyss 04 temporal prediction, and Abyss 05 contact morphology. No revision to CAD, actuator limits, mechanical release or terrain truth guard.

## Source and scope

Tianhao Chen, [Why JEPA and LeJEPA Can Fail at Every Global Optimum](https://arxiv.org/abs/2612.26987), arXiv v1, 16 Dec 2026. See Theorems 1–6 and 9, Section 9 and Appendix G. The author's [Lean repository](https://github.com/jsmy-CTH/why-jepa-can-fail) is linked, not independently compiled here. Its global-optimum results concern defined objectives and constructed processes, not every JEPA architecture or trained rover model. [Roll-JEPA](https://github.com/teee000/Roll-JEPA) includes expert-action supervision; do not treat it as the pure latent objective.

## Exact synthetic baseline

A, B and C are independent balanced signs; each independently retains its prior value with probability alpha (A) or beta (B,C) and otherwise independently refreshes uniformly. B is the fixed task; C is a nuisance matched to its persistence. With t in [0,.4], a=sqrt(1-t²), compare A, aA+tB and aA+tC. All are centered, unit-variance codes. For positive t each mixed code distinguishes its two represented factors; its optimal unrestricted squared prediction loss is 1-alpha²a²-beta²t². The two mixed codes therefore have identical loss. When alpha>beta, the orthogonal sign-product basis of the transition operator gives maximum nonconstant eigenvalue alpha; the background-only code attains the minimum loss 1-alpha². This is a three-factor binary illustration, not Chen's 100-class construction or a LeJEPA emulation.

The action label matches the current B sign. Its optimal accuracy is computed exactly after optional rounding followed by uniform additive readout noise (integrating the larger class density across endpoint intervals). Next-class accuracy is 1/2 + beta*(current accuracy-1/2). The fixed-target score adds targetWeight times next-class error to latent loss; it compares three candidates only, not all possible representations or the paper's squared target theorem. At defaults alpha=.995, beta=.9, t=.1, uniform noise half-width=.04, no rounding: background 50% current, 50% next; task 100% current, 95% next; nuisance 50% current, 50% next. The two mixed losses equal .01177525. With weight .1 the task candidate beats the lower-latent-loss background candidate; at weight zero the background wins.

## Independent diagnostic

A fixed background-only action proposal is paired with synthetic independent observations of grade, normal forces, relief and pose residual. The screen uses the subset of Abyss 04 limits: grade <=5 degrees, relief <=25 mm, each normal >=20 N, 1.3 times peak normal <=300 N, pose residual <=25 mm. Missing, invalid or failed observations hold. The slip state presumes an already measured residual, not pre-contact prediction. The illustrative 1-D ledger compares hypothetical unguarded distance with screened distance and latches a hold after failure. Not a terrain, load equilibrium, friction, torque or dynamic gait solver. Hardware motion allowed is always false, including any nominal screen pass.

## Reproduce

Run `node verify.mjs` in this directory. `results.json` records the default and diagnostic cases. Browser lab: Lunar Weevil's Grounded Prediction page; no upstream learned weights were used. Existing Abyss 04 and 05 regression scripts were also executed against the matching site lab modules; both passed.

## Evidence before future use

- Fixed outcome targets and matched counterfactual distractors (same visual cues, differing contact state).
- Held-out terrain, independent synchronized contact-force, odometry/slip, sinkage, grade and clearance observations; record torque and thermal measurements on restrained test rigs separately.
- Compare latent-only, task-anchored, persistence and geometry baselines at comparable capacities; report noise, quantization, bounded decoder, missing-sensor abstention, worst-case risk and closed-loop error.
- No predictive metric overrides mechanical gates. Require independent veto, residual hold, fresh observation and explicit replan. Preserve all unresolved fit, support-loss, braking, torque-loss, thermal and soil-model findings. No physical validation or new hardware motion permission.
