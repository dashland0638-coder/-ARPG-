"""CHARACTER-REBUILD-NEXT: the rogue (thief), layer by layer, read off the main design sheet's thief.

Measurements: the sheet's full-body front art, enlarged x4: 723 px per metre, sole at row 1995, head axis at column 640 (the
torso leans to column 565 there). x is image right seen from the front. Side and back are the approved completions
(docs/CHARACTER_DESIGN_SHEETS.md). Body in the rig's rest pose (rig_rogue_sheet: arms straight down).

What differs from the art on purpose: the small opening in the front of the top is closed.
parts(): name -> dict(geo, rule, boost, mirror), the same contract as garment.parts()
"""
import math

import numpy as np

import facepaint as FP
import garment as GA
import headhair as HH
import mats as MA
from garment import body_grid, crease, pouch, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, merged, norm, on_path, pad, ring_loop, rivet, rounded_rect, smooth, strap,
                 strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX, SHY, DY = .205, 2.0265, .025                                          # shoulder joint; arms sit DY higher than the swordsman's
PX = lambda x, y: ((x - 640) / 723, (1995 - y) / 723)

COLOURS = {
    'hoodin': (0x241f20, 0x1b1718, 0x3b3435, None, .92, 0, .25, 'cloth'),
    'black': (0x2f2c2e, 0x232022, 0x55504f, 0x5d574f, .86, 0, .30, 'cloth'),
    'mustard': (0x9a7530, 0x7f5f22, 0xb99a58, 0x5d4a1c, .84, 0, .30, 'cloth'),
    'cargo': (0x3c352e, 0x2e2823, 0x5d574d, 0x6a6252, .86, 0, .32, 'cloth'),
    'pack': (0x4c3a2e, 0x382a22, 0x7a6250, 0x8a7258, .60, 0, .35, 'leather'),
    'glass': (0x3c4754, 0x2b333d, 0x5b6875, None, .12, 0, .0, 'skin'),
    'hair': (0x493a35, 0x251b1a, 0x816e67, None, .60, 0, .5, 'tuft'),
    'hair_dk': (0x3a3231, 0x2e2827, 0x3a3231, None, .75, 0, .0, 'skin'),
    'pants': (0x2c292a, 0x211f20, 0x474344, None, .92, 0, .35, 'cloth'),
    'leather': (0x553c2d, 0x3d2a20, 0x876a50, 0x9c8060, .56, 0, .35, 'leather'),
    'boot_cap': (0x4a3a30, 0x362a23, 0x75604f, None, .48, 0, .30, 'leather'),
    'rubber': (0x4b4038, 0x3a312b, 0x665a50, None, .86, 0, .3, 'leather'),
}
# the bones that hang (three coords): same names and parents as build_next.AUX
AUX_POS = {'capeL': (-.23, 1.90, 0.0), 'capeR': (.23, 1.90, 0.0), 'hood': (.10, 2.00, -.15), 'hairF': (0.0, 2.52, .10), 'hairB': (0.0, 2.42, -.05)}

# y: half width, front z, back z
TORSO = [(2.14, .064, .092, -.032), (2.115, .096, .096, -.050), (2.085, .146, .102, -.070), (2.06, .172, .108, -.082), (2.01, .180, .122, -.098), (1.95, .164, .142, -.106),
         (1.89, .152, .144, -.102), (1.81, .136, .120, -.092), (1.73, .131, .110, -.088), (1.65, .148, .114, -.098), (1.56, .170, .122, -.116),
         (1.45, .192, .130, -.136), (1.34, .206, .138, -.148), (1.22, .214, .142, -.150)]


def torso_skin():
    ys = np.array([2.13, 2.10, 2.07, 2.03, 1.98, 1.93, 1.88, 1.83, 1.78, 1.73, 1.68, 1.62])
    return cloth(body_grid(TORSO, np.arange(180, 540, 12.0), ys), .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))


def top():
    """the short black top: high at the throat, bare shoulders, ends over the ribs"""
    az = np.arange(180, 540, 9.0)
    d = np.minimum(np.abs((az + 180) % 360 - 180), 180)                      # 0 front .. 180 back
    up = np.interp(d, [0, 28, 48, 66, 88, 112, 140, 180], [2.125, 2.115, 2.055, 1.985, 1.945, 1.960, 2.00, 2.02])
    lo = np.interp(d, [0, 40, 90, 180], [1.862, 1.856, 1.850, 1.855])
    v = np.linspace(0, 1, 12)
    y = up[None] * (1 - v[:, None]) + lo[None] * v[:, None]
    a = R(az)[None]
    P = body_grid(TORSO, az, y, .008 + .003 * np.sin(5 * a + 9 * y) * smooth(1.90, 1.97, y))
    g = cloth(P, .007, 'black', wrap=True, inner=1, hem=(0, 0, 1, 1))
    w = Wrap(g)
    s, _, _ = strap(w, [(q, 1.868) for q in range(0, 361, 30)], .022, .004, 'leather_dk', 36, .001)
    g.merge(s)
    return g


def arm_skin():
    """+x bare shoulder and upper arm: one form from inside the chest, over the shoulder, down into the wide sleeve"""
    pts = [(.085, 2.030, .004), (.130, 2.042, .003), (.172, 2.036, .002), (.200, 2.008, .001), (.208, 1.960, .000), (.206, 1.89, .000), (.205, 1.75, .000), (.205, 1.64, .000)]
    rad = [.040, .046, .0525, .0565, .0550, .0450, .0380, .0360]    # under the sleeve it only has to be there
    P = catmull(pts, 25)
    q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(pts), axis=0), axis=1))]
    return sweep(P, (0, 0, 1), tube_profile(1.0, 22), 'skin', cap=False, scale=lambda t: (float(np.interp(t * q[-1], q, rad)),) * 2)


