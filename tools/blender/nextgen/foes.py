"""ENEMY-REBUILD-001: the foes of the manor in the forest, from the same cloth, leather and faces as the player characters.

No design sheet exists; what they are comes from MANSION_SCENARIO.md and the figures they replace: people of the house in a tidy livery,
each with one part taken by the shadow. servant: the left arm. maid: the face. warden: the whole left side, a huge key ring in the right
hand. butler: tall and thin, a candelabrum in the right hand, the left arm. hound: half the face and the left shoulder.
build_foes.py poses, bakes and exports them. +x is their right side.
"""
import math

import numpy as np

import facepaint as FP
import garment as GA
import headhair as HH
import mage as MG
import mats as MA
import tavern as T
import wanderer as WA
from garment import TORSO, body_grid, crease, push, skirt_rule, spined
from geo import Frame, Geo, Wrap, catmull, cloth, grid_normals, merged, norm, pad, rivet, rounded_rect, smooth, strap_profile, sweep, tube_profile
from sfchar import weights as W
from tavern import RIGID, dye, remat

R = np.radians
SHX = WA.SHX


def shadow_dye(edge=0x7a5cae):
    """what the shadow is made of: nearly black, a violet light on its rims"""
    MA.TABLE['shadow'] = (0x241c36, 0x130e1f, edge, None, .50, 0, .25, 'leather')
    MA.TABLE['shadow_in'] = (0x0a0810, 0x07060c, 0x15111f, None, .9, 0, .1, 'cloth')


def tube(path, radii, mat, n=11, m=22, wob=.0, seed=0, flat=1.0, up=(0, 0, 1)):
    """a limb along a curve; radii: at even distances; wob: uneven like something that is not quite solid"""
    p = catmull(path, m)
    r = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(radii)), radii)
    g = sweep(p, up, np.array(tube_profile(1.0, n)), mat, scale=lambda t: (float(np.interp(t, np.linspace(0, 1, m), r)),) * 2, edge=False)
    if wob:
        V = g.V().copy()
        c = np.repeat(p, n, 0)
        d = V[:len(c)] - c
        a = np.arctan2(d[:, 2], d[:, 0])
        t = np.repeat(np.linspace(0, 1, m), n)
        k = 1 + wob * (np.sin(3 * a + 13 * t + seed) + .6 * np.sin(5 * a - 21 * t + 2 * seed))
        V[:len(c)] = c + d * k[:, None] * [1, 1, flat]
        g.v, g.n = [V], len(V)
    return g


def wisp(p0, d, L, w, mat='shadow', bend=(0, 0, 0), n=9):
    """a flame-like strand of shadow that leaves a surface"""
    p0, d = np.asarray(p0, float), norm(np.asarray(d, float))
    b = np.asarray(bend, float)
    q = catmull([p0 - d * w * .6, p0 + d * L * .35 - b * .35, p0 + d * L * .72 + b * .25, p0 + d * L + b * 1.3], n)
    s = np.cross(d, [0, 0, 1.0])
    s = s if np.linalg.norm(s) > .2 else np.array([1.0, 0, 0])
    return sweep(q, s, np.array(tube_profile(1.0, 6)) * [w * 1.9, w * .85], mat, scale=lambda t: (max(.03, (1 - t) ** .62 * (.45 + .55 * math.sin(min(1, t / .35) * 1.57))),) * 2)


def wisps(pts, L, w, seed=0, mat='shadow', curl=.45):
    rnd = np.random.default_rng(seed)
    g = Geo()
    for o, d in pts:
        g.merge(wisp(o, np.asarray(d, float) + rnd.uniform(-.25, .25, 3), L * rnd.uniform(.7, 1.3), w * rnd.uniform(.8, 1.2), mat, rnd.uniform(-curl, curl, 3) * L))
    return g


# ------------------------------------------------------------------------------------------------ the arm of shadow

def shadow_arm(o, sh, elb, wrist, r=(.085, .070, .078, .060, .062, .042), claw=.24, spread=1.0, seed=1, wob=.07):
    """left (-x): shoulder -> elbow -> wrist, a wide hand with long claws. The joints of the arm are moved to it (Person.pos)"""
    sh, elb, wrist = (np.asarray(v, float) for v in (sh, elb, wrist))
    g = tube([sh + [.035, .02, 0], sh, (sh + elb) / 2 + [-.012, 0, .006], elb, (elb + wrist) / 2 + [-.006, 0, .012], wrist], r, 'shadow', 12, 26, wob, seed)
    d = norm(wrist - elb)
    pm = wrist + d * .055
    g.merge(tube([wrist - d * .03, wrist + d * .02, pm, pm + d * .045], (r[-1] * .95, r[-1] * 1.2, r[-1] * 1.45, r[-1] * 1.0), 'shadow', 11, 9, .03, seed, .72))
    for i, (z, L, k) in enumerate(((.050, .86, 1), (.018, 1.0, 1), (-.016, .96, 1), (-.048, .80, 1), (.066, .62, 0))):
        a = pm + d * (.028 if k else -.02) + [(.008 if k else .026), 0, z * r[-1] / .042 * .9]
        e = d * claw * L
        out = np.array([-.035 if k else .02, 0, z * .55 * spread])
        g.merge(sweep(catmull([a, a + e * .34 + out * .9, a + e * .70 + out * 1.1, a + e + out * .5 + [.030, 0, 0]], 10), (0, 0, 1), np.array(tube_profile(1.0, 6)) * r[-1] * .36, 'shadow',
                      scale=lambda t: (max(.04, (1 - t ** 2.2)) * (1 + .22 * math.sin(t * 9)),) * 2))
    rnd = np.random.default_rng(seed)
    pts = []
    for t in np.linspace(.08, .42, 5):                                                     # it frays backward and upward
        p = catmull([sh, elb, wrist], 30)[int(t * 29)]
        a = rnd.uniform(0, 6.28)
        n = np.array([math.cos(a) * .7 - .3, 0, math.sin(a) * .5 - .5])
        rr = float(np.interp(t, np.linspace(0, 1, 5), r[1:]))
        pts.append((p + norm(n) * rr * .7, n * .7 + [0, 1.0, 0]))
    g.merge(wisps(pts, r[0] * 1.7, r[0] * .20, seed))
    o.pos.update(shoulderL=tuple(sh), elbowL=tuple(elb), handL=tuple(wrist))

    def rule(p, P):
        k = float(smooth(elb[1] + .09, elb[1] - .09, p[1]))
        h = float(smooth(wrist[1] + .04, wrist[1] - .04, p[1]))
        return {'shoulderL': 1 - k, 'elbowL': k * (1 - h), 'handL': k * h}
    o.put('sarm', g, rule, .9)
    return g


def creep_shoulder(o, c, r, seed=3, n=16, L=.15, down=.0):
    """the shadow climbs over the cloth: a cap of ragged strands on the left shoulder"""
    c = np.asarray(c, float)
    g = Geo()
    u, v = np.meshgrid(np.linspace(0, 2 * math.pi, 18, endpoint=False), np.linspace(.02, 1, 8))
    e = 1 + .10 * np.sin(3 * u + 5 * v) + .16 * v ** 2 * np.sin(5 * u + seed)
    th = v * 1.62 * e
    P = np.stack([c[0] + r[0] * np.sin(th) * np.cos(u), c[1] + r[1] * np.cos(th), c[2] + r[2] * np.sin(th) * np.sin(u)], -1)
    g.merge(cloth(P[:, ::-1], .012, 'shadow', wrap=True, inner=2, hem=(0, 0, 0, 1)))
    pts = []
    rnd = np.random.default_rng(seed)
    for i in range(n):
        a = 2 * math.pi * i / n + rnd.uniform(-.1, .1)
        d = np.array([math.cos(a), 0, math.sin(a)])
        t = 1.40
        p = c + np.array([r[0] * math.sin(t) * d[0], r[1] * math.cos(t), r[2] * math.sin(t) * d[2]])
        pts.append((p, d * .30 + [.45 if d[0] > 0 else 0, -.9 - down, 0]))
    for i in range(5):
        a = rnd.uniform(0, 6.28)
        pts.append((c + np.array([r[0] * .5 * math.cos(a), r[1] * .8, r[2] * .5 * math.sin(a)]), [-.4, 1.0, -.6]))
    g.merge(wisps(pts, L, .026, seed))
    o.put('creep', g, spined(W.torso(.8)), .9)
    return g


# ------------------------------------------------------------------------------------------------ the livery

def one_sided(o, name, geo, rule, boost=1.0):
    """only the right (+x) half of a pair"""
    return o.put(name, geo, rule, boost, False)


def right_arm(o, coat, cuff, hand='linen', end=1.46, wide=1.0, curl=(20, 44, 58, 60)):
    one_sided(o, 'sleeveR', T.sleeve(coat, end, wide, cuff), WA.sleeve_rule, .85)
    one_sided(o, 'shirtcuff', T.cuff_strap(end - .012, .052, 'linen'), W.arm(), .7)
    one_sided(o, 'armR', T.bare_arm(), W.arm(), .4)
    h = GA.glove(curl=curl)
    one_sided(o, 'handR', T.bare(h) if hand == 'skin' else remat(T.bare(h), {'skin': hand}), GA.hand_rule, 1.0)


def torn_sleeve(o, mat, y=1.90, wide=1.0, seed=0, x=0):
    """-x: what is left of the left sleeve: a cap that ends in rags over the shadow"""
    g = T.sleeve(mat, y, wide)
    rnd = np.random.default_rng(seed)
    f = rnd.uniform(0, 6.28, 3)

    def m(V):
        V = V.copy()
        a = np.arctan2(V[:, 0] - SHX, V[:, 2])
        k = smooth(y + .09, y, V[:, 1])
        V[:, 1] += k * (.050 * np.sin(3 * a + f[0]) + .035 * np.sin(7 * a + f[1]) + .02 * np.sin(13 * a + f[2]))
        V[:, 0] = SHX + x + (V[:, 0] - SHX) * (1 + .10 * k)
        V[:, 2] *= 1 + .10 * k
        return V
    g = g.map(m)
    g = mirror(g)
    o.put('sleeveL', g, WA.sleeve_rule, .85)


def mirror(g):
    V = g.V() * [-1, 1, 1]
    g.v = [V]
    for n in ('f', 'uv', 'puv', 'pdim'):
        a = getattr(g, n)
        if a:
            setattr(g, n, [list(q)[::-1] if q is not None else q for q in a])
    return g


