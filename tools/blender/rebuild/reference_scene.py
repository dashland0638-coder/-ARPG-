"""CHARACTER-REBUILD-003 stage 1: the reference scene for the swordsman costume rebuild.

Builds a work .blend (never exported) with
  - the full-body turnarounds of swordsman-sheet-3 (front / 30 deg / side / back), sheet-1 (front / 30 deg / side /
    back) and sheet-2 (front / side / back) as image planes. Sheet 4 has head views only (no body turnaround).
    Each view is scaled and placed so the sheet's soles sit on the ground and the sheet's chin sits on the game chin
    (2.035): the costume lives between the chin and the soles, so this is the alignment the costume is judged on. The
    sheets' printed height scales are not evenly spaced and are not used. The sheet head is drawn smaller than the
    5-head game head (about 5.6-6.6 heads with the hair, depending on the sheet); the game keeps its 5-head head (Human Decision), so the head
    is NOT matched to the sheet.
  - the shipping model (v4) for comparison, and white_mesh_4 remapped piecewise in height (ground / crotch / neck) onto
    the game body as a display-only shape reference (hidden from export, never shipped). Its x/y take the height
    scale of each segment (legs / body), so the pants and the coat keep their own aspect.
and writes the stage-1 gate images and numbers:
  - <img>/stage1-g1-<sheet>-vs-v4-<view>.jpg : the sheet view and the v4 render at the same scale, ground and
                                                joint-height guides
  - <img>/stage1-g1-wm4-remap-<view>.jpg     : the remapped wm4 next to the sheet-3 front / side
  - <img>/stage1-g2-reference.json           : widths per height band of each sheet's silhouette, v4 and wm4

  PY tools/blender/rebuild/reference_scene.py [--img DIR] [--blend PATH] </dev/null
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G   # noqa: E402

ROOT = G.ROOT
CONCEPT = os.path.join(ROOT, 'art', 'characters', '_concept')
WM4 = os.path.join(ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_4.glb')
WORK = os.path.join(ROOT, 'art', 'characters', 'warrior', 'rebuild')
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-003')
CHIN_Z = 2.035                     # game chin (build_trial.GAME_HEAD)
# joint heights of SF_Humanoid_L1 (three y == Blender z), drawn as guides
JOINTS = {'ankle': 0.08, 'knee': 0.582, 'hip': 1.157, 'waist': 1.327, 'elbow': 1.508, 'shoulder': 1.926,
          'chin': CHIN_Z, 'head top': G.GAME_HEIGHT}
# full-body turnarounds of the swordsman sheets (sheet 4 has head views only, no body turnaround). Full-resolution px:
# x = columns of the figure, gaps = background columns either side (the row background is interpolated between them),
# yaw = camera that matches the drawing (yaw 90 = camera on +X: the face points to screen left, as drawn),
# chin = row of the chin read off a 2x zoom of the heads (None for the back view: the mean of the others),
# rows = scan range, exclude = boxes (x0, y0, x1, y1) of sheet text that touches a figure's columns.
SHEETS = {
    'sheet3': {'file': 'swordsman-sheet-3.png', 'rows': (80, 480), 'exclude': [], 'views': {
        'front': {'x': (75, 250), 'gaps': (66, 252), 'yaw': 0, 'chin': 152},
        'q30':   {'x': (252, 415), 'gaps': (252, 417), 'yaw': 30, 'chin': 152},
        'side':  {'x': (417, 556), 'gaps': (417, 557), 'yaw': 90, 'chin': 150},
        'back':  {'x': (557, 728), 'gaps': (557, 730), 'yaw': 180, 'chin': None}}},
    'sheet1': {'file': 'swordsman-sheet-1.png', 'rows': (77, 530), 'exclude': [(0, 0, 100, 125)], 'views': {
        'front': {'x': (62, 250), 'gaps': (58, 252), 'yaw': 0, 'chin': 146},
        'q30':   {'x': (252, 437), 'gaps': (252, 439), 'yaw': 30, 'chin': 146},
        'side':  {'x': (439, 581), 'gaps': (439, 583), 'yaw': 90, 'chin': 149},
        'back':  {'x': (583, 770), 'gaps': (583, 772), 'yaw': 180, 'chin': None}}},
    'sheet2': {'file': 'swordsman-sheet-2.png', 'rows': (69, 590), 'exclude': [(0, 0, 510, 110), (0, 470, 508, 600)],
               'views': {
        'front': {'x': (482, 700), 'gaps': (480, 702), 'yaw': 0, 'chin': 148},
        'side':  {'x': (702, 845), 'gaps': (702, 847), 'yaw': 90, 'chin': 152},
        'back':  {'x': (847, 1062), 'gaps': (847, 1064), 'yaw': 180, 'chin': None}}},
}
BANDS = {'shoulder': (1.85, 1.95), 'chest': (1.6, 1.7), 'waist': (1.3, 1.4), 'hip': (1.1, 1.2), 'hem': (0.9, 1.0),
         'thigh': (0.8, 0.9), 'knee': (0.55, 0.62), 'calf': (0.3, 0.4), 'ankle': (0.1, 0.18)}


def sheet_masks(cfg):
    """per view: figure mask (column runs per row) by colour distance from the row's background, sole row, top row"""
    from PIL import Image
    im = Image.open(os.path.join(CONCEPT, cfg['file'])).convert('RGB')
    px = im.load()
    y_lo, y_hi = cfg['rows']
    out = {}

    def excluded(x, y):
        return any(a <= x < c and b <= y < d for a, b, c, d in cfg['exclude'])
    for name, v in cfg['views'].items():
        (x0, x1), (g0, g1) = v['x'], v['gaps']
        rows = {}
        for y in range(y_lo, y_hi):
            a, b = px[g0, y], px[g1, y]
            on = []
            for x in range(x0, x1):
                if excluded(x, y):
                    continue
                t = (x - g0) / max(1, g1 - g0)
                bg = [a[i] * (1 - t) + b[i] * t for i in range(3)]
                d = math.sqrt(sum((px[x, y][i] - bg[i]) ** 2 for i in range(3)))
                if d > 24:
                    on.append(x)
            if len(on) > 2:
                rows[y] = on
        ys = sorted(rows)
        # sole: the last row with >= 8 dark boot-sole pixels (the lit floor under the feet is not part of the figure);
        # top: the first row with >= 4 brown hair pixels (R - B > 12)
        dark = [y for y in ys if sum(1 for x in range(x0, x1) if not excluded(x, y) and sum(px[x, y]) / 3 < 45) >= 8]
        sole = dark[-1] if dark and dark[-1] > y_lo + 0.8 * (y_hi - y_lo) else None
        top = next(y for y in ys if sum(1 for x in range(x0, x1) if not excluded(x, y) and px[x, y][0] - px[x, y][2] > 12) >= 4)
        out[name] = {'rows': rows, 'sole': sole, 'top': top}
    chins = [v['chin'] for v in cfg['views'].values() if v['chin']]
    known = [out[n]['sole'] for n in out if out[n]['sole']]
    for n in out:                          # a view whose soles are lit (not dark) takes the mean of the others
        out[n]['sole_detected'] = out[n]['sole'] is not None
        out[n]['sole'] = out[n]['sole'] or round(sum(known) / len(known))
    for name, v in cfg['views'].items():
        chin = v['chin'] or sum(chins) / len(chins)
        out[name]['chin'] = chin
        out[name]['px_per_m'] = (out[name]['sole'] - chin) / CHIN_Z
    return out, im


