"""CHARACTER-REBUILD-NEXT: the archer, layer by layer, read off the main design sheet's archer.

Measurements: the sheet's full-body front art, enlarged x4: 739 px per metre, sole at row 1980, body axis at column 440 (the
figure is turned a little to its right). x is image right seen from the front = the character's left. Side and back are the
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
PX = lambda x, y: ((x - 440) / 739, (1980 - y) / 739)

COLOURS = {
    'olive': (0x696149, 0x524b3a, 0x8b816a, 0x7d7252, .84, 0, .32, 'cloth'),
    'trim': (0x7e7359, 0x675e49, 0xa09378, 0x8f8158, .80, 0, .30, 'cloth'),
    'lining': (0x3f3b34, 0x312e29, 0x5b554b, None, .90, 0, .30, 'cloth'),
    'coat': (0x474143, 0x363133, 0x655d5c, 0x6f655c, .90, 0, .30, 'cloth'),          # the hood
    'dark': (0x35302f, 0x292526, 0x524a48, 0x6a5e52, .88, 0, .30, 'cloth'),
    'tan': (0x6a5a45, 0x54472f, 0x8c7a5c, 0x9a8052, .72, 0, .30, 'leather'),
    'pants': (0x343033, 0x282528, 0x4c4749, None, .92, 0, .35, 'cloth'),
    'rib': (0x3c3739, 0x2e2a2c, 0x544d4d, None, .92, 0, .5, 'rib'),
    'leather': (0x66503d, 0x4b392c, 0x927558, 0xa98a62, .56, 0, .35, 'leather'),
    'leather_dk': (0x40342d, 0x2f2622, 0x68554a, None, .58, 0, .35, 'leather'),
    'boot_cap': (0x55463b, 0x3f342c, 0x7f6b59, None, .46, 0, .30, 'leather'),
    'glass': (0x4a525a, 0x3a4148, 0x6d757c, None, .12, 0, .0, 'skin'),
    'hair': (0x9a7f67, 0x6f5747, 0xc6ac90, None, .60, 0, .5, 'hair'),
    'hair_dk': (0x7a6250, 0x6a5445, 0x7a6250, None, .75, 0, .0, 'skin'),
    'bow': (0x7a6650, 0x5b4a39, 0xbba888, None, .48, 0, .30, 'leather'),
    'horn': (0x4a3f38, 0x372f2a, 0x7c6d60, None, .45, 0, .30, 'leather'),
    'fletch': (0xdccfb8, 0xc4b498, 0xeee4d2, None, .80, 0, .25, 'cloth'),
    'shaft': (0x3a2f28, 0x2c241f, 0x5a4a3e, None, .70, 0, .2, 'leather'),
}
AUX_POS = {'capeL': (-.27, 1.90, 0.0), 'capeR': (.27, 1.90, 0.0), 'hood': (0.0, 2.08, -.16), 'ahoge': (0.0, 2.60, .05)}

# y: half width, front z, back z: the shirt
TORSO = [(2.13, .068, .100, -.034), (2.10, .100, .112, -.058), (2.05, .158, .124, -.088), (2.00, .196, .142, -.106), (1.90, .192, .162, -.120), (1.80, .180, .166, -.118),
         (1.68, .166, .158, -.112), (1.58, .176, .164, -.120), (1.45, .204, .182, -.146), (1.35, .214, .188, -.156), (1.24, .222, .194, -.166)]
# the coat's cone from the belt down
CONE = [(1.72, .172, .166, -.120), (1.60, .188, .182, -.134), (1.45, .224, .206, -.178), (1.30, .262, .226, -.226), (1.10, .312, .250, -.280),
        (.90, .358, .268, -.328), (.70, .398, .284, -.372), (.50, .430, .296, -.410), (.24, .462, .304, -.446)]


def band(P, w, off, mat, th=.005, side='bottom', m=3):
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
    return cloth(out, th, mat, inner=1)


def shirt():
    """the charcoal shirt: smooth over the chest, pulled in by the belts, a loose hem that rises in the middle"""
    ys = np.array([2.12, 2.08, 2.03, 1.98, 1.92, 1.86, 1.80, 1.74, 1.68, 1.62, 1.57, 1.52, 1.48, 1.44])
    az = np.arange(180, 540, 9.0)
    a, y = R(az)[None], ys[:, None]
    P = body_grid(TORSO, az, ys)
    d = .008 * smooth(1.86, 1.76, y) * smooth(1.62, 1.70, y) * (crease(4 * a + 16 * y) - .5) + .012 * smooth(1.60, 1.46, y) * (crease(3.5 * a + 3 * y + .6) - .4)
    P = push(P, d, True)
    P[..., 1] += .022 * smooth(1.58, 1.44, y) * np.exp(-((a - 2 * np.pi) / .35) ** 2) - .016 * smooth(1.58, 1.44, y) * np.exp(-((np.abs(a - 2 * np.pi) - .9) / .4) ** 2)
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
    a0 = np.interp(y, [1.655, 1.80, 1.95, 2.075], [17, 23, 28, 38])
    a1 = np.interp(y, [1.655, 1.80, 1.95, 2.075], [328, 322, 321, 318])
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
    g.merge(band(P, .042, .0050, 'trim', side='bottom'))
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
    hemL = [(20, .985), (34, .965), (58, .935), (72, .880), (84, .640), (94, .400), (102, .270), (112, .400), (126, .560), (150, .640), (170, .600), (186, .560)]
    a = _panel(36, 184, 1.665, hemL, .034, 'olive', 31, 17, bump(100, 26, .105), top_az=(13, 184), ph=.4)
    g.merge(a)
    hemR = [(176, .600), (200, .655), (222, .600), (240, .470), (252, .345), (262, .520), (276, .760), (296, .930), (316, .985), (330, 1.0)]
    b = _panel(177, 312, 1.665, hemR, .040, 'olive', 29, 17, bump(252, 24, .085), top_az=(176, 322), ph=1.7)
    g.merge(b)
    for q in (a, b):
        g.merge(band(q.P, .040, .0050, 'trim', side='bottom'))
    g.merge(band(a.P, .030, .0045, 'trim', side='left'))
    g.merge(band(b.P, .030, .0045, 'trim', side='right'))
    # the embroidery near the longest point
    k = a.P[-3, 13:17]
    n = grid_normals(a.P)[-3, 13:17]
    for i in range(3):
        o = k[i] + n[i] * .0085
        g.merge(sweep(np.array([o + [0, .05, 0], o + [.004, .010, 0] + (k[i + 1] - k[i]) * .35, o + [0, -.005, 0] + (k[i + 1] - k[i]) * .1]), n[i], strap_profile(.0042, .0012), 'brass'))
    return g


def ribbon():
    """the narrow strip that hangs from the belt over the left hip, light edges, a pointed end"""
    az = np.linspace(58, 68, 5)
    v = np.linspace(0, 1, 13)
    y = 1.60 * (1 - v[:, None]) + np.interp(az, [58, 63, 68], [.800, .690, .790])[None] * v[:, None]
    P = body_grid(CONE, np.repeat(az[None], 13, 0) + 0, y, (.070 + .045 * v[:, None] ** 1.5) * np.ones((1, 5)))
    c = P.mean(1, keepdims=True)
    P = c + (P - c) * (1.0 + .25 * v[:, None, None]) * [1, 1, 1]
    P[..., 1] = y
    g = cloth(P, .007, 'olive', 'trim', inner='full')
    for s in ('left', 'right'):
        g.merge(band(P, .010, .0040, 'trim', side=s, m=2))
    g.merge(band(P, .040, .0045, 'trim', side='bottom', m=2))
    return g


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

def goggles(under):
    """the goggles pulled down over the hood: two leather cups with brass rims, lying on the chest under the throat"""
    g, fr = Geo(), []
    for s, cy, nz in ((-1, 2.058, .30), (1, 2.076, .30)):
        n = norm(np.array([.30 * s, nz, 1.0]))
        f = Frame(np.array([.071 * s, cy, .186]), n, roll=-.16 * s)
        fr.append(f)
        o = np.array([(-.062, .012), (-.050, -.036), (-.014, -.054), (.032, -.050), (.062, -.022), (.068, .020), (.048, .046), (.008, .052), (-.034, .048), (-.056, .034)])
        o = o if s > 0 else (o * [-1, 1])[::-1]
        o = catmull(np.vstack([o, o[:1]]), 25)[:-1]
        o = o if GA._area(o) > 0 else o[::-1]
        g.merge(pad(o * 1.10, .026, .006, 'leather', f, True, 2))
        g.merge(ring_loop(o * 1.03, .0100, 'leather', f, .028, ry=.0090, n=7))
        g.merge(ring_loop(o * .95, .0044, 'brass', f, .036, n=5))
        g.merge(pad(o * .92, .010, .004, 'glass', f.shift(0, 0, .023), False, 2, bulge=.010))
        for t in (0, 6, 12, 18):
            p = o[t] * 1.03
            g.merge(rivet(f.shift(p[0], p[1], .036), .0046, .003))
        # the strap: up over the hood's rim, into the neck
        q = catmull([f.at(.062 * s, .010, .016), f.at(.094 * s, .030, .010), (s * .190, 2.150, .120), (s * .196, 2.200, .060), (s * .165, 2.196, .020)], 12)
        g.merge(sweep(q, norm(q - [0, 2.08, .02]), strap_profile(.028, .006), 'leather', edge=True))
    a, b = fr
    mid = (a.at(.060, .012, .022) + b.at(-.060, .012, .022)) / 2 + [0, .004, .010]
    g.merge(sweep(catmull([a.at(.050, .010, .022), mid, b.at(-.050, .010, .022)], 9), (0, .3, 1), strap_profile(.022, .009), 'leather'))
    return g


def harness(under):
    """the thin crossed straps over the shirt with their diamond ring, and the quiver's strap over the left shoulder"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    for s in (-1, 1):
        for pts in ([fx(s * .012, 1.932), fx(s * .060, 2.000), fx(s * .100, 2.060)], [fx(s * .012, 1.905), fx(s * .070, 1.820), fx(s * .118, 1.735)]):
            q, P, N = strap(w, GA._unwrap(pts), .024, .006, 'leather_dk', 10, .003)
            g.merge(q)
        g.merge(rivet(on_path(P, N, .45, .006), .0045))
    f = w.frame(w.az_of(0, 1.918), 1.918, .009)
    g.merge(ring_loop([(0, .040), (-.032, 0), (0, -.040), (.032, 0)], .0062, 'brass', f, .004, n=6))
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
    for x, wd in ((-.068, .086), (.030, .070)):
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
    f = w.frame(26, 1.585, .056)
    o = np.array([(-.062, .040), (-.050, -.010), (.050, -.086), (.074, -.070), (.030, .044)])
    g.merge(pad(o, .008, .003, 'tan', f, True, 2))
    g.merge(ring_loop(GA.inset_loop(o, .005) if hasattr(GA, 'inset_loop') else o * .92, .0030, 'leather_dk', f, .008, n=4))
    g.merge(pad(rounded_rect(.034, .034, .006, 2), .006, .002, 'leather', f.shift(-.018, .004, .008)))
    g.merge(rivet(f.shift(-.018, .004, .013), .009, .005))
    return g


