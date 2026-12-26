"""CHARACTER-REBUILD-NEXT: the archer, layer by layer, read off the main design sheet's archer.

Measurements: main-pattern-sheet-v4 (2026-12-23: the archer is a woman with a high ponytail), the front art enlarged x3: 542 px
per metre, sole at row 1490, body axis at column 540; the head from an x5 crop (ae()). x is image right seen from the front = the character's left. Side and back are the
approved completions (docs/CHARACTER_DESIGN_SHEETS.md). Body in the rig's rest pose (rig_archer_sheet: arms straight down).
The boots, the cropped trousers, the stand collar and the lowered hood are cut like the swordsman's in the art: same patterns
(garment.py), this character's colours.
parts(): name -> dict(geo, rule, boost, mirror), the same contract as garment.parts()
"""
import math

import numpy as np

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

SHEEN = 0xa5806c                               # the band of light on the hair
COLOURS = {
    'olive': (0x6d684e, 0x534f3a, 0x908a6c, 0x7d7252, .84, 0, .32, 'cloth'),
    'trim': (0x7d7455, 0x645c43, 0xa3986f, 0x8f8158, .80, 0, .30, 'cloth'),
    'lining': (0x3f3b34, 0x312e29, 0x5b554b, None, .90, 0, .30, 'cloth'),
    'coat': (0x6d684e, 0x534f3a, 0x908a6c, 0x7d7252, .86, 0, .30, 'cloth'),          # the hood
    'dark': (0x35302f, 0x292526, 0x524a48, 0x6a5e52, .88, 0, .30, 'cloth'),
    'tan': (0x6a5a45, 0x54472f, 0x8c7a5c, 0x9a8052, .72, 0, .30, 'leather'),
    'pants': (0x343033, 0x282528, 0x4c4749, None, .92, 0, .35, 'cloth'),
    'rib': (0x3c3739, 0x2e2a2c, 0x544d4d, None, .92, 0, .5, 'rib'),
    'leather': (0x66503d, 0x4b392c, 0x927558, 0xa98a62, .56, 0, .35, 'leather'),
    'leather_dk': (0x40342d, 0x2f2622, 0x68554a, None, .58, 0, .35, 'leather'),
    'boot_cap': (0x55463b, 0x3f342c, 0x7f6b59, None, .46, 0, .30, 'leather'),
    'orange': (0xc47a2c, 0x9a5a20, 0xe6a552, None, .82, 0, .30, 'cloth'),
    'gem': (0x35417e, 0x262e5c, 0x7f8fd0, None, .15, 0, .0, 'skin'),
    'pearl': (0xd9d2c4, 0xbdb4a4, 0xf4efe6, None, .20, 0, .0, 'skin'),
    'glass': (0x4a525a, 0x3a4148, 0x6d757c, None, .12, 0, .0, 'skin'),
    'hair': (0x54362d, 0x331f1b, 0x926b57, None, .58, 0, .5, 'tuft'),
    'hair_dk': (0x4d3329, 0x3f2a22, 0x4d3329, None, .75, 0, .0, 'skin'),
    'bow': (0xa58f6e, 0x7c6a50, 0xe2d2b0, None, .42, 0, .30, 'leather'),
    'horn': (0x4a3f38, 0x372f2a, 0x7c6d60, None, .45, 0, .30, 'leather'),
    'fletch': (0xdccfb8, 0xc4b498, 0xeee4d2, None, .80, 0, .25, 'cloth'),
    'shaft': (0x3a2f28, 0x2c241f, 0x5a4a3e, None, .70, 0, .2, 'leather'),
}
AUX_POS = {'capeL': (-.27, 1.90, 0.0), 'capeR': (.27, 1.90, 0.0), 'hood': (0.0, 2.08, -.16), 'hairB': (0.0, 2.540, -.150), 'ahoge': (-.150, 2.260, -.345)}         # the ponytail: its tie, and halfway down

# y: half width, front z, back z: the shirt
TORSO = [(2.13, .068, .100, -.034), (2.10, .100, .112, -.058), (2.05, .156, .124, -.086), (2.00, .186, .140, -.102), (1.92, .182, .156, -.114), (1.86, .174, .154, -.114),
         (1.78, .158, .142, -.106), (1.70, .148, .136, -.102), (1.62, .160, .146, -.110), (1.57, .172, .154, -.118)]
SKIRT = [(1.70, .150, .140, -.104), (1.58, .178, .162, -.126), (1.42, .204, .184, -.156), (1.28, .222, .200, -.180), (1.12, .238, .212, -.200)]
# the coat's cone from the belt down
CONE = [(1.72, .158, .148, -.112), (1.60, .184, .172, -.134), (1.45, .224, .206, -.178), (1.30, .262, .226, -.226), (1.10, .312, .250, -.280),
        (.90, .358, .268, -.328), (.70, .398, .284, -.372), (.50, .430, .296, -.410), (.24, .462, .304, -.446)]


def band(P, w, off, mat, th=.005, side='bottom', m=3, inner=1):
    """a sewn border of width w along the hem ('bottom') or a side edge ('left' / 'right') of a cloth grid"""
    Q = P[::-1] if side == 'bottom' else P.transpose(1, 0, 2) if side == 'left' else P.transpose(1, 0, 2)[::-1]
    n = grid_normals(P)
    N = n[::-1] if side == 'bottom' else n.transpose(1, 0, 2) if side == 'left' else n.transpose(1, 0, 2)[::-1]
    out = np.zeros((m, Q.shape[1], 3))
    for j in range(Q.shape[1]):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q[:, j], axis=0), axis=1))]
        for i, d in enumerate(np.linspace(-.004, w, m)):
            for c in range(3):
                out[i, j, c] = np.interp(d, s, Q[:, j, c]) + off * np.interp(d, s, N[:, j, c])
            if d < 0:
                out[i, j] += norm(Q[0, j] - Q[1, j]) * -d
    out = out[::-1] if side == 'bottom' else out.transpose(1, 0, 2) if side == 'left' else out[::-1].transpose(1, 0, 2)
    return cloth(out, th, mat, inner=inner)


def shirt():
    """the charcoal shirt: smooth over the chest, pulled in by the belts, a loose hem that rises in the middle"""
    ys = np.array([2.12, 2.08, 2.03, 1.98, 1.92, 1.86, 1.80, 1.74, 1.68, 1.62, 1.58])
    az = np.arange(180, 540, 9.0)
    a, y = R(az)[None], ys[:, None]
    P = body_grid(TORSO, az, ys)
    f = np.degrees(a) - 360
    d = .006 * smooth(1.80, 1.72, y) * (crease(4 * a + 16 * y) - .5) + .030 * (np.exp(-((f - 29) / 19) ** 2) + np.exp(-((f + 29) / 19) ** 2)) * np.exp(-((y - 1.905) / .070) ** 2)
    P = push(P, d, True)
    g = cloth(P, .008, 'dark', wrap=True, inner=3, hem=(0, 0, 1, 1))
    # the seam down the front
    w = Wrap(g)
    s, _, _ = strap(w, [(0, y) for y in (2.02, 1.92, 1.82, 1.72)], .012, .003, 'dark', 12, .0005)
    return g.merge(s) or g