def collar():
    """the black stand collar with its short zip and the two throat tabs"""
    az = np.arange(180, 540, 12.0)
    v = np.linspace(0, 1, 7)
    c = np.cos(R(az))
    P = np.zeros((7, len(az), 3))
    for i, t in enumerate(v):
        y = (2.212 - .008 * c) * (1 - t) + (2.064 - .022 * c) * t
        r = np.interp(t, [0, .5, 1], [.079, .078, .100])
        P[i] = np.stack([r * np.sin(R(az)), y, .042 + r * 1.02 * c], -1)
    g = cloth(P, .009, 'black', wrap=True, inner=3, hem=(0, 0, 1, 0))
    z = lambda y: .042 + float(np.interp(y, [2.09, 2.135, 2.19], [.106, .083, .083]))
    Q = np.array([(.002, y, z(y) - .002) for y in np.linspace(2.198, 2.092, 6)])
    g.merge(sweep(Q, (0, .1, 1), strap_profile(.012, .004), 'brass', edge=False))
    for s in (-1, 1):
        q = catmull([(s * .062, 2.150, .098), (s * .036, 2.122, .127), (s * .010, 2.104, .140)], 6)
        g.merge(sweep(q, norm(q - [0, 2.13, .03]), strap_profile(.024, .005), 'leather_dk', edge=True))
        g.merge(rivet(Frame(q[4] + [0, 0, .004], (0, .1, 1)), .006))
    g.merge(buckle(Frame((0, 2.104, .145), (0, .1, 1)), .030, .030, .0036, prong=False, lift=.002))
    return g


# ------------------------------------------------------------------------------------------------ hood, goggles, hair

HOOD = [(2.684, .012, .050, .024), (2.677, .036, .080, -.002), (2.660, .076, .120, -.034), (2.624, .124, .168, -.078), (2.570, .162, .208, -.112), (2.520, .187, .238, -.134),
        (2.460, .207, .258, -.150), (2.380, .231, .266, -.160), (2.300, .254, .258, -.166), (2.230, .276, .250, -.156), (2.185, .286, .240, -.140),
        (2.100, .250, .200, -.112)]


def hood():
    """the black hood worn up: a bell from the crown to the jaw, its front edge a peak over the brow, down behind to the neck"""
    n, m = 48, 17
    az = np.linspace(0, 360, n, endpoint=False)
    d = np.minimum(az, 360 - az)
    hem = np.interp(d, [0, 7, 16, 32, 50, 66, 82, 96, 112, 140, 180], [2.474, 2.472, 2.458, 2.424, 2.372, 2.296, 2.216, 2.184, 2.176, 2.135, 2.105])
    v = np.linspace(0, 1, m) ** .92
    y = 2.684 * (1 - v[:, None]) + hem[None] * v[:, None]
    P = body_grid(HOOD, np.repeat(az[None], m, 0), y, p=2.05)
    a, V = R(az)[None], v[:, None]
    P = push(P, .010 * smooth(.35, 1, V) * (crease(2.5 * a + 5 * V) - .5) * smooth(25, 60, d)[None]
             + .024 * smooth(.40, .75, V) * (crease(3 * a + 4.5 * V + .4) - .5) * smooth(80, 130, d)[None]
             + .030 * smooth(.55, .8, V) * (crease(9.5 * V + 1.3 * np.cos(a) ** 2) - .5) * smooth(95, 150, d)[None], True)
    P[..., 2] += .010 * np.exp(-(d / 22) ** 2)[None] * smooth(.7, 1, V)        # the peak stands forward
    g = cloth(P, .012, 'black', 'hoodin', wrap=True, inner='full', hem=(0, 0, 0, 1))
    g.merge(GA._cap_end(P[0][::-1], (0, 2.6865, .037), 'black'))
    # the rolled edge
    e = np.r_[P[-1], P[-1][:1]]
    c = np.array([0, 2.33, .03])
    g.merge(sweep(e, norm(e - c), tube_profile(.0062, 6), 'black', cap=False))
    g.P = P
    return g


def goggles(hd):
    """round-cornered goggles pushed up on the hood, on a leather strap round it"""
    w = Wrap(hd, 0, .045)
    g, P, N = strap(w, [(a, 2.545 - .055 * float(smooth(40, 110, min(a, 360 - a))) - .010 * float(smooth(110, 180, min(a, 360 - a))))
                        for a in range(0, 361, 20)], .034, .006, 'leather', 48, .002)
    for a in (62, 298):
        g.merge(buckle(on_path(P, N, a / 360, .004), .034, .044, .0042))
    fr = []
    for s in (-1, 1):
        f0 = w.frame(29 * s % 360, 2.560, .006)
        n = norm(f0.n + np.array([-.22 * s, -.10, .25]))
        f = Frame(f0.o + n * .010, n, roll=-.20 * s)
        fr.append(f)
        o = np.array([(-.068, .010), (-.054, -.040), (-.014, -.056), (.034, -.052), (.066, -.022), (.070, .020), (.050, .050), (.010, .058), (-.034, .054), (-.060, .038)])
        o = o * [1, .84]
        o = o if s > 0 else (o * [-1, 1])[::-1]
        o = catmull(np.vstack([o, o[:1]]), 25)[:-1]
        area = GA._area(o)
        o = o if area > 0 else o[::-1]
        g.merge(pad(o * 1.10, .020, .006, 'leather', f, True, 2))              # the leather cup
        g.merge(ring_loop(o * 1.03, .0110, 'leather', f, .022, ry=.0100, n=7))
        g.merge(ring_loop(o * .96, .0042, 'brass', f, .030, n=5))
        g.merge(pad(o * .93, .008, .004, 'glass', f.shift(0, 0, .018), False, 2, bulge=.010))
        for t in (0, 6, 12, 18):
            p = o[t] * 1.03
            g.merge(rivet(f.shift(p[0], p[1], .031), .0048, .003))
    a, b = fr
    p, q = (a, b) if a.o[0] < b.o[0] else (b, a)
    mid = (p.at(.066, .010, .020) + q.at(-.066, .010, .020)) / 2 + [0, .004, .012]
    g.merge(sweep(catmull([p.at(.058, .008, .018), mid, q.at(-.058, .008, .018)], 9), (0, .3, 1), strap_profile(.024, .009), 'leather'))
    return g


