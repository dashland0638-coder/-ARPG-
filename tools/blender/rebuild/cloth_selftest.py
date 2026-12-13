"""Self-test of sfchar/cloth.py (CHARACTER-REBUILD-003 stage 1): an inner layer inside an outer layer must report 0
penetrations; the same inner layer inflated past the outer one must report them.
  PY tools/blender/rebuild/cloth_selftest.py </dev/null"""
import os
import sys

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from sfchar import cloth as C   # noqa: E402
from sfchar import model as M   # noqa: E402


def build(name, ease, gravity):
    body = [(y, (0.20, 0.15, 0.15)) for y in (1.9, 1.7, 1.5, 1.3, 1.1, 0.9)]
    rings = [C.ease_ring(y, b, ease) for y, b in body]
    rings = C.drape(rings, 1.5, gravity)
    rings[-1] = C.hem_ring(rings[-1], lambda a: 0.06 if 200 < a < 340 else 0.0)   # dipped back hem
    ob = C.garment(name, rings, 0.012)
    M.apply_modifiers(ob)
    return ob


bpy.ops.wm.read_factory_settings(use_empty=True)
inner = build('inner', (0.01, 0.01, 0.01), 0.0)
outer = build('outer', (0.06, 0.05, 0.08), 0.05)
bad = build('inner_too_big', (0.09, 0.09, 0.10), 0.0)
ok = C.layer_penetrations(inner, outer)
ng = C.layer_penetrations(bad, outer)
print('[cloth-selftest] inside:', ok, 'inflated:', ng)
assert ok[0] == 0, ok
assert ng[0] > 0, ng
print('[cloth-selftest] PASS')
