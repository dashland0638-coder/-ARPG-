"""Side / back proposals: one rough solid per class, read off the front art, drawn from front, 45, side and back.

python blockout.py OUT [class ...]      (bpy venv; only for the design sheets, never shipped)
Unit = one head. Front is -y, the character's left is +x (screen right in the front view). What the art does not show
(sides, back) is filled in from the garment's own construction; docs/CHARACTER_DESIGN_SHEETS.md lists what was filled in."""
import math, os, sys
import bpy
from mathutils import Euler, Vector

LEATHER, DARK, BLACK, BRASS, SKIN, STEEL = '5a4032', '2b2829', '1d1c20', 'b08a4a', 'dcae90', 'aab0b8'
MATS = {}


def mat(c):
    if c not in MATS:
        m = bpy.data.materials.new(c)
        m.use_nodes = True
        rgb = [(int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*rgb, 1)
        b.inputs['Roughness'].default_value = .85
        MATS[c] = m
    return MATS[c]


def mesh(vs, fs, c, smooth=True):
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(v) for v in vs], [], fs)
    me.materials.append(mat(c))
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new('m', me)
    bpy.context.collection.objects.link(o)
    return o


def loft(rings, c, a=(0, 360), lining=None, hem=None, n=48):
    """rings (z, cx, cy, rx, ry) from top to bottom; a = arc in degrees (0 front, 90 the character's left, 180 back);
    hem(angle) -> how much lower the last ring hangs there"""
    full = a[1] - a[0] >= 360
    k = n if full else n + 1

    def sheet(s, c):
        vs, fs = [], []
        for j, (z, cx, cy, rx, ry) in enumerate(rings):
            for i in range(k):
                d = a[0] + (a[1] - a[0]) * i / n
                t = math.radians(d)
                f = hem(d % 360) * (j / (len(rings) - 1)) ** 2 if hem else 0
                w = 1 + .06 * math.sin(math.radians(d) * 9) * (j / (len(rings) - 1)) ** 2 if hem else 1
                vs.append((cx + math.sin(t) * rx * s * w, cy - math.cos(t) * ry * s * w, z - f))
        for j in range(len(rings) - 1):
            for i in range(n):
                p, q = j * k + i, j * k + (i + 1) % k
                fs.append((p, q, q + k, p + k))
        mesh(vs, fs, c)
    sheet(1, c)
    if lining:
        sheet(.965, lining)


def tube(pts, r, c, n=12):
    pts = [Vector(p) for p in pts]
    r = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    vs, fs = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = d.cross(Vector((0, 1, 0) if abs(d.y) < .9 else (1, 0, 0))).normalized()
        v = d.cross(u)
        for k in range(n):
            t = 2 * math.pi * k / n
            vs.append(p + (u * math.cos(t) + v * math.sin(t)) * max(r[i], .002))
    for i in range(len(pts) - 1):
        for k in range(n):
            q = (k + 1) % n
            fs.append((i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k))
    fs += [tuple(range(n))[::-1], tuple(range((len(pts) - 1) * n, len(pts) * n))]
    mesh(vs, fs, c)


def ball(p, r, c):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=p)
    o = bpy.context.object
    o.scale = r if isinstance(r, (list, tuple)) else (r, r, r)
    o.data.materials.append(mat(c))
    bpy.ops.object.shade_smooth()


def box(p, s, c, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=[math.radians(x) for x in rot])
    o = bpy.context.object
    o.scale = s
    o.data.materials.append(mat(c))


def plate(poly, at, c, rot=(0, 0, 0), th=.06):
    """flat outline (x, z) with a thickness, turned and put at `at`"""
    e, n = Euler([math.radians(x) for x in rot]).to_matrix(), len(poly)
    vs = [e @ Vector((x, y, z)) + Vector(at) for y in (-th / 2, th / 2) for x, z in poly]
    mesh(vs, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], c, False)


def belt(z, rx, ry, c=LEATHER, tilt=0, cx=0, w=.13):
    vs, fs, n = [], [], 48
    for i in range(n):
        t = 2 * math.pi * i / n
        for s, h in ((1, w / 2), (1, -w / 2)):
            vs.append((cx + math.sin(t) * rx, -math.cos(t) * ry, z + h + tilt * math.sin(t)))
    for i in range(n):
        q = (i + 1) % n
        fs.append((2 * i, 2 * q, 2 * q + 1, 2 * i + 1))
    mesh(vs, fs, c)
    box((cx, -ry - .02, z), (.18, .05, .17), BRASS)


