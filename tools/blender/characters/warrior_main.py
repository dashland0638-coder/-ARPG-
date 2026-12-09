"""剣士・新メイン衣装「Techwear Swordsman」(CHARACTER-PIPELINE-001)

Design: Cinematic Stylized Fantasy x Modern Techwear. The swordsman keeps his identity from
the legacy rig (deep-navy long coat, blue-gray layer, off-white neck & gaiters, warm gold
hardware, dark brown hair, brown boots, the gold-guard / blue-gem / red-grip greatsword, the
cap's little "ear" tabs) and re-builds it as layered functional fashion:

  inner   off-white rib-knit roll neck
  outer   navy twill tech-jacket: asymmetric zip front, stand collar, split back tails
          (the long-coat silhouette), blue-gray ripstop shoulder yoke + chest pocket,
          hood worn down with two small ear tabs (the legacy cap's motif)
  bottom  blue-gray ripstop cargo pants, cargo pockets
  gear    brown leather belt + two pouches, black webbing sword harness with a gold buckle,
          steel bracer (left forearm), steel knee guards, off-white gaiters,
          black leather gloves, brown combat boots with rubber soles
  weapon  greatsword (separate node `weapon_greatsword`: grip at the origin, blade +Y,
          the legacy weapon-group convention)

Everything is generated from the rig spec numbers (5-head body, joints = legacy pivots), so
the same recipe re-targets to the other classes' builds.

Automation vs. hand work (see docs/CHARACTER_PIPELINE.md §制作の自動化と手作業):
  automated here: cages, subdivision, bevel/solidify/shrinkwrap, scripted sculpt passes,
                  UVs, weights, materials, baking, export, validation
  hand pass (Blender UI, optional, on the master .blend): sculpt refinement of the face
                  and cloth folds, weight touch-ups, texture paint accents
"""
import math

from sfchar import model as M
from sfchar import weights as W
from sfchar.model import TAU, lerp, smoothstep

D = math.radians


# ============================================================================ palette
PAL = {
    'skin': 0xf9dcc8, 'hair': 0x3a281e, 'hair_tip': 0x6e4a33,
    'navy': 0x263a55, 'navy2': 0x30486a, 'bluegray': 0x52657a, 'bluegray2': 0x5f7389,
    'pants': 0x4b5d72, 'pants2': 0x56697e, 'knit': 0xe6e4dd, 'knit2': 0xd3cfc6,
    'leather': 0x5a3a26, 'leather2': 0x3c2719, 'glove': 0x262220, 'glove2': 0x38322d,
    'boot': 0x2e2119, 'boot2': 0x45311f, 'rubber': 0x1d1c1c, 'webbing': 0x1f232b, 'webbing2': 0x2c313c,
    'gold': 0xc49a4a, 'gold2': 0x9c7432, 'steel': 0xd8dce0, 'steel2': 0xaab2bb,
    'dsteel': 0x5b6672, 'dsteel2': 0x434c57, 'wrap': 0x6a1f1f, 'wrap2': 0x3a0f0f, 'gem': 0x2a6fd6,
    'mouth': 0xa4524c, 'brow': 0x2c1e17,
}


def materials(make, eye_img):
    """name -> material (master procedural recipes)"""
    P = PAL
    return {
        'skin': make('M_Skin', 'skin', P['skin'], 0.55, bump=0.05,
                     blush=[((-0.118, 2.195, 0.135), 0.042), ((0.118, 2.195, 0.135), 0.042)]),
        'hair': make('M_Hair', 'hair', P['hair'], 0.48, color2=P['hair_tip'], bump=0.25),
        'brow': make('M_Brow', 'plain', P['brow'], 0.6, bump=0),
        'eye': make('M_Eye', 'eye', 0xffffff, 0.35, image=eye_img, emit=0.35, bump=0),
        'mouth': make('M_Mouth', 'plain', P['mouth'], 0.5, bump=0),
        'jacket': make('M_JacketTwill', 'twill', P['navy'], 0.78, color2=P['navy2'], bump=0.2),
        'canvas': make('M_GaiterCanvas', 'twill', P['knit'], 0.86, color2=P['knit2'], bump=0.12),
        'yoke': make('M_YokeRipstop', 'ripstop', P['bluegray'], 0.82, color2=P['bluegray2'], bump=0.3),
        'pants': make('M_PantsRipstop', 'ripstop', P['pants'], 0.85, color2=P['pants2'], bump=0.18),
        'knit': make('M_Knit', 'knit', P['knit'], 0.92, color2=P['knit2'], bump=0.45),
        'leather': make('M_LeatherBrown', 'leather', P['leather'], 0.52, color2=P['leather2'], bump=0.4),
        'glove': make('M_LeatherBlack', 'leather', P['glove'], 0.48, color2=P['glove2'], bump=0.35),
        'boot': make('M_BootLeather', 'leather', P['boot'], 0.5, color2=P['boot2'], bump=0.4, scale=0.8),
        'rubber': make('M_Rubber', 'rubber', P['rubber'], 0.9, color2=0x2a2828, bump=0.3),
        'webbing': make('M_Webbing', 'webbing', P['webbing'], 0.8, color2=P['webbing2'], bump=0.35),
        'gold': make('M_Gold', 'metal', P['gold'], 0.34, metal=1.0, color2=P['gold2'], bump=0.12),
        'steel': make('M_Steel', 'steel', P['steel'], 0.26, metal=1.0, color2=P['steel2'], bump=0.08),
        'dsteel': make('M_DarkSteel', 'metal', P['dsteel'], 0.4, metal=0.85, color2=P['dsteel2'], bump=0.1),
        'wrap': make('M_GripWrap', 'wrap', P['wrap'], 0.62, color2=P['wrap2'], bump=0.6),
        'gem': make('M_Gem', 'gem', P['gem'], 0.15, metal=0.1, emit=0.9, bump=0),
    }


# ============================================================================ helpers

class Kit:
    """collects parts: name -> dict(obj, mat, rule, boost)"""

    def __init__(self, spec, col):
        self.spec = spec
        self.P = spec['pos']
        self.B = spec['build']
        self.col = col
        self.parts = {}

    def add(self, obj, mat, rule, boost=1.0):
        self.parts[obj.name] = {'obj': obj, 'mat': mat, 'rule': rule, 'boost': boost}
        return obj


def ell_point(c, r, a_deg, e_deg, mul=1.0):
    """point on the head ellipsoid. a: azimuth (0 = +X right, 90 = front +Z), e: elevation."""
    rx, ry, rzf, rzb = r
    a, e = D(a_deg), D(e_deg)
    sa = math.sin(a)
    return (c[0] + math.cos(e) * math.cos(a) * rx * mul,
            c[1] + math.sin(e) * ry * mul,
            c[2] + math.cos(e) * sa * (rzf if sa > 0 else rzb) * mul)


