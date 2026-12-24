"""CHARACTER-REBUILD-010 modelling toolkit: garments, straps and hardware as clean constructed geometry.

Everything is built in three.js coordinates (x: image right seen from the front, y up, z forward; metres) with numpy.
Each primitive writes three UV sets as it is made, so nothing is auto-unwrapped:
  atlas  the surface's own arc lengths (metres): undistorted cloth / leather, packed later
  puv    distance (m) from the panel's u0 / v0 edges   } the materials draw seams, stitches and worn edges
  pdim   distance (m) to the panel's u1 / v1 edges     } from these (FAR where a side is not a real edge)
"""
import math

import numpy as np

FAR = 9.0
TAU = math.tau


def smooth(e0, e1, x):
    t = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def interp(table, x):
    """rows (key, a, b, ...) sorted either way -> interpolated columns at x (monotone cubic: no ledges between rows)"""
    t = np.array(sorted(table), float)
    x = np.atleast_1d(np.asarray(x, float))
    k = t[:, 0]
    out = []
    for c in range(1, t.shape[1]):
        v = t[:, c]
        h = np.diff(k)
        d = np.diff(v) / h
        m = np.zeros(len(k))
        m[0], m[-1] = d[0], d[-1]
        for i in range(1, len(k) - 1):
            if d[i - 1] * d[i] > 0:
                w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        i = np.clip(np.searchsorted(k, x) - 1, 0, len(k) - 2)
        s = np.clip((x - k[i]) / h[i], 0, 1)
        out.append((2 * s ** 3 - 3 * s ** 2 + 1) * v[i] + (s ** 3 - 2 * s ** 2 + s) * h[i] * m[i]
                   + (-2 * s ** 3 + 3 * s ** 2) * v[i + 1] + (s ** 3 - s ** 2) * h[i] * m[i + 1])
    return np.array(out).T


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def catmull(P, n):
    """n points evenly spaced (by arc length) on the Catmull-Rom curve through P"""
    P = np.asarray(P, float)
    if len(P) == 2:
        return P[0] + (P[1] - P[0]) * np.linspace(0, 1, n)[:, None]
    E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(E) - 2):
        t = np.linspace(0, 1, 16, endpoint=False)[:, None]
        a, b, c, d = E[i - 1], E[i], E[i + 1], E[i + 2]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.vstack(out + [P[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]
    q = np.linspace(0, s[-1], n)
    return np.stack([np.interp(q, s, out[:, k]) for k in range(out.shape[1])], 1)


class Geo:
    """verts + polygons with a material index and per-corner UV sets"""

    def __init__(self):
        self.v, self.f, self.m, self.uv, self.puv, self.pdim, self.n = [], [], [], [], [], [], 0
        self.flat = []

    def add(self, verts, faces, mats, uv, puv=None, pdim=None, flat=False):
        """uv / puv / pdim: per face, per corner lists"""
        o = self.n
        self.v.append(np.asarray(verts, float))
        self.n += len(verts)
        for i, f in enumerate(faces):
            self.f.append([o + int(a) for a in f])
            self.m.append(mats if isinstance(mats, str) else mats[i])
            self.uv.append(uv[i])
            self.puv.append(puv[i] if puv is not None else [(FAR, FAR)] * len(f))
            self.pdim.append(pdim[i] if pdim is not None else [(FAR, FAR)] * len(f))
            self.flat.append(flat)
        return self

    def merge(self, g):
        for i, f in enumerate(g.f):
            self.f.append([a + self.n for a in f])
        self.v += g.v
        self.n += g.n
        self.m += g.m
        self.uv += g.uv
        self.puv += g.puv
        self.pdim += g.pdim
        self.flat += g.flat
        return self

    def V(self):
        return np.vstack(self.v)

    def set_v(self, V):
        self.v = [np.asarray(V, float)]
        return self

    def map(self, fn):
        return self.set_v(fn(self.V()))

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def mirror(self):
        g = Geo()
        V = self.V().copy()
        V[:, 0] *= -1
        g.v, g.n = [V], self.n
        g.f = [f[::-1] for f in self.f]
        g.m = list(self.m)
        g.uv = [u[::-1] for u in self.uv]
        g.puv = [u[::-1] for u in self.puv]
        g.pdim = [u[::-1] for u in self.pdim]
        g.flat = list(self.flat)
        return g

    def bvh(self):
        from mathutils.bvhtree import BVHTree
        return BVHTree.FromPolygons([tuple(p) for p in self.V()], self.f)


def merged(*gs):
    g = Geo()
    for x in gs:
        g.merge(x)
    return g


# ----------------------------------------------------------------------------- cloth

def grid_normals(P, wrap=False):
    du = np.roll(P, -1, 1) - np.roll(P, 1, 1) if wrap else np.gradient(P, axis=1)
    dv = np.gradient(P, axis=0)
    return norm(np.cross(dv, du))          # rows run down, columns to +u


def _lengths(P, wrap):
    """arc length along u (centred per row) and v (mean)"""
    Q = np.concatenate([P, P[:, :1]], 1) if wrap else P
    su = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2), 1)], 1)
    sv = np.concatenate([np.zeros((1, P.shape[1])), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    if wrap:
        sv = np.concatenate([sv, sv[:, :1]], 1)
    return su, sv


def cloth(P, th, mat, lining=None, wrap=False, flip=False, inner='full', hem=(1, 1, 1, 1), inner_uv=0.4, round_=0.35, deep=0.0):
    """A thick cloth panel from a grid P[row][col]. Outer face, inner face th behind it, rounded rims.
    inner: 'full', an int (only that many cells in from the rims: the rest is never seen) or None.
    deep: how much further in the inner face lies away from the rims (m): two thin parallel faces cross each other once reduced.
    hem: (u0, u1, v0, v1) which sides are real edges (a rim is built and the hem stitches run there)."""
    P = np.asarray(P, float)
    nv, nu = P.shape[:2]
    N = grid_normals(P, wrap) * (-1 if flip else 1)
    if wrap:
        hem = (0, 0, hem[2], hem[3])
    su, sv = _lengths(P, wrap)
    W, H = su[:, -1:], sv[-1:, :]
    cu = su - W / 2
    g = Geo()
    ncol = nu if wrap else nu - 1
    lining = lining or mat

    def uvs(i, j, dy=0.0):
        return (cu[i, j] + 50.0, -sv[i, j] + dy)

    def pq(i, j):
        a = (su[i, j] if hem[0] else FAR, sv[i, j] if hem[2] else FAR)
        b = (W[i, 0] - su[i, j] if hem[1] else FAR, H[0, j] - sv[i, j] if hem[3] else FAR)
        return a, b

    # outer face
    faces, uv, pa, pb = [], [], [], []
    for i in range(nv - 1):
        for j in range(ncol):
            c = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if flip:
                c = c[::-1]
            faces.append([a * nu + b % nu for a, b in c])
            uv.append([uvs(a, b) for a, b in c])
            pp = [pq(a, b) for a, b in c]
            pa.append([p[0] for p in pp])
            pb.append([p[1] for p in pp])
    verts = [P.reshape(-1, 3)]
    n0 = nv * nu
    if inner is not None:
        near = np.full((nv, nu), 9.0)
        for k_, d_ in ((0, su), (1, W - su), (2, sv), (3, H - sv)):
            if hem[k_]:
                near = np.minimum(near, d_[:nv, :nu])
        verts.append((P - N * (th + deep * np.clip(near / .10, 0, 1))[..., None]).reshape(-1, 3))
        k = 10 ** 6 if inner == 'full' else inner
        fi, ui = [], []
        for i in range(nv - 1):
            for j in range(ncol):
                near = min(i if hem[2] else 10 ** 5, nv - 2 - i if hem[3] else 10 ** 5,
                           j if hem[0] else 10 ** 5, nu - 2 - j if hem[1] else 10 ** 5)
                if near >= k:
                    continue
                c = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                if flip:
                    c = c[::-1]
                fi.append([n0 + a * nu + b % nu for a, b in c])
                ui.append([(u * inner_uv - 500.0, v * inner_uv) for u, v in (uvs(a, b) for a, b in c)])
    # rims: a middle row pushed out between the two faces rounds the edge
    sides = []
    if hem[2]:
        sides.append([(0, j) for j in range(nu + (1 if wrap else 0))])
    if hem[3]:
        sides.append([(nv - 1, j) for j in range(nu - (0 if wrap else 1), -1, -1)])
    if hem[0]:
        sides.append([(i, 0) for i in range(nv - 1, -1, -1)])
    if hem[1]:
        sides.append([(i, nu - 1) for i in range(nv)])
    fr, ur, pra, prb = [], [], [], []
    base = n0 * (2 if inner is not None else 1)
    extra = []
    for path in sides:
        inward = {0: (1, 0), nv - 1: (-1, 0)}
        for a, b in path:
            b_ = b % nu
            if path[0][0] == path[-1][0]:                         # v side
                d = P[a, b_] - P[a + inward[a][0], b_]
            else:
                d = P[a, b_] - P[a, b_ + (1 if b_ == 0 else -1)]
            extra.append(P[a, b_] - N[a, b_] * th * 0.5 + norm(d) * th * round_)
        m0 = base + len(extra) - len(path)
        for k in range(len(path) - 1):
            (a, b), (c, d) = path[k], path[k + 1]
            o1, o2 = a * nu + b % nu, c * nu + d % nu
            u1, u2 = uvs(a, b), uvs(c, d)
            # the rim continues the outer island outward
            if path[0][0] == path[-1][0]:
                s = 1 if a == 0 else -1
                w1, w2 = (u1[0], u1[1] + s * th * 0.7), (u2[0], u2[1] + s * th * 0.7)
                x1, x2 = (u1[0], u1[1] + s * th * 1.4), (u2[0], u2[1] + s * th * 1.4)
            else:
                s = -1 if b == 0 else 1
                w1, w2 = (u1[0] + s * th * 0.7, u1[1]), (u2[0] + s * th * 0.7, u2[1])
                x1, x2 = (u1[0] + s * th * 1.4, u1[1]), (u2[0] + s * th * 1.4, u2[1])
            q = [[o1, o2, m0 + k + 1, m0 + k]]
            uu = [[u1, u2, w2, w1]]
            if inner is not None:
                q.append([m0 + k, m0 + k + 1, n0 + o2, n0 + o1])
                uu.append([w1, w2, x2, x1])
            for f, w in zip(q, uu):
                if flip:
                    f, w = f[::-1], w[::-1]
                fr.append(f)
                ur.append(w)
                pra.append([(0.0, 0.0)] * 4)
                prb.append([(FAR, FAR)] * 4)
    allv = np.vstack(verts + ([np.array(extra)] if extra else []))
    F = faces + (fi if inner is not None else []) + fr
    mats = [mat] * len(faces) + ([lining] * len(fi) if inner is not None else []) + [mat] * len(fr)
    ni = len(fi) if inner is not None else 0
    g.add(allv, F, mats, uv + (ui if inner is not None else []) + ur,
          pa + [[(FAR, FAR)] * 4] * ni + pra, pb + [[(FAR, FAR)] * 4] * ni + prb)
    return g


# ----------------------------------------------------------------------------- sweeps

def frames(path, up):
    """tangent, normal (as near `up` as possible; up: one vector or one per point), side"""
    P = np.asarray(path, float)
    T = norm(np.gradient(P, axis=0))
    U = np.broadcast_to(np.asarray(up, float), P.shape)
    N = norm(U - T * np.sum(U * T, 1, keepdims=True))
    return T, N, np.cross(T, N)


def sweep(path, up, prof, mat, cap=True, scale=None, edge=False, vscale=1.0, flat=False):
    """Closed profile prof[k] = (side, height) swept along path. scale(t) -> (sx, sy). edge: the profile's extreme
    side positions are panel edges (straps: stitches run beside them)."""
    P = np.asarray(path, float)
    T, N, B = frames(P, up)
    prof = np.asarray(prof, float)
    m, k = len(P), len(prof)
    t = np.linspace(0, 1, m)
    sc = np.array([scale(x) if scale else (1.0, 1.0) for x in t], float)
    V = (P[:, None] + B[:, None] * (prof[None, :, 0:1] * sc[:, None, 0:1]) + N[:, None] * (prof[None, :, 1:2] * sc[:, None, 1:2]))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    ring = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([prof, prof[:1]]), axis=0), axis=1))]
    lo, hi = prof[:, 0].min(), prof[:, 0].max()
    faces, uv, pa, pb = [], [], [], []
    # orientation: outward for a profile given counter-clockwise in (side, height)
    area = 0.5 * np.sum(prof[:, 0] * np.roll(prof[:, 1], -1) - np.roll(prof[:, 0], -1) * prof[:, 1])
    for i in range(m - 1):
        for j in range(k):
            j2 = (j + 1) % k
            c = [(i, j, ring[j]), (i, j2, ring[j + 1]), (i + 1, j2, ring[j + 1]), (i + 1, j, ring[j])]
            if area > 0:
                c = c[::-1]
            faces.append([a * k + b for a, b, _ in c])
            uv.append([(r + 50, s[a] * vscale) for a, b, r in c])
            if edge:
                pa.append([(prof[b, 0] - lo, s[a]) for a, b, r in c])
                pb.append([(hi - prof[b, 0], s[-1] - s[a]) for a, b, r in c])
    if cap:
        for i, rev in ((0, area > 0), (m - 1, area < 0)):
            f = [i * k + j for j in range(k)]
            u = [(-50 + prof[j, 0] * sc[i, 0], prof[j, 1] * sc[i, 1] + 3 * i) for j in range(k)]
            if not rev:
                f, u = f[::-1], u[::-1]
            faces.append(f)
            uv.append(u)
            if edge:
                pa.append([(0, 0)] * k)
                pb.append([(0, 0)] * k)
    return Geo().add(V.reshape(-1, 3), faces, mat, uv, pa if edge else None, pb if edge else None, flat)