def lapels(P, mat, w=.075, n=9, k=.62):
    """turned-back fronts of an open coat, laid on its two front edges"""
    N = grid_normals(P)
    g = Geo()
    m = max(4, int(len(P) * k))
    for s in (0, -1):
        e = P[:m, s]
        d = norm(P[:m, 3 if s == 0 else -4] - e)
        t = np.linspace(0, 1, m)
        b = w * (np.interp(t, [0, .16, .30, .42, 1], [.72, .95, 1.10, .92, .10]))
        G = np.stack([e + d * (b * q)[:, None] + N[:m, s] * (.014 + .010 * math.sin(math.pi * q)) for q in np.linspace(-.05, 1, 5)], 1)
        G = G if s == 0 else G[:, ::-1]
        g.merge(cloth(G, .007, mat, inner='full', hem=(1, 1, 1, 1)))
    return g


def cravat(mat='linen', y=2.075, big=1.0, bow=False, z=.150):
    """a white neckcloth, or a small bow"""
    g = Geo()
    if bow:
        for s in (-1, 1):
            q = catmull([(0, y, z + .020), (s * .030 * big, y + .006, z + .026), (s * .066 * big, y + .002, z + .012)], 8)
            g.merge(sweep(q, (0, 0, 1), np.array([(-1, 0), (0, -.34), (1, 0), (0, .34)]) * .026 * big, mat, scale=lambda t: (.35 + .75 * t, 1)))
        g.merge(pad(rounded_rect(.024, .030, .008, 2), .014, .005, mat, Frame((0, y, z + .022), (0, .1, 1)), True, 2))
        return g
    az = np.linspace(-30, 30, 9)
    rows = [(y, .052, .030), (y - .03, .058, .034), (y - .07, .052, .036), (y - .12, .060, .034), (y - .17, .070, .026), (y - .20, .066, .018)]
    P = np.array([[(big * hw * math.sin(R(a * 3)) * .99, yy - .010 * abs(math.sin(R(a * 3))), z + d + .012 * math.cos(R(a * 6)) - .30 * (y - yy) * 0 + .16 * (y - yy)) for a in az] for yy, hw, d in rows])
    g.merge(cloth(P, .008, mat, inner='full', hem=(1, 1, 1, 1)))
    g.merge(pad(rounded_rect(.052, .036, .012, 3), .020, .008, mat, Frame((0, y, z + .036), (0, .15, 1)), True, 2))
    return g


def tails(mat, lining, ys, wide=(112, 178), th=.018, off=.030, ph=0.0, rag=0.0, top=1.63):
    """two swallow tails behind; ys: the height of the outer and the inner corner"""
    g = Geo()
    for s in (0, 1):
        a0, a1 = wide if s == 0 else (360 - wide[1], 360 - wide[0])
        lo = [(a0, ys[0]), ((a0 + a1) / 2, (ys[0] + ys[1]) / 2 - .03), (a1, ys[1])] if s == 0 else [(a0, ys[1]), ((a0 + a1) / 2, (ys[0] + ys[1]) / 2 - .03), (a1, ys[0])]
        if rag:
            q = np.linspace(a0, a1, 13)
            b = np.interp(q, *np.array(lo).T) + rag * np.where(np.arange(13) % 2, 1, -.5) * (.6 + .4 * np.sin(5.0 * np.arange(13) + s))
            lo = list(zip(q, b))
        g.merge(MG._panel(a0, a1, (a0 - 6 if s == 0 else a0, a1 if s == 0 else a1 + 6), top, lo, off, mat, 21, 15, lining, fold=.012, freq=4.0, ph=ph + s, table=WA.CONE, th=th))
    return g


def coat_body(o, mat, lining, fat=None, hem=1.50, open_=20, buttons=4):
    v = T.vest(mat, lining, hem, open_)
    P = v.P
    if fat:
        P = fat(P.reshape(-1, 3)).reshape(P.shape)
        v = v.map(fat)
    v.merge(lapels(P, 'lapel'))
    o.put('coat', v, spined(W.torso(.45)), .9)
    if buttons:
        N = grid_normals(P)
        g = Geo()
        for c, s in ((5, 1), (-6, -1)):
            for i in np.linspace(3, len(P) - 2, buttons).round().astype(int):
                g.merge(rivet(Frame(P[i, c] + N[i, c] * .004, N[i, c]), .012, .006, 'brass', 9))
        o.put('buttons', g, spined(W.torso(.45)), 1.0)
    return P


class Foe(T.Person):
    """pos: joints that differ from the common skeleton; taint: how the shadow lies on the painted face (x, row in the face's pixels, skin image) -> image"""

    def __init__(self):
        super().__init__()
        self.pos, self.taint, self.height, self.pieces = {}, None, 1.9, {}
        self.skins = {}                                                                     # skinned meshes of their own (the game tints them apart)
        self.creature = None                                                                # (joints, parents) of a body that is not a person's


def base(k, ky=None):
    b = T._base(k, ky)
    o = Foe()
    o.p.update(b.p)
    return o


def half_taken(edge=-14, strength=1.0, tone=(.085, .068, .125)):
    """the left half of the face (-x) under the shadow, its border ragged"""
    def f(x, row, im):
        e = edge + 5 * np.sin(row * .11) + 3.2 * np.sin(row * .31 + 1) + 1.6 * np.sin(row * .83)
        k = FP.sstep(e + 5, e - 11, x) * strength
        t = 4 * np.sin(x * .23) + 2.5 * np.sin(x * .61 + 2)                          # it stays inside the painted face: tongues at the brow and before the ear
        k = k * FP.sstep(156 + t, 178 + t, row) * FP.sstep(-79 + .6 * t, -60 + .6 * t + 4 * np.sin(row * .2), x)
        vein = np.zeros_like(x)
        for a, p, w in ((.16, .3, 7), (.13, 2.1, 9), (.19, 4.0, 6)):
            c = e + 9 + 8 * np.sin(row * a * .6 + p) + 2.5 * np.sin(row * a * 2.3)
            vein = np.maximum(vein, np.exp(-((x - c) / .9) ** 2) * (.5 + .5 * np.sin(row * .09 + p)))
        k2 = np.clip(k + .55 * vein * strength, 0, 1)[..., None]
        return im * (1 - k2) + np.array(tone) * k2
    return f


def dead_eyes(glow=(0xb9a6d8, 0xd9ccec, 0xffffff, 0x8f7fb0, 0x5a4d74), brow=0x2a2430, **k):
    a = dict(th=1.1, w=26.5, h=10.5, tilt=1.0, up=.66, lo=.70, slant=.9, mouth=11.0, curve=-1.2, lip=.30, blush=0.0, br=(-.4, .8, .6))
    a.update(k)
    T._faces(glow, brow, **a)


# ------------------------------------------------------------------------------------------------ five of the house

def servant():
    skin(0xb9a99c)
    T.hair_colour(0x2b2530)
    shadow_dye()
    dye('livery', 0x46425a, .86, edge=1.6)
    dye('lapel', 0x2c2a3c, .7, edge=1.7)
    dye('in', 0x211e2c)
    dye('waist', 0x6b5d49, .8, edge=1.3)
    dye('linen', 0xc3b9a6, .92, edge=1.12)
    dye('cloth', 0x34313f)
    o = base(.94)
    MA.TABLE['sock'] = (0xa39a8c, 0x857d72, 0xb8b0a2, None, .9, 0, .3, 'cloth')
    dead_eyes()
    o.taint = half_taken(-30, .85)
    o.put('hair', T.swept_hair(4, tip=(-24, 6), line=39, wave=.8), RIGID('head'), .9)
    slim = T.stout(.95, .94)
    sh = o.put('shirt', T.shirt('waist', 1.44).map(slim), spined(W.torso(.35)), .8)
    o.put('collar', T.stand_collar('linen', 2.185), GA.collar_rule, .8)
    o.put('cravat', cravat(), RIGID('waist'), 1.0)
    coat_body(o, 'livery', 'in', hem=1.52, open_=24)
    o.put('tails', tails('livery', 'in', (1.10, .86)), T._behind, .9)
    right_arm(o, 'livery', 'lapel', wide=1.0)
    torn_sleeve(o, 'livery', 1.86, 1.08, 5)
    shadow_arm(o, (-.285, 2.01, .0), (-.335, 1.36, -.02), (-.345, .80, .04))
    creep_shoulder(o, (-.225, 2.035, -.005), (.115, .085, .125), 3, 14, .15)
    o.legs('cloth')
    shoes(o)
    o.height = 1.87
    return o


