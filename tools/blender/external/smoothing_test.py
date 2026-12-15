"""CHARACTER-GLB-IMPORT-TEST-002: 平滑化・voxel で元メッシュの折れが消えるか(二面角と折れの数)。使い方: python smoothing_test.py <glb> (bpy as a module; read-only, prints JSON)"""
import sys, json
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import bpy
import glb_import_test as G
import surface_audit as A
out = {}
for label, ops in [('raw', []), ('smooth_x5', [('SMOOTH', 5)]), ('smooth_x15', [('SMOOTH', 15)]), ('voxel10mm+smooth5', [('REMESH', 0.01), ('SMOOTH', 5)])]:
    G.reset(); root, ms = G.import_glb(sys.argv[1], 'w'); sc = G.fit(root, ms); ob = ms[0]
    bpy.context.view_layer.objects.active = ob
    for k, v in ops:
        m = ob.modifiers.new(k, k)
        if k == 'SMOOTH': m.factor, m.iterations = 0.5, v
        else: m.mode, m.voxel_size = 'VOXEL', v / sc   # v is in metres at game scale
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in ob.data.polygons: p.use_smooth = True
    a = A.audit_mesh(ob)
    out[label] = {k: a[k] for k in ('tris', 'dihedral_median_deg', 'dihedral_p90_deg', 'folds_per_m2', 'self_intersect_pairs')}
print(json.dumps(out, indent=1))
