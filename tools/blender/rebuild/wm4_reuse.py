"""CHARACTER-REBUILD-004-E: white_mesh_4's real surface as the costume of the sheet body (mesh reuse, not measuring).

The design source is GPT setting sheet 3; white_mesh_4 (wm4, generated from that sheet) supplies the 3D shape of the
clothes: the hooded mantle with its pockets and folds, the balloon pants, the boots, the gloved hands. Its head is
not used (the face is on hold, DEC-057/059); the build keeps the procedural head and neck, and takes the hair from
white_mesh_5 (wm5_hair.py; SF_WM4_HAIR=procedural keeps the procedural hair).

Steps (all on a copy; the original GLB is only read):
  1 load + fit   sole 0, hair top 2.6396, centred on the body axis (wm4's axis is y -0.062: the coat flows back)
  2 clean        voxel remesh (one closed, manifold surface; the source has internal folds and overlapping shells that
                 show as speckles in game, GLB-IMPORT-TEST-002), light smoothing, the head cut off above the collar,
                 decimated to the triangle share of the costume
  3 retarget     an armature with the game's bones placed at wm4's joints (estimated from the surface, table WM4_JOINTS)
                 is bound with bone heat, then posed onto the sheet skeleton (rig_warrior_sheet.json): each bone is
                 rotated and stretched along its length. This moves the arms from wm4's short, 24 deg spread arms to
                 the sheet's long arms hanging in the rest pose, and the legs onto the sheet's leg lines, carrying
                 the sleeves, gloves, pants and boots with them. The same weights then skin the mesh in game.
  4 regions      every face gets a material by region (gloves, boots, pants, mantle; see classify()); stage 6 refines
                 the colours from the sheet

  PY tools/blender/rebuild/wm4_reuse.py [--tris N] [--voxel M] [--out DIR] </dev/null
writes <work>/wm4_reuse.blend and .glb (clay, sheet rest pose) for the overlay and the build (warrior_wm4.py)."""
import math
import os
import sys

import bpy
import bmesh  # noqa: E402  (bpy first: the bpy module provides bmesh)
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G           # noqa: E402
from sfchar import rig as RG          # noqa: E402
from sfchar.coords import bt, tb      # noqa: E402

SRC = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_4.glb')
WORK = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'rebuild')
AXIS_Y = -0.062            # wm4's body axis (Blender y, front is -y): white_mesh_4-parts / wm4-rings.json
SMOOTH_ITER = int(os.environ.get('SF_WM4_SMOOTH', '24'))
HEAD_CUT_Z = 2.245         # just above wm4's collar top (2.24); the neck stub below stays hidden inside our head / neck

# wm4's joints in three coordinates (x side, y up, z forward), read from the surface (CHARACTER-REBUILD-004-E §2):
#   legs    leg centres 0.205 at the boot top (0.40), 0.19 at the balloon (0.56-0.64), 0.175 at 0.72; the hip is
#           under the coat, kept at the sheet's height; knee / ankle heights match the sheet (balloon 0.61-0.73 vs
#           0.62-0.65, boot top 0.40 vs 0.38)
#   arms    hand 1.27-1.45 at x 0.48-0.57 (wrist 1.47); the sleeve leaves the mantle at 1.53; the shoulder is under
#           the cape at about 0.28 / 1.98; the elbow splits shoulder->wrist in the sheet's upper/lower ratio (1.56)
#   others  root, waist, head as the sheet (no visible joint)
WM4_JOINTS = {
    'hipL': (-0.150, 1.284, 0.0), 'kneeL': (-0.185, 0.787, 0.0), 'ankleL': (-0.212, 0.080, 0.0),
    'shoulderL': (-0.280, 1.980, 0.0), 'elbowL': (-0.414, 1.672, 0.015), 'handL': (-0.500, 1.470, 0.050),
}
# the upper body: wm4's collar top (2.24) is 0.05 above the sheet's (2.19, sheet3 frame B) and would cover the chin of
# the sheet head (2.212). The source waist bone is made longer by the same ratio, so the retarget shortens the torso
# from the belt (1.573) up; the head bone moves the collar's top ring with it.
WM4_COLLAR, SHEET_COLLAR = 2.24, 2.19
WM4_JOINTS['head'] = (0.0, 2.407 + (WM4_COLLAR - SHEET_COLLAR), 0.0)
for _k, _v in [(k, v) for k, v in WM4_JOINTS.items() if k.endswith('L')]:
    WM4_JOINTS[_k[:-1] + 'R'] = (-_v[0], _v[1], _v[2])


