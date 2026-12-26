"""CHARACTER-REBUILD-NEXT: the hawkeye (upper job of the archer), layer by layer, read off the main design sheet.

Measurements: main-pattern-sheet-v4, the front art enlarged x3: 542 px per metre, sole at row 1490 (a three-quarter view). Side and back
are the approved completions (docs/CHARACTER_DESIGN_SHEETS.md): one long black cloak lined with orange that flows to her right, the
great bow across the back, no quiver. The skeleton, the shirt and the way the hair is bound are the archer's; everything worn over them is hers.
The hawk is not part of the body: a perched bird and a flying one (trunk, inner wing, wing tip), placed by the game (src/render/hawk.js).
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
from garment import body_grid, crease, push, skirt_rule, spined
from geo import (Frame, Geo, Wrap, buckle, catmull, cloth, grid_normals, merged, norm, on_path, pad, ring_loop, rivet, rounded_rect,
                 smooth, strap, strap_profile, sweep, tube_profile)
from sfchar import weights as W

R = np.radians
SHX = AR.SHX

SHEEN = 0x8f7f7a                               # the band of light on the hair: grey-brown, as in the art
COLOURS = {
    'olive': (0x37322f, 0x292523, 0x575049, 0x9a7a45, .86, 0, .30, 'cloth'),          # the coat, the cape
    'coat': (0x37322f, 0x292523, 0x575049, 0x9a7a45, .86, 0, .30, 'cloth'),           # the hood
    'trim': (0x3f3935, 0x2f2a27, 0x635a51, 0xa8814a, .84, 0, .30, 'cloth'),
    'lining': (0xc9792b, 0x9d5a1f, 0xeaa552, None, .82, 0, .30, 'cloth'),
    'orange': (0xcf7f2e, 0xa25f22, 0xeeb060, None, .80, 0, .30, 'cloth'),
    'dark': (0x343033, 0x272427, 0x504a4d, None, .88, 0, .30, 'cloth'),
    'pants': (0x363234, 0x292628, 0x4e494b, None, .92, 0, .35, 'cloth'),
    'rib': (0x3a3537, 0x2c282a, 0x524b4c, None, .92, 0, .5, 'rib'),
    'tan': (0x6e4e39, 0x553a2a, 0x9a7151, 0xa98458, .58, 0, .35, 'leather'),
    'leather': (0x5d4335, 0x463125, 0x876550, 0xa07c58, .56, 0, .35, 'leather'),
    'leather_dk': (0x3d312c, 0x2d2420, 0x64524a, None, .58, 0, .35, 'leather'),
    'boot_cap': (0x51433a, 0x3d322b, 0x7a6554, None, .46, 0, .30, 'leather'),
    'gem': (0x15110f, 0x0c0a09, 0x4a4038, None, .12, 0, .0, 'skin'),                  # the hawk's eye
    'hair': (0x43322d, 0x2a1f1c, 0x745f59, None, .58, 0, .5, 'hair'),
    'hair_dk': (0x4a3a36, 0x3c2f2c, 0x4a3a36, None, .75, 0, .0, 'skin'),
    'bow': (0x4a3328, 0x35241c, 0x7c5a45, None, .38, 0, .30, 'leather'),
    'horn': (0x2f2826, 0x231d1c, 0x5a4c46, None, .42, 0, .30, 'leather'),
    'fletch': (0x9a8674, 0x7d6a5a, 0xc4b29e, None, .80, 0, .25, 'cloth'),
    'shaft': (0x3a2f28, 0x2c241f, 0x5a4a3e, None, .70, 0, .2, 'leather'),
    'plume': (0x5b4a41, 0x43362f, 0x86705f, None, .84, 0, .30, 'cloth'),              # the hawk: back and wings
    'plume_dk': (0x43372f, 0x322823, 0x67564b, None, .84, 0, .30, 'cloth'),           # its flight feathers, tail
    'down': (0xb7a897, 0x988876, 0xd9cdbd, None, .90, 0, .30, 'cloth'),               # its breast
    'talon': (0xb98a3c, 0x8f682a, 0xdcb56a, None, .40, 0, .20, 'leather'),
}
AUX_POS = dict(AR.AUX_POS)
SPREAD_Z = (2.03, 1.74)

# the cloak: y, half width, front z, back z
CLOAK = [(2.05, .175, .140, -.150), (1.95, .215, .165, -.205), (1.80, .255, .190, -.245), (1.60, .300, .215, -.285), (1.40, .345, .240, -.325), (1.15, .400, .265, -.375),
         (.90, .450, .290, -.425), (.65, .495, .310, -.470), (.40, .530, .325, -.505)]


# ------------------------------------------------------------------------------------------------ cloth

def hood():
    """the lowered hood, shallow: its orange inside stands up round the neck like a collar"""
    g = GA.hood(24, 336)
    for m in ('leather', 'leather_dk', 'brass'):
        if m in g.m:
            g = WK.without(g, m)
    V = g.V()
    V0 = V.copy()
    r = np.hypot(V[:, 0], V[:, 2] - .04)
    k = 1 - .16 * smooth(.150, .250, np.abs(V[:, 0])) 
    V = np.stack([V[:, 0] * k, V[:, 1], .04 + (V[:, 2] - .04) * (1 - .14 * smooth(.14, .26, np.abs(V[:, 2] - .04)))], 1)
    lift = .050 * smooth(.02, .16, r) * smooth(1.95, 2.10, V[:, 1])
    V = V * [1, 1, 1] + np.stack([V[:, 0] * -.04 * smooth(.16, .26, np.abs(V[:, 0])), lift, .030 * smooth(-.12, -.25, V[:, 2])], 1)
    g.set_v(V)
    # orange from the inner edge up to just past the crest: by the row of the cloth's own grid, so that the line runs clean round the neck
    G0 = GA.hood(24, 336).P
    rows, cols = G0.shape[:2]
    crest = int(np.median(np.minimum(np.argmax(G0[:, :, 1], 0), rows // 2)))   # one row all round
    flat = G0.reshape(-1, 3)
    for i, f in enumerate(g.f):
        if g.m[i] == 'coat':
            if max(f) < rows * cols:                                            # the cloth's own face: its lowest row
                r0 = max(f) // cols
            else:                                                              # the turned edge and the inside: the nearest row
                r0 = np.argmin(((flat - V0[f].mean(0)) ** 2).sum(1)) // cols
            if r0 <= crest + 1:
                g.m[i] = 'lining'
    return g


def _stitch(P, i, j0, j1, mat='orange', w=.0065, off=.006):
    """a line of embroidery along row i of a cloth grid"""
    N = grid_normals(P)
    return sweep(P[i, j0:j1] + N[i, j0:j1] * off, N[i, j0:j1], strap_profile(w, .0014), mat)


def cape():
    """the short black cape: two layers cut to points over the arms, orange embroidery on the right shoulder; the left front edge is folded back"""
    hem = [(26, 1.86), (44, 1.80), (66, 1.86), (92, 1.79), (118, 1.70), (145, 1.76), (180, 1.70), (212, 1.76), (240, 1.68), (262, 1.76), (284, 1.80), (304, 1.88), (322, 1.93), (336, 1.96)]
    P, _ = AR._cape_grid((32, 28), (324, 316), 2.110, hem, .0, 53, 13)
    g = cloth(P, .012, 'olive', 'lining', inner='full', hem=(1, 1, 0, 1))
    g.merge(AR.band(P, .024, .0050, 'trim', side='bottom'))
    top = [(30, 1.975), (58, 1.930), (84, 1.945), (108, 1.895), (140, 1.945), (180, 1.905), (222, 1.945), (250, 1.890), (276, 1.930), (300, 1.955), (330, 1.99)]
    Q, _ = AR._cape_grid((42, 44), (318, 312), 2.108, top, .027, 45, 7)
    g.merge(cloth(Q, .010, 'olive', 'lining', inner=2, hem=(1, 1, 0, 1)))
    g.merge(AR.band(Q, .020, .0045, 'trim', side='bottom', m=2))
    # orange marks painted on the right shoulder, on both layers
    for G, at, poly in ((Q, (4, 38), [(-.050, -.020), (.010, -.016), (.055, .018), (.020, .012), (.012, .034), (-.012, .008)]), (P, (9, 45), [(-.060, -.030), (.000, -.018), (.060, .030), (.010, .022), (-.030, .000)]),
                        (P, (10, 9), [(-.040, -.022), (.030, -.012), (.050, .024), (-.010, .012)])):
        i, j = at
        N = grid_normals(G)[i, j]
        g.merge(pad(poly, .003, .001, 'orange', Frame(G[i, j] + N * .0050, N), False, 1))
    # the +x front corner turned back: orange
    k = 10
    N = grid_normals(P)[:, :k]
    u = np.linspace(0, 1, k)[None]
    v = np.linspace(0, 1, P.shape[0])[:, None]
    F = P[:, :1] + (P[:, :k] - P[:, :1]) * ((.24 + .60 * np.sin(np.pi * (.12 + .80 * v))) * (1 - .42 * smooth(.20, .62, v)))[..., None] + N * (.050 + .030 * v + .012 * np.sin(np.pi * u) * v + .024 * u * (1 - v))[..., None]
    g.lapel = cloth(F, .008, 'orange', 'lining', inner=2, hem=(1, 1, 1, 1))
    g.under = P[:, :k + 4].reshape(-1, 3)
    return g


def lapel_rule(under):
    """the turned corner moves exactly as the cape right under it: else the dark cloth comes through when the arm goes back"""
    def rule(p, P):
        d = np.linalg.norm(under - np.asarray(p), axis=1)
        out = {}
        i = np.argsort(d)[:4]
        w = 1 / (d[i] + 1e-4) ** 2
        for j, c in zip(i, w / w.sum()):
            for b, v in AR.cape_rule(under[j], P).items():
                out[b] = out.get(b, 0) + v * float(c)
        m = .75                                     # and lags a little behind the arm: the cape goes back under it
        out = {b: v * m for b, v in out.items()}
        out['waist'] = out.get('waist', 0) + 1 - m
        return out
    return rule


def cloak():
    """the long black cloak, one cloth from the shoulders to the shins, lined with orange: longest and widest behind her right; its hem is cut in points"""
    old, AR.CONE = AR.CONE, CLOAK
    side = lambda az: .035 + .170 * np.exp(-((az - 246) / 26) ** 2) + .045 * np.exp(-((az - 112) / 20) ** 2)
    hem = [(98, .98), (108, .80), (116, .66), (128, .82), (144, .74), (160, .62), (176, .66), (192, .56), (206, .58), (218, .47), (228, .50), (238, .40), (246, .47), (254, .54), (262, .72), (270, .90)]
    c = AR._panel(98, 268, 2.02, hem, .035, 'olive', 45, 21, side, fold=.017, freq=4.5, ph=.8, top_az=(104, 256), th=.011)
    AR.CONE = old
    g = merged(c)
    g.merge(AR.band(c.P, .030, .0050, 'trim', side='bottom'))
    g.merge(AR.band(c.P, .026, .0045, 'orange', side='left'))
    g.merge(AR.band(c.P, .034, .0045, 'orange', side='right'))
    g.merge(_stitch(c.P, -4, 2, -2, 'brass', .005))
    g.P = c.P
    return g


def streamers():
    """the cloak's torn orange strips: a long one before the left thigh, two behind the right hand, and the one that flies out from the right arm"""
    old, AR.CONE = AR.CONE, [(y, a * .93, b, c) for y, a, b, c in CLOAK]
    g = merged(AR._tongue(74, 1.58, .600, 8.0, .34), AR._tongue(-66, 1.55, .900, 11.0, .22), AR._tongue(-86, 1.50, .620, 10.0, .24))
    AR.CONE = old
    n = 13
    c = catmull(np.array([(-.330, 1.800, -.150), (-.440, 1.690, -.225), (-.570, 1.590, -.290), (-.690, 1.450, -.335), (-.770, 1.260, -.350)]), n)
    wd = np.interp(np.linspace(0, 1, n), [0, .35, .75, 1], [.105, .120, .078, .004])
    s = norm(np.array([.52, -.10, -.85]))
    P = np.array([[c[i] + s * wd[i] * u + [0, .022 * math.sin(3 * u + 5 * i / n), 0] for u in np.linspace(-1, 1, 7)] for i in range(n)])
    g.merge(cloth(P, .008, 'orange', 'orange', inner='full', hem=(1, 1, 0, 1)))
    return g


