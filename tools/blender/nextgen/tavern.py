"""CHARACTER-REBUILD-NEXT: the people of the tavern (no design sheet: their roles and colours are those of the old simple figures).

Everyone wears ordinary clothes made from the same cloth, leather and faces as the player characters, and nobody stands out: the hooded
traveller in the corner is one guest among the others. Six outfits: traveler, barkeep, smith, scholar (violet), hunter (green), carter (brown).
Each function returns the parts of one person in the rig's rest pose; build_tavern.py poses, bakes and exports them.
"""
import math

import numpy as np

import archer as AR
import facepaint as FP
import garment as GA
import headhair as HH
import mage as MG
import mats as MA
import wanderer as WA
from garment import TORSO, body_grid, crease, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, rivet, rounded_rect, smooth, strap,
                 strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
CUP = (WA.SHX - .052, 1.268, .010)              # the middle of a mug in the fist
RIGID = lambda b: (lambda p, P: {b: 1.0})


def shade(h, k):
    return sum(min(255, int(((h >> s) & 255) * k)) << s for s in (16, 8, 0))


def dye(name, col, rough=.90, kind='cloth', stitch=None, edge=1.45):
    """one plain colour of cloth or leather"""
    MA.TABLE[name] = (col, shade(col, .78), shade(col, edge), stitch, rough, 0, .32, kind)


def skin(col):
    MA.TABLE['skin'] = (col, col, col, None, .58, 0, .0, 'skin')
    FP.SKIN = np.array([(col >> 16) & 255, (col >> 8) & 255, col & 255]) / 255.0


def hair_colour(col, dk=.62):
    MA.TABLE['hair'] = (col, shade(col, .55), shade(col, 1.6), None, .60, 0, .5, 'hair')
    MA.TABLE['hair_dk'] = (shade(col, dk),) * 3 + (None, .75, 0, .0, 'skin')
    MA.SHEEN = shade(col, 2.1)


def bare(g):
    """a glove without its leather: the fingers and the palm only"""
    keep = [i for i, m in enumerate(g.m) if m not in ('leather', 'brass')]
    for n in ('f', 'm', 'uv', 'puv', 'pdim', 'flat'):
        setattr(g, n, [getattr(g, n)[i] for i in keep])
    g.m = ['skin'] * len(g.m)
    used = sorted({i for f in g.f for i in f})
    to = {i: k for k, i in enumerate(used)}
    V = g.V()[used]
    g.f = [[to[i] for i in f] for f in g.f]
    g.v, g.n = [V], len(V)
    return g


def remat(g, table):
    g.m = [table.get(m, m) for m in g.m]
    return g


def stout(kx, kz, belly=0.0):
    """a heavier body: wider and deeper between the hips and the chest; the belly stands forward"""
    def f(V):
        V = V.copy()
        y = V[:, 1]
        t = smooth(1.05, 1.45, y) * smooth(2.10, 1.92, y)
        V[:, 0] *= 1 + (kx - 1) * t
        V[:, 2] = .025 + (V[:, 2] - .025) * (1 + (kz - 1) * t) + belly * np.exp(-((y - 1.62) / .17) ** 2) * (V[:, 2] > 0) * smooth(.0, .12, V[:, 2])
        return V
    return f


# ------------------------------------------------------------------------------------------------ clothes

def shirt(mat='shirt', hem=1.40, open_=0.0):
    """a plain shirt over the body, soft folds into the belt, a low round neck"""
    ys = np.array([y for y in (2.12, 2.08, 2.03, 1.98, 1.92, 1.86, 1.80, 1.74, 1.68, 1.62, 1.56, 1.50) if y > hem + .01] + [hem])
    az = np.arange(0, 360, 10.0)
    a, y = R(az)[None], ys[:, None]
    P = body_grid(TORSO, az, ys, .006)
    P = push(P, .012 * smooth(1.95, 1.72, y) * smooth(1.40, 1.55, y) * (crease(4 * a + 9 * y) - .5) + .008 * smooth(1.6, 1.45, y) * np.sin(8 * a), True)
    if open_:
        P[:2, :, 1] -= open_ * np.maximum(np.cos(a), 0) ** 6
    return cloth(P, .008, mat, wrap=True, inner=2, hem=(0, 0, 1, 1))


def stand_collar(mat, h=2.215):
    n = 30
    az = np.linspace(-14, 374, n)
    v = np.linspace(0, 1, 6)
    A = R(az)
    P = np.zeros((6, n, 3))
    for i, t in enumerate(v):
        rx, rz = np.interp(t, [0, .3, 1], [.128, .120, .150]), np.interp(t, [0, .3, 1], [.112, .106, .124])
        front = np.maximum(np.cos(A), 0)
        P[i] = np.stack([rx * np.sin(A), (h - .055 * front ** 4) * (1 - t) + 2.045 * t, .038 + rz * np.cos(A) + .010 * (az > 340)], -1)
    return cloth(P, .010, mat, inner=3, hem=(1, 1, 1, 0))


def sleeve(mat, end=1.46, wide=1.0, cuff=None, rolled=False):
    """+x: a shirt sleeve to the wrist, or rolled up above the elbow"""
    yy = np.r_[2.090, 2.075, 2.055, 2.03, 1.99, 1.94, 1.88, 1.82, np.linspace(1.76, end, 8)]
    rows = [(2.090, .168, .010, .020, .0), (2.075, .190, .050, .060, .0), (2.055, .222, .074, .084, .0), (2.02, .246, .090, .098, .0), (1.96, .258, .096, .103, .0), (1.84, .266, .094 * wide, .101 * wide, .0),
            (1.70, .270, .090 * wide, .098 * wide, .0), (1.56, .271, .086 * wide, .092 * wide, .002), (1.44, .271, .072 * wide, .076 * wide, .002)]
    if rolled:
        rows = [r if r[0] > 1.95 else (r[0], r[1], r[2] * .90, r[3] * .90, r[4]) for r in rows if r[0] > end + .03] + [(end, .271, .074 * wide, .078 * wide, .0)]
    return WA._sleeve(rows, yy, .0, mat, mat, .011, (.040 if rolled else .030, cuff or mat))


