"""ENEMY-REBUILD-001: the drowned crew of the ghost ship. Modelled in the units and in the resting pose of the figures they replace
(16-foes-sea-clock.js dressPhantom / dressDrowned / dressAbyss): every bone is one of their joints, so the old motion drives them unchanged.

phantom: folded over in the air, one arm far too long with a second elbow, no left arm, no legs, mist for a tail. echo: the same, violet, out of time.
drowned: bloated, dragged along on its fists. anchor: the anchor grown into that fist. abyss: a cage of six legs, one of them a sailor's arm.
+x is their right side. Built, baked and exported by build_foes.py.
"""
import math

import numpy as np

import foes as F
import headhair as HH
import mats as MA
import tavern as T
from geo import Frame, Geo, catmull, cloth, grid_normals, merged, norm, pad, rivet, smooth, strap_profile, sweep, tube_profile
from tavern import RIGID, dye
from village import chain, drips, water

R = np.radians
Foe, ring, dense, tube, egg = F.Foe, F.ring, F.dense, F.tube, F.egg


# ------------------------------------------------------------------------------------------------ the joints of the old figures

def _rot(x=0., y=0., z=0.):
    """three.js Euler XYZ"""
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])


class Pivots:
    """name -> (parent, position in the parent, rotation): their matrices at rest"""

    def __init__(self, table):
        self.par, self.M = {}, {}
        for n, (p, at, rot) in table.items():
            m = np.eye(4)
            m[:3, :3], m[:3, 3] = _rot(*rot), at
            self.par[n], self.M[n] = p, (self.M[p] @ m if p else m)

    def at(self, n):
        """a map from the frame of a joint to the body"""
        m = self.M[n]
        return lambda V: np.asarray(V, float) @ m[:3, :3].T + m[:3, 3]

    def pt(self, n, p=(0, 0, 0)):
        return self.at(n)(np.asarray(p, float))

    def dress(self, o):
        o.creature = {n: tuple(m[:3, 3]) for n, m in self.M.items()}, dict(self.par)
        o.pivots = {n: [float(v) for v in m.T.ravel()] for n, m in self.M.items()}          # column by column, as three.js keeps them


def along(pts, bones, blend=.07):
    """weights along a limb: bones[i] moves pts[i]..pts[i+1]; they share what lies near the joint between them"""
    P = np.asarray(pts, float)
    L = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.r_[0, np.cumsum(L)]

    def rule(p, _):
        p = np.asarray(p, float)
        best = (9e9, 0)
        for i in range(len(L)):
            t = float(np.clip((p - P[i]) @ (P[i + 1] - P[i]) / L[i] ** 2, 0, 1))
            d = float(np.linalg.norm(p - P[i] - t * (P[i + 1] - P[i])))
            if d < best[0] - 1e-6:
                best = (d, s[i] + t * L[i])
        q, w = best[1], {}
        for i, b in enumerate(bones):
            a = 1.0 if i == 0 else float(smooth(s[i] - blend, s[i] + blend, q))
            z = 1.0 if i == len(bones) - 1 else 1 - float(smooth(s[i + 1] - blend, s[i + 1] + blend, q))
            w[b] = w.get(b, 0) + min(a, z)
        return w
    return rule


def cups(pts, mat='shell', seed=0):
    """barnacles: (point, outward, size): a ridged cup, dark inside"""
    rnd = np.random.default_rng(seed)
    g = Geo()
    A = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    for p, d, r in pts:
        d = norm(np.asarray(d, float) + rnd.uniform(-.2, .2, 3))
        u = norm(np.cross(d, [0, .3, 1.0]))
        v = np.cross(d, u)
        rows = []
        for h, k in ((-.25, 1.10), (.25, .98), (.70, .72), (.92, .52), (.80, .38), (.35, .20)):
            q = k * r * (1 + (.12 if h > -.2 else 0) * np.cos(6 * A + p[0] * 40))
            rows.append(np.asarray(p) + np.outer(np.cos(A) * q, u) + np.outer(np.sin(A) * q, v) + d * h * r)
        P = np.array(rows)[::-1]
        g.merge(cloth(P[:, ::-1], .002, mat, wrap=True, inner=None, hem=(0, 0, 0, 0)))
        g.merge(egg('pit', np.asarray(p) + d * r * .42, np.full(3, r * .30), 7, 5))
    return g


def ragged(P, seed=0, cut=.10, at=.72):
    """the hem of a grid (rows run down) is torn"""
    rnd = np.random.default_rng(seed)
    P = np.array(P, float)
    nv, nu = P.shape[:2]
    u, v = np.linspace(0, 1, nu)[None], np.linspace(0, 1, nv)[:, None]
    f = rnd.uniform(0, 6.28, 3)
    saw = .5 + .5 * np.sin(u * 17 + f[0]) * np.cos(u * 41 + f[1]) + .35 * np.abs(((u * 9 + f[2]) % 1) - .5)
    down = P[-1:] - P[-2:-1]
    down = down / np.maximum(np.linalg.norm(down, axis=-1, keepdims=True), 1e-6)
    return P - (smooth(at, 1, v) * saw * cut)[..., None] * down


def strip(path, side, w, mat, n=5, th=.006, seed=0, tail=.35, cup=.12, lining=None):
    """a hanging strip of cloth or weed: along path, its width along side; it narrows and tears at the end"""
    p = catmull(path, 14)
    side = np.asarray(side, float)
    t = np.linspace(0, 1, len(p))
    ww = w * (1 - (1 - tail) * smooth(.45, 1, t)) * (1 + .10 * np.sin(7 * t + seed))
    x = np.linspace(-.5, .5, n)
    T_ = np.gradient(p, axis=0)
    out = norm(np.cross(np.broadcast_to(side, p.shape), T_))
    P = p[:, None] + side * (x[None, :, None] * ww[:, None, None]) + out[:, None] * ((x[None, :] * 2) ** 2 * cup * ww[:, None])[..., None]
    return cloth(ragged(P, seed, w * .9, .80), th, mat, lining, inner='full', hem=(1, 1, 0, 1))


def weed(p, d, L, w, seed=0, mat='weed'):
    """a blade of kelp: a rippled ribbon"""
    rnd = np.random.default_rng(seed)
    p, d = np.asarray(p, float), norm(np.asarray(d, float))
    s = norm(np.cross(d, rnd.normal(size=3)))
    n = np.cross(s, d)
    t = np.linspace(0, 1, 13)
    c = p + np.outer(t * L, d) + np.outer(np.sin(t * 7 + seed) * w * .55 * t, n)
    ww = w * np.sin(np.clip(t * .93 + .07, 0, 1) * math.pi) ** .55
    P = np.stack([c - s * ww[:, None] * .5 + n * (np.sin(t * 19) * w * .16)[:, None], c + n * w * .10, c + s * ww[:, None] * .5 + n * (np.sin(t * 19 + 2) * w * .16)[:, None]], 1)
    return cloth(P, .004, mat, inner='full', hem=(1, 1, 0, 1))


def tongues(top, k, n, seed=0, wide=1.0, mat='mist'):
    """mist and sea water wound round each other, each tongue running out at its own height and curling away"""
    g = Geo()
    for i in range(n):
        u0, L = i * 2.4 + seed, (1.28, .80, 1.10, .66, 1.20, .90, .58, 1.02, .74, 1.15, .70, .96, .62)[i % 13] * k
        inner, tw = .50 if i % 3 == 0 else 1.0, 2.2 + .35 * (i % 3)
        t = np.linspace(0, 1, 30)
        q = np.clip(L * t / (1.30 * k), 0, 1)
        r = (np.interp(q, [0, .12, .35, .7, 1], [.10, .165, .155, .105, .060]) * inner + .11 * smooth(.62, 1, t) * (inner == 1.0)) * k * wide
        a = u0 + tw * q + .9 * smooth(.6, 1, t)
        path = np.stack([r * np.sin(a), top - L * t + .05 * k * smooth(.85, 1, t), -.02 + r * np.cos(a)], -1)
        w = np.interp(t, [0, .10, .35, .75, 1], [.05, .125, .120, .055, .003]) * (1.10 if inner < 1 else 1) * k * wide
        b = np.linspace(0, 2 * math.pi, 16, endpoint=False)
        T_ = norm(np.gradient(path, axis=0))
        o_ = norm(np.stack([np.sin(a), 0 * a, np.cos(a)], -1) + 1e-6)
        s_ = np.cross(T_, o_)
        ripple = 1 + .10 * np.sin(3 * b[None] + 9 * t[:, None])
        P = path[:, None] + s_[:, None] * (np.cos(b)[None] * w[:, None] * ripple)[..., None] + o_[:, None] * (np.sin(b)[None] * w[:, None] * .5 * ripple)[..., None]
        g.merge(cloth(P[:, ::-1], .004, mat, wrap=True, inner=None, hem=(0, 0, 0, 0)))
    return g


def rope(path, r=.014, mat='rope', up=(0, 1, 0), n=None):
    """three strands laid together"""
    p = catmull(path, n or max(8, int(np.linalg.norm(np.diff(np.asarray(path, float), axis=0), axis=1).sum() / .022)))
    a = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    g = sweep(p, up, [(r * (1 + .16 * math.cos(3 * q)) * math.cos(q), r * (1 + .16 * math.cos(3 * q)) * math.sin(q)) for q in a], mat)
    return g


def netting(P, r=.006, mat='rope', nu=9, nv=9):
    """a net laid over a grid of points P[v][u]: its cords run both ways aslant"""
    P = np.asarray(P, float)
    V, U = P.shape[:2]
    N = grid_normals(P)

    def at(u, v):
        x, y = np.clip(u, 0, 1) * (U - 1), np.clip(v, 0, 1) * (V - 1)
        i, j = min(int(y), V - 2), min(int(x), U - 2)
        a, b = y - i, x - j
        m = lambda A: (A[i, j] * (1 - b) + A[i, j + 1] * b) * (1 - a) + (A[i + 1, j] * (1 - b) + A[i + 1, j + 1] * b) * a
        return m(P) + norm(m(N)) * r * .8, norm(m(N))
    g = Geo()
    for s in (-1, 1):
        for k in range(-nv, nu + nv):
            q = []
            for t in np.linspace(0, 1, 15):
                u = (k + s * t * nv * .5 + (0 if s > 0 else nv * .5)) / nu
                if -.001 <= u <= 1.001:
                    q.append(at(u, t))
            if len(q) > 2:
                g.merge(sweep(np.array([a for a, _ in q]), np.array([b for _, b in q]), np.array(tube_profile(r, 5)), mat))
    return g


def skull_face(c, r, mat, eye=(.040, .022), jaw=1.0, n=46, m=36):
    """a face the sea has softened: hollow sockets, no nose left to speak of, the jaw hanging open"""
    c, r = np.asarray(c, float), np.asarray(r, float)

    def f(P):
        P = P.copy()
        x, y, z = (P[..., 0] - c[0]) / r[0], (P[..., 1] - c[1]) / r[1], (P[..., 2] - c[2]) / r[2]
        k = smooth(0, .35, z)
        for sx in (-1, 1):
            P[..., 2] -= r[2] * .42 * k * np.exp(-((x - sx * eye[0] / r[0]) / .24) ** 2 - ((y - .12) / .17) ** 2)
            P[..., 2] += r[2] * .10 * k * np.exp(-((x - sx * .46) / .20) ** 2 - ((y + .14) / .14) ** 2)               # cheekbones
            P[..., 0] -= sx * r[0] * .16 * k * np.exp(-((x - sx * .72) / .30) ** 2 - ((y + .42) / .20) ** 2)            # sunk cheeks
        P[..., 2] += r[2] * .13 * k * np.exp(-(x / .55) ** 2 - ((y - .34) / .12) ** 2)                                  # the brow
        P[..., 2] += r[2] * .10 * k * np.exp(-(x / .12) ** 2 - ((y + .05) / .16) ** 2)
        P[..., 2] -= r[2] * .75 * k * jaw * np.exp(-(x / .36) ** 2 - ((y + .56) / .22) ** 2)                            # the mouth
        P[..., 1] -= r[1] * .30 * jaw * k * smooth(-.45, -.80, y)
        return P
    g = egg(mat, c, r, n, m, f)
    g.merge(egg('maw', c + r * [0, -.60, .28], r * [.40, .30, .42], 14, 10))
    for sx in (-1, 1):
        g.merge(egg('pit', c + [sx * eye[0], r[1] * .12, r[2] * .54], r * [.25, .19, .16], 12, 8))
    return g


def teeth(c, r, y, n=7, h=.016, up=1, mat='bone'):
    c, r = np.asarray(c, float), np.asarray(r, float)
    g = Geo()
    for i, a in enumerate(np.linspace(R(-34), R(34), n)):
        if i == 2:
            continue
        p = c + [r[0] * .52 * math.sin(a) * 1.3, y, r[2] * (.52 + .28 * math.cos(a))]
        g.merge(sweep([p, p + [0, -up * h, .002]], (0, 0, 1), np.array(tube_profile(1.0, 5)) * [h * .33, h * .25], mat, scale=lambda t: (1 - .55 * t,) * 2))
    return g


def sea_stuff():
    MA.TABLE['shell'] = (0x9aa898, 0x6e7c70, 0xd0d8c6, None, .72, 0, .45, 'leather')
    MA.TABLE['eye'] = (0xffffff, 0xffffff, 0xffffff, None, .3, 0, 0, 'skin')
    MA.TABLE['pit'] = (0x0a0d10, 0x07090b, 0x161c20, None, .6, 0, 0, 'skin')
    MA.TABLE['maw'] = (0x0d0a0c, 0x080607, 0x1c1518, None, .5, 0, 0, 'skin')
    MA.TABLE['bone'] = (0xb9bfae, 0x8a907c, 0xdfe2d0, None, .6, 0, .25, 'leather')
    MA.TABLE['weed'] = (0x35664a, 0x1e4230, 0x6a9a6c, None, .42, 0, .25, 'leather')
    MA.TABLE['iron'] = (0x57504a, 0x3a3029, 0x9a7a5c, None, .62, 1, .55, 'metal')
    MA.TABLE['rust'] = (0x7a4a2a, 0x4a2e1c, 0xa8734a, None, .74, 1, .60, 'metal')
    MA.TABLE['plank'] = (0x4a3827, 0x32261b, 0x77603f, None, .85, 0, .6, 'leather')
    dye('rope', 0x8a7448, .94, edge=1.35)