def strap_profile(w, th, bev=0.0025):
    """a flat strap: base on the surface, bevelled top edges"""
    h = w / 2
    return [(-h, -0.001), (h, -0.001), (h, th - bev), (h - bev, th), (-h + bev, th), (-h, th - bev)]


def tube_profile(r, n=6, ry=None):
    return [(r * math.cos(TAU * i / n), (ry or r) * math.sin(TAU * i / n)) for i in range(n)]


# ----------------------------------------------------------------------------- hardware in a local frame

class Frame:
    """origin + right (r), up (u), out (n)"""

    def __init__(self, o, n, u=(0, 1, 0), roll=0.0):
        self.o = np.asarray(o, float)
        self.n = norm(n)
        u = np.asarray(u, float)
        self.u = norm(u - self.n * u.dot(self.n))
        self.r = np.cross(self.u, self.n)
        if roll:
            c, s = math.cos(roll), math.sin(roll)
            self.r, self.u = self.r * c + self.u * s, self.u * c - self.r * s

    def at(self, x, y, z=0.0):
        return self.o + self.r * x + self.u * y + self.n * z

    def map(self, V):
        return self.o + V[:, :1] * self.r + V[:, 1:2] * self.u + V[:, 2:3] * self.n

    def shift(self, x, y, z=0.0):
        f = Frame.__new__(Frame)
        f.o, f.r, f.u, f.n = self.at(x, y, z), self.r, self.u, self.n
        return f