def ae(px, py):
    """a point of the front art -> (az, el) on the hair's surface"""
    x, y = PX(px, py)
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


def hair(hd):
    """what the hood leaves open: the fringe parted beside the nose, long locks down both sides to the jaw and below it"""
    HH.style(vol=.004, curl=1.05)
    L = []
    top = (4.0, 80.0)
    add = lambda *a, **k: L.append(HH.lock(*a, start=top, **k))
    # under layer: closes the sides between face and hood
    for s in (-1, 1):
        for a, e, wd in ((66, -40, .030), (80, -62, .034), (96, -84, .036), (112, -96, .036), (130, -98, .038), (150, -96, .038), (172, -94, .038)):
            add(s * a, e, .30, wd, .014, .002, .008, .012, side=s * 3, bend=.006 * s)
    # long side locks, tips below the jaw, swinging out a little
    for x, y, wd, fl, bd in ((500, 452, .030, .040, -.012), (482, 398, .025, .046, -.010), (540, 440, .026, .022, -.010), (566, 462, .026, .016, -.006),
                             (524, 330, .024, .030, -.012), (742, 402, .025, .030, .010), (716, 456, .027, .014, .008), (764, 366, .024, .034, .012),
                             (752, 450, .028, .034, .010), (734, 310, .022, .018, .010)):
        a, e = ae(x, y)
        a = a if abs(a) < 80 else math.copysign(80, a)
        add(a, e, .16, wd * 1.05, .015, .011, .014, fl * 1.9, bend=bd, side=5 * (1 if a > 0 else -1))
    # over the temples and cheeks: the face is framed on both sides
    for x, y, wd, bd, sd in ((556, 372, .030, -.016, -4), (572, 338, .024, -.014, -2), (728, 366, .028, .014, 4), (712, 340, .024, .012, 2),
                             (536, 440, .030, -.012, -5), (734, 440, .030, .012, 5)):
        add(*ae(x, y), .14, wd, .016, .010, .012, .018, bend=bd, side=sd)
    # fringe
    for x, y, wd, bd, fl, lf in ((632, 316, .034, -.010, .006, .014), (604, 290, .031, -.018, .006, .012), (574, 296, .031, -.026, .010, .012), (546, 332, .031, -.030, .014, .012),
                                 (660, 286, .026, .012, .008, .015), (690, 272, .026, .024, .012, .015), (716, 298, .026, .028, .014, .014), (640, 262, .030, .004, .006, .018)):
        add(*ae(x, y), .34, wd, .015, lf - .004, .010, fl, bend=bd)
    g = merged(*L)
    # under the hood: nothing reaches its cloth
    w = Wrap(hd, 0, .045)

    def tuck(V):
        V = V.copy()
        for i, p in enumerate(V):
            q = p - w.c
            r_ = math.hypot(q[0], q[2])
            lim = w.radius(math.degrees(math.atan2(q[0], q[2])), min(p[1], 2.655), 9.0) - .020 - .05 * max(0.0, p[1] - 2.60)
            if r_ > lim > 0:
                V[i, 0], V[i, 2] = w.c[0] + q[0] * lim / r_, w.c[2] + q[2] * lim / r_
        return V
    g.map(tuck)
    g.normals = HH.soft_normals(g)
    return g


# ------------------------------------------------------------------------------------------------ harness, jacket, pack

def _ring(f, r, t=.0050, mat='brass'):
    return ring_loop(rounded_rect(2 * r, 2 * r, r * .999, 4), t, mat, f, .004)


def harness(under):
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    ctr = (0.0, 1.945)
    top_end = {}
    for s in (-1, 1):
        u = GA._unwrap([fx(s * .012, 1.955), fx(s * .050, 2.010), fx(s * .088, 2.062), fx(s * .104, 2.092)])
        q, P, N = strap(w, u, .030, .007, 'leather', 14, .003)
        g.merge(q)
        top_end[s] = np.array(P[-1])
        g.merge(buckle(on_path(P, N, .74, .005), .030, .042, .0042))
        for t in (.28, .42):
            g.merge(rivet(on_path(P, N, t, .007), .0045))
        u = GA._unwrap([fx(s * .012, 1.935), fx(s * .062, 1.885), fx(s * .108, 1.835), (s * 66 % 360, 1.76), (s * 60 % 360, 1.665)])
        q, P, N = strap(w, u, .030, .007, 'leather', 22, .003)
        g.merge(q)
        g.merge(buckle(on_path(P, N, .46, .005), .030, .042, .0042))
        for t in (.16, .30, .66, .80):
            g.merge(rivet(on_path(P, N, t, .007), .0045))
        # behind: from the shoulder to the middle of the back
        q, B, N = strap(w, GA._unwrap([(180 - s * 34, 2.06), (180 - s * 22, 1.99), (180 - s * 2, 1.91)]), .030, .007, 'leather', 10, .003)
        g.merge(q)
        a, b = top_end[s], B[0]
        q = catmull([a + [0, .004, .004], a + [0, .015, -.022], (a + b) / 2 + [0, .032, 0], b + [0, .018, .010], b + [0, -.004, -.006]], 14)
        g.merge(sweep(q, norm(q - [q[:, 0].mean() * .7, 1.98, 0]), strap_profile(.030, .007), 'leather', edge=True))
    g.merge(_ring(w.frame(w.az_of(*ctr), ctr[1], .008), .021))
    g.merge(_ring(w.frame(180, 1.905, .008), .019))
    return g


