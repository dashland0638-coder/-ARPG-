"""CHARACTER-REBUILD-NEXT: the mage, layer by layer, read off the main design sheet's mage (main-pattern-sheet-v4).

Measurements on the front art (178 px per metre in the sheet's own pixels, sole at row 497, body axis at column 1397): chin 2.21,
belt 1.67, tabard tip .57, black pleats .52, the coat's front corners .70 and its long points .38, right sleeve hem 1.42, hat
.98 wide with its fold at 2.72, the staff's stone .49 above the holding hand. +x = image right = the character's left, the hand
with the staff. Side and back are the approved completion (docs/CHARACTER_DESIGN_SHEETS.md): the hat's tip folds back and to the
left, the coat's back is one white cloth lined with violet, longer than in front.
Body in the rig's rest pose (rig_mage_sheet: arms straight down). Boots, stand collar and lowered hood are the shared patterns
(garment.py) in this character's colours; the slim shirt is the archer's block.
parts(): name -> dict(geo, rule, boost, mirror), the same contract as garment.parts()
"""
import math

import numpy as np

import archer as AR
import facepaint as FP
import garment as GA
import headhair as HH
import mats as MA
from garment import body_grid, crease, pouch, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, ring_loop, rivet, rounded_rect,
                 smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX = .2350

COLOURS = {
    'white': (0xb9b0a9, 0xa1978f, 0xd6cec6, 0xa58d62, .86, 0, .30, 'cloth'),
    'trim': (0xc6bdb5, 0xaca299, 0xddd6ce, 0xa58d62, .84, 0, .30, 'cloth'),
    'coat': (0xb9b0a9, 0xa1978f, 0xd6cec6, 0xa58d62, .86, 0, .30, 'cloth'),          # the hood
    'violet': (0x584579, 0x43345f, 0x7a64a0, None, .84, 0, .30, 'cloth'),
    'tabard': (0x72549f, 0x5b4186, 0x9a7ec4, 0xb6924f, .74, 0, .28, 'cloth'),
    'lining': (0x3b3342, 0x2e2834, 0x574d60, None, .90, 0, .30, 'cloth'),
    'dark': (0x322e34, 0x27242a, 0x4e4850, 0x6a5e52, .84, 0, .30, 'cloth'),
    'pleat': (0x2f2b32, 0x242127, 0x49434c, 0x5c5348, .90, 0, .32, 'cloth'),
    'pants': (0x2b272d, 0x211e23, 0x413b43, None, .90, 0, .30, 'cloth'),
    'tan': (0x5d4a3d, 0x493a30, 0x80695a, 0x9a8052, .70, 0, .30, 'leather'),
    'rib': (0x3c3739, 0x2e2a2c, 0x544d4d, None, .92, 0, .5, 'rib'),
    'leather': (0x57453b, 0x41332b, 0x846a58, 0xa98a62, .54, 0, .35, 'leather'),
    'leather_dk': (0x393035, 0x2b2529, 0x5e5054, None, .56, 0, .35, 'leather'),
    'boot_cap': (0x4a3e39, 0x372e2a, 0x72604f, None, .46, 0, .30, 'leather'),
    'hat': (0x3a333f, 0x2d2831, 0x5b5162, 0x7d6b8c, .86, 0, .32, 'cloth'),
    'gem': (0x8a5fd8, 0x6a42bd, 0xc7a8ff, None, .12, 0, .0, 'skin'),
    'gem_lt': (0xb08bf0, 0x8f64dd, 0xe2cfff, None, .10, 0, .0, 'skin'),
    'sapphire': (0x5f6fc8, 0x4454a4, 0x9fb0f0, None, .12, 0, .0, 'skin'),
    'hair': (0x9d90b2, 0x74688c, 0xcfc5dd, None, .58, 0, .5, 'hair'),
    'hair_dk': (0x7a6e92, 0x6c6184, 0x7a6e92, None, .75, 0, .0, 'skin'),
    'wood': (0x54423a, 0x3e302a, 0x7a6354, None, .60, 0, .35, 'leather'),
    'bronze': (0x8f7352, 0x67523a, 0xc4a77c, None, .38, 1, .18, 'metal'),
}
AUX_POS = {'capeL': (-.27, 1.78, 0.0), 'capeR': (.268, 1.60, -.10), 'hood': (0.0, 2.08, -.16), 'hairB': (0.0, 2.36, -.05), 'hairF': (0.0, 2.40, .10), 'ahoge': (.120, 2.690, -.030)}   # ahoge: the hat's fold

# the coat's cone from the belt down; y: half width, front z, back z
CONE = [(1.72, .158, .148, -.112), (1.60, .188, .176, -.140), (1.45, .240, .212, -.196), (1.30, .300, .244, -.258), (1.10, .376, .282, -.334),
        (.90, .444, .314, -.402), (.70, .504, .342, -.462), (.50, .554, .364, -.512), (.30, .592, .380, -.550)]
PLEAT = [(1.70, .152, .142, -.106), (1.58, .178, .166, -.132), (1.42, .208, .192, -.170), (1.25, .240, .214, -.206), (1.05, .276, .236, -.244),
         (.85, .306, .254, -.278), (.65, .332, .268, -.306), (.48, .350, .278, -.326)]


def vest():
    """the coat above the belt: open over the bodice, its edges faced"""
    n, m = 45, 11
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    y = 2.075 * (1 - v) + 1.650 * v
    a0 = np.interp(y, [1.650, 1.80, 1.95, 2.075], [40, 47, 50, 50])
    a1 = np.interp(y, [1.650, 1.80, 1.95, 2.075], [320, 313, 310, 310])
    az = a0[:, None] * (1 - u[None]) + a1[:, None] * u[None]
    P = body_grid(AR.TORSO, az, np.repeat(y[:, None], n, 1), .013 + .006 * np.abs(2 * u[None] - 1) ** 6)
    P = push(P, .008 * smooth(1.90, 1.72, y)[:, None] * (crease(5 * R(az) + 9 * y[:, None]) - .5))
    g = cloth(P, .010, 'white', 'violet', inner=3, hem=(1, 1, 0, 0))
    g.merge(AR.band(P, .034, .0045, 'trim', side='left'))
    g.merge(AR.band(P, .034, .0045, 'trim', side='right'))
    return g


