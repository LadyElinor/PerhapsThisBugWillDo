"""Render the existing COTS-1.1 packaging envelopes without repairing them.

Views are derived from the actual generator. Red parts participate in at least
one overlap in the recorded pose sweep; red does not localize an intersection.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
import numpy as np

ROOT = Path(__file__).resolve().parents[2]


def render(output):
    source = ROOT / "cad/scripts/build_cots_revision.py"
    spec = importlib.util.spec_from_file_location("render_revision", source)
    assert spec is not None and spec.loader is not None
    revision = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(revision)
    c = revision.revision_config()
    parts = revision.packaging(c, revision.nominal_feet(c))
    report_path = ROOT / "verification/cots/tranche_03/results.json"
    report = json.loads(report_path.read_text())
    implicated = {p[k] for p in report['geometry']['pairs'] for k in ('a', 'b')}
    meshes = []
    for part in parts:
        vertices, triangles = part['shape'].tessellate(1.0, 0.25)
        points = np.array([[v.x, v.y, v.z] for v in vertices])
        meshes.append((part, points[np.array(triangles)]))
    output.mkdir(parents=True, exist_ok=True)
    for name, elev, azim, highlight in [('assembly', 24, -43, False), ('top', 90, -90, False), ('interfaces', 24, -43, True)]:
        fig = plt.figure(figsize=(12, 8), facecolor='#13231a')
        ax = fig.add_subplot(111, projection='3d', computed_zorder=True)
        ax.set_facecolor('#13231a')
        for part, triangles in meshes:
            color = '#e98b70' if highlight and part['name'] in implicated else part['color']
            # Preserve original geometry, with slightly lighter display colors.
            if not isinstance(color, str): color = tuple(min(1, .28 + .72*v) for v in color)
            ax.add_collection3d(Poly3DCollection(triangles, facecolors=color, shade=True, linewidths=0))
        ax.set(xlim=(-600,600), ylim=(-600,600), zlim=(0,450))
        ax.set_box_aspect((1200,1200,450)); ax.view_init(elev=elev, azim=azim)
        ax.set_proj_type('ortho'); ax.set_axis_off()
        fig.subplots_adjust(left=0, right=1, bottom=0, top=1)
        fig.savefig(output / f'cots-1-1-{name}.png', dpi=160, facecolor=fig.get_facecolor())
        plt.close(fig)
    manifest = {'design_id':c['design_id'], 'solids':len(parts), 'geometry_altered':False,
                'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                'report_sha256':hashlib.sha256(report_path.read_bytes()).hexdigest(),
                'scope':'Nominal packaging envelopes; red marks parts involved anywhere in the recorded sweep. Not finished assemblies.'}
    (output / 'render-provenance.json').write_text(json.dumps(manifest, indent=2)+'\n')
    print(json.dumps(manifest))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    render(parser.parse_args().output)