def arc_ring(y, rx, rz, a_from, a_to, n, cz=0.0, p=2.4, rz_back=None, cx=0.0, dy=None):
    """open ring (arc) from a_from to a_to (degrees, increasing), three XZ plane"""
    pts = []
    for i in range(n):
        a = D(lerp(a_from, a_to, i / (n - 1)))
        c, s = math.cos(a), math.sin(a)
        z = (rz if (s >= 0 or rz_back is None) else rz_back) * M.se(s, p)
        yy = y + (dy(a) if dy else 0.0)
        pts.append((cx + rx * M.se(c, p), yy, cz + z))
    return pts


# ============================================================================ head

HEAD_RINGS = [  # t (y = hc + t*R), rx/R, front depth/R, back depth/R, centre z shift/R
    (-0.985, 0.10, 0.50, 0.05, 0.30),
    (-0.93, 0.24, 0.60, 0.18, 0.22),
    (-0.82, 0.42, 0.68, 0.40, 0.14),
    (-0.66, 0.62, 0.75, 0.62, 0.08),
    (-0.46, 0.80, 0.80, 0.80, 0.04),
    (-0.24, 0.91, 0.82, 0.93, 0.02),
    (0.00, 0.97, 0.80, 1.00, 0.0),
    (0.24, 0.99, 0.74, 1.02, 0.0),
    (0.48, 0.94, 0.62, 0.97, 0.0),
    (0.70, 0.80, 0.46, 0.83, 0.0),
    (0.87, 0.55, 0.27, 0.58, 0.0),
    (0.97, 0.26, 0.11, 0.28, 0.0),
]


def build_head(k, mats):
    R = k.B['headR']
    hc = (0.0, k.P['head'][1], -0.045)
    rings = []
    for t, rx, zf, zb, cs in HEAD_RINGS:
        y = hc[1] + t * R
        cz = hc[2] + cs * R
        # front of the face flatter (p 2.6) than the skull (p 2.0) - blend by angle
        n = 24
        ring = []
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            p = 2.5 if s > 0 else 2.0
            z = (zf if s >= 0 else zb) * R * M.se(s, p)
            # cheeks: the lower face narrows toward the chin at the front (anime V jaw)
            narrow = 1.0
            if t < -0.3 and s > 0:
                narrow = 1.0 - 0.22 * s * smoothstep(-0.3, -0.95, t)
            ring.append((hc[0] + rx * R * M.se(c, p) * narrow, y, cz + z))
        rings.append(ring)
    head = M.loft('Head', rings, True, True, True, None, (0, hc[1] + R * 1.0, hc[2]), k.col)
    M.subsurf(head, 1)
    M.apply_modifiers(head)

    eyeY = hc[1] - 0.052
    def face(p):
        x, y, z = p
        dx = dy = dz = 0.0
        if z > hc[2] + 0.08:
            fr = smoothstep(hc[2] + 0.08, hc[2] + 0.2, z)
            # nose: a small soft ridge + tip
            g = math.exp(-((x / 0.022) ** 2) - (((y - (hc[1] - 0.112)) / 0.032) ** 2))
            dz += 0.016 * g * fr
            gb = math.exp(-((x / 0.016) ** 2) - (((y - (hc[1] - 0.075)) / 0.045) ** 2))
            dz += 0.004 * gb * fr
            # eye sockets: very shallow flats so the eye plates sit in the face
            for sx in (-1, 1):
                ge = math.exp(-(((x - sx * 0.098) / 0.052) ** 2) - (((y - eyeY) / 0.045) ** 2))
                dz -= 0.007 * ge * fr
            # cheeks: soft volume under the eyes
            for sx in (-1, 1):
                gc = math.exp(-(((x - sx * 0.12) / 0.05) ** 2) - (((y - (hc[1] - 0.14)) / 0.045) ** 2))
                dz += 0.006 * gc * fr
            # brow ridge
            gbr = math.exp(-((y - (hc[1] + 0.02)) / 0.03) ** 2) * smoothstep(0.17, 0.05, abs(x))
            dz += 0.004 * gbr * fr
            # mouth: tiny dip + upper lip
            gm = math.exp(-((x / 0.03) ** 2) - (((y - (hc[1] - 0.178)) / 0.012) ** 2))
            dz -= 0.004 * gm * fr
        return (dx, dy, dz)
    M.sculpt(head, face)
    k.add(head, 'skin', W.rigid('head'), 1.8)
    k.hc, k.R = hc, R
    return head


def build_face_parts(k, mats, head):
    hc, R = k.hc, k.R
    eyeY = hc[1] - 0.052
    for side, sx in (('L', -1), ('R', 1)):
        # eye patch shaped to the lid curves (u inner->outer, v lower->upper)
        nu, nv = 10, 6
        xi, xo = 0.042, 0.158
        h = 0.108
        rows = []
        uv = []
        for j in range(nv):
            v = j / (nv - 1)
            row = []
            for i in range(nu):
                u = i / (nu - 1)
                top = eyeY + h * (0.40 + 0.18 * math.sin(math.pi * min(1, u * 1.15)) ** 0.6 + 0.10 * u)
                bot = eyeY - h * (0.36 * math.sin(math.pi * u) ** 0.9 + 0.04) + 0.012 * u
                y = lerp(bot, top, v)
                x = sx * lerp(xi, xo, u)
                z = hc[2] + 0.3
                row.append((x, y, z))
                uv.append((u, v))
            rows.append(row)
        verts = [p for r in rows for p in r]
        faces = []
        for j in range(nv - 1):
            for i in range(nu - 1):
                a = j * nu + i
                faces.append((a, a + 1, a + nu + 1, a + nu))
        eye = M.mesh_object('Eye' + side, verts, faces, k.col)
        me = eye.data
        lay = me.uv_layers.new(name='eyeuv')
        for poly in me.polygons:
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index
                lay.data[li].uv = uv[vi]
        M.shrinkwrap(eye, head, 0.0022, 'PROJECT')
        M.subsurf(eye, 1)
        M.apply_modifiers(eye)
        k.add(eye, 'eye', W.rigid('eyes'), 4.5)

        # eyebrow: slim arched lock, shrinkwrapped above the eye
        path = [(sx * lerp(0.05, 0.16, s), eyeY + 0.083 + 0.014 * math.sin(math.pi * s) - 0.01 * s, hc[2] + 0.3) for s in [i / 6 for i in range(7)]]
        brow = M.tube('Brow' + side, path, lambda t: (0.0055 * (1 - 0.6 * t) + 0.002, 0.003), n=6, up=(0, 0, 1))
        M.shrinkwrap(brow, head, 0.004, 'PROJECT')
        M.apply_modifiers(brow)
        k.add(brow, 'brow', W.rigid('head'), 1.5)

        # ear: small, mostly behind the side locks
        ex = sx * 0.238
        ear_path = [(ex, hc[1] - 0.075, hc[2] + 0.005), (ex + sx * 0.012, hc[1] - 0.03, hc[2] - 0.004), (ex + sx * 0.016, hc[1] + 0.012, hc[2] - 0.012)]
        ear = M.tube('Ear' + side, M.catmull(ear_path, 3), lambda t: (0.02 + 0.012 * math.sin(math.pi * t), 0.009), n=8, up=(sx, 0, 0))
        k.add(ear, 'skin', W.rigid('head'), 1.2)

    # mouth: a small soft smile line
    mp = [(lerp(-0.024, 0.024, s), hc[1] - 0.176 + 0.006 * (2 * s - 1) ** 2, hc[2] + 0.3) for s in [i / 6 for i in range(7)]]
    mouth = M.tube('Mouth', mp, lambda t: (0.0028 * (0.6 + 0.4 * math.sin(math.pi * t)), 0.0015), n=6, up=(0, 0, 1))
    M.shrinkwrap(mouth, head, 0.0012, 'PROJECT')
    M.apply_modifiers(mouth)
    k.add(mouth, 'mouth', W.rigid('head'), 2.5)


