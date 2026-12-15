"""CHARACTER-REBUILD-004-F: review images of the sheet face (tools/blender/rebuild/sheet_face.py).

Reads the head parts the build saves before merging (warrior_wm4.post_remap -> sheet_face.dump_head):
  art/characters/warrior/rebuild/warrior_wm4_sheet_head.blend  (Head, eyes, lashes, brows, ears, mouth, neck, collar,
  hair), so the hair can be taken off. A second dump (the placeholder variant F head, built with SF_WM4_FACE=F) gives the
before / after sets.

Writes into --out:
  face-sheet-front.jpg / face-sheet-side.jpg   sheet colour view | sheet wire view | model (hair off) | model (hair on)
                                               | outlines over the wire (wire magenta, model cyan), the wire's scale
                                               (S m / px, sheet_face.S) and placement (chin row 278, nose col 1251)
  face-sheet-q45.jpg                           the sheet's 斜め view | model with hair, yaw 40 deg
  face-turn.jpg                                hair off / hair on rows: 0, +45, +90, -45, -90, 180 deg
  face-detail.jpg                              eye / nose / mouth: the sheet's 顔のディテール + 正面 crops | model close-ups
  face-eline.jpg                               side profile, sheet colour vs model at one scale, E-lines (F3)
  face-eyes.jpg                                eye corners / spacing, sheet colour vs model (F3)
  face-before-after.jpg                        before (--before-label, default variant F) | sheet face, hair off and
                                               on, front / 45 / side
  face-ingame-scale.jpg                        hair on, at the game camera's head size on an 844 x 390 screen (about
                                               60 px for the head), front and 45 deg
  face-review.json                             outline differences (px of the wire, per row band)

  PY tools/blender/rebuild/face_review.py --head BLEND [--before BLEND] --out DIR </dev/null
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..'))
import sheet_face as SF       # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
SHEET = os.path.join(ROOT, 'art', 'characters', '_concept', 'swordsman-sheet-4.png')
WIRE_FRONT = (1085, 105, 1245, 295)        # sheet px boxes
WIRE_SIDE = (1240, 105, 1400, 295)
COL_FRONT = (452, 140, 574, 285)           # colour 正面: eye row 220, chin row 270
COL_SIDE = (752, 140, 874, 285)
COL_Q45 = (600, 140, 740, 285)
K_COL = (278.0 - 212.5) / (270.0 - 220.0)   # colour px -> wire px (eye-to-chin)
# F3: the colour side view's profile frame (colour px -> wire px: K_COL about the eye row / nose tip)
COL_SIDE_NOSE = (767.6, 238.1)              # colour (col, row) of the nose tip
COL_EYE_ROW = 220.0
# F3: the colour front view's eye corners, measured (colour px from the face centre line, col 510; the two eyes
# averaged: the drawing is a little turned): inner 11.5, outer 34.0
COL_FRONT_MID = 510.0
COL_EYE_INNER, COL_EYE_OUTER = 11.5, 34.0
DETAIL = {'eye': (22, 380, 224, 492), 'nose': (230, 380, 370, 492), 'mouth': (376, 380, 540, 492)}
HAIR_KEYS = ('hair',)


def log(*a):
    print('[face_review]', *a, flush=True)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    out = {'head': None, 'before': None, 'out': None, 'before-label': 'variant F', 'turn-only': False}
    i = 0
    while i < len(a):
        if a[i] in ('--head', '--before', '--out', '--before-label'):
            out[a[i][2:]] = a[i + 1]
            i += 2
        elif a[i] == '--turn-only':        # quick iteration: only face-turn.jpg (+ the before row)
            out['turn-only'] = True
            i += 1
        else:
            i += 1
    return out


# ---------------------------------------------------------------- scene

def material(name, rgb, rough=0.6, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if image is not None:
        nt = m.node_tree
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.extension = 'EXTEND'
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'eyeuv'
        nt.links.new(uv.outputs[0], tex.inputs[0])
        nt.links.new(tex.outputs[0], b.inputs['Base Color'])
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        nt.links.new(tex.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 0.25
    else:
        b.inputs['Base Color'].default_value = (*rgb, 1)
    return m


def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def load(path, tag):
    """append the dumped head parts into a collection named tag; returns {name: object}"""
    with bpy.data.libraries.load(path) as (src, dst):
        dst.objects = list(src.objects)
    col = bpy.data.collections.new(tag)
    bpy.context.scene.collection.children.link(col)
    img = bpy.data.images.new('T_eye_' + tag, 256, 256, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(SF.eyeball_texture(256)[::-1]).ravel())
    mats = {'skin': material('skin', srgb(0xf0cdb6), 0.55), 'hair': material('hair', srgb(0x5a3b26), 0.5),
            'brow': material('brow', srgb(0x3a2619)), 'mouth': material('mouth', srgb(0x5a2e28)),
            'eye': material('eye', None, 0.3, img), 'charcoal': material('charcoal', srgb(0x2d2e31), 0.9),
            'brown': material('brown', srgb(0x4c3626), 0.6), 'brass': material('brass', srgb(0x8f7646), 0.4)}
    SF.set_lips(mats['skin'])                  # the Head's 'sf_lip' tint, as in the build's skin material
    objs = {}
    for o in dst.objects:
        col.objects.link(o)
        # Cycles shades smooth normals on a coarse mesh with jagged shadow edges (streaks the game renderer does not
        # draw): the terminator offsets hide that render artifact; the geometry is unchanged
        o.shadow_terminator_geometry_offset = 0.5
        o.shadow_terminator_shading_offset = 0.15
        o.data.materials.clear()
        o.data.materials.append(mats.get(o.get('sf_mat', 'skin'), mats['skin']))
        objs[o.name] = o
    return col, objs


def setup_render(res):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.45, 0.48, 1)
    sc.world = w
    for name, energy, rot in (('key', 2.4, (35, 0, -25)), ('fill', 0.8, (70, 0, 150)), ('rim', 1.0, (110, 0, 200))):
        ld = bpy.data.lights.new(name, 'SUN')
        ld.energy = energy
        ld.angle = math.radians(25)
        lo = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(lo)
        lo.rotation_euler = tuple(math.radians(v) for v in rot)
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    return co


def shoot(co, path, tgt, yaw, ortho, res):
    """yaw 0: the front (camera at -y); +yaw turns the camera to the wearer's left (+x): at 90 the left profile, the
    face to the image's left as on the sheet"""
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = res
    co.data.ortho_scale = ortho
    a = math.radians(yaw)
    d = Vector((math.sin(a), -math.cos(a), 0.0))
    co.location = Vector(tgt) + d * 3.0
    co.rotation_euler = (math.radians(90), 0.0, a)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return Image.open(path).convert('RGBA')