def vest():
    """the coat above the belt: open in front, its edges turned back in a lighter facing"""
    n, m = 45, 11
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    y = 2.075 * (1 - v) + 1.655 * v
    a0 = np.interp(y, [1.655, 1.80, 1.95, 2.075], [36, 44, 50, 52])
    a1 = np.interp(y, [1.655, 1.80, 1.95, 2.075], [322, 314, 309, 307])
    az = a0[:, None] * (1 - u[None]) + a1[:, None] * u[None]
    P = body_grid(TORSO, az, np.repeat(y[:, None], n, 1), .013 + .006 * np.abs(2 * u[None] - 1) ** 6)
    P = push(P, .008 * smooth(1.90, 1.72, y)[:, None] * (crease(5 * R(az) + 9 * y[:, None]) - .5))
    g = cloth(P, .010, 'olive', 'lining', inner=3, hem=(1, 1, 0, 0))
    g.merge(band(P, .036, .0045, 'trim', side='left'))
    g.merge(band(P, .036, .0045, 'trim', side='right'))
    return g


# the shoulder cape: y, half width, front z, back z
CAPE = [(2.125, .125, .128, -.110), (2.10, .185, .146, -.150), (2.06, .262, .166, -.186), (2.01, .318, .182, -.212), (1.95, .356, .198, -.232),
        (1.86, .394, .216, -.252), (1.76, .428, .232, -.268), (1.68, .446, .240, -.276)]


def _cape_grid(a0, a1, top, hem, off, n, m):
    """a0 / a1: (top, hem) azimuth of the two edges; hem: [(az, y)]"""
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    e = v[:, None] ** .8
    az = (a0[0] * (1 - e) + a0[1] * e) * (1 - u) + (a1[0] * (1 - e) + a1[1] * e) * u
    lo = np.interp(az[-1], *np.array(hem, float).T)
    y = top * (1 - v[:, None]) + lo[None] * v[:, None]
    P = body_grid(CAPE, az, y, off, p=2.12)
    A = R(az)
    return push(P, .016 * v[:, None] ** 1.3 * (crease(3.5 * A + 1.2 * v[:, None] + .5) - .5) + .006 * v[:, None] * np.sin(8 * A + 3 * v[:, None])), az


def cape():
    """the olive shoulder cape: open over the chest, a corner at each front edge, the hem arched over the arms; a second short
    layer over the shoulders"""
    hem = [(10, 1.765), (24, 1.770), (48, 1.815), (75, 1.835), (100, 1.800), (135, 1.755), (180, 1.735), (225, 1.755), (258, 1.780), (285, 1.815), (310, 1.790), (330, 1.725), (345, 1.72)]
    P, _ = _cape_grid((30, 24), (328, 326), 2.110, hem, .0, 53, 13)
    g = cloth(P, .012, 'olive', 'lining', inner='full', hem=(1, 1, 0, 1))
    g.merge(band(P, .030, .0050, 'trim', side='bottom'))
    g.P = P
    # the embroidered corner of the +x front edge and its mate
    for j0, s in ((1, 1), (-2, -1)):
        o = P[-2, j0]
        q = np.array([o + [s * .014, .004, .0085], o + [s * .032, .010, .008], o + [s * .020, .026, .008], o + [s * .018, .052, .008]])
        g.merge(sweep(catmull(q, 8), (0, 0, 1), strap_profile(.0042, .0012), 'brass'))
    # the short upper layer
    top = [(30, 1.955), (55, 1.965), (78, 1.935), (100, 1.915), (118, 1.955), (150, 1.945), (180, 1.930), (210, 1.945), (242, 1.955), (260, 1.915), (282, 1.935), (305, 1.965), (330, 1.955)]
    Q, _ = _cape_grid((40, 42), (320, 318), 2.108, top, .027, 45, 7)
    g.merge(cloth(Q, .010, 'olive', 'lining', inner=2, hem=(1, 1, 0, 1)))
    g.merge(band(Q, .024, .0045, 'trim', side='bottom', m=2))
    return g


def _panel(az0, az1, top, bot, off, mat, n, m, flare=None, fold=.026, freq=4.5, ph=0.0, top_az=None, lining='lining', th=.010):
    """a long panel hanging from the belt; bot: [(az, y)] its cut hem"""
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    e = v[:, None] ** .8
    ta = top_az or (az0, az1)
    az = (ta[0] * (1 - e) + az0 * e) * (1 - u) + (ta[1] * (1 - e) + az1 * e) * u
    b = np.interp(az[-1], *np.array(bot, float).T)
    y = top * (1 - v[:, None]) + b[None] * v[:, None]
    fl = flare(az) if flare else 0
    d = (off - .010) * smooth(0, .2, v[:, None]) + .010 + fl * v[:, None] ** 1.6
    d = d + fold * smooth(.05, .8, v[:, None]) * (1.7 * crease(freq * R(az) + ph + .5 * v[:, None]) - 1.1 + .5 * np.sin(2.3 * freq * R(az) + 2 * ph))
    P = body_grid(CONE, az, y, d)
    g = cloth(P, th, mat, lining, inner='full', hem=(1, 1, 0, 1))
    g.P = P
    return g


def coat():
    """the coat below the belt: one half each side, parted in front and at the back; long points behind the hips, the left longest"""
    bump = lambda c, w, h: lambda az: h * np.exp(-((az - c) / w) ** 2)
    g = Geo()
    hemL = [(20, .985), (34, .965), (58, .935), (72, .880), (84, .620), (94, .350), (103, .240), (113, .370), (126, .560), (150, .640), (170, .600), (186, .560)]
    a = _panel(47, 184, 1.665, hemL, .052, 'olive', 31, 17, bump(100, 30, .150), top_az=(22, 184), ph=.4)
    g.merge(a)
    hemR = [(176, .600), (200, .655), (222, .600), (240, .480), (252, .345), (262, .500), (276, .760), (296, .930), (316, .985), (330, 1.0)]
    b = _panel(177, 309, 1.665, hemR, .056, 'olive', 29, 17, bump(252, 28, .080), top_az=(176, 334), ph=1.7)
    g.merge(b)
    for q in (a, b):
        g.merge(band(q.P, .028, .0050, 'trim', side='bottom'))
    g.merge(band(a.P, .022, .0045, 'trim', side='left'))
    g.merge(band(b.P, .022, .0045, 'trim', side='right'))
    # the embroidery near the longest point
    k = a.P[-3, 13:17]
    n = grid_normals(a.P)[-3, 13:17]
    for i in range(3):
        o = k[i] + n[i] * .0045
        g.merge(sweep(np.array([o + [0, .028, 0], o + [.003, .008, 0] + (k[i + 1] - k[i]) * .35, o + [0, -.005, 0] + (k[i + 1] - k[i]) * .1]), n[i], strap_profile(.0085, .0016), 'brass'))
    return g


