"""Atlas UVs + Cycles baking: procedural master materials -> one texture set for the game.

Pipeline
  1. unwrap_part(obj, boost)   per part: Smart UV Project, then normalise the island scale
                               to world area x boost^2 (eyes / face get more texels).
  2. pack(objs)                after the join: one Pack Islands over everything (body + weapon).
  3. bake_all(objs, size)      Cycles CPU bakes into atlas images:
                                 color (diffuse colour only), roughness, metallic (emission trick),
                                 tangent normal (from the bump nodes), ambient occlusion, emission.
  4. compose()                 base = color x AO (soft), ORM = (AO, rough, metal) for glTF.
"""
import math
import os

import bmesh
import bpy
import numpy as np

ATLAS_UV = 'atlas'
TARGET_NODE = 'SF_BAKE_TARGET'


def _mode(obj, mode):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if bpy.context.object.mode != mode:
        bpy.ops.object.mode_set(mode=mode)


def _sphere_uv(obj):
    """Spherical projection about the object's bounding-box centre: one island for a roughly round closed piece
    (the hair), its wrap seam at the back (+y), the poles at the top / bottom. Faces across the seam get u + 1 on their
    low side, so only the seam's vertices split."""
    me = obj.data
    xs = [v.co for v in me.vertices]
    c = [(min(p[i] for p in xs) + max(p[i] for p in xs)) / 2 for i in range(3)]
    bm = bmesh.new()
    bm.from_mesh(me)
    uvl = bm.loops.layers.uv[ATLAS_UV]
    for f in bm.faces:
        uvs = []
        for lp in f.loops:
            d = lp.vert.co - __import__('mathutils').Vector(c)
            r = max(d.length, 1e-9)
            u = math.atan2(d.x, -d.y) / (2 * math.pi) + 0.5
            v = math.asin(max(-1.0, min(1.0, d.z / r))) / math.pi + 0.5
            uvs.append([u, v])
        us = [q[0] for q in uvs]
        if max(us) - min(us) > 0.5:
            for q in uvs:
                if q[0] < 0.5:
                    q[0] += 1.0
        for lp, q in zip(f.loops, uvs):
            lp[uvl].uv = q
    bm.to_mesh(me)
    bm.free()


def unwrap_part(obj, boost=1.0, angle=66.0, method='smart'):
    """Unwrap into the 'atlas' UV layer and scale islands to world area x boost^2."""
    me = obj.data
    if ATLAS_UV not in me.uv_layers:
        me.uv_layers.new(name=ATLAS_UV)
    me.uv_layers.active = me.uv_layers[ATLAS_UV]
    _mode(obj, 'EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    if method == 'smart':
        bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.02, area_weight=0.0, scale_to_bounds=False)
    elif method == 'sphere':
        pass
    else:
        bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    if method == 'sphere':
        _sphere_uv(obj)
    # texel density normalisation
    bm = bmesh.new()
    bm.from_mesh(me)
    uvl = bm.loops.layers.uv[ATLAS_UV]
    world = 0.0
    uva = 0.0
    for f in bm.faces:
        world += f.calc_area()
        loops = f.loops
        for i in range(1, len(loops) - 1):
            a, b, c = loops[0][uvl].uv, loops[i][uvl].uv, loops[i + 1][uvl].uv
            uva += abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) * 0.5
    if uva > 1e-12:
        s = math.sqrt(world / uva) * boost
        for f in bm.faces:
            for l in f.loops:
                l[uvl].uv *= s
    bm.to_mesh(me)
    bm.free()


def pack(objs, margin=0.004):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        o.data.uv_layers.active = o.data.uv_layers[ATLAS_UV]
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def uv_usage(objs):
    """Fraction of the unit square covered by UV triangles (packing efficiency)."""
    tot = 0.0
    for o in objs:
        uv = o.data.uv_layers[ATLAS_UV].data
        for p in o.data.polygons:
            idx = list(p.loop_indices)
            for i in range(1, len(idx) - 1):
                a, b, c = uv[idx[0]].uv, uv[idx[i]].uv, uv[idx[i + 1]].uv
                tot += abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) * 0.5
    return tot


