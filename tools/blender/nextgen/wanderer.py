"""CHARACTER-REBUILD-NEXT: the shadow wanderer, read off main-pattern-sheet-v4.

Measurements on the front art (184.4 px per metre in the sheet's own pixels, sole at row 1011, body axis at column 1352, chest turned a
little to +x): eyes 2.385, the collar's rim 2.30 (above the mouth), cowl's point 2.00, belt 1.66, the bare right forearm 1.67-1.58, the
wide left sleeve's hem 1.53, tunic points .81-.93, trouser cuff .56, the cloak's points .37-.45, out to .79 / .73 on each side.
Side and back are the approved completion (docs/CHARACTER_DESIGN_SHEETS.md): one cloak behind, its hem torn all round, violet inside;
the collar hides the neck; no hood; no sword (Human's decision: the hands call the shadow). +x = image right = the character's left.
The body is the swordsman's skeleton (rig_wanderer_sheet).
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
from garment import body_grid, crease, push, se_ring, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, interp, merged, norm, on_path, pad, ring_loop, rivet, rounded_rect,
                 smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX = .2711

COLOURS = {
    'coat': (0x3c363e, 0x2e2930, 0x6d6074, None, .88, 0, .30, 'cloth'),           # the cowl
    'olive': (0x39333e, 0x332d38, 0x76667f, None, .86, 0, .30, 'cloth'),       # the shoulder cape: charcoal, only its rim is dusty
    'cloak': (0x3b3540, 0x352f3a, 0x93809f, None, .86, 0, .30, 'cloth'),       # the cloak and the torn ends
    'trim': (0x584a64, 0x463a50, 0x8a7896, None, .84, 0, .30, 'cloth'),
    'lining': (0x33284a, 0x282038, 0x5a4480, None, .86, 0, .30, 'cloth'),
    'violet': (0x5b3a9e, 0x432978, 0x8159c8, None, .74, 0, .30, 'cloth'),
    'dark': (0x2c292e, 0x222024, 0x494450, None, .90, 0, .30, 'cloth'),
    'mask': (0x5d5163, 0x4b4150, 0x7b6c83, None, .90, 0, .30, 'cloth'),
    'pants': (0x29272b, 0x201e22, 0x413d45, None, .92, 0, .35, 'cloth'),
    'rib': (0x2f2c31, 0x242126, 0x474249, None, .92, 0, .5, 'rib'),
    'leather': (0x443a3a, 0x332b2c, 0x6d5d5a, 0x8d7455, .56, 0, .35, 'leather'),
    'leather_dk': (0x302a2d, 0x252023, 0x554a4d, None, .56, 0, .35, 'leather'),
    'boot_cap': (0x4c423e, 0x3a322f, 0x746459, None, .44, 0, .30, 'leather'),
    'gem': (0x5b3aa6, 0x3b2570, 0xb79af0, None, .10, 0, .0, 'skin'),
    'onyx': (0x2b2836, 0x1e1b28, 0x6d6688, None, .14, 0, .0, 'skin'),
    'hair': (0x231e20, 0x161315, 0x4e4349, None, .56, 0, .5, 'tuft'),
    'hair_dk': (0x18161a, 0x131215, 0x18161a, None, .75, 0, .0, 'skin'),
}
AUX_POS = {}
# toward the torn hem the cloth pales to a dusty violet: colour, reach (m), strength
SHEEN = 0x6f6778                              # the band of light on the hair: cool, not the default warm one
FADE = {'olive': (0x5f5072, .060, .50), 'cloak': (0x6c5c80, .17, .60), 'lining': (0x4f3888, .30, .7)}
SPREAD_Z = (2.03, 1.76)                       # build_next.py spread_arms

TORSO = GA.TORSO
# the tunic below the belt: y, half width, front z, back z
CONE = [(1.72, .196, .182, -.130), (1.60, .204, .188, -.138), (1.45, .228, .210, -.164), (1.30, .260, .236, -.196), (1.10, .300, .268, -.236), (.90, .336, .290, -.272), (.70, .362, .304, -.300)]
# the shoulder cape
CAPE = [(2.140, .125, .128, -.112), (2.11, .195, .150, -.158), (2.06, .286, .172, -.196), (2.01, .346, .190, -.222), (1.95, .388, .206, -.242), (1.86, .432, .226, -.264), (1.70, .486, .254, -.292), (1.50, .540, .276, -.320)]
# the cloak: it stands away from the legs at the sides
CLOAK = [(2.06, .185, .140, -.160), (1.95, .240, .165, -.215), (1.80, .285, .190, -.262), (1.60, .335, .215, -.305), (1.40, .385, .240, -.345), (1.15, .450, .262, -.390), (.90, .515, .285, -.432), (.65, .575, .305, -.470), (.35, .630, .322, -.505)]



def torn(tips, seed, nick=.045):
    """a torn hem from its alternating tips and notches: every notch leans against one of its tips (a slit, not a zigzag), long
    edges get a small nick. -> [(az, y)]"""
    rnd = np.random.default_rng(seed)
    q = [list(p) for p in tips]
    for i in range(1, len(q) - 1):
        if q[i][1] > q[i - 1][1] and q[i][1] > q[i + 1][1]:                       # a notch
            d = (q[i - 1][0] - q[i][0]) * .62 if rnd.random() < .5 else (q[i + 1][0] - q[i][0]) * .62
            q[i][0] += d
    out = [q[0]]
    for a, b in zip(q[:-1], q[1:]):
        w = b[0] - a[0]
        if w > 7:
            t = rnd.uniform(.40, .62)
            y = a[1] + (b[1] - a[1]) * t
            k = nick * rnd.uniform(.6, 1.2)
            out += [(a[0] + w * t, y - k * .5), (a[0] + w * (t + .13), y + k)]
        out.append(b)
    return [tuple(p) for p in out]


def ragged(table, az, top, hem, m, off, pw=.8):
    """a grid whose columns sit on the hem's own corners, so that every tooth is sharp. az: (top0, top1), hem: [(az, y)]"""
    h = np.array(hem, float)
    cols = [h[0, 0]]
    for a, b in zip(h[:-1, 0], h[1:, 0]):
        k = max(1, int(round((b - a) / 5.0)))
        cols += list(a + (b - a) * np.arange(1, k + 1) / k)
    cols = np.array(cols)
    u = (cols - cols[0]) / (cols[-1] - cols[0])
    v = np.linspace(0, 1, m)[:, None]
    e = v ** pw
    A = (az[0] + (az[1] - az[0]) * u)[None] * (1 - e) + cols[None] * e
    lo = np.interp(cols, h[:, 0], h[:, 1])
    mean = np.convolve(np.pad(lo, 6, 'edge'), np.ones(13) / 13, 'valid')
    # rows run level down to the cloth's edge; only the last third goes into the teeth
    y = top * (1 - v) + (mean + (lo - mean) * smooth(.45, 1.0, v)) * v
    return body_grid(table, A, y, off(A, v) if callable(off) else off, p=2.12), A, v


