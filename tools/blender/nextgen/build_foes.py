"""ENEMY-REBUILD-001: the manor's foes (foes.py) -> one GLB: a skinned figure per foe, its reduced twin (_S: shadow, x-ray, the butler's second self)
and what it carries as a mesh of its own (warden_keyring, butler_candle). One atlas for all.

python build_foes.py --preview OUT [--only servant,maid] [--az 0,40,180]
python build_foes.py --set manor|lord|village|echo --out DIR [--draft]          (then pack.py and install_foes.py)
"""
import argparse
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE]
import build_tavern as BT  # noqa: E402  (sets the paths and imports bpy)
import bpy  # noqa: E402
import numpy as np  # noqa: E402

BN, BK, M, RG, W = BT.BN, BT.BK, BT.M, BT.RG, BT.W
NAMES = ('servant', 'maid', 'hound', 'warden', 'butler')
VILLAGE = ('mirror', 'copy', 'fisher', 'keeper', 'foam')
SHIP = ('phantomSailor', 'phantomEcho', 'drownedSailor', 'anchorDrowned', 'abyssCrawler', 'abyssMutant', 'captain', 'crew')
CLOCK = ('gearSoldier', 'gearSprinter', 'gearGunner', 'timeEcho', 'echoTwin', 'clockGuardian', 'clockWarden')
ROAD = ('roadEater', 'moorBeast', 'roadBeast', 'bigBeast', 'rockFang')
DEEP = ('spitBeast', 'spitter', 'waterMob', 'creeper', 'greatEel')
STONE = ('roadWarden', 'mossStone', 'oldGuardian', 'bigHorn')
SETS = dict(road=ROAD, roadDeep=DEEP, roadStone=STONE, clock=CLOCK[:6], clockWarden=CLOCK[6:], ship=SHIP[:6], captain=('captain', 'crew'), manor=NAMES, lord=('lord', 'shade'), village=VILLAGE, echo=('echo', 'ghost'))
TRIS = dict(roadEater=10500, moorBeast=9500, roadBeast=11000, bigBeast=11000, rockFang=11000, spitBeast=9500, spitter=9500, waterMob=8500, creeper=9500, greatEel=11000, roadWarden=10500, mossStone=11000, oldGuardian=12500, bigHorn=15000,
            servant=9000, maid=9000, hound=9000, warden=11000, butler=9500, lord=13500, shade=7000, mirror=9000, copy=9000, fisher=11000, keeper=11000, foam=6000, echo=15500, ghost=4200,
            phantomSailor=10000, phantomEcho=10000, drownedSailor=10500, anchorDrowned=11000, abyssCrawler=10500, abyssMutant=11000, captain=17000, crew=6500, gearSoldier=10500, gearSprinter=11000, gearGunner=11000, timeEcho=8500, echoTwin=8500, clockGuardian=12500, clockWarden=19000)
SMALL = 1100
STANCE = dict(waist=(3, 0, 0), head=(4, 0, 0), hipL=(-3, 0, -3), hipR=(3, 0, 3), shoulderR=(-4, 0, 6), elbowR=(-16, 0, 0), shoulderL=(-4, 0, -9), elbowL=(-12, 0, 0))
log = BT.log


