"""Export a source-bound public summary of committed COTS-1.1 research results.

This checks source freshness and internal consistency, not physical truth. It
never reruns an experiment, signs evidence, or authorizes fabrication/motion.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
SPEC = "verification/cots/tranche_03/spec.json"
REPORT = "verification/cots/tranche_03/results.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def export_summary(root: Path = ROOT):
    spec = json.loads((root / SPEC).read_text())
    report = json.loads((root / REPORT).read_text())
    require(report["spec_sha256"] == digest(root / SPEC), "Report specification is stale")
    required_baseline = {"design/cots_v1/config.json", "design/cots_v1/bom.csv", "models/cots_rover.py", "cad/scripts/build_cots_rover.py"}
    required_revision = {"cad/scripts/build_cots_revision.py", "models/cots_support_guard.py", "verification/cots/run_tranche_03.py"}
    require(set(spec["frozen_inputs_sha256"]) == required_baseline, "Incomplete baseline source bindings")
    require(set(report["input_sha256"]) == required_revision, "Incomplete revision source bindings")
    bindings = {**spec["frozen_inputs_sha256"], **report["input_sha256"]}
    for name, expected in bindings.items():
        require(digest(root / name) == expected, f"Evidence source changed: {name}")
    phases = report["phases"]
    require(len(phases) == 6 and [p["phase"] for p in phases] == list(range(6)), "Incomplete or duplicate phases")
    for p in phases:
        for family in ("nominal", "loss"):
            n, bad = p[family + "_cases"], p[family + "_rejected"]
            require(type(n) is int and type(bad) is int and 0 <= bad <= n and n > 0, "Invalid case counts")
        require(p["nominal_static_pass"] is (p["nominal_rejected"] == 0), "Inconsistent nominal verdict")
        require(p["single_loss_static_contingency_pass"] is (p["nominal_rejected"] == p["loss_rejected"] == 0), "Inconsistent contingency verdict")
        require(p["hardware_motion_allowed"] is False and p["dynamic_recovery_proven"] is False, "Research phase cannot release hardware")
    for key in ("nominal_cases", "nominal_rejected", "loss_cases", "loss_rejected"):
        require(report["counts"][key] == sum(p[key] for p in phases), "Inconsistent aggregate: " + key)
    g = report["geometry"]
    pairs = {tuple(sorted((p["a"], p["b"]))) for p in g["pairs"]}
    require(len(pairs) == len(g["pairs"]) == g["remaining_overlapping_pairs"], "Inconsistent overlap inventory")
    require(g["baseline_overlapping_pairs"] == g["resolved_modeled_pairs"] + len(pairs), "Incomplete overlap accounting")
    require(g["all_modeled_solids_clear"] is (not pairs), "Inconsistent clearance verdict")
    require(g["fabrication_released"] is False, "Geometry cannot release fabrication")
    for key in ("hardware_motion_allowed", "fabrication_released", "dynamic_recovery_proven"):
        require(report[key] is False, "Research report cannot release hardware")
    with (root / "design/cots_v1/bom.csv").open(newline="") as f:
        mass = sum(float(r["qty_full"]) * float(r["unit_mass_budget_kg"]) for r in csv.DictReader(f) if r["onboard"] == "yes")
    c = report["config"]
    return {
        "schema_version": 1,
        "design_id": c["design_id"],
        "experiment_id": report["experiment_id"],
        "scope": "Committed sampled analytical results; not measurements or probabilities",
        "source_bindings_verified": True,
        "source_sha256": {SPEC: digest(root / SPEC), REPORT: digest(root / REPORT), **bindings},
        "gross_mass_limit_kg": c["gross_mass_kg"],
        "allocated_mass_kg": round(mass, 3),
        "construction_reserve_kg": round(c["gross_mass_kg"] - mass, 3),
        "counts": report["counts"],
        "phases": phases,
        "geometry": {k: g[k] for k in ("solid_count", "pose_count", "pair_checks", "baseline_overlapping_pairs", "resolved_modeled_pairs", "remaining_overlapping_pairs", "all_modeled_solids_clear")},
        "unresolved_pairs": g["pairs"],
        "hardware_motion_allowed": False,
        "fabrication_released": False,
        "dynamic_recovery_proven": False,
        "physical_measurements_supplied": False,
        "limitations": ["Finite sampled poses", "Assumed friction and material properties", "Incomplete interfaces", "No dynamic recovery proof", "Source hashes are not independent authentication"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        summary = export_summary()
        summary["source_commit"] = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        args.output.write_text(json.dumps(summary, indent=2, allow_nan=False) + "\n")
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as exc:
        parser.exit(2, f"Evidence export blocked: {exc}\n")
    print(f"Exported {summary['design_id']} with verified source bindings; hardware release remains false.")