def maid():
    skin(0xc4b3a8)
    T.hair_colour(0x231e2a)
    shadow_dye()
    dye('dress', 0x343a4c, .88, edge=1.6)
    dye('in', 0x1b1d28)
    dye('linen', 0xd6d0c2, .93, edge=1.10)
    dye('cloth', 0x23242e)
    o = base(.915)
    dead_eyes()

    def void(x, row, im):                                                                  # nothing where the face was; the skin only at its edge
        d = np.hypot(x / 47.0, (row - 230) / 58.0) + .035 * np.sin(np.arctan2(row - 226, x) * 7) + .02 * np.sin(np.arctan2(row - 226, x) * 17)
        k = FP.sstep(1.0, .90, d)[..., None]
        ring = (np.exp(-((d - .96) / .05) ** 2) * .5)[..., None]
        out = im * (1 - ring) + np.array([.23, .16, .30]) * ring
        return out * (1 - k) + np.array([.020, .016, .034]) * k
    o.taint = void
    o.hollow = (.026, .018)
    o.put('hair', T.swept_hair(6, tip=(-10, -4), line=36, bun=True), RIGID('head'), .9)
    slim = T.stout(.90, .92)
    sh = o.put('shirt', T.shirt('dress', 1.60).map(slim), spined(W.torso(.35)), .8)
    o.put('collar', T.stand_collar('linen', 2.170), GA.collar_rule, .8)
    sk = o.put('skirt', T.skirt('dress', 'in', 1.66, .13, fold=.034), T._lap, .9)
    ap = T.apron('linen', merged(sh), 1.94, low=1.52, pocket=False)
    for a0, a1 in ((318, 402),):                                                           # its long front lies on the skirt
        lo = MG._panel(a0, a1, (a0 + 6, a1 - 6), 1.615, [(a0, .74), (a0 + 12, .60), (360, .54), (a1 - 12, .60), (a1, .74)], .062, 'linen', 27, 17, None, fold=.016, freq=4.5, ph=.4, table=WA.CONE, th=.010)
        ap.merge(lo)
        N = grid_normals(lo.P)
        rim = np.vstack([lo.P[2:, 0], lo.P[-1, 1:-1], lo.P[2:, -1][::-1]])
        out = np.vstack([-(lo.P[2:, 1] - lo.P[2:, 0]), lo.P[-1, 1:-1] - lo.P[-2, 1:-1], -(lo.P[2:, -2] - lo.P[2:, -1])[::-1]])
        rn = np.vstack([N[2:, 0], N[-1, 1:-1], N[2:, -1][::-1]])
        k = 4 * len(rim)
        rim, out, rn = catmull(rim, k), norm(np.stack([np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(out)), out[:, i]) for i in range(3)], 1)), norm(np.stack([np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(rn)), rn[:, i]) for i in range(3)], 1))
        ap.merge(cloth(np.array([[rim[i] + out[i] * .055 * q + rn[i] * (.004 + .013 * q * math.sin(i * 1.1)) for q in (0, .5, 1)] for i in range(k)]), .005, 'linen', inner='full', flip=True, hem=(1, 1, 1, 1)))
    o.put('apron', ap, T._front, 1.0)
    # frilled shoulder straps
    fr = Geo()
    for s in (-1, 1):
        c = catmull([(s * .100, 1.93, .185), (s * .150, 2.04, .150), (s * .172, 2.105, .020), (s * .150, 2.03, -.115), (s * .085, 1.86, -.160), (s * .045, 1.66, -.150)], 41)
        t = np.linspace(0, 1, 41)
        w = np.array([s * 1.0, .30, 0])
        P = np.array([[c[i] + w * (.050 * math.sin(math.pi * min(1, .12 + t[i]) * .95) * q) + np.array([0, .014, 0]) * q * math.sin(i * 1.05) for q in (0, .5, 1)] for i in range(41)])
        fr.merge(cloth(P, .006, 'linen', inner='full', flip=s < 0, hem=(1, 1, 1, 1)))
    o.put('frill', fr, spined(W.torso(.4)), .9)
    # the bow behind
    bw = Geo()
    for s in (-1, 1):
        q = catmull([(0, 1.615, -.150), (s * .085, 1.665, -.185), (s * .155, 1.625, -.180), (s * .080, 1.575, -.185), (0, 1.600, -.160)], 15)
        bw.merge(sweep(q, (0, 0, 1), strap_profile(.055, .006), 'linen', edge=True))
        q = catmull([(s * .01, 1.600, -.165), (s * .050, 1.42, -.215), (s * .070, 1.16, -.255)], 11)
        bw.merge(sweep(q, (0, 0, -1), strap_profile(.060, .006), 'linen', edge=True))
    o.put('bow', bw, T._behind, .9)
    o.put('sleeve', T.sleeve('dress', 1.47, .98, 'linen'), WA.sleeve_rule, .85, True)
    o.put('arm', T.bare_arm(), W.arm(), .4, True)
    o.put('hand', T.bare_hand(curl=(8, 18, 26, 28)), GA.hand_rule, 1.0, True)
    # the frilled band on the hair
    c = HH.CC
    cp = Geo()
    a = np.linspace(-82, 82, 45)
    for e, h, r in ((62, .052, 1.10), (54, .030, 1.09)):
        P = np.array([[(c[0] + HH.RX * (r + .03 * q) * math.sin(R(x)), c[1] + HH.RY * r * math.cos(R(x)) * math.sin(R(e)) + h * q * (.9 + .25 * math.sin(i * 1.3)) + .0,
                        c[2] + HH.RZ * r * math.cos(R(x)) * math.cos(R(e)) + .016 * q + .008 * q * math.cos(i * 1.3)) for i, x in enumerate(a)] for q in (1, .5, 0)])
        cp.merge(cloth(P, .006, 'linen', inner='full', hem=(1, 1, 1, 1)))
    o.put('cap', cp, RIGID('head'), .9)
    o.legs('cloth', True)
    for n in ('shin', 'boot'):                                                              # small steps under the long skirt
        o.p[n]['geo'] = o.p[n]['geo'].map(lambda V: np.c_[.118 + (V[:, 0] - .169) * .84, V[:, 1], V[:, 2] * .88 - .01])
    shoes(o)
    o.height = 1.85
    return o


def keyring():
    """the great ring in the fist, its keys as long as a forearm; origin: the middle of the fist"""
    g = Geo()
    A = np.linspace(0, 2 * math.pi, 29)
    c = np.array([0, -.135, 0])
    ring = c + np.stack([np.zeros(29), .150 * np.cos(A), .150 * np.sin(A)], 1)
    g.merge(sweep(ring, norm(ring - c), np.array(tube_profile(.020, 8)), 'key', cap=False))
    for a, L, k in ((-62, .36, 1.0), (-30, .46, 1.15), (0, .54, 1.3), (28, .44, 1.1), (58, .34, .95)):
        t = math.pi + R(a) * .72
        o = c + np.array([.022 * math.sin(a), .150 * math.cos(t), .150 * math.sin(t)])
        d = norm(np.array([.10 * math.sin(a * 1.7), -1, .28 * math.sin(R(a))]))
        s = norm(np.cross(d, [1.0, 0, 0]))
        x = np.cross(s, d)
        at = lambda u, v, w=0.0: o + d * u + s * v + x * w
        B = np.linspace(0, 2 * math.pi, 15)
        bow = np.array([at(.040 * k + .046 * k * math.cos(q), .050 * k * math.sin(q)) for q in B])
        g.merge(sweep(bow, norm(bow - at(.040 * k, 0)), np.array(tube_profile(.0105 * k, 6)), 'key', cap=False))
        g.merge(sweep([at(.080 * k, 0), at(.10 * k, 0), at(L * .97, 0), at(L, 0)], x, np.array(tube_profile(.0125 * k, 7)), 'key'))
        g.merge(sweep([at(.092 * k, 0), at(.112 * k, 0)], x, np.array(tube_profile(.021 * k, 8)), 'key'))
        for u, w in ((.80, .060), (.90, .082), (.965, .058)):
            g.merge(sweep([at(L * u, 0), at(L * u, w * k)], d, np.array([(-.007, -.017), (.007, -.017), (.007, .017), (-.007, .017)]) * k, 'key'))
    return g.map(lambda V: V * 1.22)


def warden():
    skin(0xa89786)
    T.hair_colour(0x231f28)
    shadow_dye(0x7f5fb6)
    dye('livery', 0x413b4c, .90, edge=1.6)
    dye('lapel', 0x2a2735, .8, edge=1.6)
    dye('in', 0x1d1a25)
    dye('waist', 0x5b4c3d, .85, edge=1.3)
    dye('linen', 0xa99e88, .93, edge=1.15)
    dye('cloth', 0x2f2b36)
    MA.TABLE['key'] = (0xb0965a, 0x7a6238, 0xdcc68c, None, .38, 1, .2, 'metal')
    o = base(.96, .94)
    dead_eyes(th=1.6, h=9.6, up=.60, slant=1.4, mouth=12.5, curve=-1.8, br=(-1.6, 1.0, .4))
    o.taint = half_taken(-8, 1.0)
    face = o.p['face']['geo']
    o.put('hair', T.short_hair(9, .9, puff=1.5), RIGID('head'), .9)
    o.put('beard', T.beard(merged(face, o.p['skull']['geo']), .55, .004, False), RIGID('head'), 1.0)
    big = T.stout(1.30, 1.28, .030)
    sh = o.put('shirt', T.shirt('waist', 1.42, .03).map(big), spined(W.torso(.35)), .8)
    o.put('collar', T.stand_collar('linen', 2.200), GA.collar_rule, .8)
    o.put('cravat', cravat(y=2.05, big=1.1, z=.165), RIGID('waist'), 1.0)
    P = coat_body(o, 'livery', 'in', big, 1.50, 24, 3)
    o.put('belt', T.belt(sh, 1.56, .085, 'leather_dk', .030, 0), spined(W.torso(0)), 1.1)
    rag = [(a, y) for a, y in zip(np.linspace(38, 322, 27), .80 + .10 * np.sin(np.arange(27) * 2.4) + .07 * np.sin(np.arange(27) * 5.1))]
    sk = MG._panel(38, 322, (36, 324), 1.66, rag, .040, 'livery', 65, 17, 'in', fold=.030, freq=4.0, ph=.4, table=[(y, x * 1.26, a * 1.18, b * 1.18) for y, x, a, b in WA.CONE], th=.022)
    o.put('skirt', sk, skirt_rule, .9)
    wide = lambda V: np.c_[(V[:, 0] - SHX) * 1.34 + SHX + .055, V[:, 1], V[:, 2] * 1.32]
    right_arm(o, 'livery', 'lapel', 'skin', wide=1.1)
    for n in ('sleeveR', 'shirtcuff', 'armR', 'handR'):
        o.p[n]['geo'] = o.p[n]['geo'].map(wide)
    for j, y in (('shoulderR', None), ('elbowR', None), ('handR', None)):
        o.pos[j] = 'shift'
    o.dx = .055
    torn_sleeve(o, 'livery', 1.88, 1.35, 2, .05)
    shadow_arm(o, (-.350, 2.00, .0), (-.440, 1.24, -.03), (-.450, .60, .05), (.160, .150, .160, .125, .130, .084), .34, seed=4, wob=.09)
    creep_shoulder(o, (-.270, 2.050, -.02), (.215, .150, .205), 5, 20, .26, .3)
    # the mantle of shadow down the left of the back
    q = np.linspace(168, 268, 17)
    lo = [(a, .92 + .14 * math.sin(i * 2.2) + .05 * math.sin(i * 5)) for i, a in enumerate(q)]
    CAPE = [(2.13, .20, .16, -.17), (2.06, .32, .20, -.24), (1.95, .40, .23, -.27), (1.75, .42, .25, -.30), (1.45, .43, .27, -.34), (1.0, .46, .28, -.40), (.7, .48, .30, -.44)]
    o.put('mantle', MG._panel(168, 268, (165, 268), 2.08, lo, .050, 'shadow', 33, 17, 'shadow_in', fold=.034, freq=4.6, ph=1.0, table=CAPE, th=.024), T._behind, .9)
    o.legs('cloth')
    for n in ('pants', 'shin', 'boot'):
        o.p[n]['geo'] = o.p[n]['geo'].map(lambda V: np.c_[.012 + V[:, 0] * 1.18, V[:, 1], V[:, 2] * 1.20])
    hand = np.array([SHX - .035 + .055, 1.325, .012])
    o.pieces['keyring'] = dict(geo=keyring().map(lambda V: np.c_[V[:, 0] * .42 + V[:, 2] * .907, V[:, 1], V[:, 2] * .42 - V[:, 0] * .907] + hand), at=tuple(hand))
    shoes(o, 0x2c2628)
    o.height = 2.05
    return o