def _panel(az0, az1, top_az, top, bot, off, mat, n, m, lining, fold=.026, freq=4.5, ph=0.0, curl=None, table=CONE, th=.010):
    """a long panel hanging from the belt; bot: [(az, y)] its cut hem; curl(az): how far its hem stands out"""
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    e = v[:, None] ** .8
    az = (top_az[0] * (1 - e) + az0 * e) * (1 - u) + (top_az[1] * (1 - e) + az1 * e) * u
    b = np.interp(az[-1], *np.array(bot, float).T)
    y = top * (1 - v[:, None]) + b[None] * v[:, None]
    d = (off - .010) * smooth(0, .2, v[:, None]) + .010 + (curl(az) if curl else 0) * v[:, None] ** 2.4
    d = d + fold * smooth(.05, .8, v[:, None]) * (1.7 * crease(freq * R(az) + ph + .5 * v[:, None]) - 1.1 + .5 * np.sin(2.3 * freq * R(az) + 2 * ph))
    P = body_grid(table, az, y, d)
    g = cloth(P, th, mat, lining, inner='full', hem=(1, 1, 0, 1))
    g.P = P
    return g


def coat():
    """the white coat below the belt: one cloth, wide open in front, longer behind, points at the sides, lined with violet"""
    g = Geo()
    bump = lambda az: .040 * np.exp(-((az - 98) / 26) ** 2) + .045 * np.exp(-((az - 262) / 26) ** 2)
    hem = [(28, .700), (44, .695), (56, .640), (72, .510), (90, .400), (104, .375), (120, .440), (142, .500), (165, .450), (182, .432), (200, .462),
           (218, .500), (240, .440), (257, .375), (270, .400), (288, .510), (304, .640), (316, .695), (332, .700)]
    c = _panel(31, 329, (26, 334), 1.665, hem, .048, 'white', 67, 17, 'violet', curl=bump, ph=.4)      # one cloth all the way round the back
    g.merge(c)
    g.merge(AR.band(c.P, .030, .0050, 'trim', side='bottom'))
    N = grid_normals(c.P)
    for s, ks in ((1, (1, 2)), (-1, (-2, -3))):
        # the brass corner stitched on each front corner, and the small diamond above it
        o, nn = c.P[-2, ks[1]], N[-2, ks[1]]
        f = Frame(o + nn * .0055, nn)
        g.merge(pad([(x * s, y) for x, y in ((.026, -.010), (.004, .002), (.008, .032), (-.004, .008), (-.030, .010), (-.008, -.006))][::s], .003, .001, 'brass', f, False, 1))
        o, nn = c.P[-5, ks[1] + (2 if s > 0 else -2)], N[-5, ks[1] + (2 if s > 0 else -2)]
        g.merge(pad([(.013, 0), (0, .026), (-.013, 0), (0, -.026)], .003, .001, 'violet', Frame(o + nn * .0045, nn), False, 1))
    # the long point on the right: an embroidered violet field framed in brass
    j = int(np.argmin(np.abs(np.degrees(np.arctan2(c.P[-1, :, 0], c.P[-1, :, 2])) % 360 - 258)))
    for i0, L in ((-3, 1.0),):
        o, nn = c.P[i0, j], N[i0, j]
        f = Frame(o + nn * .006, nn)
        q = np.array([(-.056, .088), (-.060, -.030), (-.010, -.092), (.052, -.040), (.058, .070), (.004, .128)])
        g.merge(pad(q, .004, .0015, 'violet', f, False, 2))
        g.merge(ring_loop(q, .0032, 'brass', f, .004, n=4))
        for e in ([(-.040, .000), (-.012, -.056), (.000, .010), (.020, -.046), (.040, .020)], [(-.030, .050), (.002, .092), (.034, .050)]):
            g.merge(sweep(catmull(np.array([f.at(x, y, .004) for x, y in e]), 10), nn, strap_profile(.0056, .0014), 'brass'))
    return g


def pleats():
    """the black pleated skirt under the coat, to the middle of the shin"""
    ys = np.array([1.70, 1.62, 1.52, 1.40, 1.26, 1.10, .94, .78, .64, .54, .50])
    az = np.arange(0, 360, 6.0)
    A = R(az)[None]
    v = ((1.70 - ys) / 1.20)[:, None]
    y = np.repeat(ys[:, None], len(az), 1) - .045 * v ** 4 * (crease(7.5 * A + .4) - .3)
    far = smooth(46, 78, np.degrees(np.abs((A + math.pi) % (2 * math.pi) - math.pi)))      # under the coat: held in, or it comes through when she turns
    P = push(body_grid(PLEAT, np.repeat(az[None], len(ys), 0), y), .003 + .046 * v ** .8 * (crease(7.5 * A + .4) - .5) * (1 - .6 * far) - .060 * far * smooth(0, .25, v), True)
    return cloth(P, .009, 'pleat', 'lining', wrap=True, inner=5, hem=(0, 0, 0, 1))


