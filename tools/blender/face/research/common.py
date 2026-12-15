"""Shared helpers for the face-method research (CHARACTER-REBUILD-003-B). Research only: nothing here is shipped.

Outputs go to art/characters/warrior/head/work/research/ (git-ignored) and report images to
.ai/reports/img/CHARACTER-REBUILD-003-B/. The hand-off original is only read (face_work.open_blend).
Run with the bpy venv:  $PY tools/blender/face/research/<script>.py </dev/null
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))          # tools/blender/face -> face_work
import face_work as fw                              # noqa: E402

ROOT = fw.ROOT
OUT = os.path.join(fw.DEFAULT_WORK, 'research')
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-003-B')
SHEET3 = os.path.join(ROOT, 'art', 'characters', '_concept', 'swordsman-sheet-3.png')
LANDMARKS = os.path.join(HERE, 'sheet3_landmarks.json')
WM5 = os.path.join(ROOT, 'art', 'characters', 'warrior', 'external', 'originals', 'white_mesh_5.glb')
RES = 480
VIEWS3 = ('front', 'r45', 'r90')


def out(*p):
    path = os.path.join(OUT, *p)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return fw.guard_write(path)


def load_landmarks():
    with open(LANDMARKS) as f:
        return json.load(f)


# ------------------------------------------------------------------ sheet 3 reference -> Blender coordinates

def head_frame(objs):
    """top / menton z and height of the current Head (the 5-head contract keeps these)"""
    mn, mx = fw._bbox(objs['Head'])
    return mx.z, mn.z, mx.z - mn.z


def ref_to_blender(L, top_z, height):
    """sheet-3 pixel landmarks -> Blender metres. Vertical: normalised by each panel's own top..menton.
    Front x: about the panel's centre line. Side y: about the ear centre, which is put on the current ear centre."""
    f, s = L['front'], L['side']
    fh = f['menton_y'] - f['top_y']
    sh = s['menton_y'] - s['top_y']
    zf = lambda py: top_z - (py - f['top_y']) / fh * height
    zs = lambda py: top_z - (py - s['top_y']) / sh * height
    xf = lambda dx: dx / fh * height
    ys = lambda px: L['align']['ear_centre_y_m'] + (px - s['ear_centre_x']) / sh * height
    R = {
        'width': [(zf(py), xf(h)) for py, h in f['half_width']],
        'front': [(zs(py), ys(px)) for py, px in s['front_profile']],
        'back': [(zs(py), ys(px)) for py, px in s['back_profile']],
        'eye': (xf(f['eye_centre_dx']), zf(f['eye_centre_y'])),
        'eye_w': xf(f['eye_width']), 'eye_h': xf(f['eye_height']),
        'mouth_z': zf(f['mouth_y']), 'mouth_half': xf(f['mouth_half_width']),
        'nose_tip': (ys(s['nose_tip'][1]), zs(s['nose_tip'][0])),
        'subnasale': (ys(s['subnasale'][1]), zs(s['subnasale'][0])),
        'upper_lip': (ys(s['upper_lip'][1]), zs(s['upper_lip'][0])),
        'chin_point': (ys(s['chin_point'][1]), zs(s['chin_point'][0])),
        'nasion': (ys(s['nasion'][1]), zs(s['nasion'][0])),
    }
    return R


def ref_panel_placement(L, which, top_z, height, res=RES):
    """where the sheet-3 panel crop lands in a face_work ortho render (front / r90) -> (crop box, paste box)"""
    p = L[which]
    ph = p['menton_y'] - p['top_y']
    m_per_px = height / ph
    cx, cy = fw.FRAME_CENTRE[0], fw.FRAME_CENTRE[1]
    cz = fw.FRAME_CENTRE[2]
    half = fw.ORTHO_SCALE / 2
    # sheet pixel -> world (u, z); u = x for front, u = y for r90 (camera on +X: +Y is image right)
    if which == 'front':
        u_of = lambda px: (px - p['centre_x']) * m_per_px
        u0 = cx
    else:
        u_of = lambda px: L['align']['ear_centre_y_m'] + (px - p['ear_centre_x']) * m_per_px
        u0 = cy
    z_of = lambda py: top_z - (py - p['top_y']) * m_per_px
    box = p['panel_box']
    to_img = lambda u, z: ((u - u0 + half) / (2 * half) * res, (cz + half - z) / (2 * half) * res)
    a = to_img(u_of(box[0]), z_of(box[1]))
    b = to_img(u_of(box[2]), z_of(box[3]))
    return box, (a, b)


# ------------------------------------------------------------------ rendering

def render_open_scene(out_dir, views=VIEWS3, hair=False, res=RES, samples=12, hide=()):
    """render the currently open scene with face_work's cameras / lights (clay, ortho)"""
    import bpy
    os.makedirs(fw.guard_write(out_dir), exist_ok=True)
    sc = fw.setup_render(samples, res, 'clay', hair)
    for n in hide:
        ob = bpy.data.objects.get(n)
        if ob is not None:
            ob.hide_render = True
    files = {}
    for name in views:
        sc.camera = bpy.data.objects['CAM_' + name]
        f = os.path.join(out_dir, name + '.png')
        sc.render.filepath = fw.guard_write(f)
        bpy.ops.render.render(write_still=True)
        files[name] = f
    return files


def save_json(path, data):
    with open(fw.guard_write(path) if path.startswith(fw.WORK) else path, 'w') as f:
        json.dump(data, f, indent=1, ensure_ascii=False)


def strip_profile(m):
    return {k: v for k, v in m.items() if not k.startswith('_') and k not in ('parts',)}


def clay_material():
    import bpy
    clay = bpy.data.materials.get('FACE_CHECK_clay') or bpy.data.materials.new('FACE_CHECK_clay')
    clay.use_nodes = True
    bsdf = clay.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.62, 0.6, 0.58, 1)
    bsdf.inputs['Roughness'].default_value = 0.55
    return clay


def wire_material():
    """dark material for the true polygon edges (a Wireframe-modifier copy; Cycles' Wireframe node would show
    the render triangulation instead of the quads)"""
    import bpy
    m = bpy.data.materials.get('RESEARCH_wire') or bpy.data.materials.new('RESEARCH_wire')
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.02, 0.04, 0.12, 1)
    bsdf.inputs['Roughness'].default_value = 0.9
    return m


def render_wire(out_dir, names, views=VIEWS3, res=RES):
    """render only the named meshes in clay with their real edges drawn (hair hidden)"""
    import bpy
    os.makedirs(fw.guard_write(out_dir), exist_ok=True)
    sc = fw.setup_render(8, res, 'clay', False)
    clay, wm = clay_material(), wire_material()
    for ob in list(bpy.data.objects):
        if ob.type == 'MESH':
            ob.hide_render = ob.name not in names
            if ob.name in names:
                ob.data.materials.clear()
                ob.data.materials.append(clay)
                w = ob.copy()
                w.data = ob.data.copy()
                w.name = ob.name + '_wire'
                for c in ob.users_collection:
                    c.objects.link(w)
                w.data.materials.clear()
                w.data.materials.append(wm)
                mod = w.modifiers.new('wire', 'WIREFRAME')
                mod.thickness = 0.0012
                mod.use_relative_offset = False
                mod.offset = 1.0
                w.hide_render = False
    files = {}
    for name in views:
        sc.camera = bpy.data.objects['CAM_' + name]
        f = os.path.join(out_dir, name + '.png')
        sc.render.filepath = fw.guard_write(f)
        bpy.ops.render.render(write_still=True)
        files[name] = f
    return files