def show(objs, hair=True, only=None):
    for n, o in objs.items():
        vis = (only is None or o in only) and (hair or o.get('sf_mat') != 'hair')
        o.hide_render = not vis


def flat(img, bg=(118, 118, 124)):
    b = Image.new('RGBA', img.size, bg + (255,))
    b.alpha_composite(img)
    return b.convert('RGB')


def mask_outline(alpha, thr=128):
    m = np.asarray(alpha) > thr
    e = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    return m, e


def wire_mask(box, view):
    """the wire head's silhouette in the box (bright vs the dark background), neck rows kept"""
    s = np.asarray(Image.open(SHEET).convert('L').crop(box)).astype(int)
    m = s > 80
    # close the wire lines (dark grid lines inside the head)
    for _ in range(3):
        m = m | (np.roll(m, 1, 0) & np.roll(m, -1, 0)) | (np.roll(m, 1, 1) & np.roll(m, -1, 1))
    return m


def tile_row(tiles, h=420, gap=8, bg=(40, 40, 44), labels=None):
    tiles = [t.resize((int(t.width * h / t.height), h), Image.LANCZOS) for t in tiles]
    out = Image.new('RGB', (sum(t.width for t in tiles) + gap * (len(tiles) - 1), h + (22 if labels else 0)), bg)
    x = 0
    d = ImageDraw.Draw(out)
    for i, t in enumerate(tiles):
        out.paste(t, (x, 22 if labels else 0))
        if labels:
            d.text((x + 4, 4), labels[i], fill=(235, 235, 235))
        x += t.width + gap
    return out