def strap(sx, c=LEATHER, z0=3.65, z1=2.75, r=(.52, .36)):
    """shoulder belt from the shoulder on side sx over the chest to the other hip, and the same line on the back"""
    for s in (-1, 1):
        pts = [(sx * .36, 0, z0 + .1)]
        for i in range(1, 9):
            t = i / 9
            x = sx * (.36 - .86 * t)
            pts.append((x, s * (r[1] + .03) * math.sqrt(max(.04, 1 - (x / (r[0] + .08)) ** 2)), z0 + (z1 - z0) * t))
        tube(pts, .055, c, 6)


def boots(x=.36, c=DARK, sock=None):
    for s in (-1, 1):
        ball((s * x, -.16, .2), (.27, .44, .22), c)
        box((s * x, -.14, .05), (.46, .8, .12), LEATHER)
        tube([(s * x, .03, .15), (s * x, .04, .5), (s * x, .04, .85)], [.25, .23, .29], c)
        for z in (.45, .7):
            tube([(s * x, .04, z - .045), (s * x, .04, z + .045)], .29, LEATHER)
            box((s * x, -.26, z), (.13, .05, .12), BRASS)
        tube([(s * x, .03, .8), (s * x, .03, 1.5)], .15, SKIN)
        if sock:
            tube([(s * x, .03, .8), (s * x, .03, 1.0)], [.23, .2], sock)


def trousers(x=.36, r=.36, low=1.25, c=BLACK):
    for s in (-1, 1):
        tube([(s * .24, 0, 2.6), (s * x * .85, 0, 2.2), (s * x, 0, 1.8), (s * x, 0, low + .15), (s * x, 0, low), (s * x, 0, low - .08)],
             [.33, r, r * 1.05, r, r * .62, r * .58], c)
    ball((0, 0, 2.5), (.5, .34, .35), c)


def torso(c, w=.5, chest=.34, waist=.4, top=3.72):
    loft([(top + .12, 0, 0, .14, .13), (top, 0, 0, w * .72, chest * .7), (top - .25, 0, 0, w, chest), (3.05, 0, 0, waist, chest * .85),
          (2.6, 0, 0, waist * 1.12, chest * .95)], c)
    ball((0, 0, top - .02), (w * .95, .22, .14), c)


def head(z=4.5, skin=SKIN, eyes='2a2020'):
    tube([(0, 0, 3.7), (0, 0, 4.15)], .13, skin)
    ball((0, -.02, z), (.34, .37, .44), skin)
    ball((0, -.1, z - .25), (.23, .26, .2), skin)
    for s in (-1, 1):
        ball((s * .13, -.37, z - .04), (.055, .02, .07), eyes)
        ball((s * .35, .02, z - .06), (.05, .08, .1), skin)
    ball((0, -.39, z - .14), (.03, .04, .04), skin)


def hair(c, z=4.62, spikes=(), r=(.42, .44, .42), fringe=6, back=.0):
    ball((0, .05, z), r, c)
    ball((0, .14, z - .22), (r[0] * .9, r[1] * .78, .34), c)
    for i in range(fringe):
        x = -.3 + .6 * i / (fringe - 1)
        tube([(x * .7, -.3, z + .25), (x * 1.05, -.4, z + .08), (x * 1.15, -.4, z - .1 - .06 * (i % 2))], [.09, .08, 0], c, 8)
    for p, q, w in spikes:
        m = (Vector(p) + Vector(q)) / 2 + Vector((0, 0, .05))
        tube([p, m, q], [w, w * .7, 0], c, 8)
    if back:
        loft([(z, 0, .08, r[0], r[1]), (z - .4, 0, .1, r[0] * 1.02, r[1] * .95), (z - back, 0, .12, r[0] * .8, r[1] * .7)], c, (65, 295))


def messy(n=13, z=4.62, long=.24, seed=0):
    out = []
    for i in range(n):
        a = math.radians(50 + 260 * i / (n - 1))
        h = .16 * math.sin(i * 2.4 + seed)
        p = (math.sin(a) * .34, .05 - math.cos(a) * .34, z + h)
        out.append((p, (p[0] + math.sin(a) * long, p[1] - math.cos(a) * long, z + h * 1.5 - .1), .13))
    return out + [((0, .1, z + .3), (.2, .3, z + .52), .13), ((-.1, 0, z + .3), (-.3, .05, z + .5), .12)]


def arm(s, elbow, hand, c, sleeve=(.2, .24, .3), cuff=None, glove=DARK, fore=None, bare=False):
    """s = side; sleeve radii shoulder / elbow / cuff; cuff = where the sleeve ends along the forearm (0..1)"""
    a, e, h = Vector((s * .46, 0, 3.52)), Vector(elbow), Vector(hand)
    k = .7 if cuff is None else cuff
    m = e.lerp(h, k)
    if not bare:
        ball(a, sleeve[0], c)
        tube([a, a.lerp(e, .5), e, m], [sleeve[0], (sleeve[0] + sleeve[1]) / 2, sleeve[1], sleeve[2]], c)
    tube([a, e, h], [.14, .12, .1], fore or SKIN)
    tube([e.lerp(h, .55), h], [.13, .115], glove)
    ball(h, (.13, .12, .15), glove)


