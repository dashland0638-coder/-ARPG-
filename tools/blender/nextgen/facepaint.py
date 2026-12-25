"""CHARACTER-REBUILD-010: the swordsman's face as a texture (eyes, brows, mouth, lashes, blush), 9 expressions.

Each texel of the face square knows its place on the head (x from the centre line and row, in sheet 4's wire px), so
the features are drawn in the front view's own coordinates and land undistorted on the curved face. Shapes are soft-edged
areas (about a quarter px), not bitmaps. Tiles: 3 x 3, row by row, in EXPRESSIONS order.
"""
import numpy as np

EXPRESSIONS = ('neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'damage', 'pain')
SKIN = np.array([0xe6, 0xae, 0x8a]) / 255.0

# up / lo: lid opening; iris: scale; gaze; brow: (inner lift, outer lift, bow); slant: the upper lid's inner end pressed
# down; mouth: w half width, curve (+ corners up), open height, kind
EXP = {
    'neutral': dict(up=.88, lo=.84, brow=(0, 0, 0), mouth=dict(w=12.4, curve=-.5, open=0)),
    'joy': dict(up=.86, lo=.55, brow=(5.2, .8, 3.0), mouth=dict(w=13.5, curve=3.4, open=5.4, teeth=1), blush=2.4),
    'surprise': dict(up=1.22, lo=1.16, iris=.86, brow=(8.6, 4.4, 3.2), mouth=dict(w=6.0, curve=0, open=8.0)),
    'anger': dict(up=.80, lo=.80, slant=2.6, brow=(-3.4, 2.6, -1.0), mouth=dict(w=11.5, curve=-3.4, open=3.4, teeth=2)),
    'sadness': dict(up=.78, lo=.92, slant=-1.6, gaze=(0, -1.2), brow=(9.0, -4.2, -.4), mouth=dict(w=9.0, curve=-2.6, open=0)),
    'determination': dict(up=.80, lo=.76, slant=1.8, brow=(-2.2, 1.6, -.4), mouth=dict(w=12.5, curve=.9, open=0, tilt=.35)),
    'closed': dict(shut=1, brow=(0, 0, 0), mouth=dict(w=12.4, curve=-.3, open=0)),
    'damage': dict(shut=2, brow=(-3.6, .8, -1.2), mouth=dict(w=10.5, curve=-2.0, open=5.4, teeth=1)),
    'pain': dict(up=.55, lo=.62, shut_side=-1, slant=2.0, brow=(-2.4, -.6, -.6), mouth=dict(w=11.0, curve=-1.4, open=3.6, teeth=2)),
}
# iris: base, light below, amber pool, spokes, rim; and the brows (each character may set its own)
IRIS = (0x6d4327, 0xb8753f, 0xd99a58, 0x3b2014, 0x24120c)
BROW = 0x38231b
BROW_TH = 1.0                                 # thickness of the brows
MOUTH = 1.0                                  # width of the mouth
LIP = 1.0                                    # strength of the lips' colour
BLUSH = 1.7                                  # the resting cheeks
WHITE = 0xe6dad2                             # the white of the eye: never brighter than the skin's light, or the eyes stare
IRIS_R = 1.12                                # size of the iris, in every expression
IRIS_H = 1.12                                # its height to its width
IRIS_UP = .7                                # the iris sits this far above the middle: the upper lid covers its top
IRIS_TOP = .90                               # the lashes' shade over the upper half of the iris
LASH = 1.0                                   # weight of the upper lash line
NOSE = .8                                    # strength of the painted nose: the design art has a small shade under the tip, no bridge
SHADE = .28                                   # the fringe's warm shade over the brows and lids
EYE = dict(x=27.2, row=212.6, w=28.2, h=14.4, tilt=5.5)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def style(skin=None, **k):
    """a character's own values; skin: also the colour of the baked skin (neck, hands), so that no seam shows"""
    for n, v in k.items():
        if n not in globals():
            raise KeyError(n)
        globals()[n] = v
    if skin is not None:
        import mats
        globals()['SKIN'] = rgb(skin)
        mats.TABLE['skin'] = (skin, skin, skin, None, .58, 0, .0, 'skin')


def rgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0


class Canvas:
    def __init__(self, x, row, base):
        self.x, self.r = x, row
        self.c = np.array(base, float)

    def over(self, col, a):
        a = np.clip(a, 0, 1)[..., None]
        self.c = self.c * (1 - a) + np.asarray(col) * a

    def mul(self, col, a):
        a = np.clip(a, 0, 1)[..., None]
        self.c = self.c * (1 - a + np.asarray(col) * a)


def inside(d, soft=.28):
    """coverage of an area from a signed distance (px, negative inside)"""
    return sstep(soft, -soft, d)


def lids(u, up, lo, slant):
    h = EYE['h']
    s = np.sin(np.pi * np.clip(u, 0, 1) ** .84)
    top = h * .60 * up * np.maximum(s, 0) ** .62 - slant * np.maximum(0, 1 - u * 1.5) * s ** .5
    b = np.sin(np.pi * np.clip(u, 0, 1) ** 1.16)
    return top, -h * .40 * lo * np.maximum(b, 0) ** .80


def eye(cv, side, e):
    t = np.radians(EYE['tilt'])
    dx = cv.x * side - (EYE['x'] - EYE['w'] / 2)
    dy = EYE['row'] - cv.r + 1.0
    a = dx * np.cos(t) + dy * np.sin(t)
    b = dy * np.cos(t) - dx * np.sin(t)
    w = EYE['w']
    u = a / w
    near = (a > -9) & (a < w + 12) & (np.abs(b) < 24)
    shut = e.get('shut', 0) or (3 if e.get('shut_side') == side else 0)
    dark = rgb(0x2a1814)
    # the socket: warm shade over the lid and by the nose
    cv.mul(rgb(0xd9a594), .26 * np.exp(-((a - w * .45) / 17) ** 2 - ((b - 12.0) / 4.4) ** 2) * near)
    cv.mul(rgb(0xdbab9a), .24 * np.exp(-((a + 1.5) / 4.5) ** 2 - ((b - 3) / 7) ** 2) * near)
    cv.mul(rgb(0xe3a792), .28 * np.exp(-((a - w * .5) / 13) ** 2 - ((b + 9.5) / 3.2) ** 2) * near)
    uc = np.clip(u, 0, 1)
    if shut:
        arc = -EYE['h'] * .22 * np.sin(np.pi * uc) - .5 if shut != 2 else -.8 + 2.4 * np.abs(uc - .5) * 2 - 2.2
        th = (.9 + 1.0 * np.sin(np.pi * uc ** 1.2)) * (1.0 if shut == 1 else 1.15)
        d = np.maximum(np.abs(b - arc) - th * .5, np.maximum(-a - .3, a - w - .3))
        cv.over(dark, inside(d, .32) * near)
        for k in (.70, .84, .97):                                          # lashes
            q = a - (w * k + (arc - b) * .55)
            cv.over(dark, .9 * inside(np.abs(q) - .55 * np.clip(1 - (arc - b) / 3.4, 0, 1), .25) * (b < arc) * (b > arc - 3.4) * near)
        cv.mul(rgb(0xc98a74), .5 * inside(np.abs(b - (EYE['h'] * .22 * np.sin(np.pi * uc) + 2.6)) - .35, .5) * (u > .1) * (u < .95) * near)
        if shut >= 2:                                                      # pressed: creases at the outer corner
            for s in (-1, 1):
                cv.mul(rgb(0xb87864), .55 * inside(np.abs(b - arc - s * (a - w) * .5) - .3, .4) * (a > w + .8) * (a < w + 5) * near)
        return
    top, bot = lids(uc, e.get('up', 1), e.get('lo', 1), e.get('slant', 0))
    d = np.maximum.reduce([b - top, bot - b, -a, a - w])
    op = inside(d, .3) * near
    # white of the eye, shaded under the upper lid and into the corners
    wh = np.ones(a.shape + (3,)) * rgb(WHITE)
    sh = 1 - .56 * sstep(8.0, .8, top - b) - .20 * sstep(5.0, 0, a) - .24 * sstep(7.0, 0, w - a)
    wh = wh * (sh[..., None] ** np.array([1.0, 1.10, 1.12]))
    k = op[..., None]
    cv.c = cv.c * (1 - k) + wh * k
    # iris: brown, dark rim and top, amber light pooled below
    g = e.get('gaze', (0, 0))
    ia, ib = a - w * .485 - g[0], b - IRIS_UP - g[1]
    R = 7.15 * IRIS_R * e.get('iris', 1.0)
    q = np.hypot(ia, ib / IRIS_H) / R
    th = np.arctan2(ib, ia)
    ir = rgb(IRIS[0]) * np.ones(a.shape + (3,))
    mixk = lambda c, m: ir * (1 - np.clip(m, 0, 1)[..., None]) + c * np.clip(m, 0, 1)[..., None]
    ir = mixk(rgb(IRIS[1]), .95 * sstep(.25, -.60, ib / R) * sstep(1.0, .55, q))
    ir = mixk(rgb(IRIS[2]), .55 * np.exp(-((ib / R + .62) / .20) ** 2 - (ia / R / .50) ** 2))
    ir = mixk(rgb(IRIS[3]), .30 * (.5 + .5 * np.sin(th * 21)) * sstep(.35, .6, q) * sstep(1, .8, q))
    ir = mixk(rgb(IRIS[4]), .92 * sstep(.76, .98, q))
    ir = mixk(rgb(IRIS[4]), IRIS_TOP * sstep(-.38, .42, ib / R))        # the upper half lies in the lashes' shade
    ir = mixk(rgb(0x120806), .96 * sstep(.44, .30, np.hypot(ia, ib / 1.32) / R))       # a soft upright pupil: a hard round one stares
    k = (op * inside((q - 1) * R, .32))[..., None]
    cv.c = cv.c * (1 - k) + ir * k
    for ha, hb, hr, al in ((-2.4, 2.4, 1.25, .88), (2.6, -3.0, .8, .45), (-.8, -4.4, .6, .35)):
        cv.over([1, 1, .98], al * op * inside(np.hypot(ia - ha * R / 8, (ib - hb * R / 8) * .85) - hr, .35))
    # upper lash line: thin at the nose, heavy outside, running into a short wing
    ue = np.clip(a / w, 0, 1.03)
    line = np.where(a <= w, top, (a - w) * .75)
    thick = np.interp(ue, [0, .12, .45, .85, .97, 1.03], [.6, 1.6, 2.5, 3.1, 2.2, .3]) * LASH
    d = np.maximum(np.abs(b - line - thick * .36) - thick * .5, np.maximum(-a - .2, a - w * 1.03))
    cv.over(dark, inside(d, .3) * near)
    # lid crease, lower lash line
    cv.mul(rgb(0xb88474), .40 * inside(np.abs(b - top - 4.4 - .5 * uc) - .24, .45) * sstep(.10, .35, u) * sstep(1.02, .8, u) * near)
    cv.over(rgb(0x6e4234), .55 * inside(np.abs(b - bot + .25) - np.interp(uc, [0, .3, .8, 1], [.12, .26, .52, .3]), .32) * (u > .04) * (u < 1.0) * near)
    cv.over(rgb(0xe9a08c), .55 * np.exp(-((a - .4) / 1.3) ** 2 - (b / 1.2) ** 2) * near)   # the tear duct


def brow(cv, side, e):
    i, o, bow = e['brow']
    x = cv.x * side
    u = (x - 11.0) / (40.5 - 11.0)
    uc = np.clip(u, 0, 1)
    c = (204.6 - i) * (1 - uc) + (197.4 - o) * uc - (2.2 + bow) * np.sin(np.pi * uc ** 1.15) * .85
    th = np.interp(uc, [0, .10, .35, .72, 1], [2.0, 3.2, 3.3, 2.3, .5]) * BROW_TH
    d = np.maximum(np.abs(cv.r - c) - th * .5 * 1.12, np.maximum(-u, u - 1) * 29.5)
    hairs = .5 + .5 * np.sin((x * 1.5 + (cv.r - c) * 1.1) * 2.2)
    a = inside(d, .5) * (.86 + .14 * hairs) * sstep(-.02, .10, u)
    cv.over(rgb(BROW), a * (cv.x * side > 0))


def mouth(cv, m):
    x, r = cv.x, cv.r
    w, op = m['w'] * MOUTH, m['open']
    u = np.clip(x / w, -1.35, 1.35)
    ua = np.minimum(np.abs(u), 1)
    base = 256.0 - m['curve'] * (ua ** 2 - .35) - m.get('tilt', 0) * u * 1.6
    lip = rgb(0xc4685a)
    if op <= 0:
        cup = .55 * np.exp(-(x / 2.6) ** 2)                                 # the centre of the parting dips
        ln = base + cup
        # lips: soft tint above and below, a light on the lower lip, a shade under it
        cv.over(lip, .72 * LIP * sstep(3.6 * (1 - ua ** 2.2) + .05, 0, ln - r) * (r <= ln) * (np.abs(x) < w))
        cv.over(rgb(0xe39584), .62 * LIP * sstep(5.0 * (1 - ua ** 1.8) + .05, 1.2 * (1 - ua ** 1.8), r - ln) * (r > ln) * (np.abs(x) < w))
        cv.over([1, .90, .84], .30 * np.exp(-(x / 4.2) ** 2 - ((r - ln - 2.5) / .9) ** 2))
        cv.mul(rgb(0xcf937e), .42 * np.exp(-(x / 7.5) ** 2 - ((r - ln - 7.4) / 1.5) ** 2))
        th = np.interp(ua, [0, .6, .95, 1], [1.0, .85, .55, .1])
        d = np.maximum(np.abs(r - ln) - th * .5, (np.abs(x) - w))
        cv.over(rgb(0x6e3028), .95 * inside(d, .36))
        cv.mul(rgb(0xc07a66), .5 * np.exp(-((np.abs(x) - w - .4) / 1.1) ** 2 - ((r - (256.0 - m['curve'] * .65)) / 1.1) ** 2))
        return
    top = base - op * .32 * np.maximum(0, 1 - ua ** 2.4)
    bot = base + op * .85 * np.maximum(0, 1 - ua ** 2.0) ** .8
    if m['curve'] > 1:                                                     # smile: flat top, round bottom
        top = base - op * .10 * (1 - ua ** 2)
    ins = np.maximum.reduce([top - r, r - bot, np.abs(x) - w])
    cv.over(lip, .55 * inside(np.maximum(ins - 1.6 * (1 - ua ** 3), np.abs(x) - w), .6))
    cv.mul(rgb(0xcf937e), .40 * np.exp(-(x / 7.5) ** 2 - ((r - bot - 4.0) / 1.5) ** 2))
    cv.over(rgb(0x561f1d), inside(ins, .3))
    cv.over(rgb(0xc76a62), .85 * inside(np.maximum(ins + .5, bot - op * .42 + 1.5 * (x / w) ** 2 - r), .5))   # tongue
    if m.get('teeth'):
        tb = top + op * (.30 if m['teeth'] == 1 else .82)
        cv.over(rgb(0xfaf4ee), inside(np.maximum.reduce([top + .25 - r, r - tb, np.abs(x) - w * .84, ins + .25]), .3))
        if m['teeth'] == 2:
            cv.mul(rgb(0xb79a92), .55 * inside(np.abs(r - (top + tb) / 2 - .1) - .16, .3) * inside(ins + .4, .3))
    d = np.abs(r - top) - .42
    cv.over(rgb(0x5c2a22), .95 * inside(np.maximum(d, np.abs(x) - w - .2), .3))
    cv.over(rgb(0x8a4438), .6 * inside(np.maximum(np.abs(r - bot) - .30, np.abs(x) - w), .35))


def paint(x, row, base, name):
    """x, row: head coordinates of the texels (wire px); base: (h, w, 3) sRGB skin (already shaded)"""
    e = EXP[name]
    if name == 'closed':                                                      # a blink: only the lids move
        e = dict(e, brow=EXP['neutral']['brow'], mouth=EXP['neutral']['mouth'])
    cv = Canvas(x, row, base)
    ax = np.abs(x)
    b = e.get('blush', BLUSH)
    cv.mul(rgb(0xf0a08c), .17 * b * np.exp(-((ax - 29) / 11.5) ** 2 - ((row - 233) / 7.5) ** 2))
    cv.mul(rgb(0xf2a48c), .28 * NOSE * np.exp(-(ax / 5) ** 2 - ((row - 235) / 4.5) ** 2))                      # nose tip
    cv.over([1, .93, .86], .26 * np.exp(-((x + .6) / 1.8) ** 2 - ((row - 233.0) / 2.6) ** 2))
    cv.over([1, .92, .85], .13 * NOSE ** 3 * np.exp(-((x + .4) / 1.5) ** 2 - ((row - 220) / 9.0) ** 2))              # bridge light
    cv.mul(rgb(0xc98b74), .55 * NOSE * np.exp(-(ax / (7.0 * NOSE)) ** 2 - ((row - 243.6) / 1.5) ** 2))                    # under the nose
    cv.mul(rgb(0x9a5a48), .62 * NOSE ** 2 * np.exp(-((ax - 4.0) / 1.7) ** 2 - ((row - 242.2) / .75) ** 2))            # nostrils
    cv.mul(rgb(0xd0937c), .35 * NOSE ** 3 * np.exp(-((ax - 9.8) / 1.0) ** 2 - ((row - 239.5) / 2.6) ** 2))            # wing crease
    cv.mul(rgb(0xd29a86), SHADE * sstep(214, 202, row) * sstep(180, 197, row) * sstep(52, 36, ax))                             # under the fringe
    for s in (-1, 1):
        eye(cv, s, e)
        brow(cv, s, e)
    mouth(cv, e['mouth'])
    return np.clip(cv.c, 0, 1)


def rasterize(uv, tris, attrs, size):
    """interpolate vertex attributes over UV triangles -> (size, size, k) image (row 0 = v 1) and a mask"""
    k = attrs.shape[1]
    out = np.zeros((size, size, k))
    mask = np.zeros((size, size), bool)
    p = np.stack([uv[:, 0] * size - .5, (1 - uv[:, 1]) * size - .5], 1)
    for t in tris:
        a, b, c = p[t]
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(size - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(size - 1, np.ceil(max(a[1], b[1], c[1]))))
        if x1 < x0 or y1 < y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12:
            continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        l2 = 1 - l0 - l1
        m = (l0 >= -.02) & (l1 >= -.02) & (l2 >= -.02)
        q = l0[..., None] * attrs[t[0]] + l1[..., None] * attrs[t[1]] + l2[..., None] * attrs[t[2]]
        out[y0:y1 + 1, x0:x1 + 1][m] = q[m]
        mask[y0:y1 + 1, x0:x1 + 1] |= m
    # grow into the margin so mip levels never pick up the background
    for _ in range(24):
        if mask.all():
            break
        n = np.zeros_like(out)
        w = np.zeros((size, size))
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            mm = np.roll(mask, (dy, dx), (0, 1))
            n += np.roll(out, (dy, dx), (0, 1)) * mm[..., None]
            w += mm
        g = (~mask) & (w > 0)
        out[g] = n[g] / w[g][:, None]
        mask = mask | g
    return out, mask


if __name__ == '__main__':
    import sys
    from PIL import Image
    n = 560
    # flat front view for tuning
    X, Y = np.meshgrid(np.linspace(-56, 56, n), np.linspace(178, 282, int(n * 104 / 112)))
    ims = [paint(X, Y, np.ones(X.shape + (3,)) * SKIN, k) for k in EXPRESSIONS]
    o = np.vstack([np.hstack(ims[i:i + 3]) for i in (0, 3, 6)])
    Image.fromarray((o * 255).astype('uint8')).save(sys.argv[1])
