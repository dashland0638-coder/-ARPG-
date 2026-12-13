"""CHARACTER-REBUILD-003 stage 1: the reference scene for the swordsman costume rebuild.

Builds a work .blend (never exported) with
  - the 4 turnaround views of swordsman-sheet-3 as image planes, scaled and placed so the sheet's soles sit on the ground
    and the sheet's chin sits on the game chin (2.035): the costume lives between the chin and the soles, so this is
    the alignment the costume is judged on. The sheet head is drawn smaller than the 5-head game head (about 5.6 heads
    with the hair); the game keeps its 5-head head (Human Decision), so the head is NOT matched to the sheet.
  - the shipping model (v4) for comparison, and white_mesh_4 remapped piecewise in height (ground / crotch / neck) onto
    the game body as a display-only shape reference (hidden from export, never shipped).
and writes the stage-1 gate images and numbers:
  - <img>/stage1-g1-sheet-vs-v4-<view>.jpg : the sheet view and the v4 render at the same scale, joint-height guides
  - <img>/stage1-g1-wm4-remap.jpg          : the remapped wm4 next to the sheet front
  - <img>/stage1-g2-reference.json         : widths per height band of the sheet silhouette, v4 and remapped wm4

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
SHEET = os.path.join(ROOT, 'art', 'characters', '_concept', 'swordsman-sheet-3.png')
WM4 = os.path.join(ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_4.glb')
WORK = os.path.join(ROOT, 'art', 'characters', 'warrior', 'rebuild')
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-003')
CHIN_Z = 2.035                     # game chin (build_trial.GAME_HEAD)
# joint heights of SF_Humanoid_L1 (three y == Blender z), drawn as guides
JOINTS = {'ankle': 0.08, 'knee': 0.582, 'hip': 1.157, 'waist': 1.327, 'elbow': 1.508, 'shoulder': 1.926,
          'chin': CHIN_Z, 'head top': G.GAME_HEIGHT}
# sheet-3 turnaround, full-resolution px. x range of each figure, the background gaps either side, and the camera yaw
# that matches the drawing (yaw 90 = camera on +X: the face points to screen left, as drawn). chin: read off the
# 2x zoom of the heads; the back view has no visible chin, it takes the mean of the others.
VIEWS = {
    'front': {'x': (75, 250), 'gaps': (66, 252), 'yaw': 0, 'chin': 152},
    'q30':   {'x': (252, 415), 'gaps': (252, 417), 'yaw': 30, 'chin': 152},
    'side':  {'x': (417, 556), 'gaps': (417, 557), 'yaw': 90, 'chin': 150},
    'back':  {'x': (557, 728), 'gaps': (557, 730), 'yaw': 180, 'chin': None},
}
BANDS = {'shoulder': (1.85, 1.95), 'chest': (1.6, 1.7), 'waist': (1.3, 1.4), 'hip': (1.1, 1.2), 'hem': (0.9, 1.0),
         'thigh': (0.8, 0.9), 'knee': (0.55, 0.62), 'calf': (0.3, 0.4), 'ankle': (0.1, 0.18)}


def sheet_masks():
    """per view: figure mask (column runs per row) by colour distance from the row's background, sole row, top row"""
    from PIL import Image
    im = Image.open(SHEET).convert('RGB')
    px = im.load()
    out = {}
    for name, v in VIEWS.items():
        (x0, x1), (g0, g1) = v['x'], v['gaps']
        rows = {}
        for y in range(80, 480):
            a, b = px[g0, y], px[g1, y]
            on = []
            for x in range(x0, x1):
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
        dark = [y for y in ys if sum(1 for x in range(x0, x1) if sum(px[x, y]) / 3 < 45) >= 8]
        sole = dark[-1] if dark and dark[-1] > 440 else None
        top = next(y for y in ys if sum(1 for x in range(x0, x1) if px[x, y][0] - px[x, y][2] > 12) >= 4)
        out[name] = {'rows': rows, 'sole': sole, 'top': top}
    chins = [v['chin'] for v in VIEWS.values() if v['chin']]
    known = [out[n]['sole'] for n in out if out[n]['sole']]
    for n in out:                          # the back view's soles are lit (not dark): the mean of the others
        out[n]['sole'] = out[n]['sole'] or round(sum(known) / len(known))
    soles = [out[n]['sole'] for n in out]
    for name, v in VIEWS.items():
        chin = v['chin'] or sum(chins) / len(chins)
        out[name]['chin'] = chin
        out[name]['px_per_m'] = (out[name]['sole'] - chin) / CHIN_Z
    out['_soles'] = soles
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


def image_plane(name, img_path, crop_px, px_per_m, sole_px, yaw, offset):
    """the sheet crop as a textured plane standing on the ground, facing the camera of that view, pushed back by
    offset (m) along the view so it sits behind the model"""
    from PIL import Image
    x0, y0, x1, y1 = crop_px
    tmp = os.path.join(WORK, f'ref_{name}.png')
    Image.open(SHEET).convert('RGB').crop(crop_px).save(tmp)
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