def pouch(p, s=(.34, .2, .36), rot=0, c=LEATHER):
    box(p, s, c, (0, 0, rot))
    f = Euler((0, 0, math.radians(rot))).to_matrix() @ Vector((0, -s[1] / 2 - .02, .08))
    box(Vector(p) + f, (s[0] * 1.04, .04, s[2] * .5), DARK, (0, 0, rot))


def warknight():
    """main-pattern-sheet-v4: a man with short tousled fair hair; grey plated collar, navy tunic, white hooded coat, large navy shield"""
    W, G, B = 'bdb8ae', '45464e', '33457a'
    boots(sock='d8d4cc'); trousers(r=.33); torso(G, .5, .34, .37)
    loft([(3.72, 0, 0, .5, .36), (2.8, 0, 0, .45, .35), (2.3, 0, -.02, .5, .42), (1.75, 0, -.04, .54, .46)], B)
    loft([(4.12, 0, .02, .24, .25), (3.9, 0, .02, .26, .27), (3.72, 0, .01, .42, .36), (3.45, 0, 0, .47, .37)], G)                       # the plated collar and gorget
    loft([(3.55, 0, .02, .52, .38), (2.75, 0, .02, .5, .4), (2.2, 0, .05, .76, .6), (1.3, 0, .1, 1.02, .86)], W, (38, 322), B, lambda d: .12 + .12 * math.cos(math.radians(d * 4)))
    loft([(3.85, 0, .02, .22, .2), (3.7, 0, .02, .62, .42), (3.3, 0, .02, .92, .55)], W, (34, 326), G, lambda d: .06)
    loft([(3.84, 0, .02, .3, .22), (3.72, 0, .02, .68, .44), (3.5, 0, .02, .88, .5)], '8f8b84', (60, 300), G)                            # the shoulder pads over it
    loft([(4.04, 0, .12, .32, .3), (3.94, 0, .2, .48, .42), (3.72, 0, .2, .38, .34)], W, (42, 318), B)
    head(eyes='5a7098'); hair('b79a6c', spikes=messy(15, 4.62, .24, 4))
    for s in (-1, 1):
        arm(s, (s * .86, .02, 2.95), (s * .94, -.12, 2.3), W, (.25, .32, .36), .45)
    belt(2.85, .53, .42); belt(2.68, .58, .47, tilt=-.1)
    pouch((-.6, -.2, 2.4), rot=-55); pouch((.62, -.3, 2.35), rot=50); pouch((.5, .4, 2.45), rot=140)
    # shield: on the outside of the left forearm; the long sword's scabbard at the left hip behind it
    loft_shield((1.24, .06, 2.45))
    tube([(.5, .3, 2.75), (1.0, .78, .95)], [.06, .08], DARK); tube([(.5, .3, 2.75), (.37, .17, 3.2)], .045, LEATHER); box((.5, .3, 2.78), (.34, .1, .08), BRASS, (0, -20, 0))


def loft_shield(p):
    out = [(0, .95), (.3, .9), (.52, .62), (.55, .1), (.42, -.5), (0, -1.15), (-.42, -.5), (-.55, .1), (-.52, .62), (-.3, .9)]
    plate(out, p, BRASS, (4, -6, 72), .09)
    plate([(x * .88, z * .9) for x, z in out], Vector(p) + Vector((.035, -.01, 0)), '5c6170', (4, -6, 72), .09)
    plate([(0, .5), (.16, .1), (.1, -.5), (0, -.7), (-.1, -.5), (-.16, .1)], Vector(p) + Vector((.07, -.02, 0)), 'd8d2c4', (4, -6, 72), .09)