def pants():
    """the shared cropped trousers, cut slim as drawn; where the coat covers them (outside and behind, above its hem) they are slimmer, so that a bent
    knee does not come out through the cloth"""
    def slim(V):
        V = V.copy()
        a = np.degrees(np.arctan2(V[:, 0], V[:, 2]))                                # round the body: 0 front, 90 the outside, 180 behind
        k = (.30 * smooth(20, 52, a) + .38 * smooth(80, 125, a)) * smooth(1.52, 1.40, V[:, 1]) * smooth(.60, .70, V[:, 1])
        cx = np.interp(V[:, 1], [.90, 1.34], [.158, .125])
        V[:, 0] -= (V[:, 0] - cx) * k
        V[:, 2] -= (V[:, 2] - .004) * k
        q = .22 * smooth(1.46, 1.20, V[:, 1]) * smooth(.60, .72, V[:, 1])
        cx = np.interp(V[:, 1], [.60, .90, 1.34], [.172, .152, .118])
        V[:, 0] -= (V[:, 0] - cx) * q
        V[:, 2] -= (V[:, 2] - .004) * q
        return V
    return GA.pants_leg().map(slim)


def tunic():
    """the dark pleated tunic under the belts: to the middle of the thigh, open in front, orange embroidery over its hem"""
    ys = np.array([1.70, 1.64, 1.57, 1.50, 1.42, 1.34, 1.26, 1.19, 1.14])
    az = np.linspace(3, 357, 61)
    y = np.repeat(ys[:, None], 61, 1)
    v = (1.70 - y) / .56
    y = y - .030 * v ** 3 * np.exp(-((az[None] - 22) / 16) ** 2)
    A = R(az)[None]
    d = .004 + .030 * v * (crease(6.5 * A + .4) - .45)
    P = push(body_grid(SKIRT, np.repeat(az[None], 9, 0), y), d)
    g = cloth(P, .009, 'dark', 'lining', inner=3, hem=(1, 1, 0, 1))
    N = grid_normals(P)
    for a0 in (12, 21, 31, 338, 349):
        j = int(np.argmin(np.abs(az - a0)))
        o, n = P[-2, j] + N[-2, j] * .0065, N[-2, j]
        f = Frame(o + [0, .010, 0], n)
        for q in ([(-.018, -.010), (.000, -.004), (.016, .012)], [(-.004, .016), (.004, .004), (.022, -.008)]):
            g.merge(sweep(np.array([f.at(*c) for c in q]), n, strap_profile(.0075, .0014), 'orange', scale=lambda t: (1 - .7 * abs(2 * t - 1), 1)))
    return g


def _tongue(az, top, tip, w, notch):
    """a strip of the coat's orange lining that hangs out between the tunic and the coat: cut slanting, to a long point"""
    n, m = 7, 11
    u, v = np.linspace(-1, 1, n), np.linspace(0, 1, m)[:, None]
    side = 1 if az > 0 else -1
    a = az + u[None] * (w * (.55 + .45 * np.sin(np.pi * np.minimum(1, v * 1.2) * .62)))
    lo = np.interp(u * side, [-1, -.35, .15, 1], [tip + notch, tip + .11, tip, tip + .30])
    y = top * (1 - v) + lo[None] * v
    P = body_grid(CONE, a, y, .026 + .080 * v + .008 * np.sin(3 * u[None] + 4 * v) * v)
    return cloth(P, .007, 'orange', 'lining', inner='full', hem=(1, 1, 0, 1))


def ribbon():
    return merged(_tongue(39, 1.52, .690, 8.5, .20), _tongue(-41, 1.52, .930, 6.5, .16))


# ------------------------------------------------------------------------------------------------ arms

def sleeve():
    """+x: the charcoal shirt sleeve, pushed up: full round the upper arm, bunched above the elbow, a turned lip"""
    rows = [(2.066, .170, .050, .060), (2.050, .200, .068, .076), (2.015, .222, .080, .086), (1.96, .232, .084, .090), (1.88, .235, .083, .089), (1.80, .237, .086, .092),
            (1.735, .239, .094, .100), (1.70, .240, .091, .097), (1.655, .241, .099, .106), (1.60, .241, .103, .109), (1.555, .240, .099, .104), (1.525, .239, .086, .091)]
    yy = np.r_[2.066, 2.050, 2.030, 2.0, 1.96, 1.91, 1.86, 1.81, 1.77, 1.735, 1.715, 1.69, 1.66, 1.63, 1.60, 1.575, 1.55, 1.525]
    t = interp(rows, yy)
    az = np.arange(0, 360, 15.0)
    A = R(az)
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, rz) in enumerate(t):
        P[i] = np.stack([cx + rx * np.sin(A), np.full(len(az), yy[i]) + .010 * np.sin(A * 2 + 9 * yy[i]) * smooth(1.9, 1.7, yy[i]), rz * np.cos(A)], -1)
    Y = yy[:, None]
    P = push(P, .016 * smooth(1.90, 1.72, Y) * (crease(1.5 * A[None] + 26 * Y) - .5) + .008 * smooth(2.0, 1.8, Y) * np.sin(3 * A[None] + 14 * Y), True)
    lim = .152 + .010 * smooth(1.8, 1.55, Y)
    x = P[..., 0]
    P[..., 0] = np.where((x < lim) & (Y < 2.02), lim - (lim - x) * .3, x)
    g = cloth(P, .009, 'dark', wrap=True, inner=3, hem=(0, 0, 0, 1))
    e = np.r_[P[-1], P[-1][:1]]
    g.merge(sweep(e, norm(e - [SHX, 1.525, 0]), tube_profile(.0085, 6), 'leather_dk', cap=False))
    return g


