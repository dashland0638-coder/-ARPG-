"""ENEMY-REBUILD-001: the foes of the road. What they are stays: the long-snouted beast with an old strap round its neck (roadEater), the slim one of the
moor (moorBeast), the horned wolf (beast), the shaggy heavy one (bigBeast), the boar under slabs of rock (rockFang), the crawlers that carry a light on a
raised tail (spitBeast: spines, spitter: a frill), the eels of the valley, the carved guardians behind their stone shields, and the great horn of the
highland.

Four-legged ones are built large (hip near .9) and scaled by the game (core/foe-figures.js k). Joints carry the names of the manor hound:
src/render/road-figure.js moves them. +x is their right side, +z is forward.
"""
import math

import numpy as np

import foes as F
import mats as MA
from geo import Frame, Geo, catmull, cloth, merged, norm, pad, rounded_rect, smooth, sweep, tube_profile
from tavern import RIGID

TAU = 2 * math.pi
Foe, tube = F.Foe, F.tube
Z, Y = (0, 0, 1), (0, 1, 0)
SIDES = ((1, 'R'), (-1, 'L'))


def oval(rx, ry, n=10):
    return [(rx * math.cos(t), ry * math.sin(t)) for t in np.linspace(0, TAU, n, endpoint=False)]


def hide(col, dark, lite, rough=.86, fur=None, belly=None, leg=None):
    """the coat; belly, leg: (colour, height, reach)"""
    MA.TABLE['pelt'] = (col, dark, lite, None, rough, 0, .6, 'pelt')
    MA.PELT['pelt'] = (*(belly or (col, 0, .1)), *(leg or (dark, .12, .3)))
    f = fur or (dark, F_mul(dark, .62), col)
    MA.TABLE['mane'] = (*f, None, .88, 0, .5, 'pelt')
    MA.TABLE['bone'] = (0xcfc1a0, 0x9a8a68, 0xeee4c8, None, .50, 0, .25, 'leather')
    MA.TABLE['tooth'] = (0xd6cbaf, 0xaa9c7e, 0xe8dfc8, None, .45, 0, .1, 'leather')
    MA.TABLE['gum'] = (0x5a2e30, 0x3a1c20, 0x7a464a, None, .45, 0, .1, 'leather')
    MA.TABLE['nose'] = (0x1c1614, 0x120e0d, 0x40362f, None, .35, 0, .3, 'leather')
    MA.TABLE['eye'] = (0xff5a38, 0xff5a38, 0xff5a38, None, .3, 0, 0, 'skin')
    MA.TABLE['pupil'] = (0x140a08, 0x140a08, 0x140a08, None, .3, 0, 0, 'skin')
    MA.TABLE['lamp'] = (0xffffff, 0xffffff, 0xffffff, None, .3, 0, 0, 'skin')


def F_mul(c, k):
    return sum(int(min(255, ((c >> s) & 255) * k)) << s for s in (16, 8, 0))


def tuft(p, N, d, w, mat='mane', n=5, lift=.014):
    """a lock of fur that lies along d and tapers"""
    p, N, d = (np.asarray(v, float) for v in (p, N, d))
    q = catmull([p - N * .012, p + d * .45 + N * lift, p + d + N * .004], n)
    return sweep(q, N, np.array([(-1, 0), (0, -.25), (1, 0), (.45, .26), (-.45, .26)]) * w, mat, scale=lambda t: (max(.04, (1 - t) ** .6 * (.5 + .5 * math.sin(min(1, t / .4) * 1.57))),) * 2)


def horn(path, r, mat='bone', rings=0, n=9, m=22, tip=.05):
    """a horn along a curve: thick at the root, ringed"""
    p = catmull(path, m)
    s = lambda t: (r * max(tip, (1 - t) ** .75) * (1 + (.09 * abs(math.sin(t * rings * math.pi)) if rings and t < .82 else 0)),) * 2
    return sweep(p, (.31, .2, .93), np.array(tube_profile(1.0, n)), mat, scale=s)


