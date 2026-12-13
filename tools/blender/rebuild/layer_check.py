"""G3 (CHARACTER-REBUILD-002 plan §4): rest-pose penetrations between the costume layers, before the parts are joined.

  python tools/blender/rebuild/layer_check.py [warrior_main] [--out FILE.json]

Builds the character's parts (no bake, no export) and runs sfchar.cloth.layer_penetrations for each (inner, outer)
pair in PAIRS: a vertex of the inner layer outside the outer layer counts as a penetration; where the outer layer
does not cover the inner one (above / below it at that angle, or at an opening rim) it counts as `uncovered`.
Exit 1 when any pair has a penetration over its allowance.
"""
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(TOOLS))
sys.path.insert(0, TOOLS)
sys.path.insert(0, os.path.join(TOOLS, 'characters'))

import bpy  # noqa: E402

from sfchar import cloth as C  # noqa: E402
from sfchar import materials as MT  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import textures as TX  # noqa: E402

# (inner, outer, margin m, allowed count). Order = the sheets' layers, inside to outside.
PAIRS = {
    'warrior_main': [
        ('MidCoat', 'MantleCoat', 0.0, 0),
        ('MantleCoat', 'CapeLower', 0.0, 0),
        ('CapeLower', 'CapeUpper', 0.0, 0),
        ('Sleeve' + 'L', 'MantleSleeveL', 0.0, 0),
        ('Sleeve' + 'R', 'MantleSleeveR', 0.0, 0),
        ('MantleSleeveL', 'CapeLower', 0.0, 0),
        ('MantleSleeveR', 'CapeLower', 0.0, 0),
        ('InnerTorso', 'MidCoat', 0.0, 0),
        ('PantsLegL', 'MantleCoat', 0.0, 0),
        ('PantsLegR', 'MantleCoat', 0.0, 0),
        ('BootShaftL', 'PantCuffL', 0.0, 0),
        ('BootShaftR', 'PantCuffR', 0.0, 0),
        ('HoodCollar', 'CapeUpper', 0.0, 0),
        ('MidCoat', 'CapeLower', 0.0, 0),
    ],
}


def main(argv):
    cid = next((a for a in argv if not a.startswith('-')), 'warrior_main')
    out = argv[argv.index('--out') + 1] if '--out' in argv else None
    char = importlib.import_module(cid)
    meta = char.META
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = RG.load_spec(meta['classKey'])
    col = M.collection(meta['id'])
    eye = TX.to_blender_image('T_Eye_' + meta['id'], TX.eye_image(**meta.get('eye', {})))
    kit, _, _ = char.build(spec, MT.make, eye, col)
    parts = {n: d['obj'] for n, d in kit.parts.items()}
    res, bad = [], 0
    for inner, outer, margin, allow in PAIRS[cid]:
        if inner not in parts or outer not in parts:
            res.append({'inner': inner, 'outer': outer, 'missing': True})
            bad += 1
            continue
        pts = []
        n, checked, worst, unc = C.layer_penetrations(parts[inner], parts[outer], margin, where=pts)
        pts.sort(key=lambda t: -t[3])
        ok = n <= allow
        bad += not ok
        res.append({'inner': inner, 'outer': outer, 'penetrations': n, 'checked': checked,
                    'worst_mm': round(worst * 1000, 1), 'uncovered': unc, 'allowed': allow, 'pass': ok,
                    # three-style (x, y up, z forward) for the deepest few
                    'deepest': [(x, z, -y, d) for x, y, z, d in pts[:6]]})
        print(f'[G3] {inner:>14} in {outer:<14} {n:5d}/{checked:<5d} worst {worst * 1000:6.1f} mm '
              f'uncovered {unc:5d} {"PASS" if ok else "FAIL"}', flush=True)
        if pts:
            print('       deepest (x, y, z three-style, depth):', res[-1]['deepest'][:3], flush=True)
    if out:
        with open(out, 'w') as f:
            json.dump({'character': cid, 'pairs': res, 'pass': bad == 0}, f, indent=1)
    print('[G3]', 'PASS' if bad == 0 else f'FAIL ({bad} pairs)', flush=True)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