def thief():
    Y = '9a7f2c'
    boots(); trousers(r=.42, low=1.2); torso(SKIN, .42, .29, .33)
    loft([(3.52, 0, 0, .41, .3), (3.1, 0, 0, .38, .28)], BLACK)
    for s in (-1, 1):
        tube([(s * .2, -.26, 3.5), (s * .16, -.05, 3.85), (s * .2, .24, 3.5)], .035, LEATHER, 6)
    loft([(4.08, 0, 0, .17, .16), (3.9, 0, 0, .19, .17)], BLACK)
    # jacket slipped off both shoulders: the collar hangs across the upper back, open front
    loft([(3.42, 0, .06, .72, .46), (3.15, 0, .08, .78, .52), (2.6, 0, .08, .66, .5)], Y, (75, 285), BLACK, lambda d: .08)
    loft([(3.5, 0, .1, .66, .46), (3.36, 0, .1, .8, .56)], BLACK, (70, 290))
    for s in (-1, 1):
        arm(s, (s * .84, .02, 2.9), (s * .86, -.2, 2.15), Y, (.22, .32, .4), .25)
        ball((s * .52, 0, 3.6), (.15, .15, .15), SKIN)
        tube([(s * .86, -.22, 2.15), (s * .98, -.1, 1.85), (s * 1.08, .02, 1.2)], [.05, .075, .0], STEEL, 6)
    head()
    hair('2c282a', r=(.4, .42, .4), back=.75, spikes=[((.34, -.1, 4.45), (.42, -.22, 4.0), .1), ((-.34, -.1, 4.45), (-.42, -.22, 4.02), .1)])
    # black hood worn up (pointed front edge, goggles on top), its skirt spread round the neck
    loft([(5.14, 0, .02, .02, .02), (5.04, 0, .04, .28, .32), (4.78, 0, .06, .47, .5), (4.45, 0, .1, .56, .56), (4.12, 0, .12, .62, .56)], '26242a', (40, 320), '3c3636', lambda d: .12 * max(0, -math.cos(math.radians(d))))
    belt(4.82, .47, .47, w=.1)
    for s in (-1, 1):
        ball((s * .19, -.44, 4.86), (.16, .08, .12), BRASS); ball((s * .19, -.5, 4.86), (.12, .05, .09), '4b5560')
    belt(2.72, .5, .4); belt(2.55, .55, .43, tilt=.08)
    for s in (-1, 1):
        plate([(-.2, 0), (.2, 0), (.22, -1.05), (-.22, -1.05)], (s * .62, -.12, 2.55), DARK, (0, s * -6, s * 62), .1)
        box((s * .72, -.12, 1.85), (.1, .34, .36), LEATHER)
    plate([(-.07, 0), (.07, 0), (.07, -.95), (0, -1.02), (-.07, -.95)], (.1, -.46, 2.6), LEATHER, (0, 0, 0), .04)
    for p, r in (((-.52, -.28, 2.32), -40), ((.55, -.26, 2.3), 40), ((-.62, .15, 1.95), -85), ((.64, .15, 1.95), 85), ((.05, .5, 2.4), 180)):
        pouch(p, rot=r)
    ball((.34, .56, 3.15), (.44, .26, .48), LEATHER); box((.34, .78, 3.3), (.5, .1, .3), DARK); strap(1, z1=2.9, r=(.44, .32))


def berserker():
    R, F = '6e2423', 'd6c9b2'
    boots(.46); trousers(.44, .42, 1.25); torso(SKIN, .62, .4, .44, 3.78)
    loft([(3.7, 0, .03, .6, .42), (3.2, 0, .03, .64, .44), (2.6, 0, .03, .56, .44)], BLACK, (38, 322))
    loft([(3.75, 0, .04, .66, .46), (3.1, 0, .06, .74, .54), (2.4, 0, .1, .8, .66), (1.35, 0, .18, 1.0, .85)], R, (58, 302), 'a03a34', lambda d: .16 * math.cos(math.radians(d * 5)))
    head(4.52); hair('6a2622', z=4.68, spikes=messy(15, 4.68, .3), r=(.43, .44, .42))
    for s in (-1, 1):
        tube([(s * .05, -.4, 4.6), (s * .24, -.38, 4.68)], .025, '4a1c1a', 6)
        arm(s, (s * .98, .02, 2.95), (s * 1.0, -.2, 2.2), R, (.36, .46, .5), .15)
        tube([(s * .98, -.02, 2.86), (s * .99, -.06, 2.68)], [.46, .34], BLACK)
        ball((s * .56, 0, 3.6), (.34, .32, .28), R)
    # fur: thick over the right shoulder, thin round the neck, down the back to the right hip
    import random
    rnd = random.Random(3)
    for i in range(330):
        a, h = rnd.uniform(95, 325), rnd.random()
        w = max(0, math.sin(math.radians(a - 180)))
        rx, z = .4 + .62 * h * (.3 + .7 * w), 4.0 - .85 * h * (.3 + .7 * w)
        t = math.radians(a); p = Vector((math.sin(t) * rx, .05 - math.cos(t) * rx * .75, z))
        tube([p, p + Vector((math.sin(t) * .12, -math.cos(t) * .1, -.26))], [.13, 0], F, 6)
    for i in range(26):
        p = Vector((-.72 - rnd.random() * .12, .3 + rnd.random() * .3, 2.7 - i * .05)); tube([p, p + Vector((-.05, .06, -.25))], [.1, 0], F, 6)
    belt(2.85, .58, .46, w=.2); belt(2.62, .66, .52, tilt=.08); strap(1, r=(.62, .42)); strap(-1, r=(.62, .42))
    pouch((-.66, -.34, 2.3), rot=-45); pouch((.62, -.36, 2.3), rot=45)
    # two-bladed axe across the back, head over the left shoulder; broad jagged blade at the right hip
    a, b = Vector((-.62, .7, 2.1)), Vector((.95, .62, 5.0))
    tube([a, b], .065, DARK); d = 28
    plate([(.06, .2), (.34, .26), (.62, .5), (.8, .12), (.74, -.4), (.5, -.86), (.46, -.42), (.3, -.14), (.06, -.12)], a.lerp(b, .82), STEEL, (0, d, 0), .08)
    plate([(-.06, .12), (-.4, .3), (-.56, .06), (-.4, -.1), (-.06, -.08)], a.lerp(b, .82), STEEL, (0, d, 0), .08)
    tube([b, b + (b - a).normalized() * .36], [.075, 0], STEEL)
    tube([a.lerp(b, .74), a.lerp(b, .9)], .1, LEATHER)
    plate([(-.17, 0), (.15, 0), (.2, -.5), (.12, -.6), (.2, -.95), (.06, -1.2), (0, -1.65), (-.17, -1.1)], (-.8, .15, 2.35), '6b625e', (0, 14, 70), .1)


