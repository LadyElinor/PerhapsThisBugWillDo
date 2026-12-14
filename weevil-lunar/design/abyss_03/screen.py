"""Screen ideal eye positions and stance variants; no mechanical qualification."""
import sys
import json
from pathlib import Path
import numpy as np
from OCP.IntCurvesFace import IntCurvesFace_ShapeIntersector
from OCP.gp import gp_Dir, gp_Lin, gp_Pnt

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "cad/scripts"))
import build_abyss as b

study = b.study
base = json.loads((HERE.parent / "abyss_02/run/results.json").read_text())["designs"]["stiffness"]["gene"]


def assembly(reach, profile):
    gene = base.copy()
    gene[5] = reach
    c, _ = study.design(gene)
    pts = study.geometry(c, profile)[2] * 1000
    parts = b.layout(gene, profile, 90, True)
    solids = []
    for part in parts:
        shape = part["shape"]
        if part["name"].startswith("Rail_"):
            shape = b.rail_model(int(part["name"].split("_")[1]))
        obj = IntCurvesFace_ShapeIntersector()
        obj.Load(shape.wrapped, 1e-6)
        bb = shape.BoundingBox()
        solids.append((obj, [bb.xmin, bb.ymin, bb.zmin], [bb.xmax, bb.ymax, bb.zmax], shape, part))
    return pts, solids


def score(assembly, forward, height):
    pts, solids = assembly
    eye = np.array([forward, 0, height])
    targets = np.concatenate([pts + [d, 0, 0] for d in (100, 200, 300)])
    lo, hi = (np.array([s[i] for s in solids]) for i in (1, 2))
    counts = np.zeros(3, int)
    for i, target in enumerate(targets):
        v = target - eye
        line = gp_Lin(gp_Pnt(*eye), gp_Dir(*v))
        # Segment bounding box cull; exact intersections on the remaining solids.
        possible = ((hi >= np.minimum(eye, target)-1e-6) & (lo <= np.maximum(eye, target)+1e-6)).all(1)
        for n in np.flatnonzero(possible):
            obj = solids[n][0]
            obj.Perform(line, 0, np.linalg.norm(v))
            if not obj.IsDone():
                raise RuntimeError("indeterminate ray")
            if obj.NbPnt():
                break
        else:
            counts[i//6] += 1
    return counts.tolist()


def mesh(assembly, best):
    pts, solids = assembly
    groups = []
    for _, _, _, shape, part in solids:
        verts, faces = shape.tessellate(1, 0.45)
        groups.append([part["name"], [round(k * 255) for k in part["color"]],
                       [[round(x, 2) for x in v.toTuple()] for v in verts], faces])
    (HERE / "lab/compact.json").write_text(json.dumps(dict(groups=groups, contacts=pts.round(4).tolist(),
                                                          camera=best), separators=(",", ":"))+"\n")


def main():
    rows = []
    for reach in (150, 175, 200):
        model = assembly(reach, study.ZERO)
        for h in (500, 600, 700, 800, 900, 1000):
            for f in (-150, -75, 0, 75, 150):
                rows.append(dict(reach=reach, forward=f, height=h, clear=score(model, f, h)))
        print(reach, flush=True)
    def rank(r):
        return (-min(r["clear"]), -sum(r["clear"]), r["height"], abs(r["forward"]), r["reach"])
    compact = min((r for r in rows if r["reach"] == 150), key=rank)
    joint = min(rows, key=rank)
    print(compact, joint, flush=True)
    mesh(assembly(150, study.ZERO), compact)
    held = {}
    for name in ("alternating", "inverse"):
        for reach in sorted({150, joint["reach"]}):
            model = assembly(reach, study.profiles(True)[name])
            for tag, row in (("compact", compact), ("joint", joint)):
                if reach == row["reach"]:
                    held[tag + "_" + name] = score(model, row["forward"], row["height"])
    out = dict(compact=compact, joint=joint, held=held, trials=rows)
    (HERE / "screen.json").write_text(json.dumps(out, indent=2)+"\n")
    print(held)


if __name__ == "__main__":
    main()