def person(name):
    MA, FP = BT.fresh()
    sys.modules.pop('foes', None)
    F = importlib.import_module('foes')
    if name in VILLAGE + SETS['echo']:
        sys.modules.pop('village', None)
        F = importlib.import_module('village')
    if name in SHIP:
        sys.modules.pop('village', None)
        sys.modules.pop('ship', None)
        F = importlib.import_module('ship')
    if name in CLOCK:
        for m in ('village', 'ship', 'clock'):
            sys.modules.pop(m, None)
        F = importlib.import_module('clock')
    if name in ROAD + DEEP + STONE:
        sys.modules.pop('road', None)
        F = importlib.import_module('road')
    o = F.PEOPLE[name]()
    beast = getattr(o, 'beast', False)
    if getattr(o, 'creature', None):
        beast, (J, par) = True, o.creature
        spec = dict(rig='SF-Foe', version=1, bones=[dict(name=n, parent=p, head=J[n]) for n, p in par.items()], pos=dict(J))
    elif beast:
        spec = dict(rig='SF-Hound', version=1, bones=[dict(name=n, parent=p, head=F.HOUND[n]) for n, p in F.HOUND_PARENT.items()], pos=dict(F.HOUND))
    else:
        spec = RG.load_spec('warrior_sheet')
        spec['rig'] = 'SF-Foe'
        for n, par, pos in BN.AUX:
            if n.startswith('cloth') or n == 'spine':
                spec['bones'].append(dict(name=n, parent=par, head=pos))
                spec['pos'][n] = pos
        for n, v in o.pos.items():
            q = spec['pos'][n]
            spec['pos'][n] = v(q) if callable(v) else (q[0] + o.dx * (1 if q[0] > 0 else -1), q[1], q[2]) if v == 'shift' else v
    for b in spec['bones']:
        b['socket'] = False
    MA.TABLE.update({k: v for k, v in MA.TABLE.items()})
    mats, single, twin, face = {}, [], [], None

    def obj(k, geo, boost):
        for m in set(geo.m):
            if m not in mats:
                mats[m] = MA.build('skin' if m == 'face' else m)
                mats[m].name = f'N_{name}_{m}'
        return BN.to_object(f'{name}_{k}', geo, mats, boost, getattr(geo, 'normals', None))
    for k, p in o.p.items():
        ob = obj(k, p['geo'], p['boost'])
        W.assign(ob, p['rule'], spec['pos'])
        if k == 'skull':
            BN.keep_group(ob, [v.index for v in ob.data.vertices if v.co[2] < 2.36 and v.co[1] < -.02])
        if k == 'sockets':                                                     # stay round
            BN.keep_group(ob, [v.index for v in ob.data.vertices])
        if k == 'face':
            face = ob
        else:
            (twin if p['mirror'] else single).append(ob)
    pieces = {}
    for k, p in o.pieces.items():
        pieces[k] = dict(p, ob=obj(k, p['geo'], 1.0))
    skins = {}
    for k, p in o.skins.items():
        skins[k] = obj(k, p['geo'], 1.0)
        W.assign(skins[k], p['rule'], spec['pos'])
    glow = None
    if getattr(o, 'glow', None):                                                   # a skinned mesh of its own: the game lights it
        glow = obj('glow', o.glow['geo'], 1.0)
        W.assign(glow, o.glow['rule'], spec['pos'])
    log(name, 'modelled', sum(p['geo'].tris() * (2 if p['mirror'] else 1) for p in o.p.values()), 'tris')
    A = M.join(single, name + '_A')
    B = M.join(twin, name + '_B') if twin else None
    return dict(name=name, spec=spec, A=A, B=B, face=face, face_geo=o.p['face']['geo'] if face else None, FP=FP, foe=o, pieces=pieces, beast=beast, glow=glow, skins=skins)


def face_tile(o, size, samples):
    FP, g = o['FP'], o['face_geo']
    P, rows = g.wire
    uv = np.zeros((g.n, 2))
    for f, u in zip(g.f, g.uv):
        for i, q in zip(f, u):
            uv[i] = q
    T = [[f[0], f[i], f[i + 1]] for f in g.f for i in range(1, len(f) - 1)]
    pos, _ = FP.rasterize(uv, T, np.c_[P[:, 0] / .002514, rows], size)
    fao = BN.bake_ao([o['face']], size, samples)[..., :1]
    im = np.ones((size, size, 3)) * FP.SKIN * (1 - .55 * (1 - np.clip(fao, 0, 1))) ** np.array([.62, .74, .80])
    x, row = pos[..., 0], pos[..., 1]
    ax = np.abs(x)                                                             # worn out: hollow eyes, sunk cheeks
    for k, cx, cy, sx, sy in ((.50, 27, 214, 15, 9), (.34, 40, 250, 9, 14)):
        q = (k * np.exp(-((ax - cx) / sx) ** 2 - ((row - cy) / sy) ** 2))[..., None]
        im = im * (1 - q) + im * np.array([.42, .32, .42]) * q
    im = FP.paint(x, row, im, 'neutral')
    return o['foe'].taint(x, row, im) if o['foe'].taint else im