def hanging(under):
    """the long belt end down the front: brass chevron near its tip"""
    w = Wrap(under)
    ys = np.linspace(1.640, 1.262, 11)
    P = np.array([[.046 + .006 * (1.64 - y), y, max(.182, w.radius(12, y) * .98 + .025) + .018 + .016 * float(smooth(1.5, 1.26, y))] for y in ys])
    N = np.tile(norm([.06, .03, 1.0]), (11, 1))
    g = sweep(P, N, strap_profile(.066, .009), 'leather', edge=True, scale=lambda t: (.92 + .10 * t, 1))
    for t in (.40, .50, .60):
        g.merge(rivet(on_path(P, N, t, .009), .0048))
    f = on_path(P, N, .87, .009)
    for d in (0, .018):
        g.merge(sweep(np.array([f.at(-.020 + d, -.028), f.at(.004 + d, 0), f.at(-.020 + d, .028)]), f.n, strap_profile(.007, .003), 'brass'))
    return g


def pouches(under):
    w = Wrap(under)
    g = Geo()

    def at(a, y, off, roll=0.0):
        f = w.frame(a % 360, y, off, roll)
        return Frame(f.o, norm(f.n * [1, .25, 1]), f.u)
    g.merge(pouch(at(-46, 1.545, .046, -.06), .120, .150, .060))
    g.merge(pouch(at(-54, 1.400, .060, -.04), .110, .175, .056))
    g.merge(pouch(at(-140, 1.440, .050), .165, .180, .062))                   # behind the right hip
    # the flat leather case that hangs under them
    f = at(-54, 1.225, .066, -.03)
    g.merge(pad([(-.046, .130), (-.052, -.125), (.046, -.140), (.052, .130)], .026, .008, 'leather', f, True, 3))
    for x in (-.026, .026):
        g.merge(sweep(np.array([f.at(x, .128, .024), f.at(x, 0, .028), f.at(x, -.124, .026)]), f.n, strap_profile(.014, .004), 'leather_dk', edge=True))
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
    """a point of the front art -> (az, el) on the hair's surface (the head is turned about 8 degrees to its right)"""
    x, y = (px - 452) / 739, (1980 - py) / 739
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


