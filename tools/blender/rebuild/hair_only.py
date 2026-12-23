"""CHARACTER-REBUILD-005 Phase A: rebuild only the white_mesh_5 hair on a built head scene (quick iteration).

    python hair_only.py --head <warrior_wm4_sheet_head.blend> --out <new_head.blend>

Opens the head scene the full build saved, drops its WM5_Hair, runs wm5_hair.prepare() on the scene's Head (the
same steps the build runs) and saves the result to --out. The full build (build_character.py) stays the source of
the shipped work GLB; this only previews the hair.
"""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))


def arg(name):
    a = sys.argv
    return a[a.index(name) + 1] if name in a else None


def main():
    src, out = arg('--head'), arg('--out')
    bpy.ops.wm.open_mainfile(filepath=src)
    head = bpy.data.objects['Head']
    old = bpy.data.objects.get('WM5_Hair')
    cols = list(old.users_collection) if old else []
    mat = old.data.materials[0] if old and old.data.materials else None
    props = {k: old[k] for k in old.keys()} if old else {}
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    import wm5_hair
    hair = wm5_hair.prepare(head)
    for c in cols:
        if hair.name not in c.objects:
            c.objects.link(hair)
    for c in list(hair.users_collection):
        if c not in cols and cols:
            c.objects.unlink(hair)
    for k, v in props.items():
        if k not in hair.keys():
            hair[k] = v
    if mat:
        hair.data.materials.clear()
        hair.data.materials.append(mat)
    bpy.ops.wm.save_as_mainfile(filepath=out)
    print('[hair_only] saved', out, len(hair.data.polygons), 'faces')


main()
