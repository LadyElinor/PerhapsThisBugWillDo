"""Regression controls for the guide packaging and rejected pair concept."""

import csv
import hashlib
import itertools
import json
from pathlib import Path
import sys

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "verification/cots"), str(ROOT / "cad/scripts")]
import build_landing_guides as guide
import screen_support_pair as pair


@pytest.mark.parametrize(
    "key,value",
    [
        ("stem_z_mm", [80, 170]),
        ("travel_mm", [0, 26]),
        ("bush_outer_inner_mm", [32, 30]),
        ("sleeve_z_mm", [109, 205]),
        ("stem_z_mm", [80, 176]),
    ],
)
def test_short_guide_overstroke_or_binding_rejected(key, value):
    with pytest.raises(ValueError):
        guide.clearance({**guide.S, key: value})


def test_guide_evidence_and_reserve():
    r = json.loads((guide.DESIGN / "guide_results.json").read_text())
    for path in (guide.DESIGN / "spec.json", guide.DESIGN / "guide_candidate.step", Path(guide.__file__)):
        assert hashlib.sha256(path.read_bytes()).hexdigest() == r["sha256"][path.name]
    assert guide.clearance(guide.S).items() <= r.items()
    assert r["poses"] == 31 and r["remaining_pairs"] == 60 and r["new_swept_pairs"] == 0
    assert r["reserve_kg"] >= 3 and r["remaining_kg_each"] > 0
    assert not any(r[k] for k in ("hardware_motion_allowed", "fabrication_released", "impact_validated"))


def test_each_lost_contact_and_corner_present():
    path = pair.DIR / "run"
    summary = json.loads((path / "results.json").read_text())
    for p in (pair.DIR / "spec.json", path / "cases.csv", Path(pair.__file__)):
        assert hashlib.sha256(p.read_bytes()).hexdigest() == summary["hashes"][p.name]
    with (path / "cases.csv").open() as f:
        rows = list(csv.DictReader(f))
    keys = [tuple(int(r[name]) for name in pair.HEAD[:5]) for r in rows]
    required = {
        k
        for k in itertools.product(range(6), range(5), range(4), range(9), range(9))
        if k[4] != (1, 4, 2, 5, 3, 6)[k[0]]
    }
    assert len(keys) == len(required) and set(keys) == required
    assert all((r["original"] == "-") == (k[-1] > 6) for k, r in zip(keys, rows))
    modes = {m: {k: r[m] for k, r in zip(keys, rows) if r[m] != "-"} for m in pair.MODES}
    for m, data in modes.items():
        assert set(data.values()) <= {"P", "M", "W"}
        assert pair.counts(modes["original"], data) == summary[m]
    assert not summary["adopted"] and not summary["reserve_met"]
    assert summary["fixed"]["leg_loss_rejected"] > 0
    assert not summary["hardware_motion_allowed"] and not summary["fabrication_released"]


def test_force_only_pair_cannot_silently_gain_traction_or_rebalance():
    c = pair.inputs()["config"]
    pts = np.array([[0.22, 0, 0.055], [-0.22, 0, 0.055]])
    com = np.array(c["com_m"])
    g = np.array([0.0, 0.0, -5.0])
    for forged in (np.array([[1.0, 0, 150], [-1.0, 0, 150]]), np.array([[0.0, 0, 150], [0.0, 0, 150]])):
        bounds = (150, 150) if forged[0, 0] else (100, 100)
        with pytest.raises(ValueError, match="Roller reaction"):
            pair.audit(c, (), pts, com, g, {}, bounds, forged)