def tunic():
    """the black tunic below the belt: short on her right, a slanting apron on her left with a line of embroidery"""
    ys = np.array([1.70, 1.64, 1.57, 1.50, 1.43, 1.36, 1.29, 1.23, 1.18])
    az = np.linspace(2, 358, 61)
    y = np.repeat(ys[:, None], 61, 1)
    v = (1.70 - y) / .52
    y = y + v ** 2 * (.150 * smooth(330, 356, az)[None] * 0 + .120 * smooth(200, 300, az)[None] - .060 * np.exp(-((az[None] - 46) / 18) ** 2) + .060 * smooth(20, 2, az)[None])
    A = R(az)[None]
    P = push(body_grid(AR.SKIRT, np.repeat(az[None], 9, 0), y), .004 + .024 * v * (crease(5.5 * A + .4) - .45))
    g = cloth(P, .009, 'dark', 'dark', inner=3, hem=(1, 1, 0, 1))
    g.merge(_stitch(P, -2, 1, 17, 'brass', .0060))
    N = grid_normals(P)
    for j in (4, 8, 12):
        f = Frame(P[-3, j] + N[-3, j] * .0055, N[-3, j])
        g.merge(sweep(np.array([f.at(*q) for q in ((-.026, -.012), (-.006, .008), (.004, -.006), (.026, .012))]), f.n, strap_profile(.006, .0013), 'brass'))
    return g


