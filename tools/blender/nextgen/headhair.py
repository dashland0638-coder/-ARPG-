"""CHARACTER-REBUILD-010: head, face surface, ears and hair.

Head: the signed-distance head traced from sheet 4 (rebuild/sheet_face.py), with the eyes left as a gently bulging
closed surface (eyes, brows and mouth are painted: Human Decision CHARACTER-REBUILD-007/008), a softer nose bridge, and a
jaw line that rises to the ear. Scaled about the chin to the head size of the full-body art (chin to hair top = 0.15 of
the figure).
The front of the head is its own mesh ('face') with its own UV square, so an expression is one tile of a face atlas and
can never appear on the back of the head.
Hair: leaf-section locks that all grow from the off-centre crown and lie over one another in tiers (fringe, crown,
sides, back, nape), traced from the front art and sheet 1 / 4's turnarounds.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [p for p in (os.path.dirname(HERE), os.path.join(os.path.dirname(HERE), 'rebuild')) if p not in sys.path]

from geo import FAR, Geo, catmull, cloth, frames, interp, merged, norm, smooth, sweep  # noqa: E402

K = 0.96                                     # head scale about the chin
CHIN = 2.2124
NOSE_Z = .251
C0 = np.array([0.0, 2.4437, .070])           # cranium centre before scaling
PIV = np.array([0.0, CHIN, .070])
HEAD_FWD = .004


def to_world(P):
    return (np.asarray(P, float) - PIV) * [K, KY, K] + PIV + [0, 0, HEAD_FWD]


def configure(k, ky=None):
    """head scale about the chin (the swordsman .96; each character's own from its design sheet); ky: upright, when the face is shorter"""
    global K, KY, CC, RX, RY, RZ
    K, KY = k, ky or k
    CC = to_world(C0)
    RX, RY, RZ = .1496 * K, .1584 * KY, .1684 * K


configure(K)


# FACE-PROPORTION (PR #174 round 2): measured with the head level, in units of eye line -> chin (sheet 1: portrait and front
# head). Width of the face relative to the traced loft, by row: temples, cheek bones, mouth, jaw and chin each their own
WIDTH = [(178, 1.0), (192, .95), (204, .895), (216, .875), (232, .865), (244, .865), (252, .86), (258, .845), (264, .815), (270, .78), (276, .76), (281, .78)]
RISE = [(222, 0.0), (238, 1.9), (257, 1.9), (266, .6), (272, -.4), (277, -1.3), (281, -1.3)]     # px up: nose and mouth; the chin tip goes down


NOSE = .75                                    # how much of its own shading the nose keeps


def face_style():
    """the swordsman's own values (every other character's module has the same function)"""
    global NOSE
    import facepaint as FP
    import mats as MA
    FP.style(skin=0xe9ad8c, LASH=1.15, NOSE=.8, BLUSH=.4)
    MA.SHEEN = 0x9a7a66
    NOSE = .6


def slim(P, rows):
    """x of head vertices (wire px or metres alike: a factor), and the rise in px. The nose and the lips keep their width"""
    k = interp([(r, w, w) for r, w in WIDTH], rows)[..., 0]
    k = 1 - (1 - k) * smooth(NOSE_Z - .335, NOSE_Z - .25, P[:, 2])         # the back of the skull keeps its width
    core = np.exp(-(P[:, 0] / .030) ** 2) * smooth(224, 236, rows) * smooth(268, 258, rows)
    k = k + (.97 - k) * core
    up = np.interp(rows, [r for r, _ in RISE], [u for _, u in RISE]) * smooth(NOSE_Z - .16, NOSE_Z - .06, P[:, 2])
    up = np.where(up < 0, up * np.exp(-(P[:, 0] / .045) ** 2), up)
    return k, up


def face_obj():
    """sheet_face.Face with this model's adjustments"""
    import sheet_face as SF
    from sfchar import headsdf as HS
    SF.SOCKET = ((30.0, 213.0, 1200.0), (1.0, 1.0, 1.0))
    SF.MID_HW = [(194, 0.0), (201, 13.0), (212, 11.0), (225, 9.5), (233, 9.5), (238, 9.5), (242, 9.5), (246, 8.0), (252, 15.0),
                 (256, 16.0), (260, 14.0), (265, 16.5), (270, 16.0), (274, 13.0), (277.5, 0.0)]
    SF.RELIEF = {'wing': ((7.0, 240.6), (2.6, 2.4), 2.0), 'nostril': ((4.4, 243.2), (2.0, 1.2), -1.4),
                 'cheek': ((30.0, 231.0), (12.0, 9.0), 1.9), 'lower_cheek': ((26.0, 250.0), (10.0, 8.0), .5),
                 'socket': ((27.0, 209.0), (15.0, 8.0), -3.4), 'eye': ((30.0, 213.5), (12.0, 7.0), 2.8),
                 'brow': ((27.0, 197.5), (17.0, 4.5), 1.0), 'lipcorner': ((15.0, 256.6), (2.4, 2.4), -1.0)}
    SF.PARTING = {'row': 255.9, 'corner_row': 256.2, 'depth': .9, 'sigma': .9, 'half_w': 14.0}

    class NextFace(SF.Face):
        def sdf(self):
            base = super().sdf()
            zn, S = self.zn, SF.S

            def f(P):
                d = base(P)
                rows, col = self.row(P[:, 1]), self.col(P[:, 2])
                low = 280.8 - 27.0 * smooth(1283, 1345, col)             # the jaw line rises toward the ear
                return HS.smax(d, (rows - low) * S * .86, .012)
            return f
    return NextFace(NOSE_Z), SF


FACE_AZ = 78.0                               # the face mesh covers this far to each side of the front
FACE_ROWS = (176.0, 282.0)


def face_uv(P, row):
    """unscaled head coords -> the face square: azimuth about the ear plane axis (little stretch at 45 degrees)"""
    zc = NOSE_Z + (1251.0 - 1330.0) * .002514
    az = np.degrees(np.arctan2(P[:, 0], P[:, 2] - zc))
    return np.stack([.5 + az / (2 * FACE_AZ + 8), 1 - (row - FACE_ROWS[0]) / (FACE_ROWS[1] - FACE_ROWS[0])], 1)


def head():
    """(skull Geo, face Geo). The face Geo's atlas UV is the face square; both share their border vertices' positions"""
    import bpy
    os.environ['SF_FACE_NOCUT'] = '1'
    fo, SF = face_obj()
    tmp = bpy.data.collections.new('tmp_head')
    ob = SF.Face.head(fo, tmp, n=10)
    me = ob.data
    B = np.array([v.co[:] for v in me.vertices])
    P = np.c_[B[:, 0], B[:, 2], -B[:, 1]]
    F = [list(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob, do_unlink=True)
    rows = fo.row(P[:, 1])
    uv = face_uv(P, rows)
    az = (uv[:, 0] - .5) * (2 * FACE_AZ + 8)
    # smooth normals from the whole head, kept on both sides of the split
    N = np.zeros_like(P)
    for f in F:
        for k in range(1, len(f) - 1):
            n = np.cross(P[f[k]] - P[f[0]], P[f[k + 1]] - P[f[0]])
            N[[f[0], f[k], f[k + 1]]] += n
    N = norm(N)
    # painted-face shading: round the mouth and chin the normals lean to one smooth curve that looks a little up, so light
    # from above does not draw a grey muzzle there (the shape itself, and the profile, are untouched)
    k = .74 * smooth(208, 238, rows) * smooth(281, 260, rows) * (1 - smooth(30, 84, np.abs(az)))
    k *= 1 - NOSE * np.exp(-(az / 11) ** 2 - ((rows - 232) / 14) ** 2)          # the nose keeps its own form
    S = norm(np.stack([np.sin(np.radians(az)) * .85, np.full(len(P), .16), np.cos(np.radians(az))], 1))
    N = norm(N * (1 - k[:, None]) + S * k[:, None])
    W = to_world(P)
    kx, up = slim(P, rows)
    W[:, 0] *= kx
    W[:, 1] += up * .002514 * KY
    W[:, 2] -= .010 * smooth(272, 281.5, rows) ** 1.5 * smooth(NOSE_Z - .14, NOSE_Z - .04, P[:, 2])     # the chin turns under
    P = P.copy()
    P[:, 0] *= kx                                                          # the painted features are placed on the real widths
    parts = []
    # the jaw's underside belongs to the skull: seen from the front it would lie over the chin's texture. Only the one
    # connected patch: single facets of the lips, nose and chin that look down stay on the face
    fn = lambda f: norm(np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]))[1]
    down = [k for k, f in enumerate(F) if fn(f) < -.72 and rows[f].mean() > 250]
    par = {k: k for k in down}

    def find(k):
        while par[k] != k:
            k = par[k]
        return k
    seen = {}
    for k in down:
        for i in F[k]:
            if i in seen:
                par[find(k)] = find(seen[i])
            seen[i] = k
    size = {}
    for k in down:
        size[find(k)] = size.get(find(k), 0) + 1
    big = max(size, key=size.get)
    under = {k for k in down if find(k) == big}
    for front in (False, True):
        sel = [f for k, f in enumerate(F) if (k not in under and all(abs(az[i]) < FACE_AZ and FACE_ROWS[0] < rows[i] < FACE_ROWS[1] and P[i, 2] > NOSE_Z - .20 for i in f)) == front]
        ids = sorted({i for f in sel for i in f})
        m = {i: k for k, i in enumerate(ids)}
        if front:
            U = [[tuple(uv[i]) for i in f] for f in sel]
        else:                                                              # skull: mostly under the hair
            U = []
            for f in sel:
                c = P[f].mean(0) - C0
                k = int(np.argmax(np.abs(c) * [1.7, .75, 1.0]))               # the side of the jaw is one piece: no seam beside the ear
                o = [i for i in range(3) if i != k]
                s = 7 * (k * 2 + (c[k] > 0))
                U.append([(P[i, o[0]] + s, P[i, o[1]]) for i in f])
        g = Geo().add(W[ids], [[m[i] for i in f] for f in sel], 'face' if front else 'skin', U)
        g.normals = N[ids]
        g.wire = (P[ids], rows[ids])
        parts.append(g)
    return parts


