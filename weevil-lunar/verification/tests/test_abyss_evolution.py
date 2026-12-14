"""Analytical controls for the Abyss 02 model."""

from pathlib import Path
import sys
import math
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cots"))
import evolve_abyss as e


def test_level_fault_matrix_unique():
    rows = list(e.cases(True))
    assert len(set(rows)) == len(rows) == 2844
    assert all(i != lost for _, _, lost, i, a in rows if a)
    assert sum(lost >= 0 and a == 2 for _, _, lost, _, a in rows) == 1080


def test_shaft_arm_uses_ground_not_axle():
    c, _ = e.design(e.REF)
    pose = e.geometry(c, (-25, 0, 0, 0, 0, 0))
    assert math.isclose(pose[3], 0.040 + math.hypot(0.190, 0.325))
    assert pose[3] > 0.4
    assert e.geometry(c, e.ZERO)[3] < 0.4


def test_cross_bracing_matched_stock():
    a = e.rail(620, "paired")
    b = e.rail(620, "cross")
    assert math.isclose(a["kg"], b["kg"])
    assert not math.isclose(a["mm"], b["mm"])
    assert math.isclose(e.rail(660, "solid")["mm"] / e.rail(620, "solid")["mm"], (660 / 620) ** 3)


def test_wheel_jacobian_contact_moment():
    c, _ = e.design(e.REF)
    geom = e.geometry(c, (20, -20, 20, -20, 20, -20))
    kin = e.kinematics(c, geom, e.G[1])
    f = np.array([15, -10, 180])
    for i, (jt, _, a, p, _) in enumerate(kin):
        assert np.allclose(jt @ f, (np.cross(geom[2][i] - p, f) * a).sum(1), atol=1e-9)