def tabard(under):
    """the long violet cloth down the middle, edged and embroidered in brass, and the dark bands at both its sides"""
    g = Geo()
    w = Wrap(under)

    def hang(x0, x1, w0, w1, y0, y1, mat, off, tip, n=7, m=19, th=.006, lining=None):
        u, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)
        P = np.zeros((m, n, 3))
        for i, t in enumerate(v):
            c, h = x0 + (x1 - x0) * t, (w0 + (w1 - w0) * t) / 2
            for j, s in enumerate(u):
                y = y0 + (y1 - y0) * t - tip * (1 - abs(s)) * float(smooth(.75, 1, t))
                x = c + s * h
                a = math.degrees(math.atan2(x, .25))
                r = max(w.radius(a + da, y, .15) * math.cos(R(a + da)) for da in (-7, 0, 7))
                P[i, j] = (x, y, .025 + r + off + .006 * math.sin(3 * t * math.pi) * s)
        z = P[:, :, 2].max(1)                                                  # one flat cloth: it bridges the pleats
        for _ in range(3):
            z[1:-1] = np.maximum(z[1:-1], (z[:-2] + z[2:]) / 2)
        P[:, :, 2] = z[:, None] - 1.1 * (P[:, :, 0] - (x0 + (x1 - x0) * v[:, None])) ** 2
        q = cloth(P, th, mat, lining, inner=2, hem=(1, 1, 0, 1))
        q.P = P
        return q
    t = hang(.012, .020, .100, .236, 1.655, .615, 'tabard', .028, .066, lining='violet')
    g.merge(t)
    N = grid_normals(t.P)
    for side in ('left', 'right'):                                              # brass piping
        j = 0 if side == 'left' else -1
        s = 1 if j == 0 else -1
        q = t.P[1:, j] + N[1:, j] * .006 + [s * .008, 0, 0]
        g.merge(sweep(q, N[1:, j], strap_profile(.0050, .0016), 'brass'))
    q = t.P[-1] + N[-1] * .006 + [0, .009, 0]
    g.merge(sweep(q, N[-1], strap_profile(.0050, .0016), 'brass'))
    f = Frame(t.P[-3, 3] + N[-3, 3] * .0062, N[-3, 3])                          # the chevrons
    for dy, wd in ((.022, .078), (-.014, .084)):
        g.merge(sweep(np.array([f.at(-wd, dy + .036), f.at(-wd * .45, dy + .006), f.at(-.012, dy - .004), f.at(0, dy - .028), f.at(.012, dy - .004), f.at(wd * .45, dy + .006), f.at(wd, dy + .036)]),
                      f.n, strap_profile(.0058, .0015), 'brass'))
    g.merge(pad([(.010, 0), (0, .024), (-.010, 0), (0, -.024)], .003, .001, 'brass', f.shift(0, .052), False, 1))
    f = Frame(t.P[2, 3] + N[2, 3] * .0062, N[2, 3])
    g.merge(sweep(np.array([f.at(-.018, .016), f.at(0, -.016), f.at(.018, .016)]), f.n, strap_profile(.0050, .0014), 'brass'))
    # the dark bands beside it, their studs
    for x0, x1, w0, y1, ys in ((-.092, -.160, .056, .800, (1.50, 1.36, 1.16)), (.114, .190, .056, .900, (1.52, 1.38, 1.24))):
        d = hang(x0, x1, w0, w0 * 1.2, 1.640, y1, 'dark', .016, 0, n=4, m=14)
        g.merge(d)
        Nd = grid_normals(d.P)
        for yy in ys:
            i = int(np.argmin(np.abs(d.P[:, 1, 1] - yy)))
            fr = Frame((d.P[i, 1] + d.P[i, 2]) / 2 + Nd[i, 1] * .006, Nd[i, 1])
            g.merge(pad([(-.013, .016), (-.013, -.006), (0, -.020), (.013, -.006), (.013, .016)], .004, .0014, 'brass', fr, False, 1))
    # the buckled tab low on the left band
    i = int(np.argmin(np.abs(d.P[:, 1, 1] - 1.115)))
    fr = Frame((d.P[i, 1] + d.P[i, 2]) / 2 + Nd[i, 1] * .006, Nd[i, 1])
    g.merge(pad(rounded_rect(.072, .105, .008, 2), .009, .003, 'leather', fr, False, 2))
    g.merge(ring_loop([(-.018, .012), (0, -.022), (.018, .012)], .0030, 'brass', fr.shift(0, -.004, .009), .001, n=4))
    return g


# ------------------------------------------------------------------------------------------------ arms

LINING = []                                   # (the lining's points, the outer cloth's points they follow)


def _sleeve(s):
    """the coat's wide sleeve. s = -1 (right arm): a bell to the wrist. s = +1 (the arm with the staff): the same cut, with a deep
    bag behind the forearm: with the forearm raised it hangs down to the hip"""
    if s < 0:
        rows = [(2.066, .176, .044, .062, -.056), (2.050, .206, .068, .084, -.076), (2.02, .228, .084, .098, -.092), (1.96, .242, .092, .108, -.102), (1.86, .252, .100, .116, -.110),
                (1.74, .270, .122, .140, -.132), (1.62, .288, .150, .170, -.162), (1.54, .298, .168, .190, -.184), (1.48, .304, .178, .200, -.194)]
    else:
        rows = [(2.066, .176, .044, .062, -.056), (2.050, .206, .068, .084, -.076), (2.02, .228, .084, .098, -.092), (1.96, .242, .092, .108, -.102), (1.86, .250, .098, .114, -.112),
                (1.74, .258, .104, .122, -.170), (1.62, .264, .112, .130, -.360), (1.52, .268, .118, .136, -.600), (1.44, .270, .122, .140, -.780)]
    yy = np.array([2.066, 2.050, 2.02, 1.985, 1.94, 1.89, 1.84, 1.79, 1.74, 1.69, 1.64, 1.59, 1.545, 1.50, 1.465, 1.44] if s > 0 else
                  [2.066, 2.050, 2.02, 1.985, 1.94, 1.89, 1.84, 1.79, 1.74, 1.70, 1.66, 1.62, 1.58, 1.54, 1.51, 1.48])
    t = interp(rows, yy)
    az = np.arange(0, 360, 12.0)
    A = R(az)
    v = np.linspace(0, 1, len(yy))[:, None]
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, zf, zb) in enumerate(t):
        x, z = se_ring(az, rx, zf, zb, s * cx, .0, 2.15)
        k = float(smooth(1.8, 1.45, yy[i]))
        far = np.clip((-z - .16) / .34, 0, 1)
        x = s * cx + (x - s * cx) * (1 - .55 * far)                            # the bag is flat
        y = np.full(len(az), yy[i]) + k * (.020 * np.cos(A) - .012 * s * np.sin(A)) + k * .10 * far ** 1.5 * (s > 0)
        P[i] = np.stack([x, y, z], -1)
    d = .024 * smooth(.25, 1, v) * (crease(2.5 * A[None] + 1.4 * v + .4) - .6) + .014 * smooth(.3, .5, v) * smooth(.92, .65, v) * (crease(1.5 * A[None] - 10 * v + .8) - .5)
    P = push(P, d, True)
    lim = .158 + .012 * smooth(1.85, 1.5, yy)[:, None]
    x = P[..., 0] * s
    P[..., 0] = s * np.where((x < lim) & (yy[:, None] < 2.03), lim - (lim - x) * .25, x)
    g = cloth(P, .011, 'white', 'violet' if s > 0 else 'lining', wrap=True, inner=2, hem=(0, 0, 0, 1))
    k = np.linspace(1, 0, 9)[:, None]                                          # the lining: further from the outer cloth the nearer it is to the bending elbow
    L = push(P[-9:], -(.013 + .017 * smooth(0, .6, k)) * np.ones(len(az)), True)
    g.merge(cloth(L, .002, 'violet' if s > 0 else 'lining', wrap=True, flip=True, inner=None, hem=(0, 0, 0, 0)))
    LINING.append((L.reshape(-1, 3), P[-9:].reshape(-1, 3)))
    Q = np.concatenate([P, P[:, :1]], 1)
    g.merge(AR.band(Q, .026, .0050, 'trim', side='bottom'))
    g.P = P
    # shoulder: the dark cap, a white flap with a stud, dark pleats and a second tab under it
    w = GA.SleeveWrap(P)
    I = np.array([1.0, 1.0, 1.0])

    def plate(a0, a1, y0, y1, off, mat, th=.008, n=9, m=5, curl=.0, fold=0.0, taper=0.0):
        u, vv = np.linspace(0, 1, n), np.linspace(0, 1, m)
        a = (a0 + taper * vv[:, None]) * (1 - u) + (a1 - taper * vv[:, None]) * u
        a = a if s > 0 else -a[:, ::-1]
        yg = np.broadcast_to((y0 * (1 - vv) + y1 * vv)[:, None], a.shape)
        o = off + curl * vv[:, None] ** 1.6 + fold * vv[:, None] * np.sin(np.arange(n) * math.pi / 1.0 + .5)[None]
        return cloth(w.grid(a, yg, o), th, mat, None, inner=2)
    g.merge(plate(14, 166, 2.060, 1.950, .010, 'dark', n=15, m=5, curl=.006))
    g.merge(plate(14, 166, 1.990, 1.840, .018, 'trim', n=15, m=7, curl=.060, taper=-6))
    g.merge(plate(22, 158, 1.900, 1.745, .014, 'pleat', n=21, m=7, curl=.058, fold=.008, taper=-3))
    g.merge(plate(34, 146, 1.800, 1.680, .014, 'trim', n=13, m=6, curl=.050, taper=-2))
    for a0, y, sz in ((52, 1.890, .022), (122, 1.890, .022), (66, 1.722, .019), (108, 1.722, .019)):
        a = a0 if s > 0 else -a0
        o, n = w.point(a, y), w.normal(a, y)
        f = Frame(o + n * .060, n)
        g.merge(pad([(-sz, sz), (-sz, -sz * .3), (0, -sz), (sz, -sz * .3), (sz, sz)], .005, .0018, 'brass', f, True, 1))
    return g