def hair():
    """light brown, soft and unruly: parted over the brow's middle, tips that curl out all round, a large open loop on the crown"""
    L = []
    top = (8.0, 74.0)
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', top), **k))
    # nape
    for i, a in enumerate((-168, -150, -132, 128, 146, 164, 180)):
        add(a, -84 + 6 * (i % 2), .52, .028, .012, .003, .008, .030, bend=.010 * (-1) ** i, side=9 * (-1) ** i)
    for i, a in enumerate((-160, -140, -124, 124, 140, 158, 178)):
        add(a, -56 + 7 * (i % 2), .42, .032, .015, .008, .012, .050, bend=.016 * (-1) ** i, side=11 * (-1) ** i)
    # back: three tiers of curls
    for i, a in enumerate((-172, -146, -120, 120, 146, 170)):
        add(a, -26 + 8 * (i % 2), .30, .037, .018, .016, .015, .066, bend=.020 * (-1) ** i, side=13 * (-1) ** i)
    for i, a in enumerate((-160, -132, -108, 112, 134, 160, 186)):
        add(a, 2 + 9 * (i % 2), .16, .036, .019, .023, .017, .070, bend=-.020 * (-1) ** i, side=14 * (-1) ** i)
    for i, a in enumerate((-146, -112, 116, 146, 176)):
        add(a, 28 + 7 * (i % 2), .05, .034, .018, .029, .016, .060, bend=.018 * (-1) ** i, side=15 * (-1) ** i)
    # sides: the curled tips of the silhouette, both sides as drawn
    for px, py, s0, w, fl, bd, lf in ((330, 212, .20, .032, .080, -.020, .018), (322, 178, .14, .032, .078, .020, .022), (346, 140, .08, .030, .070, .018, .026), (352, 250, .30, .028, .046, -.014, .013),
                                      (366, 282, .36, .025, .034, -.012, .010), (588, 150, .08, .032, .080, .020, .026), (592, 196, .16, .033, .078, -.020, .021), (584, 224, .24, .031, .060, -.016, .016),
                                      (570, 246, .30, .026, .046, .012, .012), (556, 110, .02, .030, .060, .022, .030)):
        a, e = ae(px, py)
        s = 1 if a > 0 else -1
        add(a + s * 6, e, s0, w, .018, lf, .016, fl, bend=bd, side=s * 9)
    for s in (-1, 1):                                                        # behind the temples, over the ears
        add(s * 98, -14, .34, .031, .014, .010, .012, .024, bend=s * .010, side=s * 7)
        add(s * 114, -34, .36, .031, .014, .009, .012, .030, bend=s * -.010, side=s * 8)
        add(s * 50, -6, .20, .026, .012, .004, .008, .004, bend=s * .006)
        add(s * 86, 22, .10, .034, .017, .020, .016, .034, bend=s * .012, side=s * 6)
    # long side locks in front of the ears
    for px, py, w, bd, fl in ((380, 292, .023, -.014, .012), (384, 262, .026, -.018, .020), (536, 278, .024, .012, .006), (552, 250, .026, .016, .018)):
        add(*ae(px, py), .16, w, .014, .010, .012, fl, bend=bd)
    # fringe: the part is over the +x brow; the big lock ends between the eyes, the next ones sweep to -x
    for px, py, w, bd, fl, lf in ((474, 226, .029, -.008, .004, .014), (446, 206, .030, -.018, .006, .013), (420, 196, .030, -.026, .010, .012), (392, 208, .029, -.030, .016, .012),
                                  (506, 180, .025, .014, .008, .016), (528, 202, .028, .026, .012, .016), (549, 224, .026, .030, .018, .015)):
        add(*ae(px, py), .06, w, .017, lf, .013, fl, bend=bd)
    for px, py in ((410, 184), (436, 188), (462, 190), (500, 160), (530, 178)):
        add(*ae(px, py), .10, .030, .010, .001, .006, .002, bend=.004)
    # crown layer over the parting
    add(-66, 34, .02, .034, .017, .022, .018, .050, bend=-.018, side=-10)
    add(66, 30, .0, .036, .018, .026, .018, .052, bend=.018, side=10)
    add(-30, 40, .0, .034, .016, .018, .014, .010, bend=-.020)
    add(180, 50, .0, .034, .016, .030, .016, .054, bend=.016, side=16)
    g = merged(*L)
    # the loops: the large one from the crown up over to -x and down onto the fringe, a small open one beside it, a curl to +x
    b = HH.surf([top[0]], [top[1]])[0]
    p = lambda x, y, z: ((x - 452) / 739, (1980 - y) / 739 + .030, b[2] + z)     # over the crown's locks

    def loop(pts, w, th, late=True):
        q = catmull(pts, 24)
        t = HH.frames(q, (0, 0, 1))[0]
        n = norm(np.cross(t, np.tile([0, 0, 1.0], (24, 1))) + np.array([0, 0, .55]))
        c = q.mean(0)
        n = n * np.sign(np.sum(n * (q - c), 1, keepdims=True) + 1e-9)
        g.merge(HH.leaf(q, n, w, th, .9, late=late))
    loop([b + [.012, -.006, 0], p(488, 86, .010), p(484, 58, .014), p(454, 40, .016), p(420, 50, .014), p(402, 84, .016), p(400, 124, .030), p(412, 156, .052)], .025, .011)
    loop([b + [-.020, -.010, .004], p(404, 74, .0), p(384, 74, -.004), p(370, 92, -.006), p(372, 106, -.002)], .015, .008)
    g.normals = HH.soft_normals(g)
    return g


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
        w = lambda t: (float(np.interp(t, [0, .10, .45, .80, .95, 1], [.030, .034, .028, .020, .012, .003])), float(np.interp(t, [0, .10, .45, .80, .95, 1], [.022, .021, .017, .013, .009, .003])))
        g.merge(sweep(q, (0, 0, 1), pr if s > 0 else [(a, -b) for a, b in pr][::-1], 'bow', scale=w))
        # guard: a dark collar with a horn to the front and a barb on the string side
        g.merge(sweep(np.array([(0, s * .150, 0), (0, s * .172, 0), (0, s * .205, 0)]), (0, 0, 1), tube_profile(1.0, 8), 'horn', scale=lambda t: (.034 - .006 * t, .028 - .006 * t)))
        for path, r0 in (([(-.012, s * .172, 0), (-.050, s * .190, 0), (-.088, s * .180, 0), (-.112, s * .156, 0)], .022),
                         ([(.010, s * .180, 0), (.044, s * .176, 0), (.070, s * .150, 0)], .018), ([(-.010, s * .205, 0), (-.030, s * .270, 0), (-.050, s * .312, 0)], .017),
                         ([(.014, s * .205, 0), (.030, s * .262, 0), (.022, s * .330, 0)], .014)):
            g.merge(sweep(catmull(path, 8), (0, 0, 1), tube_profile(1.0, 7), 'bow', scale=lambda t, r0=r0: (r0 * (1 - .92 * t ** 1.4),) * 2))
        # the nock's binding
        i = int(np.argmin(np.abs(np.abs(q[:, 1]) - STRING[0])))
        g.merge(sweep(q[i - 1:i + 2], (0, 0, 1), tube_profile(.021, 8, .0165), 'cord', cap=False))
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
    k = float(smooth(.12, .30, abs(p[0]))) * float(smooth(2.12, 1.98, p[1]))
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
    e = float(smooth(P['elbowL'][1] + .30, P['elbowL'][1] - .06, p[1])) * .58
    c = float(smooth(1.85, 1.52, p[1])) * .16
    return {'shoulderL': (1 - e) * (1 - c), 'elbowL': e * (1 - c), 'capeL': c}