def sheet_widths(m):
    res = {}
    for band, (z0, z1) in BANDS.items():
        ws = []
        for y, xs in m['rows'].items():
            z = (m['sole'] - y) / m['px_per_m']
            if z0 <= z < z1:
                ws.append((max(xs) - min(xs)) / m['px_per_m'])
        res[band] = round(sum(ws) / len(ws), 3) if ws else None
    return res


def mesh_widths(objs, axis):
    """width per band of evaluated meshes along a world axis ('x' = front width, 'y' = side depth)"""
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        pts += [ev.matrix_world @ v.co for v in me.vertices]
        ev.to_mesh_clear()
    i = 'xyz'.index(axis)
    res = {}
    for band, (z0, z1) in BANDS.items():
        b = [p[i] for p in pts if z0 <= p.z < z1]
        res[band] = round(max(b) - min(b), 3) if b else None
    return res


def crotch_z(obj, start, x=0.0, y=None):
    """first surface hit straight up from `start` (above the boots and shin gear) between the legs: the crotch"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    inv = ev.matrix_world.inverted()
    if y is None:
        ys = [(ev.matrix_world @ v.co).y for v in ev.data.vertices]
        y = (min(ys) + max(ys)) / 2
    best = None
    for dx in (-0.01, 0.0, 0.01):
        o = inv @ Vector((x + dx, y, start))
        d = (inv.to_3x3() @ Vector((0, 0, 1))).normalized()
        ok, loc, _n, _i = ev.ray_cast(o, d)
        if ok:
            z = (ev.matrix_world @ loc).z
            best = z if best is None else min(best, z)
    return best


def neck_z(obj, lo, hi):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
    best = None
    z = lo
    while z < hi:
        b = [p.x for p in pts if z <= p.z < z + 0.02]
        if b:
            w = max(b) - min(b)
            if best is None or w < best[0]:
                best = (w, z + 0.01)
        z += 0.02
    return best[1]


def remap_heights(obj, src, dst):
    """piecewise-linear remap of z: src anchors -> dst anchors (both ascending lists)"""
    def f(z):
        for i in range(len(src) - 1):
            if z <= src[i + 1] or i == len(src) - 2:
                t = (z - src[i]) / (src[i + 1] - src[i])
                return dst[i] + t * (dst[i + 1] - dst[i])
    for v in obj.data.vertices:
        v.co.z = f(v.co.z)
    obj.data.update()


def setup_render(res):
    """Cycles (CPU): this environment has no GPU / EGL, so Workbench and EEVEE cannot render"""
    sc, cam = G.setup_scene(12, res)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    return sc, cam


def render_view(sc, cam, yaw, px_per_m, path, height=3.0, width=1.6):
    sc.render.resolution_x, sc.render.resolution_y = int(width * px_per_m), int(height * px_per_m)
    G.aim(cam, yaw, (0.0, 0.0, height / 2), 8.0, height)
    cam.data.sensor_fit = 'VERTICAL'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def image_plane(name, sheet_file, crop_px, px_per_m, sole_px, yaw, offset):
    """the sheet crop as a textured plane standing on the ground, facing the camera of that view, pushed back by
    offset (m) along the view so it sits behind the model"""
    from PIL import Image
    x0, y0, x1, y1 = crop_px
    tmp = os.path.join(WORK, f'ref_{name}.png')
    Image.open(os.path.join(CONCEPT, sheet_file)).convert('RGB').crop(crop_px).save(tmp)
    img = bpy.data.images.load(tmp)
    w, h = (x1 - x0) / px_per_m, (y1 - y0) / px_per_m
    z_bottom = (sole_px - y1) / px_per_m
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, 0, z_bottom), (w / 2, 0, z_bottom), (w / 2, 0, z_bottom + h), (-w / 2, 0, z_bottom + h)],
                   [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new()
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = c
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    a = math.radians(yaw)
    ob.rotation_euler = (0, 0, a)
    ob.location = (offset * -math.sin(a), offset * math.cos(a), 0)
    ob.hide_render = True        # underlay for the work scene; the gate images are composed in PIL at the same scale
    return ob


def compose(sheet_name, sheet_im, cfg, m, view, render_png, out_jpg, label):
    from PIL import Image, ImageDraw
    s = 2.0                                              # sheet upscale for the comparison
    ppm = m['px_per_m'] * s
    x0, x1 = cfg['views'][view]['gaps']
    top_px = max(cfg['rows'][0], m['top'] - 12)
    crop = sheet_im.crop((x0, int(top_px), x1, m['sole'] + 6))
    crop = crop.resize((int(crop.width * s), int(crop.height * s)))
    rend = Image.open(render_png).convert('RGBA')
    H = max(crop.height, rend.height)
    W = crop.width + rend.width + 140
    can = Image.new('RGB', (W, H + 40), (34, 34, 38))
    ground = H - 6 * s
    can.paste(crop, (0, int(ground - (m['sole'] - int(top_px)) * s)))
    rx = crop.width + 140
    can.paste(rend, (rx, int(ground - rend.height)), rend)
    d = ImageDraw.Draw(can)
    for name, z in dict(JOINTS, ground=0.0).items():
        y = ground - z * ppm
        col = (230, 80, 60) if name in ('chin', 'head top') else (240, 200, 60) if name == 'ground' else (90, 160, 230)
        d.line((0, y, W, y), fill=col, width=1)
        d.text((crop.width + 8, y - 12), f'{name} {z:.2f}', fill=(220, 220, 220))
    sd = '' if m['sole_detected'] else ', soles = mean of the other views'
    d.text((6, H + 8), f'{sheet_name} {view} (sole/chin aligned{sd})', fill=(240, 240, 240))
    d.text((rx, H + 8), label, fill=(240, 240, 240))
    can.save(out_jpg, quality=82)


def overlay(sheet_name, sheet_im, cfg, m, view, render_png, out_jpg, label):
    """the model's outline drawn over the sheet figure at the same scale (sole and chin aligned as in compose),
    centred on the boots (the midpoint of the outer boot edges in the 6 cm above the sole, in both images).
    Returns per band the sheet's and the model's left / right extents (m, from that centre) and their differences.
    Front / back: +x = screen right. Side: +x = screen right (the drawing's front is screen left)."""
    from PIL import Image, ImageDraw
    s = 2.0
    ppm = m['px_per_m'] * s
    rend = Image.open(render_png).convert('RGBA')
    a = rend.split()[3]
    ap = a.load()
    rw, rh = rend.size
    ground_r = rh                                  # the render stands on its bottom edge (compose pastes it so)

    def r_row(z):
        y = int(round(ground_r - z * ppm))
        if not 0 <= y < rh:
            return None
        xs = [x for x in range(rw) if ap[x, y] > 128]
        return (min(xs), max(xs)) if xs else None

    def s_row(z):
        y = int(round(m['sole'] - z * m['px_per_m']))
        xs = m['rows'].get(y)
        return (min(xs), max(xs)) if xs else None

    side = cfg['views'][view]['yaw'] == 90

    def centre(row_fn):
        # front / back / q30: the midpoint of the outer boot edges 1-6 cm above the sole. Side: the midpoint of the
        # boot shaft 20-30 cm up (a vertical tube in both): the foot's length (toe) differs between drawing and model
        # and the drawn heel runs into the floor shadow, so neither the foot's midpoint nor the heel holds the figure
        # in place (Reviewer REBUILD-004 steps 1-3, round 1)
        zs = range(20, 31) if side else range(1, 7)
        ext = [row_fn(z / 100.0) for z in zs]
        ext = [e for e in ext if e]
        if not ext:
            return None
        return (sum(e[0] for e in ext) + sum(e[1] for e in ext)) / (2 * len(ext)) if side else \
            (min(e[0] for e in ext) + max(e[1] for e in ext)) / 2
    cs, cr = centre(s_row), centre(r_row)
    if cs is None or cr is None:
        return None
    x0, x1 = cfg['views'][view]['gaps']
    top_px = max(cfg['rows'][0], m['top'] - 12)
    crop = sheet_im.crop((x0, int(top_px), x1, m['sole'] + 6)).convert('RGB')
    crop = crop.resize((int(crop.width * s), int(crop.height * s)))
    pad = 120
    can = Image.new('RGB', (crop.width + 2 * pad, crop.height + 60), (34, 34, 38))
    can.paste(crop, (pad, 0))
    d = ImageDraw.Draw(can)
    gy = (m['sole'] - int(top_px)) * s              # ground row on the canvas
    cx = pad + (cs - x0) * s                        # the boots' centre on the canvas
    # the model's outline: alpha edge pixels moved so its boot centre meets the sheet's
    for y in range(1, rh - 1):
        for x in range(1, rw - 1):
            if ap[x, y] > 128 and min(ap[x - 1, y], ap[x + 1, y], ap[x, y - 1], ap[x, y + 1]) <= 128:
                X, Y = cx + (x - cr), gy - (ground_r - y)
                d.point((X, Y), fill=(0, 255, 255))
    bands = {}
    for band, (z0, z1) in BANDS.items():
        sl, sr, ml, mr = [], [], [], []
        for k in range(5):
            z = z0 + (z1 - z0) * (k + 0.5) / 5
            e, f = s_row(z), r_row(z)
            if e:
                sl.append((e[0] - cs) / m['px_per_m']); sr.append((e[1] - cs) / m['px_per_m'])
            if f:
                ml.append((f[0] - cr) / ppm); mr.append((f[1] - cr) / ppm)
        if sl and ml:
            mean = lambda v: round(sum(v) / len(v), 3)
            bands[band] = {'sheet': (mean(sl), mean(sr)), 'model': (mean(ml), mean(mr)),
                           'diff_left': round(mean(ml) - mean(sl), 3), 'diff_right': round(mean(mr) - mean(sr), 3)}
    for band, (z0, z1) in BANDS.items():
        y = gy - (z0 + z1) / 2 * ppm
        b = bands.get(band)
        if b:
            d.text((2, y - 6), f"{band} {b['diff_left']:+.2f}", fill=(255, 230, 120))
            d.text((can.width - pad + 4, y - 6), f"{b['diff_right']:+.2f}", fill=(255, 230, 120))
    d.text((6, crop.height + 10), f'{sheet_name} {view}: sheet, cyan = {label} outline (sole/chin aligned, '
                                  f'{"boot shafts" if side else "boots centre"} aligned); numbers = model minus sheet edge '
                                  f'(m, + = model further right)',
           fill=(240, 240, 240))
    can.save(out_jpg, quality=86)
    return bands


def ratios(a, b):
    return {k: (round(a[k] / b[k], 2) if a.get(k) and b.get(k) else None) for k in BANDS}


ARM_POSE = 0.0     # --arms DEG: both arms swung out from the body by DEG (the drawn pose), 0 = the rig's rest pose


LEG_POSE = 0.0     # --legs DEG: both legs swung out by DEG about the hip joints (the drawn stance)


def pose_legs(deg):
    """swing both legs out sideways by deg about the hip joints (sheet 3 draws the ankles further apart than the hips:
    leg centres 0.337 m at the crotch, 0.506 m at the ankles, sheet-body.json); the comparison render only"""
    from mathutils import Matrix
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm is None or not deg:
        return None
    bpy.context.view_layer.update()
    for side, sgn in (('L', 1.0), ('R', -1.0)):
        pb = arm.pose.bones.get('hip' + side)
        if pb is None:
            raise SystemExit('pose_legs: no bone hip' + side)
        h = pb.head.copy()
        rot = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg) * sgn, 4, 'Y') @ Matrix.Translation(-h)
        pb.matrix = rot @ pb.matrix
        bpy.context.view_layer.update()
    return deg


