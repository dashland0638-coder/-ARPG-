"""Garment helpers for the costume rebuild (CHARACTER-REBUILD-003, plan §1.1 / §3).

The costume is built as separate layers (hood mantle, mid coat, inner, belts, cropped pants, gloves, boots), each a
lofted shell with a real cloth thickness, cut and draped from a body reference rather than inflated from it:
  - ease_ring:    a cross-section ring at height y with its own ease (room) front / back / sides over the body section
  - hem_ring:     a ring whose height varies around the body (uneven / dipped / split hems)
  - drape:        lower rings fall outward and back by a gravity profile (fabric weight, not a uniform swell)
  - garment:      loft the rings, give the cloth its thickness (solidify with a rim) and return the object
  - layer_penetrations: G3 check, how many vertices of an inner layer come out through an outer layer

Coordinates are the builder's (three-style: y up, z forward); see sfchar/coords.py.
"""
import math

from . import model as M

TAU = math.tau


def ease_ring(y, body, ease, n=16, p=2.3, cx=0.0, cz=0.0):
    """ring at height y around a body section.
    body: (rx, rz_front, rz_back) of the body at y.
    ease: (side, front, back) room in metres added outside the body (a coat is roomier at the back than the front,
    a cape stands off the shoulders more at the sides)."""
    rx, rzf, rzb = body
    es, ef, eb = ease
    pts = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        r_x = rx + es
        r_z = (rzf + ef) if s >= 0 else (rzb + eb)
        pts.append((cx + r_x * M.se(c, p), y, cz + r_z * M.se(s, p)))
    return pts


def hem_ring(ring, drop):
    """lower the ring's points by drop(angle_deg) metres. angle 90 = front, 270 = back, 0 = the figure's left side.
    Use for a hem that dips at the back, splits at the sides, or is cut unevenly."""
    n = len(ring)
    out = []
    for i, (x, y, z) in enumerate(ring):
        a = 360.0 * i / n
        out.append((x, y - drop(a), z))
    return out


def drape(rings, y_top, gravity=0.06, back=0.4):
    """fabric weight: rings below y_top spread outward by up to `gravity` m at the lowest ring, more at the back
    (`back` = extra share at the back). The top stays where it is (it hangs from the shoulders / waist)."""
    ys = [sum(p[1] for p in r) / len(r) for r in rings]
    y_low = min(ys)
    out = []
    for r, yc in zip(rings, ys):
        t = 0.0 if yc >= y_top else M.smoothstep(0.0, 1.0, (y_top - yc) / max(1e-6, y_top - y_low))
        cx = sum(p[0] for p in r) / len(r)
        cz = sum(p[2] for p in r) / len(r)
        nr = []
        for x, y, z in r:
            dx, dz = x - cx, z - cz
            d = math.hypot(dx, dz) or 1.0
            g = gravity * t * (1.0 + back * max(0.0, -dz / d))
            nr.append((x + dx / d * g, y, z + dz / d * g))
        out.append(nr)
    return out


def _orient_outward(ob):
    """turn the faces of an open lofted tube so their normals point away from its vertical axis (Blender z is up).
    The loft's winding depends on the ring order (top -> bottom or bottom -> top); this makes it independent of it."""
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    ax, ay = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    score = 0.0
    for f in me.polygons:
        c = f.center
        score += (c.x - ax) * f.normal.x + (c.y - ay) * f.normal.y
    if score < 0:
        for f in me.polygons:
            f.flip()
        me.update()


def garment(name, rings, thickness=0.012, col=None, closed=True, cap0=False, cap1=False, levels=0):
    """loft the rings into a cloth shell with a visible edge thickness (solidify with a rim, pushed inward so the
    outer surface stays where it was designed). The faces are turned outward first, so the rings may be given in
    either order. levels > 0 adds a subdivision level before the thickness."""
    ob = M.loft(name, rings, closed, cap0, cap1, None, None, col)
    _orient_outward(ob)
    if levels:
        M.subsurf(ob, levels)
    M.solidify(ob, thickness, offset=-1.0, rim=True)
    return ob


def _covered(bvh, p, nrm, ax, ay, reach=0.06):
    """the outer layer lies just further out from p (within `reach`, a few cloth thicknesses): along the normal or
    straight out from the axis"""
    from mathutils import Vector
    out = Vector((p.x - ax, p.y - ay, 0.0))
    for dvec in (nrm, out):
        if dvec.length < 1e-9:
            continue
        dvec = dvec.normalized()
        loc, _n, _i, _d = bvh.ray_cast(p + dvec * 1e-4, dvec, reach)
        if loc is not None:
            return True
    return False