def ear():
    """+x ear: a cupped shell with a rolled rim and lobe"""
    # outline in (back, up) metres about the ear centre, before scaling
    rim = catmull([(-.018, .030), (-.004, .046), (.016, .047), (.030, .030), (.029, .006), (.019, -.016), (.010, -.035), (-.003, -.043), (-.014, -.038), (-.019, -.020)], 18)
    c = np.array([.1245, CHIN + (278 - 227.0) * .002514, NOSE_Z + (1251 - 1338.0) * .002514])
    st = []
    for k, (sc, out) in enumerate(((1.0, -.016), (1.04, .004), (1.0, .013), (.84, .012), (.66, .004), (.30, .002))):
        ring = []
        for b, u in rim:
            lobe = .30 + .70 * float(smooth(-.044, .004, u))
            tilt = .64 * (b + .02) * lobe                                         # the back edge stands off the head
            ring.append(c + np.array([out * (.45 + .55 * lobe) + tilt, u * sc + .002 * (1 - sc), -b * sc]))
        st.append(ring)
    P = np.array(st)
    g = cloth(P[::1], .002, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))
    n = P.shape[1]
    ce = P[-1].mean(0)
    V = np.vstack([P[-1], [ce]])
    g.merge(Geo().add(V, [[(i + 1) % n, i, n] for i in range(n)], 'skin', [[(V[k][2], V[k][1] - 80) for k in ((i + 1) % n, i, n)] for i in range(n)]))
    return g.map(to_world)