def candelabrum():
    """three arms; origin: the fist round its stem. FLAMES: where the wicks are"""
    g = Geo()
    A = np.arange(0, 360, 24.0)
    lathe = lambda rows, c=(0, 0, 0), m='key': cloth(np.array([np.stack([c[0] + r * np.sin(R(A)), np.full(len(A), c[1] + y), c[2] + r * np.cos(R(A))], -1) for y, r in rows]), .004, m, wrap=True, inner=None, hem=(0, 0, 0, 0))
    g.merge(lathe([(.330, .002), (.326, .016), (.315, .020), (.300, .014), (.285, .013), (.20, .012), (.185, .022), (.170, .024), (.155, .013), (.06, .014), (.045, .021), (.030, .015),
                   (-.045, .014), (-.060, .024), (-.075, .024), (-.090, .013), (-.150, .015), (-.165, .030), (-.180, .036), (-.192, .070), (-.205, .088), (-.222, .092), (-.228, .092), (-.230, .002)]))
    for s in (-1, 1):
        q = catmull([(s * .010, .190, 0), (s * .055, .150, 0), (s * .115, .165, 0), (s * .140, .220, 0), (s * .140, .262, 0)], 17)
        g.merge(sweep(q, (0, 0, 1), np.array(tube_profile(.0095, 7)), 'key'))
    FL = []
    for x, y in ((-.140, .262), (0, .325), (.140, .262)):
        g.merge(lathe([(.040, .020), (.036, .030), (.018, .032), (.006, .018), (-.004, .010), (-.008, .002)], (x, y, 0)))
        L = .115 if x else .150
        w = lathe([(L, .002), (L, .012), (L - .008, .0155), (.05, .0165), (.030, .018), (.022, .017)], (x, y, 0), 'wax')
        for a, d in ((40, .05), (190, .075), (300, .035)):
            w.merge(sweep(catmull([(x + .0155 * math.sin(R(a)), y + L - .006, .0155 * math.cos(R(a))), (x + .019 * math.sin(R(a)), y + L - d * .6, .019 * math.cos(R(a))), (x + .018 * math.sin(R(a)), y + L - d, .018 * math.cos(R(a)))], 6),
                          (math.sin(R(a)), 0, math.cos(R(a))), np.array(tube_profile(.0046, 5)), 'wax'))
        g.merge(w)
        FL.append((x, y + L + .004, 0))
    return g, FL


def butler():
    skin(0xbcaea2)
    T.hair_colour(0x4a4650)
    shadow_dye(0x4a3a70)
    dye('livery', 0x24222d, .70, edge=2.1)
    dye('lapel', 0x15141b, .42, edge=2.4)
    dye('in', 0x3a2430)
    dye('waist', 0x33303c, .6, edge=1.8)
    dye('linen', 0xdedacd, .92, edge=1.08)
    dye('wax', 0xd9cfb8, .55, edge=1.1)
    dye('cloth', 0x1f1d26, .85, edge=1.6)
    MA.TABLE['key'] = (0x9a7f48, 0x66502c, 0xd2b778, None, .36, 1, .2, 'metal')
    o = base(.90, .93)
    MA.TABLE['sock'] = MA.TABLE['cloth']
    dead_eyes(th=.8, h=9.8, up=.60, tilt=2.5, slant=.6, mouth=10.5, curve=-.4, br=(.6, .0, .8))
    o.taint = half_taken(-15, 1.0)
    o.put('hair', T.swept_hair(8, tip=(-20, 6), line=41, wave=.45), RIGID('head'), .9)
    slim = T.stout(.86, .86)
    sh = o.put('shirt', T.shirt('linen', 1.44).map(slim), spined(W.torso(.35)), .8)
    vs = T.vest('waist', 'in', 1.47, 5).map(slim).map(lambda V: np.c_[V[:, 0] * 1.0, V[:, 1], V[:, 2] * .995])
    o.put('waistcoat', vs, spined(W.torso(.35)), .8)
    o.put('collar', T.stand_collar('linen', 2.195), GA.collar_rule, .8)
    o.put('bow', cravat('lapel', 2.090, 1.0, True, .142), RIGID('waist'), 1.0)
    coat_body(o, 'livery', 'in', T.stout(.93, .95), 1.52, 32, 3)
    o.put('tails', tails('livery', 'in', (.88, .40), (108, 178), .020), T._behind, .9)
    thin = lambda V: np.c_[(V[:, 0] - SHX) * .90 + SHX, V[:, 1], V[:, 2] * .90]
    right_arm(o, 'livery', 'lapel', 'linen', wide=.92, curl=(34, 58, 66, 66))
    for n in ('sleeveR', 'shirtcuff', 'armR'):
        o.p[n]['geo'] = o.p[n]['geo'].map(thin)
    torn_sleeve(o, 'livery', 1.90, .95, 7)
    shadow_arm(o, (-.275, 2.02, .0), (-.320, 1.30, -.03), (-.330, .66, .05), (.070, .056, .062, .048, .050, .036), .32, seed=6, wob=.06)
    creep_shoulder(o, (-.215, 2.040, -.005), (.100, .078, .112), 7, 14, .17)
    o.legs('cloth')
    straight_legs(o)
    hand = np.array([SHX - .040, 1.330, .020])
    c, fl = candelabrum()
    o.pieces['candle'] = dict(geo=c.map(lambda V: V + hand), at=tuple(hand), flames=[tuple(hand + f) for f in np.array(fl)])
    shoes(o, 0x1d1b22)
    o.height = 1.95
    return o


def skin(c):
    T.skin(c)


def straight_legs(o, hem=.115):
    """slim trousers that fall straight to the shoe, in place of the gathered ones"""
    def fit(V, ax, want):
        V = V.copy()
        y = V[:, 1]
        q = np.linspace(y.min(), y.max(), 26)
        rad = np.array([np.quantile(np.r_[np.hypot(V[m, 0] - ax(a), V[m, 2]), .02], .85) for a, m in ((a, np.abs(y - a) < .05) for a in q)])
        f = np.minimum(1, np.interp(y, q, want(q) / rad))
        f = f + (1 - f) * smooth(1.10, 1.30, y)
        V[:, 0] = ax(y) + (V[:, 0] - ax(y)) * f
        V[:, 2] = V[:, 2] * f
        return V
    ax = lambda y: np.interp(y, [.1, .8, 1.25], [.158, .140, .115])
    g = o.p['pants']['geo']
    y0 = g.V()[:, 1].min()
    g = g.map(lambda V: np.c_[V[:, 0], np.where(V[:, 1] < .95, hem + (V[:, 1] - y0) * (.95 - hem) / (.95 - y0), V[:, 1]), V[:, 2]])
    o.p['pants']['geo'] = g.map(lambda V: fit(V, ax, lambda y: np.interp(y, [.1, .4, .78, 1.0, 1.25], [.098, .092, .098, .118, .140])))
    o.p['shin']['geo'] = o.p['shin']['geo'].map(lambda V: fit(V, ax, lambda y: 0 * y + .060))

    def low(V):                                                                    # the shaft goes up inside the trousers, a narrower last
        V = V.copy()
        k = smooth(.10, .20, V[:, 1])
        for i, c in ((0, .158), (2, .0)):
            V[:, i] = c + (V[:, i] - c) * (1 - .45 * k) * (.88 if i == 0 else 1)
        return V
    o.p['boot']['geo'] = o.p['boot']['geo'].map(low)
    o.p['shin']['geo'].m = ['cloth'] * len(o.p['shin']['geo'].m)


def shoes(o, col=0x26222a):
    dye('shoe', col, .42, 'leather', edge=2.0)
    MA.TABLE['shoe'] = MA.TABLE['shoe'][:4] + (.42, 0, .2, 'leather')
    g = o.p['boot']['geo']
    g.m = ['shoe'] * len(g.m)


# ------------------------------------------------------------------------------------------------ the hound

HOUND = dict(root=(0, .98, -.10), waist=(0, 1.00, .10), head=(0, 1.24, .62), jaw=(0, 1.21, .80),
             shoulderL=(-.150, .98, .40), elbowL=(-.155, .62, .34), handL=(-.155, .17, .40), shoulderR=(.150, .98, .40), elbowR=(.155, .62, .34), handR=(.155, .17, .40),
             hipL=(-.140, .98, -.52), kneeL=(-.160, .66, -.40), ankleL=(-.155, .36, -.68), hipR=(.140, .98, -.52), kneeR=(.160, .66, -.40), ankleR=(.155, .36, -.68),
             tail=(0, 1.09, -.72), tail2=(0, .86, -1.02))
HOUND_PARENT = dict(root=None, waist='root', head='waist', jaw='head', shoulderL='waist', elbowL='shoulderL', handL='elbowL', shoulderR='waist', elbowR='shoulderR', handR='elbowR',
                    hipL='root', kneeL='hipL', ankleL='kneeL', hipR='root', kneeR='hipR', ankleR='kneeR', tail='root', tail2='tail')


def _loft(rows, mat, n=28, wrap_cap=True, f=None):
    """rings round a spine that runs along z: (z, y middle, half width, up, down)"""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    P = []
    for z, y, w, up, dn in rows:
        s, c = np.sin(a), np.cos(a)
        P.append(np.stack([w * np.sign(s) * np.abs(s) ** .92, y + np.where(c > 0, up * c, dn * c), np.full(n, z)], -1))
    P = np.array(P)
    if f:
        P = f(P, a)
    return P


def _dense(rows, m):
    r = np.array(rows, float)
    t = np.linspace(0, 1, len(r))
    return catmull_rows(r, m)


def catmull_rows(r, m):
    E = np.vstack([2 * r[0] - r[1], r, 2 * r[-1] - r[-2]])
    out = []
    for q in np.linspace(0, len(r) - 1, m):
        i = min(int(q), len(r) - 2)
        t = q - i
        a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def fur(P, N, d, w, n=5):
    q = catmull([P - N * .010, P + d * .45 + N * .014, P + d + N * .004], n)
    return sweep(q, N, np.array([(-1, 0), (0, -.25), (1, 0), (.45, .26), (-.45, .26)]) * w, 'pelt', scale=lambda t: (max(.04, (1 - t) ** .6 * (.5 + .5 * math.sin(min(1, t / .4) * 1.57))),) * 2)