def stack(rows, gap=8, bg=(40, 40, 44)):
    w = max(r.width for r in rows)
    out = Image.new('RGB', (w, sum(r.height for r in rows) + gap * (len(rows) - 1)), bg)
    y = 0
    for r in rows:
        out.paste(r, (0, y))
        y += r.height + gap
    return out


# ---------------------------------------------------------------- the sets

def sheet_views(co, objs, zn, out, report):
    rows = {}
    for view, box, colbox, yaw in (('front', WIRE_FRONT, COL_FRONT, 0), ('side', WIRE_SIDE, COL_SIDE, 90)):
        bw, bh = box[2] - box[0], box[3] - box[1]
        k = 2
        res = (bw * k, bh * k)
        cc, cr = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        z = SF.CHIN + (SF.ROW_CHIN - cr) * SF.S
        if view == 'front':
            tgt = ((cc - 1164.5) * SF.S, 0.0, z)
        else:
            # side: the sheet's head faces left (its left profile): the camera on the wearer's left (+x)
            tgt = (0.0, -(zn + (SF.COL_NOSE - cc) * SF.S), z)
        show(objs, hair=False)
        nohair = shoot(co, os.path.join(out, f'_f_{view}_nohair.png'), tgt, yaw, bh * SF.S, res)
        show(objs, hair=True)
        withhair = shoot(co, os.path.join(out, f'_f_{view}_hair.png'), tgt, yaw, bh * SF.S, res)
        wire = Image.open(SHEET).convert('RGB').crop(box).resize(res, Image.LANCZOS)
        # outlines: wire magenta, model (head without hair, ears included) cyan
        wm = wire_mask(box, view)
        wm = np.asarray(Image.fromarray(wm.astype(np.uint8) * 255).resize(res, Image.NEAREST)) > 0
        mm, me = mask_outline(nohair.split()[3])
        _w, we = mask_outline(Image.fromarray(wm.astype(np.uint8) * 255))
        ov = np.asarray(wire).copy()
        ov[we] = (255, 60, 220)
        ov[me] = (60, 230, 255)
        ov = Image.fromarray(ov)
        colour = Image.open(SHEET).convert('RGB').crop(colbox)
        colour = colour.resize((int(colour.width * K_COL * k), int(colour.height * K_COL * k)), Image.LANCZOS)
        rows[view] = tile_row([colour, wire, flat(nohair), flat(withhair), ov],
                              labels=['sheet colour', 'sheet wire', 'model, hair off', 'model, hair on',
                                      'outline: wire magenta / model cyan'])
        rows[view].save(os.path.join(out, f'face-sheet-{view}.jpg'), quality=90)
        # numbers: per 4 px row band of the wire, left / right edge differences (px of the wire, model - wire)
        bands = {}
        for r0 in range(124, 282, 6):
            ys = slice((r0 - box[1]) * k, (r0 + 6 - box[1]) * k)
            def edges(m):
                cols = np.where(m[ys].any(axis=0))[0]
                return (cols.min() / k, cols.max() / k) if len(cols) else None
            a, b = edges(wm), edges(mm)
            if a and b:
                bands[str(r0)] = {'wire': [round(a[0] + box[0], 1), round(a[1] + box[0], 1)],
                                  'model': [round(b[0] + box[0], 1), round(b[1] + box[0], 1)],
                                  'd_left': round(b[0] - a[0], 1), 'd_right': round(b[1] - a[1], 1)}
        report[view] = bands
    return rows


def _profile(mask, rows_px, col0, row0, k):
    """front edge (min col, sheet wire px) of a silhouette mask per wire row"""
    out = {}
    for r in rows_px:
        y = int(round((r - row0) * k))
        if 0 <= y < mask.shape[0]:
            cols = np.where(mask[y])[0]
            if len(cols):
                out[r] = col0 + cols.min() / k
    return out