def objects(o):
    return [q for q in (o['A'], o['B'], o.get('B2'), o['face'], *o['skins'].values()) if q]


def pose_of(o):
    return {} if o['beast'] else STANCE


def preview(a):
    import preview as PV
    PV.setup()
    bpy.context.scene.cycles.samples = 12
    for n in a.names:
        o = person(n)
        if o['face']:
            im = BN.save(face_tile(o, 512, 8), a.preview + f'_face_{n}.png')
            fm = BN.pbr('F_' + n, im)
            o['face'].data.materials.clear()
            o['face'].data.materials.append(fm)
            o['face'].data.polygons.foreach_set('material_index', [0] * len(o['face'].data.polygons))
        if o['B']:
            o['B2'] = BN.mirrored(o['B'], n + '_B2')
        for q in objects(o):
            if not o['foe'].creature:
                BT.bend(q, o['spec'], pose_of(o), False)
        for k, p in o['pieces'].items():
            if o['foe'].creature:                                             # it is modelled where it belongs
                continue
            Ms = BT.matrices(o['spec'], pose_of(o))
            c = np.array(p['at'])
            c2 = (Ms['handR'] @ np.r_[c, 1])[:3]
            BT.put_coords(p['ob'].data, BT.coords(p['ob'].data) + (c2 - c) @ BT.B2T)
        y0, y1 = (-.05, 1.10) if n == 'foam' else (-.05, 1.95) if n in ROAD else (-.05, 1.55) if o['beast'] and n not in SHIP + CLOCK + DEEP + STONE else (float(v) for v in a.y.split(','))
        PV.shoot(f'{a.preview}_{n}', [float(v) for v in a.az.split(',')], y0, y1, a.px, 0, 1.45 if o['beast'] and n not in SHIP + CLOCK + DEEP + STONE else 1.0 if n in SHIP + CLOCK + DEEP + STONE else .66, 6)
        for q in objects(o) + [p['ob'] for p in o['pieces'].values()] + ([o['glow']] if o['glow'] else []):
            bpy.data.objects.remove(q, do_unlink=True)
    log('done')


def uv_of(q):
    lay = q.data.uv_layers['atlas'].data
    u = np.empty(len(lay) * 2, np.float32)
    lay.foreach_get('uv', u)
    return lay, u.reshape(-1, 2)


def uv_cover(obs, size):
    """which texels belong to a part (a little grown)"""
    from PIL import Image, ImageDraw, ImageFilter
    im = Image.new('L', (size, size), 0)
    dr = ImageDraw.Draw(im)
    for q in obs:
        u = uv_of(q)[1] * size
        for p in q.data.polygons:
            dr.polygon([tuple(u[i]) for i in p.loop_indices], fill=255)
    return np.array(im.filter(ImageFilter.MaxFilter(5))) > 0


def heal_uv(q, cover):
    """the reduction can span a facet over other parts' texels (across a seam or a torn hem): pull its far corner to the near ones"""
    lay, u = uv_of(q)
    q.data.calc_loop_triangles()
    size, n = len(cover), 0
    W3 = np.array([(i / 9, j / 9, 1 - (i + j) / 9) for i in range(10) for j in range(10 - i)])
    for t in q.data.loop_triangles:
        L = list(t.loops)
        P = u[L]
        d = np.linalg.norm(P - np.roll(P, -1, 0), axis=1)
        if d.max() < .012:
            continue
        x = np.clip((W3 @ P * size).astype(int), 0, size - 1)
        if (~cover[x[:, 1], x[:, 0]]).mean() < .03:
            continue
        i = int(np.argmin(d))                                                  # corners i, i+1 are near: the third one moves
        u[L[(i + 2) % 3]] = u[L[i]]
        n += 1
    lay.foreach_set('uv', u.ravel())
    return n


