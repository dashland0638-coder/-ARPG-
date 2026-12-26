"""CHARACTER-REBUILD-NEXT: the archmage (upper job of the mage), layer by layer, read off the main design sheet.

Measurements: main-pattern-sheet-v4, the front art enlarged x3.545: 653 px per metre, sole at row 1765, body axis at column 600.
Hood 2.65 high with its opening's peak at 2.57, white chest panels 2.09 - 1.91, belt 1.73, book .37 x .26 on the right hip (1.63 - 1.22),
black front corners .62, white panels .45, trouser hems .25, the cloak's points .10. +x = image right = the character's left, the hand that
holds the open book. Side and back are the approved completion (docs/CHARACTER_DESIGN_SHEETS.md): the hood reaches the shoulder blades,
the thin brass edge runs round the back, embroidery only on the front corners, no hair behind.
The skeleton is the mage's. The book is not part of the body: a spine and one half used twice (render/motion-next.js opens it).
"""
import math

import numpy as np

import archer as AR
import facepaint as FP
import garment as GA
import headhair as HH
import mage as MG
import mats as MA
import warknight as WK
from garment import body_grid, crease, pouch, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, ring_loop, rivet, rounded_rect,
                 smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX = MG.SHX

COLOURS = {
    'black': (0x35303a, 0x28242c, 0x564f5c, 0x6d6258, .86, 0, .30, 'cloth'),           # the cloak, the hood
    'coat': (0x35303a, 0x28242c, 0x564f5c, 0x6d6258, .86, 0, .30, 'cloth'),
    'plum': (0x4a3d66, 0x382d50, 0x6d5b90, 0x9a7a4c, .84, 0, .30, 'cloth'),            # the left sleeve
    'lining': (0x8a70bd, 0x745ca4, 0xa58cd6, None, .84, 0, .25, 'cloth'),
    'violet': (0x584579, 0x43345f, 0x7a64a0, None, .84, 0, .30, 'cloth'),
    'white': (0xbab1ab, 0xa1978f, 0xd8d0c9, 0xa58d62, .86, 0, .30, 'cloth'),
    'gold': (0xa07a48, 0x7f5e35, 0xcfa86c, None, .62, 0, .28, 'cloth'),                # brass-coloured cloth: edges, the front corners
    'dark': (0x2d292f, 0x232025, 0x48424b, 0x5c5348, .86, 0, .30, 'cloth'),
    'pleat': (0x2c282e, 0x222024, 0x453f47, 0x5c5348, .90, 0, .32, 'cloth'),
    'pants': (0x2b272d, 0x211e23, 0x413b43, None, .90, 0, .30, 'cloth'),
    'tan': (0x5d4a3d, 0x493a30, 0x80695a, 0x9a8052, .70, 0, .30, 'leather'),
    'rib': (0x3c3739, 0x2e2a2c, 0x544d4d, None, .92, 0, .5, 'rib'),
    'leather': (0x594538, 0x43332a, 0x876b57, 0xa98a62, .54, 0, .35, 'leather'),
    'leather_dk': (0x393035, 0x2b2529, 0x5e5054, None, .56, 0, .35, 'leather'),
    'boot_cap': (0x4a3e39, 0x372e2a, 0x72604f, None, .46, 0, .30, 'leather'),
    'page': (0xc9bda6, 0xa89a80, 0xe6dcc8, None, .92, 0, .20, 'cloth'),
    'page_edge': (0xa39680, 0x7f745f, 0xcabd9f, None, .94, 0, .50, 'rib'),
    'ink': (0x5a4a5e, 0x463a4c, 0x7a6680, None, .90, 0, .0, 'skin'),
    'hair': (0xd6c5c8, 0xbba8af, 0xf1e6e6, None, .58, 0, .5, 'tuft'),
    'hair_dk': (0x857b84, 0x766d76, 0x857b84, None, .75, 0, .0, 'skin'),
}
AUX_POS = {'capeL': (-.28, 1.74, 0.0), 'capeR': (.28, 1.74, 0.0), 'hood': (0.0, 2.12, -.18), 'hairB': (-.165, 2.02, .225), 'ahoge': (-.250, 1.58, .285), 'hairF': (0.0, 2.40, .10)}   # hairB / ahoge: the braid, upper and lower half
SPREAD_Z = (2.02, 1.72)

# below the belt; y: half width, front z, back z
CONE = [(1.75, .160, .150, -.116), (1.60, .205, .186, -.158), (1.45, .262, .228, -.216), (1.30, .322, .268, -.276), (1.10, .404, .318, -.350),
        (.90, .486, .360, -.420), (.70, .566, .394, -.486), (.50, .640, .420, -.548), (.30, .704, .440, -.602), (.08, .756, .452, -.646)]
# the cloak that hangs from the shoulders behind
CLOAK = [(2.05, .185, .140, -.160), (1.95, .235, .165, -.215), (1.80, .285, .190, -.262)] + [(y, a + .024, b, c - .040) for y, a, b, c in CONE[1:]]
HOOD = [(2.694, .012, .030, -.010), (2.682, .046, .082, -.050), (2.652, .096, .142, -.096), (2.600, .148, .194, -.142), (2.530, .188, .232, -.180), (2.450, .220, .252, -.206),
        (2.360, .247, .258, -.224), (2.260, .276, .252, -.238), (2.160, .312, .240, -.252), (2.060, .356, .228, -.268), (1.960, .404, .222, -.286), (1.840, .452, .224, -.304)]


def _panel(az0, az1, top_az, top, bot, off, mat, n, m, **k):
    return MG._panel(az0, az1, top_az, top, bot, off, mat, n, m, k.pop('lining', None), table=k.pop('table', CONE), **k)


def _on(P, uv, lift=.004):
    """points and normals on a cloth grid at (u, v), both 0..1"""
    N = grid_normals(P)
    m, n = P.shape[:2]
    out = []
    for u, v in uv:
        x, y = min(n - 1.001, max(0, u * (n - 1))), min(m - 1.001, max(0, v * (m - 1)))
        i, j = int(y), int(x)
        a, b = y - i, x - j
        f = lambda G: (G[i, j] * (1 - a) + G[i + 1, j] * a) * (1 - b) + (G[i, j + 1] * (1 - a) + G[i + 1, j + 1] * a) * b
        q = norm(f(N))
        out.append((f(P) + q * lift, q))
    return np.array([o for o, _ in out]), np.array([q for _, q in out])


def _line(P, uv, w, mat='gold', lift=.0046, n=None, scale=None):
    """an embroidered line over a cloth grid"""
    c = catmull(np.array([(u, v, 0) for u, v in uv], float), n or 4 * len(uv))[:, :2]
    Q, N = _on(P, c, lift)
    return sweep(Q, N, strap_profile(w, .0016), mat, scale=scale)


def _patch(P, us, top, mat='gold', off=.0042, m=5, bottom=1.0):
    """a piece of cloth sewn on a grid: u over us, from v = top(u) down to bottom"""
    n = len(us)
    uv = [(u, top(u) + (bottom - top(u)) * t) for t in np.linspace(0, 1, m) for u in us]
    Q, _ = _on(P, uv, off)
    return cloth(Q.reshape(m, n, 3), .004, mat, inner=None, hem=(1, 1, 1, 1))


