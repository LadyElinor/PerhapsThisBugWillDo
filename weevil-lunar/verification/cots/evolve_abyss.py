"""Abyss 02: local rail coupon, wheel-limb statics and prescribed motion index."""

import argparse
import copy
import csv
from functools import lru_cache
import gzip
import hashlib
import itertools
import json
import math
from pathlib import Path
import random
import sys

import numpy as np
from scipy.optimize import linprog
from scipy.spatial import ConvexHull

HERE = Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
import abyss as old
from models.cots_rover import ik, points, axes, nominal_feet, jacobian, gravity_torque_bound, skew, structural_checks

D = ROOT / "design/abyss_02"
SPEC = json.loads((D / "spec.json").read_text())
REF = tuple(SPEC["reference"])
FIELDS = tuple(SPEC["genes"])
P = math.hypot(300, 150)
E = 69000.0
RHO = 2.7e-6
ZERO = (0,) * 6
G, COM = old.G, old.COM


def elements(length, kind):
    # mm. Horizontal width out of plane, depth in bending plane.
    nodes = np.array([(i * length / 6, j * 34.0) for j in (0, 1) for i in range(7)])
    bars = [(i, i + 1, 12, 6) for i in range(14) if i % 7 < 6] + [(i, i + 7, 12, 6) for i in range(7)]
    for i in range(6):
        if kind == "zigzag":
            bars.append((i, i + 8, 10, 4) if i % 2 == 0 else (i + 7, i + 1, 10, 4))
        elif kind == "cross" or (kind == "paired" and i % 2 == 0):
            width = 20 if kind == "paired" else 10
            bars.extend([(i, i + 8, width, 4), (i + 7, i + 1, width, 4)])
    return nodes, bars


@lru_cache(None)
def rail(length, kind):
    # Fixed middle cross section, one loaded end at a time.
    if kind == "solid":
        L = length / 2
        inertia = 20 * 40**3 / 12
        return dict(kg=length * 800 * RHO, mm=P * L**3 / (3 * E * inertia), stress_MPa=P * L * 20 / inertia, euler=None)
    nodes, bars = elements(length, kind)
    K = np.zeros((42, 42))
    data = []
    mass = 0.15
    for i, j, b, h in bars:
        v = nodes[j] - nodes[i]
        L = np.linalg.norm(v)
        c, s = v / L
        T = np.kron(np.eye(2), [[c, s, 0], [-s, c, 0], [0, 0, 1]])
        A = b * h
        mass += A * L * RHO
        inertia = b * h**3 / 12
        a = E * A / L
        t = E * inertia / L**3
        B, F, H = 12 * t, 6 * t * L, 2 * t * L**2
        k = np.array(
            [
                [a, 0, 0, -a, 0, 0],
                [0, B, F, 0, -B, F],
                [0, F, 2 * H, 0, -F, H],
                [-a, 0, 0, a, 0, 0],
                [0, -B, -F, 0, B, -F],
                [0, F, H, 0, -F, 2 * H],
            ]
        )
        idx = np.r_[3 * i : 3 * i + 3, 3 * j : 3 * j + 3]
        K[np.ix_(idx, idx)] += T.T @ k @ T
        data.append((idx, k @ T, A, inertia, h, L))
    free = np.delete(np.arange(42), [9, 10, 11, 30, 31, 32])
    mm = stress = 0.0
    euler = math.inf
    for load in (1, 19):
        f = np.zeros(42)
        f[load] = -P
        u = np.zeros(42)
        u[free] = np.linalg.solve(K[np.ix_(free, free)], f[free])
        if np.linalg.norm((K @ u - f)[free]) > 1e-6:
            raise ValueError("rail balance")
        mm = max(mm, abs(u[load]))
        for idx, op, A, inertia, h, L in data:
            r = op @ u[idx]
            stress = max(stress, abs(r[0]) / A + max(abs(r[2]), abs(r[5])) * h / (2 * inertia))
            if r[0] > 1e-7:
                euler = min(euler, np.pi**2 * E * inertia / (L**2 * r[0]))
    return dict(kg=mass, mm=mm, stress_MPa=stress, euler=euler)


