"""ENEMY-REBUILD-001: what the village of the waiting dusk remembers. Five figures, from the shapes they replace (14-dungeon-duskvillage.js):
none of them has a face, only still water where it was.

mirror: a villager as the water shows them: a rose shawl and hood, wet skirts that run out into drops, no feet. copy: a long bleached coat under
a tall hat; it only does what others did. fisher: bent under a net, an oilskin, arms to the ground. warden: the keeper of the sluice, a chain
over the chest, a crank and a hook. foam: bubbles, and somebody in them. +x is their right side. Built, baked and exported by build_foes.py.
"""
import math

import numpy as np

import foes as F
import garment as GA
import headhair as HH
import mage as MG
import mats as MA
import tavern as T
import wanderer as WA
from garment import TORSO, skirt_rule, spined
from geo import Frame, Geo, catmull, cloth, grid_normals, merged, norm, pad, rivet, smooth, strap_profile, sweep, tube_profile
from sfchar import weights as W
from tavern import RIGID, dye

R = np.radians
SHX = WA.SHX
Foe, ring, dense, tube, egg = F.Foe, F.ring, F.dense, F.tube, F.egg


def water(deep=0x241f33, glint=0x7a7296, drop=0x4c4560):
    """still, dark water; the light on a ripple; what drips"""
    MA.TABLE['still'] = (T.shade(deep, 1.35), T.shade(deep, .7), T.shade(deep, 2.6), None, .34, 0, .16, 'leather')
    MA.TABLE['glint'] = (glint, T.shade(glint, .8), T.shade(glint, 1.2), None, .35, 0, .0, 'skin')
    MA.TABLE['drop'] = (drop, T.shade(drop, .65), T.shade(drop, 1.7), None, .40, 0, .15, 'leather')