def log(*a):
    print('[wm4_reuse]', *a, flush=True)


def load(reset=True):
    if reset:
        G.reset()
    before = set(bpy.data.objects)
    root, meshes = G.import_glb(SRC, 'wm4')
    G.fit(root, meshes)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.transform(Matrix.Translation((0.0, -AXIS_Y, 0.0)))
    for o in list(bpy.data.objects):
        if o not in before and o is not ob:
            bpy.data.objects.remove(o, do_unlink=True)
    ob.name = ob.data.name = 'wm4_costume'
    return ob


def _apply(ob, mod):
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)


def clean(ob, voxel, tris):
    n0 = len(ob.data.polygons)
    m = ob.modifiers.new('Remesh', 'REMESH')
    m.mode, m.voxel_size, m.adaptivity, m.use_smooth_shade = 'VOXEL', voxel, 0.0, True
    _apply(ob, m)
    n1 = len(ob.data.polygons)
    # the head: everything above the collar
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > HEAD_CUT_Z], context='VERTS')
    # keep the biggest island only (voxel crumbs)
    bm.verts.ensure_lookup_table()
    seen, islands = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, isl = [v], []
        seen.add(v.index)
        while stack:
            a = stack.pop()
            isl.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index)
                    stack.append(b)
        islands.append(isl)
    islands.sort(key=len, reverse=True)
    drop = [v for isl in islands[1:] if len(isl) < 0.02 * len(islands[0]) for v in isl]
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    # voxel stairs and wm4's fine creases off (they read as speckles in game: GLB-IMPORT-TEST-002), the folds,
    # pockets and straps kept; corrective smooth keeps the volume. SMOOTH_ITER: G4 LOD1 dihedral median 17.7 deg at 6
    m = ob.modifiers.new('Smooth', 'CORRECTIVE_SMOOTH')
    m.factor, m.iterations, m.smooth_type = 0.5, SMOOTH_ITER, 'SIMPLE'
    m.use_only_smooth = True
    _apply(ob, m)
    m = ob.modifiers.new('Decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = min(1.0, tris / (2 * len(ob.data.polygons)))
    _apply(ob, m)
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.shade_smooth()
    log(f'clean: source {n0} faces, remesh {n1} quads, after cut + decimate {len(ob.data.polygons)} faces')


# side view: wm4's coat sits 0.07-0.11 m deeper at the back than sheet 3 from the chest to the thigh (overlay of the
# first prototype, wm4b-overlay-sheet3-side: chest +0.09, waist +0.08, hip +0.07, hem +0.11; the front and the
# shoulder top are within 0.03). The back half (y > BACK_Y0, Blender +y = back) is drawn towards the body axis.
BACK_Y0, BACK_K = 0.04, 0.70
BACK_Z = (0.45, 1.95, 2.15)        # full from the hem to the chest, easing out to 1 at the shoulder top


def flatten_back(ob):
    lo, full, hi = BACK_Z
    for v in ob.data.vertices:
        x, y, z = v.co
        if y <= BACK_Y0 or z < lo:
            continue
        t = 1.0 if z <= full else max(0.0, (hi - z) / (hi - full))
        t = t * t * (3 - 2 * t)
        k = 1.0 + (BACK_K - 1.0) * t
        v.co.y = BACK_Y0 + (y - BACK_Y0) * k


def _spec_with(spec, joints):
    s = dict(spec)
    s['bones'] = [dict(b, head=list(joints.get(b['name'], b['head']))) for b in spec['bones']]
    s['pos'] = {b['name']: tuple(b['head']) for b in s['bones']}
    return s


def retarget(ob, sheet):
    """bind ob to an armature at wm4's joints (bone heat), pose it onto the sheet skeleton, apply"""
    src = RG.build_armature(_spec_with(sheet, WM4_JOINTS), 'wm4_src')
    dst = RG.build_armature(sheet, 'sheet_dst')
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.mode_set(mode='EDIT')
    waist = sheet['pos']['waist'][1]
    up = (WM4_COLLAR - waist) / (SHEET_COLLAR - waist)
    eb = src.data.edit_bones['waist']
    eb.tail = eb.head + (eb.tail - eb.head) * up
    for eb in src.data.edit_bones:
        eb.inherit_scale = 'NONE'
        if eb.name.startswith('hand'):     # the hand keeps its own length (the forearm stretch stops at the wrist)
            eb.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    src.select_set(True)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    nw = sum(1 for v in ob.data.vertices if not v.groups)
    log(f'heat weights: {len(ob.vertex_groups)} groups, {nw} vertices without a weight')
    _collar_off_arms(ob)
    # pose: bone by bone from the root down, each onto the sheet bone (rotate + stretch along the bone)
    order, todo = [], [b for b in src.data.bones if b.parent is None]
    while todo:
        b = todo.pop(0)
        order.append(b.name)
        todo.extend(b.children)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.mode_set(mode='POSE')
    for name in order:
        sb, db = src.data.bones[name], dst.data.bones[name]
        h0, t0 = sb.head_local, sb.tail_local
        h1, t1 = db.head_local, db.tail_local
        d0, d1 = (t0 - h0), (t1 - h1)
        rot = d0.rotation_difference(d1).to_matrix().to_4x4()
        k = d1.length / d0.length
        u = d0.normalized()
        S = Matrix.Identity(4)
        for i in range(3):
            for j in range(3):
                S[i][j] += (k - 1) * u[i] * u[j]
        M = Matrix.Translation(h1) @ rot @ S @ Matrix.Translation(-h0)
        src.pose.bones[name].matrix = M @ sb.matrix_local
        bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode='OBJECT')
    for md in ob.modifiers:
        if md.type == 'ARMATURE':
            _apply(ob, md)
    ob.parent = None
    # the game's hand bone is a socket (no skin): its weight goes to the forearm, as the built hands do (W.rigid_side)
    for side in 'LR':
        h, e = ob.vertex_groups.get('hand' + side), ob.vertex_groups.get('elbow' + side)
        if h is None:
            continue
        moved = [(v.index, g.weight) for v in ob.data.vertices for g in v.groups if g.group == h.index and g.weight > 0]
        for i, w in moved:                       # added after the scan (not while iterating v.groups)
            e.add([i], w, 'ADD')
        ob.vertex_groups.remove(h)
    for a in (src, dst):
        bpy.data.objects.remove(a, do_unlink=True)