# ------------------------------------------------------------------------------------------------ hood, braid, hair

def _hem(az):
    a = (np.asarray(az, float) + 180) % 360 - 180
    r = np.interp(a, [0, 9, 24, 38, 50, 60, 68, 76, 84, 96, 118, 142, 180], [2.572, 2.566, 2.530, 2.462, 2.372, 2.266, 2.160, 2.066, 1.996, 1.945, 1.930, 1.915, 1.850])
    l = np.interp(-a, [0, 9, 24, 38, 50, 60, 68, 76, 84, 96, 118, 142, 180], [2.572, 2.566, 2.530, 2.462, 2.372, 2.266, 2.156, 2.050, 1.965, 1.895, 1.880, 1.885, 1.850])
    return np.where(a >= 0, r, l)


def hood():
    """the deep black hood worn up: a peak over the brow, its opening wide down to the shoulders, on her right flared far out so that the violet
    inside shows, behind down to the shoulder blades. A thin brass edge round the face only"""
    q = np.r_[np.arange(0, 48, 8), np.arange(48, 100, 5.2), np.arange(100, 180, 11.4)]
    az = np.r_[q, 360 - q[1:][::-1]]
    d = np.minimum(az, 360 - az)
    m = 17
    v = np.linspace(0, 1, m) ** .92
    y = 2.694 * (1 - v[:, None]) + _hem(az)[None] * v[:, None]
    P = body_grid(HOOD, np.repeat(az[None], m, 0), y, p=2.05)
    a, V = R(az)[None], v[:, None]
    left = P[..., 0] < 0
    P[..., 0] *= np.where(left, 1 + .40 * smooth(2.42, 1.98, P[..., 1]), 1 + .06 * smooth(2.40, 2.05, P[..., 1]))
    P[..., 2] += np.where(left, .055 * smooth(2.42, 2.05, P[..., 1]) * np.exp(-((d - 82) / 34) ** 2)[None], 0)
    P = push(P, .008 * smooth(.35, 1, V) * (crease(2.5 * a + 5 * V) - .5) * smooth(25, 60, d)[None]
             + .040 * smooth(.40, .85, V) * (crease(3 * a + 4.0 * V + .4) - .5) * smooth(70, 115, d)[None]
             + .026 * smooth(.45, .70, V) * (crease(8.0 * V + 1.2 * np.cos(a) ** 2 + .3 * a) - .5) * smooth(80, 135, d)[None], True)
    P[..., 2] += .014 * np.exp(-(d / 20) ** 2)[None] * smooth(.7, 1, V)
    P[..., 1] += .010 * np.exp(-(d / 14) ** 2)[None] * smooth(.2, 0, V)
    g = cloth(P, .012, 'black', 'lining', wrap=True, inner='full', hem=(0, 0, 0, 1))
    g.merge(GA._cap_end(P[0][::-1], (0, 2.7075, .010), 'black'))
    g.P = P
    # the brass edge: round the opening only (the approved completion), and the marks over the brow
    k = np.where(d <= 92)[0]
    k = np.r_[k[k > len(az) // 2], k[k <= len(az) // 2]]
    e = P[-1][k]
    n = norm(e - np.array([0, 2.30, -.02]))
    g.merge(sweep(e, n, tube_profile(.0068, 6), 'gold'))
    rest = np.r_[np.arange(k[-1], k[0] + 1)]
    e = P[-1][rest]
    g.merge(sweep(e, norm(e - [0, 2.0, 0]), tube_profile(.0065, 5), 'black'))
    G = np.concatenate([P[:, len(az) // 2 + 1:], P[:, :len(az) // 2 + 1]], 1)       # front in the middle
    c = len(az) - 1 - len(az) // 2
    U = lambda j: (c + j) / (G.shape[1] - 1)
    g.merge(_line(G, [(U(-.8), .815), (U(0), .79), (U(.8), .815)], .0062, lift=.0022))
    g.merge(_line(G, [(U(0), .74), (U(0), .84)], .0062, n=4, lift=.0022))
    g.merge(_line(G, [(U(3.0), .66), (U(3.7), .70), (U(4.2), .66), (U(4.7), .74), (U(4.3), .84)], .0072, n=12, lift=.0022))
    g.merge(_line(G, [(U(4.2), .70), (U(3.9), .80)], .0066, n=4, lift=.0022))
    return g


def roll():
    """the heavy fold where the hood runs out over the left shoulder, edged in brass"""
    n, k = 19, 8
    rows = []
    for t in np.linspace(0, 1, n):
        a = R(34 + 108 * t)
        s, c = math.sin(a), math.cos(a)
        y = 2.088 + .038 * math.sin(math.pi * min(1, t * 1.25)) - .030 * t
        f = float(smooth(0, .18, t) * smooth(1, .72, t))
        o = np.array([s * .205, y, .030 + c * .185])
        d = np.array([s, 0, c * .8])
        rows.append(catmull([o + [0, .012, 0], o + d * .050 * f + [0, .040 * f + .010, 0], o + d * (.050 + .070 * f) + [0, .022 * f, 0], o + d * (.055 + .092 * f) + [0, -.028, 0], o + d * (.054 + .066 * f) + [0, -.062, 0]], k))
    P = np.array(rows).transpose(1, 0, 2)
    g = cloth(P, .012, 'black', inner=None, hem=(1, 1, 0, 1))
    g.merge(sweep(P[-1], norm(P[-1] - [.1, 2.0, 0]), tube_profile(.0065, 6), 'gold'))
    N = grid_normals(P)
    for j in (4, 8, 12):
        g.merge(rivet(Frame(P[4, j] + N[4, j] * .006, N[4, j]), .0075))
    return g


BRAID = [(-.128, 2.330, .040), (-.158, 2.225, .125), (-.166, 2.110, .200), (-.166, 1.980, .238), (-.172, 1.850, .252), (-.190, 1.710, .264), (-.250, 1.570, .292), (-.338, 1.435, .312), (-.418, 1.300, .326),
         (-.476, 1.175, .336)]


def braid():
    """the thick loose plait over the right breast, down to the knee: three strands round one curve, a brass clasp, a curling end"""
    C = catmull(np.array(BRAID), 61)
    T = norm(np.gradient(C, axis=0))
    F = norm(np.array([[.10 + .5 * max(0, -p[0] - .2), .10, 1.0] for p in C]))
    F = norm(F - T * np.sum(F * T, 1, keepdims=True))
    S = np.cross(T, F)
    t = np.linspace(0, 1, 61)
    size = np.interp(t, [0, .10, .30, .55, .80, 1], [.58, 1.00, 1.20, 1.13, .95, .60])
    ph = 2 * math.pi * (3.3 * t + .10 * np.sin(5 * t))                            # not every turn alike
    g = Geo()
    prof = tube_profile(1.0, 7)
    for k in range(3):
        a = ph + 2 * math.pi * k / 3
        wob = 1 + .10 * np.sin(9 * t + 2.1 * k)
        for q, (dx, dz, w) in enumerate(((-.017, .000, .031), (.015, .007, .033), (.002, -.005, .030))):    # each strand is three locks side by side
            Q = C + S * ((.053 * size * wob * np.sin(a)) + dx * size * np.cos(a) * np.sign(np.cos(a + .3)))[:, None] + F * (.026 * size * np.sin(2 * a) + dz * size)[:, None] + T * (dx * size)[:, None]
            g.merge(sweep(Q, F, prof, 'hair', scale=lambda u, w=w: (w * float(np.interp(u, t, size)), .027 * float(np.interp(u, t, size)))))
    # the clasp
    i = 26
    a = np.linspace(0, 2 * math.pi, 15)
    q = np.array([C[i] + S[i] * math.cos(x) * .074 + F[i] * math.sin(x) * .058 for x in a])
    g.merge(sweep(q, norm(q - C[i]), strap_profile(.030, .008), 'brass', cap=False))
    f = Frame(C[i] + F[i] * .066, F[i])
    g.merge(pad([(.020, .016), (.004, .002), (0, -.030), (-.004, .002), (-.020, .016), (0, .012)], .006, .002, 'brass', f, True, 1))
    # loose strands and the curling end
    rng = np.random.RandomState(4)
    e, d = C[-1], T[-1]
    for k in range(12):                                                          # the loose end: locks of different lengths that curl outward
        w, L = (k - 5.5) / 5.5, .80 + .85 * rng.rand()
        o = F[-1] * .014 * (1 - abs(w)) * (-1) ** k
        p = catmull(np.array([C[-7] + S[-7] * w * .024, e + S[-1] * w * .036 + o, e + d * .080 * L + S[-1] * (w * .034 - .012) + o, e + d * .150 * L + S[-1] * (w * .030 - .050 * L) + o,
                              e + d * .205 * L + S[-1] * (w * .024 - .120 * L), e + d * .190 * L + S[-1] * (w * .02 - .175 * L) + [0, .040 * L, 0]]), 15)
        g.merge(HH.leaf(p, np.tile(F[-1], (15, 1)), .028, .014, .35))
    for i0, s, L in ((6, -1, .10), (12, -1, .12), (17, 1, .08), (22, -1, .12), (30, -1, .16), (35, 1, .11), (38, -1, .19), (43, -1, .16), (46, 1, .12), (50, -1, .20)):
        p = catmull(np.array([C[i0], C[i0 + 3] + S[i0] * s * .066, C[min(60, i0 + 7)] + S[i0] * s * (.074 + L * .42), C[min(60, i0 + 11)] + S[i0] * s * (.066 + L * .22)]), 11)
        g.merge(HH.leaf(p, np.tile(F[i0], (11, 1)), .019, .010, .6))
    return g


def hair():
    """silver: a long fringe over the brows with its longest tips between the eyes, locks down both cheeks to the collar; on her right everything
    is gathered into the plait. Nothing reaches the hood"""
    HH.style(vol=.004, short=.03)
    L = []
    top = (4.0, 74.0)
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', top), **k))
    ae = lambda px, py: MG.ae(px, py)
    for s in (-1, 1):
        for a, e, s0, wd, b in ((96, -70, .12, .036, .012), (82, -100, .14, .034, .016), (74, -78, .10, .031, .018), (88, -40, .10, .035, .012)):
            add(s * a, e, s0, wd, .016, .012, .014, .022, bend=s * b, side=s * 4, n=15)
        add(s * 60, -156 if s > 0 else -112, .14, .035, .015, .016, .018, .026, bend=s * .026, n=19)
        add(s * 68, -132 if s > 0 else -90, .16, .033, .014, .018, .020, .032, bend=s * -.012, side=s * 4, n=21)
        add(s * 53, -52, .14, .022, .012, .011, .010, .012, bend=s * .014)
    for a, e, bd in ((-100, -44, .02), (-84, -70, .03), (-112, -60, .01)):        # drawn down into the plait
        add(a, e, .10, .036, .017, .014, .012, .004, bend=bd, side=10, n=13)
    for px, py, wd, bd, fl, lf in ((438, 390, .029, .010, .006, .018), (412, 376, .031, -.018, .006, .013), (382, 376, .032, -.030, .008, .012), (346, 396, .030, -.036, .014, .012), (316, 440, .027, -.030, .022, .011),
                                   (468, 372, .031, .020, .006, .015), (504, 376, .032, .032, .010, .017), (538, 398, .029, .036, .016, .012), (566, 444, .026, .030, .022, .011),
                                   (400, 346, .016, -.030, .012, .019), (488, 340, .016, .030, .012, .019)):
        add(*ae(px, py), .05, wd, .015, lf, .013, fl, bend=bd)
    for px, py in ((360, 330), (396, 322), (434, 326), (474, 322), (512, 330)):
        add(*ae(px, py), .10, .030, .010, .003, .006, .002, bend=.004)
    g = merged(*L)
    V = g.V()
    az = np.degrees(np.arctan2(V[:, 0], V[:, 2]))
    t = interp(HOOD, V[:, 1])
    rx, rz = t[..., 0] - .014, np.where(V[:, 2] > .025, t[..., 1], .025 - t[..., 2]) - .014
    r = np.hypot(V[:, 0] / rx, np.where(V[:, 2] > .025, V[:, 2] / np.maximum(rz, .01), (.025 - V[:, 2]) / np.maximum(rz, .01)))
    k = np.where(V[:, 1] > _hem(az) - .03, HH.squash(r, .80, .97) / np.maximum(r, .01), 1.0)
    V[:, 0] *= k
    V[:, 2] *= k
    V[:, 1] = HH.squash(V[:, 1], 2.600, 2.660)
    g.set_v(V)
    g.normals = HH.soft_normals(g)
    return g


# ------------------------------------------------------------------------------------------------ chest and shoulders

def chest(under):
    """the white cropped panels, the throat's studs, the crossed straps with their clasp"""
    g = Geo()
    w = Wrap(under)
    for s in (-1, 1):
        n, m = 11, 7
        u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)[:, None]
        a0, a1 = 21 + 5 * v, 78 + 0 * v
        az = a0 * (1 - u) + a1 * u
        y = 2.085 * (1 - v) + (1.915 + .012 * u) * v
        P = body_grid(AR.TORSO, az, np.broadcast_to(y, az.shape), .036 + .004 * v)
        if s < 0:
            P = P[:, ::-1] * [-1, 1, 1]
        g.merge(cloth(P, .007, 'white', 'dark', inner=1, hem=(1, 1, 1, 1)))
        g.merge(AR.band(P, .009, .0045, 'gold', side='bottom', inner=None))
        g.merge(AR.band(P, .009, .0045, 'gold', side='left' if s > 0 else 'right', inner=None))
        c = lambda uu: uu if s > 0 else 1 - uu
        g.merge(_patch(P, sorted([c(.02), c(.12), c(.24), c(.36)]), lambda q: float(np.interp(c(q), [0, .16, .36], [.72, .66, .94])), m=3))
        if s > 0:
            g.merge(_line(P, [(.46, .60), (.46, .86)], .0050, n=4))
            g.merge(_line(P, [(.40, .72), (.52, .72)], .0044, n=4))
    fx = lambda x, y: (w.az_of(x, y), y)
    for i, pts in enumerate(([fx(-.120, 2.040), fx(-.050, 1.955), fx(.012, 1.870), fx(.060, 1.800), fx(.078, 1.745)], [fx(.110, 2.020), fx(.074, 1.930), fx(.020, 1.862), fx(-.004, 1.815), fx(.012, 1.745)])):
        q, P, N = strap(w, GA._unwrap(pts), .026 if i == 0 else .020, .007, 'leather', 20, .004 + .005 * i)
        g.merge(q)
        for t in (.18, .34, .78):
            g.merge(rivet(on_path(P, N, t, .007), .0046))
        if i == 0:
            g.merge(buckle(on_path(P, N, .56, .007), .034, .040, .0042, lift=.004))
    for y in (2.075, 2.040):                                                     # studs down the stand collar
        f = w.frame(0, y, .012)
        g.merge(rivet(f, .0085, .006))
    q, P, N = strap(w, [(28, 2.060), (16, 2.034), (0, 2.022), (-16, 2.034), (-28, 2.060)], .020, .006, 'leather_dk', 12, .010)
    g.merge(q)
    # the cord and clasp that hold the cape at the left breast
    f = w.frame(w.az_of(.128, 2.052), 2.052, .034)
    g.merge(ring_loop([(.016 * math.cos(a), .013 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 11)[:-1]], .0042, 'brass', f, .002, n=6))
    g.merge(pad([(.030, .012), (.052, 0), (.030, -.012), (.018, 0)], .006, .002, 'brass', f, True, 1))
    return g


def cape():
    """the short black cape under the hood: open over the chest, a long corner over the left arm, edged in brass"""
    hem = [(56, 1.890), (62, 1.850), (72, 1.800), (88, 1.745), (104, 1.770), (128, 1.800), (155, 1.785), (180, 1.770), (205, 1.785), (232, 1.800), (256, 1.775), (272, 1.755), (288, 1.800), (300, 1.850), (306, 1.890)]
    P, _ = AR._cape_grid((58, 56), (302, 306), 2.105, hem, .004, 47, 11)
    P[..., 0] *= 1 + .06 * smooth(2.05, 1.80, P[..., 1])
    g = cloth(P, .012, 'black', 'lining', inner=2, hem=(1, 1, 0, 1))
    for s in ('bottom', 'left', 'right'):
        g.merge(AR.band(P, .012, .0052, 'gold', side=s, inner=None, m=2))
    # the brass triangle sewn over the left arm
    us = np.linspace(.10, .21, 5)
    g.merge(_patch(P, us, lambda u: float(np.interp(u, [.10, .21], [.60, .80])), m=3, bottom=.95))
    g.merge(_line(P, [(.03, .86), (.09, .84), (.22, .87)], .0050))
    g.P = P
    return g


def sleeve(s):
    """the cloak's wide sleeve to the wrist. s = +1 (the left arm): violet, a brass-studded cuff; s = -1: black, the same cut, narrower"""
    k0 = 1.0 if s > 0 else .86
    rows = [(2.060, .190, .050, .060, -.060), (2.02, .226, .080, .090, -.088), (1.94, .240, .092, .102, -.100), (1.84, .248, .096, .108, -.110), (1.74, .254, .100, .116, -.124),
            (1.64, .262, .108, .114, -.150), (1.54, .270, .116, .106, -.182), (1.47, .274, .120, .098, -.204), (1.43, .275, .122, .094, -.212)]
    yy = np.array([2.060, 2.02, 1.98, 1.93, 1.88, 1.83, 1.78, 1.73, 1.68, 1.63, 1.58, 1.535, 1.49, 1.455, 1.43])
    t = interp(rows, yy)
    az = np.arange(0, 360, 15.0)
    A = R(az)
    v = np.linspace(0, 1, len(yy))[:, None]
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, zf, zb) in enumerate(t):
        q = 1 - (1 - k0) * float(smooth(1.95, 1.6, yy[i]))
        x, z = se_ring(az, rx * q, zf * q, zb * q, s * cx, .0, 2.15)
        k = float(smooth(1.8, 1.45, yy[i]))
        P[i] = np.stack([x, yy[i] + k * (.028 * np.cos(A) - .010 * s * np.sin(A)), z], -1)
    P = push(P, .022 * smooth(.25, 1, v) * (crease(2.5 * A[None] + 1.4 * v + .4) - .6) + .012 * smooth(.3, .5, v) * smooth(.92, .65, v) * (crease(1.5 * A[None] - 10 * v + .8) - .5), True)
    lim = .160 + .012 * smooth(1.85, 1.5, yy)[:, None]
    x = P[..., 0] * s
    P[..., 0] = s * np.where((x < lim) & (yy[:, None] < 2.03), lim - (lim - x) * .25, x)
    g = cloth(P, .010, 'plum' if s > 0 else 'black', 'lining', wrap=True, inner=5, hem=(0, 0, 0, 1))
    Q = np.concatenate([P, P[:, :1]], 1)
    g.merge(AR.band(Q, .036, .0046, 'plum' if s > 0 else 'black', side='bottom', inner=None, m=2))
    g.merge(AR.band(Q, .007, .0070, 'gold', side='bottom', inner=None, m=2))
    c = P[:, 6 if s > 0 else 18]
    N = grid_normals(P)
    for i, j in ((-2, 2), (-2, 5), (-2, 8), (-2, 20)):
        jj = j if s > 0 else (len(az) - j) % len(az)
        g.merge(rivet(Frame(P[i, jj] + N[i, jj] * .009, N[i, jj]), .0066))
    if s > 0:                                                                    # the brass line down the outside of the violet sleeve
        j = 5
        g.merge(sweep(P[5:-2, j] + N[5:-2, j] * .0050, N[5:-2, j], strap_profile(.0062, .0014), 'gold'))
    g.P = P
    return g


def open_hand():
    """-x: the bare casting hand, open: long fingers a little bent and fanned, the thumb away from them"""
    g = GA.glove(curl=(-2, 5, 14, 22), spread=.22, thumb=((-.006, 1.385, .036), (-.012, 1.360, .070), (-.016, 1.332, .096), (-.018, 1.304, .112)))
    g = g.map(lambda V: (V + [SHX - .2711, 0, 0]) * [-1, 1, 1])
    g.f = [list(q)[::-1] for q in g.f]
    for k in ('uv', 'puv', 'pdim'):
        L = getattr(g, k)
        setattr(g, k, [list(q)[::-1] if q is not None else q for q in L])
    return g


def cuff():
    """+x: the leather bracer that shows out of the sleeve at the wrist, with a plate over the back of the hand"""
    a = np.linspace(0, 360, 21)
    az = np.arange(0, 360, 20.0)
    ring = lambda q, y: np.stack([SHX + q * np.sin(R(az)) * .95, np.full(len(az), y), q * np.cos(R(az))], -1)
    g = cloth(np.array([ring(q, y) for y, q in ((1.60, .046), (1.52, .052), (1.46, .054), (1.42, .054), (1.392, .053))]), .006, 'leather', wrap=True, inner=None, hem=(0, 0, 0, 1))
    for y, q, wd in ((1.402, .0600, .016), (1.452, .0610, .020)):
        Q = np.stack([SHX + q * np.sin(R(a)), np.full(21, y), q * np.cos(R(a))], -1)
        N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
        g.merge(sweep(Q, N, strap_profile(wd, .006), 'brass' if wd < .018 else 'leather_dk', cap=False))
    return g


# ------------------------------------------------------------------------------------------------ belts, pouch, the book's straps

def belts(under):
    g = Geo()
    w = Wrap(under)
    s, P, N = strap(w, [(a, 1.728) for a in range(0, 361, 30)], .058, .012, 'leather', 48, .014)
    g.merge(s)
    f = on_path(P, N, (w.az_of(.014, 1.728) % 360) / 360, .010)
    g.merge(buckle(f, .088, .092, .0074, lift=.008))
    for a in (28, 42, 58, 330, 316, 300, 140, 160, 180, 200, 220):
        g.merge(rivet(on_path(P, N, a / 360, .012), .0054))
    for a in (48, 312):                                                          # keepers
        c = on_path(P, N, a / 360, .010)
        g.merge(pad(rounded_rect(.026, .072, .006, 2), .006, .002, 'leather_dk', c, False, 1))
    # the thin belt over it and the slanting one below
    s, P, N = strap(w, [(a, 1.775 - .004 * math.cos(R(a))) for a in range(0, 361, 30)], .022, .007, 'leather_dk', 40, .010)
    g.merge(s)
    q = [(-96, 1.655), (-66, 1.640), (-36, 1.612), (-10, 1.590), (16, 1.590), (44, 1.622), (74, 1.650), (120, 1.660), (180, 1.660), (230, 1.660), (264, 1.655)]
    s, P, N = strap(w, q, .040, .009, 'leather_dk', 48, .012)
    g.merge(s)
    for t in (.10, .15, .32, .36, .60, .75):
        g.merge(rivet(on_path(P, N, t, .009), .0050))
    # the pointed leather apron tab under the buckle, edged in brass
    f = w.frame(w.az_of(.020, 1.625), 1.625, .026)
    o = np.array([(-.060, .060), (-.050, .004), (-.014, -.014), (.004, -.078), (.022, -.018), (.056, .010), (.060, .060)])
    g.merge(pad(o, .007, .002, 'leather', f, False, 1))
    g.merge(sweep(np.array([f.at(x, y, .008) for x, y in o[1:-1]]), f.n, strap_profile(.0056, .0018), 'brass'))
    return g


def hanging(under):
    """+x: the tall pouch and the strap ends below it; -x: the two straps the book hangs from"""
    w = Wrap(under)
    g = Geo()
    fr = lambda a, y, off, roll=0.0: (lambda f: Frame(f.o, norm(f.n * [1, .25, 1]), f.u))(w.frame(a % 360, y, off, roll))
    g.merge(pouch(fr(46, 1.545, .060, .10), .128, .215, .052))
    for a0, a1, y0, y1, wd in ((30, 33, 1.62, 1.300, .034), (24, 25, 1.60, 1.440, .026), (66, 70, 1.63, 1.330, .030)):
        s, P, N = strap(w, [(a0, y0), ((a0 + a1) / 2, (y0 + y1) / 2), (a1, y1)], wd, .007, 'leather', 9, .030, tip=True)
        g.merge(s)
        g.merge(rivet(on_path(P, N, .82, .008), .0060))
    for a in (-13, -36):
        s, P, N = strap(w, [(a, 1.690), (a, 1.630), (a, 1.575)], .024, .007, 'leather', 7, .030)
        g.merge(s)
        g.merge(ring_loop([(.015 * math.cos(q), .015 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 11)[:-1]], .0040, 'brass', on_path(P, N, .97, .006), .001, n=5))
    f = fr(-58, 1.480, .046)                                                     # a small clasp on the coat
    g.merge(ring_loop(rounded_rect(.030, .036, .010, 2), .0040, 'brass', f, .001, n=5))
    return g


# ------------------------------------------------------------------------------------------------ the skirts

def trousers():
    """+x: very wide black trouser legs down over the boots, a strap and brass edge round the hem"""
    rows = [(1.42, .108, .104, .010), (1.24, .122, .110, .008), (1.05, .140, .118, .006), (.86, .152, .126, .004), (.66, .160, .134, .002), (.46, .164, .142, .000), (.24, .166, .148, .000)]
    ys = np.array([1.42, 1.28, 1.14, 1.00, .88, .76, .64, .53, .43, .34, .27, .235])
    t = interp(rows, ys)
    az = np.arange(0, 360, 20.0)
    A = R(az)
    v = np.linspace(0, 1, len(ys))[:, None]
    P = np.array([np.stack([cx + r * np.sin(A) * .96, np.full(len(az), y), cz + r * 1.06 * np.cos(A)], -1) for y, (cx, r, cz) in zip(ys, t)])
    P = push(P, .020 * v * (crease(3.5 * A[None] + .5 + .8 * v) - .5), True)
    P[..., 0] = np.where(P[..., 0] < .012, .012 + (P[..., 0] - .012) * .2, P[..., 0])
    g = cloth(P, .008, 'pleat', wrap=True, inner=2, hem=(0, 0, 0, 1))
    Q = np.concatenate([P, P[:, :1]], 1)
    g.merge(AR.band(Q, .046, .0050, 'dark', side='bottom', inner=None, m=2))
    e = Q[-2] * .85 + Q[-3] * .15
    g.merge(sweep(e + grid_normals(P)[-2][np.r_[0:len(az), 0]] * .008, grid_normals(P)[-2][np.r_[0:len(az), 0]], strap_profile(.0060, .0016), 'gold', cap=False))
    N = grid_normals(P)
    f = Frame(P[-2, 1] + N[-2, 1] * .008, N[-2, 1])
    g.merge(pad([(-.030, -.020), (0, .034), (.030, -.020), (.020, -.020), (0, .016), (-.020, -.020)], .003, .001, 'gold', f, False, 1))
    return g


def pleats():
    """the black underskirt, to the shin"""
    ys = np.array([1.75, 1.66, 1.54, 1.40, 1.24, 1.08, .92, .78, .68, .62])
    az = np.arange(0, 360, 7.5)
    A = R(az)[None]
    v = ((1.75 - ys) / 1.13)[:, None]
    P = push(body_grid(CONE, np.repeat(az[None], len(ys), 0), np.repeat(ys[:, None], len(az), 1)), .004 + .040 * v ** .8 * (crease(6.5 * A + .4) - .5) - .030 * v, True)
    return cloth(P, .009, 'pleat', wrap=True, inner=None, hem=(0, 0, 0, 1))


def fronts():
    """the white panels either side of the middle, and between them the dark and the violet strips with their brass studs"""
    g = Geo()
    for a0, a1, t0, t1, ph in ((-40, -9, -20, -5, .3), (13, 40, 8, 22, 1.0)):
        c = _panel(a0, a1, (t0, t1), 1.700, [(a0, .455), (a1, .440)], .030, 'white', 11, 19, fold=.020, freq=6.0, ph=ph)
        g.merge(c)
        s = 'right' if a0 < 0 else 'left'
        P = c.P
        g.merge(AR.band(P, .006, .0036, 'gold', side='bottom', inner=None, m=2))
        g.merge(AR.band(P, .006, .0036, 'gold', side=s, inner=None, m=2))
        u = .90 if a0 < 0 else .10
        for v in (.44, .55, .66, .77, .88):
            Q, N = _on(P, [(u, v)], .004)
            g.merge(rivet(Frame(Q[0], N[0]), .0050))
        b = u - .10 if a0 < 0 else u + .10
        g.merge(_line(P, [(b, .965), (u, .945), (u, .985), (b, .985)], .0052))
    for a0, a1, t0, t1, y, mat, off in ((-8, 1.5, -4, 1, .660, 'dark', .010), (.5, 12, 0, 8, .270, 'dark', .012), (1.5, 9.5, 1, 7, .800, 'violet', .024), (10, 14.5, 7, 9, .640, 'leather', .018)):
        c = _panel(a0, a1, (t0, t1), 1.700, [(a0, y), (a1, y - .012)], off, mat, 5, 17, fold=.004, freq=4, th=.007)
        g.merge(c)
        P = c.P
        g.merge(AR.band(P, .0055, .0030, 'gold', side='bottom', inner=None, m=2))
        if mat == 'violet':
            for s in ('left', 'right'):
                g.merge(AR.band(P, .0050, .0030, 'gold', side=s, inner=None, m=2))
            g.merge(_line(P, [(.5, .06), (.5, .10)], .016, n=4))
            Q, N = _on(P, [(.5, .93)], .004)
            g.merge(pad([(.012, .010), (0, .040), (-.012, .010), (0, -.026)], .003, .001, 'gold', Frame(Q[0], N[0]), False, 1))
        elif y < .5:
            for v in (.66, .74, .82, .90):
                Q, N = _on(P, [(.5, v)], .004)
                g.merge(rivet(Frame(Q[0], N[0]), .0052))
            Q, N = _on(P, [(.5, .965)], .004)
            for r in (0, math.pi / 2):
                f = Frame(Q[0], N[0], [math.sin(r), math.cos(r), 0])
                g.merge(pad([(.004, .022), (-.004, .022), (-.004, -.022), (.004, -.022)], .003, .001, 'gold', f, False, 1))
    return g


def corners():
    """the black coat's two front panels: a brass edge down the inner side, the wide brass corner with its curling embroidery"""
    g = Geo()
    for s, (a0, a1, t0, t1) in ((-1, (-74, -36, -58, -14)), (1, (37, 72, 17, 56))):
        lo = [(a0, .640), (a1, .612)] if s < 0 else [(a0, .612), (a1, .640)]
        c = _panel(a0, a1, (t0, t1), 1.700, lo, .062, 'black', 17, 21, lining='lining', fold=.022, freq=4.0, ph=.9 if s < 0 else 2.2)
        g.merge(c)
        P = c.P
        side = 'right' if s < 0 else 'left'
        for q, w0 in (('bottom', .012), (side, .012)):
            g.merge(AR.band(P, w0, .0060, 'gold', side=q, inner=None, m=2))
        U = (lambda u: 1 - u) if s < 0 else (lambda u: u)                         # u measured from the inner edge
        us = np.linspace(0, 1, 13)
        g.merge(_patch(P, us, lambda u: float(np.interp(U(u), [0, .10, .34, .62, 1], [.775, .80, .855, .885, .905])), m=4))
        L = lambda pts, wd, **k: g.merge(_line(P, [(U(u), v) for u, v in pts], wd, **k))
        taper = lambda t: (float(np.interp(t, [0, .2, .75, 1], [.55, 1.0, .9, .12])), 1.0)
        L([(.02, .700), (.16, .690), (.34, .735), (.54, .805), (.80, .860)], .030, scale=taper)
        L([(.03, .625), (.12, .655), (.18, .705), (.30, .760)], .020, scale=taper)
        L([(.44, .800), (.50, .745), (.60, .690), (.56, .650)], .016, scale=taper)
        L([(.52, .715), (.66, .705)], .011, n=5)
        L([(.08, .745), (.20, .770), (.14, .800)], .014, n=8)
        for pts in ([(.06, .955), (.96, .965)], [(.06, .955), (.24, .800)], [(.24, .800), (.44, .940)], [(.44, .940), (.70, .872)]):
            L(pts, .0050, mat='leather_dk', lift=.0100, n=9)
    return g


def falls():
    """the cloak's side cloth in two steps, each cut to points: the short one over the hips, the long one to the ankles"""
    g = Geo()
    lo = ([(-116, .300), (-104, .170), (-94, .105), (-84, .220), (-74, .330), (-62, .420)], [(60, .400), (72, .300), (82, .200), (92, .100), (104, .180), (116, .320)])
    up = ([(-116, .900), (-103, .720), (-92, .620), (-82, .740), (-72, .860)], [(70, .860), (82, .730), (93, .600), (104, .720), (116, .900)])
    for s, hem, top in ((-1, lo[0], up[0]), (1, lo[1], up[1])):
        bump = lambda az, c=90 * s: .030 + .060 * np.exp(-((az - c) / 16) ** 2)
        a, b = hem[0][0], hem[-1][0]
        c = _panel(a, b, ((-104, -50) if s < 0 else (50, 104)), 1.700, hem, .078, 'black', 29, 21, fold=.044, freq=7.0, lining='lining', ph=.6, curl=bump)
        g.merge(c)
        g.merge(AR.band(c.P, .013, .0056, 'gold', side='bottom', inner=None, m=2))
        g.merge(AR.band(c.P, .011, .0056, 'gold', side='right' if s < 0 else 'left', inner=None, m=2))
        a, b = top[0][0], top[-1][0]
        c = _panel(a, b, ((-104, -62) if s < 0 else (62, 104)), 1.690, top, .132, 'black', 23, 15, fold=.040, freq=6.5, lining='lining', ph=1.4, curl=lambda az, bump=bump: bump(az) * 1.3)
        g.merge(c)
        g.merge(AR.band(c.P, .013, .0056, 'gold', side='bottom', inner=None, m=2))
        g.merge(AR.band(c.P, .011, .0056, 'gold', side='right' if s < 0 else 'left', inner=None, m=2))
    return g


def cloak():
    """the long black cloak behind, one cloth from under the cape to the ankles, its hem in points, only a thin brass edge"""
    side = lambda az: .020 + .055 * np.exp(-((az - 104) / 18) ** 2) + .055 * np.exp(-((az - 256) / 18) ** 2)
    hem = [(98, .300), (106, .170), (116, .115), (128, .230), (142, .290), (154, .200), (166, .250), (180, .180), (194, .250), (206, .200), (218, .290), (232, .230), (244, .115), (254, .170), (262, .300)]
    c = _panel(98, 262, (112, 248), 1.990, hem, .090, 'black', 57, 23, table=CLOAK, lining='lining', fold=.038, freq=4.5, ph=.8, curl=side, th=.011)
    g = merged(c)
    g.merge(AR.band(c.P, .013, .0056, 'gold', side='bottom', inner=None, m=2))
    for s in ('left', 'right'):
        g.merge(AR.band(c.P, .011, .0056, 'gold', side=s, inner=None, m=2))
    return g


# ------------------------------------------------------------------------------------------------ the book

BOOK = dict(w=.262, h=.366, t=.050)           # one half: width, height, thickness (src/core/motion-next-archmage.js BOOK has the same)


def book_half():
    """one cover with its half of the pages. Origin: the hinge at the spine's middle; +x away from the spine, +y up along it, the pages' face at z = 0
    looking to +z, the cover at -z. Turned half round about x it is the other half"""
    w, h, t = BOOK['w'], BOOK['h'], BOOK['t']
    g = Geo()
    # the page block: a slightly domed face, ribbed edges
    n = 9
    u = np.linspace(0, 1, n)
    z = -.0015 - .010 * u ** 3 - .010 * (1 - u) ** 6
    x = .004 + (w - .022) * u
    hh = h / 2 - .014
    V = [(x[i], s * hh, z[i]) for s in (-1, 1) for i in range(n)] + [(x[i], s * hh, -t + .010) for s in (-1, 1) for i in range(n)]
    F, M = [], []
    for i in range(n - 1):
        F.append([i, i + 1, n + i + 1, n + i]); M.append('page')
        F.append([2 * n + i, 2 * n + i + 1, i + 1, i]); M.append('page_edge')
        F.append([n + i, n + i + 1, 3 * n + i + 1, 3 * n + i]); M.append('page_edge')
    F.append([n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1]); M.append('page_edge')
    V = np.array(V)
    uv = lambda f, m: [(V[j][0], V[j][1]) if m == 'page' else (V[j][2] * 3, V[j][0] + V[j][1]) for j in f]
    g.merge(Geo().add(V, F, M, [uv(f, m) for f, m in zip(F, M)]))
    face = lambda px: float(np.interp(px, x, z)) + .0012
    for k in range(9):                                                           # lines of writing, a circle in the middle
        y = hh - .040 - k * .034
        if 2 < k < 7:
            seg = ((.030, .062), (w - .078, w - .044))
        else:
            seg = ((.034, w - .050 - .03 * (k % 3)),)
        for a, b in seg:
            Q = np.array([(q, y, face(q)) for q in np.linspace(a, b, 3)])
            g.merge(sweep(Q, (0, 0, 1), strap_profile(.0075, .0008), 'ink'))
    a = np.linspace(0, 2 * math.pi, 12)
    for r in (.048, .030):
        g.merge(sweep(np.array([(.126 + r * math.cos(q), r * math.sin(q) - .005, face(.126 + r * math.cos(q))) for q in a]), (0, 0, 1), strap_profile(.0044, .0008), 'violet', cap=False))
    # the cover
    f = Frame((w / 2 + .002, 0, -t + .010), (0, 0, -1), (0, 1, 0))
    o = rounded_rect(w + .006, h, .012, 3)
    g.merge(pad(o, .010, .003, 'leather', f, True, 2))
    g.merge(ring_loop(rounded_rect(w - .034, h - .040, .010, 2), .0032, 'leather_dk', f.shift(0, 0, .010), .000, n=4))
    for sx in (-1, 1):                                                           # brass corners
        for sy in (-1, 1):
            c = [(sx * (w / 2 + .004), sy * (h / 2 + .001)), (sx * (w / 2 - .044), sy * (h / 2 + .001)), (sx * (w / 2 - .034), sy * (h / 2 - .022)), (sx * (w / 2 - .018), sy * (h / 2 - .036)), (sx * (w / 2 + .004), sy * (h / 2 - .046))]
            c = c if sx * sy < 0 else c[::-1]
            g.merge(pad(c, .004, .0014, 'brass', f.shift(0, 0, .009), False, 1))
    # the emblem: a pointed star in a ring with a pendant, the clasp bar to the edge
    e = f.shift(0, .012, .010)
    g.merge(pad([(0, .066), (.014, .016), (.050, 0), (.014, -.016), (0, -.074), (-.014, -.016), (-.050, 0), (-.014, .016)], .005, .0018, 'brass', e, False, 1))
    g.merge(ring_loop([(.036 * math.cos(q), .036 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 12)[:-1]], .0036, 'brass', e, .003, n=4))
    g.merge(rivet(e.shift(0, 0, .004), .0090, .006, 'violet', 9))
    g.merge(rivet(e.shift(0, -.090, 0), .0060, .004))
    for dy in (-.006, .006):
        g.merge(sweep(np.array([f.at(s, .012 + dy, .0115) for s in np.linspace(.050, w / 2 + .002, 4)] if f.at(1, 0)[0] > f.at(-1, 0)[0] else [f.at(-s, .012 + dy, .0115) for s in np.linspace(.050, w / 2 + .002, 4)]), (0, 0, -1), strap_profile(.0050, .002), 'brass'))
    return g


def book_spine():
    """the back of the book: raised bands, the strap it is held by. Origin: its middle; +y along it, +x toward the pages"""
    h, t = BOOK['h'], BOOK['t']
    a = np.linspace(-90, 90, 9)
    P = np.array([[(-.004 - .014 * math.cos(R(q)), y, (t + .002) * math.sin(R(q))) for q in a] for y in (h / 2, h / 4, 0, -h / 4, -h / 2)])
    g = cloth(P, .007, 'leather', 'leather_dk', inner=1, hem=(1, 1, 1, 1))
    for y in (.130, .055, -.055, -.130):
        Q = np.array([(-.004 - .0165 * math.cos(R(q)), y, (t + .003) * math.sin(R(q))) for q in a])
        g.merge(sweep(Q, norm(Q - [0, y, 0]), strap_profile(.014, .005), 'brass' if abs(y) > .1 else 'leather_dk'))
    return g


def book_page():
    """one loose leaf that turns while she casts; seen from both sides. Hinge at the spine like book_half's"""
    w, hh = BOOK['w'] - .022, BOOK['h'] / 2 - .018
    u = np.linspace(0, 1, 7)
    P = np.array([[(w * q, s * hh, .030 * math.sin(math.pi * q)) for q in u] for s in (-1, 1)])
    return cloth(P, .0016, 'page', 'page', inner=1, hem=(1, 1, 1, 1))


def weapons():
    return {'weapon_book': book_spine(), 'book_half': book_half(), 'book_page': book_page()}


# ------------------------------------------------------------------------------------------------ all parts

def hood_rule(p, P):
    """round the head with the head, out over the shoulders with the chest; the back part hangs (hood bone)"""
    h = float(smooth(2.16, 2.40, p[1]))
    b = float(smooth(.02, -.18, p[2])) * .45 * (1 - h)
    s = 'L' if p[0] < 0 else 'R'
    a = float(smooth(.24, .40, abs(p[0])) * smooth(2.12, 1.98, p[1])) * .16 * (1 - h)
    return {'head': h, 'hood': b, 'cape' + s: a, 'waist': 1 - h - b - a}


def braid_rule(p, P):
    """the top with the head, over the breast with the chest; its two halves swing on their own bones; the end lies on the skirt"""
    h = float(smooth(2.08, 2.24, p[1]))
    u = float(smooth(2.02, 1.86, p[1]))
    lo = float(smooth(1.64, 1.46, p[1]))
    return {'head': h, 'waist': (1 - h) * (1 - u), 'hairB': (1 - h) * u * (1 - lo), 'ahoge': (1 - h) * u * lo}


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    sh, el = P['shoulder' + s], P['elbow' + s]
    e = float(smooth(el[1] + .13, el[1] - .09, p[1])) * .96
    k = float(smooth(sh[1] - .12, sh[1] + .05, p[1]) * smooth(abs(sh[0]) + .02, abs(sh[0]) - .09, abs(p[0]))) * .75
    f = float(smooth(-.08, -.19, p[2])) * float(smooth(1.70, 1.48, p[1])) * .45     # the back of the wide mouth hangs from the forearm
    return {'shoulder' + s: (1 - e) * (1 - k), 'elbow' + s: e * (1 - k) * (1 - f), 'waist': k * 1.0, 'cape' + s: e * (1 - k) * f}


def cape_rule(p, P):
    return AR.cape_rule(p, P)


def coat_rule(p, P):
    """the wide skirts: below the knee more and more of the hips, so that they glide after her and do not kick"""
    w = skirt_rule(p, P)
    k = .16 + .34 * float(smooth(1.15, .45, p[1]))
    out = {b: v * (1 - k) for b, v in w.items()}
    out['root'] = out.get('root', 0) + k * (1 - w.get('spine', 0))
    n = sum(out.values())
    return {b: v / n for b, v in out.items()}


def middle_rule(p, P):
    w = coat_rule(p, P)
    k = float(smooth(.20, .07, abs(p[0]))) * float(smooth(.0, .10, p[2]))
    for n in ('clothF', 'clothB'):
        a, b = w.get(n + 'L', 0), w.get(n + 'R', 0)
        if a or b:
            m = (a + b) / 2
            w[n + 'L'], w[n + 'R'] = a + (m - a) * k, b + (m - b) * k
    return w


def cloak_rule(p, P):
    y = p[1]
    s = 'L' if p[0] < 0 else 'R'
    if y > 1.62:
        k = float(smooth(1.62, 1.90, y))
        a = float(smooth(.20, .34, abs(p[0]))) * .18 * k
        return {'waist': k * (1 - a), 'cape' + s: a * k, 'spine': (1 - k) * .5, 'root': (1 - k) * .5}
    w = coat_rule(p, P)
    k = float(smooth(1.62, 1.35, y))
    out = {b: v * k for b, v in w.items()}
    out['spine'] = out.get('spine', 0) + .5 * (1 - k)
    out['root'] = out.get('root', 0) + .5 * (1 - k)
    return out


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.905)
    hh = HH.parts()
    for k in ('skull', 'face', 'ear', 'scalp'):
        out[k] = hh[k]

    def locks(p, P):
        f = float(smooth(.10, .17, p[2]) * smooth(2.50, 2.36, p[1])) * .45
        lo = float(smooth(2.24, 2.08, p[1])) * .7
        return {'head': (1 - f) * (1 - lo), 'hairF': f * (1 - lo), 'waist': lo}
    put('hair', hair(), locks, .95)
    put('braid', braid(), braid_rule, 1.0)
    put('hood', hood(), hood_rule, .80)
    put('roll', roll(), lambda p, P: {'waist': .9, 'capeR': .1}, .8)
    sh = AR.shirt()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', WK.without(WK.without(GA.collar(), 'leather_dk'), 'brass'), GA.collar_rule, .9)
    put('shirt', sh, tor, .8)
    put('chest', chest(merged(sh)), tor, 1.15)
    put('cape', cape(), cape_rule, .85)
    put('sleeveL', sleeve(-1), sleeve_rule, .8)
    put('sleeveR', sleeve(1), sleeve_rule, .85)
    put('undersleeve', MG.shirt_sleeve(), W.arm(), .6, True)
    put('cuff', cuff(), W.arm(), .9, True)
    put('gloveR', AR.glove(), GA.hand_rule, 1.1)
    put('gloveL', open_hand(), GA.hand_rule, 1.1)
    pl = pleats()
    put('pleats', pl, middle_rule, .55)
    put('fronts', fronts(), middle_rule, .95)
    put('corners', corners(), coat_rule, .95)
    put('falls', falls(), coat_rule, .75)
    put('cloak', cloak(), cloak_rule, .75)
    base = merged(sh, pl)
    put('belts', belts(base), spined(W.torso(.0)), 1.1)
    put('hanging', hanging(base), lambda p, P: skirt_rule(p, P) if p[1] < 1.42 else {'spine': .3, 'root': .7}, 1.05)
    put('trousers', trousers(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """calm grey-violet eyes a little heavy at the lids, pale brows, a small level mouth"""
    MA.AO['hair'] = .6                                                       # white hair: full occlusion blackens the tips
    FP.IRIS = (0x685763, 0xa38f92, 0xd2bdb6, 0x30262c, 0x1b1619)
    FP.BROW, FP.BROW_TH = 0x86707a, .80
    FP.MOUTH, FP.LIP, FP.BLUSH = .70, 1.7, 2.8
    FP.EYE.update(w=29.6, h=16.4, x=27.6)
    FP.EXP['neutral'].update(up=.64, lo=.80, slant=-.8, brow=(5.4, -2.2, 1.5), mouth=dict(w=11.0, curve=-.2, open=0))
    # the art: soft full cheeks down to the mouth, a small chin; nose and mouth a little higher than the swordsman's
    HH.WIDTH = [(178, 1.0), (192, .95), (204, .90), (216, .885), (232, .875), (244, .865), (252, .835), (258, .795), (264, .735), (270, .675), (276, .63), (281, .62)]
    HH.RISE = [(222, 0.0), (234, 5.0), (244, 5.2), (257, 3.6), (266, 2.6), (272, 2.4), (277, 2.4), (281, 2.4)]
    HH.NOSE = .40
    FP.NOSE, HH.NOSE = 0.55, 0.4
    FP.style(skin=0xf4bca6, IRIS_R=1.38, IRIS_H=1.16, IRIS_TOP=.74, LASH=1.3, IRIS_UP=1.8)
