"""Exploratory static comparison; no controller or release path."""

import argparse
import csv
import hashlib
import itertools
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import sys

import numpy as np
from scipy.optimize import linprog

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from screen_support_pair import inputs, solve
from models.cots_rover import (
    gait_samples,
    nominal_feet,
    ik,
    axes,
    points,
    jacobian,
    gravity_torque_bound,
    skew,
    support_margin,
    mass_budget,
)

DIR = ROOT / "design/mobility_01"
S = json.loads((DIR / "spec.json").read_text())
MODES = ("reference", "eight", "six_fixed", "six_variable", "four_fixed", "four_variable", "braked", "free")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def setup(mode):
    c = inputs()["config"]
    if mode == "eight":
        side = [[x, 0.26] for x in [0.27, 0.09, -0.09, -0.27]]
        c["hips_xy_m"] = side + [[x, -y] for x, y in side[::-1]]
        c["leg_azimuth_deg"] = [60, 90, 90, 120, -120, -90, -90, -60]
    elif mode.startswith("four"):
        for key in ("hips_xy_m", "leg_azimuth_deg"):
            c[key] = [c[key][i] for i in (0, 2, 3, 5)]
    elif mode in ("braked", "free"):
        c["leg_mass_proxies"]["at_foot_kg"] += S["wheel_kg"] - bom()["PAD"]
    return c


def poses(c, mode):
    n = len(c["hips_xy_m"])
    if mode in ("braked", "free"):
        yield nominal_feet(c), tuple(range(n))
    elif n == 6:
        for _, p, stance in gait_samples(c, 4):
            yield p, stance
    else:
        order = S["eight_order_zero_based"] if n == 8 else [0, 2, 1, 3]
        length = c["screening"]["step_length_m"]
        for phase, lifted in enumerate(order):
            for t in np.linspace(0, 1, 5):
                t = t**3 * (10 - 15 * t + 6 * t * t)
                p = nominal_feet(c)
                for rank, i in enumerate(order):
                    future = (rank - phase) % n
                    p[i, 0] += length * ((future - t) / (n - 1) - 0.5 if future else t - 0.5)
                p[lifted, 2] += c["screening"]["step_height_m"] * np.sin(np.pi * t) ** 2
                yield p, tuple(i for i in range(n) if i != lifted)


def environments(c):
    a = np.deg2rad(5)
    scale = c["earth_gravity_m_s2"] * c["screening"]["load_factor"]
    gs = [[0, 0, -1]] + [[np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), -np.cos(a)] for t in np.arange(8) * np.pi / 4]
    x, y = c["com_uncertainty_xy_m"]
    coms = [np.array(c["com_m"]) + [u, v, 0] for u, v in itertools.product((-x, x), (-y, y))]
    return scale * np.array(gs), coms


def joint_limits(torque, gb, unpowered):
    # Optimistic upper bound on contact torque cancelable by gravity alone.
    return np.array([torque - gb[0], gb[1], gb[2]]) if unpowered else torque - gb


def wheel(c, p, active, com, g, kin, brake, opened=-1, unpowered=False):
    # Axle parallel to y. Brake reacts the ground force at the rim.
    r = c["foot_pivot_height_m"]
    contacts = p[list(active)] - [0, 0, r]
    s = c["screening"]
    if support_margin(contacts, com, g) < s["support_margin_required_m"] - 1e-9:
        return "M"
    torque = c["actuator"]["design_torque_limit_nm"]
    mu = s["friction_coefficient_assumption"]
    cap = s["normal_force_limit_n"]
    lo = S["wheel_min_n"]
    w = 3 * len(active)
    eq = np.zeros((6, w))
    rows, rhs = [], []
    for j, i in enumerate(active):
        sl = slice(3 * j, 3 * j + 3)
        eq[:3, sl] = np.eye(3)
        eq[3:, sl] = skew(contacts[j] - com)
        jt, gb, q = kin[i]
        for u, v in itertools.product((-1, 1), repeat=2):
            row = np.zeros(w)
            row[sl] = (u, v, -mu)
            rows.append(row)
            rhs.append(0.0)
        for sign in (-1, 1):
            mat = np.zeros((3, w))
            mat[:, sl] = sign * jt
            rows.extend(mat)
            rhs.extend(joint_limits(torque, gb, unpowered))
    limits = []
    for i in active:
        capacity = 0 if i == opened else brake / r
        limits.extend([(-capacity, capacity), (None, None), (lo, cap)])
    res = linprog(
        np.zeros(w), rows, rhs, eq, np.r_[-c["gross_mass_kg"] * g, np.zeros(3)], bounds=limits, method="highs"
    )
    if res.status == 2:
        return "W"
    if not res.success or not np.isfinite(res.x).all():
        raise ValueError(res.message)
    f = res.x.reshape(-1, 3)
    if (
        np.linalg.norm(f.sum(axis=0) + c["gross_mass_kg"] * g) > 1e-6
        or np.linalg.norm(np.cross(contacts - com, f).sum(axis=0)) > 1e-6
    ):
        raise ValueError("wheel residual")
    for i, pt, force in zip(active, contacts, f):
        _, gb, q = kin[i]
        # Direct moment projection, independent of matrix assembly.
        moments = np.cross(pt - points(c, i, q)[:3], force)
        tau = (moments * axes(c, i, q)).sum(axis=1)
        if (
            not lo - 1e-7 <= force[2] <= cap + 1e-7
            or np.abs(force[:2]).sum() > mu * force[2] + 1e-7
            or abs(force[0]) * r > (0 if i == opened else brake) + 1e-7
            or np.any(abs(tau) > joint_limits(torque, gb, unpowered) + 1e-7)
        ):
            raise ValueError("wheel constraint")
    return "P"