def bell():
    """+x: the black half sleeve, wide at the elbow, a stitched cuff"""
    return _slim_top(AR.bell().mirror())


def _slim_top(g):
    """close to the arm under the cape, so an arm drawn back does not push the sleeve through the cloth"""
    def f(V):
        V = V.copy()
        k = 1 - .44 * smooth(1.58, 1.82, V[:, 1])
        s = np.sign(V[:, 0]) * np.interp(V[:, 1], [1.505, 1.72, 1.94], [.280, .264, .238])
        V[:, 0] = s + (V[:, 0] - s) * k
        V[:, 2] *= k
        return V
    return g.map(f)


def bell_left():
    """+x: the sleeve of the hawk's arm ends short behind the bracer; the leather and the fist are bare (the art)"""
    def f(V):
        V = V.copy()
        V[:, 1] = np.where(V[:, 1] < 1.68, 1.68 - (1.68 - V[:, 1]) * .42, V[:, 1])
        return V
    return bell().map(f)


def star():
    """the small brass star on the right cuff"""
    P = AR.bell()
    w = Wrap(P, -.278, .012)
    f = w.frame(318, 1.600, .014)
    o = [(r * math.cos(t), r * math.sin(t)) for i in range(8) for t, r in ((math.pi / 2 + i * math.pi / 4, .030 if i % 2 == 0 else .010),)]
    return pad(o, .004, .0015, 'orange', f, False, 1)


def cargo():
    """the pocket before the right thigh (large, an orange pattern on it) and the narrow one outside the left"""
    g = Geo()
    f = Frame(np.array([-.235, .885, .158]), norm([-.42, .06, 1.0]))
    g.merge(pad(rounded_rect(.215, .270, .016, 2), .024, .008, 'leather_dk', f, True, 2, bulge=.006))
    top = f.shift(0, 0, .027)
    g.merge(pad([(-.100, .128), (-.100, .030), (-.010, -.030), (.030, -.010), (.100, .060), (.100, .128)], .006, .002, 'leather_dk', top, True, 1))
    g.merge(pad([(-.098, -.125), (-.040, -.130), (-.020, -.070), (.012, -.105), (.060, -.040), (.010, -.050), (-.018, -.020), (-.098, -.050)], .003, .001, 'orange', top.shift(0, 0, .002), False, 1))
    for poly in ([(-.012, .030), (.002, .012), (.016, .034), (.004, .062)], [(.040, .090), (.052, .058), (.062, .076), (.086, .068), (.074, .104)]):
        g.merge(pad(poly, .003, .001, 'orange', top.shift(0, 0, .006), False, 1))
    g.merge(rivet(top.shift(.088, .114, .006), .0055))
    f = Frame(np.array([.300, .930, .070]), norm([1.0, .06, .45]))
    g.merge(pad(rounded_rect(.105, .235, .014, 2), .024, .008, 'leather', f, True, 2, bulge=.005))
    g.merge(pad([(-.054, .110), (-.054, .052), (0, .032), (.054, .052), (.054, .110)], .005, .002, 'leather', f.shift(0, 0, .026), True, 1))
    g.merge(rivet(f.shift(0, .048, .032), .0060))
    return g


def pants():
    """the shared balloon trousers; under the cloak (outside and behind) slimmer, so a bent knee stays behind the cloth"""
    def slim(V):
        V = V.copy()
        a = np.degrees(np.arctan2(V[:, 0] - .02, V[:, 2]))
        k = (.10 * smooth(40, 90, a) + .16 * smooth(100, 150, a)) * smooth(1.52, 1.40, V[:, 1]) * smooth(.58, .72, V[:, 1])
        cx = np.interp(V[:, 1], [.90, 1.34], [.158, .125])
        V[:, 0] -= (V[:, 0] - cx) * k
        V[:, 2] -= (V[:, 2] - .004) * k
        return V
    return GA.pants_leg().map(slim)