# ------------------------------------------------------------------------------------------------ neck and head cloth

def collar():
    """the high black funnel: it hides the neck and the mouth, stands wide open round the jaw"""
    ys = np.linspace(0, 1, 13)
    az = np.arange(0, 360, 10.0)
    A = R(az)
    c, s = np.cos(A), np.sin(A)
    top = 2.292 + .022 * np.abs(s) + .016 * smooth(0, -1, c) + .014 * np.exp(-((az - 60) / 24) ** 2)
    P = np.zeros((13, len(az), 3))
    for i, t in enumerate(ys):
        rx = float(np.interp(t, [0, .10, .35, .65, 1], [.214, .207, .180, .158, .164]))
        zf = float(np.interp(t, [0, .10, .35, .65, 1], [.222, .216, .188, .146, .128]))
        zb = float(np.interp(t, [0, .10, .35, .65, 1], [.184, .179, .158, .138, .142]))
        P[i] = np.stack([rx * s, top * (1 - t) + 2.030 * t, .040 + np.where(c > 0, zf, zb) * c], -1)
    v = ys[:, None]
    q = smooth(.10, .30, v) * smooth(1.0, .85, v)
    P = push(P, q * (.026 * crease(8.5 * v + .9 * np.sin(A[None] - .4) + .5 * np.sin(2 * A[None])) - .013 + .007 * np.sin(4 * A[None] - 8 * v)), True)
    return cloth(P, .013, 'dark', wrap=True, inner=5, hem=(0, 0, 1, 0))


def mask(face, edge=None):
    """the grey cloth over the nose under the collar: it lies on the face"""
    t = face.bvh()
    n, m = 23, 9
    az = np.linspace(-84, 84, n)
    v = np.linspace(0, 1, m)
    P = np.zeros((m, n, 3))
    c0 = np.array([0, 0, .060])
    for j, a in enumerate(az):
        d = np.array([math.sin(R(a)), 0, math.cos(R(a))])
        top = 2.336 - .010 * smooth(10, 40, abs(a)) + .012 * smooth(50, 80, abs(a))
        if edge:                                                                  # the modelled face (facesculpt.wanderer): the cloth starts under the tip of the nose, as on the sheet
            top = edge - .004 * smooth(10, 40, abs(a)) + .005 * math.exp(-(a / 13) ** 2)
        for i, q in enumerate(v):
            y = top * (1 - q) + (2.232 if edge else 2.185) * q                    # the new chin is further forward: lower down the cloth would come through the collar
            h = t.ray_cast(tuple(c0 + d * .6 + [0, max(y, 2.235), 0]), tuple(-d), .6)
            r = float(np.dot(np.array(h[0]) - c0, d)) if h[0] is not None else np.nan
            P[i, j] = (r, y, a)
    r = P[..., 0]
    for i in range(m):                                                            # holes: the neighbours
        ok = ~np.isnan(r[i])
        r[i] = np.interp(az, az[ok], r[i][ok]) if ok.any() else r[i - 1]
    for _ in range(3):                                                            # the cloth bridges the hollows beside the nose
        q = np.pad(r, 1, 'edge')
        r = np.maximum(r, (q[1:-1, :-2] + q[1:-1, 2:] + q[:-2, 1:-1] + q[2:, 1:-1]) / 4)
    r = r + .0085 + .003 * np.sin(5 * R(az)[None] + 14 * v[:, None])
    Q = np.stack([r * np.sin(R(az))[None], P[..., 1], .060 + r * np.cos(R(az))[None]], -1)
    return cloth(Q, .006, 'mask', inner=2, hem=(0, 0, 1, 0))


def cowl():
    """the wound cloth round the shoulders: a deep roll that falls to a point low on the left breast"""
    n, k = 45, 13
    az = np.linspace(0, 360, n)[:-1]
    rows = []
    for a in az:
        s, c = math.sin(R(a)), math.cos(R(a))
        f = max(c, 0.0)
        pt = math.exp(-((((a + 180) % 360 - 180) - 28) / 30) ** 2)                 # the low point, +x of the middle
        up = 2.150 + .020 * abs(s) + .030 * max(-c, 0) - .050 * pt
        lo = 2.030 - .030 * f - .075 * pt + .025 * max(-s, 0)

        def e(ax, bf, bb):
            return np.array([s * ax, 0, .036 + c * (bf if c > 0 else bb)])
        pts = [e(.158, .120, .132) + [0, up - .070, 0], e(.176, .140, .156) + [0, up - .015, 0], e(.206, .164, .186) + [0, up, 0], e(.240, .186, .216) + [0, up * .70 + lo * .30, 0],
               e(.262, .198, .234) + [0, up * .35 + lo * .65, 0], e(.262, .196, .230) + [0, lo + .006, 0], e(.236, .176, .200) + [0, lo - .010, 0]]
        rows.append(catmull(pts, k))
    P = np.array(rows).transpose(1, 0, 2)
    A, V = R(az)[None], np.linspace(0, 1, k)[:, None]
    mid = smooth(.12, .35, V) * smooth(1.0, .82, V)
    P = push(P, mid * (.026 * crease(2.2 * np.pi * V - .9 * np.cos(A - .5) + .6 * np.sin(2 * A)) - .012 + .008 * np.sin(3 * A + 8 * V)), True)
    g = cloth(P, .012, 'coat', wrap=True, inner=3, hem=(0, 0, 0, 1))
    g.P = P
    return g