def shirt_sleeve():
    """+x: the slim dark sleeve under the coat's, bunched a little over the bracer"""
    c = SHX
    ys = np.array([2.02, 1.96, 1.88, 1.80, 1.72, 1.66, 1.60, 1.56, 1.52, 1.49, 1.47])
    r = np.interp(ys[::-1], [1.47, 1.52, 1.60, 1.72, 1.88, 2.02], [.050, .056, .054, .057, .060, .054])[::-1]
    r = r + np.array([0, 0, .001, -.001, .002, -.002, .003, -.003, .004, -.002, .001])
    az = np.arange(0, 360, 24.0)
    P = np.array([np.stack([c + q * np.sin(R(az)) * .95, np.full(len(az), y), q * np.cos(R(az))], -1) for y, q in zip(ys, r)])
    return cloth(P, .005, 'dark', wrap=True, inner=None, hem=(0, 0, 0, 0))


def bracer():
    """+x: a dark leather bracer with a wide cuff strap over the wrist"""
    c = np.array([SHX, 0, 0.0])
    az = np.arange(0, 360, 20.0)
    ring = lambda q, y: np.stack([c[0] + q * np.sin(R(az)) * .95, np.full(len(az), y), q * np.cos(R(az))], -1)
    g = cloth(np.array([ring(q, y) for y, q in ((1.525, .0600), (1.50, .0590), (1.46, .0565), (1.425, .0540), (1.395, .0535))]), .006, 'leather_dk', wrap=True, inner=1, hem=(0, 0, 0, 1))
    a = np.linspace(0, 360, 21)
    for y, q, wd in ((1.422, .0615, .044), (1.492, .0625, .020)):
        Q = np.stack([c[0] + q * np.sin(R(a)), np.full(21, y), q * np.cos(R(a))], -1)
        N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
        g.merge(sweep(Q, N, strap_profile(wd, .007), 'leather', cap=False, edge=True))
        g.merge(buckle(on_path(Q, N, .20, .005), wd * .75, wd * 1.15, .0036, prong=False))
    return g


# ------------------------------------------------------------------------------------------------ chest, belts, what hangs on them