def _eline(prof):
    """the E-line: from the nose tip (front-most, rows 226-245) to the chin point it touches (the line that just
    meets the chin, rows 262-280); upper / lower lip front distance behind it (px, + behind)"""
    tip_r = min((r for r in prof if 226 <= r <= 245), key=lambda r: prof[r])
    tip = (prof[tip_r], tip_r)
    chin_rows = [r for r in prof if 266 <= r <= 280]
    chin_r = min(chin_rows, key=lambda r: (prof[r] - tip[0]) / (r - tip[1]))
    chin = (prof[chin_r], chin_r)

    def behind(r):
        line = tip[0] + (chin[0] - tip[0]) * (r - tip[1]) / (chin[1] - tip[1])
        return prof[r] - line
    ul = min((r for r in prof if 246 <= r <= 254), key=lambda r: behind(r))
    ll = min((r for r in prof if 256 <= r <= 263), key=lambda r: behind(r))
    # where the lips are (rows of their front-most points; the parting between them is the most set-back row)
    ul_row = min((r for r in prof if 246 <= r <= 254), key=lambda r: (prof[r], r))
    ll_row = min((r for r in prof if 256 <= r <= 263), key=lambda r: (prof[r], -r))
    gap = [r for r in prof if ul_row < r < ll_row]
    part_row = max(gap, key=lambda r: prof[r]) if gap else None
    ment = max((r for r in prof if 259 <= r <= 270), key=lambda r: behind(r))
    return {'tip': [round(tip[0], 1), tip[1]], 'chin': [round(chin[0], 1), chin[1]],
            'upper_lip': [ul, round(behind(ul), 1)], 'lower_lip': [ll, round(behind(ll), 1)],
            'mentolabial': [ment, round(behind(ment), 1)],
            'lip_rows': {'upper_front': ul_row, 'parting': part_row, 'lower_front': ll_row,
                         'lower_lip_behind_upper_px': round(prof[ll_row] - prof[ul_row], 1)},
            'tip_to_chin_px': [round(chin[0] - tip[0], 1), chin[1] - tip[1]]}


def eline(co, objs, zn, out, report):
    """F3: the side profile of the sheet's colour view and the model (hair off), both in wire px at one scale and
    position (nose tip on nose tip), each with its E-line and the lip / fold distances to it"""
    box = (1236, 196, 1300, 284)                       # wire px: nose to chin
    k = 6
    res = ((box[2] - box[0]) * k, (box[3] - box[1]) * k)
    cc, cr = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    tgt = (0.0, -(zn + (SF.COL_NOSE - cc) * SF.S), SF.CHIN + (SF.ROW_CHIN - cr) * SF.S)
    show(objs, hair=False)
    m = shoot(co, os.path.join(out, '_e_side.png'), tgt, 90, max(box[2] - box[0], box[3] - box[1]) * SF.S, res)
    mm = np.asarray(m.split()[3]) > 128
    # the colour view mapped into the same wire frame
    sheet = Image.open(SHEET).convert('RGB')
    def c2w(col, row):
        return SF.COL_NOSE + (col - COL_SIDE_NOSE[0]) * K_COL, 212.5 + (row - COL_EYE_ROW) * K_COL
    def w2c(col, row):
        return COL_SIDE_NOSE[0] + (col - SF.COL_NOSE) / K_COL, COL_EYE_ROW + (row - 212.5) / K_COL
    (c0, r0), (c1, r1) = w2c(box[0], box[1]), w2c(box[2], box[3])
    col_img = sheet.crop((int(round(c0)), int(round(r0)), int(round(c1)), int(round(r1)))).resize(res, Image.LANCZOS)
    lum = np.asarray(col_img.convert('L')).astype(int)
    cm = lum > 95
    for _ in range(2):
        cm = cm & (np.roll(cm, 1, 1) | np.roll(cm, -1, 1))
    rows = list(range(box[1], box[3]))
    pc = _profile(cm, rows, box[0], box[1], k)
    pm = _profile(mm, rows, box[0], box[1], k)
    tiles, res_e = [], {}
    for name, img, prof in (('sheet colour', col_img, pc), ('model', flat(m), pm)):
        e = _eline(prof)
        res_e[name] = e
        im = img.convert('RGB').copy()
        d = ImageDraw.Draw(im)
        P = lambda c, r: ((c - box[0]) * k, (r - box[1]) * k)
        d.line([P(*e['tip']), P(*e['chin'])], fill=(255, 210, 40), width=3)
        for key, colr in (('upper_lip', (255, 80, 80)), ('lower_lip', (80, 160, 255)), ('mentolabial', (120, 255, 120))):
            r = e[key][0]
            x, y = P(prof[r], r)
            d.ellipse([x - 5, y - 5, x + 5, y + 5], outline=colr, width=2)
            d.text((x + 8, y - 6), f'{key} {e[key][1]:+.1f}', fill=colr)
        # the other profile over this one (thin), to compare
        other = pm if prof is pc else pc
        pts = [P(other[r], r) for r in sorted(other)]
        d.line(pts, fill=(60, 230, 255) if prof is pc else (255, 60, 220), width=1)
        tiles.append(im)
    row = tile_row(tiles, h=560, labels=['sheet colour side (cyan: model profile)', 'model, hair off (magenta: sheet colour '
                                         'profile)'])
    row.save(os.path.join(out, 'face-eline.jpg'), quality=90)
    report['eline'] = res_e
    report['profile_colour_vs_model'] = {str(r): round(pm[r] - pc[r], 1) for r in rows[::3] if r in pm and r in pc}


