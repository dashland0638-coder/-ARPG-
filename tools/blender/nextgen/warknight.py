"""CHARACTER-REBUILD-NEXT: the war knight (the sheet writes "Paladin"), read off main-pattern-sheet-v4.

Measurements on the front art (184.4 px per metre in the sheet's own pixels, sole at row 495, body axis at column 456): chin
2.21, collar's foot 2.10, belts 1.70 / 1.59, sleeve hem 1.54, blue shirt's hem 1.12, the coat's short front corners .81, its long
panels .55, the points .37-.42, trouser cuff .55, boot 0.41. Shield 1.19 high, its middle level with the hand. +x = image right =
the character's left: the arm with the shield. The great sword hangs on the back (the owner's choice). Side and back are the approved completion
(docs/CHARACTER_DESIGN_SHEETS.md): short curls that end above the collar, one white cloth behind lined with navy, a little longer
than in front. Body in the rig's rest pose (rig_warknight_sheet, the swordsman's skeleton: arms straight down).
parts(): name -> dict(geo, rule, boost, mirror), the same contract as garment.parts()
"""
import math

import numpy as np

import archer as AR
import facepaint as FP
import garment as GA
import headhair as HH
import mage as MG
import mats as MA
from garment import TORSO, body_grid, crease, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, inset, interp, merged, norm, on_path, pad, ring_loop, rivet,
                 rounded_rect, smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians

SHEEN = 0xc8a88c                               # the band of light on the hair
COLOURS = {
    'white': (0xbdb3ac, 0xa69c95, 0xdad1ca, 0xa5895c, .86, 0, .30, 'cloth'),
    'coat': (0xbdb3ac, 0xa69c95, 0xdad1ca, 0xa5895c, .86, 0, .30, 'cloth'),
    'trim': (0xc8beb6, 0xb0a69d, 0xe0d8d0, 0xa5895c, .84, 0, .30, 'cloth'),
    'navy': (0x3f3f5e, 0x33334d, 0x5f6085, None, .88, 0, .30, 'cloth'),              # linings
    'blue': (0x3a426c, 0x2e3557, 0x5a6492, 0xa5895c, .82, 0, .30, 'cloth'),
    'dark': (0x3d383a, 0x2f2b2d, 0x5d5658, 0x7d6a50, .80, 0, .30, 'cloth'),
    'grey': (0x59524f, 0x47413f, 0x837a74, 0xa5895c, .62, 0, .30, 'leather'),        # the stiff layers on chest and shoulders
    'pants': (0x2c292c, 0x222022, 0x434044, None, .90, 0, .32, 'cloth'),
    'rib': (0x2f2b2d, 0x242123, 0x494345, None, .92, 0, .5, 'rib'),
    'sock': (0xb5aaa2, 0x9a9089, 0xd4cbc4, None, .92, 0, .35, 'cloth'),
    'tan': (0x5a493d, 0x463930, 0x7d6858, 0x9a8052, .70, 0, .30, 'leather'),
    'leather': (0x5b483c, 0x44352c, 0x8a6f5b, 0xa98a62, .52, 0, .35, 'leather'),
    'leather_dk': (0x393234, 0x2b2628, 0x5f5453, None, .54, 0, .35, 'leather'),
    'boot_cap': (0x51433a, 0x3d322b, 0x7a6554, None, .44, 0, .30, 'leather'),
    'hair': (0x8f6b55, 0x604433, 0xcfac91, None, .58, 0, .5, 'tuft'),
    'hair_dk': (0x735742, 0x5f4735, 0x735742, None, .75, 0, .0, 'skin'),
    'steel': (0xa9adb4, 0x83888f, 0xdde1e6, None, .30, 1, .15, 'metal'),
    'blade': (0xc9cdd3, 0xa3a8af, 0xf0f2f5, None, .40, .62, .15, 'metal'),              # the great sword: a broad face must not go black in the dark
    'gilt': (0xb08d5c, 0x84673f, 0xdcbf8d, None, .32, 1, .15, 'metal'),
    'field': (0x484a60, 0x393b4f, 0x656880, None, .50, 0, .30, 'leather'),            # the shield's face
}
AUX_POS = {'capeL': (-.30, 1.90, 0.0), 'capeR': (.30, 1.90, 0.0), 'hood': (0.0, 2.08, -.16), 'sheath': (-.05, 1.80, -.25)}

# the coat's cone from the belt down; y: half width, front z, back z
CONE = [(1.72, .184, .172, -.120), (1.60, .196, .184, -.136), (1.45, .228, .212, -.178), (1.30, .272, .234, -.226), (1.10, .344, .262, -.294),
        (.90, .412, .288, -.358), (.70, .474, .312, -.416), (.50, .526, .332, -.462), (.30, .566, .348, -.500)]


# ------------------------------------------------------------------------------------------------ torso

def tunic():
    """the blue shirt: crossed at the chest, its straight hem just above the knees"""
    ys = np.array([2.13, 2.09, 2.05, 2.0, 1.94, 1.87, 1.80, 1.73, 1.66, 1.58, 1.50, 1.42, 1.34, 1.24, 1.17, 1.12])
    az = np.arange(180, 540, 10.0)
    tab = TORSO[:-2] + [(1.35, .218, .194, -.158), (1.12, .232, .204, -.178)]
    P = body_grid(tab, az, ys)
    a, y = R(az)[None], ys[:, None]
    f = .006 * np.sin(5 * a + 9 * y) * smooth(1.95, 1.72, y) * smooth(1.45, 1.66, y) + .010 * (crease(4.5 * a + 2.0) - .5) * smooth(1.55, 1.2, y)
    return cloth(push(P, f, True), .008, 'blue', wrap=True, inner=1, hem=(0, 0, 0, 1))


