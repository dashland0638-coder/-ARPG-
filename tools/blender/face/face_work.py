"""In-house face modelling pipeline (CHARACTER-FACE-PIPELINE-001).

The hand-off scene art/characters/warrior/head/warrior_main_head_handoff.blend is the ORIGINAL: this tool
never writes it. All work happens on versioned copies under art/characters/warrior/head/work/<vNNN-name>/.

  PY=.venv-blender/bin/python            # bpy 5.3.1 (tools/blender/requirements.txt)
  python3 tools/blender/face/face_work.py verify                # original checksum + work manifests (no bpy)
  python3 tools/blender/face/face_work.py list                  # versions (no bpy)
  $PY tools/blender/face/face_work.py new baseline              # copy the original -> work/v001-baseline/
  $PY tools/blender/face/face_work.py new nose-pass --from v001 # next version from an earlier one
  $PY tools/blender/face/face_work.py info v001                 # face measurements -> work/v001-*/metrics.json
  $PY tools/blender/face/face_work.py render v001 [--hair] [--shade clay|material]
  $PY tools/blender/face/face_work.py compare v001 v002 [--hair]
  $PY tools/blender/face/face_work.py check v001                # integration contract + budgets (no integration)
  $PY tools/blender/face/face_work.py package v001              # clean deliverable inside the version folder
  $PY tools/blender/face/face_work.py export v001 --out /tmp/head.glb   # format check (.glb / .fbx)

A TARGET is a version id (v001), a version folder name, a .blend path or (render only) a .glb path.
Coordinates are Blender's: +Z up, the character faces -Y, metres. Measurements are reported in mm.
View names: 'r' = camera on the +X side (the EyeR / EarR side), 'l' = the -X side (EyeL / EarL).
"""
import argparse
import datetime
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BLENDER_TOOLS = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(BLENDER_TOOLS, '..', '..'))
HEAD_DIR = os.path.join(ROOT, 'art', 'characters', 'warrior', 'head')
ORIGINAL = os.path.join(HEAD_DIR, 'warrior_main_head_handoff.blend')
ORIGINALS = os.path.join(HEAD_DIR, 'originals.json')
INTEGRATION_PATH = os.path.join(HEAD_DIR, 'warrior_main_head.blend')     # the build picks this up: never written here
DEFAULT_WORK = os.path.join(HEAD_DIR, 'work')
WORK = os.path.realpath(os.environ.get('FACE_WORK_ROOT') or DEFAULT_WORK)
if (WORK.startswith(os.path.realpath(ROOT) + os.sep) and WORK != os.path.realpath(DEFAULT_WORK)) or WORK == os.path.realpath(ROOT):
    sys.exit('[face] FACE_WORK_ROOT inside the repository must be art/characters/warrior/head/work (use a folder outside the repository for tests)')

# the integration contract (tools/blender/characters/warrior_main.py FACE_PARTS) -- kept in step by check()
FACE_PARTS = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'Mouth', 'EarL', 'EarR')
REQUIRED = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'Mouth')
FACE_TRIS_NOW = 4420            # face parts of the shipping GLB (variant F blockout)
LOD0_NOW, LOD0_MAX = 29898, 30000
GLB_BYTES_NOW, GLB_BYTES_MAX = 2790584, 2800000

VIEWS = {                       # name: (yaw degrees, pitch degrees); yaw 0 = front, +90 = camera on +X
    'front': (0, 0), 'r45': (45, 0), 'l45': (-45, 0), 'r90': (90, 0), 'l90': (-90, 0),
    'back': (180, 0), 'top': (0, 89), 'bottom': (0, -89),
}
DEFAULT_VIEWS = ('front', 'r45', 'r90', 'l45', 'l90', 'back', 'top', 'bottom')
FRAME_CENTRE = (0.0, 0.045, 2.27)
ORTHO_SCALE = 0.66
REGIONS = ('region_forehead', 'region_temple', 'region_orbit', 'region_cheekbone', 'region_cheek',
           'region_nose', 'region_mouth', 'region_jaw', 'region_chin', 'region_skull')


# ============================================================================ files, versions, protection

def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def rel(path):
    return os.path.relpath(os.path.abspath(path), ROOT)


def git_head():
    try:
        return subprocess.check_output(['git', '-C', ROOT, 'rev-parse', '--short', 'HEAD'], text=True).strip()
    except Exception:
        return None


def guard_write(path):
    """refuse every write outside the work area (and never the original / the integration path / public/)"""
    p = os.path.realpath(path)
    root = os.path.realpath(ROOT)
    for banned in (ORIGINAL, INTEGRATION_PATH, ORIGINALS):
        if p == os.path.realpath(banned):
            sys.exit(f'[face] refused: {rel(p)} is protected')
    for banned_dir in ('public', 'src'):
        if p.startswith(os.path.join(root, banned_dir) + os.sep):
            sys.exit(f'[face] refused: {rel(p)} is the game')
    inside_repo = p.startswith(root + os.sep)
    if inside_repo and not p.startswith(WORK + os.sep):
        sys.exit(f'[face] refused: {rel(p)} is outside {rel(WORK)} (writes inside the repository go to the work area only)')
    return p


def load_originals():
    if not os.path.exists(ORIGINALS):
        sys.exit(f'[face] {rel(ORIGINALS)} is missing (run: face_work.py register-original)')
    with open(ORIGINALS) as f:
        return json.load(f)


def verify_original(quiet=False):
    data = load_originals()
    ok = True
    for entry in data['files']:
        p = os.path.join(ROOT, entry['path'])
        if not os.path.exists(p):
            print(f'[face] MISSING original {entry["path"]}')
            ok = False
            continue
        got = sha256(p)
        if got != entry['sha256']:
            print(f'[face] CHANGED original {entry["path"]}: {got[:12]} != recorded {entry["sha256"][:12]}')
            ok = False
        elif not quiet:
            print(f'[face] original ok   {entry["path"]} ({entry["sha256"][:12]})')
    return ok