def pose_arms(deg):
    """swing both arms out sideways by deg about the shoulder joint (the sheet's turnaround draws them away from the
    body; the rig's rest pose hangs them straight). Skinned meshes follow; only the comparison render uses it."""
    from mathutils import Matrix
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if arm is None or not deg:
        return None
    bpy.context.view_layer.update()
    for side, sgn in (('L', 1.0), ('R', -1.0)):
        pb = arm.pose.bones.get('shoulder' + side)
        if pb is None:
            raise SystemExit('pose_arms: no bone shoulder' + side)
        h = pb.head.copy()
        rot = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg) * sgn, 4, 'Y') @ Matrix.Translation(-h)
        pb.matrix = rot @ pb.matrix
        bpy.context.view_layer.update()
    return deg


def compare_candidate(glb, tag, img_dir):
    os.makedirs(G.guard(img_dir), exist_ok=True)
    G.reset()
    root, meshes = G.import_glb(glb, 'cand')
    posed = pose_arms(ARM_POSE)
    posed_legs = pose_legs(LEG_POSE)
    for o in meshes:
        # LOD1/2, and the weapon: the GLB keeps it at the origin (the game puts it in the hand socket), where it
        # shows between the feet
        if o.name.endswith(('_LOD1', '_LOD2')) or o.name.startswith('weapon'):
            o.hide_render = True
            o.hide_set(True)
    body = next(o for o in meshes if not o.name.endswith(('_LOD1', '_LOD2')) and not o.name.startswith('weapon'))
    res = {'glb': os.path.relpath(glb, ROOT), 'widths_front': mesh_widths([body], 'x'),
           'depths_side': mesh_widths([body], 'y'), 'sheets': {},
           'note': 'sheet widths include arms, hands, pouches and the sword; candidate widths are the body mesh'}
    sc, cam = setup_render((400, 800))
    tmp = os.path.join(WORK, 'tmp_render_cand.png')
    os.makedirs(WORK, exist_ok=True)
    for sname, cfg in SHEETS.items():
        ms, im = sheet_masks(cfg)
        wf, ds = sheet_widths(ms['front']), sheet_widths(ms['side'])
        res['sheets'][sname] = {'ratio_over_candidate_front': ratios(wf, res['widths_front']),
                                'ratio_over_candidate_side': ratios(ds, res['depths_side'])}
        for view, v in cfg['views'].items():
            m = ms[view]
            render_view(sc, cam, v['yaw'], m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12,
                        width=(v['gaps'][1] - v['gaps'][0]) / m['px_per_m'])
            compose(sname, im, cfg, m, view, tmp, os.path.join(img_dir, f'{tag}-g1-{sname}-{view}.jpg'), tag)
            res.setdefault('overlay', {}).setdefault(sname, {})[view] = overlay(
                sname, im, cfg, m, view, tmp, os.path.join(img_dir, f'{tag}-overlay-{sname}-{view}.jpg'), tag)
            res.setdefault('overlay_meta', {}).setdefault(sname, {})[view] = {
                'sheet_sole_row': m['sole'], 'sheet_chin_row': m['chin'], 'sheet_px_per_m': round(m['px_per_m'], 2),
                'horizontal_anchor': 'boot shaft centre (20-30 cm)' if v['yaw'] == 90 else 'boots centre (1-6 cm)'}
        # the overlay numbers with what they were measured against (one file per sheet)
        with open(os.path.join(img_dir, f'{tag}-overlay-{sname}.json'), 'w') as f:
            json.dump({'model': os.path.relpath(glb, ROOT), 'sheet': cfg['file'],
                       'alignment': f'sole 0 and chin {CHIN_Z} on the sheet\'s sole and chin rows (A)',
                       'arms_swung_out_deg': posed or 0.0, 'legs_swung_out_deg': posed_legs or 0.0,
                       'bands_m': BANDS, 'views': res['overlay_meta'][sname],
                       'note': 'sheet extents are the figure mask: the sword and the hands count where they stick out; '
                               'model extents are the body mesh outline (weapon hidden). diff = model - sheet, '
                               '+ = model further screen-right (side view: screen left = the front)',
                       'overlay': res['overlay'][sname]}, f, indent=1, ensure_ascii=False)
    os.remove(tmp)
    with open(os.path.join(img_dir, f'{tag}-g2.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    print('[candidate]', json.dumps({'front': res['widths_front'], 'side': res['depths_side'],
                                     'sheet3': res['sheets']['sheet3']}), flush=True)