def clasps(under):
    """the shield-shaped brass ring at the throat that gathers the cape, the leather tab on the left breast"""
    g = Geo()
    w = Wrap(under)
    fr = lambda x, y, o: w.frame(w.az_of(x, y), y, o)
    f = fr(-.030, 2.075, .006)
    o = [(-.032, .030), (-.034, -.006), (0, -.040), (.034, -.006), (.032, .030)]
    g.merge(ring_loop(o, .0062, 'brass', f, .008, n=6))
    g.merge(pad([(x * .74, y * .74) for x, y in o], .006, .002, 'leather_dk', f, True, 1))
    q = [f.at(.004, .030, .006), f.at(-.006, .070, .010), f.at(-.030, .105, .002)]
    g.merge(sweep(catmull(q, 7), f.n, strap_profile(.020, .006), 'leather_dk'))
    f = fr(.125, 2.050, .006)
    f = Frame(f.o, f.n, roll=.30)
    g.merge(pad(rounded_rect(.030, .090, .008, 2), .008, .003, 'leather', f, True, 2))
    g.merge(ring_loop(rounded_rect(.036, .034, .006, 2), .0040, 'brass', f.shift(0, .024), .008, n=5))
    g.merge(rivet(f.shift(0, -.030, .008), .0055))
    return g


# ------------------------------------------------------------------------------------------------ cape and cloak

def cape():
    """the torn shoulder cape in two layers: long over the right arm, a sharp point over the left one"""
    tuck = lambda A, v: -.034 * np.exp(-((A - 32) / 9) ** 2) * smooth(.62, .22, v)       # its left front corner goes in under the wound cloth
    fold = lambda k, w0, ph: lambda A, v: tuck(A, v) - .014 + (w0 + .014) * smooth(0, .22, v) + k * v ** 1.3 * (crease(3.5 * R(A) + 1.2 * v + ph) - .5) + .007 * v * np.sin(8 * R(A) + 3 * v)
    low = torn([(30, 2.00), (46, 1.84), (54, 1.90), (84, 1.640), (112, 1.83), (156, 1.67), (174, 1.79), (198, 1.61), (216, 1.75), (232, 1.58), (246, 1.70), (258, 1.505),
                (282, 1.72), (308, 1.600), (338, 1.80), (354, 1.98)], 3)
    P, A, v = ragged(CAPE, (30, 354), 2.086, low, 13, fold(.034, .004, .5))
    g = cloth(P, .011, 'olive', 'lining', inner='full', hem=(1, 1, 0, 1), deep=.014)
    up = torn([(33, 2.03), (72, 1.86), (96, 1.96), (150, 1.84), (184, 1.94), (228, 1.76), (246, 1.89), (288, 1.70), (322, 1.86), (342, 2.02)], 8, .012)
    Q, B, u = ragged(CAPE, (33, 342), 2.084, up, 8, lambda A, v: tuck(A, v) - .008 + .012 * np.exp(-((A - 280) / 40) ** 2) * smooth(.1, .5, v) + .046 * smooth(0, .22, v) + .012 * v * (crease(3 * R(A) + 1.4) - .5))
    g.merge(cloth(Q, .009, 'olive', 'lining', inner=2, hem=(1, 1, 0, 1)))
    # violet scraps worked into the cloth, thin seams that run to the clasp
    N, M = grid_normals(P), grid_normals(Q)
    for G, K, az, H, t, poly in ((Q, M, 298, B, .62, [(-.042, -.004), (-.012, -.022), (.016, -.012), (.044, .004), (.014, .008), (.004, .026), (-.012, .008)]),
                                 (P, N, 342, A, .84, [(-.030, -.010), (.004, -.018), (.026, -.006), (.004, .004), (-.004, .020)]),
                                 (P, N, 268, A, .84, [(-.036, -.012), (.010, -.026), (.034, .000), (.008, .010), (-.006, .034)]),
                                 (P, N, 82, A, .74, [(-.012, -.040), (.016, -.012), (.010, .036), (-.006, .010)]),
                                 (P, N, 200, A, .84, [(-.030, -.020), (.022, -.028), (.034, .012), (-.004, .030)]),
                                 (P, N, 140, A, .84, [(-.028, -.024), (.018, -.020), (.026, .020), (-.010, .024)])):
        i = int(round(t * (len(G) - 1)))
        j = int(np.argmin(np.abs(H[i] - az)))
        g.merge(pad(poly, .003, .001, 'violet', Frame(G[i, j] + K[i, j] * .0055, K[i, j]), False, 1))
    for az0, off in ((318, 0), (292, 0), (268, 0)):
        j = [int(np.argmin(np.abs(A[i] - (344 + (az0 - 344) * (i / 12) ** .7)))) for i in range(3, 12)]
        q = np.array([P[i, k] + N[i, k] * .004 for i, k in zip(range(3, 12), j)])
        n_ = np.array([N[i, k] for i, k in zip(range(3, 12), j)])
        g.merge(sweep(catmull(q, 13), np.array([np.interp(np.linspace(0, 8, 13), range(9), n_[:, c]) for c in range(3)]).T, strap_profile(.0045, .0016), 'trim'))
    g.P = P
    return g


HEM = [(88, 1.10), (94, .62), (101, .80), (108, .375), (119, .68), (128, .47), (138, .72), (150, .52), (162, .70), (176, .46), (190, .69), (204, .50), (216, .73), (229, .55), (240, .70), (252, .43),
       (260, .76), (266, .60), (273, 1.12)]


def cloak():
    """one cloth from the shoulders to the shins, torn all round, violet inside; it opens to both sides so that the inside shows from the front"""
    def off(A, v):
        side = .085 * np.exp(-((A - 106) / 22) ** 2) + .085 * np.exp(-((A - 254) / 22) ** 2)
        return .030 + side * v ** 1.6 + .034 * smooth(.05, .8, v) * (1.7 * crease(4.5 * R(A) + .8 + .5 * v) - 1.1 + .5 * np.sin(10 * R(A) + 1.6))
    P, A, v = ragged(CLOAK, (104, 256), 2.04, torn(HEM, 11, .07), 21, off)
    g = cloth(P, .010, 'cloak', 'lining', inner='full', hem=(1, 1, 0, 1), deep=.042)
    N = grid_normals(P)
    # the vivid scraps: most of them inside, where they show between the legs and the cloth
    rnd = np.random.default_rng(5)
    shards = ([(-.004, .130), (-.030, .020), (-.040, -.070), (-.018, -.040), (-.006, -.135), (.018, -.050), (.034, .030)],
              [(.022, .110), (-.020, .050), (-.034, -.030), (-.010, -.015), (.004, -.105), (.030, -.010)],
              [(-.020, .100), (-.030, -.010), (-.008, -.060), (.002, -.020), (.034, -.120), (.030, .000), (.010, .060)])
    for az, t, k, ins in ((98, .60, 1.0, 1), (106, .74, 1.2, 1), (116, .80, 1.1, 1), (112, .52, .8, 1), (128, .70, 1.0, 1), (146, .78, 1.0, 1), (262, .60, 1.0, 1), (254, .74, 1.2, 1), (244, .82, 1.0, 1), (248, .54, .8, 1),
                          (232, .70, 1.0, 1), (214, .80, 1.0, 1), (180, .76, 1.1, 1), (112, .88, .7, 0), (154, .90, .8, 0), (180, .86, .9, 0), (208, .91, .8, 0), (246, .88, .8, 0)):
        i = int(round(t * (len(P) - 1)))
        j = int(np.argmin(np.abs(A[i] - az)))
        n = N[i, j] * (-1 if ins else 1)
        o = P[i, j] + n * (.0150 if ins else .0050)
        k *= rnd.uniform(.75, 1.10)
        q = [(x * k * (1 if ins else -1), y * k * .85) for x, y in shards[int(rnd.integers(3))]]
        q = q if ins else q[::-1]
        # laid on the cloth point by point
        f = Frame(o, n)
        g.merge(pad(q, .0030, .001, 'violet', f, False, 1))
    g.P = P
    return g


