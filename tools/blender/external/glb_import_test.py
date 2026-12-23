"""External GLB import test (CHARACTER-GLB-IMPORT-TEST-001).

Imports untextured, unrigged GLBs (read-only originals) into an empty Blender scene, measures mesh quality, and renders
them next to the shipping swordsman with one camera / light / scale setup. Never writes the originals or the game.

  PY tools/blender/external/glb_import_test.py analyse <glb> [<glb> ...] --out DIR
  PY tools/blender/external/glb_import_test.py render  <glb> [<glb> ...] --out DIR [--with-game] [--views ...]
Coordinates: Blender, +Z up, characters face -Y. Each mesh is uniformly scaled so its height equals the shipping
swordsman's (feet on the floor, centred on X/Y); the scale factor is reported.
"""
import argparse
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
GAME_GLB = os.path.join(ROOT, 'public', 'models', 'characters', 'warrior', 'warrior_main.glb')
GAME_HEIGHT = 2.6396           # three units: top of the hair of the shipping swordsman (feet at 0)
HEAD_TOP_TO_CHIN = 0.508       # 5-head rule of the game build (head R * 2); the GLB heights are compared against it


def guard(path):
    p = os.path.realpath(path)
    for bad in ('public', 'src', os.path.join('art', 'characters', 'warrior', 'external', 'originals')):
        if p.startswith(os.path.join(os.path.realpath(ROOT), bad) + os.sep):
            sys.exit(f'refused to write {p}')
    return p


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path, label):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    shapes = {pb.custom_shape for o in new if o.type == 'ARMATURE' for pb in o.pose.bones if pb.custom_shape}
    for o in shapes:                      # the glTF importer's bone-display shape (a 2 m icosphere): not geometry
        o.hide_render = True
    meshes = [o for o in new if o.type == 'MESH' and o not in shapes and not o.name.startswith('Icosphere')]
    root = bpy.data.objects.new(label, None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    return root, meshes


def world_bbox(objs):
    """bounding box of the evaluated meshes (skinned meshes as posed by their armature)"""
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = ev.matrix_world
        pts += [mw @ v.co for v in me.vertices]
        ev.to_mesh_clear()
    mn = Vector([min(p[i] for p in pts) for i in range(3)])
    mx = Vector([max(p[i] for p in pts) for i in range(3)])
    return mn, mx


def fit(root, meshes, x_offset=0.0, height=GAME_HEIGHT):
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    s = height / (mx.z - mn.z)
    root.scale = (s, s, s)
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    root.location = (root.location.x - (mn.x + mx.x) / 2 + x_offset, root.location.y - (mn.y + mx.y) / 2, root.location.z - mn.z)
    bpy.context.view_layer.update()
    return s


def mesh_quality(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    nonman = [e for e in bm.edges if not e.is_manifold]
    boundary = [e for e in bm.edges if e.is_boundary]
    loose_v = [v for v in bm.verts if not v.link_faces]
    degen = [f for f in bm.faces if f.calc_area() < 1e-10]
    # islands
    seen, islands = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, size = [f], 0
        seen.add(f.index)
        while stack:
            g = stack.pop()
            size += 1
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        islands.append(size)
    islands.sort(reverse=True)
    # boundary loops (holes)
    bset, loops = set(e.index for e in boundary), 0
    seen_e = set()
    for e in boundary:
        if e.index in seen_e:
            continue
        loops += 1
        stack = [e]
        seen_e.add(e.index)
        while stack:
            x = stack.pop()
            for v in x.verts:
                for y in v.link_edges:
                    if y.index in bset and y.index not in seen_e:
                        seen_e.add(y.index)
                        stack.append(y)
    # normals: how many faces flip when the winding is made consistent
    before = [f.normal.copy() for f in bm.faces]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    flipped = sum(1 for f, n in zip(bm.faces, before) if f.normal.dot(n) < 0)
    # duplicated vertices
    dup = bmesh.ops.find_doubles(bm, verts=bm.verts, dist=1e-5)['targetmap']
    # self intersections
    from mathutils.bvhtree import BVHTree
    bvh = BVHTree.FromBMesh(bm)
    inter = len(bvh.overlap(bvh))
    edge_len = sorted(e.calc_length() for e in bm.edges)
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    res = {
        'verts': len(bm.verts), 'faces': len(bm.faces), 'tris': tris,
        'non_manifold_edges': len(nonman), 'boundary_edges': len(boundary), 'holes_boundary_loops': loops,
        'loose_verts': len(loose_v), 'degenerate_faces': len(degen), 'duplicate_verts': len(dup),
        'faces_flipped_by_consistent_winding': flipped, 'self_intersecting_face_pairs': inter,
        'islands': len(islands), 'largest_islands': islands[:8],
        'edge_length_median_mm': round(edge_len[len(edge_len) // 2] * 1000, 2),
        'edge_length_p99_mm': round(edge_len[int(len(edge_len) * 0.99)] * 1000, 2),
        'uv_layers': list(ob.data.uv_layers.keys()), 'materials': [m.name for m in ob.data.materials if m],
    }
    bm.free()
    return res


def profile(meshes, z0, z1, n=60):
    """width (x) and depth (y) per height, from the mesh vertices"""
    pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
    rows = []
    for i in range(n):
        a = z0 + (z1 - z0) * i / n
        b = z0 + (z1 - z0) * (i + 1) / n
        band = [p for p in pts if a <= p.z < b]
        if band:
            rows.append({'z': round((a + b) / 2, 3), 'width': round(max(p.x for p in band) - min(p.x for p in band), 3),
                         'depth': round(max(p.y for p in band) - min(p.y for p in band), 3)})
    return rows


def cmd_analyse(args):
    out = {}
    for path in args.glb:
        reset()
        label = os.path.splitext(os.path.basename(path))[0]
        root, meshes = import_glb(path, label)
        bpy.context.view_layer.update()
        mn, mx = world_bbox(meshes)
        raw = {'bbox_min': [round(v, 3) for v in mn], 'bbox_max': [round(v, 3) for v in mx],
               'size': [round(v, 3) for v in (mx - mn)]}
        s = fit(root, meshes)
        mn, mx = world_bbox(meshes)
        out[label] = {'file': os.path.relpath(path, ROOT), 'bytes': os.path.getsize(path), 'objects': len(meshes),
                      'raw_blender': raw, 'scale_to_game_height': round(s, 4),
                      'fitted_size': [round(v, 3) for v in (mx - mn)],
                      'armatures': len([o for o in bpy.data.objects if o.type == 'ARMATURE']),
                      'quality': {o.name: mesh_quality(o) for o in meshes},
                      'profile': profile(meshes, 0.0, GAME_HEIGHT)}
        print('[import-test]', label, json.dumps({k: v for k, v in out[label].items() if k != 'profile'}), flush=True)
    os.makedirs(guard(args.out), exist_ok=True)
    with open(os.path.join(args.out, 'analysis.json'), 'w') as f:
        json.dump(out, f, indent=1)


# ------------------------------------------------------------------ rendering

VIEWS = {'front': 0, 'q45': 45, 'side': 90, 'back': 180, 'side-left': -90}


def clay(name, color=(0.62, 0.6, 0.58, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color
    b.inputs['Roughness'].default_value = 0.55
    return m


def wire_material():
    m = bpy.data.materials.new('wire')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.75, 0.74, 0.72, 1)
    w = nt.nodes.new('ShaderNodeWireframe')
    w.use_pixel_size = True
    w.inputs['Size'].default_value = 1.0
    mix = nt.nodes.new('ShaderNodeMixShader')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.05, 0.08, 0.15, 1)
    out = nt.nodes['Material Output']
    nt.links.new(w.outputs['Fac'], mix.inputs['Fac'])
    nt.links.new(bsdf.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m


def setup_scene(samples, res):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = res
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.2, 0.21, 0.24, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.45
    def light(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy, ld.size, ld.color = energy, size, color
        lo = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 1.3)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    light('key', (-2.4, -3.2, 3.6), 520, 2.5, (1.0, 0.96, 0.9))
    light('fill', (3.2, -2.2, 2.0), 150, 3.0, (0.86, 0.9, 1.0))
    light('rim', (0.6, 3.4, 3.0), 380, 2.0, (0.92, 0.95, 1.0))
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def aim(cam, yaw, target, dist, ortho):
    a = math.radians(yaw)
    t = Vector(target)
    cam.location = t + Vector((dist * math.sin(a), -dist * math.cos(a), 0.0))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.ortho_scale = ortho


# per-model framing (Blender units after fitting): body = whole figure, head = head close-up.
# body_height: the fitted height (full-body models match the shipping swordsman; the bust is scaled so its head is
# about the size of the game head). head = (centre z, ortho size), read off the side / front renders.
FRAMING = {
    'game': {'body_height': GAME_HEIGHT, 'head': (2.33, 0.95)},
    'white_mesh_4': {'body_height': GAME_HEIGHT, 'head': (2.42, 0.95)},
    'white_mesh_5': {'body_height': 0.95, 'head': (0.56, 0.95)},
}


def load_entry(path, args):
    """one model per clean scene (trial files share node names; the importer would mix them up)"""
    reset()
    if path == GAME_GLB:
        key, label = 'game', 'current swordsman (game GLB)'
    else:
        key = label = os.path.splitext(os.path.basename(path))[0]
    root, meshes = import_glb(path, label)
    on_rig = path == GAME_GLB or label.startswith('trial_')
    if on_rig:
        for o in list(meshes):
            if '_LOD' in o.name or o.name.startswith('weapon_'):
                o.hide_render = True
        meshes = [o for o in meshes if not o.hide_render]
        if args.wire:
            for o in meshes:
                o.data.materials.clear()
                o.data.materials.append(wire_material())
        if path == GAME_GLB:
            fit(root, meshes, 0.0, GAME_HEIGHT)
        # trials are shown at their real scale on the rig (the game's scale)
        if label.startswith('trial_'):
            key = 'game'
    else:
        for o in meshes:
            o.data.materials.clear()
            o.data.materials.append(wire_material() if args.wire else clay('clay_' + label))
            for p in o.data.polygons:
                p.use_smooth = args.smooth
        fit(root, meshes, 0.0, FRAMING.get(label, {'body_height': GAME_HEIGHT})['body_height'])
    return key, label


def cmd_render(args):
    from PIL import Image, ImageDraw
    paths = ([GAME_GLB] if args.with_game else []) + list(args.glb)
    os.makedirs(guard(args.out), exist_ok=True)
    views = args.views.split(',')
    cells = {v: [] for v in views}
    for path in paths:
        key, label = load_entry(path, args)
        if not args.head and key == 'white_mesh_5':
            continue                         # a bust has no body view
        sc, cam = setup_scene(args.samples, (args.res, args.res if args.head else int(args.res * 1.35)))
        sc.cycles.use_denoising = True
        fr = FRAMING.get(key, {'body_height': GAME_HEIGHT, 'head': (GAME_HEIGHT - 0.3, 0.8)})
        for view in views:
            if args.head:
                aim(cam, VIEWS[view], (0, 0, fr['head'][0]), 8, fr['head'][1])
            else:
                aim(cam, VIEWS[view], (0, 0, GAME_HEIGHT / 2), 9, GAME_HEIGHT * 1.12 * 1.35)
            f = os.path.join(args.out, f'_{args.prefix}{label.split(" ")[0]}-{view}.png')
            sc.render.filepath = guard(f)
            bpy.ops.render.render(write_still=True)
            cells[view].append((label, f))
    for view in views:
        w, h = Image.open(cells[view][0][1]).size
        sheet = Image.new('RGB', (w * len(cells[view]), h + 26), (24, 24, 28))
        d = ImageDraw.Draw(sheet)
        for i, (label, f) in enumerate(cells[view]):
            sheet.paste(Image.open(f).convert('RGB'), (i * w, 26))
            d.text((i * w + 8, 7), f'{label}  [{view}]', fill=(235, 235, 235))
        out = os.path.join(args.out, f'{args.prefix}{view}.png')
        sheet.save(guard(out))
        print('[import-test] render', out, flush=True)


def main(argv):
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('analyse'); p.add_argument('glb', nargs='+'); p.add_argument('--out', required=True); p.set_defaults(fn=cmd_analyse)
    p = sp.add_parser('render'); p.add_argument('glb', nargs='+'); p.add_argument('--out', required=True)
    p.add_argument('--with-game', action='store_true'); p.add_argument('--wire', action='store_true'); p.add_argument('--head', action='store_true')
    p.add_argument('--smooth', action='store_true')
    p.add_argument('--views', default='front,q45,side,back'); p.add_argument('--samples', type=int, default=16)
    p.add_argument('--res', type=int, default=520); p.add_argument('--prefix', default='')
    p.set_defaults(fn=cmd_render)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
