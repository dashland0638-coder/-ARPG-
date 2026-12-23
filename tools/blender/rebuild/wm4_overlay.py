"""CHARACTER-REBUILD-004-A: white_mesh_4's outline over design sheet 3 (front / q30 / side / back), with the same
overlay tool as the game model (reference_scene.compare_candidate), at two alignments, sole on the sole:
  A: wm4's chin on the sheet's chin (the game rig's chin, 2.035)  -> shows the head and body length differences
  B: wm4's hair top on the sheet's hair top                         -> the same total height
wm4's chin is the slice analysis estimate (glb_parts.py, white_mesh_4-parts.json). The scaled copies are written to
the git-ignored work folder; the original GLB is only read.
  PY tools/blender/rebuild/wm4_overlay.py </dev/null"""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import reference_scene as RS          # noqa: E402
import glb_import_test as G           # noqa: E402

IMG = os.path.join(G.ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004')
SRC = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_4.glb')


def scaled_copy(k, path):
    G.reset()
    root, meshes = G.import_glb(SRC, 'wm4')
    G.fit(root, meshes)                       # sole 0, hair top 2.6396, centred
    root.scale = [s * k for s in root.scale]
    root.location = [c * k for c in root.location]
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_materials='NONE')


def main():
    parts = json.load(open(os.path.join(IMG, 'white_mesh_4-parts.json')))
    chin = parts['landmarks_m']['chin_estimate']
    lm = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))['views']['front']
    sheet_top_A = RS.CHIN_Z * (lm['sole'] - lm['hair_top']) / (lm['sole'] - lm['chin'])
    RS.SHEETS = {'sheet3': RS.SHEETS['sheet3']}
    os.makedirs(RS.WORK, exist_ok=True)
    for tag, k in (('wm4-A-chin', RS.CHIN_Z / chin), ('wm4-B-total', sheet_top_A / G.GAME_HEIGHT)):
        path = os.path.join(RS.WORK, tag + '.glb')
        scaled_copy(k, path)
        print('[wm4]', tag, 'scale', round(k, 4), flush=True)
        RS.compare_candidate(path, tag, IMG)


if __name__ == '__main__':
    main()