def bell():
    """-x: the coat's own wide half sleeve, out from under the cape to the elbow (the art's right arm)"""
    rows = [(2.00, -.236, .082, .094, .0), (1.94, -.244, .096, .108, .0), (1.84, -.254, .108, .120, .002), (1.72, -.264, .116, .130, .005), (1.60, -.274, .126, .142, .010),
            (1.505, -.280, .132, .150, .013)]
    yy = np.array([2.0, 1.97, 1.93, 1.88, 1.83, 1.78, 1.73, 1.68, 1.635, 1.59, 1.555, 1.525, 1.505])
    t = interp(rows, yy)
    az = np.arange(0, 360, 15.0)
    A = R(az)
    v = np.linspace(0, 1, len(yy))[:, None]
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, rz, cz) in enumerate(t):
        x, z = se_ring(az, rx, cz + rz, cz - rz, cx, cz, 2.12)
        k = float(smooth(1.8, 1.505, yy[i]))
        P[i] = np.stack([x, yy[i] + k * (.026 * np.cos(A) + .014 * np.sin(A)), z], -1)
    P = push(P, .022 * smooth(.2, 1, v) * (crease(2.5 * A[None] + 1.6 * v + .7) - .55) + .010 * smooth(.2, .5, v) * smooth(.95, .6, v) * (crease(1.5 * A[None] - 9 * v) - .5), True)
    lim = -.158 - .008 * smooth(1.8, 1.5, yy)[:, None]
    x = P[..., 0]
    P[..., 0] = np.where(x > lim, lim + (x - lim) * .25, x)
    g = cloth(P, .011, 'olive', 'lining', wrap=True, inner=6, hem=(0, 0, 0, 1))
    Q = np.concatenate([P, P[:, :1]], 1)
    g.merge(band(Q, .034, .0050, 'trim', side='bottom'))
    return g


def forearm():
    """+x: the archer's bracer: dark leather from the elbow to the wrist, laced inside, two straps"""
    c = np.array([SHX, 0, 0.0])
    az = np.arange(0, 360, 20.0)
    ring = lambda q, y: np.stack([c[0] + q * np.sin(R(az)) * .95, np.full(len(az), y), q * np.cos(R(az))], -1)
    ys = [1.64, 1.60, 1.56, 1.53, 1.50, 1.46, 1.42, 1.395]
    g = cloth(np.array([ring(q, y) for y, q in zip(ys, (.044, .048, .052, .054, .053, .050, .047, .046))]), .005, 'dark', wrap=True, inner=None, hem=(0, 0, 0, 0))
    azb = np.linspace(-158, 158, 19)
    B = np.array([np.stack([c[0] + q * np.sin(R(azb + 90)), np.full(19, y) + .014 * np.cos(R(azb)) * (y > 1.5) - .008 * np.cos(R(azb)) * (y < 1.42), q * np.cos(R(azb + 90))], -1)
                  for y, q in ((1.548, .0665), (1.525, .0635), (1.49, .0610), (1.45, .0585), (1.415, .0565), (1.398, .0580))])
    g.merge(cloth(B, .007, 'leather_dk', inner=1))
    a = np.linspace(0, 360, 19)
    for y, q in ((1.512, .0690), (1.428, .0640)):
        Q = np.stack([c[0] + q * np.sin(R(a)), np.full(19, y), q * np.cos(R(a))], -1)
        N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
        g.merge(sweep(Q, N, strap_profile(.022, .006), 'leather', cap=False, edge=True))
        g.merge(buckle(on_path(Q, N, .20, .004), .024, .032, .0036, prong=False))
    # the plate on the outside of the forearm
    o = np.array([(-.022, .042), (-.026, -.010), (-.014, -.046), (.014, -.046), (.026, -.010), (.022, .042)])
    g.merge(pad(o, .008, .003, 'leather', Frame((SHX + .0595, 1.470, .0), (1, .06, 0)), False, 2, bulge=.002))
    return g


def glove():
    return GA.glove().map(lambda V: V + [SHX - .2711, 0, 0])


# ------------------------------------------------------------------------------------------------ chest, belts, what hangs on them

def clasp(under):
    """at the throat: a pearl in a brass ring, cords from it to both edges of the hood, the knot and its loops on the right"""
    g = Geo()
    f = Frame(np.array([0, 2.060, .222]), norm([0, .25, 1.0]))
    g.merge(ring_loop([(.017 * math.cos(t), .017 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 15)[:-1]], .0052, 'brass', f, .003, n=6))
    g.merge(pad([(.014 * math.cos(t), .014 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)[:-1]], .010, .004, 'pearl', f, False, 2, bulge=.005))
    w = Wrap(under)
    fr = lambda x, y, o=.008: w.frame(w.az_of(x, y), y, o)
    b, k = fr(.088, 2.075, .010), fr(-.076, 2.070, .012)
    for q in ([f.at(.018, .003, .002), (f.o + b.o) / 2 + [0, .006, .012], b.o], [f.at(-.018, .003, .002), (f.o + k.o) / 2 + [0, .004, .012], k.o]):
        for d in (-.006, .006):
            g.merge(sweep(catmull(np.array(q) + [0, d, 0], 8), (0, .2, 1), tube_profile(.0052, 6), 'tan', cap=False))
    g.merge(buckle(b, .052, .058, .0070, lift=.004))
    g.merge(pad(rounded_rect(.050, .030, .006, 2), .007, .003, 'leather', b))
    g.merge(pad(rounded_rect(.026, .028, .010, 2), .016, .006, 'tan', k, True, 2))
    for a, L in ((.5, .050), (2.4, .046), (3.9, .060), (5.2, .058)):
        c, t = math.cos(a), math.sin(a)
        q = catmull([k.at(0, 0, .010), k.at(c * L * .6 - t * .014, t * L * .6 + c * .014, .018), k.at(c * L, t * L, .008), k.at(c * L * .6 + t * .014, t * L * .6 - c * .014, .010), k.at(0, 0, .010)], 14)
        g.merge(sweep(q, k.n, tube_profile(.0058, 6), 'tan', cap=False))
    return g