def bodice(under):
    """over the dark shirt: thin straps that cross under the breastbone, the violet panel below them, the stones"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    # the violet strip between the straps and the belt
    ys = np.linspace(1.825, 1.690, 6)
    P = np.array([[w.frame(w.az_of(x, y), y, .0035).o for x in np.linspace(-.030 - .10 * (y - 1.69), .034 + .10 * (y - 1.69), 5)] for y in ys])
    g.merge(cloth(P, .004, 'violet', inner=None))
    for i, pts in enumerate(([fx(-.132, 2.020), fx(-.060, 1.945), fx(.006, 1.860), fx(.066, 1.770), fx(.090, 1.700)], [fx(.128, 2.020), fx(.058, 1.945), fx(-.006, 1.860), fx(-.066, 1.770), fx(-.090, 1.700)])):
        q, P, N = strap(w, GA._unwrap(pts), .019, .006, 'leather_dk', 18, .004 + .004 * i)
        g.merge(q)
        for t in (.30, .52, .80):
            g.merge(rivet(on_path(P, N, t, .006), .0045))
    q, P, N = strap(w, GA._unwrap([fx(-.138, 2.000), fx(-.070, 2.010), fx(.004, 1.990)]), .022, .006, 'leather', 10, .010)   # the strap to the throat stone
    g.merge(q)

    def stone(x, y, wd, h, mat, off=.012, frame='brass'):
        f = w.frame(w.az_of(x, y), y, off)
        o = np.array([(wd, 0), (wd * .25, h), (-wd * .25, h), (-wd, 0), (0, -h * 1.15)])
        g.merge(pad(o, .012, .006, mat, f, True, 2, bulge=.003))
        g.merge(ring_loop(o * 1.10, .0032, frame, f, .002, n=5))
    f = w.frame(w.az_of(.008, 1.998), 1.998, .016)                              # the throat brooch: a blue stone in petals
    for k in range(6):
        a = k * math.pi / 3
        g.merge(pad([(.012 * math.cos(q) + .014 * math.cos(a), .012 * math.sin(q) + .014 * math.sin(a)) for q in np.linspace(0, 2 * math.pi, 8)[:-1]], .006, .003, 'sapphire', f, True, 1))
    g.merge(rivet(f.shift(0, 0, .004), .009, .007, 'gem_lt', 9))
    stone(.012, 1.925, .030, .024, 'gem')
    stone(.004, 1.772, .024, .040, 'gem_lt', .014)
    # brass clasps at the bottom of the straps
    for s in (-1, 1):
        f = w.frame(w.az_of(s * .092, 1.735), 1.735, .012)
        g.merge(ring_loop([(.010 * math.cos(q), .017 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 11)[:-1]], .0032, 'brass', f, .001, n=5))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    s, P, N = strap(w, [(a, 1.690 + .006 * math.cos(R(a))) for a in range(0, 361, 30)], .058, .011, 'leather', 48, .012)
    g.merge(s)
    f = on_path(P, N, (w.az_of(.030, 1.690) % 360) / 360, .009)
    g.merge(buckle(f, .078, .082, .0068, lift=.007))
    for a in (30, 42, 330, 318, 306, 150, 172, 196, 214):
        g.merge(rivet(on_path(P, N, a / 360, .011), .0052))
    # the slanting belt: high on the left, low on the right hip
    q = [(-70, 1.500), (-46, 1.525), (-20, 1.570), (6, 1.615), (34, 1.650), (70, 1.640), (120, 1.600), (180, 1.560), (240, 1.520), (290, 1.500)]
    s, P, N = strap(w, q, .046, .010, 'leather', 48, .010)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .115, .007), .050, .060, .0054, lift=.006))
    for t in (.05, .08, .17, .20, .23, .40, .52, .66):
        g.merge(rivet(on_path(P, N, t, .010), .0050))
    # the knot's end hanging beside the buckle
    s, P, N = strap(w, [(20, 1.672), (25, 1.600), (28, 1.520)], .030, .007, 'leather_dk', 8, .022)
    g.merge(s)
    return g


def pouches(under):
    w = Wrap(under)
    g = Geo()

    def at(a, y, off, roll=0.0):
        f = w.frame(a % 360, y, off, roll)
        return Frame(f.o, norm(f.n * [1, .25, 1]), f.u)
    # right hip: a flat three-cornered case
    f = at(-62, 1.440, .050, -.16)
    o = np.array([(-.075, .075), (-.070, -.020), (.005, -.085), (.070, -.055), (.075, .075)])
    g.merge(pad(o, .034, .010, 'leather', f, True, 2, bulge=.004))
    g.merge(pad(o * [.94, .62] + [0, .030], .006, .003, 'leather_dk', f.shift(0, 0, .034), False, 1))
    g.merge(ring_loop([(-.014, .012), (0, -.018), (.014, .012)], .0030, 'brass', f.shift(0, -.006, .040), .001, n=4))
    # the slim dark case that hangs on the right thigh
    f = at(-37, 1.130, .054, .03)
    g.merge(pouch(f, .062, .155, .030))
    s, P, N = strap(w, [(-34, 1.500), (-35.5, 1.360), (-37, 1.200)], .022, .006, 'leather_dk', 8, .046)
    g.merge(s)
    g.merge(pouch(at(62, 1.500, .052, .08), .110, .110, .048))
    return g


# ------------------------------------------------------------------------------------------------ legs

def legs():
    """+x: black stockings into the boots"""
    rows = [(1.42, .108, .098, .012), (1.28, .122, .094, .010), (1.10, .136, .086, .008), (.92, .150, .078, .006), (.80, .160, .072, .006), (.70, .166, .069, .000), (.56, .172, .070, -.006), (.44, .1755, .064, -.004), (.33, .1755, .057, -.002)]
    ys = np.array([1.42, 1.34, 1.26, 1.16, 1.06, .96, .88, .81, .75, .69, .62, .54, .46, .39, .33])
    t = interp(rows, ys)
    az = np.arange(0, 360, 22.5)
    P = np.array([np.stack([cx + r * np.sin(R(az)) * .96, np.full(len(az), y), cz + r * np.cos(R(az))], -1) for y, (cx, r, cz) in zip(ys, t)])
    return cloth(P, .004, 'pants', wrap=True, inner=None, hem=(0, 0, 0, 0))


# ------------------------------------------------------------------------------------------------ hair and hat

def ae(px, py):
    """a point of the head crop of the front art (x4.65: 828 px per metre, chin at 435, 492) -> (az, el) on the hair's surface"""
    x, y = (px - 435) / 828, HH.CHIN + (492 - py) / 828 * 1.15
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


