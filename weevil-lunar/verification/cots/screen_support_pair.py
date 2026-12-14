"""Fixed pair vs. optimistic force interval. Offline statics only."""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
import csv
import hashlib
import itertools
import json
from pathlib import Path
import sys

import numpy as np
from scipy.optimize import linprog

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from models.cots_rover import gait_samples, gravity_torque_bound, ik, jacobian, mass_budget, skew, support_margin

DIR = ROOT / "design/support_pair_01"
SPEC = json.loads((DIR / "spec.json").read_text())
REPORT = ROOT / "verification/cots/tranche_03/results.json"
MODES = ("original", "fixed", "variable")
HEAD = ["phase", "sample", "corner", "gravity", "lost", *MODES]


def inputs():
    if hashlib.sha256(REPORT.read_bytes()).hexdigest() != SPEC["reference_sha256"]:
        raise ValueError("Reference changed")
    report = json.loads(REPORT.read_text())
    baseline = REPORT.with_name("spec.json")
    if hashlib.sha256(baseline.read_bytes()).hexdigest() != report["spec_sha256"]:
        raise ValueError("Stale specification")
    frozen = json.loads(baseline.read_text())["frozen_inputs_sha256"]
    for name, digest in {**frozen, **report["input_sha256"]}.items():
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != digest:
            raise ValueError("Stale source")
    return report


def solve(c, feet, active, contacts, com, g, kin, bounds):
    # Unknowns: 3 components per active leg, one normal per roller.
    n = len(active)
    width = 3 * n + len(contacts)
    pts = np.array([feet[i] for i in active] + list(contacts))
    margin = support_margin(pts, com, g)
    if margin < c["screening"]["support_margin_required_m"] - 1e-9:
        return "M", None
    eq = np.zeros((6, width))
    rows, rhs = [], []
    mu = c["screening"]["friction_coefficient_assumption"]
    cap = c["screening"]["normal_force_limit_n"]
    torque = c["actuator"]["design_torque_limit_nm"]
    for j, i in enumerate(active):
        sl = slice(3 * j, 3 * j + 3)
        eq[:3, sl] = np.eye(3)
        eq[3:, sl] = skew(feet[i] - com)
        jt, gb = kin[i]
        for sx, sy in itertools.product([-1, 1], repeat=2):
            row = np.zeros(width)
            row[sl] = (sx, sy, -mu)
            rows.append(row)
            rhs.append(0.0)
        for sign in (-1, 1):
            mat = np.zeros((3, width))
            mat[:, sl] = jt * sign
            rows.extend(mat)
            rhs.extend(torque - gb)
    for j, q in enumerate(contacts):
        eq[:, 3 * n + j] = [0, 0, 1, q[1] - com[1], com[0] - q[0], 0]
    limits = [(None, None), (None, None), (0, cap)] * n + [bounds] * len(contacts)
    result = linprog(
        np.zeros(width), rows, rhs, eq, np.r_[-c["gross_mass_kg"] * g, np.zeros(3)], bounds=limits, method="highs"
    )
    if result.status == 2:
        return "W", None
    if not result.success:
        raise RuntimeError(result.message)
    f = np.zeros_like(pts)
    f[:n] = result.x[: 3 * n].reshape(n, 3)
    f[n:, 2] = result.x[3 * n :]
    audit(c, active, pts, com, g, kin, bounds, f)
    return "P", f


def audit(c, active, pts, com, g, kin, bounds, f):
    n = len(active)
    if (
        not np.isfinite(f).all()
        or np.linalg.norm(f.sum(axis=0) + c["gross_mass_kg"] * g) > 1e-6
        or np.linalg.norm(np.cross(pts - com, f).sum(axis=0)) > 1e-6
    ):
        raise ValueError("Unbalanced witness")
    s = c["screening"]
    for i, force in zip(active, f[:n]):
        jt, gb = kin[i]
        normal = force[2]
        if not -1e-7 <= normal <= s["normal_force_limit_n"] + 1e-7:
            raise ValueError("Normal cap")
        if np.abs(force[:2]).sum() > s["friction_coefficient_assumption"] * normal + 1e-7:
            raise ValueError("Friction")
        if (
            np.linalg.norm(force[:2]) * c["foot_pivot_height_m"]
            > (c["foot_radius_m"] - s["foot_cop_edge_reserve_m"]) * normal + 1e-7
        ):
            raise ValueError("COP")
        if (abs(jt @ force) + gb).max() > c["actuator"]["design_torque_limit_nm"] + 1e-7:
            raise ValueError("Torque")
    for x, y, z in f[n:]:
        if abs(x) + abs(y) > 1e-7 or not bounds[0] - 1e-7 <= z <= bounds[1] + 1e-7:
            raise ValueError("Roller reaction")


