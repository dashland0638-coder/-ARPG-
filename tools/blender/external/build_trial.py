"""Trial fits of the external GLBs onto the shipping swordsman rig (CHARACTER-GLB-IMPORT-TEST-001).

TRIAL ONLY: the output goes to art/characters/warrior/external/trials/, never to public/ or the build's masters.
The shipping GLB (public/models/characters/warrior/warrior_main.glb) is read, not written. The rig (SF_Humanoid_L1,
16 joints), the bone positions, the weapon node and the LOD structure are kept, so the game's costume code can load
a trial in place of the shipping file (the browser test swaps the request; no game code changes).

  PY tools/blender/external/build_trial.py A|B|C [--out DIR]
    A  white_mesh_4 as the whole body (uniform fit to the game height)
    B  shipping body, head + hair replaced by white_mesh_5 (head-bone rigid)
    C  white_mesh_4 body below the neck + white_mesh_5 head, on the shipping rig
Weights: copied from the shipping body (nearest surface, interpolated), limited to 4 and normalised; head parts are
rigid to the head bone. Materials: the external meshes carry no UVs or textures, so they get one plain clay
material (A, C) or the skin texel of the shipping atlas (B).
"""
import argparse
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
GAME_GLB = os.path.join(ROOT, 'public', 'models', 'characters', 'warrior', 'warrior_main.glb')
EXT = os.path.join(ROOT, 'art', 'characters', 'warrior', 'external', 'originals')
WM4 = os.path.join(EXT, 'white_mesh_4.glb')
WM5_PATH = os.path.join(EXT, 'white_mesh_5.glb')
OUT = os.path.join(ROOT, 'art', 'characters', 'warrior', 'external', 'trials')
GAME_H = 2.6396
BUDGET = {'body': 28500, 'lod1': 15000, 'lod2': 4300}

# white_mesh_5 landmarks in its own (imported, Blender) coordinates, read off the profile:
# base plate z < -0.82, chin (menton) z = -0.49, nose tip y = -0.926 at z = 0.0, top of the hair z = 0.959
WM5 = {'path': WM5_PATH, 'chin_z': -0.49, 'nose_y': -0.926, 'top_z': 0.959, 'cut_z': -0.62}
GAME_HEAD = {'chin_z': 2.035, 'nose_y': -0.208, 'top_z': GAME_H}


def guard(p):
    p = os.path.realpath(p)
    if not p.startswith(os.path.realpath(OUT) + os.sep):
        sys.exit(f'refused: {p} (trials go to {OUT})')
    return p


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    return [o for o in bpy.data.objects if o not in before]


def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def decimate_to(ob, target):
    t = tris(ob)
    if t <= target:
        return t
    m = ob.modifiers.new('dec', 'DECIMATE')
    m.ratio = target / t
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)
    return tris(ob)


def delete_verts(ob, pred):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    kill = [v for v in bm.verts if pred(ob.matrix_world @ v.co)]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    return len(kill)


def game_parts():
    objs = import_glb(GAME_GLB)
    arm = next(o for o in objs if o.type == 'ARMATURE')
    body = bpy.data.objects['warrior_main_body']
    return arm, body, [bpy.data.objects[n] for n in ('warrior_main_body_LOD1', 'warrior_main_body_LOD2')]


def load_ext(path):
    ob = next(o for o in import_glb(path) if o.type == 'MESH')
    ob.parent = None
    apply_all(ob)
    ob.data.materials.clear()
    return ob


def fit_height(ob, height):
    pts = [v.co for v in ob.data.vertices]
    mn = Vector([min(p[i] for p in pts) for i in range(3)])
    mx = Vector([max(p[i] for p in pts) for i in range(3)])
    s = height / (mx.z - mn.z)
    for v in ob.data.vertices:
        v.co = Vector(((v.co.x - (mn.x + mx.x) / 2) * s, (v.co.y - (mn.y + mx.y) / 2) * s, (v.co.z - mn.z) * s))
    ob.data.update()
    return s


