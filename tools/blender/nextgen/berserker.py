"""CHARACTER-REBUILD-NEXT: the berserker, read off main-pattern-sheet-v4.

Measurements on the front art (184.4 px per metre in the sheet's own pixels, sole at row 495, body axis at column 1088): chin 2.19,
belt 1.58, waistband's top 1.70, sleeve hem 1.50, front straps 1.07, flaps .81-.86, the coat's points .46-.50, trouser cuff .54,
boot .41. The widest man of the nine: sleeves out to .60 on each side, fur piled on the right shoulder. +x = image right = the
character's left. Side and back are the approved completion (docs/CHARACTER_DESIGN_SHEETS.md): the fur goes round the right shoulder
to the right of the back and only a thin edge lies on the left, its tail hangs behind the right hip; one red cloth behind; the axe
lies aslant on the back, head over the left shoulder; the broad blade hangs at the right hip and trails backward.
Body in the rig's rest pose (rig_berserker_sheet: the swordsman's skeleton with wider shoulders).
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
import rogue as RO
from garment import body_grid, crease, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, ring_loop, rivet,
                 rounded_rect, smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX = .3050
AX = 1088.0                                    # the body's axis in the sheet's pixels
PX = lambda x, y: ((x - AX) / 184.4, (495 - y) / 184.4)

SHEEN = 0xa86058                               # the band of light on the hair
COLOURS = {
    'red': (0x9c3a37, 0x7e2c2b, 0xc4605a, 0x54302c, .84, 0, .30, 'cloth'),
    'red_dk': (0x742a29, 0x5c2021, 0x94423f, 0x54302c, .86, 0, .30, 'cloth'),
    'black': (0x39343a, 0x2b272c, 0x5a535a, None, .84, 0, .30, 'cloth'),
    'pants': (0x2c292c, 0x222022, 0x434044, None, .90, 0, .32, 'cloth'),
    'rib': (0x3a353a, 0x2b272b, 0x544d53, None, .92, 0, .5, 'rib'),
    'fur': (0xcabfb2, 0x9a8b7e, 0xf0e8dd, None, .92, 0, .5, 'hair'),
    'fur_dk': (0xa09184, 0x8b7d71, 0xb8aa9c, None, .95, 0, .0, 'skin'),
    'leather': (0x57443a, 0x40322b, 0x86695a, 0x9a8060, .54, 0, .35, 'leather'),
    'leather_dk': (0x3b3334, 0x2b2627, 0x625654, None, .56, 0, .35, 'leather'),
    'boot_cap': (0x51433a, 0x3d322b, 0x7a6554, None, .44, 0, .30, 'leather'),
    'hair': (0x683633, 0x3f2124, 0x945049, None, .58, 0, .5, 'tuft'),
    'hair_dk': (0x5a2a2a, 0x482122, 0x5a2a2a, None, .75, 0, .0, 'skin'),
    'steel': (0xa9adb4, 0x83888f, 0xdde1e6, None, .36, .75, .15, 'metal'),
    'iron': (0x5d5a5c, 0x474547, 0x8b8788, None, .46, .55, .25, 'metal'),
    'hide': (0x94847a, 0x74665e, 0xbcaea2, None, .80, 0, .35, 'leather'),
    'gilt': (0xb08d5c, 0x84673f, 0xdcbf8d, None, .32, 1, .15, 'metal'),
    'haft': (0x5a3f35, 0x432e27, 0x7e5c4d, None, .50, 0, .30, 'leather'),
    'patch': (0xa8463c, 0x8a3631, 0xcf7a68, 0xc79a68, .80, 0, .30, 'cloth'),
    'slate': (0x5f6570, 0x4b505a, 0x868c97, None, .80, 0, .30, 'cloth'),
}
AUX_POS = {'capeL': (-.335, 1.88, 0.0), 'capeR': (.335, 1.88, 0.0), 'hood': (-.10, 2.06, -.17), 'sheath': (.10, 1.80, -.25)}

# y: half width, front z, back z
TORSO = [(2.16, .076, .108, -.034), (2.10, .124, .122, -.066), (2.05, .205, .138, -.098), (2.00, .250, .160, -.118), (1.93, .252, .186, -.132),
         (1.86, .238, .190, -.136), (1.78, .214, .176, -.130), (1.68, .192, .164, -.122), (1.58, .196, .170, -.128), (1.45, .214, .182, -.146), (1.35, .222, .190, -.158)]
# the coat hangs from the shoulders outside the belts
COAT = [(2.10, .190, .150, -.110), (2.05, .240, .166, -.138), (1.98, .272, .184, -.158), (1.86, .272, .196, -.172), (1.70, .262, .196, -.180), (1.58, .270, .206, -.192),
        (1.40, .306, .232, -.236), (1.20, .356, .262, -.290), (1.00, .404, .288, -.340), (.80, .446, .310, -.386), (.60, .505, .336, -.430), (.40, .545, .352, -.466)]
CONE = [(1.72, .200, .180, -.134), (1.60, .206, .184, -.140), (1.45, .234, .206, -.168), (1.30, .266, .228, -.200), (1.10, .310, .256, -.246), (.90, .350, .280, -.290), (.70, .386, .300, -.330)]


# ------------------------------------------------------------------------------------------------ body and shirt

def torso_skin():
    """the bare chest and belly that the open vest shows"""
    ys = np.linspace(2.12, 1.62, 27)
    az = np.linspace(-66, 66, 31)
    P = body_grid(TORSO, az, ys)
    x, y = P[..., 0], P[..., 1]
    g = lambda cx, cy, sx, sy: np.exp(-(((np.abs(x) - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
    d = .030 * g(.088, 1.950, .068, .050) - .018 * np.exp(-(x / .013) ** 2) * smooth(2.03, 1.98, y) * smooth(1.66, 1.72, y)      # pecs, the middle line
    d -= .013 * np.exp(-((y - (1.885 + .10 * np.abs(x))) / .011) ** 2) * smooth(.16, .10, np.abs(x))                                # under the pecs
    for cy in (1.845, 1.788, 1.728):
        d += .013 * g(.036, cy, .026, .024)
    for cy in (1.816, 1.758):
        d -= .008 * np.exp(-((y - cy) / .007) ** 2) * smooth(.075, .055, np.abs(x))
    d -= .010 * np.exp(-((np.abs(x) - .078) / .010) ** 2) * smooth(1.88, 1.84, y)                                                   # the side of the abs
    d += .010 * np.exp(-((y - (2.062 - .10 * np.abs(x))) / .011) ** 2) * smooth(.020, .05, np.abs(x))                               # collar bones
    return cloth(push(P, d), .003, 'skin', inner=None, hem=(0, 0, 0, 0))


def neck():
    ys = np.array([2.33, 2.28, 2.23, 2.18, 2.14, 2.10, 2.06])
    t = interp([(2.33, .080, .060), (2.23, .080, .050), (2.16, .084, .044), (2.10, .100, .040), (2.06, .140, .036)], ys)
    az = np.arange(0, 360, 18.0)
    P = np.array([np.stack([q * np.sin(R(az)), np.full(len(az), y), z + min(q, .092) * 1.02 * np.cos(R(az))], -1) for y, (q, z) in zip(ys, t)])
    return cloth(P, .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))


VEST0 = ([1.62, 1.72, 1.84, 1.96, 2.04, 2.10], [30, 33, 39, 43, 43, 44])


def vest():
    """the black vest, wide open over the chest, its edge turned back as a stitched band"""
    n, m = 47, 13
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    y = 2.090 * (1 - v) + 1.620 * v
    a0 = np.interp(y, *VEST0)
    az = a0[:, None] * (1 - u[None]) + (360 - a0)[:, None] * u[None]
    P = body_grid(TORSO, az, np.repeat(y[:, None], n, 1), .013)
    P = push(P, .008 * smooth(1.95, 1.72, y)[:, None] * (crease(4.5 * R(az) + 9 * y[:, None]) - .5))
    g = cloth(P, .010, 'black', inner=4, hem=(1, 1, 0, 0))
    g.merge(AR.band(P, .034, .0045, 'black', side='left'))
    g.merge(AR.band(P, .034, .0045, 'black', side='right'))
    g.P = P
    return g


def collar():
    """the black collar of the vest: it stands behind the neck and falls open into the V on the chest"""
    n, m = 35, 8
    az, v = np.linspace(24, 336, n), np.linspace(0, 1, m)
    P = np.zeros((m, n, 3))
    for j, a in enumerate(az):
        s, c = math.sin(R(a)), math.cos(R(a))
        fr = float(smooth(.1, .95, c))
        top, bot = 2.238 - .100 * fr, 2.060 - .055 * fr
        for i, t in enumerate(v):
            rx = float(np.interp(t, [0, .15, .5, 1], [.140, .134, .132, .176]))
            rz = float(np.interp(t, [0, .15, .5, 1], [.124, .118, .112, .128]))
            P[i, j] = (rx * s, top * (1 - t) + bot * t, .036 + rz * c + .018 * fr * t)
    g = cloth(push(P, .005 * np.sin(5 * R(az)[None] + 8 * v[:, None]) * np.sin(np.pi * v[:, None])), .012, 'black', inner='full', hem=(1, 1, 1, 0))
    return g


def lacing(under):
    """what closes the V: the vest's crossed points under the throat, the small cord and the eyelets"""
    g = Geo()
    w = Wrap(under)
    for s in (1, -1):
        q = catmull([(s * .108, 2.090), (s * .070, 2.050), (s * .020, 2.004), (-s * .012, 1.984)], 9)
        A = [(w.az_of(*p), p[1]) for p in q]
        c, P, N = strap(w, GA._unwrap(A), .046, .009, 'black', 14, .006 if s > 0 else .013)
        g.merge(c)
        for t in (.62, .80):
            g.merge(rivet(on_path(P, N, t, .009), .0048))
    f = Wrap(merged(under, g)).frame(0, 1.972, .004)
    g.merge(sweep([f.at(-.016, .012, .002), f.at(0, -.004, .006), f.at(.016, .012, .002)], f.n, tube_profile(.0034, 5), 'leather'))
    return g


