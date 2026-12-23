"""CHARACTER-REBUILD-004-E (head / hair re-evaluation): where the head and the hair of a model sit against GPT setting
sheet 3, at the same scale, in front / side / back, with the head bands measured separately.

The full-body overlay (reference_scene.py) has no bands above the shoulder, so the head position was read by eye.
Here the head gets its own bands (sheet frame of sheet-body.json, DEC-059: chin 2.212, hair-mass top 2.64):

  crown 2.55-2.60   brow 2.45-2.49   eye 2.38-2.42   nose 2.31-2.34   mouth 2.25-2.28   chin 2.20-2.225

and per band the sheet's and the model's left / right extents are compared (side view: left = the front of the face /
bangs, right = the back of the head / hair).

Subjects (each --subject KIND:ARG:TAG, several allowed):
  glb:PATH:TAG     a built model (LOD1/2 and the weapon hidden), anchored like the full-body overlay: by the boot
                   shafts (side) / boots centre (front, back). So the head is measured *relative to the body*.
  wm4::TAG         white_mesh_4 as delivered (fitted: sole 0, top 2.64), boots anchor. Its head is wm4's own.
  wm4head::TAG     white_mesh_4's head region (above its collar 2.24) scaled about its chin so chin -> top spans the
                   sheet head (2.212 -> 2.64), the body as delivered: the skull shape at the sheet's head size
  wm4skull::TAG    the same scaled wm4 head on its own (the body and wm4's hood below its chin removed), anchored on
                   the sheet by the nose band like wm5: the head's shape, independent of where wm4 puts it
  wm5::TAG         white_mesh_5 (bust) scaled chin -> hair-mass top onto 2.212 -> 2.64; a bust has no boots, so it is
                   anchored on the sheet by the nose band (side: the face front; front / back: the nose band centre)

The bands compare silhouette extents only: lock relief inside the outline (e.g. locks merged into a smooth helmet)
does not show in the numbers, so every view is also judged by eye on the images (E2 Round 1). The side nose band is
also the target the build places the head by (warrior_wm4.SHEET_NOSE_FRONT), so there it checks the placement, not
an independent quantity.

Writes <img>/head-<tag>-<view>.jpg (sheet head | model head | outline over the sheet, 4x) and <img>/head-survey.json.
With --turn NAME.jpg [--full]: a grid of head close-ups (or full figures) at 0/45/90/135/180/270 deg, a row per subject.

  PY tools/blender/rebuild/head_survey.py --img DIR --subject glb:art/.../x.glb:proto [--subject wm4::wm4] </dev/null
"""
import json
import os
import sys

import bpy
import bmesh  # noqa: E402
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G     # noqa: E402
import reference_scene as RS    # noqa: E402

SHEET_CHIN, SHEET_TOP = 2.2124, 2.64
HEAD_BANDS = {'top': (2.60, 2.635), 'crown': (2.55, 2.60), 'brow': (2.45, 2.49), 'eye': (2.38, 2.42), 'nose': (2.31, 2.34),
              'mouth': (2.25, 2.28), 'chin': (2.20, 2.225)}
VIEWS = ('front', 'side', 'back')
WM4_COLLAR = 2.24
WM5_SRC = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_5.glb')
WM5_CHIN, WM5_TOP = 0.30, 2.22          # wm5 landmarks after G.fit (white_mesh_5-parts.json)
ZOOM = 4.0


def log(*a):
    print('[head_survey]', *a, flush=True)


def _apply(meshes):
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
    return ob


def clear():
    for o in list(bpy.data.objects):
        if o.type != 'CAMERA' and o.type != 'LIGHT':
            bpy.data.objects.remove(o, do_unlink=True)