def build(a):
    size = 1024 if a.draft else a.size
    out = a.out
    os.makedirs(out, exist_ok=True)
    F = [person(n) for n in a.names]
    allb = [q for o in F for q in (o['A'], o['B'], *o['skins'].values(), *[p['ob'] for p in o['pieces'].values()]) if q]
    BK.pack(allb, margin=.0012)
    faces = [o for o in F if o['face']]
    band = 1.0 / max(len(faces), 5) if faces else -.004
    for q in allb:
        lay = q.data.uv_layers['atlas'].data
        u = np.empty(len(lay) * 2, np.float32)
        lay.foreach_get('uv', u)
        u = u.reshape(-1, 2)
        u[:, 1] *= 1 - band - .004
        lay.foreach_set('uv', u.ravel())
    log('packed, uv usage', round(BK.uv_usage(allb), 3))
    cover = uv_cover(allb, 1024)
    rest = {}
    for i, o in enumerate(F):
        if o['B']:
            o['B2'] = BN.mirrored(o['B'], o['name'] + '_B2')
        obs = objects(o)
        rest[o['name']] = [(BT.coords(q.data), np.array([c.vector[:] for c in q.data.corner_normals])) for q in obs]
        if not o['beast']:
            for q in obs:
                BT.bend(q, o['spec'], BT.BAKE_POSE, False)
        BT.shift(obs, 3.0 * i)
        BT.shift([p['ob'] for p in o['pieces'].values()], 3.0 * i + 1.5)
    im = BK.bake_all(allb, size, margin=5, ao_samples=12 if a.draft else 32, ao_distance=.22, log=log)
    px = BN.px
    col, ao, aow, rough, metal, nor = (px(im[k]) for k in ('color', 'ao', 'aow', 'rough', 'metal', 'normal'))
    occ = lambda x, w: 1 - w * (1 - np.clip(x, 0, 1))
    k = np.maximum(occ(ao[..., :1], aow[..., :1]), .30)
    if a.set == 'roadStone':
        k = .20 + .80 * k
    if a.set in ('village', 'echo'):                                           # what a sleeve or a wrap covers at rest is seen when the arm goes back: no black stains
        k = .46 + .54 * occ(ao[..., :1], aow[..., :1])
    if a.set == 'clock':                                                       # the same for the coats of the echoes (everything that is not metal and not dark)
        q = occ(ao[..., :1], aow[..., :1])
        k = np.where((metal[..., :1] < .5) & (col[..., 2:3] > .45), .55 + .45 * q, k)
    base = np.clip(col * k ** np.array([.62, .74, .80]), 0, 1)
    orm = np.concatenate([k, np.clip(rough[..., :1], .04, 1), np.clip(metal[..., :1], 0, 1) * .70], -1)
    t = int(size * band)
    for i, o in enumerate(faces):
        base[:t, i * t:(i + 1) * t] = face_tile(o, t, 12 if a.draft else 64)
        orm[:t, i * t:(i + 1) * t] = (1, .62, 0)
        nor[:t, i * t:(i + 1) * t] = (.5, .5, 1)
        lay = o['face'].data.uv_layers['atlas'].data
        u = np.empty(len(lay) * 2, np.float32)
        lay.foreach_get('uv', u)
        u = u.reshape(-1, 2)
        lay.foreach_set('uv', np.stack([(i + u[:, 0]) * t / size, 1 - (1 - u[:, 1]) * t / size], 1).astype(np.float32).ravel())
    log('baked')
    mat = BN.pbr('SF_Foes', BN.save(base, os.path.join(out, 'base.jpg'), 92), BN.save(BN.half(orm), os.path.join(out, 'orm.jpg'), 86), BN.save(BN.half(nor), os.path.join(out, 'normal.jpg'), 88))

    def clad(q):
        q.data.materials.clear()
        q.data.materials.append(mat)
        q.data.polygons.foreach_set('material_index', [0] * len(q.data.polygons))
        for l in list(q.data.uv_layers):
            if l.name != 'atlas':
                q.data.uv_layers.remove(l)
    done, rep = [], {}
    for o in F:
        n, obs = o['name'], objects(o)
        BT.shift(obs, 0)
        for q, (c, nn) in zip(obs, rest[n]):
            BT.put_coords(q.data, c)
            q.data.normals_split_custom_set([tuple(v) for v in nn])
            clad(q)
        body = M.join([q for q in obs if q is not o['face'] and q not in o['skins'].values()], n + '_body')
        far = body.copy()
        far.data = body.data.copy()
        bpy.context.scene.collection.objects.link(far)
        BN.strip_small(body, .020)
        fc, nf = o['face'], 0
        if fc:
            fc2, nf = 1500, M.triangles(fc)
            if nf > fc2:
                cnt = {}
                for p in fc.data.polygons:
                    for e in p.edge_keys:
                        cnt[e] = cnt.get(e, 0) + 1
                BN.keep_group(fc, {v for e, c in cnt.items() if c == 1 for v in e})
                full = fc.copy()
                full.data = fc.data.copy()
                bpy.context.scene.collection.objects.link(full)
                BN.cut(fc, fc2)
                BT.carry_normals(full, fc)
                bpy.data.objects.remove(full, do_unlink=True)
            nf = M.triangles(fc)
        BN.cut(body, TRIS[n] - nf)
        if fc:
            BN.match_border(body, fc)
        log(n, 'facets healed', heal_uv(body, cover))
        fig = M.join([body, fc], n) if fc else body
        BN.strip_small(far, .22)                                                      # its triangles go to the body, not to wisps and locks
        BN.cut(far, SMALL)
        fig.name = fig.data.name = n
        far.name = far.data.name = n + '_S'
        arm = RG.build_armature(o['spec'], 'rig_' + n)
        for q in (fig, far):
            RG.bind(q, arm)
            q['sf_foe'] = n
        arm['sf_foe'] = n
        arm['height'] = o['foe'].height or 0
        for b, m16 in getattr(o['foe'], 'pivots', {}).items():                         # the joints of the figure it replaces, at rest
            arm['piv_' + b] = m16
        done += [fig, far, arm]
        rep[n], rep[n + '_S'] = M.triangles(fig), M.triangles(far)
        for k2, q in o['skins'].items():
            BN.cut(q, 3600)
            q.name = q.data.name = f'{n}_{k2}'
            RG.bind(q, arm)
            q['sf_foe'] = n
            done.append(q)
            rep[q.name] = M.triangles(q)
        if o['glow']:
            q = o['glow']
            clad(q)
            BN.cut(q, 700)
            q.name = q.data.name = n + '_glow'
            RG.bind(q, arm)
            q['sf_foe'] = n
            done.append(q)
            rep[q.name] = M.triangles(q)
        for k2, p in o['pieces'].items():
            q = p['ob']
            q.location.x = 0
            clad(q)
            BN.cut(q, 1800)
            BT.put_coords(q.data, BT.coords(q.data) - np.array(p['at']) @ BT.B2T)
            q.vertex_groups.clear()
            q.name = q.data.name = f'{n}_{k2}'
            q['at'] = [float(v) for v in p['at']]
            if 'flames' in p:
                q['flames'] = [float(v) for f in p['flames'] for v in (np.array(f) - np.array(p['at']))]
            done.append(q)
            rep[q.name] = M.triangles(q)
        log(n, {k: v for k, v in rep.items() if k.startswith(n)})
    for q in done:                                                                 # the reduction can push a corner past the edge of the sheet
        if q.type == 'MESH':
            lay = q.data.uv_layers['atlas'].data
            u = np.empty(len(lay) * 2, np.float32)
            lay.foreach_get('uv', u)
            lay.foreach_set('uv', np.clip(u, 0, 1))
    bpy.ops.object.select_all(action='DESELECT')
    for q in done:
        q.select_set(True)
    glb = os.path.join(out, 'foes.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_skins=True, export_animations=False, export_normals=True,
                              export_tangents=False, export_image_format='AUTO', export_extras=True, export_def_bones=False, export_morph=False)
    BN.quantize(glb)
    with open(os.path.join(out, 'foes.report.json'), 'w') as f:
        json.dump(dict(bytes=os.path.getsize(glb), tris=rep), f, indent=1)
    log('glb', os.path.getsize(glb), rep)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--set', default='manor')
    ap.add_argument('--only')
    ap.add_argument('--preview')
    ap.add_argument('--az', default='0,40,180')
    ap.add_argument('--y', default='-0.05,2.85')
    ap.add_argument('--px', type=int, default=620)
    ap.add_argument('--draft', action='store_true')
    ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--out')
    a = ap.parse_args()
    a.names = a.only.split(',') if a.only else list(SETS[a.set])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    preview(a) if a.preview else build(a)
