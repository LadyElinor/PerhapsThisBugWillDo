# PerhapsThisBugWillDo 🪲🌙

**Lunar Weevil is an unvalidated robotics research project.** The current
commercial-component ground prototype is **COTS-1.1** on
`codex/cots-rover-design`. It uses six articulated three-joint legs and
instrumented passive foot pads. The older helical/screw-foot soil experiment
is a separate research track; its traction gains do not qualify this rover.

## Design review · 14 December 2026

The [COTS-1.2-G landing guide candidate](weevil-lunar/design/cots_v1_2/README.md) models the 25 mm stroke and budgets 56.775 kg. It is a packaging study only. The [preloaded roller alternative](weevil-lunar/design/support_pair_01/README.md) still fails 1,080 leg-loss cases and the reserve requirement; it is rejected.

## Abyss 05 · fiddler crab morphology

[Explore the limb study](weevil-lunar/design/abyss_05/README.md). Compare six and eight support geometries and terminal-contact tradeoffs. The eight-contact case improves the sampled loss matrix but does not pass all cases or establish mass feasibility. Hardware gates remain unchanged.

## Abyss 04 · predictive traverse

[Run the temporal prediction lab](weevil-lunar/design/abyss_04/README.md). Roll-JEPA inspires a shared action-conditioned transition; explicit geometry and wheel-load predictions guide the simulated preview. Fault residuals trigger hold and replan. No learned model or hardware release.

## Abyss 03 · panoramic sensing

[Run the 360° camera study](weevil-lunar/design/abyss_03/README.md). A centered 800 mm virtual eye cleared 17 of 18 CAD sightlines. Hidden compliance changed simulated loads without changing the image. Keep force sensing; this is a simulation study only.

## Abyss 02 · evolutionary design comparison

[Compare the 118 layouts, terrain challenges and STEP model](weevil-lunar/design/abyss_02/README.md). The compact cross-braced geometry is a bench-study candidate. Forty interface overlaps remain. No new release.

## Passive parking and deep-sea inspiration

[Compare mechanical locks, rocker-bogie parking and evolving compliant feet](weevil-lunar/design/abyss_01/README.md). The placement of backup mass changes which joint fails. The proposed comparison is a restrained single-limb experiment; no hardware release.

## Mobility alternatives · exploratory branch

[Compare eight legs, roller-supported walkers and six wheel limbs](weevil-lunar/design/mobility_01/README.md). Short wheel limbs pass the sampled parked loss cases with joint support, but fail without joint holding torque. No replacement design adopted.

## Start with the current design

- [COTS-1.1 design and unresolved interfaces](weevil-lunar/design/cots_v1_1/README.md)
- [Correction report and negative results](weevil-lunar/verification/cots/tranche_03/README.md)
- [Commercial components, mass and power budgets](weevil-lunar/design/cots_v1/README.md)
- [Mechanical/electrical interfaces](weevil-lunar/design/cots_v1/interfaces.md)
- [Acceptance requirements](weevil-lunar/design/cots_v1/acceptance.md)
- [December review and evidence export](weevil-lunar/docs/review_2026_12_14.md)

**Fabrication and hardware motion remain blocked.** The committed tranche 03
report retains 60 unresolved leg-interface overlap pairs after the chassis
corrections resolve ten pairs. All six phases fail the sampled static support-loss contingency
check (2,925 of 5,400 loss cases rejected). Its 1,080 nominal cases pass only
the declared sampled constraints. None of these counts is a measured failure
rate, recovery probability, or hardware-release decision.

Mass allocation is 56.335 kg within a 60 kg gross limit; the 3.665 kg reserve
covers unresolved construction details, not committed payload. No physical
hold, thermal, braking or recovery evidence is supplied. A green CI run means
software/correction checks passed, not that construction or motion is approved.

## What’s here

### Runnable analysis / package surface
- `weevil-lunar/models/lunar_integrated_weevil_leg.py`
  - reduced-order leg model for reachability + traction checks