def hair():
    """pale lavender, to the shoulders: a soft fringe to the brows with its longest tip between the eyes, full sides that turn out at
    the cheek, long thin locks before the ears down to the collar"""
    L = []
    top = (6.0, 74.0)
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', top), **k))
    for i, a in enumerate((180, 163, 146, 130, 115, 101, -163, -146, -130, -115, -101)):      # the back: long, turned in at the shoulders
        s = 1 if a > 0 else -1
        add(a, -130 - 10 * (i % 2), .22, .038, .018, .014, .022, .022, bend=.014 * (-1) ** i, side=s * 5 * (-1) ** i, n=17)
    for i, a in enumerate((171, 150, 128, 108, -171, -150, -128, -108)):
        s = 1 if a > 0 else -1
        add(a, -100 + 8 * (i % 2), .12, .038, .018, .030, .024, .056, bend=.014 * (-1) ** i, side=s * 7 * (-1) ** i, n=15)
    for i, a in enumerate((160, 116, -160, -116, 180)):
        add(a, -52, .06, .036, .016, .036, .018, .044, bend=.012 * (-1) ** i, n=13)
    for s in (-1, 1):                                                          # the sides: tips turned out
        for a, e, s0, wd, fl, b in ((90, -126, .16, .034, .072, .016), (77, -108, .14, .034, .086, .020), (96, -90, .12, .036, .094, .016), (70, -76, .10, .031, .070, .020), (86, -58, .10, .036, .088, .014), (80, -28, .10, .032, .070, .012)):
            add(s * a, e + (4 if s > 0 else -3), s0, wd, .016, .026, .026, fl, bend=s * b, side=s * 6, n=15)
        # long thin locks before the ears, down to the collar
        add(s * 60, -166, .16, .030, .015, .014, .018, .020, bend=s * .022, n=21)
        add(s * 67, -146, .18, .026, .013, .014, .016, .040, bend=s * -.012, side=s * 5, n=17)
        add(s * 53, -52, .14, .022, .012, .011, .010, .012, bend=s * .014)
    # the fringe
    for px, py, wd, bd, fl, lf in ((436, 392, .025, .004, .006, .014), (408, 356, .027, -.012, .006, .013), (376, 368, .026, -.018, .008, .012), (346, 384, .025, -.024, .012, .012), (322, 420, .023, -.022, .016, .011),
                                   (466, 352, .026, .012, .006, .014), (496, 360, .026, .020, .010, .013), (526, 380, .024, .026, .014, .012), (548, 416, .022, .022, .016, .011)):
        add(*ae(px, py), .06, wd, .015, lf, .013, fl, bend=bd)
    for px, py in ((360, 330), (396, 322), (434, 326), (474, 322), (512, 330)):
        add(*ae(px, py), .10, .030, .010, .003, .006, .002, bend=.004)
    g = merged(*L)
    V = g.V()                                                                  # under the hat: nothing above the brim or through the crown
    q = np.degrees(np.arctan2(V[:, 0] / .150, (V[:, 2] - BRIM[1]) / .166))
    r = np.hypot(V[:, 0] / .150, (V[:, 2] - BRIM[1]) / .166)
    t = np.clip((r - 1) / 1.35, 0, 1)
    B = _brim(q, t)
    top = B[:, 1] - .018
    k = np.where((V[:, 1] > BRIM[0] - .03) & (r > .82) & (r < 1.0), .82 / np.maximum(r, .01), 1.0)
    V[:, 0] *= k
    V[:, 2] = BRIM[1] + (V[:, 2] - BRIM[1]) * k
    V[:, 1] = np.where(r > 1.0, np.minimum(V[:, 1], top), V[:, 1])
    g.set_v(V)
    g.normals = HH.soft_normals(g)
    return g


BRIM = (2.528, .020)                          # the hat's seat: height at the front, z of its middle


def _brim(az, t):
    """a point of the brim: azimuth (deg), t = 0 at the head .. 1 at the edge"""
    a = R(az)
    s, c = np.sin(a), np.cos(a)
    back = (1 - c) / 2
    rx = .150 + (.530 - .150) * t
    rf, rb = .166 + (.390 - .166) * t, .166 + (.430 - .166) * t
    x = rx * s
    z = BRIM[1] + np.where(c > 0, rf, rb) * c
    y = BRIM[0] - .018 * back
    t = np.maximum(t, 0)
    y = y - (.315 * np.abs(s) ** 2.0) * (np.maximum(t - .10, 0) / .90) ** 1.45 + (.030 * np.maximum(c, 0) ** 2) * t - (.105 * np.maximum(-c, 0) ** 1.6) * t ** 1.4
    y = y + .012 * t ** 2 * np.sin(3 * a + .8) + .008 * t ** 2 * np.sin(5 * a)
    return np.stack([x, y, z], -1)


def hat():
    """a wide pointed hat: the brim droops far down at both sides, violet beneath; the cone folds back and to the left"""
    g = Geo()
    az = np.arange(0, 360, 7.5)
    ts = np.array([1.0, .97, .86, .70, .54, .38, .22, .08, -.04])
    P = np.array([_brim(az, t) for t in ts])
    b = cloth(P[::-1], .009, 'hat', 'violet', wrap=True, inner='full', hem=(0, 0, 0, 1))
    g.merge(b)
    # a rolled edge
    e = _brim(np.r_[az, 0], 1.0)
    g.merge(sweep(e, norm(e - [0, 2.6, .02]), tube_profile(.0075, 6), 'hat', cap=False))
    # the cone: rings along a bending spine
    C = catmull([(0, 2.505, .018), (.002, 2.575, .014), (.014, 2.640, .006), (.046, 2.698, -.012), (.104, 2.722, -.036), (.172, 2.680, -.060), (.226, 2.606, -.074), (.276, 2.540, -.080), (.330, 2.515, -.080)], 27)
    r = np.interp(np.linspace(0, 1, 27), [0, .13, .26, .40, .52, .64, .76, .88, .97, 1], [.156, .146, .128, .108, .084, .062, .045, .030, .014, .003])
    T = norm(np.gradient(C, axis=0))
    q = np.arange(0, 360, 18.0)
    rows = []
    for i in range(27):
        u = norm(np.cross([0, 0, 1.0], T[i]))
        w = np.cross(T[i], u)
        dent = 1 + .07 * math.sin(i * 1.35) * float(smooth(.18, .5, i / 26)) + .05 * np.sin(R(q) * 3 + i * .5) * float(smooth(.1, .4, i / 26))
        k = 1 + .08 * float(smooth(.3, 0, i / 26))
        rows.append(C[i] + (np.cos(R(q)) * r[i] * dent)[:, None] * -u + (np.sin(R(q)) * r[i] * k * dent)[:, None] * w)
    P = np.array(rows)[:, ::1]
    c = cloth(P, .006, 'hat', wrap=True, inner=None, hem=(0, 0, 0, 0))
    g.merge(c)
    g.spine = C
    # the band: leather, a brass-framed violet stone in front of the left temple, a smaller strap over it
    a = np.linspace(0, 360, 37)

    def ring(y, k):
        s, co = np.sin(R(a)), np.cos(R(a))
        return np.stack([(.158 * k) * s, y - .010 * (1 - co) / 2 + 0 * a, BRIM[1] - .002 + .172 * k * co], -1), norm(np.stack([s, .22 + 0 * a, co], -1))
    Q, N = ring(2.558, 1.0)
    g.merge(sweep(Q, N, strap_profile(.064, .008), 'leather_dk', cap=False, edge=True))
    b0 = np.array([_brim(x, -.02) for x in a])                                 # the sweatband: closes the gap between the brim and the hair
    g.merge(sweep(b0 + [0, -.026, 0], N, strap_profile(.052, .004), 'hat', cap=False))
    for dy in (-.029, .029):
        q2 = Q + N * .008 + [0, dy, 0]
        g.merge(sweep(q2, N, strap_profile(.0065, .003), 'brass', cap=False))
    f = on_path(Q, N, 8 / 360, .009)
    g.merge(ring_loop(rounded_rect(.074, .060, .012, 2), .0058, 'brass', f, .003, n=6))
    g.merge(pad(rounded_rect(.052, .038, .012, 3), .012, .006, 'gem', f, False, 2, bulge=.003))
    for t in (24, 38, 52, 338, 322, 306):
        g.merge(rivet(on_path(Q, N, t / 360, .008), .0050))
    # the small ring of brass on the folded tip
    i = 22
    u = norm(np.cross([0, 0, 1.0], T[i]))
    w = np.cross(T[i], u)
    k = np.linspace(0, 2 * math.pi, 13)
    q3 = np.array([C[i] + (u * math.cos(x) + w * math.sin(x)) * (r[i] + .003) for x in k])
    g.merge(sweep(q3, norm(q3 - C[i]), strap_profile(.014, .004), 'leather', cap=False))
    return g


