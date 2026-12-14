"""CHARACTER-GLB-IMPORT-TEST-002: 頭身(首の一番細い所から上を 1 頭)と高さ別の幅・奥行き(LOD0、休めの姿勢)。使い方: python measure_proportions.py <glb...> (bpy as a module; read-only, prints JSON)
head_ratio_neck counts the head from the narrowest point of the neck to the top of the hair, so it is lower than the
game's 5-head rule (head top to chin, HEAD_TOP_TO_CHIN): the shipping 5-head model reads 4.26. Compare against that."""
import sys, os, json
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import bpy
import glb_import_test as G
from mathutils import Vector
res = {}
for p in sys.argv[1:]:
    G.reset(); root, meshes = G.import_glb(p, 'x')
    body = [o for o in meshes if not o.name.endswith(('_LOD1','_LOD2')) and not o.name.startswith('weapon')][0]
    me = body.data; mw = body.matrix_world
    pts = [mw @ v.co for v in me.vertices]
    top = max(q.z for q in pts)
    def band(z0, z1):
        b = [q for q in pts if z0 <= q.z < z1]
        if not b: return None
        return {'w': round(max(q.x for q in b)-min(q.x for q in b),3), 'd': round(max(q.y for q in b)-min(q.y for q in b),3)}
    # neck: narrowest band between 1.9 and 2.4 (for game scale)
    prof = [(z/100, band(z/100, z/100+0.02)) for z in range(0, int(top*100), 2)]
    neck = min((b['w'], z) for z, b in prof if b and 1.9 <= z <= 2.35)
    # hair-mass top (CHARACTER-REBUILD-004-C §1 / sheet-body.json): above the neck, the highest 5 mm row whose width is
    # over half the widest head row; anything above it (an ahoge loop) is not counted
    rows = {}
    for q in pts:
        if q.z > neck[1] + 0.04:
            r = int(q.z / 0.005)
            lo, hi = rows.get(r, (9.0, -9.0))
            rows[r] = (min(lo, q.x), max(hi, q.x))
    wmax = max(hi - lo for lo, hi in rows.values())
    mass_top = (max(r for r, (lo, hi) in rows.items() if hi - lo > wmax / 2) + 1) * 0.005
    res[os.path.basename(p)] = {'height': round(top,3), 'hair_mass_top': round(mass_top, 3),
        'ahoge_top': round(top, 3) if top - mass_top > 0.02 else None, 'neck_z': neck[1], 'head_ratio_neck': round(top/(top-neck[1]),2),
        'shoulder(1.85-1.95)': band(1.85,1.95), 'chest(1.6-1.7)': band(1.6,1.7), 'hip(1.1-1.2)': band(1.1,1.2),
        'thigh(0.8-0.9)': band(0.8,0.9), 'knee(0.55-0.62)': band(0.55,0.62), 'ankle(0.1-0.18)': band(0.1,0.18), 'head(2.3-2.4)': band(2.3,2.4)}
print(json.dumps(res, indent=1))
