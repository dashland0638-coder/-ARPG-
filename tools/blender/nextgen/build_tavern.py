"""CHARACTER-REBUILD-NEXT: the people of the tavern as still, posed figures (tavern.py), one GLB with one shared atlas.

  python tools/blender/nextgen/build_tavern.py [--set folk|cast] [--only a,b] [--preview PREFIX [--az 0,45]] [--draft] [--out DIR]

Each person is built in the rig's rest pose, skinned by the same rules as the player characters, bent into a pose here and exported as a
plain mesh (no bones): the game only breathes and turns them in the vertex shader (src/render/tavern-folk.js). A person with two poses
(the traveller sits in the tavern and stands on the road) shares the texture. Nodes: <person>_<pose> and <person>_<pose>_S (a coarse shape
that only casts the shadow). extras: sf_folk, neck / hip heights for the shader.
"""
import argparse
import importlib
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(BL))
sys.path[:0] = [HERE, BL, os.path.join(BL, 'rebuild'), os.path.join(BL, 'characters')]

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import build_next as BN  # noqa: E402
from sfchar import bake as BK  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import weights as W  # noqa: E402

SCALE = {'sit': .82, 'stand': .90}            # seated: stools and tables are built for this size. standing: nearer to the player (1.0)
CAST_SCALE = 1.0                              # the party members are the player's own characters: their size does not change when they are played
SEAT = -.560                                  # the hips on the stool
FOOT = dict(hipL=(-98, 0, -7), hipR=(-98, 0, 7), kneeL=(103, 0, 0), kneeR=(100, 0, 0), ankleL=(-5, 0, 0), ankleR=(-2, 0, 0))
LAP = dict(clothBL=(62, 0, 0), clothBR=(62, 0, 0))   # cloth behind hangs down over the stool
# pose: bone -> degrees about x (then y, then z); 'y': height of the hips
POSES = {
    'traveler': {'sit': dict(FOOT, **LAP, y=SEAT, waist=(9, 0, 0), head=(9, -5, 0), shoulderR=(-30, 0, 9), elbowR=(-62, -34, 0), handR=(-7, 0, 0), shoulderL=(-20, 0, -9), elbowL=(-66, 44, 0)),
                 'stand': dict(empty=1, waist=(2, 0, 0), head=(5, 0, 0), hipL=(-3, 0, -2), hipR=(4, 0, 2), kneeR=(3, 0, 0), kneeL=(4, 0, 0), shoulderR=(-4, 0, 7), elbowR=(-14, -10, 0), shoulderL=(4, 0, -7), elbowL=(-16, 10, 0))},
    'barkeep': {'stand': dict(waist=(3, 5, 0), head=(6, 6, 0), hipL=(0, 0, -5), hipR=(0, 0, 5), shoulderL=(-24, 0, -9), elbowL=(-84, 34, 0), handL=(15, 0, 0), shoulderR=(-30, 0, 12), elbowR=(-86, -46, 0), handR=(16, 0, 0))},
    'smith': {'stand': dict(waist=(1, -4, 0), head=(4, 7, 0), hipL=(-4, 0, -7), hipR=(3, 0, 7), kneeL=(5, 0, 0), kneeR=(2, 0, 0), shoulderR=(5, 0, 9), elbowR=(-34, -14, 0), shoulderL=(-3, 0, -8), elbowL=(-28, 12, 0))},
    'scholar': {'sit': dict(FOOT, **LAP, y=SEAT, waist=(8, 6, 0), head=(-1, 8, 3), shoulderR=(-34, 0, 12), elbowR=(-92, 4, 0), handR=(-14, 0, 0), shoulderL=(-28, 0, -6), elbowL=(-60, 40, 0))},
    'hunter': {'sit': dict(FOOT, **LAP, y=SEAT, waist=(13, -5, 0), head=(-4, -8, -3), shoulderR=(-44, 0, 10), elbowR=(-52, -14, 0), handR=(-7, 0, 0), shoulderL=(-34, 0, -12), elbowL=(-58, 46, 0))},
    'carter': {'sit': dict(FOOT, **LAP, y=SEAT, waist=(16, 0, 0), head=(10, 0, 0), shoulderR=(-42, 0, 10), elbowR=(-52, -30, 0), handR=(-12, 0, 0), shoulderL=(-38, 0, -10), elbowL=(-54, 40, 0))},
}
CUP = (.2191, 1.268, .010)                      # tavern.py CUP
TRIS, TRIS_S = 10500, 900
TRIS_OF = {'traveler': 14000}      # wide plain cloth folds: fewer faces let the lining show through
T0 = time.time()