# ------------------------------------------------------------------------------------------------ the red coat

def coat():
    """one red cloth from the shoulders to the hem, open in front; dark facing on the front edges, a point at each front corner"""
    n, m = 55, 25
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    e = v[:, None]
    lo, hi = 68 - 12 * e ** .7, 292 + 12 * e ** .7
    az = lo * (1 - u[None]) + hi * u[None]
    hem = np.interp(az[-1], [56, 64, 74, 92, 112, 132, 152, 172, 190, 210, 232, 252, 270, 288, 304],
                    [.660, .470, .520, .640, .560, .610, .700, .640, .690, .620, .560, .640, .590, .500, .630])
    y = 2.085 * (1 - e) + hem[None] * e
    a, s = R(az), smooth(1.70, .85, y)
    side = .078 * np.exp(-((az - 86) / 30) ** 2) + .078 * np.exp(-((az - 274) / 30) ** 2)
    d = .012 * smooth(1.98, 1.75, y) + side * s ** 1.6 + s * .030 * (1.7 * crease(4.5 * a + .6 + .5 * e) - 1.1 + .5 * np.sin(10 * a + 1.2))
    d += .010 * smooth(1.95, 1.70, y) * smooth(1.40, 1.6, y) * (crease(3 * a - 7 * y) - .5)
    d += .016 * smooth(1.82, 1.64, y) * smooth(1.20, 1.42, y) * smooth(60, 95, np.minimum(az, 360 - az))    # over the belts and the hips, when the waist turns
    d += .016 * smooth(1.35, 1.05, y) * smooth(100, 150, np.minimum(az, 360 - az))                                                   # clear of the calves
    P = body_grid(COAT, az, y, d)
    g = cloth(P, .012, 'red', inner=None, hem=(1, 1, 0, 1))                    # one face only: the game paints its back with the lining colour (character-costume.js lining)
    g.P = P
    for sd in ('left', 'right'):
        g.merge(AR.band(P, .042, .0055, 'black', side=sd, inner=None))
    g.merge(AR.band(P[1:], .030, .0045, 'red_dk', side='bottom', inner=None))
    N = grid_normals(P)
    for j, s in ((2, 1), (-3, -1)):                                            # the small steel corner stitched on each point
        o, nn = P[-2, j], N[-2, j]
        g.merge(pad([(x * s, y) for x, y in ((.030, -.006), (.010, .030), (-.010, .004), (-.034, .004), (-.010, -.012))][::s], .004, .001, 'iron', Frame(o + nn * .006, nn), False, 1))
    return g


SLEEVE = [(2.080, .190, .046, .076, -.062), (2.066, .234, .088, .104, -.092), (2.030, .268, .118, .126, -.116), (1.97, .300, .134, .140, -.132), (1.87, .322, .146, .150, -.148),
          (1.76, .340, .162, .168, -.168), (1.66, .356, .182, .190, -.192), (1.57, .368, .196, .204, -.210), (1.49, .372, .190, .196, -.202)]


def short(P):
    P[..., 1] = np.where(P[..., 1] < 1.90, 1.90 - (1.90 - P[..., 1]) * .80, P[..., 1])
    return P


def sleeve():
    """+x: the red sleeve, wide as a drum at the elbow, and its deep black cuff"""
    yy = np.array([2.080, 2.066, 2.03, 1.985, 1.93, 1.875, 1.82, 1.77, 1.72, 1.675, 1.635, 1.60])
    az = np.arange(0, 360, 10.0)
    A = R(az)[None]

    def body(ys, grow=0.0):
        t = interp(SLEEVE, ys)
        t[:, 0] += .034 * smooth(2.07, 1.92, ys)
        t[:, 1] *= 1 + .10 * smooth(2.07, 1.85, ys)
        P = np.zeros((len(ys), len(az), 3))
        for i, (cx, rx, zf, zb) in enumerate(t):
            x, z = se_ring(az, rx + grow, zf + grow, zb - grow, cx, .0, 2.15)
            k = float(smooth(1.85, 1.60, ys[i]))
            P[i] = np.stack([x, np.full(len(az), ys[i]) + k * (.030 * np.cos(R(az)) - .030 * np.sin(R(az)) - .020 * np.maximum(-np.cos(R(az)), 0)), z], -1)
        return P
    v = np.linspace(0, 1, len(yy))[:, None]
    P = body(yy)
    P = push(P, .026 * smooth(.25, 1, v) * (crease(2.5 * A + 1.4 * v + .9) - .6) + .018 * smooth(.3, .55, v) * smooth(1.0, .7, v) * (crease(1.5 * A - 10 * v + .8) - .5), True)

    def flat(P):
        lim = .205 + .012 * smooth(1.85, 1.5, P[..., 1])
        x = P[..., 0]
        P[..., 0] = np.where((x < lim) & (P[..., 1] < 2.03), lim - (lim - x) * .25, x)
        return P
    P = short(flat(P))
    g = cloth(P, .011, 'red', 'black', wrap=True, inner=3, hem=(0, 0, 0, 1))
    g.P = P
    yc = np.array([1.625, 1.600, 1.570, 1.535, 1.500, 1.470, 1.452])
    vc = np.linspace(0, 1, len(yc))[:, None]
    C = body(yc, 0.0)
    C = push(C, (np.interp(vc, [0, .18, .5, .8, 1], [-.010, .008, .014, .004, -.022]) + .016 * (crease(2.5 * A + 2.1) - .5)), True)
    C = short(flat(C))
    g.merge(cloth(C, .011, 'black', wrap=True, inner=6, hem=(0, 0, 0, 1)))
    q = np.concatenate([P[-1], P[-1][:1]])                                     # the pale piping where cloth meets cuff
    nn = norm(q - [q[:, 0].mean(), q[0, 1], q[:, 2].mean()])
    g.merge(sweep(q + nn * .008, nn, tube_profile(.0048, 5), 'red_dk', cap=False))
    return g


