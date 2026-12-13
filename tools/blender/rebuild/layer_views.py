"""Stage-3 deliverables (CHARACTER-REBUILD-002 plan §3): layer images and section images of the costume.

  python tools/blender/rebuild/layer_views.py [warrior_main] --out DIR [--tag stage3]

Builds the parts (no bake, no export), gives each of the sheets' seven layers a flat colour, and writes:
  <tag>-layers.jpg    front and 45 deg views with the layers peeled from the outside: all, without (1) the hood
                      mantle, without (1)(2) (the gear (4) over the inner), and the base (3)(5)(6)(7) only
  <tag>-sections.jpg  horizontal sections at five heights, seen from above (front down), one colour per layer:
                      the order of the layers and the gaps between them
Diagnostic images only: nothing is exported.
"""
import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(TOOLS))
sys.path.insert(0, TOOLS)
sys.path.insert(0, os.path.join(TOOLS, 'characters'))
sys.path.insert(0, os.path.join(TOOLS, 'external'))

import bpy  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

import glb_import_test as G  # noqa: E402
from sfchar import materials as MT  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import textures as TX  # noqa: E402

# layer number, label, colour (0-255), name prefixes
LAYERS = [
    (1, 'hood mantle', (150, 96, 60), ('MantleCoat', 'Cape', 'Hood', 'MantleSleeve')),
    (2, 'mid coat', (70, 74, 84), ('MidCoat',)),
    (3, 'inner', (70, 200, 200), ('InnerShirt', 'InnerNeck', 'InnerSleeve')),
    (4, 'belts / gear', (230, 170, 30), ('WaistBelt', 'WaistBuckle', 'SwordBelt', 'SwordFrog', 'FrogRing', 'Harness',
                                         'Pouch', 'BackPouch')),
    (5, 'pants', (96, 120, 150), ('Pants', 'PantCuff')),
    (6, 'gloves / arm boards', (120, 60, 120), ('Palm', 'Fingers', 'Thumb', 'GloveCuff', 'GloveTab', 'Knuckle',
                                                'ArmBoard', 'ArmStrap')),
    (7, 'boots', (60, 40, 30), ('Boot',)),
]
OTHER = (150, 150, 150)        # head, hair, neck (not costume layers): grey, unlike any layer colour
PEEL = [('all layers', set()), ('without 1', {1}), ('without 1 2', {1, 2}), ('base 3 5 6 7', {1, 2, 4})]
SECTIONS = (2.00, 1.80, 1.62, 1.33, 1.12, 0.85, 0.35)    # heights (m): collar, chest, harness ring, belt, hips,
# coat hem, boot cuff
DRAW_ORDER = (0, 3, 5, 6, 7, 2, 1, 4)        # sections: inside first, the outer layers and the belt over them


def layer_of(name):
    for n, _, _, pre in LAYERS:
        if name.startswith(pre):
            return n
    return 0