# ------------------------------------------------------------------------------------------------ the staff

ORB = .505                                    # the stone's height above the holding hand (src/core/motion-next-mage.js STAFF has the same)
FOOT = -1.830


def staff():
    """a staff taller than its owner. Origin: the holding hand; +y up; the horned head opens to -x and +x"""
    g = Geo()
    Z = (0, 0, 1)
    g.merge(sweep(np.array([(0, y, 0) for y in np.linspace(FOOT + .06, .150, 15)]), Z, tube_profile(1.0, 9), 'wood', scale=lambda t: (.0165 + .0045 * t + .0012 * math.sin(t * 40),) * 2))
    # ferrule, rings along the shaft
    g.merge(sweep(np.array([(0, y, 0) for y in (FOOT, FOOT + .030, FOOT + .075, FOOT + .095)]), Z, tube_profile(1.0, 9), 'bronze', scale=lambda t: (float(np.interp(t, [0, .33, .8, 1], [.007, .021, .023, .020])),) * 2))
    for y, r, h in ((-1.05, .0245, .030), (-.34, .0255, .022), (.120, .0290, .030)):
        g.merge(sweep(np.array([(0, y - h / 2, 0), (0, y - h / 4, 0), (0, y + h / 4, 0), (0, y + h / 2, 0)]), Z, tube_profile(1.0, 10), 'bronze', scale=lambda t, r=r: (r * (.88 if t in (0, 1) else 1),) * 2))
    # the socket: a stepped bronze collar that opens into the head
    pr = [(.150, .024), (.165, .036), (.200, .038), (.206, .031), (.245, .031), (.255, .043), (.285, .045), (.300, .034), (.345, .040), (.385, .056), (.400, .046)]
    ys = [p[0] for p in pr]
    g.merge(sweep(np.array([(0, y, 0) for y in ys]), Z, tube_profile(1.0, 12, .86), 'bronze', scale=lambda t: (float(np.interp(t * (len(pr) - 1), range(len(pr)), [p[1] for p in pr])),) * 2))
    for z in (-1, 1):                                                          # three small stones in the neck, both faces
        for y, r in ((.318, .012), (.348, .015), (.380, .012)):
            f = Frame(np.array([0, y, z * .034]), (0, 0, z))
            g.merge(rivet(f, r, r * .9, 'gem_lt', 9))
    # thorns at the neck
    for s in (-1, 1):
        for q, r0 in (([(s * .030, .270, 0), (s * .075, .262, 0), (s * .108, .292, 0), (s * .118, .330, 0)], .020), ([(s * .034, .350, 0), (s * .072, .352, 0), (s * .098, .378, 0)], .017)):
            g.merge(sweep(catmull(q, 8), Z, tube_profile(1.0, 7), 'bronze', scale=lambda t, r0=r0: (r0 * (1 - .93 * t ** 1.3), r0 * .8 * (1 - .93 * t ** 1.3))))
    # the two horns round the stone; the left one longer, with barbs
    for s, pts in ((-1, [(.030, .375), (.092, .400), (.136, .470), (.140, .555), (.108, .640), (.066, .700)]), (1, [(.030, .375), (.096, .396), (.146, .460), (.156, .550), (.130, .640), (.082, .706), (.040, .735)])):
        q = catmull([(s * x, y, 0) for x, y in pts], 22)
        g.merge(sweep(q, Z, tube_profile(1.0, 9), 'bronze', scale=lambda t: (float(np.interp(t, [0, .3, .7, 1], [.026, .024, .016, .002])), float(np.interp(t, [0, .3, .7, 1], [.022, .020, .013, .002])))))
        for t, L, up in ((.40, .052, -.012), (.62, .046, .030)):
            p = q[int(t * 21)]
            o = norm(p - [0, ORB, 0])
            e = p + o * L + [0, up, 0]
            g.merge(sweep(np.array([p, (p + e) / 2 + [0, -.004, 0], e]), Z, tube_profile(1.0, 6), 'bronze', scale=lambda t: ((.016, .009, .001)[int(round(t * 2))],) * 2))
    g.merge(sweep(np.array([(0, .598, 0), (0, .640, 0), (0, .700, 0), (0, .760, 0)]), Z, tube_profile(1.0, 7), 'bronze', scale=lambda t: (float(np.interp(t, [0, .33, .66, 1], [.012, .020, .013, .001])),) * 2))
    # claws under the stone, front and back
    for z in (-1, 1):
        g.merge(sweep(catmull([(0, .390, z * .030), (0, .420, z * .078), (0, .470, z * .100), (0, .520, z * .094)], 8), (1, 0, 0), tube_profile(1.0, 6), 'bronze', scale=lambda t: (.014 * (1 - .9 * t ** 1.5),) * 2))
    # the stone: cut faces in a lighter and a darker violet
    lat = np.radians([-90, -52, -16, 20, 54, 90])
    V, F, M = [], [], []
    for i, la in enumerate(lat):
        for k in range(10):
            lo = math.tau * (k + (i % 2) * .5) / 10
            V.append((.098 * math.cos(la) * math.cos(lo), ORB + .102 * math.sin(la), .098 * math.cos(la) * math.sin(lo)))
    rng = np.random.RandomState(3)
    for i in range(len(lat) - 1):
        for k in range(10):
            a, b = i * 10 + k, i * 10 + (k + 1) % 10
            c, d = (i + 1) * 10 + k, (i + 1) * 10 + (k + 1) % 10
            tri = ([a, c, b], [b, c, d]) if i % 2 == 0 else ([a, d, b], [a, c, d])
            for t in tri:
                F.append(list(t))
                M.append('gem_lt' if rng.rand() < .42 + .10 * i else 'gem')
    V = np.array(V)
    g.merge(Geo().add(V, F, M, [[(V[j][0] * .8 + 60, V[j][1] * .8 + (V[j][2] > 0)) for j in f] for f in F]))
    return g