# ------------------------------------------------------------------------------------------------ hair

def surf(az, el):
    """the hair's base surface: the cranium above its equator, falling to the nape below (el -90 = 0.2 m lower)"""
    az, el = np.radians(np.asarray(az, float)), np.asarray(el, float)
    up = np.radians(np.maximum(el, 0))
    dn = np.maximum(-el, 0)
    back = (1 - np.cos(az)) / 2
    k = interp([(0, 1, 1), (20, .985, 1.0), (40, .935, .93), (60, .885, .78), (90, .80, .58)], dn)
    rh = np.cos(up) * (k[..., 0] * (1 - back) + k[..., 1] * back)
    y = CC[1] + RY * np.sin(up) * 1.02 - dn / 90 * .200
    return np.stack([CC[0] + RX * 1.02 * rh * np.sin(az), y, CC[2] + RZ * rh * np.cos(az)], -1)


def dir_of(az, el):
    a, e = math.radians(az), math.radians(el)
    return np.array([math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)])


STYLE = None                                 # the full, curling locks (CHARACTER-HAIR-REBUILD-001); None: the flat blades of before (tavern folk)
TUFT = np.array([(-1, 0), (-.74, .56), (-.30, .95), (.16, 1.0), (.62, .70), (1, 0), (.0, -.42)])