def design(gene):
    length, width, x, z, layout, reach, coxa, thigh, shank, kind, distal = gene
    c = copy.deepcopy(old.C)
    y = width / 2 + 60
    a = {"splayed": 30, "parallel": 0, "fan": 45}[layout]
    c.update(
        hips_xy_m=(np.array([[x, y], [0, y], [-x, y], [-x, -y], [0, -y], [x, -y]]) / 1000).tolist(),
        leg_azimuth_deg=[90 - a, 90, 90 + a, -90 - a, -90, -90 + a],
        hip_height_m=z / 1000,
        nominal_radial_reach_m=reach / 1000,
        coxa_m=coxa / 1000,
        femur_m=thigh / 1000,
        tibia_m=shank / 1000,
    )
    m = c["leg_mass_proxies"]
    m["at_pitch_kg"] += 0.30 + (0.25 - distal / 1000)
    m["at_knee_kg"] += 0.30 + distal / 1000
    r = rail(length, kind)
    frame = length * width * 3 * RHO + 2 * r["kg"] + 0.32
    tubes = 6 * (coxa + thigh + shank) * (25**2 - 21**2) * RHO + 0.30
    mass = old.BASE + 12 * 0.3 + 6 * 0.25 - 1.2 - 5 + frame + tubes
    st = structural_checks(c)
    bad = []
    if mass > 57:
        bad.append("reserve")
    if length / 2 - x < 45:
        bad.append("deck")
    if r["mm"] > 2 or r["stress_MPa"] > 120 or (r["euler"] is not None and r["euler"] < 2):
        bad.append("rail")
    if min(st["tube_yield_factor"], st["shaft_yield_factor"], st["bearing_static_capacity_ratio"]) < 2:
        bad.append("structure")
    return c, dict(gene=gene, kg=mass, frame_kg=frame, tube_kg=tubes, rail=r, structure=st, gates=bad)


def geometry(c, z):
    p = nominal_feet(c)
    p[:, 2] += np.array(z) / 1000
    q = np.array([ik(c, i, pt) for i, pt in enumerate(p)])
    pts = np.array([points(c, i, v) for i, v in enumerate(q)])
    contact = p - [0, 0, 0.055]
    arm = np.max(np.linalg.norm(contact[:, None, :] - pts[:, :3, :], axis=2)) + 0.04
    sep = min(np.linalg.norm(u[:2] - v[:2]) for u, v in itertools.combinations(contact, 2)) - 0.11
    if not np.allclose(pts[:, 3], p, atol=1e-10, rtol=0):
        raise ValueError("FK")
    return q, pts, contact, arm, sep


def kinematics(c, geom, g):
    q, pts, contact, _, _ = geom
    out = []
    m = c["leg_mass_proxies"]
    for i, v in enumerate(q):
        a = axes(c, i, v)
        h, b, k, f = pts[i]
        bias = np.zeros(3)
        for loc, key, count in [
            ((h + b) / 2, "at_coxa_mid_kg", 1),
            (b, "at_pitch_kg", 1),
            ((b + k) / 2, "at_thigh_mid_kg", 2),
            (k, "at_knee_kg", 2),
            ((k + f) / 2, "at_shank_mid_kg", 3),
            (f, "at_foot_kg", 3),
        ]:
            bias[:count] += (a[:count] * np.cross(loc - pts[i, :count], m[key] * g)).sum(1)
        gb = gravity_torque_bound(c, i, v, g)
        if np.any(abs(bias) > gb + 1e-8):
            raise ValueError("gravity")
        jt = jacobian(c, i, v).T + np.cross(a, [0, 0, -0.055])
        out.append((jt, gb, a, pts[i, :3], bias))
    return out


def check(contact, kin, gi, ci, lost, failed, axis):
    ids = [i for i in range(6) if i != lost]
    p = contact[ids]
    cm, g = COM[ci], G[gi]
    proj = p[:, :2] - p[:, 2:] * g[:2] / g[2]
    eqs = ConvexHull(proj).equations
    margin = -max(eqs[:, :2] @ (cm[:2] - cm[2] * g[:2] / g[2]) + eqs[:, 2])
    if margin < 0.04 - 1e-9:
        return "margin"
    w = 3 * len(ids)
    A = np.zeros((10 * len(ids), w))
    rhs = np.zeros(len(A))
    eq = np.zeros((6, w))
    for j, i in enumerate(ids):
        sl = slice(3 * j, 3 * j + 3)
        eq[:3, sl] = np.eye(3)
        eq[3:, sl] = skew(p[j] - cm)
        start = 10 * j
        A[start : start + 4, sl] = [[-1, -1, -0.5], [-1, 1, -0.5], [1, -1, -0.5], [1, 1, -0.5]]
        jt, gb, a, o, bias = kin[i]
        lim = 43.2 - gb
        shift = np.zeros(3)
        if failed == i:
            lim[axis] = 20 if axis == 2 else 0
            shift[axis] = bias[axis]
        A[start + 4 : start + 7, sl] = jt
        A[start + 7 : start + 10, sl] = -jt
        rhs[start + 4 : start + 7] = lim - shift
        rhs[start + 7 : start + 10] = lim + shift
    res = linprog(
        np.zeros(w),
        A,
        rhs,
        eq,
        np.r_[-60 * g, np.zeros(3)],
        bounds=[(-3 / 0.055, 3 / 0.055), (None, None), (20, 300)] * len(ids),
        method="highs",
    )
    if res.status == 2:
        return "force"
    if not res.success or not np.isfinite(res.x).all():
        raise ValueError(res.message)
    f = res.x.reshape(-1, 3)
    if max(np.linalg.norm(f.sum(0) + 60 * g), np.linalg.norm(np.cross(p - cm, f).sum(0))) > 1e-6:
        raise ValueError("wrench")
    for i, pt, u in zip(ids, p, f):
        if abs(u[0]) * 0.055 > 3 + 1e-7 or abs(u[:2]).sum() > 0.5 * u[2] + 1e-7 or not 20 - 1e-7 <= u[2] <= 300 + 1e-7:
            raise ValueError("reaction")
        _, gb, a, o, bias = kin[i]
        tau = (np.cross(pt - o, u) * a).sum(1)
        demand = abs(tau) + gb
        if i == failed:
            if abs(tau[axis] + bias[axis]) > (20 if axis == 2 else 0) + 1e-7:
                raise ValueError("failed joint")
            demand[axis] = 0
        if max(demand) > 43.2 + 1e-7:
            raise ValueError("moment")
    return "pass"