def lay(w, inner, outer, m, n, off, th, mat, curl=.0, lining=None):
    """a stiff piece on the body between two edges given in the front view"""
    I, O = catmull(np.array(inner, float), m), catmull(np.array(outer, float), m)
    A, Y, Q = np.zeros((m, n)), np.zeros((m, n)), np.zeros((m, n))
    for i in range(m):
        a0, a1 = [(w.az_of(*p) + 180) % 360 - 180 for p in (I[i], O[i])]
        for j in range(n):
            t = j / (n - 1)
            A[i, j], Y[i, j] = a0 * (1 - t) + a1 * t, I[i][1] * (1 - t) + O[i][1] * t
            Q[i, j] = max(w.radius(A[i, j] + d, Y[i, j]) for d in (-4, 0, 4))
    for _ in range(4):
        p = np.pad(Q, 1, 'edge')
        Q = np.maximum(Q, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
    P = w.c + w.dirs(A) * (Q + off + curl * np.linspace(0, 1, n)[None] ** 2)[..., None]
    P[..., 1] = Y
    flip = (O[m // 2][0] < I[m // 2][0])
    g = cloth(P[:, ::-1] if flip else P, th, mat, lining, inner=2)
    g.P = P[:, ::-1] if flip else P
    return g


def vest():
    """the white coat above the belts, open over the blue shirt, a brass-stitched border on both edges"""
    n, m = 47, 11
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    y = 2.080 * (1 - v) + 1.640 * v
    a0 = np.interp(y, [1.640, 1.80, 1.95, 2.08], [23, 25, 32, 42])
    a1 = np.interp(y, [1.640, 1.80, 1.95, 2.08], [318, 317, 317, 318])
    az = a0[:, None] * (1 - u[None]) + a1[:, None] * u[None]
    P = body_grid(TORSO, az, np.repeat(y[:, None], n, 1), .016 + .006 * np.abs(2 * u[None] - 1) ** 6)
    P = push(P, .010 * smooth(1.92, 1.72, y)[:, None] * (crease(4.5 * R(az) + 9 * y[:, None]) - .5))
    g = cloth(P, .011, 'white', 'navy', inner=3, hem=(1, 1, 0, 0))
    g.merge(AR.band(P, .036, .0045, 'trim', side='left'))
    g.merge(AR.band(P, .036, .0045, 'trim', side='right'))
    return g


def chest(under, coat):
    """what lies over the blue shirt: the stiff grey layers under the collar, the crossing edge of the shirt, the white lapel"""
    g = Geo()
    w = Wrap(under)
    # the shirt's crossing edge
    g.merge(lay(w, [(-.120, 2.010), (-.060, 1.880), (.030, 1.715)], [(-.162, 2.010), (-.150, 1.880), (-.110, 1.715)], 8, 5, .006, .007, 'blue'))
    # the grey layers, one over another, each cut to a point
    for hw, ys, yc, off, top in ((.105, 1.975, 1.815, .012, 2.090), (.135, 2.040, 1.955, .022, 2.115), (.150, 2.090, 2.030, .031, 2.135)):
        n, m = 13, 6
        u, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)
        P = np.zeros((m, n, 3))
        for j, s in enumerate(u):
            yb = yc + (ys - yc) * abs(s) ** .92
            for i, t in enumerate(v):
                y = top * (1 - t) + yb * t
                a = math.degrees(math.atan2(s * hw, .125))
                r = max(w.radius(a + d, y, .13) for d in (-5, 0, 5))
                P[i, j] = w.c * [1, 0, 1] + w.dirs(a) * (r + off + .004 * t) + np.array([0, y, 0])
        g.merge(cloth(P, .009, 'grey', None, inner=2, hem=(1, 1, 0, 1)))
        N = grid_normals(P)
        q = P[-1] + N[-1] * .008 + [0, .008, 0]
        g.merge(sweep(q, N[-1], strap_profile(.0060, .0020), 'gilt'))
    # the brass seam down the middle and the clasp at the throat
    s, P, N = strap(Wrap(merged(under, g)), [(0, 2.020), (0, 1.930), (0, 1.830)], .014, .004, 'gilt', 8, .003)
    g.merge(s)
    f = Wrap(merged(under, g)).frame(0, 2.075, .003)
    g.merge(ring_loop([(0, .022), (-.014, .004), (0, -.026), (.014, .004)], .0036, 'gilt', f, .003, n=5))
    for x in (-.052, .052):
        g.merge(rivet(Wrap(merged(under, g)).frame(w.az_of(x, 2.085), 2.085, .001), .0060))
    # the lapel folded back over the +x side, down to a point above the belt
    w2 = Wrap(merged(under, coat, g))
    lp = lay(w2, [(.096, 2.055), (.040, 1.920), (-.030, 1.800), (-.084, 1.725)], [(.172, 2.030), (.128, 1.945), (.052, 1.845), (-.066, 1.722)], 12, 7, .012, .010, 'trim', .006)
    g.merge(lp)
    f = Wrap(lp).frame(w.az_of(.088, 1.965), 1.965, .002)                       # the small brass mark sewn on it
    g.merge(ring_loop([(.012, .010), (-.004, .014), (-.012, 0), (.002, -.004), (.010, -.014)], .0026, 'gilt', f, .001, n=4))
    return g


def collar():
    """the high grey collar, closed in front with a brass seam"""
    n, m = 37, 8
    az = np.linspace(0, 360, n)[:-1]
    v = np.linspace(0, 1, m)
    P = np.zeros((m, n - 1, 3))
    for j, a in enumerate(az):
        s, c = math.sin(R(a)), math.cos(R(a))
        fr = (1 + c) / 2
        top, bot = 2.240 - .034 * fr ** 2, 2.060 - .010 * fr
        for i, t in enumerate(v):
            rx = float(np.interp(t, [0, .10, .5, .8, 1], [.117, .115, .114, .130, .160]))
            rz = float(np.interp(t, [0, .10, .5, .8, 1], [.112, .109, .104, .111, .124]))
            P[i, j] = (rx * s, top * (1 - t) + bot * t, .042 + rz * c)
    d = .005 * np.sin(4 * R(az)[None] + 11 * v[:, None]) * np.sin(np.pi * v[:, None]) * (1 - np.exp(-(((az[None] + 180) % 360 - 180) / 22) ** 2))
    P = push(P, d, True)
    g = cloth(P, .011, 'dark', wrap=True, inner=4, hem=(0, 0, 1, 0))
    N = grid_normals(P, True)
    Q = np.concatenate([P[0], P[0][:1]])
    NN = np.concatenate([N[0], N[0][:1]])
    g.merge(sweep(Q + NN * .010 + [0, -.004, 0], NN, strap_profile(.0060, .0022), 'gilt', cap=False))
    g.merge(sweep(P[:, 0] + N[:, 0] * .011, N[:, 0], strap_profile(.0120, .0030), 'gilt'))
    g.merge(sweep(P[1:-1, 1] + N[1:-1, 1] * .0105, N[1:-1, 1], strap_profile(.0040, .0016), 'leather_dk'))
    g.merge(rivet(Frame(P[3, 1] + N[3, 1] * .012, N[3, 1]), .0055))
    return g


def hood():
    """the lowered hood: white outside, navy where the inside shows; it stands up behind the neck and spreads wide on the shoulders"""
    g = GA.hood(20, 340)
    for m in ('leather', 'leather_dk', 'gilt', 'metal', 'brass'):              # the swordsman's eyelets and back tab are not this man's
        g = without(g, m) if m in g.m else g
    V = g.V()
    lift = .034 * smooth(.02, .16, np.hypot(V[:, 0], V[:, 2] - .04)) * smooth(1.95, 2.10, V[:, 1]) * (1 + .3 * smooth(0, -.2, V[:, 2]))
    V = V + np.stack([V[:, 0] * .10 * smooth(.16, .26, np.abs(V[:, 0])), lift, 0 * lift], 1)
    g.set_v(V)
    for i, f in enumerate(g.f):
        if g.m[i] == 'coat':
            c = V[f].mean(0)
            r = math.hypot(c[0] / .212, (c[2] - .04) / (.120 if c[2] > .04 else .188))
            if r < 1.0:
                g.m[i] = 'navy'
    return g


# ------------------------------------------------------------------------------------------------ arms

def sleeve():
    """+x: the coat's wide sleeve to the elbow, longer behind"""
    rows = [(2.075, .186, .040, .064, -.052), (2.058, .220, .072, .092, -.082), (2.02, .250, .096, .112, -.106), (1.96, .276, .106, .122, -.116),
            (1.86, .292, .112, .128, -.122), (1.74, .306, .124, .142, -.138), (1.62, .318, .142, .162, -.164), (1.52, .326, .156, .176, -.186)]
    yy = np.array([2.075, 2.058, 2.02, 1.985, 1.94, 1.89, 1.84, 1.79, 1.74, 1.695, 1.655, 1.62, 1.585, 1.55, 1.525])
    t = interp(rows, yy)
    az = np.arange(0, 360, 12.0)
    A = R(az)
    v = np.linspace(0, 1, len(yy))[:, None]
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, zf, zb) in enumerate(t):
        x, z = se_ring(az, rx, zf, zb, cx, .0, 2.15)
        k = float(smooth(1.8, 1.52, yy[i]))
        P[i] = np.stack([x, np.full(len(az), yy[i]) + k * (.034 * np.cos(A) - .014 * np.sin(A) - .040 * np.maximum(-np.cos(A), 0) ** 2), z], -1)
    d = .024 * smooth(.25, 1, v) * (crease(2.5 * A[None] + 1.4 * v + .4) - .6) + .014 * smooth(.3, .5, v) * smooth(.92, .65, v) * (crease(1.5 * A[None] - 10 * v + .8) - .5)
    P = push(P, d, True)
    lim = .182 + .010 * smooth(1.85, 1.5, yy)[:, None]
    x = P[..., 0]
    P[..., 0] = np.where((x < lim) & (yy[:, None] < 2.03), lim - (lim - x) * .25, x)
    g = cloth(P, .011, 'white', 'navy', wrap=True, inner=5, hem=(0, 0, 0, 1))
    g.merge(AR.band(np.concatenate([P, P[:, :1]], 1), .028, .0050, 'trim', side='bottom', inner=None))
    g.P = P
    return g


def shoulder(sl):
    """+x: three layers over the shoulder. A white plate with grey inlays and a brass edge, white flaps under it, a wider white tier below"""
    g = Geo()
    w = GA.SleeveWrap(sl.P)

    def plate(a0, a1, y0, y1, off, mat, th=.009, n=9, m=5, curl=.0, taper=.0, dip=.0, lining=None):
        u, vv = np.linspace(0, 1, n), np.linspace(0, 1, m)
        a = (a0 + taper * vv[:, None]) * (1 - u) + (a1 - taper * vv[:, None]) * u
        y = (y0 * (1 - vv) + y1 * vv)[:, None] - dip * vv[:, None] * np.sin(np.pi * u)[None]
        P = w.grid(a, y, off + curl * vv[:, None] ** 1.6)
        c = cloth(P, th, mat, lining, inner=2)
        c.P = P
        return c

    def edge(P, mat='gilt', wd=.0085, lift=.009, dy=.006):
        N = grid_normals(P)
        q = P[-1] + N[-1] * lift + [0, dy, 0]
        g.merge(sweep(q, N[-1], strap_profile(wd, .003), mat))
    # lowest tier: a wide white flap to the elbow, and two flaps over it
    low = plate(26, 158, 1.900, 1.660, .010, 'white', n=15, m=7, curl=.050, taper=-3)
    g.merge(low)
    for a0, a1, y1 in ((18, 84, 1.735), (90, 160, 1.725)):
        q = plate(a0, a1, 1.960, y1, .026, 'trim', n=9, m=6, curl=.046, taper=-2)
        g.merge(q)
        for j in (1, -2):
            N = grid_normals(q.P)
            g.merge(pad([(.013, 0), (0, .017), (-.013, 0), (0, -.017)], .003, .001, 'gilt', Frame(q.P[-2, j] + N[-2, j] * .0052, N[-2, j]), False, 1))
    # the stiff white plate with its brass edge
    top = plate(4, 176, 2.072, 1.885, .034, 'trim', th=.012, n=19, m=7, curl=.040, dip=.030, lining='dark')
    g.merge(top)
    edge(top.P, wd=.0110, lift=.011)
    N = grid_normals(top.P)
    q = top.P[-2] + N[-2] * .007
    g.merge(sweep(q, N[-2], strap_profile(.0045, .0018), 'gilt'))
    # grey inlays between brass lines
    for a0, a1 in ((30, 66), (112, 150)):
        i = plate(a0, a1, 2.030, 1.925, .049, 'grey', th=.007, n=6, m=4, curl=.026, taper=4)
        g.merge(i)
        for j, sd in ((0, 'left'), (-1, 'right')):
            Ni = grid_normals(i.P)
            g.merge(sweep(i.P[:, j] + Ni[:, j] * .005, Ni[:, j], strap_profile(.0050, .0018), 'gilt'))
    # the small second plate riding on the point of the shoulder
    cap = plate(60, 132, 2.066, 1.965, .056, 'grey', th=.010, n=9, m=5, curl=.016, dip=.012)
    g.merge(cap)
    edge(cap.P, wd=.0080, lift=.0085)
    for a, y, o in ((22, 1.935, .064), (96, 1.905, .070), (158, 1.935, .064)):
        g.merge(rivet(Frame(w.point(a, y) + w.normal(a, y) * o, w.normal(a, y)), .0080, .006, 'gilt'))
    return g


def yoke(under):
    """behind: the layer that joins both shoulders under the hood, white like the coat, a brass-stitched hem"""
    w = Wrap(under)
    n, m = 25, 6
    az, v = np.linspace(112, 248, n), np.linspace(0, 1, m)
    P = np.zeros((m, n, 3))
    for j, a in enumerate(az):
        k = abs(a - 180) / 68
        yb = 1.790 + .035 * k ** 2
        for i, t in enumerate(v):
            y = 2.070 * (1 - t) + yb * t
            P[i, j] = w.c * [1, 0, 1] + w.dirs(a) * (max(w.radius(a + d, y, .15) for d in (-5, 0, 5)) + .020 + .022 * t) + np.array([0, y, 0])
    g = cloth(P, .010, 'white', 'navy', inner=3, hem=(0, 1, 1, 1))
    g.merge(AR.band(P, .030, .0055, 'trim', side='bottom', inner=None))
    N = grid_normals(P)
    g.merge(sweep(P[-1] + N[-1] * .009 + [0, .032, 0], N[-1], strap_profile(.0060, .0022), 'gilt'))
    return g


def clasps(under):
    """the round brass clasps that hold the hood in front, and the tabs hanging under them"""
    g = Geo()
    w = Wrap(under)
    for x, y, mat, yb, hw in ((-.168, 2.006, 'leather', 1.850, .030), (.152, 2.012, 'leather_dk', 1.850, .046)):
        a = w.az_of(x, y)
        s, P, N = strap(w, [(a, 2.055), (a, 1.960), (a + (3 if x > 0 else -2), yb)], hw * 2, .009, mat, 10, .012)
        g.merge(s)
        g.merge(rivet(on_path(P, N, .90, .009), .0065))
        f = Frame(w.frame(a, y, .030).o, norm(w.frame(a, y).n * [1, .3, 1]))
        k = np.linspace(0, 2 * math.pi, 17)[:-1]
        c = np.stack([np.cos(k), np.sin(k)], 1)
        g.merge(pad(c * .034, .012, .004, 'leather', f, True, 2))
        g.merge(ring_loop(c * .036, .0070, 'gilt', f, .008, n=6))
        g.merge(ring_loop(c * .016, .0034, 'gilt', f, .012, n=5))
        g.merge(rivet(f.shift(0, 0, .012), .0070, .005, 'gilt'))
    return g


# ------------------------------------------------------------------------------------------------ belts and what hangs on them

def belts(under, coat):
    g = Geo()
    w = Wrap(under)
    az = lambda x, y: (w.az_of(x, y) + 180) % 360 - 180
    s, P, N = strap(w, [(a, 1.694 + .004 * math.cos(R(a))) for a in range(0, 361, 30)], .058, .012, 'leather', 46, .010)
    g.merge(s)
    g.merge(buckle(on_path(P, N, (az(-.028, 1.694) % 360) / 360, .009), .092, .084, .0074, lift=.008))
    g.merge(buckle(on_path(P, N, (az(-.118, 1.694) % 360) / 360, .009), .030, .078, .0052, prong=False, lift=.004))
    f = on_path(P, N, az(.086, 1.690) / 360, .012)                              # the steel-grey tab end over the belt
    g.merge(pad([(-.030, .038), (-.034, -.018), (-.008, -.050), (.030, -.034), (.034, .034)], .009, .003, 'leather_dk', f, True, 2))
    g.merge(ring_loop([(-.030, .038), (-.034, -.018), (-.008, -.050), (.030, -.034), (.034, .034)], .0040, 'gilt', f, .008, n=5))
    for a in (16, 44, 58, 72, 150, 172, 196, 214, 300, 314):
        g.merge(rivet(on_path(P, N, a / 360, .011), .0054))
    # the second belt, a little lower, round ring in front; from here on over the coat's panels
    w = Wrap(merged(under, coat))
    s, P, N = strap(w, [(a, 1.592 + .010 * math.sin(R(a - 20))) for a in range(0, 361, 30)], .056, .012, 'leather', 46, .014)
    g.merge(s)
    f = on_path(P, N, (az(-.112, 1.59) % 360) / 360, .009)
    k = np.linspace(0, 2 * math.pi, 15)[:-1]
    c = np.stack([np.cos(k) * .034, np.sin(k) * .042], 1)
    g.merge(pad(c, .010, .003, 'leather_dk', f, False, 2))
    g.merge(ring_loop(c, .0068, 'gilt', f, .009, n=6))
    for a in (22, 40, 150, 180, 210, 286, 304):
        g.merge(rivet(on_path(P, N, a / 360, .012), .0054))
    # the sword belt: from the right hip up to the ring, and from there down round the left hip
    s, P, N = strap(w, GA._unwrap([(-96, 1.500), (-72, 1.525), (-48, 1.550), (-26, 1.568), (-8, 1.570), (12, 1.555), (40, 1.525), (74, 1.490), (100, 1.460)]), .050, .011, 'leather', 30, .030)
    g.merge(s)
    for t in (.10, .18, .62, .70, .86):
        g.merge(rivet(on_path(P, N, t, .010), .0054))
    # a third strap round the back under the coat's top
    s, P, N = strap(w, [(96, 1.450), (140, 1.470), (180, 1.480), (220, 1.470), (268, 1.455)], .046, .010, 'leather', 20, .028)
    g.merge(s)
    return g


def _hang(w, pts, wd, mat, n, off, buckles=(), tip=True):
    """a strap hanging down over the coat, slotted buckles on it. pts: (x, y) in the front view"""
    g = Geo()
    s, P, N = strap(w, GA._unwrap([(w.az_of(x, y), y) for x, y in pts]), wd, .009, mat, n, off)
    g.merge(s)
    for t in buckles:
        g.merge(buckle(on_path(P, N, t, .006), wd * 1.15, wd * 1.28, .0056, lift=.005))
    return g, P, N


def straps(under):
    """the long dark strap down the left front, the chain of buckled leather down the left hip with the slim case at its end,
    the strap and the flat case on the right"""
    g = Geo()
    w = Wrap(under)
    q, P, N = _hang(w, [(.085, 1.560), (.120, 1.390), (.170, 1.180), (.250, .880), (.345, .560)], .062, 'leather_dk', 22, .008, (.17, .325))
    g.merge(q)
    for t in (.52, .70, .88, .955):
        g.merge(rivet(on_path(P, N, t, .009), .0060, .004, 'gilt'))
    # the chain: plates of leather, each with its buckle
    q, P, N = _hang(w, [(.140, 1.640), (.190, 1.480), (.255, 1.330), (.310, 1.150)], .064, 'leather', 14, .012)
    g.merge(q)
    for t, a, b in ((.20, .092, .074), (.48, .098, .092), (.78, .084, .098)):
        f = on_path(P, N, t, .008)
        g.merge(pad(rounded_rect(b, a, .012, 2), .013, .004, 'leather', f, False, 2))
        g.merge(buckle(f.shift(0, 0, .012), b * .55, a * .92, .0052, lift=.003))
    a0 = w.az_of(.330, 1.050)
    fr = w.frame(a0, 1.040, .012)
    e = w.frame(w.az_of(.375, .940), .940, .012).o - w.frame(w.az_of(.300, 1.14), 1.140, .012).o
    f = Frame(fr.o, fr.n, -norm(e))                                            # the slim case, along the strap
    g.merge(pad(rounded_rect(.088, .205, .010, 2), .050, .008, 'leather', f, True, 2))
    g.merge(pad(np.array(rounded_rect(.092, .070, .010, 2)) + [0, .072], .058, .005, 'leather_dk', f, True, 2))
    g.merge(ring_loop([(-.018, .030), (0, .012), (.018, .030)], .0034, 'gilt', f, .058, n=4))
    # a second short strap with a buckle beside it, on the hip
    q, P, N = _hang(w, [(.235, 1.600), (.290, 1.450), (.345, 1.300)], .056, 'leather', 10, .016, (.45,))
    g.merge(q)
    f = w.frame(100, 1.400, .020)
    g.merge(GA.pouch(Frame(f.o, norm(f.n * [1, .2, 1])), .110, .120, .046))
    f = w.frame(-104, 1.420, .020)                                             # its twin behind the right hip (completion)
    g.merge(GA.pouch(Frame(f.o, norm(f.n * [1, .2, 1])), .110, .120, .046))
    # right: the strap to the hem and the flat case under the belt
    q, P, N = _hang(w, [(-.200, 1.640), (-.245, 1.500), (-.300, 1.300), (-.360, 1.080)], .050, 'leather_dk', 14, .010)
    g.merge(q)
    for t in (.62, .80, .93):
        g.merge(rivet(on_path(P, N, t, .009), .0058, .004, 'gilt'))
    f = w.frame(w.az_of(-.262, 1.440), 1.440, .018, .10)
    f = Frame(f.o, norm(f.n * [1, .25, 1]), f.u)
    g.merge(pad([(-.066, .058), (-.070, -.020), (-.028, -.080), (.052, -.066), (.066, .058)], .034, .009, 'leather', f, True, 2, bulge=.004))
    g.merge(pad([(-.070, .062), (-.070, .000), (0, -.030), (.070, .000), (.070, .062)], .042, .005, 'leather_dk', f, True, 2))
    g.merge(rivet(f.shift(0, -.008, .042), .0095, .006, 'gilt'))
    g.merge(ring_loop([(-.070, .000), (0, -.030), (.070, .000), (0, -.026)], .0030, 'gilt', f, .041, n=4))
    return g


# ------------------------------------------------------------------------------------------------ the coat below the belts

def coat():
    """long separate panels, wide at the hem: brass corners, brass stitching, navy lining"""
    g = Geo()
    pan = lambda *a, **k: MG._panel(*a, table=CONE, **k)
    side = lambda m_, wd, q: (lambda a: q * np.exp(-((((a - m_) + 180) % 360 - 180) / wd) ** 2))
    L = {}
    # behind: one cloth, points near the middle and at both sides
    hem = [(98, .520), (112, .425), (130, .440), (150, .500), (172, .450), (188, .365), (204, .455), (226, .500), (244, .420), (262, .520)]
    L['back'] = pan(96, 264, (92, 268), 1.655, hem, .020, 'white', 37, 16, 'navy', fold=.030, curl=side(180, 90, .02), ph=.9)
    # right (-x): the short front panel, the wide side panel over it
    L['r1'] = pan(-86, -53, (-66, -40), 1.655, [(-86, .880), (-64, .840), (-53, .790)], .036, 'white', 9, 13, 'navy', fold=.014, ph=.6)
    L['r2'] = pan(-122, -73, (-116, -55), 1.655, [(-122, .640), (-98, .705), (-73, .615)], .056, 'white', 13, 14, 'navy', fold=.024, curl=side(-92, 30, .085), ph=.2)
    # left (+x): the front panel that crosses the middle, the wide long one over it
    L['l1'] = pan(-1, 33, (-13, 34), 1.655, [(-1, .800), (33, .855)], .046, 'white', 11, 13, 'navy', fold=.014, ph=1.6, curl=lambda a: .034)
    L['l2'] = pan(20, 108, (20, 108), 1.655, [(20, .545), (45, .570), (72, .560), (92, .520), (108, .560)], .062, 'white', 21, 15, 'navy', fold=.026, curl=lambda a: np.maximum(side(86, 34, .055)(a), .034 * smooth(70, 45, a)), ph=.1)
    for k, c in L.items():
        g.merge(c)
        g.merge(AR.band(c.P, .030, .0050, 'trim', side='bottom', inner=None))
        N = grid_normals(c.P)
        if k == 'back':
            continue
        for s, j, on in ((1, 1, k in ('l1', 'l2')), (-1, -2, k in ('r1', 'r2', 'l1'))):
            if not on:
                continue
            o, nn = c.P[-2, j], N[-2, j]
            f = Frame(o + nn * .0060, nn)                                        # the brass leaf in the corner
            g.merge(pad([(x * s, y) for x, y in ((.026, -.012), (.004, .002), (.010, .040), (-.004, .012), (-.032, .010), (-.008, -.008))][::s], .0035, .001, 'gilt', f, False, 1))
            q = c.P[4:-2, 0 if s > 0 else -1] * .965 + c.P[4:-2, 1 if s > 0 else -2] * .035
            e = (c.P[4:-2, 1 if s > 0 else -2] - c.P[4:-2, 0 if s > 0 else -1])
            q = c.P[4:-2, 0 if s > 0 else -1] + norm(e) * .024 + N[4:-2, 0 if s > 0 else -1] * .0052
            g.merge(sweep(q, N[4:-2, 0 if s > 0 else -1], strap_profile(.0038, .0014), 'gilt'))
    # the narrow navy tail that comes out between the two right panels, down to a point
    t = pan(-86, -77, (-62, -54), 1.500, [(-86, .400), (-81.5, .365), (-77, .470)], .062, 'navy', 4, 14, 'navy', fold=.004, curl=side(-82, 30, .055))
    g.merge(t)
    g.L = L
    return g


# ------------------------------------------------------------------------------------------------ legs

def without(g, mat):
    """g without the faces of one material (and the vertices only they used)"""
    keep = [k for k, m in enumerate(g.m) if m != mat]
    ids = sorted({i for k in keep for i in g.f[k]})
    m = {i: k for k, i in enumerate(ids)}
    pick = lambda L: [L[k] for k in keep]
    return Geo().add(g.V()[ids], [[m[i] for i in g.f[k]] for k in keep], pick(g.m), pick(g.uv), pick(g.puv), pick(g.pdim))


def sock():
    """+x: the white stocking between trouser cuff and boot, its top turned down"""
    az = np.arange(0, 360, 20.0)
    ring = lambda q, y: np.stack([.1755 + q * .97 * np.sin(R(az)), np.full(len(az), y) + .004 * np.sin(2 * R(az)), -.002 + q * np.cos(R(az))], -1)
    ys = np.array([.545, .52, .49, .465, .445, .42, .39, .34])
    r = np.array([.080, .079, .077, .078, .074, .077, .072, .066])
    P = np.array([ring(q, y) for y, q in zip(ys, r)])
    P = push(P, .004 * np.sin(3 * R(az)[None] + 60 * ys[:, None]), True)
    g = cloth(P, .004, 'sock', wrap=True, inner=None, hem=(0, 0, 0, 0))
    c = np.array([ring(q, y) for y, q in ((.560, .083), (.556, .090), (.525, .092), (.492, .093))])
    g.merge(cloth(c, .007, 'sock', wrap=True, inner=1, hem=(0, 0, 0, 1)))
    return g


# ------------------------------------------------------------------------------------------------ sword, carrier, shield

# pommel end -> the blade's tip, on the back; src/core/motion-next-warknight.js KNIGHT_SHEATH has the same numbers (tests/unit/motion-next-warknight.test.js)
SHEATH_A, SHEATH_B, SHEATH_FACE = np.array([-.460, 2.290, -.255]), np.array([.620, .790, -.465]), np.array([0, 0, -1])
SWORD_ORIGIN, SWORD_GUARD, SHEATH_THROAT = .190, .345, .360


def _line():
    ax = norm(SHEATH_B - SHEATH_A)
    out = norm(SHEATH_FACE - ax * ax.dot(SHEATH_FACE))
    return ax, norm(np.cross(ax, out)), out, float(np.linalg.norm(SHEATH_B - SHEATH_A))


BLADE_W, BLADE_T = .108, .0170


def carrier():
    """what holds the great sword on the back: a leather spine with two open brackets; the blade lies in them and lifts straight out"""
    ax, side, out, L = _line()
    at = lambda d, z=0.0: SHEATH_A + ax * d + out * z
    g = Geo()
    base = -(BLADE_T + .004)                                                  # the inner face of the blade
    P = np.array([at(d, base - .030) for d in np.linspace(.470, 1.110, 9)])
    g.merge(sweep(P, out, [(.040, -.012), (.040, .012), (-.040, .012), (-.040, -.012)], 'leather_dk'))
    for d, deep in ((.545, .125), (1.030, .135)):
        f = Frame(at(d, base - .020), out, -ax)
        g.merge(pad(rounded_rect(2 * BLADE_W + .050, .074, .012, 2), .020, .006, 'leather', f, True, 2))
        for s in (1, -1):                                                     # the lips beside the blade's edges
            e = f.shift(s * (BLADE_W + .016), 0, .012)
            g.merge(pad(rounded_rect(.020, .066, .006, 2), .046, .005, 'leather_dk', e, True, 2))
            g.merge(rivet(e.shift(0, .018, .046), .0062, .004, 'gilt'))
            g.merge(rivet(e.shift(0, -.018, .046), .0062, .004, 'gilt'))
        b = Frame(at(d, base - .022 - deep), out, -ax)                        # down to the coat
        g.merge(pad(rounded_rect(.105, .092, .014, 2), deep, .004, 'leather_dk', b, True, 1))
        b = Frame(at(d, base - .022 - deep), out, -ax)                        # a broad pad that lies on the back / on the belts
        g.merge(pad(rounded_rect(.215, .150, .030, 3), deep * .62, .012, 'leather', b, True, 2))
    return g


def sword():
    """a great sword for one hand, in its own axes: the middle of the hand at the origin, blade +y, width x"""
    _, _, _, L = _line()
    out, Y, X = np.array([0, 0, 1.0]), np.array([0, 1.0, 0]), np.array([1.0, 0, 0])
    P = lambda d0, d1, n: np.array([Y * (d - SWORD_ORIGIN) for d in np.linspace(d0, d1, n)])
    g = Geo()
    n = 17
    g.merge(sweep(P(.062, .318, n), out, tube_profile(.0265, 8, .0235), 'leather_dk', scale=lambda q: (1 + .07 * math.cos(q * (n - 1) * math.pi),) * 2))
    for d in (.074, .190, .306):
        g.merge(sweep(P(d - .007, d + .007, 2), out, tube_profile(.0305, 8, .0275), 'gilt'))
    k = np.linspace(0, 2 * math.pi, 13)[:-1]                                    # a disc pommel with a blue centre
    for s in (1, -1):
        f = Frame(Y * (.036 - SWORD_ORIGIN), (0, 0, s))
        g.merge(pad(np.stack([np.cos(k), np.sin(k)], 1) * .044, .022, .008, 'gilt', f, False, 2))
        g.merge(rivet(f.shift(0, 0, .021), .017, .007, 'blue', 9))
    # guard: a block and two heavy arms that sweep toward the blade, their ends flared
    c = Y * (SWORD_GUARD - SWORD_ORIGIN)
    g.merge(sweep(P(SWORD_GUARD - .036, SWORD_GUARD + .070, 3), out, GA._blade_sec(.052, .034), 'gilt', scale=lambda q: (1 - .45 * q * q, 1 - .2 * q)))
    gp = catmull([c - X * .205 + Y * .058, c - X * .120 + Y * .006, c, c + X * .120 + Y * .006, c + X * .205 + Y * .058], 13)
    g.merge(sweep(gp, out, [(.026, 0), (.017, .024), (-.017, .024), (-.026, 0), (-.017, -.024), (.017, -.024)], 'gilt',
                  scale=lambda q: (.80 + .55 * abs(2 * q - 1) ** 3, 1 - .30 * abs(2 * q - 1))))
    for s in (1, -1):
        g.merge(pad([(.020, 0), (0, .030), (-.020, 0), (0, -.030)], .008, .003, 'blue', Frame(c + out * s * .032, (0, 0, s)), False, 1))
    end = L
    ds = [SWORD_GUARD + .006, .50, .85, 1.20, 1.50, end - .150, end - .055, end]
    w = [BLADE_W * q for q in (.86, 1.0, .985, .965, .945, .915, .50, .02)]
    t = [BLADE_T * q for q in (1, 1, .96, .90, .84, .78, .60, .08)]
    blade = [(1, 0), (.72, .62), (.30, 1), (.21, .52), (-.21, .52), (-.30, 1), (-.72, .62), (-1, 0), (-.72, -.62), (-.30, -1), (-.21, -.52), (.21, -.52), (.30, -1), (.72, -.62)]
    q = np.linspace(0, 1, len(ds))
    g.merge(sweep(np.array([Y * (d - SWORD_ORIGIN) for d in ds]), out, blade, 'blade', flat=True, scale=lambda u: (float(np.interp(u, q, w)), float(np.interp(u, q, t)))))
    return g


SHIELD_OUT = .150                             # the shield's face stands this far in front of the holding hand


def shield():
    """the tall shield, its middle at the origin (the holding hand), its face +z, up +y: a peak on top, hollow shoulders, long sides
    that meet in a point; a thick brass rim, a navy face with the brass emblem"""
    bend = lambda V: V + np.stack([0 * V[:, 0], 0 * V[:, 0], SHIELD_OUT - .52 * V[:, 0] ** 2 - .05 * V[:, 1] ** 2], 1)
    half = np.vstack([catmull([(0, .610), (.052, .495), (.150, .405), (.335, .372)], 8), catmull([(.346, .352), (.338, .100), (.290, -.140), (.185, -.390), (0, -.600)], 13)])
    o = np.vstack([half, (half[1:-1] * [-1, 1])[::-1]])[::-1]                    # counter-clockwise seen from +z
    n = len(o)
    g = Geo()
    # rings from the back edge over the rim to the middle of the face
    rings = [(inset(o, .010), -.020, 'gilt'), (o, -.010, 'gilt'), (o, .012, 'gilt'), (inset(o, .010), .024, 'gilt'), (inset(o, .054), .024, 'gilt'), (inset(o, .062), .010, 'gilt')]
    base = inset(o, .062)
    c = np.array([0, .02])
    rings += [(c + (base - c) * k, .010 + .010 * (1 - k), 'field') for k in (.78, .54, .28)]
    V = np.vstack([np.c_[r, np.full(n, z)] for r, z, _ in rings] + [[[c[0], c[1], .021]]])
    F, M, U = [], [], []
    per = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([o, o[:1]]), axis=0), axis=1))]
    dist = np.r_[0, np.cumsum([abs(rings[i + 1][1] - rings[i][1]) + np.linalg.norm(rings[i + 1][0] - rings[i][0], axis=1).mean() for i in range(len(rings) - 1)])]
    for i in range(len(rings) - 1):
        for j in range(n):
            q = [i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]
            F.append(q)
            M.append(rings[i + 1][2])
            U.append([(V[a][0] + 80, V[a][1]) for a in q] if rings[i + 1][2] == 'field' else [(per[j], dist[i] + 70), (per[j + 1], dist[i] + 70), (per[j + 1], dist[i + 1] + 70), (per[j], dist[i + 1] + 70)])
    k = (len(rings) - 1) * n
    for j in range(n):
        q = [k + j, k + (j + 1) % n, len(V) - 1]
        F.append(q)
        M.append('field')
        U.append([(V[a][0] + 80, V[a][1]) for a in q])
    g.merge(Geo().add(V, F, M, U))
    # the back: dark leather, a pad and two straps for the arm
    b = inset(o, .010)
    VB = np.vstack([np.c_[c + (b - c) * s, np.full(n, -.020)] for s in (1.0, .5)] + [[[c[0], c[1], -.020]]])
    FB = [[j, n + j, n + (j + 1) % n, (j + 1) % n] for j in range(n)] + [[n + j, 2 * n, n + (j + 1) % n] for j in range(n)]
    g.merge(Geo().add(VB, FB, 'leather_dk', [[(VB[a][0] * .5 + 90, VB[a][1] * .5) for a in f] for f in FB]))
    for y, dz in ((0.0, .078 + SHIELD_OUT - .085),):
        q = catmull([(-.085, y, -.018), (-.070, y, -.018 - dz * .8), (0, y, -.018 - dz), (.070, y, -.018 - dz * .8), (.085, y, -.018)], 9)
        g.merge(sweep(q, norm(q - [0, y, -.018 + .02]), strap_profile(.034, .008), 'leather', edge=True))
    # rivets on the rim, the inner brass line
    mid = inset(o, .032)
    for j in range(0, n, 3):
        g.merge(rivet(Frame((mid[j][0], mid[j][1], .024), (0, 0, 1)), .0070, .004, 'gilt', 6))
    top = lambda poly, z=.013, d=.008, bev=.003: g.merge(pad(np.array(poly, float) if GA._area(np.array(poly, float)) > 0 else np.array(poly, float)[::-1], d, bev, 'gilt', Frame((0, 0, z), (0, 0, 1)), False, 1))
    two = lambda poly, **k: [top([(x * s, y) for x, y in poly], **k) for s in (1, -1)]
    # the emblem: a standing blade, the horns of its guard, two tall wings that curl in below
    top([(0, .335), (.020, .275), (.034, .250), (.020, .215), (.026, .130), (.018, .060), (.024, .000), (.014, -.080), (0, -.215), (-.014, -.080), (-.024, .000), (-.018, .060), (-.026, .130), (-.020, .215), (-.034, .250), (-.020, .275)], z=.017, d=.011)
    two([(.020, .115), (.060, .100), (.085, .130), (.098, .185), (.108, .120), (.092, .066), (.056, .040), (.022, .050)], z=.015)
    two([(.150, .275), (.176, .180), (.182, .080), (.160, -.020), (.118, -.085), (.104, -.150), (.082, -.070), (.036, -.020), (.090, -.028), (.126, .040), (.136, .130)], z=.011)
    two([(.040, .010), (.074, .022), (.058, -.030), (.026, -.060)], z=.015)
    # flourishes from the rim: at the shoulders, low on the sides, in the point
    two([(.262, .318), (.200, .345), (.150, .400), (.176, .340), (.140, .318), (.200, .318), (.236, .280)], z=.008)
    two([(.262, -.080), (.226, -.040), (.236, -.120), (.196, -.130), (.224, -.180), (.226, -.215)], z=.008)
    top([(0, -.250), (.018, -.350), (.070, -.390), (.110, -.330), (.100, -.440), (.030, -.505), (0, -.520), (-.030, -.505), (-.100, -.440), (-.110, -.330), (-.070, -.390), (-.018, -.350)], z=.008)
    return g.map(bend)