def harness(under):
    """the straps over the shirt: two that cross on the breastbone, buckled, and the short V under the collar"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    for i, pts in enumerate(([fx(-.120, 2.015), fx(-.045, 1.955), fx(.030, 1.890), fx(.104, 1.790)], [fx(.120, 2.015), fx(.045, 1.955), fx(-.030, 1.890), fx(-.104, 1.790)])):
        q, P, N = strap(w, GA._unwrap(pts), .027, .007, 'leather_dk', 16, .004 + .004 * i)
        g.merge(q)
        g.merge(buckle(on_path(P, N, .74 if i == 0 else .40, .006), .032, .038, .0040, lift=.004))
    for s in (-1, 1):
        q, P, N = strap(w, GA._unwrap([fx(s * .004, 1.985), fx(s * .050, 2.030), fx(s * .098, 2.066)]), .022, .006, 'leather', 8, .009)
        g.merge(q)
    # the small gap in the shirt between the straps and the belt
    f = w.frame(w.az_of(-.004, 1.795), 1.795, .0015)
    g.merge(pad([(-.050, -.020), (.044, -.023), (.049, .006), (.012, .030), (-.036, .021)], .003, .001, 'skin', f, False, 2))
    return g


def baldric(under):
    """the quiver's strap: over the left shoulder with its big buckle, down the coat's edge to the belt"""
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    g, P, N = strap(w, GA._unwrap([fx(.112, 2.055), fx(.098, 1.965), fx(.070, 1.840), fx(.050, 1.715)]), .046, .009, 'tan', 18, .006)
    f = on_path(P, N, .12, .007)
    g.merge(buckle(f, .062, .074, .0062, lift=.006))
    g.merge(pad([(-.075, .021), (-.075, -.021), (.030, -.024), (.052, 0), (.030, .024)], .008, .003, 'leather', f.shift(.050, 0, .004)))
    g.merge(rivet(f.shift(.080, 0, .012), .006))
    for t in (.52, .60, .68, .90, .96):
        g.merge(rivet(on_path(P, N, t, .009), .0050))
    f = on_path(P, N, .77, .009)
    g.merge(ring_loop([(-.036, 0), (0, -.014), (.036, 0), (0, .014)], .0030, 'brass', f, .001, n=4))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    s, P, N = strap(w, [(a, 1.683 + .006 * math.cos(R(a))) for a in range(0, 361, 30)], .072, .012, 'leather', 48, .012)
    g.merge(s)
    for x, wd in ((-.040, .100),):
        f = on_path(P, N, (w.az_of(x, 1.688) % 360) / 360, .009)
        g.merge(buckle(f, wd, .088, .0072, lift=.007))
    for a in (24, 34, 46, 318, 306, 150, 172, 196, 214):
        g.merge(rivet(on_path(P, N, a / 360, .012), .0055))
    # the second belt: high on the left, low on the right hip, the bags hang on it
    q = [(-62, 1.505), (-34, 1.555), (-10, 1.600), (14, 1.625), (44, 1.610), (80, 1.580), (130, 1.550), (180, 1.520), (240, 1.500), (298, 1.505)]
    s, P, N = strap(w, q, .046, .010, 'leather', 48, .040)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .165, .007), .050, .062, .0056, lift=.006))
    for t in (.05, .09, .20, .23, .40, .52, .66):
        g.merge(rivet(on_path(P, N, t, .010), .0052))
    # a short strap down the right side of the shirt
    s, P, N = strap(w, [(-16, 1.600), (-26, 1.545), (-36, 1.485)], .034, .007, 'leather_dk', 8, .010)
    g.merge(s)
    # the three-cornered leather tab at the left front, its stud
    f = w.frame(24, 1.545, .064)
    o = np.array([(-.060, .070), (-.052, -.020), (.030, -.120), (.076, -.130), (.066, .064)])
    g.merge(pad(o, .008, .003, 'tan', f, True, 2))
    g.merge(ring_loop(GA.inset_loop(o, .005) if hasattr(GA, 'inset_loop') else o * .92, .0030, 'leather_dk', f, .008, n=4))
    g.merge(pad([(-.034, .040), (-.030, -.012), (.012, -.066), (.030, -.040), (.004, -.014), (-.008, .022)], .004, .0015, 'orange', f.shift(0, 0, .008), True, 1))
    g.merge(rivet(f.shift(.052, -.104, .009), .007, .004))
    return g


def hanging(under):
    """the belt's end down the front"""
    w = Wrap(under)
    ys = np.linspace(1.690, 1.425, 11)
    P = np.array([[.006 + .03 * (1.69 - y), y, max(.160, w.radius(2, y)) + .040 + .020 * float(smooth(1.69, 1.60, y))] for y in ys])
    N = np.tile(norm([.06, .03, 1.0]), (11, 1))
    g = sweep(P, N, strap_profile(.060, .009), 'tan', edge=True, scale=lambda t: (.92 + .10 * t, 1))
    for t in (.40, .50, .60):
        g.merge(rivet(on_path(P, N, t, .009), .0048))
    return g


def pouches(under):
    w = Wrap(under)
    g = Geo()

    def at(a, y, off, roll=0.0):
        f = w.frame(a % 360, y, off, roll)
        return Frame(f.o, norm(f.n * [1, .25, 1]), f.u)
    g.merge(pouch(at(-50, 1.500, .062, -.10), .112, .185, .058))
    g.merge(pouch(at(50, 1.540, .058, .06), .140, .125, .056))
    g.merge(pouch(at(-140, 1.440, .050), .165, .180, .062))                   # behind the right hip
    return g


def quiver():
    """on the back, from the right hip to the left shoulder: leather tube, two rims, white-feathered arrows above the shoulder"""
    a, b = np.array([-.060, 1.560, -.305]), np.array([.318, 2.150, -.302])
    ax = norm(b - a)
    up = np.array([0, 0, -1.0])
    g = Geo()
    P = np.array([a + (b - a) * t for t in np.linspace(0, 1, 9)])
    prof = [(.062 + .024 * t) for t in np.linspace(0, 1, 9)]
    ov = tube_profile(1.0, 14, .78)
    g.merge(sweep(P, up, ov, 'leather', cap=True, scale=lambda t: (float(np.interp(t, np.linspace(0, 1, 9), prof)),) * 2))
    for t, wd in ((.02, .030), (.30, .026), (.66, .026), (.965, .046)):
        o = a + (b - a) * t
        r = float(np.interp(t, np.linspace(0, 1, 9), prof)) * 1.03
        g.merge(sweep(np.array([o - ax * wd / 2, o - ax * wd / 2, o + ax * wd / 2, o + ax * wd / 2]) + ax * np.array([[0], [.0005], [-.0005], [0]]), up, ov,
                      'leather_dk', cap=False, scale=lambda q, r=r: (r * (1.0 if q < .01 or q > .99 else 1.045),) * 2))
    # the flat dark mouth
    side = norm(np.cross(ax, up))
    bk = np.cross(side, ax)
    m = b + ax * .002
    g.merge(sweep(np.array([m - ax * .004, m]), up, ov, 'lining', scale=lambda q: (.082, .082)))
    rng = np.random.RandomState(7)
    for i, (u, v, L, tw) in enumerate(((-.052, .012, .330, .2), (-.028, -.026, .345, 1.0), (-.012, .026, .372, .5), (.012, -.010, .350, 1.5), (.034, .022, .352, .1), (.050, -.020, .325, .8), (.062, .012, .300, 1.2))):
        d = norm(ax + side * u * 2.4 + bk * v * .8 + rng.randn(3) * .010)
        o = m + side * u + bk * v - ax * .03
        q = np.array([o, o + d * L * .5, o + d * (L + .012)])
        g.merge(sweep(q, up, tube_profile(.0058, 5), 'shaft'))
        nk = o + d * L
        g.merge(sweep(np.array([nk, nk + d * .026]), up, tube_profile(.0075, 5), 'fletch'))
        for k in range(3):                                                    # three feathers
            t = tw + k * 2 * math.pi / 3
            n = norm(side * math.cos(t) + bk * math.sin(t))
            n = norm(n - d * n.dot(d))
            f = Frame(o + d * (L - .100), np.cross(d, n), d)
            s = 1 if f.r.dot(n) > 0 else -1
            out = np.array([(.004, -.075), (.028, -.050), (.034, .055), (.022, .088), (.004, .072)]) * [s, 1]
            g.merge(pad(out if s > 0 else out[::-1], .0035, .001, 'fletch', f.shift(0, 0, -.0017), True, 1))
    return g