def log(*a):
    print(f'[tavern {time.time() - T0:5.1f}s]', *a, flush=True)


def fresh():
    """the outfit modules keep their colours and head sizes in globals: load them anew for every person"""
    for n in ('tavern', 'wanderer', 'mage', 'archer', 'warknight', 'rogue', 'garment', 'headhair', 'facepaint', 'mats', 'berserker', 'hawkeye', 'archmage'):
        sys.modules.pop(n, None)
    return importlib.import_module('mats'), importlib.import_module('facepaint')


def rot(d):
    x, y, z = (math.radians(v) for v in d)
    c, s = math.cos, math.sin
    X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]])
    Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]])
    Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]])
    return Z @ Y @ X


def matrices(spec, pose):
    out = {}
    for b in spec['bones']:
        n, p = b['name'], np.array(spec['pos'][b['name']], float)
        r = pose.get(n, (0, 0, 0))
        if n == 'spine':
            r = tuple(v / 2 for v in pose.get('waist', (0, 0, 0)))
        m = np.eye(4)
        m[:3, :3] = rot(r)
        m[:3, 3] = p - m[:3, :3] @ p + (np.array([0, pose.get('y', 0), 0]) if n == 'root' else 0)
        out[n] = out[b['parent']] @ m if b['parent'] else m
    for n, h, sx in (('prop', 'handR', 1), ('propL', 'handL', -1)):               # a mug stays upright in the hand; pose 'empty': nothing in it
        c = np.array([sx * CUP[0], CUP[1], CUP[2]])
        at = (out[h] @ np.r_[c, 1])[:3]
        m = np.eye(4)
        if pose.get('empty'):
            m[:3, :3] = 0
        m[:3, 3] = at - m[:3, :3] @ c
        out[n] = m
    return out


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def put_coords(me, co):
    me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.update()


B2T = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)                       # blender (z up, -y forward) -> three


def bend(ob, spec, pose, floor=True):
    """linear blend skinning by the vertex groups, normals included"""
    me = ob.data
    Ms = matrices(spec, pose)
    names = [g.name for g in ob.vertex_groups]
    mats = np.array([Ms.get(n, np.eye(4)) for n in names])
    A = np.zeros((len(me.vertices), 4, 4))
    for v in me.vertices:
        t = 0
        for g in v.groups:
            if names[g.group] in Ms and g.weight > 0:
                A[v.index] += mats[g.group] * g.weight
                t += g.weight
        A[v.index] = A[v.index] / t if t else np.eye(4)
    cn = np.array([c.vector[:] for c in me.corner_normals]) @ B2T.T
    li = np.array([l.vertex_index for l in me.loops])
    P = coords(me) @ B2T.T
    Q = np.einsum('nij,nj->ni', A[:, :3, :3], P) + A[:, :3, 3]
    if floor:                                                                  # cloth longer than the seat is high lies on the floor
        d = np.maximum(.030 - Q[:, 1], 0)
        r = np.hypot(Q[:, 0], Q[:, 2]) + 1e-6
        long_ = d > .06
        k = 1 + np.where(long_, d * .55 / r, 0)
        Q[:, 0] *= k
        Q[:, 2] *= k
        Q[:, 1] = np.where(long_, .012 + .018 * np.exp(-d * 6) + .012 * np.abs(np.sin(17 * Q[:, 0] + 13 * Q[:, 2])), Q[:, 1])
    N = np.einsum('nij,nj->ni', A[li][:, :3, :3], cn)
    put_coords(me, Q @ B2T)
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    me.normals_split_custom_set([tuple(v) for v in N @ B2T])


def carry_normals(src, dst):
    """the reduced face shades like the full one: its normals are read from the nearest place of the original"""
    bpy.context.view_layer.objects.active = dst
    m = dst.modifiers.new('n', 'DATA_TRANSFER')
    m.object, m.use_loop_data, m.data_types_loops, m.loop_mapping = src, True, {'CUSTOM_NORMAL'}, 'POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier=m.name)