- `weevil-lunar/models/contact/regolith_contact_model.py`
  - Bekker-Wong pressure–sinkage
  - Mohr-Coulomb shear envelope
  - preload + twist-settle + directional cleat gains (v0.3)
- `weevil-lunar/models/contact/morphology_harness.py`
  - shared morphology-variant evaluator (ant / beetle / arachnid / crab)
- `weevil-lunar/models/contact/weevil_lunar_tests.py`
  - slope/sinkage/anchoring gates
  - mare rescue profile generation

Generated artifacts (figures, CSVs, reports) for the contact analysis are
written to `results/GPT/Robotics/`.

### Blueprint package
- `weevil-lunar/`
  - system + subsystem specs
  - ICDs
  - verification matrix + traceability
  - test harnesses + gate reports

### Editable CAD and verified exports
- Five native PartDesign fixture concepts with live spreadsheet expressions.
- Explicit-part auditing for invalid geometry, stale dependencies, duplicates,
  overlaps, clearance, and density-based mass/inertia.
- AP242 export with header and spatial round-trip verification.
- A screw-travel report that distinguishes mechanical stroke from operating travel.

Start with [the CAD workflow](weevil-lunar/cad/PARAMETRIC_WORKFLOW.md).
These are editable fixture concepts, not an assembled or hardware-qualified rover.

## Quickstart

### 1) Install dependencies
```bash
python -m venv .venv
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# macOS/Linux
# source .venv/bin/activate
pip install -r requirements.txt
```

### 2) Run reduced-order leg model
```bash
python weevil-lunar/models/lunar_integrated_weevil_leg.py
```
This prints sampled leg states and traction estimates from the current canonical model location under `weevil-lunar/models/`.

### 3) Run contact / morphology analysis
```bash
cd weevil-lunar
python -m models.contact.weevil_lunar_tests
python -m models.contact.morphology_harness
```
Outputs are written under `results/GPT/Robotics/` as generated working artifacts, for example:
- `weevil_lunar_test_results.md`
- `mare_rescue_profile.md`
- `morphology_tradeoff.csv`
- `lunar_morphology_tradeoff.md`

### 4) Run Weevil-Lunar verification package
From the repository root:
```bash
pip install -r requirements-dev.txt
python -m pytest weevil-lunar/verification/tests -q
python weevil-lunar/verification/benchmark_runner.py
python weevil-lunar/verification/check_benchmark_regression.py
python weevil-lunar/cad/scripts/kinematic_report.py
```

## Core idea

This project compares morphologies via:

(ROM constraints) × (actuation limits) × (contact dynamics) × (control policy)
→ accessible phase volume
→ reachable trajectories
→ mission role fit.

Contact forces still depend on normal load, gravity, terrain and geometry.
The old contact model remains subject to [its model-use restrictions](weevil-lunar/DECISION_MEMO.md).

## v0.3 contact knobs (slope rescue)

In `weevil-lunar/models/contact/regolith_contact_model.py`:
- `preload_normal`
- `twist_settle_gain`
- `cleat_gain_forward`
- `cleat_gain_lateral`
- `cleat_engage_threshold_preload`

These parameters drive directional traction envelopes and mare rescue feasibility.

## Current roadmap

1. Consolidate all model code under `weevil-lunar/models/` (done) and add
   lint/type checks to CI (done).
2. Assemble the parametric fixture concepts with measured interfaces and materials;
   resolve screw operating travel before generating a complete simulation model.
3. Replace placeholder verification runs with hardware-in-the-loop data.
4. Tie all requirements to reproducible reports via traceability CSV.

## Repo hygiene
- `requirements.txt` is authoritative for Python deps.
- All model code lives under `weevil-lunar/models/`; `results/GPT/Robotics/`
  holds generated artifacts (figures, CSVs, reports) and may be absent in a fresh clone until local runs create them.
- CI and most package-local commands assume execution from `weevil-lunar/` unless a path is explicitly repo-root-relative.
- Never commit secrets/tokens.
