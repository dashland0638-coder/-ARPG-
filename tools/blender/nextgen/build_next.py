"""CHARACTER-REBUILD-010: build the new swordsman (experiment; never ships, never touches public/).

  python tools/blender/nextgen/build_next.py [--size 2048] [--draft] [--out DIR]

parts (garment.py, headhair.py) -> one packed atlas (the -x copy of mirrored parts shares its texture) -> Cycles bakes ->
painted face atlas (facepaint.py) -> LODs -> SF-Humanoid-L1 skin -> GLB, attributes quantised (KHR_mesh_quantization).
Output: art/characters/warrior/next/ (ignored by git): warrior_next.glb, .blend, .report.json, textures.
To review it in the game: copy the GLB to art/characters/warrior/review/ and write its size and the first 12 digits of
its sha256 into REVIEW_NEXT (src/core/character-costume.js); tests/unit/character-next.test.js checks both
"""
import argparse
import json
import math
import os
import struct
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(BL))
sys.path[:0] = [HERE, BL, os.path.join(BL, 'rebuild'), os.path.join(BL, 'characters')]

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import facepaint as FP  # noqa: E402
import facesculpt  # noqa: E402  (before choose(): it keeps the plain expressions)
import garment  # noqa: E402
import headhair  # noqa: E402
import mats as MA  # noqa: E402
from geo import FAR  # noqa: E402
from sfchar import bake as BK  # noqa: E402
from sfchar import inspect as INS  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import weights as W  # noqa: E402

ID = 'warrior_next'
SPEC = 'warrior_sheet'
WEAPONS = lambda: {'weapon_sword': garment.sword()}


def swordsman_parts():
    p = garment.parts()
    headhair.style(short=.0)
    p.update(headhair.parts())
    return p


PARTS = swordsman_parts
CHAR_MODULE = None


def choose(char):
    """the character to build: identity, body, parts, weapons, hanging bones"""
    global ID, SPEC, WEAPONS, PARTS, AUX, CHAR_MODULE
    if char == 'warrior':
        headhair.face_style()
        return
    import importlib
    C = CHAR_MODULE = importlib.import_module(char)
    ID, SPEC, WEAPONS, PARTS = char + '_next', char + '_sheet', C.weapons, C.parts
    AUX = [(n, p, C.AUX_POS.get(n, q)) for n, p, q in AUX]
    MA.TABLE.update(C.COLOURS)
    MA.FADE.update(getattr(C, 'FADE', {}))                                    # before the materials are built
    MA.SHEEN = getattr(C, 'SHEEN', MA.SHEEN)
    C.face_style()


T0 = time.time()


def log(*a):
    print(f'[next {time.time() - T0:5.1f}s]', *a, flush=True)


def to_object(name, g, mats, boost=1.0, normals=None):
    V = g.V()
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], -p[2], p[1]) for p in V], [], g.f)
    names = sorted(set(g.m))
    for n in names:
        me.materials.append(mats[n])
    me.polygons.foreach_set('material_index', [names.index(m) for m in g.m])
    me.polygons.foreach_set('use_smooth', [True] * len(g.f))
    for layer, src, k in (('atlas', g.uv, boost), ('puv', g.puv, 1.0), ('pdim', g.pdim, 1.0)):
        lay = me.uv_layers.new(name=layer)
        lay.data.foreach_set('uv', (np.array([c for f in src for c in f], float) * k).ravel())
    me.set_sharp_from_angle(angle=math.radians(50))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if normals is not None:
        me.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in normals])
    return ob


KEEP = 'keep'


def keep_group(ob, sel):
    """vertices the LOD reduction leaves alone (the jaw line where the painted face meets the skull, the ears)"""
    ob.vertex_groups.new(name=KEEP).add([int(i) for i in sel], 1.0, 'REPLACE')


def reduce(ob, ratio):
    dm = ob.modifiers.new('d', 'DECIMATE')
    dm.ratio = ratio
    dm.use_symmetry = False
    if KEEP in ob.vertex_groups:
        dm.vertex_group = KEEP
        dm.invert_vertex_group = True
        dm.vertex_group_factor = 10.0
    M.apply_modifiers(ob)
    ob.data.validate(clean_customdata=False)                                # the reduction can leave a doubled facet