def face_tile(face_geo, face, FP, hidden, size, samples):
    P, rows = face_geo.wire
    uv = np.zeros((face_geo.n, 2))
    for f, u in zip(face_geo.f, face_geo.uv):
        for i, q in zip(f, u):
            uv[i] = q
    T = [[f[0], f[i], f[i + 1]] for f in face_geo.f for i in range(1, len(f) - 1)]
    pos, _ = FP.rasterize(uv, T, np.c_[P[:, 0] / .002514, rows], size)
    fao = BN.bake_ao([face], size, samples)[..., :1]
    fk = (1 - .55 * (1 - np.clip(fao, 0, 1))) ** np.array([.62, .74, .80])
    skin = np.ones((size, size, 3)) * FP.SKIN * fk
    if hidden:                                                                 # under the hood: no eyes, only shade that lets go of the mouth and the chin
        exp = FP.EXP['neutral']
        FP.eye = FP.brow = lambda *a: None
        t = FP.paint(pos[..., 0], pos[..., 1], skin, 'neutral')
        k = FP.sstep(262, 232, pos[..., 1])[..., None]
        return t * (1 - k) + t * np.array([.13, .11, .14]) * k
    return FP.paint(pos[..., 0], pos[..., 1], skin, 'neutral')


def spec_of(name, which):
    aux = BN.AUX
    if which == 'cast':
        if name == 'warrior':
            spec = RG.load_spec('warrior_sheet')
        else:
            spec = RG.load_spec(name + '_sheet')
            pos = importlib.import_module(name).AUX_POS
            aux = [(n, p, pos.get(n, q)) for n, p, q in aux]
    else:
        spec = RG.load_spec('warrior_sheet')
    for n, par, pos in aux:
        spec['bones'].append(dict(name=n, parent=par, legacy=None, socket=False, head=pos))
        spec['pos'][n] = pos
    return spec


def person(name, which, mk):
    """-> dict(name, A, B, B2, face, ...) in the rest pose, weighted"""
    MA, FP = fresh()
    spec = spec_of(name, which)
    if which == 'cast' and name != 'warrior':                                  # the colours before the materials (build_next.choose)
        C = importlib.import_module(name)
        MA.TABLE.update(C.COLOURS)
        MA.FADE.update(getattr(C, 'FADE', {}))
        MA.SHEEN = getattr(C, 'SHEEN', MA.SHEEN)
    base = dict(MA.TABLE)
    MA.TABLE.clear()
    MA.TABLE.update(base)
    made = mk()
    parts, extra = made
    mats = {}
    for p in parts.values():
        for k in set(p['geo'].m):
            if k not in mats:
                mats[k] = MA.build('skin' if k == 'face' else k)
                mats[k].name = f'N_{name}_{k}'
    single, twin, face = [], [], None
    for k, p in parts.items():
        ob = BN.to_object(f'{name}_{k}', p['geo'], mats, p['boost'], getattr(p['geo'], 'normals', None))
        W.assign(ob, p['rule'], spec['pos'])
        if k == 'skull':
            BN.keep_group(ob, [v.index for v in ob.data.vertices if v.co[2] < 2.36 and v.co[1] < -.02])
        if k == 'face':
            face = ob
        else:
            (twin if p['mirror'] else single).append(ob)
    log(name, 'modelled', sum(p['geo'].tris() * (2 if p['mirror'] else 1) for p in parts.values()), 'tris')
    A, B = M.join(single, name + '_A'), M.join(twin, name + '_B')
    return dict(name=name, spec=spec, A=A, B=B, face=face, face_geo=parts['face']['geo'], FP=FP, hidden=extra.get('hidden', False))


def makers(which):
    def folk(n):
        def f():
            T = importlib.import_module('tavern')
            o = T.PEOPLE[n]()
            return o.p, dict(hidden=getattr(o, 'hide_eyes', False))
        return f
    if which == 'folk':
        return {n: folk(n) for n in ('traveler', 'barkeep', 'smith', 'scholar', 'hunter', 'carter')}
    C = importlib.import_module('tavern_cast')
    POSES.update(C.POSES)
    return C.makers()


def shift(obs, x):
    for o in obs:
        o.location.x = x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--set', default='folk', choices=('folk', 'cast'))
    ap.add_argument('--only')
    ap.add_argument('--preview')
    ap.add_argument('--az', default='0,50')
    ap.add_argument('--pose')
    ap.add_argument('--y', default='-0.05,2.85')
    ap.add_argument('--px', type=int, default=620)
    ap.add_argument('--draft', action='store_true')
    ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--tris', type=int, default=TRIS)
    ap.add_argument('--out')
    a = ap.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mk = makers(a.set)
    names = a.only.split(',') if a.only else list(mk)
    if a.preview:
        return preview(a, {n: mk[n] for n in names})
    build(a, {n: mk[n] for n in names})