def bare_arm():
    """+x: the forearm and the hand without a glove"""
    az = np.arange(0, 360, 18.0)
    ring = lambda q, y: np.stack([WA.SHX + q * .95 * np.sin(R(az)), np.full(len(az), y), q * np.cos(R(az))], -1)
    g = cloth(np.array([ring(q, y) for q, y in zip((.056, .058, .058, .056, .050, .043, .040), (1.80, 1.70, 1.63, 1.57, 1.51, 1.45, 1.41))]), .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))
    return g


def bare_hand(**k):
    return bare(GA.glove(**k))


def skirt(mat, lining, top, hem, table=None, seed=0, open_=None, off=.010, fold=.022):
    """a closed (or in front open) skirt from the belt; hem: height, or [(az, y)]"""
    a0, a1 = open_ or (0, 360)
    b = hem if isinstance(hem, list) else [(a0, hem), (a1, hem)]
    return MG._panel(a0, a1, (a0, a1), top, b, off, mat, 49, 15, lining, fold=fold, freq=4.5, ph=.4 + seed, table=table or WA.CONE, th=.020)


def vest(mat, lining, hem=1.50, open_=16):
    """a sleeveless jacket, open in front"""
    ys = np.array([2.08, 2.04, 1.99, 1.93, 1.86, 1.78, 1.70, 1.62, hem])
    u = np.linspace(0, 1, 37)
    v = np.linspace(0, 1, len(ys))[:, None]
    a0 = 26 - (26 - open_) * v
    az = a0 + (360 - 2 * a0) * u[None]
    P = body_grid(TORSO, az, ys, .024 + .014 * v * np.ones_like(az) + .006 * np.sin(6 * R(az)) * v)
    side = np.exp(-((np.abs(P[..., 0]) - .25) / .05) ** 2) * (ys[:, None] > 1.9)
    P[..., 0] *= 1 - .10 * side
    g = cloth(P, .010, mat, lining, inner=3, hem=(1, 1, 1, 1))
    g.P = P
    return g


def buttons(P, n=5, col=0, mat='brass'):
    N = grid_normals(P)
    g = Geo()
    for i in np.linspace(2, len(P) - 2, n).round().astype(int):
        g.merge(rivet(Frame(P[i, col] * .75 + P[i, col + (1 if col == 0 else -1)] * .25 + N[i, col] * .003, N[i, col]), .012, .006, mat, 9))
    return g


def belt(under, y=1.60, w=.060, mat='leather', off=.012, az=0):
    g = Geo()
    wr = Wrap(under)
    s, P, N = strap(wr, [(a, y) for a in range(0, 361, 30)], w, .012, mat, 40, off)
    g.merge(s)
    g.merge(buckle(on_path(P, N, (az % 360) / 360, .012), w * 1.15, w * 1.25, .0065, lift=.006))
    return g


def apron(mat, under, top=1.98, wide=(9, 34), low=.86, pocket=True):
    """a bib apron: neck loop, bib, ties round the waist, a long front that wraps to the hips"""
    wr = Wrap(under)
    ys = np.r_[np.linspace(top, 1.64, 7), np.linspace(1.57, low, 11)]
    n = 19
    P = np.zeros((len(ys), n, 3))
    for i, y in enumerate(ys):
        hw = float(np.interp(y, [low, 1.30, 1.58, 1.66, 1.80, top], [46, 50, 54, 42, 32, 28]))
        for j, a in enumerate(np.linspace(-hw, hw, n)):
            r = wr.radius(a % 360, max(y, 1.42)) if y > 1.40 else None
            if r is None:
                x, z = se_ring([a], *interp(WA.CONE, y)[0][:3])
                r = math.hypot(x[0], z[0] - .025) * (1 - .10 * float(smooth(1.4, 1.0, y)))
            P[i, j] = (math.sin(R(a)) * (r + .016), y, .025 + math.cos(R(a)) * (r + .016))
    for _ in range(3):                                                             # it hangs straight over what is under it
        Q = P.copy()
        Q[1:-1, 1:-1] = (P[1:-1, 1:-1] * 2 + P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) / 6
        P = Q
    v = ys[:, None]
    P = push(P, .006 + .010 * smooth(1.5, 1.0, v) * np.sin(np.linspace(-3.4, 3.4, n))[None] + .007 * smooth(1.75, 1.60, v) * smooth(1.45, 1.58, v) * np.sin(np.linspace(-14, 14, n))[None])
    g = cloth(P, .009, mat, inner=3, hem=(1, 1, 1, 1))
    g.P = P
    N = grid_normals(P)
    if pocket:
        k = slice(9, 14), slice(5, 14)
        g.merge(cloth(P[k] + N[k] * .013, .010, mat, inner=1, hem=(1, 1, 1, 1)))
    s, _, _ = strap(Wrap(merged(under, g)), [(a, 1.605) for a in range(0, 361, 30)], .034, .007, mat, 36, .010)
    g.merge(s)
    for s in (-1, 1):                                                              # the loop round the neck
        j = 0 if s < 0 else n - 1
        q = catmull([P[0, j] + [0, -.012, .006], [s * .125, 2.070, .158], [s * .128, 2.128, .070], [s * .092, 2.140, -.030], [0, 2.135, -.056]], 13)
        g.merge(sweep(q, norm(q - np.array([0, 2.02, .02])), strap_profile(.026, .007), mat, edge=True))
    return g


def cuff_strap(y=1.44, r=.062, mat='leather'):
    a = np.linspace(0, 360, 19)
    P = np.stack([WA.SHX + r * np.sin(R(a)), np.full(19, y), r * np.cos(R(a))], -1)
    N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
    return sweep(P, N, strap_profile(.05, .008), mat, cap=False, edge=True)


# ------------------------------------------------------------------------------------------------ heads