def sleeve():
    """+x: the jacket has slipped to the upper arm: a gathered edge under the bare shoulder, falling to a wide bell"""
    rows = [  # y, cx, half width x, half depth z, cz
        (2.000, .232, .078, .088, .000), (1.980, .240, .094, .108, .000), (1.940, .250, .106, .122, .000), (1.860, .264, .114, .132, .002),
        (1.760, .280, .126, .146, .004), (1.650, .296, .142, .164, .008), (1.560, .308, .156, .180, .012), (1.510, .312, .161, .186, .013)]
    yy = np.array([2.000, 1.988, 1.970, 1.945, 1.915, 1.88, 1.84, 1.80, 1.755, 1.71, 1.67, 1.63, 1.59, 1.56, 1.535, 1.51])
    from geo import interp
    t = interp(rows, yy)
    az = np.arange(0, 360, 12.0)
    a = R(az)
    v = np.linspace(0, 1, len(yy))
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, rz, cz) in enumerate(t):
        x, z = se_ring(az, rx, cz + rz, cz - rz, cx, cz, 2.15)
        k = float(smooth(1.80, 1.51, yy[i]))
        q = float(smooth(1.93, 2.0, yy[i]))
        y = yy[i] + k * (.022 * np.cos(a) - .020 * np.sin(a) + .010 * np.sin(3 * a + .6)) + q * (-.030 * np.sin(a) - .012 * np.cos(a))
        P[i] = np.stack([x, y, z], -1)
    A, V = a[None], v[:, None]
    low = smooth(.25, 1.0, V)
    d = .024 * low * (crease(2.5 * A + 1.4 * V + .4) - .6) + .012 * low * (crease(3.5 * A - 2.4 * V) - .6)
    d = d + .014 * smooth(.08, .3, V) * smooth(.85, .5, V) * (crease(1.5 * A - 10 * V + .8) - .5)
    P = push(P, d, True)
    lim = .146 + .008 * smooth(1.85, 1.52, yy)[:, None] - .060 * smooth(-.03, -.10, P[..., 2])
    x = P[..., 0]
    P[..., 0] = np.where(x < lim, lim - (lim - x) * .22, x)
    g = cloth(P, .016, 'mustard', 'black', wrap=True, inner=6, hem=(0, 0, 1, 1))
    g.P = P
    return g


def yoke(sl):
    """+x: the black shoulder of the jacket lying over the top of the sleeve, the black stripes and the front placket"""
    w = GA.SleeveWrap(sl.P)
    g = Geo()

    def plate(az0, az1, y0, y1, off, mat, th=.008, n=9, m=6, curl=0.0):
        u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
        az = np.broadcast_to(az0 + (az1 - az0) * u, (m, n))
        a, b = (np.interp(u, *np.array(q, float).T) if isinstance(q, list) else np.full(n, float(q)) for q in (y0, y1))
        y = a[None] * (1 - v[:, None]) + b[None] * v[:, None]
        return cloth(w.grid(az, y, off + curl * v[:, None] ** 2), th, mat, inner=2)
    g.merge(plate(-28, 200, 1.982, [(0, 1.905), (.25, 1.868), (.45, 1.815), (.6, 1.850), (1, 1.800)], .009, 'black', n=20, m=8, curl=.010))
    g.merge(plate(40, 53, 1.85, 1.530, .0075, 'black', .006, 4, 11))         # sewn stripe, front outside
    g.merge(plate(118, 131, 1.85, 1.530, .0075, 'black', .006, 4, 11))
    g.merge(plate(2, 26, [(0, 1.70), (1, 1.735)], [(0, 1.690), (.5, 1.640), (1, 1.700)], .0075, 'black', .006, 5, 5))
    # the front placket: a black band with tan tabs down the open edge
    ys = np.linspace(1.945, 1.560, 12)
    P = np.array([w.point(-24, y, .004) for y in ys])
    N = np.array([w.normal(-24, y) for y in ys])
    g.merge(sweep(P, N, strap_profile(.040, .009), 'black', edge=True))
    f = on_path(P, N, .06, .009)
    g.merge(pad([(-.045, .015), (-.045, -.015), (.012, -.018), (.030, 0), (.012, .018)], .007, .003, 'leather', f))
    g.merge(buckle(f.shift(-.006, 0, .004), .030, .040, .0042))
    return g


def jacket_back():
    """the back of the slipped jacket hanging between the arms, black collar rolled over its upper edge"""
    n, m = 25, 11
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    az = 84 + (276 - 84) * u
    mid = np.sin(np.pi * u) ** 1.5
    y = (1.955 - .045 * mid)[None] * (1 - v[:, None]) + (1.605 - .040 * mid)[None] * v[:, None]
    A = np.broadcast_to(az, y.shape)
    P = body_grid(TORSO, A, y, .052 + .014 * mid[None] + .052 * v[:, None])
    P = push(P, .012 * smooth(.2, 1, v)[:, None] * (crease(4 * R(A) + 2 * v[:, None]) - .5))
    g = cloth(P, .010, 'mustard', 'black', inner=3, hem=(1, 1, 0, 1))
    # collar roll
    rows = []
    for o, dy in ((-.012, -.030), (.002, .020), (.022, .032), (.040, .012), (.044, -.030), (.040, -.085)):
        rows.append(body_grid(TORSO, az, np.array([1.955 - .045 * mid + dy, 1.935 - .045 * mid + dy]), .034 + .030 * mid[None] + o)[0])
    Q = np.array(rows).transpose(1, 0, 2)
    Q = np.array([catmull(q, 11) for q in Q]).transpose(1, 0, 2)
    g.merge(cloth(push(Q, .006 * np.sin(9 * R(az))[None] * np.linspace(0, 1, 11)[:, None]), .009, 'black', inner=2))
    return g


