"""Independent checks on the passive hold screens."""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cots"))
import abyss as model


def test_equal_reactions_and_missing_wheel_bogie():
    # Centered rover on level ground: equal normals, no tangential force.
    ids = tuple(range(6))
    cm = np.array([0.0, 0.0, 0.31])
    g = model.G[0]
    assert model.wheel_case(g, cm, ids, {}, "rocker", locks="minimax") < 1e-7
    # With middle left absent, that bogie's last wheel must supply
    # |Fx|/N = 167.5/110 > 0.5, regardless of the differential.
    assert model.wheel_case(g, cm, (0, 2, 3, 4, 5), {}, "rocker", locks=[0.0, 0.0, 500.0]) == "force"


def test_reaction_symmetry_and_gravity_location():
    g = model.G[0]
    distal = model.signed_kinematics(g, 0.25, 0.0)
    proximal = model.signed_kinematics(g, 0.0, 0.25)
    for i in range(6):
        _, _, a, p, bias = distal[i]
        expected = np.dot(a[1], np.cross(p[2] - p[1], 0.25 * g))
        assert abs(bias[1] - proximal[i][-1][1] - expected) < 1e-9
        assert abs(bias[2] - proximal[i][-1][2]) < 1e-9
        assert np.allclose(bias, distal[5 - i][-1], atol=1e-9)


def test_tripod_cannot_lose_a_point():
    score = model.shoes((3, 260, 180, 8))
    assert score["loss"]["margin"] == 3 * 7 * 36
    assert score["loss"]["pass"] == 0