def cut(ob, target):
    """reduce to a triangle count. One pass can stop early (torn cloth: many facets that would fold over), so ask again from what it left"""
    for _ in range(5):
        n = M.triangles(ob)
        if n <= target * 1.02:
            break
        reduce(ob, target / n)
        log('  cut', ob.name, n, '->', M.triangles(ob))


def match_border(ob, face, tol=.0015):
    """where the reduced body touches the painted face, take the face's normals: the two meshes must shade as one skin"""
    from mathutils.kdtree import KDTree
    fm, me = face.data, ob.data
    n = np.zeros((len(fm.vertices), 3))
    for l, c in zip(fm.loops, fm.corner_normals):
        n[l.vertex_index] += c.vector[:]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    kd = KDTree(len(fm.vertices))
    for v in fm.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    head = ob.vertex_groups['head'].index
    near = {}
    for v in me.vertices:
        if v.co[2] > 2.0 and any(g.group == head and g.weight > .99 for g in v.groups):
            _, i, d = kd.find(v.co)
            if d is not None and d < tol:
                near[v.index] = i
    cn = [tuple(c.vector) for c in me.corner_normals]
    k = 0
    for i, l in enumerate(me.loops):
        q = near.get(l.vertex_index)
        if q is not None and float(np.dot(cn[i], n[q])) > .2:                 # hair that only touches the brow looks elsewhere
            cn[i] = tuple(n[q])
            k += 1
    me.normals_split_custom_set(cn)
    return k


def mirrored(ob, name):
    """the -x twin: same UVs, L / R bones swapped"""
    o = ob.copy()
    o.data = ob.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    me = o.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co[0::3] *= -1
    me.vertices.foreach_set('co', co)
    me.flip_normals()
    swap = {}
    for g in o.vertex_groups:
        if g.name[-1] in 'LR' and g.name[:-1] in ('hip', 'knee', 'ankle', 'shoulder', 'elbow', 'hand', 'cape'):
            swap[g.name] = g.name[:-1] + ('R' if g.name[-1] == 'L' else 'L')
    for g in o.vertex_groups:
        if g.name in swap:
            g.name = '_' + swap[g.name]
    for g in o.vertex_groups:
        if g.name[0] == '_':
            g.name = g.name[1:]
    me.update()
    return o


def strip_small(ob, limit):
    """remove pieces smaller than limit (m): rivets, prongs, laces are below a pixel at the in-game distance"""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, kill = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        st, comp = [v], []
        seen.add(v)
        while st:
            a = st.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    st.append(b)
        c = np.array([q.co[:] for q in comp])
        if (c.max(0) - c.min(0)).max() < limit:
            kill += comp
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()


def weapons(mats):
    """the hand weapons, each in its own axes (the middle of the grip at the origin, blade +y): the game puts them in the hands"""
    out = []
    for n, g in WEAPONS().items():
        ob = to_object(n, g, mats)
        ob.data.name = n
        out.append(ob)
    return out