def compose(sheet_im, m, view, render_png, out_jpg, label):
    from PIL import Image, ImageDraw
    s = 2.0                                              # sheet upscale for the comparison
    ppm = m['px_per_m'] * s
    x0, x1 = VIEWS[view]['gaps']
    top_px = max(80, m["top"] - 12)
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
    for name, z in JOINTS.items():
        y = ground - z * ppm
        d.line((0, y, W, y), fill=(230, 80, 60) if name in ('chin', 'head top') else (90, 160, 230), width=1)
        d.text((crop.width + 8, y - 12), f'{name} {z:.2f}', fill=(220, 220, 220))
    d.text((6, H + 8), f'sheet-3 {view} (sole/chin aligned)', fill=(240, 240, 240))
    d.text((rx, H + 8), label, fill=(240, 240, 240))
    can.save(out_jpg, quality=82)


def main(argv):
    img_dir = argv[argv.index('--img') + 1] if '--img' in argv else IMG
    blend = argv[argv.index('--blend') + 1] if '--blend' in argv else os.path.join(WORK, 'reference.blend')
    for p in (img_dir, os.path.dirname(blend)):
        os.makedirs(G.guard(p), exist_ok=True)
    G.guard(blend)
    G.reset()
    masks, sheet_im = sheet_masks()
    soles = masks.pop('_soles')
    res = {'sheet': {'file': os.path.relpath(SHEET, ROOT), 'soles_px': soles,
                     'views': {n: {'sole_px': m['sole'], 'chin_px': m['chin'], 'top_px': m['top'],
                                   'px_per_m': round(m['px_per_m'], 2),
                                   'top_of_hair_m': round((m['sole'] - m['top']) / m['px_per_m'], 3),
                                   'head_units_with_hair': round((m['sole'] - m['top']) / (m['chin'] - m['top'] + 1e-9), 2)
                                   if n != 'back' else None}
                               for n, m in masks.items()}}}
    res['sheet_widths_front'] = sheet_widths(masks['front'])
    res['sheet_depths_side'] = sheet_widths(masks['side'])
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
    v4_crotch = crotch_z(body, 0.7)
    v4_neck = neck_z(body, 1.9, 2.35)
    res['v4_anchors'] = {'crotch': round(v4_crotch, 3), 'neck': round(v4_neck, 3)}
    sc, cam = setup_render((400, 800))
    tmp = os.path.join(WORK, 'tmp_render.png')
    for view, v in VIEWS.items():
        m = masks[view]
        render_view(sc, cam, v['yaw'], m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12,
                    width=(v['gaps'][1] - v['gaps'][0]) / m['px_per_m'])
        compose(sheet_im, m, view, tmp, os.path.join(img_dir, f'stage1-g1-sheet-vs-v4-{view}.jpg'), 'v4 (shipping, game rig)')
        image_plane(f'REF_sheet3_{view}', SHEET, (v['gaps'][0], 70, v['gaps'][1], m['sole'] + 4), m['px_per_m'],
                    m['sole'], v['yaw'], 0.9)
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
    remap_heights(wm, [0.0, w_crotch, w_neck + 0.02], [0.0, v4_crotch, v4_neck + 0.02])
    # x/y take the height scale of the upper body (crotch -> neck), so the torso keeps its own aspect
    k = (v4_neck - v4_crotch) / (w_neck - w_crotch)
    for vtx in wm.data.vertices:
        vtx.co.x *= k
        vtx.co.y *= k
    wm.data.update()
    res['wm4_xy_scale'] = round(k, 3)
    res['wm4_widths_front'] = mesh_widths([wm], 'x')
    res['wm4_depths_side'] = mesh_widths([wm], 'y')
    wm.name = 'REF_wm4_remapped'
    mat = G.clay('wm4_clay', (0.55, 0.62, 0.7, 1))
    wm.data.materials.clear()
    wm.data.materials.append(mat)
    m = masks['front']
    render_view(sc, cam, 0, m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12, width=1.6)
    compose(sheet_im, m, 'front', tmp, os.path.join(img_dir, 'stage1-g1-wm4-remap-front.jpg'),
            'white_mesh_4 remapped (display only)')
    m = masks['side']
    render_view(sc, cam, 90, m['px_per_m'] * 2.0, tmp, height=G.GAME_HEIGHT * 1.12, width=1.6)
    compose(sheet_im, m, 'side', tmp, os.path.join(img_dir, 'stage1-g1-wm4-remap-side.jpg'),
            'white_mesh_4 remapped (display only)')
    wm.hide_render = True
    root.hide_render = False
    os.remove(tmp)
    # ratios against the sheet (sheet / v4): > 1 means the sheet is wider there
    res['ratio_sheet_over_v4_front'] = {b: (round(res['sheet_widths_front'][b] / res['v4_widths_front'][b], 2)
                                            if res['sheet_widths_front'][b] and res['v4_widths_front'][b] else None)
                                        for b in BANDS}
    res['ratio_sheet_over_v4_side'] = {b: (round(res['sheet_depths_side'][b] / res['v4_depths_side'][b], 2)
                                           if res['sheet_depths_side'][b] and res['v4_depths_side'][b] else None)
                                       for b in BANDS}
    with open(os.path.join(img_dir, 'stage1-g2-reference.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    print('[reference]', json.dumps({k: res[k] for k in ('v4_anchors', 'wm4_anchors_before', 'wm4_xy_scale',
                                                          'ratio_sheet_over_v4_front', 'ratio_sheet_over_v4_side')}),
          flush=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
