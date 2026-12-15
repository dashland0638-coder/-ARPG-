"""Self-test of sfchar/cloth.py (CHARACTER-REBUILD-003 stage 1):
  - an inner layer inside an outer layer reports 0 penetrations;
  - the same inner layer inflated past the outer one reports them;
  - an inner layer longer than the outer one (hanging out below its hem, no real penetration) reports 0;
  - an inner layer inside the outer layer's cloth thickness (under its outer face) reports 0, one just outside the
    outer face (4 mm) reports them (stage 2);
  - an open-front outer layer (a coat): an inner layer seen through the opening reports 0 penetrations and counts
    those vertices as uncovered; the same inner layer pushed out 10 mm past the outer face next to the opening's
    edges reports them (stage 2 Round 1);
  - rings given bottom -> top give the same outward shell as top -> bottom;
  - a coarse outer layer (10 vertices round, fewer than the 36 sectors) still covers the inner points between its
    vertices: an inner tube inside it is measured (uncovered under 10 %) with 0 penetrations, and one pushed 10 mm
    through it reports them (stage 3 Round 2).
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


def ellipse_pts(y, rx, rz, a0, a1, n, push=None):
    out = []
    for i in range(n):
        a = math.radians(a0 + (a1 - a0) * i / (n - 1 if a1 - a0 < 360 else n))
        k = push(math.degrees(a) % 360) if push else 0.0
        out.append(((rx + k) * math.cos(a), y, (rz + k) * math.sin(a)))
    return out


import math   # noqa: E402
GAP = 40.0                                       # the opening: 90 +- 40 deg (three-style: +z = front)
coat = C.garment('outer_open', [ellipse_pts(y, 0.26, 0.21, 90 + GAP, 450 - GAP, 29) for y in (1.9, 1.6, 1.3, 1.0)],
                 0.012, closed=False)
M.apply_modifiers(coat)


def tube(name, push=None):
    ob = M.loft(name, [ellipse_pts(y, 0.22, 0.17, 0, 360, 32, push) for y in (1.85, 1.6, 1.3, 1.05)], True, False, False)
    M.apply_modifiers(ob)
    return ob


st_open = {}
op = C.layer_penetrations(tube('inner_under_open'), coat, stats=st_open)
edge = C.layer_penetrations(
    tube('inner_pushed_at_edge', lambda a: 0.050 if min(abs(a - (90 + GAP + 12)), abs(a - (90 - GAP - 12) % 360)) < 8 else 0.0),
    coat)
print('[cloth-selftest] open front: under', op, st_open, 'pushed out at the edges', edge)
assert op[0] == 0 and op[3] > 0, op
assert edge[0] > 0, edge
assert ok[0] == 0, ok
assert ng[0] > 0, ng
assert lg[0] == 0 and lg[3] > 0, lg
assert rv[0] == 0, rv
# the thickness goes inward whatever the ring order: the outer surface stays at the designed radius
r_out = [max(math.hypot(v.co.x, v.co.y) for v in o.data.vertices if abs(v.co.z - 1.7) < 0.01) for o in (outer, rev)]
print('[cloth-selftest] outer radius at 1.7 (top->bottom, bottom->top):', [round(r, 4) for r in r_out])
assert abs(r_out[0] - r_out[1]) < 1e-3, r_out


def gon(name, r, n, ys=(1.30, 1.20, 1.10, 1.00)):
    ob = M.loft(name, [ellipse_pts(y, r, r, 0, 360, n) for y in ys], True, False, False)
    M.apply_modifiers(ob)
    return ob


coarse = gon('outer_10gon', 0.100, 10)
c_in = C.layer_penetrations(gon('inner_in_10gon', 0.075, 32, (1.28, 1.15, 1.02)), coarse)
c_out = C.layer_penetrations(gon('inner_through_10gon', 0.110, 32, (1.28, 1.15, 1.02)), coarse)
print('[cloth-selftest] coarse 10-gon outer: inside', c_in, 'through', c_out)
assert c_in[0] == 0 and c_in[3] < 0.1 * c_in[1], c_in
assert c_out[0] > 0.9 * c_out[1], c_out
print('[cloth-selftest] PASS')