def sleeve_gear(sl):
    """sewn on the sleeves. -x (image left): a dark flap with a cross strap, two loose tabs. +x: three red-edged grey tabs down the outside"""
    w = GA.SleeveWrap(sl.P)

    def plate(a0, a1, y0, y1, off, mat, n=8, m=5, curl=.0, th=.009):
        u, vv = np.linspace(0, 1, n), np.linspace(0, 1, m)
        a = np.repeat((a0 * (1 - u) + a1 * u)[None], m, 0)
        y = np.repeat((y0 * (1 - vv) + y1 * vv)[:, None], n, 1)
        P = w.grid(a, y, off + curl * vv[:, None] ** 1.6)
        c = cloth(P, th, mat, inner=2)
        c.P = P
        return c
    L = Geo()                                                                    # built at +x, mirrored to -x
    L.merge(plate(4, 74, 1.945, 1.795, .022, 'leather_dk', 13, 6, .022, .011))
    s = plate(20, 32, 1.960, 1.765, .038, 'black', 3, 7, .020, .006)
    L.merge(s)
    L.merge(plate(46, 57, 1.815, 1.715, .016, 'black', 3, 4, .010, .006))
    L.merge(plate(22, 31, 1.815, 1.705, .016, 'black', 3, 4, .012, .006))
    for a, y in ((12, 1.900), (40, 1.830), (66, 1.830)):
        L.merge(rivet(Frame(w.point(a, y) + w.normal(a, y) * .044, w.normal(a, y)), .0060))
    A = plate(37, 43, 1.910, 1.840, .036, 'patch', 2, 4, .012, .004)
    L.merge(A)
    g = L.mirror()
    for i, (y0, y1) in enumerate(((1.985, 1.860), (1.900, 1.785), (1.820, 1.700))):
        g.merge(plate(64, 100, y0, y1, .012 + .003 * i, 'patch', 6, 4, .026, .007))
        g.merge(plate(68, 96, y0 + .004, y1 + .018, .022 + .003 * i, 'slate', 6, 4, .025, .006))
    f = Frame(w.point(12, 1.930) + w.normal(12, 1.930) * .006, w.normal(12, 1.930))      # the round crest on the +x breast
    k = np.linspace(0, 2 * math.pi, 13)[:-1]
    c = np.stack([np.cos(k), np.sin(k)], 1)
    g.merge(pad(c * .034, .006, .002, 'patch', f, False, 1))
    g.merge(ring_loop(c * .026, .0028, 'gilt', f, .006, n=4))
    return g


# ------------------------------------------------------------------------------------------------ fur

FURP = np.array([(-1, 0), (.10, 1.0), (1, 0)])