def load_subject(kind, arg):
    clear()
    clay = G.clay('survey_clay', (0.62, 0.6, 0.58, 1))
    if kind == 'glb':
        root, meshes = G.import_glb(os.path.abspath(arg), 'subj')
        for o in meshes:
            if o.name.endswith(('_LOD1', '_LOD2')) or o.name.startswith('weapon'):
                o.hide_render = True
                o.hide_set(True)
        return 'boots'
    path = WM5_SRC if kind == 'wm5' else os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'external',
                                                       'originals', 'white_mesh_4.glb')
    root, meshes = G.import_glb(path, kind)
    G.fit(root, meshes)
    ob = _apply(meshes)
    ob.data.materials.clear()
    ob.data.materials.append(clay)
    me = ob.data
    if kind in ('wm4head', 'wm4skull'):
        hv = [v for v in me.vertices if v.co.z > WM4_COLLAR]
        top = max(v.co.z for v in hv)
        chin = _chin_z(ob)
        k = (SHEET_TOP - SHEET_CHIN) / (top - chin)
        ring = [v.co for v in me.vertices if abs(v.co.z - WM4_COLLAR) < 0.01]
        cx = sum(p.x for p in ring) / len(ring)
        cy = sum(p.y for p in ring) / len(ring)
        for v in hv:
            v.co.x = cx + (v.co.x - cx) * k
            v.co.y = cy + (v.co.y - cy) * k
            v.co.z = SHEET_CHIN + (v.co.z - chin) * k
        bm = bmesh.new()
        bm.from_mesh(me)
        # the scaled head now overlaps the collar: drop the old neck stub between the collar and the new chin
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if WM4_COLLAR < v.co.z < SHEET_CHIN - 0.02 and
                                   abs(v.co.x - cx) < 0.12], context='VERTS')
        bm.to_mesh(me)
        bm.free()
        log(f'wm4head: chin {chin:.3f} top {top:.3f} -> x{k:.3f} about the collar centre')
        if kind == 'wm4skull':
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < SHEET_CHIN - 0.005], context='VERTS')
            bm.to_mesh(me)
            bm.free()
            me.update()
            return ('band', 'nose')
    if kind == 'wm5':
        k = (SHEET_TOP - SHEET_CHIN) / (WM5_TOP - WM5_CHIN)
        for v in me.vertices:
            v.co.x, v.co.y, v.co.z = v.co.x * k, v.co.y * k, SHEET_CHIN + (v.co.z - WM5_CHIN) * k
        return ('band', 'nose')
    me.update()
    return 'boots'


def _chin_z(ob):
    """wm4's chin: the lowest point of the face front between the collar and the nose (the face's front surface
    in the centre column turns back under the chin)"""
    pts = [v.co for v in ob.data.vertices if abs(v.co.x) < 0.03 and v.co.z > WM4_COLLAR]
    zs = sorted(pts, key=lambda p: p.z)
    # the front-most centre-column points per 1 cm; the chin is where the front jumps forward going up
    rows = {}
    for p in zs:
        r = int(p.z * 100)
        rows[r] = min(rows.get(r, 9.0), p.y)
    keys = sorted(rows)
    best = max(range(1, min(len(keys), 15)), key=lambda i: rows[keys[i - 1]] - rows[keys[i]])
    return keys[best] / 100.0


def row_ext(rows_fn, z):
    e = rows_fn(z)
    return e