def versions():
    if not os.path.isdir(WORK):
        return []
    out = []
    for name in sorted(os.listdir(WORK)):
        m = os.path.join(WORK, name, 'manifest.json')
        if re.match(r'^v\d{3}-', name) and os.path.exists(m):
            with open(m) as f:
                out.append((name, json.load(f)))
    return out


def resolve(target, must_exist=True):
    """version id / folder name / file path -> (blend path, version folder or None)"""
    if target.endswith(('.blend', '.glb')) and os.path.exists(target):
        p = os.path.abspath(target)
        d = os.path.dirname(p)
        return p, (d if os.path.exists(os.path.join(d, 'manifest.json')) else None)
    for name, _m in versions():
        if name == target or name.split('-')[0] == target:
            return os.path.join(WORK, name, 'head.blend'), os.path.join(WORK, name)
    if target in ('original', 'handoff'):
        return ORIGINAL, None
    if must_exist:
        sys.exit(f'[face] unknown target {target!r} (versions: {[n for n, _ in versions()]})')
    return None, None


def write_json(path, data):
    guard_write(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write('\n')


def cmd_register_original(args):
    if os.path.exists(ORIGINALS) and not args.force:
        sys.exit(f'[face] {rel(ORIGINALS)} exists; the original is already registered (it is never re-registered silently)')
    previous = []
    if os.path.exists(ORIGINALS):
        if not args.reason:
            sys.exit('[face] --force needs --reason "<why the original changed>" (recorded in originals.json)')
        with open(ORIGINALS) as f:
            old = json.load(f)
        previous = old.get('history', []) + [{'files': old['files'], 'registeredAt': old.get('registeredAt'),
                                              'replacedBecause': args.reason}]
    data = {
        'note': 'Protected originals of the face pipeline (CHARACTER-FACE-PIPELINE-001). face_work.py never writes '
                'these files; tests/unit/character-face-pipeline.test.js checks the checksums.',
        'registeredAt': git_head(),
        'files': [{'path': rel(ORIGINAL), 'sha256': sha256(ORIGINAL), 'bytes': os.path.getsize(ORIGINAL),
                   'role': 'hand-off scene: HEAD_EDIT = variant F blockout (placeholder, not approved), '
                           'REFERENCE_FROZEN = shipping hair / neck, GUIDES'}],
        'history': previous,
    }
    with open(ORIGINALS, 'w') as f:            # the one write of this file, outside guard_write on purpose
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write('\n')
    print('[face] registered', rel(ORIGINALS))


def cmd_verify(args):
    ok = verify_original()
    for name, m in versions():
        blend = os.path.join(WORK, name, 'head.blend')
        if not os.path.exists(blend):
            print(f'[face] {name}: head.blend missing')
            ok = False
            continue
        state = 'unchanged since creation' if sha256(blend) == m['sha256'] else 'edited since creation'
        print(f'[face] {name}: parent {m["parent"]} ({m["parentSha256"][:12]}), {state}')
    if os.path.exists(INTEGRATION_PATH):
        print(f'[face] NOTE {rel(INTEGRATION_PATH)} exists: the game build uses it instead of the procedural head')
    print('[face] verify', 'OK' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


def cmd_list(args):
    for name, m in versions():
        print(f'{name:28s} parent={m["parent"]:28s} {m["createdAt"]}  {m.get("note", "")}')


def cmd_new(args):
    slug = re.sub(r'[^a-z0-9]+', '-', args.name.lower()).strip('-') or 'work'
    if args.source:
        src, vdir_src = resolve(args.source)
        if src != ORIGINAL and (vdir_src is None or os.path.dirname(vdir_src) != WORK):
            sys.exit('[face] --from takes a work version (vNNN) or "original"')
        parent = os.path.basename(vdir_src) if src != ORIGINAL else rel(ORIGINAL)
    else:
        src, parent = ORIGINAL, rel(ORIGINAL)
    if src == ORIGINAL and not verify_original(quiet=True):
        sys.exit('[face] the original does not match originals.json; not copying')
    n = max([int(v.split('-')[0][1:]) for v, _ in versions()] + [0]) + 1
    vname = f'v{n:03d}-{slug}'
    vdir = os.path.join(WORK, vname)
    dst = guard_write(os.path.join(vdir, 'head.blend'))
    os.makedirs(vdir, exist_ok=False)
    parent_sha = sha256(src)
    shutil.copy2(src, dst)
    import bpy
    bpy.ops.wm.open_mainfile(filepath=dst)
    prepared = prepare_scene()
    bpy.ops.wm.save_as_mainfile(filepath=dst, compress=True)
    manifest = {
        'version': vname, 'note': args.note or '', 'createdAt': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
        'gitHead': git_head(), 'parent': parent, 'parentSha256': parent_sha, 'sha256': sha256(dst),
        'prepared': prepared,
    }
    write_json(os.path.join(vdir, 'manifest.json'), manifest)
    hist = guard_write(os.path.join(WORK, 'HISTORY.jsonl'))
    with open(hist, 'a') as f:
        f.write(json.dumps({k: manifest[k] for k in ('version', 'parent', 'parentSha256', 'createdAt', 'note')}, ensure_ascii=False) + '\n')
    print('[face] created', rel(vdir))
    print('[face] edit', rel(dst), 'in Blender; the original stays untouched')


# ============================================================================ scene preparation (work copies only)

def _coll(name, parent=None):
    import bpy
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    par = parent or bpy.context.scene.collection
    if c.name not in [x.name for x in par.children]:
        par.children.link(c)
    return c


def _move(ob, col):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


def prepare_scene():
    """organise a work copy: face parts in HEAD_EDIT, hair / neck split for toggling, check cameras and lights,
    approximate region vertex groups on Head. Geometry is not touched."""
    import bpy
    done = []
    edit = _coll('HEAD_EDIT')
    ref = _coll('REFERENCE_FROZEN')
    hair = _coll('REF_HAIR', ref)
    neck = _coll('REF_NECK', ref)
    for ob in list(bpy.data.objects):
        if ob.name in FACE_PARTS:
            if edit not in ob.users_collection or len(ob.users_collection) > 1:
                _move(ob, edit)
                done.append(f'{ob.name} -> HEAD_EDIT')
        elif ob.type == 'MESH' and any(m and m.name.startswith('M_Hair') for m in ob.data.materials):
            if hair not in ob.users_collection:
                _move(ob, hair)
            ob.hide_select = True
        elif ob.name == 'Neck':
            if neck not in ob.users_collection:
                _move(ob, neck)
            ob.hide_select = True
    ref.hide_select = True
    build_check_rig()
    done.append('FACE_CHECK cameras / lights')
    head = bpy.data.objects.get('Head')
    if head is not None:
        assign_regions(head)
        done.append('Head region vertex groups (selection aid; removed by package)')
    return done


def build_check_rig():
    import bpy
    from mathutils import Vector
    col = _coll('FACE_CHECK')
    for ob in list(col.objects):
        bpy.data.objects.remove(ob)
    for name, (yaw, pitch) in VIEWS.items():
        cd = bpy.data.cameras.new('CAM_' + name)
        cd.type = 'ORTHO'
        cd.ortho_scale = ORTHO_SCALE
        cam = bpy.data.objects.new('CAM_' + name, cd)
        col.objects.link(cam)
        place_camera(cam, yaw, pitch)
    c = Vector(FRAME_CENTRE)
    def light(name, offset, energy, size, color):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy, ld.size, ld.color = energy, size, color
        lo = bpy.data.objects.new(name, ld)
        col.objects.link(lo)
        lo.location = c + Vector(offset)
        lo.rotation_euler = (c - lo.location).to_track_quat('-Z', 'Y').to_euler()
    light('LIGHT_key', (-0.9, -1.3, 0.9), 70, 0.8, (1.0, 0.96, 0.91))
    light('LIGHT_fill', (1.2, -0.9, 0.1), 22, 1.2, (0.86, 0.91, 1.0))
    light('LIGHT_rim', (0.5, 1.4, 0.6), 55, 0.8, (0.92, 0.95, 1.0))
    light('LIGHT_under', (0.0, -1.0, -0.9), 6, 1.5, (1.0, 0.95, 0.9))
    bpy.context.scene.camera = bpy.data.objects['CAM_front']


def place_camera(cam, yaw, pitch, dist=2.0):
    from mathutils import Vector
    a, p = math.radians(yaw), math.radians(pitch)
    c = Vector(FRAME_CENTRE)
    cam.location = c + Vector((dist * math.sin(a) * math.cos(p), -dist * math.cos(a) * math.cos(p), dist * math.sin(p)))
    q = (c - cam.location).to_track_quat('-Z', 'Y')
    if abs(pitch) >= 80:                      # top: face at the bottom of the image; bottom: face at the top
        from mathutils import Euler
        q = Euler((0.0 if pitch > 0 else math.pi, 0.0, 0.0)).to_quaternion()
    cam.rotation_euler = q.to_euler()


def assign_regions(head):
    """approximate anatomical regions from landmarks, as vertex groups for quick selection in Edit Mode"""
    import bpy
    L = landmarks(bpy.data.objects)
    for g in list(head.vertex_groups):
        if g.name.startswith('region_'):
            head.vertex_groups.remove(g)
    groups = {n: head.vertex_groups.new(name=n) for n in REGIONS}
    cy = L['centre'][1]
    for v in head.data.vertices:
        x, y, z = v.co
        ax = abs(x)
        front = y < cy - 0.03
        if not front:
            r = 'region_skull' if z > L['mouth_z'] else 'region_jaw'
            if ax > 0.13 and L['mouth_z'] < z < L['brow_z'] + 0.03 and y < cy + 0.05:
                r = 'region_temple' if z > L['eye_z'] else 'region_jaw'
        elif z > L['brow_z'] + 0.005:
            r = 'region_temple' if ax > 0.12 else 'region_forehead'
        elif z > L['eye_z'] - 0.045 and ax < 0.035:
            r = 'region_nose'
        elif z > L['eye_z'] - 0.035:
            r = 'region_orbit' if ax < 0.14 else 'region_temple'
        elif z > L['mouth_z'] + 0.018:
            r = 'region_nose' if ax < 0.03 else ('region_cheekbone' if z > L['eye_z'] - 0.07 else 'region_cheek')
        elif z > L['mouth_z'] - 0.02:
            r = 'region_mouth' if ax < 0.045 else 'region_cheek'
        else:
            r = 'region_chin' if ax < 0.05 else 'region_jaw'
        groups[r].add([v.index], 1.0, 'REPLACE')


# ============================================================================ measurement

def _bbox(ob):
    from mathutils import Vector
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    mn = Vector([min(p[i] for p in pts) for i in range(3)])
    mx = Vector([max(p[i] for p in pts) for i in range(3)])
    return mn, mx


def landmarks(objs):
    def centre(name):
        ob = objs.get(name)
        if ob is None:
            return None
        mn, mx = _bbox(ob)
        return (mn + mx) / 2
    eyes = [c for c in (centre('EyeL'), centre('EyeR')) if c is not None]
    brows = [c for c in (centre('BrowL'), centre('BrowR')) if c is not None]
    mouth = centre('Mouth')
    g = objs.get('GUIDE_head_centre')
    head = objs.get('Head')
    hmn, hmx = _bbox(head)
    c = tuple(g.location) if g is not None else tuple((hmn + hmx) / 2)
    eye_z = sum(e.z for e in eyes) / len(eyes) if eyes else c[2] - 0.03
    return {
        'centre': c,
        'eye_z': eye_z,
        'brow_z': sum(b.z for b in brows) / len(brows) if brows else eye_z + 0.05,
        'mouth_z': mouth.z if mouth is not None else eye_z - 0.13,
        'top_z': hmx.z, 'bottom_z': hmn.z,
    }


def _bvh(obs, keep=None):
    """BVH of the meshes in world space; keep(world_verts_of_polygon) filters polygons"""
    from mathutils.bvhtree import BVHTree
    verts, polys = [], []
    for ob in obs:
        mw = ob.matrix_world
        base = len(verts)
        verts += [mw @ v.co for v in ob.data.vertices]
        for p in ob.data.polygons:
            idx = [base + i for i in p.vertices]
            if keep is None or keep([verts[i] for i in idx]):
                polys.append(idx)
    return BVHTree.FromPolygons(verts, polys)


def _ray(bvh, origin, d):
    from mathutils import Vector
    loc, _n, _i, _dist = bvh.ray_cast(Vector(origin), Vector(d))
    return loc


def silhouette(bvh, yaw, zs, half=0.36, step=0.0015):
    """outline of an orthographic view at yaw: per z, (u_min, u_max) on the image's horizontal axis
    (u = right vector of the camera). None where the ray grid finds nothing."""
    a = math.radians(yaw)
    d = (-math.sin(a), math.cos(a), 0.0)               # view direction (camera -> subject)
    right = (math.cos(a), math.sin(a), 0.0)
    cx, cy = FRAME_CENTRE[0], FRAME_CENTRE[1]
    n = int(2 * half / step)
    out = []
    for z in zs:
        lo = hi = None
        for i in range(n + 1):
            u = -half + i * step
            o = (cx + right[0] * u - d[0] * 1.5, cy + right[1] * u - d[1] * 1.5, z)
            if _ray(bvh, o, d) is not None:
                if lo is None:
                    lo = u
                hi = u
        out.append((lo, hi))
    return out


def _fit_slope(zs, ys):
    pts = [(z, y) for z, y in zip(zs, ys) if y is not None]
    if len(pts) < 3:
        return None
    mz = sum(p[0] for p in pts) / len(pts)
    my = sum(p[1] for p in pts) / len(pts)
    num = sum((p[0] - mz) * (p[1] - my) for p in pts)
    den = sum((p[0] - mz) ** 2 for p in pts)
    return num / den if den else None


def measure(objs):
    """face measurements of the open scene (numbers support the images; they never decide the review alone)"""
    import bpy
    from mathutils import Vector
    from mathutils.kdtree import KDTree
    mm = lambda v: None if v is None else round(v * 1000.0, 1)
    head = objs['Head']
    L = landmarks(objs)
    cx, cy, cz = L['centre']
    hb = _bvh([head])
    zs = [L['bottom_z'] + i * 0.001 for i in range(int((L['top_z'] - L['bottom_z']) / 0.001) + 1)]
    # mid-sagittal profile (x = 0): front (-Y) and back (+Y) surfaces
    front = [(_ray(hb, (0.0, -1.5, z), (0, 1, 0)) or [None, None])[1] for z in zs]
    back = [(_ray(hb, (0.0, 1.5, z), (0, -1, 0)) or [None, None])[1] for z in zs]
    def at(arr, z):
        i = min(range(len(zs)), key=lambda k: abs(zs[k] - z))
        return arr[i]
    def argext(arr, z0, z1, fn):
        cand = [(arr[i], zs[i]) for i in range(len(zs)) if z0 <= zs[i] <= z1 and arr[i] is not None]
        return fn(cand) if cand else (None, None)
    eye_z, mouth_z, brow_z = L['eye_z'], L['mouth_z'], L['brow_z']
    nose_y, nose_z = argext(front, mouth_z + 0.01, eye_z, min)                   # most forward between eyes and mouth
    sub_y, sub_z = argext(front, mouth_z + 0.004, (nose_z or eye_z) - 0.004, max)  # deepest point under the nose
    chin_cand = [(front[i], zs[i]) for i in range(len(zs)) if zs[i] < mouth_z - 0.012 and front[i] is not None]
    pog_y, pog_z = min(chin_cand) if chin_cand else (None, None)                 # chin point (most forward below the lips)
    menton_z = next((zs[i] for i in range(len(zs)) if front[i] is not None and zs[i] < mouth_z), None)
    fz = [z for z in zs if brow_z + 0.01 <= z <= min(brow_z + 0.08, L['top_z'] - 0.03)]
    fslope = _fit_slope(fz, [at(front, z) for z in fz])
    occ_y, occ_z = argext(back, L['bottom_z'], L['top_z'], max)
    verts = [head.matrix_world @ v.co for v in head.data.vertices]
    crown = max(verts, key=lambda v: v.z)
    upper = [v for v in verts if v.z > eye_z]
    # widths seen from the front
    sil_front = silhouette(hb, 0, zs[::2])
    zs2 = zs[::2]
    width = [None if lo is None else hi - lo for lo, hi in sil_front]
    def width_at(z):
        i = min(range(len(zs2)), key=lambda k: abs(zs2[k] - z))
        return width[i]
    wc = [(width[i], zs2[i]) for i in range(len(zs2)) if mouth_z < zs2[i] < brow_z and width[i] is not None]
    cheek_w, cheek_z = max(wc) if wc else (None, None)
    # 45 degree outlines (issue 1): the face-side contour against the background
    q45 = {}
    probe = [cheek_z or eye_z - 0.05, mouth_z, pog_z or mouth_z - 0.04]
    for name, yaw in (('r45', 45), ('l45', -45)):
        s = silhouette(hb, yaw, probe)
        sign = -1 if yaw > 0 else 1                         # face side: u_min for r45, u_max for l45
        pick = [(lo if sign < 0 else hi) for lo, hi in s]
        if None in pick:
            q45[name] = None
            continue
        out_c, out_m, out_ch = [sign * p for p in pick]     # positive = further out on the face side
        t = (probe[1] - probe[0]) / (probe[2] - probe[0])
        line = out_c + (out_ch - out_c) * t
        q45[name] = {'contour_at_cheekbone_mm': mm(out_c), 'contour_at_mouth_mm': mm(out_m), 'contour_at_chin_mm': mm(out_ch),
                     'lower_cheek_bulge_mm': mm(out_m - line)}
    # 90 degree eye vs outline (issue 3)
    eye90 = {}
    for name, eye_name, sx in (('r90', 'EyeR', 1.0), ('l90', 'EyeL', -1.0)):
        eye = objs.get(eye_name)
        if eye is None:
            continue
        ev = [eye.matrix_world @ v.co for v in eye.data.vertices]
        vis = []
        for v in ev:
            o = v + Vector((sx * 0.0008, 0, 0))
            if _ray(hb, o, (sx, 0, 0)) is None:
                vis.append(v)
        zr = sorted({round(v.z, 3) for v in ev})
        # the full outline at eye height is the nose bridge; the outline of the head outside the eye's inner edge
        # (orbit, cheek, temple) is the one the eye white must stay behind
        inner = min(abs(v.x) for v in ev)
        side_bvh = _bvh([head], keep=lambda pv: all(sx * q.x >= inner for q in pv))   # this side only
        def gaps_to(bvh):
            outline = silhouette(bvh, 90 * sx, zr)
            # side view u: r90 right vector = (0, 1, 0) -> y = cy + u; l90 right = (0, -1, 0) -> y = cy - u. front = min y
            prof = {z: ((FRAME_CENTRE[1] + lo) if sx > 0 else (FRAME_CENTRE[1] - hi)) if lo is not None else None
                    for z, (lo, hi) in zip(zr, outline)}
            return [v.y - prof[round(v.z, 3)] for v in vis if prof.get(round(v.z, 3)) is not None]
        gaps = gaps_to(hb)
        side_gaps = gaps_to(side_bvh)
        eye90[name] = {'visible_fraction': round(len(vis) / len(ev), 3),
                       'min_gap_to_orbit_cheek_outline_mm': mm(min(side_gaps)) if side_gaps else None,
                       'beyond_orbit_cheek_outline': bool(side_gaps and min(side_gaps) < 0),
                       'min_gap_to_outline_mm': mm(min(gaps)) if gaps else None,
                       'beyond_outline': bool(gaps and min(gaps) < 0)}
    # symmetry
    kd = KDTree(len(verts))
    for i, v in enumerate(verts):
        kd.insert(v, i)
    kd.balance()
    dev = [kd.find(Vector((-v.x, v.y, v.z)))[2] for v in verts]
    # neck connection
    neck = objs.get('Neck')
    neck_info = None
    if neck is not None:
        nmn, nmx = _bbox(neck)
        ny = (nmn.y + nmx.y) / 2
        under = _ray(hb, (0.0, ny, nmn.z), (0, 0, 1))
        neck_info = {'neck_top_z_mm': mm(nmx.z), 'head_underside_z_mm': mm(under.z if under else None),
                     'overlap_mm': mm(nmx.z - under.z) if under else None}
    # hair: head vertices above the brows that come out through the frozen hair
    hair_obs = [o for o in objs.values() if o.type == 'MESH' and any(m and m.name.startswith('M_Hair') for m in o.data.materials)]
    hair_info = None
    if hair_obs:
        hbv = _bvh(hair_obs)
        c = Vector(L['centre'])
        uncovered = protrude = 0
        worst = 0.0
        test = [v for v in verts if v.z > brow_z + 0.02 and v.y > cy - 0.12]   # crown, sides, back: must sit inside the hair
        for v in test:
            d = v - c
            dist = d.length
            n = d.normalized()
            hit = hbv.ray_cast(c + n * 1.0, -n)              # from outside inwards: the outermost hair surface
            if hit[0] is None or hit[3] >= 1.0:              # nothing on this side of the centre
                uncovered += 1
            else:
                outer = 1.0 - hit[3]
                if dist > outer + 0.001:
                    protrude += 1
                    worst = max(worst, dist - outer)
        hair_info = {'head_vertices_tested': len(test), 'through_hair': protrude, 'no_hair_on_ray': uncovered,
                     'worst_through_mm': mm(worst)}
    tri = lambda ob: sum(len(p.vertices) - 2 for p in ob.data.polygons)
    parts = {n: {'verts': len(objs[n].data.vertices), 'tris': tri(objs[n]),
                 'size_mm': [mm(s) for s in (_bbox(objs[n])[1] - _bbox(objs[n])[0])]}
             for n in FACE_PARTS if n in objs and objs[n].type == 'MESH'}
    face_tris = sum(p['tris'] for p in parts.values())
    lower = (sub_z - menton_z) if (sub_z and menton_z) else None
    return {
        'landmarks_mm': {k: mm(L[k]) for k in ('eye_z', 'brow_z', 'mouth_z', 'top_z', 'bottom_z')} |
                        {'nose_tip_z': mm(nose_z), 'subnasale_z': mm(sub_z), 'chin_point_z': mm(pog_z), 'menton_z': mm(menton_z)},
        'size_mm': {'head_height': mm(L['top_z'] - L['bottom_z']), 'face_height_brow_to_menton': mm(brow_z - menton_z) if menton_z else None,
                    'head_depth_incl_nose': mm(max(b for b in back if b is not None) - min(f for f in front if f is not None)),
                    'skull_depth_above_brows': mm(max(b for z, b in zip(zs, back) if b is not None and z >= brow_z)
                                                  - min(f for z, f in zip(zs, front) if f is not None and z >= brow_z)),
                    'width_max': mm(max(w for w in width if w is not None)), 'width_at_cheekbone': mm(cheek_w),
                    'cheekbone_z': mm(cheek_z), 'width_at_eyes': mm(width_at(eye_z)), 'width_at_mouth': mm(width_at(mouth_z)),
                    'width_at_chin': mm(width_at(pog_z)) if pog_z else None},
        'profile_mm': {'nose_tip_forward_of_centre': mm(cy - nose_y) if nose_y is not None else None,
                       'chin_forward_of_centre': mm(cy - pog_y) if pog_y is not None else None,
                       'mouth_forward_of_centre': mm(cy - at(front, mouth_z)) if at(front, mouth_z) is not None else None,
                       'forehead_slope_deg': round(math.degrees(math.atan(fslope)), 1) if fslope is not None else None,
                       'crown_behind_centre': mm(crown.y - cy), 'occiput_z_above_eyes': mm(occ_z - eye_z) if occ_z else None,
                       'upper_skull_centroid_behind_centre': mm(sum(v.y for v in upper) / len(upper) - cy) if upper else None},
        'issues': {
            '1_lower_cheek_at_45': q45,
            '2_forehead_and_dome_lean': {'forehead_slope_deg': round(math.degrees(math.atan(fslope)), 1) if fslope is not None else None,
                                         'crown_behind_centre_mm': mm(crown.y - cy),
                                         'occiput_z_above_eyes_mm': mm(occ_z - eye_z) if occ_z else None},
            '3_eye_vs_outline_at_90': eye90,
            '4_philtrum': {'philtrum_mm': mm(sub_z - mouth_z) if sub_z else None,
                           'philtrum_over_lower_face': round((sub_z - mouth_z) / lower, 3) if lower else None},
        },
        'symmetry_mm': {'max': mm(max(dev)), 'mean': mm(sum(dev) / len(dev))},
        'neck': neck_info, 'hair': hair_info,
        'parts': parts, 'face_tris': face_tris,
        '_profile': {'z': [round(z, 4) for z in zs], 'front': [None if f is None else round(f, 4) for f in front],
                     'back': [None if b is None else round(b, 4) for b in back],
                     'z2': [round(z, 4) for z in zs2], 'width': [None if w is None else round(w, 4) for w in width],
                     'centre_y': cy, 'eye_z': eye_z, 'mouth_z': mouth_z, 'brow_z': brow_z,
                     'marks': {'nose tip': [nose_y, nose_z], 'subnasale': [sub_y, sub_z], 'chin point': [pog_y, pog_z]}},
    }


def open_blend(path):
    import bpy
    bpy.ops.wm.open_mainfile(filepath=path)
    return {o.name: o for o in bpy.data.objects}


def cmd_info(args):
    path, vdir = resolve(args.target)
    objs = open_blend(path)
    m = measure(objs)
    m['source'] = {'file': rel(path), 'sha256': sha256(path)}
    out = args.json or (os.path.join(vdir, 'metrics.json') if vdir else None)
    if out:
        write_json(out, m)
        plot = os.path.join(os.path.dirname(out), 'profile.png')
        profile_plot([(os.path.basename(vdir or path), m)], guard_write(plot))
        print('[face] wrote', rel(out), 'and', rel(plot))
    show = {k: v for k, v in m.items() if not k.startswith('_')}
    print(json.dumps(show, indent=1, ensure_ascii=False))
    return m


# ============================================================================ images

def profile_plot(series, out, size=900):
    """side profile (x = 0) and front width per height; several series overlay in different colours"""
    from PIL import Image, ImageDraw
    colours = [(40, 40, 48), (220, 60, 60), (40, 120, 220), (30, 160, 90)]
    W, H = size * 2, size
    img = Image.new('RGB', (W, H), (250, 250, 247))
    dr = ImageDraw.Draw(img)
    z0, z1 = 2.0, 2.66
    sc = H / (z1 - z0) * 0.92
    def py(z):
        return int(H - 0.04 * H - (z - z0) * sc)
    # left panel: side profile; +Y to the right, front (-Y) to the left
    def px_side(y):
        return int(size * 0.5 + (y - FRAME_CENTRE[1]) * sc)
    def px_width(w):
        return int(size + size * 0.5 + w / 2 * sc)
    dr.text((12, 10), 'side profile at x = 0 (front to the left)', fill=(0, 0, 0))
    dr.text((size + 12, 10), 'front outline (silhouette seen from the front)', fill=(0, 0, 0))
    dr.line([(size, 0), (size, H)], fill=(180, 180, 180))
    for k, (label, m) in enumerate(series):
        p = m['_profile']
        col = colours[k % len(colours)]
        for key in ('front', 'back'):
            pts = [(px_side(y), py(z)) for z, y in zip(p['z'], p[key]) if y is not None]
            if len(pts) > 1:
                dr.line(pts, fill=col, width=2)
        pts_r = [(px_width(w), py(z)) for z, w in zip(p['z2'], p['width']) if w is not None]
        for pts in (pts_r, [(2 * (size + size // 2) - x, y) for x, y in pts_r]):
            if len(pts) > 1:
                dr.line(pts, fill=col, width=2)
        for mname, (my, mz) in p.get('marks', {}).items():
            if my is None:
                continue
            x, y = px_side(my), py(mz)
            dr.ellipse([x - 4, y - 4, x + 4, y + 4], outline=col, width=2)
            dr.text((x - 80, y - 6), mname, fill=col)
        for name in ('eye_z', 'mouth_z', 'brow_z'):
            y = py(p[name])
            dr.line([(0, y), (W, y)], fill=tuple(int(c * 0.4 + 255 * 0.6) for c in col))
            dr.text((W - 90, y - 12), name, fill=col)
        dr.text((12, 30 + 16 * k), label, fill=col)
    img.save(out)
    return out


def setup_render(samples, res, shade, hair, glb=False):
    import bpy
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.film_transparent = False
    world = sc.world or bpy.data.worlds.new('World')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.20, 0.21, 0.24, 1)
    bg.inputs['Strength'].default_value = 0.5
    if bpy.data.objects.get('CAM_front') is None:
        build_check_rig()
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        is_hair = any(m and m.name.startswith('M_Hair') for m in ob.data.materials)
        ob.hide_render = (is_hair and not hair) or '_LOD' in ob.name or ob.name.startswith('weapon_')
    if shade == 'clay':
        clay = bpy.data.materials.get('FACE_CHECK_clay') or bpy.data.materials.new('FACE_CHECK_clay')
        clay.use_nodes = True
        bsdf = clay.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = (0.62, 0.6, 0.58, 1)
        bsdf.inputs['Roughness'].default_value = 0.55
        for ob in bpy.data.objects:
            if ob.type == 'MESH' and ob.name in ('Head', 'EarL', 'EarR', 'Neck'):
                ob.data.materials.clear()
                ob.data.materials.append(clay)
    return sc


def render_views(path, out_dir, views, samples, res, shade, hair):
    import bpy
    glb = path.endswith('.glb')
    if glb:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=path)
        shade = 'material'
    else:
        open_blend(path)
    os.makedirs(guard_write(out_dir), exist_ok=True)
    sc = setup_render(samples, res, shade, hair or glb, glb)
    files = {}
    for name in views:
        cam = bpy.data.objects.get('CAM_' + name)
        sc.camera = cam
        f = os.path.join(out_dir, name + '.png')
        sc.render.filepath = guard_write(f)
        bpy.ops.render.render(write_still=True)
        files[name] = f
        print('[face] render', rel(f), flush=True)
    sheet(files, os.path.join(out_dir, 'sheet.jpg'), title=f'{rel(path)}  {"hair" if hair or glb else "no hair"}  {shade}')
    return files


def sheet(files, out, title='', cols=4, cell=420):
    from PIL import Image, ImageDraw
    names = list(files)
    rows = (len(names) + cols - 1) // cols
    img = Image.new('RGB', (cols * cell, rows * (cell + 22) + 26), (24, 24, 28))
    dr = ImageDraw.Draw(img)
    dr.text((8, 6), title, fill=(230, 230, 230))
    for i, n in enumerate(names):
        im = Image.open(files[n]).convert('RGB').resize((cell, cell))
        x, y = (i % cols) * cell, 26 + (i // cols) * (cell + 22)
        img.paste(im, (x, y + 22))
        dr.text((x + 6, y + 4), n, fill=(230, 230, 230))
    img.save(guard_write(out), quality=90)
    return out


def cmd_render(args):
    path, vdir = resolve(args.target)
    hair = args.hair
    sub = ('hair' if hair or path.endswith('.glb') else 'nohair') + ('' if args.shade == 'clay' else '-material')
    out = args.out or (os.path.join(vdir, 'renders', sub) if vdir else None)
    if out is None:
        sys.exit('[face] --out is required for a target outside the work area')
    render_views(path, out, args.views.split(','), args.samples, args.res, args.shade, hair)


def cmd_compare(args):
    from PIL import Image, ImageChops, ImageDraw
    pa, va = resolve(args.a)
    pb, vb = resolve(args.b)
    la = os.path.basename(va or pa)
    lb = os.path.basename(vb or pb)
    if not (args.out or vb or va):
        sys.exit('[face] --out is required when neither target is a work version')
    out = args.out or os.path.join(vb or va, f'compare-{la.split("-")[0]}-vs-{lb.split("-")[0]}')
    out = guard_write(out)
    views = args.views.split(',')
    sub = 'hair' if args.hair else 'nohair'
    ra = render_views(pa, os.path.join(out, 'a-' + sub), views, args.samples, args.res, args.shade, args.hair)
    rb = render_views(pb, os.path.join(out, 'b-' + sub), views, args.samples, args.res, args.shade, args.hair)
    cell = 360
    img = Image.new('RGB', (cell * 3, len(views) * (cell + 20) + 30), (24, 24, 28))
    dr = ImageDraw.Draw(img)
    dr.text((8, 8), f'A = {la}   |   B = {lb}   |   difference (bright = changed)', fill=(230, 230, 230))
    for i, v in enumerate(views):
        a = Image.open(ra[v]).convert('RGB').resize((cell, cell))
        b = Image.open(rb[v]).convert('RGB').resize((cell, cell))
        diff = ImageChops.difference(a, b).point(lambda x: min(255, x * 4))
        y = 30 + i * (cell + 20)
        for j, im in enumerate((a, b, diff)):
            img.paste(im, (j * cell, y + 20))
        dr.text((6, y + 3), v, fill=(230, 230, 230))
    img.save(os.path.join(out, f'compare-{sub}.jpg'), quality=90)
    ma, mb = measure(open_blend(pa)), measure(open_blend(pb))
    profile_plot([('A ' + la, ma), ('B ' + lb, mb)], os.path.join(out, 'profile-compare.png'))
    lines = [f'# Face compare: A = {la}, B = {lb}', '', '| measurement | A | B | B - A |', '|---|---|---|---|']
    def flat(d, prefix=''):
        for k, v in d.items():
            if k.startswith('_') or k == 'parts':
                continue
            if isinstance(v, dict):
                yield from flat(v, prefix + k + '.')
            else:
                yield prefix + k, v
    fa, fb = dict(flat(ma)), dict(flat(mb))
    for k in list(fa) + [k for k in fb if k not in fa]:
        a, b = fa.get(k), fb.get(k)
        dlt = round(b - a, 3) if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) else ''
        lines.append(f'| {k} | {a} | {b} | {dlt} |')
    with open(os.path.join(out, 'compare.md'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print('[face] compare written to', rel(out))


# ============================================================================ contract, package, export

def contract_problems(objs):
    """the same rules as warrior_main.check_artist_head, plus the budgets the game holds today"""
    problems, warnings = [], []
    for name in FACE_PARTS:
        ob = objs.get(name)
        if ob is None:
            if name in REQUIRED:
                problems.append(f'missing object {name}')
            continue
        if ob.type != 'MESH':
            problems.append(f'{name} is not a mesh')
            continue
        mw = ob.matrix_world
        if any(abs(mw[i][j] - (1.0 if i == j else 0.0)) > 1e-4 for i in range(4) for j in range(4)):
            problems.append(f'{name}: transforms not applied')
        if name.startswith('Eye') and 'eyeuv' not in ob.data.uv_layers:
            problems.append(f'{name}: no "eyeuv" UV layer')
        if ob.modifiers:
            problems.append(f'{name}: unapplied modifiers {[m.type for m in ob.modifiers]}')
        if ob.data.shape_keys:
            warnings.append(f'{name}: has shape keys (the game does not use them; the build ignores them)')
        if [g.name for g in ob.vertex_groups if g.name.startswith('region_')]:
            warnings.append(f'{name}: region_* vertex groups (selection aid; `package` removes them)')
    tris = sum(sum(len(p.vertices) - 2 for p in objs[n].data.polygons) for n in FACE_PARTS if n in objs and objs[n].type == 'MESH')
    lod0 = LOD0_NOW - FACE_TRIS_NOW + tris
    if lod0 > LOD0_MAX:
        problems.append(f'LOD0 would be {lod0} triangles (> {LOD0_MAX}); face parts {tris}, room today {LOD0_MAX - LOD0_NOW + FACE_TRIS_NOW}')
    elif tris > FACE_TRIS_NOW:
        warnings.append(f'face parts {tris} triangles > today {FACE_TRIS_NOW}: LOD0 {lod0}/{LOD0_MAX}')
    return problems, warnings, tris


def cmd_check(args):
    path, _ = resolve(args.target)
    objs = open_blend(path)
    problems, warnings, tris = contract_problems(objs)
    try:                                     # keep in step with the build's own rule set
        sys.path.insert(0, BLENDER_TOOLS)
        sys.path.insert(0, os.path.join(BLENDER_TOOLS, 'characters'))
        import warrior_main
        assert tuple(warrior_main.FACE_PARTS) == FACE_PARTS, 'FACE_PARTS differs from warrior_main.FACE_PARTS'
        build_rules = warrior_main.check_artist_head({n: objs[n] for n in FACE_PARTS if n in objs})
    except Exception as e:
        build_rules = [f'could not run warrior_main.check_artist_head: {e}']
    print(json.dumps({'file': rel(path), 'face_tris': tris, 'problems': problems, 'build_check': build_rules,
                      'warnings': warnings, 'glb_bytes_room_today': GLB_BYTES_MAX - GLB_BYTES_NOW}, indent=1))
    sys.exit(1 if problems or build_rules else 0)


def cmd_package(args):
    import bpy
    path, vdir = resolve(args.target)
    if not vdir:
        sys.exit('[face] package works on a version')
    objs = open_blend(path)
    for ob in list(bpy.data.objects):
        if ob.name not in FACE_PARTS:
            bpy.data.objects.remove(ob)
    for name in FACE_PARTS:
        ob = bpy.data.objects.get(name)
        if ob is None:
            continue
        for g in list(ob.vertex_groups):
            if g.name.startswith('region_'):
                ob.vertex_groups.remove(g)
    for c in list(bpy.data.collections):
        if c.name != 'HEAD_EDIT':
            bpy.data.collections.remove(c)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    out = guard_write(os.path.join(vdir, 'deliver', 'warrior_main_head.blend'))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    objs = open_blend(out)
    problems, warnings, tris = contract_problems(objs)
    print('[face] packaged', rel(out), '(NOT the integration path; copying it to', rel(INTEGRATION_PATH), 'is a separate, reviewed step)')
    print(json.dumps({'face_tris': tris, 'problems': problems, 'warnings': warnings}, indent=1))
    sys.exit(1 if problems else 0)


def cmd_export(args):
    import bpy
    path, _ = resolve(args.target)
    out = guard_write(args.out)
    if os.path.abspath(out).startswith(os.path.join(ROOT, 'public')):
        sys.exit('[face] refused: public/ is the game')
    open_blend(path)
    bpy.ops.object.select_all(action='DESELECT')
    for n in FACE_PARTS:
        ob = bpy.data.objects.get(n)
        if ob is not None:
            ob.hide_set(False)
            ob.select_set(True)
    if out.endswith('.fbx'):
        bpy.ops.export_scene.fbx(filepath=out, use_selection=True, apply_unit_scale=True)
    else:
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True)
    print('[face] exported', out, os.path.getsize(out), 'bytes')


# ============================================================================ cli

def main(argv):
    ap = argparse.ArgumentParser(prog='face_work.py', description=__doc__.split('\n')[0])
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('register-original'); p.add_argument('--force', action='store_true'); p.add_argument('--reason')
    p.set_defaults(fn=cmd_register_original)
    sp.add_parser('verify').set_defaults(fn=cmd_verify)
    sp.add_parser('list').set_defaults(fn=cmd_list)
    p = sp.add_parser('new'); p.add_argument('name'); p.add_argument('--from', dest='source'); p.add_argument('--note'); p.set_defaults(fn=cmd_new)
    p = sp.add_parser('info'); p.add_argument('target'); p.add_argument('--json'); p.set_defaults(fn=cmd_info)
    def render_opts(p):
        p.add_argument('--hair', action='store_true')
        p.add_argument('--shade', choices=('clay', 'material'), default='clay')
        p.add_argument('--views', default=','.join(DEFAULT_VIEWS))
        p.add_argument('--samples', type=int, default=16)
        p.add_argument('--res', type=int, default=640)
        p.add_argument('--out')
    p = sp.add_parser('render'); p.add_argument('target'); render_opts(p); p.set_defaults(fn=cmd_render)
    p = sp.add_parser('compare'); p.add_argument('a'); p.add_argument('b'); render_opts(p)
    p.set_defaults(fn=cmd_compare, views='front,r45,r90,l45,l90')
    p = sp.add_parser('check'); p.add_argument('target'); p.set_defaults(fn=cmd_check)
    p = sp.add_parser('package'); p.add_argument('target'); p.set_defaults(fn=cmd_package)
    p = sp.add_parser('export'); p.add_argument('target'); p.add_argument('--out', required=True); p.set_defaults(fn=cmd_export)
    args = ap.parse_args(argv)
    args.fn(args)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