# the hood and collar around the neck (inside the shoulders, above COLLAR_ZONE z): bone heat gives them some of the
# shoulder / upper-arm weight, and when the arms swing down from wm4's 24 deg onto the sheet's hanging arms the part of
# the collar inside the shoulder pivot swings UP, over the jaw (the first prototype: the collar at mouth height beside
# and behind the head, head-survey). There the arm weights go to the waist. The hood's rim lying on the shoulders
# (x 0.21-0.25, z 2.21 in wm4) took 0.55 shoulder weight and rose 0.06: above HOOD_Z every arm weight goes too.
COLLAR_ZONE = {'z': (2.00, 2.10), 'x': (0.22, 0.15)}
HOOD_Z = (2.12, 2.18)


def _collar_off_arms(ob):
    gi = {g.name: g.index for g in ob.vertex_groups}
    waist = ob.vertex_groups['waist']
    arm = {gi[n] for n in gi if n.startswith(('shoulder', 'elbow', 'hand'))}
    (z0, z1), (x0, x1) = COLLAR_ZONE['z'], COLLAR_ZONE['x']
    moves = []
    for v in ob.data.vertices:
        fz = max(0.0, min(1.0, (v.co.z - z0) / (z1 - z0)))
        fx = max(0.0, min(1.0, (x0 - abs(v.co.x)) / (x0 - x1)))
        fh = max(0.0, min(1.0, (v.co.z - HOOD_Z[0]) / (HOOD_Z[1] - HOOD_Z[0])))
        f = max(fz * fz * (3 - 2 * fz) * fx * fx * (3 - 2 * fx), fh * fh * (3 - 2 * fh))
        if f <= 0:
            continue
        for g in v.groups:
            if g.group in arm and g.weight > 0:
                moves.append((v.index, g.group, g.weight * f))
    for i, g, w in moves:
        grp = ob.vertex_groups[g]
        grp.add([i], max(0.0, grp.weight(i) - w), 'REPLACE')
        waist.add([i], w, 'ADD')
    log(f'collar: arm weight moved to the waist on {len({m[0] for m in moves})} vertices')