def head(k=.94, ky=None):
    HH.configure(k, ky)
    hh = HH.parts()
    return {n: hh[n] for n in ('skull', 'face', 'ear', 'scalp')}


def done(L):
    g = merged(*L)
    g.normals = HH.soft_normals(g)
    return g


def short_hair(seed=0, long_=0.0, crown=(8.0, 70.0), fringe=1, puff=1.0, top=1, under=None):
    """cropped at the back and the sides, a little longer on top"""
    rnd = np.random.default_rng(seed)
    L = []
    j = lambda s: rnd.uniform(-s, s)

    def add(a, e, s0, *x, **k):
        if under is not None:                                                      # a hat: only what shows below it
            if e > -10:
                return
            s0 = max(s0, under)
        L.append(HH.lock(a + j(5), e + j(4), s0, *x, start=crown, **k))
    for a in (-168, -146, -124, -104, 104, 124, 146, 168, 184):
        add(a, -46 - 18 * long_, .46, .034, .013, .006, .008, .010 * puff, bend=j(.010), side=j(6))
    for a in (-176, -152, -130, -108, 108, 130, 152, 176):
        add(a, -16, .30, .037, .016, .010, .010, .018 * puff, bend=j(.012), side=j(8))
    for a in (-160, -134, -110, 110, 134, 160, 186):
        add(a, 14, .12, .038, .018, .015, .012, .022 * puff, bend=j(.014), side=j(8))
    for s in (-1, 1):
        for a, e, s0, w in ((92, -18, .34, .032), (80, -26, .34, .024), (90, 6, .20, .036), (70, 6, .16, .034), (78, 26, .08, .036), (62, 22, .10, .032)):
            add(s * a, e, s0, w, .015, .009, .010, .012 * puff, bend=s * .008, side=s * 4)
    if fringe:
        for a, e in ((-46, 24), (-30, 20), (-14, 22), (2, 19), (18, 23), (34, 21), (48, 26)):
            add(a, e, .04, .034, .017, .014, .014, .014 * puff, bend=j(.018), side=-8)
        for a, e in ((-38, 40), (-10, 40), (16, 42), (40, 40)):
            add(a, e, .0, .034, .017, .024, .016, .026 * puff, bend=j(.02), side=-12)
    for a in (-150, -100, 100, 150, 180) if top else ():
        add(a, 42, .0, .034, .016, .020, .013, .016 * puff, bend=j(.014), side=8)
    return done(L)


def swept_hair(seed=0, tip=(-34, 14), line=40, bun=False, wave=1.0):
    """combed back from the forehead; bun: gathered low behind the head"""
    rnd = np.random.default_rng(seed)
    j = lambda s: rnd.uniform(-s, s)
    L = []
    for a in np.r_[np.arange(-98, 99, 12.0)]:
        e0 = float(np.interp(abs(a), [0, 40, 62, 78, 100], [line, line - 2, line - 16, 4, -16]))
        t = (180 + math.copysign(1, a) * -(26 if bun else 60) * abs(a) / 98) if a else 180
        t = t if a >= 0 else t - 360
        L.append(HH.lock(t + j(4), tip[1 if abs(a) < 45 else 0] + j(5), .0, .032, .016, .006 + .010 * wave * (1 - abs(a) / 110), .012 * wave + .008, .006, start=(a, e0), bend=j(.010), n=15, root=.9))
    if not bun:
        for a in (-164, -142, -120, 120, 142, 164, 184):
            L.append(HH.lock(a + j(4), -58 + j(6), .40, .034, .015, .006, .010, .018 * wave, bend=j(.012), side=j(8), start=(10, 72)))
        for s in (-1, 1):
            L.append(HH.lock(s * 94, -28, .34, .026, .012, .006, .009, .008, bend=s * .008, start=(10, 72)))
    else:
        c = HH.surf([180], [-8])[0] + np.array([0, 0, -.042])
        for i in range(7):                                                         # the knot: strands wound over a ball
            f = i / 7 * math.pi
            u = np.linspace(-1.35, 1.35, 11)
            d = np.stack([np.sin(u) * math.cos(f), np.sin(u) * math.sin(f), -np.cos(u)], 1)
            L.append(HH.leaf(c + d * [.062, .062, .056], d, .036, .016, .8))
        for s in (-1, 1):
            L.append(HH.lock(s * 66, -48, .10, .017, .011, .010, .012, .010, start=(s * 22, 44), bend=s * .014))
    return done(L)


def beard(face, full=1.0, length=.0, moustache=True):
    """on the face itself: along the jaw from ear to ear, round the mouth, and down under the chin"""
    t = face.bvh()
    n, m = 31, 9
    az = np.linspace(-80, 80, n)
    c0 = np.array([0, 0, .060])
    ch = HH.CHIN
    top = ch + np.interp(np.abs(az), [0, 9, 16, 30, 52, 70, 80], [.034, .034, .050, .064, .098, .160, .215])
    bot = ch + np.interp(np.abs(az), [0, 20, 45, 66, 80], [-.030 - length, -.026 - length * .7, -.006 - length * .15, .060, .120])
    P = np.zeros((m, n, 3))
    for j, a in enumerate(az):
        d = np.array([math.sin(R(a)), 0, math.cos(R(a))])
        last = None
        for i, v in enumerate(np.linspace(0, 1, m)):
            y = top[j] * (1 - v) + bot[j] * v
            h = t.ray_cast(tuple(c0 + d * .6 + [0, max(y, ch + .012), 0]), tuple(-d), .6)
            r = float(np.dot(np.array(h[0]) - c0, d)) if h[0] is not None else last or .12
            last = r
            P[i, j] = (r - .35 * max(0, ch - .004 - y), y, a)
    r = P[..., 0]
    for _ in range(2):
        q = np.pad(r, 1, 'edge')
        r = np.maximum(r, (q[1:-1, :-2] + q[1:-1, 2:] + q[:-2, 1:-1] + q[2:, 1:-1]) / 4)
    v = np.linspace(0, 1, m)[:, None]
    r = r + full * (.002 + .013 * smooth(0, .4, v) * smooth(1.25, .7, v) * smooth(84, 60, np.abs(az))[None]) + .004 * full * np.sin(11 * R(az)[None] * 3 + 3 * np.sin(5 * v)) * smooth(0, .5, v)
    Q = np.stack([r * np.sin(R(az))[None], P[..., 1], .060 + r * np.cos(R(az))[None]], -1)
    g = cloth(Q, .006, 'hair', inner=2, hem=(1, 1, 1, 1))
    g.puv = [[(a[0] / .022 % 9, .15 + a[1] * 6) if a[0] < 8 else (.5, .4) for a in f] for f in g.puv]
    g.pdim = [[(.31, 0)] * len(f) for f in g.pdim]
    if moustache:
        for s in (-1, 1):
            p = []
            for x, y in ((.004, .0765), (.018, .0745), (.032, .066), (.043, .050), (.046, .036)):
                h = t.ray_cast((s * x, ch + y, .6), (0, 0, -1), .8)
                if h[0] is not None:
                    p.append(np.array(h[0]) + [0, 0, .0065])
            q = catmull(p, 9)
            g.merge(HH.leaf(q, np.tile([s * .15, .1, 1.0], (9, 1)), .0135 * full ** .5, .011, .8))
    return g


