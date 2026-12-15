"""CHARACTER-GLB-IMPORT-TEST-002: show which faces face away from the camera (inverted / inside-out faces).

Renders the LOD shown at game distance (LOD1; the single mesh for a raw GLB) with a diagnostic material:
grey = front face, red = back face seen from the camera. Red patches inside the silhouette mean the
surface normal points inward there (wrong winding) or a back shell shows through a hole / self-intersection.

Usage: python backface_render.py OUT_DIR <glb...>     (bpy as a module; writes only into OUT_DIR)
"""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import glb_import_test as G  # noqa: E402


def backface_material():
    m = bpy.data.materials.new('diag_backface')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    front = nt.nodes.new('ShaderNodeBsdfPrincipled')
    front.inputs['Base Color'].default_value = (0.62, 0.6, 0.58, 1)
    back = nt.nodes.new('ShaderNodeEmission')
    back.inputs['Color'].default_value = (0.9, 0.05, 0.05, 1)
    back.inputs['Strength'].default_value = 1.0
    mix = nt.nodes.new('ShaderNodeMixShader')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(geo.outputs['Backfacing'], mix.inputs['Fac'])
    nt.links.new(front.outputs['BSDF'], mix.inputs[1])
    nt.links.new(back.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m


def main(out, paths):
    from PIL import Image, ImageDraw
    os.makedirs(G.guard(out), exist_ok=True)
    cells = {'front': [], 'side': []}
    for path in paths:
        G.reset()
        label = 'game' if os.path.basename(path) == 'warrior_main.glb' else os.path.splitext(os.path.basename(path))[0]
        root, meshes = G.import_glb(path, label)
        lod1 = [o for o in meshes if o.name.endswith('_LOD1')]
        show = lod1 or [o for o in meshes if not o.name.startswith('weapon_')]
        for o in meshes:
            o.hide_render = o not in show
        G.fit(root, show)
        mat = backface_material()
        for o in show:
            o.data.materials.clear()
            o.data.materials.append(mat)
        sc, cam = G.setup_scene(16, (420, 560))
        for view, yaw in (('front', 0), ('side', 90)):
            G.aim(cam, yaw, (0, 0, G.GAME_HEIGHT / 2), 9, G.GAME_HEIGHT * 1.12 * 1.33)
            f = os.path.join(out, f'_backface-{label}-{view}.png')
            sc.render.filepath = G.guard(f)
            bpy.ops.render.render(write_still=True)
            cells[view].append((label, f))
    for view, cs in cells.items():
        w, h = Image.open(cs[0][1]).size
        s = Image.new('RGB', (w * len(cs), h + 24), (24, 24, 28))
        d = ImageDraw.Draw(s)
        for i, (label, f) in enumerate(cs):
            s.paste(Image.open(f).convert('RGB'), (i * w, 24))
            d.text((i * w + 8, 6), f'{label}  [LOD1, red = back face, {view}]', fill=(235, 235, 235))
        s.save(G.guard(os.path.join(out, f'backface-{view}.png')))
        print('[backface]', os.path.join(out, f'backface-{view}.png'), flush=True)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(a[0], a[1:])