def pack():
    """one round leather pack behind the left shoulder: black lid, one strap, two buckled closures"""
    f = Frame((.235, 1.850, -.176), (.30, .06, -1.0), roll=.12)
    g = Geo()
    o = rounded_rect(.330, .400, .115, 5)
    body = pad(o, .175, .070, 'pack', None, True, 5, bulge=.012)
    V = body.V()
    k = np.clip(V[:, 2] / .175, 0, 1)
    V[:, 0] *= 1 + .07 * k * smooth(.2, -.2, V[:, 1])
    V[:, 1] -= .020 * k ** 2
    V += .006 * (np.sin(17 * V[:, :1] + 11 * V[:, 1:2]) * k[:, None]) * [0, 0, 1]
    g.merge(body.set_v(V))
    g.merge(ring_loop(o * 1.01, .0062, 'leather_dk', Frame((0, 0, 0), (0, 0, 1)), .095, n=5))
    # lid
    n = 13
    u = np.linspace(-1, 1, n)
    prof = [(.150, -.004), (.196, .010), (.212, .055), (.208, .115), (.178, .165), (.110, .192), (.040, .200), (-.015, .202)]
    P = np.array([np.stack([u * (.168 - .004 * i), y - (.055 * np.abs(u) ** 2.6 * (.4 + i / 8)) - (.018 * (1 - np.abs(u) ** 2) if i == 7 else 0), z - .055 * np.abs(u) ** 4 * (i > 1)], -1)
                  for i, (y, z) in enumerate(prof)])
    g.merge(cloth(P, .010, 'black', 'pack', inner=2, hem=(1, 1, 0, 1)))
    for s in (-.075, .075):
        q = catmull([(s, .110, .197), (s, .020, .209), (s, -.070, .196), (s, -.130, .182)], 9)
        g.merge(sweep(q, (0, 0, 1), strap_profile(.030, .007), 'leather', edge=True))
        g.merge(buckle(Frame((s, -.030, .206), (0, -.1, 1), (1, 0, 0)), .036, .044, .0042))
    g.merge(pad(rounded_rect(.170, .110, .022, 3), .040, .014, 'pack', Frame((0, -.115, .165), (0, -.12, 1)), False, 3))
    g.map(f.map)
    # the strap over the left shoulder, down the front edge and back under the arm
    q = catmull([(.178, 1.960, -.215), (.160, 2.030, -.165), (.135, 2.078, -.095), (.116, 2.098, -.030), (.110, 2.090, .032), (.118, 2.050, .092), (.140, 1.985, .128), (.156, 1.90, .100)], 26)
    c = np.array([.10, 1.98, 0.0])
    g.merge(sweep(q, norm(q - c), strap_profile(.036, .009), 'leather', edge=True))
    return g


# ------------------------------------------------------------------------------------------------ belts, trousers

HIPS = [(1.745, .136, .122, -.098), (1.70, .142, .126, -.104), (1.63, .162, .132, -.118), (1.55, .188, .142, -.138), (1.45, .212, .152, -.158),
        (1.40, .205, .150, -.158), (1.36, .180, .138, -.146), (1.26, .150, .115, -.120)]


def hips():
    """high-waisted black trousers: the waistband and the pleated seat"""
    ys = np.array([1.742, 1.70, 1.65, 1.60, 1.55, 1.49, 1.42, 1.35, 1.30, 1.26])
    az = np.arange(180, 540, 9.0)
    a, y = R(az)[None], ys[:, None]
    P = body_grid(HIPS, az, ys)
    P = push(P, .006 * smooth(1.66, 1.45, y) * (crease(6 * a + 2 * y) - .5), True)
    g = cloth(P, .008, 'pants', wrap=True, inner=1, hem=(0, 0, 1, 0))
    w = Wrap(g)
    s, P2, N = strap(w, [(q, 1.722) for q in range(0, 361, 30)], .040, .004, 'pants', 36, .001)
    g.merge(s)
    g.merge(rivet(w.frame(0, 1.722, .004), .010, .005))
    return g


def legs():
    """+x: wide balloon trousers gathered under the knee"""
    from geo import interp
    rows = [(1.50, .102, .092, .118, -.112), (1.455, .110, .108, .146, -.144), (1.40, .115, .118, .160, -.160), (1.34, .122, .130, .167, -.166), (1.22, .138, .146, .172, -.168), (1.06, .160, .162, .178, -.174),
            (.90, .180, .172, .182, -.178), (.76, .192, .181, .188, -.184), (.66, .197, .186, .193, -.190), (.595, .196, .176, .184, -.178),
            (.545, .190, .146, .154, -.146), (.510, .180, .106, .114, -.104)]
    ys = np.array([1.50, 1.455, 1.415, 1.37, 1.30, 1.22, 1.13, 1.04, .96, .88, .81, .75, .70, .655, .62, .588, .562, .538, .520, .507])
    t = interp(rows, ys)
    az = np.arange(0, 360, 12.0)
    P = np.zeros((len(ys), len(az), 3))
    for i, (cx, rx, zf, zb) in enumerate(t):
        x, z = se_ring(az, rx, zf, zb, cx, .004, 2.25)
        P[i] = np.stack([x, np.full(len(az), ys[i]), z], -1)
    Y, A = ys[:, None], R(az)[None]
    lo = smooth(.95, .62, Y)
    d = lo * smooth(.51, .56, Y) * (.020 * crease(2.5 * A + 13 * Y) - .010 + .014 * crease(3 * A - 21 * Y + 1) - .007 + .010 * np.sin(3 * A + 50 * Y))
    d += .020 * smooth(1.40, 1.15, Y) * smooth(.62, .85, Y) * (crease(2 * A + 5 * Y) - .5) + .010 * smooth(1.38, 1.2, Y) * smooth(.7, 1.0, Y) * (crease(3.5 * A - 9 * Y + 1) - .5)
    d += smooth(.555, .512, Y) * .006 * np.sin(14 * A)
    P = push(P, d, True)
    P[..., 1] -= .026 * smooth(.78, .62, Y) * smooth(.515, .57, Y) * (.5 + .5 * np.sin(3 * A + 1.0))
    P[..., 0] = np.maximum(P[..., 0], -.004 + .010 * smooth(1.05, .85, Y))
    g = cloth(P, .008, 'pants', wrap=True, inner=None, hem=(0, 0, 0, 0))
    body = g
    az = np.arange(0, 360, 7.5)
    rib = np.where(np.arange(48) % 2, .0024, -.0024)
    Q = np.array([np.stack([.177 + (r + rib) * np.sin(R(az)) * .97, np.full(len(az), y), .002 + (r + rib) * 1.05 * np.cos(R(az))], -1)
                  for y, r in ((.524, .100), (.508, .102), (.480, .098), (.448, .097))])
    out = merged(body, cloth(Q, .010, 'pants', wrap=True, inner=2, hem=(0, 0, 0, 1)))
    out.leg = body
    return out