def mage():
    W, V = 'bcb8b5', '56408a'
    boots(.24)
    for s in (-1, 1):
        tube([(s * .24, .03, .8), (s * .24, .03, 1.5)], .16, '2c2430')
    trousers(.22, .26, 1.3); torso(BLACK, .4, .29, .32)
    loft([(2.8, 0, 0, .36, .3), (2.0, 0, 0, .58, .5), (.98, 0, 0, .76, .68)], BLACK, hem=lambda d: .06 * math.cos(math.radians(d * 12)))
    loft([(3.7, 0, .02, .48, .34), (2.9, 0, .03, .5, .4), (2.1, 0, .08, .86, .74), (1.16, 0, .14, 1.14, 1.02)], W, (28, 332), V, lambda d: .14 + .22 * max(0, math.cos(math.radians(d * 4 + 20))))
    loft([(3.86, 0, .02, .2, .18), (3.7, 0, .02, .54, .38), (3.25, 0, .02, .72, .48)], W, (30, 330), BLACK, lambda d: .08 * math.cos(math.radians(d * 6)))
    loft([(4.0, 0, .12, .28, .26), (3.88, 0, .2, .4, .38), (3.7, 0, .2, .32, .3)], W, (45, 315), BLACK)
    plate([(-.15, 0), (.15, 0), (.17, -1.45), (0, -1.65), (-.17, -1.45)], (0, -.53, 2.85), V, (-6, 0, 0), .03)
    for z in (3.45, 3.15):
        plate([(0, .1), (.07, 0), (0, -.1), (-.07, 0)], (0, -.38, z), '9a6cf0', th=.05)
    head(eyes='6a5a9a'); hair('a99cc0', back=.95, spikes=[((.36, -.08, 4.45), (.46, -.2, 3.8), .12), ((-.36, -.08, 4.45), (-.46, -.2, 3.8), .12)])
    # hat: the tip bends back and to the left; the brim droops on the sides
    loft([(5.0, 0, .04, .38, .4), (4.86, 0, .04, .45, .47)], BLACK)
    vs = [(0, .04, 4.95), (.02, .08, 5.25), (.12, .16, 5.5), (.34, .28, 5.62)]
    tube(vs, [.42, .3, .17, .02], '2a2630', 20)
    loft([(4.9, 0, .04, .42, .44), (4.82, 0, .04, .8, .74), (4.62, 0, .04, 1.12, .98)], '2a2630', (0, 360), V, lambda d: .16 * -math.cos(math.radians(d * 2)))
    belt(5.0, .43, .44, w=.1)
    arm(-1, (-.78, .02, 2.95), (-.84, -.12, 2.3), W, (.22, .3, .36), .35)
    arm(1, (.86, -.1, 3.0), (1.02, -.5, 3.3), W, (.22, .34, .5), .5)
    plate([(-.3, .1), (.34, .3), (.42, -.5), (.2, -1.0), (-.12, -.85), (-.3, -.3)], (.98, -.2, 3.1), W, (0, 0, 78), .2)
    plate([(-.24, .06), (.3, .24), (.37, -.46), (.18, -.93), (-.1, -.8), (-.25, -.28)], (.86, -.2, 3.1), V, (0, 0, 78), .06)
    belt(2.85, .46, .38); belt(2.68, .52, .43, tilt=.09); strap(1, r=(.4, .3)); pouch((-.56, -.2, 2.55), rot=-55)
    tube([(1.0, -.5, .1), (1.06, -.52, 4.2)], .04, LEATHER); ball((1.07, -.52, 4.6), .2, '8a55f0')
    for s in (-1, 1):
        tube([(1.06, -.52, 4.2), (1.06 + s * .3, -.52, 4.4), (1.07 + s * .27, -.52, 4.75), (1.07 + s * .12, -.52, 4.92)], [.07, .06, .05, 0], '8f7a58', 8)


