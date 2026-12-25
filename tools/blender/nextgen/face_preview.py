"""The painted face with the hair and headgear round it, without the full bake (about half a minute): for tuning the faces.
python face_preview.py CHAR OUT.png [--az 0,40,90] [--exp neutral] [--size 460]"""
import argparse, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy
import numpy as np
from mathutils import Vector
import build_next as B
import facepaint as FP
import mats as MA

ap = argparse.ArgumentParser()
ap.add_argument('char')
ap.add_argument('out')
ap.add_argument('--az', default='0,40,90')
ap.add_argument('--exp', default='neutral')
ap.add_argument('--size', type=int, default=460)
ap.add_argument('--near', type=float, default=1.62, help='distance of the camera')
a = ap.parse_args()
B.choose(a.char)
bpy.ops.wm.read_factory_settings(use_empty=True)
parts = B.PARTS()
KEEP = ('skull', 'face', 'ear', 'scalp', 'hair', 'neck', 'collar', 'hood', 'hat', 'tie', 'goggles', 'braid', 'coat', 'shirt')
sc = bpy.context.scene
srgb = lambda c: np.where(np.asarray(c) <= .04045, np.asarray(c) / 12.92, ((np.asarray(c) + .055) / 1.055) ** 2.4)
mats = {}


def flat(n):
    m = bpy.data.materials.new('F_' + n)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    h = MA.TABLE[n][0] if n in MA.TABLE else 0x777777
    b.inputs['Base Color'].default_value = (*srgb(FP.rgb(h)), 1)
    b.inputs['Roughness'].default_value = .7
    return m


for k in {m for p in parts.values() for m in p['geo'].m} | {'face', 'skin'}:
    mats[k] = flat(k)
for m in ('skin', 'face'):
    mats[m].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(FP.SKIN), 1)
for k, p in parts.items():
    if k not in KEEP:
        continue
    ob = B.to_object(k, p['geo'], mats, 1.0, getattr(p['geo'], 'normals', None))
    if p['mirror']:
        B.mirrored(ob, k + '_2')
f = parts['face']['geo']
P, rows = f.wire
uv = np.zeros((len(P), 2))
T = []
for face, u in zip(f.f, f.uv):
    for i, c in zip(face, u):
        uv[i] = c
    T += [[face[0], face[i], face[i + 1]] for i in range(1, len(face) - 1)]
N = 640
pos, _ = FP.rasterize(uv, np.array(T), np.c_[P[:, 0] / .002514, rows], N)
img = FP.paint(pos[..., 0], pos[..., 1], np.ones((N, N, 3)) * FP.SKIN, a.exp)
im = bpy.data.images.new('facetex', N, N)
im.pixels.foreach_set(np.dstack([img[::-1], np.ones((N, N))]).astype(np.float32).ravel())
nt = mats['face'].node_tree
t = nt.nodes.new('ShaderNodeTexImage')
t.image = im
q = nt.nodes.new('ShaderNodeUVMap')
q.uv_map = 'atlas'
nt.links.new(q.outputs[0], t.inputs[0])
nt.links.new(t.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .64, .70, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = .75
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 85
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sc.collection.objects.link(sun)
sun.data.energy, sun.data.angle = 3.0, .5
sc.render.engine = 'CYCLES'
sc.cycles.samples, sc.cycles.use_denoising = 24, False
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = sc.render.resolution_y = a.size
C = Vector((0, -.06, 2.40 if a.near > 1.3 else 2.37))
out = []
for i, z in enumerate(float(x) for x in a.az.split(',')):
    r = math.radians(z)
    cam.location = C + Vector((math.sin(r), -math.cos(r), 0)) * a.near
    cam.rotation_euler = (C - cam.location).to_track_quat('-Z', 'Y').to_euler()
    s = r - .6
    sun.rotation_euler = (-Vector((math.sin(s), -math.cos(s), .9))).to_track_quat('-Z', 'Y').to_euler()
    p = f'{a.out}.{i}.png'
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    out.append(p)
from PIL import Image
o = Image.new('RGB', (a.size * len(out), a.size))
for i, p in enumerate(out):
    o.paste(Image.open(p).convert('RGB'), (i * a.size, 0))
    os.remove(p)
o.save(a.out)