def hound():
    shadow_dye(0x7f5fb6)
    MA.TABLE['pelt'] = (0x4d423d, 0x332b2a, 0x7a6a5e, None, .82, 0, .5, 'leather')
    MA.TABLE['nose'] = (0x1a1518, 0x120e11, 0x3a3034, None, .35, 0, .3, 'leather')
    MA.TABLE['tooth'] = (0xcfc4a8, 0xa89a7c, 0xe4dcc6, None, .5, 0, .1, 'leather')
    MA.TABLE['gum'] = (0x4a2a30, 0x33191f, 0x6a3c44, None, .5, 0, .1, 'leather')
    MA.TABLE['eye'] = (0xff5a38, 0xff5a38, 0xff5a38, None, .3, 0, 0, 'skin')
    o = Foe()
    o.beast = True
    #        z     y     w     up    down
    rows = [(-.80, 1.04, .010, .012, .012), (-.785, 1.04, .075, .070, .080), (-.70, 1.02, .135, .115, .160), (-.56, 1.00, .168, .150, .190), (-.38, 1.01, .150, .140, .140),
            (-.18, 1.03, .142, .128, .150), (.04, 1.02, .168, .140, .230), (.24, 1.00, .188, .178, .285), (.40, 1.01, .182, .215, .290), (.54, 1.05, .150, .200, .240), (.62, 1.10, .120, .170, .200), (.68, 1.13, .060, .110, .120), (.70, 1.14, .006, .010, .010)]
    r = _dense(rows, 34)

    def ribs(P, a):
        z = P[..., 2]
        side = np.abs(np.sin(a))[None] ** 3
        k = smooth(-.24, -.10, z) * smooth(.34, .18, z) * side
        P = P.copy()
        P[..., 0] *= 1 + .055 * k * np.sin(z * 62 + 2.2 * np.cos(a))
        sp = np.exp(-((a[None] + math.pi) % (2 * math.pi) - math.pi) ** 2 / .03)
        P[..., 1] += .012 * sp * (.5 + .5 * np.sin(z * 58)) * smooth(-.75, -.6, z)
        sh = np.exp(-((z - .38) / .10) ** 2 - ((P[..., 1] - 1.05) / .13) ** 2) * np.sign(P[..., 0]) * .022
        hp = np.exp(-((z + .55) / .11) ** 2 - ((P[..., 1] - 1.00) / .14) ** 2) * np.sign(P[..., 0]) * .024
        P[..., 0] += sh + hp
        return P
    P = _loft(r, 'pelt', 30, f=ribs)
    body = cloth(P[::-1], .01, 'pelt', wrap=True, inner=None, hem=(0, 0, 0, 0))

    def spine(p, Q):
        z = p[2]
        a = float(smooth(-.22, .10, z))
        h = float(smooth(.50, .66, z))
        return {'root': 1 - a, 'waist': a * (1 - h), 'head': a * h}
    # neck: from the withers forward and up to the skull
    nk = tube([(0, 1.06, .44), (0, 1.13, .56), (0, 1.20, .66), (0, 1.245, .75)], (.185, .155, .128, .108), 'pelt', 20, 14, up=(0, 1, 0))
    nk = nk.map(lambda V: np.c_[V[:, 0] * .84, V[:, 1], V[:, 2]])
    o.put('body', merged(body, nk), spine, .8)
    # skull, muzzle and jaw
    hd = _dense([(.640, 1.255, .012, .012, .012), (.650, 1.255, .078, .072, .080), (.70, 1.262, .108, .098, .100), (.765, 1.265, .112, .098, .092), (.825, 1.255, .098, .078, .070), (.875, 1.240, .072, .054, .048),
                 (.94, 1.226, .056, .042, .036), (1.02, 1.214, .049, .036, .032), (1.075, 1.206, .043, .034, .028), (1.100, 1.204, .028, .024, .018), (1.106, 1.204, .004, .004, .004)], 34)

    def brows(P, a):
        P = P.copy()
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        P[..., 1] += .022 * np.exp(-((z - .845) / .028) ** 2 - ((np.abs(x) - .060) / .026) ** 2) * (y > 1.26)
        P[..., 0] -= np.sign(x) * .026 * np.exp(-((z - .872) / .020) ** 2 - ((y - 1.262) / .020) ** 2)
        P[..., 1] += .006 * np.exp(-((z - .96) / .03) ** 2) * (y > 1.24) * np.sin(z * 260)
        return P
    H = _loft(hd, 'pelt', 26, f=brows)
    head = cloth(H[::-1], .01, 'pelt', wrap=True, inner=None, hem=(0, 0, 0, 0))
    head.merge(pad(rounded_rect(.052, .034, .013, 3), .022, .010, 'nose', Frame((0, 1.222, 1.090), (0, .25, 1)), True, 2))
    for s in (-1, 1):                                                                       # ears: folded, one torn
        e = catmull([(s * .072, 1.330, .690), (s * .118, 1.352, .668), (s * .152, 1.300, .672), (s * .160, 1.212, .700)], 11)
        head.merge(sweep(e, (s * .5, .55, .75), np.array([(-1, 0), (-.5, -.12), (.5, -.12), (1, 0), (.5, .16), (-.5, .16)]) * .058, 'pelt', scale=lambda t: (max(.06, (.55 + .45 * math.sin(math.pi * min(1, .15 + 1.2 * t))) * (1 - max(0, t - .45) / .55) ** .6), max(.12, 1 - t * .6))))
        for z, L in ((1.064, .042), (1.030, .024), (.998, .026), (.966, .022)):              # upper teeth
            q = np.array([(s * np.interp(z, [.96, 1.07], [.047, .028]), 1.190, z), (s * np.interp(z, [.96, 1.07], [.049, .031]), 1.190 - L * .6, z + .003), (s * np.interp(z, [.96, 1.07], [.047, .030]), 1.190 - L, z - .002)])
            head.merge(sweep(q, (0, 0, 1), np.array(tube_profile(.0072, 5)), 'tooth', scale=lambda t: (max(.05, 1 - t),) * 2))
    head.merge(cloth(np.array([[(x, 1.186, z) for x in np.linspace(-w, w, 5)] for z, w in ((1.07, .030), (1.0, .040), (.92, .046), (.84, .058))]), .006, 'gum', inner='full', flip=True))
    o.put('head', head, RIGID('head'), 1.4)
    jw = _dense([(.800, 1.178, .010, .010, .010), (.812, 1.176, .058, .016, .032), (.88, 1.160, .050, .012, .028), (.97, 1.146, .040, .010, .023), (1.040, 1.140, .033, .010, .020), (1.068, 1.140, .020, .010, .012), (1.072, 1.140, .004, .004, .004)], 16)
    jaw = cloth(_loft(jw, 'pelt', 18)[::-1], .01, 'pelt', wrap=True, inner=None, hem=(0, 0, 0, 0))
    for s in (-1, 1):
        for z, L in ((1.048, .040), (1.012, .020), (.98, .022)):
            x = np.interp(z, [.98, 1.05], [.032, .022])
            jaw.merge(sweep(np.array([(s * x, 1.146, z), (s * x, 1.146 + L * .6, z + .002), (s * x * .96, 1.146 + L, z)]), (0, 0, 1), np.array(tube_profile(.0065, 5)), 'tooth', scale=lambda t: (max(.05, 1 - t),) * 2))
    o.put('jaw', jaw, RIGID('jaw'), 1.2)
    ey = Geo()
    A = np.arange(0, 360, 40.0)
    for s in (-1, 1):
        c = np.array([s * .066, 1.268, .868])
        d = norm(np.array([s * .62, .12, 1.0]))
        ey.merge(pad([(.0125 * math.cos(t), .0085 * math.sin(t)) for t in np.linspace(0, 6.283, 10, endpoint=False)], .007, .0045, 'eye', Frame(c, d), True, 2))
    o.put('eyes', ey, RIGID('head'), 1.0)
    # legs
    for s, side in ((1, 'R'), (-1, 'L')):
        J = HOUND
        f = tube([(s * .060, 1.13, .36), (s * .118, 1.05, .40), (s * .146, .86, .41), J['elbow' + side], (s * .152, .40, .39), J['hand' + side], (s * .156, .06, .435)], (.012, .098, .100, .068, .046, .039, .038, .040, .030), 'pelt', 14, 30)
        b = tube([(s * .050, 1.13, -.56), (s * .110, 1.03, -.55), (s * .145, .86, -.50), J['knee' + side], (s * .158, .50, -.55), J['ankle' + side], (s * .152, .16, -.655), (s * .152, .055, -.61)], (.012, .110, .132, .110, .070, .046, .038, .034, .036, .028), 'pelt', 14, 34)
        for g, x, y, z, k in ((f, s * .155, .17, .40, 'f'), (b, s * .152, .16, -.655, 'b')):
            for i, dx in enumerate((-.038, -.013, .013, .038)):
                t = .012 * (1 - abs(dx) / .04)
                q = catmull([(x + dx * .45, y - .035, z - .012), (x + dx * .85, y - .080, z + .028 + t), (x + dx * 1.12, .034, z + .098 + t), (x + dx * 1.12, .022, z + .125 + t)], 9)
                g.merge(sweep(q, (0, 1, 0), np.array(tube_profile(1.0, 8)) * .022, 'pelt', scale=lambda t: (1.05 - .25 * t,) * 2))
                c = np.array([x + dx * 1.12, .030, z + .122 + t])
                g.merge(sweep([c, c + [0, .003, .024], c + [0, -.020, .046]], (0, 1, 0), np.array(tube_profile(1.0, 5)) * .0085, 'nose', scale=lambda t: (max(.08, 1 - t),) * 2))
            g.merge(pad([(.046 * math.cos(t), .050 * math.sin(t)) for t in np.linspace(0, 6.283, 14, endpoint=False)], .035, .012, 'nose', Frame((x, .002, z + .045), (0, 1, 0), (0, 0, 1)), True, 1))
        J1 = ('shoulder', 'elbow', 'hand') if True else None

        def lr(js, top, mid, low):
            def rule(p, Q):
                a, b_ = float(smooth(mid + .09, mid - .09, p[1])), float(smooth(low + .05, low - .05, p[1]))
                k = float(smooth(top - .10, top + .10, p[1])) * .75
                w = {js[0]: (1 - a) * (1 - k), js[1]: a * (1 - b_), js[2]: a * b_}
                w['waist' if js[0].startswith('sh') else 'root'] = (1 - a) * k
                return w
            return rule
        o.put('leg_f' + side, f, lr([j + side for j in ('shoulder', 'elbow', 'hand')], .98, .62, .17), .8)
        o.put('leg_b' + side, b, lr([j + side for j in ('hip', 'knee', 'ankle')], .98, .66, .36), .8)
    # tail: fur to the bend, shadow from there
    t1 = tube([(0, 1.07, -.72), (0, 1.02, -.86), (0, .86, -1.02)], (.050, .040, .032), 'pelt', 10, 10)
    t2 = tube([(0, .875, -1.01), (0, .74, -1.12), (0, .64, -1.28), (0, .63, -1.42)], (.036, .034, .022, .004), 'shadow', 10, 14, .10, 2)
    t2.merge(wisps([((0, .80, -1.08), (.3, .3, -1)), ((0, .72, -1.15), (-.4, .4, -1)), ((0, .66, -1.24), (.3, .5, -1))], .12, .016, 4))
    o.put('tail', t1, RIGID('tail'), .8)
    o.put('tail2', t2, RIGID('tail2'), .8)
    # hackles along the neck and back
    rnd = np.random.default_rng(11)
    fu = Geo()
    for z in np.linspace(-.62, .70, 32):
        y = float(np.interp(z, [-.70, -.56, -.38, -.18, .04, .24, .40, .54, .62, .70], [1.13, 1.15, 1.15, 1.155, 1.16, 1.175, 1.222, 1.262, 1.300, 1.335]))
        L = float(np.interp(z, [-.6, -.2, .2, .45, .7], [.10, .10, .15, .20, .14]))
        for x in (-.045, 0, .045):
            n = norm(np.array([x * 9, 1, 0]))
            fu.merge(fur(np.array([x + rnd.uniform(-.012, .012), y - abs(x) * .22, z + rnd.uniform(-.015, .015)]), n, np.array([x * .5, .035, -1]) * L * rnd.uniform(.8, 1.25), .034))
    for z, y, w in [(q, float(np.interp(q, [.36, .56, .70], [.76, .90, 1.05])), .0) for q in np.linspace(.36, .70, 12)]:   # the ruff under the throat
        for x in (-.07, -.025, .025, .07):
            fu.merge(fur(np.array([x, y + abs(x) * .4, z]), norm(np.array([x * 6, -.6, .7])), np.array([x * .5, -.085, -.02]) * rnd.uniform(1.0, 1.7), .030))
    o.put('fur', fu, spine, .7)
    # what the shadow holds: the left half of the face, and the left shoulder
    k = H.copy()
    c0 = np.stack([np.zeros(H.shape[:2]), np.repeat(hd[:, 1:2], H.shape[1], 1), H[..., 2]], -1)
    k = c0 + (H - c0) * 1.0 + norm(H - c0) * .009
    j = np.linspace(0, 2 * math.pi, 26, endpoint=False)
    sel = np.where(np.sin(j) < -.12)[0]
    M = k[3:26][:, sel]
    M[..., 0] += .012 * np.sin(M[..., 2] * 70)[...] * (np.abs(M[..., 0]) < .03)
    mask = cloth(M[::-1], .010, 'shadow', inner='full', hem=(1, 1, 1, 1))
    mask.merge(wisps([((-.10, 1.30, .74), (-.6, .8, -1)), ((-.105, 1.25, .72), (-.9, .2, -1)), ((-.09, 1.33, .78), (-.3, 1, -.9)), ((-.06, 1.34, .72), (-.1, 1, -1)), ((-.095, 1.20, .75), (-.8, -.4, -.9)), ((-.05, 1.29, .90), (-.4, .8, -.6))], .13, .020, 6))
    c = np.array([-.092, 1.262, .866])
    mask.merge(pad([(.017 * math.cos(t), .012 * math.sin(t)) for t in np.linspace(0, 6.283, 10, endpoint=False)], .012, .006, 'eye', Frame(c, (-.75, .15, 1)), True, 2))
    o.put('mask', mask, RIGID('head'), 1.0)
    pts = []
    for i in range(26):
        z, u = rnd.uniform(.16, .56), rnd.uniform(0, 1)
        y = 1.17 - .34 * u
        x = -float(np.interp(y, [.82, .95, 1.10, 1.18], [.150, .200, .175, .080]))
        pts.append(((x, y, z), (-.55, .55 - .6 * u, -1)))
    sh = wisps(pts, .17, .034, 9)
    Q = r[24:32]
    G = _loft(Q, 'shadow', 30, f=ribs)
    a = np.linspace(0, 2 * math.pi, 30, endpoint=False)
    sel = np.where((np.sin(a) < -.10))[0]
    G = G[:, sel] + np.array([-.012, .0, 0])
    G[..., 0] -= .006
    sh.merge(cloth(G[::-1], .012, 'shadow', inner='full', hem=(1, 1, 1, 1)))
    o.put('shoulder', sh, spine, .9)
    o.height = None
    o.scale = .72
    return o


