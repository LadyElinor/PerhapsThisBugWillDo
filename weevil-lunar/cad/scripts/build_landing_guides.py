"""COTS-1.2-G: check unloaded landing guide packaging, not impact capability."""

from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "cad/scripts"), str(ROOT / "verification/cots")]
from build_cots_revision import packaging, revision_config
from build_cots_rover import normalize_exchange_text
from check_all_geometry import overlaps
from models.cots_rover import nominal_feet, gait_samples, mass_budget

DESIGN = ROOT / "design/cots_v1_2"
S = json.loads((DESIGN / "spec.json").read_text())


def clearance(s):
    sleeve, bore = s["sleeve_outer_inner_mm"]
    od, inner = s["stem_outer_inner_mm"]
    bush, hole = s["bush_outer_inner_mm"]
    low, high = s["sleeve_z_mm"]
    start, end = s["stem_z_mm"]
    a, b = s["bush_z_mm"]
    travel = s["travel_mm"][1]
    if not (sleeve > bore == bush > hole > od > inner > 0 and low <= a[0] < a[1] < b[0] < b[1] <= high):
        raise ValueError("Invalid sleeve or bushing stack")
    if not (start + travel <= low - 5 and end + travel <= high - 5 and start + travel <= a[0] and end >= b[1]):
        raise ValueError("Interference or partial engagement")
    return {
        "radial_running_mm": round((hole - od) / 2, 6),
        "compressed_lower_mm": low - start - travel,
        "compressed_upper_mm": high - end - travel,
        "minimum_bush_engagement_mm": min(y - x for x, y in [a, b]),
    }


def package(parts, sweep=False):
    import cadquery as cq

    by = {p["name"]: p for p in parts}
    out = [p for p in parts if p["kind"] != "landing"]
    travel = S["travel_mm"][1] if sweep else 0
    for x, y in S["centers_mm"]:
        tag = f"_{x}_{y}"
        shoe = by["LandingShoe" + tag]
        old = by["LandingGuide" + tag]["shape"]
        bb = shoe["shape"].BoundingBox()
        if any(
            abs(u - v) > 1e-6
            for u, v in zip(
                [
                    bb.xlen,
                    bb.ylen,
                    bb.zlen,
                    bb.xmin + bb.xlen / 2,
                    bb.ymin + bb.ylen / 2,
                    bb.zmin,
                    old.BoundingBox().zmin - bb.zmax,
                ],
                [*S["shoe_size_mm"], x, y, 70, 5],
            )
        ):
            raise ValueError("Unexpected original guide or shoe")
        out.append(shoe)
        if sweep:
            out[-1] = {
                **shoe,
                "shape": cq.Workplane("XY").box(65, 55, 10 + travel).translate((x, y, 75 + travel / 2)).val(),
            }

        def tube(name, dims, z, dz=0):
            shape = (
                cq.Workplane("XY", origin=(x, y, z[0]))
                .circle(dims[0] / 2)
                .circle(dims[1] / 2)
                .extrude(z[1] - z[0] + dz)
                .val()
            )
            out.append(
                {
                    "name": name + tag,
                    "shape": shape,
                    "kind": "landing",
                    "color": (0.66, 0.73, 0.77) if name == "Stem" else (0.36, 0.42, 0.46),
                }
            )

        tube("Sleeve", S["sleeve_outer_inner_mm"], S["sleeve_z_mm"])
        tube("Stem", S["stem_outer_inner_mm"], S["stem_z_mm"], travel)
        for i, b in enumerate(S["bush_z_mm"]):
            tube("Bush" + str(i), S["bush_outer_inner_mm"], b)
    return out


def build(path):
    import cadquery as cq

    src = ROOT / S["source"]
    if hashlib.sha256(src.read_bytes()).hexdigest() != S["source_sha256"]:
        raise ValueError("Stale reference")
    ref = json.loads(src.read_text())
    c = revision_config()
    if c != ref["config"] or S["travel_mm"] != [0, 1000 * c["landing"]["stroke_m"]] or S["stem_z_mm"][0] != 80:
        raise ValueError("Stroke/configuration mismatch")
    stats = clearance(S)
    known = {tuple(sorted((p["a"], p["b"]))) for p in ref["geometry"]["pairs"]}
    observed = set()
    cases = [("neutral", nominal_feet(c), ()), *gait_samples(c, 4)]
    for name, feet, _ in cases:
        parts = packaging(c, feet)
        swept = package(parts, True)
        if len(swept) != 98 or len({p["name"] for p in swept}) != 98 or not all(p["shape"].isValid() for p in swept):
            raise ValueError("Invalid swept inventory")
        # The stem and its own shoe translate together. Their swept unions overlap
        # at different times only; their instantaneous end faces coincide at z=80+t.
        for row in overlaps(swept):
            a, b = row["a"], row["b"]
            if a.startswith("LandingShoe_") and b == "Stem" + a[len("LandingShoe") :]:
                continue
            observed.add(tuple(sorted((a, b))))
        if name == "neutral":
            nominal = package(parts)
            if any(p["kind"] == "landing" and len(p["shape"].Solids()) != 1 for p in nominal):
                raise ValueError("Invalid guide")
            if any(tuple(sorted((r["a"], r["b"]))) not in known for r in overlaps(nominal)):
                raise ValueError("Neutral overlap")
    if observed != known or len(observed) != 60 or len(cases) != 31:
        raise ValueError("Changed overlap inventory")
    assembly = cq.Assembly(name="COTS_1_2_G_UNRELEASED")
    mass = 0.0
    for p in nominal:
        assembly.add(p["shape"], name=p["name"], color=cq.Color(*p["color"]))
        if p["kind"] == "landing":
            density = S["assumed_bush_kg_m3"] if p["name"].startswith("Bush") else S["assumed_metal_kg_m3"]
            mass += p["shape"].Volume() * density * 1e-9
    path.mkdir(parents=True, exist_ok=False)
    step = path / "guide_candidate.step"
    assembly.save(str(step))
    normalize_exchange_text(step)
    obj = cq.importers.importStep(str(step)).val()
    error = abs(obj.Volume() / sum(p["shape"].Volume() for p in nominal) - 1)
    if not obj.isValid() or len(obj.Solids()) != 98 or error > 1e-8:
        raise ValueError("STEP roundtrip")
    per = S["guide_budget_kg_each"]
    total = mass_budget(c)["allocated_mass_kg"] + 4 * (per - 0.15)
    if mass > per * 4 or total > c["gross_mass_kg"] * (1 - S["minimum_reserve_fraction"]):
        raise ValueError("Mass allocation")
    stats.update(
        {
            "design": S["id"],
            "solids": 98,
            "poses": len(cases),
            "remaining_pairs": len(observed),
            "new_swept_pairs": len(observed - known),
            "step_relative_volume_error": error,
            "modeled_kg_each": round(mass / 4, 6),
            "remaining_kg_each": round(per - mass / 4, 6),
            "candidate_kg": round(total, 3),
            "reserve_kg": round(c["gross_mass_kg"] - total, 3),
            "hardware_motion_allowed": False,
            "fabrication_released": False,
            "impact_validated": False,
            "sha256": {
                f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in [DESIGN / "spec.json", Path(__file__), step]
            },
        }
    )
    (path / "guide_results.json").write_text(json.dumps(stats, indent=2) + "\n")
    print(stats)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    build(parser.parse_args().output)