def preview(a, mk):
    import preview as PV
    PV.setup()
    sc = bpy.context.scene
    sc.cycles.samples = 12
    y0, y1 = (float(v) for v in a.y.split(','))
    rows = []
    for n, f in mk.items():
        o = person(n, a.set, f)
        tile = face_tile(o['face_geo'], o['face'], o['FP'], o['hidden'], 384, 8)
        im = BN.save(tile, os.path.join(os.path.dirname(a.preview), f'_face_{n}.png'))
        fm = BN.pbr('F_' + n, im)
        o['face'].data.materials.clear()
        o['face'].data.materials.append(fm)
        o['face'].data.polygons.foreach_set('material_index', [0] * len(o['face'].data.polygons))
        B2 = BN.mirrored(o['B'], n + '_B2')
        obs = [o['A'], o['B'], B2, o['face']]
        rest = [coords(q.data) for q in obs]
        for pn, pose in POSES[n].items():
            if a.pose and pn != a.pose:
                continue
            for q, c in zip(obs, rest):
                put_coords(q.data, c)
                bend(q, o['spec'], pose)
            PV.shoot(f'{a.preview}_{n}_{pn}', [float(v) for v in a.az.split(',')], y0, y1, a.px, 0, .78, 8)
            rows.append(f'{a.preview}_{n}_{pn}.jpg')
        for q in obs:
            bpy.data.objects.remove(q, do_unlink=True)
    log('done', rows)


