"""Mesh construction helpers (all inputs in three.js coordinates, see coords.py).

The swordsman is *poly-modelled*: low-poly cages are built ring by ring (the scripted
equivalent of extruding edge loops), then refined with real Blender modifiers -
Subdivision Surface (Catmull-Clark), Bevel, Solidify, Shrinkwrap, Displace-by-function
(scripted sculpt passes) - and applied. Primitive spheres/cylinders are never used as
final shapes.
"""
import math

import bmesh
import bpy
from mathutils import Vector

from .coords import tb, bt

TAU = math.pi * 2


# ----------------------------------------------------------------------------- basics

def collection(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def mesh_object(name, verts3, faces, col=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tb(v) for v in verts3], [], faces)
    me.validate(clean_customdata=False)
    me.update()
    obj = bpy.data.objects.new(name, me)
    (col or bpy.context.scene.collection).objects.link(obj)
    fix_normals(obj)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return obj


def fix_normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def lerp(a, b, t):
    return a + (b - a) * t


def lerp3(a, b, t):
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t))


def smoothstep(e0, e1, x):
    if e1 == e0:
        return 0.0 if x < e0 else 1.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def se(c, p):
    """superellipse axis term: sign(c) * |c|^(2/p)"""
    return math.copysign(abs(c) ** (2.0 / p), c)


# ----------------------------------------------------------------------------- rings

def hring(y, rx, rz, n=16, cx=0.0, cz=0.0, p=2.0, rz_back=None, rx_left=None, a0=0.0, shape=None):
    """Horizontal ring (three XZ plane) at height y. Angle 0 = +X (character right), pi/2 = +Z (front).
    rz_back: depth toward -Z (back) if different from the front depth.
    shape(a) -> (dx, dy, dz) extra per-vertex offset (used for collars, hems, notches)."""
    pts = []
    for i in range(n):
        a = a0 + TAU * i / n
        c, s = math.cos(a), math.sin(a)
        x = rx * se(c, p) if (rx_left is None or c >= 0) else rx_left * se(c, p)
        z = (rz if (s >= 0 or rz_back is None) else rz_back) * se(s, p)
        dx = dy = dz = 0.0
        if shape:
            dx, dy, dz = shape(a)
        pts.append((cx + x + dx, y + dy, cz + z + dz))
    return pts


def frames(path, up=(0.0, 0.0, 1.0)):
    """Parallel-transport frames along a polyline (three coords). Returns [(T, N, B)] as Vectors."""
    P = [Vector(p) for p in path]
    T = []
    for i in range(len(P)):
        if i == 0:
            t = P[1] - P[0]
        elif i == len(P) - 1:
            t = P[-1] - P[-2]
        else:
            t = P[i + 1] - P[i - 1]
        T.append(t.normalized())
    u = Vector(up)
    if abs(u.dot(T[0])) > 0.95:
        u = Vector((1.0, 0.0, 0.0)) if abs(T[0].x) < 0.9 else Vector((0.0, 1.0, 0.0))
    N = (u - T[0] * u.dot(T[0])).normalized()
    out = []
    for i in range(len(P)):
        if i > 0:
            # rotate previous normal onto the new tangent
            axis = T[i - 1].cross(T[i])
            if axis.length > 1e-8:
                ang = T[i - 1].angle(T[i])
                from mathutils import Matrix
                N = (Matrix.Rotation(ang, 3, axis.normalized()) @ N)
            N = (N - T[i] * N.dot(T[i])).normalized()
        B = T[i].cross(N).normalized()
        out.append((T[i], N, B))
    return out


def catmull(points, samples_per_seg=4):
    """Catmull-Rom resample of a control polyline (three coords)."""
    P = [Vector(p) for p in points]
    if len(P) < 3:
        return [tuple(p) for p in P]
    out = []
    ext = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(samples_per_seg):
            t = k / samples_per_seg
            t2, t3 = t * t, t * t * t
            v = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            out.append(tuple(v))
    out.append(tuple(P[-1]))
    return out


def section_rings(path, prof, n=8, up=(0.0, 0.0, 1.0), twist=0.0, p=2.0, offset=None):
    """Rings along a path. prof(t) -> (rN, rB) radii along the frame normal / binormal.
    twist: total roll (radians) from root to tip. offset(t) -> (oN, oB) shifts the section centre."""
    F = frames(path, up)
    rings = []
    m = len(path)
    for i, (pt, (T, N, B)) in enumerate(zip(path, F)):
        t = i / (m - 1)
        rn, rb = prof(t)
        rot = twist * t
        cr, sr = math.cos(rot), math.sin(rot)
        N2 = N * cr + B * sr
        B2 = B * cr - N * sr
        c = Vector(pt)
        if offset:
            on, ob = offset(t)
            c = c + N2 * on + B2 * ob
        ring = []
        for j in range(n):
            a = TAU * j / n
            v = c + N2 * (rn * se(math.cos(a), p)) + B2 * (rb * se(math.sin(a), p))
            ring.append(tuple(v))
        rings.append(ring)
    return rings


# ----------------------------------------------------------------------------- lofts