def _materials(objs):
    seen = []
    for o in objs:
        for s in o.material_slots:
            if s.material and s.material not in seen:
                seen.append(s.material)
    return seen


def _target(mats, img):
    for m in mats:
        nt = m.node_tree
        n = nt.nodes.get(TARGET_NODE)
        if n is None:
            n = nt.nodes.new('ShaderNodeTexImage')
            n.name = TARGET_NODE
            n.location = (600, -400)
        n.image = img
        uvn = nt.nodes.get(TARGET_NODE + '_UV')
        if uvn is None:
            uvn = nt.nodes.new('ShaderNodeUVMap')
            uvn.name = TARGET_NODE + '_UV'
            uvn.location = (400, -400)
            nt.links.new(uvn.outputs['UV'], n.inputs['Vector'])
        uvn.uv_map = ATLAS_UV
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n


def _image(name, size, non_color=False):
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    return im


def _select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        o.data.uv_layers.active = o.data.uv_layers[ATLAS_UV]
        # bake needs the atlas as the *render* uv too
        o.data.uv_layers[ATLAS_UV].active_render = True
    bpy.context.view_layer.objects.active = objs[0]


def _bake(kind, margin, **kw):
    bpy.ops.object.bake(type=kind, margin=margin, margin_type='EXTEND', use_clear=True, **kw)


def _emit_swap(mats, fn):
    """Temporarily route fn(material, principled) -> (r,g,b) or socket into an Emission shader on the output."""
    undo = []
    for m in mats:
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        prev = out.inputs['Surface'].links[0].from_socket if out.inputs['Surface'].links else None
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Strength'].default_value = 1.0
        bsdf = nt.nodes.get('Principled BSDF')
        v = fn(m, bsdf)
        if isinstance(v, tuple):
            em.inputs['Color'].default_value = v
        else:
            nt.links.new(v, em.inputs['Color'])
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        undo.append((nt, out, prev, em))
    return undo


def _emit_restore(undo):
    for nt, out, prev, em in undo:
        nt.nodes.remove(em)
        if prev is not None:
            nt.links.new(prev, out.inputs['Surface'])


def bake_all(objs, size=1024, margin=8, ao_samples=48, ao_distance=0.18, log=print):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = False
    mats = _materials(objs)
    _select(objs)
    imgs = {}
    import time

    def run(key, kind, non_color=False, samples=1, **kw):
        t = time.time()
        sc.cycles.samples = samples
        im = _image('SF_' + key, size, non_color)
        _target(mats, im)
        _select(objs)
        _bake(kind, margin, **kw)
        imgs[key] = im
        log(f'  bake {key:9s} {time.time() - t:5.1f}s')

    # Cycles' diffuse colour pass is 0 for metallic surfaces (metals have no diffuse lobe), which bakes
    # every metal part black. Bake the albedo with Metallic forced to 0, then restore it.
    saved = []
    for m in mats:
        for nd in m.node_tree.nodes:
            if nd.type != 'BSDF_PRINCIPLED':
                continue
            sock = nd.inputs['Metallic']
            links = [(l.from_socket, l.to_socket) for l in m.node_tree.links if l.to_socket == sock]
            for l in [l for l in m.node_tree.links if l.to_socket == sock]:
                m.node_tree.links.remove(l)
            saved.append((m, sock, sock.default_value, links))
            sock.default_value = 0.0
    try:
        run('color', 'DIFFUSE', samples=1, pass_filter={'COLOR'})
    finally:
        for m, sock, v, links in saved:
            sock.default_value = v
            for a, b in links:
                m.node_tree.links.new(a, b)
    run('rough', 'ROUGHNESS', non_color=True)
    run('normal', 'NORMAL', non_color=True, normal_space='TANGENT')
    # AO reach: crevices and layer contact only (a 2.6-unit character; the default 1.0 let every hair
    # lock fully occlude the face below it)
    if not sc.world:
        sc.world = bpy.data.worlds.new('SF_BakeWorld')
    ws = sc.world.light_settings
    old_dist = ws.distance
    ws.distance = ao_distance
    try:
        run('ao', 'AO', non_color=True, samples=ao_samples)
    finally:
        ws.distance = old_dist

    def aow(m, bsdf):
        v = float(m.get('sf_ao', 1.0))
        return (v, v, v, 1.0)
    undo = _emit_swap(mats, aow)
    try:
        run('aow', 'EMIT', non_color=True)
    finally:
        _emit_restore(undo)

    def metal(m, bsdf):
        v = float(m.get('sf_metal', 0.0))
        return (v, v, v, 1.0)
    undo = _emit_swap(mats, metal)
    try:
        run('metal', 'EMIT', non_color=True)
    finally:
        _emit_restore(undo)
    run('emit', 'EMIT')
    return imgs