def head_overlay(sname, im, cfg, m, view, render_png, anchor, out_jpg, label):
    from PIL import Image, ImageDraw
    rend = Image.open(render_png).convert('RGBA')
    a = rend.split()[3]
    ap = a.load()
    rw, rh = rend.size
    rppm = m['px_per_m'] * ZOOM             # render px per m

    def r_row(z):
        y = int(round(rh - z * rppm))
        if not 0 <= y < rh:
            return None
        xs = [x for x in range(rw) if ap[x, y] > 128]
        return (min(xs), max(xs)) if xs else None

    def s_row(z):
        y = int(round(m['sole'] - z * m['px_per_m']))
        xs = (m['head_rows'] if z > SHEET_CHIN - 0.05 else m['rows']).get(y)
        return (min(xs), max(xs)) if xs else None
    side = cfg['views'][view]['yaw'] == 90

    def boots(row_fn):
        zs = range(20, 31) if side else range(1, 7)
        ext = [e for e in (row_fn(z / 100.0) for z in zs) if e]
        if not ext:
            return None
        return (sum(e[0] for e in ext) + sum(e[1] for e in ext)) / (2 * len(ext)) if side else \
            (min(e[0] for e in ext) + max(e[1] for e in ext)) / 2

    def band_anchor(row_fn, band):
        z0, z1 = HEAD_BANDS[band]
        ext = [e for e in (row_fn(z0 + (z1 - z0) * k / 4) for k in range(5)) if e]
        if not ext:
            return None
        if side:
            return sum(e[0] for e in ext) / len(ext)
        return sum(e[0] + e[1] for e in ext) / (2 * len(ext))
    if anchor == 'boots':
        cs, cr = boots(s_row), boots(r_row)
        anchor_txt = 'boot shafts' if side else 'boots centre'
    else:
        cs, cr = band_anchor(s_row, anchor[1]), band_anchor(r_row, anchor[1])
        anchor_txt = f'{anchor[1]} band ' + ('front' if side else 'centre')
    if cs is None or cr is None:
        return None
    bands = {}
    for band, (z0, z1) in HEAD_BANDS.items():
        sl, sr, ml, mr = [], [], [], []
        for k in range(5):
            z = z0 + (z1 - z0) * (k + 0.5) / 5
            e, f = s_row(z), r_row(z)
            if e:
                sl.append((e[0] - cs) / m['px_per_m']); sr.append((e[1] - cs) / m['px_per_m'])
            if f:
                ml.append((f[0] - cr) / rppm); mr.append((f[1] - cr) / rppm)
        if sl and ml:
            mean = lambda v: round(sum(v) / len(v), 3)
            bands[band] = {'sheet': (mean(sl), mean(sr)), 'model': (mean(ml), mean(mr)),
                           'diff_left': round(mean(ml) - mean(sl), 3), 'diff_right': round(mean(mr) - mean(sr), 3)}
    # the head crop: hair top - 12 px .. chin + 0.22 m, the sheet scaled ZOOM x
    x0, x1 = cfg['views'][view]['gaps']
    top_px = max(cfg['rows'][0], m['top'] - 12)
    bot_px = int(m['sole'] - (SHEET_CHIN - 0.22) * m['px_per_m'])
    crop = im.crop((x0, int(top_px), x1, bot_px)).convert('RGB')
    crop = crop.resize((int(crop.width * ZOOM), int(crop.height * ZOOM)))
    # the model head over the same rows, moved by the anchor
    ry0 = int(rh - (m['sole'] - top_px) / m['px_per_m'] * rppm)
    ry1 = int(rh - (m['sole'] - bot_px) / m['px_per_m'] * rppm)
    sx = (cs - x0) * ZOOM                    # anchor column on the zoomed crop
    rcrop = Image.new('RGBA', crop.size, (0, 0, 0, 0))
    rcrop.paste(rend.crop((int(cr - sx), ry0, int(cr - sx) + crop.width, ry1)), (0, 0))
    gap = 40
    can = Image.new('RGB', (crop.width * 3 + gap * 2 + 150, crop.height + 70), (34, 34, 38))
    can.paste(crop, (0, 0))
    can.paste(rcrop, (crop.width + gap, 0), rcrop)
    ox = 2 * (crop.width + gap)
    can.paste(crop, (ox, 0))
    d = ImageDraw.Draw(can)
    rap = rcrop.split()[3].load()
    for y in range(1, crop.height - 1):
        for x in range(1, crop.width - 1):
            if rap[x, y] > 128 and min(rap[x - 1, y], rap[x + 1, y], rap[x, y - 1], rap[x, y + 1]) <= 128:
                d.point((ox + x, y), fill=(0, 255, 255))
    for band, (z0, z1) in HEAD_BANDS.items():
        y = ((m['sole'] - (z0 + z1) / 2 * m['px_per_m']) - top_px) * ZOOM
        for X in (0, crop.width + gap, ox):
            d.line((X, y, X + crop.width, y), fill=(90, 160, 230), width=1)
        b = bands.get(band)
        txt = f"{band} {b['diff_left']:+.3f} / {b['diff_right']:+.3f}" if b else band
        d.text((ox + crop.width + 6, y - 6), txt, fill=(255, 230, 120))
    d.text((6, crop.height + 8), f'sheet3 {view}', fill=(240, 240, 240))
    d.text((crop.width + gap + 6, crop.height + 8), label, fill=(240, 240, 240))
    d.text((ox + 6, crop.height + 8), f'cyan = {label} outline, anchored on the {anchor_txt}', fill=(240, 240, 240))
    d.text((6, crop.height + 30), 'numbers: model minus sheet edge (m), left / right; '
                                  + ('side view: left = the front (face, bangs), right = the back' if side else
                                     '+ = model further screen-right'), fill=(200, 200, 200))
    can.save(out_jpg, quality=88)
    return {'anchor': anchor_txt, 'bands': bands}


TURN_YAWS = (0, 45, 90, 135, 180, 270)


def pose_head(yaw, pitch):
    """turn the head bone of the loaded GLB by yaw (about the vertical) and pitch (nod, + = down) in degrees,
    about the bone's own head (the pivot the game turns it about)"""
    import math
    from mathutils import Matrix
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm is None:
        return
    pb = arm.pose.bones.get('head')
    if pb is None:
        return
    pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    hw = arm.matrix_world @ pb.head
    R = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X')
    Mw = Matrix.Translation(hw) @ R @ Matrix.Translation(-hw)
    pb.matrix = arm.matrix_world.inverted() @ Mw @ arm.matrix_world @ pb.matrix
    bpy.context.view_layer.update()