def loft(name, rings, closed=True, cap0=False, cap1=False, cap0_pt=None, cap1_pt=None, col=None, smooth=True):
    """Bridge consecutive rings with quads (the scripted 'extrude edge loop').
    cap0/cap1 close the first/last ring with a fan around cap*_pt (default: ring centroid)."""
    n = len(rings[0])
    verts = [v for r in rings for v in r]
    faces = []
    seg = n if closed else n - 1
    for i in range(len(rings) - 1):
        for j in range(seg):
            j2 = (j + 1) % n
            faces.append((i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j))

    def centroid(r):
        return (sum(v[0] for v in r) / n, sum(v[1] for v in r) / n, sum(v[2] for v in r) / n)

    if cap0:
        c = len(verts)
        verts.append(cap0_pt or centroid(rings[0]))
        for j in range(seg):
            faces.append((c, (j + 1) % n, j))
    if cap1:
        c = len(verts)
        base = (len(rings) - 1) * n
        verts.append(cap1_pt or centroid(rings[-1]))
        for j in range(seg):
            faces.append((c, base + j, base + (j + 1) % n))
    return mesh_object(name, verts, faces, col, smooth)


def tube(name, path, prof, n=8, up=(0.0, 0.0, 1.0), cap0=True, cap1=True, p=2.0, twist=0.0, offset=None,
         tip0=None, tip1=None, col=None):
    rings = section_rings(path, prof, n, up, twist, p, offset)
    return loft(name, rings, True, cap0, cap1, tip0, tip1, col)


def strand(name, path, width, thick, n=6, up=(0.0, 1.0, 0.0), twist=0.0, curl=0.0, col=None, tip_extra=0.0):
    """Hair lock: a lens/leaf cross-section (wide, thin) that tapers to a sharp tip.
    width(t), thick(t): half sizes. curl bends the section into a shallow C (so a lock wraps the head)."""
    F = frames(path, up)
    rings = []
    m = len(path)
    for i, (pt, (T, N, B)) in enumerate(zip(path, F)):
        t = i / (m - 1)
        w, h = width(t), thick(t)
        rot = twist * t
        cr, sr = math.cos(rot), math.sin(rot)
        N2 = N * cr + B * sr
        B2 = B * cr - N * sr
        ring = []
        for j in range(n):
            a = TAU * j / n
            ca, sa = math.cos(a), math.sin(a)
            # lens: thickness vanishes at the side edges -> crisp anime lock edges
            bx = w * ca
            by = h * sa * (0.35 + 0.65 * (1 - abs(ca) ** 1.5))
            by += curl * w * (ca * ca - 0.5)
            ring.append(tuple(Vector(pt) + B2 * bx + N2 * by))
        rings.append(ring)
    tip = Vector(path[-1]) + F[-1][0] * tip_extra
    return loft(name, rings, True, True, True, None, tuple(tip), col)


def panel(name, rows, col=None, smooth=True):
    """Open grid surface from rows of points (each row same length): used for cloth panels that get Solidify."""
    return loft(name, rows, closed=False, col=col, smooth=smooth)


def box(name, center, size, col=None):
    cx, cy, cz = center
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
    v = [(cx + x * sx, cy + y * sy, cz + z * sz) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_object(name, v, f, col, smooth=False)


# ----------------------------------------------------------------------------- modifiers

def subsurf(obj, levels=1, crease_keep=False):
    m = obj.modifiers.new('Subdivision', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    m.quality = 3
    if hasattr(m, 'use_limit_surface'):
        m.use_limit_surface = True
    return m


def bevel(obj, width=0.004, segments=2, angle=math.radians(35)):
    m = obj.modifiers.new('Bevel', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = angle
    m.harden_normals = False
    return m


def solidify(obj, thickness=0.01, offset=1.0, rim=True):
    m = obj.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness = thickness
    m.offset = offset
    m.use_rim = rim
    m.use_even_offset = True
    return m


def shrinkwrap(obj, target, offset=0.002, method='NEAREST_SURFACEPOINT'):
    m = obj.modifiers.new('Shrinkwrap', 'SHRINKWRAP')
    m.target = target
    m.offset = offset
    m.wrap_method = method
    if method == 'PROJECT':
        m.use_project_y = True   # blender -Y is the character's front: project backward onto the face
        m.use_negative_direction = True
        m.use_positive_direction = True
    return m


def weld(obj, dist=1e-4):
    m = obj.modifiers.new('Weld', 'WELD')
    m.merge_threshold = dist
    return m


def apply_modifiers(obj):
    """Bake the modifier stack into the mesh (no operator context needed)."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return obj


def sculpt(obj, fn):
    """Scripted sculpt pass: fn(p3) -> (dx, dy, dz) offset in three coords for every vertex."""
    me = obj.data
    for v in me.vertices:
        p = bt(tuple(v.co))
        d = fn(p)
        if d:
            q = (p[0] + d[0], p[1] + d[1], p[2] + d[2])
            v.co = Vector(tb(q))
    me.update()


def transform(obj, fn):
    """Per-vertex remap fn(p3) -> p3."""
    me = obj.data
    for v in me.vertices:
        v.co = Vector(tb(fn(bt(tuple(v.co)))))
    me.update()


def mirror_copy(obj, name):
    """Mirrored duplicate across the character's YZ plane (x -> -x)."""
    me = obj.data.copy()
    me.name = name
    for v in me.vertices:
        v.co.x = -v.co.x
    o = bpy.data.objects.new(name, me)
    for c in obj.users_collection:
        c.objects.link(o)
    fix_normals(o)
    for k in obj.keys():
        o[k] = obj[k]
    return o


def shade_smooth(obj, on=True):
    for p in obj.data.polygons:
        p.use_smooth = on


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def join(objs, name):
    """Join objects with the operator (keeps materials / vertex groups / UV layers)."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o