# ------------------------------------------------------------------------------------------------ leather

def throat(under):
    """the strap across the collar with its dark clasp, the V of cord below it with the small orange drop"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    s, P, N = strap(w, GA._unwrap([fx(-.120, 2.085), fx(-.040, 2.052), fx(.040, 2.050), fx(.110, 2.075)]), .034, .008, 'leather', 14, .004)
    g.merge(s)
    f = on_path(P, N, .46, .008)
    o = [(-.034, .022), (-.024, -.016), (0, -.036), (.024, -.016), (.034, .022), (0, .032)]
    g.merge(pad(o, .010, .004, 'horn', f, True, 2, bulge=.003))
    g.merge(ring_loop(o, .0036, 'brass', f, .010, n=5))
    for s_ in (-1, 1):
        q, _, _ = strap(w, GA._unwrap([fx(s_ * .085, 2.045), fx(s_ * .045, 1.985), fx(0.002 * s_, 1.930)]), .014, .005, 'leather_dk', 9, .003)
        g.merge(q)
    f = Wrap(merged(under, g)).frame(w.az_of(0, 1.985), 1.985, .002)
    g.merge(pad([(-.022, .026), (0, -.030), (.022, .026), (0, .010)], .004, .0015, 'orange', f, True, 1))
    return g


def harness(under):
    """two thin straps that cross under the breast"""
    g = Geo()
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    for i, s in enumerate((1, -1)):
        q, P, N = strap(w, GA._unwrap([fx(s * .115, 1.965), fx(s * .040, 1.900), fx(-s * .035, 1.830), fx(-s * .110, 1.735)]), .022, .006, 'leather', 14, .004 + .004 * i)
        g.merge(q)
        g.merge(rivet(on_path(P, N, .30, .006), .0048))
    f = Wrap(merged(under, g)).frame(w.az_of(.002, 1.866), 1.866, .004)
    g.merge(ring_loop([(.015 * math.cos(t), .015 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)[:-1]], .0036, 'brass', f, .002, n=5))
    return g


def brace(under):
    """the studded strap down her right breast: from the brass badge on the shoulder to the belt"""
    w = Wrap(under)
    fx = lambda x, y: (w.az_of(x, y), y)
    g, P, N = strap(w, GA._unwrap([fx(-.128, 2.050), fx(-.112, 1.960), fx(-.092, 1.840), fx(-.076, 1.715)]), .040, .009, 'tan', 16, .008)
    for t in (.30, .40, .50, .62, .74, .88):
        g.merge(rivet(on_path(P, N, t, .009), .0048))
    f = on_path(P, N, .02, .012)
    f = Frame(f.o, f.n)
    o = [(-.040, .030), (-.044, -.008), (-.020, -.044), (.020, -.044), (.044, -.008), (.040, .030), (.0, .046)]
    g.merge(pad(o, .012, .005, 'brass', f, True, 2, bulge=.004))
    g.merge(ring_loop([(x * .72, y * .72) for x, y in o], .0030, 'brass', f, .013, n=4))
    g.merge(buckle(on_path(P, N, .93, .009), .040, .050, .0046, lift=.005))
    return g


def belts(under):
    g = Geo()
    w = Wrap(under)
    s, P, N = strap(w, [(a, 1.690 + .006 * math.cos(R(a))) for a in range(0, 361, 30)], .066, .012, 'leather', 48, .012)
    g.merge(s)
    g.merge(buckle(on_path(P, N, (w.az_of(.030, 1.695) % 360) / 360, .009), .092, .084, .0070, lift=.007))
    g.merge(buckle(on_path(P, N, (w.az_of(-.110, 1.690) % 360) / 360, .009), .040, .076, .0050, lift=.006))
    for a in (30, 42, 54, 150, 172, 196, 214, 300, 336):
        g.merge(rivet(on_path(P, N, a / 360, .012), .0055))
    # the second belt: low on the left; the bags hang on it
    q = [(-70, 1.640), (-40, 1.620), (-14, 1.590), (10, 1.560), (40, 1.545), (80, 1.540), (130, 1.550), (180, 1.570), (240, 1.610), (290, 1.640)]
    s, P, N = strap(w, q, .042, .010, 'leather', 48, .036)
    g.merge(s)
    g.merge(buckle(on_path(P, N, .155, .007), .044, .056, .0052, lift=.006))
    for t in (.10, .21, .24, .40, .52, .66, .80):
        g.merge(rivet(on_path(P, N, t, .010), .0050))
    return g


def hanging(under):
    """the belt's long end before the right thigh, a second strap beside the left bag"""
    w = Wrap(under)
    g = Geo()
    ys = np.linspace(1.560, .985, 15)
    P = np.array([[-.052 - .010 * (1.56 - y), y, max(.175, w.radius(-14, y)) + .034 + .040 * float(smooth(1.56, 1.36, y))] for y in ys])
    N = np.tile(norm([-.10, .02, 1.0]), (15, 1))
    g.merge(sweep(P, N, strap_profile(.056, .009), 'tan', edge=True))
    g.merge(buckle(on_path(P, N, .90, .009), .050, .062, .0052, lift=.005))
    for t in (.55, .63, .71, .79):
        g.merge(rivet(on_path(P, N, t, .009), .0044))
    ys = np.linspace(1.560, 1.190, 10)
    P = np.array([[.150 + .05 * (1.56 - y), y, max(.12, w.radius(42, y) * .76) + .040 + .030 * float(smooth(1.56, 1.40, y))] for y in ys])
    N = np.tile(norm([.55, .02, 1.0]), (10, 1))
    g.merge(sweep(P, N, strap_profile(.046, .008), 'leather_dk', edge=True))
    g.merge(buckle(on_path(P, N, .45, .008), .040, .050, .0046, lift=.005))
    return g


