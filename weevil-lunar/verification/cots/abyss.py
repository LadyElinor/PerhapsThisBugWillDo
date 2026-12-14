"""Abyss 01: stationary linearized screens; no command or release path."""

from pathlib import Path
import argparse
import csv
import hashlib
import itertools
import json
import random
import sys
from collections import Counter

import numpy as np
from scipy.optimize import linprog
from scipy.spatial import ConvexHull

HERE = Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
import mobility_trade as prev
from models.cots_rover import axes, points, ik, nominal_feet, gravity_torque_bound, support_margin, skew, jacobian

DIR = ROOT / "design/abyss_01"
S = json.loads((DIR / "spec.json").read_text())
C = prev.setup("braked")
C["nominal_radial_reach_m"] = 0.19
G, COM = prev.environments(C)
COM = np.array(COM)
BASE = prev.budgets()["wheels_rigid_yaw"]["allocated_kg"]
WHEEL = nominal_feet(C)
GROUND = WHEEL - [0, 0, 0.055]
R = GROUND.copy()
R[:, 1] = np.sign(R[:, 1]) * 0.43
LOCKS = tuple(itertools.product(range(6), (1, 2)))


def wheel_case(g, cm, ids, kin, mode, broken=None, exact=False, locks=None, secondary=0.0):
    rocker = mode == "rocker"
    optimize = locks == "minimax" or secondary == "minimax"
    backup_rows = []
    pts = (R if rocker else GROUND)[list(ids)]
    if support_margin(pts, cm, g) < 0.04 - 1e-9:
        return "margin"
    w = 3 * len(ids)
    eq = np.zeros((9 if rocker else 6, w))
    A = []
    b = []
    limits = []
    for j, i in enumerate(ids):
        x, y, z = pts[j]
        sl = slice(3 * j, 3 * j + 3)
        eq[:3, sl] = np.eye(3)
        eq[3:6, sl] = skew(pts[j] - cm)
        for sx, sy in itertools.product((-1, 1), repeat=2):
            row = np.zeros(w)
            row[sl] = (sx, sy, -0.5)
            A.append(row)
            b.append(0.0)
        if rocker:
            # y component of (contact - pivot) cross F.
            if i in (1, 2, 3, 4):
                eq[6 + int(y < 0), sl] = (-0.110, 0, -(x + 0.1675))
            eq[8, sl] = np.sign(y) * np.array([-0.220, 0, -x])
        else:
            jt, gb, _, _, *added = kin[i]
            bias = np.zeros(3)
            lim = 43.2 - gb
            for a in (1, 2):
                if mode == "free" or (mode == "knee" and a == 1) or (mode == "pitch" and a == 2) or broken == (i, a):
                    lim[a] = 0 if exact else gb[a]
                    if a == 2 and broken == (i, 2) and secondary:
                        if secondary == "minimax":
                            backup_rows = [len(A) + 2, len(A) + 5]
                        else:
                            lim[a] = secondary
                    if exact:
                        bias[a] = added[0][a]
            limits.append((lim, bias))
            for sign in (-1, 1):
                mat = np.zeros((3, w))
                mat[:, sl] = sign * jt
                A.extend(mat)
                b.extend(lim - sign * bias)
    rhs = np.r_[-60 * g, np.zeros(len(eq) - 3)]
    bounds = [(-3 / 0.055, 3 / 0.055), (None, None), (20, 300)] * len(ids)
    if locks is not None:
        for row in eq[6:]:
            for sign in (-1, 1):
                A.append(row * sign)
        eq, rhs = eq[:6], rhs[:6]
        if optimize:
            A = np.pad(np.array(A), ((0, 0), (0, 1)))
            A[-6:, -1] = -1
            b.extend([0.0] * 6)
            bounds.append((0, None))
            eq = np.pad(eq, ((0, 0), (0, 1)))
        else:
            b.extend(np.repeat(locks, 2))
    if backup_rows:
        A = np.pad(np.array(A), ((0, 0), (0, 1)))
        A[backup_rows, -1] = -1
        eq = np.pad(eq, ((0, 0), (0, 1)))
        bounds.append((0, None))
    cost = np.zeros(len(bounds))
    if optimize:
        cost[-1] = 1
    res = linprog(cost, A, b, eq, rhs, bounds=bounds, method="highs")
    if res.status == 2:
        return "force"
    if not res.success or not np.isfinite(res.x).all():
        raise ValueError(res.message)
    f = res.x[:w].reshape(-1, 3)
    if max(np.linalg.norm(f.sum(0) + 60 * g), np.linalg.norm(np.cross(pts - cm, f).sum(0))) > 1e-6:
        raise ValueError("wrench")
    if (
        np.max(abs(f[:, 0])) * 0.055 > 3 + 1e-7
        or np.max(np.abs(f[:, :2]).sum(1) - 0.5 * f[:, 2]) > 1e-7
        or min(f[:, 2]) < 20 - 1e-7
        or max(f[:, 2]) > 300 + 1e-7
    ):
        raise ValueError("wheel force")
    if rocker:
        moments = []
        caps = [res.x[-1]] * 3 if optimize else (locks or [0.0] * 3)
        for sign in (1, -1):
            side = pts[:, 1] * sign > 0
            rear = side & (pts[:, 0] < 0.1)
            if abs(np.cross(pts[rear] - [-0.1675, sign * 0.43, 0.11], f[rear]).sum(0)[1]) > caps[int(sign < 0)] + 1e-6:
                raise ValueError("bogie")
            moments.append(np.cross(pts[side] - [0, sign * 0.43, 0.22], f[side]).sum(0)[1])
        if abs(moments[0] - moments[1]) > caps[2] + 1e-6:
            raise ValueError("differential")
    else:
        for j, i in enumerate(ids):
            _, _, a, p, *_ = kin[i]
            tau = (a * np.cross(pts[j] - p, f[j])).sum(1)
            lim, bias = limits[j]
            if backup_rows and broken == (i, 2):
                lim[2] = res.x[-1]
            if np.any(abs(tau + bias) > lim + 1e-7):
                raise ValueError("lock moment")
    return float(res.x[-1]) if optimize else "pass"


