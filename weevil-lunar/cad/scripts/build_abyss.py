"""Exchange envelopes for the frozen cross-braced finalist. No interface waiver."""

from pathlib import Path
import sys
import json
import argparse
import gzip
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "verification/cots"), str(ROOT / "cad/scripts")]
from build_cots_revision import packaging
from build_landing_guides import package
from build_cots_rover import cylinder, normalize_exchange_text
from check_all_geometry import overlaps
import evolve_abyss as study


def layout(gene, height, sensor_offset=28, side_mount=False):
    import cadquery as cq

    c, _ = study.design(gene)
    if gene[0:2] != [620, 400] or gene[9] != "cross":
        raise ValueError("Only 620 x 400 cross rails")
    _, limbs, _, _, _ = study.geometry(c, height)
    original = package(packaging(c, limbs[:, 3]))
    out = []

    def add(name, shape, color, kind):
        out.append(dict(name=name, shape=shape, color=color, kind=kind))

    for part in original:
        n = part["name"]
        if n.endswith(("_motor1", "_carrier1", "_foot", "_gimbal", "_Mini45")):
            continue
        if side_mount and n.endswith("_link3"):
            h, b, k, f = limbs[int(n[1]) - 1] * 1000
            radial = (b - h) / np.linalg.norm(b - h)
            # Shift the uncut tube to a parallel outboard path, without moving the wheel.
            shift = np.sign(h[1]) * 49 - 38 * radial[0]
            part["shape"] = part["shape"].translate((0, shift, 0))
        if n.startswith("Rail_"):
            # Keep the full outside rail envelope for collision checking.
            part["color"] = (0.22, 0.34, 0.39)
        out.append(part)
    for i, (h, b, k, f) in enumerate(limbs * 1000, 1):
        label = f"L{i}_"
        y = np.sign(h[1])
        mount = cq.Workplane("XY").box(46, 76, 26).translate((h[0], y * 228, h[2])).val()
        flange = cq.Workplane("XY").box(46, 10, h[2] - 214).translate((h[0], y * 201, (h[2] + 214) / 2)).val()
        mount = mount.fuse(flange).clean()
        add(label + "fixed", mount, (0.27, 0.47, 0.5), "bracket")
        add(label + "wheel", cylinder(55, 42, f, [0, 1, 0]), (0.12, 0.18, 0.21), "wheel")
        direction = (k - f) / np.linalg.norm(k - f)
        sensor = cylinder(28.95, 25.1, f + direction * sensor_offset, direction)
        add(label + "Mini45", sensor, (0.04, 0.64, 0.58), "sensor")
    return out


def rail_model(side):
    import cadquery as cq

    # One fused web per rail for exchange. Analysis uses separate rigid-jointed members.
    nodes, bars = study.elements(620, "cross")
    stock = []
    for i, j, b, h in bars:
        u, v = nodes[i], nodes[j]
        length = np.linalg.norm(v - u)
        angle = np.rad2deg(np.arctan2(*(v - u)[::-1]))
        x, z = (u + v) / 2
        bar = (
            cq.Workplane("XY")
            .box(length, b, h)
            .val()
            .rotate((0, 0, 0), (0, 1, 0), -angle)
            .translate((x - 310, side * 190, z + 204.5))
        )
        stock.append(bar)
    shape = stock[0].fuse(*stock[1:]).clean()
    if not shape.isValid() or len(shape.Solids()) != 1:
        raise ValueError("rail")
    return shape


def build(source, path):
    import cadquery as cq

    path.mkdir(exist_ok=False, parents=True)
    gene = json.loads(source.read_text())["designs"]["stiffness"]["gene"]
    profiles = {
        "level": study.ZERO,
        "alternating": study.profiles(True)["alternating"],
        "inverse": study.profiles(True)["inverse"],
        "up": (25,) * 6,
        "down": (-25,) * 6,
    }
    ledger = {}
    for offset, side_mount in [(28, False), (90, False), (90, True)]:
        for name, profile in profiles.items():
            parts = layout(gene, profile, offset, side_mount)
            if not all(p["shape"].isValid() for p in parts) or len({p["name"] for p in parts}) != len(parts):
                raise ValueError("solid inventory")
            rows = overlaps(parts)
            ledger[("side_" if side_mount else "") + f"{offset}_{name}"] = rows
            print(offset, name, len(rows), sum("wheel" in (r["a_kind"], r["b_kind"]) for r in rows), flush=True)
    parts = layout(gene, study.ZERO, 90, True)
    assy = cq.Assembly(name="Abyss02")
    for p in parts:
        if p["name"].startswith("Rail_"):
            p["shape"] = rail_model(int(p["name"].split("_")[1]))
        assy.add(p["shape"], name=p["name"], color=cq.Color(*p["color"]))
    ledger["exchange_neutral"] = overlaps(parts)
    step = path / "compact.step"
    assy.save(str(step))
    normalize_exchange_text(step)
    imported = cq.importers.importStep(str(step)).val()
    volume = sum(p["shape"].Volume() for p in parts)
    error = abs(imported.Volume() - volume) / volume
    if not imported.isValid() or len(imported.Solids()) != len(parts) or error > 1e-8:
        raise ValueError("STEP round trip")
    report = dict(
        gene=gene,
        solid_count=len(parts),
        relative_volume_error=error,
        fabrication_released=False,
        overlap_ledger=ledger,
    )
    (path / "compact.step.gz").write_bytes(gzip.compress(step.read_bytes(), mtime=0))
    (path / "package.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--source", type=Path, default=study.D / "run/results.json")
    args = ap.parse_args()
    build(args.source, args.output)