def style(**k):
    """vol: how far the mass stands off the skull (m), kept from the brow; w / th: size of the locks; curl: how far a tip turns
    out (rad at flick .05); at: where along the lock the turn begins; wave: sideways S"""
    global STYLE
    STYLE = dict(vol=.030, w=1.25, th=1.45, curl=1.55, at=.44, wave=1.35, brow=.12, top=1.0, short=.10, nape=1.0) | k


def turn_out(P, N, ang, at, sweep_=0.0):
    """roll the end of a lock about its own width: the steps after `at` are turned from the way it runs towards N (out), so the
    tip keeps its length and hooks; sweep_: the same, sideways"""
    d = np.diff(P, axis=0)
    u = np.linspace(0, 1, len(d))
    q = np.clip((u - at) / (1 - at), 0, 1) ** 1.25
    T = norm(d)
    n = norm(N[:-1] - T * np.sum(N[:-1] * T, 1, keepdims=True))
    b = np.cross(T, n)
    L = np.linalg.norm(d, axis=1, keepdims=True)
    a, c = (ang * q)[:, None], (sweep_ * q)[:, None]
    D = norm((T * np.cos(a) + n * np.sin(a)) * np.cos(c) + b * np.sin(c))
    o = np.vstack([P[:1], P[:1] + np.cumsum(D * L, 0)])
    n2 = n * np.cos(a) - T * np.sin(a)
    return o, np.vstack([n2, n2[-1:]])


CROWN = (32.0, 66.0)                         # where every lock grows from (front, a little to +x)
PROF = np.array([(-1, 0), (-.66, .62), (-.22, 1.0), (.18, .80), (.52, .86), (.84, .42), (1, 0), (0, -.30)])


def lock(az, el, s0=0.0, w=.034, th=.016, lift=.006, puff=.012, flick=.02, bend=0.0, turn=0.0, side=0.0, n=None, start=None, root=.55):
    """One lock. (az, el): where its tip lies; s0: how far along the way from the crown it starts; lift: height of its
    base over the scalp; puff: arch in the middle; flick: how far the tip leaves the head; bend: sideways curve (m);
    side: extra azimuth the tip swings; turn: roll of the section (rad)"""
    n = n or (14 if STYLE else 13)
    # the way: a great circle from the crown to the head's equator over this azimuth, then straight down
    a, eq = dir_of(*(start or CROWN)), max(el, 0.0)
    b = dir_of(az, eq)
    om = math.acos(max(-1, min(1, a.dot(b))))
    down = math.radians(eq - el)
    t = np.linspace(0, 1, n)
    q = s0 + (1 - s0) * t
    front = float(smooth(66, 34, abs((az + 180) % 360 - 180)) * smooth(40, 14, el))        # a lock whose tip lies on the brow
    if STYLE:
        q = s0 + (1 - s0 - STYLE['short'] * front) * t
    r = np.linspace(0, 1, 80)
    d1 = r * (om + down)
    k = np.minimum(d1 / om, 1.0)
    D = (np.sin((1 - k) * om)[:, None] * a + np.sin(k * om)[:, None] * b) / math.sin(om)
    A = np.degrees(np.unwrap(np.arctan2(D[:, 0], D[:, 2])))
    E = np.degrees(np.arcsin(np.clip(D[:, 1], -1, 1))) - np.degrees(np.maximum(0, d1 - om))
    ker = np.ones(17) / 17                                                 # round the turn at the equator
    A, E = (np.convolve(np.pad(v, 8, 'reflect', reflect_type='odd'), ker, 'valid') for v in (A, E))
    A, E = np.interp(q, r, A), np.interp(q, r, E)
    A = A + side * t ** 3
    S = surf(A, E)
    e = 1.5
    ta = surf(A + e, E) - surf(A - e, E)
    te = surf(A, E + e) - surf(A, E - e)
    N = np.cross(ta, te)
    N = norm(N * np.sign(np.sum(N * (S - CC), 1, keepdims=True)))
    if STYLE:
        st = STYLE
        vol = st['vol'] * (.55 + .45 * smooth(0, .16, q)) * (1 - (1 - st['brow']) * front * smooth(.12, .70, t)) * (st['top'] if el > 30 else 1)
        low = smooth(-20, -80, E)                                             # the nape stays by the neck
        h = lift + vol * (1 - (.8 if st['nape'] else 1.0) * low) + puff * (.55 if el > 30 else 1.0) * np.sin(np.pi * np.minimum(1, t * 1.05))
        P = S + N * h[:, None]
        T = norm(np.gradient(P, axis=0))
        k = bend * st['wave']
        P = P + np.cross(T, N) * (k * np.sin(np.pi * t) + k * -.6 * t ** 2)[:, None]
        P, N = turn_out(P, N, st['curl'] * (1 - .45 * front) * (st['nape'] if el < -40 else 1) * min(1.25, (flick / .05) ** .8), st['at'] + .16 * front, -np.sign(bend) * .35 * min(1, flick / .03))
        if turn:
            B = np.cross(norm(np.gradient(P, axis=0)), N)
            r = turn * t
            N = N * np.cos(r)[:, None] + B * np.sin(r)[:, None]
        return leaf(P, N, w * st['w'] * (1 + .22 * float(smooth(.03, .06, flick))), th * st['th'], root)
    h = lift + puff * np.sin(np.pi * np.minimum(1, t * 1.05)) + flick * np.maximum(0, (t - .40) / .60) ** 2.0
    P = S + N * h[:, None]
    T = norm(np.gradient(P, axis=0))
    P = P + np.cross(T, N) * (bend * np.sin(np.pi * t) + bend * -.5 * t ** 2)[:, None]
    P[:, 1] += flick * .75 * np.maximum(0, (t - .62) / .38) ** 2             # tips turn up
    if turn:
        B = np.cross(T, N)
        r = turn * t
        N = N * np.cos(r)[:, None] + B * np.sin(r)[:, None]
    return leaf(P, N, w, th, root)