def main(argv):
    cid = next((a for a in argv if not a.startswith('-')), 'warrior_main')
    out = argv[argv.index('--out') + 1]
    tag = argv[argv.index('--tag') + 1] if '--tag' in argv else 'stage3'
    os.makedirs(out, exist_ok=True)
    char = importlib.import_module(cid)
    meta = char.META
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = RG.load_spec(meta['classKey'])
    col = M.collection(meta['id'])
    eye = TX.to_blender_image('T_Eye_' + meta['id'], TX.eye_image(**meta.get('eye', {})))
    kit, _, weapon = char.build(spec, MT.make, eye, col)
    for ob, _ in weapon:
        bpy.data.objects.remove(ob)
    parts = {n: d['obj'] for n, d in kit.parts.items()}
    def flat(name, rgb):
        # the layer colour also as a weak emission, so the lighting does not wash the colours together
        m = G.clay(name, tuple(c / 255 for c in rgb) + (1,))
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Emission Color'].default_value = tuple(c / 255 for c in rgb) + (1,)
        b.inputs['Emission Strength'].default_value = 0.45
        return m
    mats = {n: flat('L%d' % n, rgb) for n, _, rgb, _ in LAYERS}
    mats[0] = flat('L0', OTHER)
    for name, ob in parts.items():
        ob.data.materials.clear()
        ob.data.materials.append(mats[layer_of(name)])

    # ---- peeled views
    sc, cam = G.setup_scene(24, (360, 720))
    tmp = os.path.join(out, '_tmp.png')
    tiles = []
    for i, (label, hide) in enumerate(PEEL):
        for name, ob in parts.items():
            ob.hide_render = layer_of(name) in hide
        for yaw in (0, 45, 180):
            G.aim(cam, yaw, (0, 0, 1.32), 10.0, 2.9)
            sc.render.filepath = tmp
            bpy.ops.render.render(write_still=True)
            im = Image.open(tmp).convert('RGB')
            ImageDraw.Draw(im).text((8, 8), f'{label} / {yaw} deg', fill=(255, 255, 255))
            tiles.append(im)
    os.remove(tmp)
    w, h = tiles[0].size
    sheet = Image.new('RGB', (w * len(tiles), h + 60), (30, 31, 36))
    for i, im in enumerate(tiles):
        sheet.paste(im, (i * w, 0))
    d = ImageDraw.Draw(sheet)
    for i, (n, label, rgb, _) in enumerate(LAYERS):
        d.rectangle((10 + i * 200, h + 20, 30 + i * 200, h + 40), fill=rgb)
        d.text((36 + i * 200, h + 24), f'{n} {label}', fill=(230, 230, 230))
    sheet.save(os.path.join(out, f'{tag}-layers.jpg'), quality=86)

    # ---- sections: edge / plane intersections, top view (Blender x right, -y = front drawn at the bottom)
    S, PX = 420, 330.0            # panel size, pixels per metre
    panels = []
    for hgt in SECTIONS:
        im = Image.new('RGB', (S, S), (24, 25, 29))
        dr = ImageDraw.Draw(im)
        dr.line((S / 2, 0, S / 2, S), fill=(50, 50, 56))
        dr.line((0, S / 2, S, S / 2), fill=(50, 50, 56))
        # inner layers first, outer layers drawn over them (DRAW_ORDER)
        for name, ob in sorted(parts.items(), key=lambda kv: DRAW_ORDER.index(layer_of(kv[0]))):
            rgb = OTHER if layer_of(name) == 0 else LAYERS[layer_of(name) - 1][2]
            mw = ob.matrix_world
            me = ob.data
            vs = [mw @ v.co for v in me.vertices]
            for f in me.polygons:
                cut = []
                ids = list(f.vertices)
                for i in range(len(ids)):
                    a, b = vs[ids[i]], vs[ids[(i + 1) % len(ids)]]
                    if (a.z - hgt) * (b.z - hgt) > 0 or a.z == b.z:
                        continue
                    t = (hgt - a.z) / (b.z - a.z)
                    cut.append((S / 2 + (a.x + (b.x - a.x) * t) * PX, S / 2 - (a.y + (b.y - a.y) * t) * PX))
                if len(cut) >= 2:                 # -y (front) drawn toward the bottom
                    dr.line(cut[:2], fill=rgb, width=2)
        dr.text((6, 6), f'y = {hgt:.2f} m (front down)', fill=(230, 230, 230))
        dr.text((6, S - 16), '10 cm', fill=(200, 200, 200))
        dr.line((50, S - 10, 50 + 0.1 * PX, S - 10), fill=(200, 200, 200), width=2)
        panels.append(im)
    sec = Image.new('RGB', (S * len(panels), S), (24, 25, 29))
    for i, im in enumerate(panels):
        sec.paste(im, (i * S, 0))
    sec.save(os.path.join(out, f'{tag}-sections.jpg'), quality=90)
    print('[layer-views]', os.path.join(out, f'{tag}-layers.jpg'), os.path.join(out, f'{tag}-sections.jpg'))


if __name__ == '__main__':
    main(sys.argv[1:])