# ============================================================================ hair

def build_hair(k, mats):
    hc = (k.hc[0], k.hc[1] + 0.012, k.hc[2])
    R = k.R
    r = (R * 1.0, R * 1.03, R * 0.86, R * 1.02)
    # skull cap: arcs open at the forehead (the bangs cover the opening)
    rings = []
    for e, gap in ((-40, 165), (-22, 128), (-5, 100), (12, 74), (30, 52), (46, 32), (60, 16), (72, 8), (82, 4)):
        a0 = 90 + gap / 2
        a1 = 90 - gap / 2 + 360
        rings.append([ell_point(hc, r, lerp(a0, a1, i / 17), e, 1.075) for i in range(18)])
    cap = M.loft('HairCap', rings, False, False, False, k.col)
    top = ell_point(hc, r, 90, 90, 1.075)
    M.subsurf(cap, 1)
    M.apply_modifiers(cap)
    k.add(cap, 'hair', W.rigid('head'), 1.0)
    # crown fill (closes the top of the arcs)
    crown_rings = [[ell_point(hc, r, a, e, 1.08) for a in [i * 360 / 12 for i in range(12)]] for e in (76, 84)]
    crown = M.loft('HairCrown', crown_rings, True, False, True, None, top, k.col)
    M.subsurf(crown, 1)
    M.apply_modifiers(crown)
    k.add(crown, 'hair', W.rigid('head'), 1.0)

    def lock(name, a0, e0, a1, e1, m0, m1, w, th=0.012, twist=0.0, curl=0.25, ease=1.6, n_pts=10, bulge=0.0):
        pts = []
        for i in range(n_pts):
            s = i / (n_pts - 1)
            se_ = s ** ease
            a = lerp(a0, a1, s)
            e = lerp(e0, e1, se_)
            mul = lerp(m0, m1, s ** 1.4) + bulge * math.sin(math.pi * s)
            pts.append(ell_point(hc, r, a, e, mul))
        # outward 'up' so the wide side of the lock lies on the head
        mid = pts[len(pts) // 3]
        up = (mid[0] - hc[0], mid[1] - hc[1], mid[2] - hc[2])
        o = M.strand(name, pts, lambda t: w * (1 - t) ** 0.85 * (0.75 + 0.5 * math.sin(math.pi * min(1, t * 1.3))) + 0.0015,
                     lambda t: th * (1 - t) ** 0.7 + 0.001, n=6, up=up, twist=twist, curl=curl, col=k.col, tip_extra=0.012)
        k.add(o, 'hair', W.rigid('head'), 1.0)
        return o

    # bangs (front, over the forehead to the brow line; centre parted slightly to the right)
    lock('Bang_C',  92, 62,  86, 2,   1.07, 1.16, 0.050, twist=D(8))
    lock('Bang_R1', 72, 58,  64, -4,  1.07, 1.17, 0.048, twist=D(-14))
    lock('Bang_L1', 110, 60, 118, -1, 1.07, 1.17, 0.048, twist=D(14))
    lock('Bang_R2', 52, 50,  42, -20, 1.07, 1.18, 0.046, twist=D(-20))
    lock('Bang_L2', 128, 50, 140, -18, 1.07, 1.18, 0.046, twist=D(20))
    lock('Bang_S',  100, 66, 106, 14, 1.075, 1.15, 0.030, twist=D(6))
    # side locks (in front of / behind the ears, down past the jaw)
    lock('Side_R1', 30, 30,  18, -66, 1.07, 1.12, 0.044, twist=D(-10), ease=1.2)
    lock('Side_L1', 150, 30, 162, -64, 1.07, 1.12, 0.044, twist=D(10), ease=1.2)
    lock('Side_R2', 6, 22,  -6, -52, 1.07, 1.16, 0.050, twist=D(-6), ease=1.2)
    lock('Side_L2', 174, 22, 186, -50, 1.07, 1.16, 0.050, twist=D(6), ease=1.2)
    # back: two layers of flaring locks (the big silhouette from behind / top-down)
    for i, a in enumerate((205, 228, 250, 270, 290, 312, 335)):
        lng = (-58, -66, -72, -76, -72, -66, -58)[i]
        lock(f'Back_{i}', a, 34, a + (a - 270) * 0.25, lng, 1.07, 1.30 + 0.04 * (i % 2), 0.068, th=0.016,
             twist=D((a - 270) * 0.3), curl=0.35, ease=1.3, bulge=0.04)
    for i, a in enumerate((222, 254, 286, 318)):
        lock(f'BackUp_{i}', a, 62, a + (a - 270) * 0.35, -10, 1.075, 1.30, 0.072, th=0.018, curl=0.4, ease=1.0, bulge=0.06)
    # crown volume + ahoge
    for i, a in enumerate((20, 160, 240, 300, 70, 125)):
        lock(f'Crown_{i}', a, 84, a, 36, 1.075, 1.16, 0.060, th=0.014, curl=0.3, ease=0.9, bulge=0.03)
    lock('Ahoge', 96, 80, 150, 70, 1.06, 1.42, 0.024, th=0.008, twist=D(40), curl=0.0, ease=1.0, bulge=0.12)


# ============================================================================ body / clothes

def build_neck(k):
    hc = k.hc
    rings = [M.hring(y, rx, rx * 0.92, 12, cz=-0.03) for y, rx in ((1.93, 0.074), (2.00, 0.064), (2.08, 0.060), (2.16, 0.058))]
    o = M.loft('Neck', rings, True, True, True, None, None, k.col)
    M.subsurf(o, 1)
    M.apply_modifiers(o)
    k.add(o, 'skin', W.neck(), 1.0)


def build_inner(k):
    """off-white rib-knit: roll neck + the torso under the open jacket"""
    rn = []
    for y, rx, rz in ((1.90, 0.115, 0.100), (1.95, 0.098, 0.090), (1.99, 0.090, 0.084), (2.03, 0.094, 0.088), (2.065, 0.086, 0.080), (2.085, 0.074, 0.070)):
        rn.append(M.hring(y, rx, rz, 12, cz=-0.03))
    neck = M.loft('InnerRollNeck', rn, True, False, False, None, None, k.col)
    M.subsurf(neck, 1)
    M.apply_modifiers(neck)
    k.add(neck, 'knit', W.rigid('waist'), 1.0)
    rt = []
    for y, rx, rz in ((1.40, 0.180, 0.135), (1.58, 0.190, 0.140), (1.72, 0.205, 0.150), (1.84, 0.200, 0.140), (1.92, 0.15, 0.115)):
        rt.append(M.hring(y, rx, rz, 16, p=2.3, rz_back=rz * 0.95))
    tor = M.loft('InnerTorso', rt, True, True, True, None, None, k.col)
    k.add(tor, 'knit', W.torso(0.4), 0.8)


# jacket body cross sections: y, rx, rz front, rz back, centre z
JACKET = [
    (1.22, 0.218, 0.168, 0.165, 0.000),
    (1.30, 0.212, 0.160, 0.158, 0.000),
    (1.42, 0.204, 0.153, 0.150, 0.000),
    (1.56, 0.212, 0.158, 0.152, 0.004),
    (1.68, 0.226, 0.172, 0.160, 0.006),
    (1.78, 0.228, 0.168, 0.162, 0.004),
    (1.86, 0.236, 0.155, 0.158, 0.000),
    (1.92, 0.248, 0.135, 0.150, -0.008),
    (1.965, 0.198, 0.112, 0.130, -0.015),
    (1.995, 0.130, 0.098, 0.112, -0.022),
]


def jacket_gap(y):
    """front opening half-angle (deg): closed (zipped) below ~1.62, opens into a V above"""
    return 3.0 + 26.0 * smoothstep(1.60, 1.99, y)


def build_jacket(k):
    rings = []
    zip_shift = 7.0  # asymmetric closure, offset toward the character's left side of the front
    for y, rx, rzf, rzb, cz in JACKET:
        g = jacket_gap(y)
        a0 = 90 + zip_shift + g
        a1 = 90 + zip_shift - g + 360
        rings.append(arc_ring(y, rx, rzf, a0, a1, 17, cz=cz, rz_back=rzb, p=2.35))
    o = M.loft('JacketBody', rings, False, False, False, k.col)
    M.solidify(o, 0.011, 1.0)
    M.subsurf(o, 1)
    M.apply_modifiers(o)
    k.add(o, 'jacket', W.torso(0.5), 1.0)

    # stand collar (open at the front, flares out a little)
    rc = []
    for y, rx, rz in ((1.975, 0.140, 0.112), (2.02, 0.128, 0.110), (2.075, 0.130, 0.116), (2.10, 0.136, 0.122)):
        rc.append(arc_ring(y, rx, rz, 90 + 7 + 30, 90 + 7 - 30 + 360, 13, cz=-0.03, p=2.2))
    col = M.loft('JacketCollar', rc, False, False, False, k.col)
    M.solidify(col, 0.010, 1.0)
    M.subsurf(col, 1)
    M.apply_modifiers(col)
    k.add(col, 'jacket', W.rigid('waist'), 1.0)

    # back tails: split vent at the centre back (the legacy long-coat silhouette)
    for side, (a0, a1) in (('L', (150, 266)), ('R', (274, 390))):
        tr = []
        for y, rx, rz, rzb in ((1.30, 0.214, 0.162, 0.160), (1.18, 0.226, 0.170, 0.172), (1.04, 0.240, 0.182, 0.188), (0.90, 0.255, 0.195, 0.204), (0.80, 0.266, 0.205, 0.216)):
            # front corners of each tail are cut back as they descend (curved hem)
            cut = 26 * smoothstep(1.24, 0.80, y)
            aa0 = a0 + (cut if side == 'L' else 0)
            aa1 = a1 - (cut if side == 'R' else 0)
            hem = (lambda a, y=y: -0.03 * math.cos(a) ** 2) if y < 0.85 else None
            tr.append(arc_ring(y, rx, rz, aa0, aa1, 10, rz_back=rzb, p=2.3, dy=hem))
        t = M.loft('JacketTail' + side, tr, False, False, False, k.col)
        M.solidify(t, 0.009, 1.0)
        M.subsurf(t, 1)
        M.apply_modifiers(t)
        k.add(t, 'jacket', W.coat_tail(0.62), 1.0)

    # hood worn down: a soft cowl behind the neck with two small "ear" tabs
    hr = []
    for i, (y, rx, rz, dz) in enumerate(((1.93, 0.17, 0.14, -0.05), (1.985, 0.175, 0.15, -0.065), (2.03, 0.16, 0.14, -0.08), (2.065, 0.13, 0.11, -0.10))):
        hr.append(arc_ring(y, rx, rz, 200, 340, 10, cz=dz, p=2.0))
    hood = M.loft('HoodDown', hr, False, False, False, k.col)
    M.solidify(hood, 0.02, 1.0)
    M.subsurf(hood, 1)
    M.apply_modifiers(hood)
    k.add(hood, 'jacket', W.rigid('waist'), 1.0)
    for sx in (-1, 1):
        base = (sx * 0.085, 2.055, -0.215)
        path = [base, (sx * 0.098, 2.09, -0.226), (sx * 0.104, 2.118, -0.232)]
        tab = M.tube('HoodEar' + ('L' if sx < 0 else 'R'), M.catmull(path, 2), lambda t: (0.026 * (1 - t) + 0.004, 0.012 * (1 - t) + 0.003), n=8, up=(0, 0, -1))
        k.add(tab, 'jacket', W.rigid('waist'), 1.0)

    # blue-gray ripstop shoulder yoke (layer over the jacket shoulders)
    for side, sx in (('L', -1), ('R', 1)):
        rows = []
        for j, y in enumerate((1.86, 1.905, 1.94, 1.97)):
            row = []
            for i in range(7):
                u = i / 6
                x = sx * lerp(0.10, 0.262, u)
                row.append((x, y + 0.0 * u, 0.0))
            rows.append(row)
        # wrap rows over the shoulder from front to back: build as z-sweep panel instead
        pr = []
        for zi in range(7):
            v = zi / 6
            ang = lerp(D(60), D(-60), v)
            row = []
            for i in range(6):
                u = i / 5
                x = sx * lerp(0.11, 0.26, u)
                yb = lerp(1.985, 1.935, u)
                row.append((x, yb - 0.11 * (1 - math.cos(ang)), 0.17 * math.sin(ang) - 0.01))
            pr.append(row)
        yoke = M.panel('Yoke' + side, pr, k.col)
        jb = k.parts['JacketBody']['obj']
        M.shrinkwrap(yoke, jb, 0.004)
        M.solidify(yoke, 0.006, 1.0)
        M.apply_modifiers(yoke)
        k.add(yoke, 'yoke', W.torso(0.6), 1.0)

    # chest pocket (left chest, ripstop) + gold zip line on the front closure
    jb = k.parts['JacketBody']['obj']
    pr = []
    for j in range(4):
        y = lerp(1.62, 1.74, j / 3)
        pr.append([(lerp(-0.17, -0.06, i / 4), y, 0.25) for i in range(5)])
    pocket = M.panel('ChestPocket', pr, k.col)
    M.shrinkwrap(pocket, jb, 0.006, 'PROJECT')
    M.solidify(pocket, 0.012, 1.0)
    M.bevel(pocket, 0.003, 1)
    M.apply_modifiers(pocket)
    k.add(pocket, 'yoke', W.torso(0.2), 1.0)
    zp = []
    for i in range(9):
        y = lerp(1.24, 1.66, i / 8)
        ring = [r for r in JACKET if r[0] <= y][-1]
        a = D(90 + 7)
        zp.append((math.cos(a) * 0.22, y, 0.18))
    zipper = M.tube('ZipLine', zp, lambda t: (0.007, 0.004), n=6, up=(0, 0, 1))
    M.shrinkwrap(zipper, jb, 0.008)
    M.apply_modifiers(zipper)
    k.add(zipper, 'gold', W.torso(0.0), 1.0)


def build_sleeves(k):
    for side, sx in (('L', -1), ('R', 1)):
        sh = k.P['shoulder' + side]
        el = k.P['elbow' + side]
        x = sh[0]
        prof = [  # y, rx (side-to-side), rz (front-back), inward shift (rounded shoulder dome)
            (sh[1] + 0.060, 0.030, 0.040, 0.050),
            (sh[1] + 0.048, 0.062, 0.070, 0.030),
            (sh[1] + 0.018, 0.088, 0.088, 0.010),
            (sh[1] - 0.060, 0.092, 0.090, 0.0),
            (sh[1] - 0.200, 0.086, 0.084, 0.0),
            (el[1] + 0.03, 0.080, 0.080, 0.0),
            (el[1] - 0.05, 0.078, 0.079, 0.0),
            (el[1] - 0.18, 0.074, 0.074, 0.0),
            (el[1] - 0.30, 0.070, 0.068, 0.0),
            (el[1] - 0.355, 0.074, 0.070, 0.0),
        ]
        rings = [M.hring(y, rx, rz, 10, cx=x - sx * dx, cz=0.0) for (y, rx, rz, dx) in prof]
        o = M.loft('Sleeve' + side, rings, True, True, False, None, None, k.col)
        M.subsurf(o, 1)
        M.apply_modifiers(o)
        k.add(o, 'jacket', W.arm(), 1.0)
        # cuff strap (webbing) + bicep band (ripstop)
        for nm, y, r, mat in (('Cuff', el[1] - 0.29, 0.078, 'webbing'), ('Band', sh[1] - 0.15, 0.094, 'yoke')):
            rr = [M.hring(y + dy, r, r, 10, cx=x) for dy in (-0.016, 0.016)]
            b = M.loft(nm + side, rr, True, False, False, None, None, k.col)
            M.solidify(b, 0.006, 1.0)
            M.bevel(b, 0.002, 1)
            M.apply_modifiers(b)
            k.add(b, mat, W.arm(cap_to_waist=0.0), 1.0)
        snap = M.tube('CuffSnap' + side, [(x + sx * 0.0, el[1] - 0.29, 0.082), (x, el[1] - 0.29, 0.090)], lambda t: (0.012, 0.012), n=8, up=(0, 1, 0))
        k.add(snap, 'gold', W.rigid('elbow' + side), 1.0)


def build_hands(k):
    for side, sx in (('L', -1), ('R', 1)):
        el = k.P['elbow' + side]
        x = el[0]
        wy = el[1] - 0.375      # wrist
        # palm: rounded block from the wrist to the knuckles (back of hand faces outward)
        pr = []
        for y, w, d, dz in ((wy + 0.015, 0.040, 0.034, 0.0), (wy - 0.020, 0.046, 0.032, 0.004), (wy - 0.060, 0.050, 0.030, 0.010), (wy - 0.090, 0.046, 0.028, 0.016)):
            pr.append(M.hring(y, w, d, 10, cx=x, cz=dz, p=2.6))
        palm = M.loft('Palm' + side, pr, True, True, True, None, None, k.col)
        k.add(palm, 'glove', W.rigid('elbow' + side), 1.0)
        # curled fingers: one wide C-shaped roll closing toward the palm (a grip)
        fp = [(x, wy - 0.088, 0.018), (x, wy - 0.112, 0.036), (x, wy - 0.112, 0.064), (x, wy - 0.090, 0.074), (x, wy - 0.064, 0.064)]
        fingers = M.tube('Fingers' + side, M.catmull(fp, 2), lambda t: (0.044 - 0.006 * t, 0.017 - 0.003 * t), n=10, up=(1, 0, 0), p=2.8)
        k.add(fingers, 'glove', W.rigid('elbow' + side), 1.0)
        # thumb on the inner-front side
        tx = x - sx * 0.040
        tp = [(tx, wy - 0.025, 0.020), (tx - sx * 0.008, wy - 0.055, 0.046), (tx - sx * 0.002, wy - 0.070, 0.066)]
        thumb = M.tube('Thumb' + side, M.catmull(tp, 2), lambda t: (0.014 - 0.003 * t, 0.012), n=8, up=(0, 0, 1))
        k.add(thumb, 'glove', W.rigid('elbow' + side), 1.0)
        # knuckle guard plate on the back of the hand
        kp = []
        for j in range(3):
            y = lerp(wy - 0.035, wy - 0.085, j / 2)
            kp.append([(x + sx * 0.0 + lerp(-0.034, 0.034, i / 3), y, 0.0) for i in range(4)])
        guard = M.panel('Knuckle' + side, kp, k.col)
        M.transform(guard, lambda p, sx=sx, x=x: (p[0], p[1], -0.030 - 0.01 * ((p[0] - x) / 0.034) ** 2))
        M.solidify(guard, 0.006, 1.0)
        M.bevel(guard, 0.002, 1)
        M.apply_modifiers(guard)
        k.add(guard, 'dsteel', W.rigid('elbow' + side), 1.0)


def build_bracer(k):
    side, sx = 'L', -1
    el = k.P['elbowL']
    x = el[0]
    rows = []
    for j in range(5):
        y = lerp(el[1] - 0.26, el[1] - 0.06, j / 4)
        r = lerp(0.086, 0.094, j / 4)
        rows.append(arc_ring(y, r, r, 120, 360 + 60, 9, cx=x, p=2.0))   # covers the outer/back of the forearm
    o = M.loft('Bracer', rows, False, False, False, k.col)
    M.solidify(o, 0.009, 1.0)
    M.bevel(o, 0.003, 1)
    M.apply_modifiers(o)
    k.add(o, 'steel', W.rigid('elbowL'), 1.0)
    for i, y in enumerate((el[1] - 0.22, el[1] - 0.10)):
        rr = [M.hring(y + dy, 0.088, 0.088, 14, cx=x) for dy in (-0.011, 0.011)]
        s = M.loft(f'BracerStrap{i}', rr, True, False, False, None, None, k.col)
        M.solidify(s, 0.005, 1.0)
        M.apply_modifiers(s)
        k.add(s, 'leather', W.rigid('elbowL'), 1.0)


def build_pants(k):
    hipY = k.P['hipL'][1]
    rings = []
    for y, rx, rz in ((1.36, 0.200, 0.150), (1.28, 0.212, 0.156), (1.20, 0.218, 0.160), (1.12, 0.206, 0.150)):
        rings.append(M.hring(y, rx, rz, 18, p=2.3))
    pel = M.loft('PantsSeat', rings, True, False, True, None, (0, 1.05, 0), k.col)
    M.subsurf(pel, 1)
    M.apply_modifiers(pel)
    k.add(pel, 'pants', W.leg(), 1.0)
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        kn = k.P['knee' + side][1]
        prof = ((hipY + 0.02, 0.122, 0.128, 0.006), (hipY - 0.12, 0.124, 0.122, 0.0), (hipY - 0.30, 0.114, 0.110, 0.0),
                (kn + 0.08, 0.100, 0.100, 0.004), (kn - 0.02, 0.098, 0.100, 0.008), (kn - 0.14, 0.096, 0.094, 0.0),
                (0.40, 0.088, 0.088, -0.004), (0.32, 0.084, 0.084, -0.006))
        rr = [M.hring(y, rx, rz, 10, cx=hx + sx * 0.008 * (1 if y > kn else 0), cz=cz) for y, rx, rz, cz in prof]
        leg = M.loft('PantsLeg' + side, rr, True, False, True, None, None, k.col)
        M.subsurf(leg, 1)
        M.apply_modifiers(leg)
        k.add(leg, 'pants', W.leg(), 1.0)
        # cargo pocket on the outer thigh (box + flap)
        cy = hipY - 0.34
        pp = []
        for j in range(4):
            y = lerp(cy - 0.08, cy + 0.08, j / 3)
            pp.append(arc_ring(y, 0.128, 0.128, -40 if sx > 0 else 180 - 40, 40 if sx > 0 else 180 + 40, 6, cx=hx))
        pk = M.panel('CargoPocket' + side, pp, k.col)
        M.solidify(pk, 0.016, 1.0)
        M.bevel(pk, 0.003, 1)
        M.apply_modifiers(pk)
        k.add(pk, 'pants', W.leg(False), 1.0)
        fl = [arc_ring(cy + 0.085 + dy, 0.146, 0.146, -42 if sx > 0 else 138, 42 if sx > 0 else 222, 6, cx=hx) for dy in (0.0, -0.04)]
        flap = M.panel('PocketFlap' + side, fl, k.col)
        M.solidify(flap, 0.006, 1.0)
        M.bevel(flap, 0.002, 1)
        M.apply_modifiers(flap)
        k.add(flap, 'yoke', W.leg(False), 1.0)


def build_belt_gear(k):
    y = k.P['waist'][1] - 0.01
    rr = [M.hring(y + dy, 0.222, 0.166, 24, p=2.35) for dy in (-0.028, 0.028)]
    belt = M.loft('Belt', rr, True, False, False, None, None, k.col)
    M.solidify(belt, 0.012, 1.0)
    M.bevel(belt, 0.003, 1)
    M.apply_modifiers(belt)
    k.add(belt, 'leather', W.rigid('root'), 1.0)
    # buckle: framed plate (beveled ring of a box)
    bz = 0.172
    fr = [M.hring(y + dy, 0.040, 0.010, 4, cz=bz, p=8.0, a0=D(45)) for dy in (-0.032, 0.032)]
    buckle = M.loft('BeltBuckle', fr, True, True, True, None, None, k.col)
    M.solidify(buckle, 0.006, 1.0)
    M.bevel(buckle, 0.004, 2, D(30))
    M.apply_modifiers(buckle)
    k.add(buckle, 'gold', W.rigid('root'), 1.0)

    def pouch(name, cx, cy, cz, w, h, d, yaw):
        c, s = math.cos(yaw), math.sin(yaw)
        rings = []
        for j in range(4):
            yy = cy + lerp(-h / 2, h / 2, j / 3)
            ww = w * (0.92 + 0.08 * math.sin(math.pi * j / 3))
            ring = M.hring(yy, ww, d, 8, p=4.0, a0=D(22.5))
            ring = [(cx + px * c + pz * s, py, cz - px * s + pz * c) for px, py, pz in ring]
            rings.append(ring)
        o = M.loft(name, rings, True, True, True, None, None, k.col)
        M.bevel(o, 0.006, 2, D(30))
        M.apply_modifiers(o)
        k.add(o, 'leather', W.rigid('root'), 1.0)
        # flap
        fy = cy + h / 2 - 0.012
        f = M.hring(fy, w * 1.06, d * 1.10, 8, p=4.0, a0=D(22.5))
        f2 = M.hring(fy - 0.036, w * 1.06, d * 1.10, 8, p=4.0, a0=D(22.5))
        fl = [[(cx + px * c + pz * s, py, cz - px * s + pz * c) for px, py, pz in r] for r in (f, f2)]
        fo = M.loft(name + 'Flap', fl, True, True, False, None, None, k.col)
        M.solidify(fo, 0.004, 1.0)
        M.apply_modifiers(fo)
        k.add(fo, 'leather', W.rigid('root'), 1.0)
        snap = M.tube(name + 'Snap', [(cx + d * 1.1 * s, fy - 0.03, cz + d * 1.1 * c), (cx + d * 1.25 * s, fy - 0.03, cz + d * 1.25 * c)], lambda t: (0.009, 0.009), n=8)
        k.add(snap, 'gold', W.rigid('root'), 1.0)

    pouch('PouchR', 0.205, y - 0.075, 0.035, 0.048, 0.090, 0.034, D(-80))
    pouch('PouchBack', -0.07, y - 0.065, -0.170, 0.060, 0.080, 0.030, D(180 + 15))
    # charm: small gold tag on the left of the belt
    tag = M.tube('BeltCharm', [(-0.15, y - 0.03, 0.135), (-0.152, y - 0.075, 0.140), (-0.150, y - 0.095, 0.142)], lambda t: (0.010 + 0.006 * t, 0.003), n=6, up=(0, 0, 1))
    k.add(tag, 'gold', W.rigid('root'), 1.0)


def build_harness(k):
    """diagonal sword-harness strap: right shoulder -> left hip, around the back"""
    jb = k.parts['JacketBody']['obj']
    pts = []
    tilt = D(38)
    cy = 1.62
    for i in range(29):
        a = TAU * i / 28
        # ellipse around the torso in a tilted plane (rotated about the Z axis)
        x0, z0 = 0.27 * math.cos(a), 0.21 * math.sin(a)
        y = cy + x0 * math.tan(tilt)
        pts.append((x0, y, z0))
    strap = M.tube('Harness', pts, lambda t: (0.0045, 0.019), n=6, up=(0, 1, 0), cap0=False, cap1=False, p=3.0)
    M.shrinkwrap(strap, jb, 0.008)
    M.apply_modifiers(strap)
    k.add(strap, 'webbing', W.torso(0.35), 1.0)
    # chest buckle + back sword-mount ring
    b = M.tube('HarnessBuckle', [(0.10, 1.70, 0.18), (0.10, 1.70, 0.205)], lambda t: (0.026, 0.020), n=4, up=(0, 1, 0), p=6.0)
    M.shrinkwrap(b, jb, 0.016)
    M.bevel(b, 0.003, 1)
    M.apply_modifiers(b)
    k.add(b, 'gold', W.torso(0.2), 1.0)
    ring = [(0.03 * math.cos(TAU * i / 12) - 0.02, 1.66 + 0.03 * math.sin(TAU * i / 12), -0.185) for i in range(13)]
    rg = M.tube('HarnessRing', ring, lambda t: (0.006, 0.006), n=6, up=(0, 0, 1))
    k.add(rg, 'gold', W.torso(0.0), 1.0)


def build_legs_gear(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        kn = k.P['knee' + side][1]
        # knee guard: a beveled steel shell over the front of the knee
        rows = []
        for j in range(5):
            y = lerp(kn - 0.07, kn + 0.08, j / 4)
            r = 0.112 + 0.012 * math.sin(math.pi * j / 4)
            rows.append(arc_ring(y, r, r * 1.05, 30, 150, 7, cx=hx, cz=0.006))
        g = M.loft('KneeGuard' + side, rows, False, False, False, k.col)
        M.solidify(g, 0.010, 1.0)
        M.bevel(g, 0.003, 1)
        M.apply_modifiers(g)
        k.add(g, 'dsteel', W.rigid('knee' + side), 1.0)
        st = [M.hring(kn + 0.01 + dy, 0.104, 0.104, 12, cx=hx) for dy in (-0.012, 0.012)]
        s = M.loft('KneeStrap' + side, st, True, False, False, None, None, k.col)
        M.solidify(s, 0.006, 1.0)
        M.apply_modifiers(s)
        k.add(s, 'webbing', W.rigid('knee' + side), 1.0)
        # off-white gaiter over the boot top
        gr = [M.hring(y, r, r * 1.02, 12, cx=hx, cz=-0.004) for y, r in ((0.42, 0.094), (0.36, 0.099), (0.28, 0.100), (0.21, 0.096))]
        ga = M.loft('Gaiter' + side, gr, True, False, False, None, None, k.col)
        M.solidify(ga, 0.008, 1.0)
        M.apply_modifiers(ga)
        k.add(ga, 'canvas', W.rigid('knee' + side), 1.0)
        gs = [M.hring(0.30 + dy, 0.106, 0.108, 12, cx=hx, cz=-0.004) for dy in (-0.01, 0.01)]
        gst = M.loft('GaiterStrap' + side, gs, True, False, False, None, None, k.col)
        M.solidify(gst, 0.005, 1.0)
        M.apply_modifiers(gst)
        k.add(gst, 'leather', W.rigid('knee' + side), 1.0)


def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        # shaft (ankle up into the gaiter)
        sr = [M.hring(y, r, r * 1.06, 12, cx=hx, cz=-0.01) for y, r in ((0.30, 0.084), (0.22, 0.082), (0.15, 0.078), (0.10, 0.074))]
        shaft = M.loft('BootShaft' + side, sr, True, False, False, None, None, k.col)
        M.subsurf(shaft, 1)
        M.apply_modifiers(shaft)
        k.add(shaft, 'boot', W.shin_to_foot(), 1.0)
        # foot: sections along +Z (heel -> toe) in the XY plane
        secs = []
        for z, w, top, bot in ((-0.115, 0.050, 0.10, 0.03), (-0.085, 0.064, 0.15, 0.025), (-0.02, 0.068, 0.15, 0.025),
                               (0.06, 0.070, 0.125, 0.025), (0.14, 0.068, 0.090, 0.025), (0.20, 0.060, 0.075, 0.026), (0.235, 0.040, 0.060, 0.03)):
            ring = []
            for i in range(10):
                a = TAU * i / 10
                c, s = math.cos(a), math.sin(a)
                cy = (top + bot) / 2
                hh = (top - bot) / 2
                ring.append((hx + w * M.se(c, 2.6), cy + hh * M.se(s, 2.4), z))
            secs.append(ring)
        foot = M.loft('BootFoot' + side, secs, True, True, True, None, None, k.col)
        M.subsurf(foot, 1)
        M.apply_modifiers(foot)
        k.add(foot, 'boot', W.shin_to_foot(), 1.0)
        # rubber sole (slightly larger outline, thick)
        so = []
        for y in (0.0, 0.032):
            ring = []
            for i in range(16):
                a = TAU * i / 16
                c, s = math.cos(a), math.sin(a)
                zc = 0.06
                ring.append((hx + 0.074 * M.se(c, 2.4), y, zc + (0.185 if s > 0 else 0.183) * M.se(s, 2.2)))
            so.append(ring)
        sole = M.loft('BootSole' + side, so, True, True, True, None, None, k.col)
        M.bevel(sole, 0.004, 1)
        M.apply_modifiers(sole)
        k.add(sole, 'rubber', W.rigid('ankle' + side), 1.0)
        # instep straps with gold buckles
        for i, z in enumerate((0.02, 0.09)):
            st = []
            for dz in (-0.012, 0.012):
                ring = []
                for j in range(10):
                    a = math.pi * j / 9
                    ring.append((hx + 0.074 * math.cos(a), 0.03 + (0.130 - 0.025 * i) * math.sin(a) ** 0.8, z + dz))
                st.append(ring)
            s = M.loft(f'BootStrap{i}' + side, st, False, False, False, k.col)
            M.solidify(s, 0.006, 1.0)
            M.apply_modifiers(s)
            k.add(s, 'leather', W.rigid('ankle' + side), 1.0)
            bk = M.tube(f'BootBuckle{i}' + side, [(hx + sx * 0.076, 0.085 - 0.012 * i, z), (hx + sx * 0.088, 0.085 - 0.012 * i, z)], lambda t: (0.014, 0.010), n=4, up=(0, 1, 0), p=6.0)
            M.bevel(bk, 0.002, 1)
            M.apply_modifiers(bk)
            k.add(bk, 'gold', W.rigid('ankle' + side), 1.0)


def build_accessories(k):
    # small gold ring earring (left ear)
    hc = k.hc
    pts = [(-0.252 + 0.012 * math.cos(TAU * i / 10), hc[1] - 0.095 + 0.012 * math.sin(TAU * i / 10), hc[2] - 0.004) for i in range(11)]
    e = M.tube('Earring', pts, lambda t: (0.0028, 0.0028), n=6, up=(1, 0, 0))
    k.add(e, 'gold', W.rigid('head'), 1.0)


# ============================================================================ weapon

def build_greatsword(col):
    """grip at the origin, blade along +Y, flat in X (width) / Z (thickness)."""
    parts = []

    def section(w, t, fuller):
        # 10-point blade section: edge - bevel - flat - fuller groove
        pts = [(w, 0), (w * 0.62, t * 0.62), (w * 0.22, t), (0.0, t * (0.55 if fuller else 1.0)), (-w * 0.22, t),
               (-w * 0.62, t * 0.62), (-w, 0), (-w * 0.62, -t * 0.62), (-w * 0.22, -t), (0.0, -t * (0.55 if fuller else 1.0)),
               (w * 0.22, -t), (w * 0.62, -t * 0.62)]
        return pts
    rings = []
    for y, w, t, f in ((0.135, 0.062, 0.020, False), (0.20, 0.070, 0.019, True), (0.55, 0.072, 0.018, True),
                       (0.95, 0.068, 0.017, True), (1.25, 0.060, 0.015, True), (1.40, 0.048, 0.013, False),
                       (1.50, 0.026, 0.009, False)):
        rings.append([(x, y, z) for x, z in section(w, t, f)])
    blade = M.loft('SwordBlade', rings, True, True, True, None, (0.0, 1.585, 0.0), col, smooth=False)
    M.bevel(blade, 0.0025, 1, D(25))
    M.apply_modifiers(blade)
    M.shade_smooth(blade, False)
    parts.append((blade, 'steel'))

    # crossguard: a swept bar whose wing tips rise and point
    gp = [(-0.27, 0.165, 0.0), (-0.21, 0.135, 0.0), (-0.10, 0.118, 0.0), (0.0, 0.115, 0.0), (0.10, 0.118, 0.0), (0.21, 0.135, 0.0), (0.27, 0.165, 0.0)]
    guard = M.tube('SwordGuard', M.catmull(gp, 3), lambda t: (0.030 * (0.35 + 0.65 * math.sin(math.pi * t) ** 0.5), 0.034 * (0.5 + 0.5 * math.sin(math.pi * t) ** 0.5)),
                   n=8, up=(0, 1, 0), p=3.2)
    M.bevel(guard, 0.003, 1)
    M.apply_modifiers(guard)
    parts.append((guard, 'gold'))
    # gems (front + back) - faceted bicone
    for nm, zs in (('SwordGemF', 1), ('SwordGemB', -1)):
        ring = [(0.030 * math.cos(TAU * i / 8), 0.118 + 0.030 * math.sin(TAU * i / 8), zs * 0.030) for i in range(8)]
        gem = M.loft(nm, [ring], True, True, True, (0.0, 0.118, zs * 0.012), (0.0, 0.118, zs * 0.050), col, smooth=False)
        parts.append((gem, 'gem'))
    # collar between guard and blade
    cr = [M.hring(y, 0.050, 0.026, 8, p=3.0) for y in (0.128, 0.150)]
    collar = M.loft('SwordCollar', cr, True, True, True, None, None, col)
    M.bevel(collar, 0.003, 1)
    M.apply_modifiers(collar)
    parts.append((collar, 'gold'))
    # grip: wrapped leather, ridged
    gr = []
    for i in range(16):
        y = lerp(-0.205, 0.100, i / 15)
        r = 0.032 + 0.0035 * math.cos(i * math.pi)
        gr.append(M.hring(y, r, r, 10))
    grip = M.loft('SwordGrip', gr, True, True, True, None, None, col)
    parts.append((grip, 'wrap'))
    # pommel: faceted gold bulb
    pr = [M.hring(y, r, r, 8, a0=D(22.5)) for y, r in ((-0.205, 0.030), (-0.225, 0.046), (-0.255, 0.050), (-0.282, 0.034))]
    pommel = M.loft('SwordPommel', pr, True, True, True, None, (0.0, -0.298, 0.0), col)
    M.bevel(pommel, 0.003, 1)
    M.apply_modifiers(pommel)
    parts.append((pommel, 'gold'))
    return parts


# ============================================================================ entry

def build(spec, make, eye_img, col):
    mats = materials(make, eye_img)
    k = Kit(spec, col)
    head = build_head(k, mats)
    build_face_parts(k, mats, head)
    build_hair(k, mats)
    build_neck(k)
    build_inner(k)
    build_jacket(k)
    build_sleeves(k)
    build_hands(k)
    build_bracer(k)
    build_pants(k)
    build_belt_gear(k)
    build_harness(k)
    build_legs_gear(k)
    build_boots(k)
    build_accessories(k)
    weapon = build_greatsword(col)
    return k, mats, weapon


META = {
    'id': 'warrior_main',
    'classKey': 'warrior',
    'title': 'Techwear Swordsman',
    'out_glb': 'public/models/characters/warrior/warrior_main.glb',
    'out_blend': 'art/characters/warrior/warrior_main.blend',
    'atlas': 1024,
    'weapon_node': 'weapon_greatsword',
    'lod1_ratio': 0.47, 'lod2_ratio': 0.12,
}