def profiles(held=False):
    levels = {"level": ZERO}
    for i in range(6):
        for sign in (-1, 1):
            z = list(ZERO)
            z[i] = sign * (25 if held else 12)
            levels[f"wheel{i + 1}_{z[i]}"] = tuple(z)
    if held:
        for i in range(3):
            for sign in (-1, 1):
                z = list(ZERO)
                z[i] = sign * 18
                z[i + 3] = -sign * 18
                levels[f"cross{i + 1}_{sign}"] = tuple(z)
        levels["alternating"] = (20, -20, 20, -20, 20, -20)
        levels["inverse"] = tuple(-x for x in levels["alternating"])
    return levels


def path_metrics(c, held):
    geoms = {}
    errors = {}
    for name, z in profiles(held).items():
        try:
            v = geometry(c, z)
        except ValueError as err:
            if "Foot target" not in str(err):
                raise
            errors[name] = "ik"
            continue
        geoms[name] = v
        if v[3] > 0.40000001:
            errors[name] = "arm"
        if v[4] < 0.02:
            errors[name] = "gap"
    if len(geoms) != len(profiles(held)):
        return geoms, errors, None
    angular = 2 * sum(np.abs(v[0][:, 1:] - geoms["level"][0][:, 1:]).sum() for v in geoms.values())
    # Each trace is a sequence of excursions from the neutral pose and back.
    roll = 60 * 9.80665 * 0.04
    return (
        geoms,
        errors,
        dict(
            rad=angular,
            peak_arm_mm=max(v[3] for v in geoms.values()) * 1000,
            drive_J=[(roll + t * angular) / 0.70 for t in (5, 15, 30)],
            aux_J=110 / 0.05,
            minimum_serial_s=2 * sum(np.max(abs(v[0] - geoms["level"][0])) for v in geoms.values()) / 0.3,
        ),
    )


def score(gene):
    c, record = design(gene)
    poses, errors, metric = path_metrics(c, False)
    record.update(work=metric, invalid=errors)
    if errors:
        record["gates"].append("path")
    failures = 0
    tests = 0
    for name, geom in poses.items():
        if name in errors:
            continue
        for gi in range(9) if name == "level" else [0]:
            kin = kinematics(c, geom, G[gi])
            cases = [(ci, -1, -1, 0) for ci in (range(4) if name == "level" else [3])]
            if name == "level" and gi:
                for g0, ci, lost, failed in ((2, 3, 0, 3), (4, 1, 2, 5), (6, 0, 3, 0), (8, 2, 5, 2)):
                    if (gi - g0) % 8 in (0, 1, 7):
                        cases.append((ci, lost, failed, 1))
            for case in cases:
                failures += check(geom[2], kin, gi, *case) != "pass"
                tests += 1
    if failures or tests != 60:
        record["gates"].append("force_or_coverage")
    record.update(rejected=failures, solved=tests)
    return record


def order(v):
    return (
        len(v["gates"]),
        60 - v["solved"] + v["rejected"],
        v["work"]["drive_J"][1] if v["work"] else math.inf,
        v["kg"],
        v["gene"],
    )


