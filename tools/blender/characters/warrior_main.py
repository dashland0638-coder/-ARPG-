"""剣士・新メイン衣装 v3 (CHARACTER-PIPELINE-001 / CHARACTER-DESIGN-REFINEMENT-001)

Design source: the approved concept sheet art/characters/_concept/main-pattern-sheet-v2.png
(「8 Classes — New Main Outfit Design」 Urban Techwear x Fantasy Gear, panel 剣士 Swordsman:
「バランスに優れた前衛。機動性と防御性を両立したオーバーコートスタイル」). Read from the sheet:

  head    mature face: structured skull / brow / cheekbones / jaw / chin, narrower grey-blue eyes,
          firm brows; messy medium-length brown hair (layered locks over the forehead and one eye,
          covering the ears, tousled tips, a longer nape)
  inner   charcoal high-neck top + a dark cowl wrapped at the neck; a long charcoal tunic to
          mid-thigh, worn under the open coat
  outer   olive-brown oversized overcoat: dropped shoulders, wide long sleeves with deep cuffs,
          open front, long uneven hem (mid-calf at the back), side vents; a short shoulder capelet
          layered over it; the hood worn down on the back
  gear    brown leather belts (steel square buckle, a second slung belt), big hip pouches, long tan
          straps hanging from the belt, a diagonal sword strap across the chest
  bottom  charcoal cropped balloon pants gathered with cuffs at mid-calf
  feet    chunky lace-up boots (tan laces, toe caps, thick soles)
  hands   charcoal fingerless-look gloves with tan wrist wraps, steel bracer (left forearm)
  weapon  the swordsman's greatsword (legacy design; separate node `weapon_greatsword`)
  colour  charcoal / olive gray / leather brown / tan (sheet swatches), muted brass hardware

Everything is generated from the rig spec numbers (5-head body, joints = legacy pivots), so
the same recipe re-targets to the other classes' builds.

Automation vs. hand work (see docs/CHARACTER_PIPELINE.md §制作の自動化と手作業):
  automated here: cages, subdivision, bevel/solidify/shrinkwrap, scripted sculpt passes,
                  UVs, weights, materials, baking, export, validation
  hand pass (Blender UI, optional, on the master .blend): sculpt refinement of the face
                  and cloth folds, weight touch-ups, texture paint accents
"""
import math
import os

from sfchar import model as M
from sfchar import weights as W
from sfchar.model import TAU, lerp, smoothstep

D = math.radians


# ============================================================================ palette
PAL = {
    'skin': 0xf6dac6, 'hair': 0x5a3b26, 'hair_tip': 0x8c5e3a,
    'coat': 0x5d4f39, 'coat2': 0x4a3e2c, 'olive': 0x4b5048, 'olive2': 0x3c403a,
    'inner': 0x2c2c30, 'inner2': 0x38383d, 'pants': 0x2f2f34, 'pants2': 0x3b3b41,
    'trim': 0x26262a, 'trim2': 0x323237,
    'leather': 0x6b4a30, 'leather2': 0x4a3220, 'tan': 0xc4a173, 'tan2': 0xa5845a,
    'glove': 0x2a2828, 'glove2': 0x383433,
    'boot': 0x3b2b21, 'boot2': 0x4f3b2d, 'rubber': 0x2a2725, 'webbing': 0x1f232b, 'webbing2': 0x2c313c,
    'gold': 0xb48d4c, 'gold2': 0x8c6a33, 'steel': 0xc9ced3, 'steel2': 0x9aa3ac,
    'dsteel': 0x5b6672, 'dsteel2': 0x434c57, 'wrap': 0x6a1f1f, 'wrap2': 0x3a0f0f, 'gem': 0x2a6fd6,
    'mouth': 0x9c5048, 'brow': 0x3a2619,
}


