"""The heads for the face comparison page (face-studio.html, previews and the dev server only): no clothes, the hair apart, flat colours.
python face_studio.py CHAR OUT.glb [--face A|B]    without --face: the painted face of before. Nodes: face, bald, hair"""
import argparse, io, json, math, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy
import numpy as np
from PIL import Image
import build_next as B
import facepaint as FP
import mats as MA
from sfchar import model as M

ap = argparse.ArgumentParser()
ap.add_argument('char')
ap.add_argument('out')
ap.add_argument('--face', choices=('A', 'B'))
ap.add_argument('--tile', type=int, default=512)
a = ap.parse_args()
B.choose(a.char)
bpy.ops.wm.read_factory_settings(use_empty=True)
parts = B.PARTS()
sculpt = None
if a.face:
    import facesculpt as FS
    spec = FS.variant(a.face)
    FP.style(skin=dict(FS.PAINT, **spec.get('paint', {}))['skin'])
    sculpt = FS.build(spec)
    parts['face']['geo'], parts['skull']['geo'], parts['ear']['geo'] = sculpt['face'], sculpt['skull'], FS.ear(spec)
srgb = lambda c: np.where(np.asarray(c) <= .04045, np.asarray(c) / 12.92, ((np.asarray(c) + .055) / 1.055) ** 2.4)


def flat(n, c, image=None):
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(c), 1)
    b.inputs['Roughness'].default_value = .62
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    return m


g = parts['face']['geo']
uv = np.zeros((g.n, 2))
tris = []
for f, u in zip(g.f, g.uv):
    for i, q in zip(f, u):
        uv[i] = q
    tris += [[f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1)]
if sculpt:
    tiles = [FS.paint(sculpt['sculpt'], e, a.tile) for e in FP.EXPRESSIONS]
else:
    P, rows = g.wire
    pos, _ = FP.rasterize(uv, tris, np.c_[P[:, 0] / .002514, rows], a.tile)
    tiles = [FP.paint(pos[..., 0], pos[..., 1], np.ones((a.tile, a.tile, 3)) * FP.SKIN, e) for e in FP.EXPRESSIONS]
sheet = np.vstack([np.hstack(tiles[i:i + 3]) for i in (0, 3, 6)])
jpg = a.out + '.face.jpg'
Image.fromarray((sheet * 255 + .5).astype('uint8')).save(jpg, quality=88)
colour = lambda n: FP.SKIN if n in ('skin', 'face') else FP.rgb(MA.TABLE[n][0] if n in MA.TABLE else 0x777777)
mats = {n: flat(n, colour(n)) for n in {m for p in parts.values() for m in p['geo'].m} | {'skin', 'face'}}
groups = {'bald': [], 'hair': [], 'face': []}
for k, p in parts.items():
    w = {'face': 'face', 'skull': 'bald', 'ear': 'bald', 'neck': 'bald', 'hair': 'hair', 'scalp': 'hair'}.get(k)
    if not w:
        continue
    ob = B.to_object(k, p['geo'], mats, 1.0, getattr(p['geo'], 'normals', None))
    groups[w].append(ob)
    if p['mirror']:
        groups[w].append(B.mirrored(ob, k + '_2'))
for w, obs in groups.items():
    ob = M.join(obs, w) if len(obs) > 1 else obs[0]
    ob.name = ob.data.name = w
    for n in ('puv', 'pdim'):
        if n in ob.data.uv_layers:
            ob.data.uv_layers.remove(ob.data.uv_layers[n])
    if w != 'face':
        ob.data.uv_layers.remove(ob.data.uv_layers['atlas'])
    else:
        ob.data.materials.clear()
        ob.data.materials.append(flat('SF_Face', (1, 1, 1), bpy.data.images.load(os.path.abspath(jpg))))
        ob.data.polygons.foreach_set('material_index', [0] * len(ob.data.polygons))
        lay = ob.data.uv_layers['atlas'].data
        q = np.empty(len(lay) * 2, np.float32)
        lay.foreach_get('uv', q)
        q = q.reshape(-1, 2)
        lay.foreach_set('uv', np.stack([q[:, 0] / 3, 1 - (1 - q[:, 1]) / 3], 1).ravel())
bpy.ops.export_scene.gltf(filepath=a.out, export_format='GLB', export_yup=True, export_animations=False, export_normals=True, export_image_format='AUTO', export_morph=False)
if sculpt:
    import glbmorph
    print('morph', glbmorph.add(a.out, 'face', g.V(), g.normals, uv / 3 + [0, 2 / 3], sculpt['shapes']))
os.remove(jpg)
print('studio', a.out, os.path.getsize(a.out))
