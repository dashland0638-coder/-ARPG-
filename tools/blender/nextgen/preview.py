"""Quick look at the parts while modelling: flat colours (or the baked GLB later), Cycles, chosen views.
python preview.py OUT_PREFIX [--az 0,45,90,180] [--y 0,2.8] [--only part,part] [--size 900]"""
import argparse, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy
from mathutils import Vector
import numpy as np

COL = dict(coat=(.105, .070, .042), tan=(.25, .145, .062), dark=(.030, .028, .031), pants=(.022, .020, .021), leather=(.10, .050, .025),
           leather_dk=(.035, .026, .022), boot_cap=(.045, .028, .020), brass=(.42, .26, .10), skin=(.78, .50, .36), hair=(.14, .075, .048),
           face=(.78, .50, .36), hair_dk=(.05, .03, .022), rib=(.05, .043, .04), rubber=(.035, .03, .027), grip=(.02, .018, .018), cord=(.06, .04, .03))


def material(name):
    m = bpy.data.materials.get('P_' + name)
    if m:
        return m
    m = bpy.data.materials.new('P_' + name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*COL.get(name, (.5, .5, .5)), 1)
    b.inputs['Roughness'].default_value = .35 if name == 'brass' else .5 if 'leather' in name or name == 'boot_cap' else .75
    b.inputs['Metallic'].default_value = .9 if name == 'brass' else 0
    return m


def to_object(name, g, col=None):
    V = g.V()
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], -p[2], p[1]) for p in V], [], g.f)
    names = sorted(set(g.m))
    for n in names:
        me.materials.append(material(n))
    me.polygons.foreach_set('material_index', [names.index(m) for m in g.m])
    me.polygons.foreach_set('use_smooth', [True] * len(g.f))
    me.set_sharp_from_angle(angle=math.radians(48))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def setup():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 20
    sc.cycles.use_denoising = True
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .78, .85, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .9
    sc.view_settings.view_transform = 'Standard'
    return sc


def shoot(out, azs, y0, y1, size=900, cx=0.0, aspect=0.75, el=0.0):
    sc = bpy.context.scene
    c = bpy.data.cameras.new('c')
    c.type = 'ORTHO'
    co = bpy.data.objects.new('c', c)
    sc.collection.objects.link(co)
    sc.camera = co
    L = []
    for e, ang in ((3.6, 3), (1.6, 10)):
        l = bpy.data.lights.new('s', 'SUN')
        l.energy, l.angle = e, math.radians(ang)
        lo = bpy.data.objects.new('s', l)
        sc.collection.objects.link(lo)
        L.append(lo)
    h = y1 - y0
    c.ortho_scale = h * max(1, aspect)
    c.sensor_fit = 'VERTICAL' if aspect < 1 else 'HORIZONTAL'
    c.ortho_scale = h if aspect < 1 else h * aspect
    sc.render.resolution_y = size
    sc.render.resolution_x = int(size * aspect)
    files = []
    for az in azs:
        t, e = math.radians(az), math.radians(el)
        d = Vector((math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e)))
        side = Vector((math.cos(t), math.sin(t), 0))
        co.location = Vector((cx * math.cos(t), cx * math.sin(t), (y0 + y1) / 2)) + d * 8
        co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        L[0].rotation_euler = (-(d * .9 - side * .9 + Vector((0, 0, 1.0)))).to_track_quat('-Z', 'Y').to_euler()
        L[1].rotation_euler = (-(-d * .8 + side * 1.0 + Vector((0, 0, .7)))).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{out}_{int(az)}.png'
        bpy.ops.render.render(write_still=True)
        files.append(sc.render.filepath)
    from subprocess import run
    run(['python3', '-c', 'import sys;from PIL import Image\nI=[Image.open(f).convert("RGB") for f in sys.argv[2:]]\n'
         'o=Image.new("RGB",(sum(i.width for i in I),I[0].height));x=0\nfor i in I:o.paste(i,(x,0));x+=i.width\no.save(sys.argv[1])', out + '.jpg', *files])


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--az', default='0,45,90,180')
    ap.add_argument('--y', default='-0.02,2.82')
    ap.add_argument('--only')
    ap.add_argument('--size', type=int, default=900)
    ap.add_argument('--aspect', type=float, default=.55)
    ap.add_argument('--cx', type=float, default=0)
    ap.add_argument('--head', action='store_true')
    ap.add_argument('--char', default='warrior')
    a = ap.parse_args([x.replace('--y=', '--y=') for x in sys.argv[1:]])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup()
    if a.char != 'warrior':
        import importlib
        C = importlib.import_module(a.char)
        P = C.parts()
        at = {'weapon_dagger': (.45, .2), 'weapon_knife': (.62, .2), 'weapon_bow': (1.15, 1.35), 'weapon_arrow': (1.10, 1.35), 'weapon_staff': (.62, 1.86), 'weapon_sword': (-.75, 1.2), 'weapon_shield': (.62, 1.335)}
        for n, g in C.weapons().items():
            P[n] = dict(geo=C.stowed(n, g) if hasattr(C, 'stowed') else g.map(lambda V: V + [*at[n], 0]), mirror=False)
        for n, t in C.MA.TABLE.items():
            c = [((t[0] >> k) & 255) / 255 for k in (16, 8, 0)]
            COL[n] = tuple(x ** 2.2 for x in c)
    else:
        import garment
        P = garment.parts()
    if a.head:
        import headhair
        headhair.style(short=.0)
        P.update(headhair.parts())
    tot = 0
    for k, d in P.items():
        if a.only and k not in a.only.split(','):
            continue
        g = d['geo']
        n = g.tris() * (2 if d['mirror'] else 1)
        tot += n
        print(f'{k:10s} {n}')
        to_object(k, g)
        if d['mirror']:
            to_object(k + '_m', g.mirror())
    print('total', tot)
    shoot(a.out, [float(x) for x in a.az.split(',')], *[float(x) for x in a.y.split(',')], a.size, a.cx, a.aspect)
