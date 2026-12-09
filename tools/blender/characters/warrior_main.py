"""剣士・新メイン衣装 (CHARACTER-PIPELINE-001)

Design source: the approved concept sheet art/characters/_concept/main-pattern-sheet.png
(「現代ファッション×職業装備 — リメイク衣装ライン(メインパターン)」, panel デザイン詳細：剣士).
Theme: everyday street/tech fashion fused with the swordsman's class gear. Read from the sheet:

  hair    big spiky medium-brown hair built from separate 3-D spikes (crown spikes up/back,
          pointed bangs over the forehead, side spikes framing the face); no hat
  accent  red muffler wrapped thick around the neck + red hood/short cape on the upper back
  outer   oversized off-white tech jacket, hip length, worn open; dark trims and rolled dark
          cuffs; brown leather shoulder patches with gold studs
  inner   charcoal functional shirt with a gold zip, visible in the open front
  gear    brown leather belt with a large gold buckle, a second slung belt, pouches, a leather
          sword strap across the back, two hanging belt straps on the thighs
  bottom  charcoal balloon cargo pants (very roomy thighs, big flapped side pockets), gathered
          into the boots
  feet    chunky trekking boots: dark leather, gold-buckled straps, light gray toe caps/soles
  hands   dark-brown leather gauntlet gloves, steel bracer (left forearm)
  weapon  broad straight greatsword, gold guard (the legacy greatsword design, separate node
          `weapon_greatsword`: grip at the origin, blade +Y)
  colour  base charcoal ~60% / sub brown leather ~25% / accent red ~10% / gold ~5%,
          plus the off-white jacket as the light mass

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
    'skin': 0xf9dcc8, 'hair': 0x7a4a2a, 'hair_tip': 0xb27c48,
    'cream': 0xe9e2d3, 'cream2': 0xd2c8b5, 'trim': 0x2f3037, 'trim2': 0x3d3e46,
    'inner': 0x2c2d33, 'inner2': 0x393a42, 'pants': 0x413d42, 'pants2': 0x4f4a50,
    'red': 0xa8302b, 'red2': 0x7c211f,
    'leather': 0x6a4128, 'leather2': 0x47291a, 'glove': 0x4a3122, 'glove2': 0x5e4030,
    'boot': 0x3e3330, 'boot2': 0x55463f, 'rubber': 0x8a857e, 'webbing': 0x1f232b, 'webbing2': 0x2c313c,
    'gold': 0xc9a04c, 'gold2': 0x9c7432, 'steel': 0xd8dce0, 'steel2': 0xaab2bb,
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
        'jacket': make('M_JacketTwill', 'twill', P['cream'], 0.8, color2=P['cream2'], bump=0.18),
        'trim': make('M_TrimRipstop', 'ripstop', P['trim'], 0.82, color2=P['trim2'], bump=0.25),
        'inner': make('M_InnerKnit', 'knit', P['inner'], 0.88, color2=P['inner2'], bump=0.3),
        'pants': make('M_PantsTwill', 'twill', P['pants'], 0.86, color2=P['pants2'], bump=0.2),
        'scarf': make('M_ScarfKnit', 'knit', P['red'], 0.9, color2=P['red2'], bump=0.45),
        'cape': make('M_CapeTwill', 'twill', P['red'], 0.8, color2=P['red2'], bump=0.15),
        'leather': make('M_LeatherBrown', 'leather', P['leather'], 0.52, color2=P['leather2'], bump=0.4),
        'glove': make('M_LeatherGlove', 'leather', P['glove'], 0.5, color2=P['glove2'], bump=0.35),
        'boot': make('M_BootLeather', 'leather', P['boot'], 0.5, color2=P['boot2'], bump=0.4, scale=0.8),
        'rubber': make('M_Rubber', 'rubber', P['rubber'], 0.9, color2=0x86817a, bump=0.3),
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
    """big spiky hair (concept sheet): a skull shell + separate 3-D spikes. Each spike is a
    thick leaf-section strand that leaves the shell and tapers to a point, so the silhouette
    reads as many spikes from the front, the side, the back and the top-down game camera."""
    hc = (k.hc[0], k.hc[1] + 0.012, k.hc[2])
    R = k.R
    r = (R * 1.0, R * 1.03, R * 0.86, R * 1.02)
    # skull shell: arcs open at the forehead (the bangs cover the opening)
    rings = []
    for e, gap in ((-40, 165), (-22, 128), (-5, 100), (12, 74), (30, 52), (46, 32), (60, 16), (72, 8), (82, 4)):
        a0 = 90 + gap / 2
        a1 = 90 - gap / 2 + 360
        rings.append([ell_point(hc, r, lerp(a0, a1, i / 15), e, 1.075) for i in range(16)])
    cap = M.loft('HairCap', rings, False, False, False, k.col)
    top = ell_point(hc, r, 90, 90, 1.075)
    M.subsurf(cap, 1)
    M.apply_modifiers(cap)
    k.add(cap, 'hair', W.rigid('head'), 1.0)
    crown_rings = [[ell_point(hc, r, a, e, 1.08) for a in [i * 360 / 12 for i in range(12)]] for e in (76, 84)]
    crown = M.loft('HairCrown', crown_rings, True, False, True, None, top, k.col)
    M.subsurf(crown, 1)
    M.apply_modifiers(crown)
    k.add(crown, 'hair', W.rigid('head'), 1.0)

    def lock(name, a0, e0, a1, e1, m0, m1, w, th=0.012, twist=0.0, curl=0.25, ease=1.6, n_pts=10, bulge=0.0, wexp=0.85):
        pts = []
        for i in range(n_pts):
            s_ = i / (n_pts - 1)
            a = lerp(a0, a1, s_)
            e = lerp(e0, e1, s_ ** ease)
            mul = lerp(m0, m1, s_ ** 1.4) + bulge * math.sin(math.pi * s_)
            pts.append(ell_point(hc, r, a, e, mul))
        mid = pts[len(pts) // 3]
        up = (mid[0] - hc[0], mid[1] - hc[1], mid[2] - hc[2])
        o = M.strand(name, pts, lambda t: w * (1 - t) ** wexp * (0.8 + 0.4 * math.sin(math.pi * min(1, t * 1.4))) + 0.0015,
                     lambda t: th * (1 - t) ** 0.6 + 0.001, n=6, up=up, twist=twist, curl=curl, col=k.col, tip_extra=0.014)
        k.add(o, 'hair', W.rigid('head'), 1.0)
        return o

    def spike(name, a0, e0, a1, e1, m1, w=0.150, th=0.050, twist=0.0, n_pts=8):
        # a spike: leaves the shell steeply (ease < 1) and ends in a sharp point
        return lock(name, a0, e0, a1, e1, 1.06, m1, w, th=th, twist=twist, curl=0.15, ease=0.75, n_pts=n_pts, bulge=0.03, wexp=1.05)

    # crown spikes: up and back, fanning out (the big silhouette)
    spike('Top_F', 92, 84, 98, 66, 1.95, w=0.175)
    spike('Top_FR', 55, 80, 38, 58, 1.93)
    spike('Top_FL', 128, 80, 145, 58, 1.92)
    spike('Top_B', 270, 82, 270, 50, 2.03, w=0.180)
    spike('Top_BR', 318, 78, 330, 44, 1.99)
    spike('Top_BL', 222, 78, 210, 44, 1.99)
    spike('Top_R', 5, 70, -8, 30, 1.87)
    spike('Top_L', 175, 70, 188, 30, 1.87)
    spike('Mid_BR', 345, 62, 352, 18, 1.48, w=0.110)
    spike('Mid_BL', 195, 62, 188, 18, 1.48, w=0.110)
    # back spikes: down and out over the nape
    for i, (a, e1, m1) in enumerate(((240, -22, 1.40), (270, -32, 1.36), (300, -22, 1.40), (215, -8, 1.42), (325, -8, 1.42),
                                     (255, 8, 1.48), (285, 8, 1.48))):
        spike(f'Back_{i}', a, 42 if e1 < 0 else 58, a + (a - 270) * 0.15, e1, m1, w=0.115, th=0.038)
    # pointed bangs over the forehead (centre split slightly to the right)
    lock('Bang_C',  92, 64,  86, 0,   1.07, 1.18, 0.084, th=0.026, twist=D(8), curl=0.15, ease=1.3, wexp=1.1)
    lock('Bang_R1', 72, 60,  60, -6,  1.07, 1.20, 0.084, th=0.026, twist=D(-14), curl=0.15, ease=1.3, wexp=1.1)
    lock('Bang_L1', 110, 62, 122, -2, 1.07, 1.20, 0.084, th=0.026, twist=D(14), curl=0.15, ease=1.3, wexp=1.1)
    lock('Bang_R2', 50, 52,  36, -22, 1.07, 1.24, 0.080, th=0.026, twist=D(-20), curl=0.15, ease=1.2, wexp=1.1)
    lock('Bang_L2', 130, 52, 144, -20, 1.07, 1.24, 0.080, th=0.026, twist=D(20), curl=0.15, ease=1.2, wexp=1.1)
    lock('Bang_Up', 100, 70, 112, 40, 1.07, 1.36, 0.050, th=0.018, twist=D(10), curl=0.1, ease=0.8, wexp=1.1)
    # side spikes framing the face, past the jaw
    lock('Side_R1', 30, 30,  20, -64, 1.07, 1.16, 0.050, th=0.016, twist=D(-10), ease=1.2, wexp=1.1)
    lock('Side_L1', 150, 30, 160, -62, 1.07, 1.16, 0.050, th=0.016, twist=D(10), ease=1.2, wexp=1.1)
    lock('Side_R2', 8, 26,  -6, -44, 1.07, 1.26, 0.060, th=0.020, twist=D(-6), ease=1.0, wexp=1.1)
    lock('Side_L2', 172, 26, 186, -42, 1.07, 1.26, 0.060, th=0.020, twist=D(6), ease=1.0, wexp=1.1)


def build_neck(k):
    hc = k.hc
    rings = [M.hring(y, rx, rx * 0.92, 12, cz=-0.03) for y, rx in ((1.93, 0.074), (2.00, 0.064), (2.08, 0.060), (2.16, 0.058))]
    o = M.loft('Neck', rings, True, True, True, None, None, k.col)   # hidden under the muffler
    k.add(o, 'skin', W.neck(), 1.0)


def build_inner(k):
    """charcoal functional shirt (seen in the open jacket front, gold zip) + the red muffler
    wrapped thick around the neck (concept: マフラー・フード, the 10% red accent)"""
    rt = []
    for y, rx, rz in ((1.30, 0.200, 0.150), (1.40, 0.192, 0.145), (1.58, 0.196, 0.146), (1.72, 0.208, 0.152), (1.84, 0.202, 0.142), (1.92, 0.15, 0.115)):
        rt.append(M.hring(y, rx, rz, 16, p=2.3, rz_back=rz * 0.95))
    tor = M.loft('InnerTorso', rt, True, True, True, None, None, k.col)
    k.add(tor, 'inner', W.torso(0.4), 0.8)
    zp = [(0.0, lerp(1.34, 1.86, i / 8), 0.17) for i in range(9)]
    zipper = M.tube('InnerZip', zp, lambda t: (0.006, 0.0035), n=6, up=(0, 0, 1))
    M.shrinkwrap(zipper, tor, 0.004)
    M.apply_modifiers(zipper)
    k.add(zipper, 'gold', W.torso(0.3), 1.0)
    # muffler: three puffy wraps stacked up the neck, the top one sitting under the jaw
    rn = []
    for y, rx, rz, cz in ((1.89, 0.165, 0.150, -0.030), (1.925, 0.178, 0.160, -0.028), (1.96, 0.164, 0.150, -0.026),
                          (1.985, 0.172, 0.156, -0.026), (2.02, 0.156, 0.142, -0.028), (2.045, 0.160, 0.144, -0.032),
                          (2.072, 0.140, 0.126, -0.036), (2.088, 0.118, 0.106, -0.038)):
        rn.append(M.hring(y, rx, rz, 16, cz=cz))
    muff = M.loft('Muffler', rn, True, False, False, None, None, k.col)
    M.subsurf(muff, 1)
    M.apply_modifiers(muff)
    k.add(muff, 'scarf', W.rigid('waist'), 1.0)
    # the short end hangs at the front left of the chest
    path = [(-0.08, 1.92, 0.15), (-0.10, 1.84, 0.19), (-0.105, 1.74, 0.20), (-0.10, 1.66, 0.20)]
    tail = M.tube('MufflerEnd', M.catmull(path, 3), lambda t: (0.050 - 0.008 * t, 0.014), n=8, up=(0, 0, 1), p=2.6)
    k.add(tail, 'scarf', W.torso(0.5), 1.0)


JACKET = [   # oversized: a boxy, roomy body that hangs straight from the shoulders
    (1.22, 0.236, 0.182, 0.178, 0.000),
    (1.30, 0.232, 0.178, 0.174, 0.000),
    (1.42, 0.228, 0.174, 0.170, 0.000),
    (1.56, 0.230, 0.174, 0.168, 0.004),
    (1.68, 0.236, 0.180, 0.170, 0.006),
    (1.78, 0.236, 0.174, 0.168, 0.004),
    (1.86, 0.242, 0.160, 0.162, 0.000),
    (1.92, 0.252, 0.138, 0.152, -0.008),
    (1.965, 0.198, 0.112, 0.130, -0.015),
    (1.995, 0.130, 0.098, 0.112, -0.022),
]


def jacket_gap(y):
    """front opening half-angle (deg): worn open, wider toward the collar"""
    return 20.0 + 12.0 * smoothstep(1.55, 1.99, y)


def build_jacket(k):
    """oversized off-white tech jacket, hip length, worn open over the charcoal shirt"""
    rings = []
    for y, rx, rzf, rzb, cz in JACKET:
        g = jacket_gap(y)
        rings.append(arc_ring(y, rx, rzf, 90 + g, 90 - g + 360, 17, cz=cz, rz_back=rzb, p=2.35))
    o = M.loft('JacketBody', rings, False, False, False, k.col)
    M.solidify(o, 0.012, 1.0)
    M.subsurf(o, 1)
    M.apply_modifiers(o)
    k.add(o, 'jacket', W.torso(0.5), 1.0)

    # skirt: hip length (the hem at the top of the thighs), slight A-line flare
    SK = ((1.30, 0.232, 0.178, 0.174), (1.20, 0.240, 0.184, 0.180), (1.10, 0.250, 0.192, 0.188), (1.02, 0.258, 0.198, 0.196))
    for side in ('L', 'R'):
        tr = []
        for y, rx, rz, rzb in SK:
            g = 20.0 + 6.0 * smoothstep(1.24, 1.02, y)
            a0, a1 = (90 + g, 268) if side == 'L' else (272, 90 - g + 360)
            tr.append(arc_ring(y, rx, rz, a0, a1, 13, rz_back=rzb, p=2.3))
        t = M.loft('JacketTail' + side, tr, False, False, False, k.col)
        M.solidify(t, 0.011, 1.0)
        M.subsurf(t, 1)
        M.apply_modifiers(t)
        k.add(t, 'jacket', W.coat_tail(0.5), 1.0)
        # dark hem band
        y, rx, rz, rzb = SK[-1]
        a0, a1 = (90 + 26, 268) if side == 'L' else (272, 90 - 26 + 360)
        hb = [arc_ring(y + dy, rx + 0.006, rz + 0.006, a0, a1, 13, rz_back=rzb + 0.006, p=2.3) for dy in (-0.004, 0.036)]
        hbo = M.loft('JacketHem' + side, hb, False, False, False, k.col)
        M.solidify(hbo, 0.006, 1.0)
        M.apply_modifiers(hbo)
        k.add(hbo, 'trim', W.coat_tail(0.5), 1.0)

    # dark front plackets along both opening edges, collar to hem
    for side, sx in (('L', -1), ('R', 1)):
        pts = []
        for i in range(12):
            y = lerp(1.02, 1.96, i / 11)
            ring = [r for r in JACKET if r[0] <= max(y, JACKET[0][0])][-1]
            if y < 1.22:
                rx, rz = lerp(0.258, 0.236, (y - 1.02) / 0.20), lerp(0.198, 0.182, (y - 1.02) / 0.20)
                g = 20.0 + 6.0 * smoothstep(1.24, 1.02, y)
            else:
                rx, rz, g = ring[1], ring[2], jacket_gap(y)
            a = D(90 - sx * g)
            pts.append((rx * M.se(math.cos(a), 2.35), y, rz * M.se(math.sin(a), 2.35) + ring[4]))
        pl = M.tube('Placket' + side, pts, lambda t: (0.020, 0.006), n=6, up=(0, 0, 1))
        M.shrinkwrap(pl, o, 0.006)
        M.apply_modifiers(pl)
        k.add(pl, 'trim', W.torso(0.5), 1.0)

    # stand collar, open at the front (mostly under the muffler)
    rc = []
    for y, rx, rz in ((1.975, 0.150, 0.120), (2.02, 0.140, 0.118), (2.06, 0.142, 0.124)):
        rc.append(arc_ring(y, rx, rz, 90 + 36, 90 - 36 + 360, 13, cz=-0.03, p=2.2))
    col = M.loft('JacketCollar', rc, False, False, False, k.col)
    M.solidify(col, 0.010, 1.0)
    M.apply_modifiers(col)
    k.add(col, 'jacket', W.rigid('waist'), 1.0)

    # red capelet (the muffler's hood/cape part): drapes over both shoulders and the upper
    # back close to the jacket, flaring a little toward a soft hem at the shoulder blades
    hr = []
    for y, rx, rz, a0, a1 in ((2.065, 0.170, 0.150, 150, 390), (2.02, 0.232, 0.190, 156, 384), (1.97, 0.276, 0.205, 164, 376),
                              (1.91, 0.296, 0.210, 172, 368), (1.84, 0.300, 0.214, 180, 360), (1.77, 0.298, 0.220, 186, 354),
                              (1.70, 0.290, 0.226, 192, 348), (1.63, 0.280, 0.232, 196, 344)):
        ring = arc_ring(y, rx, rz, a0, a1, 21, cz=-0.006, p=2.2,
                        dy=lambda a, y=y: (0.035 * math.cos(a) ** 2 if y < 1.66 else 0.0))
        # cloth folds: radial ripples that open up toward the hem; the centre back dips (hood point)
        f = smoothstep(2.03, 1.63, y)
        out = []
        for i, (px, py, pz) in enumerate(ring):
            a = D(lerp(a0, a1, i / 20))
            rip = 1.0 + f * (0.045 * math.sin(7 * a) + 0.02 * math.sin(13 * a + 1.0))
            dip = -0.07 * f * max(0.0, -math.sin(a)) ** 6
            out.append((px * rip, py + dip, (pz + 0.006) * rip - 0.006))
        hr.append(out)
    hood = M.loft('Cape', hr, False, False, False, k.col)
    M.solidify(hood, 0.010, 1.0)
    M.apply_modifiers(hood)
    k.add(hood, 'cape', W.torso(0.9), 1.0)

    # brown leather shoulder patches with gold studs (the jacket's class-gear layer)
    for side, sx in (('L', -1), ('R', 1)):
        pr = []
        for zi in range(6):
            v = zi / 5
            ang = lerp(D(55), D(-35), v)
            row = []
            for i in range(5):
                u = i / 4
                x = sx * lerp(0.13, 0.27, u)
                yb = lerp(1.985, 1.94, u)
                row.append((x, yb - 0.11 * (1 - math.cos(ang)), 0.18 * math.sin(ang) - 0.01))
            pr.append(row)
        patch = M.panel('ShoulderPatch' + side, pr, k.col)
        M.shrinkwrap(patch, o, 0.004)
        M.solidify(patch, 0.007, 1.0)
        M.bevel(patch, 0.002, 1)
        M.apply_modifiers(patch)
        k.add(patch, 'leather', W.torso(0.6), 1.0)
        for j, (x, y) in enumerate(((sx * 0.16, 1.93), (sx * 0.23, 1.90))):
            st = M.tube(f'Stud{j}' + side, [(x, y, 0.15), (x, y, 0.19)], lambda t: (0.010, 0.010), n=6, up=(0, 1, 0))
            M.shrinkwrap(st, patch, 0.004)
            M.apply_modifiers(st)
            k.add(st, 'gold', W.torso(0.6), 1.0)

    # chest pocket (right chest, dark ripstop with a gold snap)
    pr = []
    for j in range(4):
        y = lerp(1.60, 1.72, j / 3)
        pr.append([(lerp(0.09, 0.19, i / 4), y, 0.26) for i in range(5)])
    pocket = M.panel('ChestPocket', pr, k.col)
    M.shrinkwrap(pocket, o, 0.006, 'PROJECT')
    M.solidify(pocket, 0.012, 1.0)
    M.bevel(pocket, 0.003, 1)
    M.apply_modifiers(pocket)
    k.add(pocket, 'trim', W.torso(0.2), 1.0)


def build_sleeves(k):
    for side, sx in (('L', -1), ('R', 1)):
        sh = k.P['shoulder' + side]
        el = k.P['elbow' + side]
        x = sh[0]
        prof = [  # y, rx (side-to-side), rz (front-back), inward shift — oversized, dropped shoulder
            (sh[1] + 0.060, 0.032, 0.042, 0.050),
            (sh[1] + 0.048, 0.068, 0.076, 0.030),
            (sh[1] + 0.016, 0.098, 0.098, 0.010),
            (sh[1] - 0.060, 0.104, 0.102, 0.0),
            (sh[1] - 0.200, 0.100, 0.098, 0.0),
            (el[1] + 0.03, 0.096, 0.094, 0.0),
            (el[1] - 0.05, 0.094, 0.093, 0.0),
            (el[1] - 0.16, 0.092, 0.090, 0.0),
            (el[1] - 0.22, 0.090, 0.088, 0.0),
        ]
        rings = [M.hring(y, rx, rz, 10, cx=x - sx * dx, cz=0.0) for (y, rx, rz, dx) in prof]
        o = M.loft('Sleeve' + side, rings, True, True, False, None, None, k.col)
        M.subsurf(o, 1)
        M.apply_modifiers(o)
        k.add(o, 'jacket', W.arm(), 1.0)
        # cuff strap (webbing) + bicep band (ripstop)
        for nm, y, r, h, mat in (('Cuff', el[1] - 0.24, 0.098, 0.034, 'trim'), ('Band', sh[1] - 0.15, 0.108, 0.016, 'leather')):
            rr = [M.hring(y + dy, r, r, 12, cx=x) for dy in (-h, h)]
            b = M.loft(nm + side, rr, True, False, False, None, None, k.col)
            M.solidify(b, 0.006, 1.0)
            M.bevel(b, 0.002, 1)
            M.apply_modifiers(b)
            k.add(b, mat, W.arm(cap_to_waist=0.0), 1.0)
        snap = M.tube('CuffSnap' + side, [(x + sx * 0.0, el[1] - 0.24, 0.100), (x, el[1] - 0.24, 0.110)], lambda t: (0.012, 0.012), n=8, up=(0, 1, 0))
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
        # gauntlet cuff: flared leather cuff from the wrist up the forearm (into the sleeve)
        gr = [M.hring(wy + dy, r, r * 0.95, 10, cx=x) for dy, r in ((0.12, 0.072), (0.06, 0.068), (0.0, 0.060), (-0.012, 0.052))]
        gc = M.loft('Gauntlet' + side, gr, True, False, False, None, None, k.col)
        k.add(gc, 'glove', W.rigid('elbow' + side), 1.0)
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
        # balloon cargo pants: very roomy from the thigh to below the knee, gathered into the boots
        prof = ((hipY + 0.02, 0.134, 0.140, 0.006, 0.004), (hipY - 0.12, 0.158, 0.152, 0.0, 0.016), (hipY - 0.30, 0.172, 0.164, 0.0, 0.026),
                (kn + 0.08, 0.180, 0.170, 0.006, 0.030), (kn - 0.05, 0.182, 0.172, 0.010, 0.030), (kn - 0.15, 0.168, 0.160, 0.006, 0.024),
                (0.46, 0.138, 0.132, 0.0, 0.012), (0.425, 0.114, 0.110, 0.0, 0.004), (0.405, 0.102, 0.100, 0.0, 0.0))
        rr = [M.hring(y, rx, rz, 12, cx=hx + sx * dx, cz=cz) for y, rx, rz, cz, dx in prof]
        leg = M.loft('PantsLeg' + side, rr, True, False, True, None, None, k.col)
        M.subsurf(leg, 1)
        M.apply_modifiers(leg)
        k.add(leg, 'pants', W.leg(), 1.0)
        # cargo pocket on the outer thigh (box + flap)
        cy = hipY - 0.36        # big side cargo pocket on the outer thigh
        pp = []
        for j in range(4):
            y = lerp(cy - 0.09, cy + 0.09, j / 3)
            pp.append(arc_ring(y, 0.188, 0.180, -40 if sx > 0 else 180 - 40, 40 if sx > 0 else 180 + 40, 6, cx=hx + sx * 0.026))
        pk = M.panel('CargoPocket' + side, pp, k.col)
        M.solidify(pk, 0.016, 1.0)
        M.bevel(pk, 0.003, 1)
        M.apply_modifiers(pk)
        k.add(pk, 'pants', W.leg(False), 1.0)
        fl = [arc_ring(cy + 0.095 + dy, 0.200, 0.192, -42 if sx > 0 else 138, 42 if sx > 0 else 222, 6, cx=hx + sx * 0.026) for dy in (0.0, -0.04)]
        flap = M.panel('PocketFlap' + side, fl, k.col)
        M.solidify(flap, 0.006, 1.0)
        M.bevel(flap, 0.002, 1)
        M.apply_modifiers(flap)
        k.add(flap, 'leather', W.leg(False), 1.0)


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
    fr = [M.hring(y + dy, 0.052, 0.012, 4, cz=bz, p=8.0, a0=D(45)) for dy in (-0.040, 0.040)]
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

    pouch('PouchR', 0.262, y - 0.085, 0.035, 0.048, 0.090, 0.034, D(-80))
    pouch('PouchBack', -0.07, y - 0.075, -0.205, 0.060, 0.080, 0.030, D(180 + 15))
    # second belt slung low across the hips (higher on the right), over the jacket hem
    rr = []
    for dy in (-0.022, 0.022):
        ring = M.hring(0.0, 0.262, 0.204, 24, p=2.35)
        rr.append([(px, y - 0.13 + dy + 0.07 * (px / 0.262), pz) for px, _, pz in ring])
    belt2 = M.loft('SlungBelt', rr, True, False, False, None, None, k.col)
    M.solidify(belt2, 0.010, 1.0)
    M.bevel(belt2, 0.003, 1)
    M.apply_modifiers(belt2)
    k.add(belt2, 'leather', W.rigid('root'), 1.0)
    b2 = M.tube('SlungBuckle', [(-0.13, y - 0.20, 0.215), (-0.13, y - 0.20, 0.235)], lambda t: (0.026, 0.022), n=4, up=(0, 1, 0), p=6.0)
    M.bevel(b2, 0.003, 1)
    M.apply_modifiers(b2)
    k.add(b2, 'gold', W.rigid('root'), 1.0)
    # two straps hanging from the belt down the front of the thighs, gold tips
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        path = [(hx + sx * 0.02, y - 0.04, 0.215), (hx + sx * 0.03, y - 0.20, 0.205), (hx + sx * 0.035, y - 0.38, 0.190)]
        st = M.tube('HangStrap' + side, M.catmull(path, 3), lambda t: (0.017, 0.005), n=6, up=(0, 0, 1))
        k.add(st, 'leather', W.leg(), 1.0)
        tip = M.tube('HangTip' + side, [(hx + sx * 0.035, y - 0.36, 0.192), (hx + sx * 0.036, y - 0.40, 0.188)], lambda t: (0.019, 0.007), n=4, up=(0, 0, 1), p=6.0)
        k.add(tip, 'gold', W.leg(), 1.0)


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
    k.add(strap, 'leather', W.torso(0.35), 1.0)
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
    """knee straps cinching the balloon pants (cargo detail)"""
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        kn = k.P['knee' + side][1]
        st = [M.hring(kn - 0.15 + dy, 0.172, 0.164, 14, cx=hx + sx * 0.024) for dy in (-0.012, 0.012)]
        s = M.loft('KneeStrap' + side, st, True, False, False, None, None, k.col)
        M.solidify(s, 0.006, 1.0)
        M.apply_modifiers(s)
        k.add(s, 'leather', W.leg(False), 1.0)


def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        # shaft (ankle up into the gaiter)
        # chunky trekking boot: tall padded shaft with a folded cuff
        sr = [M.hring(y, r, r * 1.06, 14, cx=hx, cz=-0.01) for y, r in ((0.44, 0.112), (0.42, 0.116), (0.38, 0.110), (0.26, 0.102), (0.15, 0.094), (0.10, 0.088))]
        shaft = M.loft('BootShaft' + side, sr, True, False, False, None, None, k.col)
        M.subsurf(shaft, 1)
        M.apply_modifiers(shaft)
        k.add(shaft, 'boot', W.shin_to_foot(), 1.0)
        # foot: sections along +Z (heel -> toe) in the XY plane
        secs = []
        for z, w, top, bot in ((-0.115, 0.050, 0.10, 0.03), (-0.085, 0.074, 0.16, 0.025), (-0.02, 0.080, 0.16, 0.025),
                               (0.06, 0.082, 0.135, 0.025), (0.14, 0.080, 0.100, 0.025), (0.20, 0.072, 0.085, 0.026), (0.24, 0.048, 0.068, 0.03)):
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
        for y in (0.0, 0.040):
            ring = []
            for i in range(16):
                a = TAU * i / 16
                c, s = math.cos(a), math.sin(a)
                zc = 0.06
                ring.append((hx + 0.088 * M.se(c, 2.4), y, zc + (0.192 if s > 0 else 0.186) * M.se(s, 2.2)))
            so.append(ring)
        sole = M.loft('BootSole' + side, so, True, True, True, None, None, k.col)
        M.bevel(sole, 0.004, 1)
        M.apply_modifiers(sole)
        k.add(sole, 'rubber', W.rigid('ankle' + side), 1.0)
        # light gray rubber toe cap
        tc = []
        for z, w, top in ((0.15, 0.084, 0.095), (0.20, 0.076, 0.082), (0.235, 0.056, 0.070), (0.252, 0.030, 0.058)):
            tc.append(arc_ring(z, w + 0.003, top - 0.035, 0, 180, 9, p=2.4))
        tc = [[(hx + px, 0.03 + pz, zz) for px, zz, pz in ring] for ring in tc]
        toe = M.loft('BootToe' + side, tc, False, False, False, k.col)
        M.solidify(toe, 0.006, 1.0)
        M.apply_modifiers(toe)
        k.add(toe, 'rubber', W.rigid('ankle' + side), 1.0)
        # shaft strap with a gold buckle
        ss = [M.hring(0.32 + dy, 0.110, 0.116, 14, cx=hx, cz=-0.01) for dy in (-0.014, 0.014)]
        sst = M.loft('ShaftStrap' + side, ss, True, False, False, None, None, k.col)
        M.solidify(sst, 0.006, 1.0)
        M.apply_modifiers(sst)
        k.add(sst, 'leather', W.shin_to_foot(), 1.0)
        sb = M.tube('ShaftBuckle' + side, [(hx + sx * 0.108, 0.32, 0.02), (hx + sx * 0.122, 0.32, 0.02)], lambda t: (0.018, 0.014), n=4, up=(0, 1, 0), p=6.0)
        k.add(sb, 'gold', W.shin_to_foot(), 1.0)
        # instep straps with gold buckles
        for i, z in enumerate((0.02, 0.09)):
            st = []
            for dz in (-0.012, 0.012):
                ring = []
                for j in range(10):
                    a = math.pi * j / 9
                    ring.append((hx + 0.088 * math.cos(a), 0.035 + (0.140 - 0.025 * i) * math.sin(a) ** 0.8, z + dz))
                st.append(ring)
            s = M.loft(f'BootStrap{i}' + side, st, False, False, False, k.col)
            M.solidify(s, 0.006, 1.0)
            M.apply_modifiers(s)
            k.add(s, 'leather', W.rigid('ankle' + side), 1.0)
            bk = M.tube(f'BootBuckle{i}' + side, [(hx + sx * 0.090, 0.095 - 0.012 * i, z), (hx + sx * 0.102, 0.095 - 0.012 * i, z)], lambda t: (0.014, 0.010), n=4, up=(0, 1, 0), p=6.0)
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