def weapons():
    return {'weapon_staff': staff()}


# ------------------------------------------------------------------------------------------------ all parts

def sleeve_rule(p, P):
    """the wide sleeve: with the upper arm, its lower half with the forearm; the hem trails a little (cape bone)"""
    for q, o in LINING:                                                        # the lining moves with the outer cloth in front of it
        d = np.abs(q - p).max(1)
        if d.min() < 2e-4:
            p = o[int(d.argmin())]
            break
    s = 'L' if p[0] < 0 else 'R'
    sh, el = P['shoulder' + s], P['elbow' + s]
    e = float(smooth(el[1] + .13, el[1] - .09, p[1])) * .94
    k = float(smooth(sh[1] - .12, sh[1] + .05, p[1]) * smooth(abs(sh[0]) + .02, abs(sh[0]) - .09, abs(p[0]))) * .75
    c = float(smooth(1.90, 1.66, p[1])) * .16 * (1 - e)
    if s == 'R':                                                               # the bag of the staff arm hangs from the forearm (its own bone, src: follow capeR -> elbowR)
        f = float(smooth(-.12, -.34, p[2])) * float(smooth(1.86, 1.70, p[1]))
        return {'shoulderR': (1 - e) * (1 - k) * (1 - f), 'elbowR': e * (1 - k) * (1 - f), 'waist': k * (1 - f), 'capeR': f}
    w = {'shoulder' + s: (1 - e) * (1 - k) * (1 - c), 'elbow' + s: e * (1 - k) * (1 - c), 'waist': k, 'cape' + s: (1 - k) * c}
    return w


def coat_rule(p, P):
    """the coat's long back keeps more of the hips below the knee: it trails, it does not kick"""
    w = skirt_rule(p, P)
    k = .34 * float(smooth(1.05, .55, p[1])) * float(smooth(.12, -.12, p[2]))
    out = {b: v * (1 - k) for b, v in w.items()}
    out['root'] = out.get('root', 0) + k
    return out


def middle_rule(p, P):
    """the front middle of the skirt and the cloth over it hang between the thighs: half with each leg in the middle, with its own leg
    at the side. One rule for both, so the skirt never comes through the tabard; behind, the coat's rule, so it never comes through the coat"""
    w = coat_rule(p, P)
    k = float(smooth(.20, .07, abs(p[0]))) * float(smooth(.0, .10, p[2]))
    for n in ('hip', 'knee', 'clothF', 'clothB'):
        a, b = w.get(n + 'L', 0), w.get(n + 'R', 0)
        if a or b:
            m = (a + b) / 2
            w[n + 'L'], w[n + 'R'] = a + (m - a) * k, b + (m - b) * k
    return w


SPREAD_Z = (2.03, 1.80)                       # build_next.py spread_arms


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
        b = float(smooth(2.42, 2.14, p[1])) * .80 * float(smooth(.14, .02, p[2]))
        return {'head': (1 - f) * (1 - b), 'hairF': f * (1 - b), 'hairB': b}
    ht = hat()
    C = ht.spine

    def hat_rule(p, P):
        i = int(np.argmin(np.linalg.norm(C - p, axis=1)))
        k = float(smooth(.36, .74, i / 26)) * (np.linalg.norm(C[i] - p) < .16) * (p[1] > 2.47) * (p[0] > .05)
        return {'head': 1 - k, 'ahoge': k}
    put('hair', hair(), locks, .95)
    put('hat', ht, hat_rule, .45)                                          # the folded tip must not leave its shade on the crown
    sh, ve, co = AR.shirt(), vest(), coat()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', GA.collar(), GA.collar_rule, .9)
    put('hood', GA.hood(17, 343), AR.hood_rule, .9)
    put('shirt', sh, tor, .8)
    put('vest', ve, tor, .9)
    put('bodice', bodice(merged(sh)), tor, 1.25)
    pl = pleats()
    put('pleats', pl, middle_rule, .7)
    put('tabard', tabard(merged(pl)), middle_rule, 1.0)
    put('coat', co, coat_rule, .85)
    put('sleeveL', _sleeve(-1), sleeve_rule, .9)
    put('sleeveR', _sleeve(1), sleeve_rule, .85)
    put('undersleeve', shirt_sleeve(), W.arm(), .8, True)
    put('bracer', bracer(), W.arm(), .95, True)
    put('glove', GA.glove().map(lambda V: V + [SHX - .2711, 0, 0]), GA.hand_rule, 1.1, True)
    base = merged(sh, ve, pl, co)
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('pouches', pouches(merged(sh, pl)), lambda p, P: skirt_rule(p, P) if p[1] < 1.30 else {'spine': .3, 'root': .7}, 1.05)
    put('legs', legs(), W.leg(), .5, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """quiet grey-violet eyes, slim brows the colour of the hair's shadow, a small mouth"""
    FP.IRIS = (0x5a5470, 0x8f86ac, 0xc0b6d6, 0x2f2a3d, 0x1b1824)
    FP.BROW, FP.BROW_TH = 0x6f6280, .66
    FP.MOUTH, FP.LIP, FP.BLUSH = .70, 1.0, 1.7
    FP.EYE.update(w=31.0, h=18.8, x=27.6)
    FP.EXP['neutral'].update(up=.82, lo=.86, iris=1.20, slant=.2, brow=(.9, -.5, .7), mouth=dict(w=11.5, curve=-.1, open=0))
    HH.WIDTH = [(r, w * (.965 if r > 250 else 1.0)) for r, w in HH.WIDTH]