def leaf(P, N, w, th, root=.55, prof=None, late=False):
    prof = TUFT if prof is None and STYLE else PROF if prof is None else prof
    def sc(t):
        if late:
            q = (1 - .42 * t) * (1 if t < .72 else max(.03, 1 - ((t - .72) / .28) ** 1.6))
            return q, max(q, .1)
        a = root + (1 - root) * math.sin(min(1, t / .42) * math.pi / 2)
        b = 1.0 if t < .42 else max(0.0, 1 - ((t - .42) / .58) ** (1.4 if STYLE else 1.75))
        return (max(a * b, .012), max((.6 + .4 * math.sin(min(1, t / .35) * math.pi / 2)) * b ** .8, .02))
    g = sweep(P, N, prof * [w, th], 'hair', scale=sc)
    # puv: u across (0..1), v root..tip (0..1): streaks run along the lock, tips are lighter
    m, k = len(P), len(prof)
    g.puv, g.pdim = [], []
    for f in g.f:
        r = [i // k for i in f]
        g.puv.append([((prof[i % k][0] + 1) / 2, i // k / (m - 1)) for i in f])
        g.pdim.append([(leaf.k * .618 % 1, 0)] * len(f))
    leaf.k += 1
    return g


leaf.k = 1


def img(X, Y):
    """a point of the face crop of the front art -> (az, el) on the hair surface"""
    x, y = (X - 612) / 2244 * 1.05, CHIN + (1030 - Y) / 2244 * 1.05
    if y >= CC[1]:
        el = math.degrees(math.asin(min(.999, (y - CC[1]) / (RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el = -(CC[1] - y) / .200 * 90
        c = 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (RX * 1.02 * c))))), el


def scalp():
    """the dark under-hair: closes every gap between the locks; its edge is the hairline"""
    az = np.linspace(0, 360, 37)[:-1]
    m = 9
    A = np.minimum(az, 360 - az)
    low = np.interp(A, [0, 25, 45, 58, 70, 84, 96, 110, 140, 180], [46, 44, 30, 10, -10, -16, -8, -36, -66, -72])
    v = np.linspace(0, 1, m) ** .9
    P = np.array([surf(az, 88 * (1 - t) + low * t) for t in v])
    d = norm(P - CC)
    P = P + d * .007
    g = cloth(P, .008, 'hair_dk', wrap=True, inner=None, hem=(0, 0, 0, 1))
    return g


def hair():
    L = []
    add = lambda *a, **k: L.append(lock(*a, **k))
    # --- nape and lower back (lowest tier first)
    for i, a in enumerate((-152, -136, -128, 128, 136, 152, 180, -166, 166)):
        add(a, -88 + 5 * (i % 3), .56, .026, .012, .002, .007, .024, bend=.006 * (-1) ** i, side=6 * (-1) ** i)
    for i, a in enumerate((-172, -148, -134, -127, 127, 134, 148, 172)):                # the first ones fall behind the ear
        add(a, -62 + 6 * (i % 2), .48, .033, .015, .006, .010, .022 + .012 * (abs(a) < 128), bend=.010 * (-1) ** i, side=(5 if a > 0 else -5) if abs(a) < 130 else 8 * (-1 if a > 0 else 1) * (-1) ** i)
    # --- back tiers
    for i, a in enumerate((-160, -138, -121, 122, 138, 160, 184)):
        add(a, -36 + 7 * (i % 2), .36, .036, .018, .013, .013, .044 + .014 * (abs(a) < 120), bend=.013 * (-1) ** i, side=9 * (-1) ** i)
    for i, a in enumerate((-176, -148, -120, 122, 148, 172)):
        add(a, -10 + 8 * (i % 2), .24, .037, .019, .020, .015, .054 + .010 * (abs(a) < 130), bend=-.014 * (-1) ** i, side=10 * (-1) ** i)
    for i, a in enumerate((-162, -128, 130, 160, 190)):
        add(a, 16 + 7 * (i % 2), .10, .036, .019, .026, .016, .056, bend=.014 * (-1) ** i, side=12 * (-1) ** i)
    # --- sides: tiers whose tips turn out (the silhouette of the front view)
    for s in (-1, 1):
        for a, e, s0, w, fl, b, sd in ((82, -48, .52, .021, .014, .006, 3), (76, -36, .46, .025, .026, .010, 5), (94, -12, .40, .031, .056, .010, 10),
                                       (84, -6, .30, .034, .066, .012, 8), (98, 10, .22, .034, .060, -.012, 12), (80, 24, .14, .034, .056, .012, 8),
                                       (72, 44, .06, .030, .046, .010, 14)):
            if s < 0:
                a, e = a + 3, e - 4
            if s > 0 and e > 40:                                           # too near the crown: it would knot
                continue
            add(s * a, e, s0, w * 1.06, .018, .014 + .012 * (e > -10), .016, fl * 1.15, bend=s * b, side=s * sd)
    # --- in front of the ears
    # they hang behind the eye: seen from the side the whole eye shows, as in the art
    k = -.018 if STYLE else 0                                                # close to the temple under the raised mass: it covers the root of the ear
    add(-60 if STYLE else -58, -46, .30, .027 if STYLE else .021, .012, .008 + k, .010, .004, bend=-.012)
    add(60 if STYLE else 58, -46, .30, .027 if STYLE else .021, .012, .008 + k, .010, .004, bend=.012)
    add(-71, -40, .22, .026, .014, .010 + k, .012, .018 + k * .7, bend=-.014)
    add(71, -40, .20, .026, .014, .011 + k, .012, .016 + k * .7, bend=.014)
    # --- short locks over and behind the ears (no bare under-hair shows from the side), and one under each temple
    for s in (-1, 1):
        add(s * 97, -11, .34, .030, .014, .009, .012, .014, bend=s * .008, side=s * 5)
        add(s * 112, -26, .36, .031, .014, .008, .012, .018, bend=s * .008, side=s * 5)
        add(s * 50, -8, .20, .026, .012, .004, .008, .004, bend=s * .006)
    # --- fringe: from the crown to between the eyes, parted over the +x brow
    # parted over the +x brow: the big locks sweep to -x, each with its own curve, and a little forehead shows at the parting
    add(*img(322, 690), .08, .033, .019, .011, .014, .024, bend=-.034, side=-8)
    add(*img(446, 628), .05, .032, .018, .012, .013, .012, bend=-.030, side=-5)
    add(*img(572, 704), .02, .029, .018, .013, .012, .004, bend=-.016, side=-1)
    add(*img(636, 712), .03, .025, .016, .012, .012, .004, bend=-.012, side=1)
    add(*img(936, 634), .08, .030, .018, .019, .018, .034, bend=.036, side=9)
    add(*img(800, 600), .05, .026, .016, .020, .016, .024, bend=.030, side=9)
    add(*img(985, 690), .04, .034, .020, .021, .018, .044, bend=.034, side=10)
    for X, Y in ((360, 640), (420, 610), (700, 415), (740, 435), (870, 470), (905, 620)):
        add(*img(X, Y), .10, .030, .010, .001, .006, .002, bend=.006 if X > 612 else -.006)
    # --- the big lock swept across the fringe to -x, and the crown's top layer
    add(*img(330, 560), .02, .037, .018, .016, .014, .026, bend=-.020, side=-8)
    add(*img(300, 640), .04, .036, .018, .013, .014, .034, bend=-.020, side=-8)
    add(-72, 26, .05, .032, .017, .020, .018, .046, bend=-.012, side=-10)
    add(74, 20, .0, .034, .017, .026, .016, .034, bend=.012, side=6)
    add(-104, 44, .0, .032, .016, .028, .014, .030, bend=.012, side=-10)
    for a, e, sd in ((-150, 34, -12), (150, 36, 12)):
        add(a, e, .02, .024, .014, .030, .014, .050, bend=.012 * (1 if a > 0 else -1), side=sd)
    add(118, 48, .0, .032, .016, .027, .014, .030, bend=-.012, side=10)
    add(180, 52, .0, .033, .016, .030, .014, .046, bend=.012, side=16)
    g = merged(*L)
    # --- the loop: up from the crown, over to -x and back in to a point
    s = 1.05 / 2244
    p = lambda X, Y, z: ((X - 612) * s, CHIN + (1030 - Y) * s, z)
    base = surf([CROWN[0]], [CROWN[1]])[0]
    z = base[2]
    Q = catmull(crown_up([base + [0, -.004, 0], p(716, 205, z + .004), p(662, 108, z + .006), p(560, 74, z + .004), p(452, 104, z - .002), p(372, 160, z - .006), p(372, 208, z - .004), p(420, 236, z + .004), p(486, 226, z + .010)], 1.6), 26)
    N = norm(np.cross(frames(Q, (0, 0, 1))[0], np.tile([0, 0, 1.0], (26, 1))) + np.array([0, 0, .55]))
    N = N * np.sign(np.sum(N * (Q - np.array(p(560, 170, z))), 1, keepdims=True))
    g.merge(leaf(Q, N, .036 if STYLE else .025, .014 if STYLE else .010, .9, late=True))
    g.normals = soft_normals(g)
    return g


def crown_up(pts, k=.9):
    """the loops drawn on the crown stand on the raised mass"""
    return np.asarray(pts, float) + [0, STYLE['vol'] * STYLE['top'] * k, 0] if STYLE else np.asarray(pts, float)


def squash(x, a, b):
    """hold hair under a hat or hood: x up to a stays, all beyond comes to lie between a and b in the same order. A hard limit would lay the front and the
    back of a lock on one another, and the game paints the back of anything pale as the lining"""
    d = np.maximum(b - a, 1e-6)
    return np.where(x > a, a + d * (1 - np.exp(-np.maximum(x - a, 0) / d)), x)


def soft_normals(g):
    """hair is lit as one rounded mass: each lock's normals lean to the ball of the head, so that the undersides of the
    flicked tips and the loop don't drop to black against the light"""
    V = g.V()
    N = np.zeros_like(V)
    for f in g.f:
        q = V[f]
        a = sum(np.cross(q[i] - q[0], q[i + 1] - q[0]) for i in range(1, len(f) - 1))
        N[f] += a
    k = (.95, .30) if STYLE else (.55, .55)
    return norm(norm(N) * k[0] + norm(V - CC) * k[1] + np.array([0, .15, 0]))


def parts():
    skull, face = head()
    hr = hair()
    geo_top = hr.V()[:, 1].max()
    rig = lambda p, P: {'head': 1.0}
    top = float(geo_top)

    def locks(p, P):
        """tips lag behind the head: fringe, back, and the loop on the crown, each on its own bone"""
        a = float(smooth(top - .115, top - .075, p[1]))
        f = float(smooth(.10, .17, p[2]) * smooth(2.56, 2.42, p[1])) * .55
        b = float(smooth(.03, -.08, p[2]) * smooth(2.52, 2.30, p[1])) * .55
        return {'head': (1 - a) * (1 - f - b), 'ahoge': a, 'hairF': f * (1 - a), 'hairB': b * (1 - a)}
    return dict(skull=dict(geo=skull, rule=rig, boost=.6, mirror=False), face=dict(geo=face, rule=rig, boost=1, mirror=False),
                ear=dict(geo=ear(), rule=rig, boost=1.3, mirror=True), scalp=dict(geo=scalp(), rule=rig, boost=.3, mirror=False),
                hair=dict(geo=hr, rule=locks, boost=.95, mirror=False))