def _bag(f, w, h, d):
    """a stiff satchel: box, side gusset, straight flap, one strap with a buckle"""
    g = pad(rounded_rect(w, h, .012, 2), d, .010, 'leather', f, True, 3, bulge=.003)
    t = f.shift(0, 0, d + .003)
    g.merge(pad([(-w / 2 - .004, h / 2 + .003), (-w / 2 - .004, h * .07), (w / 2 + .004, h * .07), (w / 2 + .004, h / 2 + .003)], .007, .003, 'tan', t, True, 1))
    for x in (-w * .22, w * .22):
        g.merge(pad([(x - .010, h * .06), (x - .010, -h * .47), (x + .010, -h * .47), (x + .010, h * .06)], .005, .002, 'leather_dk', t.shift(0, 0, -.001), False, 1))
    g.merge(pad([(-.017, h * .30), (-.017, -h * .10), (0, -h * .16), (.017, -h * .10), (.017, h * .30)], .006, .002, 'leather_dk', t.shift(0, 0, .007), True, 1))
    g.merge(buckle(t.shift(0, h * .06, .013), .040, .050, .0050, lift=.003))
    for sx in (-1, 1):
        for y in (.44, .13):
            g.merge(rivet(t.shift(sx * w * .45, h * y, .007), .0045))
    g.merge(sweep(np.array([f.at(x, h / 2 + .004, d * .5) for x in (-w * .3, -w * .3 + .001, w * .3 - .001, w * .3)]), f.u, strap_profile(.030, .008), 'leather_dk'))
    return g


def bags(under):
    """the two large bags at the hips"""
    w = Wrap(under)

    def at(a, y, off):
        f = w.frame(a % 360, y, off)
        return Frame(f.o, norm(f.n * [1, .10, 1]))
    return merged(_bag(at(-46, 1.470, .066), .245, .300, .088), _bag(at(66, 1.420, .062), .170, .285, .080))


def tie():
    T = HH.surf([AR.TIE[0]], [AR.TIE[1]])[0]
    out = norm(T - HH.CC)
    f = Frame(T + out * .024 + [0, .010, 0], norm(out + [0, .15, 0]))
    ring = np.array([f.at(.034 * math.cos(t), .034 * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 17)])
    return sweep(ring, f.n, strap_profile(.024, .010), 'orange', cap=False)


def earring():
    e = HH.parts()['ear']['geo'].V()
    o = e[np.argmin(e[:, 1])] * [-1, 1, 1] if e[:, 0].mean() > 0 else e[np.argmin(e[:, 1])]
    f = Frame(o + [-.004, -.012, .004], (-1, 0, .3))
    return pad([(0, .012), (-.006, 0), (0, -.020), (.006, 0)], .005, .002, 'brass', f, True, 1)


# ------------------------------------------------------------------------------------------------ the great bow and its arrow

# origin: the grip; +y up; the string side is +x. As on a Japanese bow the grip sits low: the upper limb is longer (src/core/motion-next-hawkeye.js BOW)
UPPER = [(.110, .004), (.260, .020), (.440, .026), (.620, .012), (.780, -.022), (.920, -.078), (1.030, -.150), (1.085, -.214), (1.120, -.200)]
LOWER = [(.110, .004), (.220, .020), (.340, .024), (.460, .008), (.570, -.032), (.670, -.096), (.740, -.158), (.780, -.214), (.812, -.202)]
TIP = {'up': (.205, 1.080), 'down': (.205, -.775)}


def bow():
    """a long black-lacquered bow bound with rattan: slim, a leather grip with one orange binding, brass at the nocks"""
    g = Geo()
    g.merge(sweep(np.array([(0, y, 0) for y in np.linspace(-.115, .115, 11)]), (0, 0, 1), tube_profile(.0225, 9, .0195), 'grip', scale=lambda q: (1 + .06 * math.cos(q * 12 * math.pi),) * 2))
    pr = [(-1, -.55), (-.7, -1), (.7, -1), (1, -.55), (1, .55), (.7, 1), (-.7, 1), (-1, .55)]
    for s, L, n in ((1, UPPER, 26), (-1, LOWER, 22)):
        q = catmull([(-v, s * u, 0) for u, v in L], n)
        w = lambda t: (float(np.interp(t, [0, .12, .5, .88, 1], [.024, .026, .023, .016, .008])), float(np.interp(t, [0, .12, .5, .88, 1], [.021, .021, .019, .013, .008])))
        g.merge(sweep(q, (0, 0, 1), pr if s > 0 else [(a, -b) for a, b in pr][::-1], 'bow', scale=lambda t: (w(t)[0], w(t)[1])))
        for t, m, wd in ((.045, 'orange', 1.16), (.10, 'horn', 1.14), (.25, 'cord', 1.13), (.28, 'cord', 1.13), (.45, 'cord', 1.13), (.48, 'cord', 1.13), (.66, 'cord', 1.14), (.69, 'cord', 1.14), (.90, 'brass', 1.22)):
            i = t * (n - 1)
            a = np.array([np.interp(i + d, np.arange(n), q[:, k]) for d in (-.22, .22) for k in range(3)]).reshape(2, 3)
            k = w(t)
            g.merge(sweep(a, (0, 0, 1), [(x * k[0] * wd, y * k[1] * wd) for x, y in pr][::1 if s > 0 else -1] if s > 0 else [(x * k[0] * wd, -y * k[1] * wd) for x, y in pr][::-1], m, cap=True))
    return g


def arrow():
    return AR.arrow().map(lambda V: V * [1.10, 1.1, 1.1])


# ------------------------------------------------------------------------------------------------ the hawk

def feather(o, d, up, L, w, mat, bend=.0, n=4):
    """one flat feather from o along d"""
    d, up = norm(d), np.asarray(up, float)
    t = np.linspace(0, 1, n)
    P = np.array([o + d * L * k + up * bend * k * k for k in t])
    pr = [(1, 0), (0, .16), (-1, 0), (0, -.16)]
    sc = lambda q: (max(.0012, w / 2 * float(np.interp(q, [0, .35, .8, 1], [.62, 1, .84, .18]))),) * 2
    return sweep(P, up, pr, mat, scale=sc)