def rounded_rect(w, h, r, k=3):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts)


def inset(poly, d):
    """offset a counter-clockwise polygon inward by d (mitred)"""
    P = np.asarray(poly, float)
    e = norm(np.roll(P, -1, 0) - P)
    n = np.stack([-e[:, 1], e[:, 0]], 1)
    n0, n1 = np.roll(n, 1, 0), n
    b = n0 + n1
    return P + b * (d / np.maximum(1 + np.sum(n0 * n1, 1), 0.35))[:, None]


def pad(outline, depth, bev, mat, frame=None, back=False, steps=2, top_mat=None, bulge=0.0):
    """An outline (local x, y; counter-clockwise) raised to `depth` with a rounded top edge: plates, soles, pouches"""
    P = np.asarray(outline, float)
    n = len(P)
    rings = [(P, 0.0)]
    if back:
        rings = [(inset(P, bev * 0.6), 0.0), (P, bev * 0.6)]
    for i in range(steps + 1):
        a = math.pi / 2 * i / steps
        rings.append((inset(P, bev * (1 - math.cos(a))) if i else P, depth - bev + bev * math.sin(a)))
    V = np.vstack([np.c_[r, np.full(n, z)] for r, z in rings])
    per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([P, P[:1]]), axis=0), axis=1))]
    prof = np.r_[0, np.cumsum([np.linalg.norm(rings[i + 1][0][0] - rings[i][0][0]) + abs(rings[i + 1][1] - rings[i][1])
                               for i in range(len(rings) - 1)])]
    faces, uv, pa, mats = [], [], [], []
    for i in range(len(rings) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            faces.append([i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j])
            uv.append([(per[j], prof[i] - 20), (per[j + 1], prof[i] - 20), (per[j + 1], prof[i + 1] - 20), (per[j], prof[i + 1] - 20)])
            pa.append([(prof[-1] - prof[i], FAR)] * 2 + [(prof[-1] - prof[i + 1], FAR)] * 2)
            mats.append(mat)
    top = (len(rings) - 1) * n
    c = rings[-1][0].mean(0)
    V = np.vstack([V, [[c[0], c[1], depth + bulge]]])
    ci = len(V) - 1
    # the top: a ring half way in, then a fan (distances to the edge stay readable for the worn-edge shading)
    mid = c + (rings[-1][0] - c) * 0.72
    V = np.vstack([V, np.c_[mid, np.full(n, depth + bulge * 0.55)]])
    ed = np.linalg.norm(rings[-1][0] - mid, axis=1)
    for j in range(n):
        j2 = (j + 1) % n
        a, b, m1, m2 = rings[-1][0][j], rings[-1][0][j2], mid[j], mid[j2]
        faces.append([top + j, top + j2, ci + 1 + j2, ci + 1 + j])
        uv.append([tuple(q + 30) for q in (a, b, m2, m1)])
        pa.append([(0.0, FAR), (0.0, FAR), (ed[j2], FAR), (ed[j], FAR)])
        faces.append([ci + 1 + j, ci + 1 + j2, ci])
        uv.append([tuple(q + 30) for q in (m1, m2, c)])
        pa.append([(ed[j], FAR), (ed[j2], FAR), (ed.max() * 2, FAR)])
        mats += [top_mat or mat] * 2
    if back:
        faces.append(list(range(n))[::-1])
        uv.append([tuple(q * 0.3 - 40) for q in rings[0][0]][::-1])
        pa.append([(FAR, FAR)] * n)
        mats.append(mat)
    g = Geo().add(V, faces, mats, uv, pa, [[(FAR, FAR)] * len(f) for f in faces])
    if frame is not None:
        g.map(frame.map)
    return g


def rivet(frame, r=0.006, h=0.004, mat='brass', n=7):
    V = [(r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), -0.0008) for i in range(n)]
    V += [(r * 0.72 * math.cos(TAU * i / n), r * 0.72 * math.sin(TAU * i / n), h * 0.75) for i in range(n)] + [(0, 0, h)]
    F, U = [], []
    for i in range(n):
        j = (i + 1) % n
        F += [[i, j, n + j, n + i], [n + i, n + j, 2 * n]]
        U += [[(V[k][0] * 1.4, V[k][1] * 1.4) for k in (i, j, n + j, n + i)], [(V[k][0] * 1.4, V[k][1] * 1.4) for k in (n + i, n + j, 2 * n)]]
    g = Geo().add(V, F, mat, U)
    return g.map(frame.map)