# ------------------------------------------------------------------------------------------------ the lord of the manor and his shadow


def cane():
    """a gold-headed black cane; origin: the fist just under its head, the tip 1.43 below. Its stone is the game's own (it glows with the wind-up)"""
    g = Geo()
    A = np.arange(0, 360, 24.0)
    lathe = lambda rows, m: cloth(np.array([np.stack([r * np.sin(R(A)), np.full(len(A), y), r * np.cos(R(A))], -1) for y, r in rows]), .004, m, wrap=True, inner=None, hem=(0, 0, 0, 0))
    g.merge(lathe([(.152, .012), (.146, .026), (.130, .036), (.112, .038), (.094, .030), (.082, .018), (.074, .020), (.066, .026), (.056, .026), (.048, .019), (-.050, .018), (-.058, .025), (-.070, .025), (-.080, .018)], 'gold'))
    g.merge(lathe([(-.076, .0215), (-.50, .0205), (-.90, .0185), (-1.30, .0165)], 'cane'))
    g.merge(lathe([(-1.270, .0175), (-1.280, .0235), (-1.305, .0240), (-1.320, .0190), (-1.405, .0150), (-1.426, .0100), (-1.430, .001)], 'gold'))
    for y0 in (-.42, -.80):                                                                # two thin gold rings, so that the raised cane reads in the dark
        g.merge(lathe([(y0 + .022, .021), (y0 + .016, .026), (y0 - .016, .026), (y0 - .022, .021)], 'gold'))
    for i in range(6):                                                                     # four claws of gold hold the stone, two bands of leaves below
        a = math.pi * 2 * i / 6
        d = np.array([math.sin(a), 0, math.cos(a)])
        g.merge(sweep(catmull([d * .034 + [0, .118, 0], d * .047 + [0, .150, 0], d * .044 + [0, .186, 0], d * .026 + [0, .212, 0]], 8), (0, 1, .1), np.array(tube_profile(.0085, 6)), 'gold', scale=lambda t: (1.1 - .75 * t,) * 2))
    return g


def ring(rows, mat, n=48, f=None, th=.012, **k):
    """a closed skin of revolution, top first. rows: (y, half width, half depth, z); f(P, a): what happens to the round"""
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    P = np.array([np.stack([w * np.sin(a), np.full(n, y), z + d * np.cos(a)], -1) for y, w, d, z in rows])
    return cloth(f(P, a) if f else P, th, mat, wrap=True, **k)


def dense(rows, m):
    r = np.array(rows, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]
    c = catmull(r[:, :3], m), catmull(np.c_[r[:, 3], r[:, 3], r[:, 3]] + np.c_[t, 0 * t, 0 * t], m)
    return np.c_[c[0], c[1][:, 1]]


HEAD_C = np.array([0, 2.700, .055])                                                        # the huge pale head of the lord
HEAD_R = np.array([.330, .395, .315])


def egg(mat, c, r, n=52, m=40, f=None):
    v = np.linspace(.012, math.pi - .012, m)
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    P = np.array([np.stack([np.sin(t) ** .86 * np.sin(a) * (1 - .17 * smooth(.2, 1.0, -math.cos(t))), np.full(n, math.cos(t)), np.sin(t) ** .86 * np.cos(a)], -1) for t in v])
    P = c + P * r
    if f:
        P = f(P)
    return cloth(P, .01, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))


