"""CHARACTER-REBUILD-004-A: find the body parts of an external (single-mesh, unrigged) GLB from its real geometry.

The GLB is read-only (art/characters/warrior/external/originals). It is fitted to the game height (2.64, sole on the
ground, centred) and cut into horizontal sections every SLICE m (the first 4 mm above the sole). Each section is
traced into closed contours (face / plane intersections joined through the shared edges). The landmarks follow a
chain of sections from a place where the part is unambiguous (analyse_body):
  - legs: from the soles up, a left and a right top-level contour beside x = 0 (|centre| < 0.3, >= 20 edges);
    legs_separate_up_to is the last section where both exist (the crotch itself is hidden under the coat);
  - hands: the largest rise of the outer width over 4 cm, searched between 40 % and 70 % of the height;
  - arms: from the hands up, a contour on each side outside ARM_X that does not span x = 0;
  - neck: the narrowest central contour between 80 % and 95 % of the height; head = above it;
  - chin_estimate: the first head section whose front comes within 15 % of the head depth of the frontmost point.
    On a hooded / high-collared figure this is usually the section right above the neck, so it is an estimate
    (stored with chin_uncertainty_m), not a measured jaw line.
Faces cut by a contour are labelled: head_and_hair (above the neck), neck, lower_leg (the leg contours, the toe /
heel loops below 0.2 m and small strap loops beside a leg), arm, hanging_front / hanging_back (small contours beside
the legs, |x| > 0.38, split by their depth: the sword in front, the mantle tail behind), outer_wear (everything
else: coat / mantle / gear, the outermost surface). The other faces take the part of a neighbour (flood fill).
What the geometry cannot tell apart is reported as not_determinable, not guessed: on a single closed surface the hair
and the face / skull are one surface, and the torso under a coat is not modelled at all.

For a head-only GLB (a bust, --bust): the loose parts (islands) are listed, and the midline profile is read with rays
from the front (chin / nose / bangs / hair-mass lines, see analyse_bust); the image marks those lines and the profile.

Writes <out>/<name>-parts.json and <out>/<name>-parts.jpg (front / side / back, faces coloured by part).
  PY tools/blender/external/glb_parts.py PATH [--bust] [--out DIR] </dev/null"""
import json
import math
import os
import sys
from collections import defaultdict, deque

import bpy
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import glb_import_test as G   # noqa: E402

SLICE = 0.01
COLOURS = {'head_and_hair': (0.95, 0.72, 0.45), 'head': (0.95, 0.72, 0.45), 'hair': (0.45, 0.25, 0.12),
           'neck': (0.9, 0.3, 0.3), 'arm': (0.95, 0.85, 0.2), 'outer_wear': (0.35, 0.5, 0.75),
           'lower_leg': (0.3, 0.7, 0.4), 'hanging_front': (0.75, 0.25, 0.75), 'hanging_back': (0.95, 0.5, 0.2), 'unknown': (0.55, 0.55, 0.55)}