def sorcerer():
    K, V, G, W = '2a272c', '4a3a86', 'a5813f', 'c9c5c0'
    boots(.24); torso(BLACK, .42, .32, .33)
    loft([(2.8, 0, 0, .38, .32), (1.9, 0, 0, .64, .56), (.75, 0, 0, .8, .74)], W)
    for d in (0, 34, -34):
        t = math.radians(d); plate([(-.1, 0), (.1, 0), (.15, -1.95), (-.15, -1.95)], (math.sin(t) * .5, -math.cos(t) * .44, 2.8), K, (-11, 0, d), .04)
    hm = lambda d: .12 + .2 * max(0, math.cos(math.radians(d * 5)))
    loft([(3.72, 0, .02, .5, .36), (2.85, 0, .04, .52, .44), (1.9, 0, .12, .98, .86), (.85, 0, .2, 1.28, 1.15)], K, (40, 320), V, hm)
    loft([(.89, 0, .2, 1.272, 1.142), (.84, 0, .2, 1.295, 1.165)], G, (40, 320), None, hm)
    for q in (52, -52):   # embroidered front corners
        t = math.radians(q); plate([(-.24, 0), (.24, 0), (.2, .3), (-.05, .62), (-.2, .3)], (math.sin(t) * 1.22, .19 - math.cos(t) * 1.1, .86), G, (-14, 0, q), .03)
    loft([(3.86, 0, .02, .2, .18), (3.7, 0, .02, .54, .4), (3.25, 0, .02, .76, .5)], K, (30, 330), V)
    loft([(3.32, 0, .02, .74, .49), (3.24, 0, .02, .775, .515)], G, (30, 330))
    for s in (-1, 1):
        plate([(-.2, .1), (.2, .1), (.12, -.22), (-.12, -.1)], (s * .24, -.37, 3.6), W, (0, 0, s * 20), .03)
    head(eyes='7a6a50'); hair('b9b6bc', z=4.6, r=(.38, .4, .38))
    # deep hood (worn up): peak forward, the rest falls to the shoulder blades
    loft([(5.2, 0, -.06, .02, .02), (5.08, 0, .02, .3, .36), (4.75, 0, .08, .5, .54), (4.3, 0, .16, .58, .6), (3.85, 0, .2, .62, .58)], K, (38, 322), V)
    for s in (-1, 1):
        tube([(0, -.4, 5.14), (s * .3, -.36, 4.85), (s * .36, -.36, 4.4), (s * .42, -.3, 3.92)], .03, G, 6)
    pts = [(-.28, -.36, 4.3), (-.42, -.44, 3.8), (-.55, -.5, 3.2), (-.86, -.46, 2.6), (-1.06, -.36, 1.7)]
    for i in range(18):
        t = i / 17 * 4; j = min(3, int(t)); p = Vector(pts[j]).lerp(Vector(pts[j + 1]), t - j)
        ball(p + Vector((.05 * (-1) ** i, 0, 0)), (.13, .11, .12), 'b9b6bc')
    for s in (-1, 1):
        arm(s, (s * .78, .02, 2.95), ((s * .86, -.14, 2.35) if s > 0 else (-.7, -.5, 2.55)), K, (.22, .32, .42), .4)
    belt(2.85, .46, .39); belt(2.7, .54, .46, tilt=-.07); pouch((.5, -.32, 2.45), rot=40)
    box((-.72, -.6, 2.42), (.62, .2, .74), LEATHER, (0, 8, -20)); box((-.7, -.6, 2.4), (.58, .13, .7), 'c8b894', (0, 8, -20)); box((-.74, -.71, 2.42), (.14, .04, .14), BRASS, (0, 8, -20))