def wheel_study(path):
    counts = {}
    old = json.loads((prev.DIR / "run/results.json").read_text())["wheel_followup"]["190"]["cases"]
    with (path / "wheels.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["mode", "g", "corner", "lost", "failed_leg", "failed_joint", "result"])
        for gi, g in enumerate(G):
            kin = {}
            for i, pt in enumerate(WHEEL):
                q = ik(C, i, pt)
                a = axes(C, i, q)
                kin[i] = (
                    jacobian(C, i, q).T + np.cross(a, [0, 0, -0.055]),
                    gravity_torque_bound(C, i, q, g),
                    a,
                    points(C, i, q)[:3],
                )
            for ci, cm in enumerate(COM):
                for lost in range(-1, 6):
                    ids = tuple(i for i in range(6) if i != lost)
                    tests = [(m, None) for m in ("free", "pitch", "knee", "both", "rocker")]
                    tests.extend(("one_failed", lock) for lock in LOCKS if lock[0] != lost)
                    for mode, broken in tests:
                        v = wheel_case(g, cm, ids, kin, mode, broken)
                        key = mode + ("_nominal" if lost < 0 else "_loss")
                        counts.setdefault(key, Counter())[v] += 1
                        i, a = broken or (-1, 0)
                        writer.writerow([mode, gi, ci, lost + 1, i + 1, a, v])
    for m, k in (("free", "no_joint_hold"), ("both", "braked")):
        for suffix in ("_nominal", "_loss"):
            r = counts[m + suffix]
            if r["pass"] != old[k + suffix]["P"] or sum(r.values()) != sum(old[k + suffix].values()):
                raise ValueError("mobility replay")
    if sum(sum(x.values()) for x in counts.values()) != 3852:
        raise ValueError("wheel coverage")
    return counts


def articulation():
    # Under small rotation: z along a link is affine in x.
    a = np.c_[np.ones(6), R[:, :2]]
    data = []
    for i in range(6):
        for h in (-30, 30):
            z = np.zeros(6)
            z[i] = h
            rigid = a @ np.linalg.lstsq(a, z, rcond=None)[0]
            sides = []
            for front, mid, rear in ((0, 1, 2), (5, 4, 3)):
                bogie = (z[mid] + z[rear]) / 2
                slope = (z[front] - bogie) / 502.5
                sides.append((bogie + 167.5 * slope, slope, (z[mid] - z[rear]) / 335))
            left, right = np.array(sides)
            data.append(
                dict(
                    wheel=i + 1,
                    step_mm=h,
                    rigid_max_residual_mm=float(max(abs(z - rigid))),
                    body_heave_mm=(left[0] + right[0]) / 2,
                    roll_rad=(left[0] - right[0]) / 860,
                    pitch_slope=(left[1] + right[1]) / 2,
                    peak_bogie_relative_rad=max(abs(u[2] - u[1]) for u in sides),
                )
            )
    return data


def footprint(n, x, y):
    if n == 3:
        return np.array([[x, y], [x, -y], [-x, 0.0]], dtype=float)
    side = np.linspace(x, -x, n // 2)
    return np.array([(u, y) for u in side] + [(u, -y) for u in side[::-1]])


def terrains(n, challenge):
    if not challenge:
        yield "flat", np.zeros(n)
    h = 20 if challenge else 10
    for i in range(n):
        for sign in (-1, 1):
            z = np.zeros(n)
            z[i] = sign * h
            yield f"{i + 1}:{sign * h}", z
    if challenge:
        for i in range(n // 2):
            for sign in (-1, 1):
                z = np.zeros(n)
                z[i] = 15 * sign
                z[i + n // 2] = -15 * sign
                yield f"{i + 1}&{i + n // 2 + 1}:{sign * 15}", z


def shoes(gene, challenge=False, writer=None):
    n, x, y, k = gene
    xy = footprint(n, x, y)
    if min(np.linalg.norm(a - b) for a, b in itertools.combinations(xy, 2)) < 110 - 1e-8:
        raise ValueError("spacing")
    mass = round(BASE + 0.4 + 0.65 * n, 3)
    # Flat nominal COM 310 mm after the mean static compression at the sizing load.
    w = -60 * G[:, 2]
    t = G[:, :2] / G[:, 2, None]
    z0 = 310 + w / (n * k)
    target = np.ones((9, 4, 3))
    target[:, :, 1:] = COM[None, :, :2] * 1000 - z0[:, None, None] * t[:, None, :]
    target *= w[:, None, None]
    summary = {"gene": gene, "kg": mass, "peak_N": 0.0, "peak_accepted_N": 0.0}
    groups = {name: Counter() for name in ("nominal", "loss")}
    reasons = ("pass", "margin", "unloaded", "overload", "travel", "tilt")
    for lost in range(-1, n):
        ids = [i for i in range(n) if i != lost]
        q = np.c_[np.ones(len(ids)), xy[ids]]
        degenerate = np.linalg.matrix_rank(q) < 3
        group = groups["nominal" if lost < 0 else "loss"]
        if not degenerate:
            hull = ConvexHull(q[:, 1:]).equations
        for terrain, heights in terrains(n, challenge):
            z = heights[ids]
            if degenerate:
                verdict = np.ones((9, 4), dtype=int)
            else:
                # Project every contact along gravity onto z=0. Force is parallel to -g.
                proj = q[None, :, 1:] - t[:, None, :] * z[None, :, None]
                b = np.ones((9, 3, len(ids)))
                b[:, 1:, :] = proj.transpose(0, 2, 1)
                mat = k * b @ q
                mat[:, 1:, 0] -= w[:, None] * t
                rhs = target - (k * b @ z)[:, None, :]
                plane = np.linalg.solve(mat, rhs.transpose(0, 2, 1)).transpose(0, 2, 1)
                d = plane @ q.T + z
                f = k * d
                center = COM[None, :, :2] * 1000 - (z0[:, None] - plane[:, :, 0])[:, :, None] * t[:, None, :]
                # Bound motion of the hull; evaluate exact projected hull near the threshold.
                margin = -(center @ hull[:, :2].T + hull[:, 2]).max(axis=2)
                for gi in np.where(
                    (abs(margin - 40) <= np.linalg.norm(t, axis=1)[:, None] * max(abs(z)) + 1e-7).any(axis=1)
                )[0]:
                    eq = ConvexHull(proj[gi]).equations
                    margin[gi] = -(center[gi] @ eq[:, :2].T + eq[:, 2]).max(axis=1)
                if not np.isfinite(f).all():
                    raise ValueError("spring reactions")
                high = f.max(axis=2)
                summary["peak_N"] = max(summary["peak_N"], float(high.max()))
                verdict = np.select(
                    [
                        margin < 40 - 1e-7,
                        f.min(axis=2) < 20 - 1e-7,
                        high > 300 + 1e-7,
                        d.max(axis=2) > 50 + 1e-7,
                        np.linalg.norm(plane[:, :, 1:], axis=2) > np.tan(np.deg2rad(5)) + 1e-10,
                    ],
                    [1, 2, 3, 4, 5],
                    default=0,
                )
                ok = verdict == 0
                if ok.any():
                    summary["peak_accepted_N"] = max(summary["peak_accepted_N"], float(high[ok].max()))
                    # Reconstruct physical 3-D forces and moments in SI units.
                    ii, jj = np.where(ok)
                    forces = f[ii, jj, :, None] * np.c_[t, np.ones(9)][ii, None, :]
                    cm = COM[jj].copy()
                    cm[:, 2] = (z0[ii] - plane[ii, jj, 0]) / 1000
                    lever = np.c_[xy[ids], z][None, :, :] / 1000 - cm[:, None, :]
                    if (
                        np.max(abs(forces.sum(1) + 60 * G[ii])) > 1e-6
                        or np.max(abs(np.cross(lever, forces).sum(1))) > 1e-6
                        or np.max(abs(forces[:, :, :2]).sum(2) - 0.5 * forces[:, :, 2]) > 1e-7
                    ):
                        raise ValueError("shoe wrench")
            for i, total in enumerate(np.bincount(verdict.ravel())):
                group[reasons[i]] += int(total)
            if writer is not None:
                for gi, ci in np.ndindex(9, 4):
                    writer.writerow([n, x, y, k, terrain, lost + 1, gi, ci, reasons[verdict[gi, ci]]])
    summary.update(groups)
    total = sum(sum(v.values()) for v in groups.values())
    if total != 36 * (n + 1) * (3 * n if challenge else 2 * n + 1):
        raise ValueError("coverage")
    summary["total"] = total
    summary["rejected"] = total - sum(v["pass"] for v in groups.values())
    for name in ("peak_N", "peak_accepted_N"):
        summary[name] = round(summary[name], 4)
    return summary


def rank(v):
    return (v["kg"] > 57, v["rejected"] / v["total"], v["peak_N"], v["kg"], v["gene"])


def evolve(path):
    options = [S[name] for name in ("counts", "x_mm", "y_mm", "k_N_mm")]
    rng = random.Random(S["seed"])
    fixed = [(n, 260, 180, 8) for n in S["counts"]]
    pop = fixed + [tuple(rng.choice(a) for a in options) for _ in range(12)]
    seen = {}
    history = []
    for gen in range(7):
        for gene in pop:
            if gene not in seen:
                seen[gene] = dict(shoes(gene), generation=gen)
        best = sorted(seen.values(), key=rank)[:4]
        history.append([v["gene"] for v in best])
        pop = []
        for _ in range(12):
            child = list(rng.choice(best)["gene"])
            j = rng.randrange(4)
            child[j] = rng.choice([v for v in options[j] if v != child[j]])
            pop.append(tuple(child))
    chosen = best[0]["gene"]
    record = {"elites": history, "winner": chosen, "visited": list(seen.values())}
    (path / "evolution.json").write_text(json.dumps(record, indent=2) + "\n")
    print("Frozen", chosen, flush=True)
    with (path / "pads.csv").open("w", newline="") as f:
        wr = csv.writer(f, lineterminator="\n")
        wr.writerow(["pads", "x", "y", "k", "terrain", "lost", "g", "corner", "result"])
        refs = [shoes(g, writer=wr) for g in dict.fromkeys(fixed + [chosen])]
        challenge = shoes(chosen, True, wr)
    return {"comparisons": refs, "challenge": challenge, "unique": len(seen)}


def signed_kinematics(g, extra=0.0, proximal=0.0):
    import copy

    c = copy.deepcopy(C)
    m = c["leg_mass_proxies"]
    for key in ("at_pitch_kg", "at_knee_kg"):
        m[key] += 0.3
    m["at_knee_kg"] += extra
    m["at_pitch_kg"] += proximal
    out = {}
    for i, pt in enumerate(WHEEL):
        q = ik(c, i, pt)
        a = axes(c, i, q)
        p = points(c, i, q)
        h, b, k, f = p
        bias = np.zeros(3)
        for loc, key, n in [
            ((h + b) / 2, "at_coxa_mid_kg", 1),
            (b, "at_pitch_kg", 1),
            ((b + k) / 2, "at_thigh_mid_kg", 2),
            (k, "at_knee_kg", 2),
            ((k + f) / 2, "at_shank_mid_kg", 3),
            (f, "at_foot_kg", 3),
        ]:
            bias[:n] += (a[:n] * np.cross(loc - p[:n], m[key] * g)).sum(1)
        gb = gravity_torque_bound(c, i, q, g)
        if np.any(abs(bias) > gb + 1e-8):
            raise ValueError("self weight bound")
        out[i] = (jacobian(c, i, q).T + np.cross(a, [0, 0, -0.055]), gb, a, p[:3], bias)
    return out


def diagnostics(path):
    counts = {}
    maxima = {}
    with (path / "sensitivity.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["mode", "g", "corner", "lost", "failed_leg", "failed_joint", "result"])
        for gi, g in enumerate(G):
            kin = signed_kinematics(g)
            for ci, cm in enumerate(COM):
                for lost in range(-1, 6):
                    ids = tuple(i for i in range(6) if i != lost)
                    category = "nominal" if lost < 0 else "loss"

                    def log(name, verdict, leg=-1, axis=0):
                        counts.setdefault(name + "_" + category, Counter())[verdict] += 1
                        writer.writerow([name, gi, ci, lost + 1, leg + 1, axis, verdict])

                    for mode in ("pitch", "knee", "both"):
                        log(mode, wheel_case(g, cm, ids, kin, mode, exact=True))
                    for i, a in LOCKS:
                        if i != lost:
                            v = wheel_case(g, cm, ids, kin, "both", (i, a), exact=True)
                            log("broken_pitch" if a == 1 else "broken_knee", v, i, a)
                    for name, limit in [("bogies", [43.2, 43.2, 0]), ("diff", [0, 0, 43.2]), ("all", [43.2] * 3)]:
                        log(name, wheel_case(g, cm, ids, kin, "rocker", locks=limit))
                    cap = wheel_case(g, cm, ids, kin, "rocker", locks="minimax")
                    if not isinstance(cap, float) or (cap <= 43.2 + 1e-7) != (
                        wheel_case(g, cm, ids, kin, "rocker", locks=[43.2] * 3) == "pass"
                    ):
                        raise ValueError("minimax")
                    writer.writerow(["minimax", gi, ci, lost + 1, 0, 0, round(cap, 6)])
                    if category not in maxima or maxima[category]["Nm"] < cap:
                        maxima[category] = {"Nm": cap, "gravity": gi, "corner": ci, "lost": lost + 1}
    admission = {}
    winner = json.loads((path / "evolution.json").read_text())["winner"]
    scenarios = {}
    with (path / "pads.csv").open() as f:
        for r in csv.DictReader(f):
            if [int(r[k]) for k in ("pads", "x", "y", "k")] != winner:
                continue
            key = (r["terrain"], r["g"], r["corner"])
            scenarios.setdefault(key, {})[int(r["lost"])] = r["result"] == "pass"
    for (terrain, _, _), d in scenarios.items():
        if set(d) != set(range(winner[0] + 1)):
            raise ValueError("missing loss")
        group = "search" if terrain == "flat" or terrain.endswith("10") else "challenge"
        admission.setdefault(group, Counter())["veto" if not all(d.values()) else "eligible"] += 1
    if sum(sum(row.values()) for row in counts.values()) != 4104:
        raise ValueError("sensitivity coverage")
    return {"status": counts, "max_uniform_Nm": maxima, "offline_screen": admission}


def backup(path):
    groups = {}
    worst = {"Nm": -1}
    with (path / "backup.csv").open("w", newline="") as f:
        wr = csv.writer(f, lineterminator="\n")
        wr.writerow(["gravity", "corner", "lost", "failed_leg", "joint", "result", "minimum_Nm"])
        for gi, g in enumerate(G):
            kin = signed_kinematics(g, 0.25)
            for ci, cm in enumerate(COM):
                for lost in range(-1, 6):
                    ids = tuple(i for i in range(6) if i != lost)
                    for i, a in LOCKS:
                        if i == lost:
                            continue
                        name = ("pitch" if a == 1 else "knee") + ("_nominal" if lost < 0 else "_loss")
                        value = wheel_case(g, cm, ids, kin, "both", (i, a), exact=True, secondary=20.0)
                        groups.setdefault(name, Counter())[value] += 1
                        rating = ""
                        if a == 2:
                            rating = wheel_case(g, cm, ids, kin, "both", (i, a), exact=True, secondary="minimax")
                            if not isinstance(rating, float) or (rating <= 20 + 1e-7) != (value == "pass"):
                                raise ValueError("secondary torque")
                            if rating > worst["Nm"]:
                                worst = dict(Nm=rating, gravity=gi, corner=ci, lost=lost + 1, leg=i + 1)
                            rating = round(rating, 6)
                        wr.writerow([gi, ci, lost + 1, i + 1, a, value, rating])
    if sum(sum(row.values()) for row in groups.values()) != 2592:
        raise ValueError("backup coverage")
    return {"mass_kg": round(BASE + 12 * 0.30 + 6 * 0.25, 3), "groups": groups, "worst": worst}


def mass_location(path):
    groups = {}
    with (path / "location.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["knee_g", "gravity", "corner", "lost", "failed_leg", "joint", "result"])
        for grams in range(0, 251, 50):
            counts = {}
            for gi, g in enumerate(G):
                kin = signed_kinematics(g, grams / 1000, (250 - grams) / 1000)
                for ci, cm in enumerate(COM):
                    for lost in range(-1, 6):
                        ids = tuple(i for i in range(6) if i != lost)
                        for i, a in LOCKS:
                            if i == lost:
                                continue
                            mode = ("pitch" if a == 1 else "knee") + ("_nominal" if lost < 0 else "_loss")
                            v = wheel_case(g, cm, ids, kin, "both", (i, a), exact=True, secondary=20.0)
                            counts.setdefault(mode, Counter())[v] += 1
                            writer.writerow([grams, gi, ci, lost + 1, i + 1, a, v])
            groups[str(grams)] = counts
            print(grams, counts, flush=True)
    return groups


def run(path):
    prior = json.loads((prev.DIR / "run/results.json").read_text())
    for p in (Path(prev.__file__), prev.DIR / "spec.json", prev.DIR / "followup.json"):
        if prev.digest(p) != prior["sha256"][p.name]:
            raise ValueError("prior changed")
    path.mkdir(parents=True, exist_ok=False)
    report = {
        "wheels": wheel_study(path),
        "travel": articulation(),
        "pads": evolve(path),
        "additional": diagnostics(path),
        "secondary": backup(path),
        "mass_location": mass_location(path),
        "twelve_locks_kg": round(BASE + 12 * 0.3, 3),
        "hardware_release": False,
    }
    if report["mass_location"]["250"] != report["secondary"]["groups"]:
        raise ValueError("distal replay")
    report["sha256"] = {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in [
            HERE,
            DIR / "spec.json",
            DIR / "diagnostic.json",
            prev.DIR / "run/results.json",
            *sorted(path.iterdir()),
        ]
    }
    (path / "summary.json").write_text(json.dumps(report, indent=2) + "\n")
    print(report["pads"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    run(parser.parse_args().output)