def cutlass():
    """grip at the origin, edge down, point toward +z"""
    g = Geo()
    u = np.linspace(0, 1, 26)
    c = catmull([(0, -.012, .070), (0, -.020, .26), (0, .000, .50), (0, .085, .74), (0, .205, .93)], 26)
    d = np.interp(u, [0, .1, .6, .85, 1], [.036, .042, .052, .046, .004]) * (1 + .05 * np.sin(u * 31) * smooth(.1, .2, u))
    T_ = norm(np.gradient(c, axis=0))
    nn = np.stack([0 * u, T_[:, 2], -T_[:, 1]], -1)
    rows = [c + nn * d[:, None], c + nn * d[:, None] * .1 + [.010, 0, 0], c - nn * d[:, None] * .62 + [.012, 0, 0], c - nn * d[:, None] * .72, c - nn * d[:, None] * .62 - [.012, 0, 0], c + nn * d[:, None] * .1 - [.010, 0, 0]]
    g.merge(cloth(np.stack(rows, 0).transpose(1, 0, 2)[:, ::-1], .001, 'rust', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    q = np.linspace(R(-100), R(100), 13)
    g.merge(sweep(np.stack([0 * q, -.085 * np.cos(q) * .95 - .01, .075 * np.sin(q) - .005], -1), (1, 0, 0), np.array(tube_profile(1.0, 7)) * [.026, .007], 'rust'))      # the guard over the knuckles
    g.merge(egg('rust', np.array([0, .0, -.090]), np.array([.024, .024, .022]), 10, 8))
    g.merge(cups([((.014, .02, .33), (1, .2, 0), .020), ((-.014, .01, .22), (-1, .3, 0), .024), ((.014, -.005, .18), (1, 0, 0), .017), ((-.013, .035, .47), (-1, .2, 0), .016)], seed=8))
    g.merge(weed((0, -.05, .14), (0, -1, .1), .22, .03, 3))
    return g


# ------------------------------------------------------------------------------------------------ the phantom sailor

PH = Pivots(dict(
    root=(None, (0, 0, 0), (0, 0, 0)),
    torso=('root', (0, 1.12, 0), (.42, -.18, .16)),
    neck=('torso', (.06, .48, .10), (0, 0, 0)),
    skull=('neck', (-.12, .38, .02), (0, 0, 1.05)),
    armR=('torso', (.30, .36, .02), (0, 0, 0)), elbow1=('armR', (0, -.55, 0), (0, 0, 0)), elbow2=('elbow1', (0, -.52, 0), (0, 0, 0)), blade=('elbow2', (0, -.32, .02), (0, 0, 0)),
    armL=('torso', (-.27, .34, 0), (0, 0, 0)), ribbon0=('armL', (0, -.16, 0), (.5, 0, -.2)), ribbon1=('armL', (0, -.16, 0), (.75, 0, .05)),
    cloak=('torso', (.02, .30, -.16), (0, 0, 0)),
    tail0=('root', (0, .82, -.02), (0, 0, 0)), tail1=('tail0', (0, -.4048, 0), (0, 0, 0)), tail2=('tail1', (0, -.3496, 0), (0, 0, 0))))


def phantom(violet=False):
    sea_stuff()
    if violet:
        dye('navy', 0x343c62, .84, edge=1.7)
        dye('navy_in', 0x151528)
        MA.TABLE['flesh'] = (0x8890a8, 0x565c7c, 0xc8cce4, None, .50, 0, .35, 'leather')
        MA.TABLE['mist'] = (0x8a90d0, 0x5e62a4, 0xd2d2ff, None, .55, 0, .05, 'skin')
        dye('cap', 0x4a3458, .95, edge=1.4)
    else:
        dye('navy', 0x33476a, .84, edge=1.6)
        dye('navy_in', 0x141c2a)
        MA.TABLE['flesh'] = (0x8fa8a4, 0x5a7472, 0xc6d8d0, None, .50, 0, .35, 'leather')
        MA.TABLE['mist'] = (0x9fb9c2, 0x6f8f9c, 0xdcecf0, None, .55, 0, .05, 'skin')
        dye('cap', 0x7a3a36, .95, edge=1.4)
    dye('stripe', 0xb8b4a6, .92, edge=1.15)
    dye('stripe2', 0x3e4c62, .92)
    o = Foe()
    PH.dress(o)
    tor, nk, sk, ar = PH.at('torso'), PH.at('neck'), PH.at('skull'), PH.at('armR')
    pt = PH.pt
    waist = lambda p, P: (lambda k: {'torso': k, 'tail0': 1 - k})(float(smooth(.80, 1.02, p[1])))
    # what is left inside the coat: a dark hollow, ribs, half of a striped shirt
    o.put('hollow', ring([(.44, .06, .05, -.02), (.38, .17, .10, -.02), (.20, .195, .110, -.02), (-.05, .14, .085, -.02), (-.30, .07, .05, 0), (-.42, .01, .01, 0)], 'pit', 26, inner=None, hem=(0, 0, 0, 0)).map(tor), waist, .4)
    g = Geo()
    for i, y in enumerate((.315, .235, .155, .075, .0)):
        for sx in (-1, 1):
            if sx > 0 and i in (1, 3):                                                      # some are broken off
                e = R(62)
            else:
                e = R(12)
            a = np.linspace(R(150), e, 12)
            w, d = .240 - .020 * i, .182 - .012 * i
            q = np.stack([sx * w * np.sin(a), y - .055 * (1 - np.cos(a - R(12))) * .0 - .035 * np.sin(a) + .02 * np.cos(a), d * np.cos(a) + .004], -1)
            g.merge(sweep(q, (0, 1, 0), np.array(tube_profile(1.0, 7)) * [.0185, .0125], 'bone', scale=lambda t: (max(.35, 1 - .45 * t),) * 2))
    g.merge(sweep(catmull([(0, .37, .176), (.002, .24, .190), (0, .10, .172)], 9), (0, 0, 1), np.array(tube_profile(1.0, 7)) * [.024, .010], 'bone', scale=lambda t: (1 - .4 * t, 1)))
    for i in range(9):                                                                      # the spine below them
        g.merge(egg('bone', np.array([0, .02 - i * .040, .030 - .004 * i]), np.array([.030, .019, .030]), 9, 6))
    o.put('ribs', g.map(tor), waist, 1.0)
    a = np.linspace(R(-128), R(-16), 19)                                                    # the shirt clings to the left side
    rows = [np.stack([.249 * k * np.sin(a), y + .02 * np.sin(a * 3), .184 * k * np.cos(a)], -1) for y, k in zip(np.linspace(.40, -.22, 23), np.interp(np.linspace(0, 1, 23), [0, .15, .5, 1], [.72, 1.0, .98, .62]))]
    P = ragged(np.array(rows), 3, .16, .6)
    P[:, -1:, 0] += .012 * np.sin(np.arange(23) * 2.1)[:, None]
    g = Geo()
    for i in range(0, 22, 2):
        g.merge(cloth(P[i:i + 3], .006, 'stripe' if i % 4 == 0 else 'stripe2', inner=None, hem=(1, 1, 0, 0)))
    o.put('shirt', g.map(tor), waist, .8)
    # the coat: buttoned nowhere, one side torn away, its skirts running out into water
    a = np.linspace(R(38), R(338), 61)
    rows = []
    for t in np.linspace(0, 1, 24):
        y = .42 - .92 * t
        w = np.interp(t, [0, .08, .25, .55, .75, 1], [.19, .265, .272, .195, .200, .265])
        d = np.interp(t, [0, .08, .25, .55, .75, 1], [.15, .190, .200, .145, .160, .235])
        f = 1 + .050 * smooth(.5, 1, t) * np.cos(8 * a + 1) + .012 * np.cos(17 * a + 9 * t)
        rows.append(np.stack([w * f * np.sin(a) + .02 * t, np.full(61, y) + .05 * np.cos(a) * (t < .1), d * f * np.cos(a) - .05 * t * smooth(.5, 1, t)], -1))
    P = ragged(np.array(rows), 5, .30, .62)
    P[:, 0] += np.stack([.030 * np.sin(np.arange(24) * 1.7), 0 * np.arange(24), 0 * np.arange(24)], -1)
    coat = cloth(P, .016, 'navy', 'navy_in', inner='full', hem=(1, 1, 0, 1)).map(tor)
    o.put('coat', coat, waist, .9)
    g = Geo()                                                                               # a high torn collar, buttons
    a = np.linspace(R(30), R(330), 33)
    C = np.array([np.stack([(.150 + .055 * t) * np.sin(a), .40 + .13 * t + .05 * np.cos(a) * t - .05 * t * np.exp(-((a - R(80)) / .3) ** 2), -.01 + (.125 + .055 * t) * np.cos(a)], -1) for t in (1, .66, .33, 0)])
    g.merge(cloth(C, .014, 'navy', 'navy_in', inner='full', hem=(1, 1, 1, 0)))
    N = grid_normals(P)
    for i in (3, 7, 11):
        g.merge(rivet(Frame(P[i, 1] + N[i, 1] * .004, N[i, 1]), .018, .010, 'rust', 11))
    o.put('collar', g.map(tor), RIGID('torso'), 1.0)
    # the right shoulder is swollen, and shells live on it
    sh = np.array([.285, .385, -.005])
    lump = lambda P: sh + (P - sh) * (1 + .09 * np.sin(9 * P[..., 0:1] * 3 + 2) * np.cos(11 * P[..., 2:3] * 3))
    g = egg('navy', sh, np.array([.190, .175, .185]), 30, 20, lump)
    pts = []
    rnd = np.random.default_rng(4)
    for i in range(30):
        d = norm(np.array([rnd.uniform(-.55, 1.0), rnd.uniform(.05, 1.0), rnd.uniform(-1, .9)]))
        p = sh + d * [.186, .172, .182]
        if all(np.linalg.norm(p - q[0]) > .045 for q in pts):
            pts.append((p, d, rnd.uniform(.020, .046)))
    g.merge(cups(pts, seed=1))
    o.put('hump', g.map(tor), lambda p, P: {'torso': .75, 'armR': .25}, 1.0)
    g = Geo()                                                                               # a net and a rope that came along
    a = np.linspace(R(150), R(300), 14)
    G = np.array([np.stack([.300 * k * np.sin(a) - .01, .50 - .80 * t + .10 * np.cos(a * 2), .235 * k * np.cos(a) - .01], -1) for t, k in zip(np.linspace(0, 1, 14), np.interp(np.linspace(0, 1, 14), [0, .15, .5, 1], [.62, 1.0, 1.0, 1.05]))])
    g.merge(netting(G, .0062, nu=8, nv=9))
    q = np.linspace(R(-20), R(330), 26)
    g.merge(rope(np.stack([.285 * np.sin(q), .30 + .10 * np.sin(q + .7), .218 * np.cos(q)], -1), .017))
    g.merge(rope([(-.10, .20, .235), (-.13, .05, .235), (-.10, -.14, .215), (-.14, -.30, .20)], .015))
    o.put('net', g.map(tor), waist, 1.0)
    # the neck, stretched, and the head that lies on its side
    n0, s0 = pt('neck', (-.02, -.10, -.03)), pt('skull', (0, -.03, 0))
    path = [n0, pt('neck', (.0, .02, 0)), pt('neck', (-.035, .16, .0)), pt('neck', (-.075, .29, .01)), s0]
    g = tube(path, (.075, .056, .048, .050, .060), 'flesh', 13, 20, .06, 2)
    for i, y in enumerate(np.linspace(.03, .27, 6)):
        g.merge(egg('flesh', pt('neck', (-.022 - .20 * y ** 1.6, y, -.040)), np.array([.022, .017, .024]), 8, 6))
    o.put('neck', g, along([n0, pt('neck', (0, .06, 0)), pt('neck', (-.09, .30, .01)), s0 + [0, .3, 0]], ['torso', 'neck', 'skull'], .08), .9)
    hc, hr = np.array([0, .01, 0]), np.array([.168, .225, .185])
    g = skull_face(hc, hr, 'flesh', (.066, .030), 1.0)
    g.merge(teeth(hc, hr, -.075, 8, .026))
    g.merge(teeth(hc + [0, -.03, -.015], hr * [.86, 1, .95], -.185, 7, .022, -1))
    rnd = np.random.default_rng(9)
    for i in range(13):                                                                     # wet hair, thin
        u = R(rnd.uniform(70, 290))
        p = hc + hr * [.96 * math.sin(u) * .92, .25 + rnd.uniform(-.1, .25), .96 * math.cos(u) * .92]
        dn = PH.M['skull'][:3, :3].T @ np.array([0, -1.0, 0])                                # down, in the frame of the tilted head
        L = rnd.uniform(.14, .30)
        g.merge(sweep(catmull([p, p + dn * L * .4 + norm(p) * .03, p + dn * L], 8), (0, 0, 1), np.array(tube_profile(1.0, 6)) * [.016, .006], 'weed', scale=lambda t: (max(.1, 1 - t ** 2),) * 2))
    o.put('head', g.map(sk), RIGID('skull'), 1.3)
    # the knitted cap, half off
    a = np.linspace(math.pi, 3 * math.pi, 40, endpoint=False)
    rows = []
    for y, k in ((.225, .02), (.222, .30), (.200, .60), (.150, .86), (.080, 1.0), (.030, 1.05), (.028, 1.13), (-.030, 1.14), (-.034, 1.06)):
        rows.append(np.stack([hr[0] * 1.02 * k * np.sin(a), np.full(40, y) + (.012 * np.cos(20 * a) if y > .03 else 0), hr[2] * 1.04 * k * np.cos(a)], -1))
    tilt = _rot(-.22, 0, -.42)
    g = cloth(np.array(rows), .012, 'cap', wrap=True, inner=2, hem=(0, 0, 0, 1)).map(lambda V: V @ tilt.T + [.045, .075, -.035])
    o.put('cap', g.map(sk), RIGID('skull'), 1.0)
    # the long arm: sleeve, flesh, a second elbow that bends the wrong way, a hand that has become a hilt
    chainp = [pt('armR'), pt('elbow1'), pt('elbow2'), pt('blade')]
    arm = along(chainp, ['armR', 'elbow1', 'elbow2'], .075)
    n = 26
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, 18):
        y = .06 - .66 * t
        r = np.interp(t, [0, .2, .75, 1], [.105, .100, .088, .112]) * (1 + .05 * np.sin(5 * a + 8 * t) * smooth(.2, .6, t) + .035 * np.sin(26 * t))
        rows.append(np.stack([r * np.sin(a), np.full(n, y), r * np.cos(a)], -1))
    o.put('sleeve', cloth(ragged(np.array(rows), 8, .17, .70), .012, 'navy', 'navy_in', wrap=True, inner=5, hem=(0, 0, 0, 1)).map(ar), arm, .9)
    g = tube([pt('armR', (0, -.30, 0)), pt('armR', (0, -.46, 0)), pt('elbow1', (0, 0, -.008)), pt('elbow1', (.006, -.12, .006)), pt('elbow1', (.004, -.34, .004)), pt('elbow2', (0, 0, .010)), pt('elbow2', (0, -.14, -.002)), pt('elbow2', (0, -.29, .012))],
             (.046, .046, .058, .044, .034, .048, .036, .038), 'flesh', 13, 44, .05, 3)
    for b, z in (('elbow1', -.045), ('elbow2', .046)):                                      # the knobs of the joints
        g.merge(egg('flesh', pt(b, (0, .004, z)), np.array([.034, .044, .030]), 12, 9))
    for x in (-.016, .014):                                                                 # two sinews
        g.merge(sweep(catmull([pt('elbow1', (x, -.05, .040)), pt('elbow1', (x * .8, -.25, .036)), pt('elbow1', (x, -.47, .040))], 9), (0, 0, 1), np.array(tube_profile(.007, 5)), 'flesh'))
    o.put('arm', g, arm, 1.0)
    g = egg('flesh', pt('elbow2', (0, -.325, .020)), np.array([.054, .058, .070]), 16, 12)
    for i, y in enumerate((.030, .006, -.018, -.040)):                                      # the fingers have closed for good
        q = catmull([pt('blade', (-.040, y, -.030)), pt('blade', (-.058, y, .030)), pt('blade', (-.020, y - .004, .070)), pt('blade', (.036, y - .004, .052)), pt('blade', (.042, y - .002, .004))], 11)
        g.merge(sweep(q, (0, 1, 0), np.array(tube_profile(.0155 - .001 * i, 7)), 'flesh', scale=lambda t: (1 - .30 * t,) * 2))
    pts = [(pt('elbow2', (.036, -.23, .02)), (1, 0, .2), .024), (pt('elbow2', (-.030, -.17, .015)), (-1, 0, .3), .020), (pt('elbow2', (.020, -.12, -.026)), (.4, 0, -1), .018), (pt('blade', (.045, .035, -.020)), (1, .5, -.2), .026)]
    g.merge(cups(pts, seed=5))
    o.put('hand', g, lambda p, P: (lambda k: {'elbow2': 1 - k, 'blade': k})(float(smooth(.10, .02, np.linalg.norm(p - chainp[3])))), 1.0)
    # the arm that is not there
    n = 22
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    rows = [np.stack([np.interp(t, [0, .3, 1], [.098, .100, .080]) * np.sin(a) - .03 * t, np.full(n, .05 - .34 * t), np.interp(t, [0, .3, 1], [.105, .100, .075]) * np.cos(a)], -1) for t in np.linspace(0, 1, 10)]
    al = PH.at('armL')
    g = cloth(ragged(np.array(rows), 12, .16, .5), .012, 'navy', 'navy_in', wrap=True, inner=4, hem=(0, 0, 0, 1))
    g.merge(egg('mist', np.array([-.015, -.12, 0]), np.array([.070, .11, .070]), 14, 10))
    o.put('stump', g.map(al), RIGID('armL'), .8)
    for i, L in ((0, .66), (1, .86)):
        f = PH.at(f'ribbon{i}')
        g = strip([(0, .05, 0), (.01, -L * .25, .015), (-.02, -L * .6, -.015), (.015, -L, .01)], (1, 0, 0), .105 - .02 * i, 'mist', 5, .005, 20 + i, .2)
        o.put(f'ribbon{i}', g.map(f), RIGID(f'ribbon{i}'), .8)
    f = PH.at('cloak')                                                                      # what hangs behind
    x = np.linspace(-1, 1, 21)
    rows = [np.stack([x * (.20 + .10 * t) + .02 * np.sin(5 * t), np.full(21, .08 - .86 * t), -.030 - .05 * t + .030 * t * np.cos(x * 9 + t * 2) + .05 * x ** 2 * (1 - t)], -1) for t in np.linspace(0, 1, 20)]
    o.put('cloak', cloth(ragged(np.array(rows), 15, .30, .55), .012, 'navy', 'navy_in', inner='full', hem=(1, 1, 0, 1), flip=True).map(f), lambda p, P: (lambda k: {'torso': k, 'cloak': 1 - k})(float(smooth(1.30, 1.44, p[1]))), .8)
    # no legs: tongues of mist and sea water wound round each other, each running out at its own height
    tl = along([(0, 1.0, -.02), (0, .4152, -.02), (0, .0656, -.02), (0, -.35, -.02)], ['tail0', 'tail1', 'tail2'], .10)
    g = tongues(1.02, 1.0, 9)
    for i in range(5):                                                                      # what is left of the trousers, in strips
        u = i * 1.35 + .3
        q = [np.array([(.225 - .10 * t) * math.sin(u + 1.6 * t), .98 - (.42 + .13 * (i % 3)) * t, -.02 + (.205 - .09 * t) * math.cos(u + 1.6 * t)]) for t in np.linspace(0, 1, 7)]
        g.merge(strip(q, norm(np.array([math.cos(u), 0, -math.sin(u)])), .13, 'navy', 5, .008, 40 + i, .3, .10))
    o.put('tail', g, tl, .8)
    g = egg('eye', np.array([.066, .037, .118]), np.full(3, .034), 12, 8)                   # one eye bigger than the other
    g.merge(egg('eye', np.array([-.066, .037, .122]), np.full(3, .021), 10, 7))
    o.glow = dict(geo=g.map(sk), rule=RIGID('skull'))
    # the cutlass is a piece of its own: its edge lights up before a blow
    f = PH.at('blade')
    g = cutlass()
    o.pieces['blade'] = dict(geo=g.map(f), at=tuple(f((0, 0, 0))))
    o.height = 2.32
    return o


def glow_eyes(o, pts, f, rule):
    g = Geo()
    for p, r in pts:
        g.merge(egg('eye', np.array(p), np.full(3, r) if np.isscalar(r) else np.array(r), 12, 8))
    o.glow = dict(geo=g.map(f) if f else g, rule=rule)


def fist(f, k=1.0, mat='flesh', seed=0, side=1):
    """a swollen fist, knuckles down, thumb inside. f: frame of the forearm, whose hand is at (0, -.56, .03)"""
    c = np.array([0, -.565, .03])
    g = egg(mat, c, np.array([.150, .125, .165]) * k, 24, 16)
    for i, x in enumerate((-.092, -.032, .030, .090)):
        q = [c + np.array([x, .050, .120]) * k, c + np.array([x * 1.05, -.012, .186]) * k, c + np.array([x * 1.05, -.092, .168]) * k, c + np.array([x, -.128, .092]) * k, c + np.array([x * .9, -.112, .022]) * k]
        g.merge(sweep(catmull(q, 13), (1, 0, 0), np.array(tube_profile(1.0, 9)) * [.040 * k, .036 * k], mat, scale=lambda t: (1 + .16 * math.cos(t * 12.5) - .22 * t,) * 2))
        g.merge(egg('nail', c + np.array([x * .9, -.120, .034]) * k, np.array([.018, .010, .022]) * k, 8, 6))
    q = [c + np.array([-side * .110, .040, .040]) * k, c + np.array([-side * .176, -.030, .092]) * k, c + np.array([-side * .150, -.090, .130]) * k, c + np.array([-side * .080, -.108, .165]) * k]
    g.merge(sweep(catmull(q, 11), (0, 1, 0), np.array(tube_profile(.043 * k, 9)), mat, scale=lambda t: (1 - .25 * t,) * 2))
    return g.map(f)


# ------------------------------------------------------------------------------------------------ the drowned sailor

DR = Pivots(dict(
    root=(None, (0, 0, 0), (0, 0, 0)),
    upper=('root', (0, 0, 0), (0, 0, 0)),
    torso=('upper', (0, .78, 0), (.75, 0, 0)),
    neck=('torso', (0, -.02, .5), (-.75, 0, 0)),
    armL=('upper', (-.58, 1.05, .28), (0, 0, 0)), elbowL=('armL', (0, -.58, 0), (.3, 0, 0)),
    armR=('upper', (.58, 1.05, .28), (0, 0, 0)), elbowR=('armR', (0, -.58, 0), (.3, 0, 0)),
    legL=('root', (-.22, .42, -.2), (0, 0, 0)), legR=('root', (.22, .42, -.2), (0, 0, 0)),
    rag0=('torso', (-.36, -.15, .1), (-.75, 0, 0)), rag1=('torso', (.02, -.15, -.32), (-.75, 0, 0)), rag2=('torso', (.4, -.15, .05), (-.75, 0, 0)),
    weed0=('neck', (-.12, .16, .14), (0, 0, 0)), weed1=('neck', (-.02, .16, .14), (0, 0, 0)), weed2=('neck', (.15, .16, .09), (0, 0, 0)), weed3=('neck', (.06, .16, .14), (0, 0, 0)),
    weed4=('elbowL', (-.05, -.2, -.1), (0, 0, 0)), weed5=('elbowR', (.05, -.25, -.1), (0, 0, 0))))
AN = Pivots(dict([(n, (DR.par[n], tuple((np.linalg.inv(DR.M[DR.par[n]]) @ DR.M[n])[:3, 3]) if DR.par[n] else (0, 0, 0), {'torso': (.75, 0, 0), 'neck': (-.75, 0, 0), 'elbowL': (.3, 0, 0), 'elbowR': (.3, 0, 0), 'rag0': (-.75, 0, 0), 'rag1': (-.75, 0, 0), 'rag2': (-.75, 0, 0)}.get(n, (0, 0, 0)))) for n in DR.M]
                 + [('anchor', ('elbowR', (0, -.56, .1), (1.55, 0, 0)))]))


def drowned(anchor=False):
    sea_stuff()
    J = AN if anchor else DR
    if anchor:
        dye('wet', 0x2b3a46, .60, edge=1.7)
        MA.TABLE['flesh'] = (0x7f9490, 0x51635f, 0xb4c4b8, None, .40, 0, .40, 'leather')
    else:
        dye('wet', 0x34504f, .60, edge=1.7)
        MA.TABLE['flesh'] = (0x8fa392, 0x5d7063, 0xc0ccb4, None, .40, 0, .40, 'leather')
    dye('wet_in', 0x141a1b)
    MA.TABLE['nail'] = (0x4a4a3c, 0x33342a, 0x77775f, None, .5, 0, 0, 'skin')
    dye('stripe', 0xa9a898, .88, edge=1.15)
    dye('stripe2', 0x475866, .88)
    dye('trous', 0x323c40, .80, edge=1.4)
    o = Foe()
    J.dress(o)
    tor, nk, pt = J.at('torso'), J.at('neck'), J.pt
    # the trunk: filled with water, the shirt burst over it
    def belly(P):
        P = P.copy()
        a, y = np.arctan2(P[..., 0], P[..., 2]), P[..., 1]
        k = 1 + .030 * np.sin(5 * a + 9 * y) + .022 * np.sin(9 * a - 13 * y)
        k = k - .070 * np.exp(-((y + .02) / .030) ** 2) - .055 * np.exp(-((y - .19) / .026) ** 2)                      # the folds of the skin
        P[..., 0] *= k
        P[..., 2] = P[..., 2] * k
        return P
    g = egg('flesh', np.zeros(3), np.array([.510, .430, .470]), 54, 40, belly)
    g.merge(egg('pit', np.array([.02, -.17, .440]), np.array([.022, .016, .014]), 9, 7))
    o.put('trunk', g.map(tor), RIGID('torso'), 1.1)
    a = np.linspace(R(-155), R(155), 45)
    rows = [np.stack([.528 * k * np.sin(a), np.full(45, y) + .035 * np.cos(2 * a), .492 * k * np.cos(a)], -1) for y, k in zip(np.linspace(.35, -.30, 27), np.sqrt(np.clip(1 - (np.linspace(.35, -.30, 27) / .455) ** 2, .05, 1)))]
    P = ragged(np.array(rows), 23, .20, .5)
    P = belly(P)
    gap = np.exp(-((a - R(14)) / R(13)) ** 2)                                               # split down the front
    g = Geo()
    for i in range(0, 26, 2):
        for lo, hi in ((0, 22), (27, 45)):
            q = P[i:i + 3, lo:hi].copy()
            g.merge(cloth(q, .008, 'stripe' if i % 4 == 0 else 'stripe2', inner=None, hem=(1, 1, 0, 0)))
    o.put('shirt', g.map(tor), RIGID('torso'), .9)
    # the coat, heavy with water: over the back, open in front, its skirts dragged
    a = np.linspace(R(48), R(312), 65)
    rows = []
    for t in np.linspace(0, 1, 26):
        y = .44 - .92 * t
        k = np.interp(t, [0, .10, .30, .6, 1], [.62, .92, 1.10, 1.12, 1.18])
        f = 1 + .045 * smooth(.35, 1, t) * np.cos(9 * a + 2) + .018 * np.cos(21 * a + 7 * t)
        rows.append(np.stack([.530 * k * f * np.sin(a), np.full(65, y) + .04 * np.sin(3 * a) * t, .500 * k * f * np.cos(a)], -1))
    P = ragged(np.array(rows), 25, .20, .72)
    g = cloth(P, .022, 'wet', 'wet_in', inner='full', hem=(1, 1, 0, 1))
    N = grid_normals(P)
    for i in (5, 9, 13):
        g.merge(rivet(Frame(P[i, 1] + N[i, 1] * .006, N[i, 1]), .026, .013, 'rust', 11))
    a2 = np.linspace(R(40), R(320), 41)                                                     # the collar stands behind the sunken head
    C = np.array([np.stack([(.30 + .10 * t) * np.sin(a2), .39 + .17 * t * (1 - .6 * np.exp(-((a2 - R(180)) / .9) ** 2)), .02 + (.27 + .11 * t) * np.cos(a2)], -1) for t in (1, .66, .33, 0)])
    g.merge(cloth(C, .020, 'wet', 'wet_in', inner='full', hem=(1, 1, 1, 0)))
    o.put('coat', g.map(tor), RIGID('torso'), 1.0)
    for i, (a0, a1, n) in enumerate(((R(-118), R(-50), 17), (R(-52), R(52), 29), (R(50), R(118), 17))):   # torn skirts that fall from its hem and trail on the floor (angles from the back)
        b = math.pi + np.linspace(a0, a1, n) * (-1)
        top = tor(np.stack([.530 * 1.10 * np.sin(b), np.full(n, -.24), .500 * 1.10 * np.cos(b)], -1))
        rows = []
        for t in np.linspace(0, 1, 18):
            out = 1 + .22 * t + (.05 * np.cos(np.arange(n) * 1.15 + i) + .02 * np.cos(np.arange(n) * 2.3)) * smooth(0, .4, t)
            q = top.copy()
            q[:, 0] *= out
            q[:, 2] = (q[:, 2] + .15) * out - .15 - .16 * t ** 2
            q[:, 1] = top[:, 1] * (1 - t) + .035 * t + .05 * math.sin(t * math.pi)
            rows.append(q)
        P = ragged(np.array(rows), 60 + i, .36, .45)
        P[..., 1] = np.maximum(P[..., 1], .02)
        g = cloth(P, .014, 'wet', 'wet_in', inner='full', hem=(1, 1, 0, 1), flip=True)
        o.put(f'rag{i}', g, (lambda i: lambda p, P: (lambda k: {'torso': k, f'rag{i}': 1 - k})(float(smooth(.52, .74, p[1]))))(i), .9)
    # the hump: a reef
    hc = np.array([.10, .36, -.15])
    lump = lambda P: hc + (P - hc) * (1 + .085 * np.sin(P[..., 0:1] * 19 + 1) * np.cos(P[..., 2:3] * 17) + .05 * np.sin(P[..., 1:2] * 31))
    g = egg('reef', hc, np.array([.375, .270, .340]), 40, 26, lump)
    MA.TABLE['reef'] = (0x55665c, 0x37463f, 0x8a9a84, None, .70, 0, .70, 'leather')
    rnd = np.random.default_rng(6)
    pts = []
    for i in range(260):
        d = norm(np.array([rnd.uniform(-1, 1), rnd.uniform(.0, 1.0), rnd.uniform(-1, 1)]))
        p = lump(hc + d * [.368, .264, .332])
        r = rnd.uniform(.024, .066)
        if len(pts) < 40 and all(np.linalg.norm(p - q[0]) > (r + q[2]) * .95 for q in pts):
            pts.append((p, d, r))
    g.merge(cups(pts, seed=2))
    for i in range(9):                                                                      # tube sponges and kelp
        d = norm(np.array([rnd.uniform(-1, 1), rnd.uniform(.4, 1), rnd.uniform(-1, .4)]))
        p = hc + d * [.36, .25, .32]
        g.merge(weed(p, d + [0, .2, -.3], rnd.uniform(.16, .30), .055, i))
    o.put('reef', g.map(tor), RIGID('torso'), 1.0)
    a = np.linspace(R(95), R(300), 17)                                                      # the net over it
    G = np.array([np.stack([.10 + .45 * k * np.sin(a), .66 - .62 * t + 0 * a, -.10 + .43 * k * np.cos(a)], -1) for t, k in zip(np.linspace(0, 1, 13), np.interp(np.linspace(0, 1, 13), [0, .25, .6, 1], [.25, .90, 1.16, 1.30]))])
    g = netting(G, .0085, nu=9, nv=8)
    g.merge(rope([(-.52, .10, .16), (-.36, .34, .18), (.0, .45, .20), (.36, .36, .20), (.54, .08, .16), (.50, -.20, .10)], .024))
    o.put('net', g.map(tor), RIGID('torso'), 1.0)
    # the head, sunk to the chest; weed for hair and for a face
    hc, hr = np.array([0, .01, .015]), np.array([.232, .218, .205])
    g = skull_face(hc, hr, 'flesh', (.084, .034), .9)
    g.merge(teeth(hc + [0, 0, .005], hr, -.085, 8, .024))
    g.merge(teeth(hc + [0, -.01, -.01], hr * [.9, 1, .97], -.178, 7, .020, -1))
    for sx in (-1, 1):                                                                      # jowls that hang
        g.merge(egg('flesh', hc + [sx * .150, -.120, .065], np.array([.078, .092, .080]), 12, 9))
    g.merge(tube([nk_ for nk_ in ((0, -.05, -.34), (0, -.03, -.22), (0, 0, -.06))], (.24, .20, .17), 'flesh', 14, 10, 0, 2))
    o.put('head', g.map(nk), RIGID('neck'), 1.2)
    g = Geo()
    rnd = np.random.default_rng(13)
    for i in range(26):
        u = R(rnd.uniform(60, 300))
        p = hc + hr * [.95 * math.sin(u), .42 + rnd.uniform(-.2, .35), .95 * math.cos(u)]
        g.merge(weed(p, norm(np.array([math.sin(u) * .35, -1.0, math.cos(u) * .30])), rnd.uniform(.24, .46), rnd.uniform(.05, .085), i))
    lid = np.linspace(0, 2 * math.pi, 28, endpoint=False) + math.pi
    C = np.array([np.stack([hr[0] * 1.06 * k * np.sin(lid), hc[1] + y + .014 * np.sin(5 * lid) * k, hc[2] + hr[2] * 1.08 * k * np.cos(lid)], -1) for y, k in ((.232, .04), (.226, .34), (.196, .66), (.140, .90), (.090, 1.0))])
    g.merge(cloth(C, .014, 'weed', wrap=True, inner=2, hem=(0, 0, 0, 1)))
    o.put('weeds', g.map(nk), RIGID('neck'), .9)
    for i, (x, L, w) in enumerate(((-.12, .56, .105), (-.02, .62, .080), (.15, .50, .10), (.06, .40, .060))):
        f = J.at(f'weed{i}')
        z = .045 if i != 2 else .10
        g = weed((0, .03, z - .02), (0, -1, .05), L, w, 70 + i)
        g.merge(weed((-.03, .02, z - .03), (-.12, -1, .02), L * .7, w * .7, 80 + i))
        o.put(f'weed{i}', g.map(f), RIGID(f'weed{i}'), .9)
    glow_eyes(o, [((.084, .034, .180), .030)], nk, RIGID('neck'))
    # the arms it walks on
    n = 28
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    for sfx, side, fat in (('L', -1, .96), ('R', 1, 1.22)):
        S_, E_ = J.at('arm' + sfx), J.at('elbow' + sfx)
        path = [S_((0, .06, 0)), S_((0, -.58, 0)), E_((0, -.62, 0))]
        rule = along(path, ['arm' + sfx, 'elbow' + sfx], .10)

        def shoulder(p, P, rule=rule, S_=S_, sfx=sfx):                                      # the root of the arm stretches over from the trunk
            k = float(smooth(.30, .06, np.linalg.norm((np.asarray(p) - S_((-.12 * side, .05, -.05))) * [1, 1, 1])))
            w = rule(p, P)
            return {**{b: v * (1 - k * .8) for b, v in w.items()}, 'torso': k * .8}
        g = tube([pt('torso', (side * .30, .26, .10)), S_((-side * .12, .06, -.03)), S_((0, -.02, 0)), S_((side * .01, -.26, 0)), S_((0, -.50, .0)), E_((0, 0, 0)), E_((0, -.18, .0)), E_((0, -.38, .01)), E_((0, -.52, .02))],
                 (.205, .195, .182, .150, .125, .140 * fat ** .5, .165 * fat, .172 * fat, .120 * fat), 'flesh', 20, 48, .055, 4)
        for k in range(5):                                                                  # water under the skin
            u = 1.1 * k + side
            g.merge(egg('flesh', E_((.125 * fat * math.sin(u), -.12 - .075 * k, .125 * fat * math.cos(u))), np.array([.060, .070, .060]) * fat, 10, 8))
        o.put('arm' + sfx, g, shoulder, 1.0)
        o.put('fist' + sfx, fist(E_, fat, side=side), RIGID('elbow' + sfx), 1.0)
        rows = []                                                                           # a sleeve that clings, torn at the elbow
        for t in np.linspace(0, 1, 20):
            y = .13 - (.70 if side < 0 else .60) * t
            r = np.interp(t, [0, .15, .5, 1], [.150, .212, .180, .178]) * (1 + .035 * np.sin(4 * a + 9 * t) + .030 * np.sin(24 * t))
            rows.append(np.stack([r * np.sin(a) - side * .05 * (1 - t) ** 3, np.full(n, y) + side * .10 * np.sin(a) * (1 - t) ** 2 * -1, r * np.cos(a)], -1))
        o.put('sleeve' + sfx, cloth(ragged(np.array(rows), 90 + side, .20, .72), .016, 'wet', 'wet_in', wrap=True, inner=6, hem=(0, 0, 0, 1)).map(S_), shoulder, .9)
        f = J.at('weed4' if side < 0 else 'weed5')
        g = weed((0, .04, -.05 * fat), (0, -1, -.1), .46, .075, 91 + side)
        g.merge(weed((.05 * side, .05, -.04 * fat), (.15 * side, -1, 0), .34, .055, 95 + side))
        o.put('weed' + sfx, g.map(f), RIGID('weed4' if side < 0 else 'weed5'), .9)
    g = Geo()
    q = np.linspace(0, 2 * math.pi * 3.4, 70)                                               # rope wound round the left forearm
    g.merge(rope(np.stack([.182 * np.sin(q), -.12 - .085 * q / 6.28, .182 * np.cos(q)], -1), .021, n=90))
    g.merge(rope([(.12, -.41, .14), (.17, -.50, .16), (.15, -.60, .22), (.20, -.68, .20)], .019))
    o.put('rope', g.map(J.at('elbowL')), RIGID('elbowL'), 1.0)
    g = Geo()                                                                               # a plank of the ship, grown into the right one
    q = np.array([[(x, y, z) for x in (-.135, -.06, .02, .09, .145)] for y, z in ((.10, 0), (-.05, .004), (-.20, -.004), (-.36, 0), (-.50, .006), (-.62, -.004))], float)
    q[0, :, 1] += (.05, -.03, .06, .01, -.04)
    q[-1, :, 1] += (-.02, .05, -.06, .03, -.05)
    pl = lambda V: np.stack([.218 + V[..., 2] + .10 * V[..., 1] * .4, V[..., 1], -V[..., 0]], -1)
    g.merge(cloth(pl(q), .045, 'plank', inner='full', hem=(1, 1, 1, 1), round_=.15, flip=True))
    g.merge(cups([(pl(np.array([.05, -.12, .0])) + [.0, 0, 0], (1, .1, 0), .040), (pl(np.array([-.05, -.20, .0])), (1, 0, .1), .030), (pl(np.array([.0, -.46, .0])), (1, 0, 0), .036)], seed=7))
    for y, z in ((-.02, .05), (-.54, -.06), (-.30, .09)):
        g.merge(rivet(Frame(pl(np.array([z, y, .0])) + [.002, 0, 0], np.array([1.0, 0, 0])), .017, .010, 'rust', 9))
    o.put('plank', g.map(J.at('elbowR')), RIGID('elbowR'), 1.0)
    # what is left of the legs
    b = np.linspace(math.pi, 3 * math.pi, 22, endpoint=False)
    for sfx, L in (('L', .30), ('R', .17)):
        f = J.at('leg' + sfx)
        rows = [np.stack([r * np.sin(b), np.full(22, y), z + r * np.cos(b)], -1) for y, r, z in ((.18, .185, .10), (.08, .190, .05), (-.06, .165, .01), (-.18 if L > .2 else -.12, .150, 0), (-L, .155, 0))]
        g = cloth(ragged(np.array([np.array(catmull(np.array(rows)[:, i], 14)) for i in range(22)]).transpose(1, 0, 2), 97, .09, .75), .014, 'trous', 'wet_in', wrap=True, inner=4, hem=(0, 0, 0, 1))
        if sfx == 'L':
            g.merge(tube([(0, -.16, 0), (0, -.30, 0), (0, -.40, -.01)], (.105, .085, .080), 'flesh', 14, 12, 0, 2))
            foot = egg('flesh', np.array([0, -.385, .060]), np.array([.088, .050, .165]), 18, 12)
            for i in range(5):
                foot.merge(egg('flesh', np.array([-.060 + .030 * i, -.392, .200 - .012 * abs(i - 1)]), np.array([.019, .022, .034]), 9, 7))
            g.merge(foot)
        else:
            g.merge(egg('flesh', np.array([0, -.13, 0]), np.array([.105, .070, .105]), 14, 10))
            for i in range(4):
                u = i * 1.6
                g.merge(rope([(.06 * math.sin(u), -.14, .06 * math.cos(u)), (.09 * math.sin(u), -.26, .09 * math.cos(u) - .04), (.12 * math.sin(u), -.35 - .02 * i, .10 * math.cos(u) - .10)], .015))
        o.put('leg' + sfx, g.map(f), RIGID('leg' + sfx), .9)
    if anchor:
        f = J.at('anchor')
        g = sweep([(0, .16, 0), (0, -.30, 0), (0, -.80, 0), (0, -1.16, 0)], (0, 0, 1), np.array(tube_profile(1.0, 10)) * [.060, .050], 'iron', scale=lambda t: (.90 + .30 * t,) * 2)
        u = np.linspace(R(-108), R(108), 41)                                                 # the arms and the flukes
        arc = np.stack([.440 * np.sin(u), -.76 - .440 * np.cos(u), 0 * u], -1)
        g.merge(sweep(arc, (0, 0, 1), np.array(tube_profile(1.0, 10)) * [.066, .056], 'iron', scale=lambda t: (.45 + .75 * math.sin(t * math.pi) ** .8,) * 2))
        for sx in (-1, 1):
            tip = np.array([sx * .420, -.62, 0])
            d = norm(np.array([-sx * .22, 1.0, 0]))
            w = np.cross(d, (0, 0, 1.0))
            P = np.array([[tip + d * (-.15 + .30 * v) + np.array([0, 0, 1.0]) * h * np.interp(v, [0, .35, 1], [.055, .120, .004]) - w * sx * .030 * (1 - h * h) * -1 for h in np.linspace(-1, 1, 7)] for v in np.linspace(0, 1, 9)])
            g.merge(cloth(P, .030, 'iron', inner='full', hem=(1, 1, 1, 1), flip=sx > 0))
        g.merge(sweep([(-.330, .055, 0), (0, .070, 0), (.330, .055, 0)], (0, 0, 1), np.array(tube_profile(.036, 9)), 'iron'))
        for sx in (-1, 1):
            g.merge(egg('iron', np.array([sx * .345, .055, 0]), np.full(3, .054), 12, 9))
        q = np.linspace(0, 2 * math.pi, 21)
        g.merge(sweep(np.stack([.085 * np.sin(q), .235 + .085 * np.cos(q), 0 * q], -1), (0, 0, 1), np.array(tube_profile(.021, 7)), 'iron', cap=False))
        g.merge(cups([((.055, -.42, .03), (1, 0, .5), .040), ((-.04, -.60, .05), (-.4, 0, 1), .034), ((.03, -1.17, .05), (.2, -.2, 1), .046), ((.24, -1.10, .05), (.3, -.4, 1), .034), ((-.25, -1.10, .05), (-.3, 0, 1), .040), ((-.05, -.86, -.03), (-1, 0, -.4), .032)], seed=4))
        for i, x in enumerate((-.38, -.12, .14, .36)):
            g.merge(weed((x, -1.14 + abs(x) * .6, .02), (.1 * x, -.4, -1), .28, .055, 100 + i))
        o.put('anchor', g.map(f), RIGID('anchor'), 1.0)
        q = np.linspace(0, 2 * math.pi * 2.7, 90)                                             # the chain climbs the arm to the reef on the back
        A = J.at('armR')
        c = chain(A(np.stack([.232 * np.sin(q), -.50 + .52 * q / q[-1], .232 * np.cos(q)], -1)), .056, .0165, 'iron')
        o.put('chain', c, shoulder, 1.0)
        c = chain(catmull([tor((.52, .26, .22)), tor((.44, .50, .08)), tor((.22, .66, -.06)), tor((-.06, .64, -.16)), tor((-.34, .44, -.20)), tor((-.50, .20, -.16))], 40), .060, .0175, 'iron')
        o.put('chain2', c, RIGID('torso'), 1.0)
    o.height = 1.41
    return o


# ------------------------------------------------------------------------------------------------ the thing from the deep

def _abyss_joints(m):
    t = dict(root=(None, (0, 0, 0), (0, 0, 0)), neck=('root', (0, .62, .5), (0, 0, 0)), lure=('neck', (0, .14, .2), (0, 0, 0)), bulb=('lure', (0, .38, .42), (0, 0, 0)))
    for i in range(3):
        t[f'plate{i}'] = ('root', (0, .8, -.4 + i * .32), (0, 0, 0))
        t[f'tent{i}'] = ('root', ((i - 1) * .16, .45, -.5), (0, 0, 0))
        t[f'tip{i}'] = (f'tent{i}', (0, 0, -.55), (0, 0, 0))
    for i, (s, z, front) in enumerate(((-1, .4, 1), (1, .4, 1), (-1, 0, 0), (1, 0, 0), (-1, -.4, 0), (1, -.4, 0))):
        t[f'hip{i}'] = ('root', (s * .3, .62, z), (0, 0, -s * .75))
        t[f'knee{i}'] = (f'hip{i}', (0, .75 if front else .62, 0), (0, 0, s * 1.15))
    for i in range(4):
        a = i / 4 * math.pi * 2 + math.pi / 4
        t[f'jaw{i}'] = ('neck', (math.cos(a) * .09, math.sin(a) * .08, .45), (0, 0, 0))
    return Pivots(t)


AB = _abyss_joints(False)


def shell_plate(c, w, h, d, mat, seed=0, spine=0.):
    """one plate of the back: a ridged dome whose hind edge lifts and splits"""
    rnd = np.random.default_rng(seed)
    v, u = np.linspace(0, 1, 17)[:, None], np.linspace(-1, 1, 25)[None]
    a = u * R(88)
    z = d * (.95 - 1.95 * v)
    r = np.sqrt(np.clip(1 - (1.02 * (v - .47) / .60) ** 2, .02, 1))
    rib = .030 * np.cos(u * 15) + .018 * np.sin(v * 22 + 2 * np.abs(u))
    k = r * (1 + rib)
    x, y = w * k * np.sin(a), h * k * np.cos(a) + .035 * v ** 2
    z = z - .05 * smooth(.75, 1, v) * (.5 + .5 * np.cos(u * 21 + rnd.uniform(0, 6))) + .02 * np.abs(u)
    P = np.asarray(c) + np.stack([x, y, np.broadcast_to(z, x.shape)], -1)
    g = cloth(P[:, ::-1], .024, mat, 'under', inner='full', hem=(1, 1, 1, 1))
    for i in range(9 if spine else 5):                                                      # small horns along the ridge
        uu, vv = rnd.uniform(-.75, .75), rnd.uniform(.35, .92)
        i_, j_ = int(vv * 16), int((uu + 1) / 2 * 24)
        p = P[i_, j_]
        n = norm((p - np.asarray(c)) * [1, 1.6, .3] + [0, .02, -.04])
        L = rnd.uniform(.04, .08)
        g.merge(sweep([p - n * .01, p + n * L * .6, p + n * L + [0, 0, -.02]], (0, 0, 1), np.array(tube_profile(L * .32, 6)), mat, scale=lambda t: (1 - .92 * t,) * 2))
    if spine:
        p = P[8, 12]
        q = catmull([p - [0, .03, 0], p + [0, spine * .45, -.02], p + [.02, spine, -.10]], 10)
        g.merge(sweep(q, (0, 0, 1), [(r_ * math.cos(b), r_ * math.sin(b)) for b in np.linspace(0, 2 * math.pi, 10, endpoint=False) for r_ in (.064 if int(round(b / .628)) % 2 else .050,)], mat, scale=lambda t: (1 - .95 * t,) * 2))
    return g


def leg_part(f, L, r0, r1, mat, seed=0, claw=0., down=True, blade=.35):
    """a segment of a crab's leg: ridged, thickest near its upper end, spines along the back"""
    s = -1 if down else 1
    n = 10
    b = np.linspace(0, 2 * math.pi, n, endpoint=False)
    t = np.linspace(0, 1, 15)
    rr = np.interp(t, [0, .10, .30, .92, 1], [r0 * .72, r0, r0 * 1.12, r1 * 1.05, r1 * .80])
    prof = 1 + blade * np.exp(-((np.angle(np.exp(1j * (b - math.pi / 2)))) / .5) ** 2)
    rows = [np.stack([q * prof * np.cos(b), np.full(n, s * L * x), q * 1.05 * prof * np.sin(b)], -1) for x, q in zip(t, rr)]
    P = np.array(rows)
    g = cloth(P if down else P[:, ::-1], .004, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
    rnd = np.random.default_rng(seed)
    for x in np.arange(.16, .92, .15):                                                      # spines
        q = float(np.interp(x, t, rr))
        p = np.array([0, s * L * x, q * 1.05 * (1 + blade) * .9])
        h = q * rnd.uniform(.9, 1.6)
        g.merge(sweep([p, p + [0, s * h * .35, h * .7], p + [0, s * h * .9, h]], (1, 0, 0), np.array(tube_profile(q * .30, 5)), mat, scale=lambda t: (1 - .93 * t,) * 2))
    if claw:
        q = catmull([(0, -L * .97, 0), (0, -L - claw * .45, .022), (0, -L - claw, -.006)], 9)
        g.merge(sweep(q, (0, 0, 1), np.array(tube_profile(1.0, 8)) * [r1 * .85, r1 * 1.15], 'claw', scale=lambda t: (1 - .94 * t ** 1.3,) * 2))
    return g.map(f)


def abyss(mutant=False):
    sea_stuff()
    if mutant:
        MA.TABLE['chitin'] = (0x54366a, 0x33213f, 0x9a70b0, None, .34, 0, .45, 'leather')
        MA.TABLE['hide'] = (0x46324f, 0x2b1f33, 0x7c5d86, None, .42, 0, .50, 'leather')
        MA.TABLE['under'] = (0x2a1a30, 0x1a1020, 0x4a3254, None, .5, 0, .2, 'leather')
        MA.TABLE['gum'] = (0x8a3a66, 0x5c2444, 0xb8628e, None, .30, 0, .2, 'leather')
    else:
        MA.TABLE['chitin'] = (0x355257, 0x1f3236, 0x7a9c98, None, .34, 0, .45, 'leather')
        MA.TABLE['hide'] = (0x2f474a, 0x1c2c2f, 0x5f8280, None, .42, 0, .50, 'leather')
        MA.TABLE['under'] = (0x16211f, 0x0e1615, 0x2c403c, None, .5, 0, .2, 'leather')
        MA.TABLE['gum'] = (0x7a4650, 0x522c36, 0xa8707a, None, .30, 0, .2, 'leather')
    MA.TABLE['claw'] = (0xc4bd9c, 0x8c8262, 0xe8e2c8, None, .40, 0, .15, 'leather')
    MA.TABLE['flesh'] = (0xa2aea4, 0x6e7c72, 0xccd4c4, None, .46, 0, .35, 'leather')
    MA.TABLE['nail'] = (0x4a4a3c, 0x33342a, 0x77775f, None, .5, 0, 0, 'skin')
    dye('stripe', 0xb8b4a6, .90, edge=1.15)
    dye('stripe2', 0x3e4c62, .90)
    o = Foe()
    J = AB
    J.dress(o)
    pt = J.pt
    # the body, hung low between the legs; under the shell there are still a man's ribs
    c = np.array([0, .60, -.05])

    def hull(P):
        P = P.copy()
        x, y, z = P[..., 0], P[..., 1] - c[1], P[..., 2] - c[2]
        low = smooth(.05, -.15, y)
        P[..., 0] = x * (1 - .16 * smooth(.1, .5, np.abs(z)) + .040 * low * np.sin(z * 46))
        P[..., 1] -= .022 * low * np.cos(z * 46 + 2 * np.abs(x))
        return P
    g = egg('hide', c, np.array([.415, .260, .560]), 52, 44, hull)
    for i in range(6):
        z = -.36 + .115 * i
        for sx in (-1, 1):
            u = np.linspace(R(8), R(82), 9)
            k = math.sqrt(max(.1, 1 - (z / .56) ** 2))
            q = np.stack([sx * .425 * k * np.sin(u), c[1] - .285 * k * np.cos(u), c[2] + z + .03 * np.sin(u)], -1)
            g.merge(sweep(q, (0, -1, 0), np.array(tube_profile(1.0, 7)) * [.021, .015], 'bone', scale=lambda t: (1 - .35 * t,) * 2))
    for i in range(9):
        g.merge(egg('bone', c + [0, -.275 * math.sqrt(1 - ((-.40 + .10 * i) / .60) ** 2), -.40 + .10 * i], np.array([.034, .026, .040]), 9, 7))
    o.put('hull', g, RIGID('root'), 1.1)
    for i in range(3):
        k = 1.12 if mutant else 1.0
        o.put(f'plate{i}', shell_plate(pt(f'plate{i}', (0, -.055 + .012 * (i == 1), 0)), (.44, .47, .40)[i] * k, (.17, .20, .165)[i] * k, .27, 'chitin', i, .46 if mutant else 0), RIGID(f'plate{i}'), 1.0)
    g = cups([((.30, .80, -.42), (.8, .7, -.2), .045), ((.36, .74, -.32), (1, .5, 0), .034), ((-.34, .78, .10), (-.9, .6, 0), .040), ((-.38, .70, .20), (-1, .3, .2), .032), ((-.30, .84, .02), (-.7, .9, 0), .028), ((.33, .78, .26), (.8, .6, .3), .036)], seed=3)
    for i, (x, z) in enumerate(((-.38, -.30), (.40, -.05), (-.40, .02), (.36, .30), (.30, -.48), (-.28, .34))):
        g.merge(weed((x, .66, z), (x * .6, -1, -.2), .34, .06, 110 + i))
    o.put('growth', g, RIGID('root'), .9)
    # six legs: one of them is a sailor's arm
    for i in range(6):
        s, front, human = (-1 if i % 2 == 0 else 1), i < 2, i == 4
        H, K = J.at(f'hip{i}'), J.at(f'knee{i}')
        up, lo = (.75, 1.2) if front else (.62, 1.05)
        rule = along([H((0, -.02, 0)), H((0, up, 0)), K((0, -lo - .2, 0))], [f'hip{i}', f'knee{i}'], .045)
        if not human:
            r = .082 if front else .066
            g = leg_part(H, up, r, r * .74, 'chitin', 120 + i, 0, False)
            g.merge(leg_part(K, lo, r * .86, r * .40, 'chitin', 130 + i, .23))
            g.merge(egg('hide', H((0, 0, 0)), np.full(3, r * 1.55), 14, 10))
            g.merge(egg('hide', K((0, 0, 0)), np.full(3, r * .98), 12, 9))
            o.put(f'leg{i}', g, rule, 1.0)
            continue
        n = 20
        b = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
        g = Geo()
        rows = np.array([np.stack([q * (1 + .06 * np.sin(4 * b + 9 * t) + .05 * math.sin(30 * t)) * np.sin(b), np.full(n, y), q * (1 + .06 * np.sin(4 * b + 9 * t)) * np.cos(b)], -1)
                         for t, y, q in zip(np.linspace(0, 1, 21), np.linspace(-.04, up + .02, 21), np.interp(np.linspace(0, 1, 21), [0, .3, 1], [.105, .088, .082]))])
        for k in range(0, 20, 2):
            g.merge(cloth(rows[k:k + 3, ::-1], .010, 'stripe' if k % 4 == 0 else 'stripe2', wrap=True, inner=None, hem=(0, 0, 0, 0)).map(H))
        g.merge(egg('stripe2', K((0, .004, 0)), np.array([.090, .088, .090]), 16, 12))        # the elbow in its sleeve
        cuff = np.array([np.stack([q * np.sin(b), np.full(n, y), q * np.cos(b)], -1) for y, q in ((.06, .070), (.0, .085), (-.08, .080), (-.17, .082))])
        g.merge(cloth(ragged(np.array([catmull(cuff[:, k], 10) for k in range(n)]).transpose(1, 0, 2), 77, .10, .6), .010, 'stripe', wrap=True, inner=3, hem=(0, 0, 0, 1)).map(K))
        o.put('sleeve', g, rule, .9)
        g = tube([K((0, .02, 0)), K((0, -.20, .006)), K((0, -.48, 0)), K((0, -.78, .004)), K((0, -lo + .07, 0))], (.058, .062, .052, .036, .034), 'flesh', 14, 26, .05, 3)
        W_ = J.M[f'knee{i}'][:3, :3].T
        dn, fw = W_ @ np.array([0, -1.0, 0]), W_ @ norm(np.array([-.55, 0, .85]))
        sd = np.cross(dn, fw)
        w0 = np.array([0, -lo + .06, 0])
        g.merge(egg('flesh', K(w0 + dn * .035 + fw * .045), np.array([.068, .036, .076]), 14, 10))
        for k, (a_, L) in enumerate(((-66, .145), (-26, .215), (-7, .235), (13, .222), (35, .180))):      # the palm on the floor, fingers spread
            d = fw * math.cos(R(a_)) + sd * math.sin(R(a_))
            p = w0 + dn * .034 + d * .074
            q = [p, p + d * L * .45 - dn * .030, p + d * L * .85 + dn * .012, p + d * L + dn * .030]
            g.merge(sweep(K(catmull(q, 11)), (0, 1, 0), np.array(tube_profile(.0205, 8)), 'flesh', scale=lambda t: (1 - .38 * t,) * 2))
            g.merge(egg('nail', K(q[-1] - dn * .006), np.array([.014, .010, .014]), 7, 5))
        o.put('human', g, rule, 1.0)
    # tentacles that drag behind
    for i in range(3):
        f = J.at(f'tent{i}')
        x = (i - 1) * .03
        path = catmull([(0, .02, .10), (x, 0, -.12), (x * 2, .02, -.36), (x, -.02, -.60), (-x, .03, -.86), (x, .06, -1.12)], 26)
        g = sweep(path, (0, 1, 0), np.array(tube_profile(1.0, 11)) * [.074, .066], 'hide', scale=lambda t: (max(.05, (1 - t) ** .8 * (1 + .05 * math.sin(40 * t))),) * 2)
        for k in range(11):                                                                 # suckers
            t = .10 + .075 * k
            p = np.array([np.interp(t, np.linspace(0, 1, 26), path[:, q]) for q in range(3)])
            r = .066 * (1 - t) ** .8
            for sx in (-1, 1):
                g.merge(egg('gum', p + [sx * r * .45, -r * .90, 0], np.array([1, .6, 1]) * r * .36, 8, 6))
        o.put(f'tent{i}', g.map(f), along([f((0, 0, .1)), f((0, 0, -.55)), f((0, 0, -1.15))], [f'tent{i}', f'tip{i}'], .09), .9)
    # a neck of rings, a head that is all mouth
    f = J.at('neck')
    g = Geo()
    for i in range(7):
        z = -.20 + .072 * i
        r = np.interp(i, [0, 3, 6], [.205, .158, .150])
        a = np.linspace(math.pi, 3 * math.pi, 26, endpoint=False)
        rows = np.array([np.stack([r * k * np.sin(a), r * .92 * k * np.cos(a), np.full(26, z + dz)], -1) for k, dz in ((.70, .050), (.96, .040), (1.04, .012), (1.0, -.020), (.72, -.040))])
        g.merge(cloth(rows, .01, 'chitin' if i % 2 else 'hide', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    hc, hr = np.array([0, .015, .315]), np.array([.180, .165, .185])

    def head(P):
        P = P.copy()
        x, y, z = (P[..., 0]) / hr[0], (P[..., 1] - hc[1]) / hr[1], (P[..., 2] - hc[2]) / hr[2]
        k = smooth(.1, .8, z)
        P[..., 2] -= hr[2] * .85 * k * np.exp(-((x / .52) ** 2 + ((y + .10) / .52) ** 2))        # the hole
        P[..., 1] += hr[1] * .10 * np.sin(x * 9) * smooth(.2, .9, y)
        return P
    g.merge(egg('hide', hc, hr, 44, 32, head))
    g.merge(egg('maw', np.array([0, 0, .36]), np.array([.092, .086, .060]), 18, 12))
    for ring_, (rr, z, n, h) in enumerate(((.100, .455, 17, .042), (.072, .425, 13, .036))):   # rings of teeth
        for a in np.linspace(0, 2 * math.pi, n, endpoint=False) + ring_ * .2:
            p = np.array([rr * math.cos(a), rr * .95 * math.sin(a) - .005, z])
            d = norm(np.array([-math.cos(a) * .75, -math.sin(a) * .75, .55]))
            g.merge(sweep([p - d * .012, p + d * h], (0, 0, 1), np.array(tube_profile(h * .20, 5)), 'claw', scale=lambda t: (1 - .90 * t,) * 2))
    o.put('head', g.map(f), RIGID('neck'), 1.2)
    for i in range(4):                                                                      # four petals
        a = i / 4 * math.pi * 2 + math.pi / 4
        er, es = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        v, u = np.linspace(0, 1, 13)[:, None], np.linspace(-1, 1, 9)[None]
        w = .098 * np.sin(np.clip(.22 + .78 * v, 0, 1) * math.pi) ** .60
        out = .050 * np.sin(v * math.pi) - .030 * v - .030 * (u ** 2) * (1 - v * .5)
        P = er * (.018 + out)[..., None] + es * (u * w)[..., None] + np.array([0, 0, 1.0]) * (-.05 + .34 * v + 0 * u)[..., None]
        g = cloth(P, .024, 'chitin', 'gum', inner='full', hem=(1, 1, 1, 1), flip=True)
        for k, x in enumerate(np.linspace(.22, .95, 7)):                                     # teeth down both edges
            for sx in (-1, 1):
                q = np.array([np.interp(x, np.linspace(0, 1, 13), P[:, 0 if sx < 0 else -1, d]) for d in range(3)]) - er * .012
                d = norm(-er * .9 - es * sx * .35 + np.array([0, 0, .25]))
                g.merge(sweep([q, q + d * .042], (0, 0, 1), np.array(tube_profile(.0085, 5)), 'claw', scale=lambda t: (1 - .9 * t,) * 2))
        o.put(f'jaw{i}', g.map(J.at(f'jaw{i}')), RIGID(f'jaw{i}'), 1.0)
    f = J.at('lure')
    q = catmull([(0, -.03, -.02), (0, .16, -.02), (.01, .32, .06), (0, .40, .22), (0, .38, .42)], 24)
    g = sweep(q, (1, 0, 0), np.array(tube_profile(1.0, 8)) * [.026, .024], 'hide', scale=lambda t: (1 - .55 * t + .06 * math.sin(50 * t),) * 2)
    o.put('lure', g.map(f), RIGID('lure'), 1.0)
    f = J.at('bulb')
    br = .062 + .02 * mutant
    g = tube([(0, .01, 0), (.006, -.06, .004), (0, -.17 + br * .6, 0)], (.012, .009, .016), 'hide', 7, 10, 0, 2)
    for k in range(5):
        a = k * 1.257
        g.merge(sweep(catmull([(br * .8 * math.cos(a), -.17 - br * .5, br * .8 * math.sin(a)), (br * 1.0 * math.cos(a), -.17 - br * 1.5, br * 1.0 * math.sin(a)), (br * .6 * math.cos(a), -.17 - br * 2.3, br * .6 * math.sin(a))], 8), (0, 0, 1), np.array(tube_profile(.007, 5)), 'hide', scale=lambda t: (1 - .8 * t,) * 2))
    o.put('bulb', g.map(f), RIGID('bulb'), 1.0)
    # what glows
    g = egg('eye', f(np.array([0, -.17, 0])), np.full(3, br), 26, 18)
    nk = J.at('neck')
    for x, y, r in ((.105, .085, .044), (-.090, .105, .032), (.035, .150, .027), (-.142, .040, .022), (.150, .010, .022), (-.030, .165, .019), (.075, .150, .016), (-.075, .060, .015)):
        zz = hc[2] + hr[2] * math.sqrt(max(.05, 1 - (x / hr[0]) ** 2 - ((y - hc[1]) / hr[1]) ** 2)) * .93
        g.merge(egg('eye', nk(np.array([x, y, zz])), np.full(3, r), 12, 8))
    if mutant:                                                                              # coral that burns in its back
        rnd = np.random.default_rng(5)

        def twig(p, d, L, r, depth):
            e = p + d * L
            m = p + d * L * .5 + rnd.uniform(-.02, .02, 3)
            g.merge(sweep(catmull([p, m, e], 7), (0, 0, 1), np.array(tube_profile(r, 6)), 'eye', scale=lambda t: (1 - .35 * t,) * 2))
            if depth:
                for _ in range(2):
                    twig(e, norm(d + rnd.uniform(-.75, .75, 3) + [0, .25, 0]), L * .66, r * .66, depth - 1)
        for p, L in (((-.27, .84, -.22), .16), ((.22, .88, .06), .19), ((.06, .90, -.50), .20), ((-.16, .88, .20), .13)):
            twig(np.array(p), norm(np.array([p[0] * .9, 1.0, -.15])), L, .026, 2)
    o.glow = dict(geo=g, rule=lambda p, P: {'bulb': 1.0} if np.linalg.norm(p - f(np.array([0, -.17, 0]))) < br * 1.2 else {'neck': 1.0} if p[2] > .62 else {'root': 1.0})
    o.height = 1.24
    return o


# ------------------------------------------------------------------------------------------------ the captain who wants to go home

CP = Pivots(dict(
    root=(None, (0, 0, 0), (0, 0, 0)), waist=('root', (0, 1.95, 0), (0, 0, 0)), chest=('waist', (0, .70, 0), (0, 0, 0)), neck=('chest', (0, .72, .02), (0, 0, 0)), head=('neck', (0, .22, .02), (0, 0, 0)),
    armL=('chest', (-.80, .42, .04), (0, 0, 0)), elbowL=('armL', (-.10, -.74, 0), (0, 0, 0)), handL=('elbowL', (-.03, -.62, .04), (0, 0, 0)),
    armR=('chest', (.80, .42, .04), (0, 0, 0)), elbowR=('armR', (.10, -.74, 0), (0, 0, 0)), handR=('elbowR', (.03, -.62, .04), (0, 0, 0)), trail=('handR', (0, -.06, .02), (0, 0, 0)),
    skFL=('root', (-.42, 1.85, .30), (0, 0, 0)), skFR=('root', (.42, 1.85, .30), (0, 0, 0)), skBL=('root', (-.42, 1.85, -.36), (0, 0, 0)), skBR=('root', (.42, 1.85, -.36), (0, 0, 0)),
    sail0=('chest', (-.55, .55, -.52), (0, 0, 0)), sail1=('chest', (0, .60, -.58), (0, 0, 0)), sail2=('chest', (.55, .55, -.52), (0, 0, 0)),
    tip0=('sail0', (-.06, -1.35, -.12), (0, 0, 0)), tip1=('sail1', (0, -1.40, -.14), (0, 0, 0)), tip2=('sail2', (.06, -1.35, -.12), (0, 0, 0)), mist=('root', (0, 1.0, 0), (0, 0, 0))))


def captain():
    sea_stuff()
    MA.FADE.update(coat_c=(0x16282f, .85, .85), sail=(0x5f6a58, .70, .80), cape=(0x1a2c30, .20, .6))
    dye('coat_c', 0x2a4658, .78, edge=1.6)
    dye('coat_ci', 0x101a22)
    dye('cape', 0x1f3a4c, .82, edge=1.7)
    dye('vest', 0x5a3a34, .85, edge=1.4)
    dye('sail', 0xb4a98e, .95, edge=1.15)
    dye('hat', 0x33241f, .80, edge=1.6)
    MA.TABLE['gilt'] = (0x9c8248, 0x5f5a3c, 0xd0b878, None, .46, 1, .45, 'metal')
    MA.TABLE['void'] = (0x0b1016, 0x070a0e, 0x1c2630, None, .55, 0, .1, 'skin')
    MA.TABLE['flesh'] = (0x7f9ea6, 0x4c666e, 0xb8ced2, None, .48, 0, .35, 'leather')
    MA.TABLE['nail'] = (0x3a4448, 0x283034, 0x6a767a, None, .5, 0, 0, 'skin')
    MA.TABLE['mist'] = (0x8fb0bc, 0x5f8290, 0xd4e8ee, None, .55, 0, .05, 'skin')
    o = Foe()
    J = CP
    J.dress(o)
    pt = J.pt

    def trunk(p, P=None):                                                                   # pelvis, chest, and four skirts below
        y = p[1]
        w = {'chest': float(smooth(2.30, 2.75, y))}
        w['waist'] = (1 - w['chest']) * float(smooth(1.60, 1.95, y))
        low = 1 - w['chest'] - w['waist']
        if low > 0:
            hold = low * float(smooth(1.10, 1.75, y)) * .8
            w['root'] = hold
            low -= hold
            r_, b_ = float(smooth(-.35, .35, p[0])), float(smooth(.35, -.35, p[2]))
            for n, k in (('skFR', r_ * (1 - b_)), ('skFL', (1 - r_) * (1 - b_)), ('skBR', r_ * b_), ('skBL', (1 - r_) * b_)):
                w[n] = low * k
        return w
    # waistcoat over a hollow that ends in mist
    a = np.linspace(R(-84), R(84), 41)
    rows = []
    for t in np.linspace(0, 1, 26):
        y = 3.16 - 1.42 * t
        w, d = np.interp(t, [0, .15, .45, .75, 1], [.36, .60, .58, .55, .60]), np.interp(t, [0, .15, .45, .75, 1], [.27, .38, .42, .43, .46])
        rows.append(np.stack([w * np.sin(a), np.full(41, y) - .16 * smooth(.8, 1, t) * np.exp(-((np.abs(a) - .28) / .16) ** 2), d * np.cos(a) + .01 * np.exp(-(a / .10) ** 2)], -1))
    P = np.array(rows)
    g = cloth(P, .016, 'vest', inner=4, hem=(0, 0, 1, 1))
    N = grid_normals(P)
    for i in range(3, 24, 3):
        g.merge(rivet(Frame(P[i, 20] + N[i, 20] * .004, N[i, 20]), .034, .018, 'gilt', 13))
    g.merge(ring([(3.20, .10, .08, 0), (3.10, .48, .28, 0), (2.4, .50, .36, 0), (1.7, .50, .38, 0), (1.15, .42, .36, 0), (.95, .10, .10, 0)], 'void', 30, inner=None, hem=(0, 0, 0, 0)))
    o.put('vest', g, trunk, .8)
    # the great coat: open down the front, its skirts wide and torn, wet to the waist
    n = 91
    rows = []
    for t in np.linspace(0, 1, 44):
        y = 3.24 - 3.10 * t
        gap = np.interp(t, [0, .06, .35, .55, 1], [R(58), R(34), R(24), R(26), R(40)])
        a = np.linspace(gap, 2 * math.pi - gap, n)
        w = np.interp(t, [0, .04, .09, .20, .38, .46, .65, .85, 1], [.40, .66, .80, .74, .63, .64, .84, 1.03, 1.16])
        d = np.interp(t, [0, .04, .09, .20, .38, .46, .65, .85, 1], [.32, .42, .48, .50, .47, .50, .70, .90, 1.04])
        low = smooth(.44, .75, t)
        f = 1 + low * (.060 * np.cos(9 * a + 1.2) + .022 * np.cos(21 * a + 5 * t))
        rows.append(np.stack([w * f * np.sin(a), np.full(n, y), d * f * np.cos(a) - .10 * low * smooth(.3, 1, -np.cos(a))], -1))
    P = ragged(np.array(rows), 201, .55, .62)
    P[..., 1] = np.maximum(P[..., 1], .05)
    g = cloth(P, .030, 'coat_c', 'coat_ci', inner='full', hem=(1, 1, 0, 1))
    N = grid_normals(P)
    for i in range(6, 21, 3):                                                               # tarnished buttons and loops of braid
        for j, s_ in ((3, 1), (-4, -1)):
            g.merge(rivet(Frame(P[i, j] + N[i, j] * .006, N[i, j]), .038, .020, 'gilt', 13))
            q = np.array([P[i, j + s_ * k] + N[i, j + s_ * k] * .010 for k in range(0, 9)])
            g.merge(sweep(q, N[i, j], np.array(strap_profile(.030, .010)), 'gilt'))
    o.put('coat', g, trunk, 1.0)
    g = Geo()                                                                               # belt, baldric, the buckle
    b = np.linspace(0, 2 * math.pi, 49)
    q = np.stack([.675 * np.sin(b), 1.93 + .035 * np.cos(b), .540 * np.cos(b)], -1)
    g.merge(sweep(q, np.stack([np.sin(b), 0 * b, np.cos(b)], -1), np.array(strap_profile(.115, .022)), 'leather', cap=False))
    g.merge(sweep(np.array([[-.085, 2.045, .568], [.085, 2.045, .568], [.085, 1.885, .568], [-.085, 1.885, .568], [-.085, 2.045, .568]]), (0, 0, 1), np.array(tube_profile(.017, 7)), 'gilt'))
    q = catmull([(-.60, 3.08, -.10), (-.40, 2.92, .40), (.0, 2.48, .50), (.42, 2.10, .44), (.66, 1.98, .08), (.45, 2.20, -.44), (-.10, 2.75, -.52), (-.60, 3.08, -.10)], 60)
    out = norm(q * [1, 0, 1.3])
    g.merge(sweep(q + out * .035, out, np.array(strap_profile(.10, .022)), 'leather', cap=False))
    o.put('belt', g, trunk, 1.0)
    # the shoulder cape, epaulettes, a reef growing on them
    n = 70
    rows = []
    for t in np.linspace(0, 1, 20):
        gap = np.interp(t, [0, 1], [R(42), R(58)])
        a = np.linspace(gap, 2 * math.pi - gap, n)
        w, d = np.interp(t, [0, .12, .35, 1], [.42, .74, 1.00, 1.06]), np.interp(t, [0, .12, .35, 1], [.34, .46, .56, .66])
        y = np.interp(t, [0, .12, .35, 1], [3.32, 3.25, 3.08, 2.62])
        f = 1 + smooth(.3, 1, t) * (.040 * np.cos(11 * a) + .015 * np.cos(25 * a))
        rows.append(np.stack([w * f * np.sin(a), y + .05 * np.cos(2 * a) * t, d * f * np.cos(a)], -1))
    CAPE = ragged(np.array(rows), 203, .20, .60)

    def yoke(p, P=None):
        k = float(smooth(.55, 1.05, abs(p[0]))) * .55
        return {'chest': 1 - k, 'armR' if p[0] > 0 else 'armL': k}
    g = cloth(CAPE, .026, 'cape', 'coat_ci', inner='full', hem=(1, 1, 0, 1))
    N = grid_normals(CAPE)
    rnd = np.random.default_rng(11)
    pts = []
    for _ in range(400):
        i, j = int(rnd.uniform(2, 13)), int(rnd.uniform(3, n - 3))
        p, k = CAPE[i, j], rnd.uniform(.035, .085)
        if abs(p[0]) > .30 and len(pts) < 26 and all(np.linalg.norm(p - q_[0]) > (k + q_[2]) * 1.0 for q_ in pts):
            pts.append((p, N[i, j], k))
    g.merge(cups(pts, seed=9))
    o.put('cape', g, yoke, 1.0)
    g = Geo()
    for sx in (-1, 1):
        c = np.array([sx * .84, 3.235, .02])
        rows = [c + np.stack([k * .235 * np.sin(np.linspace(math.pi, 3 * math.pi, 26, endpoint=False)), np.full(26, h), k * .200 * np.cos(np.linspace(math.pi, 3 * math.pi, 26, endpoint=False))], -1) @ _rot(0, 0, -sx * .30).T for k, h in ((.05, .055), (.5, .052), (.88, .040), (1.0, .015), (1.0, -.02))]
        g.merge(cloth(np.array(rows), .020, 'gilt', wrap=True, inner=2, hem=(0, 0, 0, 1)))
        for i in range(22):                                                                 # the fringe, half of it gone
            if (i * 7) % 11 in (2, 5):
                continue
            u = R(-105 + 210 * i / 21)
            p = c + np.array([sx * .232 * math.cos(u), -.015, .197 * math.sin(u)]) @ _rot(0, 0, -sx * .30).T
            L = rnd.uniform(.09, .17)
            g.merge(sweep([p, p + [sx * .02, -L * .5, 0], p + [sx * .022, -L, 0]], (0, 0, 1), np.array(tube_profile(.0125, 6)), 'gilt'))
    o.put('epaulettes', g, yoke, 1.0)
    # the frames of his ship have grown through his back
    g = Geo()
    for sx in (-1, 1):
        for i, (path, w, L) in enumerate((([(.26, 2.55, -.42), (.62, 2.98, -.60), (1.02, 3.42, -.52), (1.22, 3.92, -.36), (1.16, 4.34, -.20)], .150, 1.0),
                                          ([(.24, 2.30, -.42), (.74, 2.60, -.74), (1.22, 3.02, -.78), (1.48, 3.52, -.62), (1.50, 3.94, -.46)], .135, .92 if sx > 0 else .66),
                                          ([(.20, 2.05, -.40), (.76, 2.22, -.80), (1.24, 2.56, -.96), (1.56, 2.98, -.88)], .118, .80 if sx > 0 else 1.0))):
            q = catmull(np.array(path) * [sx, 1, 1], 24)
            m = max(8, int(24 * L))
            q = q[:m]
            out = norm(q * [1, 0, 1] + [0, 0, .2])
            prof = np.array([(-.5, -.42), (.5, -.42), (.5, .36), (.42, .42), (-.42, .42), (-.5, .36)]) * w
            g.merge(sweep(q, out, prof, 'plank', scale=lambda t: (1 - .22 * t,) * 2))
            d = norm(q[-1] - q[-2])
            for k in range(5):                                                              # splinters
                off = norm(np.cross(d, [math.sin(k * 1.3), .3, math.cos(k * 1.3)])) * w * .26
                g.merge(sweep([q[-1] + off - d * .05, q[-1] + off * 1.05 + d * rnd.uniform(.08, .22)], (0, 0, 1), np.array(tube_profile(w * .20, 4)), 'plank', scale=lambda t: (1 - .95 * t,) * 2))
            for k in (.35, .62, .85):
                p = q[int(k * (m - 1))]
                g.merge(rivet(Frame(p + out[int(k * (m - 1))] * w * .42, out[int(k * (m - 1))]), .024, .016, 'rust', 9))
            g.merge(cups([(q[int(k * (m - 1))] + out[int(k * (m - 1))] * w * .42 + [0, rnd.uniform(-.03, .03), 0], out[int(k * (m - 1))], rnd.uniform(.030, .052)) for k in (.28, .46, .54, .72)], seed=20 + i))
            if i < 2:
                g.merge(weed(q[int(.7 * m)] - out[0] * .02, (sx * .1, -1, .1), .46 + .1 * i, .085, 140 + i + 3 * sx))
    g.merge(rope([(1.20, 3.98, -.34), (.84, 3.62, -.62), (0, 3.44, -.72), (-.84, 3.62, -.62), (-1.20, 3.98, -.34)], .026))
    o.put('frames', g, RIGID('chest'), 1.0)
    # the head: black, no face, sunk between a high collar and the hat
    g = skull_face((0, 3.66, .06), (.290, .345, .300), 'void', (.112, .05), .55)
    g.merge(tube([(0, 3.10, -.02), (0, 3.30, .0), (0, 3.50, .03)], (.24, .17, .18), 'void', 16, 10, 0, 2))
    o.put('head', g, lambda p, P: (lambda k: {'head': k, 'neck': 1 - k})(float(smooth(3.30, 3.48, p[1]))), .8)
    a = np.linspace(R(52), R(308), 47)
    C = np.array([np.stack([(.34 + .12 * t) * np.sin(a), 3.20 + (.46 - .10 * np.cos(a)) * t + .020 * np.sin(9 * a) * t, .0 + (.28 + .13 * t) * np.cos(a)], -1) for t in np.linspace(1, 0, 9)])
    g = cloth(C, .028, 'coat_c', 'coat_ci', inner='full', hem=(1, 1, 1, 0))
    g.merge(sweep(C[0] + [0, .004, 0], (0, 1, 0), np.array(tube_profile(.017, 7)), 'gilt'))
    o.put('collar', g, RIGID('chest'), 1.0)
    a = np.linspace(math.pi, 3 * math.pi, 72, endpoint=False)
    c3 = ((1 + np.cos(3 * a)) / 2) ** 1.4                                                   # three corners, one to the front
    hz, hy = .03, 3.90
    rows = []
    for y, k in ((.330, .02), (.325, .35), (.290, .66), (.200, .84), (.080, .94), (.0, 1.0)):   # crown
        rows.append(np.stack([.355 * k * np.sin(a), np.full(72, hy + y), hz + .365 * k * np.cos(a)], -1))
    for v in np.linspace(.12, 1, 11):                                                       # brim: turned up between the corners
        Rr = .36 + (.115 + .43 * c3) * v
        y = hy - .020 + (.330 * (1 - c3) + .06 * c3) * v ** 1.6 + .012 * np.sin(13 * a) * v
        rows.append(np.stack([Rr * np.sin(a), y, hz + Rr * np.cos(a)], -1))
    P = np.array(rows)
    g = cloth(P, .026, 'hat', wrap=True, inner=4, hem=(0, 0, 0, 1))
    g.merge(sweep(np.vstack([P[-1], P[-1][:1]]) + [0, .006, 0], (0, 1, 0), np.array(tube_profile(.021, 7)), 'gilt', cap=False))
    g.merge(cups([(P[9, j] , norm(P[9, j] - [0, 3.8, 0]), k) for j, k in ((6, .05), (9, .036), (30, .055), (34, .038), (52, .046), (56, .032))], seed=12))
    g.merge(weed(P[12, 20], (-.5, -1, .1), .5, .085, 151))
    g.merge(weed(P[12, 44], (.3, -1, -.2), .44, .075, 152))
    tilt = _rot(.05, 0, -.10)
    o.put('hat', g.map(lambda V: (V - [0, 3.9, .03]) @ tilt.T + [0, 3.84, .03]), RIGID('head'), 1.0)
    g = Geo()                                                                               # weed instead of hair and beard
    for i in range(26):
        u = R(rnd.uniform(62, 298))
        p = np.array([.285 * math.sin(u), 3.80 + rnd.uniform(-.1, .06), .06 + .285 * math.cos(u)])
        g.merge(weed(p, norm(np.array([math.sin(u) * .25, -1, math.cos(u) * .2])), rnd.uniform(.42, .85), rnd.uniform(.07, .11), 160 + i))
    for i in range(9):
        x = -.16 + .04 * i
        g.merge(weed((x, 3.40 - .02 * abs(i - 4), .27 - abs(x) * .3), (x * .5, -1, .12), rnd.uniform(.34, .62), .075, 190 + i))
    o.put('mane', g, lambda p, P: (lambda k: {'head': k, 'chest': 1 - k})(float(smooth(3.05, 3.55, p[1]))), .9)
    # arms
    b = np.linspace(math.pi, 3 * math.pi, 32, endpoint=False)
    for sfx, sx in (('L', -1), ('R', 1)):
        A_, E_, H_ = pt('arm' + sfx), pt('elbow' + sfx), pt('hand' + sfx)
        rule = along([A_ + [0, .1, 0], E_, H_, H_ + [0, -.3, 0]], ['arm' + sfx, 'elbow' + sfx, 'hand' + sfx], .12)
        q = catmull([A_ + [-sx * .16, .14, 0], A_ + [0, -.02, 0], (A_ + E_) / 2, E_, (E_ + H_) / 2, H_ + [0, .10, 0]], 34)
        t = np.linspace(0, 1, 34)
        rr = np.interp(t, [0, .15, .4, .62, .85, 1], [.17, .235, .215, .190, .205, .235])
        T_ = norm(np.gradient(q, axis=0))
        s_ = norm(np.cross(T_, (0, 0, 1.0)))
        u_ = np.cross(s_, T_)
        fold = 1 + (.045 * np.sin(t * 60)[:, None] * smooth(.35, .6, t)[:, None] * smooth(.9, .7, t)[:, None]) + .03 * np.sin(4 * b[None] + 7 * t[:, None])
        P = q[:, None] + s_[:, None] * (np.sin(b)[None] * rr[:, None] * fold)[..., None] + u_[:, None] * (np.cos(b)[None] * rr[:, None] * fold)[..., None]
        g = cloth(P, .022, 'coat_c', 'coat_ci', wrap=True, inner=5, hem=(0, 0, 0, 1))
        w0 = H_ + [0, .12, 0]                                                               # the turned-back cuff
        rows = [np.stack([w0[0] + k * np.sin(b), np.full(32, w0[1] + y) + .03 * np.cos(b), w0[2] + k * np.cos(b)], -1) for y, k in ((.34, .300), (.30, .305), (.15, .285), (.02, .262), (-.01, .250))]
        g.merge(cloth(np.array(rows), .026, 'cape', 'coat_ci', wrap=True, inner=3, hem=(0, 0, 1, 1)))
        ringp = np.vstack([rows[0], rows[0][:1]])
        g.merge(sweep(ringp, (0, 1, 0), np.array(tube_profile(.016, 7)), 'gilt', cap=False))
        for i in (0, 1, 2):
            p = w0 + np.array([sx * .285, .27 - .10 * i, .06])
            g.merge(rivet(Frame(p, np.array([sx * 1.0, .1, .2])), .032, .018, 'gilt', 11))
        o.put('sleeve' + sfx, g, lambda p, P, rule=rule, A_=A_: (lambda k: {**{q_: v * (1 - k) for q_, v in rule(p, P).items()}, 'chest': k})(.6 * float(smooth(.05, .30, p[1] - A_[1] + .12))), 1.0)
        g = tube([H_ + [0, .20, 0], H_ + [0, .05, 0], H_ + [0, -.04, .01]], (.115, .098, .105), 'flesh', 14, 10, .03, 2)
        g.merge(fist(lambda V, H_=H_: (np.asarray(V) - [0, -.565, .03]) + H_ + [0, -.12, .02], .98, side=sx))
        o.put('hand' + sfx, g, rule, 1.0)
        if sfx == 'R':                                                                      # the chain he will not let go
            q = np.linspace(0, 2 * math.pi * 4.3, 170)
            k = q / q[-1]
            c = np.array([np.interp(k, [0, 1], [H_[i] + (.12 if i == 1 else 0), E_[i] + (.30 if i == 1 else 0)]) for i in range(3)]).T
            rad = np.interp(k, [0, .30, .42, 1], [.335, .345, .275, .285])
            g = chain(c + np.stack([rad * np.sin(q), 0 * q, rad * np.cos(q)], -1), .074, .0215, 'iron')
            o.put('wound', g, rule, 1.0)
            o.put('trail', chain([H_ + [0, -.05, .06], H_ + [.02, -.45, -.02], H_ + [.02, -1.0, -.02], H_ + [0, -1.58, 0]], .078, .0235, 'iron'), RIGID('trail'), 1.0)
    # below the coat: water
    o.put('mist', tongues(1.62, 1.18, 13, 1.0, 1.9), lambda p, P: (lambda k: {'root': k, 'mist': 1 - k})(float(smooth(.6, 1.3, p[1]))), .8)
    # the sail he wears: three torn cloths, a skin of their own (it turns the colour of the sea)
    g = Geo()
    for i, (x, w, L) in enumerate(((-.56, .84, 2.55), (0, .92, 2.80), (.56, .84, 2.40))):
        u = np.linspace(-1, 1, 23)
        rows = []
        for t in np.linspace(0, 1, 34):
            ww = w * (.42 + .16 * t)
            xx = x * (.80 + .55 * t) + u * ww
            wave = .050 * np.cos(u * 5.5 + i * 1.7 + 1.5 * t) + .020 * np.cos(u * 13 + 4 * t)
            zz = -.60 - .30 * t ** 1.3 - .10 * (1 - (xx / 1.6) ** 2) + wave * smooth(0, .3, t) - (.03 if i == 1 else 0)
            rows.append(np.stack([xx, 3.30 - L * t - .10 * np.abs(xx) * (1 - t), zz], -1))
        P = ragged(np.array(rows), 210 + i, .75, .42)
        g.merge(cloth(P, .014, 'sail', inner='full', hem=(1, 1, 1, 1), flip=True))
        for v in (9, 19):                                                                   # seams of the sail
            g.merge(sweep(P[v] + [0, 0, -.012], (0, 0, -1), np.array(strap_profile(.036, .006)), 'rope'))
        g.merge(rope(P[0][::3] + [0, .01, -.01], .022))

    def cloak(p, P=None):
        i = int(np.argmin([abs(p[0] / (.80 + .55 * np.clip((3.30 - p[1]) / 2.6, 0, 1)) - x) for x in (-.56, 0, .56)]))
        k, m = float(smooth(3.02, 3.26, p[1])), float(smooth(2.05, 1.60, p[1]))
        return {'chest': k, f'sail{i}': (1 - k) * (1 - m), f'tip{i}': (1 - k) * m}
    o.skins['sail'] = dict(geo=g, rule=cloak)
    glow_eyes(o, [((-.112, 3.705, .270), (.046, .030, .030)), ((.112, 3.705, .270), (.046, .030, .030))], None, RIGID('head'))
    # what he carries
    h = pt('handL') + [0, -.16, .03]
    g = Geo()
    q = np.linspace(0, 2 * math.pi, 25)
    g.merge(sweep(np.stack([.085 * np.sin(q), -.075 + .095 * np.cos(q), 0 * q], -1), (0, 0, 1), np.array(tube_profile(.016, 7)), 'iron', cap=False))
    a4 = np.linspace(math.pi, 3 * math.pi, 25, endpoint=False)
    sq = lambda k: (np.abs(np.sin(a4)) ** 5 + np.abs(np.cos(a4)) ** 5) ** (-1 / 5) * k
    lay = lambda y, k: np.stack([sq(k) * np.sin(a4), np.full(25, y), sq(k) * np.cos(a4)], -1)
    g.merge(cloth(np.array([lay(-.165, .03), lay(-.19, .07), lay(-.235, .13), lay(-.27, .225), lay(-.285, .225)]), .014, 'iron', wrap=True, inner=3, hem=(0, 0, 0, 1)))
    g.merge(cloth(np.array([lay(-.735, .02), lay(-.73, .215), lay(-.775, .235), lay(-.80, .235), lay(-.805, .02)]), .014, 'iron', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.merge(sweep([(sx * .185, -.27, sz * .185), (sx * .185, -.75, sz * .185)], (0, 0, 1), np.array(tube_profile(.020, 6)), 'iron'))
    for y in (-.43, -.60):
        g.merge(sweep(np.vstack([lay(y, .200), lay(y, .200)[:1]]), (0, 1, 0), np.array(tube_profile(.010, 5)), 'iron', cap=False))
    g.merge(cups([((.16, -.26, .12), (1, 1, .4), .034), ((-.20, -.77, .10), (-1, 0, .3), .036), ((.10, -.77, .22), (.2, 0, 1), .028)], seed=15))
    g.merge(weed((.17, -.28, -.10), (.1, -1, 0), .34, .05, 230))
    o.pieces['lantern'] = dict(geo=g.map(lambda V: V + h), at=tuple(h))
    h2 = pt('handR') + [0, -.12, .02]
    o.pieces['cutlass'] = dict(geo=cutlass().map(lambda V: V * 1.75 + h2), at=tuple(h2))
    o.pieces['chain'] = dict(geo=chain([(0, .16, .6), (.05, .10, 2.4), (-.04, .10, 4.6), (0, .10, 7.3)], .150, .044, 'iron'), at=(0., 0., 0.))
    o.height = 4.25
    return o


# ------------------------------------------------------------------------------------------------ the hands who answer his roll-call

CR = Pivots(dict(root=(None, (0, 0, 0), (0, 0, 0)), chest=('root', (0, .80, 0), (0, 0, 0)), neck=('root', (0, 1.42, 0), (0, 0, 0)),
                 armL=('root', (-.26, 1.24, 0), (0, 0, 0)), armR=('root', (.26, 1.24, 0), (0, 0, 0)), hem=('root', (0, .82, 0), (0, 0, 0)), tail=('hem', (0, -.34, 0), (0, 0, 0))))


def crew():
    """a sailor who has forgotten his own face: an oilskin and a sou'wester with nobody inside, mist below the belt, a belaying pin"""
    sea_stuff()
    MA.FADE.update(oil=(0x24343c, .20, .8))
    dye('oil', 0x4a6470, .60, edge=1.7)
    dye('oil_in', 0x121a20)
    dye('scarf', 0x6a4038, .92, edge=1.4)
    MA.TABLE['void'] = (0x0b1016, 0x070a0e, 0x1c2630, None, .55, 0, .1, 'skin')
    MA.TABLE['flesh'] = (0x8fa8a8, 0x5a7274, 0xc4d4d2, None, .50, 0, .35, 'leather')
    MA.TABLE['nail'] = (0x4a5450, 0x343c3a, 0x77807a, None, .5, 0, 0, 'skin')
    MA.TABLE['mist'] = (0x9fb9c2, 0x6f8f9c, 0xdcecf0, None, .55, 0, .05, 'skin')
    o = Foe()
    J = CR
    J.dress(o)
    pt = J.pt
    n = 56
    rows = []
    for t in np.linspace(0, 1, 26):
        y = 1.37 - .86 * t
        a = np.linspace(R(7) + R(20) * smooth(.55, 1, t), 2 * math.pi - R(3) - R(20) * smooth(.55, 1, t), n)
        w = np.interp(t, [0, .05, .11, .18, .40, .56, .62, 1], [.115, .165, .222, .262, .236, .192, .205, .310])
        d = np.interp(t, [0, .05, .11, .18, .40, .56, .62, 1], [.105, .135, .160, .178, .176, .150, .165, .270])
        sag = math.exp(-((t - .47) / .10) ** 2)                                             # wet oilskin bunches above the rope
        f = 1 + smooth(.5, 1, t) * (.055 * np.cos(7 * a + 1) + .02 * np.cos(15 * a)) + .014 * np.sin(9 * a + 11 * t) + sag * (.045 + .040 * np.sin(5 * a + 26 * t))
        rows.append(np.stack([w * f * np.sin(a), np.full(n, y), d * f * np.cos(a)], -1))
    P = ragged(np.array(rows), 300, .16, .7)
    low = lambda p, P: (lambda k: {'chest': k, 'hem': 1 - k})(float(smooth(.72, .92, p[1])))
    g = cloth(P, .014, 'oil', 'oil_in', inner='full', hem=(1, 1, 0, 1))
    N = grid_normals(P)
    for i in (4, 8, 12):
        g.merge(rivet(Frame(P[i, 2] + N[i, 2] * .004, N[i, 2]), .017, .010, 'rust', 10))
    b = np.linspace(0, 2 * math.pi, 33)
    g.merge(rope(np.stack([.222 * np.sin(b), .875 + .012 * np.cos(b), .176 * np.cos(b)], -1), .017))
    g.merge(rope([(.10, .87, .165), (.13, .74, .19), (.10, .62, .20)], .014))
    o.put('coat', g, low, .9)
    a = np.linspace(0, 2 * math.pi, 45)                                                     # a coil of rope over the left shoulder, a collar turned up
    g = Geo()
    for k in range(3):
        c, u, v = np.array([-.115 - .014 * k, 1.150 + .012 * k, .0]), norm(np.array([.95, .55, .1])), np.array([0, 0, 1.0])
        w = norm(np.cross(u, v))
        g.merge(rope(c + np.outer(np.cos(a), w) * (.262 - .012 * k) + np.outer(np.sin(a), v) * (.215 + .010 * k) + u * .02 * k, .0185, n=70))
    a = np.linspace(R(28), R(332), 33)
    C = np.array([np.stack([(.115 + .050 * t) * np.sin(a), 1.345 + (.115 + .02 * np.sin(7 * a)) * t, (.105 + .055 * t) * np.cos(a)], -1) for t in (1, .66, .33, 0)])
    g.merge(cloth(C, .012, 'oil', 'oil_in', inner='full', hem=(1, 1, 1, 0)))
    o.put('coil', g, RIGID('chest'), 1.0)
    f = J.at('neck')
    g = skull_face((0, .045, .012), (.118, .148, .125), 'void', (.046, .02), .9)
    g.merge(tube([(0, -.10, 0), (0, -.02, 0)], (.055, .060), 'void', 12, 5, 0, 2))
    o.put('head', g.map(f), RIGID('neck'), 1.2)
    a = np.linspace(math.pi, 3 * math.pi, 44, endpoint=False)                                # the red cloth round his head, its knot and tails behind
    rows = []
    for y, k in ((.206, .03), (.202, .36), (.184, .68), (.150, .90), (.112, 1.0), (.092, 1.02)):
        dip = smooth(.3, -1, np.cos(a)) * .075 * (y < .16)
        rows.append(np.stack([.128 * k * np.sin(a), y - dip + .004 * np.sin(9 * a), .010 + .138 * k * np.cos(a)], -1))
    g = cloth(np.array(rows), .010, 'scarf', wrap=True, inner=3, hem=(0, 0, 0, 1))
    q = np.vstack([rows[-1], rows[-1][:1]])
    g.merge(sweep(q, (0, 1, 0), np.array(tube_profile(1.0, 8)) * [.017, .021], 'scarf', cap=False))
    g.merge(egg('scarf', np.array([0, .018, -.140]), np.array([.030, .026, .024]), 12, 9))
    g.merge(strip([(-.01, .015, -.15), (-.05, -.08, -.19), (-.04, -.22, -.18)], (1, 0, 0), .060, 'scarf', 5, .008, 9, .5))
    g.merge(strip([(.01, .015, -.15), (.05, -.06, -.20), (.07, -.17, -.20)], (1, 0, 0), .055, 'scarf', 5, .008, 10, .5))
    o.put('cloth', g.map(f), RIGID('neck'), 1.0)
    b = np.linspace(math.pi, 3 * math.pi, 22, endpoint=False)
    for sfx, sx in (('L', -1), ('R', 1)):
        f = J.at('arm' + sfx)
        rows = []
        for t in np.linspace(0, 1, 18):
            r = np.interp(t, [0, .04, .10, .20, .5, .9, 1], [.004, .046, .072, .092, .074, .092, .096]) * (1 + .05 * np.sin(4 * b + 8 * t) + .13 * math.sin(34 * t + 1) * math.exp(-((t - .52) / .17) ** 2) * (1 + .5 * np.sin(b + 1)))
            rows.append(np.stack([r * np.sin(b) + sx * .012 * t - sx * .045 * (1 - t) ** 4, np.full(22, .068 - .49 * t), r * np.cos(b) + .015 * math.sin(3 * t)], -1))
        rule = lambda p, P, sfx=sfx: (lambda k: {'chest': k, 'arm' + sfx: 1 - k})(.75 * float(smooth(.20, .13, abs(p[0]))))
        o.put('sleeve' + sfx, cloth(ragged(np.array(rows), 310 + sx, .05, .85), .010, 'oil', 'oil_in', wrap=True, inner=5, hem=(0, 0, 0, 1)).map(f), rule, .9)
        g = tube([(0, -.36, .01), (0, -.47, .01)], (.036, .032), 'flesh', 10, 6, 0, 2)
        g.merge(fist(lambda V: (np.asarray(V) - [0, -.565, .03]) + [0, -.515, .015], .36, side=sx))
        o.put('hand' + sfx, g.map(f), RIGID('arm' + sfx), 1.0)
        if sx > 0:                                                                          # across the fist, as he holds it to strike
            q = [(0, -.530, -.10), (0, -.530, .02), (0, -.530, .16), (0, -.530, .36)]
            g = sweep(catmull(q, 14), (0, 1, 0), np.array(tube_profile(1.0, 10)) * [.030, .030], 'plank', scale=lambda t: (np.interp(t, [0, .05, .25, .38, .46, .90, 1], [.45, .80, .85, 1.35, 1.0, 1.25, .5]),) * 2)
            o.put('pin', g.map(f), RIGID('armR'), 1.0)
    o.put('mist', tongues(.84, .70, 9, .4, .95), along([(0, .9, 0), (0, .48, 0), (0, -.1, 0)], ['hem', 'tail'], .10), .8)
    glow_eyes(o, [((-.046, .062, .096), .013), ((.046, .062, .096), .013)], J.at('neck'), RIGID('neck'))
    o.height = 1.85
    return o


PEOPLE = dict(crew=crew, captain=captain, phantomSailor=phantom, phantomEcho=lambda: phantom(True), drownedSailor=drowned, anchorDrowned=lambda: drowned(True), abyssCrawler=abyss, abyssMutant=lambda: abyss(True))