def archer():
    """main-pattern-sheet-v4: a woman with a high pony tail; it falls behind the right shoulder, clear of the quiver"""
    O = '5f6040'
    boots(); trousers(r=.36); torso(DARK, .46, .33, .39)
    loft([(2.75, 0, 0, .43, .35), (2.25, 0, 0, .56, .44)], DARK, hem=lambda d: .08 * math.cos(math.radians(d * 7)))
    loft([(3.6, 0, .03, .5, .36), (2.8, 0, .05, .52, .42), (2.0, .1, .1, .8, .62), (1.25, .22, .18, 1.0, .8)], O, (42, 318), '4a463a', lambda d: .5 * max(0, math.cos(math.radians(d - 120))) + .42 * max(0, math.cos(math.radians((d - 300) * 2.2))) * (d > 255) + .12 * math.cos(math.radians(d * 5)))
    loft([(3.88, 0, .02, .22, .2), (3.7, 0, .02, .58, .42), (3.1, 0, .03, .82, .56)], O, (20, 340), DARK, lambda d: .14 * abs(math.cos(math.radians(d * 1.5))))
    loft([(4.0, 0, .12, .3, .28), (3.9, 0, .2, .42, .4), (3.7, 0, .2, .34, .32)], O, (45, 315), DARK)
    ball((0, -.46, 3.72), (.05, .04, .05), 'e8e0d0')                      # the pearl clasp
    head(eyes='6a7a70'); hair('79543f')
    ball((0, .3, 5.0), (.1, .1, .1), LEATHER)
    tube([(0, .3, 5.0), (-.1, .5, 5.15), (-.3, .62, 4.95), (-.5, .62, 4.4), (-.62, .55, 3.8), (-.66, .5, 3.35)], [.1, .17, .2, .19, .13, .02], '79543f')
    arm(-1, (-.78, .02, 2.95), (-.84, -.14, 2.3), O, (.24, .3, .33), .35)
    arm(1, (.8, -.02, 2.95), (.98, -.4, 2.6), DARK, (.19, .2, .2), .25)
    tube([(.84, -.12, 2.85), (.96, -.36, 2.64)], .16, LEATHER)
    belt(2.8, .5, .41); belt(2.62, .57, .46, tilt=-.09); strap(-1); pouch((-.6, -.15, 2.35), rot=-65); pouch((-.4, .42, 2.35), rot=-150)
    # quiver on the back, arrows above the left shoulder; long recurve bow in the left hand
    a, b = Vector((-.2, .62, 2.55)), Vector((.42, .55, 3.9)); tube([a, b], [.15, .19], LEATHER)
    for i in range(7):
        q = b + Vector((-.12 + .05 * i, .08 * math.sin(i * 2), .1)); tube([q, q + Vector((.24, -.02, .52))], .015, LEATHER, 5); box(q + Vector((.2, -.02, .42)), (.1, .05, .24), 'd9d2c2', (0, 24, 0))
    pts = [(1.5, -.5, 4.75), (1.42, -.5, 4.5), (1.42, -.5, 3.9), (1.18, -.44, 3.1), (.98, -.42, 2.6), (.66, -.42, 2.15), (.05, -.5, 1.8), (-.22, -.5, 1.55), (-.35, -.5, 1.55)]
    tube(pts, [.015, .04, .055, .07, .055, .07, .055, .04, .015], '77634a'); tube([pts[1], pts[7]], .008, 'd8d2c4', 5)


def hawkeye():
    K, OR = '2b2829', 'b8732c'
    boots(.4); trousers(.4, .42, 1.2); torso(BLACK, .43, .32, .36)
    loft([(2.75, 0, 0, .42, .35), (2.15, 0, 0, .62, .48)], K, hem=lambda d: .1 * math.cos(math.radians(d * 5)))
    loft([(3.7, 0, .04, .52, .38), (2.9, -.05, .1, .62, .5), (2.1, -.18, .22, .86, .7), (1.25, -.35, .34, 1.02, .8)], K, (72, 300), OR, lambda d: .4 * max(0, math.cos(math.radians(d - 250))) + .1 * math.cos(math.radians(d * 5)))
    loft([(3.88, 0, .02, .22, .2), (3.7, 0, .02, .56, .4), (3.15, 0, .03, .78, .54)], K, (24, 336), OR, lambda d: .14 * math.cos(math.radians(d * 4)))
    loft([(4.06, 0, .06, .24, .22), (3.9, 0, .12, .4, .34), (3.74, 0, .12, .36, .3)], OR, (30, 330), K)
    head(); hair('5b4a42', spikes=[((-.2, -.34, 4.8), (.38, -.36, 4.3), .1), ((-.36, -.06, 4.5), (-.4, -.16, 4.0), .07)])
    tube([(-.08, .36, 4.86), (-.18, .56, 5.05), (-.34, .74, 4.7), (-.44, .8, 4.0), (-.4, .78, 3.3), (-.5, .82, 2.85)], [.1, .13, .19, .2, .15, 0], '5b4a42')
    tube([(-.09, .4, 4.88), (-.15, .5, 4.98)], .14, OR)
    arm(-1, (-.8, .02, 2.95), (-.86, -.14, 2.3), K, (.22, .28, .33), .4)
    arm(1, (.84, -.12, 3.0), (1.0, -.52, 3.4), K, (.22, .28, .33), .3)
    tube([(.92, -.32, 3.2), (1.0, -.52, 3.4)], .16, LEATHER)
    belt(2.8, .5, .41); belt(2.62, .58, .46, tilt=.08); strap(1)
    pouch((-.34, -.48, 2.4), (.5, .24, .44), -18); pouch((.62, -.24, 2.4), (.44, .24, .44), 60)
    box((-.52, -.36, 1.65), (.38, .1, .5), LEATHER, (0, 0, -25))
    # longbow, slung across the back when not in use (decided 2026-12-22)
    bw = [(-.95, 1.28, 1.0), (-.98, 1.28, 1.7), (-.62, 1.28, 2.7), (.1, 1.28, 3.7), (.7, 1.28, 4.5), (1.18, 1.28, 4.95)]
    tube(bw, [.02, .045, .06, .06, .045, .02], '5a3a26'); tube([bw[0], bw[-1]], .008, 'd8d2c4', 5)
    # the hawk on the left fist
    ball((1.05, -.5, 3.95), (.17, .2, .36), 'a89a88'); ball((1.05, -.42, 3.9), (.19, .2, .38), '5e5148'); ball((1.05, -.56, 4.36), (.13, .15, .13), '6a5c52')
    tube([(1.05, -.68, 4.35), (1.05, -.76, 4.3)], [.045, 0], BRASS, 6); plate([(-.12, 0), (.12, 0), (.09, -.5), (-.09, -.5)], (1.08, -.3, 3.65), '4c423c', (14, 0, 0), .04)