def ring_loop(outline, r, mat, frame, lift=0.0, ry=None, n=6):
    """a wire / bar bent into a closed outline (buckle frames, rings)"""
    P = np.c_[np.asarray(outline, float), np.full(len(outline), lift)]
    m = len(P)
    T = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    N = np.tile([0.0, 0.0, 1.0], (m, 1))
    B = np.cross(T, N)
    pr = np.array(tube_profile(1.0, n)) * (r, ry or r)
    V = (P[:, None] + B[:, None] * pr[None, :, :1] + N[:, None] * pr[None, :, 1:2]).reshape(-1, 3)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))]
    F, U = [], []
    for i in range(m):
        for j in range(n):
            i2, j2 = (i + 1) % m, (j + 1) % n
            F.append([i * n + j, i2 * n + j, i2 * n + j2, i * n + j2])
            U.append([(s[i], j * r), (s[i + 1], j * r), (s[i + 1], (j + 1) * r), (s[i], (j + 1) * r)])
    return Geo().add(V, F, mat, U).map(frame.map)


def buckle(frame, w, h, r=0.0048, mat='brass', prong=True, lift=0.006):
    """rectangular buckle; the strap runs along the frame's x"""
    g = ring_loop(rounded_rect(w, h, min(w, h) * 0.18, 2), r, mat, frame, lift)
    if prong:
        g.merge(sweep([frame.at(-w * 0.05, 0, lift + 0.004), frame.at(w * 0.25, 0, lift + 0.007), frame.at(w * 0.55, 0, lift + 0.003)],
                      frame.n, tube_profile(r * 0.62, 5), mat))
        g.merge(sweep([frame.at(-w * 0.05, -h * 0.42, lift), frame.at(-w * 0.05, h * 0.42, lift)], frame.n, tube_profile(r * 0.7, 5), mat))
    return g