def weapons():
    return {'weapon_sword': sword(), 'weapon_shield': shield()}


# ------------------------------------------------------------------------------------------------ hair

def ae(px, py):
    """a point of the front art (sheet pixels) -> (az, el) on the hair's surface"""
    x, y = (px - 458.5) / 184.4, HH.CHIN + (86.8 - py) / 184.4 * 1.04
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


CROWN = (18.0, 72.0)


def hair():
    """short ash-blond curls: every tip turns out; the fringe falls to -x, one long lock to the bridge of the nose, open over the +x brow"""
    HH.style(short=.06)
    L = []
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', CROWN), **k))
    # nape and back, lowest first; they end above the collar
    for i, a in enumerate((-150, -134, -124, 124, 134, 150, 180, -166, 166)):
        add(a, -80 + 6 * (i % 3), .54, .026, .012, .002, .007, .026, bend=.008 * (-1) ** i, side=7 * (-1) ** i)
    for i, a in enumerate((-172, -148, -130, -120, 120, 130, 148, 172)):
        add(a, -56 + 7 * (i % 2), .46, .032, .015, .006, .011, .034, bend=.012 * (-1) ** i, side=9 * (-1) ** i)
    for i, a in enumerate((-160, -138, -118, 118, 138, 160, 184)):
        add(a, -32 + 8 * (i % 2), .34, .034, .017, .013, .014, .054, bend=.015 * (-1) ** i, side=11 * (-1) ** i)
    for i, a in enumerate((-176, -148, -122, 122, 148, 172)):
        add(a, -6 + 9 * (i % 2), .22, .036, .018, .020, .016, .062, bend=-.016 * (-1) ** i, side=12 * (-1) ** i)
    for i, a in enumerate((-162, -130, 130, 160, 190)):
        add(a, 20 + 8 * (i % 2), .10, .036, .018, .026, .016, .062, bend=.016 * (-1) ** i, side=13 * (-1) ** i)
    # over and behind the ears
    for s in (-1, 1):
        add(s * 97, -14, .34, .028, .013, .009, .012, .018, bend=s * .008, side=s * 5)
        add(s * 110, -30, .36, .030, .014, .008, .012, .026, bend=s * .010, side=s * 6)
        add(s * 80, -52, .46, .020, .011, .004, .008, .016, bend=s * .006, side=s * 3)
        add(s * 52, -6, .20, .025, .012, .004, .008, .004, bend=s * .006)
        add(s * 86, 4, .26, .033, .016, .012, .014, .040, bend=s * .010, side=s * 8)
    # before and round the ears: no bare temple in the side view
    for s in (-1, 1):
        add(s * 84, -34, .30, .026, .012, .008, .010, .012, bend=s * .008, side=s * 3)
        add(s * 92, -48, .40, .024, .012, .006, .010, .018, bend=-s * .008, side=s * 4)
    add(-62, -44, .30, .021, .012, .008, .010, .006, bend=-.012)
    add(-72, -52, .24, .022, .012, .010, .011, .024, bend=-.012)
    add(62, -40, .22, .026, .013, .010, .011, .004, bend=.012)
    for s in (-1, 1):
        add(s * 66, -14, .10, .034, .014, .004, .010, .006, bend=s * .010, side=s * 4)
        add(s * 74, 14, .10, .036, .014, .006, .010, .012, bend=s * .012, side=s * 6)
    # the outline of the front view, tip by tip: each curls out and up
    for px, py, s0, wd, fl, b, sd in ((431, 66, .30, .028, .044, -.014, -6), (425, 58, .22, .033, .070, -.016, -9), (425, 47, .16, .035, .074, -.016, -10), (430, 37, .08, .036, .066, -.018, -12), (437, 27, .04, .036, .058, -.020, -12),
                                      (485, 66, .34, .025, .034, .010, 5), (486, 57, .26, .030, .058, .014, 8), (487, 48, .16, .033, .066, .016, 9), (484, 39, .08, .034, .060, .016, 10), (478, 30, .05, .031, .050, .016, 12)):
        add(*ae(px, py), s0, wd, .017, .016, .016, fl, bend=b, side=sd)
    # the fringe, from under to over
    for px, py in ((446, 44), (454, 40), (438, 48), (474, 40), (480, 50)):
        add(*ae(px, py), .10, .030, .010, .001, .006, .002, bend=.006 if px > 458 else -.006)
    add(*ae(479, 65), .04, .028, .016, .012, .013, .010, bend=.022, side=3)      # falls beside the +x eye
    add(*ae(475, 55), .05, .022, .014, .017, .012, .014, bend=.022, side=5)
    add(*ae(441, 61), .06, .031, .018, .012, .014, .018, bend=-.028, side=-5)
    add(*ae(446, 59), .05, .028, .016, .014, .013, .010, bend=-.026, side=-3)
    add(*ae(450, 56), .04, .026, .016, .017, .012, .010, bend=-.024, side=-2)
    add(*ae(456, 68), .02, .029, .018, .015, .013, .006, bend=-.018, side=-1)     # the long lock between the eyes
    add(*ae(461, 61), .03, .021, .014, .014, .012, .005, bend=-.008)
    # the top: big locks swept to -x, a few to +x
    add(*ae(436, 53), .02, .036, .018, .018, .016, .034, bend=-.026, side=-9)
    add(*ae(434, 43), .02, .036, .018, .022, .017, .046, bend=-.024, side=-10)
    add(*ae(482, 42), .02, .032, .017, .022, .016, .040, bend=.020, side=9)
    for a, e, b, sd in ((-104, 40, .012, -12), (-140, 38, .014, -12), (112, 42, -.012, 12), (150, 38, .012, 12), (180, 48, .012, 16), (-60, 52, -.014, -12), (70, 52, .014, 10)):
        add(a, e, .0, .032, .016, .028, .015, .050, bend=b, side=sd)
    g = merged(*L)
    # the thin curls that stand up on the crown
    b0 = HH.surf([CROWN[0]], [CROWN[1]])[0]
    p = lambda px, py, z=0.0: np.array([(px - 458.5) / 184.4, HH.CHIN + (86.8 - py) / 184.4 * 1.04, b0[2] + z])
    for pts, wd in (([b0 + [0, -.006, 0], p(465, 20, .0), p(461, 15, .0), p(456, 13, .0), p(452, 14.5, -.004)], .030), ([b0 + [.006, -.006, -.01], p(470, 21, -.02), p(471, 18, -.02), p(468, 16, -.02), p(465, 16.5, -.02)], .024),
                    ([b0 + [-.02, -.004, .01], p(455, 19, .01), p(446, 18.5, .01), p(439, 20, .0), p(436, 17.5, .0)], .034), ([b0 + [.02, -.004, 0], p(474, 25, .0), p(480, 28, .0), p(484, 28, .0), p(485.5, 26, .0)], .030)):
        pts = [q + [0, .040 * min(1, i / 1.5), .02 * min(1, i)] for i, q in enumerate(pts)]     # clear of the locks under them
        Q = catmull(HH.crown_up(pts), 13)
        T = norm(np.gradient(Q, axis=0))
        N = norm(np.cross(T, [0, 0, 1.0]) + np.array([0, 0, .5]))
        N = N * np.sign(np.sum(N * (Q - HH.CC), 1, keepdims=True))
        g.merge(HH.leaf(Q, N, wd * .8, .010, .9, late=True))
    g.normals = HH.soft_normals(g)
    return g