def _tail(pts, wd, side, mat='cloak', back='lining', notch=.30):
    """a torn strip along a path; side: the direction of its width at the root; it ends in two uneven points"""
    n, m = 13, 7
    c = catmull(np.array(pts, float), n)
    t = np.linspace(0, 1, n)
    w = np.interp(t, [0, .3, .75, 1], wd)
    T = norm(np.gradient(c, axis=0))
    s = norm(np.asarray(side, float))
    S = norm(s - T * (T @ s)[:, None])
    u = np.linspace(-1, 1, m)
    cut = np.array([.10, -.28, .06, -.10, .10, -.42, -.10]) * notch                    # how far each thread reaches past the end
    N = np.cross(T, S)
    P = np.array([[c[i] + S[i] * w[i] * q + T[i] * cut[j] * t[i] ** 3 + N[i] * .018 * math.sin(3 * q + 6 * t[i]) for j, q in enumerate(u)] for i in range(n)])
    g = cloth(P, .008, mat, back, inner='full', hem=(1, 1, 0, 1))
    return g


def tails_right():
    """-x: three torn ends that hang from the cape behind the arm"""
    return merged(_tail([(-.330, 1.800, -.110), (-.460, 1.700, -.150), (-.570, 1.560, -.165), (-.640, 1.380, -.160)], [.110, .125, .100, .045], (.30, -.78, -.55)),
                  _tail([(-.300, 1.640, -.170), (-.420, 1.500, -.215), (-.520, 1.330, -.235), (-.560, 1.120, -.230)], [.100, .120, .100, .045], (.30, -.78, -.55)))


def tails_left():
    """+x: the long strip that flies out from behind the hip, and the shorter one under it"""
    return merged(_tail([(.215, 1.620, -.080), (.400, 1.520, -.130), (.600, 1.420, -.165), (.770, 1.170, -.170)], [.060, .120, .135, .060], (.40, -.80, -.45)),
                  _tail([(.230, 1.520, -.120), (.400, 1.380, -.190), (.560, 1.210, -.225), (.640, .960, -.225)], [.070, .115, .115, .050], (.40, -.78, -.48)))


# ------------------------------------------------------------------------------------------------ tunic

def tunic():
    """the black wrapped tunic above the belt: the +x side lies over, its edge runs down the breast"""
    ys = np.array([2.12, 2.08, 2.03, 1.98, 1.92, 1.86, 1.80, 1.74, 1.68, 1.62, 1.58])
    az = np.arange(0, 360, 9.0)
    a, y = R(az)[None], ys[:, None]
    P = push(body_grid(TORSO, az, ys), .008 * smooth(1.90, 1.72, y) * (crease(4 * a + 14 * y) - .5), True)
    g = cloth(P, .008, 'dark', wrap=True, inner=3, hem=(0, 0, 1, 1))
    w = Wrap(g)
    fx = lambda x, y: (w.az_of(x, y), y)
    s, _, _ = strap(w, GA._unwrap([fx(-.060, 2.080), fx(.020, 1.960), fx(.052, 1.820), fx(.056, 1.660)]), .026, .005, 'trim', 16, .001)
    g.merge(s)
    s, _, _ = strap(w, GA._unwrap([fx(-.080, 2.060), fx(-.082, 1.900), fx(-.084, 1.680)]), .012, .003, 'dark', 12, .0005)
    g.merge(s)
    return g


def _panel(*a, **k):
    return MG._panel(*a, table=CONE, **k)


def _edge(P, side, w=.016, mat='trim', off=.0045):
    return AR.band(P, w, off, mat, side=side, m=2, inner=None)


def skirt():
    """below the belt: the long right front with its torn, lilac-hemmed point, the narrower left side, the back"""
    g = Geo()
    a = _panel(-168, 4, (-168, 4), 1.640, [(-168, .98), (-150, 1.05), (-130, .96), (-110, 1.02), (-92, .92), (-74, .98), (-58, .905), (-46, .955), (-34, .880), (-26, .930), (-14, .955), (-7, .850), (4, .845)], .010, 'dark', 45, 15, 'dark', fold=.012, ph=.4)
    b = _panel(8, 192, (8, 192), 1.640, [(8, 1.10), (22, 1.03), (32, .940), (42, 1.02), (56, .955), (70, 1.03), (90, .96), (112, 1.04), (132, .97), (156, 1.05), (192, .98)], .006, 'dark', 41, 15, 'dark', fold=.012, ph=1.7)
    for c in (a, b):
        g.merge(c)
        g.merge(AR.band(c.P, .040, .0045, 'trim', side='bottom', m=3, inner=None))
    g.merge(_edge(a.P, 'right'))
    g.merge(_edge(b.P, 'left', .012, 'trim'))
    N = grid_normals(a.P)                                                         # the thin gilt line over the hem
    k = slice(24, -2)
    g.merge(sweep(a.P[-3, k] + N[-3, k] * .006, N[-3, k], strap_profile(.0050, .0016), 'brass'))
    g.a, g.b = a.P, b.P
    # violet marks: a slanting scrap over the hem, the hooked chevron on the point
    f = lambda i, j: Frame(a.P[i, j] + N[i, j] * .0062, N[i, j])
    g.merge(pad([(-.050, -.018), (.006, -.014), (.040, .010), (.030, .036), (.010, .014), (-.010, .012)], .003, .001, 'violet', f(-3, 34), False, 1))
    q = f(-3, 41)
    for s in ([(-.040, .070), (-.026, .034), (.000, -.024), (.006, .004), (-.016, .050)], [(.000, -.024), (.046, .030), (.040, .052), (.004, .006)], [(.012, .080), (.022, .060), (.050, .086), (.040, .104)]):
        g.merge(pad(s, .003, .001, 'violet', q, False, 1))
    return g


