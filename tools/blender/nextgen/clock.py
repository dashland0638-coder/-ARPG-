"""ENEMY-REBUILD-001: the foes of the clock tower. What they are stays: a clock case that walks with a dial for a face (gearSoldier, the sprinter
with its extra wheels, the gunner with a hoop for a bow), a person of another time who is cut into slices that no longer sit on each other
(timeEcho, echoTwin), a barrel of armour with a dial in its chest and a pendulum in front (clockGuardian), and the warden: a wheel for a body,
clock hands for arms, a pendulum for legs, a face that keeps the wrong time.

Built at the size and around the joints of the figures they replace (Pivots, ship.py). Arms and legs are modelled hanging straight: the game bends them
(src/render/clock-figure.js). +x is their right side.
"""
import math

import numpy as np

import foes as F
import mats as MA
from geo import Frame, Geo, catmull, cloth, norm, pad, rivet, rounded_rect, smooth, sweep, tube_profile
from ship import Pivots, along, ragged, strip
from tavern import RIGID, dye

R = np.radians
Foe, ring, tube, egg = F.Foe, F.ring, F.tube, F.egg
TAU = 2 * math.pi
Z = (0, 0, 1)


def works(blue=False):
    MA.TABLE['iron'] = (0x3d4452, 0x282d38, 0x8f9ab0, None, .50, 1, .40, 'metal') if blue else (0x494340, 0x302b29, 0xa08d78, None, .52, 1, .45, 'metal')
    MA.TABLE['case'] = (0x323a4b, 0x212734, 0x76839c, None, .46, 1, .30, 'metal') if blue else (0x45362c, 0x2d231d, 0x8d7258, None, .55, 0, .45, 'leather')
    MA.TABLE['brass'] = (0xb08a4c, 0x775627, 0xe6c888, None, .33, 1, .22, 'metal')
    MA.TABLE['worn'] = (0x8a6638, 0x54401f, 0xc6a066, None, .45, 1, .45, 'metal')
    MA.TABLE['steel'] = (0x9aa3ad, 0x6d757f, 0xdde4ea, None, .30, 1, .20, 'metal')
    MA.TABLE['blued'] = (0x2b3450, 0x1a2036, 0x7486b4, None, .30, 1, .20, 'metal')
    MA.TABLE['dial'] = (0xe2d6b6, 0xc4b189, 0xf2ead2, None, .42, 0, .22, 'leather')
    MA.TABLE['ink'] = (0x1d1916, 0x14110f, 0x3a332c, None, .5, 0, 0, 'skin')
    MA.TABLE['pit'] = (0x0d0b0a, 0x080706, 0x1c1815, None, .7, 0, 0, 'skin')
    MA.TABLE['iris'] = (0xffb032, 0xc05a10, 0xffe07a, None, .22, 0, .5, 'skin')
    MA.TABLE['eye'] = (0xffffff, 0xffffff, 0xffffff, None, .3, 0, 0, 'skin')


# ------------------------------------------------------------------------------------------------ turned, toothed and sawn parts