def _split(g, front):
    """the breast is pale, the back brown: by the way a face looks"""
    V = g.V()
    for i, f in enumerate(g.f):
        p = V[f]
        n = norm(np.cross(p[1] - p[0], p[-1] - p[0]))
        if g.m[i] == 'plume' and front(p.mean(0), n):
            g.m[i] = 'down'
    return g


def _head(c, fwd, up):
    """head with cap, eyes and hooked beak. c: its middle"""
    g = Geo()
    fwd, up = norm(fwd), norm(up)
    P = np.array([c - fwd * .056, c - fwd * .030 + up * .002, c + fwd * .004 + up * .003, c + fwd * .034, c + fwd * .052 - up * .006])
    r = [.034, .050, .054, .040, .019]
    g.merge(sweep(P, up, tube_profile(1.0, 12, 1.0), 'plume', scale=lambda t: (float(np.interp(t, np.linspace(0, 1, 5), r)),) * 2))
    side = np.cross(up, fwd)
    b = catmull(np.array([c + fwd * .046 - up * .004, c + fwd * .072 + up * .000, c + fwd * .090 - up * .014, c + fwd * .086 - up * .032]), 6)
    g.merge(sweep(b, up, tube_profile(1.0, 6), 'talon', scale=lambda t: (.0165 * (1 - t) ** .7 + .001,) * 2))
    g.merge(sweep(np.array([c + fwd * .0885 - up * .0125, c + fwd * .0905 - up * .022, c + fwd * .086 - up * .034]), up, tube_profile(1.0, 5), 'gem', scale=lambda t: (.0105 * (1 - t) + .001,) * 2))
    for s in (-1, 1):
        n = norm(side * s + fwd * .38 + up * .08)
        f = Frame(c + n * .0470 + up * .010 + fwd * .012, n)
        g.merge(pad([(.0125 * math.cos(t), .0125 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]], .006, .003, 'gem', f, False, 1, bulge=.003))
        g.merge(feather(c + n * .047 + up * .026 - fwd * .012, fwd, n, .044, .016, 'plume_dk', n=3))
    return g


def hawk_perched():
    """sitting on the fist: origin between the feet, it looks to +z. Wings folded over the back, the tail hangs behind"""
    g = Geo()
    P = np.array([(0, .055, -.110), (0, .110, -.070), (0, .190, -.022), (0, .275, .006), (0, .345, .014), (0, .395, .016), (0, .425, .020)])
    rx = [.030, .066, .094, .100, .084, .062, .048]
    rz = [.030, .062, .090, .098, .082, .060, .046]
    k = np.linspace(0, 1, 7)
    body = sweep(P, (0, .3, 1.0), tube_profile(1.0, 12), 'plume', scale=lambda t: (float(np.interp(t, k, rx)), float(np.interp(t, k, rz))))
    g.merge(_split(body, lambda c, n: c[2] > .02 + .10 * abs(c[0]) and c[1] < .37 or c[1] < .13 and c[2] > -.08))
    hd = _head(np.array([0, .445, .036]), (0, -.06, 1.0), (0, 1, 0))
    g.merge(_split(hd, lambda c, n: c[1] < .432))
    # the speckled bib
    for i, (x, y) in enumerate(((-.030, .360), (0, .368), (.030, .360), (-.045, .325), (-.016, .330), (.016, .330), (.045, .325), (-.030, .292), (0, .298), (.030, .292), (0, .262))):
        r = float(np.interp(y, P[:, 1], rz))
        z = math.sqrt(max(0, 1 - (x / .100) ** 2)) * r + float(np.interp(y, P[:, 1], P[:, 2])) - .002
        g.merge(feather(np.array([x, y + .012, z]), (x * .8, -1, -.16 if y < .29 else .10), (x * 6, .1, 1), .036, .021, 'plume', n=3))
    # folded wings: coverts over long quills, crossing over the tail
    for s in (-1, 1):
        n = norm([s * 1.0, .05, -.20])
        for j, (y, z, L, w, m) in enumerate(((.330, -.010, .330, .070, 'plume_dk'), (.318, -.034, .350, .060, 'plume_dk'), (.300, -.054, .350, .052, 'plume_dk'))):
            g.merge(feather(np.array([s * (.088 - .012 * j), y, z]), (-s * .13, -1, -.52), n, L, w, m, bend=-.012, n=5))
        for r, (y, z, c, L) in enumerate(((.232, -.030, 3, .130), (.282, -.016, 3, .120), (.332, -.004, 3, .110))):
            for q in range(c):
                g.merge(feather(np.array([s * (.097 - .010 * abs(q - 1) + .003 * r), y + .012 * q, z + .046 - .044 * q]), (-s * .10, -1, -.40), n, L, .068, 'plume', n=3))
    # tail
    for s in (0, -1, 1, -2, 2):
        g.merge(feather(np.array([s * .012, .085, -.098 - .004 * abs(s)]), (s * .06, -1, -.36), (0, .36, -1), .285 - .010 * abs(s), .050, 'plume_dk', n=4))
    # legs, toes round the fist, the leash
    for s in (-1, 1):
        g.merge(sweep(np.array([(s * .042, .165, .010), (s * .040, .115, .020), (s * .036, .074, .013)]), (0, 0, 1), tube_profile(1.0, 7), 'down', scale=lambda t: (.040 - .025 * t,) * 2))
        g.merge(sweep(np.array([(s * .036, .084, .013), (s * .034, .008, .006)]), (0, 0, 1), tube_profile(.0110, 6), 'talon'))
        for a in (-.45, 0, .45):
            d = np.array([math.sin(a) * .8, 0, 1.0])
            g.merge(sweep(catmull(np.array([(s * .034, .010, .004), np.array([s * .034, .012, .006]) + d * .026, np.array([s * .034, -.004, .008]) + d * .046, np.array([s * .034, -.024, .006]) + d * .048]), 5), (0, 1, .2), tube_profile(1.0, 5), 'talon', scale=lambda t: (.0110 * (1 - .75 * t),) * 2))
        g.merge(sweep(np.array([(s * .034, .010, .002), (s * .034, .006, -.028), (s * .034, -.016, -.040)]), (0, 1, 0), tube_profile(1.0, 5), 'talon', scale=lambda t: (.0105 * (1 - .75 * t),) * 2))
        g.merge(sweep(np.array([(s * .036, .050, .012), (s * .036, .030, .010)]), (0, 0, 1), tube_profile(.0150, 6), 'leather'))
    return g


