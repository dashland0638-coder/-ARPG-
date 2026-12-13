"""CHARACTER-REBUILD-004-A: the 3D volumes of white_mesh_4 as ring tables, the form the costume builder
(tools/blender/characters/warrior_costume.py: ring(y, rx, rzf, rzb, ...)) consumes.

This is how the real external mesh feeds the reconstruction: the builder keeps its own clean rings (topology, UVs,
skinning, LODs, layers), and the ring sizes come from the measured surface of wm4 instead of from tables read off the
drawing by eye. The sheet still decides the design (colours, parts, what is on top); wm4 gives the volumes the drawing
cannot show (depth, the back, the side).

Rays from outside toward the axis give the outermost surface per angle (24 angles, 0 deg = +x = the figure's left,
90 deg = front). The coat axis is the body axis: x = 0, y = axis_y = the mean of the neck section's centre and the
legs' centres (not the bounding-box centre, which the mantle's back drape pulls backward). Each leg's axis is its own
section centre (two re-centring passes, then the radii are measured again on the final centre); the leg measured is
the one on +x = the figure's left (left_leg). Heights are given three ways:
  wm4_z    wm4 fitted to 2.64 (sole 0)
  sheet_z  the sheet's frame B (hair top 2.64), through the piecewise-linear map of the landmarks both show:
           sole, legs seen apart, hands' lowest point / fingertip, chin, hair top
  t        position inside the span: coat rows 0 = chin .. 1 = legs seen apart; leg rows 0 = legs apart .. 1 = sole,
           so the rig frame (once the head size is decided) maps them without re-measuring
Rows from the arm part's lowest point (part_extents_m.arm.z[0]) up to the arms' top have the side angles on the
arms / hands (flagged).

  PY tools/blender/rebuild/wm4_rings.py </dev/null  -> .ai/reports/img/CHARACTER-REBUILD-004/wm4-rings.json"""
import json
import math
import os
import sys

import bpy
import bmesh   # noqa: E402  (bmesh needs bpy loaded first)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import glb_import_test as G           # noqa: E402
import glb_parts as GP                # noqa: E402