def cap(mat):
    """a soft flat cap, a little to one side"""
    c = HH.CC
    az = np.arange(0, 360, 12.0)
    A = R(az)
    P = []
    for y, r, o in ((.040, 1.045, 0), (.062, 1.075, 0), (.080, 1.26, .012), (.104, 1.36, .016), (.132, 1.24, .012), (.152, .90, .006), (.160, .45, .0), (.162, .004, .0)):
        P.append(np.stack([c[0] + HH.RX * r * np.sin(A) + o, c[1] + y * 1.05 + .010 * np.cos(A) * (r > .9) + .012 * np.sin(A - .5) * (r > 1.1), c[2] + HH.RZ * r * np.cos(A) + o * .5], -1))
    P = push(np.array(P)[::-1], np.array([0, 0, .006, .010, .008, 0, 0, 0])[:, None] * np.sin(7 * A)[None], True)
    g = cloth(P, .010, mat, wrap=True, inner=2, hem=(0, 0, 0, 1))
    u = np.linspace(-56, 56, 13)
    B = []
    for t in np.linspace(0, 1, 5):                                                 # the peak
        r = 1.04 + .42 * t * np.cos(R(u * 1.45)) ** .8
        B.append(np.stack([HH.RX * r * np.sin(R(u)) + 0 * u, c[1] + .056 - .040 * t - .016 * (u / 56) ** 2, c[2] + HH.RZ * r * np.cos(R(u))], -1))
    g.merge(cloth(np.array(B), .010, mat, inner='full', hem=(1, 1, 0, 1)))
    return g


def felt_hat(mat, band):
    """a wide, worn felt hat, its brim low over the eyes"""
    c = HH.CC
    A = R(np.arange(0, 360, 10.0))
    prof = ((.222, .004), (.220, .42), (.206, .74), (.160, 1.06), (.095, 1.17), (.052, 1.19), (.040, 1.27), (.030, 1.62), (.024, 2.06), (.030, 2.34))
    P = np.array([np.stack([HH.RX * r * np.sin(A), c[1] + y - .026 * np.cos(A) * (r > 1.1) * (r - .6) + .020 * np.sin(A) ** 2 * max(0, r - 1.2) - .020 * np.exp(-((A - 0.0) / .5) ** 2) * (r < .8),
                            c[2] + .006 + HH.RZ * r * .96 * np.cos(A)], -1) for y, r in prof])
    P[..., 1] += .014 * np.sin(2 * A + .7)[None] * np.array([max(0, r - 1.2) for _, r in prof])[:, None]
    g = cloth(P, .010, mat, wrap=True, inner=4, hem=(0, 0, 0, 1))
    r = np.stack([HH.RX * 1.195 * np.sin(A), np.full(36, c[1] + .070), c[2] + .006 + HH.RZ * 1.195 * .96 * np.cos(A)], -1)
    r = np.vstack([r, r[:1]])
    g.merge(sweep(r, norm(r - np.array([0, c[1] + .07, c[2]])), strap_profile(.036, .006), band, cap=False))
    return g


HOOD = [(2.690, .0005, .0355, -.0345), (2.686, .058, .104, -.030), (2.660, .114, .176, -.104), (2.610, .162, .236, -.166), (2.540, .194, .280, -.206), (2.460, .208, .300, -.222), (2.400, .212, .300, -.226),
        (2.300, .212, .268, -.222), (2.200, .212, .232, -.212), (2.120, .238, .214, -.212), (2.060, .322, .226, -.256), (2.000, .412, .270, -.300)]


def raised_hood(mat, lining):
    """the hood drawn far over the brow: a round, heavy fold round the face, soft folds behind"""
    ys = np.array([2.690, 2.684, 2.665, 2.635, 2.60, 2.555, 2.51, 2.47, 2.445, 2.41, 2.37, 2.32, 2.26, 2.21, 2.16, 2.11, 2.06, 2.00])
    a0 = np.interp(ys, [2.00, 2.06, 2.12, 2.20, 2.30, 2.38, 2.42, 2.460, 2.50], [2, 6, 17, 34, 43, 41, 30, 2.0, .3])
    u = np.linspace(0, 1, 45)
    az = a0[:, None] + (360 - 2 * a0[:, None]) * u[None]
    a, y = R(az), ys[:, None]
    back = smooth(.2, -.7, np.cos(a))
    d = .020 * back * smooth(2.62, 2.40, y) * smooth(2.03, 2.14, y) * (crease(9 * y + 2.2 * np.cos(a) ** 2 + .5 * np.sin(2 * a)) - .5)
    d += .012 * smooth(2.45, 2.15, y) * (crease(3 * a + 7 * y) - .5)
    P = body_grid(HOOD, az, y * np.ones_like(az), 0, p=2.05)
    P = push(P, d)
    g = cloth(P, .022, mat, lining, inner='full', hem=(1, 1, 0, 0), deep=.002)
    g.map(lambda V: np.c_[V[:, 0], np.minimum(V[:, 1], 2.688), V[:, 2]])      # the lining does not come out at the crown
    g.P = P
    # the rolled edge
    e = np.vstack([P[7:16, 0][::-1], (P[7, 0] + P[7, -1])[None] / 2, P[7:16, -1]])
    q = catmull(e, 41)
    g.merge(sweep(q, norm(q - np.array([0, 2.30, .05])), tube_profile(.013, 7), mat))
    return g