def hawk_body():
    """in flight: origin at the middle of the trunk, it flies to +z; tail spread, feet drawn up"""
    g = Geo()
    P = np.array([(0, .006, -.180), (0, .006, -.130), (0, .000, -.060), (0, -.004, .020), (0, .002, .090), (0, .012, .135), (0, .018, .160)])
    rx = [.030, .058, .084, .090, .074, .052, .040]
    ry = [.022, .048, .074, .080, .066, .050, .040]
    k = np.linspace(0, 1, 7)
    g.merge(_split(sweep(P, (0, 1, 0), tube_profile(1.0, 10), 'plume', scale=lambda t: (float(np.interp(t, k, rx)), float(np.interp(t, k, ry)))), lambda c, n: c[1] < -.012))
    g.merge(_split(_head(np.array([0, .022, .192]), (0, -.05, 1), (0, 1, 0)), lambda c, n: c[1] < .008))
    # the same speckled bib as on the fist
    for x, z in ((-.030, .105), (0, .113), (.030, .105), (-.045, .070), (-.016, .075), (.016, .075), (.045, .070), (-.030, .037), (0, .043), (.030, .037), (0, .007)):
        r = float(np.interp(z, P[:, 2], ry))
        y = float(np.interp(z, P[:, 2], P[:, 1])) - math.sqrt(max(0, 1 - (x / .092) ** 2)) * r - .001
        g.merge(feather(np.array([x, y, z + .012]), (x * .8, .05, -1), (x * 6, -1, 0), .036, .021, 'plume', n=3))
    for s in (0, -1, 1, -2, 2, -3, 3):
        g.merge(feather(np.array([s * .010, .010 - .002 * abs(s), -.150]), (s * .20, .0, -1), (0, 1, 0), .250 - .012 * abs(s), .058, 'plume_dk', n=4))
    for s in (-1, 1):
        g.merge(sweep(np.array([(s * .036, -.060, -.050), (s * .034, -.072, -.110), (s * .030, -.056, -.150)]), (0, 1, 0), tube_profile(1.0, 6), 'down', scale=lambda t: (.026 - .016 * t,) * 2))
        for a in (-.3, .3):
            g.merge(sweep(np.array([(s * .030, -.056, -.146), (s * .030 + a * .05, -.066, -.182), (s * .030 + a * .05, -.080, -.190)]), (0, 1, 0), tube_profile(1.0, 4), 'talon', scale=lambda t: (.0085 * (1 - .7 * t),) * 2))
    return g


def hawk_wing():
    """+x inner wing: origin at the shoulder, to the wrist at x = .230"""
    g = Geo()
    P = np.array([(-.020, 0, .010), (.060, .008, .034), (.150, .010, .052), (.236, .004, .060)])
    g.merge(sweep(P, (0, 1, 0), [(1, 0), (.55, .55), (-.4, .62), (-1.4, .1), (-.4, -.45), (.55, -.45)], 'plume', scale=lambda t: (.034 - .008 * t, .026 - .010 * t)))
    for i in range(6):
        x = .010 + .042 * i
        g.merge(feather(np.array([x, -.004, .012 + .006 * i]), (.10 + .03 * i, 0, -1), (0, 1, 0), .205 + .004 * i, .062, 'plume_dk', bend=-.010, n=4))
    for i in range(5):
        x = .016 + .050 * i
        g.merge(feather(np.array([x, .012, .026 + .006 * i]), (.12, -.02, -1), (0, 1, 0), .120, .070, 'plume', n=3))
        g.merge(feather(np.array([x, -.012, .024 + .006 * i]), (.12, .02, -1), (0, -1, 0), .110, .066, 'down', n=3))
    return g


def hawk_tip():
    """+x outer wing: origin at the wrist: the fingers of the wing"""
    g = Geo()
    P = np.array([(-.014, 0, 0), (.050, .002, .004), (.120, .000, -.010), (.170, -.002, -.030)])
    g.merge(sweep(P, (0, 1, 0), [(1, 0), (.55, .55), (-.4, .62), (-1.4, .1), (-.4, -.45), (.55, -.45)], 'plume', scale=lambda t: (.026 - .015 * t, .016 - .009 * t)))
    for i, (a, L) in enumerate(((.02, .355), (.18, .385), (.36, .385), (.56, .360), (.78, .325), (1.02, .285), (1.28, .245))):
        o = np.array([.130 - .022 * i, -.002 - .0015 * i, -.012 + .002 * i])
        g.merge(feather(o, (math.cos(a), 0, -math.sin(a)), (0, 1, 0), L - .04, .046, 'plume_dk', bend=.018, n=4))
    for i in range(4):
        g.merge(feather(np.array([.012 + .036 * i, .008, .000]), (.55 + .12 * i, -.02, -1), (0, 1, 0), .105, .052, 'plume', n=3))
    return g


def weapons():
    return {'weapon_bow': bow(), 'weapon_arrow': arrow(), 'hawk_perched': hawk_perched(), 'hawk_body': hawk_body(), 'hawk_wing': hawk_wing(), 'hawk_tip': hawk_tip()}


# ------------------------------------------------------------------------------------------------ all parts