def eye_spacing(co, objs, zn, out, report):
    """F3: the eye corners in front view, sheet colour view (scaled into wire px) and model, with the ratios"""
    box = (1100, 186, 1229, 246)
    k = 6
    res = ((box[2] - box[0]) * k, (box[3] - box[1]) * k)
    cc, cr = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    tgt = ((cc - 1164.5) * SF.S, 0.0, SF.CHIN + (SF.ROW_CHIN - cr) * SF.S)
    show(objs, hair=False)
    m = flat(shoot(co, os.path.join(out, '_e_front.png'), tgt, 0, max(box[2] - box[0], box[3] - box[1]) * SF.S, res))
    sheet = Image.open(SHEET).convert('RGB')
    def w2c(col, row):
        return COL_FRONT_MID + (col - 1164.5) / K_COL, COL_EYE_ROW + (row - 212.5) / K_COL
    (c0, r0), (c1, r1) = w2c(box[0], box[1]), w2c(box[2], box[3])
    col_img = sheet.crop((int(round(c0)), int(round(r0)), int(round(c1)), int(round(r1)))).resize(res, Image.LANCZOS)
    # the model's corners from the render: the eyes' visible pixels (head + eyes minus head alone)
    keep = [o for n_, o in objs.items() if n_ in ('Head', 'EyeL', 'EyeR')]
    show(objs, hair=False, only=keep)
    a1 = np.asarray(flat(shoot(co, os.path.join(out, '_e_eyes.png'), tgt, 0,
                               max(box[2] - box[0], box[3] - box[1]) * SF.S, res))).astype(int)
    show(objs, hair=False, only=[objs['Head']])
    a0 = np.asarray(flat(shoot(co, os.path.join(out, '_e_head.png'), tgt, 0,
                               max(box[2] - box[0], box[3] - box[1]) * SF.S, res))).astype(int)
    vis = np.abs(a1 - a0).sum(axis=2) > 40
    cols = np.where(vis.any(axis=0))[0] / k + box[0] - 1164.5            # wire px from the centre line
    sides = [np.abs(cols[cols < 0]), cols[cols > 0]]
    inner = float(np.mean([c.min() for c in sides if len(c)]))
    outer = float(np.mean([c.max() for c in sides if len(c)]))
    report['eyes_model_by_side'] = [[round(float(c.min()), 1), round(float(c.max()), 1)] for c in sides if len(c)]
    sheet_in, sheet_out = COL_EYE_INNER * K_COL, COL_EYE_OUTER * K_COL
    vals = {'sheet colour': (sheet_in, sheet_out), 'model': (inner, outer)}
    tiles = []
    for name, img in (('sheet colour', col_img), ('model', m)):
        i_, o_ = vals[name]
        im = img.copy()
        d = ImageDraw.Draw(im)
        for x_, colr in ((0, (255, 255, 255)), (i_, (255, 80, 80)), (-i_, (255, 80, 80)), (o_, (80, 160, 255)),
                         (-o_, (80, 160, 255)), ((i_ + o_) / 2, (255, 210, 40)), (-(i_ + o_) / 2, (255, 210, 40))):
            X = (1164.5 + x_ - box[0]) * k
            d.line([(X, 0), (X, res[1])], fill=colr, width=2)
        d.text((6, res[1] - 18), f'inner gap {2 * i_:.1f}  eye width {o_ - i_:.1f}  centres {i_ + o_:.1f}  '
                                 f'gap/width {2 * i_ / (o_ - i_):.2f}  (wire px)', fill=(255, 255, 255))
        tiles.append(im)
        report.setdefault('eyes', {})[name] = {'inner_gap': round(2 * i_, 1), 'eye_width': round(o_ - i_, 1),
                                               'centre_distance': round(i_ + o_, 1),
                                               'gap_over_width': round(2 * i_ / (o_ - i_), 2)}
    tile_row(tiles, h=380, labels=['sheet colour front (scaled to wire px; red inner, blue outer, yellow centre)',
                                   'model, hair off']).save(os.path.join(out, 'face-eyes.jpg'), quality=90)


