"""Head sculpt + retopology (CHARACTER-SCULPT-REFINEMENT-002, Human Decision 2 = A).

The head is no longer a loft of designed cross-sections. It is built in two stages:

  1. sculpt   an implicit (signed-distance) sculpt made of anatomical volumes -- cranium with flat
              parietal planes, forehead, mid-face, zygomatic (cheekbone) masses, buccal cheek fill, mandible (ramus +
              body + gonial angle), chin, muzzle, nose (bridge / tip / wings), lips, brow ridge --
              blended with smooth unions, eye sockets / mouth corners carved with smooth
              subtraction. Every volume is a named, editable parameter of the class's head design.
  2. retopo   a clean all-quad cube-sphere (symmetric, a vertex column on the mid line) is
              projected from inside onto the sculpt's zero surface, with a density warp that puts
              the edge loops where the face needs them, then relaxed on the surface and
              re-projected (Newton steps on the SDF gradient).

All coordinates are three.js space relative to the head centre hc: x right, y up, z forward (m).
"""
import math

import numpy as np


# ---------------------------------------------------------------- SDF primitives (vectorised)

def ellipsoid(p, c, r):
    q = (p - np.asarray(c)) / np.asarray(r)
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / np.asarray(r), axis=1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def round_cone(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    h = np.clip(((p - a) @ ab) / (ab @ ab), 0.0, 1.0)
    return np.linalg.norm(p - (a + h[:, None] * ab), axis=1) - (ra + (rb - ra) * h)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def mirror(p):
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return q


# ---------------------------------------------------------------- the sculpt

def plane(p, n, c):
    n = np.asarray(n, float)
    return p @ (n / np.linalg.norm(n)) - c


def contour(p, axes, c, r, e=2.0, below=None, front_of=None):
    """a curved 2-D outline swept along the third axis: superellipse in the (axes) plane, e.g.
    axes (0, 1) = the front outline of the jaw (x, y), (2, 1) = the under-jaw curve in profile (z, y).
    > 0 outside. Used as a trim: one continuous curved jaw line instead of flat planes."""
    a, b = axes
    u = np.abs(p[:, a] - c[0]) / r[0]
    v = np.abs(p[:, b] - c[1]) / r[1]
    d = ((u ** e + v ** e) ** (1.0 / e) - 1.0) * min(r)
    if below is not None:                      # trim only under this height (the skull above is kept)
        d = smin(d, below - p[:, 1], 0.05)
    if front_of is not None:                   # trim only in front of this depth (the back of the head is kept)
        d = smin(d, p[:, 2] - front_of, 0.05)
    return d


PRIMS = {'ellipsoid': ellipsoid, 'cone': round_cone, 'plane': plane, 'contour': contour}


def stack_sdf(ops):
    """CHARACTER-FACE-REBUILD-003: an ordered sculpt stack, the way a sculpt is blocked in.
    Each op is (name, op, prim, args, k, mirrored):
      add   smooth union of a mass        sub   smooth carve
      cut   smooth half-space trim (planes shape the jaw line / under-jaw in one clean surface,
            applied after the cheek masses so the contour from cheekbone to chin has no lumps)
    Later ops see the result of earlier ones, so plane trims sit between the masses they shape
    (cranium, face mask, cheeks) and the features added on top (chin, nose, lips)."""
    def f(p):
        m = mirror(p)
        d = None
        for _name, op, prim, args, k, mir in ops:
            v = PRIMS[prim](m if mir else p, *args)
            if d is None:
                d = v
            elif op == 'add':
                d = smin(d, v, k)
            elif op in ('sub',):
                d = smax(d, -v, k)
            elif op == 'cut':
                d = smax(d, v, k)
            else:
                raise ValueError(op)
        return d
    return f


def head_sdf(design):
    """design: dict of named volumes (see warrior_main.HEAD_DESIGN). Returns f(p[N,3]) -> d[N]."""
    D = design
    if 'ops' in D:
        return stack_sdf(D['ops'])

    def f(p):
        m = mirror(p)
        cr = ellipsoid(p, *D['cranium'])
        cr = smax(cr, np.abs(p[:, 0]) - D['parietal_plane'], 0.035)          # flat side planes of the skull
        cr = smax(cr, -p[:, 2] - D['occipital_plane'], 0.05)                 # flatter back of the skull
        d = smin(cr, ellipsoid(p, *D['forehead']), 0.05)
        d = smin(d, ellipsoid(p, *D['midface']), 0.06)
        d = smin(d, ellipsoid(m, *D['cheekbone']), 0.035)                     # zygomatic mass
        d = smin(d, ellipsoid(m, *D['cheek']), D.get('cheek_k', 0.06))                        # buccal fill: cheekbone -> jaw
        d = smin(d, round_cone(m, *D['ramus']), 0.035)                         # jaw: ramus up to the ear
        d = smin(d, round_cone(m, *D['mandible']), D.get('jaw_k', 0.035))                      # jaw body: gonial angle -> chin
        d = smin(d, ellipsoid(p, *D['muzzle']), 0.05)
        d = smin(d, ellipsoid(p, *D['chin']), D.get('chin_k', 0.03))
        d = smin(d, round_cone(m, *D['brow']), 0.03)
        d = smin(d, round_cone(p, *D['nose_bridge']), 0.018)
        d = smin(d, ellipsoid(p, *D['nose_tip']), 0.012)
        d = smin(d, ellipsoid(m, *D['nose_wing']), 0.010)
        d = smin(d, ellipsoid(p, *D['upper_lip']), 0.010)
        d = smin(d, ellipsoid(p, *D['lower_lip']), 0.010)
        d = smax(d, -ellipsoid(m, *D['eye_socket']), 0.022)                   # eye sockets
        d = smax(d, -ellipsoid(m, *D['mouth_corner']), 0.008)
        d = smax(d, -ellipsoid(p, *D['under_nose']), 0.008)
        # CHARACTER-FACE-REBUILD-003: eyes sit in the face -- an eyeball dome inside the socket,
        # upper / lower lid rims around it; nostrils, cupid's bow and philtrum on the mouth
        if 'eyeball' in D:
            d = smin(d, ellipsoid(m, *D['eyeball']), 0.004)
        for key in ('upper_lid_in', 'upper_lid_out', 'lower_lid'):
            if key in D:
                d = smin(d, round_cone(m, *D[key]), 0.010)
        if 'nostril' in D:
            d = smax(d, -ellipsoid(m, *D['nostril']), 0.004)
        if 'cupid' in D:
            d = smin(d, ellipsoid(m, *D['cupid']), 0.006)
        if 'philtrum' in D:
            d = smax(d, -ellipsoid(p, *D['philtrum']), 0.006)
        return d
    return f


def gradient(f, p, h=1e-4):
    g = np.zeros_like(p)
    for i in range(3):
        e = np.zeros(3)
        e[i] = h
        g[:, i] = (f(p + e) - f(p - e)) / (2 * h)
    return g


# ---------------------------------------------------------------- retopology

def cube_sphere(n):
    """all-quad cube sphere: unit directions + quad faces (shared vertices welded)."""
    verts, index, faces = [], {}, []
    axes = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 1, 0), (0, 0, -1)),
            ((0, 1, 0), (0, 0, 1), (1, 0, 0)), ((0, -1, 0), (0, 0, -1), (1, 0, 0)),
            ((0, 0, 1), (0, 1, 0), (-1, 0, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]
    for nrm, up, rt in axes:
        nrm, up, rt = map(np.array, (nrm, up, rt))
        ids = {}
        for j in range(n + 1):
            for i in range(n + 1):
                u = math.tan((i / n * 2 - 1) * math.pi / 4)        # equal-angle cube mapping
                v = math.tan((j / n * 2 - 1) * math.pi / 4)
                c = nrm + rt * u + up * v
                key = tuple(np.round(c, 6))
                if key not in index:
                    index[key] = len(verts)
                    verts.append(c / np.linalg.norm(c))
                ids[(i, j)] = index[key]
        for j in range(n):
            for i in range(n):
                q = (ids[(i, j)], ids[(i + 1, j)], ids[(i + 1, j + 1)], ids[(i, j + 1)])
                # outward winding
                a, b, c = (verts[q[0]], verts[q[1]], verts[q[2]])
                if np.dot(np.cross(b - a, c - a), a) < 0:
                    q = q[::-1]
                faces.append(q)
    return np.array(verts), faces


def warp_toward(dirs, axis, a):
    """concentrate directions around `axis` (face centre): theta' = theta - a sin(theta)(1+cos theta)/2.
    Monotonic for a < 1; density x 1/(1-a) at the face, x 1 at the back."""
    axis = np.asarray(axis, float)
    axis /= np.linalg.norm(axis)
    out = []
    for d in dirs:
        c = float(np.clip(d @ axis, -1, 1))
        th = math.acos(c)
        if th < 1e-6 or th > math.pi - 1e-6:
            out.append(d)
            continue
        th2 = th - a * math.sin(th) * (1 + math.cos(th)) / 2
        t = d - axis * c
        t /= np.linalg.norm(t)
        out.append(axis * math.cos(th2) + t * math.sin(th2))
    return np.array(out)


def project_rays(f, c0, dirs, t_max=0.5, step=0.004):
    """first sign change along each ray from the inside point c0, refined by bisection."""
    c0 = np.asarray(c0, float)
    n = len(dirs)
    t_in = np.zeros(n)
    t_out = np.full(n, t_max)
    found = np.zeros(n, bool)
    t = step
    while t <= t_max and not found.all():
        d = f(c0 + dirs * t)
        hit = (d > 0) & ~found
        t_out[hit] = t
        t_in[hit] = t - step
        found |= hit
        t += step
    for _ in range(30):
        tm = 0.5 * (t_in + t_out)
        d = f(c0 + dirs * tm[:, None])
        inside = d < 0
        t_in = np.where(inside, tm, t_in)
        t_out = np.where(inside, t_out, tm)
    return c0 + dirs * (0.5 * (t_in + t_out))[:, None]


def relax_on_surface(f, pts, faces, iters=8, lam=0.35, newton=3):
    nb = [set() for _ in range(len(pts))]
    for q in faces:
        for i in range(4):
            nb[q[i]].update((q[i - 1], q[(i + 1) % 4]))
    nb = [np.array(sorted(s)) for s in nb]
    p = pts.copy()
    for _ in range(iters):
        avg = np.array([p[s].mean(axis=0) for s in nb])
        g = gradient(f, p)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
        mv = avg - p
        mv -= g * np.sum(mv * g, axis=1, keepdims=True)                    # tangential only
        p = p + lam * mv
        for _ in range(newton):
            d = f(p)
            g = gradient(f, p)
            p = p - g * (d / np.maximum(np.sum(g * g, axis=1), 1e-9))[:, None]
    return p


def build(design, n=16, warp=0.55, face_axis=(0.0, -0.25, 1.0), c0=(0.0, -0.02, 0.0)):
    f = head_sdf(design)
    dirs, faces = cube_sphere(n)
    mid = np.abs(dirs[:, 0]) < 1e-9
    dirs = warp_toward(dirs, face_axis, warp)
    dirs[mid, 0] = 0.0
    pts = project_rays(f, c0, dirs)
    pts = relax_on_surface(f, pts, faces)
    pts[mid, 0] = 0.0
    return pts, faces, f


def surface_x(f, y, z, x_max=0.4):
    """the head surface's |x| at height y / depth z (used to seat the ears on the new skull)."""
    lo, hi = 0.0, x_max
    for _ in range(40):
        m = 0.5 * (lo + hi)
        if f(np.array([[m, y, z]]))[0] < 0:
            lo = m
        else:
            hi = m
    return 0.5 * (lo + hi)


def surface_z(f, x, y, z_max=0.40, step=0.002):
    """the front-most head surface depth at (x, y): marches in from the front, then bisects.
    Used to seat face parts (brows) on the sculpt without a projection that can pick the far side."""
    z = z_max
    while z > -z_max and f(np.array([[x, y, z]]))[0] > 0:
        z -= step
    lo, hi = z, z + step
    for _ in range(30):
        m = 0.5 * (lo + hi)
        if f(np.array([[x, y, m]]))[0] < 0:
            lo = m
        else:
            hi = m
    return 0.5 * (lo + hi)