def evaluate(task):
    mode, k = task
    c = setup(mode)
    gs, coms = environments(c)
    p, stance = list(poses(c, mode))[k]
    n = len(p)
    wheeled = mode in ("braked", "free")
    radius = c["foot_pivot_height_m"]
    extra = {n + i: np.array([x, y, radius]) for i, (x, y) in enumerate(S["roller_xy_m"])} if "_" in mode else {}
    bounds = (S["fixed_n"],) * 2 if mode.endswith("fixed") else tuple(S["independent_n"])
    qs = [ik(c, i, pt) for i, pt in enumerate(p)]
    lever = max(np.linalg.norm(p[i] - a) + 0.04 for i, q in enumerate(qs) for a in points(c, i, q)[:3])
    gap = min(np.linalg.norm(a[:2] - b[:2]) for a, b in itertools.combinations(p, 2)) - 2 * c["foot_radius_m"]
    data = {}
    for gi, g in enumerate(gs):
        kin = {}
        for i in stance:
            q = qs[i]
            jt = jacobian(c, i, q).T
            gb = gravity_torque_bound(c, i, q, g)
            if wheeled:
                jt = jt + np.cross(axes(c, i, q), [0, 0, -radius])
                kin[i] = (jt, gb, q)
            else:
                kin[i] = (jt, gb)
        for ci, com in enumerate(coms):
            for lost in (-1, *stance, *extra):
                active = tuple(i for i in stance if i != lost)
                if wheeled:
                    v = wheel(c, p, active, com, g, kin, S["brake_nm"][mode == "free"])
                else:
                    contacts = [a for i, a in extra.items() if i != lost]
                    v, _ = solve(c, p, active, contacts, com, g, kin, bounds)
                data[k, ci, gi, lost + 1] = v
    return data, lever, gap


def bom():
    with (ROOT / "design/cots_v1/bom.csv").open() as f:
        return {r["id"]: float(r["unit_mass_budget_kg"]) for r in csv.DictReader(f)}


def budgets():
    c = setup("reference")
    b = bom()
    guides = json.loads((ROOT / "design/cots_v1_2/spec.json").read_text())
    start = mass_budget(c)["allocated_mass_kg"] + 4 * (guides["guide_budget_kg_each"] - b["GUIDE"])
    axis = sum(b[key] for key in ("ACT", "HOME", "CARRIER", "HUB", "SHAFT")) + 2 * b["BRG"]
    leg = 3 * axis + b["FT"] + b["FTIF"] + b["PAD"]
    ceiling = c["gross_mass_kg"] * (1 - c["minimum_mass_reserve_fraction"])
    wheelbase = start - 6 * b["PAD"]
    rigid = wheelbase - 6 * (axis - S["yaw_replacement_kg"])
    costs = {
        "guide_base": start,
        "eight": start + 2 * leg + S["additional_tubes_kg"],
        "six_rollers": start + 4 * S["roller_kg"],
        "four_rollers": start - 2 * leg + 4 * S["roller_kg"],
        "wheels": wheelbase + 6 * S["wheel_kg"],
        "wheels_rigid_yaw": rigid + 6 * S["wheel_kg"],
    }
    return {
        k: {"allocated_kg": round(v, 3), "headroom_after_reserve_kg": round(ceiling - v, 3)} for k, v in costs.items()
    }