# ------------------------------------------------------------------------------------------------ all parts

def sleeve_rule(p, P):
    """the wide sleeve and the layers on the shoulder: a little stiffer than the swordsman's, the tiers keep over one another"""
    w = GA.sleeve_rule(p, P)
    c = [b for b in w if b.startswith('cape')][0]
    k = w[c] * .25
    w[c] -= k
    w['shoulder' + c[-1]] += k
    return w


def middle_rule(p, P):
    """the mage's rule, but only the very middle is shared: each front panel goes up with the thigh behind it"""
    w = MG.coat_rule(p, P)
    k = float(smooth(.13, .02, abs(p[0]))) * float(smooth(.0, .10, p[2]))
    for n in ('hip', 'knee', 'clothF', 'clothB'):
        a, b = w.get(n + 'L', 0), w.get(n + 'R', 0)
        if a or b:
            m = (a + b) / 2
            w[n + 'L'], w[n + 'R'] = a + (m - a) * k, b + (m - b) * k
    return w


def thigh(V):
    """the trousers' thigh is slimmer where the coat covers it: a lifted knee stays behind the front panels"""
    k = 1 - .20 * smooth(.70, .88, V[:, 1])
    o = V.copy()
    o[:, 0], o[:, 2] = .150 + (V[:, 0] - .150) * k, (V[:, 2] - .004) * k + .004 - .014 * smooth(.70, .88, V[:, 1])
    return o