# ------------------------------------------------------------------------------------------------ hair

def ae(px, py):
    """a point of the head crop of the front art (x5: 924 px per metre, chin at 545, 440) -> (az, el) on the hair's surface"""
    x, y = (px - 545) / 924, HH.CHIN + (440 - py) / 924 * 1.20              # the art looks up a little: the face is foreshortened
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


TIE = (180.0, 44.0)                          # where the ponytail is bound


def pulled(az, el, w, th=.011, lift=.006, puff=.006, n=12, reach=.95):
    """a strand combed back flat from the hairline at (az, el) to the tie"""
    b, a = HH.dir_of(az, max(el, 0.0)), HH.dir_of(*TIE)
    om = math.acos(max(-1, min(1, a.dot(b))))
    dn = math.radians(max(-el, 0.0))
    d = np.linspace(0, reach, n) * (om + dn)
    k = np.clip((d - dn) / om, 0, 1)
    D = (np.sin((1 - k) * om)[:, None] * b + np.sin(k * om)[:, None] * a) / math.sin(om)
    A = np.degrees(np.unwrap(np.arctan2(D[:, 0], D[:, 2])))
    E = np.degrees(np.arcsin(np.clip(D[:, 1], -1, 1))) - np.degrees(np.maximum(0, dn - d))
    S = HH.surf(A, E)
    N = norm(S - HH.CC)
    t = np.linspace(0, 1, n)
    P = S + N * (lift * smooth(0, .18, t) - .004 * (1 - smooth(0, .18, t)) + puff * np.sin(np.pi * t))[:, None]
    return HH.leaf(P, N, w, th, .9, late=True)


FRINGE = ((556, 326, .029, .002, .004, .014), (528, 306, .031, -.016, .005, .015), (498, 296, .030, -.028, .008, .013), (466, 320, .030, -.036, .012, .012), (446, 362, .026, -.032, .014, .011),
          (590, 300, .029, .016, .006, .014), (622, 292, .029, .028, .010, .013), (650, 330, .028, .034, .012, .012), (664, 372, .024, .030, .012, .011))


TAIL = ((-.016, .068, -.060), (-.056, .088, -.132), (-.112, .000, -.190), (-.158, -.170, -.214), (-.188, -.360, -.214), (-.222, -.540, -.214), (-.272, -.680, -.214))


def hair(fringe=FRINGE, braid=True, tail=TAIL, spread=(.112, .056), wave=0.0):
    """brown, combed back into a high ponytail that falls to the shoulder blades on the right; a swept fringe parted over the
    middle, long locks before the ears, a braid from the right temple to the tie"""
    HH.style(vol=.012, th=1.2, short=.02)
    L = []
    top = (4.0, 66.0)
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', top), **k))
    # combed back: nape, sides, crown
    for a in (180, 160, 141, 123, 106, -160, -141, -123, -106):
        L.append(pulled(a, -70 + 34 * (abs(a) < 130) + 16 * (abs(a) < 110), .034, lift=.005))
    for a, e in ((94, -8), (84, 6), (74, 22), (60, 34), (44, 44), (24, 52), (4, 56), (-16, 53), (-36, 46), (-54, 36), (-70, 24), (-84, 6), (-94, -8)):
        L.append(pulled(a, e, .033, lift=.010, puff=.011))
    # the braid
    if braid:
        p = np.array([HH.surf([a], [e])[0] for a, e in ((-70, 2), (-84, 14), (-104, 25), (-128, 34), (-152, 40))])
        p = catmull(p, 29)
        n = norm(p - HH.CC)
        L.append(sweep(p + n * .019, n, tube_profile(1.0, 7, .72), 'hair', scale=lambda t: ((.0165 + .0050 * abs(math.sin(t * 7 * math.pi))),) * 2))
        L[-1].puv, L[-1].pdim = [[(.5, .5)] * len(f) for f in L[-1].f], [[(.3, 0)] * len(f) for f in L[-1].f]
    # fringe: from the parting, swept to both sides; the longest between the eyes
    for px, py, w, bd, fl, lf in fringe:
        add(*ae(px, py), .05, w, .016, lf, .013, fl, bend=bd)
    for px, py in ((480, 256), (512, 246), (545, 250), (578, 240), (612, 256)):
        add(*ae(px, py), .10, .031, .010, .002, .006, .002, bend=.004)
    # the long locks before the ears, a thin stray one outside each
    for s, el in ((-1, -98), (1, -92)):
        add(s * 62, el, .20, .023, .013, .010, .012, .012, bend=s * .012, n=15)
        add(s * 72, el + 26, .22, .018, .011, .012, .012, .024, bend=s * -.010, side=s * 4, n=15)
        add(s * 54, -34, .18, .022, .012, .010, .011, .010, bend=s * .014)
    g = merged(*L)
    # the tie and the ponytail
    T = HH.surf([TIE[0]], [TIE[1]])[0]
    out = norm(T - HH.CC)
    T = T + out * .012
    u = norm(np.array([0, 1.0, -.62]))
    rng = np.random.RandomState(11)
    core = np.array([T] + [T + np.array(q) for q in tail])
    fine = catmull(core, 60)
    FT = norm(np.gradient(fine, axis=0))                                      # across the bundle: side, and away from the head / the back
    FB = norm(np.cross(FT, np.array([0, .35, 1.0])))
    FB = FB * np.sign(FB[-1, 0])
    FN = np.cross(FT, FB)
    FN = FN * np.sign(FN[-1, 2])
    k = np.linspace(0, 1, 60)
    # full locks round a core: each arches off the tie, runs in a slow S and turns out at its tip; short ones leave the bundle on the way
    LOCKS = [(j * 2 * math.pi / 5 + .5, .32, .97) for j in range(5)] + [(j * 2 * math.pi / 9, 1.0, (1.0, .84, .93, .78, .97, .88, .72, .92, .82)[j]) for j in range(9)] + [(a, 1.34, ln) for a, ln in ((2.6, .56), (3.5, .44), (4.4, .62), (1.5, .50), (5.6, .52))]
    for a, q, ln in LOCKS:
        n = 14
        t = np.linspace(0, 1, n)
        x = ln * t ** 1.45                                                    # closer steps where it arches off the tie
        at = lambda M: np.array([np.interp(x, k, M[:, d]) for d in range(3)]).T
        B_, N_ = norm(at(FB)), norm(at(FN))
        c = np.array([np.interp(x, k, fine[:, d]) for d in range(3)]).T
        sp = np.interp(x, [0, .05, .12, .20, .32, .55, .80, 1], [.004, .018, .044, .066, .084, .092, .086, .60 * spread[0]])
        off = B_ * (math.cos(a) * sp * q)[:, None] + N_ * (math.sin(a) * sp * q * .84 * (smooth(.0, .42, x) if math.sin(a) > 0 else 1))[:, None]   # on the inside of the arch they open late: no corner
        off += ((.016 + wave * .6) * smooth(.12, .5, x) * np.sin(8.0 * x + a * 1.7))[:, None] * np.array([1.0, .1, .6])
        off[:, 0] += (math.cos(a) * .8 - .45) * spread[1] * smooth(.45, 1.0, x)
        Q = catmull(c + off, 18)
        T_ = norm(np.gradient(Q, axis=0))
        N = catmull(B_ * math.cos(a) + N_ * (math.sin(a) * .9), 18)
        N = norm(N - T_ * np.sum(N * T_, 1, keepdims=True))
        Q, N = HH.turn_out(Q, N, (.75 if q < 1.1 else .95) * (.7 + .5 * rng.rand()), .62, .5 * math.sin(a * 3))
        g.merge(HH.leaf(Q, N, .052 if q < 1.1 else .030, .030 if q < 1.1 else .017, .14))
    # two short loops standing on the tie
    for sx, h, wd in ((-1, .060, .040), (1, .050, .046)):
        o = T + np.array([.012 * sx, .010, .012])
        q = catmull([o, o + [sx * wd * .35, h * .8, .006], o + [sx * wd, h, .0], o + [sx * wd * 1.15, h * .35, -.012], o + [sx * wd * .3, -.004, -.014]], 14)
        g.merge(HH.leaf(q, np.tile([0, .25, 1.0], (14, 1)), .024, .014, .9, late=True))
    g.normals = HH.soft_normals(g)
    return g