def wm5_head():
    """white_mesh_5 without the base plate and the lower neck, scaled so chin -> top of hair matches the game head,
    chin on the game chin, nose tip on the game nose tip"""
    ob = load_ext(WM5['path'])
    delete_verts(ob, lambda p: p.z < WM5['cut_z'])
    s = (GAME_HEAD['top_z'] - GAME_HEAD['chin_z']) / (WM5['top_z'] - WM5['chin_z'])
    xs = [v.co.x for v in ob.data.vertices]
    cx = (min(xs) + max(xs)) / 2
    for v in ob.data.vertices:
        v.co = Vector(((v.co.x - cx) * s, (v.co.y - WM5['nose_y']) * s + GAME_HEAD['nose_y'],
                       (v.co.z - WM5['chin_z']) * s + GAME_HEAD['chin_z']))
    ob.data.update()
    ob.name = 'trial_head_wm5'
    return ob, s


def transfer_weights(dst, src, arm):
    m = dst.modifiers.new('wt', 'DATA_TRANSFER')
    m.object = src
    m.use_vert_data = True
    m.data_types_verts = {'VGROUP_WEIGHTS'}
    m.vert_mapping = 'POLYINTERP_NEAREST'
    m.layers_vgroup_select_src = 'ALL'
    m.layers_vgroup_select_dst = 'NAME'
    bpy.context.view_layer.objects.active = dst
    for o in bpy.context.selected_objects:
        o.select_set(False)
    dst.select_set(True)
    bpy.ops.object.datalayout_transfer(modifier=m.name)
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)


def rigid(ob, bone):
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    g = ob.vertex_groups.new(name=bone)
    g.add([v.index for v in ob.data.vertices], 1.0, 'REPLACE')


def bind(ob, arm):
    ob.parent = arm
    ob.matrix_parent_inverse = arm.matrix_world.inverted()
    m = ob.modifiers.new('Armature', 'ARMATURE')
    m.object = arm


def join(objs, name):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def clay_material():
    m = bpy.data.materials.new('SF_Trial_Clay')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.66, 0.63, 0.6, 1)
    b.inputs['Roughness'].default_value = 0.7
    return m


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def skin_uv(body):
    """UV of a cheek vertex of the shipping body: the skin texel of the atlas"""
    uv = body.data.uv_layers.active.data
    best, buv = None, None
    for poly in body.data.polygons:
        for li in poly.loop_indices:
            co = body.data.vertices[body.data.loops[li].vertex_index].co
            d = (co - Vector((0.11, -0.17, 2.18))).length
            if best is None or d < best:
                best, buv = d, uv[li].uv.copy()
    return buv


def finish(arm, body, weapon_name='weapon_greatsword'):
    """LODs from the final body, export the trial with the shipping node names"""
    body.name = 'warrior_main_body'
    t0 = decimate_to(body, BUDGET['body'])
    lods = []
    for name, target in (('warrior_main_body_LOD1', BUDGET['lod1']), ('warrior_main_body_LOD2', BUDGET['lod2'])):
        c = body.copy()
        c.data = body.data.copy()
        bpy.context.scene.collection.objects.link(c)
        c.name = name
        c.modifiers.clear()
        if decimate_to(c, target) > target * 1.05:
            # collapse decimation stalls on thin, self-intersecting shells (white_mesh_5 hair): rebuild the LOD as a
            # voxel remesh of the body, decimate it, and copy the body's weights onto it
            for g in list(c.vertex_groups):
                c.vertex_groups.remove(g)
            c.data = body.data.copy()
            r = c.modifiers.new('vox', 'REMESH')
            r.mode, r.voxel_size = 'VOXEL', 0.012
            bpy.context.view_layer.objects.active = c
            bpy.ops.object.modifier_apply(modifier=r.name)
            decimate_to(c, target)
            smooth(c)
            src = body.copy()
            src.data = body.data
            src.modifiers.clear()
            bpy.context.scene.collection.objects.link(src)
            transfer_weights(c, src, arm)
            bpy.data.objects.remove(src)
            c.data.materials.clear()
            c.data.materials.append(body.data.materials[0])
        a = c.modifiers.new('Armature', 'ARMATURE')
        a.object = arm
        lods.append(c)
    return t0, [tris(c) for c in lods]