def followup(path, prev):
    study = json.loads((DIR / "followup.json").read_text())
    c = setup("braked")
    gs, coms = environments(c)
    out = {}
    with (path / "diagnostics.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["reach_mm", "mode", "corner", "gravity", "lost", "open_brake", "status"])
        for reach in (c["nominal_radial_reach_m"], study["reach_m"]):
            short = reach == study["reach_m"]
            c["nominal_radial_reach_m"] = reach
            p = nominal_feet(c)
            q = [ik(c, i, pt) for i, pt in enumerate(p)]
            ground = p - [0, 0, c["foot_pivot_height_m"]]
            lever = (
                max(np.linalg.norm(ground[i] - a) for i in range(6) for a in points(c, i, q[i])[:3])
                + study["allowance_m"]
            )
            rows = {}
            for gi, g in enumerate(gs):
                kin = {
                    i: (
                        jacobian(c, i, x).T + np.cross(axes(c, i, x), ground[i] - p[i]),
                        gravity_torque_bound(c, i, x, g),
                        x,
                    )
                    for i, x in enumerate(q)
                }
                for ci, com in enumerate(coms):
                    for lost in range(-1, 6):
                        active = tuple(i for i in range(6) if i != lost)
                        trials = [("braked", -1), ("free", -1)]
                        if short:
                            trials.extend([("no_joint_hold", -1)] + [("open", i) for i in active])
                        for mode, opened in trials:
                            v = wheel(
                                c,
                                p,
                                active,
                                com,
                                g,
                                kin,
                                S["brake_nm"][mode == "free"],
                                opened,
                                mode == "no_joint_hold",
                            )
                            if not short and v != prev[mode][0, ci, gi, lost + 1]:
                                raise ValueError("neutral mismatch")
                            if mode == "free" and gi in (1, 2, 4, 5, 6, 8) and v == "P":
                                raise ValueError("no longitudinal restraint")
                            group = mode + ("_nominal" if lost == -1 else "_loss")
                            rows.setdefault(group, []).append(v)
                            writer.writerow([round(1000 * reach), mode, ci, gi, lost + 1, opened + 1, v])
            if sum(map(len, rows.values())) != (2052 if short else 504):
                raise ValueError("diagnostic coverage")
            out[str(round(1000 * reach))] = {
                "max_ground_arm_mm": round(1000 * lever, 4),
                "arm_ok": bool(lever <= c["structure"]["shaft_load_eccentricity_m"]),
                "joint_deg": np.round(np.rad2deg(q[0]), 4).tolist(),
                "cases": {k: {v: vs.count(v) for v in "PMW"} for k, vs in rows.items()},
            }
    return out


def run(path, jobs):
    for name, h in S["inputs"].items():
        if digest(ROOT / name) != h:
            raise ValueError(name)
    with (ROOT / "design/support_pair_01/run/cases.csv").open() as f:
        ref = {
            (5 * int(r["phase"]) + int(r["sample"]), int(r["corner"]), int(r["gravity"]), int(r["lost"])): r["original"]
            for r in csv.DictReader(f)
            if r["original"] != "-"
        }
    all_data = {}
    report = {}
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        for mode in MODES:
            c = setup(mode)
            n = len(c["hips_xy_m"])
            count = len(list(poses(c, mode)))
            data = {}
            arm = 0.0
            gap = np.inf
            for part, a, b in pool.map(evaluate, [(mode, i) for i in range(count)]):
                data.update(part)
                arm = max(a, arm)
                gap = min(gap, b)
            expected = count * 36 * (n + int(count == 1) + 4 * int("_" in mode))
            if len(data) != expected or (mode == "reference" and (data != ref or len(ref) != 6480)):
                raise ValueError("coverage or replay mismatch")
            if mode.endswith("variable"):
                other = mode.replace("variable", "fixed")
                if any(v == "P" and data[k] != "P" for k, v in all_data[other].items()):
                    raise ValueError("relaxation regressed")
            if mode == "free" and any(
                (v == "P" and all_data["braked"][k] != "P") or (k[2] in (1, 2, 4, 5, 6, 8) and v == "P")
                for k, v in data.items()
            ):
                raise ValueError("free wheel control")
            all_data[mode] = data
            out = {
                "poses": count,
                "max_ankle_arm_mm": round(1000 * arm, 4),
                "min_pad_gap_mm": round(1000 * gap, 4) if count > 1 else None,
            }
            for j, name in enumerate(("nominal", "limb_loss", "roller_loss")):
                vals = [v for k, v in data.items() if (0 if k[-1] == 0 else 1 if k[-1] <= n else 2) == j]
                out[name] = {v: vals.count(v) for v in "PMW"}
            report[mode] = out
            print(mode, out, flush=True)
    path.mkdir(parents=True, exist_ok=False)
    ledger = path / "cases.csv"
    with ledger.open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["mode", "pose", "corner", "gravity", "lost", "status"])
        for mode, d in all_data.items():
            writer.writerows([mode, *k, v] for k, v in sorted(d.items()))
    results = {
        "costs": budgets(),
        "wheel_followup": followup(path, all_data),
        "statics": report,
        "hardware_release": False,
        "sha256": {
            p.name: digest(p)
            for p in (Path(__file__), DIR / "spec.json", DIR / "followup.json", path / "diagnostics.csv", ledger)
        },
    }
    (path / "results.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results["costs"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    run(args.output, args.jobs)