def tie():
    T = HH.surf([TIE[0]], [TIE[1]])[0]
    out = norm(T - HH.CC)
    c = T + out * .024 + [0, .010, 0]
    f = Frame(c, norm(out + [0, .15, 0]))
    ring = np.array([f.at(.034 * math.cos(t), .034 * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 17)])
    return sweep(ring, f.n, strap_profile(.020, .010), 'tan', cap=False)


# ------------------------------------------------------------------------------------------------ the bow and its arrow

# the upper limb in the bow's own axes (the lower one mirrors it): along the grip, away from the string
LIMB = [(.150, .000), (.240, .010), (.350, .016), (.470, .010), (.580, -.012), (.680, -.056), (.765, -.120), (.840, -.196), (.900, -.284), (.935, -.372), (.930, -.420)]
STRING = (.765, -.137)                                                      # where the string meets the limb (src/core/motion-next-archer.js BOW has the same)


def bow():
    """a long, strongly curved bow: wrapped grip, horned guards, pale limbs with a groove. Origin: middle of the grip; +y up; the string
    side is +x (the arrow flies to -x)"""
    g = Geo()
    P = np.array([(0, y, 0) for y in np.linspace(-.170, .170, 13)])
    g.merge(sweep(P, (0, 0, 1), tube_profile(.0230, 9, .0200), 'grip', scale=lambda q: (1 + .06 * math.cos(q * 14 * math.pi),) * 2))
    pr = [(-1, 0), (-.55, .80), (0, 1), (.55, .72), (.75, .30), (.62, 0), (.75, -.30), (.55, -.72), (0, -1), (-.55, -.80)]
    for s in (-1, 1):
        q = catmull([(-v, s * u, 0) for u, v in LIMB], 26)
        w = lambda t: (float(np.interp(t, [0, .10, .45, .80, .95, 1], [.036, .046, .040, .028, .016, .003])), float(np.interp(t, [0, .10, .45, .80, .95, 1], [.022, .021, .017, .013, .009, .003])))
        g.merge(sweep(q, (0, 0, 1), pr if s > 0 else [(a, -b) for a, b in pr][::-1], 'bow', scale=w))
        # guard: a dark collar with a horn to the front and a barb on the string side
        g.merge(sweep(np.array([(0, s * .150, 0), (0, s * .172, 0), (0, s * .205, 0)]), (0, 0, 1), tube_profile(1.0, 8), 'horn', scale=lambda t: (.043 - .006 * t, .034 - .006 * t)))
        for path, r0 in (([(-.012, s * .172, 0), (-.062, s * .200, 0), (-.112, s * .188, 0), (-.150, s * .148, 0)], .033),
                         ([(.010, s * .180, 0), (.054, s * .178, 0), (.092, s * .140, 0)], .026), ([(-.010, s * .205, 0), (-.040, s * .285, 0), (-.074, s * .345, 0)], .025),
                         ([(.014, s * .205, 0), (.036, s * .270, 0), (.026, s * .350, 0)], .020)):
            g.merge(sweep(catmull(path, 8), (0, 0, 1), tube_profile(1.0, 7), 'bow', scale=lambda t, r0=r0: (r0 * (1 - .92 * t ** 1.4),) * 2))
        if s > 0:                                                              # the blue stone in the upper guard, both faces
            for z in (-1, 1):
                f = Frame(np.array([-.004, .196, z * .030]), (0, 0, z))
                g.merge(ring_loop([(0, .036), (-.020, 0), (0, -.036), (.020, 0)], .0050, 'brass', f, .002, n=5))
                g.merge(pad([(0, .032), (-.017, 0), (0, -.032), (.017, 0)], .010, .004, 'gem', f, False, 2, bulge=.004))
        # the nock's binding
        i = int(np.argmin(np.abs(np.abs(q[:, 1]) - STRING[0])))
        g.merge(sweep(q[i - 1:i + 2], (0, 0, 1), tube_profile(.0305, 8, .0205), 'cord', cap=False))
    return g


def arrow():
    """origin: the nock; it points to -x"""
    g = Geo()
    X = np.array([-1.0, 0, 0])
    g.merge(sweep(np.array([X * d for d in (0, .30, .60, .770)]), (0, 0, 1), tube_profile(.0062, 6), 'shaft'))
    g.merge(sweep(np.array([X * d for d in (-.006, .016)]), (0, 0, 1), tube_profile(.0085, 6), 'fletch'))
    g.merge(sweep(np.array([X * d for d in (.755, .790, .870)]), (0, 0, 1), [(1, 0), (0, .35), (-1, 0), (0, -.35)], 'steel', flat=True, scale=lambda t: ((.010, .010), (.024, .020), (.0012, .0012))[int(round(t * 2))]))
    for k in range(3):
        a = k * 2 * math.pi / 3 + math.pi / 2
        n = np.array([0, math.cos(a), math.sin(a)])
        f = Frame(X * .085, np.cross(X, n), X)
        s = 1 if f.r.dot(n) > 0 else -1
        out = np.array([(.004, -.062), (.026, -.050), (.030, .030), (.018, .066), (.004, .074)]) * [s, 1]
        g.merge(pad(out if s > 0 else out[::-1], .0035, .001, 'fletch', f.shift(0, 0, -.0017), True, 1))
    return g


def weapons():
    return {'weapon_bow': bow(), 'weapon_arrow': arrow()}