def export(path, arm, meshes):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in [arm] + meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_skins=True, export_animations=False, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=90,
                              export_def_bones=False, export_morph=False)


def build(variant, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, body, lods = game_parts()
    weapon = bpy.data.objects['weapon_greatsword']
    info = {'variant': variant}
    if variant == 'A':
        new = load_ext(WM4)
        info['scale'] = round(fit_height(new, GAME_H), 4)
        smooth(new)
        decimate_to(new, BUDGET['body'])
        transfer_weights(new, body, arm)
        new.data.materials.append(clay_material())
        final = new
    elif variant == 'B':
        head, s = wm5_head()
        info['head_scale'] = round(s, 4)
        # remove the shipping head + hair (vertices that follow the head / eyes bones)
        hi = {body.vertex_groups[n].index for n in ('head', 'eyes') if n in body.vertex_groups}
        bm_count = len(body.data.vertices)
        def head_w(v):
            return sum(g.weight for g in v.groups if g.group in hi)
        kill = {v.index for v in body.data.vertices if head_w(v) > 0.5}
        bm = bmesh.new()
        bm.from_mesh(body.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in kill], context='VERTS')
        bm.to_mesh(body.data)
        bm.free()
        info['removed_head_verts'] = len(kill)
        info['body_verts_before'] = bm_count
        room = BUDGET['body'] - tris(body)
        smooth(head)
        info['head_tris'] = decimate_to(head, max(3000, room))
        uv = skin_uv(bpy.data.objects['warrior_main_body_LOD1'])     # LOD1 still has the face
        head.data.uv_layers.new(name=body.data.uv_layers.active.name)
        for lp in head.data.uv_layers[0].data:
            lp.uv = uv
        head.data.materials.append(body.data.materials[0])
        rigid(head, 'head')
        body.modifiers.clear()
        body.parent = None
        apply_all(body)
        final = join([body, head], 'warrior_main_body')
    else:  # C
        new = load_ext(WM4)
        fit_height(new, GAME_H)
        # white_mesh_4 neck (narrowest above the shoulders) at z = 2.266 of 2.64; its head ball: centre / radius
        neck_z, centre, radius = 2.266, Vector((0.0, -0.01, 2.45)), 0.215
        delete_verts(new, lambda p: (p - centre).length < radius or (p.z > neck_z + 0.02 and abs(p.x) < 0.16 and p.y < 0.06))
        # the 5-head game head sits on a lower neck: scale the body so its neck lands under the game chin
        k = (GAME_HEAD['chin_z'] + 0.06) / neck_z
        for v in new.data.vertices:
            v.co = v.co * k
        new.data.update()
        info['body_scale_after_fit'] = round(k, 4)
        head, s = wm5_head()
        info['head_scale'] = round(s, 4)
        smooth(new)
        smooth(head)
        info['head_tris'] = decimate_to(head, 9000)
        decimate_to(new, BUDGET['body'] - info['head_tris'])
        transfer_weights(new, body, arm)
        rigid(head, 'head')
        mat = clay_material()
        new.data.materials.append(mat)
        head.data.materials.append(mat)
        final = join([new, head], 'warrior_main_body')
    for o in [body] + lods:
        if o.name in bpy.data.objects and o is not final:
            bpy.data.objects.remove(o)
    final.modifiers.clear()
    final.parent = None
    bind(final, arm)
    t0, tl = finish(arm, final)
    info['tris'] = {'body': t0, 'lod1': tl[0], 'lod2': tl[1], 'weapon': tris(weapon)}
    path = guard(os.path.join(out_dir, f'trial_{variant}.glb'))
    os.makedirs(out_dir, exist_ok=True)
    meshes = [bpy.data.objects[n] for n in ('warrior_main_body', 'warrior_main_body_LOD1', 'warrior_main_body_LOD2')] + [weapon]
    export(path, arm, meshes)
    info['file'] = os.path.relpath(path, ROOT)
    info['bytes'] = os.path.getsize(path)
    info['groups'] = sorted(g.name for g in final.vertex_groups)
    print('[trial]', json.dumps(info), flush=True)
    return info


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('variant', choices=('A', 'B', 'C'))
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    build(a.variant, a.out)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
