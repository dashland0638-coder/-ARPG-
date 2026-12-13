"""Self-test of sfchar/cloth.py (CHARACTER-REBUILD-003 stage 1):
  - an inner layer inside an outer layer reports 0 penetrations;
  - the same inner layer inflated past the outer one reports them;
  - an inner layer longer than the outer one (hanging out below its hem, no real penetration) reports 0;
  - an inner layer inside the outer layer's cloth thickness (under its outer face) reports 0, one just outside the
    outer face (4 mm) reports them (stage 2);
  - rings given bottom -> top give the same outward shell as top -> bottom.
  PY tools/blender/rebuild/cloth_selftest.py </dev/null"""
import os
import sys

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from sfchar import cloth as C   # noqa: E402
from sfchar import model as M   # noqa: E402


def build(name, ease, gravity, ys=(1.9, 1.7, 1.5, 1.3, 1.1, 0.9), reverse=False):
    body = [(y, (0.20, 0.15, 0.15)) for y in ys]
    rings = [C.ease_ring(y, b, ease) for y, b in body]
    rings = C.drape(rings, 1.5, gravity)
    rings[-1] = C.hem_ring(rings[-1], lambda a: 0.06 if 200 < a < 340 else 0.0)   # dipped back hem
    ob = C.garment(name, rings[::-1] if reverse else rings, 0.012)
    M.apply_modifiers(ob)
    return ob


bpy.ops.wm.read_factory_settings(use_empty=True)
inner = build('inner', (0.01, 0.01, 0.01), 0.0)
outer = build('outer', (0.06, 0.05, 0.08), 0.05)
bad = build('inner_too_big', (0.09, 0.09, 0.10), 0.0)
longer = build('inner_longer', (0.01, 0.01, 0.01), 0.0, ys=(1.9, 1.7, 1.5, 1.3, 1.1, 0.9, 0.8, 0.7))
rev = build('outer_reversed', (0.06, 0.05, 0.08), 0.05, reverse=True)
ok = C.layer_penetrations(inner, outer)
ng = C.layer_penetrations(bad, outer)
lg = C.layer_penetrations(longer, outer)
rv = C.layer_penetrations(inner, rev)
wall = build('inner_in_wall', (0.054, 0.044, 0.074), 0.05)        # 6 mm under the outer face (wall 12 mm)
thru = build('inner_through', (0.064, 0.054, 0.084), 0.05)        # 4 mm outside the outer face
wl = C.layer_penetrations(wall, outer)
th = C.layer_penetrations(thru, outer)
print('[cloth-selftest] inside:', ok, 'inflated:', ng, 'longer:', lg, 'reversed outer:', rv, 'in wall:', wl, 'through:', th)
assert wl[0] == 0, wl
assert th[0] > 0, th
assert ok[0] == 0, ok
assert ng[0] > 0, ng
assert lg[0] == 0 and lg[3] > 0, lg
assert rv[0] == 0, rv
# the thickness goes inward whatever the ring order: the outer surface stays at the designed radius
import math
r_out = [max(math.hypot(v.co.x, v.co.y) for v in o.data.vertices if abs(v.co.z - 1.7) < 0.01) for o in (outer, rev)]
print('[cloth-selftest] outer radius at 1.7 (top->bottom, bottom->top):', [round(r, 4) for r in r_out])
assert abs(r_out[0] - r_out[1]) < 1e-3, r_out
print('[cloth-selftest] PASS')