# ----------------------------------------------------------------------------- draping on what is underneath

class Wrap:
    """Rays toward a vertical axis onto the meshes underneath: where a strap or a panel lies on the body"""

    def __init__(self, geos, cx=0.0, cz=0.025):
        self.t = merged(*geos).bvh() if not isinstance(geos, Geo) else geos.bvh()
        self.c = np.array([cx, 0.0, cz])

    def dirs(self, az):
        a = np.radians(az)
        return np.stack([np.sin(a), np.zeros_like(a), np.cos(a)], -1)

    def radius(self, az, y, default=0.2):
        d = self.dirs(np.float64(az))
        o = self.c + d * 1.2
        o[1] = y
        h = self.t.ray_cast(tuple(o), tuple(-d), 1.2)
        return 1.2 - h[3] if h[0] is not None else default

    def az_of(self, x, y, front=True):
        """azimuth of the surface point seen at image x on the front (or back)"""
        s = 1 if front else -1
        h = self.t.ray_cast((x, y, s * 1.5), (0, 0, -s), 3)
        z = h[0][2] if h[0] is not None else s * 0.1
        return math.degrees(math.atan2(x - self.c[0], z - self.c[2])) % 360

    def path(self, ctrl, n, off=0.0, taut=6):
        """ctrl: (az, y) points -> n points lying on the surface, pulled taut over hollows. Returns points, normals"""
        q = catmull(np.array([(a * 0.0035, y) for a, y in ctrl]), n)
        az, y = q[:, 0] / 0.0035, q[:, 1]
        r = np.array([self.radius(a, b) for a, b in zip(az, y)])
        for _ in range(taut):
            r[1:-1] = np.maximum(r[1:-1], (r[:-2] + r[2:]) / 2)
        for _ in range(2):
            r[1:-1] = np.maximum(r[1:-1], (r[:-2] + 2 * r[1:-1] + r[2:]) / 4)
        d = self.dirs(az)
        P = self.c + d * (r + off)[:, None]
        P[:, 1] = y
        # normals: the radius field's slope in y and around
        e = 0.02
        dy = np.array([(self.radius(a, b + e) - self.radius(a, b - e)) / (2 * e) for a, b in zip(az, y)])
        dy = np.clip(np.convolve(np.pad(dy, 2, 'edge'), np.ones(5) / 5, 'valid'), -1.2, 1.2)
        N = norm(d - np.array([0, 1, 0]) * dy[:, None])
        return P, N

    def frame(self, az, y, off=0.0, roll=0.0):
        P, N = self.path([(az - 4, y), (az, y), (az + 4, y)], 3, off)
        return Frame(P[1], N[1], roll=roll)


def strap(wrap, ctrl, w, th, mat, n=24, off=0.0, taut=6, tip=False):
    P, N = wrap.path(ctrl, n, off, taut)
    sc = (lambda t: (1.0 if t < 1 - 1.5 / n else 0.45, 1.0)) if tip else None
    return sweep(P, N, strap_profile(w, th), mat, scale=sc, edge=True), P, N


def on_path(P, N, t, lift=0.0):
    """Frame at t in [0, 1] of a strap path: x along the strap, n out"""
    i = t * (len(P) - 1)
    a, b = int(math.floor(i)), min(int(math.floor(i)) + 1, len(P) - 1)
    k = i - a
    o, n = P[a] * (1 - k) + P[b] * k, norm(N[a] * (1 - k) + N[b] * k)
    T = norm(P[min(a + 1, len(P) - 1)] - P[max(a - 1, 0)] if a < len(P) - 1 else P[-1] - P[-2])
    u = np.cross(n, T)
    return Frame(o + n * lift, n, u)