def cloak_rule(p, P):
    """hung from the shoulders: the top with the chest, the middle with the hips, the ends trail; the sides follow the arms a little"""
    y = p[1]
    s = 'L' if p[0] < 0 else 'R'
    if y > 1.62:
        k = float(smooth(1.62, 1.90, y))
        a = float(smooth(.20, .34, abs(p[0]))) * .22 * k
        return {'waist': k * (1 - a), 'cape' + s: a * k, 'spine': (1 - k) * .5, 'root': (1 - k) * .5}
    w = MG.coat_rule(p, P)
    k = float(smooth(1.62, 1.35, y))
    out = {b: v * k for b, v in w.items()}
    out['spine'] = out.get('spine', 0) + .5 * (1 - k)
    out['root'] = out.get('root', 0) + .5 * (1 - k)
    return out


def sleeve_rule(p, P):
    s = 'L' if p[0] < 0 else 'R'
    e = float(smooth(P['elbow' + s][1] + .20, P['elbow' + s][1] - .08, p[1])) * .95
    c = float(smooth(1.85, 1.60, p[1])) * .12 * (1 - e)
    return {'shoulder' + s: (1 - e) * (1 - c), 'elbow' + s: e * (1 - c), 'cape' + s: c}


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
        tail = float(smooth(T[2] - .012, T[2] - .050, p[2]))
        low = float(smooth(2.42, 2.10, p[1])) * .85 * tail
        f = float(smooth(.10, .17, p[2]) * smooth(2.50, 2.36, p[1])) * .50 * (1 - tail)
        return {'head': (1 - tail) * (1 - f), 'hairF': f, 'hairB': tail - low, 'ahoge': low}
    # the fringe: parted over her left eye, long locks swept to her right, one between the eyes
    fr = ((572, 332, .029, -.008, .004, .014), (538, 316, .033, -.018, .005, .016), (506, 308, .034, -.026, .007, .013), (472, 326, .030, -.034, .010, .012), (448, 366, .026, -.032, .012, .011),
          (604, 312, .031, .018, .006, .013), (634, 324, .028, .028, .010, .012), (652, 366, .026, .030, .012, .011))
    tl = ((-.020, .070, -.060), (-.070, .092, -.136), (-.140, .010, -.196), (-.200, -.180, -.226), (-.240, -.400, -.236), (-.290, -.620, -.232), (-.370, -.830, -.215))
    put('hair', AR.hair(fr, braid=False, tail=tl, spread=(.150, .070), wave=.034), locks, .95)
    put('tie', tie(), lambda p, P: {'head': 1.0}, 1.1)
    put('earring', earring(), lambda p, P: {'head': 1.0}, 1.3)
    sh, cp, tu = AR.shirt(), cape(), tunic()
    tor = spined(W.torso(.35))
    put('neck', GA.neck(), W.neck(), .8)
    put('collar', GA.collar(), GA.collar_rule, .9)
    hd = hood()
    put('hood', hd, AR.hood_rule, .95)
    put('shirt', sh, tor, .8)
    put('tunic', tu, skirt_rule, .9)
    put('harness', harness(sh), tor, 1.1)
    put('brace', brace(sh), tor, 1.15)
    put('throat', throat(merged(sh, hd, GA.collar())), lambda p, P: {'waist': 1.0}, 1.25)
    put('cape', cp, AR.cape_rule, .95)
    put('lapel', cp.lapel, lapel_rule(cp.under), .95)
    put('cloak', cloak(), cloak_rule, .85)
    put('streamers', streamers(), lambda p, P: {'capeL': .75, 'waist': .25} if p[0] < -.30 and p[1] > 1.20 and p[2] < -.10 else AR.strip_rule(p, P), 1.0)
    put('bell', _slim_top(AR.bell()), sleeve_rule, .9)
    put('bell_l', bell_left(), sleeve_rule, .9)
    put('star', star(), sleeve_rule, 1.1)
    put('forearm', AR.forearm(), W.arm(), .95, True)
    put('glove', AR.glove(), GA.hand_rule, 1.1, True)
    base = merged(sh, tu)
    put('belts', belts(base), spined(W.torso(.0)), 1.15)
    put('hanging', hanging(base), skirt_rule, 1.1)
    put('bags', bags(base), lambda p, P: {'spine': .4, 'root': .6}, 1.05)
    put('pants', pants(), W.leg(), .7, True)
    put('cargo', cargo(), W.leg(), 1.1)
    put('shin', GA.shin(), W.leg(), .7, True)
    put('boot', GA.boot(), W.shin_to_foot(), 1.0, True)
    return out


def face_style():
    """grey eyes narrowed a little under straight dark brows: calm, watching; a small closed mouth"""
    FP.IRIS = (0x5a5350, 0x918782, 0xc4bab0, 0x282423, 0x161313)
    FP.BROW, FP.BROW_TH = 0x4a3a35, .74
    FP.MOUTH, FP.LIP, FP.BLUSH = .74, 1.7, 2.2
    FP.EYE.update(w=29.4, h=15.4, x=27.6)
    FP.EXP['neutral'].update(up=.74, lo=.82, slant=.2, brow=(3.6, -.8, .9), mouth=dict(w=11.6, curve=-.4, open=0))
    # the art: soft full cheeks down to the mouth, a small chin; nose and mouth a little higher than the swordsman's
    HH.WIDTH = [(178, 1.0), (192, .95), (204, .90), (216, .885), (232, .875), (244, .865), (252, .835), (258, .795), (264, .735), (270, .675), (276, .63), (281, .62)]
    HH.RISE = [(222, 0.0), (234, 5.0), (244, 5.2), (257, 3.6), (266, 2.6), (272, 2.4), (277, 2.4), (281, 2.4)]
    HH.NOSE = .40
    FP.NOSE, HH.NOSE = 0.55, 0.4
    FP.style(skin=0xf5bca3, IRIS_R=1.38, IRIS_H=1.16, IRIS_TOP=.74, LASH=1.35, IRIS_UP=1.8)