def hanging(under):
    """in front: the violet-edged tab from the buckle, the dark strap with its chevron, the long lilac strip, two leather ends at the right hip"""
    g = Geo()
    w = Wrap(under)

    def hang(pts, wd, mat, n, off, th=.007, edge=None):
        s, P, N = strap(w, GA._unwrap([(w.az_of(x, y), y) for x, y in pts]), wd, th, mat, n, off)
        g.merge(s)
        if edge:
            T = norm(np.gradient(P, axis=0))
            S = np.cross(N, T)
            for q in (-1, 1):
                g.merge(sweep(P + S * q * (wd / 2 - .005) + N * (th + .001), N, strap_profile(.0085, .0024), edge))
        return P, N
    up = lambda f: Frame(f.o, f.n)
    P, N = hang([(.030, 1.600), (.034, 1.480), (.038, 1.350)], .058, 'dark', 9, .034, edge='trim')
    g.merge(pad([(-.012, .018), (0, -.020), (.012, .018), (0, .030)], .004, .0015, 'brass', up(on_path(P, N, .82, .008)), False, 1))
    P, N = hang([(.085, 1.600), (.092, 1.400), (.100, 1.190)], .056, 'dark', 13, .016, edge='trim')
    g.merge(pad([(-.020, .022), (0, -.006), (.020, .022), (.020, .010), (0, -.020), (-.020, .010)][::-1], .003, .001, 'violet', up(on_path(P, N, .88, .008)), False, 1))
    P, N = hang([(.140, 1.600), (.168, 1.400), (.196, 1.180), (.214, .960)], .060, 'dark', 15, .012, edge='trim')
    f = up(on_path(P, N, .80, .008))
    g.merge(pad([(-.018, .100), (-.018, -.060), (0, -.095), (.018, -.060), (.018, .100)], .003, .001, 'violet', f, False, 1))
    P, N = hang([(-.095, 1.600), (-.108, 1.500), (-.122, 1.370)], .048, 'leather_dk', 9, .066, .009)
    g.merge(rivet(on_path(P, N, .86, .009), .0060))
    P, N = hang([(-.165, 1.520), (-.180, 1.380), (-.190, 1.260)], .040, 'leather', 8, .070, .008)
    g.merge(rivet(on_path(P, N, .86, .008), .0050))
    return g


# ------------------------------------------------------------------------------------------------ arms

def _sleeve(rows, yy, tilt, mat, lining, fold, rim):
    t = interp(rows, yy)
    az = np.arange(0, 360, 12.0)
    A = R(az)
    v = np.linspace(0, 1, len(yy))[:, None]
    P = np.zeros((len(yy), len(az), 3))
    for i, (cx, rx, rz, cz) in enumerate(t):
        x, z = se_ring(az, rx, cz + rz, cz - rz, cx, cz, 2.12)
        P[i] = np.stack([x, yy[i] + float(smooth(.4, 1, v[i, 0])) * (tilt * np.cos(A)), z], -1)
    P = push(P, fold * smooth(.2, 1, v) * (crease(2.5 * A[None] + 1.6 * v + .7) - .55) + .012 * smooth(.2, .5, v) * smooth(1.0, .7, v) * (crease(1.5 * A[None] - 9 * v) - .5), True)
    lim = .178 + .010 * smooth(1.85, 1.5, yy)[:, None]
    x = P[..., 0]
    P[..., 0] = np.where((x < lim) & (P[..., 1] < 2.02), lim - (lim - x) * .25, x)
    g = cloth(P, .010, mat, lining, wrap=True, inner=6, hem=(0, 0, 0, 1))
    Q = np.concatenate([P, P[:, :1]], 1)
    g.merge(AR.band(Q, rim[0], .0050, rim[1], side='bottom'))
    return g


TOP = [(2.075, .190, .052, .062, .0), (2.055, .222, .076, .086, .0), (2.02, .246, .092, .100, .0), (1.96, .258, .100, .108, .0)]


def sleeve_left():
    """+x: the wide lilac-edged sleeve down to the wrist"""
    yy = np.array([2.075, 2.055, 2.03, 1.99, 1.94, 1.88, 1.82, 1.76, 1.70, 1.65, 1.60, 1.565, 1.535])
    return _sleeve(TOP + [(1.84, .268, .108, .118, .002), (1.70, .278, .122, .134, .004), (1.60, .288, .138, .150, .008), (1.53, .294, .146, .158, .010)], yy, .030, 'dark', 'lining', .024, (.036, 'trim'))


def sleeve_right():
    """-x (built at +x): the same black cloth pushed up and rolled above the elbow; the forearm is bare"""
    yy = np.array([2.075, 2.055, 2.03, 1.99, 1.94, 1.88, 1.83, 1.78, 1.745, 1.715, 1.690])
    g = _sleeve(TOP + [(1.86, .264, .098, .106, .0), (1.76, .268, .096, .102, .0), (1.690, .270, .090, .096, .0)], yy, .010, 'dark', 'dark', .012, (.044, 'dark'))
    return g.mirror()


def forearm():
    """the bare forearm, the long glove's flared cuff and its strap"""
    az = np.arange(0, 360, 18.0)
    ring = lambda q, y, k=.95: np.stack([SHX + q * k * np.sin(R(az)), np.full(len(az), y), q * np.cos(R(az))], -1)
    g = cloth(np.array([ring(q, y) for q, y in zip((.050, .053, .0545, .0530, .0500, .0470), (1.78, 1.70, 1.63, 1.57, 1.51, 1.45))]), .003, 'skin', wrap=True, inner=None, hem=(0, 0, 0, 0))
    B = np.array([ring(q, y + e, 1.0) + 0 for y, q, e in ((1.590, .0790, .0), (1.560, .0710, 0), (1.520, .0610, 0), (1.480, .0575, 0), (1.440, .0560, 0), (1.405, .0560, 0))])
    B[0, :, 1] += .012 * np.cos(R(az) - 1.0)
    g.merge(cloth(B, .007, 'leather_dk', wrap=True, inner=2, hem=(0, 0, 1, 0)))
    a = np.linspace(0, 360, 21)
    P = np.stack([SHX + .0630 * np.sin(R(a)), np.full(21, 1.470), .0630 * np.cos(R(a))], -1)
    N = np.stack([np.sin(R(a)), 0 * a, np.cos(R(a))], -1)
    g.merge(sweep(P, N, strap_profile(.036, .008), 'leather', cap=False, edge=True))
    g.merge(buckle(on_path(P, N, .08, .006), .036, .046, .0044, prong=False))
    return g