def cargo(f, w, h, d):
    """a big flat pocket with a flap, as on the outside of the thighs"""
    g = Geo()
    b = pad(rounded_rect(w, h, .016, 3), d, .012, 'cargo', None, True, 3, bulge=.006)
    V = b.V()
    k = V[:, 2] / d
    V[:, 2] *= 1 + .35 * smooth(h / 2, -h / 2, V[:, 1]) * (k > .3)
    V[:, 0] *= 1 + .05 * k * smooth(h / 2, -h / 2, V[:, 1])
    g.merge(b.set_v(V))
    u = np.linspace(-1, 1, 9)
    prof = [(h / 2 - .006, -.002), (h / 2 + .010, .006), (h / 2 + .008, d + .004), (h / 2 - .045, d + .014), (h / 2 - .100, d + .020), (h / 2 - .148, d + .022)]
    P = np.array([np.stack([u * (w / 2 + .008), y + .004 * np.sin(5 * u) * (i > 3) - .008 * (1 - u ** 2) * (i == 5), z - .010 * np.abs(u) ** 5 * (i > 1)], -1)
                  for i, (y, z) in enumerate(prof)])
    g.merge(cloth(P, .007, 'cargo', inner=1))
    g.merge(rivet(Frame((0, h / 2 - .128, d + .022), (0, 0, 1)), .009, .005))
    g.merge(sweep(np.array([(0, h * .16, d + .010), (0, -h * .10, d + .016), (0, -h * .44, d + .018)]), (0, 0, 1), strap_profile(.024, .003), 'cargo', edge=True))
    for x in (-w * .40, w * .40):
        g.merge(rivet(Frame((x, -h * .44, d * 1.30), (0, 0, 1)), .0055, .003))
    return g.map(f.map)


def cargos(leg):
    """+x"""
    w = Wrap(leg, .180, .004)
    g = Geo()
    for a, y, wd, h, d in ((46, 1.005, .175, .400, .036), (103, .985, .185, .410, .042)):
        p, q = w.frame(a, y + h * .42, .002).o, w.frame(a, y - h * .42, .002).o     # lies along the leg from top to bottom
        up = norm(p - q)
        o = w.dirs(np.float64(a))
        n = norm(o - up * o.dot(up))
        g.merge(cargo(Frame((p + q) / 2 - n * .010, n, up), wd, h, d))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    dist = lambda a: min(a % 360, 360 - a % 360)
    # from the right hip's top, sloping down to its buckle at the left front
    A = [(-60, 1.655), (-30, 1.625), (-10, 1.595), (12, 1.565), (32, 1.540), (60, 1.545), (110, 1.590), (180, 1.625), (240, 1.650), (300, 1.655)]
    s, P, N = strap(w, A, .056, .011, 'leather', 48, .010)
    g.merge(s)
    f = on_path(P, N, (32 + 60) / 360, .008)
    g.merge(buckle(f, .072, .078, .0070, lift=.007))
    for t in (.17, .19, .30, .34, .38, .55, .62):
        g.merge(rivet(on_path(P, N, t, .011), .0055))
    # crossing it: low on the right hip, its buckle beside the middle, up to the left
    B = [(-62, 1.500), (-36, 1.535), (-16, 1.572), (6, 1.606), (34, 1.640), (70, 1.655), (120, 1.630), (180, 1.580), (240, 1.530), (298, 1.500)]
    s, P, N = strap(w, B, .054, .011, 'leather', 48, .026)
    g.merge(s)
    f = on_path(P, N, (-20 + 62) / 360, .008)
    g.merge(buckle(f, .080, .080, .0072, lift=.007))
    for t in (.03, .06, .20, .23, .26, .48, .56):
        g.merge(rivet(on_path(P, N, t, .011), .0055))
    return g


def hanging(under):
    """the belt's long loose end down the front, with a second buckle and a brass-edged tip"""
    w = Wrap(under)
    ys = np.linspace(1.545, .975, 12)
    P = np.array([[.052 + .012 * (1.545 - y), y, max(.176, w.radius(18, y) * .98 + .02) + .012 + .020 * float(smooth(1.5, 1.0, y))] for y in ys])
    N = np.tile(norm([.10, .05, 1.0]), (12, 1))
    g = sweep(P, N, strap_profile(.078, .009), 'leather', edge=True, scale=lambda t: (.90 + .16 * t, 1))
    g.merge(buckle(on_path(P, N, .42, .006), .066, .092, .0068, lift=.006))
    f = on_path(P, N, .86, .009)
    g.merge(ring_loop([(-.055, -.030), (.040, 0), (-.055, .030)], .0042, 'brass', f, .002))
    g.merge(sweep(np.array([f.at(-.070, -.041), f.at(-.070, .041)]), f.n, strap_profile(.010, .004), 'brass'))
    for t in (.60, .68):
        g.merge(rivet(on_path(P, N, t, .009), .0055))
    # two narrow straps beside the hip pouches; they swing with the leg under them
    for x, y0, y1 in ((-.100, 1.555, 1.235), (.118, 1.550, 1.250)):
        q = np.array([[x * (1 + .10 * t), y0 + (y1 - y0) * t, .178 + .012 * t] for t in np.linspace(0, 1, 7)])
        g.merge(sweep(q, norm([x * 2.4, 0, 1.0]), strap_profile(.028, .006), 'leather', edge=True))
    return g