def phase_cases(task):
    phase, mode = task
    c = inputs()["config"]
    grav = c["earth_gravity_m_s2"] * c["screening"]["load_factor"]
    angle = np.deg2rad(5)
    gs = [np.array([0.0, 0.0, -grav])] + [
        grav * np.array([np.sin(angle) * np.cos(t), np.sin(angle) * np.sin(t), -np.cos(angle)])
        for t in np.arange(8) * np.pi / 4
    ]
    dx, dy = c["com_uncertainty_xy_m"]
    coms = [np.array(c["com_m"]) + [x, y, 0] for x, y in itertools.product((-dx, dx), (-dy, dy))]
    pair = (
        {}
        if mode == "original"
        else {6 + i: np.array([x, y, c["foot_pivot_height_m"]]) for i, (x, y) in enumerate(SPEC["contact_xy_m"])}
    )
    bounds = (SPEC["fixed_force_n"],) * 2 if mode == "fixed" else tuple(SPEC["diagnostic_force_range_n"])
    out = {}
    for index, (_, feet, stance) in enumerate(gait_samples(c, 4)):
        if index // 5 != phase:
            continue
        for gi, g in enumerate(gs):
            kin = {}
            for i in stance:
                q = ik(c, i, feet[i])
                kin[i] = (jacobian(c, i, q).T, gravity_torque_bound(c, i, q, g))
            for ci, com in enumerate(coms):
                for loss in (-1, *stance, *pair):
                    active = tuple(i for i in stance if i != loss)
                    contacts = [q for i, q in pair.items() if i != loss]
                    verdict, _ = solve(c, feet, active, contacts, com, g, kin, bounds)
                    out[phase, index % 5, ci, gi, loss + 1] = verdict
    return out


def run(path, jobs):
    r = inputs()
    rows = {}
    summary = {}
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        for mode in MODES:
            data = {}
            for i, part in enumerate(pool.map(phase_cases, [(i, mode) for i in range(6)])):
                if mode == "original":
                    expected = r["phases"][i]
                    if (
                        len(part) != 1080
                        or sum(v != "P" for k, v in part.items() if k[-1]) != expected["loss_rejected"]
                        or any(v != "P" for k, v in part.items() if not k[-1])
                    ):
                        raise ValueError("Reference mismatch")
                data.update(part)
            if mode != "original" and (len(data) != 8640 or not rows["original"].keys() <= data.keys()):
                raise ValueError("Missing cases")
            rows[mode] = data
            summary[mode] = counts(rows["original"], data)
            print(mode, summary[mode], flush=True)
    if any(v == "P" and rows["variable"][k] != "P" for k, v in rows["fixed"].items()):
        raise ValueError("Interval failed to contain fixed solution")
    path.mkdir(parents=True, exist_ok=False)
    with (path / "cases.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(HEAD)
        for k in sorted(rows["fixed"]):
            writer.writerow([*k, *(rows[m].get(k, "-") for m in MODES)])
    c = r["config"]
    allocation = mass_budget(c)["allocated_mass_kg"] + 2 * SPEC["allocation_kg_each_including_mount"]
    summary.update(
        {
            "allocated_kg": round(allocation, 3),
            "reserve_kg": round(c["gross_mass_kg"] - allocation, 3),
            "reserve_met": allocation <= c["gross_mass_kg"] * (1 - SPEC["required_reserve_fraction"]),
            "adopted": False,
            "hardware_motion_allowed": False,
            "fabrication_released": False,
            "hashes": {
                p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                for p in [DIR / "spec.json", Path(__file__), path / "cases.csv"]
            },
        }
    )
    (path / "results.json").write_text(json.dumps(summary, indent=2) + "\n")


def counts(ref, data):
    return dict(
        cases=len(data),
        nominal_rejected=sum(v != "P" for k, v in data.items() if k[-1] == 0),
        leg_loss_rejected=sum(v != "P" for k, v in data.items() if 1 <= k[-1] <= 6),
        roller_loss_rejected=sum(v != "P" for k, v in data.items() if k[-1] > 6),
        rescued=sum(v != "P" and data[k] == "P" for k, v in ref.items()),
        regressed=sum(v == "P" and data[k] != "P" for k, v in ref.items()),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    run(args.output, args.jobs)