# ------------------------------------------------------------------------------------------------ things on the table

def mug(at, wood='wood'):
    """a wooden mug, held in the fist; at: the middle of its body"""
    A = R(np.arange(0, 360, 24.0))
    ring = lambda r, y: np.stack([r * np.sin(A), np.full(len(A), y), r * np.cos(A)], -1)
    g = cloth(np.array([ring(.056, .078), ring(.058, .04), ring(.060, -.04), ring(.062, -.075)]), .010, wood, wrap=True, inner='full', hem=(0, 0, 1, 0))
    n = len(A)
    V = np.vstack([ring(.050, .056), [[0, .058, 0]]])
    g.merge(Geo().add(V, [[i, (i + 1) % n, n] for i in range(n)], 'ale', [[(V[k][0] - 90, V[k][2]) for k in (i, (i + 1) % n, n)] for i in range(n)]))
    V = np.vstack([ring(.062, -.075), [[0, -.075, 0]]])
    g.merge(Geo().add(V, [[(i + 1) % n, i, n] for i in range(n)], wood, [[(V[k][0] - 95, V[k][2]) for k in ((i + 1) % n, i, n)] for i in range(n)]))
    for y in (.050, -.052):
        r = np.vstack([ring(.0615, y), ring(.0615, y)[:1]])
        g.merge(sweep(r, norm(r - np.array([0, y, 0])), strap_profile(.014, .004), 'iron', cap=False))
    q = catmull([(.058, .045, 0), (.098, .040, 0), (.106, 0, 0), (.098, -.040, 0), (.060, -.045, 0)], 11)
    g.merge(sweep(q, (0, 0, 1), tube_profile(.010, 6), wood))
    g.map(lambda V: np.c_[-V[:, 2], V[:, 1], V[:, 0]])                               # the handle points forward
    return g.map(lambda V: V + np.asarray(at, float))


# ------------------------------------------------------------------------------------------------ people