# ------------------------------------------------------------------------------------------------ straps, belts, pouches

def harness(under):
    """two thin straps that cross on the left breast under a brass-rimmed diamond"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    X = (.055, 1.905)
    for i, q in enumerate(([(-.085, 2.065), X, (.122, 1.800), (.158, 1.640)], [(.165, 2.065), X, (-.024, 1.800), (-.078, 1.640)])):
        s, P, N = strap(w, GA._unwrap([fx(*p) for p in q]), .022, .006, 'leather', 18, .005 + .005 * i)
        g.merge(s)
        g.merge(rivet(on_path(P, N, .74, .006), .0050))
    f = Wrap(merged(under, g)).frame(w.az_of(*X), X[1], .003)
    o = [(0, .034), (-.026, 0), (0, -.034), (.026, 0)]
    g.merge(ring_loop(o, .0045, 'brass', f, .006, n=5))
    g.merge(pad([(x * .8, y * .8) for x, y in o], .006, .002, 'leather_dk', f, True, 1))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    az = lambda x, y: (w.az_of(x, y) + 180) % 360 - 180
    s, P, N = strap(w, [(a, 1.655 + .012 * math.cos(R(a - 200))) for a in range(0, 361, 30)], .066, .012, 'leather_dk', 46, .012)
    g.merge(s)
    for a in (-50, -36, 60, 150, 172, 196, 214, 300):
        g.merge(rivet(on_path(P, N, (a % 360) / 360, .012), .0055))
    s, P, N = strap(w, [(-110, 1.640), (-70, 1.640), (-30, 1.620), (6, 1.590), (40, 1.545), (76, 1.510), (120, 1.500), (180, 1.540), (230, 1.600), (250, 1.640)], .050, .011, 'leather', 48, .026)
    g.merge(s)
    for t in (.10, .18, .42, .48, .60, .74):
        g.merge(rivet(on_path(P, N, t, .010), .0050))
    # the great buckle: a gilt frame, a dark stone over a violet one
    f = w.frame(w.az_of(.026, 1.612), 1.612, .044)
    f = Frame(f.o, norm(f.n * [.6, .3, 1]))
    o = [(-.040, .072), (.040, .072), (.046, .000), (.044, -.040), (0, -.086), (-.044, -.040), (-.046, .000)][::-1]
    g.merge(pad(o, .012, .004, 'brass', f, True, 2))
    g.merge(ring_loop(o, .0075, 'brass', f, .012, n=6))
    g.merge(pad([(-.030, .060), (.030, .060), (.033, .016), (-.033, .016)][::-1], .009, .004, 'onyx', f.shift(0, 0, .011), False, 2, bulge=.003))
    g.merge(pad([(-.030, .000), (.030, .000), (.032, -.034), (0, -.064), (-.032, -.034)][::-1], .014, .008, 'gem', f.shift(0, 0, .011), False, 2, bulge=.004))
    g.merge(sweep([f.at(-.044, .008, .013), f.at(.044, .008, .013)], f.n, strap_profile(.011, .006), 'brass'))
    return g


def pouches(under):
    """at the right hip: the flat pouch on the belt, the larger bag under it; a small one behind the left hip"""
    g = Geo()
    w = Wrap(under)

    def at(a, y, off, k=.15):
        f = w.frame(a % 360, y, off)
        return Frame(f.o, norm(f.n * [1, k, 1]))
    g.merge(GA.pouch(at(-46, 1.540, .026), .170, .125, .044))
    g.merge(GA.pouch(at(-66, 1.370, .030), .165, .215, .066))
    g.merge(GA.pouch(at(112, 1.560, .024), .105, .130, .044))
    return g


# ------------------------------------------------------------------------------------------------ hair

HX, HY = 1349.0, 601.5                         # the head's middle and the (hidden) chin in the sheet


def xy(px, py):
    return (px - HX) / 184.4, HH.CHIN + (HY - py) / 184.4 * 1.04


def ae(px, py):
    """a point of the front art (sheet pixels) -> (az, el) on the hair's surface"""
    x, y = xy(px, py)
    if y >= HH.CC[1]:
        el = math.degrees(math.asin(min(.999, (y - HH.CC[1]) / (HH.RY * 1.02))))
        c = math.cos(math.radians(el))
    else:
        el, c = -(HH.CC[1] - y) / .200 * 90, 1.0
    return math.degrees(math.asin(max(-1, min(1, x / (HH.RX * 1.02 * c))))), el


CROWN = (10.0, 72.0)