def coat_rule(p, P):
    """like the swordsman's skirt, but the long points below the knee keep more of the hips: they trail, they do not kick"""
    w = skirt_rule(p, P)
    k = .30 * float(smooth(.95, .55, p[1]))
    out = {b: v * (1 - k) for b, v in w.items()}
    out['root'] = out.get('root', 0) + k
    return out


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
    hr = hair()
    top = float(hr.V()[:, 1].max())

    def locks(p, P):
        a = float(smooth(top - .080, top - .045, p[1]))
        f = float(smooth(.10, .17, p[2]) * smooth(2.56, 2.42, p[1])) * .50
        b = float(smooth(.03, -.08, p[2]) * smooth(2.52, 2.30, p[1])) * .55
        return {'head': (1 - a) * (1 - f - b), 'ahoge': a, 'hairF': f * (1 - a), 'hairB': b * (1 - a)}
    put('hair', hr, locks, .95)
    sh, ve, cp = shirt(), vest(), cape()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', GA.collar(), GA.collar_rule, .9)
    hd = GA.hood()
    put('hood', hd, GA.hood_rule, .95)
    put('goggles', goggles(hd), lambda p, P: {'waist': 1.0}, 1.15)
    put('shirt', sh, tor, .8)
    put('vest', ve, tor, .9)
    put('harness', harness(merged(sh)), tor, 1.1)
    put('baldric', baldric(merged(sh, ve)), tor, 1.15)
    put('cape', cp, cape_rule, .95)
    put('coat', coat(), coat_rule, .85)
    put('ribbon', ribbon(), coat_rule, 1.0)
    put('sleeve', sleeve(), sleeve_rule, .85, True)
    put('bell', bell(), bell_rule, .9)
    put('forearm', forearm(), W.arm(), .95, True)
    put('glove', glove(), GA.hand_rule, 1.1, True)
    base = merged(sh, ve)
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('hanging', hanging(merged(sh)), skirt_rule, 1.1)
    put('pouches', pouches(merged(sh)), lambda p, P: {'spine': .4, 'root': .6}, 1.05)
    put('quiver', quiver(), lambda p, P: {'waist': 1.0}, .95)
    put('pants', GA.pants_leg(), W.leg(), .7, True)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """calm, narrow grey-amber eyes under light straight brows, a small level mouth"""
    FP.IRIS = (0x5d4c3a, 0x9a8258, 0xb9a06c, 0x32281e, 0x1d1712)
    FP.BROW, FP.BROW_TH = 0x6b5140, .85
    FP.MOUTH, FP.LIP, FP.BLUSH = .92, .80, 1.1