class Person:
    def __init__(self):
        self.p = {}

    def put(self, name, geo, rule, boost=1.0, mirror=False):
        self.p[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
        return geo

    def legs(self, pants='pants', dress=False):
        MA.TABLE['pants'] = MA.TABLE[pants]
        if not dress:                                                          # under a long skirt there are only the shins
            self.put('pants', GA.pants_leg(), W.leg(), .7, True)
        self.put('shin', remat(GA.shin(), {'skin': 'sock'}), W.leg(), .4, True)
        self.put('boot', GA.boot(), W.shin_to_foot(), .8, True)


def _base(k, ky=None):
    dye('sock', 0x3a332e)
    dye('wood', 0x6e4c30, .72, 'leather')
    dye('ale', 0xc08a3e, .3, 'leather')
    MA.TABLE['iron'] = (0x4a4a4e, 0x35353a, 0x77777c, None, .48, 1, .15, 'metal')
    o = Person()
    o.p.update(head(k, ky))
    o.put('neck', GA.neck(), W.neck(), .6)
    return o


def _faces(iris, brow, th=1.0, w=27.5, h=12.4, tilt=3.5, up=.80, lo=.78, slant=.3, mouth=11.8, curve=.4, lip=.6, blush=.8, br=(0, 0, 0)):
    FP.IRIS, FP.BROW, FP.BROW_TH = iris, brow, th
    FP.MOUTH, FP.LIP, FP.BLUSH = .92, lip, blush
    FP.EYE.update(x=27.2, w=w, h=h, tilt=tilt)
    FP.EXP['neutral'] = dict(up=up, lo=lo, slant=slant, brow=br, mouth=dict(w=mouth, curve=curve, open=0))


GREY_EYES, BROWN_EYES, GREEN_EYES = (0x5d6468, 0x8f999c, 0xb9c2c2, 0x33393c, 0x1c1f22), (0x5a3a26, 0x94623c, 0xb58350, 0x33201a, 0x1c120e), (0x55603c, 0x85905c, 0xa9b07a, 0x2f3622, 0x181c12)


def traveler():
    """the guest in the corner: a grey-violet travelling cloak with the hood drawn over the eyes, a dark coat, a mug in the hand"""
    skin(0xd8a488)
    hair_colour(0x211d22)
    dye('mantle', 0x4d4650, .92, edge=1.35)
    dye('mantle_in', 0x2b272f)
    dye('robe', 0x37333a, edge=1.4)
    dye('shirt', 0x5a5250)
    dye('cloth', 0x2e2b2e)
    o = _base(.935)
    _faces((0x37343c, 0x5f5866, 0x978ca4, 0x1d1b21, 0x100f13), 0x242127, .9, up=.30, lo=.5, curve=-.3, lip=.4, blush=.2)
    o.p.pop('scalp'), o.p.pop('ear')
    o.hide_eyes = True
    sh = o.put('shirt', shirt('robe', 1.60), spined(W.torso(.35)), .6)
    sk = o.put('skirt', skirt('robe', 'mantle_in', 1.66, .52), _lap, .8)
    o.put('belt', belt(merged(sh, sk), 1.60, .058, 'leather', .012, 12), spined(W.torso(0)), 1.1)
    o.put('pouch', GA.pouch(Wrap(merged(sh, sk)).frame(300, 1.48, .024), .15, .16, .055), skirt_rule, 1.0)
    o.put('sleeve', sleeve('robe', 1.44, 1.22, 'robe'), WA.sleeve_rule, .85, True)
    o.put('arm', bare_arm(), W.arm(), .5, True)
    o.put('hand', bare_hand(curl=(20, 44, 58, 60)), GA.hand_rule, 1.0, True)
    o.put('collar', stand_collar('robe', 2.225), GA.collar_rule, .8)
    L = [HH.lock(a, e, .10, .030, .014, .006, .010, .004, start=(0, 72), bend=b) for a, e, b in ((-52, -44, -.012), (-38, -6, -.016), (-22, 6, -.014), (-4, 2, -.01), (14, 6, .012), (32, -2, .016), (50, -42, .012))]
    o.put('hair', done(L), RIGID('head'), .8)

    def hood_w(p, P):
        k = float(smooth(2.06, 2.22, p[1]))
        c = float(smooth(.20, .32, abs(p[0]))) * .25 * (1 - k)
        s = 'L' if p[0] < 0 else 'R'
        return {'head': k, 'waist': (1 - k) * (1 - c), 'shoulder' + s: (1 - k) * c}
    o.put('hood', raised_hood('mantle', 'mantle_in'), hood_w, 1.0)
    CAPE = [(2.10, .195, .160, -.170), (2.06, .270, .190, -.205), (2.00, .345, .218, -.232), (1.92, .405, .243, -.270), (1.80, .458, .270, -.318), (1.66, .500, .296, -.362), (1.50, .525, .314, -.396)]
    ys = np.array([2.10, 2.07, 2.03, 1.98, 1.92, 1.86, 1.80, 1.74, 1.68, 1.62, 1.56])
    u = np.linspace(0, 1, 57)
    v = np.linspace(0, 1, len(ys))[:, None]
    a0 = 5 + 13 * v
    az = a0 + (360 - 2 * a0) * u[None]
    y = ys[:, None] + .11 * v * np.sin(R(az)) ** 2 - .05 * v * np.cos(R(az))
    P = body_grid(CAPE, az, y, .034 * smooth(.1, 1, v) * (1.6 * crease(4.5 * R(az) + .6 * v + .3) - 1.0))
    g = cloth(P, .024, 'mantle', 'mantle_in', inner='full', hem=(1, 1, 0, 1), deep=.010)
    g.merge(AR.band(P, .030, .0050, 'mantle', side='bottom', m=3, inner=None))
    o.put('cape', g, WA.cape_rule, 1.0)
    f = Frame((0, 2.030, .232), (0, .25, 1))
    c = pad(rounded_rect(.070, .034, .010, 3), .008, .003, 'leather', f, True, 2)
    c.merge(rivet(f.shift(-.022, 0, .008), .0085, .005, 'brass', 9)).merge(rivet(f.shift(.022, 0, .008), .0085, .005, 'brass', 9))
    o.put('clasp', c, RIGID('waist'), 1.2)
    hem = [(66, .34), (110, .26), (150, .30), (180, .26), (212, .30), (250, .26), (294, .34)]
    bk = [(y, x - .040 * k, zf, zb + .034 * k) for (y, x, zf, zb) in WA.CLOAK for k in (float(smooth(1.30, 1.62, y)),)]   # under the cape, not through it
    P2 = MG._panel(66, 294, (70, 290), 2.02, hem, .026, 'mantle', 41, 19, 'mantle_in', fold=.030, freq=4.5, ph=.9, table=bk, th=.032)
    o.put('cloak', P2, _behind, .8)
    o.legs('cloth', True)
    o.put('mug', mug(CUP), RIGID('prop'), .9)
    return o


def barkeep():
    """the master of the house: a stout man with a grey-brown beard, a red-brown shirt with rolled sleeves, a linen apron, a cloth over the shoulder"""
    skin(0xe0a684)
    hair_colour(0x7a6656)
    dye('shirt', 0x6a372a)
    dye('linen', 0xc4b594, .92, edge=1.12)
    dye('cloth', 0x3d342d)
    dye('towel', 0xd8d0be, .95, edge=1.08)
    o = _base(.955, .945)
    _faces(BROWN_EYES, 0x6a5748, 1.35, w=26, h=11.4, tilt=1.5, up=.74, curve=1.2, br=(1.2, -.6, .6))
    face = o.p['face']['geo']
    o.put('hair', swept_hair(3, line=36, wave=1.0), RIGID('head'), .9)
    o.put('beard', beard(merged(face, o.p['skull']['geo']), 1.25, .030), RIGID('head'), 1.2)
    fat = stout(1.20, 1.26, .050)
    sh = o.put('shirt', shirt('shirt', open_=.03).map(fat), spined(W.torso(.35)), .8)
    o.put('collar', stand_collar('shirt', 2.185), GA.collar_rule, .8)
    o.put('sleeve', sleeve('shirt', 1.66, 1.04, rolled=True), WA.sleeve_rule, .9, True)
    o.put('arm', bare_arm(), W.arm(), .8, True)
    o.put('hand', bare_hand(curl=(20, 44, 58, 60)), GA.hand_rule, 1.0, True)
    o.put('apron', apron('linen', sh), _front, 1.0)
    # the cloth over the shoulder
    w = np.linspace(-1, 1, 7)
    c = catmull([(-.205, 1.74, .235), (-.198, 1.90, .222), (-.190, 2.05, .150), (-.185, 2.105, .030), (-.188, 2.055, -.110), (-.195, 1.92, -.205), (-.200, 1.80, -.235)], 19)
    T = norm(np.gradient(c, axis=0))
    S = np.array([1.0, .12, .0])
    N = norm(np.cross(T, S))
    P = np.array([[c[i] + S * .062 * q + N[i] * (-.006 * abs(math.sin(5 * q + i * .3))) for q in w] for i in range(19)])
    o.put('towel', cloth(P, .010, 'towel', inner='full', flip=False), RIGID('waist'), .9)
    o.legs('cloth')
    o.put('mug', mug((-CUP[0], CUP[1], CUP[2])), RIGID('propL'), .9)
    rag = Geo()
    for i in range(5):
        a = i * 1.26
        q = catmull([(WA.SHX - .03, 1.33, .02), (WA.SHX - .05 + .05 * math.cos(a), 1.27, .02 + .05 * math.sin(a)), (WA.SHX - .05 + .075 * math.cos(a + .3), 1.18 - .02 * (i % 2), .02 + .07 * math.sin(a + .3))], 7)
        t = np.linspace(-1, 1, 5)
        s = np.array([-math.sin(a), 0, math.cos(a)])
        rag.merge(cloth(np.array([[p + s * .042 * x for x in t] for p in q]), .006, 'towel', inner='full'))
    o.put('rag', rag, RIGID('handR'), .7)
    return o


def smith():
    """the smith from the manor: broad, cropped dark hair and a short beard, a slate shirt with rolled sleeves, a heavy leather apron, a hammer at the belt"""
    skin(0xcf9674)
    hair_colour(0x33291f)
    dye('shirt', 0x424d5a)
    dye('hide', 0x543a28, .62, 'leather', 0x8a6a48)
    dye('cloth', 0x302d2f)
    o = _base(.95, .935)
    _faces(GREY_EYES, 0x2c231c, 1.45, w=26, h=11.0, tilt=2.0, up=.72, slant=.8, curve=-.6, br=(-1.2, .6, 0))
    face = o.p['face']['geo']
    o.put('hair', short_hair(7, 0, puff=.55), RIGID('head'), .9)
    o.put('beard', beard(merged(face, o.p['skull']['geo']), .75, .006), RIGID('head'), 1.2)
    big = stout(1.13, 1.12, .012)
    sh = o.put('shirt', shirt('shirt', open_=.05).map(big), spined(W.torso(.35)), .8)
    o.put('sleeve', sleeve('shirt', 1.70, 1.10, rolled=True), WA.sleeve_rule, .9, True)
    arm = bare_arm().map(lambda V: np.c_[WA.SHX + (V[:, 0] - WA.SHX) * 1.16, V[:, 1], V[:, 2] * 1.16])
    o.put('arm', arm, W.arm(), .8, True)
    o.put('cuff', cuff_strap(1.455, .058, 'leather'), W.arm(), 1.0, True)
    o.put('hand', bare_hand(curl=(16, 38, 52, 58)), GA.hand_rule, 1.0, True)
    ap = o.put('apron', apron('hide', sh, 1.96, low=.74), _front, 1.0)
    o.put('belt', belt(merged(sh, ap), 1.60, .066, 'leather_dk', .022, 18), spined(W.torso(0)), 1.1)
    f = Wrap(merged(sh, ap)).frame(76, 1.56, .050)
    h = sweep(catmull([(f.o + [0, .06, 0]), f.o + [.005, -.12, 0], f.o + [.012, -.36, 0]], 9), (1, 0, 0), np.array(tube_profile(1.0, 8)) * .0145, 'wood')
    h.merge(pad(rounded_rect(.150, .062, .008, 2), .062, .006, 'iron', Frame(f.o + [-.028, .085, 0], (1, 0, 0), (0, 0, 1)), True, 2))
    h.merge(sweep([f.o + [-.035, .02, -.035], f.o + [.024, .02, -.030], f.o + [.024, .02, .030], f.o + [-.035, .02, .035]], (0, 1, 0), strap_profile(.012, .030), 'leather'))
    o.put('hammer', h, skirt_rule, 1.0)
    o.legs('cloth')
    return o


def scholar():
    """the violet guest: a woman with her hair in a knot, a plain violet dress, a shawl"""
    skin(0xe9b496)
    hair_colour(0x7c4a30)
    dye('dress', 0x5c4b6c)
    dye('shawl', 0x8b7a68, edge=1.25)
    dye('shirt', 0xb9ab96, edge=1.12)
    dye('cloth', 0x3a3338)
    o = _base(.92)
    _faces(GREEN_EYES, 0x5a3626, .72, w=29.0, h=14.0, tilt=5.0, up=.90, lo=.84, mouth=11.6, curve=2.0, lip=1.0, blush=1.6, br=(1.4, 0, .8))
    o.put('hair', swept_hair(5, tip=(-10, -4), line=37, bun=True), RIGID('head'), .9)
    slim = stout(.93, .95)
    sh = o.put('shirt', shirt('dress', 1.60).map(slim), spined(W.torso(.35)), .8)
    o.put('collar', stand_collar('shirt', 2.160), GA.collar_rule, .8)
    sk = o.put('skirt', skirt('dress', 'cloth', 1.66, .22, fold=.030), _lap, .9)
    o.put('belt', belt(merged(sh, sk), 1.625, .046, 'leather', .012, 8), spined(W.torso(0)), 1.1)
    o.put('sleeve', sleeve('dress', 1.45, .98, 'shirt'), WA.sleeve_rule, .85, True)
    o.put('arm', bare_arm(), W.arm(), .4, True)
    o.put('hand', bare_hand(curl=(6, 16, 24, 26)), GA.hand_rule, 1.0, True)
    T = [(2.135, .142, .150, -.105), (2.10, .215, .172, -.165), (2.05, .325, .200, -.215), (1.96, .402, .228, -.250), (1.86, .425, .244, -.268), (1.74, .425, .250, -.275)]
    ys = np.linspace(2.135, 1.72, 9)
    u = np.linspace(0, 1, 45)
    v = np.linspace(0, 1, 9)[:, None]
    a0 = -8 + 30 * v
    az = a0 + (360 - 2 * a0) * u[None]
    y = ys[:, None] + .16 * v * smooth(.2, 1, np.abs(np.sin(R(az)))) - .06 * v * smooth(0, 1, -np.cos(R(az)))
    P = body_grid(T, az, y, .012 + .020 * v * (1.6 * crease(5 * R(az) + 5 * v) - 1))
    g = cloth(P, .018, 'shawl', inner='full', hem=(1, 1, 1, 1))
    f = Frame((0, 2.035, .196), (0, .2, 1))
    g.merge(rivet(f, .020, .010, 'brass', 11))
    o.put('shawl', g, WA.cape_rule, 1.0)
    o.legs('cloth', True)
    return o


def hunter():
    """the green guest: an older man in a green vest and a flat cap, a mug in the fist"""
    skin(0xd9a07c)
    hair_colour(0x8f8a84)
    dye('vest', 0x3f5f4c)
    dye('shirt', 0xa39880, edge=1.15)
    dye('cap', 0x4d4a3c)
    dye('cloth', 0x4a4034)
    dye('lin', 0x2f3a33)
    o = _base(.94)
    _faces(BROWN_EYES, 0x7a746c, 1.2, w=26, h=11.6, tilt=1.0, up=.72, curve=1.8, br=(1.8, -1.0, .8))
    face = o.p['face']['geo']
    o.put('hair', short_hair(4, .3, fringe=0, puff=.3, top=0, under=.50), RIGID('head'), .9)
    o.put('beard', beard(merged(face, o.p['skull']['geo']), .55, -.004), RIGID('head'), 1.2)
    o.put('cap', cap('cap'), RIGID('head'), 1.0)
    sh = o.put('shirt', shirt('shirt', open_=.02), spined(W.torso(.35)), .8)
    o.put('collar', stand_collar('shirt', 2.160), GA.collar_rule, .8)
    ve = vest('vest', 'lin')
    o.put('vest', merged(ve, buttons(ve.P, 5, 0)), spined(W.torso(.35)), 1.0)
    o.put('belt', belt(merged(sh, ve), 1.56, .054, 'leather', .012, 0), spined(W.torso(0)), 1.1)
    o.put('sleeve', sleeve('shirt', 1.45, 1.06, 'shirt'), WA.sleeve_rule, .85, True)
    o.put('arm', bare_arm(), W.arm(), .4, True)
    o.put('hand', bare_hand(curl=(20, 44, 58, 60)), GA.hand_rule, 1.0, True)
    o.legs('cloth')
    o.put('mug', mug(CUP), RIGID('prop'), .9)
    return o


def carter():
    """the brown guest alone at the other table: a traveller too, his felt hat low over the eyes, a lowered hood, a russet coat"""
    skin(0xcb9270)
    hair_colour(0x4a3324)
    dye('coat2', 0x6e4532)
    dye('lin', 0x3e2a20)
    dye('coat', 0x5a4c3c)
    dye('felt', 0x54432f, .94)
    dye('shirt', 0x8a7c68)
    dye('cloth', 0x37302b)
    o = _base(.95)
    _faces(BROWN_EYES, 0x3a271b, 1.25, w=26.5, h=11.8, tilt=2.4, up=.70, curve=-.2, br=(-.6, .2, 0))
    face = o.p['face']['geo']
    o.put('hair', short_hair(11, .7, fringe=0, puff=.5, top=0), RIGID('head'), .9)
    o.put('beard', beard(merged(face, o.p['skull']['geo']), 1.0, .012), RIGID('head'), 1.2)
    o.put('hat', felt_hat('felt', 'leather_dk'), RIGID('head'), 1.0)
    sh = o.put('shirt', shirt('shirt', open_=.03), spined(W.torso(.35)), .6)
    ve = vest('coat2', 'lin', 1.56, 9)
    o.put('coat', merged(ve, buttons(ve.P, 4, 0)), spined(W.torso(.35)), .9)
    sk = o.put('skirt', skirt('coat2', 'lin', 1.64, [(16, .94), (90, .84), (180, .80), (270, .84), (344, .94)], open_=(16, 344), off=.030), _lap, .85)
    o.put('belt', belt(merged(sh, ve, sk), 1.60, .064, 'leather', .012, 6), spined(W.torso(0)), 1.1)
    o.put('pouch', GA.pouch(Wrap(merged(sh, sk)).frame(62, 1.48, .030), .13, .15, .055), skirt_rule, 1.0)
    o.put('sleeve', sleeve('coat2', 1.46, 1.14, 'leather'), WA.sleeve_rule, .85, True)
    o.put('arm', bare_arm(), W.arm(), .4, True)
    o.put('hand', remat(GA.glove(curl=(20, 44, 58, 60)), {}), GA.hand_rule, 1.0, True)
    o.put('collar', stand_collar('shirt', 2.185), GA.collar_rule, .7)
    o.put('hood', GA.hood(), GA.hood_rule, .8)
    o.legs('cloth')
    o.put('mug', mug(CUP), RIGID('prop'), .9)
    return o


def _lap(p, P):
    """a skirt: over the thighs as far as the knee, from there down with the shin (it folds over the knees of someone seated)"""
    w = WA.front_rule(p, P)
    k = float(smooth(.86, .70, p[1])) * float(smooth(-.10, .06, p[2]))
    out = {}
    for b, v in w.items():
        if b in ('clothFL', 'clothFR', 'hipL', 'hipR'):
            out['knee' + b[-1]] = out.get('knee' + b[-1], 0) + v * k
            v *= 1 - k
        out[b] = out.get(b, 0) + v
    return out


def _behind(p, P):
    """the long cloak hangs behind and beside the legs, never on them"""
    w = WA.cloak_rule(p, P)
    for s in 'LR':
        w['clothB' + s] = w.pop('clothB' + s, 0) + w.pop('clothF' + s, 0) + w.pop('hip' + s, 0) + w.pop('knee' + s, 0)
    return w


def _front(p, P):
    """an apron: with the chest above the belt, between the thighs below it"""
    y = p[1]
    k = float(smooth(1.50, 1.66, y))
    low = _lap(p, P)
    up = spined(W.torso(0))(p, P)
    out = {b: v * (1 - k) for b, v in low.items()}
    for b, v in up.items():
        out[b] = out.get(b, 0) + v * k
    return out


PEOPLE = dict(traveler=traveler, barkeep=barkeep, smith=smith, scholar=scholar, hunter=hunter, carter=carter)