SPREAD_Z = (2.06, 1.88)


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.94)
    hh = HH.parts()
    for k in ('skull', 'face', 'ear', 'scalp'):
        out[k] = hh[k]
    hr = hair()
    top = float(hr.V()[:, 1].max())

    def locks(p, P):
        a = float(smooth(top - .085, top - .050, p[1]))
        f = float(smooth(.10, .17, p[2]) * smooth(2.54, 2.40, p[1])) * .50
        b = float(smooth(.03, -.08, p[2]) * smooth(2.52, 2.30, p[1])) * .50
        return {'head': (1 - a) * (1 - f - b), 'ahoge': a, 'hairF': f * (1 - a), 'hairB': b * (1 - a)}
    put('hair', hr, locks, .95)
    tu, ve, sl, co = tunic(), vest(), sleeve(), coat()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', collar(), GA.collar_rule, 1.0)
    put('tunic', tu, lambda p, P: tor(p, P) if p[1] > 1.60 else middle_rule(p, P), .85)
    put('vest', ve, spined(W.torso(.45)), .95)
    put('chest', chest(tu, ve), tor, 1.2)
    put('hood', hood(), AR.hood_rule, .95)
    put('sleeve', sl, sleeve_rule, .95, True)
    put('shoulder', shoulder(sl), sleeve_rule, 1.0, True)
    put('yoke', yoke(ve), spined(W.torso(.45)), 1.0)
    put('clasps', clasps(merged(tu, ve, sl, sl.mirror())), spined(W.torso(.35)), 1.2)
    put('forearm', GA.forearm(), W.arm(), .8, True)
    put('bracer', MG.bracer().map(lambda V: V + [.2711 - MG.SHX, 0, 0]), W.arm(), .95, True)
    put('glove', GA.glove(), GA.hand_rule, 1.1, True)
    put('coat', co, middle_rule, .85)
    base = merged(tu, ve)
    put('belts', belts(base, co), spined(W.torso(.0)), 1.15)
    put('straps', straps(merged(tu, ve, co)), middle_rule, 1.05)
    put('carrier', carrier(), lambda p, P: {'sheath': 1.0}, 1.0)
    put('pants', without(GA.pants_leg(), 'rib').map(thigh), W.leg(), .7, True)
    put('sock', sock(), W.shin_to_foot(), .8, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """narrow grey-blue eyes under straight brows, a firm mouth"""
    FP.IRIS = (0x4a4f55, 0x747b80, 0xa7adae, 0x26292e, 0x15171b)
    FP.BROW, FP.BROW_TH = 0x6d543f, 1.05
    FP.MOUTH, FP.LIP, FP.BLUSH = .92, 1.2, 1.3
    FP.EYE.update(w=27.6, h=11.2, x=26.8, tilt=6.0)
    FP.EXP['neutral'].update(up=.78, lo=.72, slant=1.5, brow=(-3.4, 1.3, -.3), mouth=dict(w=14.2, curve=-.9, open=0))
    # the art: a broader, shorter face than the swordsman's: full cheeks at the mouth, a blunt chin
    HH.WIDTH = [(178, 1.0), (192, .96), (204, .915), (216, .895), (232, .885), (244, .885), (252, .885), (258, .875), (264, .855), (270, .83), (276, .81), (281, .81)]
    HH.RISE = [(222, 0.0), (238, 1.9), (257, 1.9), (266, 1.2), (272, 1.0), (277, .9), (281, .9)]
    FP.NOSE, HH.NOSE = 0.8, 0.6
    FP.style(skin=0xf0b79b, IRIS_R=1.0, IRIS_H=1.1, LASH=1.15, IRIS_UP=1.2)
