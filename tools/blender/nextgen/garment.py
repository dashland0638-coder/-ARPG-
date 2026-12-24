"""CHARACTER-REBUILD-010: the swordsman's costume, layer by layer, read off the approved design sheets.

Measurements: the full-body front art (374 px per metre, sole at row 1000) and sheet 1's side / back views (635 px per
metre). x is image right seen from the front: the sword hangs at +x, the pouches at -x. The body is in the rig's rest
pose (arms straight down), so the sleeves hang beside the torso here and open out when the game poses the arms.

parts(): name -> dict(geo, rule, boost, mirror). mirror: modelled for +x, the -x copy shares its texture space.
"""
import math

import numpy as np

from geo import (FAR, Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, ring_loop,
                 rivet, rounded_rect, smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians


def crease(x):
    """a cloth fold: round ridges, tight valleys (0..1, period pi)"""
    return np.abs(np.sin(x)) ** .75


def se_ring(az, rx, zf, zb, cx=0.0, cz=0.025, p=2.3):
    """superellipse ring point at azimuth-like parameter az (deg, 0 front, 90 = +x)"""
    a = R(np.asarray(az, float))
    s, c = np.sin(a), np.cos(a)
    e = 2.0 / p
    x = cx + rx * np.sign(s) * np.abs(s) ** e
    z = cz + np.where(c >= 0, zf - cz, cz - zb) * np.sign(c) * np.abs(c) ** e
    return x, z


# y: half width, front z, back z
TORSO = [(2.16, .070, .105, -.030), (2.10, .105, .115, -.060), (2.05, .185, .128, -.092), (2.00, .230, .148, -.112),
         (1.90, .222, .172, -.128), (1.80, .205, .178, -.126), (1.68, .182, .172, -.118), (1.58, .188, .176, -.124),
         (1.45, .206, .186, -.142), (1.35, .216, .192, -.155), (1.24, .224, .198, -.165)]
# the skirt's base cone below the belts
SKIRT = [(1.66, .190, .180, -.126), (1.55, .194, .190, -.135), (1.40, .206, .206, -.168), (1.20, .226, .222, -.212),
         (1.00, .285, .238, -.250), (.80, .345, .252, -.285), (.60, .375, .262, -.315)]


def body_grid(table, az, y, off=0.0, p=2.3):
    """grid over (rows of y) x (columns of az); y may be 2-D"""
    az = np.asarray(az, float)
    y = np.asarray(y, float)
    if y.ndim == 1:
        y = np.repeat(y[:, None], az.shape[-1], 1)
    if az.ndim == 1:
        az = np.repeat(az[None], y.shape[0], 0)
    t = interp(table, y.ravel()).reshape(y.shape + (3,))
    x, z = se_ring(az, t[..., 0], t[..., 1], t[..., 2], p=p)
    P = np.stack([x, y, z], -1)
    if np.any(off):
        N = grid_normals(P)
        N[..., 1] *= 0.3
        P = P + norm(N) * np.broadcast_to(np.asarray(off, float), y.shape)[..., None]
    return P


def push(P, d, wrap=False):
    return P + grid_normals(P, wrap) * np.broadcast_to(d, P.shape[:2])[..., None]


# ------------------------------------------------------------------------------------------------ torso

def tunic():
    """charcoal shirt: from the collar to a straight hem that shows between the skirt panels"""
    ys = np.array([2.13, 2.09, 2.05, 2.0, 1.94, 1.87, 1.80, 1.73, 1.66, 1.58, 1.50, 1.42, 1.34, 1.285, 1.25])
    az = np.arange(180, 540, 10.0)                                         # seam behind
    P = body_grid(TORSO, az, ys)
    a, y = R(az)[None], ys[:, None]
    # soft pulls into the waist belt and across the chest
    f = 0.006 * np.sin(5 * a + 9 * y) * smooth(1.95, 1.72, y) * smooth(1.45, 1.66, y)
    f += 0.007 * np.sin(9 * a + 2.0) * smooth(1.52, 1.27, y)
    f += 0.004 * np.sin(3 * a - 14 * y) * smooth(1.70, 1.9, y) * smooth(2.08, 1.95, y)
    return cloth(push(P, f, True), 0.008, 'dark', wrap=True, inner=1, hem=(0, 0, 0, 1))


def jacket_half():
    """+x half of the open cropped over-jacket: a straight front edge, a boxy body, cut back behind (the shirt shows
    under the hood in the back view)"""
    n, m = 15, 14
    u = np.linspace(0, 1, n)
    v = np.linspace(0, 1, m)
    a0 = 33 - 3 * v                                     # front edge, nearly vertical
    a1 = 128 + 26 * (1 - v)                             # back edge runs outward to the hem
    az = a0[:, None] * (1 - u) + a1[:, None] * u
    top = 2.075 - 0.01 * np.sin(np.pi * u)
    hem = 1.60 - 0.035 * np.sin(np.pi * u * 0.9)
    y = top[None] * (1 - v[:, None]) + hem[None] * v[:, None]
    P = body_grid(TORSO, az, y, 0.022 + 0.020 * smooth(0.1, 1.0, v)[:, None] + 0.012 * smooth(0.6, 1, v)[:, None])
    d = 0.007 * np.sin(np.radians(az) * 7 + 4 * v[:, None]) * smooth(0.35, 1, v)[:, None]
    d += 0.012 * smooth(0.14, 0.0, u)[None] * smooth(0.2, 0.9, v)[:, None]        # the front edge stands off the shirt
    return cloth(push(P, d), 0.011, 'coat', 'tan', inner=3, hem=(1, 1, 0, 1))


def sleeve():
    """+x wide dropped sleeve: a soft shoulder, falling in long folds to a bell that ends at the elbow (design sheets: the bunched undersleeve shows below it)"""
    rows = [  # y, cx, half width x, half depth z, cz
        (2.075, .182, .040, .062, .010), (2.062, .218, .074, .094, .008), (2.030, .250, .098, .114, .006),
        (1.970, .278, .110, .124, .004), (1.880, .296, .116, .130, .004), (1.780, .310, .124, .141, .005),
        (1.690, .322, .136, .157, .008), (1.590, .334, .149, .173, .012), (1.555, .336, .152, .177, .013)]
    ys = np.array([r[0] for r in rows])
    yy = np.r_[ys[0], ys[1], ys[2], 2.0, 1.97, 1.92, 1.87, 1.82, 1.78, 1.74, 1.70, 1.665, 1.635, 1.605, 1.58, 1.555]
    t = interp(rows, yy)
    az = np.arange(0, 360, 12.0)
    a = R(az)
    P = np.zeros((len(yy), len(az), 3))
    v = np.linspace(0, 1, len(yy))
    for i, (cx, rx, rz, cz) in enumerate(t):
        x, z = se_ring(az, rx, cz + rz, cz - rz, cx, cz, 2.15)
        y = np.full(len(az), yy[i])
        k = float(smooth(1.88, 1.555, yy[i]))
        y = y + k * (0.028 * np.cos(a) - 0.012 * np.sin(a) + 0.010 * np.sin(3 * a + 0.6))       # hem: higher in front
        P[i] = np.stack([x, y, z], -1)
    A, V = a[None], v[:, None]
    low = smooth(0.25, 1.0, V)
    d = 0.026 * low * (crease(2.5 * A + 1.4 * V + 0.4) - .6) + 0.012 * low * (crease(3.5 * A - 2.4 * V) - .6)
    # gathers under the shoulder plate and a sag at the elbow
    d = d + 0.016 * smooth(.3, .5, V) * smooth(.92, .65, V) * (crease(1.5 * A - 10 * V + .8) - .5)
    P = push(P, d, True)
    # flatten the side that lies on the torso
    lim = 0.178 + 0.012 * smooth(1.85, 1.555, yy)[:, None]
    x = P[..., 0]
    P[..., 0] = np.where(yy[:, None] < 2.03, np.where(x < lim, lim - (lim - x) * 0.25, x), x)
    g = cloth(P, 0.011, 'coat', 'tan', wrap=True, inner=5, hem=(0, 0, 0, 1))
    g.P = P
    return g


def shoulder_layers(sl):
    """+x: a charcoal storm flap over the shoulder, a tan tab plate under its edge, straps and buckles"""
    w = SleeveWrap(sl.P)
    g = Geo()

    def plate(az0, az1, y0, y1, off, mat, th=0.009, n=9, m=6, taper=0.0, curl=0.0, lining=None):
        u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
        ta = taper * v[:, None]
        az = (az0 + ta) * (1 - u) + (az1 - ta) * u
        y = np.asarray(y0)(u)[None] * (1 - v[:, None]) + np.asarray(y1)(u)[None] * v[:, None] if callable(y0) else \
            np.broadcast_to((y0 * (1 - v) + y1 * v)[:, None], az.shape)
        P = w.grid(az, y, off + curl * v[:, None] ** 2)
        return cloth(P, th, mat, lining, inner=2)
    g.merge(plate(28, 152, 2.066, 1.905, 0.012, 'dark', n=13, m=8, curl=0.014))
    g.merge(plate(48, 92, 1.945, 1.800, 0.011, 'tan', n=6, m=6, taper=3, curl=0.010))
    g.merge(plate(98, 138, 1.945, 1.822, 0.011, 'tan', n=6, m=6, taper=3, curl=0.010))
    g.merge(plate(44, 74, 1.93, 1.62, .007, 'dark', th=.006, n=4, m=9))      # the sewn-on stripe
    # the strap that holds the flap down, over the shoulder's front, with a buckle
    for a0, y_end in ((62, 1.872), (120, 1.880)):
        ys = np.linspace(2.058, y_end, 9)
        P = w.grid(np.full((9, 1), a0 * 1.0), ys[:, None], 0.024 + 0.012 * np.linspace(0, 1, 9)[:, None] ** 2)[:, 0]
        N = np.array([w.normal(a0, y) for y in ys])
        g.merge(sweep(P, N, strap_profile(0.034, 0.007), 'leather', edge=True))
        fr = on_path(P, N, 0.62, 0.004)
        g.merge(buckle(fr, 0.034, 0.046, 0.0045))
        g.merge(rivet(on_path(P, N, 0.93, 0.007), 0.0055))
    for a0, y in ((55, 1.818), (85, 1.818), (104, 1.838), (133, 1.838)):
        P = w.grid(np.array([[a0 * 1.0]]), np.array([[y]]), 0.030)[0, 0]
        g.merge(rivet(Frame(P - w.normal(a0, y) * 0.0085, w.normal(a0, y)), 0.006))
    return g


class SleeveWrap:
    """points on (and above) the sleeve surface by azimuth about its own axis"""

    def __init__(self, P):
        self.y = P[:, :, 1].mean(1)
        self.c = P.mean(1)
        self.az = np.degrees(np.unwrap(np.arctan2(P[:, :, 0] - self.c[:, None, 0], P[:, :, 2] - self.c[:, None, 2]), axis=1))
        self.r = np.hypot(P[:, :, 0] - self.c[:, None, 0], P[:, :, 2] - self.c[:, None, 2])

    def point(self, az, y, off=0.0):
        o = np.argsort(self.y)
        c = np.array([np.interp(y, self.y[o], self.c[o, k]) for k in (0, 2)])
        rs = []
        for i in o:
            a = self.az[i]
            rs.append(np.interp((az - a[0]) % 360 + a[0], np.r_[a, a[0] + 360], np.r_[self.r[i], self.r[i][0]]))
        r = np.interp(y, self.y[o], rs)
        # over the shoulder top the surface turns up: lift with it
        n = self._slope(az, y) if off else None
        p = np.array([c[0] + r * math.sin(R(az)), y, c[1] + r * math.cos(R(az))])
        return p + n * off if off else p

    def _slope(self, az, y):
        a, b = self.point(az, y + 0.02), self.point(az, y - 0.02)
        t = norm(a - b)
        d = np.array([math.sin(R(az)), 0, math.cos(R(az))])
        return norm(d - t * d.dot(t))

    def normal(self, az, y):
        return self._slope(az, min(y, 2.045))

    def grid(self, az, y, off):
        off = np.broadcast_to(off, az.shape)
        P = np.array([[self.point(az[i, j], y[i, j]) for j in range(az.shape[1])] for i in range(az.shape[0])])
        N = np.array([[self.normal(az[i, j], y[i, j]) for j in range(az.shape[1])] for i in range(az.shape[0])])
        return P + N * off[..., None]


def forearm():
    """+x: the dark undersleeve bunched above the wrist, and a leather wrist strap"""
    c = np.array([.2711, 0, 0.0])
    ys = np.array([1.76, 1.72, 1.69, 1.66, 1.62, 1.58, 1.55, 1.52, 1.495, 1.475, 1.455, 1.44, 1.425, 1.40])
    r = interp([(1.76, .072), (1.66, .070), (1.58, .068), (1.52, .069), (1.475, .066), (1.44, .053), (1.40, .047)], ys)[:, 0]
    r = r + np.array([0, .003, -.003, .003, -.002, .002, -.003, .004, -.003, .004, -.002, .002, 0, 0])
    az = np.arange(0, 360, 24.0)
    P = np.zeros((len(ys), len(az), 3))
    for i, y in enumerate(ys):
        k = r[i] * (1 + 0.05 * np.sin(2 * R(az) + 5 * i))
        P[i] = np.stack([c[0] + k * np.sin(R(az)) * 0.95, y + 0.006 * np.sin(R(az) * 2 + i), c[2] + k * np.cos(R(az))], -1)
    g = cloth(P, 0.006, 'dark', wrap=True, inner=None, hem=(0, 0, 0, 0))
    # wrist strap
    a = np.linspace(0, 360, 19)
    Q = np.stack([c[0] + .0545 * np.sin(R(a)), np.full(19, 1.418), c[2] + .057 * np.cos(R(a))], -1)
    N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
    g.merge(sweep(Q, N, strap_profile(0.038, 0.009), 'leather', cap=False, edge=True))
    for t in (0.18, 0.32):
        g.merge(rivet(on_path(Q, N, t, 0.009), 0.0058))
    return g


def glove(curl=(12, 34, 62, 88), spread=0.0, thumb=None):
    """+x: a fingerless glove with curled bare fingers, the palm toward the body, thumb to the front. curl: the fingers' bend per joint (degrees), spread: how far
    they fan out, thumb: its path as offsets from the palm's middle"""
    g = Geo()
    cx, y0 = .2711, 1.415
    # palm: a flattened loft from the wrist to the knuckles; (y, x centre, half thickness x, half breadth z, z centre)
    rows = [(1.425, .000, .040, .042, .000), (1.400, .001, .036, .043, .002), (1.370, .005, .034, .050, .004),
            (1.335, .010, .034, .056, .004), (1.305, .012, .032, .056, .002), (1.288, .010, .029, .053, .000)]
    az = np.arange(0, 360, 30.0)
    P = []
    for y, ox, hx, hz, oz in rows:
        x, z = se_ring(az, hx, oz + hz, oz - hz, cx + ox, oz, 2.6)
        P.append(np.stack([x, np.full(len(az), y), z], -1))
    g.merge(cloth(np.array(P), .004, 'leather_dk', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    # fingers: curl about the front-back axis toward the body
    for k, (z, ln, r) in enumerate(((.040, .088, .0148), (.014, .098, .0152), (-.012, .092, .0148), (-.036, .074, .0132))):
        a = np.radians(curl)
        seg = np.array([.30, .30, .22, .18]) * ln * 1.15
        p = [np.array([cx + .012, 1.300 + (.004 if 0 < k < 3 else -.002), z])]
        for ang, s in zip(a, seg):
            p.append(p[-1] + np.array([-math.sin(ang), -math.cos(ang), spread * (z - .002) / .04]) * s)
        path = catmull(p, 9)
        up = np.array([1.0, 0, 0])
        path_g, path_s = path[:5], path[4:]
        prof = tube_profile(1.0, 8)
        g.merge(sweep(path_g, up, np.array(prof) * (r + .0022), 'leather_dk'))
        g.merge(sweep(path_s, up, np.array(prof) * r, 'skin',
                      scale=lambda t: (lambda q: (q, q))(1.0 if t < .7 else math.sqrt(max(.12, 1 - ((t - .7) / .3) ** 2 * .88)))))
    th = catmull([(cx + x, y, z) for x, y, z in thumb or ((-.006, 1.385, .036), (-.012, 1.352, .064), (-.020, 1.318, .076), (-.030, 1.288, .074))], 8)
    g.merge(sweep(th[:5], (1, 0, 0), np.array(tube_profile(1.0, 8)) * .0195, 'leather_dk', scale=lambda t: (1.12 - .15 * t,) * 2))
    g.merge(sweep(th[4:], (1, 0, 0), np.array(tube_profile(1.0, 8)) * .0158, 'skin',
                  scale=lambda t: (1.0 if t < .6 else math.sqrt(max(.12, 1 - ((t - .6) / .4) ** 2 * .88)),) * 2))
    # back-of-hand plate and seam
    f = Frame((cx + .0445, 1.352, .004), (1, 0.05, 0))
    g.merge(pad(rounded_rect(.062, .058, .014, 3), .006, .003, 'leather', f))
    for dz in (-.022, .022):
        g.merge(rivet(f.shift(dz, .018, .006), .0045, .003))
    return g


# ------------------------------------------------------------------------------------------------ neck

def collar():
    """the charcoal stand collar: wrapped once round the neck, crossing at the throat, standing open at the sides"""
    n, m = 34, 8
    az = np.linspace(-26, 372, n)
    v = np.linspace(0, 1, m)
    P = np.zeros((m, n, 3))
    for j, a in enumerate(az):
        s, c = math.sin(R(a)), math.cos(R(a))
        layer = 0.012 * smooth(300, 372, a) if a > 180 else 0.0
        fr = (1 + c) / 2
        top = 2.236 - 0.072 * fr ** 5 + 0.020 * (1 - fr)
        bot = 2.045 - 0.02 * fr
        # the end edges cut diagonally
        if a < 0:
            top -= 0.05 * smooth(-4, -26, a)
        if a > 340:
            top -= 0.03 * smooth(345, 372, a)
        for i, t in enumerate(v):
            y = top * (1 - t) + bot * t
            rx = float(np.interp(t, [0, .12, .45, 1], [.150, .147, .132, .150])) + layer
            rz = float(np.interp(t, [0, .12, .45, 1], [.128, .125, .112, .118])) + layer
            P[i, j] = (rx * s, y, .040 + rz * c * (1.0 if c > 0 else .98))
    d = 0.006 * np.sin(5 * R(az)[None] + 9 * v[:, None]) * np.sin(np.pi * v[:, None])
    g = cloth(push(P, d), 0.010, 'dark', inner=4, hem=(1, 1, 1, 0))
    # the throat tab: a short strap through a small buckle
    Q = catmull([(.018, 2.158, .152), (.012, 2.118, .158), (.004, 2.070, .164), (-.004, 2.020, .170)], 9)
    N = norm(np.tile([.05, .10, 1.0], (9, 1)))
    g.merge(sweep(Q, N, strap_profile(.032, .006), 'leather_dk', edge=True))
    g.merge(buckle(on_path(Q, N, .22, .004), .034, .044, .0040))
    return g


def hood(a0=-13, a1=375):
    """the lowered hood lying round the shoulders: one thick rolled cloth, crossing in a V on the chest, hanging in a
    soft pouch behind"""
    n, k = 43, 14
    az = np.linspace(a0, a1, n)
    rows = []
    for a in az:
        s, c = math.sin(R(a)), math.cos(R(a))
        bk = max(-c, 0.0)
        q = (s if a < 180 else -s) if c > 0 else 1.0          # 1 at the shoulders, 0 at the centre front, < 0 past it
        fb = smooth(-.35, .35, -c)
        lay = .012 * float(smooth(348, 368, a))
        # the band falls in a straight V from the shoulders to the crossing
        rim_y = 2.030 + .172 * q + .012 * bk
        wide_y = 2.004 + .100 * q - .004 * bk
        low_y = 1.955 + .092 * q - .070 * bk ** 1.4 - .040 * bk ** 8

        def e(ax, bf, bb):                                    # station half axes: side, front, back
            b = bf * (1 - fb) + bb * fb
            return np.array([s * (ax + lay), 0, .040 + c * (b + lay)])
        pts = [e(.150, .102, .120) + [0, rim_y - .080, 0],
               e(.168, .108, .138) + [0, rim_y - .030, 0],
               e(.200, .118, .176) + [0, rim_y - .002, 0],
               e(.224, .130, .206) + [0, rim_y - .002, 0],
               e(.254, .150, .252) + [0, rim_y * .55 + wide_y * .45, 0],
               e(.270, .162, .276) + [0, wide_y, 0],
               e(.264, .163, .262) + [0, (wide_y + low_y) / 2, 0],
               e(.240, .154, .196) + [0, low_y, 0]]
        rows.append(catmull(pts, k))
    P = np.array(rows).transpose(1, 0, 2)
    A, V = R(az)[None], np.linspace(0, 1, k)[:, None]
    back = smooth(.1, -.8, np.cos(A))
    mid = smooth(.22, .45, V) * smooth(1.0, .80, V)
    # sagging folds: concentric behind, long pulls toward the crossing in front
    d = mid * (.048 * back * crease(2.5 * V * np.pi - 1.9 * np.cos(A) ** 2 + .35 * np.sin(2 * A) + .5) - .030 * back
               + .008 * (1 - back) * np.sin(9 * V + 2.5 * A) + .006 * np.sin(5 * A + 6 * V))
    P = push(P, d)
    g = cloth(P, 0.012, 'coat', 'coat', inner=3, hem=(1, 1, 0, 1))
    g.P = P
    # eyelets with cord rings on the front fold, the back tab with its buckle
    w = Wrap(g, 0, .04)
    for a, y in ((-36, 2.075), (36, 2.075)):
        f = w.frame(a % 360, y, .006)
        g.merge(ring_loop(rounded_rect(.030, .030, .0149, 3), .0042, 'brass', f, .003))
    s, Q, N = strap(w, [(180, 2.165), (180, 2.10), (180, 2.035), (180, 1.965)], .044, .008, 'leather', 9, .001)
    g.merge(s)
    g.merge(buckle(on_path(Q, N, .2, .006), .040, .056, .0048))
    g.merge(rivet(on_path(Q, N, .85, .008)))
    return g


def neck():
    ys = np.array([2.33, 2.28, 2.24, 2.20, 2.15, 2.10, 2.05])
    r = interp([(2.33, .066), (2.24, .060), (2.15, .062), (2.05, .085)], ys)[:, 0]
    cz = interp([(2.33, .062), (2.20, .050), (2.05, .035)], ys)[:, 0]
    az = np.arange(0, 360, 22.5)
    P = np.array([np.stack([q * np.sin(R(az)), np.full(len(az), y), z + q * 1.04 * np.cos(R(az))], -1) for y, q, z in zip(ys, r, cz)])
    return cloth(P, .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))


# ------------------------------------------------------------------------------------------------ chest gear

def chest(under):
    """leather harness crossing the chest and back, the shoulder buckles, the tan lapel"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    un = lambda pts: _unwrap(pts)
    # main strap: right hip -> across the chest -> left shoulder -> down the back
    s, P, N = strap(w, un([fx(-.176, 1.700), fx(-.115, 1.795), fx(-.023, 1.905), fx(.072, 1.995), fx(.135, 2.045)]), .052, .009, 'leather', 26, .004)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .50, .006), .062, .076, .0060))
    g.merge(buckle(on_path(P, N, .16, .006), .050, .066, .0052))
    for t in (.30, .37, .66, .73, .80):
        g.merge(rivet(on_path(P, N, t, .009), .0055))
    s, P, N = strap(w, un([fx(-.120, 2.040), fx(-.060, 1.960), fx(.030, 1.885), fx(.100, 1.838), fx(.168, 1.770)]), .044, .008, 'leather_dk', 22, .001)
    g.merge(s)
    # back strap: right shoulder (image left from behind) across to the left hip
    s, P, N = strap(w, [(150, 2.02), (165, 1.95), (185, 1.86), (208, 1.77), (232, 1.68)], .050, .009, 'leather', 22, .006)
    g.merge(s)
    for t in (.2, .82):
        g.merge(buckle(on_path(P, N, t, .006), .050, .064, .0052))
    for t in (.38, .5, .62):
        g.merge(rivet(on_path(P, N, t, .009), .0055))
    # shoulder tags hanging from the hood's eyelets
    s, P, N = strap(w, un([fx(-.115, 2.075), fx(-.128, 2.000), fx(-.146, 1.895)]), .044, .009, 'leather', 10, .020)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .42, .007), .044, .060, .0055))
    g.merge(rivet(on_path(P, N, .88, .009)))
    s, P, N = strap(w, un([fx(.098, 2.060), fx(.150, 2.020), fx(.205, 1.985)]), .058, .009, 'leather', 10, .024)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .5, .007), .062, .074, .0062))
    return g


def _unwrap(pts):
    out = []
    for a, y in pts:
        if out:
            while a - out[-1][0] > 180:
                a -= 360
            while a - out[-1][0] < -180:
                a += 360
        out.append((a, y))
    return out


def lapel(under):
    """the tan leather facing turned back over the +x front edge"""
    w = Wrap(under)
    n, m = 7, 9
    inner = catmull([(.088, 2.020), (.080, 1.930), (.080, 1.850), (.086, 1.752)], m)
    outer = catmull([(.140, 2.020), (.160, 1.960), (.212, 1.875), (.166, 1.800), (.126, 1.745)], m)
    A, Y, Q = np.zeros((m, n)), np.zeros((m, n)), np.zeros((m, n))
    for i in range(m):
        # azimuth runs evenly between the two edges (looked up point by point it would jump at the coat's edge)
        a0, a1 = w.az_of(*inner[i]), w.az_of(*outer[i])
        for j in range(n):
            t = j / (n - 1)
            y = inner[i][1] * (1 - t) + outer[i][1] * t
            A[i, j], Y[i, j] = a0 * (1 - t) + a1 * t, y
            Q[i, j] = max(w.radius(A[i, j] + da, y + dy) for da in (-5, -2.5, 0, 2.5, 5) for dy in (-.012, 0, .012))
    for _ in range(10):                                                    # stiff leather: bridges the coat's edge
        p_ = np.pad(Q, 1, 'edge')
        Q = np.maximum(Q, (p_[:-2, 1:-1] + p_[2:, 1:-1] + p_[1:-1, :-2] + p_[1:-1, 2:]) / 4)
    Q = np.maximum(Q, Q.max(1, keepdims=True) - .010)                      # no dip across its width
    for _ in range(4):
        p_ = np.pad(Q, 1, 'edge')
        Q = (Q * 2 + p_[:-2, 1:-1] + p_[2:, 1:-1] + p_[1:-1, :-2] + p_[1:-1, 2:]) / 6
    P = w.c + w.dirs(A) * (Q + .013 + .012 * np.linspace(0, 1, n)[None])[..., None]
    P[..., 1] = Y
    g = cloth(P, .008, 'tan', inner=2)
    f = Wrap(g)
    for x, y in ((.196, 1.875), (.146, 1.812), (.100, 1.925), (.118, 1.780)):
        a = f.az_of(x, y)
        g.merge(rivet(f.frame(a, y, .0005), .0062))
    return g


# ------------------------------------------------------------------------------------------------ belts, pouches

def belts(under):
    g = Geo()
    w = Wrap(under)
    ring = lambda y, dy=0.0, ph=0.0: [(a, y + dy * math.cos(R(a - ph))) for a in range(0, 361, 30)]
    # wide upper belt
    s, P, N = strap(w, ring(1.678), .062, .012, 'leather', 44, .012)
    g.merge(s)
    for a in (-26, -9, 12, 27, 160, 180, 200):
        g.merge(rivet(on_path(P, N, (a % 360) / 360, .012), .0062))
    f = on_path(P, N, 350 / 360, .012)
    g.merge(pad(rounded_rect(.040, .052, .008, 2), .006, .003, 'tan', f))
    g.merge(rivet(f.shift(0, 0, .005), .011, .005))
    for a in (322, 38):                                                   # keepers
        fr = on_path(P, N, a / 360)
        g.merge(sweep([fr.at(0, -.040, .004), fr.at(0, -.036, .016), fr.at(0, 0, .018), fr.at(0, .036, .016), fr.at(0, .040, .004)], fr.n,
                      strap_profile(.034, .006), 'leather_dk', edge=True))
    # main belt with the big buckle
    s, P, N = strap(w, ring(1.572, .006, 0), .060, .013, 'leather', 44, .034)
    g.merge(s)
    f = on_path(P, N, (w.az_of(-.066, 1.57)) / 360, .010)
    g.merge(buckle(f, .084, .082, .0072, lift=.008))
    for a in (4, 13, 24, 36, 308, 318, 150, 172, 196, 214):
        g.merge(rivet(on_path(P, N, a / 360, .013), .0055))
    # the sloping sword belt: from the right hip up to the left front, round the back
    q = _unwrap([(w.az_of(-.16, 1.40), 1.395), (w.az_of(-.06, 1.44), 1.442), (w.az_of(.055, 1.50), 1.500), (62, 1.505), (110, 1.475), (180, 1.440), (240, 1.405), (290, 1.385)])
    q[-1] = (q[0][0] + 352, 1.392)
    s, P, N = strap(w, q, .046, .010, 'leather', 48, .058)
    g.merge(s)
    f = on_path(P, N, .035, .008)
    g.merge(buckle(f, .048, .062, .0055))
    for t in (.075, .105, .135, .45, .52, .60):
        g.merge(rivet(on_path(P, N, t, .010), .0055))
    f = on_path(P, N, .168, .010)
    g.merge(pad([(-.052, .030), (-.052, -.030), (.020, -.034), (.048, -.010), (.048, .012), (.020, .034)], .008, .003, 'leather', f))
    g.merge(ring_loop(rounded_rect(.090, .064, .014, 2), .0045, 'brass', f, .008))
    g.merge(rivet(f.shift(.022, .004, .008), .009, .005))
    return g


def pouch(frame, w, h, d, lean=0.0):
    """a stitched leather pouch: soft body, folded flap with a curved lip, strap and stud. frame: centre of its back"""
    g = Geo()
    body = pad(rounded_rect(w, h, .016, 3), d, .014, 'leather', None, True, 3, bulge=.004)
    V = body.V()
    k = V[:, 2] / d
    V[:, 0] *= 1 + .05 * k * smooth(h / 2, -h / 2, V[:, 1])                # fuller at the bottom
    V[:, 2] += .006 * smooth(h / 2, -h / 2, V[:, 1]) * k
    g.merge(body.set_v(V))
    # side seam welt
    g.merge(ring_loop(rounded_rect(w * 1.01, h * 1.01, .017, 3), .0032, 'leather_dk', Frame((0, 0, 0), (0, 0, 1)), d * .80, n=5))
    # flap: up the back edge, over the top, down the front to a curved lip
    n, prof = 9, [(h / 2 - .012, -.001), (h / 2 + .006, .004), (h / 2 + .010, d * .5), (h / 2 + .006, d * .92), (h / 2 - .014, d + .010),
                  (h * .30, d + .013), (h * .16, d + .015), (0.0, d + .015)]
    u = np.linspace(-1, 1, n)
    P = np.zeros((len(prof), n, 3))
    for i, (y, z) in enumerate(prof):
        t = max(0.0, (i - 4) / (len(prof) - 5))
        lip = h * (.02 - .16 * (1 - np.abs(u) ** 2.2)) if i == len(prof) - 1 else (h * -.08 * (1 - np.abs(u) ** 2.2) * t if t else 0)
        P[i] = np.stack([u * (w / 2 + .005 - .004 * t), y + lip + 0 * u, z - .010 * np.abs(u) ** 6 * (t > 0)], -1)
    g.merge(cloth(P, .006, 'leather', flip=False, inner=1))
    st = [(0, h * .02, d + .014), (0, -h * .08, d + .018), (0, -h * .16, d + .017), (0, -h * .30, d + .012), (0, -h * .47, d + .008), (0, -h * .52, d - .012)]
    g.merge(sweep(catmull(st, 9), (0, 0, 1), strap_profile(w * .16, .005), 'leather_dk', edge=True))
    g.merge(rivet(Frame((0, -h * .045, d + .019), (0, 0, 1)), .0115, .007, 'brass', 10))
    return g.map(lambda V: frame.map(V))


def pouches(under):
    w = Wrap(under)
    out = Geo()
    f = w.frame(w.az_of(-.196, 1.50), 1.500, .016)
    out.merge(pouch(f, .108, .150, .052))
    f = w.frame(w.az_of(-.205, 1.24), 1.245, .030, roll=-.05)
    f.n = norm(f.n + np.array([0, .10, 0]))
    out.merge(pouch(Frame(f.o, f.n, f.u), .150, .232, .064))
    # back: one pouch and a flat wallet
    f = w.frame(168, 1.420, .016)
    out.merge(pouch(f, .150, .190, .058))
    f = w.frame(206, 1.485, .020)
    out.merge(pad([(-.075, .060), (-.075, -.028), (-.050, -.060), (.052, -.068), (.075, -.036), (.075, .060)], .016, .006, 'leather', f, True))
    for x, y in ((-.055, .040), (.055, .040), (0.0, -.040)):
        out.merge(rivet(f.shift(x, y, .0155), .0065))
    return out


# ------------------------------------------------------------------------------------------------ skirt panels

def skirt(az0, az1, top, bot, off, mat, lining=None, n=9, m=11, flare=0.0, fold=0.008, freq=5, ph=0.0, top_az=None, th=.010, inner=3):
    """A skirt panel hanging from the belts: az0..az1 at the hem (top_az at the belt), bot(u) its cut hem"""
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    ta = top_az or (az0, az1)
    e = v[:, None] ** .8
    az = (ta[0] * (1 - e) + az0 * e) * (1 - u) + (ta[1] * (1 - e) + az1 * e) * u
    b = np.interp(u, *np.array(bot, float).T) if isinstance(bot, list) else np.full(n, float(bot))
    y = top * (1 - v[:, None]) + b[None] * v[:, None]
    fl = flare(u)[None] if callable(flare) else flare
    d = (off - .012) * smooth(0, .22, v[:, None]) + .012 + fl * v[:, None] ** 1.7 + fold * v[:, None] * np.sin(freq * R(az) + ph)
    P = body_grid(SKIRT, az, y, d)
    return cloth(P, th, mat, lining, inner=inner, hem=(1, 1, 0, 1))


def skirts():
    g = Geo()
    # back: two long charcoal panels with a deep centre slit, each with a pleat
    pleat = dict(n=11, m=11, fold=.012, freq=11)
    g.merge(skirt(96, 176, 1.60, [(0, .80), (.5, .735), (1, .745)], .018, 'dark', ph=.4, top_az=(98, 183), **pleat))
    g.merge(skirt(184, 262, 1.60, [(0, .745), (.5, .735), (1, .78)], .026, 'dark', ph=2.0, top_az=(177, 262), **pleat))
    # short over-layer at the back
    g.merge(skirt(118, 240, 1.60, [(0, 1.235), (.5, 1.255), (1, 1.235)], .044, 'dark', n=13, m=7, fold=.010, freq=7, top_az=(120, 240)))
    # +x back: the long coat tail, brown, tan inside
    g.merge(skirt(98, 142, 1.57, [(0, .86), (.45, .745), (1, .665)], .052, 'coat', 'tan', n=8, m=12, flare=.030, fold=.010, ph=1.0, top_az=(92, 126), inner='full'))
    # +x side: charcoal tail
    g.merge(skirt(62, 100, 1.57, [(0, .90), (1, .955)], .042, 'dark', n=7, m=10, flare=.045, fold=.008, ph=2.6, top_az=(66, 104), inner='full'))
    # +x front: brown under-panel, then the charcoal lapel cut to a point
    g.merge(skirt(30, 66, 1.57, [(0, .915), (1, .88)], .028, 'coat', 'tan', n=7, m=9, flare=.012, ph=.5, top_az=(32, 66)))
    g.merge(skirt(29, 60, 1.57, [(0, .905), (.05, .912), (1, 1.085)], .046, 'dark', n=8, m=10, flare=.014, ph=.9, top_az=(24, 60)))
    # front under-layer: the shirt tail cut diagonally
    g.merge(skirt(4, 34, 1.42, [(0, .815), (1, .955)], .010, 'dark', n=7, m=9, ph=1.7, fold=.006, top_az=(5, 38)))
    # -x front: the brown apron
    g.merge(skirt(-58, -9.5, 1.57, [(0, .935), (.16, .985), (.2, 1.0), (1, 1.003)], .034, 'coat', 'tan', n=11, m=11, flare=.008, ph=.2, fold=.006, top_az=(-52, -12)))
    # -x side: the wide charcoal wing folded out, tan lining, and the long tan point below it
    wing = lambda u: .125 * np.sin(np.pi * np.clip(u * .85 + .12, 0, 1))
    g.merge(skirt(-118, -52, 1.57, [(0, .90), (.42, .955), (.75, .835), (1, .93)], .046, 'dark', 'tan', n=13, m=12, flare=wing, fold=.012, ph=.3, top_az=(-112, -56), inner='full'))
    g.merge(skirt(-112, -62, 1.50, [(0, .79), (.5, .690), (1, .80)], .020, 'tan', 'coat', n=9, m=10, flare=lambda u: .085 * np.sin(np.pi * np.clip(u, .05, .95)), fold=.010, ph=1.3, inner='full'))
    # narrow charcoal tabs under the apron
    g.merge(skirt(-47, -34, 1.30, .815, .006, 'dark', n=4, m=7, fold=0))
    return g


def hanging(under):
    """tan straps hanging in front, over the shirt and under the lapel"""
    g = Geo()
    w = Wrap(under)
    for x0, x1, y0, y1, wd, m in ((.098, .108, 1.545, 1.178, .056, 'tan'), (-.055, -.062, 1.545, 1.385, .050, 'tan')):
        ys = np.linspace(y0, y1, 10)
        xs = np.linspace(x0, x1, 10)
        s, P, N = strap(w, _unwrap([(w.az_of(x, y), y) for x, y in zip(xs, ys)]), wd, .008, m, 14, .008)
        g.merge(s)
        if y1 < 1.3:
            f = on_path(P, N, .93, .008)
            g.merge(rivet(f.shift(0, 0, 0), .006))
    return g


# ------------------------------------------------------------------------------------------------ sword at the hip

# the line of the hip sword: pommel end -> chape end (distances along it below, m). src/core/motion-next.js SHEATH has the same
# numbers: there the sword of the hand slides into this scabbard (tests/unit/motion-next.test.js compares them)
SHEATH_A, SHEATH_B = np.array([.100, 1.745, .278]), np.array([.560, .530, -.095])
SWORD_ORIGIN, SWORD_GUARD, SHEATH_THROAT = .225, .335, .350                 # the middle of the hands / guard / mouth


def _sheath_frame():
    ax = norm(SHEATH_B - SHEATH_A)
    q = np.array([.55, 0, .83])
    out = norm(q - ax * ax.dot(q))
    return ax, norm(np.cross(ax, out)), out, float(np.linalg.norm(SHEATH_B - SHEATH_A))


def _blade_sec(w, h):
    return [(w, 0), (w * .72, h * .8), (0, h), (-w * .72, h * .8), (-w, 0), (-w * .72, -h * .8), (0, -h), (w * .72, -h * .8)]


def scabbard():
    """the scabbard of the hip sword at +x, blade side down and back past the skirt; the sword itself is a separate part"""
    ax, side, out, L = _sheath_frame()
    at = lambda d: SHEATH_A + ax * d
    P = lambda d0, d1, n: np.array([at(d) for d in np.linspace(d0, d1, n)])
    g = Geo()
    sec = _blade_sec
    g.merge(sweep(P(SHEATH_THROAT + .004, L - .10, 8), out, sec(.040, .020), 'leather_dk', scale=lambda q: (1 - .12 * q, 1 - .1 * q)))
    g.merge(sweep(P(SHEATH_THROAT, SHEATH_THROAT + .085, 3), out, sec(.0445, .0245), 'brass'))
    g.merge(sweep(P(SHEATH_THROAT - .0015, SHEATH_THROAT + .004, 2), out, sec(.034, .0085), 'rubber'))      # the dark mouth
    g.merge(sweep(P(.545, .575, 2), out, sec(.0435, .0238), 'leather'))
    g.merge(sweep(P(.800, .826, 2), out, sec(.0415, .0230), 'leather'))
    g.merge(sweep(P(L - .150, L, 6), out, sec(.0385, .0212), 'brass',
                  scale=lambda q: (1.0 if q < .35 else max(.10, 1 - ((q - .35) / .65) ** 1.6), 1.0 if q < .35 else max(.2, 1 - (q - .35)))))
    # hanger strap with a buckle
    f = Frame(at(.590) + out * .022, out, -ax)
    g.merge(pad([(-.017, .02), (-.017, -.150), (-.010, -.165), (.010, -.165), (.017, -.150), (.017, .02)], .007, .0025, 'leather', f))
    g.merge(buckle(Frame(f.at(0, -.012, .005), out, side), .046, .048, .0048))
    return g


def sword():
    """the hip sword in its own axes: the middle of the hands at the origin, blade +y, width x, thickness z"""
    ax, _, _, L = _sheath_frame()
    y = lambda d: d - SWORD_ORIGIN
    out, Y = np.array([0, 0, 1.0]), np.array([0, 1.0, 0])
    P = lambda d0, d1, n: np.array([Y * y(d) for d in np.linspace(d0, d1, n)])
    g = Geo()
    n = 19
    g.merge(sweep(P(.052, .318, n), out, tube_profile(.0265, 8, .0232), 'grip', scale=lambda q: (1 + .07 * math.cos(q * (n - 1) * math.pi),) * 2))
    for d in (.108, .190, .272):                                            # brass rings round the grip
        g.merge(sweep(P(d - .006, d + .006, 2), out, tube_profile(.0298, 8, .0265), 'brass'))
    pr = [(.0, .012), (.009, .028), (.026, .036), (.044, .033), (.056, .024)]
    rr = [q for _, q in pr]
    g.merge(sweep(np.array([Y * y(d) for d, _ in pr]), out, tube_profile(1.0, 8), 'brass', scale=lambda q: (rr[int(round(q * 4))],) * 2))
    g.merge(sweep(P(.306, .330, 3), out, _blade_sec(.032, .027), 'brass'))
    c = Y * y(SWORD_GUARD)
    X = np.array([1.0, 0, 0])
    gp = catmull([c - X * .100 + Y * .024, c - X * .055 - Y * .002, c, c + X * .055 - Y * .002, c + X * .100 + Y * .024], 9)
    g.merge(sweep(gp, out, [(.018, 0), (.012, .019), (-.012, .019), (-.018, 0), (-.012, -.019), (.012, -.019)], 'brass',
                  scale=lambda q: (.75 + .5 * abs(2 * q - 1) ** 2, 1 - .25 * abs(2 * q - 1))))
    # the blade: two bevels and a shallow fuller, inside the scabbard's length
    end = L - .035
    ds = [SWORD_GUARD + .006, .50, .75, 1.00, 1.18, end - .055, end]
    w = [.0315, .0315, .0305, .0290, .0275, .0205, .0020]
    t = [.0090, .0088, .0082, .0075, .0066, .0050, .0010]
    blade = [(1, 0), (.55, .75), (.22, 1), (0, .62), (-.22, 1), (-.55, .75), (-1, 0), (-.55, -.75), (-.22, -1), (0, -.62), (.22, -1), (.55, -.75)]
    q = np.linspace(0, 1, len(ds))
    g.merge(sweep(np.array([Y * y(d) for d in ds]), out, blade, 'steel', flat=True,
                  scale=lambda u: (float(np.interp(u, q, w)), float(np.interp(u, q, t)))))
    return g


# ------------------------------------------------------------------------------------------------ legs

def pants_leg():
    """+x leg: cropped balloon trousers gathered into a ribbed cuff"""
    rows = [(1.46, .098, .118, .150, -.115), (1.34, .112, .128, .164, -.140), (1.22, .124, .140, .166, -.152), (1.06, .138, .146, .162, -.152),
            (.90, .158, .150, .162, -.154), (.76, .172, .156, .166, -.158), (.67, .176, .158, .170, -.160), (.62, .177, .150, .160, -.152),
            (.585, .177, .122, .130, -.122), (.565, .177, .097, .106, -.100)]
    ys = np.array([1.46, 1.38, 1.30, 1.22, 1.13, 1.04, .96, .88, .81, .755, .71, .672, .64, .612, .590, .575, .563])
    t = interp(rows, ys)
    az = np.arange(0, 360, 12.0)
    A = R(az)
    P = np.zeros((len(ys), len(az), 3))
    for i, (cx, rx, zf, zb) in enumerate(t):
        x, z = se_ring(az, rx, zf, zb, cx, .004, 2.25)
        P[i] = np.stack([x, np.full(len(az), ys[i]), z], -1)
    Y = ys[:, None]
    lo = smooth(.98, .68, Y)
    A = A[None]
    d = lo * smooth(.565, .61, Y) * (.020 * crease(2.5 * A + 13 * Y) - .010 + .014 * crease(3 * A - 21 * Y + 1) - .007 + .010 * np.sin(3 * A + 50 * Y))
    d += .006 * smooth(1.35, 1.1, Y) * smooth(.7, .95, Y) * np.sin(4 * A + 6 * Y)
    d += smooth(.60, .567, Y) * .006 * np.sin(14 * A)                       # gathers at the cuff
    P = push(P, d, True)
    P[..., 1] -= .022 * smooth(.80, .66, Y) * smooth(.575, .62, Y) * (.5 + .5 * np.sin(3 * A + 1.0))
    P[..., 0] = np.maximum(P[..., 0], -.004 + .012 * smooth(1.05, .85, Y))
    g = cloth(P, .008, 'pants', wrap=True, inner=None, hem=(0, 0, 0, 0))
    # ribbed cuff
    yc = np.array([.578, .564, .530, .488])
    rc = np.array([.090, .0955, .0925, .0920])
    az = np.arange(0, 360, 7.5)
    rib = np.where(np.arange(48) % 2, .0022, -.0022)
    Q = np.array([np.stack([.177 + (r + rib) * np.sin(R(az)) * .97, np.full(len(az), y), .002 + (r + rib) * 1.05 * np.cos(R(az))], -1) for y, r in zip(yc, rc)])
    g.merge(cloth(Q, .010, 'rib', wrap=True, inner=2, hem=(0, 0, 0, 1)))
    return g


def shin():
    ys = np.array([.56, .51, .46, .42, .38, .33])
    r = np.array([.070, .0685, .0660, .0625, .0590, .0560])
    az = np.arange(0, 360, 24.0)
    P = np.array([np.stack([.1755 + q * .96 * np.sin(R(az)), np.full(len(az), y), -.002 + q * np.cos(R(az)) - .010 * np.maximum(0, -np.cos(R(az))) * (y - .33) * 4], -1) for y, q in zip(ys, r)])
    return cloth(P, .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))


def boot():
    """+x boot: a laced work boot with a tongue, ankle strap, instep straps, toe cap and a lugged sole"""
    g = Geo()
    cx = .1755
    # upper: rings along a bent centre line, open shaft
    # (centre y, z, tilt deg, half width, front reach, back reach)
    rows = [(.300, .000, 0, .080, .078, .080), (.255, .000, 2, .076, .074, .078), (.210, .000, 8, .072, .076, .080), (.170, .008, 24, .071, .082, .090),
            (.140, .034, 46, .074, .078, .108), (.118, .080, 66, .080, .068, .085), (.104, .130, 80, .086, .062, .062), (.098, .180, 88, .092, .058, .055),
            (.094, .225, 90, .092, .054, .052), (.088, .262, 92, .084, .044, .046), (.080, .290, 94, .064, .030, .036), (.074, .303, 94, .034, .015, .020)]
    s = np.linspace(0, 1, len(rows))
    tab = [(a, *r) for a, r in zip(s, rows)]
    az = np.arange(0, 360, 20.0)
    q = np.linspace(0, 1, 19)
    T = interp(tab, q)

    def ring(row, k=1.0, off=0.0):
        y, z, tilt, hw, fr, bk = row
        c, sn = np.cos(R(az)), np.sin(R(az))
        f = np.where(c >= 0, fr + off, bk + off) * np.sign(c) * np.abs(c) ** .92
        x = (hw + off) * np.sign(sn) * np.abs(sn) ** .9
        t = R(tilt)
        return np.stack([cx + x * k, y + f * math.sin(t) * k, z + f * math.cos(t) * k], -1)
    P = np.array([ring(r) for r in T])
    P[..., 1] = np.maximum(P[..., 1], .040)
    up = cloth(P, .006, 'leather_dk', wrap=True, inner=None, hem=(0, 0, 0, 0))
    g.merge(up)
    # toe cap: a second skin over the front, its edge a step
    q2 = np.linspace(.66, 1, 9)
    T2 = interp(tab, q2)
    Pc = np.array([ring(r, 1.0, .007) for r in T2])
    Pc[..., 1] = np.maximum(Pc[..., 1], .042)
    g.merge(cloth(Pc, .007, 'boot_cap', wrap=True, inner=None, hem=(0, 0, 1, 0)))
    g.merge(_cap_end(Pc[-1], (cx, .072, .318), 'boot_cap'))
    # heel counter
    wu = Wrap(up, cx, 0.0)
    azh = np.linspace(100, 260, 13)
    H = [[wu.c * [1, 0, 1] + wu.dirs(a) * (wu.radius(a, y) + .005) + np.array([0, y, 0]) for a in azh]
         for y in (.178, .155, .130, .105, .080, .058)]
    H = np.array(H)
    H[0, :, 1] -= .030 * smooth(60, 80, np.abs(azh - 180))
    g.merge(cloth(H, .006, 'boot_cap', inner=None, hem=(1, 1, 1, 0)))
    # shaft leaves: open at the front, flaring at the top
    azs = np.linspace(26, 334, 21)
    L = []
    for y, r in ((.394, .0955), (.372, .0905), (.345, .0865), (.310, .0840), (.270, .0815), (.225, .0795)):
        yy = y + (.010 * np.cos(2 * R(azs)) if y > .39 else 0) - .012 * smooth(60, 26, np.minimum(azs, 360 - azs)) * (y > .36)
        rr = r + .004 * np.sin(R(azs) * 5) * (y > .3)
        L.append(np.stack([cx + rr * np.sin(R(azs)), np.broadcast_to(yy, azs.shape), rr * np.cos(R(azs))], -1))
    g.merge(cloth(np.array(L), .008, 'leather_dk', 'leather', inner=2, hem=(1, 1, 1, 1)))
    # tongue
    azt = np.linspace(-46, 46, 7)
    Tn = np.array([np.stack([cx + r * np.sin(R(azt)), y - .012 * (azt / 46) ** 2 * (y > .39), z + r * np.cos(R(azt))], -1)
                   for y, r, z in ((.408, .080, .002), (.370, .077, .0), (.320, .076, .0), (.270, .0745, .002), (.225, .076, .004), (.190, .078, .012))])
    g.merge(cloth(Tn, .008, 'dark', inner=2, hem=(1, 1, 1, 0)))
    w = Wrap(merged(g), cx, 0.0)
    # ankle strap + buckle
    s_, Q, N = strap(w, [(a, .294) for a in range(-6, 355, 30)], .054, .011, 'leather', 26, .003)
    g.merge(s_)
    f = w.frame(0, .294, .013)
    g.merge(buckle(f, .068, .064, .0058, lift=.006))
    for a in (48, 312, 90, 270):
        g.merge(rivet(w.frame(a, .294, .0135), .006))
    # laces and eyelets over the instep
    top = Wrap(g, cx, 0.0)
    ups = []
    for y, z, hw in ((.232, .06, .024), (.196, .06, .028), (.164, .09, .032)):
        for sx in (-1, 1):
            d = np.array([0, -.35, -.937])
            h = top.t.ray_cast(tuple(np.array([cx + sx * hw, y, z]) - d * .2), tuple(d), 1.0)
            n = np.array(h[1])
            n = n if n[2] > 0 else -n
            p = np.array(h[0])
            ups.append(p + n * .003)
            g.merge(ring_loop(rounded_rect(.014, .014, .0069, 2), .0028, 'brass', Frame(p, n, (0, 0, -1)), .001, n=5))
    for a, b in ((0, 3), (1, 2), (2, 5), (3, 4), (0, 1), (4, 5)):
        m = (ups[a] + ups[b]) / 2 + np.array([0, .007, .004])
        g.merge(sweep(catmull([ups[a], m, ups[b]], 5), (0, 1, .3), tube_profile(.0032, 5), 'cord'))
    # instep straps: leather side tabs with brass ends
    for sx in (-1, 1):
        pts, nn = [], []
        for ang in np.linspace(38, 86, 7):
            d = np.array([sx * math.sin(R(ang)), math.cos(R(ang)), 0])
            o = np.array([cx, .085, .098 - .02 * (ang - 38) / 48])
            h = top.t.ray_cast(tuple(o + d * .4), tuple(-d), .5)
            pts.append(np.array(h[0]) + d * .003)
            nn.append(d)
        g.merge(sweep(np.array(pts), np.array(nn), strap_profile(.040, .008), 'leather', edge=True))
        f = on_path(np.array(pts), np.array(nn), .12, .006)
        g.merge(buckle(f, .026, .046, .0042, prong=False, lift=.004))
        g.merge(rivet(on_path(np.array(pts), np.array(nn), .62, .008), .006))
    # sole: midsole and lugged outsole in two blocks
    foot = catmull([(0, -.116), (.052, -.100), (.074, -.052), (.070, .010), (.078, .090), (.094, .170), (.094, .235), (.070, .292), (.0, .322)], 15)
    out = np.vstack([foot, (foot[1:-1] * [-1, 1])[::-1]])                # counter-clockwise seen from below
    fr = Frame((cx, .000, 0), (0, 1, 0), (0, 0, -1))
    ol = np.c_[-out[:, 0], -out[:, 1]]
    ol = ol if _area(ol) > 0 else ol[::-1]
    g.merge(pad(ol, .066, .008, 'rubber', fr.shift(0, 0, .024), True))
    welt = inset_loop(ol, -.002)
    g.merge(ring_loop(welt, .0045, 'leather', fr, .060, n=5))

    def block(z0, z1, k):
        keep = [p for p in ol if z0 < -p[1] < z1]
        half = [p for p in keep]
        zs = np.linspace(z0, z1, k * 4 + 1)
        w_ = lambda z: np.interp(z, foot[:, 1], foot[:, 0])
        right = []
        for i, z in enumerate(zs):
            notch = .010 if (i % 4) in (2, 3) and 0 < i < len(zs) - 1 else 0.0
            right.append((w_(z) - notch, z))
        poly = np.array(right + [(-x, z) for x, z in right[::-1]])
        poly = np.c_[-poly[:, 0], -poly[:, 1]]
        poly = poly if _area(poly) > 0 else poly[::-1]
        return pad(poly, .030, .002, 'rubber', fr, True, 1)
    g.merge(block(-.108, -.010, 3))
    g.merge(block(.038, .312, 6))
    # toes turn out a little
    a = R(9)

    def turn(V):
        x, z = V[:, 0] - cx, V[:, 2]
        k = smooth(.36, .20, V[:, 1])
        c, s_ = np.cos(a * k), np.sin(a * k)
        return np.c_[cx + x * c + z * s_, V[:, 1], z * c - x * s_]
    return g.map(turn)


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def inset_loop(P, d):
    from geo import inset
    return inset(P, d)


def _cap_end(ring, tip, mat):
    n = len(ring)
    V = np.vstack([ring, [tip]])
    F = [[i, (i + 1) % n, n] for i in range(n)]
    U = [[(V[k][0], V[k][1] - 60) for k in f] for f in F]
    return Geo().add(V, F, mat, U)


# ------------------------------------------------------------------------------------------------ all parts

def collar_rule(p, P):
    k = float(smooth(2.12, 2.24, p[1])) * .25
    return {'waist': 1 - k, 'head': k}


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    sh, el = P['shoulder' + s], P['elbow' + s]
    e = float(smooth(el[1] + .10, el[1] - .07, p[1])) * .55
    w = {'shoulder' + s: 1 - e, 'elbow' + s: e}
    k = float(smooth(sh[1] - .12, sh[1] + .05, p[1]) * smooth(abs(sh[0]) + .02, abs(sh[0]) - .10, abs(p[0]))) * .75
    c = float(smooth(1.86, 1.555, p[1])) * .55                    # the bell swings on its own bone
    w = {b: v * (1 - k) * (1 - c) for b, v in w.items()}
    w['waist'] = k
    w['cape' + s] = (1 - k) * c
    return w


def skirt_rule(p, P):
    # belt: pelvis. Below: four cloth bones (front / back, left / right) that are children of the thighs, so a panel never lags
    # behind the leg under it; the game swings them on top of that (src/core/motion-next.js)
    y = P['waist'][1]
    wt = float(smooth(y - .06, y + .06, p[1]))
    k = float(smooth(y - .06, y - .40, p[1])) * .94
    r = float(smooth(-.09, .09, p[0]))
    f = float(smooth(-.07, .09, p[2]))
    w = {'spine': wt, 'root': (1 - wt) * (1 - k)}
    for b, q in (('clothFL', f * (1 - r)), ('clothFR', f * r), ('clothBL', (1 - f) * (1 - r)), ('clothBR', (1 - f) * r)):
        w[b] = (1 - wt) * k * q
    return {b: v for b, v in w.items() if v > 0}


def hood_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(.17, .28, abs(p[0])) * smooth(2.13, 2.05, p[1])) * .22
    h = float(smooth(-.04, -.22, p[2])) * .70
    return {'waist': (1 - k) * (1 - h), 'shoulder' + s: k * (1 - h), 'hood': h}


def spined(rule):
    """the belly turns half as far as the chest: what a rule gives to the pelvis / chest round the belt goes to the spine bone"""
    def f(p, P):
        w = dict(rule(p, P))
        y = P['waist'][1]
        k = float(smooth(y - .12, y + .02, p[1]) * smooth(y + .34, y + .08, p[1]))
        for b in ('root', 'waist'):
            if b in w:
                w['spine'] = w.get('spine', 0) + w[b] * k
                w[b] *= 1 - k
        return w
    return f


def hand_rule(p, P):
    """forearm to the wrist, the hand from there on"""
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(1.428, 1.392, p[1]))
    return {'elbow' + s: 1 - k, 'hand' + s: k}


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    tu = tunic()
    ja = jacket_half()
    sl = sleeve()
    ho = hood()
    sk = skirts()
    torso = merged(tu, ja, ja.mirror())
    put('tunic', tu, spined(W.torso(.35)), .8)
    put('jacket', merged(ja, ja.mirror()), spined(W.torso(.45)), 1.0)
    put('sleeve', sl, sleeve_rule, 1.0, True)
    put('shoulder', shoulder_layers(sl), sleeve_rule, 1.0, True)
    put('forearm', forearm(), W.arm(), .8, True)
    put('glove', glove(), hand_rule, 1.1, True)
    put('collar', collar(), collar_rule, 1.0)
    put('hood', ho, hood_rule, 1.0)
    put('neck', neck(), W.neck(), .8)
    put('chest', chest(merged(torso)), spined(W.torso(.35)), 1.15)
    put('lapel', lapel(torso), spined(W.torso(.35)), 1.1)
    base = merged(tu)
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('skirts', sk, skirt_rule, .85)
    put('hanging', hanging(merged(tu)), skirt_rule, 1.1)
    hip = merged(tu, sk)
    put('pouches', pouches(hip), lambda p, P: {'spine': .4, 'root': .6}, 1.1)
    put('scabbard', scabbard(), lambda p, P: {'sheath': 1.0}, 1.0)
    put('pants', pants_leg(), W.leg(), .7, True)
    put('shin', shin(), W.leg(), .7, True)
    put('boot', boot(), W.shin_to_foot(), 1.0, True)
    return out