def turnaround(subs, img, name, centre=2.42, size=0.78, full=False, poses=None):
    """head close-ups (or the full figure) of each built subject at TURN_YAWS, one row per subject; with poses
    ([(tag, yaw, pitch)]) one row per head pose of the first subject instead"""
    from PIL import Image, ImageDraw
    sc, cam = RS.setup_render((420, 420))
    sc.render.resolution_x = sc.render.resolution_y = 420
    if full:
        sc.render.resolution_x, sc.render.resolution_y = 300, 720
    tmp = os.path.join(RS.WORK, 'tmp_head_turn.png')
    rows = []
    jobs = [(k, a, t, None) for k, a, t in subs] if not poses else \
        [(subs[0][0], subs[0][1], f'{t} ({y:+g}, {p:+g})', (y, p)) for t, y, p in poses]
    for kind, arg, tag, pose in jobs:
        load_subject(kind, arg)
        if pose:
            pose_head(*pose)
        tiles = []
        for yaw in TURN_YAWS:
            if full:
                G.aim(cam, yaw, (0.0, 0.0, 1.36), 8.0, 2.9)
            else:
                G.aim(cam, yaw, (0.0, -0.05, centre), 8.0, size)
            sc.render.filepath = tmp
            bpy.ops.render.render(write_still=True)
            tiles.append(Image.open(tmp).convert('RGBA').copy())
        rows.append((tag, tiles))
    W, H = sc.render.resolution_x, sc.render.resolution_y
    can = Image.new('RGB', (W * len(TURN_YAWS) + 120, (H + 6) * len(rows) + 24), (34, 34, 38))
    d = ImageDraw.Draw(can)
    for c, yaw in enumerate(TURN_YAWS):
        d.text((120 + c * W + 6, 4), f'{yaw} deg', fill=(240, 240, 240))
    for r, (tag, tiles) in enumerate(rows):
        y = 24 + r * (H + 6)
        d.text((6, y + H // 2), tag, fill=(240, 240, 240))
        for c, t in enumerate(tiles):
            can.paste(t, (120 + c * W, y), t)
    can.save(os.path.join(img, name), quality=88)
    os.remove(tmp)


def main(argv):
    img = argv[argv.index('--img') + 1]
    os.makedirs(G.guard(img), exist_ok=True)
    subs = [argv[i + 1].split(':', 2) for i, a in enumerate(argv) if a == '--subject']
    G.reset()
    if '--turn' in argv:          # --turn NAME.jpg [--full]: the turnaround grid instead of the sheet overlays
        poses = None
        if '--poses' in argv:     # --poses "look-left:40:0;nod:0:25": rows of head-bone poses of the first subject
            poses = [(a, float(b), float(c)) for a, b, c in
                     (x.split(':') for x in argv[argv.index('--poses') + 1].split(';'))]
        return turnaround(subs, img, argv[argv.index('--turn') + 1], full='--full' in argv, poses=poses)
    RS.use_sheet_frame()
    cfg = RS.SHEETS['sheet3']
    RS.SHEETS = {'sheet3': cfg}
    # the sheet's '5.0' head-height label (x 66-81, rows 99-110) sits on the front view's left background column (66),
    # which the mask takes as the row's background colour: the head rows read the background as figure there. The
    # front view samples its left background at column 90 instead (clear of the label and of the hair, x >= 120).
    views = dict(cfg['views'], front=dict(cfg['views']['front'], gaps=(90, cfg['views']['front']['gaps'][1]),
                                          x=(90, cfg['views']['front']['x'][1])))
    ms, im = RS.sheet_masks(cfg)                    # the anchor rows (boots) and the crop: the sheet as configured
    mh, _ = RS.sheet_masks(dict(cfg, views=views))  # the head rows
    for view in ms:
        ms[view]['head_rows'] = mh[view]['rows']
    sc, cam = RS.setup_render((400, 800))
    tmp = os.path.join(RS.WORK, 'tmp_head_survey.png')
    out = {'bands_m': HEAD_BANDS, 'frame': 'sheet body (sheet-body.json frame B): sole 0, chin 2.212, top 2.64',
           'subjects': {}}
    path_json = os.path.join(img, 'head-survey.json')
    if os.path.exists(path_json):
        out['subjects'] = json.load(open(path_json)).get('subjects', {})
    for kind, arg, tag in subs:
        anchor = load_subject(kind, arg)
        res = {}
        for view in VIEWS:
            m, v = ms[view], cfg['views'][view]
            RS.render_view(sc, cam, v['yaw'], m['px_per_m'] * ZOOM, tmp, height=G.GAME_HEIGHT * 1.12,
                           width=(v['gaps'][1] - v['gaps'][0]) / m['px_per_m'] * (2.0 if kind == 'wm5' else 1.0))
            res[view] = head_overlay('sheet3', im, cfg, m, view, tmp, anchor,
                                     os.path.join(img, f'head-{tag}-{view}.jpg'), tag)
            log(tag, view, json.dumps(res[view]['bands'] if res[view] else None))
        out['subjects'][tag] = {'kind': kind, 'source': arg or kind, 'views': res}
    os.remove(tmp)
    with open(path_json, 'w') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