# ------------------------------------------------------------------------------------------------ all parts

def cape_rule(p, P):
    """over the shoulder the cape goes with the arm (raising it lifts the cloth), front and back edges stay with the chest"""
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(.17, .33, abs(p[0]))) * float(smooth(2.10, 1.94, p[1]))
    k *= .92 - .35 * float(smooth(-.10, -.24, p[2]))
    c = float(smooth(1.95, 1.74, p[1])) * .16
    b = float(smooth(-.10, -.24, p[2])) * float(smooth(2.0, 1.76, p[1])) * .45 * (1 - k)
    return {'shoulder' + s: k * (1 - c), 'cape' + s: k * c, 'hood': b, 'waist': 1 - k - b}


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    e = float(smooth(P['elbow' + s][1] + .075, P['elbow' + s][1] - .055, p[1]))
    k = float(smooth(.20, .13, abs(p[0]))) * float(smooth(1.88, 2.02, p[1])) * .6
    return {'shoulder' + s: (1 - e) * (1 - k), 'elbow' + s: e * (1 - k), 'waist': k}


def bell_rule(p, P):
    e = float(smooth(P['elbowL'][1] + .20, P['elbowL'][1] - .08, p[1])) * .95          # the hem stays round the forearm when the elbow bends
    c = float(smooth(1.85, 1.60, p[1])) * .12 * (1 - e)
    return {'shoulderL': (1 - e) * (1 - c), 'elbowL': e * (1 - c), 'capeL': c}


def coat_rule(p, P):
    """like the swordsman's skirt, but the long points below the knee keep more of the hips: they trail, they do not kick"""
    w = skirt_rule(p, P)
    k = .30 * float(smooth(.95, .55, p[1]))
    out = {b: v * (1 - k) for b, v in w.items()}
    out['root'] = out.get('root', 0) + k
    return out


def hood_rule(p, P):
    """the hood's roll stays round the neck when the bow arm comes up, so it does not climb over the mouth"""
    w = GA.hood_rule(p, P)
    out = {b: v * (.35 if b.startswith('shoulder') else 1) for b, v in w.items()}
    out['waist'] += 1 - sum(out.values())
    return out


def strip_rule(p, P):
    """the orange strips hang on the front of the thigh all the way down: a knee coming forward carries them, it does not come out through them"""
    w = skirt_rule(p, P)
    r = 'clothFR' if p[0] > 0 else 'clothFL'
    k = sum(v for b, v in w.items() if b.startswith('cloth'))
    out = {b: v for b, v in w.items() if not b.startswith('cloth')}
    out[r] = k
    return out


def twin_shape(P):
    """the right arm (-x): the shirt sleeve lies flat under the coat's wide sleeve"""
    P = P.copy()
    dx, y = P[:, 0] + SHX, P[:, 1]
    q = np.hypot(dx, P[:, 2])
    k = smooth(1.500, 1.530, y) * smooth(2.02, 1.96, y) * (np.abs(P[:, 0]) > .10)
    f = 1 + ((.060 + np.maximum(q - .060, 0) * .22) / np.maximum(q, .060) - 1) * k * (q > .060) * (q < .16)
    P[:, 0] = -SHX + dx * f
    P[:, 2] *= f
    return P


SPREAD_Z = (2.03, 1.74)                           # build_next.py spread_arms


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.905)
    hh = HH.parts()
    for k in ('skull', 'face', 'ear', 'scalp'):
        out[k] = hh[k]
    T = np.array(AUX_POS['hairB'])

    def locks(p, P):
        tail = float(smooth(T[2] - .012, T[2] - .050, p[2]))                  # behind the tie: the ponytail
        low = float(smooth(2.42, 2.10, p[1])) * .85 * tail
        f = float(smooth(.10, .17, p[2]) * smooth(2.50, 2.36, p[1])) * .50 * (1 - tail)
        return {'head': (1 - tail) * (1 - f), 'hairF': f, 'hairB': tail - low, 'ahoge': low}
    put('hair', hair(), locks, .95)
    put('tie', tie(), lambda p, P: {'head': 1.0}, 1.1)
    sh, ve, cp = shirt(), vest(), cape()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', GA.collar(), GA.collar_rule, .9)
    hd = GA.hood(17, 343)
    put('hood', hd, hood_rule, .95)
    put('shirt', sh, tor, .8)
    put('vest', ve, tor, .9)
    put('clasp', clasp(merged(hd, cp)), lambda p, P: {'waist': 1.0}, 1.3)
    put('tunic', tunic(), skirt_rule, .9)
    put('harness', harness(merged(sh)), tor, 1.1)
    put('baldric', baldric(merged(sh, ve)), tor, 1.15)
    put('cape', cp, cape_rule, .95)
    put('coat', coat(), coat_rule, .85)
    put('ribbon', ribbon(), strip_rule, 1.0)
    put('sleeve', sleeve(), sleeve_rule, .85, True)
    put('bell', bell(), bell_rule, .9)
    put('forearm', forearm(), W.arm(), .95, True)
    put('glove', glove(), GA.hand_rule, 1.1, True)
    base = merged(sh, ve, tunic())
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('hanging', hanging(merged(sh, tunic())), skirt_rule, 1.1)
    put('pouches', pouches(merged(sh, tunic())), lambda p, P: {'spine': .4, 'root': .6}, 1.05)
    put('quiver', quiver(), lambda p, P: {'waist': 1.0}, .95)
    put('pants', pants(), W.leg(), .7, True)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """clear grey-green eyes, long lashes, slim brown brows, a small mouth"""
    FP.IRIS = (0x596252, 0x98a28b, 0xc6cba8, 0x2a2e28, 0x171a17)
    FP.BROW, FP.BROW_TH = 0x5b3d31, .68
    FP.MOUTH, FP.LIP, FP.BLUSH = .74, 1.7, 2.4
    FP.EYE.update(w=29.6, h=16.8, x=27.6)
    FP.EXP['neutral'].update(up=.78, lo=.84, slant=.6, brow=(3.4, -.8, .8), mouth=dict(w=12.0, curve=-.1, open=0))
    # the art: soft full cheeks down to the mouth, a small chin; nose and mouth a little higher than the swordsman's
    HH.WIDTH = [(178, 1.0), (192, .95), (204, .90), (216, .885), (232, .875), (244, .865), (252, .835), (258, .795), (264, .735), (270, .675), (276, .63), (281, .62)]
    HH.RISE = [(222, 0.0), (234, 5.0), (244, 5.2), (257, 3.6), (266, 2.6), (272, 2.4), (277, 2.4), (281, 2.4)]
    HH.NOSE = .40
    FP.NOSE, HH.NOSE = 0.55, 0.4
    FP.style(skin=0xf6bfa8, IRIS_R=1.38, IRIS_H=1.16, IRIS_TOP=.74, LASH=1.35, IRIS_UP=2.0)