def wanderer():
    K, C, V = '26242a', '3b3440', '5a3a9c'
    boots(); trousers(r=.36); torso(K, .47, .33, .38)
    loft([(2.75, 0, 0, .42, .35), (1.85, 0, 0, .66, .5)], K, (0, 360), V, lambda d: .16 * math.cos(math.radians(d * 7)))
    tear = lambda d: .3 * abs(math.sin(math.radians(d * 4.5))) + .22 * abs(math.sin(math.radians(d * 11)))
    loft([(3.72, 0, .05, .54, .4), (2.9, 0, .14, .78, .6), (2.0, 0, .26, 1.08, .84), (1.2, 0, .36, 1.26, .98)], C, (72, 288), V, tear, 96)
    loft([(3.86, 0, .02, .28, .24), (3.68, 0, .02, .6, .44), (3.05, 0, .03, .88, .58)], C, (0, 360), V, lambda d: .5 * tear(d), 96)
    loft([(4.3, 0, .0, .4, .4), (4.05, 0, .0, .36, .37), (3.8, 0, .02, .46, .4)], C, lining=K)
    head(eyes='6a3420'); loft([(4.42, 0, -.03, .345, .385), (4.1, 0, -.04, .3, .34)], K, (-80, 80))
    hair('211e24', spikes=messy(15, 4.62, .26, 2))
    arm(-1, (-.8, .02, 2.95), (-.86, -.2, 2.3), K, (.2, .24, .27), .0)
    arm(1, (.78, .02, 2.95), (.82, -.12, 2.35), K, (.2, .27, .32), .5)
    belt(2.8, .5, .41); belt(2.62, .57, .46, tilt=.09); strap(1); box((0, -.46, 2.8), (.14, .06, .14), '7a4de0', (0, 45, 0)); pouch((-.56, -.22, 2.45), rot=-55)
    # the art's sword is left out: he fights with the shadow hand (decided 2026-12-22, DEC-034)


def shoot(out, name, h=640):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.42, .44, .5, 1)
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = int(h * .68), h
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 6.0
    bpy.context.collection.objects.link(cam); sc.camera = cam
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 2.6; sun.data.angle = .3
    bpy.context.collection.objects.link(sun)
    for d in (0, 45, 90, 180):   # 90 = the character's left side
        t = math.radians(d)
        cam.location = (math.sin(t) * 20, -math.cos(t) * 20, 2.75); cam.rotation_euler = (math.pi / 2, 0, t)
        sun.rotation_euler = (math.radians(48), 0, t - .6)
        sc.render.filepath = f'{out}/{name}-{d}.png'
        bpy.ops.render.render(write_still=True)


ALL = [warknight, thief, berserker, mage, sorcerer, archer, hawkeye, wanderer]
if __name__ == '__main__':
    for f in ALL:
        if len(sys.argv) > 2 and f.__name__ not in sys.argv[2:]:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        MATS.clear()
        f()
        shoot(os.path.abspath(sys.argv[1]), f.__name__)