def px(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy()          # row 0 on top


def save(arr, path, quality=90):
    from PIL import Image
    Image.fromarray((np.clip(arr, 0, 1) * 255 + .5).astype('uint8')).save(path, quality=quality, subsampling=0)
    im = bpy.data.images.load(path, check_existing=False)
    im.name = os.path.splitext(os.path.basename(path))[0]
    return im


def half(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def pbr(name, base, orm=None, normal=None, rough=.58):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt, b = m.node_tree, m.node_tree.nodes['Principled BSDF']

    def tex(im, non):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = im
        if non:
            im.colorspace_settings.name = 'Non-Color'
        return n
    nt.links.new(tex(base, False).outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    if orm:
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex(orm, True).outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
    if normal:
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex(normal, True).outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


def spread_arms(objs, on):
    """for the bakes only: slide the arms away from the body (by their skin weight), so that no hand or sleeve leaves
    its contact shadow on the skirt, where it would stay behind when the arm moves"""
    for ob in objs:
        names = {g.index: g.name for g in ob.vertex_groups}
        me = ob.data
        if on:
            co = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', co)
            REST[ob.name] = co.copy()
            co = co.reshape(-1, 3)
            for v in me.vertices:
                w = sum(g.weight for g in v.groups if names[g.group].startswith(('shoulder', 'elbow', 'hand', 'cape')))
                if w > 0 and hasattr(CHAR_MODULE, 'SPREAD_Z'):               # under a cape the shoulder stays: the sleeve's top must not come out through the cloth
                    z = min(1.0, max(0.0, (CHAR_MODULE.SPREAD_Z[0] - co[v.index, 2]) / (CHAR_MODULE.SPREAD_Z[0] - CHAR_MODULE.SPREAD_Z[1])))
                    w *= z * z * (3 - 2 * z)
                if w > 0:
                    co[v.index, 0] += (.45 if co[v.index, 0] > 0 else -.45) * w
            me.vertices.foreach_set('co', co.ravel())
        else:
            me.vertices.foreach_set('co', REST.pop(ob.name))
        me.update()


REST = {}

# aux bones (three coords), the same list as src/core/character-rig.js RIG_AUX_BONES (tests/unit/character-next.test.js compares)
AUX = [('spine', 'root', (0.0, 1.5727, 0.0)),
       ('clothFL', 'hipL', (-.10, 1.50, .13)), ('clothFR', 'hipR', (.10, 1.50, .13)),
       ('clothBL', 'hipL', (-.10, 1.50, -.14)), ('clothBR', 'hipR', (.10, 1.50, -.14)),
       ('capeL', 'shoulderL', (-.30, 1.86, 0.0)), ('capeR', 'shoulderR', (.30, 1.86, 0.0)),
       ('hood', 'waist', (0.0, 2.08, -.16)), ('sheath', 'root', (.20, 1.45, .20)),
       ('hairF', 'head', (0.0, 2.56, .09)), ('hairB', 'head', (0.0, 2.46, -.06)), ('ahoge', 'head', (.05, 2.60, .06))]


def bake_ao(objs, size, samples):
    sc = bpy.context.scene
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .22
    ms = BK._materials(objs)
    im = BK._image('SF_faceao', size, True)
    BK._target(ms, im)
    BK._select(objs)
    sc.cycles.samples = samples
    BK._bake('AO', 16)
    return px(im)


def quantize(path):
    """float attributes -> KHR_mesh_quantization (normals int16 / int8, uv uint16, weights uint8)"""
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    js = json.loads(d[20:20 + n])
    b0 = 20 + n + 8
    bvs, acc = js['bufferViews'], js['accessors']
    CT = {5126: 'f4', 5123: 'u2', 5121: 'u1', 5125: 'u4', 5122: 'i2', 5120: 'i1'}
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

    def read(i):
        a = acc[i]
        v = bvs[a['bufferView']]
        k, t = NC[a['type']], np.dtype('<' + CT[a['componentType']])
        o = b0 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(d, t, a['count'] * k, o).reshape(-1, k)
    blobs, out = [], bytearray()

    def put(raw, target=None, stride=None):
        while len(out) % 4:
            out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw)}
        if target:
            v['target'] = target
        if stride:
            v['byteStride'] = stride
        out.extend(raw)
        blobs.append(v)
        return len(blobs) - 1
    use = {}
    for m in js['meshes']:
        for p in m['primitives']:
            for k, i in p['attributes'].items():
                use[i] = (k, '_LOD' in m['name'])
    for i, a in enumerate(acc):
        x = read(i)
        k, lod = use.get(i, (None, False))
        if k == 'NORMAL':
            x = x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)
            t, s, c = ('<i1', 127, 5120) if lod else ('<i2', 32767, 5122)
            y = np.zeros((len(x), 4), t)
            y[:, :3] = np.round(x * s)
            a.update(componentType=c, normalized=True, bufferView=put(y.tobytes(), 34962, 4 if lod else 8))
        elif k and k.startswith('TEXCOORD') and a['componentType'] == 5126:
            assert x.min() > -1e-3 and x.max() < 1.001, (k, x.min(), x.max())
            a.update(componentType=5123, normalized=True, bufferView=put(np.round(np.clip(x, 0, 1) * 65535).astype('<u2').tobytes(), 34962, 4))
        elif k and k.startswith('WEIGHTS') and a['componentType'] == 5126:
            y = np.floor(x * 255 + .5).astype(int)
            y[np.arange(len(y)), y.argmax(1)] += 255 - y.sum(1)
            a.update(componentType=5121, normalized=True, bufferView=put(y.astype('<u1').tobytes(), 34962, 4))
        else:
            target = 34962 if k else (34963 if a['type'] == 'SCALAR' else None)
            a['bufferView'] = put(x.tobytes(), target)
        a.pop('byteOffset', None)
        if k != 'POSITION' and k:
            a.pop('min', None)
            a.pop('max', None)
    for im in js.get('images', []):
        v = bvs[im['bufferView']]
        im['bufferView'] = put(d[b0 + v.get('byteOffset', 0):][:v['byteLength']])
    while len(out) % 4:
        out.append(0)
    js['bufferViews'] = blobs
    js['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'):
        js[k] = sorted(set(js.get(k, [])) | {'KHR_mesh_quantization'})
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 12 + 8 + len(j) + 8 + len(out), len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--tile', type=int, default=640)
    ap.add_argument('--draft', action='store_true', help='1024 atlas, few AO samples')
    ap.add_argument('--char', default='warrior', choices=('warrior', 'rogue', 'archer', 'mage', 'warknight', 'hawkeye', 'archmage', 'berserker', 'wanderer'))
    ap.add_argument('--out')
    ap.add_argument('--face', choices=('new', 'old', 'B'), default='new', help='CHARACTER-FACE-REBUILD-001: new = the modelled face (facesculpt.py) where the character has one, old = the painted one, B = the other proposal for the swordsman')
    ap.add_argument('--lod0', type=int, default=42000)   # archer: 41000 (the arrow and the long bow take the rest of the budget)
    ap.add_argument('--lod1', type=int, default=18000)
    ap.add_argument('--lod2', type=int, default=4500)
    a = ap.parse_args()
    choose(a.char)
    a.out = a.out or os.path.join(ROOT, 'art/characters', {'rogue': 'thief'}.get(a.char, a.char), 'next')
    pub = os.path.realpath(os.path.join(ROOT, 'public'))
    if os.path.commonpath([os.path.realpath(a.out), pub]) == pub:
        raise SystemExit('the experiment is never written under public/')
    if a.draft:
        a.size = 1024
    os.makedirs(a.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = RG.load_spec(SPEC)
    for n, par, pos in AUX:
        spec['bones'].append(dict(name=n, parent=par, legacy=None, socket=False, head=pos))
        spec['pos'][n] = pos
    for b in spec['bones']:
        if b['name'] in ('handL', 'handR'):                                  # the wrists bend: the glove hangs on them
            b['socket'] = False
    fs = facesculpt.use(a.char, a.face) if a.face != 'old' else None
    mats = {k: MA.build(k) for k in MA.TABLE}
    mats['face'] = mats['skin'].copy()
    mats['face'].name = 'N_face'

    parts = PARTS()
    sculpt = None
    if fs:
        sculpt = facesculpt.install(parts, fs)
    log('modelled', sum(p['geo'].tris() * (2 if p['mirror'] else 1) for p in parts.values()), 'tris')
    single, twin, tris = [], [], {}
    face = None
    for k, p in parts.items():
        ob = to_object(k, p['geo'], mats, p['boost'], getattr(p['geo'], 'normals', None))
        W.assign(ob, p['rule'], spec['pos'])
        if k == 'ear':
            keep_group(ob, range(len(ob.data.vertices)))
        if k == 'skull':                                                     # blender axes: z up, -y forward
            keep_group(ob, [v.index for v in ob.data.vertices if v.co[2] < 2.36 and v.co[1] < -.02])
        tris[k] = M.triangles(ob) * (2 if p['mirror'] else 1)
        if k == 'face':
            face = ob
        else:
            (twin if p['mirror'] else single).append(ob)
    A = M.join(single, 'A')
    B = M.join(twin, 'B')
    wps = weapons(mats)
    BK.pack([A, B, *wps], margin=.0016)
    log('packed, uv usage', round(BK.uv_usage([A, B, *wps]), 3))
    B2 = mirrored(B, 'B2')
    if hasattr(CHAR_MODULE, 'twin_shape'):                                   # the -x side need not hang the same way
        me = B2.data
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        q = co.reshape(-1, 3)
        p = CHAR_MODULE.twin_shape(np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1))
        me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).astype(np.float32).ravel())
        me.update()

    # ---- bakes
    for i, wp in enumerate(wps):
        wp.location.x = 3.0 + i
    spread_arms((A, B, B2), True)
    im = BK.bake_all([A, B, *wps], a.size, margin=6, ao_samples=16 if a.draft else 64, ao_distance=.22, log=log)
    col, ao, aow, rough, metal, nor = (px(im[k]) for k in ('color', 'ao', 'aow', 'rough', 'metal', 'normal'))
    fao = bake_ao([face], a.tile, 16 if a.draft else 96)[..., :1]
    for wp in wps:
        wp.location.x = 0.0
    spread_arms((A, B, B2), False)
    log('baked')
    occ = lambda x, w: 1 - w * (1 - np.clip(x, 0, 1))
    k = np.maximum(occ(ao[..., :1], aow[..., :1]), .32)                      # never black: the layers move apart in motion
    if sculpt and 'skin_floor' in fs:                                        # locks close over the temples and the ears baked dark smudges into the skin
        k = np.where(aow[..., :1] < .8, np.maximum(k, fs['skin_floor']), k)
    # contact shade: warm, not black
    shade = k ** np.array([.62, .74, .80])
    base = np.clip(col * shade, 0, 1)
    # skin keeps its shade in the colour only: the painted face has no occlusion map, and the seam under the jaw would show
    kr = np.where(aow[..., :1] < .8, 1.0, k)
    orm = np.concatenate([kr, np.clip(rough[..., :1], .04, 1), np.clip(metal[..., :1], 0, 1) * .70], -1)
    t_base = save(base, os.path.join(a.out, 'base.jpg'), 90)
    t_orm = save(half(orm), os.path.join(a.out, 'orm.jpg'), getattr(CHAR_MODULE, 'ORM_Q', 88))
    if getattr(CHAR_MODULE, 'FLAT_BACK', 0):                                 # tufts lit as one mass: on their undersides the baked normal points backwards. Flat there
        from PIL import Image, ImageFilter
        back = Image.fromarray(((nor[..., 2] < .65) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(CHAR_MODULE.FLAT_BACK))
        nor = np.where(np.asarray(back)[..., None] > 0, np.array([.5, .5, 1.0]), nor)
    t_nor = save(nor, os.path.join(a.out, 'normal.jpg'), 88)

    # ---- the painted face atlas
    g = parts['face']['geo']
    P, rows = g.wire
    uv = np.zeros((g.n, 2))
    for f, u in zip(g.f, g.uv):
        for i, q in zip(f, u):
            uv[i] = q
    T = [[f[0], f[i], f[i + 1]] for f in g.f for i in range(1, len(f) - 1)]
    fk = occ(fao, .34 + .21 * facesculpt.tile_edge(a.tile) if sculpt else .55) ** np.array([.62, .74, .80])
    if sculpt:                                                               # soft shade only: the bake of small folds looked like dirt
        fk = facesculpt.soften(fk, fao)
        tiles = [facesculpt.paint(sculpt['sculpt'], e, a.tile, fk) for e in FP.EXPRESSIONS]
    else:
        pos, mask = FP.rasterize(uv, T, np.c_[P[:, 0] / .002514, rows], a.tile)
        skin = np.ones((a.tile, a.tile, 3)) * FP.SKIN * fk
        tiles = [FP.paint(pos[..., 0], pos[..., 1], skin, e) for e in FP.EXPRESSIONS]
    sheet = np.vstack([np.hstack(tiles[i:i + 3]) for i in (0, 3, 6)])
    t_face = save(sheet, os.path.join(a.out, 'face.jpg'), 90)
    lay = face.data.uv_layers['atlas'].data
    q = np.empty(len(lay) * 2, np.float32)
    lay.foreach_get('uv', q)
    q = q.reshape(-1, 2)
    q = np.stack([q[:, 0] / 3, 1 - (1 - q[:, 1]) / 3], 1)                    # tile 0 = top left; the game offsets it
    lay.foreach_set('uv', q.ravel())
    log('face painted')

    body = M.join([A, B, B2], ID + '_body')
    face.name = face.data.name = ID + '_face'
    atlas, fmat = pbr('SF_Atlas_' + ID, t_base, t_orm, t_nor), pbr('SF_Face_' + ID, t_face)
    for ob, m in ((body, atlas), *((wp, atlas) for wp in wps), (face, fmat)):
        ob.data.materials.clear()
        ob.data.materials.append(m)
        ob.data.polygons.foreach_set('material_index', [0] * len(ob.data.polygons))
        for n in ('puv', 'pdim'):
            if n in ob.data.uv_layers:
                ob.data.uv_layers.remove(ob.data.uv_layers[n])
    full = M.triangles(body)
    lods = []
    for suffix, target, small in (('LOD1', a.lod1, .022), ('LOD2', a.lod2, .09)):
        lod = body.copy()
        lod.data = body.data.copy()
        lod.modifiers.clear()
        lod.name = lod.data.name = f'{ID}_body_{suffix}'
        bpy.context.scene.collection.objects.link(lod)
        strip_small(lod, small)
        if suffix == 'LOD2':                                                 # a far shadow: every triangle goes to the outline
            lod.vertex_groups.remove(lod.vertex_groups[KEEP])
        cut(lod, target)
        if suffix == 'LOD1':
            log('jaw line', suffix, match_border(lod, face), 'corners')
        lod.data.name = lod.name
        lods.append(lod)
    if a.lod0 and full > a.lod0:                                             # after the copies: every LOD is cut from the full mesh
        cut(body, a.lod0)
    log('jaw line', match_border(body, face), 'corners')
    for ob in (body, *lods):
        if KEEP in ob.vertex_groups:
            ob.vertex_groups.remove(ob.vertex_groups[KEEP])
    arm = RG.build_armature(spec)
    for ob in (body, face, *lods):
        RG.bind(ob, arm)
    for ob in (body, face, *lods, *wps, arm):
        ob['sf_costume'] = ID
        ob['sf_rig'] = spec['rig']
    glb = os.path.join(a.out, ID + '.glb')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, ID + '.blend'), compress=True)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in (arm, body, face, *lods, *wps):
        ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_skins=True, export_animations=False, export_normals=True, export_tangents=False,
                              export_image_format='AUTO', export_extras=True, export_def_bones=False, export_morph=False)
    if sculpt:
        import glbmorph
        log('morph targets', glbmorph.add(glb, ID + '_face', g.V(), g.normals, uv / 3 + [0, 2 / 3], sculpt['shapes']))
    quantize(glb)
    rep = INS.inspect(glb)
    import hashlib
    rep.update(file=os.path.relpath(glb, ROOT), parts=tris, sha256=hashlib.sha256(open(glb, 'rb').read()).hexdigest(),
               buildSeconds=round(time.time() - T0), blender=bpy.app.version_string, uvUsage=BK.uv_usage([body]))
    with open(os.path.join(a.out, ID + '.report.json'), 'w') as f:
        json.dump(rep, f, indent=1)
    log('glb', rep['bytes'], 'version', rep['sha256'][:12], [(m['name'], m['tris'], m['primitives'][0]['verts']) for m in rep['meshes']])
    log('textures', [(t['name'], t['w'], t['bytes']) for t in rep['textures']])


if __name__ == '__main__':
    main()