def layer_penetrations(inner, outer, margin=0.0, sample=1, bins=36, where=None, stats=None, inside=False, zmax=None):
    """G3: count vertices of `inner` that lie outside `outer` (beyond margin m): an inner layer poking through the
    layer worn over it. Uses the closest point on the outer mesh; its normal is turned to point away from the outer
    layer's vertical axis (garments are open tubes with either winding, so inside / outside is taken from the axis).
    Where the outer layer does not cover the inner one, it cannot be poked through: a vertex above or below the outer
    layer's extent at its angle around the axis (`bins` sectors; an uneven hem has its own height per sector) and a
    closest point on a hem / opening rim (normal within ~25 deg of vertical) are counted as `uncovered`, not as
    penetrations. A vertex outside its nearest face but with the outer layer still further out (a ray along that
    normal, or straight out from the axis, hits it) is inside the outer cloth's thickness or under a sloped part of
    it, and is not counted (rays reach 0.06 m; the number of such vertices goes to stats['covered'], report it with
    the result).
    inside=True turns the test round for a part worn BESIDE or ON the outer layer (a hand, a sleeve, the hood lying
    on the cape): it counts vertices of `inner` that are inside the outer layer's surface by more than `margin`
    (sunk into it). zmax (Blender z = height, m) ignores vertices above it (a sleeve's armhole).
    Report the uncovered count with every G3 result so a Reviewer can look at those vertices.
    Returns (count, checked, worst_m, uncovered). `where`: a list that receives the penetrating points (Blender
    world coordinates, metres) with their depth, for locating a failure."""
    import bpy
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    oe = outer.evaluated_get(dg)
    bvh = BVHTree.FromObject(oe, dg)
    inv_o = oe.matrix_world.inverted()
    om = oe.to_mesh()
    xs = [v.co.x for v in om.vertices]
    ys = [v.co.y for v in om.vertices]
    ax, ay = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2      # Blender: z is up, the axis is vertical

    def sector(p):
        return int((math.atan2(p.y - ay, p.x - ax) + math.pi) / TAU * bins) % bins
    lo, hi = [math.inf] * bins, [-math.inf] * bins
    # the height range per sector from points along every edge, not only the vertices: a coarse outer part (a
    # 10-sided sleeve, a 4-cornered pouch) has fewer vertices round than there are sectors, and a sector without a
    # vertex would leave every inner point there "uncovered"
    step = TAU / bins
    for e in om.edges:
        p0, p1 = om.vertices[e.vertices[0]].co, om.vertices[e.vertices[1]].co
        a0, a1 = math.atan2(p0.y - ay, p0.x - ax), math.atan2(p1.y - ay, p1.x - ax)
        da = abs((a1 - a0 + math.pi) % TAU - math.pi)
        n = 1 + int(2 * da / step)
        for j in range(n + 1):
            q = p0.lerp(p1, j / n)
            b = sector(q)
            lo[b], hi[b] = min(lo[b], q.z), max(hi[b], q.z)
    oe.to_mesh_clear()
    ie = inner.evaluated_get(dg)
    me = ie.to_mesh()
    from mathutils import Vector
    count = checked = uncovered = covered = 0
    worst = 0.0
    for i, v in enumerate(me.vertices):
        if i % sample:
            continue
        checked += 1
        p = inv_o @ (ie.matrix_world @ v.co)
        if zmax is not None and p.z > zmax:
            checked -= 1
            continue
        b = sector(p)
        if not (lo[b] <= p.z <= hi[b]):
            uncovered += 1
            continue
        loc, nrm, _idx, dist = bvh.find_nearest(p)
        if loc is None:
            continue
        if abs(nrm.z) > 0.9:          # a hem / opening rim strip (not a sloped cape shoulder or hood top)
            uncovered += 1
            continue
        rad = Vector((loc.x - ax, loc.y - ay, 0.0))
        if rad.length > 1e-9:
            rad.normalize()
            if abs(nrm.dot(rad)) < 0.5:
                # the end face of an opening (a front edge): its normal runs round the axis, so its side cannot tell
                # inside from outside; measure straight out from the axis instead
                nrm = rad
        if (loc.x - ax) * nrm.x + (loc.y - ay) * nrm.y < 0:
            nrm = -nrm
        d = (p - loc).dot(nrm)
        if inside:
            d = -d                    # depth under the outer surface
        elif d > margin and _covered(bvh, p, nrm, ax, ay):
            covered += 1
            # outside the nearest face, yet the outer layer lies further out (along the normal or straight out from
            # the axis): the point is inside the outer cloth's thickness or under a sloped part of it, not through it
            continue
        if d > margin:
            count += 1
            worst = max(worst, d)
            if where is not None:
                w = ie.matrix_world @ v.co
                where.append((round(w.x, 3), round(w.y, 3), round(w.z, 3), round(d, 4)))
    ie.to_mesh_clear()
    if stats is not None:
        stats['covered'] = covered
    return count, checked, round(worst, 4), uncovered