def pouches(under):
    w = Wrap(under)
    g = Geo()

    def at(a, y, off, roll=0.0):
        f = w.frame(a % 360, y, off, roll)
        return Frame(f.o, norm(f.n * [1, .3, 1]), f.u)
    g.merge(pouch(at(50, 1.455, .034, .05), .165, .225, .066))                 # left hip: the big one
    g.merge(pouch(at(-54, 1.415, .034, -.06), .120, .250, .058))              # right hip: tall
    g.merge(pouch(at(-96, 1.470, .030), .110, .170, .050))
    g.merge(pouch(at(176, 1.440, .030), .170, .150, .058))                     # behind: one across
    return g


# ------------------------------------------------------------------------------------------------ arms and daggers

def forearm():
    """+x: tight black wrap from the elbow, a leather bracer with two straps"""
    c = np.array([SHX, 0, 0.0])
    ys = np.array([1.70, 1.65, 1.60, 1.565, 1.53, 1.50, 1.47, 1.445, 1.42])
    r = np.array([.034, .040, .050, .054, .0535, .052, .050, .0475, .045]) + np.array([0, .0015, -.001, .0015, -.001, .0015, -.001, .001, 0])
    az = np.arange(0, 360, 20.0)
    ring = lambda q, y: np.stack([c[0] + q * np.sin(R(az)) * .95, np.full(len(az), y), q * np.cos(R(az))], -1)
    g = cloth(np.array([ring(q, y) for q, y in zip(r, ys)]), .005, 'black', wrap=True, inner=None, hem=(0, 0, 0, 0))
    azb = np.linspace(-150, 150, 17)
    B = np.array([np.stack([c[0] + q * np.sin(R(azb + 90)), np.full(17, y) + .010 * np.cos(R(azb)) * (y > 1.5), q * np.cos(R(azb + 90))], -1)
                  for y, q in ((1.545, .0625), (1.525, .0600), (1.49, .0580), (1.455, .0555), (1.430, .0555))])
    g.merge(cloth(B, .006, 'leather', inner=1))
    a = np.linspace(0, 360, 19)
    for y, q in ((1.515, .0660), (1.450, .0615)):
        Q = np.stack([c[0] + q * np.sin(R(a)), np.full(19, y), q * np.cos(R(a))], -1)
        N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
        g.merge(sweep(Q, N, strap_profile(.022, .006), 'leather_dk', cap=False, edge=True))
        g.merge(buckle(on_path(Q, N, .20, .004), .024, .032, .0036, prong=False))
    return g


def glove():
    return GA.glove().map(lambda V: V + [SHX - .2711, DY, 0])


def _hilt(g, half, r=.0165):
    Y = np.array([0, 1.0, 0])
    P = np.array([Y * d for d in np.linspace(-half, half, 13)])
    g.merge(sweep(P, (0, 0, 1), tube_profile(r, 8, r * .84), 'grip', scale=lambda q: (1 + .07 * math.cos(q * 12 * math.pi),) * 2))
    pr = [(0, .010), (.008, .021), (.020, .024), (.030, .014)]
    g.merge(sweep(np.array([Y * (-half - d) for d, _ in pr]), (0, 0, 1), tube_profile(1.0, 8), 'brass', scale=lambda q: (pr[int(round(q * 3))][1],) * 2))
    g.merge(sweep(np.array([Y * (half - .004), Y * (half + .012)]), (0, 0, 1), GA._blade_sec(.026, .020), 'brass'))


BLADE = [(1, 0), (.55, .75), (.18, 1), (0, .75), (-.18, 1), (-.55, .75), (-1, 0), (-.55, -.75), (-.18, -1), (0, -.75), (.18, -1), (.55, -.75)]


def _blade(g, pts, w, t):
    q = np.linspace(0, 1, len(pts))
    g.merge(sweep(np.array(pts), (0, 0, 1), BLADE, 'steel', flat=True, scale=lambda u: (float(np.interp(u, q, w)), float(np.interp(u, q, t)))))


def dagger():
    """the long slim dagger (right hand of the art): middle of the grip at the origin, blade +y, width x"""
    g = Geo()
    _hilt(g, .062)
    d = [.070, .110, .200, .330, .450, .530, .575]
    _blade(g, [(0, y, 0) for y in d], [.0175, .0215, .0240, .0225, .0170, .0090, .0012], [.0065, .0066, .0062, .0055, .0045, .0030, .0008])
    return g


def knife():
    """the short curved blade (left hand of the art)"""
    g = Geo()
    _hilt(g, .058)
    d = [.066, .110, .170, .230, .290, .335, .362]
    b = [.000, .002, .006, .013, .023, .034, .042]
    _blade(g, [(x, y, 0) for x, y in zip(b, d)], [.0190, .0235, .0255, .0240, .0185, .0100, .0012], [.0065, .0066, .0062, .0055, .0045, .0030, .0008])
    return g


# ------------------------------------------------------------------------------------------------ all parts

def hood_rule(p, P):
    """on the head; the low back edge lies on the shoulders and lags"""
    b = float(smooth(2.30, 2.12, p[1]) * smooth(.06, -.10, p[2]))
    f = float(smooth(2.42, 2.22, p[1]) * smooth(.0, .16, p[2])) * .25
    return {'head': (1 - b * .75) * (1 - f), 'waist': b * .30, 'hairB': b * .45, 'hairF': (1 - b * .75) * f}