def pool_face(c, w, h, tilt=0.0, rings=(.34, .60, .84), off=(.10, -.12), n=36, sag=.030):
    """a face of water: an upright pool, its ripples running out from a point that is not the middle"""
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    c = np.asarray(c, float)
    g = Geo()

    def at(r, lift=0.0):
        e = 1 - r
        x, y = w * (r * np.sin(a) + off[0] * e), h * (r * np.cos(a) * -1 + off[1] * e)
        z = -sag * r ** 2 * 1.6 + .004 * np.cos(r * 24) + lift
        return np.stack([c[0] + x, c[1] + y * math.cos(tilt), c[2] + z + y * math.sin(tilt)], -1)
    P = np.array([at(r) for r in np.linspace(1, .02, 22)])
    g.merge(cloth(P[:, ::-1], .006, 'still', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    for r in rings:
        q = at(r, .0035)
        g.merge(sweep(np.vstack([q, q[:1]]), (0, 0, 1), np.array(tube_profile(1.0, 5)) * [.0052, .0030], 'glint', cap=False))
    return g


def drips(pts, mat='drop', seed=0):
    """threads of water: (top, length, width)"""
    rnd = np.random.default_rng(seed)
    g = Geo()
    for p, L, w in pts:
        p = np.asarray(p, float)
        s = rnd.uniform(-.02, .02, 2)
        q = catmull([p + [0, .03, 0], p - [0, L * .35, 0], p + [s[0], -L * .75, s[1]], p + [s[0] * 1.3, -L, s[1] * 1.3]], 10)
        g.merge(sweep(q, (0, 0, 1), np.array(tube_profile(1.0, 7)) * w, mat, scale=lambda t: (max(.06, 1 - .72 * smooth(0, .62, t) + .62 * math.exp(-((t - .86) / .07) ** 2) - 1.0 * smooth(.93, 1, t)),) * 2))
    return g


def lights(at, r=.0125, col=0xd9d2b4, mat='gleam'):
    MA.TABLE[mat] = (col, col, 0xffffff, None, .4, 0, 0, 'skin')
    g = Geo()
    for x, y, z in at:
        g.merge(pad([(r * math.cos(q), r * .82 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 12, endpoint=False)], r * .9, r * .5, mat, Frame((x, y, z), (x * 2.5, .05, 1)), True, 2))
    return g


def names(*js):
    return [j + s for j in js for s in 'LR']


ARMJ = names('shoulder', 'elbow', 'hand')


def reach(o, dx=0.0, ky=1.0, y0=1.96, wide=1.0):
    """longer and farther arms: returns (map of the points, map of the rules); the joints of o follow"""
    sgn = lambda x: 1 if x > 0 else -1

    def out(V):
        V = np.asarray(V, float)
        s = np.where(V[:, 0] < 0, -1, 1)
        x = (np.abs(V[:, 0]) - SHX) * wide + SHX + dx
        return np.c_[s * x, np.where(V[:, 1] < y0, y0 + (V[:, 1] - y0) * ky, V[:, 1]), V[:, 2] * wide]

    def back(q):
        return sgn(q[0]) * ((abs(q[0]) - SHX - dx) / wide + SHX), y0 + (q[1] - y0) / ky if q[1] < y0 else q[1], q[2] / wide

    def moved(rule):
        return lambda p, P: rule(back(p), {k: back(v) if k in ARMJ else v for k, v in P.items()})
    for n in ARMJ:
        o.pos[n] = lambda q: tuple(float(v) for v in out(np.array([q]))[0])
    return out, moved


def hug(path, geos, lift):
    """a cord laid on what is worn: every point goes to the outermost surface in its own direction"""
    V = np.vstack([np.vstack(g.v) for g in geos])
    out = []
    for p in np.asarray(path, float):
        r = math.hypot(p[0], p[2])
        near = V[np.abs(V[:, 1] - p[1]) < .045]
        d = np.array([p[0], p[2]]) / r
        s, side = near[:, [0, 2]] @ d, np.abs(near[:, 0] * d[1] - near[:, 2] * d[0])
        m = s[(side < .05) & (s > 0)]
        q = (float(m.max()) if len(m) else r) + lift
        out.append((d[0] * q, p[1], d[1] * q))
    out = np.array(out)
    k = np.ones(9) / 9
    for i in (0, 2):
        out[:, i] = np.maximum(np.convolve(np.pad(out[:, i], 4, mode='edge'), k, 'valid'), -9)
    return out


def wet_hand(curl=(8, 14, 20, 24), long_=1.30, mat='still'):
    g = T.remat(T.bare(GA.glove(curl=curl)), {'skin': mat})
    return g.map(lambda V: np.c_[V[:, 0], np.where(V[:, 1] < 1.40, 1.40 + (V[:, 1] - 1.40) * long_, V[:, 1]), V[:, 2]])


def head_rule(y0=2.06, y1=2.24, side=.25):
    def f(p, P):
        k = float(smooth(y0, y1, p[1]))
        c = float(smooth(.20, .32, abs(p[0]))) * side * (1 - k)
        return {'head': k, 'waist': (1 - k) * (1 - c), 'shoulder' + ('L' if p[0] < 0 else 'R'): (1 - k) * c}
    return f


# ------------------------------------------------------------------------------------------------ the villager in the water

def mirror():
    water(0x221c2f, 0x8a7f9f, 0x5a5068)
    dye('wet', 0x857590, .60, edge=1.35)
    dye('wet_in', 0x2e2738)
    dye('rose', 0xc4a0b0, .78, edge=1.25)
    dye('rose_in', 0x6b4f60)
    MA.FADE.update(wet=(0x3d3450, .62, .92), rose=(0x86667c, .16, .80))
    o = Foe()
    o.put('head', egg('still', np.array([0, 2.400, -.030]), np.array([.150, .200, .150]), 24, 18), RIGID('head'), .8)
    o.put('pool', pool_face((0, 2.400, .118), .138, .178), RIGID('head'), .7)
    tuck = lambda V: V * np.stack([1 - .52 * smooth(2.14, 2.02, V[:, 1]), np.ones(len(V)), 1 - .42 * smooth(2.14, 2.02, V[:, 1])], 1)
    o.put('hood', T.raised_hood('rose', 'rose_in').map(tuck), head_rule(), 1.0)
    slim = T.stout(.92, .94)
    o.put('shirt', T.shirt('wet', 1.44).map(slim), spined(W.torso(.35)), .8)
    # the shawl: crossed on the chest, one end longer, its hem heavy with water
    rnd = np.random.default_rng(3)
    a = np.linspace(R(4), R(356), 73)
    v = np.linspace(0, 1, 15)
    rows = []
    for t in v:
        w, d = np.interp(t, [0, .10, .24, .5, 1], [.232, .305, .372, .410, .420]), np.interp(t, [0, .10, .24, .5, 1], [.225, .240, .256, .280, .305])
        low = 2.105 - t * (.40 + .13 * np.cos(a) ** 2 + .15 * np.exp(-((a - R(24)) / .34) ** 2) + .030 * np.sin(5 * a + 2) + .016 * np.sin(11 * a + 1) + .010 * np.sin(23 * a))
        fold = 1 + .035 * t * np.cos(11 * a + .7 * np.sin(2 * a))
        rows.append(np.stack([w * fold * np.sin(a), low, -.012 + d * fold * np.cos(a)], -1))
    P = np.array(rows)
    o.put('shawl', cloth(P, .016, 'rose', 'rose_in', inner='full', hem=(1, 1, 0, 1)), WA.cape_rule, 1.0)
    # the skirts: they cling, widen, and close again where the water takes them
    n = 72
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, 24):
        yy = 1.66 + (.30 - 1.66) * t
        w = np.interp(t, [0, .10, .35, .65, .86, 1], [.165, .190, .290, .400, .420, .350])
        d = np.interp(t, [0, .10, .35, .65, .86, 1], [.135, .160, .245, .345, .365, .300])
        f = 1 + .060 * smooth(.08, .7, t) * np.cos(8 * a + 1.1 * np.sin(a)) + .022 * smooth(.3, 1, t) * np.cos(19 * a)
        y = yy + smooth(.72, 1, t) * (.055 * np.sin(4 * a + 1) + .040 * np.sin(9 * a) + .035 * np.sin(17 * a + 1))
        rows.append(np.stack([w * f * np.sin(a), y, d * f * np.cos(a)], -1))
    P = np.array(rows)
    o.put('skirt', cloth(P, .016, 'wet', 'wet_in', wrap=True, inner=5, hem=(0, 0, 0, 1)), skirt_rule, .9)
    g = Geo()                                                                              # an apron string, a knot behind
    c = np.array([[.196 * math.sin(q), 1.600, .162 * math.cos(q)] for q in np.linspace(0, 2 * math.pi, 40)])
    g.merge(sweep(c, (0, 1, 0), strap_profile(.060, .010), 'rose', cap=False))
    o.put('sash', g, spined(W.torso(0)), 1.0)
    pts = []
    for i in range(0, n, 3):
        q = P[-1, i] * [.97, 1, .97]
        pts.append((q, rnd.uniform(.14, .30) * (1 if i % 2 else .7), rnd.uniform(.022, .042)))
    for i in range(12):                                                                    # a column of it inside
        u = i * 2.4
        r = .05 + .16 * (i / 12)
        pts.append((np.array([r * math.sin(u), .42, r * math.cos(u)]), rnd.uniform(.28, .40), rnd.uniform(.045, .075)))
    o.put('drip', drips(pts, seed=4), skirt_rule, .8)
    o.put('void', ring([(1.30, .16, .12, 0), (.8, .23, .19, 0), (.45, .24, .20, 0), (.36, .01, .01, 0)], 'still', 24, inner=None, hem=(0, 0, 0, 0)), skirt_rule, .7)
    # the arms: narrow sleeves, dark long hands that never stop dripping
    o.put('sleeve', T.sleeve('wet', 1.60, .84, 'rose'), WA.sleeve_rule, .85, True)
    arm = tube([(SHX, 1.86, 0), (SHX, 1.62, .0), (SHX, 1.40, .002)], (.052, .046, .042), 'still', 11, 9)
    o.put('arm', arm, W.arm(), .5, True)
    o.put('hand', wet_hand(long_=1.42), GA.hand_rule, 1.0, True)
    o.put('fdrip', drips([((SHX - .02, 1.16, .03), .10, .012), ((SHX - .015, 1.14, -.01), .16, .014)], seed=2), RIGID('handR'), .8, True)
    o.height = 2.70
    return o


# ------------------------------------------------------------------------------------------------ the copy

def tall_hat(mat, band, brim=1.95, h=.36, y0=.095):
    c = HH.CC
    A = R(np.arange(0, 360, 9.0))
    prof = [(y0 + h, .004), (y0 + h - .002, .50), (y0 + h - .012, .80), (y0 + h - .040, .875), (y0 + h * .55, .885), (y0 + .06, .98), (y0 + .012, 1.10), (y0 - .004, 1.35), (y0 - .012, brim * .86), (y0 - .004, brim)]
    P = np.array([np.stack([HH.RX * r * np.sin(A), c[1] + y - .030 * np.cos(2 * A) * max(0, r - 1.1) + .010 * np.sin(3 * A + 1) * max(0, r - 1.1), c[2] + HH.RZ * r * .97 * np.cos(A)], -1) for y, r in prof])
    g = cloth(P, .012, mat, wrap=True, inner=4, hem=(0, 0, 0, 1))
    q = np.vstack([P[-1], P[-1][:1]])
    g.merge(sweep(q, (0, 1, 0), np.array(tube_profile(.0095, 6)), mat, cap=False))
    r = np.stack([HH.RX * 1.015 * np.sin(A), np.full(len(A), c[1] + y0 + .048), c[2] + HH.RZ * 1.015 * .97 * np.cos(A)], -1)
    r = np.vstack([r, r[:1]])
    g.merge(sweep(r, norm(r - np.array([0, c[1] + y0, c[2]])), strap_profile(.060, .008), band, cap=False))
    return g


def copy():
    water(0x1d2629, 0x7f949a, 0x39464a)
    dye('coat', 0x7b7568, .90, edge=1.45)
    dye('coat_in', 0x322e29)
    dye('pale', 0xc8bfa8, .88, edge=1.15)
    dye('hatc', 0x45413a, .82, edge=1.7)
    dye('coat_lo', 0x7b7568, .90, edge=1.45)
    MA.FADE.update(coat_lo=(0x35373a, .46, .85))
    o = Foe()
    o.put('head', egg('still', np.array([0, 2.395, .000]), np.array([.128, .175, .135]), 24, 18), RIGID('head'), .8)
    o.put('pool', pool_face((0, 2.330, .122), .100, .128, off=(.04, .05), rings=(.26, .54, .84), sag=.030), RIGID('head'), .7)
    o.put('neck', tube([(0, 2.08, -.01), (0, 2.30, .0)], (.075, .080), 'still', 14, 5), W.neck(), .6)
    o.put('hat', tall_hat('hatc', 'pale'), RIGID('head'), .9)
    slim = T.stout(.90, .92)
    o.put('shirt', T.shirt('coat', 1.44).map(slim), spined(W.torso(.35)), .8)
    # a high pale collar, open in front
    a = np.linspace(R(26), R(334), 41)
    P = np.array([np.stack([w * np.sin(a), y + .035 * np.cos(a) * k - .06 * k * np.exp(-((np.abs(a - math.pi) - math.pi + R(26)) / .3) ** 2), z + d * np.cos(a)], -1)
                  for y, w, d, z, k in ((2.335, .176, .172, .000, 1), (2.27, .152, .150, -.002, .6), (2.19, .132, .130, -.006, .2), (2.10, .150, .130, -.008, 0))])
    o.put('collar', cloth(P, .012, 'pale', inner='full', hem=(1, 1, 1, 0)), GA.collar_rule, .9)
    # the coat: one long fall to the ground, closed; nothing under it
    n = 72
    a = np.linspace(R(3), R(357), n)
    rows = []
    for t in np.linspace(0, 1, 26):
        yy = 1.70 + (.075 - 1.70) * t
        w = np.interp(t, [0, .10, .3, .65, 1], [.168, .176, .222, .322, .432])
        d = np.interp(t, [0, .10, .3, .65, 1], [.140, .150, .190, .275, .362])
        f = 1 + .045 * smooth(.08, .8, t) * np.cos(7 * a + .9 * np.sin(2 * a)) + .014 * smooth(.3, 1, t) * np.cos(23 * a)
        y = np.maximum(yy + smooth(.8, 1, t) * (.022 * np.sin(5 * a) + .018 * np.sin(12 * a) + .014 * np.sin(27 * a + 1)), .03)
        rows.append(np.stack([w * f * np.sin(a), y, -.045 * t + d * f * np.cos(a)], -1))
    P = np.array(rows)
    o.put('skirt', cloth(P, .020, 'coat_lo', 'coat_in', inner=5, hem=(1, 1, 0, 1)), skirt_rule, .9)
    N = grid_normals(P)
    g = Geo()
    for i in (2, 5, 8, 11):
        g.merge(rivet(Frame(P[i, 3] + N[i, 3] * .004, N[i, 3]), .019, .009, 'pale', 11))
    o.put('buttons', g, skirt_rule, 1.0)
    o.put('void', ring([(1.4, .10, .08, 0), (.7, .17, .13, -.03), (.12, .27, .21, -.060), (.10, .01, .01, -.060)], 'still', 24, inner=None, hem=(0, 0, 0, 0)), skirt_rule, .7)
    o.put('drip', drips([(P[-1, i] * [.95, 1, .95] + [0, .02, 0], .07 + .03 * (i % 3), .022) for i in range(3, n, 6)], seed=8), skirt_rule, .8)
    # a short cape over the shoulders, frayed
    a = np.linspace(R(7), R(353), 65)
    rows = []
    for t in np.linspace(0, 1, 14):
        w, d = np.interp(t, [0, .18, .5, 1], [.175, .350, .425, .455]), np.interp(t, [0, .18, .5, 1], [.155, .225, .262, .292])
        y = 2.110 - t * (.55 + .05 * np.cos(2 * a)) + smooth(.8, 1, t) * (.014 * np.sin(6 * a + 1) + .010 * np.sin(17 * a) + .008 * np.sin(31 * a))
        f = 1 + .026 * t * np.cos(9 * a + .5)
        rows.append(np.stack([w * f * np.sin(a), y, -.014 + d * f * np.cos(a)], -1))
    C = np.array(rows)
    g = cloth(C, .018, 'coat', 'coat_in', inner='full', hem=(1, 1, 0, 1))
    o.put('cape', g, WA.cape_rule, 1.0)
    # sleeves far too long: only the ends of dark fingers come out
    s = T.sleeve('coat', 1.335, .98, 'pale')
    flare = lambda V: np.c_[(V[:, 0] - SHX) * (1 + .42 * smooth(1.72, 1.36, V[:, 1])) + SHX, V[:, 1], V[:, 2] * (1 + .50 * smooth(1.72, 1.36, V[:, 1]))]
    under = lambda V: np.c_[SHX + (V[:, 0] - SHX) * (1 - .24 * smooth(1.72, 1.86, V[:, 1])) - .02 * smooth(1.72, 1.86, V[:, 1]), V[:, 1] - .035 * smooth(1.78, 1.92, V[:, 1]), V[:, 2] * (1 - .24 * smooth(1.72, 1.86, V[:, 1]))]
    o.put('sleeve', s.map(flare).map(under), WA.sleeve_rule, .85, True)
    o.put('arm', tube([(SHX, 1.86, 0), (SHX, 1.62, .0), (SHX, 1.38, .002)], (.050, .046, .042), 'still', 11, 9), W.arm(), .5, True)
    o.put('hand', wet_hand((6, 10, 14, 18), 1.35), GA.hand_rule, 1.0, True)
    o.height = 2.95
    return o


# ------------------------------------------------------------------------------------------------ the fisher of memories

def net_bundle(c, r, seed=2):
    """a net rolled up wet: dark inside, the meshes of rope over it, floats and a trailing end"""
    c, r = np.asarray(c, float), np.asarray(r, float)
    rnd = np.random.default_rng(seed)
    lump = lambda P: c + (P - c) * (1 + .10 * np.sin(5 * np.arctan2(P[..., 0] - c[0], P[..., 1] - c[1]) + 3 * (P[..., 2] - c[2]) / r[2])[..., None])
    g = egg('net_in', c, r * .95, 26, 18, lump)
    for k in range(-9, 10):
        for s in (-1, 1):
            u = np.linspace(-1.25, 1.25, 24)
            th = k / 9 * math.pi + s * u * .95
            la = u * .98
            P = c + np.stack([np.cos(la) * np.sin(th), np.sin(la), np.cos(la) * np.cos(th)], -1) * r
            P = lump(P)
            g.merge(sweep(P, norm(P - c), np.array(tube_profile(.0095, 5)), 'rope'))
    for u, y in ((.5, .55), (1.5, -.35), (2.6, .30), (3.7, -.60), (4.6, .15), (5.6, -.10)):
        q = math.sqrt(1 - y * y)
        p = c + np.array([q * math.sin(u), y, q * math.cos(u)]) * r * 1.06
        g.merge(egg('cork', p, np.array([.040, .034, .040]), 12, 8))
    for i in range(7):                                                                     # loose loops that hang
        x = c[0] + rnd.uniform(-.8, .8) * r[0]
        p = np.array([x, c[1] - r[1] * .7, c[2] - r[2] * .45])
        L = rnd.uniform(.16, .40)
        q = catmull([p, p + [rnd.uniform(-.05, .05), -L * .6, -.05], p + [rnd.uniform(-.06, .06), -L, -.02]], 9)
        g.merge(sweep(q, (0, 0, 1), np.array(tube_profile(.0095, 5)), 'rope'))
        g.merge(egg('rope', q[-1], np.array([.016, .018, .016]), 8, 6))
    return g


def fisher():
    water(0x202c33, 0x7f97a4, 0x33474f)
    dye('oil', 0x7f7a48, .52, 'leather', edge=1.45)
    MA.TABLE['oil'] = MA.TABLE['oil'][:4] + (.50, 0, .40, 'leather')
    dye('oil_in', 0x34311f)
    dye('rope', 0xc8a07a, .92, edge=1.2)
    dye('net_in', 0x3a3226, .95)
    dye('cork', 0xa86a48, .85, edge=1.3)
    dye('hatf', 0x5a5638, .80, edge=1.5)
    dye('shade', 0x3e3a2c, .85, edge=1.4)
    dye('sock', 0x2f2c22)
    dye('oil_lo', 0x7f7a48, .52, 'leather', edge=1.45)
    MA.TABLE['oil_lo'] = MA.TABLE['oil']
    MA.FADE.update(oil_lo=(0x3a3a2a, .34, .80))
    o = Foe()
    o.put('head', egg('still', np.array([0, 2.385, .000]), np.array([.128, .170, .135]), 24, 18), RIGID('head'), .8)
    o.put('pool', pool_face((0, 2.365, .118), .108, .145, off=(0, -.45), rings=(), sag=.040), RIGID('head'), .7)
    o.put('eyes', lights(((.042, 2.352, .124), (-.042, 2.346, .124)), .0140), RIGID('head'), 1.2)
    o.put('neck', tube([(0, 2.06, -.01), (0, 2.30, .0)], (.080, .085), 'still', 14, 5), W.neck(), .6)
    ht = T.felt_hat('hatf', 'rope').map(lambda V: np.c_[V[:, 0] * 1.06, V[:, 1] + .02 + .10 * np.maximum(0, np.hypot(V[:, 0], V[:, 2]) - .20) * (V[:, 2] > 0) - .22 * np.maximum(0, -V[:, 2] - .16), V[:, 2] * 1.06])
    o.put('hat', ht, RIGID('head'), .9)
    big = T.stout(1.06, 1.10, .010)
    sh = o.put('shirt', T.shirt('shade', 1.44).map(big).map(lambda V: V * [.965, 1, .955]), spined(W.torso(.35)), .7)
    v = T.vest('oil', 'oil_in', 1.46, 5)
    co = v.map(T.stout(1.10, 1.14, .012))
    o.put('coat', co, spined(W.torso(.35)), .9)
    a = np.linspace(R(16), R(344), 45)                                                     # a turned-up collar
    P = np.array([np.stack([w * np.sin(a), y + .03 * k * np.sin(5 * a), z + d * np.cos(a)], -1) for y, w, d, z, k in ((2.260, .205, .188, .010, 1), (2.200, .172, .165, .0, .5), (2.130, .150, .142, -.006, 0), (2.075, .178, .150, -.010, 0))])
    o.put('collar', cloth(P, .016, 'oil', 'oil_in', inner='full', hem=(1, 1, 1, 0)), GA.collar_rule, .9)
    n = 72
    a = np.linspace(R(4), R(356), n)
    rows = []
    for t in np.linspace(0, 1, 18):
        yy = 1.64 + (.72 - 1.64) * t
        w, d = np.interp(t, [0, .15, .5, 1], [.205, .235, .320, .395]), np.interp(t, [0, .15, .5, 1], [.180, .205, .270, .335])
        f = 1 + .038 * smooth(.1, .8, t) * np.cos(8 * a + .8 * np.sin(2 * a))
        y = yy + smooth(.78, 1, t) * (.034 * np.sin(4 * a + 1) + .024 * np.sin(10 * a) + .018 * np.sin(23 * a))
        rows.append(np.stack([w * f * np.sin(a), y, d * f * np.cos(a)], -1))
    o.put('skirt', cloth(np.array(rows), .022, 'oil_lo', 'oil_in', inner=5, hem=(1, 1, 0, 1)), skirt_rule, .9)
    g = Geo()
    c = np.array([[.226 * math.sin(q), 1.580, .200 * math.cos(q)] for q in np.linspace(0, 2 * math.pi, 40)])
    for dy in (-.018, .018):
        g.merge(sweep(c + [0, dy, 0], (0, 1, 0), np.array(tube_profile(.017, 7)), 'rope', cap=False))
    for s, L in ((-.03, .26), (.05, .34)):
        g.merge(sweep(catmull([(s, 1.58, .218), (s * 1.6, 1.46, .245), (s * 1.8, 1.58 - L, .262)], 9), (0, 0, 1), np.array(tube_profile(.015, 6)), 'rope'))
    o.put('rope', g, spined(W.torso(0)), 1.0)
    bw = Geo()                                                                             # the net and its strap
    bw.merge(net_bundle((.02, 1.98, -.345), (.330, .240, .200)))
    q = catmull([(-.215, 2.055, -.150), (-.185, 2.115, .020), (-.105, 1.990, .222), (.030, 1.800, .262), (.170, 1.665, .232), (.262, 1.640, .030), (.205, 1.720, -.190), (.08, 1.86, -.27)], 50)
    cx = np.array([0, 1.85, 0]) * [1, 0, 1]
    bw.merge(sweep(q, norm((q - cx) * [1, .1, 1]), strap_profile(.050, .012), 'rope'))
    o.put('net', bw, spined(W.torso(.15)), .9)
    out, moved = reach(o, .030, 1.24, 1.96, 1.10)
    o.put('cap', egg('oil', np.array([SHX - .045, 1.868, .012]), np.array([.140, .165, .186]), 18, 12), spined(W.torso(.35)), .6, True)   # closes the armhole when the arm goes back
    o.put('sleeve', T.sleeve('oil', 1.44, 1.08, 'oil').map(out), moved(WA.sleeve_rule), .85, True)
    o.put('arm', tube([(SHX, 1.80, 0), (SHX, 1.60, 0), (SHX, 1.40, .002)], (.060, .055, .046), 'still', 11, 9).map(out), moved(W.arm()), .5, True)
    h = wet_hand((16, 26, 34, 38), 1.12).map(lambda V: np.c_[SHX + (V[:, 0] - SHX) * 1.28, 1.40 + (V[:, 1] - 1.40) * 1.10, V[:, 2] * 1.28])
    o.put('hand', h.map(out), moved(GA.hand_rule), 1.0, True)
    o.put('drip', drips([((SHX + dx, 1.20 + dy, dz), L, .013) for dx, dy, dz, L in ((-.045, .02, .045, .15), (-.030, .0, .0, .24), (-.040, .02, -.040, .11))]).map(out), RIGID('handR'), .6, True)
    o.legs('shade')
    o.p['pants']['geo'] = o.p['pants']['geo'].map(lambda V: V * [.90, 1, .80])
    F.shoes(o, 0x2c291f)
    o.height = 2.72
    return o


# ------------------------------------------------------------------------------------------------ the keeper of the sluice

def chain(path, r=.052, wire=.0165, mat='iron', up=None):
    """links that hold each other, along a curve"""
    path = np.asarray(path, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    step = r * 1.62
    n = int(s[-1] / step)
    g = Geo()
    A = np.linspace(0, 2 * math.pi, 15)
    for i in range(n):
        q = (i + .5) * step
        c = np.array([np.interp(q, s, path[:, k]) for k in range(3)])
        d = norm(np.array([np.interp(q + .02, s, path[:, k]) - np.interp(q - .02, s, path[:, k]) for k in range(3)]))
        u = norm(np.cross(d, up(c) if up else (0, 0, 1.0)))
        v = np.cross(d, u)
        w = u * math.cos(R(45)) + v * math.sin(R(45)) if i % 2 else u * math.cos(R(45)) - v * math.sin(R(45))
        P = c + np.outer(np.cos(A) * r * 1.22, d) + np.outer(np.sin(A) * r * .74, w)
        g.merge(sweep(P, norm(P - c), np.array(tube_profile(wire, 6)), mat, cap=False))
    return g


def warden():
    water(0x242a35, 0x8090a4, 0x39424f)
    dye('hide', 0x9a6a5a, .62, 'leather', edge=1.4)
    MA.TABLE['hide'] = MA.TABLE['hide'][:4] + (.62, 0, .45, 'leather')
    dye('hide_in', 0x3a2824)
    dye('apronw', 0x4a3a33, .70, 'leather', edge=1.6)
    MA.TABLE['apronw'] = MA.TABLE['apronw'][:4] + (.62, 0, .45, 'leather')
    dye('shade', 0x3a2c28, .85, edge=1.4)
    dye('sock', 0x2f2522)
    MA.TABLE['iron'] = (0x86807a, 0x4e4844, 0xb8aea4, None, .52, 1, .35, 'metal')
    MA.TABLE['iron_dk'] = (0x5c5a56, 0x3a3633, 0x8c8680, None, .56, 1, .35, 'metal')
    o = Foe()
    o.put('head', egg('still', np.array([0, 2.390, .000]), np.array([.142, .180, .145]), 24, 18), RIGID('head'), .8)
    o.put('pool', pool_face((0, 2.365, .128), .120, .150, off=(0, -.40), rings=(), sag=.044), RIGID('head'), .7)
    o.put('eyes', lights(((.045, 2.362, .134), (-.045, 2.362, .134)), .0145, 0xe6c9a4), RIGID('head'), 1.2)
    o.put('neck', tube([(0, 2.04, -.01), (0, 2.30, .0)], (.120, .110), 'still', 16, 5), W.neck(), .6)
    # a flat iron-banded cap, pulled low
    c = HH.CC
    A = R(np.arange(0, 360, 10.0))
    P = np.array([np.stack([HH.RX * r * np.sin(A), c[1] + y + .010 * np.cos(A) * (y > .1), c[2] + HH.RZ * r * np.cos(A)], -1) for y, r in ((.262, .004), (.258, .50), (.246, .92), (.220, 1.14), (.180, 1.20), (.140, 1.17), (.080, 1.14), (.040, 1.13))])
    g = cloth(P, .012, 'apronw', wrap=True, inner=3, hem=(0, 0, 0, 1))
    b = np.stack([HH.RX * 1.165 * np.sin(A), np.full(len(A), c[1] + .075), c[2] + HH.RZ * 1.165 * np.cos(A)], -1)
    b = np.vstack([b, b[:1]])
    g.merge(sweep(b, norm(b - np.array([0, c[1] + .075, c[2]])), strap_profile(.050, .010), 'iron_dk', cap=False))
    az = np.linspace(-62, 62, 17)
    V = np.array([[(HH.RX * (1.12 + .62 * t * math.cos(R(x)) ** .6) * math.sin(R(x)), c[1] + .058 - .045 * t - .02 * t * math.sin(R(x)) ** 2, c[2] + HH.RZ * (1.12 + .62 * t * math.cos(R(x)) ** .6) * math.cos(R(x))) for x in az] for t in (0, .33, .66, 1)])
    g.merge(cloth(V, .010, 'apronw', inner='full', hem=(1, 1, 0, 1)))
    o.put('cap', g, RIGID('head'), .9)
    big = T.stout(1.42, 1.40, .034)
    sh = o.put('shirt', T.shirt('hide', 1.42, 0).map(big), spined(W.torso(.35)), .9)
    P = np.array([np.stack([w * np.sin(A), np.full(len(A), y), z + d * np.cos(A)], -1) for y, w, d, z in ((2.235, .165, .158, .004), (2.180, .172, .160, .0), (2.120, .205, .180, -.006), (2.070, .270, .200, -.012))])
    o.put('collar', cloth(P[:, ::-1][:, ::-1], .020, 'hide', 'hide_in', wrap=True, inner=2, hem=(0, 0, 1, 0)), GA.collar_rule, .9)
    n = 72
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, 14):
        yy = 1.60 + (.84 - 1.60) * t
        w, d = np.interp(t, [0, .2, 1], [.268, .312, .425]), np.interp(t, [0, .2, 1], [.234, .272, .365])
        f = 1 + .040 * smooth(.1, .8, t) * np.cos(8 * a + .7)
        rows.append(np.stack([w * f * np.sin(a), yy + smooth(.75, 1, t) * (.036 * np.sin(5 * a) + .022 * np.sin(12 * a) + .016 * np.sin(25 * a)), d * f * np.cos(a)], -1))
    sk = np.array(rows)
    o.put('skirt', cloth(sk, .022, 'shade', 'hide_in', wrap=True, inner=4, hem=(0, 0, 0, 1)), skirt_rule, .8)
    # the leather apron: from the breast to the knee, scarred
    zf = lambda y: float(np.interp(y, [.84, 1.40, 1.58, 1.72, 1.90, 2.02], [.355, .275, .262, .268, .262, .225]))
    ys = np.r_[np.linspace(1.985, 1.60, 9), np.linspace(1.54, .66, 13)]
    hw = lambda y: float(np.interp(y, [.66, 1.5, 1.62, 1.99], [.265, .235, .225, .165]))
    P = np.array([[(x * hw(y) * 1.0, y + (.02 * math.sin(x * 7 + 1) - .015 if y < .7 else 0), zf(y) + .040 - .052 * (x * hw(y) / .24) ** 2 + .010 * math.sin(x * 6 + y * 3) * (y < 1.5)) for x in np.linspace(-1, 1, 15)] for y in ys])
    g = cloth(P, .018, 'apronw', inner='full', hem=(1, 1, 1, 1))
    for s in (0, -1):
        q = P[0, s]
        e = 1 if s else -1
        g.merge(rivet(Frame(q + [-.022 * e, -.028, .012], (0, .1, 1)), .017, .010, 'iron', 10))
        g.merge(sweep(catmull([q + [-.02 * e, -.02, .010], (e * .160, 2.075, .165), (e * .165, 2.135, .0), (e * .110, 2.075, -.180), (0, 1.90, -.270)], 22), (e * .3, .6, .6), strap_profile(.050, .012), 'apronw'))
    o.put('apron', g, lambda p, Q: spined(W.torso(.1))(p, Q) if p[1] > 1.55 else skirt_rule(p, Q), .9)
    g = ring([(1.640, .306, .312, .004), (1.625, .318, .328, .004), (1.545, .322, .332, .004), (1.530, .310, .318, .004)], 'iron_dk', 40, inner=None, hem=(0, 0, 0, 0))
    for q in np.linspace(0, 2 * math.pi, 12, endpoint=False):
        g.merge(rivet(Frame((.320 * math.sin(q), 1.585, .004 + .330 * math.cos(q)), (math.sin(q), 0, math.cos(q))), .018, .010, 'iron', 9))
    o.put('belt', g, spined(W.torso(0)), 1.1)
    # the chain of the gate: over the left shoulder, across the breast to the belt, round the back, and one end left hanging
    q = catmull([(-.265, 2.090, -.02), (-.250, 2.060, .150), (-.130, 1.930, .318), (.060, 1.760, .362), (.235, 1.610, .330), (.365, 1.500, .100), (.330, 1.570, -.160), (.130, 1.760, -.310), (-.110, 1.960, -.300), (-.250, 2.080, -.140), (-.265, 2.090, -.02)], 140)
    q = hug(q, [o.p[n]['geo'] for n in ('shirt', 'apron', 'belt')], .030)
    g = chain(q, up=lambda p: norm(p * [1, 0, 1]))
    g.merge(chain(catmull([(.300, 1.520, .230), (.330, 1.30, .270), (.345, 1.02, .300)], 40), up=lambda p: norm(p * [1, 0, 1])))
    o.put('chain', g, lambda p, Q: spined(W.torso(.25))(p, Q) if p[1] > 1.52 else skirt_rule(p, Q), 1.0)
    # arms like posts, sleeves rolled up, iron round the wrists
    out, moved = reach(o, .085, 1.05, 1.96, 1.52)
    o.put('sleeve', T.sleeve('hide', 1.70, .98, 'hide').map(out), moved(WA.sleeve_rule), .85, True)
    o.put('arm', tube([(SHX, 1.84, 0), (SHX, 1.66, 0), (SHX, 1.56, .0), (SHX, 1.40, .002)], (.066, .066, .064, .048), 'still', 14, 12).map(out), moved(W.arm()), .5, True)
    o.put('cuff', T.cuff_strap(1.470, .064, 'iron_dk').map(out), moved(W.arm()), .8, True)
    o.put('hand', T.remat(T.bare(GA.glove(curl=(40, 62, 68, 68))), {'skin': 'still'}).map(out), moved(GA.hand_rule), 1.0, True)
    hand = np.array([SHX - .035 + .085, 1.36, .015])
    hand[1] = 1.96 + (1.325 - 1.96) * 1.05
    g = Geo()                                                                              # right: the crank of the windlass
    k = hand
    g.merge(sweep([k + [0, 0, -.13], k + [0, 0, .30]], (0, 1, 0), np.array(tube_profile(.026, 9)), 'iron'))
    g.merge(sweep([k + [0, .035, .285], k + [0, -.36, .285]], (0, 0, 1), np.array([(-.034, -.018), (.034, -.018), (.034, .018), (-.034, .018)]), 'iron_dk'))
    g.merge(sweep([k + [0, -.325, .24], k + [0, -.325, .52]], (0, 1, 0), np.array(tube_profile(.040, 10)), 'grip'))
    g.merge(sweep([k + [0, -.325, .52], k + [0, -.325, .545]], (0, 1, 0), np.array(tube_profile(.052, 10)), 'iron'))
    g.merge(sweep([k + [0, .0, .265], k + [0, 0, .312]], (0, 1, 0), np.array(tube_profile(.052, 10)), 'iron'))
    o.put('crank', g, RIGID('handR'), 1.0)
    g = Geo()                                                                              # left: the hook
    k = hand * [-1, 1, 1]
    g.merge(sweep([k + [0, .02, -.075], k + [0, -.0, .085]], (0, 1, 0), np.array(tube_profile(.028, 9)), 'grip'))
    A = np.linspace(R(80), R(-205), 24)
    q = k + np.array([0, -.255, .0]) + np.stack([0 * A, .150 * np.sin(A), .150 * np.cos(A)], -1)
    q = np.vstack([[k + [0, -.01, 0], k + [0, -.05, .002]], q])
    g.merge(sweep(catmull(q, 44), (1, 0, 0), np.array(tube_profile(1.0, 9)) * .030, 'iron', scale=lambda t: (1.0 if t < .7 else max(.05, 1 - (t - .7) / .3),) * 2))
    o.put('hook', g, RIGID('handL'), 1.0)
    o.put('drip', drips([((SHX + dx, 1.20 + dy, dz), L, .013) for dx, dy, dz, L in ((-.045, .02, .045, .15), (-.030, .0, .0, .24), (-.040, .02, -.040, .11))]).map(out), RIGID('handR'), .6, True)
    o.legs('shade')
    for n in ('pants', 'shin', 'boot'):
        o.p[n]['geo'] = o.p[n]['geo'].map(lambda V: np.c_[.012 + V[:, 0] * 1.10, V[:, 1], V[:, 2] * 1.06])
    F.shoes(o, 0x2a211e)
    o.height = 2.68
    return o


# ------------------------------------------------------------------------------------------------ the foam

FOAM = dict(root=(0, .42, 0), b1=(.30, .28, .12), b2=(-.26, .26, -.10), b3=(.04, .72, -.14), neck=(0, .66, 0), head=(0, .82, 0))
FOAM_PARENT = dict(root=None, b1='root', b2='root', b3='root', neck='root', head='neck')


def foam():
    """a clump of pale bubbles that drifts, and the head and shoulders of somebody who comes up in it"""
    MA.TABLE['bub'] = (0xb8c9a8, 0x86a080, 0xe4efd4, None, .24, 0, .02, 'skin')
    MA.TABLE['bead'] = (0x9cb88a, 0x6a8a64, 0xd8e8c4, None, .24, 0, .02, 'skin')
    MA.TABLE['body'] = (0x6f8468, 0x4a5c48, 0xb8cca4, None, .42, 0, .30, 'leather')
    MA.TABLE['hole'] = (0x232d26, 0x18201a, 0x3a463a, None, .4, 0, 0, 'skin')
    o = Foe()
    o.creature = FOAM, FOAM_PARENT
    rnd = np.random.default_rng(12)
    big = dict(root=((0, .42, 0), .34), b1=((.30, .28, .12), .22), b2=((-.26, .26, -.10), .20), b3=((.04, .72, -.14), .17))
    for b, (c, r) in big.items():
        c = np.array(c)
        g = egg('bub', c, np.full(3, r), 34, 24)
        others = [(np.array(q), s) for k, (q, s) in big.items() if k != b]
        placed = []
        for _ in range(900):                                                                # small ones settle on the big one, thicker in the seams
            d = norm(rnd.normal(size=3))
            s = r * rnd.choice([.10, .14, .19, .27], p=[.42, .30, .20, .08])
            p = c + d * (r + s * .28)
            seam = min(abs(np.linalg.norm(p - q) - t) for q, t in others)
            if rnd.uniform() > math.exp(-(seam / .07) ** 2) * .95 + .10 or any(np.linalg.norm(p - q) < t - s * .3 for q, t in others):
                continue
            if any(np.linalg.norm(p - q) < (s + t) * .80 for q, t in placed) or len(placed) > 34:
                continue
            placed.append((p, s))
            g.merge(egg('bead' if rnd.uniform() < .3 else 'bub', p, np.full(3, s), 12, 8))
        o.put(b, g, RIGID(b), .8)
    # somebody: the head bent, a mouth open for air, shoulders, two hands on the rim of the bubble
    hc = np.array([0, .940, .060])

    def face(P):
        P = P.copy()
        x, y, z = P[..., 0] - hc[0], P[..., 1] - hc[1], P[..., 2] - hc[2]
        f = smooth(0, .05, z)
        for sx in (-1, 1):
            P[..., 2] -= .026 * f * np.exp(-((x - sx * .042) / .020) ** 2 - ((y - .012) / .016) ** 2)
        P[..., 2] -= .030 * f * np.exp(-(x / .020) ** 2 - ((y + .062) / .020) ** 2)
        P[..., 2] += .014 * f * np.exp(-(x / .012) ** 2 - ((y + .014) / .026) ** 2)
        return P
    g = egg('body', hc, np.array([.108, .140, .116]), 44, 34, face)
    for sx, y, w, h in ((-1, .012, .014, .010), (1, .012, .014, .010), (0, -.062, .013, .016)):
        p = hc + np.array([sx * .042, y, 0])
        z = .116 * math.sqrt(max(0, 1 - (sx * .042 / .108) ** 2 - (y / .140) ** 2)) - .022
        g.merge(pad([(w * math.cos(q), h * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 12, endpoint=False)], .006, .002, 'hole', Frame(p + [0, 0, z], (sx * .3, 0, 1)), True, 1))
    o.put('head', g, RIGID('head'), 1.4)
    g = tube([(0, .66, -.02), (0, .79, .0), (0, .90, .03)], (.075, .048, .050), 'body', 14, 9)
    for s in (-1, 1):
        g.merge(tube([(0, .775, -.01), (s * .090, .768, -.005), (s * .170, .720, .02), (s * .200, .600, .07)], (.050, .060, .056, .044), 'body', 12, 14))
        w = np.array([s * .175, .610, .262])
        g.merge(tube([(s * .175, .560, .05), (s * .190, .620, .150), w], (.040, .034, .026), 'body', 10, 9))
        for i, dx in enumerate((-.033, -.011, .011, .033)):
            q = catmull([w + [dx * .5, 0, 0], w + [dx, .012, .030], w + [dx * 1.5, -.016, .070], w + [dx * 1.7, -.070, .084]], 8)
            g.merge(sweep(q, (1, 0, 0), np.array(tube_profile(1.0, 6)) * .0125, 'body', scale=lambda t: (max(.3, 1 - .5 * t),) * 2))
    o.put('shoulders', g, lambda p, P: {'neck': 1.0}, 1.0)
    g = Geo()
    for i in range(11):
        u = math.pi * (.62 + .76 * i / 10)
        p, q = hc + np.array([.098 * math.sin(u), -.05 + .03 * math.sin(i * 2.1), .100 * math.cos(u)]), np.array([.23 * math.sin(u), .655, .20 * math.cos(u)])
        g.merge(sweep(catmull([p, p * .55 + q * .45 - [0, .045, 0], q], 9), (math.cos(u), 0, -math.sin(u)), np.array(tube_profile(1.0, 6)) * [.020, .006], 'bead', scale=lambda t: (.55 + .9 * abs(t - .5) * 2, 1)))
    o.put('film', g, lambda p, P: (lambda k: {'neck': 1 - k, 'head': k})(float(smooth(.68, .84, p[1]))), 1.0)
    pts = []
    for i in range(9):
        u = i * 2.4
        pts.append((np.array([.16 * math.sin(u), .14, .14 * math.cos(u)]), .10 + .05 * (i % 3), .022))
    MA.TABLE['drop'] = MA.TABLE['bead']
    o.put('drip', drips(pts, seed=1), RIGID('root'), .8)
    o.height = 1.02
    return o


# ------------------------------------------------------------------------------------------------ the echo of the village (the boss)

def grasp(p, d, L=.34, mat='still', seed=0):
    """a hand that comes out of the water at p, reaching along d"""
    rnd = np.random.default_rng(seed)
    p, d = np.asarray(p, float), norm(np.asarray(d, float))
    s = norm(np.cross(d, (0, 1, 0)))
    u = np.cross(s, d)
    w = p + d * L + u * .06
    g = tube([p - d * .16, p + d * L * .5 + u * .05, w], (.062, .046, .032), mat, 11, 10)
    g.merge(egg(mat, w + d * .045, np.array([.046, .040, .046]), 12, 9))
    for i, x in enumerate((-.040, -.014, .014, .040)):
        q = catmull([w + s * x * .8 + d * .05, w + s * x * 1.3 + d * .115 + u * .02, w + s * x * 1.6 + d * (.180 - .02 * abs(i - 1.5)) - u * .015, w + s * x * 1.7 + d * .205 - u * .065], 9)
        g.merge(sweep(q, s, np.array(tube_profile(1.0, 6)) * .0145, mat, scale=lambda t: (max(.3, 1 - .55 * t),) * 2))
    q = catmull([w + s * .035, w + s * .085 + d * .045, w + s * .105 + d * .100 - u * .02], 7)
    g.merge(sweep(q, u, np.array(tube_profile(1.0, 6)) * .0150, mat, scale=lambda t: (max(.35, 1 - .5 * t),) * 2))
    return g


def echo():
    """what the whole village left behind: the fisher's hat, somebody's apron, the keeper's chain, a hook and a net, on a body of water;
    under its surface the others press up"""
    water(0x232a2e, 0x7f97a4, 0x3c4b54)
    dye('sepia', 0xa39278, .86, edge=1.35)
    dye('sepia_in', 0x40382e)
    dye('wax', 0xd8b88a, .84, edge=1.2)
    dye('wax_in', 0x5b4c36)
    dye('hatf', 0x40382e, .85, edge=1.8)
    dye('hatb', 0x7f7a48, .80, edge=1.4)
    dye('rope', 0x9a7c56, .92, edge=1.3)
    dye('net_in', 0x3a3226, .95)
    dye('cork', 0x8a5a40, .85, edge=1.3)
    MA.TABLE['sea'] = (0x2f3c44, 0x1b2429, 0x7f97a4, None, .42, 0, .35, 'leather')
    MA.TABLE['iron'] = (0x908c84, 0x545049, 0xc0b8ac, None, .52, 1, .35, 'metal')
    MA.FADE.update(wax=(0x4a4a44, .30, .80), sepia=(0x5a5a54, .16, .6))
    o = Foe()
    o.put('head', egg('still', np.array([0, 2.395, .000]), np.array([.150, .195, .155]), 26, 20), RIGID('head'), .8)
    o.put('pool', pool_face((0, 2.370, .140), .125, .165, off=(.12, -.30), rings=(), sag=.045), RIGID('head'), .7)
    o.put('neck', tube([(0, 2.02, -.01), (0, 2.30, .0)], (.120, .095), 'still', 16, 6), W.neck(), .6)
    hat = T.felt_hat('hatf', 'hatb').map(lambda V: np.c_[V[:, 0] * 1.34, V[:, 1] + .095 - .16 * np.maximum(0, np.hypot(V[:, 0], V[:, 2]) - .20) * (1 - .9 * smooth(.0, .15, V[:, 2])) + .012 * np.sin(5 * np.arctan2(V[:, 0], V[:, 2])) * (np.hypot(V[:, 0], V[:, 2]) > .3), V[:, 2] * 1.34])
    o.put('hat', hat, RIGID('head'), .9)
    # the veil behind the hat
    a = np.linspace(R(112), R(248), 25)
    rows = []
    for t in np.linspace(0, 1, 16):
        w, d = .235 + .24 * t ** .7, .235 + .25 * t ** .7
        f = 1 + .05 * t * np.cos(11 * a)
        y = 2.585 - 1.06 * t - smooth(.7, 1, t) * (.06 * np.sin(8 * a) + .04 * np.sin(17 * a))
        rows.append(np.stack([w * f * np.sin(a), y, -.02 + d * f * np.cos(a)], -1))
    o.put('veil', cloth(np.array(rows), .012, 'sepia', 'sepia_in', inner='full', hem=(0, 1, 1, 1)), lambda p, P: {'head': float(smooth(2.12, 2.42, p[1])), 'spine': 1 - float(smooth(2.12, 2.42, p[1]))}, .8)
    wide = T.stout(1.26, 1.16, .020)
    o.put('shirt', T.shirt('sepia', 1.40, 0).map(wide), spined(W.torso(.35)), .9)
    # two torn wraps over the shoulders, one of them somebody else's
    for name, mat, inner, drop, lift, ph, gap in (('wrap', 'sepia', 'sepia_in', .60, .0, 0, 10), ('wrap2', 'wax', 'wax_in', .34, .045, 2, 26)):
        a = np.linspace(R(gap), R(360 - gap), 73)
        rows = []
        for t in np.linspace(0, 1, 15):
            w, d = np.interp(t, [0, .14, .4, 1], [.190, .375, .490, .530]) + lift, np.interp(t, [0, .14, .4, 1], [.170, .240, .300, .345]) + lift
            y = 2.105 + lift * .5 - t * (drop + .10 * np.cos(2 * a + ph) + .05 * np.sin(3 * a + ph)) - smooth(.6, 1, t) * (.045 * np.sin(7 * a + ph) + .035 * np.sin(16 * a) + .020 * np.sin(31 * a))
            f = 1 + .030 * t * np.cos(9 * a + ph)
            rows.append(np.stack([w * f * np.sin(a), y, -.014 + d * f * np.cos(a)], -1))
        o.put(name, cloth(np.array(rows), .016, mat, inner, inner='full', hem=(1, 1, 0, 1)), WA.cape_rule, .9)
    # the body of water: it widens to the ground, and is not empty
    n = 132
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    V = np.linspace(0, 1, 52)
    Q = []
    for t in V:
        yy = 1.72 + (.02 - 1.72) * t
        w = np.interp(t, [0, .08, .22, .5, .8, 1], [.300, .285, .325, .480, .760, 1.080])
        d = np.interp(t, [0, .08, .22, .5, .8, 1], [.245, .240, .285, .440, .690, .950])
        run = .055 * smooth(.05, .6, t) * np.cos(9 * a + 1.3 * np.sin(2 * a) + 2.0 * t) + .020 * smooth(.2, 1, t) * np.cos(23 * a - 3 * t)
        f = 1 + run + .05 * smooth(.75, 1, t) * np.cos(5 * a)
        Q.append(np.stack([w * f * np.sin(a), np.full(n, yy), -.02 + d * f * np.cos(a)], -1))
    Q = np.array(Q)
    N = norm(np.stack([Q[..., 0], np.zeros(Q.shape[:2]), Q[..., 2]], -1))
    faces = [(R(34), 1.02, .150), (R(-28), .72, .175), (R(78), .60, .165), (R(-84), .98, .150), (R(150), .80, .165), (R(-146), .60, .175)]
    for az, y, s in faces:
        i = int(np.argmin(np.abs(Q[:, 0, 1] - y)))
        j = int(np.argmin(np.abs(np.angle(np.exp(1j * (a - az))))))
        c, nn = Q[i, j].copy(), N[i, j]
        e = norm(np.cross((0, 1, 0), nn))
        D = Q - c
        u, v = (D @ e) / s, D[..., 1] / (s * 1.32)
        front = (Q @ nn) > 0
        r2 = u ** 2 + v ** 2
        h = np.sqrt(np.maximum(0, 1 - r2)) * .80 + .22 * np.exp(-np.maximum(0, r2 - .6) * 1.8)
        for sx in (-1, 1):
            h -= .30 * np.exp(-((u - sx * .40) / .22) ** 2 - ((v - .08) / .15) ** 2)
        h -= .34 * np.exp(-(u / .22) ** 2 - ((v + .52) / .16) ** 2)
        h += .14 * np.exp(-(u / .14) ** 2 - ((v + .10) / .22) ** 2)
        Q += (np.where(front & (r2 < 6), h, 0) * s)[..., None] * nn
    Q[-1, :, 1] = .015
    o.put('sea', cloth(Q, .016, 'sea', wrap=True, inner=4, hem=(0, 0, 0, 0)), skirt_rule, 1.3)
    g = Geo()
    for az, y, r, up, sd in ((R(58), 1.06, .46, .55, 1), (R(8), .62, .72, .8, 2), (R(-54), .92, .55, .35, 3), (R(-118), .72, .66, .7, 4), (R(118), .92, .54, .5, 5), (R(182), .70, .62, .8, 6)):
        q = np.array([math.sin(az), 0, math.cos(az)])
        g.merge(grasp(q * [r, 0, r * .86] + [0, y, 0], q + [.25 * math.cos(az), up, -.25 * math.sin(az)], .20, 'sea', sd))
    o.put('hands', g, skirt_rule, 1.0)
    # the apron of a house or a shop
    zf = lambda y: float(np.interp(y, [.80, 1.10, 1.40, 1.58, 1.72, 1.90, 2.02], [.660, .500, .345, .290, .290, .290, .245]))
    ys = np.r_[np.linspace(1.965, 1.60, 9), np.linspace(1.54, .82, 14)]
    hw = lambda y: float(np.interp(y, [.8, 1.5, 1.62, 1.97], [.300, .240, .230, .170]))
    P = np.array([[(x * hw(y), y - (.05 * math.sin(x * 5 + 1) + .035 * math.sin(x * 13)) * smooth(1.0, .82, y), zf(y) + .045 - .075 * (x * hw(y) / .24) ** 2 + .016 * math.sin(x * 7 + y * 2) * (y < 1.5)) for x in np.linspace(-1, 1, 17)] for y in ys])
    g = cloth(P, .016, 'wax', 'wax_in', inner='full', hem=(1, 1, 1, 1))
    o.put('apron', g, lambda p, Q: spined(W.torso(.1))(p, Q) if p[1] > 1.55 else skirt_rule(p, Q), .9)
    q = catmull([(-.300, 2.095, -.02), (-.285, 2.065, .170), (-.150, 1.920, .330), (.060, 1.750, .365), (.245, 1.590, .330), (.360, 1.470, .100), (.330, 1.570, -.190), (.130, 1.760, -.320), (-.110, 1.960, -.320), (-.280, 2.085, -.160), (-.300, 2.095, -.02)], 120)
    q = hug(q, [o.p[k]['geo'] for k in ('shirt', 'apron', 'wrap', 'wrap2')], .034)
    g = chain(q, .062, .0190, up=lambda p: norm(p * [1, 0, 1]))
    g.merge(chain(catmull([(.250, 1.50, .400), (.300, 1.22, .500), (.340, .86, .680)], 40), .062, .0190, up=lambda p: norm(p * [1, 0, 1])))
    o.put('chain', g, lambda p, Q: spined(W.torso(.25))(p, Q) if p[1] > 1.50 else skirt_rule(p, Q), 1.0)
    # arms that are too long
    out, moved = reach(o, .210, 1.72, 1.96, 1.40)
    sl = T.sleeve('sepia', 1.56, 1.08, 'wax')
    flare = lambda V: np.c_[(V[:, 0] - SHX) * (1 + .55 * smooth(1.84, 1.58, V[:, 1])) + SHX, V[:, 1] - .05 * smooth(1.66, 1.56, V[:, 1]) * np.sin(3 * np.arctan2(V[:, 0] - SHX, V[:, 2])), V[:, 2] * (1 + .60 * smooth(1.84, 1.58, V[:, 1]))]
    under = lambda V: np.c_[SHX + (V[:, 0] - SHX) * (1 - .26 * smooth(1.72, 1.86, V[:, 1])) - .03 * smooth(1.72, 1.86, V[:, 1]), V[:, 1] - .04 * smooth(1.78, 1.92, V[:, 1]), V[:, 2] * (1 - .26 * smooth(1.72, 1.86, V[:, 1]))]
    o.put('sleeve', sl.map(flare).map(under).map(out), moved(WA.sleeve_rule), .85, True)
    o.put('cap', egg('sepia', np.array([SHX + .125, 1.862, -.004]), np.array([.165, .150, .170]), 18, 12), spined(W.torso(.45)), .6, True)
    o.put('arm', tube([(SHX, 1.70, 0), (SHX, 1.62, 0), (SHX, 1.40, .002)], (.066, .056, .044), 'still', 13, 12).map(out), moved(W.arm()), .7, True)
    h = wet_hand((44, 58, 62, 62), 1.10).map(lambda V: np.c_[SHX + (V[:, 0] - SHX) * 1.22, V[:, 1], V[:, 2] * 1.22])
    o.put('hand', h.map(out), moved(GA.hand_rule), 1.0, True)
    k = np.array([SHX - .035 * 1.40 + .210, 1.96 + (1.325 - 1.96) * 1.72, .020])
    g = Geo()
    g.merge(sweep([k + [0, .02, -.105], k + [0, -.0, .115]], (0, 1, 0), np.array(tube_profile(.030, 9)), 'grip'))
    A = np.linspace(R(80), R(-215), 28)
    q = k + np.array([0, -.330, .0]) + np.stack([0 * A, .195 * np.sin(A), .195 * np.cos(A)], -1)
    q = np.vstack([[k + [0, -.01, 0], k + [0, -.06, .002]], q])
    g.merge(sweep(catmull(q, 50), (1, 0, 0), np.array(tube_profile(1.0, 9)) * .038, 'iron', scale=lambda t: (1.0 if t < .7 else max(.05, 1 - (t - .7) / .3),) * 2))
    o.put('hook', g.map(lambda V: np.c_[V[:, 0] + .62 * np.maximum(0, k[1] - .04 - V[:, 1]), V[:, 1] + .16 * np.maximum(0, k[1] - .04 - V[:, 1]), V[:, 2]]), RIGID('handR'), 1.0)   # it leans out, clear of the water
    kl = k * [-1, 1, 1]                                                                    # the net hangs like a full bag
    g = net_bundle(kl + [0, -.46, 0], (.185, .270, .185), 5)
    for i in range(6):
        u = i * math.pi / 3
        g.merge(sweep(catmull([kl + [0, .02, 0], kl + [.03 * math.sin(u), -.08, .03 * math.cos(u)], kl + [.12 * math.sin(u), -.26, .12 * math.cos(u)]], 7), (math.cos(u), 0, -math.sin(u)), np.array(tube_profile(.013, 5)), 'rope'))
    o.put('net', g.map(lambda V: np.c_[V[:, 0], np.where(V[:, 1] < .20, .20 + (V[:, 1] - .20) * .35, V[:, 1]), V[:, 2]]), RIGID('handL'), .8)   # its ends lie on the water, not under the floor
    o.height = 2.86
    return o


def ghost():
    """one of those who are not quite in the same time: a pale outline, a head without a face, arms"""
    dye('pall', 0xd8b88a, .9, edge=1.25)
    MA.TABLE['pallid'] = (0xe2c9a2, 0xa08a68, 0xf4e6cc, None, .7, 0, .25, 'leather')
    o = Foe()
    hc = np.array([0, 2.400, .010])

    def face(P):
        P = P.copy()
        x, y, z = P[..., 0], P[..., 1] - hc[1], P[..., 2] - hc[2]
        f = smooth(0, .06, z)
        for sx in (-1, 1):
            P[..., 2] -= .034 * f * np.exp(-((x - sx * .058) / .030) ** 2 - ((y - .010) / .024) ** 2)
        P[..., 2] -= .026 * f * np.exp(-(x / .034) ** 2 - ((y + .100) / .022) ** 2)
        P[..., 2] += .018 * f * np.exp(-(x / .018) ** 2 - ((y + .030) / .040) ** 2)
        return P
    o.put('head', egg('pallid', hc, np.array([.142, .200, .160]), 40, 30, face), RIGID('head'), 1.2)
    o.put('neck', tube([(0, 2.00, -.02), (0, 2.12, -.01), (0, 2.30, .005)], (.130, .082, .080), 'pallid', 16, 8), W.neck(), .7)
    o.put('shirt', T.shirt('pall', 1.44).map(T.stout(1.22, 1.14, .015)), spined(W.torso(.35)), .9)
    out, moved = reach(o, .100, 1.38, 1.96, 1.24)
    o.put('sleeve', T.sleeve('pall', 1.54, 1.04, 'pall').map(out), moved(WA.sleeve_rule), .8, True)
    o.put('arm', tube([(SHX, 1.84, 0), (SHX, 1.64, 0), (SHX, 1.40, .002)], (.062, .052, .040), 'pallid', 12, 10).map(out), moved(W.arm()), .7, True)
    o.put('hand', wet_hand((10, 16, 22, 26), 1.25, 'pallid').map(out), moved(GA.hand_rule), 1.0, True)
    a = np.linspace(math.pi, 3 * math.pi, 60, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, 12):
        w, d = np.interp(t, [0, .3, 1], [.225, .270, .400]), np.interp(t, [0, .3, 1], [.190, .230, .340])
        f = 1 + .05 * t * np.cos(8 * a + 1)
        rows.append(np.stack([w * f * np.sin(a), 1.62 - .72 * t + smooth(.7, 1, t) * .06 * np.sin(6 * a), d * f * np.cos(a)], -1))
    o.put('skirt', cloth(np.array(rows), .014, 'pall', wrap=True, inner=3, hem=(0, 0, 0, 1)), skirt_rule, .8)
    o.height = 2.62
    return o


PEOPLE = dict(echo=echo, ghost=ghost, mirror=mirror, copy=copy, fisher=fisher, keeper=warden, foam=foam)