IMG = os.path.join(G.ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004')
N_ANG = 24


def main():
    parts = json.load(open(os.path.join(IMG, 'white_mesh_4-parts.json')))
    lm = parts['landmarks_m']
    sheet = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))['views']['front']
    ppm = (sheet['sole'] - sheet['hair_top']) / G.GAME_HEIGHT
    sb = {k: (sheet['sole'] - y) / ppm for k, y in sheet.items()}
    src = [0.0, lm['legs_separate_up_to'], lm['hand_low'], lm['chin_estimate'], G.GAME_HEIGHT]
    dst = [0.0, sb['legs_seen_apart'], sb['fingertip'], sb['chin'], G.GAME_HEIGHT]

    def to_sheet(z):
        for i in range(len(src) - 1):
            if z <= src[i + 1] or i == len(src) - 2:
                return dst[i] + (z - src[i]) / (src[i + 1] - src[i]) * (dst[i + 1] - dst[i])

    G.reset()
    root, meshes = G.import_glb(os.path.join(G.ROOT, parts['glb']), 'wm4')
    G.fit(root, meshes)
    bm = bmesh.new()
    dg = bpy.context.evaluated_depsgraph_get()
    bm.from_object(meshes[0].evaluated_get(dg), dg)
    bm.transform(meshes[0].matrix_world)
    bm.edges.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)

    def radii(cx, cy, z, start):
        out = []
        for k in range(N_ANG):
            a = 2 * math.pi * k / N_ANG
            # Blender: front = -y; 90 deg = front
            d = Vector((math.cos(a), -math.sin(a), 0.0))
            s = start(a)
            o = Vector((cx, cy, z)) + d * s
            h = tree.ray_cast(o, -d, s)
            out.append(round((h[0] - Vector((cx, cy, z))).length, 3) if h[0] else None)
        return out

    def summary(r):
        q = N_ANG // 4
        side = [x for x in (r[0], r[2 * q]) if x is not None]
        return {'rx': round(max(side), 3) if side else None, 'rzf': r[q], 'rzb': r[3 * q]}
    chin, legs = lm['chin_estimate'], lm['legs_separate_up_to']
    leg = []
    for row in parts['leg_widths'][::3]:
        z = row['z']
        if z < 0.03:
            continue
        cx = row['gap'] / 2 + row['w'] / 2
        # start each ray outside this leg but not past the gap's midline (x = 0), so it never meets the other leg.
        # Two passes: the second is centred on the section the first one measured
        cy = 0.0
        q = N_ANG // 4

        def start(a, cx_):
            return min(0.5, 0.98 * cx_ / -math.cos(a)) if math.cos(a) < 0 else 0.5
        for _ in range(2):
            r = radii(cx, cy, z, lambda a, cx_=cx: start(a, cx_))
            if None in (r[0], r[2 * q], r[q], r[3 * q]):
                break
            cx, cy = cx + (r[0] - r[2 * q]) / 2, cy + (r[3 * q] - r[q]) / 2
        r = radii(cx, cy, z, lambda a, cx_=cx: start(a, cx_))     # the radii on the final centre
        leg.append({'t': round(1 - z / legs, 3), 'wm4_z': z, 'sheet_z': round(to_sheet(z), 3), 'leg_cx': round(cx, 3),
                    'leg_cy_front_is_minus': round(cy, 3),
                    **summary(r), 'radii': r})
    # the body axis (y): the neck section's centre and the legs' centres
    neck_loops = [l for l in GP.section(bm, lm['neck'], list(bm.edges)) if l['x0'] < 0 < l['x1']]
    neck_y = (lambda l: (l['y0'] + l['y1']) / 2)(max(neck_loops, key=lambda l: l['n']))
    legs_y = sum(r['leg_cy_front_is_minus'] for r in leg) / len(leg)
    axis_y = (neck_y + legs_y) / 2
    arm_low = parts['part_extents_m']['arm']['z'][0]
    coat = []
    for i in range(13):
        t = i / 12
        z = chin - 0.03 - t * (chin - 0.03 - legs)
        r = radii(0.0, axis_y, z, lambda a: 1.2)
        row = {'t': round(t, 3), 'wm4_z': round(z, 3), 'sheet_z': round(to_sheet(z), 3), **summary(r), 'radii': r}
        if arm_low - 0.01 <= z <= lm['arm_free_up_to'] + 0.1:   # one slice below: fingertips / sleeve hem
            row['note'] = 'side angles on the arms / hands'
        coat.append(row)
    res = {'source': parts['glb'], 'angles': f'{N_ANG} from +x (the figure\'s left), 90 deg = front',
           'map_wm4_to_sheet_B': {'src': src, 'dst': [round(v, 3) for v in dst]},
           'axis_y_front_is_minus': {'coat': round(axis_y, 3), 'neck_centre': round(neck_y, 3),
                                      'legs_centre_mean': round(legs_y, 3)},
           'coat': coat, 'left_leg': leg,
           'note_foot_rows': 'rows below about 0.15 m cross the foot (toe box / heel), not a round section: the radii '
                             'there are not boot-sole widths (see white_mesh_4-parts.json leg_widths)'}
    with open(os.path.join(IMG, 'wm4-rings.json'), 'w') as f:
        json.dump(res, f, indent=1)
    for r in coat:
        print('[coat]', r['t'], r['wm4_z'], '->', r['sheet_z'], 'rx', r['rx'], 'front', r['rzf'], 'back', r['rzb'],
              r.get('note', ''), flush=True)
    for r in leg:
        print('[leg]', r['wm4_z'], '->', r['sheet_z'], 'rx', r['rx'], 'front', r['rzf'], 'back', r['rzb'], flush=True)


if __name__ == '__main__':
    main()