def hoop(ro, ri, h, b, a, mat, f=None):
    """a flat closed band in the plane of f: outer and inner radius per angle, thick 2h, edges bevelled by b"""
    a = np.asarray(a, float)
    ro, ri = (np.broadcast_to(np.asarray(v, float), a.shape) for v in (ro, ri))
    rows = [(ri, -h + b), (ri, h - b), (ri + b, h), (ro - b, h), (ro, h - b), (ro, -h + b), (ro - b, -h), (ri + b, -h), (ri, -h + b)]
    P = np.array([np.stack([r * np.cos(a), r * np.sin(a), np.full(len(a), z)], -1) for r, z in rows])
    g = cloth(P, .001, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
    return g.map(f.map) if f else g


def lathe(rows, mat, f=None, n=28):
    """turned round the axis of f; rows (radius, height), from the middle of the front outward and round the back"""
    a = np.linspace(0, TAU, n, endpoint=False)
    P = np.array([np.stack([max(r, .0006) * np.cos(a), max(r, .0006) * np.sin(a), np.full(n, z)], -1) for r, z in rows])
    g = cloth(P, .001, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
    return g.map(f.map) if f else g


def cap(r, h, mat, f, n=20, b=None):
    b = b or min(r, h) * .3
    return lathe([(0, h), (r - b, h), (r - b * .3, h - b * .3), (r, h - b), (r, 0), (r * .5, 0)], mat, f, n)


def wheel(r, h, teeth, mat, f=None, spokes=5, rim=.20, hub=.24, tip=1.20, curve=.22, hubmat=None):
    """a clock wheel: teeth, a thin rim, curved spokes, a turned hub"""
    k = np.array([0, .10, .40, .50, .75])
    m = np.array([1, tip, tip, 1, 1.0])
    a = np.concatenate([(i + k) / teeth * TAU for i in range(teeth)])
    g = hoop(np.tile(m, teeth) * r, r * (1 - rim), h, min(h * .4, r * .02), a, mat)
    for i in range(spokes):
        q = i / spokes * TAU
        t = np.linspace(0, 1, 6)
        rr = r * (hub * .7 + (1 - rim * .8 - hub * .7) * t)
        aa = q + curve * np.sin(t * math.pi)
        g.merge(sweep(np.stack([rr * np.cos(aa), rr * np.sin(aa), 0 * t], -1), Z, np.array(rounded_rect(1, 1, .18, 1)) * [r * .13, h * 1.5], mat, scale=lambda t: (1.25 - .7 * math.sin(t * 2.6), 1)))
    H = h * 1.7
    g.merge(lathe([(0, H * 1.25), (r * hub * .35, H * 1.25), (r * hub * .42, H), (r * hub * .9, H), (r * hub, H * .7), (r * hub, -H * .7), (r * hub * .9, -H), (0, -H)], hubmat or mat, None, 18))
    return g.map(f.map) if f else g


def block(c, w, h, d, mat, bev=.012, r=None, n=Z, up=(0, 1, 0)):
    """a sawn block round c, its front toward n"""
    f = Frame(np.asarray(c, float) - norm(np.asarray(n, float)) * d / 2, n, up)
    return pad(rounded_rect(w, h, r or bev * 1.2, 2), d, bev, mat, f, back=True)


def rod(p, q, r, mat, n=9, prof=None):
    p, q = np.asarray(p, float), np.asarray(q, float)
    return sweep([p, (p + q) / 2, q], Z if abs(norm(q - p)[2]) < .8 else (0, 1, 0), np.array(tube_profile(1.0, n)) * r, mat, scale=prof)


def coil(p, q, R_, r, turns, mat, n=None):
    p, q = np.asarray(p, float), np.asarray(q, float)
    f = Frame(p, q - p, (0, 0, 1) if abs(norm(q - p)[1]) > .8 else (0, 1, 0))
    t = np.linspace(0, 1, n or int(turns * 11))
    L = np.linalg.norm(q - p)
    P = np.stack([R_ * np.cos(t * turns * TAU), R_ * np.sin(t * turns * TAU), t * L], -1)
    return sweep(f.map(P), f.n, np.array(tube_profile(r, 6)), mat)


def ball(c, r, mat, seam=None, n=18):
    g = egg(mat, np.asarray(c, float), np.full(3, r) if np.isscalar(r) else np.asarray(r, float), n, max(8, n * 2 // 3))
    if seam:
        g.merge(hoop(r * 1.06, r * .90, r * .12, r * .03, np.linspace(0, TAU, 22, endpoint=False), seam, Frame(c, (0, 0, 1))))
    return g


def dial(f, r, seed=0, crack=True, marks=12):
    """a clock face in a turned bezel. f: its middle, looking outward"""
    g = lathe([(0, .0), (r * .82, .0), (r * .86, -.004)], 'dial', f, 40)
    g.merge(lathe([(r * .84, -.010), (r * .86, r * .09), (r * .93, r * .135), (r * 1.03, r * .11), (r * 1.08, r * .02), (r * 1.08, -r * .22), (r * 1.02, -r * .30), (r * .98, -r * .32)], 'brass', f, 40))
    g.merge(lathe([(r * 1.00, -r * .20), (r * 1.00, -r * .50), (r * .90, -r * .72), (r * .55, -r * .86), (0, -r * .90)], 'iron', f, 32))
    for i in range(marks):
        a = i * TAU / marks
        c, s = math.sin(a), math.cos(a)
        L, w = (r * .20, r * .070) if i % 3 == 0 else (r * .13, r * .035)
        q = Frame(f.at(c * r * .70, s * r * .70, .0002), f.n, f.u * s + f.r * c)
        g.merge(pad([(-w / 2, -L / 2), (w / 2, -L / 2), (w * .7, L / 2), (-w * .7, L / 2)], r * .014, r * .004, 'ink', q, steps=1))
    if crack:
        rnd = np.random.default_rng(seed)
        for a0 in (rnd.uniform(3.4, 4.2), rnd.uniform(5.0, 5.8)):
            t = np.linspace(.20, .83, 7)
            a = a0 + np.cumsum(rnd.uniform(-.17, .17, 7))
            g.merge(sweep([f.at(r * k * math.cos(q), r * k * math.sin(q), .001) for k, q in zip(t, a)], f.n, np.array(tube_profile(1.0, 4)) * [r * .013, r * .008], 'pit', scale=lambda t: (1.3 - t, 1)))
    return g


def pointer(L, w, h, mat, ringed=True, tail=.16):
    """a clock hand in the x-y plane, its axle at the origin, pointing up: a Breguet hand with an open moon"""
    g = lathe([(0, h * 1.3), (w * .75, h * 1.2), (w * .95, h * .7), (w * .95, -h)], mat, None, 16)
    m = L * .70 if ringed else L * .5
    rr = w * 1.05
    prof = np.array([(-1, -.35), (0, -1), (1, -.35), (1, .35), (0, 1), (-1, .35)])
    g.merge(sweep([(0, -L * tail, 0), (0, 0, 0), (0, m - (rr if ringed else 0), 0)], Z, prof * [w * .42, h * .8], mat, scale=lambda t: (1.15 - .45 * t, 1)))
    if ringed:
        g.merge(hoop(rr * 1.05, rr * .62, h * .8, h * .3, np.linspace(0, TAU, 20, endpoint=False), mat, Frame((0, m, 0), Z)))
    g.merge(sweep([(0, m + rr * .8 if ringed else m, 0), (0, (m + L) / 2 + rr * .3, 0), (0, L, 0)], Z, prof * [w * .50, h * .8], mat, scale=lambda t: (max(.05, (.55 + 1.1 * t * 2) if t < .25 else 1.15 * (1 - t) / .75), max(.3, 1 - t * .7))))
    return g


def on(g, f):
    return g.map(f.map)


def zed(P):
    """x-y drawings laid along +z: what points up points forward"""
    P = np.asarray(P, float)
    return np.stack([P[:, 2], -P[:, 0], P[:, 1]], -1)


# ------------------------------------------------------------------------------------------------ the soldiers of the clockwork

def gear_pivots(mode):
    t = dict(root=(None, (0, 0, 0), (0, 0, 0)),
             gear=('root', (0, 1.15, .17), (math.pi / 2, 0, 0)), gear2=('root', (.13, 1.02, .18), (math.pi / 2, 0, 0)), pend=('root', (0, .88, -.2), (0, 0, 0)),
             neck=('root', (0, 1.55, 0), (0, 0, 0)), handM=('neck', (0, .07, .17), (0, 0, 0)),
             armR=('root', (.34, 1.32, 0), (0, 0, 0)), elbowR=('armR', (0, -.25, 0), (0, 0, 0)), blade=('elbowR', (0, -.25, 0), (0, 0, 0)),
             armL=('root', (-.34, 1.32, 0), (0, 0, 0)), elbowL=('armL', (0, -.24, 0), (0, 0, 0)), handL=('elbowL', (0, -.24, 0), (0, 0, 0)))
    for i, x in enumerate((-.15, .15)):
        t.update({f'hip{i}': ('root', (x, .84, 0), (0, 0, 0)), f'knee{i}': (f'hip{i}', (0, -.40, 0), (0, 0, 0)), f'foot{i}': (f'knee{i}', (0, -.36, 0), (0, 0, 0))})
    if mode == 'gunner':
        t['nock'] = ('blade', (0, 0, 0), (0, 0, 0))
    if mode == 'sprinter':
        t['rotor'] = ('root', (0, 1.2, -.22), (math.pi / 2, 0, 0))
        for i, s in enumerate((-1, 1)):
            t[f'rotor{i}'] = (f'knee{i}', (s * .085, 0, 0), (0, 0, math.pi / 2))
    return Pivots(t)


UPY = Frame((0, 0, 0), (0, 1, 0), (0, 0, -1))                    # the axis of the old wheels: their own y


def machine_leg(o, J, i, k=1.0, thigh=.40, shin=.36, foot=.08, quick=False, heavy=False):
    s = -1 if i == 0 else 1
    f = J.at(f'hip{i}')
    g = Geo()
    g.merge(cap(.075 * k, .05 * k, 'brass', Frame((s * .030 * k, 0, 0), (s, 0, 0)), 18))
    g.merge(cap(.034 * k, .064 * k, 'iron', Frame((s * .030 * k, 0, 0), (s, 0, 0)), 6))
    g.merge(ball((0, 0, 0), .066 * k, 'iron'))
    w = .058 * k
    for x in (-1, 1):                                                                       # two side bars, a piston between them
        g.merge(sweep([(x * w * .80, -.02, .0), (x * w * .95, -thigh * .55, .008), (x * w * .80, -thigh, 0)], Z, np.array(rounded_rect(1, 1, .2, 1)) * [.024 * k, .062 * k], 'iron', scale=lambda t: (1, 1.2 - .35 * t)))
    g.merge(rod((0, -.05 * k, -.004), (0, -thigh * .62, -.004), .030 * k, 'brass', 10))
    g.merge(rod((0, -thigh * .55, -.004), (0, -thigh, -.004), .017 * k, 'steel', 8))
    g.merge(hoop(.038 * k, .010, .012 * k, .003, np.linspace(0, TAU, 14, endpoint=False), 'iron', Frame((0, -thigh * .60, -.004), (0, 1, 0), Z)))
    if heavy:
        g.merge(ring([(-.02, .06, .07, .03), (-.05, .120, .115, .02), (-thigh * .55, .125, .125, .015), (-thigh * .72, .110, .11, .01)], 'iron', 26, th=.016, inner='full', hem=(0, 0, 1, 1)))
        g.merge(hoop(1.0, .92, .010, .003, np.linspace(0, TAU, 26, endpoint=False), 'brass').map(lambda V: np.stack([V[:, 0] * .134, -thigh * .55 + V[:, 2], V[:, 1] * .134 + .015], -1)))
    o.put(f'thigh{i}', g.map(f), RIGID(f'hip{i}'), 1.0)
    f = J.at(f'knee{i}')
    g = Geo()
    g.merge(rod((-.052 * k, 0, 0), (.052 * k, 0, 0), .044 * k, 'iron', 14))
    for x in (-1, 1):
        g.merge(cap(.050 * k, .016 * k, 'brass', Frame((x * .050 * k, 0, 0), (x, 0, 0)), 16))
    prof = [(.02, .034, .036, .006), (-.03, .050, .056, .010), (-.12, .058, .070, .000), (-.22, .048, .055, .002), (-.30, .040, .044, .004), (-shin + .02, .036, .040, 0)]
    g.merge(ring([(y, w * k, d * k, z) for y, w, d, z in prof], 'worn' if not heavy else 'iron', 22, th=.01, inner=None, hem=(0, 0, 0, 0), f=lambda P, a: P + np.stack([0 * a, 0 * a, .010 * k * np.exp(-(((a - TAU) / .25) ** 2))], -1)[None]))
    for y in (-.055, -.285):
        q = np.interp(-y, [.03, .12, .22, .30], [.053, .062, .052, .042]) * k
        g.merge(hoop(1.10, .90, .009 * k, .003 * k, np.linspace(0, TAU, 20, endpoint=False), 'brass').map(lambda V, y=y, q=q: np.stack([V[:, 0] * q, y + V[:, 2], V[:, 1] * q * 1.16 + .004], -1)))
    g.merge(rod((0, -.06, -.062 * k), (0, -shin + .01, -.045 * k), .010 * k, 'steel', 7))                 # the tendon rod behind
    if heavy:
        g.merge(on(pad([(-.095, -.11), (.095, -.11), (.115, .02), (.0, .115), (-.115, .02)], .035, .014, 'brass'), Frame((0, -.005, .060), Z)))
    o.put(f'shin{i}', g.map(f), RIGID(f'knee{i}'), 1.0)
    f = J.at(f'foot{i}')
    g = ball((0, 0, 0), .040 * k, 'iron', None, 14)
    if quick:                                                                               # a sprung blade to run on
        q = catmull([(0, -.005, -.030), (0, -.055, -.055), (0, -foot + .012, .03), (0, -foot + .010, .13), (0, -foot + .030, .175)], 14)
        g.merge(sweep(q, (0, 1, 0), np.array(rounded_rect(1, 1, .3, 2)) * [.090, .018], 'steel', scale=lambda t: (.75 + .4 * math.sin(t * 3), 1)))
        g.merge(sweep(q[2:-4] + [0, .022, 0], (0, 1, 0), np.array(rounded_rect(1, 1, .3, 2)) * [.055, .014], 'brass'))
    else:
        base = [(-.058, -.075), (.058, -.075), (.064, .02), (.056, .115), (.030, .150), (-.030, .150), (-.056, .115), (-.064, .02)]
        q = Frame((0, -foot, 0), (0, 1, 0), Z)
        g.merge(on(pad(np.array(base)[:, :] * [-k, k] if False else np.array(base) * k, .032 * k, .010 * k, 'iron', None, back=True), q))
        g.merge(on(pad(np.array(base) * [.82 * k, .80 * k], .058 * k, .020 * k, 'brass', None), q))
        for x in (-1, 1):
            g.merge(rivet(Frame((x * .034 * k, -foot + .058 * k, .06 * k), (0, 1, 0), Z), .008 * k, .006, 'steel', 7))
    o.put(f'foot{i}', g.map(f), RIGID(f'foot{i}'), 1.0)


def machine_arm(o, J, s, up, lo, k=1.0, ballr=.10, heavy=False):
    """s: 'R' / 'L'. Shoulder ball, two bars, an elbow with a small wheel, a fluted forearm"""
    x0 = 1 if s == 'R' else -1
    f = J.at('arm' + s)
    g = ball((0, 0, 0), ballr, 'brass', 'iron', 22)
    g.merge(cap(ballr * .42, ballr * .20, 'iron', Frame((x0 * ballr * .92, 0, 0), (x0, 0, 0)), 14))
    g.merge(cap(ballr * .20, ballr * .32, 'brass', Frame((x0 * ballr * .92, 0, 0), (x0, 0, 0)), 6))
    for x in (-1, 1):
        g.merge(sweep([(x * .030 * k, -ballr * .7, 0), (x * .040 * k, -up * .6, 0), (x * .034 * k, -up, 0)], Z, np.array(rounded_rect(1, 1, .2, 1)) * [.018 * k, .046 * k], 'iron'))
    g.merge(rod((0, -ballr * .6, 0), (0, -up, 0), .017 * k, 'steel', 8))
    g.merge(coil((0, -ballr * .9, 0), (0, -up + .035, 0), .025 * k, .0052 * k, 6 if not heavy else 8, 'brass'))
    o.put('arm' + s, g.map(f), RIGID('arm' + s), 1.0)
    f = J.at('elbow' + s)
    g = rod((-.046 * k, 0, 0), (.046 * k, 0, 0), .034 * k, 'iron', 12)
    g.merge(wheel(.046 * k, .010 * k, 10, 'brass', Frame((x0 * .050 * k, 0, 0), (x0, 0, 0)), 0, .55, .5))
    g.merge(cap(.036 * k, .012 * k, 'brass', Frame((-x0 * .044 * k, 0, 0), (-x0, 0, 0)), 12))
    flute = lambda P, a: P * [1, 1, 1] + np.stack([np.sin(a), 0 * a, np.cos(a)], -1)[None] * (.0035 * k * np.cos(8 * a))[None, :, None]
    rows = [(.015, .026, .028, 0), (-.03, .042, .046, 0), (-lo * .45, .046, .052, 0), (-lo * .80, .036, .040, 0), (-lo + .02, .034, .036, 0)]
    g.merge(ring([(y, w * k, d * k, z) for y, w, d, z in rows], 'iron', 32, flute, .01, inner=None, hem=(0, 0, 0, 0)))
    for y, q in ((-.045, .047), (-lo * .82, .040)):
        g.merge(hoop(q * k * 1.15, q * k * .8, .011 * k, .003, np.linspace(0, TAU, 20, endpoint=False), 'brass', Frame((0, y, 0), (0, 1, 0), Z)))
    o.put('fore' + s, g.map(f), RIGID('elbow' + s), 1.0)


def grip(k=1.0, side=1, close=1.0, mat='iron'):
    """a three-fingered clamp closed on something that runs along z through the origin"""
    g = ball((0, .034 * k, 0), .036 * k, mat, None, 14)
    for z, L in ((-.024, 1), (.024, 1)):
        q = [(side * .010 * k, .040 * k, z * k), (side * .050 * k, .018 * k, z * k), (side * .046 * k, -.026 * k, z * k), (side * .008 * k, -.044 * k, z * k)]
        g.merge(sweep(catmull(q, 9), Z, np.array(tube_profile(.0125 * k, 7)), 'brass', scale=lambda t: (1.1 - .35 * t,) * 2))
    q = [(-side * .012 * k, .038 * k, 0), (-side * .048 * k, .012 * k, 0), (-side * .042 * k, -.026 * k, 0), (-side * .010 * k, -.040 * k, 0)]
    g.merge(sweep(catmull(q, 9), Z, np.array(tube_profile(.0135 * k, 7)), 'brass', scale=lambda t: (1.1 - .35 * t,) * 2))
    return g


def gear_foe(mode):
    quick, bow = mode == 'sprinter', mode == 'gunner'
    works(quick)
    o = Foe()
    J = gear_pivots(mode)
    J.dress(o)
    root = RIGID('root')
    w, h = (.42 if quick else .48), .50
    # the case: a front with a round window, sides, a back, a moulded plinth and cornice, four turned pillars
    a = np.sort(np.r_[np.linspace(0, TAU, 40, endpoint=False), [math.atan2(sy * h, sx * w) % TAU for sx in (-1, 1) for sy in (-1, 1)]])
    ro = np.minimum(w / 2 / np.maximum(np.abs(np.cos(a)), 1e-6), h / 2 / np.maximum(np.abs(np.sin(a)), 1e-6))
    c = np.array([0, 1.12, 0])
    g = hoop(ro, .172, .012, .004, a, 'case', Frame(c + [0, 0, .140], Z))
    g.merge(block(c + [0, 0, -.140], w, h, .024, 'case', .005))
    for s in (-1, 1):
        g.merge(block(c + [s * (w / 2 - .010), 0, 0], .28, h, .022, 'case', .005, n=(s, 0, 0)))
        for y in (-.12, -.06, 0, .06, .12):                                                  # louvres
            g.merge(block(c + [s * (w / 2 + .004), y, 0], .17, .022, .016, 'iron', .006, n=(s, 0, 0)))
    g.merge(block(c + [0, 0, -.02], w - .03, h - .03, .16, 'pit', .01))
    o.put('case', g, root, 1.0)
    g = lathe([(.150, .012), (.158, .026), (.176, .030), (.192, .020), (.196, -.004)], 'brass', Frame(c + [0, 0, .150], Z), 40)
    for i in range(8):
        q = (i + .5) * TAU / 8
        g.merge(rivet(Frame(c + [.178 * math.cos(q), .178 * math.sin(q), .178], Z), .0085, .007, 'steel', 7))
    for y, dw, th in ((-.262, .060, .036), (-.232, .030, .026), (.236, .030, .022), (.262, .066, .034), (.292, -.02, .034)):
        g.merge(block(c + [0, y, 0], w + dw, .30 + dw, th, 'brass' if abs(dw) > .05 else 'iron', .008, n=(0, 1, 0), up=(0, 0, -1)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = c + [sx * (w / 2 + .004), 0, sz * .146]
            g.merge(ring([(.225, .020, .020, 0), (.205, .026, .026, 0), (.190, .015, .015, 0), (.10, .018, .018, 0), (0, .0205, .0205, 0), (-.10, .018, .018, 0), (-.19, .015, .015, 0), (-.205, .026, .026, 0), (-.225, .020, .020, 0)], 'brass', 12, inner=None, hem=(0, 0, 0, 0)).map(lambda V, p=p: V + p))
    for sx in (-1, 1):
        g.merge(ball(c + [sx * (w / 2 + .010), .322, .150], .022, 'brass', None, 10))
    o.put('trim', g, root, 1.0)
    g = Geo()                                                                                # behind the window: a mainspring, bridges, a fixed wheel
    t = np.linspace(0, 1, 60)
    g.merge(sweep(np.stack([-.055 + (.012 + .060 * t) * np.cos(t * 4.2 * TAU), 1.045 + (.012 + .060 * t) * np.sin(t * 4.2 * TAU), 0 * t + .085], -1), Z, np.array(rounded_rect(1, 1, .2, 1)) * [.005, .020], 'steel'))
    g.merge(wheel(.060, .008, 12, 'worn', Frame((-.085, 1.235, .088), Z), 4))
    g.merge(sweep(catmull([(-.15, 1.18, .120), (-.06, 1.20, .128), (.02, 1.09, .128), (.05, .98, .120)], 14), Z, np.array(rounded_rect(1, 1, .3, 2)) * [.030, .012], 'iron', scale=lambda t: (1 + .5 * abs(2 * t - 1), 1)))
    for p in ((-.14, 1.183, .128), (.046, .992, .128)):
        g.merge(rivet(Frame(p, Z), .010, .006, 'steel', 8))
    o.put('inside', g, root, 1.0)
    o.put('gear', on(wheel(.118, .012, 14, 'brass', Frame((0, .055, 0), (0, 0, 1)), 5), UPY).map(lambda V: V).map(J.at('gear')) if False else wheel(.118, .012, 14, 'brass', UPY, 5).map(lambda V: V + [0, -.060, 0]).map(J.at('gear')), RIGID('gear'), 1.0)
    o.put('gear2', wheel(.072, .010, 10, 'steel', UPY, 4).map(lambda V: V + [0, -.052, 0]).map(J.at('gear2')), RIGID('gear2'), 1.0)
    f = J.at('pend')
    g = rod((0, .02, 0), (0, -.30, 0), .011, 'steel', 8)
    g.merge(lathe([(0, .026), (.05, .021), (.078, .008), (.084, 0), (.078, -.008), (.05, -.021), (0, -.026)], 'brass', Frame((0, -.33, 0), (0, 0, -1)), 26))
    g.merge(cap(.022, .020, 'iron', Frame((0, 0, .03), (0, 0, -1)), 12))
    o.put('pend', g.map(f), RIGID('pend'), 1.0)
    g = block((0, .885, -.175), .09, .07, .06, 'iron', .012)                                  # the hanger, the hips
    g.merge(ring([(.862, .150, .115, 0), (.845, .165, .125, 0), (.80, .140, .110, 0), (.765, .080, .070, 0), (.755, .02, .02, 0)], 'iron', 28, inner=None, hem=(0, 0, 0, 0)))
    g.merge(rod((-.13, .84, 0), (.13, .84, 0), .040, 'steel', 14))
    g.merge(hoop(1.06, .9, .012, .004, np.linspace(0, TAU, 28, endpoint=False), 'brass').map(lambda V: np.stack([V[:, 0] * .160, .835 + V[:, 2], V[:, 1] * .122], -1)))
    for s in (-1, 1):                                                                        # brackets that carry the shoulders
        g.merge(sweep(catmull([(s * (w / 2 - .03), 1.30, 0), (s * .27, 1.33, 0), (s * .33, 1.32, 0)], 7), Z, np.array(rounded_rect(1, 1, .25, 2)) * [.070, .080], 'iron', scale=lambda t: (1.2 - .4 * t,) * 2))
    if quick:
        g.merge(rod((0, 1.2, -.14), (0, 1.2, -.27), .026, 'steel', 12))
    o.put('frame', g, root, 1.0)
    # the head: a dial
    f = J.at('neck')
    hc = np.array([0, .07, .150])
    g = dial(Frame(hc, Z), .205, 4 + len(mode), True)
    g.merge(pointer(.095, .020, .005, 'blued', False).map(lambda V: V @ np.array([[math.cos(1.05), math.sin(1.05), 0], [-math.sin(1.05), math.cos(1.05), 0], [0, 0, 1]]).T + hc + [0, 0, .010]))
    g.merge(coil((0, -.150, 0), (0, -.055, 0), .046, .010, 3.2, 'steel'))
    g.merge(rod((0, -.17, 0), (0, -.03, 0), .026, 'iron', 10))
    g.merge(lathe([(0, .055), (.012, .053), (.020, .040), (.012, .026), (.028, .016), (.034, .0), (.034, -.02)], 'brass', Frame(hc + [0, .205 * 1.06, -.045], (0, 1, 0), Z), 14))
    for s in (-1, 1):
        g.merge(cap(.030, .022, 'brass', Frame(hc + [s * .212, 0, -.04], (s, 0, 0)), 12))
    o.put('head', g.map(f), RIGID('neck'), 1.4)
    f = J.at('handM')
    o.put('minute', pointer(.155, .016, .005, 'blued', True).map(lambda V: V + [0, 0, .003]).map(f), RIGID('handM'), 1.0)
    e = J.pt('neck', hc)
    g = lathe([(0, .024), (.016, .021), (.027, .010), (.029, .0)], 'eye', Frame(e + [0, 0, .016], Z), 16)
    o.glow = dict(geo=g, rule=RIGID('neck'))
    o.put('iris', hoop(.044, .028, .010, .004, np.linspace(0, TAU, 22, endpoint=False), 'brass', Frame(e + [0, 0, .015], Z)), RIGID('neck'), 1.0)
    # arms and what they carry
    machine_arm(o, J, 'R', .25, .25)
    machine_arm(o, J, 'L', .24, .24, ballr=.092)
    b = J.at('blade')
    o.put('gripR', grip(1.0, -1).map(b), RIGID('blade'), 1.0)
    if bow:                                                                                  # a hoop that is a bow: limbs of spring steel, a string across, a bolt in the middle
        r = .30
        an = np.linspace(R(20), R(340), 40)
        g = Geo()
        for s in (-1, 1):
            q = np.linspace(R(2), R(178), 26)
            P = np.stack([r * np.cos(q), s * r * np.sin(q) - .0, .030 * np.sin(q) ** 2 + .10], -1)
            g.merge(sweep(P, Z, np.array(rounded_rect(1, 1, .3, 2)) * [.022, .040], 'steel', scale=lambda t: (.8 + .7 * math.sin(t * math.pi), 1)))
            g.merge(sweep(P * [.94, .94, 1] + [0, 0, .004], Z, np.array(rounded_rect(1, 1, .3, 2)) * [.012, .026], 'brass'))
            g.merge(cap(.046, .060, 'brass', Frame((s * r, 0, .07), Z), 16))
            g.merge(cap(.026, .078, 'iron', Frame((s * r, 0, .07), Z), 6))
            g.merge(coil((s * r, 0, .066), (s * r, 0, .020), .032, .006, 3, 'steel'))
        g.merge(sweep([(-r, 0, .085), (0, .012, .070), (r, 0, .085)], Z, np.array(rounded_rect(1, 1, .3, 2)) * [.030, .022], 'iron'))
        g.merge(block((0, .012, .0), .036, .050, .22, 'iron', .010))
        o.put('bow', g.map(b), RIGID('blade'), 1.0)
        g = sweep([(-r, .034, .075), (-r / 2, .034, .070), (0, .034, .066), (r / 2, .034, .070), (r, .034, .075)], Z, np.array(tube_profile(.0062, 6)), 'steel')
        B = J.pt('blade')
        o.put('string', g.map(b), lambda p, P: (lambda k: {'nock': k, 'blade': 1 - k})(float(np.clip(1 - abs(p[0] - B[0]) / r, 0, 1))), 1.0)
        g = rod((0, .036, .03), (0, .036, .36), .009, 'worn', 8)
        g.merge(on(pointer(.12, .030, .008, 'brass', False, .02), Frame((0, .036, .36), (0, 1, 0), Z)))
        for s in (-1, 1):
            g.merge(on(pad([(0, 0), (.030, -.02), (.030, -.09), (0, -.07)][::s], .003, .001, 'dial', None, back=True), Frame((0, .036, .13), (0, 1, 0), Z)) if s > 0 else on(pad([(0, 0), (0, -.07), (-.030, -.09), (-.030, -.02)], .003, .001, 'dial', None, back=True), Frame((0, .036, .13), (0, 1, 0), Z)))
        o.pieces['bolt'] = dict(geo=g.map(b), at=tuple(b((0, 0, 0))))                          # lights up while it is drawn
    else:                                                                                    # the long hand of a clock, ground to an edge
        L = .86 if quick else 1.06
        g = on(pointer(L, .046, .0135, 'steel', True, .10), Frame((0, 0, 0), (1, 0, 0), Z))
        g.merge(cap(.050, .030, 'brass', Frame((0, 0, .085), Z), 16))
        g.merge(ball((0, 0, -.115), .026, 'brass', None, 12))
        o.pieces['blade'] = dict(geo=g.map(b), at=tuple(b((0, 0, 0))))
    f = J.at('handL')
    g = grip(.95, 1)
    if bow:
        g.merge(rod((0, 0, -.05), (0, 0, .075), .012, 'steel', 8))
        g.merge(cap(.022, .03, 'brass', Frame((0, 0, .065), Z), 10))
    else:                                                                                    # a small shield: a door of the case
        q = Frame((0, .035, .075), Z)
        out = np.array([(-.125, -.13), (-.07, -.175), (0, -.190), (.07, -.175), (.125, -.13), (.130, .11), (.09, .165), (0, .180), (-.09, .165), (-.130, .11)])
        g.merge(on(pad(out, .022, .008, 'iron', None, back=True), q))
        g.merge(on(pad(out * .84, .030, .010, 'brass', None), q))
        g.merge(wheel(.062, .008, 12, 'iron', q.shift(0, .0, .034), 5))
        for x, y in ((-.105, -.10), (.105, -.10), (.108, .10), (-.108, .10), (0, .158), (0, -.165)):
            g.merge(rivet(q.shift(x, y, .021), .009, .007, 'steel', 7))
    o.put('gripL', g.map(f), RIGID('handL'), 1.0)
    for i in (0, 1):
        machine_leg(o, J, i, .95 if quick else 1.0, quick=quick)
    if quick:
        o.put('rotor', wheel(.205, .014, 16, 'brass', UPY, 6).map(lambda V: V + [0, .0, 0]).map(J.at('rotor')), RIGID('rotor'), 1.0)
        for i in (0, 1):
            o.put(f'rotor{i}', wheel(.092, .012, 10, 'worn', UPY, 4).map(J.at(f'rotor{i}')), RIGID(f'rotor{i}'), 1.0)
    o.height = 1.88
    return o


# ------------------------------------------------------------------------------------------------ the guardian

GU = Pivots(dict([('root', (None, (0, 0, 0), (0, 0, 0))), ('handM', ('root', (0, 1.38, .42), (0, 0, 0))), ('neck', ('root', (0, 1.78, 0), (0, 0, 0))),
                  ('armR', ('root', (.55, 1.45, .1), (0, 0, 0))), ('elbowR', ('armR', (0, -.31, 0), (0, 0, 0))), ('handR', ('elbowR', (0, -.31, 0), (0, 0, 0))), ('blade', ('handR', (0, 0, 0), (0, 0, 0))),
                  ('armL', ('root', (-.55, 1.45, .1), (0, 0, 0))), ('elbowL', ('armL', (0, -.31, 0), (0, 0, 0))), ('handL', ('elbowL', (0, -.31, 0), (0, 0, 0))),
                  ('pend', ('root', (0, .95, .42), (0, 0, 0))), ('bob', ('pend', (0, -.60, 0), (0, 0, 0)))]
                 + [q for i, x in enumerate((-.2, .2)) for q in ((f'hip{i}', ('root', (x, .8, 0), (0, 0, 0))), (f'knee{i}', (f'hip{i}', (0, -.38, 0), (0, 0, 0))), (f'foot{i}', (f'knee{i}', (0, -.32, 0), (0, 0, 0))))]))


def guardian():
    works()
    o = Foe()
    J = GU
    J.dress(o)
    root = RIGID('root')
    # a barrel of plates
    seam = lambda P, a: P + np.stack([np.sin(a), 0 * a, np.cos(a)], -1)[None] * (-.012 * np.exp(-((((a / TAU * 8) % 1) - .5) / .045) ** 2))[None, :, None]
    g = ring([(1.70, .13, .13, 0), (1.685, .22, .20, 0), (1.63, .335, .30, 0), (1.52, .405, .365, .005), (1.36, .425, .385, .01), (1.20, .415, .375, .01), (1.02, .375, .340, .005), (.90, .335, .305, 0), (.85, .345, .315, 0), (.80, .30, .28, 0), (.76, .16, .15, 0), (.75, .02, .02, 0)], 'iron', 64, seam, inner=None, hem=(0, 0, 0, 0))
    o.put('barrel', g, root, .9)
    g = Geo()
    for y, w, d, h in ((1.615, .355, .322, .020), (1.055, .398, .362, .024), (.862, .362, .330, .026)):
        g.merge(hoop(1.03, .92, h, .006, np.linspace(0, TAU, 48, endpoint=False), 'brass').map(lambda V, y=y, w=w, d=d: np.stack([V[:, 0] * w, y + V[:, 2], V[:, 1] * d + .004], -1)))
        for i in range(12):
            q = (i + .5) * TAU / 12
            g.merge(rivet(Frame((w * 1.03 * math.sin(q), y, d * 1.03 * math.cos(q) + .004), (math.sin(q), 0, math.cos(q))), .013, .010, 'steel', 7))
    for s in (-1, 1):                                                                       # tassets
        for z, n in ((.17, (s * .5, .15, 1)), (-.15, (s * .7, .15, -1))):
            g.merge(on(pad([(-.095, -.16), (.095, -.16), (.115, .02), (.10, .10), (-.10, .10), (-.115, .02)], .024, .010, 'iron', None, back=True), Frame((s * .215, .765, z), n)))
            g.merge(on(pad([(-.075, -.135), (.075, -.135), (.085, -.10), (-.085, -.10)], .032, .006, 'brass'), Frame((s * .215, .765, z), n)))
    g.merge(ball((0, .80, 0), (.24, .10, .17), 'iron'))
    o.put('bands', g, root, 1.0)
    f = Frame((0, 1.38, .418), (0, .02, 1))
    o.put('dial', dial(f, .200, 11, True), root, 1.4)
    g = Geo()                                                                               # a broken place in the flank: wheels behind it
    for s, y, z, r, m in ((-1, 1.21, .20, .085, 'brass'), (-1, 1.12, .265, .055, 'steel'), (1, 1.18, .235, .070, 'worn')):
        n = norm(np.array([s * .9, 0, .62 if s < 0 else .7]))
        p = np.array([n[0] * .405, y, n[2] * .385 * (1 if z < .25 else 1.12)])
        g.merge(cap(r * 1.35, .012, 'pit', Frame(p, n), 22))
        g.merge(wheel(r, .010, 12, m, Frame(p + n * .018, n), 5))
        g.merge(hoop(r * 1.50, r * 1.27, .014, .004, np.linspace(0, TAU, 26, endpoint=False), 'brass', Frame(p + n * .006, n)))
    for y in (1.52, 1.32, 1.12):                                                            # winding holes on the back
        g.merge(cap(.050, .018, 'brass', Frame((0, y, -.385 if y < 1.5 else -.355), (0, 0, -1)), 18))
        g.merge(cap(.022, .021, 'pit', Frame((0, y, -.385 if y < 1.5 else -.355), (0, 0, -1)), 4))
    o.put('wheels', g, root, 1.0)
    g = Geo()                                                                               # pauldrons: a great dome and two lames under it
    for s in (-1, 1):
        for k, (dy, r) in enumerate(((0, 1.0), (-.075, .93), (-.14, .84))):
            v = np.linspace(.02, 1.42 - .10 * k, 9)
            a = np.linspace(0, TAU, 34, endpoint=False)
            P = np.stack([s * .50 + .295 * r * np.sin(v)[:, None] * np.cos(a)[None], 1.555 + dy + .185 * np.cos(v)[:, None] + 0 * a[None], .03 + .290 * r * np.sin(v)[:, None] * np.sin(a)[None]], -1)
            g.merge(cloth(P[:, ::-1], .020, 'brass' if k == 0 else 'iron', wrap=True, inner=2, hem=(0, 0, 0, 1)))
        g.merge(hoop(.294, .272, .013, .005, np.linspace(0, TAU, 34, endpoint=False), 'worn', Frame((s * .50, 1.588, .03), (0, 1, 0), Z)))
        for i in range(9):
            q = i * TAU / 9
            g.merge(rivet(Frame((s * .50 + .270 * math.cos(q), 1.635, .03 + .265 * math.sin(q)), (math.cos(q), .8, math.sin(q))), .014, .011, 'steel', 7))
        g.merge(wheel(.080, .012, 12, 'iron', Frame((s * .50, 1.752, .03), (0, 1, 0), Z), 5))
    rule = lambda p, P: {'root': .75, ('armR' if p[0] > 0 else 'armL'): .25}
    o.put('pauldron', g, rule, 1.0)
    f = J.at('neck')                                                                        # the helm: a bell with a slit
    face = lambda P, a: P + np.stack([0 * a, 0 * a, .030 * np.exp(-(((a - TAU) / .30) ** 2))], -1)[None] * (P[..., 1:2] < .10)
    g = ring([(.200, .01, .01, 0), (.195, .06, .06, 0), (.170, .125, .130, 0), (.110, .175, .180, .002), (.045, .188, .195, .004), (.030, .190, .197, .004), (-.03, .190, .198, .006), (-.12, .180, .190, .008), (-.165, .195, .205, .008), (-.18, .17, .18, .008)], 'iron', 44, face, inner=None, hem=(0, 0, 0, 0))
    q = np.linspace(R(-128), R(128), 34)
    g.merge(sweep(np.stack([.196 * np.sin(q), 0 * q + .066, .004 + .204 * np.cos(q) + .028 * np.exp(-(q / .3) ** 2)], -1), (0, 1, 0), np.array(rounded_rect(1, 1, .3, 2)) * [.024, .030], 'brass'))
    g.merge(sweep(np.stack([.190 * np.sin(q), 0 * q - .038, .006 + .200 * np.cos(q) + .028 * np.exp(-(q / .3) ** 2)], -1), (0, 1, 0), np.array(rounded_rect(1, 1, .3, 2)) * [.018, .020], 'brass'))
    for i in range(5):                                                                      # breaths
        for s in (-1, 1):
            b = s * R(16 + 11 * (i % 3))
            g.merge(cap(.0105, .005, 'pit', Frame((.186 * math.sin(b), -.080 - .036 * (i // 3) , .010 + .196 * math.cos(b)), (math.sin(b), 0, math.cos(b))), 8))
    g.merge(sweep(catmull([(0, .07, .200), (0, .140, .155), (0, .190, .070), (0, .192, -.060), (0, .110, -.178), (0, -.06, -.200)], 20), (1, 0, 0), np.array(rounded_rect(1, 1, .3, 2)) * [.034, .024], 'brass'))
    a = np.linspace(R(-62), R(62), 20)
    g.merge(sweep(np.stack([.193 * np.sin(a), 0 * a + .014, .004 + .199 * np.cos(a) + .029 * np.exp(-(a / .3) ** 2)], -1), (0, 1, 0), np.array(tube_profile(1.0, 6)) * [.012, .024], 'pit'))
    o.put('helm', g.map(f), RIGID('neck'), 1.1)
    e = np.linspace(R(-46), R(46), 16)
    g = sweep(np.stack([.196 * np.sin(e), 0 * e + .014, .009 + .203 * np.cos(e) + .029 * np.exp(-(e / .3) ** 2)], -1), (0, 1, 0), np.array(tube_profile(1.0, 6)) * [.008, .011], 'eye').map(f)
    m = pointer(.150, .020, .006, 'eye', True).map(lambda V: V + [0, 0, .010]).map(J.at('handM'))
    top = J.pt('neck')[1] - .25
    g.merge(m)
    o.glow = dict(geo=g, rule=lambda p, P: {'neck': 1.0} if p[1] > top else {'handM': 1.0})
    for s, x0 in (('R', 1), ('L', -1)):
        machine_arm(o, J, s, .31, .31, 1.65, .13, True)
        f = J.at('hand' + s)
        g = grip(1.30, -x0)
        g.merge(ring([(.150, .070, .076, 0), (.120, .088, .094, 0), (.03, .078, .084, 0), (.015, .074, .080, 0)], 'brass', 24, th=.012, inner='full', hem=(0, 0, 1, 1)))
        o.put('hand' + s, g.map(f), RIGID('hand' + s), 1.0)
    b = J.at('blade')                                                                       # the long hand of the great clock
    g = on(pointer(1.42, .105, .020, 'steel', True, .02), Frame((0, 0, .62), (1, 0, 0), Z))
    g.merge(rod((0, 0, -.55), (0, 0, .70), .030, 'iron', 12))
    for z in (-.42, -.18, .18, .42):
        g.merge(hoop(.043, .02, .016, .005, np.linspace(0, TAU, 18, endpoint=False), 'brass', Frame((0, 0, z), Z)))
    g.merge(lathe([(0, .10), (.03, .09), (.055, .05), (.060, .02), (.045, -.02)], 'brass', Frame((0, 0, -.55), (0, 0, -1)), 16))
    o.pieces['blade'] = dict(geo=g.map(b), at=tuple(b((0, 0, 0))))
    f = J.at('pend')                                                                        # the pendulum; its rods run out when it is swung (bone bob)
    stretch = lambda p, P: (lambda k: {'pend': 1 - k, 'bob': k})(float(np.clip((.95 - p[1]) / .44, 0, 1)))
    g = Geo()
    for x in (-.032, 0, .032):
        q = np.array(tube_profile(.010, 8))
        g.merge(sweep([(x, y, 0) for y in np.linspace(.02, -.46, 9)], Z, q, 'steel' if x else 'brass'))
    o.put('rods', g.map(f), stretch, 1.0)
    for i, y in enumerate((-.06, -.24, -.42)):
        k = float(np.clip(-y / .44, 0, 1))
        o.put(f'tie{i}', block((0, y, 0), .098, .026, .034, 'iron', .006).map(f), lambda p, P, k=k: {'pend': 1 - k, 'bob': k}, 1.0)
    g = lathe([(0, .068), (.10, .058), (.180, .034), (.212, .020), (.226, .010), (.226, -.010), (.212, -.020), (.180, -.034), (.10, -.058), (0, -.068)], 'brass', Frame((0, -.60, 0), Z), 44)
    g.merge(hoop(.196, .168, .042, .008, np.linspace(0, TAU, 40, endpoint=False), 'worn', Frame((0, -.60, 0), Z)))
    g.merge(wheel(.095, .012, 12, 'iron', Frame((0, -.60, .066), Z), 5))
    g.merge(ball((0, -.835, 0), .020, 'steel', None, 10))
    o.put('pend', g.map(f), RIGID('bob'), 1.0)
    g = block((0, .955, .385), .16, .085, .10, 'iron', .018)
    g.merge(rod((-.075, .95, .42), (.075, .95, .42), .024, 'brass', 12))
    o.put('hanger', g, root, 1.0)
    for i in (0, 1):
        machine_leg(o, J, i, 1.55, .38, .32, .10, heavy=True)
    o.height = 1.99
    return o


# ------------------------------------------------------------------------------------------------ a person of another time

SLICES = (1.085, .845, .575, .300)
TE = Pivots(dict(root=(None, (0, 0, 0), (0, 0, 0)), neck=('root', (0, 1.6, 0), (0, 0, 0)), crown=('neck', (0, .03, 0), (0, 0, 0)),
                 cut0=('root', (0, SLICES[0], 0), (0, 0, 0)), cut1=('root', (0, SLICES[1], 0), (0, 0, 0)), cut2=('root', (0, SLICES[2], 0), (0, 0, 0)), cut3=('root', (0, SLICES[3], 0), (0, 0, 0)),
                 armR=('root', (.27, 1.38, 0), (0, 0, 0)), elbowR=('armR', (0, -.31, 0), (0, 0, 0)), handR=('elbowR', (0, -.31, 0), (0, 0, 0)),
                 armL=('root', (-.27, 1.38, 0), (0, 0, 0)), elbowL=('armL', (0, -.31, 0), (0, 0, 0)), handL=('elbowL', (0, -.31, 0), (0, 0, 0))))


def slab(rows, y1, y0, mat, inside, n=56, f=None, gap=.012, seed=0, front=True):
    """what is left of a coat between two heights: its cut faces are closed, so each slice is a thing of its own"""
    r = np.array(sorted(rows, reverse=True), float)
    ys = np.linspace(y1 - gap, y0 + gap, max(4, int((y1 - y0) / .045)))
    a = np.linspace(math.pi, 3 * math.pi, n, endpoint=False)
    c = [np.interp(-ys, -r[:, 0], r[:, k]) for k in (1, 2, 3)]
    P = np.array([np.stack([w * np.sin(a), np.full(n, y), z + d * np.cos(a)], -1) for y, w, d, z in zip(ys, *c)])
    if f:
        P = f(P, a)
    g = cloth(P, .008, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
    for row, s in ((P[0], 1), (P[-1], -1)):
        m = row.mean(0)
        Q = np.array([row, m + (row - m) * .55 + [0, -s * .012, 0], m + (row - m) * .02 + [0, -s * .016, 0]])
        g.merge(cloth(Q[::-1] if s > 0 else Q, .002, inside, wrap=True, inner=None, hem=(0, 0, 0, 0)))
    return g


def time_echo(twin=False):
    works()
    col = 0x9d90cc if twin else 0xa4b4d2
    dye('coat', col, .80, edge=1.35)
    dye('coat_in', 0x574a86 if twin else 0x5a6c96, .85, edge=1.3)
    dye('trim', 0x6b5ca2 if twin else 0x6f82ae, .8, edge=1.4)
    dye('linen', 0xd8d4ee if twin else 0xdbe4f4, .85, edge=1.15)
    MA.TABLE['flesh'] = (0xbdb2dc if twin else 0xc6d2ea, 0x8d80b8 if twin else 0x92a2c6, 0xf0f2ff, None, .55, 0, .15, 'leather')
    MA.TABLE['hair'] = (0x4b3f78 if twin else 0x465680, 0x32295a if twin else 0x2f3c62, 0x9088c4 if twin else 0x8796c6, None, .60, 0, .5, 'hair')
    o = Foe()
    J = TE
    J.dress(o)
    # a long coat with a cape, buttoned; below the chest it is five slices
    R0 = [(1.47, .100, .090, -.01), (1.44, .165, .130, -.01), (1.39, .225, .150, -.01), (1.28, .235, .165, 0), (1.10, .205, .155, .0), (.98, .190, .148, 0), (.86, .205, .165, 0), (.60, .270, .235, -.01), (.30, .345, .310, -.02), (.04, .425, .385, -.03)]
    fold = lambda P, a: P * [1, 1, 1] + np.stack([np.sin(a), 0 * a, np.cos(a)], -1)[None] * ((.030 * np.cos(9 * a + 1.0) + .010 * np.cos(17 * a)) * 1.0)[None, :, None] * smooth(.95, .15, P[..., 1:2]) \
        - np.stack([0 * a, 0 * a, np.exp(-((a - TAU) / .035) ** 2)], -1)[None] * .030 * smooth(1.0, .8, P[..., 1:2])
    bones = ['root', 'cut0', 'cut1', 'cut2', 'cut3']
    ys = [1.475, *SLICES, .035]
    buttons = {'root': (1.36, 1.27, 1.12), 'cut0': (1.03, .93), 'cut1': (.80, .68)}
    for i, b in enumerate(bones):
        g = slab(R0, ys[i], ys[i + 1], 'coat', 'coat_in', 60, fold, .010 if i else .006, i)
        for y in buttons.get(b, ()):
            w, d, z = (float(np.interp(-y, [-q[0] for q in R0], [q[k] for q in R0])) for k in (1, 2, 3))
            for s in (-1, 1):
                x = s * .055
                if b == 'root' and s < 0 and y < 1.2:
                    continue
                g.merge(rivet(Frame((x, y, z + d * math.sqrt(1 - (x / w) ** 2) - .001), (x * 2, 0, 1)), .012, .009, 'brass', 9))
        if i == 1:                                                                          # a belt at the back, a seam
            a = np.linspace(R(100), R(260), 18)
            g.merge(sweep(np.stack([.199 * np.sin(a), 0 * a + .985, .156 * np.cos(a)], -1), (0, 1, 0), np.array(rounded_rect(1, 1, .3, 1)) * [.010, .042], 'trim'))
        o.put('coat' + str(i), g, RIGID(b), .8)
    g = Geo()
    a = np.linspace(R(22), R(338), 45)                                                      # the cape and the turned-up collar
    P = np.array([np.stack([(.115 + .238 * math.sin(t * 1.5)) * np.sin(a), np.full(45, 1.480 - .34 * t ** 1.9) + .02 * np.cos(a), -.012 + (.105 + .118 * math.sin(t * 1.5)) * np.cos(a)], -1) * [1, 1, 1] for t in np.linspace(0, 1, 11)])
    P[..., 0] += np.sin(a) * .016 * np.cos(7 * a) * np.linspace(0, 1, 11)[:, None]
    g.merge(cloth(P, .012, 'coat', 'coat_in', inner='full', hem=(1, 1, 0, 1)))
    C = np.array([np.stack([(.098 + .034 * t) * np.sin(a), 1.455 + .125 * t - .045 * np.cos(a) * (t - .3), -.008 + (.092 + .036 * t) * np.cos(a)], -1) for t in (1, .66, .33, 0)])
    g.merge(cloth(C, .012, 'trim', 'coat_in', inner='full', hem=(1, 1, 1, 0)))
    b = np.linspace(R(-60), R(60), 14)                                                       # a neckcloth
    for k in range(3):
        g.merge(sweep(np.stack([(.072 + .004 * k) * np.sin(b), 0 * b + 1.525 - .030 * k, .010 + (.080 + .010 * k) * np.cos(b)], -1), (0, 1, 0), np.array(tube_profile(1.0, 7)) * [.013, .020], 'linen'))
    g.merge(strip([(.0, 1.485, .118), (.012, 1.42, .150), (.004, 1.345, .172)], (1, 0, 0), .075, 'linen', 5, .007, 3, .8))
    o.put('cape', g, lambda p, P: (lambda k: {'root': 1 - k, ('armR' if p[0] > 0 else 'armL'): k})(.42 * float(np.clip((abs(p[0]) - .17) / .16, 0, 1))), .8)
    # the watch: too large for a pocket, its glass broken, still lit
    w = Frame((0, 1.18, .172), (0, .06, 1))
    g = dial(w, .072, 5, True)
    g.merge(hoop(.022, .013, .005, .002, np.linspace(0, TAU, 16, endpoint=False), 'brass', w.shift(0, .092, -.004)))
    q = catmull([w.at(0, .10, 0), (.05, 1.24, .185), (.11, 1.20, .165), (.155, 1.26, .130), (.17, 1.34, .095)], 26)
    for i in range(0, 25):
        d = norm(q[min(i + 1, 25)] - q[i])
        g.merge(hoop(.0088, .0050, .0022, .0008, np.linspace(0, TAU, 9, endpoint=False), 'brass', Frame(q[i], norm(np.cross(d, [0, 0, 1] if i % 2 else [0, 1, .3])), d)).map(lambda V, c=q[i], d=d: V + np.outer((V - c) @ d, d) * .5))
    for L, an in ((.046, -.7), (.034, 2.2)):
        c, s = math.cos(an), math.sin(an)
        g.merge(pointer(L, .007, .002, 'blued', False).map(lambda V, c=c, s=s: np.stack([V[:, 0] * c - V[:, 1] * s, V[:, 0] * s + V[:, 1] * c, V[:, 2] + .010], -1)).map(w.map))
    o.put('watch', g, RIGID('root'), 1.6)
    g = lathe([(0, .0075), (.030, .0065), (.052, .003), (.0555, .000)], 'eye', w.shift(0, 0, .0010), 26)
    # a face nobody remembers: smooth where the eyes were; the skull above them has slipped
    f = J.at('neck')
    hc, hr = np.array([0, .035, .012]), np.array([.112, .158, .128])

    def features(P):
        P = P.copy()
        x, y, z = (P[..., 0] - hc[0]) / hr[0], (P[..., 1] - hc[1]) / hr[1], (P[..., 2] - hc[2]) / hr[2]
        k = smooth(.1, .5, z)
        for sx in (-1, 1):
            P[..., 2] -= hr[2] * .15 * k * np.exp(-((x - sx * .40) / .24) ** 2 - ((y - .10) / .15) ** 2)
            P[..., 0] -= sx * hr[0] * .15 * smooth(-.1, -.9, y) * np.exp(-((x - sx * .7) / .5) ** 2)
        P[..., 2] += hr[2] * .20 * k * np.exp(-(x / .13) ** 2 - ((y + .14) / .20) ** 2)
        P[..., 2] += hr[2] * .05 * k * np.exp(-(x / .30) ** 2 - ((y + .50) / .10) ** 2)
        P[..., 2] += hr[2] * .07 * k * np.exp(-(x / .30) ** 2 - ((y + .86) / .16) ** 2)
        return P
    H = egg('flesh', hc, hr, 44, 34, features)

    def halve(top):
        V, cut = H.V().copy(), .040
        V[:, 1] = np.maximum(V[:, 1], cut + .004) if top else np.minimum(V[:, 1], cut - .004)
        q = Geo().merge(H)
        return q.set_v(V)
    low, up = halve(False), halve(True)
    low.merge(tube([(0, -.16, -.012), (0, -.06, -.004)], (.052, .050), 'flesh', 14, 5, 0, 1))
    u = np.linspace(math.pi, 3 * math.pi, 48, endpoint=False)                               # hair combed back from the brow, tied low behind

    def shell(t0, t1, uu, wrap):
        rows = []
        for k in np.linspace(0, 1, 13):
            t = t0 + (t1(uu) - t0) * k
            q = 1.060 + .026 * np.cos(15 * uu + 5 * t) * smooth(.1, .5, t) + .15 * np.exp(-((t - .85) / .35) ** 2) * smooth(.2, .9, np.cos(uu))
            rows.append(hc + np.stack([hr[0] * q * np.sin(t) ** .86 * np.sin(uu), hr[1] * q * np.cos(t), hr[2] * q * np.sin(t) ** .86 * np.cos(uu)], -1))
        return cloth(np.array(rows), .009, 'hair', wrap=wrap, inner=2, hem=(1, 1, 0, 1))
    cutat = 1.500
    up.merge(shell(.02, lambda v: np.minimum(cutat, 1.02 + 1.3 * smooth(.55, -.15, np.cos(v))), u, True))
    v = np.linspace(R(82), R(278), 34)
    low.merge(shell(1.560, lambda v: 1.62 + .62 * smooth(.25, -.5, np.cos(v)), v, False))
    low.merge(sweep(catmull([(0, -.045, -.130), (0, -.09, -.165), (0, -.17, -.150), (0, -.24, -.165)], 10), (0, 0, 1), np.array(tube_profile(1.0, 9)) * [.030, .024], 'hair', scale=lambda t: (1.05 - .8 * t ** 2,) * 2))
    low.merge(egg('trim', np.array([0, -.088, -.163]), np.array([.036, .017, .030]), 12, 8))
    o.put('jaw', low.map(f), RIGID('neck'), 1.2)
    o.put('skullcap', up.map(f), RIGID('crown'), 1.2)
    # arms: wide sleeves that thin out, long pale hands
    for s, x0 in (('R', 1), ('L', -1)):
        c = [J.pt('arm' + s), J.pt('elbow' + s), J.pt('hand' + s)]
        rule = along(c + [c[2] + [0, -.3, 0]], ['arm' + s, 'elbow' + s, 'hand' + s], .055)
        fa = J.at('arm' + s)
        g = \
            cloth(np.array([np.stack([w * np.sin(t) * (1 + .05 * np.cos(5 * t + 9 * y)), np.full(26, y), w * 1.06 * np.cos(t) * (1 + .05 * np.cos(5 * t + 9 * y))], -1) for t in [np.linspace(math.pi, 3 * math.pi, 26, endpoint=False)]
                            for y, w in ((.040, .001), (.036, .020), (.022, .038), (-.008, .052), (-.07, .062), (-.14, .066), (-.22, .061), (-.29, .058), (-.34, .058), (-.42, .062), (-.50, .072), (-.56, .086))]), .010, 'coat', 'coat_in', wrap=True, inner=4, hem=(0, 0, 0, 1))
        q = np.linspace(0, TAU, 25)
        g.merge(sweep(np.stack([.081 * np.sin(q), 0 * q - .528, .086 * np.cos(q)], -1), (0, 1, 0), np.array(rounded_rect(1, 1, .3, 1)) * [.012, .050], 'trim', cap=False))
        o.put('sleeve' + s, g.map(fa), rule, .8)
        fh = J.at('hand' + s)
        g = tube([(0, .10, 0), (0, .04, 0), (0, .0, .002)], (.028, .025, .026), 'flesh', 10, 6)
        g.merge(egg('flesh', np.array([0, -.035, .004]), np.array([.022, .050, .040]), 14, 10))
        for i, (z, L) in enumerate(((.030, .150), (.011, .175), (-.009, .165), (-.027, .130))):
            p = np.array([0, -.066, z])
            g.merge(sweep(catmull([p, p + [-x0 * .010, -L * .45, z * .25], p + [-x0 * .034, -L, z * .3]], 9), Z, np.array(tube_profile(.0105, 7)), 'flesh', scale=lambda t: (1 - .62 * t,) * 2))
        g.merge(sweep(catmull([(0, -.012, .034), (-x0 * .018, -.045, .062), (-x0 * .030, -.090, .066)], 8), Z, np.array(tube_profile(.0115, 7)), 'flesh', scale=lambda t: (1 - .5 * t,) * 2))
        o.put('hand' + s, g.map(fh), RIGID('hand' + s), 1.0)
    g2 = lathe([(0, .0075), (.030, .0065), (.052, .003), (.0555, .000)], 'eye', w.shift(0, 0, .0010), 26)
    o.glow = dict(geo=g2, rule=RIGID('root'))
    o.height = 1.80
    return o


# ------------------------------------------------------------------------------------------------ the warden

WD = Pivots(dict(root=(None, (0, 0, 0), (0, 0, 0)), gear=('root', (0, 2.6, 0), (math.pi / 2, 0, 0)), pend=('root', (0, 2.4, 0), (0, 0, 0)),
                 handL=('root', (-1.5, 2.9, .4), (0, 0, 0)), handR=('root', (1.5, 2.9, .4), (0, 0, 0)), face=('root', (0, 4.2, .35), (math.pi / 2, 0, 0)),
                 dialH=('root', (0, 4.2, .5), (0, 0, 0)), dialM=('root', (0, 4.2, .5), (0, 0, 0)),
                 halo=('root', (0, 3.2, -.9), (math.pi / 2, 0, 0)), haloS=('root', (2.2, 4.4, -.8), (math.pi / 2, 0, 0)), shade=('root', (-1.9, 0, -.3), (0, 0, 0))))


def warden():
    works()
    dye('ghost', 0xa9bcdc, .85, edge=1.4)
    dye('ghost_dk', 0x7f93ba, .85, edge=1.3)
    o = Foe()
    J = WD
    J.dress(o)
    root = RIGID('root')
    # the great wheel that turns: an open rim, six spokes, a second ring of holes
    g = wheel(1.52, .150, 24, 'brass', UPY, 6, .17, .22, 1.13, .16)
    g.merge(hoop(.98, .86, .100, .02, np.linspace(0, TAU, 60, endpoint=False), 'worn', UPY))
    for i in range(24):
        q = (i + .5) * TAU / 24
        g.merge(rivet(Frame((1.40 * math.cos(q), .148, 1.40 * math.sin(q)), (0, 1, 0), Z), .040, .030, 'steel', 8))
    o.put('wheel', g.map(J.at('gear')), RIGID('gear'), 1.0)
    # what stands still in front and behind: skeleton plates like ribs, a spine, the train
    g = Geo()
    for z, s in ((.34, 1), (-.32, -1)):
        for sx in (-1, 1):
            for k, (y0, x1, y1, y2) in enumerate(((3.50, .80, 3.36, 3.02), (3.22, .96, 2.98, 2.62), (2.92, .92, 2.62, 2.26), (2.60, .74, 2.28, 2.00))):
                q = catmull([(sx * .06, y0, z), (sx * x1 * .60, y0 + .02, z + s * .10), (sx * x1, y1, z + s * .02), (sx * x1 * .80, y2, z - s * .10)], 16)
                g.merge(sweep(q, Z, np.array(rounded_rect(1, 1, .28, 2)) * [.105, .075], 'iron', scale=lambda t: (1.05 - .55 * t, 1.1 - .5 * t)))
        g.merge(sweep(catmull([(0, 3.86, z * .7), (0, 3.30, z + s * .03), (0, 2.60, z + s * .05), (0, 1.98, z)], 18), Z, np.array(rounded_rect(1, 1, .25, 2)) * [.26, .10], 'iron', scale=lambda t: (.8 + .45 * math.sin(t * math.pi), 1)))
        for y in (3.50, 3.22, 2.92, 2.60, 2.26):
            g.merge(cap(.070, .05, 'brass', Frame((0, y, z + s * .085), (0, 0, s)), 16))
            g.merge(cap(.034, .065, 'blued', Frame((0, y, z + s * .085), (0, 0, s)), 10))
    o.put('ribs', g, root, 1.0)
    g = Geo()                                                                               # the train in the chest: four wheels, an anchor over them, the mainspring
    for x, y, z, r, n, m in ((.42, 3.02, .235, .30, 18, 'steel'), (-.40, 2.86, .235, .36, 20, 'worn'), (.34, 2.42, .235, .25, 14, 'brass'), (-.24, 2.34, .245, .19, 12, 'steel')):
        g.merge(wheel(r, .028, n, m, Frame((x, y, z), Z), 5))
    t = np.linspace(0, 1, 120)
    g.merge(sweep(np.stack([(.06 + .56 * t) * np.cos(t * 5 * TAU), 2.62 + (.06 + .56 * t) * np.sin(t * 5 * TAU), 0 * t - .24], -1), Z, np.array(rounded_rect(1, 1, .2, 1)) * [.026, .10], 'blued'))
    g.merge(rod((0, 2.6, -.42), (0, 2.6, .42), .075, 'steel', 14))
    # shoulders: arms of a bracket that end in turned sockets
    for sx in (-1, 1):
        q = catmull([(sx * .10, 3.42, .10), (sx * .70, 3.50, .16), (sx * 1.22, 3.24, .26), (sx * 1.50, 2.92, .30)], 18)
        g.merge(sweep(q, Z, np.array(rounded_rect(1, 1, .28, 2)) * [.24, .16], 'iron', scale=lambda t: (1.15 - .30 * t,) * 2))
        g.merge(sweep(q + [0, 0, .07], Z, np.array(rounded_rect(1, 1, .28, 2)) * [.10, .06], 'brass', scale=lambda t: (1.1 - .3 * t,) * 2))
        g.merge(cap(.29, .20, 'brass', Frame((sx * 1.5, 2.80, .4), (0, -1, 0), Z), 28))
        g.merge(cap(.27, .20, 'brass', Frame((sx * 1.5, 3.00, .4), (0, 1, 0), Z), 28))
        g.merge(wheel(.19, .030, 14, 'iron', Frame((sx * 1.5, 3.235, .4), (0, 1, 0), Z), 5))
    # the neck: vertebrae of rings
    for i, y in enumerate((3.36, 3.46, 3.56)):
        g.merge(hoop(.20 - .012 * i, .10, .036, .010, np.linspace(0, TAU, 24, endpoint=False), 'brass' if i % 2 else 'iron', Frame((0, y, .06), (0, 1, 0), Z)))
    o.put('works', g, root, 1.0)
    # the face
    f0 = Frame((0, 4.2, .455), Z)
    g = dial(f0, .86, 21, True)
    for i in range(12):                                                                     # roman weight: a second row of studs in the bezel
        q = i * TAU / 12
        g.merge(rivet(f0.shift(.98 * .86 * math.cos(q), .98 * .86 * math.sin(q), .105), .032, .026, 'steel', 8))
    rnd = np.random.default_rng(3)
    for a0 in (.5, 2.1, 4.6, 5.6):
        t = np.linspace(.18, .82, 9)
        a = a0 + np.cumsum(rnd.uniform(-.13, .13, 9))
        g.merge(sweep([f0.at(.86 * k * math.cos(q), .86 * k * math.sin(q), .002) for k, q in zip(t, a)], Z, np.array(tube_profile(1.0, 4)) * [.0130, .007], 'pit', scale=lambda t: (1.4 - t, 1)))
    for sx in (-1, 1):                                                                      # two winding holes with something behind them
        g.merge(lathe([(.100, -.02), (.108, .016), (.124, .022), (.140, .010), (.144, .0)], 'worn', f0.shift(sx * .30, .05, 0), 26))
        g.merge(cap(.112, .006, 'pit', f0.shift(sx * .30, .05, 0), 22))
    hole = [(-.40, -.36), (-.30, -.47), (-.20, -.43), (-.11, -.56), (.02, -.50), (.13, -.58), (.22, -.46), (.33, -.44), (.42, -.33), (.30, -.29), (.24, -.33), (.12, -.24), (.04, -.30), (-.10, -.25), (-.19, -.31), (-.29, -.27)]
    g.merge(pad(hole, .006, .002, 'pit', f0, steps=1))                                       # the enamel has fallen out below: wheels show there like teeth
    g.merge(sweep([f0.at(x, y, .004) for x, y in hole + hole[:1]], Z, np.array(tube_profile(1.0, 5)) * [.016, .011], 'dial', cap=False))
    for x, y, q, n in ((-.20, -.37, .085, 9), (-.015, -.40, .105, 11), (.17, -.39, .090, 9), (.315, -.365, .055, 7)):
        g.merge(wheel(q, .010, n, 'steel' if n == 9 else 'brass', f0.shift(x, y, .012), 4))
    o.put('dial', g, root, 1.5)
    for n, L, w, z, ringed in (('dialH', .46, .080, .040, False), ('dialM', .70, .070, .060, True)):
        o.put(n, pointer(L, w, .013, 'blued', ringed, .22).map(lambda V, z=z: V + [0, 0, z]).map(J.at(n)), RIGID(n), 1.0)
    # the arms: clock hands as long as a man, each on a hub, with an edge
    for n, L, w in (('handL', 2.45, .230), ('handR', 3.25, .200)):
        f = J.at(n)
        g = on(pointer(L, w, .060, 'blued', True, .07), Frame((0, 0, 0), (0, 1, 0), Z))
        g.merge(cap(.235, .135, 'worn', Frame((0, 0, 0), (0, 1, 0), Z), 24))
        g.merge(cap(.235, .135, 'worn', Frame((0, 0, 0), (0, -1, 0), Z), 24))
        c = np.array([0, 0, L * .70])
        g.merge(hoop(w * 1.24, w * 1.02, .074, .02, np.linspace(0, TAU, 30, endpoint=False), 'brass', Frame(c, (0, 1, 0), Z)))
        for z in (L * .22, L * .40):
            g.merge(block((0, 0, z), .20, .16, .07, 'brass', .02))
        g.merge(sweep([(0, 0, L * .80), (0, 0, L * .92), (0, 0, L * 1.03)], (0, 1, 0), np.array([(-1, 0), (0, -.35), (1, 0), (0, .35)]) * [w * .62, w * .62], 'steel', scale=lambda t: (max(.03, 1 - t),) * 2))
        o.put(n, g.map(f), RIGID(n), 1.0)
    # the pendulum it stands on
    f = J.at('pend')
    g = Geo()
    for x in (-.13, 0, .13):
        g.merge(rod((x, .10, 0), (x, -1.42, 0), .040, 'steel' if x else 'brass', 10))
    for y in (-.62, -1.0, -1.34):
        g.merge(block((0, y, 0), .40, .085, .13, 'iron', .018))
    c = np.array([0, -1.62, 0])
    g.merge(lathe([(0, .200), (.30, .175), (.50, .115), (.60, .060), (.645, .034), (.645, -.034), (.60, -.060), (.50, -.115), (.30, -.175), (0, -.200)], 'brass', Frame(c, Z), 56))
    g.merge(hoop(.575, .490, .130, .03, np.linspace(0, TAU, 50, endpoint=False), 'worn', Frame(c, Z)))
    for s in (-1, 1):
        g.merge(wheel(.33, .030, 16, 'iron', Frame(c + [0, 0, s * .195], (0, 0, s)), 6))
        for i in range(8):
            q = (i + .5) * TAU / 8
            g.merge(rivet(Frame(c + [.532 * math.cos(q), .532 * math.sin(q), s * .125], (0, 0, s)), .038, .03, 'steel', 8))
    o.put('pend', g.map(f), RIGID('pend'), 1.0)
    # the halo: two open wheels behind
    o.put('halo', wheel(2.26, .075, 32, 'brass', UPY, 8, .105, .12, 1.09, .10).map(J.at('halo')), RIGID('halo'), .8)
    o.put('haloS', wheel(.88, .065, 18, 'worn', UPY, 5, .15, .20, 1.13, .16).map(J.at('haloS')), RIGID('haloS'), .8)
    g = sweep(catmull([(0, 3.2, -.40), (0, 3.2, -.80), (0, 3.2, -1.02)], 6), (0, 1, 0), np.array(tube_profile(.11, 12)), 'iron')
    g.merge(sweep(catmull([(.10, 3.45, -.62), (1.1, 4.10, -.70), (2.2, 4.4, -.68)], 14), Z, np.array(rounded_rect(1, 1, .3, 2)) * [.15, .08], 'iron', scale=lambda t: (1.1 - .4 * t, 1)))
    g.merge(rod((2.2, 4.4, -.60), (2.2, 4.4, -.95), .07, 'steel', 10))
    o.put('axle', g, root, 1.0)
    # the caretaker, as he sat before the dial: on his knees, bent, an oil can and a rag beside him
    f = J.at('shade')
    g = keeper()
    o.skins['shade'] = dict(geo=g.map(f), rule=RIGID('shade'))
    g = Geo()
    for sx in (-1, 1):
        g.merge(lathe([(0, .030), (.030, .026), (.052, .012), (.058, .002)], 'eye', f0.shift(sx * .30, .05, .006), 18))
    o.glow = dict(geo=g, rule=root)
    lit = Geo()                                                                             # a lit seam let into the two wheels behind and into the hands: amber, white-blue at the last (haloMat)
    line = np.array([(-1, 0), (0, 1), (1, 0), (0, -1)])
    where = []

    def seam(g, bone):
        lit.merge(g.map(J.at(bone)))
        where.append((lit.V().shape[0], bone))
    for bone, r_, h, n in (('halo', 2.26, .075, 8), ('haloS', .88, .065, 5)):
        for s in (-1, 1):
            a = np.linspace(0, TAU, 49 if n == 8 else 33)
            seam(on(sweep(np.stack([.945 * r_ * np.cos(a), .945 * r_ * np.sin(a), 0 * a + s * (h + .002)], -1), Z, line * [r_ * .012, .014], 'eye', cap=False), UPY), bone)
            for i in range(n):
                t = np.linspace(.22, .84, 6)
                q = i / n * TAU + (.10 if n == 8 else .16) * np.sin((t * r_ - r_ * .1) / (r_ * .85) * math.pi)
                seam(on(sweep(np.stack([t * r_ * np.cos(q), t * r_ * np.sin(q), 0 * t + s * (h * .78)], -1), Z, line * [r_ * .009, .014], 'eye'), UPY), bone)
    for bone, L, w in (('handL', 2.45, .230), ('handR', 3.25, .200)):
        for s in (-1, 1):
            a = np.linspace(0, TAU, 25)
            seam(sweep(np.stack([w * 1.13 * np.cos(a), 0 * a + s * .076, L * .70 + w * 1.13 * np.sin(a)], -1), (0, 1, 0), line * [.016, .012], 'eye', cap=False), bone)
            seam(sweep([(0, s * .052, L * .83), (0, s * .040, L * .90), (0, s * .014, L * .99)], (0, 1, 0), line * [.022, .012], 'eye'), bone)
    P0 = {b: J.at(b)((0, 0, 0)) for b in ('halo', 'haloS', 'handL', 'handR')}

    def owner(p, P):
        if p[2] < -.6:
            return {'haloS': 1.0} if np.hypot(p[0] - P0['haloS'][0], p[1] - P0['haloS'][1]) < .86 and p[2] > -1.0 and p[0] > 1.3 and abs(np.hypot(p[0], p[1] - 3.2) - 2.136) > .035 else {'halo': 1.0}
        return {'handR' if p[0] > 0 else 'handL': 1.0}
    o.skins['seam'] = dict(geo=lit, rule=owner)
    e = Geo()                                                                               # the great eye that opens in the middle of the broken dial (phase 2)
    q = f0.shift(0, .01, .125)
    e.merge(lathe([(.30, -.02), (.315, .045), (.350, .060), (.405, .050), (.440, .012), (.440, -.06)], 'brass', q, 36))
    for i in range(10):                                                                     # shutter blades around it
        a = i * TAU / 10
        c, t_ = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        P = [c * .345 - t_ * .05, c * .335 + t_ * .13, c * .185 + t_ * .105, c * .168 - t_ * .02]
        e.merge(on(pad(np.array(P), .010, .003, 'blued', None, steps=1), q.shift(0, 0, .018 + .003 * (i % 2))))
    e.merge(lathe([(0, .105), (.07, .100), (.13, .080), (.18, .045), (.21, .0)], 'iris', q, 30))
    e.merge(pad([(0, -.135), (.034, -.05), (.040, 0), (.034, .05), (0, .135), (-.034, .05), (-.040, 0), (-.034, -.05)], .022, .006, 'pit', q.shift(0, 0, .088), steps=1))
    o.pieces['eye'] = dict(geo=e, at=tuple(q.at(0, 0, 0)))
    o.height = 5.5
    return o


def keeper():
    """an old man kneeling (1.55 m to the crown of his cap), his hands in his lap"""
    g = Geo()
    a_ = np.linspace(math.pi, 3 * math.pi, 34, endpoint=False)
    spine = lambda y: -.10 + .30 * smooth(.35, 1.35, y)
    rows = [(1.24, .10, .09), (1.20, .22, .15), (1.10, .285, .195), (.90, .270, .205), (.68, .255, .210), (.50, .300, .260), (.36, .345, .36), (.20, .375, .46), (.06, .40, .50), (.012, .39, .49)]
    P = np.array([np.stack([w * np.sin(a_), np.full(34, y), spine(y) + d * np.cos(a_)], -1) for y, w, d in rows])
    P += np.stack([np.sin(a_), 0 * a_, np.cos(a_)], -1)[None] * (.020 * np.cos(7 * a_))[None, :, None] * smooth(.8, .1, P[..., 1:2])
    g.merge(cloth(P, .01, 'ghost', wrap=True, inner=None, hem=(0, 0, 0, 0)))
    for s in (-1, 1):
        g.merge(tube([(s * .25, 1.12, .16), (s * .345, .92, .24), (s * .33, .74, .40), (s * .20, .62, .52), (s * .07, .575, .56)], (.105, .098, .085, .066, .050), 'ghost', 14, 20))
        g.merge(egg('ghost_dk', np.array([s * .045, .565, .58]), np.array([.060, .040, .055]), 12, 8))
        g.merge(tube([(s * .17, .30, .14), (s * .20, .20, .46), (s * .19, .11, .60)], (.17, .15, .10), 'ghost', 14, 12))
    b = np.linspace(R(25), R(335), 30)
    C = np.array([np.stack([(.13 + .05 * t) * np.sin(b), 0 * b + 1.20 + .13 * t, .175 + (.12 + .04 * t) * np.cos(b)], -1) for t in (1, .5, 0)])
    g.merge(cloth(C, .016, 'ghost_dk', inner='full', hem=(1, 1, 1, 0)))
    hc = np.array([0, 1.385, .275])
    H = egg('ghost', hc, np.array([.135, .172, .155]), 28, 20, lambda P: P + np.stack([0 * P[..., 0], 0 * P[..., 0], .035 * np.exp(-((P[..., 0]) / .022) ** 2 - ((P[..., 1] - 1.36) / .035) ** 2) * (P[..., 2] > hc[2])], -1))
    g.merge(H)
    g.merge(egg('ghost_dk', hc + [0, -.13, .10], np.array([.085, .095, .060]), 14, 10))                      # his beard
    g.merge(lathe([(0, .075), (.09, .068), (.145, .035), (.158, .0), (.150, -.03)], 'ghost_dk', Frame(hc + [0, .09, -.01], (0, 1, .25), Z), 26))       # a flat cap
    g.merge(egg('ghost_dk', hc + [0, .072, .145], np.array([.105, .014, .070]), 14, 8))
    g.merge(lathe([(0, .20), (.012, .20), (.020, .13), (.075, .09), (.085, .06), (.085, 0)], 'ghost_dk', Frame((.46, .0, .42), (0, 1, 0), Z), 16))
    g.merge(tube([(.50, .09, .45), (.58, .16, .52), (.64, .23, .57)], (.012, .009, .006), 'ghost_dk', 7, 6))
    return g.map(lambda V: V * [1, 1.18, 1])


PEOPLE = dict(gearSoldier=lambda: gear_foe('soldier'), gearSprinter=lambda: gear_foe('sprinter'), gearGunner=lambda: gear_foe('gunner'), clockGuardian=guardian,
              timeEcho=time_echo, echoTwin=lambda: time_echo(True), clockWarden=warden)