def build(a, mk):
    size = 1024 if a.draft else a.size
    out = a.out or os.path.join(ROOT, 'art/characters/tavern/next')
    os.makedirs(out, exist_ok=True)
    folk = [person(n, a.set, f) for n, f in mk.items()]
    # one atlas: the bodies share the lower part, the painted faces lie in a row on top
    allb = [q for o in folk for q in (o['A'], o['B'])]
    BK.pack(allb, margin=.0012)
    nf = max(len(folk), 5)
    band = 1.0 / nf                                                            # height of the row of faces
    for q in allb:
        lay = q.data.uv_layers['atlas'].data
        u = np.empty(len(lay) * 2, np.float32)
        lay.foreach_get('uv', u)
        u = u.reshape(-1, 2)
        u[:, 1] *= 1 - band - .004
        lay.foreach_set('uv', u.ravel())
    log('packed, uv usage', round(BK.uv_usage(allb), 3))
    B2s = []
    rests = {}
    for i, o in enumerate(folk):
        o['B2'] = BN.mirrored(o['B'], o['name'] + '_B2')
        obs = [o['A'], o['B'], o['B2'], o['face']]
        rests[o['name']] = [(coords(q.data), np.array([c.vector[:] for c in q.data.corner_normals])) for q in obs]
        for q in obs:
            bend(q, o['spec'], BAKE_POSE)
        shift(obs, 3.0 * i)
    im = BK.bake_all(allb, size, margin=5, ao_samples=12 if a.draft else 32, ao_distance=.22, log=log)
    px = BN.px
    col, ao, aow, rough, metal, nor = (px(im[k]) for k in ('color', 'ao', 'aow', 'rough', 'metal', 'normal'))
    occ = lambda x, w: 1 - w * (1 - np.clip(x, 0, 1))
    k = np.maximum(occ(ao[..., :1], aow[..., :1]), .30)
    base = np.clip(col * k ** np.array([.62, .74, .80]), 0, 1)
    orm = np.concatenate([k, np.clip(rough[..., :1], .04, 1), np.clip(metal[..., :1], 0, 1) * .70], -1)
    t = int(size * band)
    for i, o in enumerate(folk):
        tile = face_tile(o['face_geo'], o['face'], o['FP'], o['hidden'], t, 12 if a.draft else 64)
        base[:t, i * t:(i + 1) * t] = tile
        orm[:t, i * t:(i + 1) * t] = (1, .58, 0)
        nor[:t, i * t:(i + 1) * t] = (.5, .5, 1)
        lay = o['face'].data.uv_layers['atlas'].data
        u = np.empty(len(lay) * 2, np.float32)
        lay.foreach_get('uv', u)
        u = u.reshape(-1, 2)
        u = np.stack([(i + u[:, 0]) * t / size, 1 - (1 - u[:, 1]) * t / size], 1)
        lay.foreach_set('uv', u.astype(np.float32).ravel())
    log('baked')
    mat = BN.pbr('SF_Tavern_' + a.set, BN.save(base, os.path.join(out, 'base.jpg'), 92), BN.save(BN.half(orm), os.path.join(out, 'orm.jpg'), 86),
                 BN.save(BN.half(nor), os.path.join(out, 'normal.jpg'), 88))
    done, rep = [], {}
    for o in folk:
        obs = [o['A'], o['B'], o['B2'], o['face']]
        shift(obs, 0)
        for q, (c, n) in zip(obs, rests[o['name']]):
            put_coords(q.data, c)
            q.data.normals_split_custom_set([tuple(v) for v in n])
            q.data.materials.clear()
            q.data.materials.append(mat)
            q.data.polygons.foreach_set('material_index', [0] * len(q.data.polygons))
        nface = M.triangles(o['face'])
        body = M.join(obs[:3], o['name'] + '_body')
        far = body.copy()
        far.data = body.data.copy()
        bpy.context.scene.collection.objects.link(far)
        BN.strip_small(body, .020)
        fc = o['face']
        fc2 = 1900
        if nface > fc2:                                                         # the rim that meets the skull keeps its points
            edge = set()
            cnt = {}
            for p in fc.data.polygons:
                for e in p.edge_keys:
                    cnt[e] = cnt.get(e, 0) + 1
            for e, c in cnt.items():
                if c == 1:
                    edge.update(e)
            BN.keep_group(fc, edge)
            full = fc.copy()
            full.data = fc.data.copy()
            bpy.context.scene.collection.objects.link(full)
            BN.cut(fc, fc2)
            carry_normals(full, fc)
            bpy.data.objects.remove(full, do_unlink=True)
        BN.cut(body, TRIS_OF.get(o['name'].split('_')[0], a.tris) - M.triangles(fc))
        BN.match_border(body, fc)
        low = M.join([body, fc], o['name'])
        BN.strip_small(far, .12)
        BN.cut(far, TRIS_S)
        rest = [coords(low.data), np.array([c.vector[:] for c in low.data.corner_normals]), coords(far.data)]
        for pn, pose in POSES[o['name']].items():
            sc = CAST_SCALE if a.set == 'cast' else SCALE[pn]
            for src, suffix in ((low, ''), (far, '_S')):
                q = src.copy()
                q.data = src.data.copy()
                bpy.context.scene.collection.objects.link(q)
                bend(q, o['spec'], pose)
                put_coords(q.data, coords(q.data) * sc)
                q.name = q.data.name = f"{o['name']}_{pn}{suffix}"
                q.vertex_groups.clear()
                for l in list(q.data.uv_layers):
                    if l.name != 'atlas':
                        q.data.uv_layers.remove(l)
                Ms = matrices(o['spec'], pose)
                at = lambda b: [round(float(v) * sc, 4) for v in (Ms[b] @ np.r_[o['spec']['pos'][b], 1])[:3]]
                q['sf_folk'] = o['name']
                q['neck'], q['hip'] = at('head'), at('hipL')[1]
                q['seated'] = int('y' in pose)
                done.append(q)
                rep[q.name] = M.triangles(q)
        for q in (low, far):
            bpy.data.objects.remove(q, do_unlink=True)
        log(o['name'], 'face', nface, {k: v for k, v in rep.items() if k.startswith(o['name'])})
    bpy.ops.object.select_all(action='DESELECT')
    for q in done:
        q.select_set(True)
    glb = os.path.join(out, f'tavern_{a.set}.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_normals=True,
                              export_tangents=False, export_image_format='AUTO', export_extras=True)
    BN.quantize(glb)
    with open(os.path.join(out, f'tavern_{a.set}.report.json'), 'w') as f:
        json.dump(dict(bytes=os.path.getsize(glb), tris=rep), f, indent=1)
    log('glb', os.path.getsize(glb), rep)


# for the bakes: legs a little apart, arms away from the body, so that nothing leaves its shade where it does not stay
BAKE_POSE = dict(shoulderL=(-18, 0, -34), shoulderR=(-18, 0, 34), elbowL=(-24, 0, 0), elbowR=(-24, 0, 0), hipL=(0, 0, -7), hipR=(0, 0, 7))

if __name__ == '__main__':
    main()