def search(path, jobs):
    from concurrent.futures import ProcessPoolExecutor

    options = list(SPEC["genes"].values())
    rng = random.Random(SPEC["seed"])
    pop = [REF, (620, 400, 240, 265, "splayed", 170, 100, 160, 200, "zigzag", 50)]
    pop.extend(tuple(rng.choice(a) for a in options) for _ in range(19))
    seen = {}
    trace = []
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        for gen in range(8):
            new = list(dict.fromkeys(g for g in pop if g not in seen))
            for v in pool.map(score, new):
                seen[v["gene"]] = dict(v, generation=gen)
            best = sorted(seen.values(), key=order)[:5]
            trace.append([r["gene"] for r in best])
            print(
                gen,
                len(seen),
                sum(not r["gates"] for r in seen.values()),
                best[0]["gene"],
                best[0]["gates"],
                flush=True,
            )
            pop = []
            for _ in range(15):
                child = list(rng.choice(best)["gene"])
                for j in rng.sample(range(len(options)), rng.randint(1, 3)):
                    child[j] = rng.choice([x for x in options[j] if x != child[j]])
                pop.append(tuple(child))
    eligible = sorted((r for r in seen.values() if not r["gates"]), key=order)
    chosen = []
    if eligible:
        chosen.append(eligible[0]["gene"])
        if len(eligible) > 1:
            chosen.append(min(eligible[1:], key=lambda r: (r["rail"]["mm"], r["kg"], order(r)))["gene"])
    record = {"elites": trace, "visited": list(seen.values()), "eligible": len(eligible), "selected": chosen}
    (path / "search.json").write_text(json.dumps(record, indent=2, allow_nan=False) + "\n")
    return chosen


def cases(full):
    for gi, ci in itertools.product(range(9), range(4)):
        for lost in range(-1, 6) if full else [-1]:
            yield gi, ci, lost, -1, 0
            if full:
                for i, a in old.LOCKS:
                    if i != lost:
                        yield gi, ci, lost, i, a


def replay(task):
    label, gene, name, full = task
    c, _ = design(gene)
    poses, errors, _ = path_metrics(c, True)
    rows = []
    kin = {}
    for gi, ci, lost, i, a in cases(full):
        if name in errors:
            status = errors[name]
        else:
            geom = poses[name]
            if gi not in kin:
                kin[gi] = kinematics(c, geom, G[gi])
            status = check(geom[2], kin[gi], gi, ci, lost, i, a)
        rows.append((label, name, gi, ci, lost + 1, i + 1, a, status))
    if len(rows) != (2844 if full else 36):
        raise ValueError("partial replay")
    return rows


def challenge(path, chosen, jobs):
    from concurrent.futures import ProcessPoolExecutor
    from collections import Counter

    record = {}
    tasks = []
    for label, gene in zip(["reference", "work", "stiffness"], [REF] + chosen):
        c, row = design(gene)
        _, errors, metric = path_metrics(c, True)
        record[label] = dict(row, challenge_work=metric, invalid=errors, results={})
        for name in profiles(True):
            if label == "reference" and name != "level":
                continue
            tasks.append((label, gene, name, name in ("level", "alternating")))
    control = {}
    with gzip.open(old.DIR / "run/location.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            if r["knee_g"] == "200":
                key = tuple(int(r[k]) for k in ("gravity", "corner", "lost", "failed_leg", "joint"))
                control[key] = r["result"]
    if len(control) != 2592:
        raise ValueError("prior coverage")
    with ProcessPoolExecutor(max_workers=jobs) as pool, (path / "ledger.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["layout", "profile", "gravity", "corner", "lost", "failed_leg", "axis", "result"])
        for rows in pool.map(replay, tasks):
            label, name = rows[0][:2]
            counts = Counter()
            for _, _, g, c, lost, leg, axis, status in rows:
                if label == "reference":
                    expected = control.pop((g, c, lost, leg, axis)) if leg else "pass"
                    if status != expected:
                        raise ValueError("prior status drift")
                counts[status] += 1
            writer.writerows(rows)
            record[label]["results"][name] = counts
    if control:
        raise ValueError("omitted prior")
    return record


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def run(path, jobs):
    for name, h in SPEC["hashes"].items():
        if digest(ROOT / name) != h:
            raise ValueError(name)
    path.mkdir(parents=True, exist_ok=False)
    chosen = search(path, jobs)
    results = challenge(path, chosen, jobs)
    out = {
        "designs": results,
        "hardware_release": False,
        "rail_controls_620mm": {k: rail(620, k) for k in SPEC["genes"]["rail"]},
        "profiles_mm": profiles(True),
        "hashes": {
            p.name: digest(p)
            for p in [HERE, D / "spec.json", old.DIR / "run/location.csv.gz", path / "search.json", path / "ledger.csv"]
        },
    }
    (path / "results.json").write_text(json.dumps(out, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--jobs", type=int, default=2)
    args = ap.parse_args()
    run(args.output, args.jobs)