def _px(im):
    a = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def _save(arr, name, path, non_color=False):
    h, w = arr.shape[:2]
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, w, h, alpha=False)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.ascontiguousarray(arr).astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    im.filepath = path
    return im


def compose(imgs, out_dir, ao_strength=0.6, metal_cap=0.65):
    """base colour x AO, ORM packing. Returns {'base','orm','normal','emit'} bpy images saved as PNG."""
    os.makedirs(out_dir, exist_ok=True)
    col = _px(imgs['color'])
    ao = _px(imgs['ao'])[..., :1]
    if 'aow' in imgs:   # per-material AO weight (materials.make(ao=...))
        w = np.clip(_px(imgs['aow'])[..., :1], 0, 1)
        ao = 1.0 - w * (1.0 - np.clip(ao, 0, 1))
    rough = _px(imgs['rough'])[..., :1]
    metal = _px(imgs['metal'])[..., :1]
    # AO is linear; colour pixels from a byte sRGB image are already sRGB-encoded -> multiply in sRGB is fine here
    aof = 1.0 - ao_strength * (1.0 - np.clip(ao, 0, 1))
    base = col.copy()
    base[..., :3] = np.clip(col[..., :3] * aof, 0, 1)
    base[..., 3] = 1
    orm = np.ones_like(col)
    orm[..., 0:1] = np.clip(ao, 0, 1)
    orm[..., 1:2] = np.clip(rough, 0.04, 1)
    # metalness is capped: the game's characters are lit mostly by hemisphere + key light with a small
    # gradient env map, where a fully metallic surface reads black. 0.65 keeps a clear metal response
    # (specular tint, env reflections) while the baked albedo still carries the form.
    orm[..., 2:3] = np.clip(metal, 0, 1) * metal_cap
    out = {
        'base': _save(base, 'SF_base', os.path.join(out_dir, 'base.png')),
        'orm': _save(orm, 'SF_orm', os.path.join(out_dir, 'orm.png'), True),
        'normal': _save(_px(imgs['normal']), 'SF_normal_out', os.path.join(out_dir, 'normal.png'), True),
        'emit': _save(_px(imgs['emit']), 'SF_emit_out', os.path.join(out_dir, 'emit.png')),
    }
    return out


def atlas_material(name, tex):
    """Single glTF-friendly material: base / ORM (G=rough, B=metal) / normal / emission."""
    m = bpy.data.materials.get(name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')

    def img(im, x, y, non_color=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = im
        n.location = (x, y)
        if non_color:
            im.colorspace_settings.name = 'Non-Color'
        return n
    nb = img(tex['base'], -700, 300)
    nt.links.new(nb.outputs['Color'], b.inputs['Base Color'])
    no = img(tex['orm'], -700, 0, True)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    sep.location = (-450, 0)
    nt.links.new(no.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
    nn = img(tex['normal'], -700, -300, True)
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.location = (-450, -300)
    nt.links.new(nn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    ne = img(tex['emit'], -700, -600)
    nt.links.new(ne.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 1.0
    return m