def hair():
    """black, tangled: long locks from a parting at the crown, every end hooks outward; the fringe hangs over the eyes, its longest lock to the bridge of the nose"""
    HH.style(short=.03, nape=0)
    L = []
    add = lambda *a, **k: L.append(HH.lock(*a, start=k.pop('start', CROWN), **k))
    for i, a in enumerate((-150, -132, -122, 122, 132, 150, 180, -166, 166)):
        add(a, -74 + 6 * (i % 3), .50, .028, .013, .003, .009, .046, bend=.010 * (-1) ** i, side=8 * (-1) ** i)
    for i, a in enumerate((-172, -148, -128, 128, 148, 172)):
        add(a, -52 + 9 * (i % 2), .44, .034, .016, .008, .012, .066, bend=.014 * (-1) ** i, side=11 * (-1) ** i)
    for i, a in enumerate((-160, -136, -116, 116, 136, 160, 184)):
        add(a, -28 + 10 * (i % 2), .32, .036, .018, .015, .015, .084, bend=.018 * (-1) ** i, side=13 * (-1) ** i)
    for i, a in enumerate((-176, -146, -120, 120, 146, 172)):
        add(a, -2 + 11 * (i % 2), .20, .037, .019, .022, .017, .088, bend=-.018 * (-1) ** i, side=14 * (-1) ** i)
    for i, a in enumerate((-160, -128, 128, 158, 188)):
        add(a, 26 + 9 * (i % 2), .10, .036, .019, .022, .017, .040, bend=.018 * (-1) ** i, side=14 * (-1) ** i)
    for s in (-1, 1):
        add(s * 97, -14, .34, .029, .013, .010, .013, .034, bend=s * .010, side=s * 6)
        add(s * 110, -32, .36, .031, .014, .008, .013, .050, bend=s * .012, side=s * 7)
        add(s * 80, -50, .46, .020, .011, .005, .008, .026, bend=s * .008, side=s * 4)
        add(s * 52, -6, .20, .026, .012, .004, .008, .004, bend=s * .006)
        add(s * 86, 4, .26, .035, .017, .014, .015, .060, bend=s * .012, side=s * 9)
        add(s * 84, -34, .30, .027, .012, .008, .010, .024, bend=s * .010, side=s * 4)
        add(s * 92, -48, .40, .025, .012, .006, .010, .034, bend=-s * .010, side=s * 5)
        add(s * 66, -14, .10, .035, .014, .005, .010, .010, bend=s * .012, side=s * 4)
        add(s * 74, 14, .10, .037, .015, .007, .011, .022, bend=s * .014, side=s * 7)
    add(-62, -46, .30, .022, .012, .008, .010, .012, bend=-.012)
    add(64, -46, .26, .023, .012, .009, .010, .012, bend=.012)
    # the front outline, tip by tip
    for px, py, s0, wd, fl, b, sd in ((1316, 577, .34, .025, .048, -.012, -6), (1311, 571, .30, .028, .064, -.014, -8), (1307, 562, .24, .031, .092, -.018, -10), (1309, 558, .16, .035, .052, -.020, -11),
                                      (1383, 572, .34, .026, .060, .014, 7), (1387, 562, .26, .030, .090, .018, 10), (1386, 557, .16, .034, .052, .020, 11)):
        add(*ae(px, py), s0, wd, .017, .017, .016, fl, bend=b, side=sd)
    for s in (-1, 1):
        add(s * 74, 36, .07, .036, .017, .017, .016, .026, bend=s * .020, side=s * 12)
        add(s * 84, 18, .12, .035, .017, .016, .016, .044, bend=s * .020, side=s * 11)
    # the fringe, from under to over
    for px, py in ((1336, 562), (1345, 560), (1328, 564), (1358, 561), (1364, 560), (1371, 564)):
        add(*ae(px, py), .10, .036, .010, .001, .006, .002, bend=.006 if px > HX else -.006)
    add(*ae(1326, 581), .06, .030, .017, .012, .014, .018, bend=-.024, side=-4)
    add(*ae(1334, 579), .05, .024, .015, .015, .013, .010, bend=-.016, side=-2)
    add(*ae(1340, 574), .04, .034, .016, .017, .013, .008, bend=-.016, side=-1)
    add(*ae(1351, 581), .02, .029, .018, .017, .014, .006, bend=-.010, side=0)     # the longest one, between the eyes
    add(*ae(1357, 573), .03, .033, .016, .018, .013, .006, bend=.010, side=1)
    add(*ae(1364, 570), .04, .031, .016, .016, .013, .008, bend=.018, side=2)
    add(*ae(1370, 580), .05, .026, .016, .013, .013, .012, bend=.022, side=3)
    add(*ae(1376, 577), .06, .025, .015, .011, .012, .020, bend=.022, side=4)
    add(*ae(1322, 556), .02, .036, .018, .020, .016, .050, bend=-.026, side=-9)
    add(*ae(1330, 545), .02, .034, .018, .024, .016, .034, bend=-.024, side=-8)
    add(*ae(1376, 552), .02, .035, .018, .020, .016, .050, bend=.024, side=9)
    add(*ae(1367, 543), .02, .032, .017, .024, .016, .034, bend=.022, side=8)
    for a, e, b, sd in ((-104, 40, .012, -12), (-140, 38, .014, -12), (112, 42, -.012, 12), (150, 38, .012, 12), (180, 48, .012, 16)):
        add(a, e - 8, .0, .033, .016, .016, .013, .010, bend=b, side=sd)
    # big locks from the crown over the temples: no step between the fringe and the top
    for s_ in (-1, 1):
        for a, e, w, fl, b in (((47, 36, .021, .038, .016), (57, 20, .026, .046, .024), (68, 10, .023, .042, .012), (78, 28, .025, .056, .022), (91, 20, .024, .052, .012)) if s_ > 0 else ((43, 27, .025, .040, .022), (55, 34, .020, .050, .012), (64, 14, .026, .046, .022), (74, 25, .022, .054, .014), (87, 27, .026, .056, .020))):
            add(s_ * a, e, .0, w, .016, .024, .014, fl, bend=s_ * b, side=s_ * 9)
    g = merged(*L)
    # the thin arcs of loose hair over the crown
    b0 = HH.surf([CROWN[0]], [CROWN[1]])[0]
    p = lambda px, py, z=0.0: np.array([*xy(px, py), b0[2] + z])
    for pts, wd in (([b0 + [.000, -.010, .0], p(1350, 524, 0), p(1343, 520, -0.045), p(1334, 521.5, -0.085), p(1329, 529, -0.1)], .017), ([b0 + [.006, -.010, -.01], p(1355, 523, 0), p(1351, 518, -0.045), p(1343, 517, -0.085), p(1336, 518, -0.1)], .015),
                    ([b0 + [.012, -.010, .0], p(1356, 525, 0), p(1361, 523, -0.045), p(1367, 524, -0.085), p(1369, 526, -0.1)], .016)):
        Q = catmull(HH.crown_up(pts), 13)
        T = norm(np.gradient(Q, axis=0))
        N = norm(np.cross(T, [0, 0, 1.0]) + np.array([0, 0, .5]))
        N = N * np.sign(np.sum(N * (Q - HH.CC), 1, keepdims=True))
        g.merge(HH.leaf(Q, N, wd, .010, .9, late=True))
    g.normals = HH.soft_normals(g)
    return g


# ------------------------------------------------------------------------------------------------ rules and parts