def materials(make, eye_img):
    """name -> material (master procedural recipes)"""
    P = PAL
    return {
        'skin': make('M_Skin', 'skin', P['skin'], 0.55, bump=0.05,
                     blush=[((-0.112, 2.200, 0.13), 0.034), ((0.112, 2.200, 0.13), 0.034)]),
        'hair': make('M_Hair', 'hair', P['hair'], 0.5, color2=P['hair_tip'], bump=0.25),
        'brow': make('M_Brow', 'plain', P['brow'], 0.6, bump=0),
        'eye': make('M_Eye', 'eye', 0xffffff, 0.35, image=eye_img, emit=0.3, bump=0),
        'mouth': make('M_Mouth', 'plain', P['mouth'], 0.5, bump=0),
        'coat': make('M_CoatCanvas', 'twill', P['coat'], 0.86, color2=P['coat2'], bump=0.25),
        'olive': make('M_OliveKnit', 'knit', P['olive'], 0.9, color2=P['olive2'], bump=0.35),
        'inner': make('M_InnerTwill', 'twill', P['inner'], 0.85, color2=P['inner2'], bump=0.18),
        'pants': make('M_PantsTwill', 'twill', P['pants'], 0.86, color2=P['pants2'], bump=0.2),
        'trim': make('M_TrimRipstop', 'ripstop', P['trim'], 0.82, color2=P['trim2'], bump=0.25),
        'leather': make('M_LeatherBrown', 'leather', P['leather'], 0.52, color2=P['leather2'], bump=0.4),
        'tan': make('M_LeatherTan', 'leather', P['tan'], 0.6, color2=P['tan2'], bump=0.35),
        'glove': make('M_LeatherGlove', 'leather', P['glove'], 0.5, color2=P['glove2'], bump=0.35),
        'boot': make('M_BootLeather', 'leather', P['boot'], 0.5, color2=P['boot2'], bump=0.4, scale=0.8),
        'rubber': make('M_Rubber', 'rubber', P['rubber'], 0.9, color2=0x34312e, bump=0.3),
        'gold': make('M_Brass', 'metal', P['gold'], 0.38, metal=1.0, color2=P['gold2'], bump=0.12),
        'steel': make('M_Steel', 'steel', P['steel'], 0.28, metal=1.0, color2=P['steel2'], bump=0.08),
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

# Structural head (CHARACTER-DESIGN-REFINEMENT-001). Each cross-section is a polar profile around the
# head axis with its own radius at 8 azimuths (90 = front centre ... 0 = side ... -90 = back centre),
# so the face planes, temples, cheekbones, the jaw corner and the chin are designed separately instead
# of coming from one ellipsoid:
#   t (y = hc + t*R), centre z shift / R, radii / R at HEAD_AZ
HEAD_AZ = (90, 70, 50, 30, 10, -20, -55, -90)
HEAD_SECTIONS = [
    (0.975, 0.00, (0.15, 0.16, 0.18, 0.20, 0.21, 0.22, 0.24, 0.25)),   # crown
    (0.90, 0.00, (0.34, 0.37, 0.41, 0.45, 0.47, 0.50, 0.53, 0.54)),
    (0.76, 0.00, (0.53, 0.57, 0.62, 0.66, 0.68, 0.72, 0.76, 0.77)),
    (0.56, 0.00, (0.68, 0.72, 0.77, 0.80, 0.81, 0.85, 0.90, 0.92)),     # upper forehead
    (0.34, 0.00, (0.76, 0.79, 0.82, 0.82, 0.83, 0.87, 0.95, 0.98)),     # forehead / widest skull at the back
    (0.14, 0.00, (0.80, 0.81, 0.79, 0.78, 0.82, 0.87, 0.96, 1.00)),     # brow line; temples pinch at 30-50
    (-0.04, 0.00, (0.79, 0.82, 0.81, 0.82, 0.85, 0.88, 0.95, 0.98)),    # eye line
    (-0.20, 0.02, (0.79, 0.83, 0.86, 0.87, 0.86, 0.86, 0.90, 0.91)),    # cheekbones (50-30)
    (-0.36, 0.03, (0.80, 0.80, 0.80, 0.79, 0.77, 0.77, 0.79, 0.77)),    # nose base / cheeks
    (-0.50, 0.05, (0.76, 0.74, 0.71, 0.68, 0.66, 0.65, 0.64, 0.58)),    # mouth
    (-0.64, 0.07, (0.71, 0.67, 0.61, 0.57, 0.56, 0.53, 0.46, 0.34)),    # jaw corner (10/-20), nape curves in
    (-0.78, 0.10, (0.64, 0.57, 0.47, 0.38, 0.33, 0.27, 0.20, 0.13)),    # jaw line to the chin
    (-0.90, 0.13, (0.55, 0.46, 0.33, 0.23, 0.17, 0.12, 0.07, 0.04)),    # chin
    (-0.955, 0.15, (0.47, 0.38, 0.25, 0.15, 0.10, 0.07, 0.04, 0.02)),
    (-0.99, 0.17, (0.30, 0.22, 0.13, 0.08, 0.05, 0.03, 0.02, 0.01)),    # under the chin (rounded point)
]


def head_radius(radii, a_deg):
    """Catmull-Rom over the 8 control azimuths of one section (mirror-symmetric, smooth at front/back)"""
    a = max(-90.0, min(90.0, a_deg))
    az = list(HEAD_AZ)
    for i in range(len(az) - 1):
        if az[i] >= a >= az[i + 1]:
            break
    t = (az[i] - a) / (az[i] - az[i + 1])
    r = list(radii)
    p0 = r[i - 1] if i > 0 else r[1]
    p3 = r[i + 2] if i + 2 < len(r) else r[-2]
    p1, p2 = r[i], r[i + 1]
    t2, t3 = t * t, t * t * t
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def build_head(k, mats):
    """Head from designed cross-sections (skull, forehead, temples, cheekbones, cheeks, jaw, chin) +
    a scripted sculpt pass for the forms the sections cannot hold (brow ridge, eye sockets, nose
    bridge / tip / wings, lips, chin pad). Five-head stature: the head height stays headR * 2."""
    R = k.B['headR']
    hc = (0.0, k.P['head'][1], -0.045)
    n = 24
    rings = []
    for t, cs, radii in HEAD_SECTIONS:
        y = hc[1] + t * R
        cz = hc[2] + cs * R
        ring = []
        for i in range(n):
            a = 360.0 * i / n
            ar = a if a <= 90 else (180 - a if a <= 270 else a - 360)    # mirror to the right half
            r = head_radius(radii, ar) * R
            ring.append((hc[0] + r * math.cos(D(a)), y, cz + r * math.sin(D(a))))
        rings.append(ring)
    head = M.loft('Head', rings, True, True, True, None, (0, hc[1] + R * 1.0, hc[2]), k.col)
    M.subsurf(head, 1)
    M.apply_modifiers(head)

    eyeY = hc[1] - 0.050

    def g2(x, y, cx, cy, sx_, sy_):
        return math.exp(-(((x - cx) / sx_) ** 2) - (((y - cy) / sy_) ** 2))

    def face(p):
        x, y, z = p
        dx = dz = 0.0
        if z > hc[2] + 0.06:
            fr = smoothstep(hc[2] + 0.06, hc[2] + 0.17, z)
            ax = abs(x)
            sxn = 1 if x >= 0 else -1
            # brow ridge: a soft shelf over both eyes, strongest above the inner eye
            dz += 0.009 * fr * math.exp(-((y - (hc[1] + 0.022)) / 0.022) ** 2) * smoothstep(0.17, 0.03, ax)
            # glabella dip between the brows -> nose bridge root
            dz -= 0.003 * fr * g2(x, y, 0.0, hc[1] + 0.005, 0.02, 0.018)
            # eye sockets: recess under the brow so the eyes sit in the face (upper lid shadow)
            dz -= 0.012 * fr * g2(ax, y, 0.094, eyeY + 0.01, 0.050, 0.040)
            # nose bridge: narrow ridge from the root to the tip, rising toward the tip
            if hc[1] - 0.125 < y < hc[1] + 0.005:
                u = (hc[1] + 0.005 - y) / 0.130          # 0 root -> 1 tip
                dz += (0.004 + 0.016 * u ** 1.6) * fr * math.exp(-(x / (0.010 + 0.008 * u)) ** 2)
            # nose tip + wings
            dz += 0.010 * fr * g2(x, y, 0.0, hc[1] - 0.118, 0.016, 0.014)
            dz += 0.004 * fr * g2(ax, y, 0.020, hc[1] - 0.124, 0.012, 0.010)
            # philtrum groove and lips
            dz -= 0.002 * fr * g2(x, y, 0.0, hc[1] - 0.150, 0.010, 0.012) * 0.5
            dz += 0.004 * fr * g2(x, y, 0.0, hc[1] - 0.166, 0.030, 0.008)   # upper lip
            dz -= 0.003 * fr * g2(x, y, 0.0, hc[1] - 0.177, 0.034, 0.005)   # mouth line
            dz += 0.003 * fr * g2(x, y, 0.0, hc[1] - 0.188, 0.024, 0.008)   # lower lip
            dz -= 0.003 * fr * g2(x, y, 0.0, hc[1] - 0.203, 0.024, 0.008)   # mentolabial fold
            dz += 0.006 * fr * g2(x, y, 0.0, hc[1] - 0.228, 0.030, 0.014)   # chin pad
            # cheekbone: forward and slightly outward under the outer eye
            cb = g2(ax, y, 0.118, hc[1] - 0.088, 0.040, 0.030)
            dz += 0.005 * fr * cb
            dx += sxn * 0.004 * cb
        # temples: a gentle inward plane behind the brow corners
        tz = smoothstep(hc[2] + 0.18, hc[2] + 0.02, z) * smoothstep(hc[2] - 0.12, hc[2] - 0.0, z)
        if abs(x) > 0.15:
            dx -= (1 if x > 0 else -1) * 0.006 * tz * g2(0, y, 0, hc[1] + 0.035, 1, 0.05)
        return (dx, 0.0, dz)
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
        xi, xo = 0.046, 0.158
        h = 0.090
        rows = []
        uv = []
        for j in range(nv):
            v = j / (nv - 1)
            row = []
            for i in range(nu):
                u = i / (nu - 1)
                top = eyeY + h * (0.40 + 0.18 * math.sin(math.pi * min(1, u * 1.15)) ** 0.6 + 0.10 * u)
                bot = eyeY - h * (0.34 * math.sin(math.pi * u) ** 0.9 + 0.04) + 0.020 * u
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

        # eyebrow: a firm, slightly rising brow close to the eye (a focused, grown-up look)
        path = [(sx * lerp(0.048, 0.162, s_), eyeY + 0.066 + 0.020 * s_ + 0.010 * math.sin(math.pi * min(1, s_ * 1.3)) - 0.016 * s_ ** 3, hc[2] + 0.3)
                for s_ in [i / 7 for i in range(8)]]
        brow = M.tube('Brow' + side, path, lambda t: (0.0085 * (1 - 0.55 * t) + 0.0018, 0.0032), n=6, up=(0, 0, 1))
        M.shrinkwrap(brow, head, 0.004, 'PROJECT')
        M.apply_modifiers(brow)
        k.add(brow, 'brow', W.rigid('head'), 1.5)

        # ear: a cupped plate (helix rim + bowl) on the side of the head, tilted back
        ex, ey, ez = sx * 0.214, hc[1] - 0.072, hc[2] - 0.022
        rows = []
        for ring_i, (sc, out) in enumerate(((1.0, 0.016), (0.62, 0.006), (0.25, 0.002))):
            row = []
            for i in range(14):
                th = TAU * i / 14
                w = 0.020 * (0.75 + 0.25 * math.sin(th))          # wider at the top, narrow lobe
                lz = w * math.cos(th) * sc
                ly = 0.040 * math.sin(th) * sc - 0.004 * (1 - sc)
                tz = lz - 0.18 * ly                                 # tilt back
                row.append((ex + sx * out, ey + ly, ez + tz))
            rows.append(row + row[:1])
        ear = M.panel('Ear' + side, rows, k.col)
        M.solidify(ear, 0.006, -1.0 if sx > 0 else 1.0)
        M.apply_modifiers(ear)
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
    # skull shell: arcs open at the forehead (the bangs cover the opening); reaches down to the nape
    rings = []
    for e, gap in ((-56, 200), (-40, 165), (-22, 128), (-5, 100), (12, 74), (30, 52), (46, 32), (60, 16), (72, 8), (82, 4)):
        a0 = 90 + gap / 2
        a1 = 90 - gap / 2 + 360
        rings.append([ell_point(hc, r, lerp(a0, a1, i / 13), e, 1.075) for i in range(14)])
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

    # Messy medium-length cut (concept v2): layered locks that fall over the forehead and the right
    # eye, cover the ears, tousle outward at the tips and run longer at the nape. Big locks carry the
    # silhouette, small locks break the edges, no single helmet mass.
    def big(name, a0, e0, a1, e1, m1, w=0.100, th=0.028, twist=0.0, bulge=0.05, ease=1.15, curl=0.30):
        return lock(name, a0, e0, a1, e1, 1.075, m1, w, th=th, twist=twist, curl=curl, ease=ease, n_pts=8, bulge=bulge, wexp=0.95)

    def small(name, a0, e0, a1, e1, m1, w=0.050, th=0.016, twist=0.0, bulge=0.03, ease=1.1):
        return lock(name, a0, e0, a1, e1, 1.08, m1, w, th=th, twist=twist, curl=0.2, ease=ease, n_pts=8, bulge=bulge, wexp=1.05)

    # crown: tousled volume from a loose whorl at the back of the crown
    big('Crown_0', 240, 80, 120, 56, 1.26, w=0.110, twist=D(-12), bulge=0.13)
    big('Crown_1', 300, 80, 60, 54, 1.26, w=0.110, twist=D(12), bulge=0.13)
    big('Crown_2', 250, 76, 175, 40, 1.26, w=0.105, twist=D(-8), bulge=0.12)
    big('Crown_3', 290, 76, 5, 40, 1.26, w=0.105, twist=D(8), bulge=0.12)
    small('Tuft_0', 230, 80, 205, 48, 1.34, w=0.060, th=0.020, bulge=0.06, ease=0.9, twist=D(26))
    small('Tuft_1', 310, 80, 335, 50, 1.34, w=0.058, th=0.020, bulge=0.06, ease=0.9, twist=D(-26))
    small('Tuft_2', 100, 76, 70, 50, 1.32, w=0.054, th=0.018, bulge=0.06, ease=0.9, twist=D(-28))
    small('Tuft_3', 160, 74, 190, 36, 1.32, w=0.054, th=0.018, bulge=0.06, ease=0.9, twist=D(24))
    small('Tuft_4', 20, 72, 350, 34, 1.32, w=0.054, th=0.018, bulge=0.06, ease=0.9, twist=D(-24))
    # fringe: long uneven locks over the forehead, heavier on the right eye
    big('Fringe_0', 92, 72, 66, -18, 1.16, w=0.084, th=0.022, twist=D(-16), bulge=0.05, ease=1.1)
    big('Fringe_1', 74, 68, 50, -26, 1.17, w=0.080, th=0.022, twist=D(-22), bulge=0.05, ease=1.1)
    big('Fringe_2', 110, 70, 122, -10, 1.17, w=0.078, th=0.022, twist=D(14), bulge=0.05, ease=1.1)
    big('Fringe_3', 130, 64, 146, -14, 1.18, w=0.074, th=0.020, twist=D(20), bulge=0.04, ease=1.1)
    small('Fringe_4', 84, 64, 82, -30, 1.15, w=0.042, th=0.014, twist=D(-4))
    small('Fringe_5', 100, 66, 104, 0, 1.16, w=0.040, th=0.014, twist=D(8))
    small('Fringe_6', 56, 62, 38, -8, 1.18, w=0.044, th=0.015, twist=D(-18), bulge=0.04)
    # sides: over the ears to the jaw, tips flicking outward
    big('Side_R0', 36, 48, 24, -52, 1.16, w=0.074, th=0.020, twist=D(-8), bulge=0.03, ease=1.05)
    big('Side_R1', 12, 44, -6, -46, 1.26, w=0.080, th=0.022, twist=D(-4), bulge=0.04, ease=1.05)
    big('Side_L0', 144, 48, 156, -54, 1.16, w=0.076, th=0.020, twist=D(8), bulge=0.03, ease=1.05)
    big('Side_L1', 168, 44, 186, -48, 1.26, w=0.080, th=0.022, twist=D(4), bulge=0.04, ease=1.05)
    small('Side_R2', 24, 30, 34, -62, 1.14, w=0.040)
    small('Side_L2', 156, 30, 146, -64, 1.14, w=0.040)
    # back: layered volume over the occiput, tips tousled outward, a longer tapered nape
    for i, a in enumerate((200, 226, 252, 278, 304, 330)):
        big(f'Back_{i}', a, 60, a + (a - 265) * 0.35, -26 + 10 * (i % 2), 1.36 + 0.05 * (i % 2), w=0.100, th=0.028, twist=D((a - 265) * 0.35), bulge=0.10, ease=0.95)
    for i, a in enumerate((232, 258, 284, 310)):
        small(f'Nape_{i}', a, 14, a + (a - 271) * 0.25, -58, 1.24, w=0.060, th=0.018, twist=D((a - 271) * 0.3), bulge=0.04, ease=0.95)

def build_neck(k):
    hc = k.hc
    rings = [M.hring(y, rx, rx * 0.92, 12, cz=-0.03) for y, rx in ((1.93, 0.074), (2.00, 0.064), (2.08, 0.060), (2.16, 0.058))]
    o = M.loft('Neck', rings, True, True, True, None, None, k.col)   # hidden under the muffler
    k.add(o, 'skin', W.neck(), 1.0)


def build_inner(k):
    """charcoal high-neck top + long tunic (to mid-thigh, under the open coat) + a dark olive cowl"""
    rt = []
    for y, rx, rz in ((1.30, 0.200, 0.150), (1.42, 0.190, 0.144), (1.58, 0.196, 0.146), (1.72, 0.208, 0.152), (1.84, 0.202, 0.142), (1.92, 0.15, 0.115)):
        rt.append(M.hring(y, rx, rz, 16, p=2.3, rz_back=rz * 0.95))
    tor = M.loft('InnerTorso', rt, True, True, True, None, None, k.col)
    k.add(tor, 'inner', W.torso(0.4), 0.8)
    # tunic skirt: closed, slightly flared, side slits for the legs (two halves)
    for side in ('L', 'R'):
        tr = []
        for y, rx, rz in ((1.32, 0.204, 0.154), (1.18, 0.214, 0.162), (1.04, 0.226, 0.172), (0.92, 0.236, 0.180)):
            a0, a1 = (92, 268) if side == 'L' else (272, 448)
            tr.append(arc_ring(y, rx, rz, a0, a1, 13, p=2.3))
        t = M.loft('Tunic' + side, tr, False, False, False, k.col)
        M.solidify(t, 0.008, 1.0)
        M.apply_modifiers(t)
        k.add(t, 'inner', W.coat_tail(0.7), 1.0)
    # high neck
    rn = [M.hring(y, rx, rx * 0.92, 14, cz=-0.03) for y, rx in ((1.90, 0.120), (1.96, 0.090), (2.02, 0.082), (2.07, 0.080))]
    hn = M.loft('HighNeck', rn, True, False, False, None, None, k.col)
    k.add(hn, 'inner', W.rigid('waist'), 1.0)
    # cowl: loose dark wrap that sits on the collarbones and climbs the back of the neck
    rc = []
    for y, rx, rz, cz in ((1.90, 0.196, 0.176, -0.026), (1.96, 0.190, 0.172, -0.029), (2.03, 0.164, 0.150, -0.036),
                          (2.09, 0.142, 0.132, -0.044), (2.13, 0.132, 0.122, -0.050)):
        rc.append(M.hring(y, rx, rz, 18, cz=cz))
    cowl = M.loft('Cowl', rc, True, False, False, None, None, k.col)
    M.subsurf(cowl, 1)
    M.apply_modifiers(cowl)
    k.add(cowl, 'olive', W.rigid('waist'), 1.0)


JACKET = [   # overcoat: roomy, hangs from dropped shoulders with its own thickness over the tunic
    (1.22, 0.240, 0.186, 0.182, 0.000),
    (1.30, 0.236, 0.182, 0.178, 0.000),
    (1.42, 0.232, 0.178, 0.174, 0.000),
    (1.56, 0.234, 0.180, 0.172, 0.004),
    (1.68, 0.240, 0.186, 0.174, 0.006),
    (1.78, 0.242, 0.180, 0.172, 0.004),
    (1.86, 0.250, 0.164, 0.166, 0.000),
    (1.92, 0.262, 0.140, 0.156, -0.008),
    (1.965, 0.198, 0.112, 0.130, -0.015),
    (1.995, 0.130, 0.098, 0.112, -0.022),
]


def jacket_gap(y):
    """front opening half-angle (deg): the coat hangs open over the tunic"""
    return 24.0 + 10.0 * smoothstep(1.55, 1.99, y)


def build_jacket(k):
    """olive-brown overcoat (open, long uneven hem, side vents) + shoulder capelet + hood down"""
    rings = []
    for y, rx, rzf, rzb, cz in JACKET:
        g = jacket_gap(y)
        rings.append(arc_ring(y, rx, rzf, 90 + g, 90 - g + 360, 13, cz=cz, rz_back=rzb, p=2.35))
    o = M.loft('JacketBody', rings, False, False, False, k.col)
    M.solidify(o, 0.012, 1.0)
    M.subsurf(o, 1)
    M.apply_modifiers(o)
    k.add(o, 'coat', W.torso(0.5), 1.0)

    # long skirt: four panels (front L/R, back L/R) split by side vents below the hips; the back is
    # longest (mid-calf), the front panels are cut shorter and uneven (left longer than right)
    # oversized: the skirt flares from the hips to a wide hem near the calf (the sheet's A-line overcoat)
    SK = ((1.30, 0.238, 0.184, 0.180), (1.19, 0.258, 0.196, 0.196), (1.07, 0.282, 0.212, 0.216), (0.95, 0.306, 0.228, 0.236),
          (0.83, 0.328, 0.242, 0.254), (0.72, 0.346, 0.254, 0.268), (0.62, 0.360, 0.262, 0.280))
    panels = (('FrontL', 90 + 24, 182, 0.08), ('BackL', 186, 268, 0.0), ('BackR', 272, 354, 0.0), ('FrontR', 358, 360 + 90 - 24, 0.14))
    for nm, a0, a1, lift in panels:
        tr = []
        for y, rx, rz, rzb in SK:
            f = smoothstep(1.24, 0.62, y)
            g_extra = 26.0 * f if nm.startswith('Front') else 0.0
            aa0 = a0 + (g_extra if nm == 'FrontL' else 0.0)
            aa1 = a1 - (g_extra if nm == 'FrontR' else 0.0)
            # vents open below ~1.05: the panels step apart at the sides
            v = 5.0 * smoothstep(1.06, 0.80, y)
            if nm in ('FrontL', 'BackR'):
                aa1 -= v if nm == 'FrontL' else 0.0
                aa0 += v if nm == 'BackR' else 0.0
            if nm in ('BackL', 'FrontR'):
                aa0 += v if nm == 'BackL' else 0.0
                aa1 -= v if nm == 'FrontR' else 0.0
            dyf = (lambda a, y=y, lift=lift: lift * (1.10 - y) / 0.48 * max(0.0, math.sin(a)) ** 0.7) if lift else None
            tr.append(arc_ring(y, rx, rz, aa0, aa1, 12, rz_back=rzb, p=2.3, dy=dyf))
        t = M.loft('Coat' + nm, tr, False, False, False, k.col)
        M.solidify(t, 0.011, 1.0)
        M.apply_modifiers(t)
        k.add(t, 'coat', W.coat_tail(0.55), 1.0)

    # front facing: dark trim along both opening edges, collar to waist
    for side, sx in (('L', -1), ('R', 1)):
        pts = []
        for i in range(10):
            y = lerp(1.24, 1.97, i / 9)
            ring = [r for r in JACKET if r[0] <= y][-1]
            a = D(90 - sx * jacket_gap(y))
            pts.append((ring[1] * M.se(math.cos(a), 2.35), y, ring[2] * M.se(math.sin(a), 2.35) + ring[4]))
        pl = M.tube('Facing' + side, pts, lambda t: (0.022, 0.006), n=6, up=(0, 0, 1))
        M.shrinkwrap(pl, o, 0.006)
        M.apply_modifiers(pl)
        k.add(pl, 'trim', W.torso(0.5), 1.0)

    # standing collar, open at the front (sits over the cowl)
    rc = []
    for y, rx, rz in ((1.975, 0.190, 0.160), (2.03, 0.188, 0.160), (2.085, 0.196, 0.168)):
        rc.append(arc_ring(y, rx, rz, 90 + 40, 90 - 40 + 360, 15, cz=-0.035, p=2.2))
    col = M.loft('CoatCollar', rc, False, False, False, k.col)
    M.solidify(col, 0.010, 1.0)
    M.apply_modifiers(col)
    k.add(col, 'coat', W.rigid('waist'), 1.0)

    # shoulder capelet: covers the shoulders and the upper arms, open at the front, ragged hem
    hr = []
    rows = ((2.06, 0.210, 0.184, 132, 408), (2.00, 0.300, 0.232, 128, 412), (1.93, 0.376, 0.258, 124, 416),
            (1.84, 0.414, 0.274, 120, 420), (1.74, 0.430, 0.286, 118, 422), (1.64, 0.438, 0.296, 116, 424))
    for y, rx, rz, a0, a1 in rows:
        ring = arc_ring(y, rx, rz, a0, a1, 25, cz=-0.01, p=2.3)
        f = smoothstep(1.98, 1.64, y)
        out = []
        for i, (px, py, pz) in enumerate(ring):
            a = D(lerp(a0, a1, i / 24))
            rip = 1.0 + f * (0.035 * math.sin(8 * a) + 0.018 * math.sin(15 * a + 0.7))
            hem = f * (0.030 * math.sin(11 * a + 0.4) + 0.05 * max(0.0, math.sin(a)))   # front cut a little higher
            out.append((px * rip, py + hem, (pz + 0.01) * rip - 0.01))
        hr.append(out)
    cape = M.loft('Capelet', hr, False, False, False, k.col)
    M.solidify(cape, 0.010, 1.0)
    M.apply_modifiers(cape)
    k.add(cape, 'coat', W.torso(0.95), 1.0)

    # hood worn down: a pointed hood lying on the capelet at the back
    hr = []
    for y, rx, rz in ((2.10, 0.160, 0.200), (2.05, 0.220, 0.262), (1.98, 0.250, 0.296), (1.90, 0.246, 0.310),
                      (1.82, 0.212, 0.312), (1.74, 0.160, 0.306), (1.67, 0.090, 0.298), (1.62, 0.024, 0.290)):
        hr.append(arc_ring(y, rx, rz, 198, 342, 15, cz=-0.01, p=2.0))
    hood = M.loft('HoodDown', hr, False, False, False, k.col)
    M.solidify(hood, 0.012, 1.0)
    M.apply_modifiers(hood)
    k.add(hood, 'coat', W.torso(0.9), 1.0)
    # brass grommet at the hood point (the sheet's small back accent)
    c = (0.0, 1.70, -0.312)
    ring = [(c[0] + 0.012 * math.cos(TAU * i / 10), c[1] + 0.012 * math.sin(TAU * i / 10), c[2]) for i in range(11)]
    gm = M.tube('HoodGrommet', ring, lambda t: (0.003, 0.003), n=6, up=(0, 0, 1))
    k.add(gm, 'gold', W.torso(0.9), 1.0)


def build_sleeves(k):
    for side, sx in (('L', -1), ('R', 1)):
        sh = k.P['shoulder' + side]
        el = k.P['elbow' + side]
        x = sh[0]
        prof = [  # y, rx (side-to-side), rz (front-back), inward shift — dropped shoulder, room at the
                  # elbow for the bend, widening into a deep cuff over the glove
            (sh[1] + 0.060, 0.034, 0.044, 0.050),
            (sh[1] + 0.046, 0.072, 0.080, 0.030),
            (sh[1] + 0.012, 0.108, 0.106, 0.010),
            (sh[1] - 0.080, 0.114, 0.110, 0.0),
            (sh[1] - 0.220, 0.110, 0.106, 0.0),
            (el[1] + 0.02, 0.112, 0.108, 0.0),
            (el[1] - 0.08, 0.118, 0.114, 0.0),
            (el[1] - 0.20, 0.126, 0.120, 0.0),
            (el[1] - 0.30, 0.134, 0.126, 0.0),
        ]
        rings = [M.hring(y, rx, rz, 10, cx=x - sx * dx, cz=0.0) for (y, rx, rz, dx) in prof]
        o = M.loft('Sleeve' + side, rings, True, True, False, None, None, k.col)
        M.subsurf(o, 1)
        M.apply_modifiers(o)
        k.add(o, 'coat', W.arm(), 1.0)
        # cuff strap (webbing) + bicep band (ripstop)
        for nm, y, r, h, mat in (('Cuff', el[1] - 0.27, 0.140, 0.036, 'coat'), ('Band', el[1] - 0.21, 0.130, 0.010, 'tan')):
            rr = [M.hring(y + dy, r, r, 12, cx=x) for dy in (-h, h)]
            b = M.loft(nm + side, rr, True, False, False, None, None, k.col)
            M.solidify(b, 0.006, 1.0)
            M.bevel(b, 0.002, 1)
            M.apply_modifiers(b)
            k.add(b, mat, W.arm(cap_to_waist=0.0), 1.0)
        snap = M.tube('CuffSnap' + side, [(x + sx * 0.0, el[1] - 0.21, 0.132), (x, el[1] - 0.21, 0.142)], lambda t: (0.012, 0.012), n=8, up=(0, 1, 0))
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
        gr = [M.hring(wy + dy, r, r * 0.95, 10, cx=x) for dy, r in ((0.10, 0.066), (0.05, 0.062), (0.0, 0.056), (-0.012, 0.050))]
        gc = M.loft('Gauntlet' + side, gr, True, False, False, None, None, k.col)
        k.add(gc, 'glove', W.rigid('elbow' + side), 1.0)
        wr = [M.hring(wy + 0.025 + dy, 0.060, 0.057, 10, cx=x) for dy in (-0.016, 0.016)]
        wrap = M.loft('WristWrap' + side, wr, True, False, False, None, None, k.col)
        M.solidify(wrap, 0.005, 1.0)
        M.apply_modifiers(wrap)
        k.add(wrap, 'tan', W.rigid('elbow' + side), 1.0)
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
        # cropped balloon pants: the seat and thigh follow the body, the leg balloons from the thigh to
        # below the knee (front knee room, calf room behind), then gathers into a cuff at mid-calf
        prof = ((hipY + 0.02, 0.132, 0.138, 0.006, 0.004), (hipY - 0.12, 0.150, 0.146, 0.0, 0.012), (hipY - 0.30, 0.166, 0.158, 0.004, 0.022),
                (kn + 0.08, 0.202, 0.186, 0.010, 0.036), (kn - 0.05, 0.218, 0.198, 0.014, 0.042), (kn - 0.14, 0.208, 0.190, 0.006, 0.034),
                (0.475, 0.176, 0.166, -0.004, 0.020), (0.45, 0.120, 0.116, -0.004, 0.006), (0.435, 0.096, 0.094, 0.0, 0.0))
        rr = [M.hring(y, rx, rz, 11, cx=hx + sx * dx, cz=cz) for y, rx, rz, cz, dx in prof]
        leg = M.loft('PantsLeg' + side, rr, True, False, True, None, None, k.col)
        M.subsurf(leg, 1)
        M.apply_modifiers(leg)
        k.add(leg, 'pants', W.leg(), 1.0)
        # cargo pocket on the outer thigh (box + flap)
        cy = hipY - 0.34        # side cargo pocket on the outer thigh
        pp = []
        for j in range(4):
            y = lerp(cy - 0.09, cy + 0.09, j / 3)
            pp.append(arc_ring(y, 0.174, 0.166, -40 if sx > 0 else 180 - 40, 40 if sx > 0 else 180 + 40, 6, cx=hx + sx * 0.024))
        pk = M.panel('CargoPocket' + side, pp, k.col)
        M.solidify(pk, 0.016, 1.0)
        M.bevel(pk, 0.003, 1)
        M.apply_modifiers(pk)
        k.add(pk, 'pants', W.leg(False), 1.0)
        fl = [arc_ring(cy + 0.095 + dy, 0.186, 0.176, -42 if sx > 0 else 138, 42 if sx > 0 else 222, 6, cx=hx + sx * 0.024) for dy in (0.0, -0.04)]
        flap = M.panel('PocketFlap' + side, fl, k.col)
        M.solidify(flap, 0.006, 1.0)
        M.bevel(flap, 0.002, 1)
        M.apply_modifiers(flap)
        k.add(flap, 'leather', W.leg(False), 1.0)


def build_belt_gear(k):
    """structural belts over the tunic: main belt (steel square buckle), a second belt slung lower,
    big pouches on the left hip, a pouch at the back right, long tan straps hanging down the front"""
    y = k.P['waist'][1] - 0.01
    rr = [M.hring(y + dy, 0.214, 0.164, 24, p=2.35) for dy in (-0.030, 0.030)]
    belt = M.loft('Belt', rr, True, False, False, None, None, k.col)
    M.solidify(belt, 0.012, 1.0)
    M.bevel(belt, 0.003, 1)
    M.apply_modifiers(belt)
    k.add(belt, 'leather', W.rigid('root'), 1.0)
    bz = 0.168
    fr = [M.hring(y + dy, 0.048, 0.012, 4, cz=bz, p=8.0, a0=D(45)) for dy in (-0.042, 0.042)]
    buckle = M.loft('BeltBuckle', fr, True, True, True, None, None, k.col)
    M.solidify(buckle, 0.006, 1.0)
    M.bevel(buckle, 0.004, 2, D(30))
    M.apply_modifiers(buckle)
    k.add(buckle, 'steel', W.rigid('root'), 1.0)
    # second belt, slung low and tilted (higher on the right hip)
    rr = []
    for dy in (-0.022, 0.022):
        ring = M.hring(0.0, 0.232, 0.180, 24, p=2.35)
        rr.append([(px, y - 0.12 + dy + 0.06 * (px / 0.232), pz) for px, _, pz in ring])
    belt2 = M.loft('SlungBelt', rr, True, False, False, None, None, k.col)
    M.solidify(belt2, 0.010, 1.0)
    M.bevel(belt2, 0.003, 1)
    M.apply_modifiers(belt2)
    k.add(belt2, 'leather', W.rigid('root'), 1.0)
    b2 = M.tube('SlungBuckle', [(-0.10, y - 0.175, 0.188), (-0.10, y - 0.175, 0.206)], lambda t: (0.022, 0.020), n=4, up=(0, 1, 0), p=6.0)
    M.bevel(b2, 0.003, 1)
    M.apply_modifiers(b2)
    k.add(b2, 'gold', W.rigid('root'), 1.0)

    def pouch(name, cx, cy, cz, w, h, d, yaw, mat='leather'):
        c, s_ = math.cos(yaw), math.sin(yaw)
        rings = []
        for j in range(4):
            yy = cy + lerp(-h / 2, h / 2, j / 3)
            ww = w * (0.92 + 0.08 * math.sin(math.pi * j / 3))
            ring = M.hring(yy, ww, d, 8, p=4.0, a0=D(22.5))
            rings.append([(cx + px * c + pz * s_, py, cz - px * s_ + pz * c) for px, py, pz in ring])
        o = M.loft(name, rings, True, True, True, None, None, k.col)
        M.bevel(o, 0.006, 2, D(30))
        M.apply_modifiers(o)
        k.add(o, mat, W.rigid('root'), 1.0)
        fy = cy + h / 2 - 0.012
        fl = [[(cx + px * c + pz * s_, py, cz - px * s_ + pz * c) for px, py, pz in M.hring(yy, w * 1.06, d * 1.10, 8, p=4.0, a0=D(22.5))] for yy in (fy, fy - 0.040)]
        fo = M.loft(name + 'Flap', fl, True, True, False, None, None, k.col)
        M.solidify(fo, 0.004, 1.0)
        M.apply_modifiers(fo)
        k.add(fo, mat, W.rigid('root'), 1.0)
        snap = M.tube(name + 'Snap', [(cx + d * 1.1 * s_, fy - 0.03, cz + d * 1.1 * c), (cx + d * 1.25 * s_, fy - 0.03, cz + d * 1.25 * c)], lambda t: (0.008, 0.008), n=8)
        k.add(snap, 'gold', W.rigid('root'), 1.0)

    pouch('PouchL0', -0.165, y - 0.10, 0.150, 0.050, 0.100, 0.034, D(38))
    pouch('PouchL1', -0.225, y - 0.115, 0.060, 0.044, 0.090, 0.032, D(70))
    pouch('PouchBack', 0.09, y - 0.08, -0.196, 0.056, 0.080, 0.030, D(180 - 15))
    # long tan straps hanging from the belt (they swing with the coat skirt)
    for i, (x, ln) in enumerate(((-0.06, 0.52), (0.07, 0.44), (0.14, 0.36))):
        z0 = 0.178 - 0.25 * abs(x)
        path = [(x, y - 0.02, z0 + 0.012), (x + 0.004, y - 0.20, z0 + 0.016), (x + 0.008, y - ln, z0 + 0.012)]
        st = M.tube(f'HangStrap{i}', M.catmull(path, 3), lambda t: (0.017, 0.0045), n=6, up=(0, 0, 1))
        k.add(st, 'tan', W.coat_tail(0.7), 1.0)
        tip = M.tube(f'HangTip{i}', [(x + 0.008, y - ln + 0.03, z0 + 0.014), (x + 0.008, y - ln + 0.005, z0 + 0.014)], lambda t: (0.019, 0.006), n=4, up=(0, 0, 1), p=6.0)
        k.add(tip, 'gold', W.coat_tail(0.7), 1.0)


def build_harness(k):
    """diagonal sword-harness strap: right shoulder -> left hip, around the back"""
    jb = k.parts['InnerTorso']['obj']
    pts = []
    tilt = D(38)
    cy = 1.62
    for i in range(29):
        a = TAU * i / 28
        # ellipse around the torso in a tilted plane (rotated about the Z axis)
        x0, z0 = 0.24 * math.cos(a), 0.18 * math.sin(a)
        y = cy + x0 * math.tan(tilt)
        pts.append((x0, y, z0))
    strap = M.tube('Harness', pts, lambda t: (0.0045, 0.019), n=6, up=(0, 1, 0), cap0=False, cap1=False, p=3.0)
    M.shrinkwrap(strap, jb, 0.008)
    M.apply_modifiers(strap)
    k.add(strap, 'tan', W.torso(0.35), 1.0)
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
    """pant cuffs gathered at mid-calf + the lower leg (dark sock) between the cuff and the boot"""
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        cr = [M.hring(0.425 + dy, 0.100, 0.098, 14, cx=hx) for dy in (-0.020, 0.020)]
        cuff = M.loft('PantCuff' + side, cr, True, False, False, None, None, k.col)
        M.solidify(cuff, 0.008, 1.0)
        M.subsurf(cuff, 1)
        M.apply_modifiers(cuff)
        k.add(cuff, 'pants', W.leg(False), 1.0)
        sr = [M.hring(y, r, r, 12, cx=hx, cz=cz) for y, r, cz in ((0.44, 0.088, 0.0), (0.39, 0.084, -0.004), (0.33, 0.076, -0.002))]
        sock = M.loft('Sock' + side, sr, True, False, False, None, None, k.col)
        k.add(sock, 'inner', W.leg(False), 1.0)


def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        # shaft (ankle up into the gaiter)
        # chunky trekking boot: tall padded shaft with a folded cuff
        # chunky lace-up boot: padded collar, roomy shaft over the ankle
        sr = [M.hring(y, r, r * 1.06, 14, cx=hx, cz=-0.01) for y, r in ((0.36, 0.106), (0.345, 0.112), (0.32, 0.108), (0.24, 0.104), (0.15, 0.100), (0.10, 0.096))]
        shaft = M.loft('BootShaft' + side, sr, True, False, False, None, None, k.col)
        M.subsurf(shaft, 1)
        M.apply_modifiers(shaft)
        k.add(shaft, 'boot', W.shin_to_foot(), 1.0)
        # foot: sections along +Z (heel -> toe) in the XY plane
        secs = []
        for z, w, top, bot in ((-0.115, 0.050, 0.10, 0.03), (-0.085, 0.082, 0.17, 0.025), (-0.02, 0.090, 0.17, 0.025),
                               (0.06, 0.092, 0.145, 0.025), (0.14, 0.090, 0.110, 0.025), (0.20, 0.080, 0.092, 0.026), (0.245, 0.054, 0.072, 0.03)):
            ring = []
            for i in range(14):
                a = TAU * i / 14
                c, s = math.cos(a), math.sin(a)
                cy = (top + bot) / 2
                hh = (top - bot) / 2
                ring.append((hx + w * M.se(c, 2.6), cy + hh * M.se(s, 2.4), z))
            secs.append(ring)
        foot = M.loft('BootFoot' + side, secs, True, True, True, None, None, k.col)
        k.add(foot, 'boot', W.shin_to_foot(), 1.0)
        # rubber sole (slightly larger outline, thick)
        so = []
        for y in (0.0, 0.040):
            ring = []
            for i in range(16):
                a = TAU * i / 16
                c, s = math.cos(a), math.sin(a)
                zc = 0.06
                ring.append((hx + 0.098 * M.se(c, 2.4), y, zc + (0.198 if s > 0 else 0.188) * M.se(s, 2.2)))
            so.append(ring)
        sole = M.loft('BootSole' + side, so, True, True, True, None, None, k.col)
        M.bevel(sole, 0.004, 1)
        M.apply_modifiers(sole)
        k.add(sole, 'rubber', W.rigid('ankle' + side), 1.0)
        # light gray rubber toe cap
        tc = []
        for z, w, top in ((0.15, 0.094, 0.105), (0.20, 0.084, 0.090), (0.24, 0.062, 0.076), (0.257, 0.034, 0.062)):
            tc.append(arc_ring(z, w + 0.003, top - 0.035, 0, 180, 9, p=2.4))
        tc = [[(hx + px, 0.03 + pz, zz) for px, zz, pz in ring] for ring in tc]
        toe = M.loft('BootToe' + side, tc, False, False, False, k.col)
        M.solidify(toe, 0.006, 1.0)
        M.apply_modifiers(toe)
        k.add(toe, 'leather', W.rigid('ankle' + side), 1.0)
        # laces: tan zig-zag up the front of the shaft and the instep
        lp = []
        for q in range(9):
            yy = lerp(0.12, 0.33, q / 8)
            zz = 0.080 + 0.026 * (1 - smoothstep(0.12, 0.22, yy)) + 0.020 * smoothstep(0.20, 0.33, yy) * 0
            lp.append((hx + (0.030 if q % 2 else -0.030), yy, (0.104 if yy > 0.2 else 0.11) + (0.03 if yy < 0.17 else 0.0)))
        laces = M.tube('Laces' + side, lp, lambda t: (0.0045, 0.0045), n=5, up=(0, 0, 1))
        M.shrinkwrap(laces, shaft, 0.004)
        M.apply_modifiers(laces)
        k.add(laces, 'tan', W.shin_to_foot(), 1.0)
        # instep straps with gold buckles
        for i, z in enumerate((0.02, 0.09)):
            st = []
            for dz in (-0.012, 0.012):
                ring = []
                for j in range(10):
                    a = math.pi * j / 9
                    ring.append((hx + 0.098 * math.cos(a), 0.035 + (0.150 - 0.025 * i) * math.sin(a) ** 0.8, z + dz))
                st.append(ring)
            s = M.loft(f'BootStrap{i}' + side, st, False, False, False, k.col)
            M.solidify(s, 0.006, 1.0)
            M.apply_modifiers(s)
            k.add(s, 'leather', W.rigid('ankle' + side), 1.0)
            bk = M.tube(f'BootBuckle{i}' + side, [(hx + sx * 0.100, 0.100 - 0.012 * i, z), (hx + sx * 0.112, 0.100 - 0.012 * i, z)], lambda t: (0.014, 0.010), n=4, up=(0, 1, 0), p=6.0)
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
    if os.environ.get('SF_HEAD_ONLY'):        # design review: the bare head (no hair / costume)
        build_neck(k)
        return k, mats, build_greatsword(col)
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
    'title': 'Overcoat Swordsman',
    'out_glb': 'public/models/characters/warrior/warrior_main.glb',
    'out_blend': 'art/characters/warrior/warrior_main.blend',
    'atlas': 1024,
    'weapon_node': 'weapon_greatsword',
    'lod1_ratio': 0.40,
    'eye': {'iris_top': 0x1c262e, 'iris_mid': 0x3c5160, 'iris_low': 0x8fa3ad, 'rim': 0x0f1418}, 'lod2_ratio': 0.12,
}