class Quad:
    """a four-legged body: rows of the trunk, legs, neck; the head comes from skull()"""

    def __init__(self, rows, hip, sho, neck, r=1.0, hoof=False, splay=0.0, foot=1.0, back=(.12, -.16), waist=.0, girth=1.0):
        self.o = o = Foe()
        o.beast = True
        rows = np.array(rows, float) * [1, 1, girth, 1, girth]
        self.rows, self.r, self.neck = rows, r, neck
        self.d = F._dense(rows, 34)
        (hx, hy, hz), (sx, sy, sz) = hip, sho
        self.head = tuple(neck[-1])
        J = dict(root=(0, hy, hz * .2), waist=(0, hy + .02, waist), head=self.head, jaw=self.head)
        for s, q in SIDES:
            J['shoulder' + q], J['elbow' + q], J['hand' + q] = (s * sx, sy, sz), (s * (sx + splay * .8), sy * .63, sz - .06 * r), (s * (sx + splay), .155, sz)
            J['hip' + q], J['knee' + q], J['ankle' + q] = (s * hx, hy, hz), (s * (hx + .02 + splay * .8), hy * .67, hz + back[0]), (s * (hx + .015 + splay), hy * .36, hz + back[1])
        self.J, self.hoof, self.foot, self.splay = J, hoof, foot, splay
        z0 = rows[0][0]
        y0 = self.top(z0 + .10)
        J['tail'], J['tail2'] = (0, y0 - .06, z0 + .08), (0, y0 - .25, z0 - .20)
        self.par = dict(F.HOUND_PARENT)

    def top(self, z):
        return float(np.interp(z, self.d[:, 0], self.d[:, 1] + self.d[:, 3]))

    def low(self, z):
        return float(np.interp(z, self.d[:, 0], self.d[:, 1] - self.d[:, 4]))

    def at(self, z, a):
        """a point of the trunk and the way out: a = 0 on the back, positive to +x"""
        z_, y, w, u, d = (float(np.interp(z, self.d[:, 0], self.d[:, i])) for i in range(5))
        c, s = math.cos(a), math.sin(a)
        h = u if c > 0 else d
        return np.array([w * s, y + h * c, z]), norm(np.array([s / w, c / h, 0]))

    def spine(self, p, _):
        z, h = p[2], self.head[2]
        a = float(smooth(-.20, .14, z))
        k = float(smooth(h - .34, h - .06, z))
        return {'root': 1 - a, 'waist': a * (1 - k), 'head': a * k}

    def trunk(self, mat='pelt', ribs=.05, muscle=1.0, f=None, nr=None):
        sz, hz, sy, hy = self.J['shoulderR'][2], self.J['hipR'][2], self.J['shoulderR'][1], self.J['hipR'][1]

        def shape(P, a):
            P = P.copy()
            z = P[..., 2]
            side = np.abs(np.sin(a))[None] ** 3
            k = smooth(hz + .22, hz + .38, z) * smooth(sz + .02, sz - .16, z) * side
            P[..., 0] *= 1 + ribs * k * np.sin(z * 58 + 2.2 * np.cos(a))
            g = np.sign(P[..., 0])
            P[..., 0] += g * muscle * (.030 * np.exp(-((z - sz) / .11) ** 2 - ((P[..., 1] - sy - .05) / .15) ** 2) + .032 * np.exp(-((z - hz) / .13) ** 2 - ((P[..., 1] - hy) / .16) ** 2))
            return f(P, a) if f else P
        P = F._loft(self.d, mat, 30, f=shape)
        g = cloth(P, .01, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
        r = nr or (.185, .155, .130, .112)
        e = np.array(self.neck[-1])
        nk = tube([*self.neck, tuple(e + norm(e - np.array(self.neck[-2])) * .075)], (*r, r[-1] * .72), mat, 20, 18, up=Y)
        g.merge(nk.map(lambda V: np.c_[V[:, 0] * .84, V[:, 1], V[:, 2]]))
        self.o.put('body', g, self.spine, .8)

    def legs(self, mat='pelt', low=None, claw='nose', tufts=False):
        J, r, k = self.J, self.r, self.foot
        for s, q in SIDES:
            sh, el, ha, hp, kn, an = (np.array(J[n + q]) for n in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'))
            ft, bt = (np.where(np.arange(n) < c, 1 + (r - 1) * .55, r) for n, c in ((9, 4), (10, 4)))             # a heavy leg is heavy below the knee: thighs would fold into the belly
            f = tube([sh + [-s * .09, .13, -.04], sh + [0, .03, 0], sh + [s * .012, -.13, 0], el, (el + ha) / 2 + [0, 0, .016], ha, [ha[0], .055, ha[2] + .03]],
                     np.array((.004, .075, .098, .078, .054, .042, .040, .042, .032)) * ft, mat, 15, 24)
            b = tube([hp + [-s * .10, .14, -.02], hp + [0, .03, -.02], hp + [s * .012, -.13, .02], kn, (kn + an) / 2 + [0, -.0, -.01], an, [an[0], .15, an[2] + .02], [an[0], .055, an[2] + .06]],
                     np.array((.004, .090, .134, .118, .080, .052, .044, .041, .042, .034)) * bt, mat, 15, 28)
            for g, x, z, w in ((f, ha[0], ha[2] + .03, 1.0), (b, an[0], an[2] + .06, .94)):
                (self.hoofs if self.hoof else self.paw)(g, s, x, z, w * k, claw, mat)
            if tufts:                                                                          # feathers behind the shins
                for c, y0 in ((ha, .30), (an, .30)):
                    for i in range(5):
                        g = f if c is ha else b
                        y = .09 + i * .05
                        z = c[2] - .02 if c is ha else np.interp(y, [.06, .15, an[1]], [an[2] + .04, an[2] - .01, an[2] - .03])
                        for dx in (-.018, .018):
                            g.merge(tuft((c[0] + dx, y + .03, z + .012), (dx * 14, 0, -1), (dx * .5, -.13, .008), .030))
            for n, g, js, top, mid, lo in (('leg_f', f, ('shoulder', 'elbow', 'hand'), sh[1], el[1], ha[1]), ('leg_b', b, ('hip', 'knee', 'ankle'), hp[1], kn[1], an[1])):
                self.o.put(n + q, g, self._leg([j + q for j in js], top, mid, lo, max(1.0, r * 1.12)), .8)

    @staticmethod
    def _leg(js, top, mid, low, w=1.0):
        up = 'waist' if js[0][0] == 's' else 'root'

        def rule(p, _):
            a, b = float(smooth(mid + .09 * w, mid - .09 * w, p[1])), float(smooth(low + .05, low - .05, p[1]))
            k = float(smooth(top - .08, top + .12, p[1])) * .75
            return {js[0]: (1 - a) * (1 - k), js[1]: a * (1 - b), js[2]: a * b, up: (1 - a) * k}
        return rule

    @staticmethod
    def paw(g, s, x, z, k, claw, mat):
        for dx in (-.038, -.013, .013, .038):
            t = .012 * (1 - abs(dx) / .04)
            q = catmull([(x + dx * .45 * k, .115 * k, z - .03), (x + dx * .85 * k, .080 * k, z + (.012 + t) * k), (x + dx * 1.25 * k, .036 * k, z + (.075 + t) * k), (x + dx * 1.25 * k, .023 * k, z + (.108 + t) * k)], 8)
            g.merge(sweep(q, Y, np.array(tube_profile(1.0, 8)) * .023 * k, mat, scale=lambda t: (1.05 - .25 * t,) * 2))
            c = np.array([x + dx * 1.25 * k, .030 * k, z + (.104 + t) * k])
            g.merge(sweep([c, c + np.array([0, .004, .026]) * k, c + np.array([0, -.022, .052]) * k], Y, np.array(tube_profile(1.0, 5)) * .0095 * k, claw, scale=lambda t: (max(.08, 1 - t),) * 2))
        g.merge(pad(oval(.050 * k, .052 * k, 12), .036, .012, 'nose', Frame((x, .002, z + .022), Y, Z), True, 1))

    @staticmethod
    def hoofs(g, s, x, z, k, claw, mat):
        for dx in (-.021, .021):                                                               # a cloven hoof
            h = [(.0, .098, -.012, .026), (.0, .060, .010, .029), (.0, .018, .030, .033), (.0, .002, .036, .034)]
            P = np.array([[(x + (dx + rr * .82 * math.cos(a)) * k, y * k, z + (zz + rr * 1.25 * math.sin(a)) * k) for a in np.linspace(0, TAU, 10, endpoint=False)] for _, y, zz, rr in h])
            g.merge(cloth(P[:, ::-1], .01, 'nose', wrap=True, inner=None, hem=(0, 0, 0, 0)))
            g.merge(pad(oval(.026 * k, .040 * k, 10), .004, .001, 'nose', Frame((x + dx * k, .004, z + .036 * k), (0, -1, 0), Z), False, 1))

    # ---- head, in the frame of the last neck point; s = size
    def skull(self, s=1.0, ml=.26, mw=1.0, mh=1.0, drop=-.05, brow=1.0, flat=1.0, nose=True, eye='eye', eyes=.016, teeth=(.042, .024, .026, .022), lowteeth=.040, sock=(.064, .012, .225), wide=1.0, mat='pelt', lift=.0):
        hx, hy, hz = self.head
        self.s, self.ml = s, ml
        M = lambda t, w, u, d, y=0.0: (.235 + ml * t, -.012 + drop * t + y, w * mw, u * mh, d * mh)
        R_ = np.array([(.0, .0, .012, .012, .012), (.010, 0, .078, .072, .080), (.06, .007, .110 * wide, .098, .100), (.125, .010, .114 * wide, .098, .092), (.185, .0, .100 * wide, .080, .072),
                       M(0, .076, .058, .050), M(.26, .060, .044, .038), M(.60, .051, .037, .033), M(.86, .046, .035, .029), M(.97, .030, .025, .019), M(1.0, .004, .004, .004)])
        R_[:, 1] *= 1
        R_[:6, 3] *= flat
        d = F._dense(R_, 34)
        ex, ey, ez = sock

        def brows(P, a):
            P = P.copy()
            x, y, z = P[..., 0], P[..., 1], P[..., 2]
            up = y > .0
            P[..., 1] += .026 * brow * np.exp(-((z - ez + .010) / .030) ** 2 - ((np.abs(x) - ex) / .028) ** 2) * up
            P[..., 0] -= np.sign(x) * .026 * np.exp(-((z - ez) / .024) ** 2 - ((y - ey) / .022) ** 2)
            P[..., 1] += .006 * np.exp(-((z - .235 - ml * .35) / .04) ** 2) * up * np.sin(z * 240)
            P[..., 0] += np.sign(x) * .010 * np.exp(-((z - .13) / .05) ** 2 - ((y + .045) / .035) ** 2)          # the jaw muscle
            return P
        T_ = self.T = lambda V: np.asarray(V, float) * s + [hx, hy, hz]
        H = self.H = F._loft(d, mat, 26, f=brows)
        g = cloth(H, .01, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
        e = .235 + ml
        ye = -.012 + drop
        self.end = (e, ye)
        if nose:
            g.merge(pad(rounded_rect(.056 * mw, .036 * mh, .014, 3), .024, .010, 'nose', Frame((0, ye + .016 * mh, e - .022), (0, .25, 1)), True, 2))
            for q in (-1, 1):
                g.merge(pad(oval(.006, .008, 7), .003, .001, 'pupil', Frame((q * .015 * mw, ye + .014 * mh, e + .002), (q * .3, .2, 1)), False, 1))
        for q in (-1, 1):
            for i, L in enumerate(teeth):
                z = e - .040 - i * (.030 + ml * .02)
                xx = np.interp(z, [.235, .235 + ml * .6, e], [.066, .049, .032]) * mw
                yy = np.interp(z, [.235, e], [-.052, ye - .020 * mh])
                g.merge(sweep(np.array([(q * xx, yy + .006, z), (q * xx * 1.03, yy - L * .6, z + .003), (q * xx, yy - L, z - .003)]), Z, np.array(tube_profile(.0085, 5)), 'tooth', scale=lambda t: (max(.05, 1 - t),) * 2))
        zz = np.linspace(e - .03, .20, 5)
        g.merge(cloth(np.array([[(x, np.interp(z, [.235, e], [-.046, ye - .014 * mh]), z) for x in np.linspace(-1, 1, 5) * np.interp(z, [.2, e], [.058, .028]) * mw] for z in zz]), .006, 'gum', inner='full', flip=True))
        self.g = g
        jw = [(.160, -.075, .010, .010, .010), (.172, -.076, .060 * mw, .016, .034)] + [(.235 + ml * t, -.075 + (drop - .012 * mh) * t * .9, w * mw, .010, dn * mh) for t, w, dn in ((.10, .052, .030), (.45, .042, .025), (.78, .035, .022), (.88, .022, .014), (.90, .004, .004))]
        jw = [(z, y + lift, w, u, d) for z, y, w, u, d in jw]
        jw = F._dense(jw, 20)
        self.jy = lambda z: float(np.interp(z, jw[:, 0], jw[:, 1]))
        j = cloth(F._loft(jw, mat, 18), .01, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))
        for q in (-1, 1):
            for z, L in ((e - .068, lowteeth), (e - .11, .020), (e - .15, .020)) if lowteeth else ():
                x = np.interp(z, [.235, e], [.046, .026]) * mw
                j.merge(sweep(np.array([(q * x, self.jy(z), z), (q * x, self.jy(z) + L * .6, z + .002), (q * x * .96, self.jy(z) + L, z)]), Z, np.array(tube_profile(.0075, 5)), 'tooth', scale=lambda t: (max(.05, 1 - t),) * 2))
        tz = np.linspace(.20, e - .07, 6)                                                       # the tongue
        j.merge(cloth(np.array([[(x, self.jy(z) + .012 + .006 * (1 - (x / .02) ** 2 * .5), z) for x in np.linspace(-1, 1, 4) * (.026 if z < e - .09 else .012) * mw] for z in tz[::-1]]), .008, 'gum', inner='full', flip=True))
        self.j = j
        ey_, pu_ = Geo(), Geo()
        for q in (-1, 1):
            c = np.array([q * (ex + .006) * wide, ey + .002, ez + .004])
            dd = norm(np.array([q * .75, .12, .8]))
            ey_.merge(pad(oval(eyes, eyes * .66, 12), .010, .006, eye, Frame(c, dd), True, 2))
            (pu_ if eye == 'eye' else ey_).merge(pad(oval(eyes * .24, eyes * .52, 8), .003, .001, 'pupil', Frame(c + dd * .0098, dd), False, 1))
            lid = [c + v for v in (np.array([-q * .012, eyes * .5, .022]), np.array([q * .004, eyes * 1.05, .004]), np.array([q * .006, eyes * .7, -.022]))]
            g.merge(sweep(catmull(lid, 7), (q, .4, .2), np.array(tube_profile(1.0, 6)) * .0065, mat, scale=lambda t: (.6 + .4 * math.sin(math.pi * t),) * 2))
        self.e, self.lit = ey_, eye == 'eye'                                                   # eyes that burn are a mesh of their own: the game lights them
        g.merge(pu_)

    def ear(self, q, pts, w, torn=0.0, mat='pelt', cup=.16):
        """a folded leaf along pts (in the skull's frame)"""
        p = catmull([(q * a, b, c) for a, b, c in pts], 12)
        k = np.array([(-1, 0), (-.5, -.14), (.5, -.14), (1, 0), (.5, cup), (-.5, cup)]) * w
        self.g.merge(sweep(p, (q * .5, .35, .8), k, mat, scale=lambda t: (max(.06, (.50 + .50 * math.sin(math.pi * min(1, .15 + 1.15 * t))) * (1 - .75 * max(0, t - .55) / .45) - torn * abs(math.sin(t * 13)) * (t > .4)), 1 - .6 * t)))

    def collar(self, n, L, w, a0=.15, a1=2.7, z=.085, mat='mane'):
        """cheeks: tufts that start on the skull and hide where it meets the neck"""
        i = int(np.argmin(np.abs(self.H[:, 0, 2] - z)))
        ring = self.H[i]
        c = ring.mean(0)
        for a in np.linspace(a0, a1, n):
            for s in (1, -1):
                d = np.array([s * math.sin(a), math.cos(a), 0])
                q = ring[int(np.argmax((ring - c) @ d))]
                self.g.merge(tuft(q, d, np.array([d[0] * .32, d[1] * .22 - .12, -1]) * L, w, mat))

    def done(self, tail=None, k=1.0):
        o, T_ = self.o, self.T
        o.put('head', self.g.map(T_), RIGID('head'), 1.4)
        self.J['jaw'] = tuple(T_((0, -.055, .165)))
        o.put('jaw', self.j.map(T_), RIGID('jaw'), 1.2)
        if self.lit:
            o.glow = dict(geo=self.e.map(T_), rule=RIGID('head'))
        else:
            o.put('eyes', self.e.map(T_), RIGID('head'), 1.0)
        o.creature = dict(self.J), dict(self.par)
        o.height = None
        return o

    def tail(self, pts, radii, mat='pelt', cut=.45):
        """the tail bends at two joints"""
        p = catmull(pts, 20)
        self.J['tail'], self.J['tail2'] = tuple(p[1]), tuple(p[int(20 * cut)])
        a, b = np.array(self.J['tail2']), norm(p[int(20 * cut) + 1] - p[int(20 * cut) - 1])

        def rule(q, _):
            t = float(smooth(-.05, .05, (np.asarray(q) - a) @ b))
            return {'tail': 1 - t, 'tail2': t}
        self.trule = rule
        g = tube(pts, radii, mat, 10, 20)
        self.o.put('tail', g, rule, .8)
        return g

    def ruff(self, rows, mat='mane', seed=1):
        """rows of tufts on the trunk: (z0, z1, n, a0, a1, m, length, width, droop)"""
        rnd = np.random.default_rng(seed)
        g = Geo()
        for z0, z1, n, a0, a1, m, L, w, droop in rows:
            for i, z in enumerate(np.linspace(z0, z1, n)):
                for a in np.linspace(a0, a1, m) if m > 1 else [(a0 + a1) / 2]:
                    for s in ((1, -1) if a0 or a1 else (1,)):
                        q, N = self.at(z + rnd.uniform(-.02, .02), s * (a + rnd.uniform(-.08, .08)))
                        d = np.array([N[0] * .16, -droop * abs(math.sin(a)) + .10 * math.cos(a), -1]) * L * rnd.uniform(.8, 1.25)
                        g.merge(tuft(q, N, d, w * rnd.uniform(.85, 1.15), mat))
        self.o.put('fur%d' % seed, g, self.spine, .7)

    def neckfur(self, n, m, a0, a1, L, w, droop=.35, seed=5, mat='mane', r=.135):
        """tufts round the neck: along its curve n times, m round it on each side"""
        rnd = np.random.default_rng(seed)
        p = catmull(self.neck, 24)
        g = Geo()
        for i in range(n):
            c, t = p[int(np.interp(i, [0, n - 1], [3, 22]))], i / max(1, n - 1)
            for a in np.linspace(a0, a1, m):
                for s in (1, -1):
                    N = norm(np.array([s * math.sin(a), math.cos(a), .15]))
                    q = c + N * [r * .86, r, r] * (1.12 - .25 * t)
                    g.merge(tuft(q, N, np.array([N[0] * .28, -droop * (1 - .5 * math.cos(a)), -1]) * L * rnd.uniform(.8, 1.2), w * rnd.uniform(.85, 1.2), mat))
        self.o.put('neckfur', g, self.spine, .7)


# ------------------------------------------------------------------------------------------------ the beasts

def road_eater():
    """a hyena's back: high withers, a dropped rump, a long snout; an old strap and its tag, from when it had a master"""
    hide(0x8a6540, 0x5c4028, 0xb89364, belly=(0xa98a60, .72, .16), leg=(0x3e2a1c, .22, .24), fur=(0x40291a, 0x2a1a10, 0x6e4c30))
    MA.TABLE['band'] = (0x40281a, 0x2a1910, 0x7a5638, 0x9a7a50, .70, 0, .4, 'leather')
    MA.TABLE['tag'] = (0x9a8450, 0x5f4c28, 0xcfb980, None, .40, 1, .4, 'metal')
    b = Quad([(-.86, .82, .010, .012, .012), (-.845, .82, .080, .070, .080), (-.74, .82, .140, .120, .150), (-.56, .83, .165, .150, .170), (-.34, .86, .148, .140, .150), (-.12, .90, .150, .140, .180), (.12, .93, .172, .160, .240),
              (.34, .95, .190, .200, .270), (.50, .98, .185, .230, .260), (.62, 1.03, .150, .200, .220), (.72, 1.08, .110, .150, .160), (.78, 1.10, .030, .06, .06)],
             (.135, .80, -.56), (.150, .94, .46), [(0, 1.00, .52), (0, 1.05, .66), (0, 1.075, .76), (0, 1.07, .84)], r=1.16, foot=1.10, girth=1.16)
    b.trunk(ribs=.065)
    b.legs()
    b.skull(1.04, ml=.36, mw=.94, drop=-.075, brow=1.2)
    for q, t in ((1, .0), (-1, .16)):
        b.ear(q, [(.070, .070, .045), (.108, .118, .030), (.150, .150, .022), (.182, .150, .030)], .062, t)
    for q in (-1, 1):                                                                          # the short horns of the brow
        b.g.merge(horn([(q * .050, .066, .205), (q * .058, .110, .235), (q * .056, .138, .285)], .019, rings=5))
    b.tail([(0, .86, -.82), (0, .80, -.95), (0, .60, -1.06), (0, .46, -1.09)], (.045, .036, .028, .022, .010))
    t = Geo()
    for i in range(9):
        a = i * 2.4
        t.merge(tuft((.012 * math.cos(a), .56 - i * .012, -1.075 + .012 * math.sin(a)), (math.cos(a), 0, math.sin(a)), (.03 * math.cos(a), -.17, .03 * math.sin(a) - .02), .024))
    b.o.put('brush', t, RIGID('tail2'), .7)
    b.ruff([(-.72, .55, 21, 0, 0, 1, .15, .034, 0), (-.70, .50, 17, .22, .22, 1, .13, .032, .3)], seed=11)
    b.neckfur(9, 2, .03, .34, .17, .034, .1)
    p = catmull(b.neck, 24)[15]
    ring_ = [p + np.array([.140 * math.sin(a), .148 * math.cos(a) - .012, .052 * math.cos(a)]) for a in np.linspace(0, TAU, 27)]
    s = sweep(ring_, Z, np.array([(-.030, -.006), (.030, -.006), (.030, .008), (-.030, .008)]), 'band', cap=False, edge=True)
    lowest = p + [0, -.165, -.052]
    s.merge(pad(rounded_rect(.058, .066, .012, 2), .016, .005, 'tag', Frame(lowest + [0, -.002, .042], (0, -.25, 1)), True, 1))
    s.merge(pad(oval(.040, .046, 14), .010, .004, 'tag', Frame(lowest + [0, -.075, .052], (0, -.05, 1)), True, 1))
    s.merge(pad(oval(.024, .028, 12), .004, .001, 'band', Frame(lowest + [0, -.075, .062], (0, -.05, 1)), False, 1))
    loose = catmull([lowest + [.03, .0, .03], lowest + [.075, -.05, .045], lowest + [.080, -.17, .04]], 9)
    s.merge(sweep(loose, Z, np.array([(-.020, -.004), (.020, -.004), (.020, .005), (-.020, .005)]), 'band', edge=True, scale=lambda t: (1 - .4 * t, 1)))
    b.o.put('strap', s, b.spine, 1.0)
    return b.done()


def moor_beast():
    """slim and long-legged: a deep chest, almost no waist, ears that lie back, two needles for horns"""
    hide(0xa0875a, 0x78633e, 0xd0ba88, belly=(0xd2c298, .98, .12), leg=(0x4e3c26, .26, .28), fur=(0x5e4a2c, 0x42331e, 0x8f7a50))
    MA.TABLE['pale'] = (0xc9b88e, 0xa39068, 0xe4d8b6, None, .88, 0, .4, 'leather')
    b = Quad([(-.70, 1.16, .010, .012, .012), (-.688, 1.16, .068, .060, .070), (-.60, 1.15, .122, .100, .135), (-.46, 1.15, .140, .116, .140), (-.28, 1.17, .112, .100, .100), (-.10, 1.18, .114, .104, .130), (.10, 1.17, .140, .122, .215),
              (.28, 1.17, .154, .150, .265), (.42, 1.19, .146, .165, .255), (.54, 1.23, .110, .150, .190), (.62, 1.27, .07, .11, .12), (.66, 1.29, .02, .04, .04)],
             (.108, 1.12, -.46), (.112, 1.14, .36), [(0, 1.20, .42), (0, 1.33, .53), (0, 1.45, .60), (0, 1.52, .66)], girth=1.12, r=.84, foot=.96, back=(.10, -.15))
    b.trunk(ribs=.07, nr=(.150, .118, .092, .086))
    b.legs()
    b.skull(.86, ml=.28, mw=.86, drop=-.075, brow=.8)
    for q in (-1, 1):
        b.ear(q, [(.070, .070, .06), (.115, .110, -.02), (.150, .120, -.14), (.165, .100, -.26)], .052)
        b.g.merge(horn([(q * .046, .076, .165), (q * .062, .20, .150), (q * .080, .36, .185), (q * .088, .53, .275)], .023, rings=15, tip=.03))
    b.tail([(0, 1.22, -.67), (0, 1.27, -.76), (0, 1.24, -.88), (0, 1.12, -.95)], (.034, .030, .022, .010))
    t = Geo()
    for i in range(12):
        a = i * 2.4
        c = catmull([(0, 1.27, -.76), (0, 1.24, -.88), (0, 1.12, -.95)], 12)[i]
        t.merge(tuft(c, (math.cos(a), math.sin(a), 0), (.035 * math.cos(a), -.10 + .02 * math.sin(a), -.09), .026, 'pale' if i % 2 else 'mane'))
    b.o.put('flag', t, b.trule, .7)
    b.ruff([(-.55, .45, 18, 0, 0, 1, .10, .026, 0)], seed=4)
    b.neckfur(6, 2, 2.3, 3.0, .10, .030, .9, 7, 'pale', .098)
    b.neckfur(6, 1, .05, .05, .13, .026, .1, 8, 'mane', .100)
    return b.done()


def horned_wolf():
    """between a wolf and a boar: a ruff of stiff hair, horns that sweep back and turn forward"""
    hide(0x74634a, 0x4a3d2e, 0xa08d6c, belly=(0x8f7d60, .80, .14), leg=(0x2e251c, .26, .28), fur=(0x35291e, 0x221a13, 0x64523c))
    b = Quad([(-.80, 1.00, .010, .012, .012), (-.785, 1.00, .085, .075, .085), (-.68, .99, .150, .130, .165), (-.52, .98, .178, .160, .190), (-.32, .99, .160, .150, .165), (-.10, 1.00, .162, .150, .190), (.12, 1.00, .186, .165, .260),
              (.32, 1.01, .202, .200, .290), (.48, 1.04, .188, .215, .265), (.60, 1.08, .150, .185, .210), (.70, 1.12, .100, .130, .140), (.74, 1.13, .03, .05, .05)],
             (.142, .96, -.52), (.156, .99, .40), [(0, 1.06, .46), (0, 1.14, .59), (0, 1.20, .69), (0, 1.225, .77)], r=1.18, foot=1.10, girth=1.14)
    b.trunk()
    b.legs()
    b.skull(1.10, ml=.25, mw=1.05, mh=1.08, drop=-.05, brow=1.4)
    for q in (-1, 1):
        b.ear(q, [(.088, .050, .060), (.142, .080, .030), (.196, .110, .010), (.232, .128, .012)], .046)
        b.g.merge(horn([(q * .060, .070, .150), (q * .105, .170, .040), (q * .130, .300, .030), (q * .125, .400, .110), (q * .105, .440, .210)], .037, rings=11))
    b.tail([(0, 1.02, -.76), (0, .96, -.90), (0, .74, -1.02), (0, .52, -1.04)], (.050, .050, .042, .020))
    t = Geo()
    rnd = np.random.default_rng(6)
    c = catmull([(0, .96, -.90), (0, .74, -1.02), (0, .54, -1.04)], 26)
    for i in range(26):
        a = i * 2.4
        N = np.array([math.cos(a), .2, math.sin(a)])
        t.merge(tuft(c[i] + N * .034, N, c[min(25, i + 6)] - c[max(0, min(25, i + 6) - 6)] + N * .035 + [0, -.05, -.02], .034, 'mane' if i % 3 else 'pelt'))
    b.o.put('brush', t, b.trule, .7)
    b.ruff([(-.68, .55, 20, 0, 0, 1, .15, .036, 0), (-.60, .5, 15, .3, .3, 1, .13, .036, .3)], seed=11)
    b.neckfur(7, 7, .1, 3.0, .32, .058, .5)
    b.collar(9, .18, .040)
    return b.done()


def shag_beast():
    """a bear's weight on short legs: hair hangs from neck and shoulders, thick horns turn to the front"""
    hide(0x57493c, 0x362c24, 0x8a7660, belly=(0x4a3d32, .58, .14), leg=(0x241c16, .22, .26), fur=(0x2c231c, 0x1a1410, 0x57483a))
    b = Quad([(-0.820, 0.800, 0.010, 0.012, 0.012), (-0.805, 0.800, 0.110, 0.100, 0.110), (-0.700, 0.790, 0.190, 0.165, 0.200), (-0.520, 0.790, 0.222, 0.195, 0.230), (-0.300, 0.800, 0.212, 0.185, 0.225), (-0.080, 0.810, 0.218, 0.185, 0.250), (0.140, 0.820, 0.236, 0.210, 0.290),
              (0.320, 0.840, 0.246, 0.255, 0.300), (0.480, 0.870, 0.222, 0.260, 0.275), (0.600, 0.890, 0.172, 0.205, 0.220), (0.700, 0.900, 0.110, 0.140, 0.150), (0.740, 0.900, 0.030, 0.050, 0.050)],
             (.178, .74, -.50), (.192, .78, .38), [(0, .88, .46), (0, .91, .60), (0, .91, .70), (0, .895, .78)], r=1.60, foot=1.46, girth=1.08)
    b.trunk(ribs=.02, muscle=1.2, nr=(.235, .200, .165, .135))
    b.legs()
    b.skull(1.22, ml=.18, mw=1.16, mh=1.18, drop=-.035, brow=1.4, wide=1.12)
    for q in (-1, 1):
        b.ear(q, [(.086, .070, .050), (.118, .108, .040), (.142, .128, .040), (.152, .134, .050)], .038)
        b.g.merge(horn([(q * .082, .054, .110), (q * .180, .078, .070), (q * .245, .060, .130), (q * .255, .070, .230), (q * .232, .120, .300)], .056, rings=9, n=11))
    b.tail([(0, .84, -.80), (0, .78, -.89), (0, .68, -.92)], (.050, .040, .015))
    b.ruff([(-.70, .56, 15, 0, 0, 1, .20, .050, 0), (-.68, .52, 13, .35, .35, 1, .19, .050, .3)], seed=11)
    b.ruff([(-.70, .54, 11, .8, 1.7, 3, .20, .048, .75)], 'mane', seed=3)
    b.ruff([(-.40, .50, 8, 2.2, 2.8, 2, .20, .046, 1.0)], 'mane', seed=2)
    b.neckfur(6, 6, .1, 2.9, .30, .058, .6, r=.185)
    b.collar(9, .20, .046)
    return b.done()


def slab(c, w, h, d, n, up, mat='rock', seed=0, cut=.10):
    """a broken plate of stone round c: an uneven outline, a bevelled face"""
    rnd = np.random.default_rng(seed)
    k = 8
    P = [((w / 2) * math.cos(t) * (1 + rnd.uniform(-cut, cut)) * 1.12, (h / 2) * math.sin(t) * (1 + rnd.uniform(-cut, cut)) * 1.12) for t in np.linspace(0, TAU, k, endpoint=False) + rnd.uniform(-.18, .18, k)]
    c, n = np.asarray(c, float), norm(np.asarray(n, float))
    return pad(P, d, d * .30, mat, Frame(c - n * d * .5, n, up), True, 1, bulge=0)


def rock_fang():
    """a boar the size of a cart: a hump of shoulders, tusks from below, plates of rock grown into the back"""
    hide(0x665b4f, 0x423a32, 0x988a78, belly=(0x7c6e5e, .62, .14), leg=(0x2a241f, .24, .26), fur=(0x2b2520, 0x1a1613, 0x574b40))
    MA.TABLE['rock'] = (0x77736a, 0x55524c, 0xa8a398, None, .92, 0, .6, 'leather')
    MA.TABLE['lichen'] = (0x6e7650, 0x4e5638, 0x959c70, None, .95, 0, .6, 'cloth')
    b = Quad([(-0.860, 0.720, 0.010, 0.012, 0.012), (-0.845, 0.720, 0.105, 0.095, 0.110), (-0.740, 0.720, 0.185, 0.160, 0.195), (-0.560, 0.730, 0.222, 0.195, 0.235), (-0.320, 0.770, 0.222, 0.195, 0.260), (-0.080, 0.800, 0.235, 0.225, 0.280), (0.140, 0.820, 0.255, 0.280, 0.295),
              (0.340, 0.830, 0.258, 0.310, 0.300), (0.500, 0.820, 0.232, 0.290, 0.280), (0.640, 0.790, 0.180, 0.230, 0.220), (0.740, 0.770, 0.120, 0.160, 0.150), (0.780, 0.760, 0.030, 0.050, 0.050)],
             (.170, .77, -.54), (.188, .79, .38), [(0, .84, .46), (0, .80, .62), (0, .74, .74), (0, .69, .82)], r=1.42, foot=1.38, girth=1.05)
    b.trunk(ribs=.02, muscle=1.1, nr=(.240, .205, .165, .130))
    b.legs()
    b.skull(1.22, ml=.27, mw=1.10, mh=1.16, drop=-.095, brow=1.5, teeth=(), lowteeth=.022, nose=False, eyes=.013)
    e, ye = b.end
    b.g.merge(pad(oval(.066, .056, 16), .034, .012, 'nose', Frame((0, ye + .010, e - .018), (0, .12, 1)), True, 2))   # the disc of the snout
    for q in (-1, 1):
        b.g.merge(pad(oval(.012, .016, 9), .004, .001, 'pupil', Frame((q * .025, ye + .012, e + .0165), (0, .12, 1)), False, 1))
        b.ear(q, [(.080, .076, .040), (.115, .125, .020), (.145, .150, .000), (.165, .150, -.025)], .044, .10)
        b.j.merge(horn([(q * .052, b.jy(e - .10) - .004, e - .100), (q * .125, b.jy(e - .1) + .002, e - .060), (q * .178, b.jy(e - .1) + .075, e + .010), (q * .165, b.jy(e - .1) + .190, e + .070), (q * .130, b.jy(e - .1) + .270, e + .075)], .034, rings=0, n=10))
        b.g.merge(horn([(q * .058, ye - .012, e - .165), (q * .095, ye + .000, e - .140), (q * .112, ye + .060, e - .125)], .018))
    b.tail([(0, .78, -.84), (0, .76, -.94), (0, .62, -1.00), (0, .46, -.98)], (.036, .026, .018, .012))
    t = Geo()
    for i in range(7):
        a = i * 2.4
        t.merge(tuft((0, .50, -.985), (math.cos(a), 0, math.sin(a)), (.04 * math.cos(a), -.15, .04 * math.sin(a)), .024))
    b.o.put('brush', t, RIGID('tail2'), .7)
    b.ruff([(-.74, .60, 14, .30, .30, 1, .15, .038, .2)], seed=11)
    b.neckfur(5, 5, .3, 2.9, .19, .046, .5, r=.175)
    g = Geo()                                                                                  # plates: large on the hump, small to the rump; each lies over the one behind it
    for i, (z, a, w, h, d) in enumerate([(-.62, .02, .20, .24, .045), (-.52, .42, .20, .24, .045), (-.50, -.40, .21, .23, .045), (-.38, .0, .27, .29, .055), (-.24, .46, .27, .29, .055), (-.22, -.46, .28, .28, .055),
                                         (-.10, .02, .33, .34, .065), (.06, .46, .32, .33, .065), (.08, -.44, .33, .34, .065), (.22, .0, .36, .36, .075), (.34, .44, .30, .29, .065), (.36, -.46, .29, .30, .065), (.46, .0, .27, .23, .06)]):
        q, N = b.at(z, a)
        N = norm(N + [0, .10, -.30])
        g.merge(slab(q + N * d * .65, w, h, d, N, (0, .1, 1), 'rock', i + 3, .13))
        if i % 3 == 1:
            g.merge(slab(q + N * d * 1.22 + [.03, 0, .02], w * .55, h * .5, .012, N, (0, .1, 1), 'lichen', i + 30, .25))
    b.o.put('plates', g, b.spine, 1.0)
    return b.done()


PEOPLE = dict(roadEater=road_eater, moorBeast=moor_beast, roadBeast=horned_wolf, bigBeast=shag_beast, rockFang=rock_fang)


# ------------------------------------------------------------------------------------------------ the crawlers: a light on a raised tail

def scales(g, b, rows, mat='plate', seed=0):
    """keeled scales along the back: (z0, z1, n, a0, a1, m, size)"""
    rnd = np.random.default_rng(seed)
    for z0, z1, n, a0, a1, m, w in rows:
        for i, z in enumerate(np.linspace(z0, z1, n)):
            for j, a in enumerate(np.linspace(a0, a1, m)):
                q, N = b.at(z + (j % 2) * (z1 - z0) / n * .5, a)
                k = w * (1 - .3 * abs(a)) * rnd.uniform(.9, 1.1)
                d = norm(np.array([0, .10, -1]))
                p = catmull([q - d * k * .6, q + N * k * .22, q + d * k * .9 + N * k * .16], 5)
                g.merge(sweep(p, N, np.array([(-1, 0), (-.5, .14), (0, .36), (.5, .14), (1, 0), (0, -.1)]) * k * .62, mat, scale=lambda t: (max(.10, math.sin(math.pi * (.18 + .80 * t))),) * 2))


def crawler(frill=False):
    """a lizard as long as a man: flat head, elbows out, a sac under the throat, and the tail that carries its light high over the back"""
    if frill:
        hide(0x7f7050, 0x54492f, 0xb3a27a, rough=.62, belly=(0xc0b088, .44, .10), leg=(0x453a26, .12, .16))
        MA.TABLE['plate'] = (0x5f5338, 0x3f3724, 0x9a8a62, None, .55, 0, .4, 'leather')
        MA.TABLE['web'] = (0xb4703c, 0x7a4624, 0xe0a867, None, .55, 0, .3, 'leather')
    else:
        hide(0x7c5f3e, 0x503a24, 0xae8e62, rough=.62, belly=(0xc0a67c, .44, .10), leg=(0x40301f, .12, .16))
        MA.TABLE['plate'] = (0x5a4128, 0x3a2918, 0x94744a, None, .55, 0, .4, 'leather')
    MA.TABLE['lampskin'] = (0xc08a4a, 0x80562a, 0xe8c080, None, .40, 0, .2, 'leather')
    b = Quad([(-1.00, .54, .010, .012, .012), (-.985, .54, .080, .070, .075), (-.88, .54, .135, .110, .120), (-.70, .53, .165, .130, .145), (-.48, .53, .185, .135, .160), (-.22, .53, .200, .140, .170), (.06, .53, .200, .145, .165),
              (.30, .54, .185, .150, .150), (.50, .55, .165, .145, .135), (.66, .56, .140, .125, .120), (.76, .565, .09, .08, .08), (.80, .565, .02, .03, .03)],
             (.150, .50, -.70), (.155, .51, .40), [(0, .56, .58), (0, .57, .72), (0, .59, .82), (0, .60, .90)], r=.80, foot=1.15, splay=.155, back=(.10, -.10))
    J = b.J
    for s, q in SIDES:                                                                         # sprawled: elbows and knees out and high
        J['elbow' + q], J['hand' + q] = (s * .345, .43, .34), (s * .335, .13, .44)
        J['knee' + q], J['ankle' + q] = (s * .350, .42, -.56), (s * .345, .15, -.74)
    b.trunk(ribs=.05, muscle=.6, nr=(.160, .145, .130, .118))
    r, k = b.r, b.foot
    for s, q in SIDES:
        sh, el, ha, hp, kn, an = (np.array(J[n + q]) for n in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'))
        f = tube([sh - [s * .10, 0, 0], sh + [s * .05, .015, -.01], el, (el + ha) / 2 + [s * .012, 0, .01], ha, [ha[0], .055, ha[2] + .03]], np.array((.004, .098, .086, .070, .058, .048, .046, .036)) * r, 'pelt', 14, 24)
        g = tube([hp - [s * .10, 0, 0], hp + [s * .05, .015, .02], kn, (kn + an) / 2 + [s * .012, 0, -.01], an, [an[0], .055, an[2] + .06]], np.array((.004, .116, .104, .084, .062, .050, .048, .038)) * r, 'pelt', 14, 24)
        for h, x, z in ((f, ha[0], ha[2] + .02), (g, an[0], an[2] + .05)):
            for dx in (-1.5, -.6, .3, 1.2):                                                    # long spread toes with claws
                d = norm(np.array([s * .15 + dx * .34, 0, 1]))
                c = np.array([x, 0, z])
                L = (.150 - .02 * abs(dx)) * k
                p = catmull([c + d * .00 + [0, .060, -.01], c + d * L * .45 + [0, .050, 0], c + d * L + [0, .022, 0]], 7)
                h.merge(sweep(p, Y, np.array(tube_profile(1.0, 7)) * .021 * k, 'pelt', scale=lambda t: (1.1 - .35 * t,) * 2))
                e = c + d * L
                h.merge(sweep([e + [0, .026, 0], e + d * .030 + [0, .032, 0], e + d * .066 + [0, .002, 0]], Y, np.array(tube_profile(1.0, 5)) * .012 * k, 'nose', scale=lambda t: (max(.08, 1 - t),) * 2))
        up = {'shoulder': 'waist', 'hip': 'root'}
        for n, h, js, P in (('leg_f', f, ('shoulder', 'elbow', 'hand'), (sh, el, ha, [ha[0], .0, ha[2] + .1])), ('leg_b', g, ('hip', 'knee', 'ankle'), (hp, kn, an, [an[0], .0, an[2] + .1]))):
            from ship import along
            base = along(P, [j + q for j in js], .05)

            def rule(p, _, base=base, u=up[js[0]], s=s):
                w = base(p, None)
                t = float(smooth(.17, .08, s * p[0])) * .8
                w = {a: v * (1 - t) for a, v in w.items()}
                w[u] = w.get(u, 0) + t
                return w
            b.o.put(n + q, h, rule, .8)
    b.skull(1.16, ml=.20, mw=1.30, mh=.88, drop=-.020, brow=1.0, flat=.72, teeth=(.026, .020, .022, .020, .018), lowteeth=.024, eyes=.017, sock=(.070, .030, .205), wide=1.22, nose=False)
    e, ye = b.end
    for q in (-1, 1):
        b.g.merge(pad(oval(.008, .006, 7), .004, .001, 'pupil', Frame((q * .030, ye + .028, e - .012), (q * .5, .5, 1)), False, 1))
        for i in range(4):                                                                     # a rim of horn over the eye and cheek
            z = .17 - i * .035
            c = np.array([q * (.105 + .012 * i), .042 - .012 * i, z])
            b.g.merge(horn([c, c + [q * .040, .012, -.030], c + [q * .070, .030, -.085]], .016, 'plate', n=6, m=6))
    # throat: a sac that swells and glows before it spits
    sac = F._loft(F._dense([(-.02, -.10, .004, .004, .004), (.00, -.10, .045, .02, .030), (.08, -.095, .078, .02, .060), (.17, -.085, .072, .02, .052), (.25, -.080, .040, .02, .024), (.27, -.080, .004, .004, .004)], 14), 'lampskin', 16)
    J['throat'] = tuple(b.T((0, -.09, .13)))
    b.par['throat'] = 'head'
    b.o.skins['lamp'] = dict(geo=cloth(sac, .01, 'lampskin', wrap=True, inner=None, hem=(0, 0, 0, 0)).map(b.T), rule=None)
    # tail
    T_ = [(0, .54, -.74), (0, .545, -1.10), (0, .74, -1.38), (0, 1.06, -1.44), (0, 1.34, -1.24), (0, 1.40, -.98)]
    p = catmull(T_, 40)
    names = ['tail', 'tail2', 'tail3', 'tail4']
    at = [5, 14, 22, 30]
    for n, i in zip(names, at):
        J[n] = tuple(p[i])
        b.par[n] = 'root' if n == 'tail' else names[names.index(n) - 1]
    from ship import along
    tr = along([p[i] for i in at] + [p[-1]], names, .06)
    g = tube(T_, (.100, .118, .082, .066, .054, .044, .038), 'pelt', 12, 36)
    for i in range(3, 36, 3):                                                                  # a crest down the outside of the curve
        t = norm(p[min(39, i + 1)] - p[i - 1])
        N = norm(np.cross(t, [1.0, 0, 0])) * (1 if np.cross(t, [1.0, 0, 0]) @ (p[i] - np.array([0, 1.0, -1.1])) > 0 else -1)
        w = .038 * (1 - i / 60)
        rr = float(np.interp(i, [0, 39], [.115, .038]))
        q = p[i] + N * rr * .9
        g.merge(horn([q, q + N * w * 1.2 + t * w * .3, q + N * w * 2.1 + t * w * 1.4], w * .6, 'plate', n=6, m=6))
    for a in range(4):                                                                         # fingers that hold the light
        th = a * TAU / 4 + .4
        d = norm(p[-1] - p[-3])
        u = np.array([1.0, 0, 0])
        v = np.cross(d, u)
        o = u * math.cos(th) + v * math.sin(th)
        g.merge(horn([p[-1] - d * .02 + o * .024, p[-1] + d * .05 + o * .075, p[-1] + d * .15 + o * .070, p[-1] + d * .20 + o * .030], .016, 'plate', n=6, m=10))
    b.o.put('tail', g, tr, .8)
    d = norm(p[-1] - p[-3])
    bulb = tube([p[-1] - d * .01, p[-1] + d * .05, p[-1] + d * .11, p[-1] + d * .22], (.030, .062, .066, .040, .004), 'lampskin', 12, 14)
    lamp = b.o.skins['lamp']['geo']
    n0 = lamp.n
    lamp.merge(bulb)
    end = p[-1]
    b.o.skins['lamp']['rule'] = lambda q, _: {'tail4': 1.0} if np.asarray(q)[1] > .9 else {'throat': 1.0}
    pl = Geo()
    scales(pl, b, [(-.86, .62, 13, -.85, .85, 6, .085)])
    if frill:
        P, n = [], 17
        A = np.linspace(-2.25, 2.25, n)
        for v in np.linspace(0, 1, 6):
            row = []
            for i, a in enumerate(A):
                rib = .5 + .5 * math.cos(i * math.pi)                                         # ribs carry the web: it sags between them
                R_ = .085 + v * (.305 - .035 * (1 - rib) * v)
                row.append((R_ * math.sin(a), .02 + R_ * math.cos(a) * .92, -.02 - .13 * v + .035 * rib * v))
            P.append(row)
        web = cloth(np.array(P)[:, ::-1], .010, 'web', inner='full')
        for i in range(0, n, 2):
            q = np.array([P[v][i] for v in range(6)]) + [0, 0, .008]
            web.merge(sweep(q, (0, .2, 1), np.array(tube_profile(1.0, 6)) * .012, 'plate', scale=lambda t: (1 - .75 * t,) * 2))
        J['frill'] = tuple(b.T((0, .0, .0)))
        b.par['frill'] = 'head'
        b.o.put('frill', web.map(b.T), RIGID('frill'), 1.0)
    else:
        for z in np.linspace(-.78, .60, 10):                                                   # the row of spines
            q, N = b.at(z, 0)
            L = .20 * math.sin(math.pi * np.interp(z, [-.85, .1, .75], [.18, .5, .80]))
            pl.merge(horn([q - N * .02, q + N * L * .55 + [0, 0, -.02], q + N * L * .92 + [0, 0, -L * .55]], .030, 'plate', n=7, m=9))
            for s in (1, -1):
                q, N = b.at(z + .06, s * .55)
                pl.merge(horn([q - N * .02, q + N * L * .35 + [0, 0, -.02], q + N * L * .5 + [0, 0, -L * .35]], .020, 'plate', n=6, m=7))
    b.o.put('plates', pl, b.spine, 1.0)
    o = b.done()
    return o


# ------------------------------------------------------------------------------------------------ the eels

EEL_P = [(0, .13, -2.10), (0, .15, -1.70), (0, .19, -1.25), (0, .24, -.80), (0, .28, -.40), (0, .34, -.05), (0, .52, .22), (0, .82, .38), (0, 1.12, .52), (0, 1.26, .72)]


def eel(kind='waterMob'):
    """one long body: it rears its neck, the tail lies on the ground behind it and follows"""
    big, strong = kind == 'greatEel', kind != 'waterMob'
    pal = dict(waterMob=(0x3f7068, 0x254741, 0x7fb0a2, 0xc7c49a, 0x9fd0bc), creeper=(0x33504a, 0x1c302d, 0x6c8c7e, 0xa09c78, 0x6f9a86), greatEel=(0x2a4a48, 0x152a2a, 0x6a9490, 0xb4a884, 0x7aa89c))[kind]
    hide(pal[0], pal[1], pal[2], rough=.50)
    MA.TABLE['pelt'] = (pal[0], pal[1], pal[2], None, .50, 0, .35, 'leather')
    MA.TABLE['belly'] = (pal[3], F_mul(pal[3], .7), F_mul(pal[3], 1.18), None, .42, 0, .3, 'leather')
    MA.TABLE['fin'] = (pal[4], F_mul(pal[4], .45), F_mul(pal[4], 1.25), None, .40, 0, .3, 'leather')
    MA.TABLE['ray'] = (F_mul(pal[0], .8), F_mul(pal[1], .8), pal[2], None, .5, 0, .3, 'leather')
    MA.TABLE['weed'] = (0x42592f, 0x26361c, 0x71874a, None, .60, 0, .3, 'leather')
    MA.TABLE['scar'] = (0x8a7a72, 0x5f5350, 0xb0a098, None, .5, 0, .3, 'leather')
    from ship import along
    o = Foe()
    o.beast = True
    n, m = 26, 74
    p = catmull(EEL_P, m)
    s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    t = s_ / s_[-1]
    fat = 1.0 if not big else 1.10
    rad = np.interp(t, [0, .03, .12, .28, .45, .60, .72, .84, .93, 1.0], np.array([.034, .058, .090, .140, .195, .225, .205, .165, .140, .118]) * fat)
    T_ = norm(np.gradient(p, axis=0))
    X = np.array([1.0, 0, 0])
    U = norm(np.cross(T_, X))
    U *= np.where((U @ [0, 1, 0]) + .2 * (U @ [0, 0, -1]) < 0, -1, 1)[:, None]
    A = np.linspace(0, TAU, n, endpoint=False)
    G = p[:, None] + X * (np.sin(A)[None, :, None] * rad[:, None, None]) + U[:, None] * (np.cos(A)[None, :, None] * rad[:, None, None] * 1.02)
    g = cloth(G, .01, 'pelt', wrap=True, inner=None, hem=(0, 0, 0, 0))
    back = lambda i, a=0.0, k=1.0: p[i] + X * math.sin(a) * rad[i] * k + U[i] * math.cos(a) * rad[i] * k
    #                                                                  # the belly: broad scutes, each over the next
    i0 = int(np.searchsorted(t, .30))
    B = []
    for i in range(i0, m):                                                                     # it narrows to a point toward the tail
        w = float(np.interp(t[i], [.30, .50], [.12, 1.0])) ** .7
        aa = math.pi + np.linspace(-1, 1, 13) * 1.42 * w
        B.append([(X * math.sin(a) + U[i] * math.cos(a) * 1.02) * rad[i] for a in aa])
    B = np.array(B) * 1.018
    step = (np.arange(len(B)) % 3 == 0)[:, None, None]
    g.merge(cloth(p[i0:, None] + B * (1 + .022 * step), .008, 'belly', inner=None, hem=(1, 1, 1, 1)))
    # joints
    names = ['tail4', 'tail3', 'tail2', 'tail', 'root', 'waist', 'neck', 'head']
    ks = [.03, .17, .31, .45, .59, .70, .83, .955]
    ii = [int(np.searchsorted(t, k)) for k in ks]
    J = {q: tuple(p[i]) for q, i in zip(names, ii)}
    par = dict(root=None, waist='root', neck='waist', head='neck', tail='root', tail2='tail', tail3='tail2', tail4='tail3', jaw='head', finL='waist', finR='waist')
    o_ = [p[i] for i in ii]
    cen = [(o_[i] + o_[i + 1]) / 2 for i in range(len(o_) - 1)]
    # along the tail a bone reaches backward: joint k carries what lies behind it, the root what lies between tail and waist
    seg = [('tail4', 0, ks[0]), ('tail4', ks[0], ks[0])]
    bounds = [(0, ks[1], 'tail4'), (ks[1], ks[2], 'tail3'), (ks[2], ks[3], 'tail2'), (ks[3], ks[4], 'tail'), (ks[4], ks[5], 'root'), (ks[5], ks[6], 'waist'), (ks[6], ks[7], 'neck'), (ks[7], 1.01, 'head')]
    J['tail4'], J['tail3'], J['tail2'], J['tail'], J['root'] = (tuple(p[ii[i]]) for i in (1, 2, 3, 4, 4))
    w_ = .045

    def rule(q, _):
        k = float(t[int(np.argmin(np.sum((p - np.asarray(q)) ** 2, 1)))])
        out = {}
        for a, b, name in bounds:
            v = (1.0 if a <= 0 else float(smooth(a - w_, a + w_, k))) * (1.0 if b > 1 else 1 - float(smooth(b - w_, b + w_, k)))
            if v > 1e-3:
                out[name] = v
        return out
    # dorsal fin: one web on rays, tallest behind the neck
    a0, a1, H = int(np.searchsorted(t, .02)), int(np.searchsorted(t, .88)), (.23 if big else .19 if strong else .15)
    ids = np.arange(a0, a1)
    h = H * np.interp(t[ids], [.02, .06, .30, .62, .80, .88], [.55, .95, .70, 1.0, .75, .05])
    saw = .80 + .20 * np.abs(((np.arange(len(ids)) / 3.0) % 1) * 2 - 1)
    lean = -T_[ids]
    rows = [np.array([back(i, 0, .93) for i in ids]) + (U[ids] * v + lean * v * .45) * (h * (saw if v == 1 else 1))[:, None] + X * (.012 * np.sin(np.arange(len(ids)) * .9) * v)[:, None] for v in (0, .5, 1)]
    fin = cloth(np.array(rows), .016, 'fin', inner='full')
    for j in range(0, len(ids), 3):
        q = np.array([rows[v][j] for v in range(3)]) + [0, .004, 0]
        fin.merge(sweep(catmull(q, 5), X, np.array(tube_profile(1.0, 5)) * .010, 'ray', scale=lambda k: (1 - .7 * k,) * 2))
    g.merge(fin)
    e = p[0]                                                                                   # the tail's end: the fin goes round it
    fan = [[e + [0, hh * (.16 + v), .07 * (1 - v) + zz * v] for zz, hh in ((-.04, .17), (-.16, .13), (-.25, .04), (-.24, -.04), (-.12, -.09))] for v in (0, .5, 1)]
    g.merge(cloth(np.array(fan), .008, 'fin', inner='full'))
    # flank: a lateral line of pores; scars on the old ones
    for i in range(i0, m - 8, 3):
        for s in (1, -1):
            c = back(i, s * 1.42, 1.0)
            N = norm(c - p[i])
            g.merge(pad(oval(.012, .008, 7), .006, .002, 'fin', Frame(c - N * .001, N, U[i]), False, 1))
    if strong:
        for i, a, L in ((40, .9, .20), (43, .95, .16), (52, -1.0, .20), (55, -1.05, .15)) + (((60, .8, .20), (34, -.9, .22), (37, -.95, .18)) if big else ()):
            c = [back(min(m - 1, i + q), a + r_, 1.012) for q, r_ in ((0, -.28), (1, 0), (2, .28))]
            g.merge(sweep(catmull(c, 7), norm(c[1] - p[i + 1]), np.array([(-.014, -.004), (.014, -.004), (.008, .007), (-.008, .007)]), 'scar', scale=lambda k: (max(.1, math.sin(math.pi * k)),) * 2))
    # barnacles and weed
    if strong:
        from ship import strip
        rnd = np.random.default_rng(5)
        for i, a, L in ((58, .5, .55), (54, -.7, .50), (47, .6, .48), (43, -.5, .52), (36, .7, .42), (31, -.6, .40)) + (((61, -.4, .60), (50, .25, .60), (27, .4, .40)) if big else ()):
            c = back(i, a, .98)
            N = norm(c - p[i])
            s = np.sign(a)
            L *= rnd.uniform(.85, 1.15)
            q1 = back(i, a + s * .7, 1.09)
            g.merge(strip([c - N * .01, c + N * .025 + [s * .02, 0, 0], q1, q1 + [s * .05, -L * .35, -.04], q1 + [s * .07 + .03, -L * .65, -.10]], norm(T_[i]), .062, 'weed', 4, .007, i, .25))
        MA.TABLE['shell'] = (0x9c9684, 0x6a6558, 0xcac4b0, None, .8, 0, .5, 'leather')
        MA.TABLE['shell_in'] = (0x2c2a26, 0x1c1a18, 0x4a463e, None, .9, 0, .3, 'leather')
        for i, a, r_ in ((56, 1.1, .034), (57, 1.35, .026), (55, 1.4, .022), (45, -1.2, .034), (46, -1.45, .025), (33, 1.2, .030)):
            c = back(i, a, .99)
            N = norm(c - p[i])
            f = Frame(c, N, T_[i])
            k = np.linspace(0, TAU, 10, endpoint=False)
            P = np.array([[(rr * math.cos(q) * (1 + .1 * math.cos(5 * q)), rr * math.sin(q), z) for q in k] for rr, z in ((r_ * 1.25, -.004), (r_ * .95, r_ * .6), (r_ * .62, r_ * .95), (r_ * .42, r_ * .85), (r_ * .1, r_ * .35))])
            g.merge(cloth(P, .003, 'shell', wrap=True, inner=None, hem=(0, 0, 0, 0)).map(f.map))
    o.put('body', g, rule, .7)
    # pectoral fins
    k = int(np.searchsorted(t, .735))
    for s, q in SIDES:
        c = back(k, s * 1.65, .93)
        J['fin' + q] = tuple(c)
        P = []
        for v in np.linspace(0, 1, 5):
            P.append([c + np.array([s * (.03 + v * (.30 - .06 * abs(u))), .02 - v * (.10 + .10 * u) , -.02 - v * (.10 + .14 * u) + .05 * u * (1 - v)]) * (1.15 if big else 1.0) for u in np.linspace(-1, 1, 7)])
        P = np.array(P)
        w = cloth(P if s < 0 else P[:, ::-1], .009, 'fin', inner='full')
        for u in range(0, 7, 2):
            w.merge(sweep(P[:, u] + [0, .006, 0], Y, np.array(tube_profile(1.0, 5)) * .010, 'ray', scale=lambda z: (1 - .7 * z,) * 2))
        o.put('fin' + q, w, RIGID('fin' + q), .8)
    # head: long flat snout, a gape of needles
    K = 1.18 if big else 1.0
    hx = np.array(J['head'])
    f = Frame(hx + [0, -.02, .02], (0, -.18, 1), Y)                                            # its own z is forward
    T2 = lambda V: f.map(np.asarray(V, float) * [-K, K, K]) if False else f.map(np.asarray(V, float) * K)
    H_ = F._dense([(-.10, .0, .112, .110, .112), (.00, .01, .135, .118, .110), (.10, .015, .148, .112, .070), (.18, .010, .140, .098, .045), (.28, -.004, .112, .072, .040), (.40, -.018, .088, .050, .034), (.50, -.028, .066, .038, .028), (.555, -.032, .040, .026, .020), (.57, -.034, .004, .004, .004)], 34)

    def face(P, a):
        P = P.copy()
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        P[..., 1] += .030 * np.exp(-((z - .15) / .055) ** 2 - ((np.abs(x) - .078) / .035) ** 2) * (y > .03)
        P[..., 0] -= np.sign(x) * .030 * np.exp(-((z - .205) / .035) ** 2 - ((y - .035) / .030) ** 2)
        P[..., 1] -= .012 * np.exp(-((x) / .018) ** 2) * (y > .02) * smooth(.12, .3, z)
        return P
    hd = cloth(F._loft(H_, 'pelt', 28, f=face), .01, 'pelt', wrap=True, inner=None, hem=(0, 0, 0, 0))
    lip = lambda z: float(np.interp(z, [.05, .2, .4, .56], [.140, .128, .082, .036]))
    lowy = lambda z: float(np.interp(z, [.05, .18, .28, .40, .56], [-.062, -.036, -.044, -.052, -.052]))
    hd.merge(cloth(np.array([[(u * lip(z) * .96, lowy(z) + .004 - .012 * (1 - u * u), z) for u in np.linspace(-1, 1, 7)] for z in np.linspace(.545, .02, 7)]), .006, 'gum', inner='full', flip=True))
    rnd = np.random.default_rng(3)
    for s in (1, -1):
        for i, z in enumerate(np.linspace(.12, .535, 10 if big else 8)):
            L = (.066 if i % 3 == 1 else .040) * (1.1 if big else 1.0)
            x = s * lip(z) * .88
            hd.merge(sweep(np.array([(x, lowy(z) + .008, z), (x * 1.03, lowy(z) - L * .6, z + .006), (x * .97, lowy(z) - L, z - .008)]), Z, np.array(tube_profile(.0085, 5)), 'tooth', scale=lambda k: (max(.05, 1 - k),) * 2))
        for i in range(4):                                                                     # gills: slits with a flap
            z = -.055 - i * .036
            c = catmull([(s * .118, .055, z), (s * .142, .0, z - .010), (s * .122, -.060, z - .002)], 8)
            hd.merge(sweep(c, (s, 0, .3), np.array([(-.010, -.004), (.010, -.004), (.013, .008), (-.004, .010)]), 'pelt', scale=lambda k: (1, .5 + math.sin(math.pi * k))))
            hd.merge(sweep(c + [s * .001, 0, .012], (s, 0, .3), np.array([(-.005, -.004), (.005, -.004), (.004, .003), (-.004, .003)]), 'pupil', scale=lambda k: (max(.2, math.sin(math.pi * k)),) * 2))
        hd.merge(pad(oval(.007, .010, 7), .008, .003, 'ray', Frame((s * .028, .010, .535), (s * .4, .6, 1)), False, 1))
        for (z, L, r_) in ((.46, .34, .014), (.38, .24, .011)) if big else ((.44, .24, .011),):   # barbels
            hd.merge(horn([(s * lip(z) * .9, lowy(z) + .010, z), (s * (lip(z) + .06), lowy(z) - .01, z + .05), (s * (lip(z) + .11), lowy(z) - L * .45, z + .06), (s * (lip(z) + .12), lowy(z) - L, z + .12)], r_, 'ray', n=6, m=12))
        hd.merge(horn([(s * .062, .092, .06), (s * .078, .190, .055), (s * .080, .270, .110), (s * .072, .330, .20)], .030 if strong else .026, rings=7))    # the mark of a charge
        if big:                                                                                # an old one: a crown of spines
            for i in range(3):
                a = .55 + i * .42
                c = np.array([s * .125 * math.sin(a), .118 * math.cos(a), -.03 - i * .01])
                hd.merge(horn([c, c * [1.5, 1.4, 1] + [0, 0, -.07], c * [1.75, 1.6, 1] + [0, 0, -.18]], .017, 'ray', n=6, m=8))
    if big:                                                                                    # a harpoon that someone left in it, long ago
        MA.TABLE['iron'] = (0x4a4340, 0x2c2826, 0x8a6a4a, None, .62, 1, .6, 'metal')
        MA.TABLE['shaft'] = (0x5a4632, 0x3a2c1e, 0x84694c, None, .85, 0, .6, 'leather')
        c = back(63, -.55, .8)
        d = norm(np.array([-.45, .85, -.38]))
        h2 = sweep([c, c + d * .16, c + d * .30], Z, np.array(tube_profile(1.0, 7)) * .012, 'iron')
        h2.merge(sweep([c + d * .28, c + d * .50, c + d * .66], Z, np.array(tube_profile(1.0, 8)) * .019, 'shaft'))
        h2.merge(sweep([c + d * .26, c + d * .30, c + d * .34], Z, np.array(tube_profile(1.0, 8)) * .023, 'iron'))
        q = c + d * .36
        h2.merge(sweep(catmull([q, q + [-.04, -.10, -.01], q + [-.02, -.24, -.04], q + [-.05, -.36, -.06]], 12), Z, np.array(tube_profile(1.0, 6)) * .009, 'shaft'))
        o.put('harpoon', h2, rule, .8)
    hd.merge(Geo())
    o.put('head', hd.map(T2), RIGID('head'), 1.3)
    J['jaw'] = tuple(T2([(0, -.060, .04)])[0])
    jr = F._dense([(-.02, -.075, .010, .010, .010), (.00, -.078, .118, .020, .046), (.12, -.076, .122, .018, .044), (.26, -.074, .092, .014, .036), (.40, -.072, .066, .012, .028), (.50, -.070, .044, .010, .020), (.53, -.070, .004, .004, .004)], 22)
    jw = cloth(F._loft(jr, 'belly', 22), .01, 'belly', wrap=True, inner=None, hem=(0, 0, 0, 0))
    jw.merge(cloth(np.array([[(u * lip(z) * .80, -.055 - .010 * (1 - u * u), z) for u in np.linspace(-1, 1, 6)] for z in np.linspace(.03, .49, 6)]), .006, 'gum', inner='full', flip=True))
    for s in (1, -1):
        for i, z in enumerate(np.linspace(.14, .49, 8 if big else 6)):
            L = .060 if i % 3 == 2 else .036
            x = s * lip(z) * .76
            jw.merge(sweep(np.array([(x, -.064, z), (x * 1.02, -.064 + L * .6, z + .006), (x * .96, -.064 + L, z - .006)]), Z, np.array(tube_profile(.0085, 5)), 'tooth', scale=lambda k: (max(.05, 1 - k),) * 2))
    o.put('jaw', jw.map(T2), RIGID('jaw'), 1.2)
    ey, pu = Geo(), Geo()
    for s in (1, -1):
        c, d = np.array([s * .124, .042, .195]), norm(np.array([s * .8, .25, .6]))
        ey.merge(pad(oval(.026, .021, 14), .014, .008, 'eye', Frame(c, d), True, 2))
        pu.merge(pad(oval(.006, .017, 8), .003, .001, 'pupil', Frame(c + d * .0135, d), False, 1))
    o.glow = dict(geo=ey.map(T2), rule=RIGID('head'))
    o.put('pupils', pu.map(T2), RIGID('head'), 1.0)
    o.creature = J, par
    o.height = None
    return o


PEOPLE.update(spitBeast=crawler, spitter=lambda: crawler(True), waterMob=eel, creeper=lambda: eel('creeper'), greatEel=lambda: eel('greatEel'))


# ------------------------------------------------------------------------------------------------ the great horn of the highland

def big_horn():
    """the last on the road: a calm, old animal. Two horns wound like shells, a beard, hair that hangs to the knees, cloven hoofs"""
    hide(0x7d6750, 0x54432f, 0xaa9474, belly=(0x4e3d2c, 1.02, .16), leg=(0x2f251b, .36, .34), fur=(0x4a3929, 0x2e2318, 0x86704f))
    MA.TABLE['pale'] = (0x96805e, 0x6a573e, 0xc0ab84, None, .88, 0, .5, 'pelt')
    MA.TABLE['calm'] = (0x9a6a24, 0x6a4414, 0xd0a04c, None, .18, 0, 0, 'skin')
    MA.TABLE['bone'] = (0xc9b68c, 0x7a6644, 0xefe2bf, None, .48, 0, .45, 'leather')
    b = Quad([(-.86, 1.24, .010, .012, .012), (-.845, 1.24, .095, .085, .100), (-.74, 1.23, .165, .140, .185), (-.56, 1.22, .196, .165, .215), (-.32, 1.23, .186, .165, .230), (-.08, 1.24, .194, .175, .270), (.16, 1.25, .216, .215, .310),
              (.36, 1.27, .224, .265, .330), (.50, 1.30, .200, .265, .300), (.62, 1.35, .155, .220, .230), (.71, 1.39, .115, .16, .18), (.76, 1.40, .04, .06, .07)],
             (.145, 1.14, -.56), (.160, 1.18, .42), [(0, 1.38, .48), (0, 1.54, .62), (0, 1.70, .71), (0, 1.79, .79)], r=1.10, hoof=True, foot=1.42, back=(.13, -.17))
    b.trunk(ribs=.02, muscle=1.2, nr=(.215, .180, .145, .120))
    b.legs(tufts=True)
    b.skull(1.12, ml=.25, mw=1.16, mh=1.42, drop=-.100, brow=1.1, teeth=(), lowteeth=.0, lift=.030, eye='calm', eyes=.024, sock=(.074, .014, .205), nose=False)
    e, ye = b.end
    b.g.merge(pad(rounded_rect(.074, .050, .018, 3), .020, .010, 'nose', Frame((0, ye + .008, e - .016), (0, .15, 1)), True, 2))
    for q in (-1, 1):
        b.g.merge(pad(oval(.009, .013, 8), .004, .001, 'pupil', Frame((q * .022, ye + .010, e + .006), (q * .35, .1, 1)), False, 1))
        b.ear(q, [(.100, .020, .080), (.180, .000, .060), (.250, -.030, .030), (.290, -.060, .000)], .044)
        c0 = np.array([q * .150, .035, .085])                                                 # wound: back, down, forward, and the point turns out
        pts = []
        for t in np.linspace(0, 1, 46):
            a = math.radians(100 + 500 * t)
            rr = .245 * (1 - .50 * t)
            pts.append(c0 + [q * (.010 + .26 * t ** 1.25), .010 + rr * math.sin(a) - .02 * t, -.145 + rr * math.cos(a)])
        pts = [np.array([q * .050, .090, .115])] + pts[1:]
        P = catmull(pts, 90)
        ring = lambda t: .094 * (max(.05, 1 - t) ** .62) * (1 + .055 * math.sin(t * 34 * TAU) * (1 if t < .85 else 0))
        b.g.merge(sweep(P, (q, 0, 0), np.array([(math.cos(z) * (1.0 if math.cos(z) > 0 else .86), math.sin(z) * .92) for z in np.linspace(0, TAU, 11, endpoint=False)]), 'bone', scale=lambda t: (ring(t),) * 2))
    rnd = np.random.default_rng(9)
    for i in range(16):                                                                        # the beard
        z = .17 + (i % 8) * .030
        x = (.030 if i < 8 else -.030) * rnd.uniform(.4, 1.1)
        b.j.merge(tuft((x, b.jy(z) - .024, z), (x * 10, -.3, .4), (x * .5, -.19 * rnd.uniform(.8, 1.3), -.05), .028, 'pale'))
    for i in range(11):                                                                        # a forelock between the horns
        x = (i - 5) * .015
        b.g.merge(tuft((x, .098, .10), (x * 6, .6, .8), (x * .6, -.045, .13 + rnd.uniform(-.02, .02)), .024, 'pale' if i % 2 else 'mane'))
    b.collar(8, .20, .042)
    b.tail([(0, 1.32, -.80), (0, 1.36, -.90), (0, 1.28, -1.00), (0, 1.14, -1.03)], (.045, .036, .026, .012))
    t = Geo()
    c = catmull([(0, 1.36, -.90), (0, 1.28, -1.00), (0, 1.15, -1.03)], 14)
    for i in range(14):
        a = i * 2.4
        t.merge(tuft(c[i], (math.cos(a), .2, math.sin(a)), (.04 * math.cos(a), -.22, .03 * math.sin(a) - .03), .034, 'pale' if i % 3 == 0 else 'mane'))
    b.o.put('brush', t, b.trule, .7)
    b.ruff([(-.74, .60, 17, 0, 0, 1, .17, .044, 0), (-.70, .58, 14, .32, .32, 1, .17, .044, .3)], seed=11)
    b.ruff([(.10, .60, 7, .75, 1.35, 2, .20, .046, .7)], seed=3)
    b.neckfur(8, 7, .1, 3.0, .26, .050, .75, r=.160)
    b.neckfur(6, 3, 2.3, 3.1, .36, .044, 1.3, 9, 'pale', .172)
    b.o.p['chest'] = b.o.p.pop('neckfur')
    b.neckfur(8, 7, .1, 2.4, .26, .050, .75, r=.160)
    g = Geo()                                                                                  # long hair from belly and flanks: hangs straight, ends uneven
    for row, (a, L, n) in enumerate(((1.78, .34, 17), (2.15, .42, 17), (2.6, .40, 16))):
        for i, z in enumerate(np.linspace(-.52, .54, n)):
            for s in (1, -1):
                q, N = b.at(z + rnd.uniform(-.02, .02), s * a)
                k = L * rnd.uniform(.75, 1.2) * (1 - .35 * abs(z) / .6)
                g.merge(tuft(q, N, (s * .03, -k, -.05), .052 * rnd.uniform(.85, 1.15), 'pale' if (i + row) % 4 == 0 else 'mane', lift=.022))
    b.o.put('skirt', g, b.spine, .7)
    return b.done()


# ------------------------------------------------------------------------------------------------ carved guardians

def cut_loft(rows, mat, n=24, sq=.62, seed=0, chip=.012, m=None, joint=.0):
    """a hewn block along z: rows (z, y, half width, up, down), its section between a circle and a square, the faces a little uneven"""
    rnd = np.random.default_rng(seed)
    d = F._dense(rows, m) if m else np.array(rows, float)
    a = np.linspace(0, TAU, n, endpoint=False)
    s, c = np.sin(a), np.cos(a)
    S, C = np.sign(s) * np.abs(s) ** sq, np.sign(c) * np.abs(c) ** sq
    f = rnd.uniform(0, 6.28, 4)
    P = np.array([np.stack([w * S, y + np.where(c > 0, u * C, dn * C), np.full(n, z)], -1) for z, y, w, u, dn in d])
    k = np.floor((np.sin(P[..., 2] * 9 + f[0]) + np.sin(P[..., 0] * 11 + f[1]) + np.sin(P[..., 1] * 10 + f[2])) * 1.7) / 1.7                      # the flats of a chisel
    N = norm(np.stack([S / 1.0, C, np.zeros(n)], -1))[None]
    P = P + N * (k * chip)[..., None]
    return cloth(P, .01, mat, wrap=True, inner=None, hem=(0, 0, 0, 0))


def block_z(z0, z1, prof, bev=.022, gap=.0):
    """rows of one block between z0 and z1 with rounded ends; prof(z) -> (y, w, up, down)"""
    zs = [z0, z0, z0 + bev * .35, z0 + bev] + list(np.linspace(z0 + bev * 2.2, z1 - bev * 2.2, 4)) + [z1 - bev, z1 - bev * .35, z1, z1]
    ks = [.02, 1 - bev * 4.0, 1 - bev * 1.4, 1] + [1] * 4 + [1, 1 - bev * 1.4, 1 - bev * 4.0, .02]
    out = []
    for z, k in zip(zs, ks):
        y, w, u, d = prof(z)
        out.append((z, y, w * k, u * k, d * k))
    return out


def curl(c, n, r, mat='stone_dk', turns=2.2, s=1, h=.55, spin=0.0):
    """a carved snail curl: a dome with a spiral cut round it"""
    f = Frame(c, n, (0, 1, .01), spin)
    k, m = 12, 5
    A = np.linspace(0, TAU, k, endpoint=False)
    P = []
    for v in np.linspace(0, 1, m):
        a = v * math.pi / 2
        P.append([(r * math.cos(a) * math.cos(q), r * math.cos(a) * math.sin(q), r * h * (math.sin(a) - .25)) for q in A])
    g = cloth(np.array(P)[::-1], .004, mat, wrap=True, inner=None, hem=(0, 0, 0, 0)).map(f.map)
    q = np.linspace(0, 1, 18)
    sp = np.array([(r * .92 * (1 - v) * math.cos(s * v * turns * TAU), r * .92 * (1 - v) * math.sin(s * v * turns * TAU), r * h * (math.sqrt(max(0, 1 - (.92 * (1 - v)) ** 2)) - .25) + r * .04) for v in q])
    g.merge(sweep(f.map(sp), norm(np.asarray(n, float)), np.array(tube_profile(1.0, 4)) * r * .130, mat, scale=lambda t: (1 - .3 * t,) * 2))
    return g


def guardian(kind='roadWarden'):
    """a temple lion cut from one hill: blocks for a body, pillars for legs, a mane of curls, and a slab with a ring held before it"""
    moss, old = kind != 'roadWarden', kind == 'oldGuardian'
    pal = dict(roadWarden=(0x94927f, 0x67655a, 0xc6c3ae), mossStone=(0x7d8266, 0x565c46, 0xaeb294), oldGuardian=(0xa29b86, 0x6f695a, 0xd4ccb4))[kind]
    MA.TABLE['stone'] = (*pal, None, .92, 0, .7, 'leather')
    MA.TABLE['stone_dk'] = (F_mul(pal[0], .74), F_mul(pal[1], .70), F_mul(pal[2], .82), None, .94, 0, .7, 'leather')
    MA.TABLE['stone_lt'] = (F_mul(pal[0], 1.16), F_mul(pal[1], 1.18), F_mul(pal[2], 1.1), None, .88, 0, .6, 'leather')
    MA.TABLE['crack'] = (0x23211c, 0x171511, 0x3a362e, None, .95, 0, .3, 'leather')
    MA.TABLE['moss'] = (0x5b7a36, 0x3b5423, 0x8ba653, None, .96, 0, .8, 'cloth')
    MA.TABLE['fern'] = (0x4f7a34, 0x34541f, 0x88ad56, None, .85, 0, .4, 'leather')
    MA.TABLE['rune'] = (0xffd27a, 0xffd27a, 0xffd27a, None, .4, 0, 0, 'skin')
    MA.TABLE['eye'] = (0xff5a38, 0xff5a38, 0xff5a38, None, .3, 0, 0, 'skin')
    o = Foe()
    o.beast = True
    J = dict(root=(0, .84, -.12), waist=(0, .90, .10), chest=(0, .94, .30), head=(0, 1.20, .58), jaw=(0, 1.13, .66), rump=(0, .84, -.42), tail=(0, 1.00, -.78), tail2=(0, 1.16, -.94), shield=(0, .92, .62))
    for s, q in SIDES:
        J['shoulder' + q], J['elbow' + q], J['hand' + q] = (s * .235, .86, .40), (s * .260, .50, .375), (s * .262, .165, .41)
        J['hip' + q], J['knee' + q], J['ankle' + q] = (s * .225, .78, -.50), (s * .255, .50, -.40), (s * .250, .225, -.62)
    par = dict(F.HOUND_PARENT, chest='waist', head='chest', rump='root', shield='chest', shoulderL='chest', shoulderR='chest', hipL='rump', hipR='rump', tail='rump')
    prof = lambda z: tuple(np.interp(z, [-.80, -.62, -.40, -.10, .15, .40, .58, .66], v) for v in
                           ((.82, .82, .84, .86, .90, .95, 1.00, 1.03), (.19, .265, .290, .275, .300, .335, .300, .25), (.17, .235, .235, .225, .255, .300, .290, .24), (.19, .27, .28, .24, .29, .36, .33, .26)))
    parts = [('rump', -.80, -.30), ('root', -.285, .02), ('waist', .035, .27), ('chest', .285, .64)]
    for i, (n, z0, z1) in enumerate(parts):                                                    # the joints of the masonry stay open: the pieces shift when it walks
        o.put('b_' + n, cut_loft(block_z(z0, z1, prof), 'stone', 28, seed=i + 1), RIGID(n), 1.0)
    core = cut_loft([(-.70, .83, .03, .03, .03), (-.68, .83, .20, .17, .19), (.0, .88, .22, .18, .19), (.52, .98, .23, .20, .24), (.54, .98, .03, .03, .03)], 'crack', 14, m=9)
    o.put('core', core, lambda p, _: {'rump': 1.0} if p[2] < -.3 else {'root': 1.0} if p[2] < .03 else {'waist': 1.0} if p[2] < .28 else {'chest': 1.0}, .6)
    # legs: two drums and a plinth foot with carved toes
    for s, q in SIDES:
        for (a, b_, c), names, r, back in (((J['shoulder' + q], J['elbow' + q], J['hand' + q]), ('shoulder', 'elbow', 'hand'), 1.0, 0), ((J['hip' + q], J['knee' + q], J['ankle' + q]), ('hip', 'knee', 'ankle'), 1.06, 1)):
            a, b_, c = (np.array(v) for v in (a, b_, c))

            def drum(p0, p1, r0, r1, seed, ext=(.05, .035)):
                d = norm(p1 - p0)
                L = np.linalg.norm(p1 - p0) + sum(ext)
                rows = [(z * L, 0, *(np.interp(z, [0, 1], [r0, r1]) * k * np.array([1, 1.06, 1.06]))) for z, k in ((0, .02), (0, .84), (.03, .95), (.08, 1), (.35, 1.02), (.65, .98), (.92, 1), (.97, .95), (1, .84), (1, .02))]
                g = cut_loft(rows, 'stone', 18, .72, seed, .010)
                fr = Frame(p0 - d * ext[0], d, Z)
                return g.map(fr.map)
            up = drum(a + [0, .10, 0], b_, .150 * r, .112 * r, 11 + back)
            up.merge(curl(a + [s * .128 * r, .03, .0], (s, .12, .05), .105 * r, 'stone_dk', s=s, h=.42))
            o.put(names[0] + '_s' + q, up, RIGID(names[0] + q), 1.0)
            lo = drum(b_, c, .108 * r, .092 * r, 14 + back, (.045, .05))
            for i in range(3):                                                                 # carved flames behind the joint
                p0 = b_ + [s * .02, .02 - i * .075, -.085]
                lo.merge(horn([p0, p0 + [0, .035, -.045], p0 + [0, .10, -.075]], .034, 'stone_dk', n=7, m=7, tip=.15))
            o.put(names[1] + '_s' + q, lo, RIGID(names[1] + q), 1.0)
            fz = c[2] + (.10 if back else .04)
            foot = pad(rounded_rect(.250, .300, .040, 3), .085, .016, 'stone', Frame((c[0], .003, fz), Y, Z), True, 1)
            foot.merge(cut_loft([(0, 0, .02, .02, .02), (0, 0, .118, .10, .10), (.03, 0, .125, .105, .105), (.10, 0, .105, .09, .09), (.17, 0, .082, .08, .08), (.17, 0, .02, .02, .02)], 'stone', 16, .7, 3, .006).map(Frame((c[0], .070, c[2] + .01), Y, Z).map))
            for dx in (-.078, -.026, .026, .078):
                foot.merge(curl(np.array([c[0] + dx, .058, fz + .142]), (0, .55, 1), .036, 'stone_lt', turns=1.2, h=.9))
            o.put(names[2] + '_s' + q, foot, RIGID(names[2] + q), 1.0)
    # head: a broad brow, a square muzzle, the mouth open round its fangs
    hd = np.array(J['head'])
    fr = lambda V: np.asarray(V, float) + hd
    H = cut_loft([(-.17, .02, .02, .02, .02), (-.17, .02, .165, .150, .150), (-.13, .02, .190, .170, .165), (-.02, .025, .205, .180, .120), (.08, .02, .200, .165, .070), (.13, .01, .175, .130, .055), (.145, .00, .14, .09, .05), (.145, .0, .02, .02, .02)], 'stone', 26, .66, 21, .010)
    H.merge(cut_loft([(.10, -.02, .13, .085, .045), (.16, -.015, .140, .085, .052), (.24, -.02, .138, .080, .052), (.30, -.025, .128, .070, .048), (.32, -.028, .105, .052, .036), (.32, -.028, .02, .02, .02)], 'stone', 22, .56, 22, .007))
    H.merge(cut_loft([(.285, .040, .02, .02, .02), (.285, .040, .070, .030, .024), (.315, .034, .076, .030, .026), (.332, .026, .060, .020, .020), (.332, .026, .01, .01, .01)], 'stone_dk', 14, .8))
    g2 = Geo()
    for s in (1, -1):
        H.merge(pad(oval(.013, .010, 8), .006, .002, 'crack', Frame((s * .034, .028, .328), (s * .4, -.1, 1)), False, 1))
        br = catmull([(s * .022, .098, .150), (s * .085, .142, .150), (s * .150, .130, .115), (s * .200, .175, .040)], 14)          # flame brows
        H.merge(sweep(br, (0, .3, 1), np.array(tube_profile(1.0, 8)) * [.034, .040], 'stone_dk', scale=lambda t: (1.05 - .75 * t,) * 2))
        H.merge(pad(oval(.050, .024, 12), .010, .004, 'crack', Frame((s * .098, .066, .128), (s * .55, .05, 1), (s * .25, 1, 0)), False, 1))
        g2.merge(pad(oval(.036, .012, 12), .012, .004, 'eye', Frame((s * .099, .064, .134), (s * .55, .05, 1), (s * .30, 1, 0)), False, 2))
        H.merge(curl(np.array([s * .112, -.030, .235]), (s, .15, .35), .056, 'stone', s=s, h=.5))                                     # cheeks
        for x, L, z in ((.092, .085, .285), (.050, .042, .305), (.112, .050, .205)):
            H.merge(horn([(s * x, -.045, z), (s * x, -.045 - L * .5, z + .006), (s * x * .98, -.045 - L, z)], .021, 'stone_lt', n=7, m=6))
        H.merge(sweep(catmull([(s * .165, .115, -.02), (s * .225, .165, -.05), (s * .265, .150, -.11), (s * .270, .085, -.14)], 9), (s * .5, .4, .8), np.array([(-1, 0), (-.5, -.2), (.5, -.2), (1, 0), (.5, .32), (-.5, .32)]) * .055, 'stone', scale=lambda t: (max(.2, 1 - .75 * t), 1)))
    H.merge(cloth(np.array([[(x, -.058 + .01 * abs(x) * 5, z) for x in np.linspace(-.115, .115, 5)] for z in (.31, .22, .12, .04)]), .008, 'crack', inner='full', flip=True))
    if old:                                                                                    # antlers of stone: one whole, one broken off
        for s, whole in ((1, True), (-1, False)):
            main = [(s * .085, .150, .015), (s * .145, .290, -.040), (s * .235, .420, -.045), (s * .265, .575, .030), (s * .225, .710, .120)]
            H.merge(horn(main if whole else main[:3] + [(s * .262, .470, -.030)], .046, 'stone_lt', 0, 9, 20 if whole else 12, .12 if whole else .75))
            for p0, d, L in (((s * .118, .225, -.012), (s * .10, .45, 1), .19), ((s * .195, .365, -.05), (s * 1, .5, .25), .17)) + ((((s * .262, .55, .012), (s * .7, .6, -.5), .17), ((s * .255, .62, .06), (-s * .5, .7, .6), .13)) if whole else ()):
                d = norm(np.array(d, float))
                p0 = np.array(p0)
                H.merge(horn([p0, p0 + d * L * .5 + [0, .008, 0], p0 + d * L + [0, .05, 0]], .027, 'stone_lt', 0, 7, 8, .15))
    else:                                                                                      # horns that lean forward: it charges
        for s in (1, -1):
            H.merge(horn([(s * .090, .140, .040), (s * .150, .260, .010), (s * .175, .385, .055), (s * .160, .475, .150)], .048, 'stone_lt', 6, 9, 18, .10))
    o.put('head', H.map(fr), RIGID('head'), 1.3)
    jw = cut_loft([(.04, -.115, .02, .02, .02), (.04, -.115, .105, .022, .045), (.12, -.120, .118, .020, .046), (.22, -.122, .112, .018, .044), (.275, -.122, .092, .016, .036), (.29, -.122, .02, .01, .02)], 'stone', 20, .6, 24, .005)
    for s in (1, -1):
        for x, L, z in ((.080, .070, .255), (.045, .030, .270), (.095, .036, .18)):
            jw.merge(horn([(s * x, -.110, z), (s * x, -.110 + L * .5, z + .004), (s * x * .97, -.110 + L, z)], .018, 'stone_lt', n=7, m=6))
    jw.merge(cloth(np.array([[(x, -.092 + .010 * (1 - (x / .05) ** 2), z) for x in np.linspace(-.05, .05, 5)] for z in (.06, .14, .21, .262)]), .012, 'stone_dk', inner='full', flip=True))
    for i, x in enumerate((-.06, -.02, .02, .06)):                                             # a carved beard
        jw.merge(curl(np.array([x, -.168 - .012 * (i in (1, 2)), .215]), (x * 2, -.5, 1), .030, 'stone_dk', turns=1.4, s=1 if x > 0 else -1, h=.8))
    o.put('jaw', jw.map(fr), RIGID('jaw'), 1.2)
    mn = Geo()                                                                                 # the mane: rows of curls round the neck
    neck = cut_loft([(.30, 1.05, .02, .02, .02), (.30, 1.05, .23, .22, .25), (.40, 1.09, .245, .235, .26), (.50, 1.15, .215, .205, .22), (.56, 1.18, .18, .17, .18), (.56, 1.18, .02, .02, .02)], 'stone_dk', 20, .8, 25, .006)
    for z, r, k, cr, a1, y in ((.455, .235, 11, .064, 2.6, 1.145), (.375, .270, 11, .072, 2.4, 1.10), (.290, .285, 9, .070, 1.7, 1.045)):
        for i, a in enumerate(np.linspace(-a1, a1, k)):
            d = np.array([math.sin(a), math.cos(a), 0])
            mn.merge(curl(np.array([0, y, z]) + d * [r * .98, r, 0], d + [0, 0, .30], cr, 'stone_dk' if (i + k) % 2 else 'stone', s=1 if a > 0 else -1, h=.62, spin=i))
    neck.merge(mn)
    o.put('mane', neck, lambda p, _: {'head': 1.0} if p[2] > .425 else {'chest': 1.0}, 1.0)
    # back plates and the lines that glow
    g3 = Geo()
    for i, (n, z, w, h, d) in enumerate((('chest', .20, .30, .15, .10), ('waist', .13, .27, .17, .09), ('root', -.14, .26, .20, .09), ('rump', -.46, .25, .22, .08))):
        if n == 'chest':
            continue
        y, _, u, _ = prof(z)
        o.put('ridge_' + n, slab((0, y + u + .012, z), w, h, d, (0, 1, -.12), (0, 0, 1), 'stone_dk', i + 5, .08), RIGID(n), 1.0)
    for s in (1, -1):
        for n, z0, z1 in (('rump', -.72, -.34), ('root', -.25, .0), ('waist', .06, .25), ('chest', .30, .30)):
            if n == 'chest':
                continue
            zs = np.linspace(z0, z1, 9)
            pts, nn = [], []
            for z in zs:
                y, w, u, d = prof(z)
                yy = .030 * (1 if n != 'root' else -1) * math.sin((z - z0) / (z1 - z0) * math.pi) + .02
                pts.append((s * (w + .012), y + yy, z))
            g3.merge(sweep(np.array(pts), (s, 0, 0), np.array([(-.011, -.012), (.011, -.012), (.009, .008), (-.009, .008)]), 'rune'))
            c = np.array(pts[4])
            for dy in (.06, -.06):
                g3.merge(sweep(np.array([c + [0, dy, -.035], c + [s * .002, dy * 1.25, 0], c + [0, dy, .035]]), (s, 0, 0), np.array([(-.008, -.012), (.008, -.012), (.007, .006), (-.007, .006)]), 'rune'))
    gl = lambda p, _: {'shield': 1.0} if p[2] > .80 and p[1] < 1.10 else {'head': 1.0} if p[2] > .55 and p[1] > 1.12 else {'rump': 1.0} if p[2] < -.3 else {'root': 1.0} if p[2] < .03 else {'waist': 1.0}
    g2 = g2.map(fr)
    g2.merge(g3)
    # tail: carved flames
    tl = horn([(0, .92, -.72), (0, 1.02, -.86), (0, 1.16, -.93), (0, 1.32, -.90)], .085, 'stone', 0, 10, 14, .35)
    for i, (x, L, a) in enumerate(((0, .30, .0), (.085, .22, .55), (-.085, .22, -.55), (.05, .24, .2), (-.05, .24, -.2))):
        p0 = np.array([x * .55, 1.05 + .02 * i, -.90 - .01 * (i % 2)])
        tl.merge(horn([p0, p0 + [math.sin(a) * L * .5, L * .5, -.05], p0 + [math.sin(a) * L * .8, L, .03]], .046, 'stone_dk' if i % 2 else 'stone', 0, 8, 9, .10))
    o.put('tail', tl, lambda p, _: {'tail2': 1.0} if p[1] > 1.14 else {'tail': 1.0}, 1.0)
    # the slab it holds before it
    c, up = np.array([0, .70, .93]), norm(np.array([0, 1, -.10]))
    n_ = norm(np.array([0, .10, 1]))
    f = Frame(c - n_ * .05, n_, up)
    ol = [(-.27, -.38), (.0, -.42), (.27, -.38), (.31, .05), (.305, .26), (.20, .385), (.0, .43), (-.12, .41), (-.18, .345), (-.30, .28), (-.31, .05)]
    sh = pad(ol, .105, .022, 'stone', f, True, 2)
    rim = [(x * .84, y * .84) for x, y in ol]
    sh.merge(sweep(f.map(np.array([(x, y, .112) for x, y in rim + rim[:1]])), n_, np.array([(-.016, -.012), (.016, -.012), (.010, .012), (-.010, .012)]), 'stone_lt', cap=False))
    sh.merge(sweep(f.map(np.array([(.185 * math.cos(t), .02 + .185 * math.sin(t), .108) for t in np.linspace(0, TAU, 31)])), n_, np.array([(-.020, -.008), (.020, -.008), (.012, .016), (-.012, .016)]), 'stone_dk', cap=False))
    for i in range(8):                                                                         # petals round the ring
        t = i * TAU / 8 + .39
        sh.merge(curl(f.map(np.array([(.245 * math.cos(t), .02 + .245 * math.sin(t), .106)]))[0], n_, .030, 'stone_lt', turns=1.1, h=.6))
    for pts in (((.31, .16), (.19, .11), (.14, .20), (.06, .155)), ((-.10, -.42), (-.075, -.30), (-.145, -.22), (-.11, -.14))):
        sh.merge(sweep(f.map(np.array([(x, y, .106) for x, y in pts])), n_, np.array([(-.007, -.004), (.007, -.004), (.004, .003), (-.004, .003)]), 'crack', scale=lambda t: (1 - .7 * t, 1)))
    for s in (1, -1):                                                                          # two stone hooks that hold it to the chest
        sh.merge(sweep(catmull([(s * .17, .92, .50), (s * .20, .93, .72), (s * .17, .86, .91)], 8), Y, np.array(rounded_rect(.075, .055, .014, 2)), 'stone_dk'))
    ring = sweep(f.map(np.array([(.112 * math.cos(t), .02 + .112 * math.sin(t), .112) for t in np.linspace(0, TAU, 31)])), n_, np.array([(-.012, -.010), (.012, -.010), (.010, .008), (-.010, .008)]), 'rune', cap=False)
    ring.merge(pad(oval(.030, .030, 12), .012, .004, 'rune', Frame(f.map(np.array([(0, .02, .104)]))[0], n_, up), False, 1))
    for i in range(4):
        t = i * TAU / 4
        ring.merge(sweep(f.map(np.array([((.05 + .045 * k) * math.cos(t), .02 + (.05 + .045 * k) * math.sin(t), .112) for k in (0, .5, 1)])), n_, np.array([(-.008, -.010), (.008, -.010), (.007, .008), (-.007, .008)]), 'rune'))
    o.skins['shield'] = dict(geo=sh, rule=RIGID('shield'))
    g2.merge(ring)
    o.glow = dict(geo=g2, rule=gl)
    # cracks, moss, ferns
    rnd = np.random.default_rng(8)
    cr = {k: Geo() for k in ('rump', 'root', 'waist', 'chest')}

    def on(z, a):
        y, w, u, d = prof(z)
        s, c = math.sin(a), math.cos(a)
        sq = .66
        return np.array([w * np.sign(s) * abs(s) ** sq, y + (u if c > 0 else d) * np.sign(c) * abs(c) ** sq, z]), norm(np.array([s, c, 0]))
    which = lambda z: 'rump' if z < -.3 else 'root' if z < .03 else 'waist' if z < .28 else 'chest'
    for z, a, L in ((-.55, .9, .20), (-.45, -1.0, .24), (-.12, -.95, .20), (.12, 1.0, .18), (.45, -1.15, .22), (.40, 1.2, .22), (-.62, -1.5, .16)):
        q = [on(z + k * L * .5, a + (.22 if i % 2 else -.10) + k * .3) for i, k in enumerate((-1, -.4, .1, .6, 1))]
        z_ok = [(p + n * .010) for p, n in q if which(p[2]) == which(z)]
        if len(z_ok) > 2:
            cr[which(z)].merge(sweep(np.array(z_ok), q[2][1], np.array([(-.006, -.010), (.006, -.010), (.003, .004), (-.003, .004)]), 'crack', scale=lambda t: (max(.2, math.sin(math.pi * (.1 + .8 * t))), 1)))
    if moss:
        for i in range(46 if not old else 34):
            z = rnd.uniform(-.72, .22)
            a = rnd.normal(0, .55)
            q, n = on(z, a)
            r = rnd.uniform(.045, .095)
            k = np.linspace(0, TAU, 9, endpoint=False)
            cr[which(z)].merge(pad([(r * math.cos(t) * rnd.uniform(.75, 1.2), r * math.sin(t) * rnd.uniform(.75, 1.2)) for t in k], .030, .014, 'moss', Frame(q - n * .006, n, (0, .1, 1)), False, 1))
        for i in range(9 if not old else 7):
            z, a = (-.60, -.38, -.16, .06, .16, -.50, -.05, .20, -.28)[i], (.3, -.4, .2, -.35, .45, -.6, .55, -.1, .05)[i]
            q, n = on(z, a)
            for j in range(5):
                t = j * TAU / 5 + i
                d = norm(n * 1.1 + [math.cos(t) * .9, 0, math.sin(t) * .9])
                L = rnd.uniform(.12, .20)
                cr[which(z)].merge(sweep(catmull([q, q + d * L * .6 + [0, .02, 0], q + d * L + [0, -.03, 0]], 6), n, np.array([(-1, 0), (0, .25), (1, 0), (0, -.12)]) * .022, 'fern', scale=lambda t: (max(.08, math.sin(math.pi * (.12 + .85 * t))), 1)))
    for k, g in cr.items():
        if g.n:
            o.put('m_' + k, g, RIGID(k), .8)
    if old:                                                                                    # a broken pillar grown into its back, its band still lit
        st = cut_loft([(0, 0, .02, .02, .02), (0, 0, .125, .095, .095), (.03, 0, .13, .10, .10), (.10, 0, .11, .082, .082), (.40, 0, .105, .078, .078), (.52, .0, .108, .080, .080), (.58, -.01, .085, .060, .062), (.60, -.015, .02, .02, .02)], 'stone_lt', 18, .55, 31, .010)
        fs = Frame((0, 1.04, -.22), norm(np.array([.10, 1, -.30])), Z)
        o.put('stele', st.map(fs.map), RIGID('root'), 1.0)
        for y in (.24, .33):
            o.glow['geo'].merge(sweep(fs.map(np.array([(.114 * np.sign(math.cos(t)) * abs(math.cos(t)) ** .55, .087 * np.sign(math.sin(t)) * abs(math.sin(t)) ** .55, y) for t in np.linspace(0, TAU, 29)])), norm(np.array([.10, 1, -.30])),
                                            np.array([(-.012, -.012), (.012, -.012), (.012, .010), (-.012, .010)]), 'rune', cap=False))
    o.creature = J, par
    o.height = None
    return o


PEOPLE.update(bigHorn=big_horn, roadWarden=guardian, mossStone=lambda: guardian('mossStone'), oldGuardian=lambda: guardian('oldGuardian'))
