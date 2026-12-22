"""Method C prototype: white_mesh_5 (external 3D-generated bust, UNTRUSTED data, terms of use unconfirmed) as a
shape reference, and a shrinkwrap test of the clean game Head onto it. Research only: nothing is shipped.

1. wm5 is imported into the hand-off scene, scaled / moved by its face landmarks (nasion and menton onto the
   sheet-3 heights, nose tip onto the sheet nose depth) and cut below the chin  -> object WM5_ref
2. reference renders: WM5_ref alone (it is one mesh: the hair cannot be removed)
3. shrinkwrap test: the game Head gets a face-zone vertex group (below the fringe, in front of the ears) and a
   Shrinkwrap modifier (project along Y, 40 mm limit) onto WM5_ref, then a light Laplacian smooth (Smooth modifier).
   Eyes / brows / mouth conform to the new surface (same rule as method A).
Landmarks of wm5 were found by ray casts along the midline (see LM below; z / y in wm5 file units).
  $PY tools/blender/face/research/method_c_wm5.py </dev/null
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np   # noqa: E402
import common as C   # noqa: E402

fw = C.fw
# wm5 midline ray-cast profile (file units): nasion dip z -0.24 (y -0.703), nose tip z -0.41 (y -0.773),
# upper lip plateau z -0.48..-0.54 (y -0.684), chin front z -0.72 (y -0.636), menton z -0.775, neck below
LM = {'nasion_z': -0.24, 'nose_tip_z': -0.41, 'nose_tip_y': -0.773, 'mouth_z': -0.57, 'menton_z': -0.775}
FACE_ZONE = {'y_max': -0.05, 'z_min': 2.035, 'z_max': 2.245, 'x_max': 0.15, 'falloff': 0.03}
LIMIT = 0.04


def import_wm5(R, bot):
    import bpy
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=C.WM5)
    new = [o for o in bpy.data.objects if o not in before]
    ob = [o for o in new if o.type == 'MESH'][0]
    for o in new:
        if o is not ob:
            bpy.data.objects.remove(o)
    mw = np.array(ob.matrix_world)
    ob.parent = None
    V = np.array([v.co[:] for v in ob.data.vertices]) @ mw[:3, :3].T + mw[:3, 3]
    s = (R['nasion'][1] - bot) / (LM['nasion_z'] - LM['menton_z'])
    P = np.empty_like(V)
    P[:, 0] = V[:, 0] * s
    P[:, 1] = (V[:, 1] - LM['nose_tip_y']) * s + R['nose_tip'][0]
    P[:, 2] = (V[:, 2] - LM['menton_z']) * s + bot
    from mathutils import Matrix
    ob.matrix_world = Matrix.Identity(4)
    for v, p in zip(ob.data.vertices, P):
        v.co = p
    # cut the base plate / neck below the chin
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    kill = [v for v in bm.verts if v.co.z < bot - 0.01]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    ob.name = ob.data.name = 'WM5_ref'
    ob.data.materials.clear()
    ob.data.materials.append(C.clay_material())
    bpy.context.view_layer.update()
    return ob, s


def wm5_stats(ob, R):
    """triangle density of the reference in the face zone and whether the eye region is visible (not hair)"""
    from mathutils.bvhtree import BVHTree
    me = ob.data
    V = np.array([v.co[:] for v in me.vertices])
    z = FACE_ZONE
    tri = 0
    edges = []
    for p in me.polygons:
        c = V[list(p.vertices)].mean(0)
        if c[1] < z['y_max'] and z['z_min'] < c[2] < z['z_max'] and abs(c[0]) < z['x_max']:
            tri += len(p.vertices) - 2
            pv = V[list(p.vertices)]
            edges += [np.linalg.norm(pv[i] - pv[(i + 1) % len(pv)]) for i in range(len(pv))]
    bvh = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(p.vertices) for p in me.polygons])
    nasion_y = bvh.ray_cast((0, -1.5, R['nasion'][1]), (0, 1, 0))[0].y
    eye = []
    for sx in (-1, 1):
        hit = bvh.ray_cast((sx * R['eye'][0], -1.5, R['eye'][1]), (0, 1, 0))[0]
        eye.append(None if hit is None else round(1000 * (nasion_y - hit.y), 1))
    return {'face_zone_triangles': tri, 'face_zone_median_edge_mm': round(1000 * float(np.median(edges)), 1),
            'eye_centre_hit_in_front_of_nasion_mm': eye,
            '_note': 'depth of the first hit at the sheet eye centres, relative to the nasion: negative = behind the '
                     'nasion (an eye recess is visible); > ~10 mm in front would mean a hair strand covers the eye'}


def face_zone_group(head):
    z = FACE_ZONE
    vg = head.vertex_groups.new(name='face_zone')
    for v in head.data.vertices:
        p = head.matrix_world @ v.co
        if p.y > z['y_max'] + 0.04:
            continue
        d = max(z['z_min'] - p.z, p.z - z['z_max'], abs(p.x) - z['x_max'], p.y - z['y_max'], 0.0)
        w = max(0.0, 1.0 - d / z['falloff'])
        if w > 0:
            vg.add([v.index], w, 'REPLACE')
    return vg


def shrinkwrap(head, target):
    import bpy
    face_zone_group(head)
    sw = head.modifiers.new('research_shrinkwrap', 'SHRINKWRAP')
    sw.target = target
    sw.wrap_method = 'PROJECT'
    sw.use_project_y = True
    sw.use_negative_direction = True
    sw.use_positive_direction = True
    sw.project_limit = LIMIT
    sw.vertex_group = 'face_zone'
    sm = head.modifiers.new('research_smooth', 'SMOOTH')
    sm.factor, sm.iterations, sm.vertex_group = 0.5, 3, 'face_zone'
    bpy.context.view_layer.objects.active = head
    for m in list(head.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.update()


def main():
    import bpy
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from fit_metrics import silhouette_error
    from method_a_autofit import Scene
    objs = fw.open_blend(fw.ORIGINAL)
    L = C.load_landmarks()
    top, bot, h = C.head_frame(objs)
    R = C.ref_to_blender(L, top, h)
    ref, s = import_wm5(R, bot)
    stats = wm5_stats(ref, R)
    stats['scale'] = round(s, 4)
    path_ref = C.out('C', 'wm5_ref.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path_ref, copy=True)
    # 2. reference renders (game face parts hidden)
    hide = [n for n in fw.FACE_PARTS]
    C.render_open_scene(C.out('C', 'nohair'), hair=False, hide=hide)
    fw.open_blend(path_ref)
    C.render_wire(C.out('C', 'wire'), ('WM5_ref',))
    # 3. shrinkwrap test
    objs = fw.open_blend(path_ref)
    S = Scene(objs)
    offsets = S.surface_offsets()
    shrinkwrap(objs['Head'], objs['WM5_ref'])
    S2 = Scene(objs)
    S2.mirror = S.mirror                      # mirror map of the clean (symmetric) head
    S2.symmetrise()
    S2.keep_offsets(offsets)
    S2.write()
    objs['WM5_ref'].hide_render = True
    err = silhouette_error(objs, R)
    path = C.out('C2', 'head_shrinkwrap.blend')
    bpy.ops.wm.save_as_mainfile(filepath=path, copy=True)
    C.save_json(C.out('C', 'metrics.json'), {'wm5': stats, 'shrinkwrap_vs_sheet3': err,
                                             'shrinkwrap_measure': C.strip_profile(fw.measure(objs))})
    print('[C] wm5', stats)
    print('[C] shrinkwrap summary', err['summary'])
    C.render_open_scene(C.out('C2', 'nohair'), hair=False, hide=('WM5_ref',))
    fw.open_blend(path)
    C.render_open_scene(C.out('C2', 'hair'), hair=True, hide=('WM5_ref',))
    fw.open_blend(path)
    C.render_wire(C.out('C2', 'wire'), ('Head',))


if __name__ == '__main__':
    main()