def tuft(p, n, flow, ln, w, th, lift, mat_id=[1]):
    """one pointed tuft lying on the surface at p (normal n), its tip lifted and curled"""
    flow = norm(flow - n * n.dot(flow))
    t = np.array([0, .25, .50, .76, 1.0])
    side = np.cross(n, flow)
    b = .46 * math.sin(mat_id[0] * 2.399)
    P = p + flow * (ln * t)[:, None] + n * (lift * (.25 + t ** 2.4 * 1.2) + .014 * np.sin(np.pi * t))[:, None] + side * (b * ln * t ** 2)[:, None]
    T = norm(np.gradient(P, axis=0))
    N = norm(n - T * (T @ n)[:, None])
    sc = lambda q: ((.62 + .38 * math.sin(min(1, q / .35) * math.pi / 2)) * max(.02, 1 - max(0, (q - .28) / .72) ** 1.40), max(.10, 1 - q ** 2))
    g = sweep(P, N, FURP * [w, th], 'fur', scale=sc, cap=False)
    m, k = len(P), len(FURP)
    g.puv, g.pdim = [], []
    for f in g.f:
        g.puv.append([((FURP[i % k][0] + 1) / 2, i // k / (m - 1)) for i in f])
        g.pdim.append([(mat_id[0] * .618 % 1, 0)] * len(f))
    mat_id[0] += 1
    return g


def furry(g, out):
    """fur is lit as one soft mass: each tuft's normals lean to the shape under it"""
    V, N = g.V(), np.zeros((len(g.V()), 3))
    for f in g.f:
        q = V[f]
        N[f] += sum(np.cross(q[i] - q[0], q[i + 1] - q[0]) for i in range(1, len(f) - 1))
    return norm(norm(N) * .50 + norm(out(V)) * .70)


def fur(body):
    """the pelt: thick over the right shoulder (-x) and the right of the back, a thin edge round the neck and down the left lapel"""
    t = body.bvh()
    g = Geo()
    c = np.array([-.285, 1.900, -.010])
    pole = norm(np.array([.52, .85, 0]))                                        # toward the neck
    out = norm(np.array([-1.0, 0, 0]) - pole * pole.dot([-1.0, 0, 0]))
    fwd = np.cross(pole, out)
    fwd = fwd * np.sign(fwd[2])
    d_of = lambda th, ph: math.cos(R(th)) * pole + math.sin(R(th)) * (math.cos(R(ph)) * out + math.sin(R(ph)) * fwd)

    def hit(th, ph):
        d = d_of(th, ph)
        h = t.ray_cast(tuple(c + d * 1.0), tuple(-d), 1.0)
        return (np.array(h[0]) if h[0] is not None else c + d * .15), d
    lim = lambda ph: float(np.interp((ph + 180) % 360 - 180, [-180, -140, -95, -50, 0, 45, 80, 110, 140, 180], [32, 66, 100, 116, 122, 88, 58, 44, 34, 32]))
    # the felt under the tufts
    phs, ts = np.arange(-180, 180, 15.0), np.linspace(.04, .93, 8)
    P = np.array([[hit(lim(p) * q, p)[0] for p in phs] for q in ts])
    for _ in range(3):
        P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    D = np.array([[d_of(lim(p) * q, p) for p in phs] for q in ts])
    g.merge(cloth((P + D * .022), .016, 'fur_dk', wrap=True, inner=1, hem=(0, 0, 0, 1), flip=np.sum(grid_normals(P, True) * D) < 0))
    rnd = np.random.default_rng(7)
    rows = np.linspace(1.0, .06, 10)                                            # from the rim inward: the upper rows lie over the lower
    for i, q in enumerate(rows):
        n = max(7, int(24 * math.sin(R(100 * q)) + 4))
        for j in range(n):
            ph = -180 + 360 * (j + .5 * (i % 2) + rnd.uniform(-.18, .18)) / n
            th = lim(ph) * q * rnd.uniform(.95, 1.02) * .90
            p, d = hit(th, ph)
            e = hit(th + 7, ph)[0] - hit(max(0, th - 7), ph)[0]
            nn = norm(d + np.array([0, .10, 0]))
            fl = norm(norm(e) + np.cross(d, norm(e)) * rnd.normal(0, .20) + np.array([0, -.10, 0]))
            big = .8 + .4 * float(smooth(0, 60, th))
            g.merge(tuft(p + d * (.014 + .016 * (1 - q)), nn, fl, rnd.uniform(.145, .205) * big, rnd.uniform(.038, .050) * big, .017, rnd.uniform(.016, .040)))
    # behind: from the right shoulder down the right of the back
    for i, y in enumerate(np.linspace(1.70, 2.06, 8)):
        x1 = float(np.interp(y, [1.70, 1.85, 2.04], [-.20, -.08, .10]))
        for j, x in enumerate(np.arange(-.335 + .032 * (i % 2), x1, .064)):
            h = t.ray_cast((x, y, -1.0), (0, 0, 1), 1.2)
            if h[0] is None:
                continue
            n = norm(np.array([.25 * x, .15, -1.0]))
            g.merge(tuft(np.array(h[0]) + n * (.014 + .003 * i), n, np.array([-.75 + .9 * rnd.random(), -1, 0]), rnd.uniform(.13, .19), rnd.uniform(.038, .050), .020, rnd.uniform(.012, .034)))
    # the thin edge: behind the neck, over the left shoulder, down the left side of the V
    path = catmull([(-.090, 2.150, -.120), (.030, 2.165, -.135), (.120, 2.160, -.085), (.172, 2.140, -.005), (.168, 2.090, .085), (.138, 2.020, .150), (.120, 1.965, .185)], 19)
    c2 = np.array([0, 1.98, .0])
    for k, (off, up) in enumerate(((0.0, .0), (.030, -.012))):
        for i, p in enumerate(path[::-1] if k else path):
            o = norm((p - c2) * [1, 0, 1])
            q = p + o * off + np.array([0, up, 0])
            h = t.ray_cast((q[0], 2.6, q[2]), (0, -1, 0), 1.2)
            y = max(q[1], h[0][2] if False else q[1])
            n = norm(o * .55 + np.array([0, .8, 0]) if q[2] < .06 else o * .9 + np.array([0, .35, 0]))
            fl = o * .9 + np.array([0, .30 - .75 * k, 0]) if q[2] < .06 else np.array([.55, -.85, .15])
            g.merge(tuft(np.array([q[0], y, q[2]]), n, fl, rnd.uniform(.090, .125) * (1 - .25 * (i in (0, 1) if k else i > 16)), rnd.uniform(.028, .038), .017, rnd.uniform(.012, .032)))
    g.merge(sweep(path + [0, -.004, 0], norm((path - c2) * [1, 0, 1] + [0, .1, 0]), tube_profile(.022, 7), 'fur_dk'))
    # the crest: the pelt stands up beside the neck, up to the jaw
    for k, (off, up, ln) in enumerate(((.052, -.050, .16), (.026, -.026, .15))):
        for i, a in enumerate(np.linspace(-172, -74, 8 - k)):
            o = np.array([math.sin(R(a)), 0, math.cos(R(a))])
            q = np.array([0, 2.135 + up, -.012]) + o * [.160 + off, 1, .128 + off]
            g.merge(tuft(q, norm(o * .8 + [0, .5 - .1 * k, 0]), o * .85 + np.array([0, .02 + .20 * k, 0]) + np.cross(o, [0, 1.0, 0]) * rnd.normal(0, .25), ln * rnd.uniform(.8, 1.2), rnd.uniform(.030, .040), .015, rnd.uniform(.012, .034)))
    g.normals = furry(g, lambda V: V - np.stack([np.clip(V[:, 0], -.285, .06), np.full(len(V), 1.86), V[:, 2] * .15], 1))
    return g


def tail(w):
    """the pelt's tail behind the right hip"""
    g = Geo()
    rnd = np.random.default_rng(3)
    a = catmull([(238, 1.560), (240, 1.36), (242, 1.16), (243, 1.02)], 10)
    P, N = [], []
    for az, y in a:
        P.append(w.c * [1, 0, 1] + w.dirs(az) * (max(w.radius(az + d, y) for d in (-6, 0, 6)) + .030 + .024 * smooth(1.45, 1.10, y)) + np.array([0, y, 0]))
        N.append(w.dirs(az))
    P, N = np.array(P), np.array(N)
    g.merge(sweep(P, N, tube_profile(.045, 7, .030), 'fur_dk', scale=lambda q: (1 - .5 * q,) * 2))
    for i in range(9, -1, -1):
        s = np.cross(N[i], [0, -1.0, 0])
        for k in (-1, 0, 1):
            g.merge(tuft(P[i] + s * k * .036 + N[i] * (.026 - .010 * abs(k)), norm(N[i] + s * k * .6), np.array([0, -1.0, 0]) + s * (k * .30 + rnd.normal(0, .15)), rnd.uniform(.14, .19), .040, .016, rnd.uniform(.010, .03)))
    g.normals = furry(g, lambda V: V * [1, 0, 1])
    return g


# ------------------------------------------------------------------------------------------------ straps, belts and what hangs on them

def harness(under):
    """two straps that cross on the breastbone under a square buckle, buckles down their length, one strap down the back"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    q, P, N = strap(w, GA._unwrap([fx(-.150, 2.050), fx(-.085, 1.965), fx(.000, 1.880), fx(.085, 1.790), fx(.140, 1.690)]), .048, .009, 'leather_dk', 26, .006)
    g.merge(q)
    g.merge(buckle(on_path(P, N, .80, .006), .044, .062, .0050))
    for t in (.12, .20, .66):
        g.merge(rivet(on_path(P, N, t, .009), .0054))
    q, P, N = strap(w, GA._unwrap([fx(.165, 2.045), fx(.090, 1.965), fx(.000, 1.880), fx(-.095, 1.800), fx(-.175, 1.715)]), .058, .010, 'leather', 26, .015)
    g.merge(q)
    f = on_path(P, N, .50, .011)
    g.merge(ring_loop(rounded_rect(.082, .082, .010, 2), .0070, 'gilt', f, .005, n=6))
    g.merge(sweep([f.at(-.030, 0, .008), f.at(.012, 0, .013), f.at(.046, 0, .008)], f.n, tube_profile(.0042, 5), 'gilt'))
    for t in (.17, .82):
        g.merge(buckle(on_path(P, N, t, .007), .046, .072, .0052))
    for t in (.30, .36, .66, .72):
        g.merge(rivet(on_path(P, N, t, .010), .0054))
    # the leather flap with its brass ring that closes the pelt on the right breast
    f = w.frame(w.az_of(-.150, 2.000), 2.000, .020)
    g.merge(pad([(-.052, .040), (-.050, -.012), (.020, -.066), (.050, -.050), (.050, .034)], .012, .004, 'leather', f, True, 2))
    k = np.linspace(0, 2 * math.pi, 13)[:-1]
    g.merge(ring_loop(np.stack([np.cos(k), np.sin(k)], 1) * .016, .0050, 'gilt', f.shift(-.004, .010), .013, n=5))
    # the strap that carries the axe, over the left shoulder and across the back under the coat is not seen; two short vertical straps to the belt
    for x0, x1 in ((-.118, -.128), (.122, .128)):
        q, P, N = strap(w, GA._unwrap([fx(x0, 1.800), fx((x0 + x1) / 2, 1.720), fx(x1, 1.640)]), .040, .008, 'leather_dk', 8, .010)
        g.merge(q)
        g.merge(rivet(on_path(P, N, .35, .008), .0060, .004, 'gilt'))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    az = lambda x, y: (w.az_of(x, y) + 180) % 360 - 180
    s, P, N = strap(w, [(a, 1.590 + .006 * math.cos(R(a))) for a in range(0, 361, 30)], .072, .014, 'leather', 46, .014)
    g.merge(s)
    g.merge(buckle(on_path(P, N, (az(.030, 1.59) % 360) / 360, .010), .104, .104, .0088, 'gilt', lift=.010))
    for a in (-30, 26):
        g.merge(buckle(on_path(P, N, (a % 360) / 360, .010), .034, .092, .0056, 'gilt', prong=False, lift=.005))
    for a in (-16, -10, 40, 52, 66, 150, 172, 196, 214, 300, 312):
        g.merge(rivet(on_path(P, N, (a % 360) / 360, .013), .0060))
    # two belts under it that cross in front, each falling to the other hip
    for sg, off, mat in ((1, .020, 'leather'), (-1, .030, 'leather_dk')):
        q = [(sg * a, y) for a, y in ((-112, 1.505), (-70, 1.535), (-34, 1.540), (0, 1.492), (34, 1.432), (72, 1.385), (112, 1.375))]
        q = q if sg > 0 else q[::-1]
        s, P, N = strap(w, q, .052, .011, mat, 30, off)
        g.merge(s)
        for t in (.14, .22, .60, .68, .82):
            g.merge(rivet(on_path(P, N, t, .010), .0055))
        s, P, N = strap(w, [(a, 1.440 + .065 * sg * math.cos(R(a - 90))) for a in range(108, 253, 24)], .050, .011, mat, 22, off)
        g.merge(s)
    f = w.frame(w.az_of(.004, 1.505), 1.500, .034)                             # the pointed leather end under the buckle
    g.merge(pad([(-.040, .036), (-.034, -.012), (0, -.046), (.034, -.012), (.040, .036)], .009, .003, 'leather', f, True, 2))
    g.merge(ring_loop([(-.036, -.010), (0, -.044), (.036, -.010), (0, -.040)], .0032, 'gilt', f, .009, n=4))
    return g


def _hang(w, pts, wd, mat, n, off, th=.009):
    s, P, N = strap(w, GA._unwrap([(w.az_of(x, y), y) for x, y in pts]), wd, th, mat, n, off)
    return s, P, N


def hanging(under):
    """in front: three dark straps with a small brass lily near the end, the painted strip at -x, the leather flap with its pouch at +x"""
    g = Geo()
    w = Wrap(under)
    lily = [(0, .024), (.007, .008), (.022, .004), (.008, -.004), (.004, -.022), (-.004, -.022), (-.008, -.004), (-.022, .004), (-.007, .008)][::-1]
    for x0, x1, y1, wd in ((-.050, -.052, 1.075, .064), (.112, .128, 1.070, .070)):
        s, P, N = _hang(w, [(x0, 1.575), ((x0 + x1) / 2, 1.32), (x1, y1)], wd, 'leather_dk', 14, .016)
        g.merge(s)
        f = on_path(P, N, .88, .009)
        f = Frame(f.o, f.n)
        g.merge(pad(lily, .003, .001, 'gilt', f, False, 1))
        for t in (.45, .97):
            g.merge(rivet(on_path(P, N, t, .009), .0055, .004, 'gilt'))
    s, P, N = _hang(w, [(-.052, 1.10), (-.050, .98), (-.046, .885)], .034, 'black', 6, .008, .007)
    g.merge(s)
    s, P, N = _hang(w, [(.168, 1.575), (.190, 1.43), (.212, 1.295)], .054, 'leather', 10, .022)
    g.merge(s)
    for t in (.4, .9):
        g.merge(rivet(on_path(P, N, t, .009), .0065, .004, 'gilt'))
    return g


def flaps():
    """the stiff pieces beside the thighs: black with a painted strip at -x, leather at +x"""
    g = Geo()
    pan = lambda *a, **k: MG._panel(*a, table=CONE, **k)
    l = pan(-66, -30, (-58, -30), 1.560, [(-66, .930), (-30, .860)], .030, 'black', 9, 13, 'black', fold=.008, ph=.4)
    g.merge(l)
    P = l.P[5:-1, 3:-2]
    N = grid_normals(P)
    g.merge(cloth(P + N * .008, .003, 'patch', inner=None))
    for k, (i, j) in enumerate(((1, 1), (3, 2), (5, 1))):
        if i < len(P) - 1:
            g.merge(cloth((P + N * .0115)[i:i + 2, j - 1:j + 2], .002, 'slate', inner=None))
    r = pan(42, 84, (38, 68), 1.560, [(42, .840), (84, .790)], .034, 'leather', 11, 13, 'black', fold=.008, ph=1.3)
    g.merge(r)
    q = r.P[-4:, :]
    Nq = grid_normals(q)
    g.merge(sweep(q[-2] + Nq[-2] * .008, Nq[-2], strap_profile(.0070, .0020), 'patch'))
    for j in (2, 5, 8):
        g.merge(pad([(-.018, -.012), (.018, -.012), (0, .022)], .003, .001, 'patch', Frame(q[-3, j] + Nq[-3, j] * .007, Nq[-3, j]), False, 1))
    w = Wrap(g)
    f = w.frame(56, 1.180, .004)
    g.merge(GA.pouch(Frame(f.o, norm(f.n * [1, .2, 1])), .118, .110, .038))
    return g


def pouches(under):
    """-x: one on the belt, one below it, the big bag on the thigh; +x: two slim ones; behind: one"""
    g = Geo()
    w = Wrap(under)
    up = lambda f: Frame(f.o, norm(f.n * [1, .2, 1]))
    for a, y, wd, h, d in ((-46, 1.480, .126, .120, .050), (-22, 1.408, .100, .112, .040), (38, 1.520, .070, .150, .042), (53, 1.460, .080, .180, .046)):
        g.merge(GA.pouch(up(w.frame(a % 360, y, .024)), wd, h, d))
    f = w.frame(-56 % 360, 1.225, .030, roll=.07)
    g.merge(GA.pouch(Frame(f.o, norm(f.n * [1, .1, 1]), f.u), .190, .250, .078))
    s, P, N = strap(w, [(-54, 1.56), (-55, 1.46), (-56, 1.34)], .042, .009, 'leather_dk', 8, .020)
    g.merge(s)
    return g


# ------------------------------------------------------------------------------------------------ arms and legs

def forearm():
    """+x: the ribbed cuff of the undersleeve at the elbow, the bare forearm, the leather strap round the wrist"""
    az = np.arange(0, 360, 18.0)
    ring = lambda q, y, k=.95: np.stack([SHX + q * k * np.sin(R(az)), np.full(len(az), y), q * np.cos(R(az))], -1)
    ys = np.array([1.66, 1.60, 1.56, 1.52, 1.48, 1.45, 1.42, 1.39])
    r = np.array([.052, .058, .062, .0635, .060, .055, .0505, .048])
    g = cloth(np.array([ring(q, y) for q, y in zip(r, ys)]), .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))
    azr = np.arange(0, 360, 9.0)
    rib = np.where(np.arange(40) % 2, .0020, -.0020)
    Q = np.array([np.stack([SHX + (q + rib) * np.sin(R(azr)), np.full(40, y), (q + rib) * np.cos(R(azr))], -1) for y, q in ((1.80, .066), (1.70, .074), (1.62, .080), (1.575, .083), (1.545, .078), (1.530, .073))])
    g.merge(cloth(Q, .009, 'rib', wrap=True, inner=2, hem=(0, 0, 0, 1)))
    a = np.linspace(0, 360, 21)
    for y, q, wd, mat in ((1.432, .0600, .046, 'leather_dk'), (1.398, .0590, .022, 'leather')):
        P = np.stack([SHX + q * np.sin(R(a)), np.full(21, y), q * np.cos(R(a))], -1)
        N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
        g.merge(sweep(P, N, strap_profile(wd, .008), mat, cap=False, edge=True))
        g.merge(buckle(on_path(P, N, .20, .005), wd * .7, wd * 1.1, .0036, prong=False))
    return g


def glove():
    """the swordsman's fingerless glove on a bigger hand"""
    return GA.glove().map(lambda V: np.stack([SHX + (V[:, 0] - .2711) * 1.10, 1.415 + (V[:, 1] - 1.415) * 1.06, V[:, 2] * 1.10], 1))


def hips():
    g = RO.hips()
    return g.map(lambda V: V * [1.20, 1, 1.16] + [0, -.018 * 0, .006])


def thigh(V):
    """the trouser top fills the wider hips; under the coat (outside and behind) the balloon is flatter, so a wide stance and a stride stay inside it"""
    y, k = V[:, 1], 1 + .10 * smooth(1.10, 1.40, V[:, 1])
    x, z = V[:, 0] * k, V[:, 2] * k
    under = smooth(.56, .66, y) * smooth(1.42, 1.20, y)
    q = under * smooth(.12, -.02, z)
    o = V.copy()
    o[:, 0] = x - q * np.maximum(x - .19, 0) * .48
    o[:, 2] = z - under * np.minimum(z + .04, 0) * .62
    return o


# ------------------------------------------------------------------------------------------------ weapons, in their own axes: the middle of the hand at the origin, blade +y

# where they hang when stowed: the middle of the grip and the direction. src/core/motion-next-berserker.js has the same numbers
STOW = {'weapon_axe': ((.002, 1.677, -.318), (.440, .890, .075), (.890, -.440, 0)), 'weapon_blade': ((-.470, 1.360, -.100), (-.300, -.800, -.520), (.80, -.55, .30))}
AXE_BUTT, AXE_HEAD = .500, .700                 # from the hand to the butt / to the middle of the head


def _plate2(outline, th, mat, edge, em='steel', z=0.0, bev=.058):
    """a flat blade: a dark face, a bright bevelled edge along the points marked in `edge`. outline counter-clockwise seen from +z"""
    from geo import inset
    P = np.asarray(outline, float)
    n = len(P)
    e = np.asarray(edge, float)
    q = P.copy()
    I = inset(P, 1.0) - P
    q = P + I * (e[:, None] * bev + (1 - e[:, None]) * .010)
    c = q.mean(0)
    g = Geo()
    V, F, M, U = [], [], [], []
    for s in (1, -1):
        o = len(V)
        V += [(x, y, z + s * th * (.06 if a > .5 else .75)) for (x, y), a in zip(P, e)] + [(x, y, z + s * th) for x, y in q]
        for i in range(n):
            j = (i + 1) % n
            f = [o + i, o + j, o + n + j, o + n + i]
            F.append(f if s > 0 else f[::-1])
            M.append(em if e[i] + e[j] > .5 else mat)
            U.append([(V[k][0] + 20 * s, V[k][1]) for k in F[-1]])
        # the face: an ear-clipped polygon by mathutils
        from mathutils.geometry import tessellate_polygon
        for t in tessellate_polygon([[(x, y, 0) for x, y in q]]):
            a = q[list(t)]
            ccw = (a[1][0] - a[0][0]) * (a[2][1] - a[0][1]) - (a[1][1] - a[0][1]) * (a[2][0] - a[0][0]) > 0
            t = list(t) if ccw == (s > 0) else list(t)[::-1]
            F.append([o + n + k for k in t])
            M.append(mat)
            U.append([(V[k][0] + 20 * s, V[k][1]) for k in F[-1]])
    for i in range(n):                                                          # the rim between both sides
        j = (i + 1) % n
        F.append([i, 2 * n + i, 2 * n + j, j])
        M.append(em if e[i] + e[j] > .5 else mat)
        U.append([(i * .02 + 40, 0), (i * .02 + 40, .01), (i * .02 + .02 + 40, .01), (i * .02 + .02 + 40, 0)])
    return Geo().add(V, F, M, U)


def axe():
    """a long-hafted axe: a great hooked crescent on one side (+x), a slim blade on the other, a spear point on top"""
    Y = np.array([0, 1.0, 0])
    out = np.array([0, 0, 1.0])
    H = AXE_HEAD
    P = lambda a, b, n: np.array([Y * d for d in np.linspace(a, b, n)])
    g = Geo()
    g.merge(sweep(P(-AXE_BUTT + .02, H + .30, 15), out, tube_profile(.0275, 9), 'haft'))
    g.merge(sweep(P(-.17, .17, 15), out, tube_profile(.0320, 9), 'leather_dk', scale=lambda q: (1 + .05 * math.cos(q * 14 * math.pi),) * 2))
    for d in (-.185, .185, .36, .50, H + .14, H + .19, H + .24):
        g.merge(sweep(P(d - .010, d + .010, 2), out, tube_profile(.0345, 9), 'leather' if d > .3 else 'iron'))
    pr = [(-.004, .020), (.010, .038), (.040, .042), (.070, .036), (.082, .030)]
    g.merge(sweep(np.array([Y * (-AXE_BUTT + d) for d, _ in pr]), out, tube_profile(1.0, 9), 'iron', scale=lambda q: (pr[int(round(q * 4))][1],) * 2))
    # socket: a steel block and a dark collar under it
    f = Frame(Y * H, out, Y)
    for s in (1, -1):
        b = Frame(Y * H, out * s, Y)
        g.merge(pad(rounded_rect(.112, .170, .012, 2), .046, .010, 'steel', b, False, 2))
        g.merge(rivet(b.shift(0, .034, .045), .016, .010, 'iron', 9))
        g.merge(rivet(b.shift(0, -.044, .045), .009, .006, 'iron', 7))
    g.merge(sweep(P(H - .150, H - .082, 4), out, tube_profile(.050, 10), 'leather_dk', scale=lambda q: (1 - .12 * abs(2 * q - 1) ** 2,) * 2))
    # the red-bound neck and the spear point
    g.merge(sweep(P(H + .27, H + .35, 4), out, tube_profile(.040, 9), 'patch', scale=lambda q: (1 + .20 * math.sin(q * math.pi),) * 2))
    sp = [(.34, .026, .022), (.38, .040, .026), (.44, .034, .020), (.56, .003, .003)]
    g.merge(sweep(np.array([Y * (H + d) for d, _, _ in sp]), out, [(1, 0), (0, 1), (-1, 0), (0, -1)], 'steel', flat=True, scale=lambda q: sp[int(round(q * 3))][1:]))
    # the great blade: a straight back sloping out to the corner, a long bellied edge, the beard's point, the hollow back to the socket
    o = catmull([(.505, -.075), (.500, -.200), (.455, -.330), (.350, -.455)], 9)
    back = catmull([(.330, -.440), (.345, -.300), (.290, -.170), (.180, -.095), (.045, -.080)], 10)
    top = np.array([(.045, .072), (.170, .040), (.300, .012), (.420, -.030)])
    pts = np.vstack([top, o, back])[::-1]
    ed = np.r_[np.zeros(4), np.ones(9), np.zeros(10)][::-1]
    g.merge(_plate2(pts + [0, H], .017, 'iron', ed))
    for s in (1, -1):                                                           # the brass line let into the face
        q = catmull([(.120, .026), (.250, -.030), (.360, -.110), (.400, -.190)], 9)
        g.merge(sweep(np.c_[q[:, 0], q[:, 1] + H, np.full(9, s * .017)], (0, 0, s), strap_profile(.0070, .0020), 'gilt'))
    # the slim blade behind
    a = catmull([(-.300, .090), (-.345, .010), (-.350, -.075), (-.325, -.150)], 6)
    b = catmull([(-.300, -.120), (-.230, -.050), (-.140, -.045), (-.045, -.062)], 6)
    t = np.array([(-.045, .066), (-.180, .070)])
    pts = np.vstack([t, a, b])
    ed = np.r_[np.zeros(2), np.ones(6), np.zeros(6)]
    g.merge(_plate2(pts + [0, H], .015, 'iron', ed, bev=.026))
    return g


def carrier():
    """what holds the axe on the back: two leather loops round the haft on a strap that lies on the coat"""
    o, d, w = (np.array(q, float) for q in STOW['weapon_axe'])
    y = norm(d)
    x = norm(w - y * y.dot(w))
    n = np.cross(x, y)
    n = n if n[2] < 0 else -n
    g = Geo()
    for t in (.245, -.250):
        c = o + y * t
        k = np.linspace(0, 2 * math.pi, 13)
        g.merge(sweep(np.array([c + (x * math.cos(a) + n * math.sin(a)) * .037 for a in k]), np.array([x * math.cos(a) + n * math.sin(a) for a in k]), strap_profile(.044, .008), 'leather', cap=False, edge=True))
        f = Frame(c - n * .110, n, y)
        g.merge(pad(rounded_rect(.115, .085, .016, 2), .078, .010, 'leather_dk', f, True, 2))
        g.merge(buckle(Frame(c + n * .046, n, y), .036, .050, .0046))
    # the loop on the right hip that holds the broad blade, on a strap from the belt
    bo, bd, bw = (np.array(q, float) for q in STOW['weapon_blade'])
    by = norm(bd)
    bx = norm(bw - by * by.dot(bw))
    bn = np.cross(bx, by)
    c = bo - by * .078                                                         # just under the pommel: the blade hangs by it
    k = np.linspace(0, 2 * math.pi, 13)
    g.merge(sweep(np.array([c + bx * math.cos(a) * .036 + bn * math.sin(a) * .036 for a in k]), np.array([bx * math.cos(a) + bn * math.sin(a) for a in k]), strap_profile(.034, .008), 'leather', cap=False))
    top = np.array([-.330, 1.505, -.060])
    Q = catmull([top, (top + c) / 2 + [-.006, .004, 0], c + norm(top - c) * .034], 6)
    f = norm(np.array([-.8, .1, -.6]))
    T = norm(np.gradient(Q, axis=0))
    g.merge(sweep(Q, norm(f - T * (T @ f)[:, None]), strap_profile(1.0, .16), 'leather_dk', edge=True, scale=lambda t: (.075 - .035 * t, .060)))
    P = np.array([o + y * q - n * .062 for q in np.linspace(-.31, .30, 9)])
    g.merge(sweep(P, n, strap_profile(.060, .010), 'leather_dk', edge=True))
    return g


def cleaver():
    """the broad blade: a black tang and grip, a heavy dark blade bound with layers of hide down its back (-x), a spear-shaped end"""
    Y, out = np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
    P = lambda a, b, n: np.array([Y * d for d in np.linspace(a, b, n)])
    g = Geo()
    g.merge(sweep(P(-.115, .110, 13), out, tube_profile(.0245, 8, .0205), 'leather_dk', scale=lambda q: (1 + .06 * math.cos(q * 12 * math.pi),) * 2))
    pr = [(-.150, .014), (-.140, .028), (-.120, .031), (-.105, .024)]
    g.merge(sweep(np.array([Y * d for d, _ in pr]), out, tube_profile(1.0, 8), 'iron', scale=lambda q: (pr[int(round(q * 3))][1],) * 2))
    g.merge(sweep(P(.100, .190, 3), out, GA._blade_sec(.040, .024), 'iron', flat=True))
    # stepped blade, edge at +x
    pts = [(.040, .180), (.066, .200), (.072, .520), (.060, .540), (.078, .560), (.082, .760), (.098, .830), (.092, .930), (.052, 1.050), (.000, 1.160),
           (-.050, 1.030), (-.080, .900), (-.078, .780), (-.062, .740), (-.062, .200), (-.040, .180)]
    ed = [0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]
    g.merge(_plate2(pts, .021, 'iron', ed, 'steel', bev=.026))
    for s in (1, -1):                                                           # the ridge down the middle
        q = np.array([(-.004, .20), (.000, .60), (.004, .90), (.0, 1.11)])
        g.merge(sweep(np.c_[q, np.full(4, s * .019)], (0, 0, s), [(.016, 0), (0, .009), (-.016, 0)], 'steel', flat=True, scale=lambda t: (1 - .5 * t, 1 - .6 * t)))
    # hide wrapped round the back, three layers, torn at the lower rim
    for y0, y1, w0, w1, e in ((.215, .455, .074, .084, .030), (.420, .640, .082, .092, .034), (.600, .800, .090, .106, .038)):
        n, m = 13, 5
        a = np.linspace(-128, 128, n)
        v = np.linspace(0, 1, m)
        Q = np.zeros((m, n, 3))
        for i, t in enumerate(v):
            wd = w0 * (1 - t) + w1 * t
            jag = .036 * (np.arange(n) % 3 == 1) * (t == 1) - .020 * (np.arange(n) % 3 == 0) * (t == 1)
            x = -.072 + wd * (1 - np.cos(R(a))) * .62 - .020 * t
            z = np.sign(a) * (.014 + e * np.minimum(1, np.abs(np.sin(R(a))) * 1.1))
            Q[i] = np.stack([x, np.full(n, y0 * (1 - t) + y1 * t) + jag, z], -1)
        g.merge(cloth(Q, .007, 'hide', 'leather_dk', inner=2, flip=np.sum(grid_normals(Q)[:, n // 2, 0]) > 0))
    for y in (.300, .520, .700):
        for s in (1, -1):
            g.merge(rivet(Frame((-.030, y, s * .052), (0, 0, s)), .0065, .004, 'iron'))
    return g


def stowed(name, g):
    o, d, w = (np.array(q, float) for q in STOW[name])
    y = norm(d)
    x = norm(w - y * y.dot(w))
    return g.map(lambda V: o + V[:, :1] * x + V[:, 1:2] * y + V[:, 2:3] * np.cross(x, y))


def weapons():
    return {'weapon_axe': axe(), 'weapon_blade': cleaver()}


# ------------------------------------------------------------------------------------------------ hair

HX = 1083.0                                    # the head's own middle in the sheet


def ae(px, py):
    """a point of the front art (sheet pixels) -> (az, el) on the hair's surface"""
    x, y = (px - HX) / 184.4, HH.CHIN + (92.0 - py) / 184.4 * 1.04
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


CROWN = (6.0, 70.0)


def hair():
    """thick red hair swept up and out: every tip is a hook; the fringe falls to a point between the brows"""
    HH.style(short=.03)
    L = []
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', CROWN), **k))
    for i, a in enumerate((-150, -132, -122, 122, 132, 150, 180, -166, 166)):
        add(a, -84 + 6 * (i % 3), .50, .029, .014, .003, .009, .040, bend=.010 * (-1) ** i, side=8 * (-1) ** i)
    for i, a in enumerate((-172, -148, -128, 128, 148, 172)):
        add(a, -56 + 8 * (i % 2), .44, .036, .017, .008, .013, .058, bend=.014 * (-1) ** i, side=10 * (-1) ** i)
    for i, a in enumerate((-160, -136, -116, 116, 136, 160, 184)):
        add(a, -30 + 9 * (i % 2), .32, .038, .019, .016, .016, .078, bend=.018 * (-1) ** i, side=12 * (-1) ** i)
    for i, a in enumerate((-176, -146, -120, 120, 146, 172)):
        add(a, -4 + 10 * (i % 2), .20, .040, .020, .024, .018, .090, bend=-.018 * (-1) ** i, side=13 * (-1) ** i)
    for i, a in enumerate((-160, -128, 128, 158, 188)):
        add(a, 24 + 9 * (i % 2), .10, .038, .020, .030, .018, .050 if a == 188 else .088, bend=.018 * (-1) ** i, side=14 * (-1) ** i)
    for s in (-1, 1):
        add(s * 97, -14, .34, .030, .014, .010, .013, .030, bend=s * .010, side=s * 6)
        add(s * 110, -32, .36, .032, .015, .008, .013, .044, bend=s * .012, side=s * 7)
        add(s * 80, -54, .46, .021, .012, .005, .008, .022, bend=s * .008, side=s * 4)
        add(s * 52, -6, .20, .026, .012, .004, .008, .004, bend=s * .006)
        add(s * 86, 4, .26, .036, .018, .014, .016, .060, bend=s * .012, side=s * 9)
        add(s * 84, -34, .30, .027, .013, .008, .011, .020, bend=s * .010, side=s * 4)
        add(s * 92, -50, .40, .026, .013, .006, .011, .030, bend=-s * .010, side=s * 5)
        add(s * 66, -14, .10, .036, .015, .005, .011, .010, bend=s * .012, side=s * 4)
        add(s * 74, 14, .10, .038, .016, .008, .012, .022, bend=s * .014, side=s * 7)
    add(-62, -46, .30, .022, .012, .008, .010, .010, bend=-.012)
    add(62, -44, .24, .025, .013, .010, .011, .008, bend=.012)
    # the front outline, tip by tip
    for px, py, s0, wd, fl, b, sd in ((1048, 68, .28, .029, .062, -.016, -8), (1040, 60, .20, .035, .092, -.018, -10), (1038, 47, .14, .037, .100, -.018, -11), (1043, 34, .07, .038, .092, -.020, -12),
                                      (1109, 70, .30, .028, .058, .014, 7), (1115, 62, .22, .032, .078, .016, 9), (1119, 50, .15, .035, .092, .018, 10), (1115, 36, .07, .036, .090, .018, 11)):
        add(*ae(px, py), s0, wd, .018, .018, .017, fl, bend=b, side=sd)
    # the fringe
    for px, py in ((1070, 46), (1080, 42), (1062, 52), (1096, 44), (1104, 52)):
        add(*ae(px, py), .10, .031, .010, .001, .006, .002, bend=.006 if px > 1083 else -.006)
    add(*ae(1060, 66), .06, .031, .018, .012, .014, .022, bend=-.028, side=-5)
    add(*ae(1067, 60), .05, .028, .017, .014, .013, .010, bend=-.022, side=-3)
    add(*ae(1075, 60), .04, .027, .017, .016, .013, .006, bend=-.014, side=-1)
    add(*ae(1085, 67), .02, .031, .019, .016, .014, .006, bend=-.006, side=0)
    add(*ae(1093, 60), .04, .026, .017, .016, .013, .006, bend=.014, side=1)
    add(*ae(1102, 62), .05, .028, .017, .014, .013, .012, bend=.024, side=4)
    add(*ae(1108, 68), .05, .026, .016, .012, .013, .018, bend=.024, side=4)
    add(*ae(1056, 50), .02, .037, .019, .020, .017, .050, bend=-.026, side=-9)
    add(*ae(1110, 48), .02, .036, .019, .020, .017, .050, bend=.024, side=9)
    for a, e, b, sd in ((-104, 40, .012, -12), (-140, 38, .014, -12), (112, 42, -.012, 12), (150, 38, .012, 12), (180, 48, .012, 16), (-60, 50, -.014, -12), (66, 50, .014, 10)):
        add(a, e, .0, .034, .017, .030, .016, .036 if a == 180 else .076, bend=b, side=sd)
    # big locks from the crown over the temples: no step between the fringe and the top
    for s_ in (-1, 1):
        for a, e, w, fl, b in (((46, 40, .022, .040, .016), (57, 24, .026, .050, .024), (68, 12, .024, .046, .012), (78, 32, .026, .062, .022), (92, 22, .025, .056, .012)) if s_ > 0 else ((42, 30, .025, .044, .022), (55, 38, .021, .054, .012), (64, 16, .027, .050, .022), (74, 28, .023, .060, .014), (88, 30, .027, .062, .020))):
            add(s_ * a, e, .0, w, .017, .026, .015, fl, bend=s_ * b, side=s_ * 9)
    g = merged(*L)
    # the horns of hair that stand on the crown
    b0 = HH.surf([CROWN[0]], [CROWN[1]])[0]
    p = lambda px, py, z=0.0: np.array([(px - HX) / 184.4, HH.CHIN + (92.0 - py) / 184.4 * 1.04, b0[2] + z])
    for pts, wd, z1 in (([b0 + [.004, -.016, .012], p(1086, 21, .015), p(1084, 13, .008), p(1076, 8.5, .0), p(1068, 9.5, -.004)], .027, .0),
                        ([b0 + [-.012, -.020, .016], p(1066, 22, .012), p(1060.5, 16, .004), p(1066, 9.5, .0)], .027, .0),
                        ([b0 + [.022, -.022, .010], p(1097, 24, .004), p(1100.5, 18.5, -.004), p(1096, 12, -.010)], .027, .0),
                        ([b0 + [-.050, -.030, .010], p(1054, 28, .0), p(1047.5, 23, -.010), p(1049.5, 16, -.016)], .028, .0),
                        ([b0 + [.054, -.036, .000], p(1108, 32, -.010), p(1113.5, 27.5, -.020), p(1111.5, 20.5, -.026)], .027, .0),
                        ([b0 + [-.010, -.016, -.030], p(1078, 19, -.075), p(1074, 14, -.105), p(1070, 11, -.150)], .030, -.8),
                        ([b0 + [.020, -.020, -.040], p(1092, 21, -.090), p(1095, 17, -.125), p(1093, 12, -.165)], .028, -.8)):
        Q = catmull(HH.crown_up(pts), 9)
        T = norm(np.gradient(Q, axis=0))
        f = np.array([0, .25 - z1, 1.0])                                        # the flat of the hook faces the front: no twist along it
        N = norm(f - T * (T @ f)[:, None])
        g.merge(HH.leaf(Q, N, wd, .015, .8))
    g.normals = HH.soft_normals(g)
    return g


# ------------------------------------------------------------------------------------------------ rules and parts

def coat_rule(p, P):
    """above the belt it lies on the chest, below it hangs from the hips; the shoulders take its upper corners along"""
    y = P['waist'][1]
    up = spined(W.torso(.40))(p, P)
    dn = MG.coat_rule(p, P)
    k = float(smooth(y - .06, y + .10, p[1]))
    out = {b: v * k for b, v in up.items()}
    for b, v in dn.items():
        out[b] = out.get(b, 0) + v * (1 - k)
    return out


def sleeve_rule(p, P):
    w = GA.sleeve_rule(p, P)
    return w


def fur_rule(p, P):
    """on the shoulder it goes with the arm, near the neck and behind with the back; the tips lag"""
    k = float(smooth(-.16, -.30, p[0])) * float(smooth(-.22, -.08, p[2]))
    b = float(smooth(-.10, -.22, p[2])) * .35 * (1 - k)
    out = {'waist': (1 - k) * (1 - b), 'hood': (1 - k) * b}
    for n, v in sleeve_rule(p, P).items():
        out[n] = out.get(n, 0) + v * k
    return out


ORM_Q = 78
FLAT_BACK = 17                                 # build_next.py: the fur's undersides
SPREAD_Z = (2.04, 1.80)                       # build_next.py spread_arms


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.945)
    HH.WIDTH = [(178, 1.0), (192, .96), (204, .915), (216, .895), (232, .885), (244, .885), (252, .89), (258, .885), (264, .870), (270, .85), (276, .83), (281, .82)]
    HH.RISE = [(222, 0.0), (238, 1.9), (257, 1.9), (266, 1.2), (272, 1.0), (277, .9), (281, .9)]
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
    tor = spined(W.torso(.35))
    sk, ve, co, sl, hp, fl = torso_skin(), vest(), coat(), sleeve(), hips(), flaps()
    put('neck', neck(), W.neck(), .9)
    put('skin', sk, tor, 1.0)
    put('vest', ve, tor, .9)
    put('collar', collar(), GA.collar_rule, 1.0)
    chest = merged(sk, ve)
    put('lacing', lacing(chest), tor, 1.1)
    put('harness', harness(chest), tor, 1.2)
    put('coat', co, coat_rule, .85)
    put('sleeve', sl, sleeve_rule, .95, True)
    put('gear', sleeve_gear(sl), sleeve_rule, 1.1)
    top_ = merged(ve, co, sl.mirror())
    put('fur', fur(top_), fur_rule, .8)
    put('forearm', forearm(), W.arm(), .9, True)
    put('glove', glove(), GA.hand_rule, 1.1, True)
    put('hips', hp, spined(W.torso(.0)), .7)
    lg = RO.legs().map(thigh)
    put('legs', lg, W.leg(), .65, True)
    base = merged(ve, hp)
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('flaps', fl, MG.middle_rule, .95)
    low = merged(hp, fl)
    put('hanging', hanging(merged(hp, lg, lg.mirror())), skirt_rule, 1.1)
    put('pouches', pouches(low), lambda p, P: {'spine': .4, 'root': .6} if p[1] > 1.36 else skirt_rule(p, P), 1.05)
    put('carrier', carrier(), lambda p, P: {'sheath': 1.0}, 1.0)
    put('tail', tail(Wrap(co)), MG.coat_rule, .8)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """dark eyes half shut under heavy brows drawn down, a hard straight mouth"""
    FP.IRIS = (0x4a342c, 0x80604c, 0xa88468, 0x261a17, 0x120e0e)
    FP.BROW, FP.BROW_TH = 0x472322, 1.35
    FP.MOUTH, FP.LIP, FP.BLUSH = .96, .75, .6
    FP.EYE.update(w=29.0, h=12.6, x=26.8, tilt=6.2)
    FP.EXP['neutral'].update(up=.74, lo=.74, slant=2.0, brow=(-4.6, 2.2, -.6), mouth=dict(w=15.0, curve=-1.6, open=0))
    FP.NOSE, HH.NOSE = 0.85, 0.65
    FP.style(skin=0xecb08e, IRIS_R=.98, IRIS_H=1.1, LASH=1.1)