def cape_rule(p, P):
    """over the shoulder with the arm, less so the low cloth: it slides over a raised arm; front and back edges stay with the chest"""
    s = 'L' if p[0] < 0 else 'R'
    k = float(smooth(.15, .29, abs(p[0]))) * float(smooth(2.11, 1.99, p[1]))                # as near to the neck as the sleeve's own, or a raised arm comes out through it
    k *= (.94 - .32 * float(smooth(1.97, 1.74, p[1])) if s == 'L' else .86) - .30 * float(smooth(-.08, -.24, p[2]))
    c = float(smooth(1.95, 1.66, p[1])) * .30
    b = float(smooth(-.10, -.24, p[2])) * float(smooth(2.0, 1.76, p[1])) * .50 * (1 - k)
    return {'shoulder' + s: k * (1 - c), 'cape' + s: k * c, 'hood': b, 'waist': 1 - k - b}


def cloak_rule(p, P):
    """hung from the shoulders: the top with the chest, the middle with the hips, the ends trail"""
    y = p[1]
    s = 'L' if p[0] < 0 else 'R'
    if y > 1.62:
        k = float(smooth(1.62, 1.90, y))
        a = float(smooth(.20, .36, abs(p[0]))) * .22 * k
        return {'waist': k * (1 - a), 'cape' + s: a * k, 'spine': (1 - k) * .5, 'root': (1 - k) * .5}
    w = MG.coat_rule(p, P)
    k = float(smooth(1.62, 1.35, y))
    out = {b: v * k for b, v in w.items()}
    out['spine'] = out.get('spine', 0) + .5 * (1 - k)
    out['root'] = out.get('root', 0) + .5 * (1 - k)
    return out


def front_rule(p, P):
    """the skirt: like the coat, but each side of the front goes with its own thigh nearer to the middle, so that a raised knee never comes through"""
    w = MG.coat_rule(p, P)
    k = float(smooth(.12, .03, abs(p[0]))) * float(smooth(.0, .10, p[2]))
    for n in ('hip', 'knee', 'clothF', 'clothB'):
        a, b = w.get(n + 'L', 0), w.get(n + 'R', 0)
        if a or b:
            m = (a + b) / 2
            w[n + 'L'], w[n + 'R'] = a + (m - a) * k, b + (m - b) * k
    return w


def tail_rule(side):
    def rule(p, P):
        k = float(smooth(.28, .62, abs(p[0])))
        if side < 0:                                                              # behind the right arm: with the cape
            return {'waist': 1 - .75 * k, 'hood': .35 * k, 'capeL': .40 * k}
        return {'root': (1 - k) * .8 + .10 * k, 'spine': (1 - k) * .2, 'clothBR': .90 * k}
    return rule


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    e = float(smooth(P['elbow' + s][1] + .16, P['elbow' + s][1] - .08, p[1])) * .95
    c = float(smooth(1.85, 1.60, p[1])) * .12 * (1 - e)
    k = float(smooth(.24, .15, abs(p[0]))) * float(smooth(1.88, 2.02, p[1])) * .6
    return {'shoulder' + s: (1 - e) * (1 - c) * (1 - k), 'elbow' + s: e * (1 - c) * (1 - k), 'cape' + s: c * (1 - k), 'waist': k}


def parts():
    out = {}

    def put(name, geo, rule, boost=1.0, mirror=False):
        out[name] = dict(geo=geo, rule=rule, boost=boost, mirror=mirror)
    MA.TABLE.update(COLOURS)
    HH.configure(.935)
    hh = HH.parts()
    for k in ('skull', 'face', 'ear', 'scalp'):
        out[k] = hh[k]
    hr = hair()
    top = float(hr.V()[:, 1].max())

    def locks(p, P):
        a = float(smooth(top - .080, top - .045, p[1]))
        f = float(smooth(.10, .17, p[2]) * smooth(2.54, 2.40, p[1])) * .50
        b = float(smooth(.03, -.08, p[2]) * smooth(2.52, 2.30, p[1])) * .50
        return {'head': (1 - a) * (1 - f - b), 'ahoge': a, 'hairF': f * (1 - a), 'hairB': b * (1 - a)}
    put('hair', hr, locks, .95)
    tor = spined(W.torso(.35))
    tu, sk, cw, cp = tunic(), skirt(), cowl(), cape()
    put('neck', GA.neck(), W.neck(), .6)
    put('mask', mask(merged(hh['face']['geo'], hh['skull']['geo'])), lambda p, P: {'head': 1.0}, 1.0)
    put('collar', collar(), GA.collar_rule, 1.0)
    put('cowl', cw, AR.hood_rule, 1.0)
    put('clasps', clasps(merged(cw, tu, cp)), lambda p, P: {'waist': 1.0}, 1.3)
    put('tunic', tu, tor, .85)
    put('harness', harness(tu), tor, 1.2)
    put('cape', cp, cape_rule, .95)
    put('cloak', cloak(), cloak_rule, .80)
    put('tails_r', tails_right(), tail_rule(-1), .85)
    put('tails_l', tails_left(), tail_rule(1), .85)
    put('sleeve_l', sleeve_left(), sleeve_rule, .9)
    put('sleeve_r', sleeve_right(), sleeve_rule, .9)
    put('forearm', forearm(), W.arm(), .95, True)
    put('glove', GA.glove(), GA.hand_rule, 1.1, True)
    put('skirt', sk, front_rule, .9)
    base = merged(tu, sk)
    put('belts', belts(base), spined(W.torso(.0)), 1.2)
    put('hanging', hanging(base), front_rule, 1.1)
    put('pouches', pouches(base), lambda p, P: {'spine': .4, 'root': .6} if p[1] > 1.36 else skirt_rule(p, P), 1.05)
    put('pants', GA.pants_leg(), W.leg(), .7, True)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def weapons():
    """none (DEC-034): the hands call the shadow"""
    return {}


def face_style():
    """dark eyes under straight brows drawn together, half in the shade of the fringe; the mouth is behind the collar"""
    FP.IRIS = (0x37343c, 0x5f5866, 0x978ca4, 0x1d1b21, 0x100f13)
    FP.BROW, FP.BROW_TH = 0x242127, .95
    FP.MOUTH, FP.LIP, FP.BLUSH = .80, .8, .3
    FP.EYE.update(w=29.6, h=13.2, x=27.2, tilt=4.4)
    FP.EXP['neutral'].update(up=.70, lo=.80, slant=1.2, brow=(-2.6, 1.2, -.3), mouth=dict(w=11.6, curve=-.6, open=0))
    FP.NOSE, HH.NOSE = 0.8, 0.6
    FP.style(skin=0xeeb298, IRIS_R=1.06, IRIS_H=1.1, LASH=1.15, IRIS_UP=1.2)
