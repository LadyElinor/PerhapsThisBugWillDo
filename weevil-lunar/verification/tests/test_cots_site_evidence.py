"""Prevent stale or contradictory research results reaching a public summary."""
import importlib.util
import json
from pathlib import Path
import shutil

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("site_evidence", ROOT / "verification/cots/export_site_evidence.py")
assert spec is not None and spec.loader is not None
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


@pytest.fixture
def evidence_root(tmp_path):
    paths = [module.SPEC, module.REPORT]
    paths += list(json.loads((ROOT / module.SPEC).read_text())["frozen_inputs_sha256"])
    paths += list(json.loads((ROOT / module.REPORT).read_text())["input_sha256"])
    for name in paths:
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)
    return tmp_path


def test_summary_preserves_current_negative_findings():
    r = module.export_summary()
    assert r['geometry']['remaining_overlapping_pairs'] == 60
    assert r['counts']['loss_rejected'] == 2925
    assert not any(p['single_loss_static_contingency_pass'] for p in r['phases'])
    assert r['allocated_mass_kg'] == 56.335
    assert not r['hardware_motion_allowed'] and not r['physical_measurements_supplied']


def test_changed_source_cannot_reuse_report(evidence_root):
    with (evidence_root / 'models/cots_support_guard.py').open('a') as f:
        f.write('\n# changed source\n')
    with pytest.raises(ValueError, match='Evidence source changed'):
        module.export_summary(evidence_root)


@pytest.mark.parametrize('mutation', ['counts', 'phase', 'hardware', 'overlaps', 'bindings'])
def test_inconsistent_report_is_not_exported(evidence_root, mutation):
    p = evidence_root / module.REPORT
    r = json.loads(p.read_text())
    if mutation == 'counts': r['counts']['loss_rejected'] = 0
    if mutation == 'phase': r['phases'][0]['single_loss_static_contingency_pass'] = True
    if mutation == 'hardware': r['hardware_motion_allowed'] = True
    if mutation == 'overlaps': r['geometry']['pairs'].pop()
    if mutation == 'bindings': r['input_sha256'] = {}
    p.write_text(json.dumps(r))
    with pytest.raises(ValueError): module.export_summary(evidence_root)
