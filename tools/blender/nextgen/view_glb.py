"""Look at the built GLB with its own textures (LOD0 + face, or --lod 1): python view_glb.py GLB OUT [--az ..] [--y a,b]"""
import argparse
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import preview as PV
ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--az', default='0,45,90,180')
ap.add_argument('--y', default='-0.02,2.82')
ap.add_argument('--size', type=int, default=900)
ap.add_argument('--aspect', type=float, default=.55)
ap.add_argument('--cx', type=float, default=0)
ap.add_argument('--lod', type=int, default=0)
ap.add_argument('--tile', type=int, default=0)
a = ap.parse_args()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.glb)
PV.setup()
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    n = o.name
    lod = 1 if '_LOD1' in n else 2 if '_LOD2' in n else 0
    o.hide_render = n.startswith('weapon') or 'Ico' in n or not (n.endswith('_face') or lod == a.lod)
    if n.endswith('_face') and a.tile:
        for l in o.data.uv_layers[0].data:
            l.uv.x += (a.tile % 3) / 3
            l.uv.y -= (a.tile // 3) / 3
PV.shoot(a.out, [float(x) for x in a.az.split(',')], *[float(x) for x in a.y.split(',')], a.size, a.cx, a.aspect)