def use_sheet_frame():
    """align on the sheet body (frame B of sheet-body.json: sole 0, chin 2.212, hair-mass top 2.64) instead of the
    current game chin; joint guides from rig_warrior_sheet; the width bands carried to the same body landmarks
    (sfchar.body_remap), so 'knee' still means the knee"""
    global CHIN_Z, JOINTS, BANDS
    sys.path.insert(0, os.path.join(HERE, '..'))
    from sfchar import rig as RG
    from sfchar import body_remap as BR
    src, dst = RG.load_spec('warrior'), RG.load_spec('warrior_sheet')
    rm = BR.BodyRemap(src, dst)
    P = dst['pos']
    CHIN_Z = rm.chin_d
    JOINTS = {'ankle': P['ankleR'][1], 'knee': P['kneeR'][1], 'hip': P['hipR'][1], 'waist': P['waist'][1],
              'elbow': P['elbowR'][1], 'shoulder': P['shoulderR'][1], 'chin': CHIN_Z, 'head top': G.GAME_HEIGHT}
    BANDS = {k: (round(rm.torso_y(a), 3), round(rm.torso_y(b), 3)) for k, (a, b) in BANDS.items()}


def main(argv):
    img_dir = argv[argv.index('--img') + 1] if '--img' in argv else IMG
    # --glb PATH --tag NAME: compare a candidate (e.g. the rebuild work output) instead of the shipping v4: writes
    # <tag>-g1-<sheet>-<view>.jpg and <tag>-g2.json, no wm4 and no work .blend
    cand = argv[argv.index('--glb') + 1] if '--glb' in argv else None
    tag = argv[argv.index('--tag') + 1] if '--tag' in argv else 'candidate'
    if '--sheet' in argv:                  # only this sheet (e.g. sheet3, the REBUILD-004 source of truth)
        global SHEETS
        name = argv[argv.index('--sheet') + 1]
        SHEETS = {name: SHEETS[name]}
    if '--frame' in argv:                  # --frame sheet: the sheet body (CHARACTER-REBUILD-004, DEC-059)
        if argv[argv.index('--frame') + 1] != 'sheet':
            raise SystemExit('--frame: only "sheet"')
        use_sheet_frame()
    if '--arms' in argv:
        global ARM_POSE
        ARM_POSE = float(argv[argv.index('--arms') + 1])
    if '--legs' in argv:
        global LEG_POSE
        LEG_POSE = float(argv[argv.index('--legs') + 1])
    if cand:
        return compare_candidate(os.path.abspath(cand), tag, img_dir)
    blend = argv[argv.index('--blend') + 1] if '--blend' in argv else os.path.join(WORK, 'reference.blend')
    for p in (img_dir, os.path.dirname(blend)):
        os.makedirs(G.guard(p), exist_ok=True)
    G.guard(blend)
    G.reset()
    res = {'sheets': {}, 'note': 'sheet widths are the whole drawn silhouette (arms, hands, pouches and the sword '
                                 'included); v4 widths are the body mesh without the weapon'}
    masks = {}
    for sname, cfg in SHEETS.items():
        ms, im = sheet_masks(cfg)
        masks[sname] = (ms, im)
        res['sheets'][sname] = {
            'file': cfg['file'],
            'views': {n: {'sole_px': m['sole'], 'sole_detected': m['sole_detected'], 'chin_px': m['chin'],
                          'top_px': m['top'], 'px_per_m': round(m['px_per_m'], 2),
                          'top_of_hair_m': round((m['sole'] - m['top']) / m['px_per_m'], 3),
                          'head_units_with_hair': round((m['sole'] - m['top']) / (m['chin'] - m['top']), 2)
                          if n != 'back' else None} for n, m in ms.items()},
            'widths_front': sheet_widths(ms['front']), 'depths_side': sheet_widths(ms['side'])}
    # shipping v4
    root, meshes = G.import_glb(G.GAME_GLB, 'v4')
    lod0 = [o for o in meshes if not o.name.endswith(('_LOD1', '_LOD2'))]
    for o in meshes:
        if o.name.endswith(('_LOD1', '_LOD2')):
            o.hide_render = True
            o.hide_set(True)
    body = next(o for o in lod0 if not o.name.startswith('weapon'))
    res['v4_widths_front'] = mesh_widths([body], 'x')
    res['v4_depths_side'] = mesh_widths([body], 'y')
    for sname, r in res['sheets'].items():
        r['ratio_over_v4_front'] = ratios(r['widths_front'], res['v4_widths_front'])
        r['ratio_over_v4_side'] = ratios(r['depths_side'], res['v4_depths_side'])
    v4_crotch = crotch_z(body, 0.7)
    v4_neck = neck_z(body, 1.9, 2.35)
    res['v4_anchors'] = {'crotch': round(v4_crotch, 3), 'neck': round(v4_neck, 3)}
    sc, cam = setup_render((400, 800))
    tmp = os.path.join(WORK, 'tmp_render.png')
    for sname, cfg in SHEETS.items():
        ms, im = masks[sname]
        for view, v in cfg['views'].items():
            m = ms[view]
            render_view(sc, cam, v['yaw'], m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12,
                        width=(v['gaps'][1] - v['gaps'][0]) / m['px_per_m'])
            compose(sname, im, cfg, m, view, tmp, os.path.join(img_dir, f'stage1-g1-{sname}-vs-v4-{view}.jpg'),
                    'v4 (shipping, game rig)')
            image_plane(f'REF_{sname}_{view}', cfg['file'], (v['gaps'][0], cfg['rows'][0], v['gaps'][1], m['sole'] + 4),
                        m['px_per_m'], m['sole'], v['yaw'], 0.9)
    root.hide_render = True
    for o in meshes:
        o.hide_render = True
    # white_mesh_4: fit to game height, then piecewise remap ground / crotch / neck onto the game body
    wroot, wmeshes = G.import_glb(WM4, 'wm4_ref')
    G.fit(wroot, wmeshes)
    bpy.context.view_layer.update()
    wm = wmeshes[0]
    wm.parent = None
    wm.matrix_world = wm.matrix_world.copy()
    bpy.context.view_layer.objects.active = wm
    for o in bpy.context.selected_objects:
        o.select_set(False)
    wm.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    w_crotch = crotch_z(wm, 0.6)
    w_neck = neck_z(wm, 2.0, 2.45)
    res['wm4_anchors_before'] = {'crotch': round(w_crotch, 3), 'neck': round(w_neck, 3)}
    # the head is not a reference (the game keeps its own 5-head head): drop it, keep the costume below the neck
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(wm.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > w_neck + 0.02], context='VERTS')
    bm.to_mesh(wm.data)
    bm.free()
    # x/y take the height scale of each segment (legs: ground -> crotch, body: crotch -> neck), blended over
    # +-0.1 m around the crotch, so each part keeps its own aspect (the volume of the pants and of the coat)
    k_leg = v4_crotch / w_crotch
    k_body = (v4_neck - v4_crotch) / (w_neck - w_crotch)
    for vtx in wm.data.vertices:
        t = min(1.0, max(0.0, (vtx.co.z - (w_crotch - 0.1)) / 0.2))
        k = k_leg * (1 - t) + k_body * t
        vtx.co.x *= k
        vtx.co.y *= k
    wm.data.update()
    remap_heights(wm, [0.0, w_crotch, w_neck + 0.02], [0.0, v4_crotch, v4_neck + 0.02])
    res['wm4_xy_scale'] = {'legs': round(k_leg, 3), 'body': round(k_body, 3)}
    res['wm4_widths_front'] = mesh_widths([wm], 'x')
    res['wm4_depths_side'] = mesh_widths([wm], 'y')
    wm.name = 'REF_wm4_remapped'
    mat = G.clay('wm4_clay', (0.55, 0.62, 0.7, 1))
    wm.data.materials.clear()
    wm.data.materials.append(mat)
    ms, im = masks['sheet3']
    for view, yaw in (('front', 0), ('side', 90)):
        m = ms[view]
        render_view(sc, cam, yaw, m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12, width=1.6)
        compose('sheet3', im, SHEETS['sheet3'], m, view, tmp, os.path.join(img_dir, f'stage1-g1-wm4-remap-{view}.jpg'),
                'white_mesh_4 remapped (display only)')
    wm.hide_render = True
    root.hide_render = False
    os.remove(tmp)
    with open(os.path.join(img_dir, 'stage1-g2-reference.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    print('[reference]', json.dumps({'v4_anchors': res['v4_anchors'], 'wm4': res['wm4_xy_scale'],
                                     'views': {s: r['views'] for s, r in res['sheets'].items()}}), flush=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