def hair_rule(p, P):
    f = float(smooth(.08, .15, p[2]) * smooth(2.48, 2.30, p[1])) * .40
    b = float(smooth(.08, .0, p[2]) * smooth(2.44, 2.22, p[1])) * .40
    return {'head': 1 - f - b, 'hairF': f, 'hairB': b}


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    el = P['elbow' + s]
    # the wide mouth turns with the forearm, so that the forearm always leaves through it
    e = float(smooth(el[1] + .32, el[1] - .08, p[1])) * .90
    e *= 1 - .46 * float(smooth(-.03, .09, p[2]))                          # the front of the mouth is only pushed up: it rests on the forearm
    k = float(smooth(.20, .10, abs(p[0]))) * .40 * float(smooth(1.72, 1.92, p[1]))
    k = max(k, .75 * float(smooth(.20, .11, abs(p[0]))) * float(smooth(-.03, -.09, p[2])))     # the inner back edge stays with the back
    e *= 1 - .6 * float(smooth(.20, .11, abs(p[0]))) * float(smooth(-.03, -.09, p[2]))
    c = float(smooth(1.88, 1.53, p[1])) * .14
    a = (1 - k) * (1 - c)
    return {'shoulder' + s: (1 - e) * a, 'elbow' + s: e * a, 'waist': k, 'cape' + s: (1 - k) * c}


def back_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(.10, .24, abs(p[0]))) * .55
    b = float(smooth(1.82, 1.56, p[1])) * .45
    return {'waist': (1 - k) * (1 - b), 'spine': (1 - k) * b, 'shoulder' + s: k}


def twin_shape(P):
    """the jacket has slipped further down on the right arm (-x): lower, its outer edge most, and wider at the mouth"""
    P = P.copy()
    dx, y = -P[:, 0] - SHX, P[:, 1]
    r = np.hypot(dx, P[:, 2])
    k = smooth(.066, .080, r) * smooth(1.44, 1.47, y) * (y < 2.06) * smooth(-.125, -.02, dx)          # the edge at the back stays on the jacket's back
    low = smooth(1.95, 1.52, y)
    out = np.clip(dx / .15, -1, 1)
    P[:, 1] -= k * (.034 + .026 * out + .012 * low)
    P[:, 0] -= k * low * .016 * np.clip(out, 0, 1)
    P[:, 2] *= 1 + k * low * .05
    return P


def arm_rule(p, P):
    return W.arm(cap_to_waist=.25)(p, P)


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.925, .865)
    HH.CROWN = (4.0, 80.0)
    # the art's face: a small pointed chin, the cheeks run straight down to it, a short nose, the mouth close under it
    HH.WIDTH = [(178, 1.0), (192, .95), (204, .90), (216, .88), (232, .845), (244, .800), (252, .765), (258, .735), (264, .690), (270, .645), (276, .61), (281, .60)]
    HH.RISE = [(222, 0.0), (238, 6.0), (246, 6.0), (257, 5.6), (266, 4.6), (272, 3.6), (277, 3.0), (281, 2.8)]
    HH.NOSE = .42
    sk, tp, hp, lg = torso_skin(), top(), hips(), legs()
    hd, sl = hood(), sleeve()
    hh = HH.parts()
    for k in ('skull', 'face', 'ear', 'scalp'):
        out[k] = hh[k]
    put('hair', hair(hd), hair_rule, .95)
    put('hood', hd, hood_rule, .85)
    put('goggles', goggles(hd), hood_rule, 1.15)
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', collar(), GA.collar_rule, 1.0)
    put('skin', sk, spined(W.torso(.35)), .8)
    put('arm', arm_skin(), arm_rule, .8, True)
    put('top', tp, spined(W.torso(.35)), .9)
    put('harness', harness(merged(sk, tp)), spined(W.torso(.35)), 1.15)
    put('sleeve', sl, sleeve_rule, .9, True)
    put('yoke', yoke(sl), sleeve_rule, .9, True)
    put('back', jacket_back(), back_rule, .8)
    put('pack', pack(), lambda p, P: {'waist': 1.0} if p[2] > -.13 else {'waist': .5, 'hood': .5}, .8)
    put('forearm', forearm(), W.arm(), .9, True)
    put('glove', glove(), hand_rule, 1.1, True)
    put('hips', hp, spined(W.torso(.0)), .7)
    put('legs', lg, W.leg(), .65, True)
    put('cargo', cargos(lg.leg), W.leg(), .8, True)
    put('belts', belts(hp), spined(W.torso(.0)), 1.1)
    put('hanging', hanging(hp), skirt_rule, 1.1)
    put('pouches', pouches(hp), lambda p, P: {'spine': .4, 'root': .6}, 1.0)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def hand_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(1.428 + DY, 1.392 + DY, p[1]))
    return {'elbow' + s: 1 - k, 'hand' + s: k}


def weapons():
    return {'weapon_dagger': dagger(), 'weapon_knife': knife()}


def face_style():
    """sharp grey-brown eyes a little closed, dark straight brows, a small closed mouth"""
    FP.IRIS = (0x51433f, 0x8a766a, 0xb39d88, 0x211a19, 0x120e0e)
    FP.BROW, FP.BROW_TH = 0x352b29, .78
    FP.MOUTH, FP.LIP, FP.BLUSH = .76, 1.4, 1.6
    FP.EYE.update(w=29.6, h=16.8, x=27.6)
    FP.EXP['neutral'].update(up=.72, lo=.84, slant=.5, brow=(.2, .2, -.3), mouth=dict(w=12.4, curve=.1, open=0))
    FP.NOSE, HH.NOSE = 0.6, 0.45
    FP.style(skin=0xf3baa1, IRIS_R=1.38, IRIS_H=1.14, IRIS_TOP=.74, LASH=1.3, IRIS_UP=1.8)