def q45(co, objs, zn, out):
    tgt = (0.0, -(zn - 0.09), 2.40)
    show(objs, hair=True)
    m = shoot(co, os.path.join(out, '_f_q45.png'), tgt, 40, 0.50, (440, 500))
    s = Image.open(SHEET).convert('RGB').crop(COL_Q45)
    row = tile_row([s, flat(m)], labels=['sheet 斜め', 'model, hair on (40 deg)'])
    row.save(os.path.join(out, 'face-sheet-q45.jpg'), quality=90)


def turn(co, objs, zn, out, name='face-turn.jpg', label=''):
    tgt = (0.0, -(zn - 0.17), 2.41)
    rows = []
    for hair in (False, True):
        show(objs, hair=hair)
        tiles = [flat(shoot(co, os.path.join(out, f'_t_{yaw}.png'), tgt, yaw, 0.62, (380, 440)))
                 for yaw in (0, 45, 90, -45, -90, 180)]
        rows.append(tile_row(tiles, h=380, labels=[f'{label}{"hair on" if hair else "hair off"} {v}'
                                                   for v in ('front', '45 L', '90 L', '45 R', '90 R', 'back')]))
    img = stack(rows)
    img.save(os.path.join(out, name), quality=90)
    return img


def detail(co, objs, zn, out):
    sheet = Image.open(SHEET).convert('RGB')
    show(objs, hair=False)
    eye_x = SF.EYE['x'] * SF.S
    shots = {
        'eye': ((eye_x, 0.0, SF.CHIN + (SF.ROW_CHIN - SF.EYE['row']) * SF.S), 0.075, (600, 340)),
        'nose': ((0.0, 0.0, SF.CHIN + (SF.ROW_CHIN - 238) * SF.S), 0.060, (420, 340)),
        'mouth': ((0.0, 0.0, SF.CHIN + (SF.ROW_CHIN - 256) * SF.S), 0.060, (480, 340)),
    }
    rows = []
    for k_, (tgt, ortho, res) in shots.items():
        m = flat(shoot(co, os.path.join(out, f'_d_{k_}.png'), tgt, 0, ortho, res))
        ms = flat(shoot(co, os.path.join(out, f'_d_{k_}_s.png'), (tgt[0], -(zn - 0.04), tgt[2]), 60, ortho, res))
        rows.append(tile_row([sheet.crop(DETAIL[k_]), m, ms], h=300,
                             labels=[f'sheet {k_}', 'model front', 'model 60 deg']))
    # the sheet's own front face at the same framing
    face = sheet.crop((476, 200, 552, 268))
    show(objs, hair=False)
    mf = flat(shoot(co, os.path.join(out, '_d_face.png'), (0.0, 0.0, SF.CHIN + (SF.ROW_CHIN - 236) * SF.S), 0,
                    0.27, (440, 390)))
    rows.append(tile_row([face, mf], h=300, labels=['sheet 正面 (face)', 'model front, hair off']))
    stack(rows).save(os.path.join(out, 'face-detail.jpg'), quality=90)


