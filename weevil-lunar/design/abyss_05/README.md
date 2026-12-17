# Abyss 05 · Fiddler crab limb study

Source: [Fiddler Crab Morphology: Walking Legs](https://www.fiddlercrab.info/morphology/Limbs_Walking_Legs.html), Michael S. Rosenberg. The seven biological segments and eight walking legs suggest hypotheses, not engineering qualification.

Run `node verify.mjs` for the support matrix and regression assertions. From the repository root run `python -m http.server 8000` and open `http://localhost:8000/weevil-lunar/design/abyss_05/lab/crab.html`.

- Coxa/basis/ischium: combine proximal interfaces into a supported hip cartridge.
- Merus: keep a substantial main link and minimize distal mass.
- Carpus/propodus: compare passive and active positioning stages.
- Dactyl: compare replaceable compliant pads and parking toes with measured contact force.

The compact six-contact footprint is unchanged. The eight-contact alternative splits the two middle contacts symmetrically within the same envelope. The model projects the COM downhill from a 0.31 m height, solves normal force and moment balance on a common plane at 60 kg gross Earth load times 1.3, and selects the nonnegative minimum squared-reaction solution. It then checks 20–300 N normal reactions and at least 40 mm support margin. No friction, dynamic gait, actuator torque, structural stress, or terrain compliance is modeled. Failure is not proof that an alternative bounded allocation cannot exist.

| Contact points | No loss | Single loss | Double loss | Worst double-loss margin |
| --- | --- | --- | --- | --- |
| Six | 36/36 | 184/216 | 208/540 | -76.6 mm |
| Eight | 36/36 | 272/288 | 864/1008 | 38.7 mm |

Cases use 4 COM corners, 9 attitudes, and all loss combinations. Eight still fails numerous cases. The compact baseline allocates 55.672 kg within 60 kg gross and requires 3 kg reserve, leaving 1.328 kg for any net extra pair. No mass estimate for the added pair is asserted.

Retain the six-wheel architecture and all hardware release gates. Next: restrained single-limb test of contact force, sinkage, slip, offset bending, hold and controlled torque removal. Measured contact states can later inform the Abyss 04 predictive simulation. Neither this study nor Abyss 04 is a trained model or hardware qualification.