def load(path):
    G.reset()
    root, meshes = G.import_glb(path, os.path.basename(path))
    G.fit(root, meshes)
    ob = meshes[0]
    bm = bmesh.new()
    dg = bpy.context.evaluated_depsgraph_get()
    bm.from_object(ob.evaluated_get(dg), dg)
    bm.transform(ob.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    return ob, bm


def section(bm, z, edges_by_slice):
    """closed contours of the section at height z: list of dicts (edge keys, points, bbox)"""
    pts = {}
    for e in edges_by_slice:
        a, b = e.verts[0].co, e.verts[1].co
        if (a.z - z) * (b.z - z) < 0:
            t = (z - a.z) / (b.z - a.z)
            pts[e.index] = (a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
    parent = {k: k for k in pts}

    def find(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k
    faces = set()
    for k in pts:
        for f in bm.edges[k].link_faces:
            cut = [e.index for e in f.edges if e.index in pts]
            if len(cut) == 2:
                ra, rb = find(cut[0]), find(cut[1])
                if ra != rb:
                    parent[ra] = rb
                faces.add(f.index)
    groups = defaultdict(list)
    for k in pts:
        groups[find(k)].append(k)
    loops = []
    for ks in groups.values():
        if len(ks) < 6:
            continue
        xs = [pts[k][0] for k in ks]
        ys = [pts[k][1] for k in ks]
        loops.append({'edges': set(ks), 'x0': min(xs), 'x1': max(xs), 'y0': min(ys), 'y1': max(ys),
                      'cx': sum(xs) / len(xs), 'n': len(ks)})
    return loops


def inside(a, b):
    """bbox of loop a inside bbox of loop b"""
    return a['x0'] > b['x0'] and a['x1'] < b['x1'] and a['y0'] > b['y0'] and a['y1'] < b['y1']


def near(a, b, pad):
    """bbox of loop a within bbox of loop b grown by pad"""
    return (a['x0'] > b['x0'] - pad and a['x1'] < b['x1'] + pad and a['y0'] > b['y0'] - pad and a['y1'] < b['y1'] + pad)


def chain(prof, i0, step, pred, gap=3):
    """from section i0, walk by step while pred(section) holds (up to gap misses); returns the last index that held"""
    last, miss, i = None, 0, i0
    while 0 <= i < len(prof):
        if pred(prof[i]):
            last, miss = i, 0
        else:
            miss += 1
            if miss > gap:
                break
        i += step
    return last


def analyse_body(bm):
    """landmarks from the section contours (see the module doc). Each rule follows a chain of sections from a place
    where the part is unambiguous (the soles, the hands, the narrowest neck), so loose loops of coat panels, pouches
    and the sword elsewhere do not start a part."""
    zs = [v.co.z for v in bm.verts]
    z0, z1 = min(zs), max(zs)
    H = z1 - z0
    n = int(H / SLICE)
    band = defaultdict(list)
    for e in bm.edges:
        a, b = sorted((e.verts[0].co.z, e.verts[1].co.z))
        for i in range(max(0, int((a - z0) / SLICE)), min(n, int((b - z0) / SLICE) + 1)):
            band[i].append(e)
    prof = []
    # the first section 4 mm above the sole (the sole's own faces are then cut too, and not flooded from above)
    for i, z in [(0, z0 + 0.004)] + [(i, z0 + i * SLICE + 1e-5) for i in range(1, n)]:
        loops = section(bm, z, band[i])
        top = [l for l in loops if not any(inside(l, o) for o in loops if o is not l)]
        central = sorted([l for l in top if l['x0'] < 0 < l['x1']], key=lambda l: -(l['x1'] - l['x0']))
        prof.append({'z': z, 'loops': loops, 'top': top, 'central': central})

    # legs: from the soles up, a left and a right top-level loop beside x = 0 (|centre| < 0.3, real size)
    def leg_pair(p):
        L = [l for l in p['top'] if l['x1'] < 0.02 and -0.3 < l['cx'] < -0.03 and l['n'] >= 20]
        R = [l for l in p['top'] if l['x0'] > -0.02 and 0.03 < l['cx'] < 0.3 and l['n'] >= 20]
        return (max(L, key=lambda l: l['n']), max(R, key=lambda l: l['n'])) if L and R else None
    i_leg = chain(prof, 0, 1, lambda p: leg_pair(p) is not None)
    legs_top = prof[i_leg]['z'] if i_leg is not None else None

    # hands: going up from the legs, the outer width jumps where the hanging hands start (largest rise over 4 cm,
    # searched between 40 % and 70 % of the height)
    def outer_w(p):
        return (max(l['x1'] for l in p['top']) - min(l['x0'] for l in p['top'])) if p['top'] else 0.0
    rises = [(outer_w(prof[k + 4]) - outer_w(prof[k]), k + 4) for k in range(len(prof) - 4)
             if z0 + 0.4 * H < prof[k]['z'] < z0 + 0.7 * H]
    i_hand = max(rises)[1] if rises else None
    hand_low = prof[i_hand]['z'] if i_hand is not None else None
    # arms: from the hands up, a loop on each side that does not span x = 0 and lies outside ARM_X
    ARM_X = 0.27

    def arm_side(p):
        return ([l for l in p['top'] if l['x1'] < -ARM_X + 0.08 and l['cx'] < -ARM_X],
                [l for l in p['top'] if l['x0'] > ARM_X - 0.08 and l['cx'] > ARM_X])
    i_arm = chain(prof, i_hand, 1, lambda p: all(arm_side(p))) if i_hand is not None else None
    arm_top = prof[i_arm]['z'] if i_arm is not None else None

    # neck: the narrowest central loop between 80 % and 95 % of the height; the head is above it
    cands = [(p['central'][0]['x1'] - p['central'][0]['x0'], k) for k, p in enumerate(prof)
             if z0 + 0.8 * H < p['z'] < z0 + 0.95 * H and p['central']]
    neck_w, i_neck = min(cands) if cands else (None, None)
    neck = prof[i_neck]['z'] if i_neck is not None else None
    head = [p for p in prof if neck and p['z'] > neck and p['central']]
    lm = {'sole': z0, 'top': z1, 'legs_separate_up_to': legs_top, 'hand_low': hand_low, 'arm_free_up_to': arm_top,
          'neck': neck, 'neck_width': neck_w}
    if head:
        # chin: the lowest head section whose front (Blender -y) reaches within 15 % of the head depth of the
        # frontmost point (the jaw line comes forward to the face)
        front = min(p['central'][0]['y0'] for p in head)
        back_ = max(p['central'][0]['y1'] for p in head)
        chin = next((p['z'] for p in head if p['central'][0]['y0'] <= front + 0.15 * (back_ - front)), None)
        lm['chin_estimate'] = chin
        lm['chin_uncertainty_m'] = 0.03
        # the collar top: the largest drop of the central width going up, within 10 cm below to 5 cm above the neck
        # (the collar ends and the neck / face starts). Recorded because the chin sits inside the collar
        cw = [(p['z'], p['central'][0]['x1'] - p['central'][0]['x0']) for p in prof
              if neck - 0.1 <= p['z'] <= neck + 0.05 and p['central']]
        drops = [(cw[k][1] - cw[k + 1][1], cw[k][0]) for k in range(len(cw) - 1)]
        if drops:
            d, zc = max(drops)
            lm['collar_top'] = zc
            lm['collar_width_drop'] = d
        lm['head_width'] = max(p['central'][0]['x1'] - p['central'][0]['x0'] for p in head)
        lm['head_depth'] = back_ - front
    # the outer silhouette per height (all top-level loops: coat, arms, sword included)
    widths = []
    for p in prof[::2]:
        if p['top']:
            widths.append({'z': round(p['z'], 3),
                           'x0': round(min(l['x0'] for l in p['top']), 3), 'x1': round(max(l['x1'] for l in p['top']), 3),
                           'y0': round(min(l['y0'] for l in p['top']), 3), 'y1': round(max(l['y1'] for l in p['top']), 3),
                           'loops': len(p['top'])})
    # per-leg width / depth (the visible lower legs)
    legw = []
    for p in prof[:(i_leg or -1) + 1:2]:
        lp = leg_pair(p)
        if lp:
            legw.append({'z': round(p['z'], 3), 'w': round((lp[0]['x1'] - lp[0]['x0'] + lp[1]['x1'] - lp[1]['x0']) / 2, 3),
                         'd': round((lp[0]['y1'] - lp[0]['y0'] + lp[1]['y1'] - lp[1]['y0']) / 2, 3),
                         'gap': round(lp[1]['x0'] - lp[0]['x1'], 3)})
    # label the faces: each rule names only what the geometry shows
    label = {}
    for k, p in enumerate(prof):
        z = p['z']
        lp = leg_pair(p) if (i_leg is not None and k <= i_leg) else None
        L, R = arm_side(p) if (i_hand is not None and i_arm is not None and i_hand <= k <= i_arm) else ([], [])
        for l in p['loops']:
            if neck and z > neck + 0.01:
                part = 'head_and_hair'
            elif neck and z > neck - 0.03:
                part = 'neck'
            elif lp and (l in lp or (z < 0.2 and abs(l['cx']) < 0.45) or
                         (l['n'] < 40 and any(near(l, g, 0.03) for g in lp))):
                part = 'lower_leg'      # incl. the toe / heel loops near the ground and small strap / buckle loops
            elif l in L or l in R:
                part = 'arm'
            elif legs_top and z <= legs_top and (l['x0'] > 0.38 or l['x1'] < -0.38) and l['n'] < 40:
                # small loops hanging beside the legs: the sword tip in front, the mantle tail behind
                part = 'hanging_front' if (l['y0'] + l['y1']) / 2 < 0 else 'hanging_back'
            else:
                part = 'outer_wear'     # coat / mantle / gear: the outermost surface; no torso is modelled under it
            for e in l['edges']:
                for f in bm.edges[e].link_faces:
                    label.setdefault(f.index, part)
    flood(bm, label)
    return lm, widths, legw, label, H


def flood(bm, label):
    q = deque(label)
    while q:
        i = q.popleft()
        for e in bm.faces[i].edges:
            for f in e.link_faces:
                if f.index not in label:
                    label[f.index] = label[i]
                    q.append(f.index)
    for f in bm.faces:
        label.setdefault(f.index, 'unknown')


def analyse_bust(bm):
    seen, islands = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        comp, q = [], deque([f])
        seen.add(f.index)
        while q:
            g = q.popleft()
            comp.append(g.index)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        q.append(h)
        islands.append(comp)
    # the nose tip: the frontmost vertex (Blender -y) in the middle 20 % of the width, 15-50 % of the height (the
    # bangs hang in front of the forehead higher up, and a bust's face sits low: the hair adds most of the height)
    zs = [v.co.z for v in bm.verts]
    z0, z1 = min(zs), max(zs)
    xs = [v.co.x for v in bm.verts]
    mid = [v for v in bm.verts if abs(v.co.x) < 0.1 * (max(xs) - min(xs)) and z0 + 0.15 * (z1 - z0) < v.co.z < z0 + 0.5 * (z1 - z0)]
    nose = min(mid, key=lambda v: v.co.y)
    head_isl = next(i for i, c in enumerate(islands) if any(nose in bm.faces[j].verts for j in c))
    label = {}
    for i, c in enumerate(islands):
        for j in c:
            label[j] = 'head' if i == head_isl else 'hair'
    sizes = sorted((len(c) for c in islands), reverse=True)
    # the face's midline profile, read from the visible surface: a ray from the front at x = 0 per 1 cm. Going up
    # from the base: the chin is where the hit first jumps forward by > 8 % of the height (from under the jaw onto
    # the chin); above it the bangs start where the hit jumps forward again by > 4 % (hair hangs in front of the
    # brow); the nose tip is the frontmost hit between the two. The ray from the side gives the face width.
    from mathutils.bvhtree import BVHTree
    H = z1 - z0
    tree = BVHTree.FromBMesh(bm)

    def hit(o, d):
        h = tree.ray_cast(Vector(o), Vector(d))
        return h[0]
    front = []
    for k in range(int(H / 0.01) + 1):
        z = z0 + k * 0.01
        h = hit((0, -10, z), (0, 1, 0))
        front.append((z, h.y if h else None))
    chin = bangs = nose = None
    for k in range(3, len(front)):
        (za, ya), (zb, yb) = front[k - 3], front[k]
        if ya is None or yb is None or zb < z0 + 0.05 * H:
            continue
        if chin is None and ya - yb > 0.08 * H:
            chin = zb
        elif chin is not None and zb > chin + 0.1 * H and ya - yb > 0.04 * H:
            bangs = za
            break
    if chin is not None and bangs is not None:
        nose_z, nose_y = min(((z, y) for z, y in front if chin <= z <= bangs and y is not None), key=lambda t: t[1])
        nose = nose_z

    def width_at(z):
        l, r = hit((-10, 0, z), (1, 0, 0)), hit((10, 0, z), (-1, 0, 0))
        return (r.x - l.x) if l and r else None
    # the hair mass top: the highest row still wider than half the widest row (the thin ahoge loops above it)
    wz = [(z, width_at(z)) for z, _ in front[::2]]
    wmax = max(w for _, w in wz if w)
    mass_top = max(z for z, w in wz if w and w > 0.5 * wmax)
    info = {'islands': len(islands), 'island_faces_top10': sizes[:10], 'head_island_faces': len(islands[head_isl]),
            'method': 'rays from the front / sides at the midline (the visible surface)',
            'chin_z': chin, 'nose_tip_z': nose, 'bangs_bottom_z': bangs, 'hair_mass_top_z': mass_top,
            'top_z': z1, 'note': 'one connected surface: the hair shells are joined to the skull and the neck; the '
                                 'top above hair_mass_top is thin ahoge loops'}
    if chin is not None:
        hh = mass_top - chin
        wn = width_at(nose) if nose else None
        info['head_height_chin_to_hair_mass_m'] = hh
        info['front_profile'] = [(round(z, 3), round(y, 4)) for z, y in front if y is not None]
        info['head_units'] = {'nose_above_chin': (nose - chin) / hh if nose else None,
                              'bangs_bottom_above_chin': (bangs - chin) / hh if bangs else None,
                              'width_at_nose_mid_depth (side rays at y = 0: the head width at the ears, hair included)': wn / hh if wn else None,
                              'widest_with_hair': wmax / hh}
        for kk, vv in list(info['head_units'].items()):
            info['head_units'][kk] = round(vv, 3) if vv is not None else None
    for kk in ('chin_z', 'nose_tip_z', 'bangs_bottom_z', 'hair_mass_top_z', 'top_z', 'head_height_chin_to_hair_mass_m'):
        if info.get(kk) is not None:
            info[kk] = round(info[kk], 3)
    return info, label


def render_parts(ob, bm, label, out, name, marks=None, profile=None):
    """marks: {name: z} lines drawn across the front / side tiles; profile: [(z, y)] drawn on the side tile"""
    me = bpy.data.meshes.new(name + '_parts')
    bm.to_mesh(me)
    mats = {}
    for part, rgb in COLOURS.items():
        m = bpy.data.materials.new('P_' + part)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = rgb + (1,)
        bsdf.inputs['Emission Color'].default_value = rgb + (1,)   # flat part colours that read under any light
        bsdf.inputs['Emission Strength'].default_value = 0.55
        me.materials.append(m)
        mats[part] = len(me.materials) - 1
    for p in me.polygons:
        p.material_index = mats[label.get(p.index, 'unknown')]
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            o.hide_render = True
    po = bpy.data.objects.new(name + '_parts', me)
    bpy.context.scene.collection.objects.link(po)
    sc, cam = G.setup_scene(12, (760, 760) if marks else (420, 760))   # a bust is as wide as it is tall
    from PIL import Image, ImageDraw
    tiles = []
    tmp = os.path.join(G.ROOT, 'art', 'characters', 'warrior', 'rebuild', '_parts_tmp.png')
    os.makedirs(os.path.dirname(tmp), exist_ok=True)
    zs = [v.co.z for v in me.vertices]
    h = max(zs) - min(zs)
    for view, yaw in (('front', 0), ('side', 90), ('back', 180)):
        G.aim(cam, yaw, (0, 0, min(zs) + h / 2), 8.0, h * 1.08)
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = Image.open(tmp).convert('RGB')
        dr = ImageDraw.Draw(im)
        dr.text((6, 6), f'{name} {view}', fill=(255, 255, 255))
        W, Hp = im.size
        ppm = Hp / (h * 1.08)                     # ortho spans the larger side: the height (or both, square)
        zc = min(zs) + h / 2

        def py(z):
            return Hp / 2 - (z - zc) * ppm
        if marks and view in ('front', 'side'):
            for k, (mk, z) in enumerate(marks.items()):
                if z is None:
                    continue
                col = [(255, 80, 80), (80, 220, 255), (255, 230, 60), (120, 255, 120)][k % 4]
                dr.line((0, py(z), W, py(z)), fill=col, width=2)
                dr.text((6, py(z) - 14), f'{mk} {z:.2f}', fill=col)
        if profile and view == 'side':           # yaw 90: the camera looks along -x, +y (back) is to the right
            pts = [(W / 2 + y * ppm, py(z)) for z, y in profile]
            dr.line(pts, fill=(255, 255, 255), width=2)
        tiles.append(im)
    w, hh = tiles[0].size
    sheet = Image.new('RGB', (w * 3, hh + 40), (30, 31, 36))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * w, 0))
    d = ImageDraw.Draw(sheet)
    used = sorted(set(label.values()))
    for i, part in enumerate(used):
        rgb = tuple(int(c * 255) for c in COLOURS[part])
        d.rectangle((8 + i * 150, hh + 12, 24 + i * 150, hh + 28), fill=rgb)
        d.text((28 + i * 150, hh + 14), part, fill=(230, 230, 230))
    sheet.save(os.path.join(out, f'{name}-parts.jpg'), quality=86)
    os.remove(tmp)


def main(argv):
    path = next(a for a in argv if a.endswith('.glb'))
    out = argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(G.ROOT, '.ai', 'reports', 'img',
                                                                              'CHARACTER-REBUILD-004')
    os.makedirs(G.guard(out), exist_ok=True)
    name = os.path.splitext(os.path.basename(path))[0]
    ob, bm = load(path)
    res = {'glb': os.path.relpath(path, G.ROOT), 'fitted_height_m': G.GAME_HEIGHT, 'faces': len(bm.faces)}
    if '--bust' in argv:
        info, label = analyse_bust(bm)
        res['bust'] = info
    else:
        lm, widths, legw, label, H = analyse_body(bm)
        res['landmarks_m'] = {k: (round(v, 3) if v is not None else None) for k, v in lm.items()}
        res['not_determinable'] = {
            'crotch': 'hidden under the coat: the legs are separate only up to legs_separate_up_to',
            'torso': 'no body surface under the coat (one closed outer surface)',
            'hair_vs_skull': 'one surface; the hairline is not a geometric boundary',
            'boot_vs_pants': 'one surface per leg; no material or crease marks the boot top (see leg_widths)'}
        res['widths'] = widths
        res['leg_widths'] = legw
    counts = defaultdict(int)
    ext = {}
    for fi, v in label.items():
        counts[v] += 1
        for vert in bm.faces[fi].verts:
            c = vert.co
            e = ext.setdefault(v, [c.x, c.x, c.y, c.y, c.z, c.z])
            e[0], e[1], e[2], e[3], e[4], e[5] = (min(e[0], c.x), max(e[1], c.x), min(e[2], c.y), max(e[3], c.y),
                                                  min(e[4], c.z), max(e[5], c.z))
    res['faces_per_part'] = dict(counts)
    # per part: x (left-right), y (Blender: -y = front), z (up) ranges, m
    res['part_extents_m'] = {k: {'x': [round(e[0], 3), round(e[1], 3)], 'y': [round(e[2], 3), round(e[3], 3)],
                                 'z': [round(e[4], 3), round(e[5], 3)]} for k, e in ext.items()}
    marks = profile = None
    if '--bust' in argv:
        b = res['bust']
        marks = {'chin': b.get('chin_z'), 'nose': b.get('nose_tip_z'), 'bangs': b.get('bangs_bottom_z'),
                 'hair mass top': b.get('hair_mass_top_z')}
        profile = b.get('front_profile')
    render_parts(ob, bm, label, out, name, marks, profile)
    with open(os.path.join(out, f'{name}-parts.json'), 'w') as f:
        json.dump(res, f, indent=1)
    print('[parts]', json.dumps({k: v for k, v in res.items() if k != 'widths'}), flush=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