def mouth_views(co, objs, zn, out, label=''):
    """the mouth close up from 60 R, 45 R, the front, 45 L and 60 L, hair off and on"""
    tgt = (0.0, -(zn - 0.04), SF.CHIN + (SF.ROW_CHIN - 256) * SF.S)
    yaws = (-60, -45, 0, 45, 60)
    rows = []
    for hair in (False, True):
        show(objs, hair=hair)
        tiles = [flat(shoot(co, os.path.join(out, f'_m_{y}.png'), tgt, y, 0.078, (420, 300))) for y in yaws]
        rows.append(tile_row(tiles, h=240, labels=[f'{label}{"hair on" if hair else "hair off"} {v}'
                                                   for v in ('60 R', '45 R', 'front', '45 L', '60 L')]))
    return stack(rows)


def ingame(co, objs, zn, out):
    # the game camera frames the whole 2.69 m figure in about 330 of 390 px: the head (0.43 m with hair) is ~55 px
    tgt = (0.0, -(zn - 0.15), 2.40)
    show(objs, hair=True)
    tiles = []
    for yaw in (0, 40):
        im = flat(shoot(co, os.path.join(out, f'_g_{yaw}.png'), tgt, yaw, 0.62, (68, 78)))
        tiles.append(im.resize((im.width * 4, im.height * 4), Image.NEAREST))
    tile_row(tiles, h=312, labels=['in-game size, front (x4)', '40 deg (x4)']).save(
        os.path.join(out, 'face-ingame-scale.jpg'), quality=90)


def main():
    a = args()
    os.makedirs(a['out'], exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    co = setup_render((400, 400))
    col, objs = load(a['head'], 'after')
    head = objs['Head']
    # three z of the designed nose tip (the build's placement), else the mesh's front-most point
    zn = head.get('sf_nose_z') or -min((head.matrix_world @ v.co).y for v in head.data.vertices)
    report = {'zn': round(zn, 4), 'm_per_px': SF.S}
    if a['turn-only']:
        after = turn(co, objs, zn, a['out'])
        if a['before']:
            col.hide_render = True
            bcol, bobjs = load(a['before'], 'before')
            for o in objs.values():
                o.hide_render = True
            before = turn(co, bobjs, zn, a['out'], name='_before-turn.jpg', label=a['before-label'] + ', ')
            stack([before, after]).save(os.path.join(a['out'], 'face-before-after.jpg'), quality=88)
        for f in os.listdir(a['out']):
            if f.startswith('_') and f.endswith('.png'):
                os.remove(os.path.join(a['out'], f))
        return
    sheet_views(co, objs, zn, a['out'], report)
    eline(co, objs, zn, a['out'], report)
    eye_spacing(co, objs, zn, a['out'], report)
    q45(co, objs, zn, a['out'])
    after = turn(co, objs, zn, a['out'])
    detail(co, objs, zn, a['out'])
    mouth_after = mouth_views(co, objs, zn, a['out'])
    mouth_after.save(os.path.join(a['out'], 'face-mouth.jpg'), quality=90)
    ingame(co, objs, zn, a['out'])
    if a['before']:
        col.hide_render = True
        bcol, bobjs = load(a['before'], 'before')
        for o in objs.values():
            o.hide_render = True
        before = turn(co, bobjs, zn, a['out'], name='_before-turn.jpg', label=a['before-label'] + ', ')
        stack([before, after]).save(os.path.join(a['out'], 'face-before-after.jpg'), quality=88)
        mouth_before = mouth_views(co, bobjs, zn, a['out'], label=a['before-label'] + ', ')
        stack([mouth_before, mouth_after]).save(os.path.join(a['out'], 'face-mouth-before-after.jpg'), quality=88)
    json.dump(report, open(os.path.join(a['out'], 'face-review.json'), 'w'), indent=1)
    for f in os.listdir(a['out']):
        if f.startswith('_') and f.endswith('.png'):
            os.remove(os.path.join(a['out'], f))
    log('done', a['out'])


main()