def lord():
    """what the house has made of its master: a bell of old brocade without feet, a white collar where the neck should be, and on it a huge pale
    face with nothing but two round lights in it. The dark has eaten the left of the face, and pours out from under the coat"""
    skin(0xb9ab9f)
    shadow_dye(0x7a5ab4)
    MA.TABLE['livery'] = (0x40375a, 0x2a233e, 0x6f6294, 0x8f7fb8, .60, 0, .45, 'leather')
    dye('lapel', 0x3a2c4e, .46, edge=1.8)
    dye('in', 0x1c1526, .9)
    MA.TABLE['linen'] = (0xdcd5c6, 0xa89f90, 0xf0eadc, None, .80, 0, .10, 'skin')
    MA.TABLE['mask'] = (0xcdbfae, 0xa8988c, 0xe2d6c8, None, .62, 0, .05, 'skin')
    MA.TABLE['socket'] = (0x1a1420, 0x0e0a12, 0x2e2438, None, .9, 0, 0, 'skin')
    MA.TABLE['gleam'] = (0xfff6dc, 0xfff6dc, 0xffffff, None, .4, 0, 0, 'skin')
    MA.TABLE['gold'] = (0xb8943f, 0x7a5e28, 0xecd08a, None, .32, 1, .2, 'metal')
    MA.TABLE['lank'] = (0x211b2b, 0x120e18, 0x453a58, None, .50, 0, .3, 'leather')
    dye('sash', 0xa98a45, .50, edge=1.4)
    MA.TABLE['cane'] = (0x8a6c30, 0x5c471f, 0xc8a45a, None, .36, 1, .2, 'metal')
    o = Foe()
    dx = .175
    # ---- the bell: shoulders, belly, and the coat that widens to the floor
    top = dense([(1.985, .150, .140, -.005), (1.965, .260, .200, -.005), (1.905, .375, .262, -.005), (1.800, .428, .300, 0), (1.660, .432, .318, .008), (1.520, .408, .312, .010), (1.430, .392, .304, .010)], 24)
    seam = lambda P, a: P * (1 + (.012 * np.cos(8 * a) - .008 * np.abs(np.sin(4 * a)) ** 8)[None, :, None] * [1, 0, 1])
    o.put('coat', ring(top, 'livery', 56, seam, .014, hem=(0, 0, 0, 0), inner=None, flip=False), spined(W.torso(.25)), .9)
    a = np.linspace(R(9), R(351), 73)
    y = np.linspace(0, 1, 22)
    rows = []
    for t in y:
        yy = 1.475 + (.040 - 1.475) * t
        w = np.interp(t, [0, .12, .4, .75, 1], [.400, .445, .600, .775, .930])
        d = np.interp(t, [0, .12, .4, .75, 1], [.312, .350, .480, .640, .790])
        fold = 1 + .055 * smooth(.06, .8, t) * np.cos(9 * a + .8 * np.sin(2 * a)) + .018 * smooth(.3, 1, t) * np.cos(21 * a)
        gap = 1 - smooth(.0, 1.0, t) * .16 * np.exp(-((np.abs(a - math.pi) - math.pi + R(9)) / .22) ** 2)
        rag = (.045 * np.sin(11 * a) + .030 * np.sin(23 * a + 1)) * smooth(.75, 1, t)
        rows.append(np.stack([w * fold * gap * np.sin(a), np.maximum(yy + np.abs(rag) * 1.1, .02), -.05 * t + d * fold * gap * np.cos(a)], -1))
    P = np.array(rows)
    o.put('skirt', cloth(P, .020, 'livery', 'in', inner=4, hem=(1, 1, 0, 1)), skirt_rule, .9)
    N = grid_normals(P)
    g = Geo()
    rim = np.vstack([P[1:, 0] + N[1:, 0] * .014, P[-1, 1:-1] + N[-1, 1:-1] * .014, P[1:, -1][::-1] + N[1:, -1][::-1] * .014])
    g.merge(sweep(catmull(rim, 170), (0, 1, .2), np.array(tube_profile(.0110, 6)), 'gold'))
    o.put('hemcord', g, skirt_rule, .9)
    # under it there is nobody: the dark itself, running out over the floor
    rnd = np.random.default_rng(11)
    void = ring([(1.46, .33, .25, 0), (1.0, .46, .36, -.01), (.5, .62, .50, -.02), (.05, .78, .64, -.04)], 'shadow_in', 30, inner=None, hem=(0, 0, 0, 0))
    pts = [(np.array([.80 * math.sin(u), .035, -.05 + .66 * math.cos(u)]), [math.sin(u), .02, math.cos(u)]) for u in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
    void.merge(wisps(pts, .34, .060, 7, curl=.25))
    pts = [(np.array([rnd.uniform(-.05, .05) * (1 + 2 * (1.4 - y_)), y_, .27 + .30 * (1.45 - y_)]), [rnd.uniform(-.6, .6), rnd.uniform(-.2, .7), 1.0]) for y_ in np.linspace(.25, 1.30, 9)]
    void.merge(wisps(pts, .20, .034, 5, curl=.5))
    o.put('void', void, skirt_rule, .8)
    # ---- front: a strip of silk, big gold buttons; the sash
    fr = lambda yy: float(np.interp(-yy, -top[:, 0], top[:, 3] + top[:, 2]))
    Y = np.linspace(1.955, 1.45, 15)
    G = np.array([[(x * float(np.interp(yy, [1.45, 1.8, 1.96], [.090, .125, .080])), yy, fr(yy) + .016 - .55 * (x * .11) ** 2 * 1.6) for x in np.linspace(-1, 1, 7)] for yy in Y])
    g = cloth(G, .012, 'linen', inner=None)
    for yy in (1.88, 1.76, 1.64):
        g.merge(rivet(Frame((0, yy, fr(yy) + .020), (0, .1, 1)), .030, .014, 'gold', 12))
    for s in (0, -1):
        g.merge(sweep(catmull(G[:, s] + [0, 0, .004], 24), (0, 0, 1), np.array(tube_profile(.0085, 6)), 'gold'))
    o.put('front', g, spined(W.torso(.2)), .9)
    g = ring([(1.535, .420, .328, .010), (1.500, .436, .344, .010), (1.450, .440, .348, .010), (1.405, .428, .336, .010)], 'sash', 48, inner=None, hem=(0, 0, 0, 0))
    for yy, w, d in ((1.538, .424, .332), (1.402, .432, .340)):
        c = np.array([[w * math.sin(q), yy, .010 + d * math.cos(q)] for q in np.linspace(0, 2 * math.pi, 60)])
        g.merge(sweep(c, (0, 1, 0), np.array(tube_profile(.0105, 6)), 'gold', cap=False))
    g.merge(rivet(Frame((0, 1.470, .360), (0, 0, 1)), .062, .024, 'gold', 16))
    o.put('sash', g, spined(W.torso(0)), 1.1)
    # ---- a white collar, far too long: the neck cannot be seen
    pleat = lambda P, a: P * (1 + .030 * np.cos(17 * a)[None, :, None] * [1, 0, 1])
    o.put('collar', ring(dense([(2.360, .285, .262, .030), (2.300, .245, .226, .022), (2.180, .205, .188, .010), (2.060, .205, .186, .002), (1.950, .245, .206, 0)], 16), 'linen', 68, pleat, .014, inner='full', hem=(0, 0, 1, 0)),
          lambda p, P: (lambda k: {'waist': 1 - k, 'head': k})(float(smooth(2.02, 2.34, p[1])) * .85), .9)
    # ---- the face: a mask of skin. No mouth. Two round lights, not quite level
    eyes = ((.118, 2.735, .058), (-.112, 2.715, .066))

    def mask(P):
        P = P.copy()
        x, y_, z = P[..., 0], P[..., 1], P[..., 2]
        f = smooth(.0, .16, z - HEAD_C[2])
        k = .030 * np.exp(-(x / .034) ** 2 - ((y_ - 2.640) / .095) ** 2)                      # hardly a nose
        for ex, ey, er in eyes:
            q = np.hypot(x - ex, y_ - ey)
            k = k - .058 * np.exp(-(q / (er * 1.70)) ** 2)
        k = k - .022 * np.exp(-((np.abs(x) - .175) / .06) ** 2 - ((y_ - 2.560) / .085) ** 2)   # sunk cheeks
        P[..., 2] += k * f
        return P
    o.put('mask', egg('mask', HEAD_C, HEAD_R, 88, 64, mask), RIGID('head'), 2.0)
    v = np.linspace(.03, math.pi - .10, 60)
    e = -(.42 + .11 * np.sin(v * 9) + .07 * np.sin(v * 21 + 1) + .035 * np.sin(v * 43) - .55 * smooth(.75, .1, v) + .25 * smooth(2.0, 2.9, v))
    rows = []
    for t, u0 in zip(v, e):                                                                # from the back of the head round the left to a ragged edge on the face
        u = np.linspace(-math.pi * 1.06 + .16 * math.sin(t * 11) + .09 * math.sin(t * 27), u0, 34)
        rows.append(np.stack([np.sin(t) ** .86 * np.sin(u) * (1 - .17 * smooth(.2, 1.0, -math.cos(t))), np.full(34, math.cos(t)), np.sin(t) ** .86 * np.cos(u)], -1))
    D = mask(HEAD_C + np.array(rows) * HEAD_R)
    n_ = norm((D - HEAD_C) / HEAD_R ** 2)
    o.put('dark', cloth(D + n_ * .010, .008, 'shadow', inner=None, hem=(1, 1, 0, 0)), RIGID('head'), 1.2)
    def on_face(x, y_):                                                                     # the skin of the mask under a point seen from the front
        c = (y_ - HEAD_C[1]) / HEAD_R[1]
        q = np.sqrt(1 - c ** 2) ** .86
        su = (x - HEAD_C[0]) / HEAD_R[0] / q / (1 - .17 * smooth(.2, 1.0, -c))
        return mask(np.stack([x, y_, HEAD_C[2] + HEAD_R[2] * q * np.sqrt(np.maximum(0, 1 - su ** 2))], -1))
    g, h = Geo(), Geo()
    t = np.linspace(0, 2 * math.pi, 40, endpoint=False)
    for ex, ey, er in eyes:                                                                # black round the lights, laid on the skin
        wob = 1 + .06 * np.sin(3 * t + ex * 40) + .035 * np.sin(8 * t)
        G = np.array([on_face(ex + r * er * wob * np.cos(t), ey + r * er * wob * np.sin(t)) for r in (1.46, 1.38, .80, .10)])
        c = on_face(np.array(ex), np.array(ey))
        dx_, dy_ = on_face(np.array(ex + .03), np.array(ey)) - on_face(np.array(ex - .03), np.array(ey)), on_face(np.array(ex), np.array(ey + .03)) - on_face(np.array(ex), np.array(ey - .03))
        nrm = norm(np.cross(dx_, dy_))
        G = G + nrm * (np.array([-.004, .005, .008, .008]) + (.010 if ex < 0 else 0))[:, None, None]
        h.merge(cloth(G[::-1], .006, 'socket', wrap=True, inner=None, hem=(0, 0, 0, 0)))
        g.merge(pad([(er * .84 * math.cos(q), er * .84 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 26, endpoint=False)], .022, .012, 'gleam', Frame(c + nrm * (.014 if ex < 0 else .004), nrm), True, 3))
    o.put('sockets', h, RIGID('head'), 1.2)
    o.put('eyes', g, RIGID('head'), 1.4)
    pts = []
    for i in range(26):                                                                    # it clings to the head and draws upward
        yy = 2.42 + .60 * (i % 13) / 12
        u = math.pi + R(20) + (i // 13) * .8 + rnd.uniform(0, .7)
        q = math.sqrt(max(.02, 1 - ((yy - HEAD_C[1]) / HEAD_R[1]) ** 2))
        pts.append((HEAD_C * [1, 0, 1] + [HEAD_R[0] * q * math.sin(u), yy, HEAD_R[2] * q * math.cos(u)], [math.sin(u) * .7, .9, math.cos(u) * .9]))
    o.put('creep', wisps(pts, .20, .032, 9, curl=.25), RIGID('head'), .9)
    a_ = np.linspace(0, 2 * math.pi, 144, endpoint=False)                                  # the hair: cut flat like a lid, combed down in strands
    cap = []
    st = .55 * np.cos(31 * a_ + 1.3 * np.sin(3 * a_)) + .45 * np.cos(47 * a_ + 2 * np.sin(2 * a_))
    for t, r, y_ in ((0, .02, .462), (.15, .40, .460), (.3, .70, .450), (.42, .86, .425), (.52, .94, .370), (.70, .985, .290), (.86, 1.0, .215), (1, .985, .150)):
        q = r * (1 + .022 * st * min(1, t * 2))
        low = smooth(.8, 1, t) * (.034 * st + .020 * np.sin(5 * a_ + 1) + .045 * smooth(.35, .9, np.cos(a_)) - .17 * smooth(.3, -.7, np.cos(a_)))
        cap.append(np.stack([HEAD_C[0] + .332 * q * np.sin(a_), HEAD_C[1] + y_ + low, HEAD_C[2] - .012 + .322 * q * np.cos(a_)], -1))
    o.put('hair', cloth(np.array(cap), .016, 'lank', wrap=True, inner=None, hem=(0, 0, 0, 1)), RIGID('head'), .9)
    # ---- the arms of a man, thin, in long sleeves, hung on the outside of the bell
    names = [n + s for n in ('shoulder', 'elbow', 'hand') for s in 'LR']
    ky, y0 = 1.36, 1.96
    sgn = lambda x: 1 if x > 0 else -1
    out = lambda V: np.c_[V[:, 0] + np.where(V[:, 0] < 0, -dx, dx), np.where(V[:, 1] < y0, y0 + (V[:, 1] - y0) * ky, V[:, 1]), V[:, 2]]
    back = lambda q: (q[0] - sgn(q[0]) * dx, y0 + (q[1] - y0) / ky if q[1] < y0 else q[1], q[2])

    def moved(rule):
        return lambda p, P: rule(back(p), {k: back(v) if k in names else v for k, v in P.items()})
    o.put('sleeve', T.sleeve('livery', 1.45, 1.16, 'lapel').map(out), moved(WA.sleeve_rule), .85, True)
    o.put('cuffgold', T.cuff_strap(1.520, .098, 'gold').map(out), moved(W.arm()), .6, True)
    o.put('shirtcuff', T.cuff_strap(1.430, .065, 'linen').map(out), moved(W.arm()), .7, True)
    o.put('arm', T.bare_arm().map(out), moved(W.arm()), .4, True)
    o.put('handR', T.bare(GA.glove(curl=(40, 62, 68, 68))).map(out), moved(GA.hand_rule), 1.0, False)
    o.put('handL', mirror(T.bare(GA.glove(curl=(6, 12, 16, 20)))).map(out), moved(lambda p, P: {'handL': 1.0} if p[1] < 1.40 else {'handL': .5, 'elbowL': .5}), 1.0, False)
    creep_shoulder(o, (-.390, 1.950, -.02), (.170, .110, .200), 9, 15, .18)
    o.p['creep_s'] = o.p.pop('creep')
    o.put('creep', wisps(pts, .20, .032, 9, curl=.25), RIGID('head'), .9)
    hand = np.array([SHX - .040 + dx, y0 + (1.330 - y0) * ky, .020])
    o.pieces['cane'] = dict(geo=cane().map(lambda V: np.c_[V[:, 0] * 1.35, V[:, 1] * np.where(V[:, 1] < 0, hand[1] / 1.33, 1.0), V[:, 2] * 1.35] + hand), at=tuple(hand))
    for n in names:
        o.pos[n] = lambda q: tuple(float(x) for x in out(np.array([q]))[0])
    o.pos['head'] = (0, 2.24, .02)
    o.height = 3.1
    return o


def blade_arm(arm, sh, elb, wr, tip):
    """an arm that was never an arm: two poles, a knot between them, a blade to stand on"""
    sh, elb, wr, tip = (np.asarray(v, float) for v in (sh, elb, wr, tip))
    g = tube([sh, sh + (elb - sh) * .5 + [0, .05, 0], elb], (.115, .100, .080), 'shadow', 12, 14, .05, 2)
    g.merge(egg('shadow', elb, np.array([.108, .118, .108]), 16, 12))
    g.merge(egg('shadow', wr, np.array([.098, .125, .098]), 16, 12))
    g.merge(tube([elb, (elb + wr) / 2 + [-.030, 0, -.02], wr], (.074, .070, .092), 'shadow', 12, 14, .05, 5))
    d = norm(tip - wr)
    side = norm(np.cross(d, [0, 0, 1.0]))
    fw = np.cross(side, d)
    q = catmull([wr - d * .10, wr + d * .06, wr + (tip - wr) * .5 - fw * .05, tip], 16)
    g.merge(sweep(q, tuple(fw), np.array([(-.22, 0), (0, -1.0), (.22, 0), (0, .55)]) * .165, 'shadow', scale=lambda t: (max(.05, 1 - t ** 1.6),) * 2))
    pts = [(elb + [-.05, .06, -.05], [-.8, .9, -.5]), (elb + [-.02, .09, .02], [-.2, 1, -.3]), (elb + [-.08, .0, .02], [-1, .4, 0]), (wr + [-.05, .05, -.04], [-.7, .9, -.6]), (sh + [-.05, .08, -.05], [-.5, 1, -.5])]
    g.merge(wisps(pts, .22, .034, 4))
    arm.pos.update(shoulderL=tuple(sh), elbowL=tuple(elb), handL=tuple(wr))

    def rule(p, P):
        a, b = elb - sh, wr - elb
        k = float(smooth(-.09, .09, np.dot(np.asarray(p) - elb, norm(norm(a) + norm(b)))))
        h = float(smooth(-.05, .05, np.dot(np.asarray(p) - wr, norm(b))))
        return {'shoulderL': 1 - k, 'elbowL': k * (1 - h), 'handL': k * h}
    return g, rule


def shade():
    """what has come loose from him: a smooth head without a face, a body that is a funnel, standing on the blades of its arms"""
    shadow_dye(0x8a63cc)
    MA.TABLE['shadow'] = (0x171122, 0x0f0b18, 0x3a2b58, None, .80, 0, .10, 'cloth')
    MA.TABLE['shadow_in'] = (0x0b0812, 0x07060c, 0x1a1428, None, .9, 0, .1, 'cloth')
    o = Foe()
    rnd = np.random.default_rng(5)

    def dent(P):                                                                           # where a face was: only a hollow
        P = P.copy()
        P[..., 2] -= .060 * np.exp(-(P[..., 0] / .15) ** 2 - ((P[..., 1] - 2.66) / .20) ** 2) * (P[..., 2] > .2)
        return P
    o.put('head', egg('shadow', np.array([0, 2.700, .220]), np.array([.350, .400, .340]), 56, 42, dent), RIGID('head'), 1.0)
    o.put('neck', tube([(0, 2.02, .06), (0, 2.20, .13), (0, 2.42, .20)], (.21, .135, .17), 'shadow', 18, 10), lambda p, P: (lambda k: {'waist': 1 - k, 'head': k})(float(smooth(2.08, 2.34, p[1]))), .8)
    rib = lambda P, a: P * (1 + (.028 * np.cos(10 * a))[None, :, None] * [1, 0, 1])
    o.put('trunk', ring(dense([(2.090, .170, .150, .070), (2.060, .330, .230, .060), (1.960, .440, .290, .045), (1.780, .430, .300, .020), (1.560, .340, .255, 0), (1.360, .285, .225, 0)], 22), 'shadow', 44, rib, inner=None, hem=(0, 0, 0, 0)), spined(W.torso(.25)), .9)
    # the funnel: opens round the waist, ragged, and runs down to one point over the floor
    n = 64
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    rows = []
    for y, r in ((1.50, .740), (1.44, .690), (1.36, .600), (1.26, .515), (1.10, .430), (.90, .345), (.70, .262), (.50, .185), (.32, .115), (.18, .060), (.08, .020)):
        up = smooth(1.30, 1.50, y)
        rows.append(np.stack([r * (1 + .05 * np.cos(9 * a)) * np.sin(a), y + up * (.075 * np.sin(8 * a + .6) + .055 * np.sin(13 * a)), r * .84 * (1 + .05 * np.cos(9 * a)) * np.cos(a)], -1))
    o.put('funnel', cloth(np.array(rows), .016, 'shadow', 'shadow_in', wrap=True, inner=6, hem=(0, 0, 1, 0)), skirt_rule, .9)
    pts = [(np.array([.70 * math.sin(u), 1.46, .59 * math.cos(u)]), [math.sin(u) * .8, 1.0, math.cos(u) * .8]) for u in np.linspace(0, 2 * math.pi, 18, endpoint=False) + .1]
    pts += [(np.array([.03 * math.sin(u), .22, .03 * math.cos(u)]), [math.sin(u) * .5, -.45, math.cos(u) * .5]) for u in (0, 1.6, 3.1, 4.7)]
    for i in range(16):
        u = math.pi + rnd.uniform(-1.3, 1.3)
        y = rnd.uniform(1.75, 2.10)
        pts.append((np.array([.40 * math.sin(u), y, .03 + .27 * math.cos(u)]), [math.sin(u) * .5, 1.0, math.cos(u) * .9]))
    o.put('smoke', wisps(pts[:22], .26, .040, 6, curl=.20), skirt_rule, .9)
    o.put('back', wisps(pts[22:], .32, .036, 8, curl=.2), spined(W.torso(.3)), .9)
    pts = []
    for i in range(12):
        u = math.pi + rnd.uniform(-1.5, 1.5)
        y = rnd.uniform(-.15, .33)
        q = math.sqrt(1 - (y / .40) ** 2)
        pts.append((np.array([.35 * q * math.sin(u), 2.70 + y, .22 + .34 * q * math.cos(u)]), [math.sin(u) * .5, 1.0, math.cos(u)]))
    o.put('crown', wisps(pts, .28, .036, 3, curl=.2), RIGID('head'), .9)
    arm = Foe()
    J = ((-.400, 1.980, .060), (-.800, 1.700, .120), (-.880, .780, .300), (-.900, .030, .430))
    g, rule = blade_arm(arm, *J)
    o.put('sarmL', g, rule, .9)
    o.put('sarmR', mirror(merged(g)), lambda p, Q: {b[:-1] + 'R': x for b, x in rule((-p[0], p[1], p[2]), Q).items()}, .9)
    for n, p in zip(('shoulder', 'elbow', 'hand'), J):
        o.pos[n + 'L'] = p
        o.pos[n + 'R'] = (-p[0], p[1], p[2])
    o.pos['head'] = (0, 2.24, .14)
    o.height = 3.1
    return o


PEOPLE = dict(servant=servant, maid=maid, warden=warden, butler=butler, hound=hound, lord=lord, shade=shade)