REGION_MAT = {'glove': 'glove', 'boot': 'boot', 'pants': 'pants', 'mantle': 'waxed'}


def classify(ob, sheet):
    """region per face, from the face centre (three coords) and the face's heaviest bone"""
    P = sheet['pos']
    names = {g.index: g.name for g in ob.vertex_groups}
    me = ob.data
    vb = []
    for v in me.vertices:
        best = max(v.groups, key=lambda g: g.weight, default=None)
        vb.append(names[best.group] if best else 'root')
    regions = []
    for f in me.polygons:
        x, y, z = bt(tuple(f.center))
        bones = [vb[i] for i in f.vertices]
        top = max(set(bones), key=bones.count)
        side = 'L' if x < 0 else 'R'
        leg_d = math.hypot(x - P['knee' + side][0], z)
        if top.startswith('elbow') and y < P['handL'][1] + 0.07:
            r = 'glove'
        elif y < 0.395 and leg_d < 0.26:
            r = 'boot'
        elif y < 0.80 and leg_d < 0.215 and abs(x) > 0.02:
            r = 'pants'
        else:
            r = 'mantle'
        regions.append(r)
    return regions


def split(ob, regions, make_mat=None):
    """one object per region (material key in obj['sf_mat'])"""
    out = []
    for r in REGION_MAT:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f, rr in zip(bm.faces, regions) if rr != r], context='FACES')
        if not bm.faces:
            bm.free()
            continue
        me = bpy.data.meshes.new('WM4_' + r.capitalize())
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(o)
        for g in ob.vertex_groups:
            o.vertex_groups.new(name=g.name)
        # bmesh keeps the deform layer: copy weights via the layer
        o['sf_mat'] = REGION_MAT[r]
        out.append(o)
    return out


def prepare(sheet, voxel=0.007, tris=13000, reset=True):
    """the reusable entry point: list of region objects in sheet rest pose, weights as vertex groups"""
    ob = load(reset)
    clean(ob, voxel, tris)
    flatten_back(ob)
    retarget(ob, sheet)
    regions = classify(ob, sheet)
    counts = {r: regions.count(r) for r in REGION_MAT}
    log('regions (faces):', counts)
    parts = split(ob, regions)
    bpy.data.objects.remove(ob, do_unlink=True)
    return parts, counts


def main(argv):
    voxel, tris, out = 0.007, 13000, WORK
    i = 0
    while i < len(argv):
        if argv[i] == '--voxel':
            voxel = float(argv[i + 1]); i += 1
        elif argv[i] == '--tris':
            tris = int(argv[i + 1]); i += 1
        elif argv[i] == '--out':
            out = argv[i + 1]; i += 1
        i += 1
    sheet = RG.load_spec('warrior_sheet')
    parts, counts = prepare(sheet, voxel, tris)
    os.makedirs(out, exist_ok=True)
    cols = {'glove': (0.15, 0.15, 0.15, 1), 'boot': (0.23, 0.16, 0.12, 1), 'pants': (0.27, 0.28, 0.29, 1),
            'mantle': (0.30, 0.22, 0.16, 1)}
    for o in parts:
        r = o.name[4:].lower()
        m = bpy.data.materials.new('clay_' + r)
        m.diffuse_color = cols[r]
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = cols[r]
        o.data.materials.append(m)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'wm4_reuse.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'wm4_reuse.glb'), export_format='GLB', use_selection=True,
                              export_yup=True, export_skins=False, export_animations=False)
    log('tris', sum(len(o.data.polygons) for o in parts), 'saved', out)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    main(argv)
