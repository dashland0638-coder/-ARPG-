"""剣士・新メイン衣装 (CHARACTER-PIPELINE-001 / CHARACTER-DESIGN-REFINEMENT-001 / CHARACTER-CLOTHING-REBUILD-001)

Design: "Urban Techwear x Fantasy Adventurer" (CHARACTER-CLOTHING-REBUILD-001, on top of the concept
sheet art/characters/_concept/main-pattern-sheet-v2.png). The clothing was rebuilt from the garment
structure up: an oversized hip-length shell jacket (deep body, dropped shoulders, full sleeves, two-way
zip, funnel collar, hood down), a left half mantle with a pauldron, a fitted tech inner with a greige
under-layer, wide cropped pants, a sword harness / hip rig, greige socks and heavy tech boots.
Palette: dark olive / charcoal / dark brown / greige / gunmetal / antique brass. The head and hair
(structural head sections, messy layered cut) are kept from CHARACTER-DESIGN-REFINEMENT-001.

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
from sfchar import headsdf as HS
from sfchar.model import TAU, lerp, smoothstep

D = math.radians


# ============================================================================ palette
PAL = {
    # CHARACTER-CLOTHING-REBUILD-001: dark olive (main) / charcoal (sub) / dark brown / greige accent /
    # dull gunmetal hardware / a little antique brass. Each material has its own value and saturation.
    'skin': 0xf0cdb6, 'hair': 0x5a3b26, 'hair_tip': 0x8c5e3a, 'mouth': 0x9c5048, 'brow': 0x3a2619,
    'olive': 0x50543a, 'olive_b': 0x40432f, 'olive2': 0x3c3f2e, 'olive2_b': 0x2f3124,
    'charcoal': 0x2d2e31, 'charcoal_b': 0x3a3b3f, 'ripstop': 0x37393b, 'ripstop_b': 0x2a2b2d,
    'pants': 0x45474b, 'pants_b': 0x515357, 'pants2': 0x3a3b3f, 'pants2_b': 0x46474b,
    'greige': 0xa69d8b, 'greige_b': 0x8d8472,
    'brown': 0x4c3626, 'brown_b': 0x352418, 'waxed': 0x3f2e22, 'waxed_b': 0x2e2118,
    'glove': 0x262525, 'glove_b': 0x353232, 'boot': 0x3a2a1f, 'boot_b': 0x4b3829, 'rubber': 0x232220,
    'gunmetal': 0x575c62, 'gunmetal_b': 0x3d4146, 'brass': 0x8f7646, 'brass_b': 0x6b5631,
    # greatsword (legacy design, unchanged)
    'gold': 0xb48d4c, 'gold2': 0x8c6a33, 'steel': 0xc9ced3, 'steel2': 0x9aa3ac,
    'wrap': 0x6a1f1f, 'wrap2': 0x3a0f0f, 'gem': 0x2a6fd6,
}


def materials(make, eye_img):
    """name -> material (master procedural recipes; baked into one atlas)"""
    P = PAL
    return {
        'skin': make('M_Skin', 'skin', P['skin'], 0.55, bump=0.05,
                     blush=[((-0.112, 2.200, 0.13), 0.034), ((0.112, 2.200, 0.13), 0.034)]),
        'hair': make('M_Hair', 'hair', P['hair'], 0.5, color2=P['hair_tip'], bump=0.25),
        'brow': make('M_Brow', 'plain', P['brow'], 0.6, bump=0),
        'eye': make('M_Eye', 'eye', 0xffffff, 0.35, image=eye_img, emit=0.3, bump=0),
        'mouth': make('M_Mouth', 'plain', P['mouth'], 0.5, bump=0),
        'olive': make('M_OliveShell', 'twill', P['olive'], 0.78, color2=P['olive_b'], bump=0.22),
        'olive2': make('M_OliveRipstop', 'ripstop', P['olive2'], 0.82, color2=P['olive2_b'], bump=0.28),
        'charcoal': make('M_CharcoalKnit', 'knit', P['charcoal'], 0.9, color2=P['charcoal_b'], bump=0.3),
        'ripstop': make('M_CharcoalRipstop', 'ripstop', P['ripstop'], 0.7, color2=P['ripstop_b'], bump=0.3),
        'pants': make('M_PantsTwill', 'twill', P['pants'], 0.86, color2=P['pants_b'], bump=0.24),
        'pants2': make('M_PantsCuff', 'twill', P['pants2'], 0.86, color2=P['pants2_b'], bump=0.24),
        'greige': make('M_GreigeRib', 'knit', P['greige'], 0.92, color2=P['greige_b'], bump=0.35),
        'brown': make('M_LeatherBrown', 'leather', P['brown'], 0.5, color2=P['brown_b'], bump=0.4),
        'waxed': make('M_WaxedCanvas', 'twill', P['waxed'], 0.55, color2=P['waxed_b'], bump=0.3, scale=1.4),
        'glove': make('M_LeatherGlove', 'leather', P['glove'], 0.48, color2=P['glove_b'], bump=0.35),
        'boot': make('M_BootLeather', 'leather', P['boot'], 0.48, color2=P['boot_b'], bump=0.4, scale=0.8),
        'rubber': make('M_Rubber', 'rubber', P['rubber'], 0.9, color2=0x2e2c29, bump=0.3),
        'gunmetal': make('M_Gunmetal', 'metal', P['gunmetal'], 0.42, metal=0.9, color2=P['gunmetal_b'], bump=0.1),
        'brass': make('M_AntiqueBrass', 'metal', P['brass'], 0.45, metal=1.0, color2=P['brass_b'], bump=0.12),
        'gold': make('M_SwordGold', 'metal', P['gold'], 0.38, metal=1.0, color2=P['gold2'], bump=0.12),
        'steel': make('M_Steel', 'steel', P['steel'], 0.28, metal=1.0, color2=P['steel2'], bump=0.08),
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

# Head (Human Decision 2 = A): sculpted from anatomical volumes and retopologised onto a clean
# quad cube-sphere (sfchar.headsdf). (centre, radii) ellipsoids / (a, b, ra, rb) round cones, metres,
# relative to the head centre, x right (mirrored), y up, z forward. Five-head stature: top +0.252,
# chin bottom -0.252 (head height = headR * 2).
HEAD_DESIGN = {   # CHARACTER-FACE-REBUILD-003: stylized human face (full cheeks, rounded chin, eyes set in sockets)
    'cranium':      ((0.0, 0.034, -0.014), (0.184, 0.218, 0.202)),
    'parietal_plane': 0.174,                                                   # flat skull sides
    'occipital_plane': 0.186,                                                  # back of the skull (z > -0.186)
    'forehead':     ((0.0, 0.058, 0.068), (0.154, 0.136, 0.144)),
    'midface':      ((0.0, -0.068, 0.062), (0.180, 0.124, 0.152)),
    'cheekbone':    ((0.118, -0.054, 0.136), (0.058, 0.032, 0.054)),
    'cheek':        ((0.096, -0.120, 0.118), (0.074, 0.070, 0.082)),           # full cheek: cheekbone -> mouth -> jaw
    'cheek_k':      0.07,
    'ramus':        ((0.140, -0.060, -0.020), (0.122, -0.160, 0.016), 0.030, 0.030),
    'mandible':     ((0.122, -0.160, 0.016), (0.044, -0.222, 0.150), 0.030, 0.030),
    'muzzle':       ((0.0, -0.152, 0.124), (0.084, 0.058, 0.082)),
    'chin':         ((0.0, -0.214, 0.160), (0.056, 0.038, 0.042)),            # rounded, some width
    'brow':         ((0.0, 0.004, 0.184), (0.134, 0.014, 0.150), 0.016, 0.012),
    'nose_bridge':  ((0.0, -0.016, 0.190), (0.0, -0.100, 0.224), 0.007, 0.010),
    'nose_tip':     ((0.0, -0.108, 0.228), (0.019, 0.016, 0.016)),            # round, slightly upturned
    'nose_wing':    ((0.019, -0.119, 0.213), (0.012, 0.010, 0.011)),
    'nostril':      ((0.010, -0.124, 0.222), (0.005, 0.003, 0.005)),
    'upper_lip':    ((0.0, -0.164, 0.207), (0.030, 0.010, 0.011)),
    'cupid':        ((0.009, -0.160, 0.211), (0.010, 0.006, 0.006)),
    'philtrum':     ((0.0, -0.146, 0.218), (0.005, 0.010, 0.004)),
    'lower_lip':    ((0.0, -0.188, 0.203), (0.026, 0.011, 0.012)),
    'eye_socket':   ((0.098, -0.046, 0.236), (0.064, 0.040, 0.034)),
    'eyeball':      ((0.100, -0.048, 0.112), (0.075, 0.062, 0.092)),           # dome the painted eye wraps on, set back under the brow
    'mouth_corner': ((0.036, -0.176, 0.198), (0.008, 0.008, 0.008)),
    'under_nose':   ((0.0, -0.132, 0.216), (0.012, 0.005, 0.006)),
}

# CHARACTER-FACE-REBUILD-003, variant D (adopted): an ordered sculpt stack (sfchar.headsdf.stack_sdf).
# Blocked in like a sculpt: cranium -> face mask -> cheekbone / buccal masses -> the jaw line and the
# under-jaw are TRIMMED by planes (one clean surface from the cheekbone to a chin with width, no lumps)
# -> chin pad, brow, nasion, nose, lips, mouth corners -> eye sockets with an eyeball dome set back.
def _jaw_cut(x0,y0,x1,y1):
    # half-space beyond the line (x0,y0)-(x1,y1) in the xy plane (outward = +x,-y side)
    dx,dy=x1-x0,y1-y0; n=(-dy,dx,0.0)
    if n[0]<0: n=(dy,-dx,0.0)
    L=math.hypot(n[0],n[1]); n=(n[0]/L,n[1]/L,0.0)
    return (n, n[0]*x0+n[1]*y0)
def _under_jaw_cut(y0,z0,y1,z1):
    # under-jaw half-space beyond the line in the yz plane (outward = -y side)
    dy,dz=y1-y0,z1-z0; n=(0.0,-dz,dy)
    if n[1]>0: n=(0.0,dz,-dy)
    L=math.hypot(n[1],n[2]); n=(0.0,n[1]/L,n[2]/L)
    return (n, n[1]*y0+n[2]*z0)

HEAD_STACK = [   # name, op, primitive, args, blend k, mirrored

 ('cranium','add','ellipsoid',((0,.030,-.006),(.180,.216,.188)),0,False),
 ('parietal','cut','plane',((1,0,0),.172),.035,True),
 ('occiput','cut','plane',((0,0,-1),.172),.05,False),
 ('forehead','add','ellipsoid',((0,.050,.060),(.152,.140,.148)),.05,False),
 ('face_mask','add','ellipsoid',((0,-.070,.052),(.170,.168,.160)),.06,False),
 ('cheekbone','add','ellipsoid',((.120,-.052,.122),(.058,.034,.060)),.04,True),
 ('cheek','add','ellipsoid',((.094,-.118,.112),(.070,.062,.082)),.07,True),
 ('cheek_apple','add','ellipsoid',((.084,-.100,.150),(.048,.040,.054)),.05,True),   # the round cheek under the eye
 ('muzzle','add','ellipsoid',((0,-.152,.132),(.076,.050,.088)),.05,False),
 ('jaw_line','cut','plane',_jaw_cut(.172,-.100,.070,-.234),.055,True),
 ('under_jaw','cut','plane',_under_jaw_cut(-.240,.152,-.196,-.040),.04,False),
 ('chin','add','ellipsoid',((0,-.212,.170),(.060,.030,.040)),.045,False),
 ('brow','add','cone',((0,.004,.180),(.132,.010,.140),.018,.012),.03,True),
 ('nasion','sub','ellipsoid',((0,-.022,.222),(.022,.016,.014)),.012,False),
 ('nose_bridge','add','cone',((0,-.040,.198),(0,-.090,.226),.005,.010),.016,False),
 ('nose_tip','add','ellipsoid',((0,-.098,.230),(.021,.018,.019)),.012,False),
 ('nose_wing','add','ellipsoid',((.019,-.108,.218),(.012,.010,.011)),.010,True),
 ('nostril','sub','ellipsoid',((.010,-.114,.228),(.005,.003,.005)),.004,True),
 ('under_nose','sub','ellipsoid',((0,-.124,.224),(.012,.005,.006)),.008,False),
 ('upper_lip','add','ellipsoid',((0,-.155,.212),(.028,.009,.012)),.012,False),
 ('lower_lip','add','ellipsoid',((0,-.178,.207),(.024,.010,.012)),.012,False),
 ('mouth_corner','sub','ellipsoid',((.034,-.166,.202),(.008,.008,.008)),.008,True),
 ('eye_socket','sub','ellipsoid',((.098,-.046,.236),(.064,.040,.034)),.022,True),
 ('eyeball','add','ellipsoid',((.100,-.048,.116),(.068,.060,.090)),.004,True),
]

# CHARACTER-FACE-REBUILD-003 Round 2, variant E (adopted): a new base, not the old volume set.
# Rounder, lower skull with a full back; an angled face plane (brow ridge forward, deep nasion, upper lip
# ahead of the lower lip, chin set back); the jaw is trimmed by CURVED contours -- a U-shaped front
# outline (x, y) and an under-jaw curve in profile (z, y) that turns up into the neck -- so the cheek
# turns into the jaw with no straight edge; cheek apple forward under the eye; eyes deep in the socket.
HEAD_STACK_E = [   # name, op, primitive, args, blend k, mirrored

 # base: a rounder, lower skull with a fuller back (not an egg)
 ('cranium','add','ellipsoid',((0,.045,-.030),(.186,.200,.188)),0,False),
 ('crown_back','add','ellipsoid',((0,.090,-.060),(.150,.130,.130)),.05,False),
 ('parietal','cut','plane',((1,0,0),.182),.05,True),
 ('occiput','cut','plane',((0,0,-1),.186),.05,False),
 # face plane, angled in profile: forehead forward, brow ridge, deep nasion
 ('forehead','add','ellipsoid',((0,.060,.070),(.150,.130,.142)),.05,False),
 ('face_mask','add','ellipsoid',((0,-.075,.040),(.168,.165,.168)),.06,False),
 ('brow_ridge','add','ellipsoid',((0,.012,.150),(.150,.032,.074)),.035,False),
 ('cheekbone','add','ellipsoid',((.128,-.068,.110),(.050,.036,.068)),.04,True),
 ('cheek_apple','add','ellipsoid',((.080,-.096,.160),(.046,.036,.050)),.045,True),
 ('cheek','add','ellipsoid',((.094,-.128,.110),(.066,.056,.080)),.06,True),
 ('muzzle','add','ellipsoid',((0,-.150,.146),(.070,.050,.088)),.045,False),
 # curved jaw: front outline (U, fuller at the cheek) + under-jaw curve in profile
 ('jaw_outline','cut','contour',((0,1),(0,-.070),(.176,.176),2.3,-.060),.03,False),
 ('under_jaw','cut','contour',((2,1),(.070,.000),(.220,.245),2.2,-.040,-.040),.03,False),
 ('chin','add','ellipsoid',((0,-.214,.166),(.056,.030,.040)),.04,False),
 ('mentolabial','sub','ellipsoid',((0,-.190,.218),(.030,.008,.010)),.012,False),
 ('nasion','sub','ellipsoid',((0,-.026,.226),(.024,.018,.016)),.014,False),
 ('nose_bridge','add','cone',((0,-.042,.204),(0,-.088,.232),.006,.011),.016,False),
 ('nose_tip','add','ellipsoid',((0,-.094,.234),(.020,.017,.019)),.012,False),
 ('nose_wing','add','ellipsoid',((.019,-.104,.220),(.012,.010,.011)),.010,True),
 ('nostril','sub','ellipsoid',((.010,-.110,.228),(.005,.003,.005)),.004,True),
 ('under_nose','sub','ellipsoid',((0,-.120,.226),(.012,.005,.006)),.008,False),
 ('upper_lip','add','ellipsoid',((0,-.150,.210),(.026,.009,.012)),.012,False),
 ('lower_lip','add','ellipsoid',((0,-.171,.204),(.022,.009,.011)),.012,False),
 ('mouth_corner','sub','ellipsoid',((.034,-.162,.204),(.008,.008,.008)),.008,True),
 # eyes set deep: socket under the brow ridge, eyeball dome inside it
 ('eye_socket','sub','ellipsoid',((.096,-.046,.240),(.062,.040,.040)),.022,True),
 ('eyeball','add','ellipsoid',((.098,-.048,.108),(.066,.058,.090)),.004,True),
]

HEAD_STACK_F = [   # Round 3: skull vertex over the ear, cheek mass on the cheekbone / apple, lips on the face curve, chin blended   # name, op, primitive, args, blend k, mirrored

 # base: a rounder, lower skull with a fuller back (not an egg)
 ('cranium','add','ellipsoid',((0,.040,-.040),(.186,.192,.192)),0,False),
 ('crown_back','add','ellipsoid',((0,.040,-.090),(.150,.130,.120)),.05,False),
 ('parietal','cut','plane',((1,0,0),.182),.05,True),
 ('occiput','cut','plane',((0,0,-1),.186),.05,False),
 # face plane, angled in profile: forehead forward, brow ridge, deep nasion
 ('forehead','add','ellipsoid',((0,.050,.072),(.150,.120,.140)),.05,False),
 ('face_mask','add','ellipsoid',((0,-.075,.040),(.168,.165,.168)),.06,False),
 ('brow_ridge','add','ellipsoid',((0,.012,.150),(.150,.032,.074)),.035,False),
 ('cheekbone','add','ellipsoid',((.128,-.068,.110),(.050,.036,.068)),.04,True),
 ('cheek_apple','add','ellipsoid',((.082,-.090,.164),(.054,.040,.052)),.04,True),
 ('cheek','add','ellipsoid',((.092,-.100,.102),(.058,.044,.068)),.06,True),
 ('muzzle','add','ellipsoid',((0,-.150,.128),(.068,.052,.072)),.05,False),
 # curved jaw: front outline (U, fuller at the cheek) + under-jaw curve in profile
 ('jaw_outline','cut','contour',((0,1),(0,-.070),(.170,.176),2.15,-.060),.03,False),
 ('under_jaw','cut','contour',((2,1),(.070,.000),(.220,.245),2.2,-.040,-.040),.03,False),
 ('chin','add','ellipsoid',((0,-.212,.166),(.058,.032,.040)),.06,False),
 ('mentolabial','sub','ellipsoid',((0,-.190,.218),(.030,.008,.010)),.012,False),
 ('nasion','sub','ellipsoid',((0,-.026,.226),(.024,.018,.016)),.014,False),
 ('nose_bridge','add','cone',((0,-.042,.204),(0,-.088,.232),.006,.011),.016,False),
 ('nose_tip','add','ellipsoid',((0,-.094,.234),(.020,.017,.019)),.012,False),
 ('nose_wing','add','ellipsoid',((.019,-.104,.220),(.012,.010,.011)),.010,True),
 ('nostril','sub','ellipsoid',((.010,-.110,.228),(.005,.003,.005)),.004,True),
 ('under_nose','sub','ellipsoid',((0,-.120,.226),(.012,.005,.006)),.008,False),
 ('upper_lip','add','ellipsoid',((0,-.151,.198),(.024,.008,.011)),.020,False),
 ('lower_lip','add','ellipsoid',((0,-.172,.193),(.020,.008,.010)),.020,False),
 # no mouth-corner carve: with the lips on the face curve it left dimples
 # eyes set deep: socket under the brow ridge, eyeball dome inside it
 ('eye_socket','sub','ellipsoid',((.100,-.046,.238),(.066,.042,.046)),.022,True),
 ('eyeball','add','ellipsoid',((.098,-.048,.108),(.066,.058,.090)),.004,True),
]

# proportion studies (rendered side by side; HEAD_VARIANT is the adopted one, SF_HEAD_VARIANT overrides)
HEAD_VARIANTS = {
    'A': {},                                                                    # balanced
    'B': {   # younger: rounder, fuller cheeks, shorter lower face
        'cheek': ((0.100, -0.116, 0.120), (0.082, 0.074, 0.086)),
        'chin': ((0.0, -0.208, 0.158), (0.060, 0.038, 0.042)),
        'mandible': ((0.124, -0.156, 0.016), (0.048, -0.216, 0.148), 0.030, 0.030),
        'cranium': ((0.0, 0.034, -0.014), (0.188, 0.218, 0.206)),
    },
    'C': {   # more mature: leaner cheeks, longer chin, stronger jaw corner
        'jaw_k': 0.06, 'chin_k': 0.05, 'cheek_k': 0.09,
        'cheek': ((0.096, -0.110, 0.112), (0.068, 0.060, 0.076)),
        'chin': ((0.0, -0.222, 0.164), (0.050, 0.034, 0.040)),
        'mandible': ((0.120, -0.160, 0.008), (0.038, -0.228, 0.152), 0.032, 0.030),
        'midface': ((0.0, -0.072, 0.060), (0.176, 0.128, 0.150)),
    },
    'D': {'ops': HEAD_STACK},     # sculpt stack, plane-trimmed jaw (Reviewer Round 1: FAIL)
    'E': {'ops': HEAD_STACK_E, 'mouth_y': -0.162},   # new base, curved jaw / under-jaw contours, angled profile (Reviewer Round 2: FAIL)
    'F': {'ops': HEAD_STACK_F, 'mouth_y': -0.162},   # E with the Round 2 fixes (adopted); smile line on the lip parting
}
HEAD_VARIANT = 'F'


def head_design():
    v = os.environ.get('SF_HEAD_VARIANT') or HEAD_VARIANT
    d = dict(HEAD_DESIGN)
    d.update(HEAD_VARIANTS[v])
    return d


def build_head(k, mats):
    """Head = anatomical-volume sculpt (SDF) + clean quad retopology (sfchar.headsdf)."""
    R = k.B['headR']
    hc = (0.0, k.P['head'][1], -0.045)
    pts, faces, f = HS.build(head_design(), n=16, warp=0.70)   # face density x3.3
    verts = [(hc[0] + x, hc[1] + y, hc[2] + z) for x, y, z in pts]
    head = M.mesh_object('Head', verts, faces, k.col)
    k.add(head, 'skin', W.rigid('head'), 1.8)
    k.hc, k.R = hc, R
    k.head_sdf = f
    return head


def build_face_parts(k, mats, head):
    hc, R = k.hc, k.R
    eyeY = hc[1] - 0.052
    for side, sx in (('L', -1), ('R', 1)):
        # eye patch shaped to the lid curves (u inner->outer, v lower->upper)
        nu, nv = 10, 6
        xi, xo = 0.046, 0.148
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
        M.shrinkwrap(eye, head, 0.0030, 'PROJECT')
        M.subsurf(eye, 1)
        M.apply_modifiers(eye)
        k.add(eye, 'eye', W.rigid('eyes'), 4.5)

        # eyebrow: a firm, slightly rising brow close to the eye (a focused, grown-up look)
        path = []
        for s_ in [i / 7 for i in range(8)]:
            bx = sx * lerp(0.048, 0.162, s_)
            by = eyeY + 0.066 + 0.020 * s_ + 0.010 * math.sin(math.pi * min(1, s_ * 1.3)) - 0.016 * s_ ** 3
            bz = hc[2] + HS.surface_z(k.head_sdf, bx - hc[0], by - hc[1]) + 0.003   # seated on the sculpt
            path.append((bx, by, bz))
        brow = M.tube('Brow' + side, path, lambda t: (0.0085 * (1 - 0.55 * t) + 0.0018, 0.0032), n=6, up=(0, 0, 1))
        M.apply_modifiers(brow)
        k.add(brow, 'brow', W.rigid('head'), 1.5)

        # ear: a cupped plate (helix rim + bowl) on the side of the head, tilted back
        ey, ez = hc[1] - 0.080, hc[2] - 0.034
        ex = sx * (HS.surface_x(k.head_sdf, ey - hc[1], ez - hc[2]) - 0.006)   # seated on the new skull
        rows = []
        for ring_i, (sc, out) in enumerate(((1.0, 0.016), (0.62, 0.006), (0.25, 0.002))):
            row = []
            for i in range(14):
                th = TAU * i / 14
                w = 0.025 * (0.75 + 0.25 * math.sin(th))          # wider at the top, narrow lobe
                lz = w * math.cos(th) * sc
                ly = 0.050 * math.sin(th) * sc - 0.004 * (1 - sc)
                tz = lz - 0.18 * ly                                 # tilt back
                row.append((ex + sx * out, ey + ly, ez + tz))
            rows.append(row + row[:1])
        ear = M.panel('Ear' + side, rows, k.col)
        M.solidify(ear, 0.006, -1.0 if sx > 0 else 1.0)
        M.apply_modifiers(ear)
        k.add(ear, 'skin', W.rigid('head'), 1.2)

    # mouth: a small soft smile line, on the parting of the lips (the head design's mouth_y)
    my = head_design().get('mouth_y', -0.176)
    mp = [(lerp(-0.026, 0.026, s), hc[1] + my + 0.005 * (2 * s - 1) ** 2, hc[2] + 0.3) for s in [i / 6 for i in range(7)]]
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
    for e, gap in ((-56, 232), (-40, 212), (-22, 184), (-5, 156), (12, 108), (30, 64), (46, 32), (60, 16), (72, 8), (82, 4)):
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
    big('Fringe_1', 76, 68, 64, -8, 1.17, w=0.080, th=0.022, twist=D(-22), bulge=0.05, ease=1.1)
    big('Fringe_2', 108, 70, 116, -6, 1.17, w=0.078, th=0.022, twist=D(14), bulge=0.05, ease=1.1)
    big('Fringe_3', 124, 64, 128, 10, 1.18, w=0.074, th=0.020, twist=D(20), bulge=0.04, ease=1.1)
    small('Fringe_4', 80, 64, 74, -12, 1.15, w=0.042, th=0.014, twist=D(-4))
    small('Fringe_5', 100, 66, 104, 0, 1.16, w=0.040, th=0.014, twist=D(8))
    small('Fringe_6', 60, 62, 54, 16, 1.18, w=0.044, th=0.015, twist=D(-18), bulge=0.04)
    # sides: over the ears to the jaw, tips flicking outward
    # sideburns stay short and close in front of the ear; the side mass falls BEHIND the ear, so the
    # cheek / jaw profile and the ear read at 90 degrees (CHARACTER-SCULPT-REFINEMENT-002)
    small('Side_R0', 6, 44, -6, -24, 1.10, w=0.046, th=0.014, twist=D(-6))
    small('Side_L0', 174, 44, 186, -24, 1.10, w=0.046, th=0.014, twist=D(6))
    big('Side_R1', -14, 46, -34, -44, 1.22, w=0.078, th=0.022, twist=D(-4), bulge=0.04, ease=1.05)
    big('Side_L1', 194, 46, 214, -44, 1.22, w=0.078, th=0.022, twist=D(4), bulge=0.04, ease=1.05)
    small('Side_R2', -26, 30, -40, -52, 1.16, w=0.044)
    small('Side_L2', 206, 30, 220, -52, 1.16, w=0.044)
    # back: layered volume over the occiput, tips tousled outward, a longer tapered nape
    for i, a in enumerate((200, 226, 252, 278, 304, 330)):
        big(f'Back_{i}', a, 60, a + (a - 265) * 0.35, -26 + 10 * (i % 2), 1.36 + 0.05 * (i % 2), w=0.100, th=0.028, twist=D((a - 265) * 0.35), bulge=0.10, ease=0.95)
    for i, a in enumerate((232, 258, 284, 310)):
        small(f'Nape_{i}', a, 14, a + (a - 271) * 0.25, -58, 1.24, w=0.060, th=0.018, twist=D((a - 271) * 0.3), bulge=0.04, ease=0.95)

def build_neck(k):
    hc = k.hc
    rings = [M.hring(y, rx, rx * 0.92, 12, cz=-0.05) for y, rx in ((1.93, 0.080), (2.00, 0.072), (2.08, 0.068), (2.16, 0.066))]
    o = M.loft('Neck', rings, True, True, True, None, None, k.col)   # hidden under the muffler
    k.add(o, 'skin', W.neck(), 1.0)


# ============================================================================ clothing (CHARACTER-CLOTHING-REBUILD-001)
#
# Rebuilt from the garment structure up (no part of the v1-v3 coats is reused):
#   inner     fitted charcoal tech top (knit body + ripstop chest bib + mock neck with a zip) and a
#             longer greige under-layer whose hem shows below the outer (layering)
#   outer     dark olive oversized shell jacket, hip length: deep body (front-back volume), dropped
#             shoulders, very full sleeves gathered into greige rib cuffs, a two-way zip front left
#             open at the bottom, funnel collar, big hood worn down, bellows hand-warmer pockets,
#             hem drawcord with gunmetal stoppers, sleeve utility pocket
#   mantle    dark brown waxed-canvas half mantle over the left shoulder (off-hand side), a
#             gunmetal two-lame pauldron on it (light protector)
#   bottom    charcoal wide cropped pants: full seat and thigh, volume at the knee, tapering a little
#             to a turned-up hem above the ankle; articulated knee panel, bellows cargo pocket,
#             hem drawcord. Inner side of each leg is flattened so the legs do not intersect
#   gear      sword harness (left shoulder -> right hip over the jacket, gunmetal hardware, back
#             mount ring), hip rig belt slung over the jacket hem with leather pouches and a sword frog
#   feet      greige rib socks (the ankle shows) + heavy tech boots: low-mid cut, padded collar,
#             charcoal fabric panel, dark brown leather, chunky lugged sole with a toe bumper
#
# Arms hang straight down in the rest pose at x = +-0.30, so the jacket's width is carried by the
# sleeves and the depth of the body; the body stays inside the hands' path at hip height.

def side_ring(y, cx, sx, r_out, r_in, rzf, rzb, n=12, cz=0.0, p=2.3, crease=0.0, back_drop=0.0):
    """closed ring whose outer half (away from the centre line) is wider than the inner half.
    sx = +1 right leg, -1 left leg. crease: a pressed front crease (the section peaks at the front);
    back_drop: the back of the ring hangs lower (a hem that is not a level circle)."""
    pts = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        rx = r_out if c * sx >= 0 else r_in
        rz = rzf if s >= 0 else rzb
        z = rz * M.se(s, p) + crease * max(0.0, s) ** 10
        pts.append((cx + rx * M.se(c, p), y - back_drop * max(0.0, -s), cz + z))
    return pts


# ---------------------------------------------------------------- inner

def build_inner(k):
    rt = []
    for y, rx, rz in ((1.30, 0.200, 0.152), (1.42, 0.192, 0.150), (1.58, 0.200, 0.156), (1.72, 0.212, 0.160),
                      (1.84, 0.206, 0.150), (1.92, 0.152, 0.118)):
        rt.append(M.hring(y, rx, rz, 16, p=2.3, rz_back=rz * 0.95))
    tor = M.loft('InnerTorso', rt, True, True, True, None, None, k.col)
    k.add(tor, 'charcoal', W.torso(0.4), 0.8)
    # ripstop chest bib (a second fabric layered on the knit, with a seam step at its edge)
    bib = M.panel('ChestBib', [[(lerp(-0.13, 0.13, i / 6), y, 0.20) for i in range(7)] for y in (1.52, 1.62, 1.72, 1.82)], k.col)
    M.shrinkwrap(bib, tor, 0.006)
    M.solidify(bib, 0.005, 1.0)
    M.apply_modifiers(bib)
    k.add(bib, 'ripstop', W.torso(0.3), 1.0)
    # mock neck with a gunmetal zip line
    rn = [M.hring(y, rx, rx * 0.92, 14, cz=-0.03) for y, rx in ((1.90, 0.124), (1.96, 0.094), (2.02, 0.086), (2.08, 0.086))]
    hn = M.loft('MockNeck', rn, True, False, False, None, None, k.col)
    k.add(hn, 'charcoal', W.rigid('waist'), 1.0)
    zp = M.tube('InnerZip', [(0.0, 1.62, 0.168), (0.0, 1.80, 0.166), (0.0, 1.93, 0.112), (0.0, 2.07, 0.056)],
                lambda t: (0.008, 0.003), n=4, up=(0, 0, 1), p=6.0)
    M.shrinkwrap(zp, tor, 0.008)
    M.apply_modifiers(zp)
    k.add(zp, 'gunmetal', W.torso(0.2), 1.0)
    # greige under-layer: a long knit hem below the jacket, longer at the back
    ur = []
    for y, rx, rz in ((1.26, 0.208, 0.162), (1.12, 0.222, 0.172), (1.00, 0.234, 0.180), (0.93, 0.240, 0.184)):
        ur.append(M.hring(y, rx, rz, 16, p=2.3, shape=lambda a, y=y: (0.0, -0.10 * max(0.0, -math.sin(a)) * smoothstep(1.05, 0.93, y), 0.0)))
    ul = M.loft('UnderLayer', ur, True, False, False, None, None, k.col)
    M.solidify(ul, 0.007, 1.0)
    M.apply_modifiers(ul)
    k.add(ul, 'greige', W.coat_tail(0.45), 1.0)


# ---------------------------------------------------------------- outer

JACKET = [   # y, rx, rz front, rz back, z shift, superellipse p. CHARACTER-SCULPT-REFINEMENT-002:
    #  no uniform puff -- each zone has its own section: flat wide shoulder line (dropped), chest with
    #  front depth, flatter flanks, a slightly narrower waist, and a hem that falls / flares with drape
    (1.00, 0.302, 0.232, 0.254, 0.000, 2.2),    # hem (folds, longer at the back)
    (1.10, 0.272, 0.216, 0.228, 0.000, 2.3),
    (1.22, 0.240, 0.200, 0.204, 0.000, 2.4),    # waist
    (1.36, 0.230, 0.202, 0.204, 0.000, 2.5),
    (1.50, 0.230, 0.206, 0.204, 0.004, 2.6),    # clears the forearms through the two-handed combat-stance sway
    (1.64, 0.268, 0.218, 0.202, 0.006, 2.7),    # chest
    (1.76, 0.290, 0.212, 0.196, 0.006, 2.8),    # armpit / flank (squarer)
    (1.85, 0.320, 0.196, 0.190, 0.000, 3.0),    # shoulder line runs out over the arm (drop)
    (1.91, 0.334, 0.168, 0.176, -0.006, 3.0),
    (1.96, 0.268, 0.142, 0.158, -0.012, 2.6),
    (1.995, 0.172, 0.118, 0.132, -0.020, 2.3),
]
ZIP_A = 96.0     # the front opening sits a little to the left of centre (asymmetric zip)


def jacket_gap(y):
    """front opening half-angle (deg): open front over the inner (the inner reads), wider at the hem"""
    return 13.0 + 15.0 * smoothstep(1.62, 1.02, y) + 6.0 * smoothstep(1.86, 1.99, y)


def jacket_point(y, a_deg):
    ring = None
    for r in JACKET:
        if r[0] <= y:
            ring = r
    ring = ring or JACKET[0]
    a = D(a_deg)
    s = math.sin(a)
    return (ring[1] * M.se(math.cos(a), ring[5]), y, (ring[2] if s >= 0 else ring[3]) * M.se(s, ring[5]) + ring[4])


def build_jacket(k):
    rings = []
    for y, rx, rzf, rzb, cz, pp in JACKET:
        g = jacket_gap(y)
        # drape: folds start under the shoulder blades / chest and deepen toward the hem (the cloth
        # falls from the shoulder line); the hem drops at the back
        def fold(a, y=y):
            s = math.sin(a)
            depth = smoothstep(1.80, 1.00, y)
            return depth * (0.032 * math.sin(6 * a + 0.6) * (1.0 if s < 0.6 else 0.35))
        ring = arc_ring(y, rx, rzf, ZIP_A + g, ZIP_A - g + 360, 15, cz=cz, rz_back=rzb, p=pp)
        out = []
        for i, (px, py, pz) in enumerate(ring):
            a = D(lerp(ZIP_A + g, ZIP_A - g + 360, i / 14))
            m = 1.0 + fold(a)
            drop = -0.05 * max(0.0, -math.sin(a)) * smoothstep(1.12, 1.00, y)
            out.append((px * m, py + drop, pz * m))
        rings.append(out)
    o = M.loft('JacketBody', rings, False, False, False, k.col)
    M.solidify(o, 0.016, 1.0)
    M.subsurf(o, 1)
    M.apply_modifiers(o)
    k.add(o, 'olive', W.torso(0.55), 1.0)

    # zip placket + storm flap along both front edges
    for side, sgn in (('L', 1), ('R', -1)):
        pts = []
        for i in range(9):
            y = lerp(1.01, 1.98, i / 8)
            a = ZIP_A + sgn * jacket_gap(y)
            pts.append(jacket_point(y, a))
        pl = M.tube('Placket' + side, pts, lambda t: (0.020, 0.007), n=6, up=(0, 0, 1))
        M.shrinkwrap(pl, o, 0.008)
        M.apply_modifiers(pl)
        k.add(pl, 'olive2' if side == 'L' else 'charcoal', W.torso(0.5), 1.0)
    zt = M.tube('ZipPull', [jacket_point(1.60, ZIP_A + 9), jacket_point(1.55, ZIP_A + 10)], lambda t: (0.010, 0.004), n=4, up=(0, 0, 1), p=6.0)
    M.shrinkwrap(zt, o, 0.016)
    M.apply_modifiers(zt)
    k.add(zt, 'gunmetal', W.torso(0.2), 1.0)

    # hem band (a separate, firmer fabric) + drawcord exits with gunmetal stoppers
    hb = []
    for y in (1.00, 1.035):
        g = jacket_gap(y)
        ring = arc_ring(y, 0.306, 0.238, ZIP_A + g, ZIP_A - g + 360, 21, rz_back=0.260, p=2.2)
        hb.append([(px, py - 0.05 * max(0.0, -pz / 0.260), pz) for px, py, pz in ring])
    band = M.loft('HemBand', hb, False, False, False, k.col)
    M.solidify(band, 0.020, 1.0)
    M.apply_modifiers(band)
    k.add(band, 'olive2', W.torso(0.3), 1.0)
    for i, a in enumerate((ZIP_A + 30, ZIP_A - 30)):
        p0 = jacket_point(1.015, a)
        cord = M.tube(f'HemCord{i}', [(p0[0], 1.015, p0[2] + 0.02), (p0[0] * 1.02, 0.95, p0[2] + 0.03), (p0[0] * 1.03, 0.91, p0[2] + 0.03)],
                      lambda t: (0.004, 0.004), n=5, up=(0, 0, 1))
        k.add(cord, 'greige', W.coat_tail(0.5), 1.0)
        st = M.tube(f'CordStopper{i}', [(p0[0] * 1.03, 0.925, p0[2] + 0.03), (p0[0] * 1.03, 0.895, p0[2] + 0.03)], lambda t: (0.011, 0.011), n=6, up=(0, 0, 1))
        M.bevel(st, 0.002, 1)
        M.apply_modifiers(st)
        k.add(st, 'gunmetal', W.coat_tail(0.5), 1.0)

    # bellows hand-warmer pockets on the front panels (box + angled flap)
    for side, sx in (('L', -1), ('R', 1)):
        a_c = 90 - sx * 52
        pr = []
        for j in range(4):
            y = lerp(1.13, 1.33, j / 3)
            pr.append([jacket_point(y, a_c + lerp(-17, 17, i / 4)) for i in range(5)])
        pk = M.panel('JacketPocket' + side, pr, k.col)
        M.shrinkwrap(pk, o, 0.012)
        M.solidify(pk, 0.020, 1.0)
        M.apply_modifiers(pk)
        k.add(pk, 'olive', W.torso(0.3), 1.0)
        fl = [[jacket_point(1.345 + dy - 0.03 * sx * (i - 2) / 2, a_c + lerp(-19, 19, i / 4)) for i in range(5)] for dy in (0.0, -0.05)]
        flap = M.panel('PocketFlap' + side, fl, k.col)
        M.shrinkwrap(flap, o, 0.034)
        M.solidify(flap, 0.007, 1.0)
        M.bevel(flap, 0.002, 1)
        M.apply_modifiers(flap)
        k.add(flap, 'olive2', W.torso(0.3), 1.0)

    # funnel collar (stands up to the jaw, open over the zip)
    rc = []
    for y, rx, rz in ((1.97, 0.196, 0.172), (2.02, 0.176, 0.160), (2.07, 0.170, 0.156), (2.10, 0.182, 0.166), (2.115, 0.198, 0.180)):
        rc.append(arc_ring(y, rx, rz, ZIP_A + 22, ZIP_A - 22 + 360, 17, cz=-0.030, p=2.2))
    col = M.loft('FunnelCollar', rc, False, False, False, k.col)
    M.solidify(col, 0.014, 1.0)
    M.apply_modifiers(col)
    k.add(col, 'olive', W.rigid('waist'), 1.0)
    # inner lining of the collar opening shows greige at the rim
    rim = [arc_ring(2.118 + dy, 0.198 - 0.4 * (-dy), 0.180 - 0.4 * (-dy), ZIP_A + 22, ZIP_A - 22 + 360, 17, cz=-0.030, p=2.2) for dy in (0.0, -0.032)]
    lr = M.loft('CollarRim', rim, False, False, False, k.col)
    M.solidify(lr, 0.006, 1.0)
    M.apply_modifiers(lr)
    k.add(lr, 'greige', W.rigid('waist'), 1.0)

    # big hood worn down: a deep bag lying on the upper back, gathered at the collar
    hr = []
    for y, rx, rz, cz in ((2.10, 0.190, 0.200, -0.010), (2.05, 0.250, 0.270, -0.010), (1.98, 0.280, 0.316, -0.012),
                          (1.90, 0.276, 0.336, -0.012), (1.82, 0.244, 0.338, -0.010), (1.74, 0.190, 0.330, -0.008),
                          (1.67, 0.110, 0.318, -0.006), (1.62, 0.030, 0.306, -0.004)):
        hr.append(arc_ring(y, rx, rz, 196, 344, 15, cz=cz, p=2.0))
    hood = M.loft('HoodDown', hr, False, False, False, k.col)
    M.solidify(hood, 0.014, 1.0)
    M.apply_modifiers(hood)
    k.add(hood, 'olive', W.torso(0.3), 1.0)
    hl = [arc_ring(y, rx * 0.97, rz * 0.97, 200, 340, 13, cz=-0.012, p=2.0) for y, rx, rz in ((2.08, 0.226, 0.240), (2.02, 0.262, 0.290), (1.94, 0.278, 0.326))]
    lining = M.loft('HoodLining', hl, False, False, False, k.col)
    k.add(lining, 'greige', W.torso(0.3), 1.0)


def mantle_rule(p, P):
    """torso weights, but the part over the arm follows the shoulder down to its hem (the plain
    torso rule only pulls the top 0.20 toward the arm, so a raised arm poked through the hem)"""
    w = W.torso(0.0)(p, P)
    s = 'L' if p[0] < 0 else 'R'
    shx = abs(P['shoulder' + s][0])
    kk = smoothstep(shx - 0.17, shx - 0.04, abs(p[0])) * 0.92
    if kk > 0:
        w = {b: v * (1 - kk) for b, v in w.items()}
        w['shoulder' + s] = w.get('shoulder' + s, 0) + kk
    return w


def build_mantle(k):
    """dark brown waxed-canvas half mantle on the left shoulder + a gunmetal pauldron (two lames)"""
    rows = ((2.03, 0.200, 0.176, 118, 266, 0.0), (1.97, 0.290, 0.206, 122, 262, 0.0), (1.89, 0.356, 0.222, 126, 258, 0.0),
            (1.81, 0.386, 0.228, 130, 254, 0.0), (1.74, 0.396, 0.232, 134, 250, 0.0))
    mr = []
    for y, rx, rz, a0, a1, _ in rows:
        f = smoothstep(1.95, 1.74, y)
        ring = arc_ring(y, rx, rz, a0, a1, 19, cz=-0.01, cx=-0.02, p=2.2)
        out = []
        for i, (px, py, pz) in enumerate(ring):
            a = D(lerp(a0, a1, i / 18))
            outer = max(0.0, -math.cos(a))                  # 1 at the outer (left) side
            hem = f * (0.10 * (1 - outer) - 0.03 * outer)   # diagonal cut: long over the arm, short at the chest/back
            wave = 1.0 + f * 0.018 * math.sin(6 * a + 0.3)
            out.append((px * wave, py + hem, pz * wave))
        mr.append(out)
    m = M.loft('Mantle', mr, False, False, False, k.col)
    M.solidify(m, 0.012, 1.0)
    M.bevel(m, 0.003, 1)
    M.apply_modifiers(m)
    k.add(m, 'waxed', mantle_rule, 1.0)
    # chest strap holding the mantle (to the right side of the collar)
    sp = [(-0.20, 1.80, 0.27), (-0.05, 1.86, 0.27), (0.10, 1.90, 0.24), (0.18, 1.94, 0.18)]
    st = M.tube('MantleStrap', M.catmull(sp, 2), lambda t: (0.018, 0.005), n=6, up=(0, 0, 1))
    M.shrinkwrap(st, k.parts['JacketBody']['obj'], 0.024)
    M.apply_modifiers(st)
    k.add(st, 'brown', W.torso(0.5), 1.0)
    # pauldron: two overlapping curved lames over the shoulder cap
    sh = k.P['shoulderL']
    for i, (y, r, h) in enumerate(((sh[1] + 0.03, 0.150, 0.06), (sh[1] - 0.03, 0.158, 0.05))):
        pr = []
        for j in range(3):
            yy = y + lerp(h / 2, -h / 2, j / 2)
            rr = r + 0.015 * j
            pr.append(arc_ring(yy, rr, rr * 0.9, 120, 245, 9, cx=sh[0] + 0.04, cz=-0.01, p=2.0))
        pl = M.loft(f'Pauldron{i}', pr, False, False, False, k.col)
        M.solidify(pl, 0.010, 1.0)
        M.bevel(pl, 0.003, 1)
        M.apply_modifiers(pl)
        k.add(pl, 'gunmetal', W.rigid('shoulderL'), 1.0)
    rv = M.tube('PauldronRivet', [(sh[0] - 0.125, sh[1] + 0.03, 0.09), (sh[0] - 0.140, sh[1] + 0.03, 0.095)], lambda t: (0.010, 0.010), n=6)
    k.add(rv, 'brass', W.rigid('shoulderL'), 1.0)


def build_sleeves(k, details=True):
    """details=False (rebuild stage 2): no shoulder seam, sleeve pocket or zip; the mantle sleeve covers the shoulder"""
    for side, sx in (('L', -1), ('R', 1)):
        sh = k.P['shoulder' + side]
        el = k.P['elbow' + side]
        x = sh[0]
        prof = [  # y, rx, rz, inward shift: dropped shoulder cap, full sleeve, blousing into the cuff
            (sh[1] + 0.070, 0.050, 0.060, 0.070),
            (sh[1] + 0.050, 0.104, 0.112, 0.040),
            (sh[1] + 0.005, 0.132, 0.128, 0.016),     # dropped shoulder cap
            (sh[1] - 0.090, 0.128, 0.116, 0.006),     # upper arm: flatter front-back
            (sh[1] - 0.230, 0.112, 0.102, 0.0),
            (el[1] + 0.02, 0.082, 0.080, 0.0),        # elbow narrows
            (el[1] - 0.06, 0.104, 0.100, 0.0),
            (el[1] - 0.17, 0.120, 0.112, 0.0),        # forearm: the fabric gathers before the cuff
            (el[1] - 0.26, 0.098, 0.094, 0.0),
            (el[1] - 0.310, 0.076, 0.074, 0.0),       # wrist
        ]
        if not details:
            # rebuild stage 2: a slimmer inner sleeve under the mantle sleeve (stage 3 replaces it with the base layer)
            prof = [(y, rx * (0.80 if y > el[1] else 0.9), rz * (0.84 if y > el[1] else 0.92), dx) for y, rx, rz, dx in prof]
        rings = []
        for (y, rx, rz, dx) in prof:
            # soft folds where the sleeve blouses over the cuff
            fz = smoothstep(el[1] - 0.18, el[1] - 0.29, y)
            rings.append(M.hring(y, rx, rz, 10, cx=x - sx * dx, shape=lambda a, fz=fz, rx=rx: (0.0, 0.010 * fz * math.sin(5 * a), 0.0)))
        o = M.loft('Sleeve' + side, rings, True, True, False, None, None, k.col)
        M.subsurf(o, 1)
        M.apply_modifiers(o)
        k.add(o, 'olive', W.arm(), 1.0)
        # dropped-shoulder seam: a raised piping ring where the sleeve meets the body, below the shoulder point
        sy = sh[1] - 0.06
        seam = [(x - sx * 0.010 + 0.136 * math.cos(TAU * i / 14), sy + 0.035 * math.cos(TAU * i / 14) * sx, 0.126 * math.sin(TAU * i / 14)) for i in range(15)]
        if not details:
            seam = None
        sm = None if seam is None else M.tube('ShoulderSeam' + side, seam, lambda t: (0.010, 0.010), n=5, up=(0, 1, 0), cap0=False, cap1=False)
        if sm is not None:
            M.shrinkwrap(sm, o, 0.006)
            M.apply_modifiers(sm)
            k.add(sm, 'olive2', W.arm(), 1.0)
        # greige rib cuff
        cr = [M.hring(y, r, r, 12, cx=x) for y, r in ((el[1] - 0.300, 0.076), (el[1] - 0.335, 0.071), (el[1] - 0.360, 0.067))]
        cuff = M.loft('RibCuff' + side, cr, True, False, False, None, None, k.col)
        M.solidify(cuff, 0.006, 1.0)
        M.apply_modifiers(cuff)
        k.add(cuff, 'greige', W.arm(cap_to_waist=0.0), 1.0)
        # elbow reinforcement panel (charcoal ripstop) on the back of the elbow
        er = []
        for j in range(4):
            y = lerp(el[1] + 0.07, el[1] - 0.09, j / 3)
            rr_ = (0.100, 0.090, 0.096, 0.110)[j]   # follows the sleeve taper through the elbow
            er.append(arc_ring(y, rr_, rr_ - 0.002, 215, 325, 6, cx=x, p=2.0))
        ep = M.panel('ElbowPanel' + side, er, k.col)
        M.solidify(ep, 0.006, 1.0)
        M.apply_modifiers(ep)
        k.add(ep, 'ripstop', W.arm(cap_to_waist=0.0), 1.0)
    if not details:
        return
    # utility zip pocket on the right upper sleeve (sword arm)
    sh, x = k.P['shoulderR'], k.P['shoulderR'][0]
    pr = [arc_ring(sh[1] - 0.12 - 0.04 * j, 0.134 - 0.004 * j, 0.122 - 0.004 * j, -24, 24, 5, cx=x, p=2.0) for j in range(4)]
    pk = M.panel('SleevePocket', pr, k.col)
    M.solidify(pk, 0.010, 1.0)
    M.bevel(pk, 0.003, 1)
    M.apply_modifiers(pk)
    k.add(pk, 'olive2', W.arm(cap_to_waist=0.0), 1.0)
    zp = M.tube('SleeveZip', [(x + 0.140, sh[1] - 0.125, 0.0), (x + 0.140, sh[1] - 0.125, 0.03)], lambda t: (0.006, 0.010), n=4, up=(1, 0, 0), p=6.0)
    k.add(zp, 'gunmetal', W.arm(cap_to_waist=0.0), 1.0)


def build_hands(k):
    for side, sx in (('L', -1), ('R', 1)):
        el = k.P['elbow' + side]
        x = el[0]
        wy = el[1] - 0.375      # wrist
        pr = []
        for y, w, d, dz in ((wy + 0.015, 0.040, 0.034, 0.0), (wy - 0.020, 0.046, 0.032, 0.004), (wy - 0.060, 0.050, 0.030, 0.010), (wy - 0.090, 0.046, 0.028, 0.016)):
            pr.append(M.hring(y, w, d, 10, cx=x, cz=dz, p=2.6))
        palm = M.loft('Palm' + side, pr, True, True, True, None, None, k.col)
        k.add(palm, 'glove', W.rigid('elbow' + side), 1.0)
        fp = [(x, wy - 0.088, 0.018), (x, wy - 0.112, 0.036), (x, wy - 0.112, 0.064), (x, wy - 0.090, 0.074), (x, wy - 0.064, 0.064)]
        fingers = M.tube('Fingers' + side, M.catmull(fp, 2), lambda t: (0.044 - 0.006 * t, 0.017 - 0.003 * t), n=10, up=(1, 0, 0), p=2.8)
        k.add(fingers, 'glove', W.rigid('elbow' + side), 1.0)
        tx = x - sx * 0.040
        tp = [(tx, wy - 0.025, 0.020), (tx - sx * 0.008, wy - 0.055, 0.046), (tx - sx * 0.002, wy - 0.070, 0.066)]
        thumb = M.tube('Thumb' + side, M.catmull(tp, 2), lambda t: (0.014 - 0.003 * t, 0.012), n=8, up=(0, 0, 1))
        k.add(thumb, 'glove', W.rigid('elbow' + side), 1.0)
        # glove cuff tucked into the rib cuff, with a hook-and-loop tab
        gr = [M.hring(wy + dy, r, r * 0.95, 10, cx=x) for dy, r in ((0.035, 0.064), (0.0, 0.056), (-0.012, 0.050))]
        gc = M.loft('GloveCuff' + side, gr, True, False, False, None, None, k.col)
        k.add(gc, 'glove', W.rigid('elbow' + side), 1.0)
        tab = M.tube('GloveTab' + side, [(x + sx * 0.06, wy + 0.012, 0.02), (x + sx * 0.06, wy + 0.012, -0.03)], lambda t: (0.006, 0.016), n=4, up=(1, 0, 0), p=6.0)
        k.add(tab, 'brown', W.rigid('elbow' + side), 1.0)
        kp = []
        for j in range(3):
            y = lerp(wy - 0.035, wy - 0.085, j / 2)
            kp.append([(x + lerp(-0.034, 0.034, i / 3), y, 0.0) for i in range(4)])
        guard = M.panel('Knuckle' + side, kp, k.col)
        M.transform(guard, lambda p, x=x: (p[0], p[1], -0.030 - 0.01 * ((p[0] - x) / 0.034) ** 2))
        M.solidify(guard, 0.006, 1.0)
        M.bevel(guard, 0.002, 1)
        M.apply_modifiers(guard)
        k.add(guard, 'gunmetal', W.rigid('elbow' + side), 1.0)


# ---------------------------------------------------------------- bottom

def build_pants(k):
    hipY = k.P['hipL'][1]
    rings = []
    for y, rx, rz in ((1.36, 0.214, 0.166), (1.26, 0.232, 0.180), (1.17, 0.236, 0.182), (1.11, 0.214, 0.168)):
        rings.append(M.hring(y, rx, rz, 16, p=2.3))
    pel = M.loft('PantsSeat', rings, True, False, True, None, (0, 1.06, 0.004), k.col)
    M.subsurf(pel, 1)
    M.apply_modifiers(pel)
    k.add(pel, 'pants', W.leg(), 1.0)
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        kn = k.P['knee' + side][1]
        # y, outer radius, inner radius, front depth, back depth, z shift
        # y, outer r, inner r (flat inside: the legs stay apart), front depth, back depth, z shift, crease
        prof = ((hipY + 0.02, 0.168, 0.094, 0.158, 0.166, 0.0, 0.0),
                (hipY - 0.12, 0.196, 0.090, 0.182, 0.184, 0.004, 0.006),
                (hipY - 0.30, 0.212, 0.088, 0.196, 0.190, 0.008, 0.012),     # fullest at the thigh
                (kn + 0.10, 0.192, 0.086, 0.180, 0.182, 0.010, 0.014),
                (kn - 0.02, 0.198, 0.086, 0.216, 0.158, 0.030, 0.022),       # knee room (the crease peaks over the knee)
                (kn - 0.14, 0.184, 0.084, 0.182, 0.170, 0.012, 0.014),
                (0.44, 0.166, 0.082, 0.164, 0.156, 0.006, 0.010),
                (0.38, 0.156, 0.080, 0.154, 0.148, 0.004, 0.008))
        rr = []
        for y, ro, ri, zf, zb, cz, cr in prof:
            fold = smoothstep(kn + 0.02, kn - 0.20, y) * (1 - smoothstep(0.48, 0.39, y))
            ring = side_ring(y, hx, sx, ro, ri, zf, zb, n=14, cz=cz, crease=cr, back_drop=0.05 * smoothstep(0.46, 0.38, y))
            # break folds where the fabric stacks below the knee
            ring = [(px, py + 0.010 * fold * math.sin(4 * TAU * i / 14 + sx), pz) for i, (px, py, pz) in enumerate(ring)]
            rr.append(ring)
        leg = M.loft('PantsLeg' + side, rr, True, False, False, None, None, k.col)
        M.subsurf(leg, 1)
        M.apply_modifiers(leg)
        k.add(leg, 'pants', W.leg(), 1.0)
        # turned-up hem (cuff)
        cr = [side_ring(y, hx, sx, ro, ri, zf, zb, n=14, crease=0.008, back_drop=0.05) for y, ro, ri, zf, zb in ((0.365, 0.160, 0.086, 0.158, 0.152), (0.405, 0.164, 0.088, 0.162, 0.156))]
        cuff = M.loft('PantCuff' + side, cr, True, False, False, None, None, k.col)
        M.solidify(cuff, 0.010, 1.0)
        M.bevel(cuff, 0.003, 1)
        M.apply_modifiers(cuff)
        k.add(cuff, 'pants2', W.leg(False), 1.0)
        # articulated knee panel (darker ripstop) on the front of the knee
        kr = []
        for j in range(4):
            y = lerp(kn + 0.10, kn - 0.10, j / 3)
            ro = lerp(0.206, 0.204, j / 3)
            kr.append([p for p in side_ring(y, hx, sx, ro + 0.004, 0.092, 0.212, 0.19, n=24, crease=0.018)[3:10]])
        kp = M.panel('KneePanel' + side, kr, k.col)
        M.solidify(kp, 0.006, 1.0)
        M.bevel(kp, 0.002, 1)
        M.apply_modifiers(kp)
        k.add(kp, 'ripstop', W.leg(False), 1.0)
        # bellows cargo pocket on the outer thigh (box + flap + snap)
        cy = hipY - 0.36
        a_o = 0 if sx > 0 else 180
        pp = [arc_ring(lerp(cy - 0.10, cy + 0.08, j / 3), 0.220, 0.204, a_o - 34, a_o + 34, 6, cx=hx) for j in range(4)]
        pk = M.panel('CargoPocket' + side, pp, k.col)
        M.solidify(pk, 0.022, 1.0)
        M.bevel(pk, 0.004, 1)
        M.apply_modifiers(pk)
        k.add(pk, 'pants', W.leg(False), 1.0)
        fl = [arc_ring(cy + 0.09 + dy, 0.250, 0.234, a_o - 37, a_o + 37, 6, cx=hx) for dy in (0.0, -0.05)]
        flap = M.panel('CargoFlap' + side, fl, k.col)
        M.solidify(flap, 0.007, 1.0)
        M.bevel(flap, 0.002, 1)
        M.apply_modifiers(flap)
        k.add(flap, 'brown', W.leg(False), 1.0)
        sn = M.tube('CargoSnap' + side, [(hx + sx * 0.254, cy + 0.06, 0.0), (hx + sx * 0.266, cy + 0.06, 0.0)], lambda t: (0.009, 0.009), n=6, up=(0, 1, 0))
        k.add(sn, 'brass', W.leg(False), 1.0)
        # hem drawcord toggle on the outer side
        tg = M.tube('HemToggle' + side, [(hx + sx * 0.172, 0.39, 0.02), (hx + sx * 0.180, 0.33, 0.03)], lambda t: (0.004, 0.004), n=5)
        k.add(tg, 'greige', W.leg(False), 1.0)
        tb = M.tube('HemStopper' + side, [(hx + sx * 0.180, 0.345, 0.03), (hx + sx * 0.182, 0.318, 0.03)], lambda t: (0.010, 0.010), n=6)
        k.add(tb, 'gunmetal', W.leg(False), 1.0)


# ---------------------------------------------------------------- gear

def build_belt_gear(k):
    """inner trouser belt (shows through the open zip) + a hip rig belt slung over the jacket hem
    with leather pouches and a sword frog on the left hip"""
    y = k.P['waist'][1] - 0.02
    rr = [M.hring(y + dy, 0.214, 0.170, 18, p=2.35) for dy in (-0.022, 0.022)]
    belt = M.loft('Belt', rr, True, False, False, None, None, k.col)
    M.solidify(belt, 0.010, 1.0)
    M.bevel(belt, 0.003, 1)
    M.apply_modifiers(belt)
    k.add(belt, 'brown', W.rigid('root'), 1.0)
    fr = [M.hring(y + dy, 0.036, 0.010, 4, cz=0.178, p=8.0, a0=D(45)) for dy in (-0.030, 0.030)]
    buckle = M.loft('BeltBuckle', fr, True, True, True, None, None, k.col)
    M.solidify(buckle, 0.006, 1.0)
    M.bevel(buckle, 0.003, 2, D(30))
    M.apply_modifiers(buckle)
    k.add(buckle, 'gunmetal', W.rigid('root'), 1.0)
    # hip rig: wide webbing belt over the jacket hem, lower on the left
    hy = 1.10
    rr = []
    for dy in (-0.026, 0.026):
        ring = M.hring(0.0, 0.272, 0.232, 20, p=2.3)
        rr.append([(px, hy + dy + 0.035 * (px / 0.272), pz) for px, _, pz in ring])
    rig = M.loft('HipRig', rr, True, False, False, None, None, k.col)
    M.solidify(rig, 0.010, 1.0)
    M.bevel(rig, 0.003, 1)
    M.apply_modifiers(rig)
    k.add(rig, 'brown', W.rigid('root'), 1.0)
    cb = M.tube('RigBuckle', [(0.07, hy + 0.007, 0.226), (0.07, hy + 0.007, 0.246)], lambda t: (0.030, 0.026), n=4, up=(0, 1, 0), p=6.0)
    M.bevel(cb, 0.003, 1)
    M.apply_modifiers(cb)
    k.add(cb, 'gunmetal', W.rigid('root'), 1.0)

    def pouch(name, cx, cy, cz, w, h, d, yaw, mat='brown'):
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
        k.add(fo, 'brown' if mat != 'brown' else 'charcoal', W.rigid('root'), 1.0)
        snap = M.tube(name + 'Snap', [(cx + d * 1.1 * s_, fy - 0.03, cz + d * 1.1 * c), (cx + d * 1.25 * s_, fy - 0.03, cz + d * 1.25 * c)], lambda t: (0.008, 0.008), n=8)
        k.add(snap, 'brass', W.rigid('root'), 1.0)

    pouch('PouchR0', 0.19, hy - 0.07, 0.186, 0.050, 0.096, 0.034, D(-40))
    pouch('PouchR1', 0.276, hy - 0.07, 0.02, 0.044, 0.088, 0.032, D(-85), mat='greige')
    pouch('PouchBack', -0.08, hy - 0.06, -0.252, 0.060, 0.080, 0.032, D(180 + 12))
    # sword frog on the left hip: leather loop + gunmetal ring
    fx, fz = -0.27, 0.06
    frog = M.tube('SwordFrog', [(fx, hy - 0.02, fz), (fx - 0.01, hy - 0.10, fz + 0.01), (fx - 0.012, hy - 0.16, fz + 0.012)], lambda t: (0.024, 0.006), n=6, up=(1, 0, 0))
    k.add(frog, 'brown', W.coat_tail(0.4), 1.0)
    ring = [(fx - 0.014, hy - 0.18 + 0.026 * math.sin(TAU * i / 12), fz + 0.012 + 0.026 * math.cos(TAU * i / 12)) for i in range(13)]
    rg = M.tube('FrogRing', ring, lambda t: (0.005, 0.005), n=6, up=(1, 0, 0))
    k.add(rg, 'gunmetal', W.coat_tail(0.4), 1.0)


def build_harness(k):
    """sword harness over the jacket: left shoulder -> right hip and round the back, a sternum
    buckle and the back mount ring"""
    jb = k.parts['JacketBody']['obj']
    pts = []
    tilt = D(-40)
    cy = 1.58
    for i in range(27):
        a = TAU * i / 26
        x0, z0 = 0.30 * math.cos(a), 0.27 * math.sin(a)
        y = cy + x0 * math.tan(tilt)
        pts.append((x0, y, z0))
    strap = M.tube('Harness', pts, lambda t: (0.006, 0.026), n=6, up=(0, 1, 0), cap0=False, cap1=False, p=3.0)
    M.shrinkwrap(strap, jb, 0.020)
    M.apply_modifiers(strap)
    k.add(strap, 'brown', W.torso(0.35), 1.0)
    b = M.tube('HarnessBuckle', [(-0.06, 1.63, 0.25), (-0.06, 1.63, 0.29)], lambda t: (0.034, 0.026), n=4, up=(0, 1, 0), p=6.0)
    M.shrinkwrap(b, jb, 0.030)
    M.bevel(b, 0.003, 1)
    M.apply_modifiers(b)
    k.add(b, 'gunmetal', W.torso(0.2), 1.0)
    ring = [(0.04 * math.cos(TAU * i / 12) + 0.02, 1.60 + 0.04 * math.sin(TAU * i / 12), -0.262) for i in range(13)]
    rg = M.tube('HarnessRing', ring, lambda t: (0.007, 0.007), n=6, up=(0, 0, 1))
    k.add(rg, 'gunmetal', W.torso(0.0), 1.0)
    # back mount plate (leather) under the ring
    mp = [[(lerp(-0.05, 0.09, i / 3), y, -0.25) for i in range(4)] for y in (1.54, 1.60, 1.66)]
    plate = M.panel('MountPlate', mp, k.col)
    M.shrinkwrap(plate, jb, 0.022)
    M.solidify(plate, 0.008, 1.0)
    M.bevel(plate, 0.002, 1)
    M.apply_modifiers(plate)
    k.add(plate, 'brown', W.torso(0.0), 1.0)


def build_legs_gear(k):
    """greige rib socks: the ankle shows between the cropped hem and the boot"""
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        sr = [M.hring(y, r, r * 0.92, 12, cx=hx, cz=cz, rz_back=rb) for y, r, cz, rb in ((0.42, 0.080, 0.0, 0.092), (0.35, 0.074, -0.002, 0.082), (0.28, 0.066, 0.0, 0.066), (0.21, 0.070, 0.0, 0.070))]
        sock = M.loft('Sock' + side, sr, True, False, False, None, None, k.col)
        k.add(sock, 'greige', W.shin_to_foot((0.10, 0.20)), 1.0)


def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        # low-mid cut shaft with a padded collar
        sr = [M.hring(y, r, r * 1.08, 14, cx=hx, cz=-0.012) for y, r in ((0.255, 0.094), (0.245, 0.104), (0.22, 0.106), (0.16, 0.104), (0.11, 0.102), (0.08, 0.100))]
        shaft = M.loft('BootShaft' + side, sr, True, False, False, None, None, k.col)
        M.subsurf(shaft, 1)
        M.apply_modifiers(shaft)
        k.add(shaft, 'boot', W.shin_to_foot(), 1.0)
        collar = [M.hring(y, r, r * 1.08, 14, cx=hx, cz=-0.012) for y, r in ((0.262, 0.098), (0.240, 0.110))]
        pc = M.loft('BootCollar' + side, collar, True, False, False, None, None, k.col)
        M.solidify(pc, 0.010, 1.0)
        M.apply_modifiers(pc)
        k.add(pc, 'charcoal', W.shin_to_foot(), 1.0)
        # foot: chunky, high toe box
        secs = []
        for z, w, top, bot in ((-0.120, 0.054, 0.11, 0.05), (-0.090, 0.090, 0.18, 0.045), (-0.02, 0.098, 0.18, 0.045),
                               (0.06, 0.102, 0.160, 0.045), (0.14, 0.100, 0.128, 0.045), (0.20, 0.090, 0.112, 0.046), (0.252, 0.062, 0.090, 0.05)):
            ring = []
            for i in range(14):
                a = TAU * i / 14
                c, s = math.cos(a), math.sin(a)
                cyy = (top + bot) / 2
                hh = (top - bot) / 2
                ring.append((hx + w * M.se(c, 2.6), cyy + hh * M.se(s, 2.4), z))
            secs.append(ring)
        foot = M.loft('BootFoot' + side, secs, True, True, True, None, None, k.col)
        k.add(foot, 'boot', W.shin_to_foot(), 1.0)
        # charcoal fabric side panel (tech boot)
        side_panel = M.panel('BootPanel' + side, [[(hx + sx * 0.104, y, z) for z in (-0.07, -0.01, 0.05)] for y in (0.07, 0.12, 0.165)], k.col)
        M.shrinkwrap(side_panel, foot, 0.004)
        M.solidify(side_panel, 0.004, 1.0)
        M.apply_modifiers(side_panel)
        k.add(side_panel, 'charcoal', W.rigid('ankle' + side), 1.0)
        # chunky lugged sole: midsole + outsole with a heel step
        for nm, y0, y1, grow, mat in (('BootMidsole', 0.022, 0.050, 1.0, 'greige'), ('BootSole', 0.0, 0.024, 1.03, 'rubber')):
            so = []
            for y in (y0, y1):
                ring = []
                for i in range(18):
                    a = TAU * i / 18
                    c, s = math.cos(a), math.sin(a)
                    ring.append((hx + 0.106 * grow * M.se(c, 2.4), y, 0.065 + (0.204 if s > 0 else 0.196) * grow * M.se(s, 2.2)))
                so.append(ring)
            sole = M.loft(nm + side, so, True, True, True, None, None, k.col)
            M.bevel(sole, 0.004, 1)
            M.apply_modifiers(sole)
            k.add(sole, mat, W.rigid('ankle' + side), 1.0)
        # lugs under the forefoot and heel
        for j, z in enumerate((-0.10, -0.05, 0.10, 0.16, 0.21)):
            lug = M.tube(f'Lug{j}' + side, [(hx - 0.07, 0.006, z), (hx + 0.07, 0.006, z)], lambda t: (0.006, 0.014), n=4, up=(0, 1, 0), p=6.0)
            k.add(lug, 'rubber', W.rigid('ankle' + side), 1.0)
        # rubber toe bumper
        tc = []
        for z, w, top in ((0.16, 0.104, 0.110), (0.21, 0.094, 0.098), (0.245, 0.072, 0.086), (0.266, 0.040, 0.072)):
            tc.append(arc_ring(z, w + 0.004, top - 0.045, 0, 180, 9, p=2.4))
        tc = [[(hx + px, 0.045 + pz, zz) for px, zz, pz in ring] for ring in tc]
        toe = M.loft('BootToe' + side, tc, False, False, False, k.col)
        M.solidify(toe, 0.006, 1.0)
        M.apply_modifiers(toe)
        k.add(toe, 'rubber', W.rigid('ankle' + side), 1.0)
        # greige laces through gunmetal hooks up the front
        lp = []
        for q in range(8):
            yy = lerp(0.12, 0.25, q / 7)
            lp.append((hx + (0.028 if q % 2 else -0.028), yy, 0.115 if yy < 0.17 else 0.104))
        laces = M.tube('Laces' + side, lp, lambda t: (0.0045, 0.0045), n=5, up=(0, 0, 1))
        M.shrinkwrap(laces, shaft, 0.004)
        M.apply_modifiers(laces)
        k.add(laces, 'greige', W.shin_to_foot(), 1.0)
        for q, yy in enumerate((0.19, 0.235)):
            for sgn in (-1, 1):
                hk = M.tube(f'Hook{q}{"ab"[sgn > 0]}' + side, [(hx + sgn * 0.040, yy, 0.098), (hx + sgn * 0.040, yy, 0.112)], lambda t: (0.006, 0.006), n=5)
                k.add(hk, 'gunmetal', W.shin_to_foot(), 1.0)
        # ankle strap with a gunmetal buckle
        st = [[(hx + 0.108 * math.cos(math.pi * j / 9), 0.20 + dz, 0.0 + 0.116 * math.sin(math.pi * j / 9)) for j in range(10)] for dz in (-0.013, 0.013)]
        s = M.loft('BootStrap' + side, st, False, False, False, k.col)
        M.solidify(s, 0.006, 1.0)
        M.apply_modifiers(s)
        k.add(s, 'brown', W.shin_to_foot(), 1.0)
        bk = M.tube('BootBuckle' + side, [(hx + sx * 0.108, 0.20, 0.0), (hx + sx * 0.120, 0.20, 0.0)], lambda t: (0.016, 0.012), n=4, up=(0, 1, 0), p=6.0)
        M.bevel(bk, 0.002, 1)
        M.apply_modifiers(bk)
        k.add(bk, 'gunmetal', W.shin_to_foot(), 1.0)


def build_accessories(k):
    # small gold ring earring (left ear)
    hc = k.hc
    pts = [(-0.252 + 0.012 * math.cos(TAU * i / 10), hc[1] - 0.095 + 0.012 * math.sin(TAU * i / 10), hc[2] - 0.004) for i in range(11)]
    e = M.tube('Earring', pts, lambda t: (0.0028, 0.0028), n=6, up=(1, 0, 0))
    k.add(e, 'brass', W.rigid('head'), 1.0)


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
    guard = M.tube('SwordGuard', M.catmull(gp, 2), lambda t: (0.030 * (0.35 + 0.65 * math.sin(math.pi * t) ** 0.5), 0.034 * (0.5 + 0.5 * math.sin(math.pi * t) ** 0.5)),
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


# ============================================================================ artist head (Human Decision 3 = B)
# The face is modelled by a human 3D artist in Blender. When the artist's file exists, it replaces the
# procedural head (build_head + build_face_parts); everything else -- hair, body, clothing, equipment,
# rig -- is frozen and built exactly as before. Contract: docs/CHARACTER_HEAD_HANDOFF.md.
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
ARTIST_HEAD = 'art/characters/warrior/head/warrior_main_head.blend'
# object name -> (material role, rigid bone, texel boost, required)
FACE_PARTS = {
    'Head':   ('skin', 'head', 1.8, True),
    'EyeL':   ('eye', 'eyes', 4.5, True),
    'EyeR':   ('eye', 'eyes', 4.5, True),
    'BrowL':  ('brow', 'head', 1.5, True),
    'BrowR':  ('brow', 'head', 1.5, True),
    'Mouth':  ('mouth', 'head', 2.5, True),
    'EarL':   ('skin', 'head', 1.2, False),
    'EarR':   ('skin', 'head', 1.2, False),
}


def artist_head_path():
    if os.environ.get('SF_HEAD_SOURCE') == 'procedural':
        return None
    path = os.environ.get('SF_ARTIST_HEAD') or os.path.join(ROOT, ARTIST_HEAD)
    return path if os.path.exists(path) else None


def check_artist_head(objs):
    """contract problems of an artist head file (names, eye UVs, applied transforms). [] = ok"""
    problems = []
    for name, (_m, _b, _w, req) in FACE_PARTS.items():
        ob = objs.get(name)
        if ob is None:
            if req:
                problems.append(f'missing object {name}')
            continue
        if ob.type != 'MESH':
            problems.append(f'{name} is not a mesh')
            continue
        mw = ob.matrix_world
        if any(abs(mw[i][j] - (1.0 if i == j else 0.0)) > 1e-4 for i in range(4) for j in range(4)):
            problems.append(f'{name}: transforms not applied (Ctrl+A > All Transforms)')
        if name.startswith('Eye') and 'eyeuv' not in ob.data.uv_layers:
            problems.append(f'{name}: no "eyeuv" UV layer (the painted eye texture is mapped through it)')
        if ob.modifiers:
            problems.append(f'{name}: unapplied modifiers {[m.type for m in ob.modifiers]}')
    return problems


def build_artist_head(k, path):
    """append the artist's head parts (Blender coordinates, already in place) into the kit."""
    import bpy
    names = list(FACE_PARTS)
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in names if n in src.objects]
    objs = {}
    for ob in dst.objects:
        if ob is None:
            continue
        k.col.objects.link(ob)
        objs[ob.name.split('.')[0]] = ob
    problems = check_artist_head(objs)
    if problems:
        raise RuntimeError('artist head ' + path + ': ' + '; '.join(problems))
    for name, ob in objs.items():
        mat, bone, boost, _req = FACE_PARTS[name]
        ob.name = name
        k.add(ob, mat, W.rigid(bone), boost)
    k.hc, k.R = (0.0, k.P['head'][1], -0.045), k.B['headR']   # hair / neck are placed from these, unchanged
    k.head_source = 'artist:' + os.path.relpath(path, ROOT)
    return objs['Head']


# ============================================================================ entry

def build(spec, make, eye_img, col):
    mats = materials(make, eye_img)
    k = Kit(spec, col)
    artist = artist_head_path()
    if artist:
        build_artist_head(k, artist)
    else:                                       # procedural blockout (variant F), until the artist's head lands
        head = build_head(k, mats)
        build_face_parts(k, mats, head)
        k.head_source = 'procedural:' + (os.environ.get('SF_HEAD_VARIANT') or HEAD_VARIANT)
    if os.environ.get('SF_HEAD_ONLY'):        # design review: the bare head (no hair / costume)
        build_neck(k)
        return k, mats, build_greatsword(col)
    build_hair(k, mats)
    build_neck(k)
    # CHARACTER-REBUILD-003 (DEC-056/057): the new main costume from the setting sheets (warrior_costume.py).
    # Stage 2 = silhouette: the v4 inner torso, arms and hands stay underneath until stage 3 replaces them.
    build_inner(k)
    build_sleeves(k, details=False)
    build_hands(k)
    import warrior_costume
    warrior_costume.build_costume(k)
    weapon = build_greatsword(col)
    return k, mats, weapon


META = {
    'id': 'warrior_main',
    'classKey': 'warrior',
    'title': 'Techwear Swordsman',
    'out_glb': 'public/models/characters/warrior/warrior_main.glb',
    'out_blend': 'art/characters/warrior/warrior_main.blend',
    # 'frozen': lifted for the rebuild (DEC-056/057); regenerated at rebuild stage 7 (.ai/reports/CHARACTER-REBUILD-002-plan.md)
    'work_dir': 'art/characters/warrior/rebuild',
    'atlas': 1024,
    'weapon_node': 'weapon_greatsword',
    'lod1_ratio': 0.32,
    'eye': {'iris_top': 0x1c262e, 'iris_mid': 0x3c5160, 'iris_low': 0x8fa3ad, 'rim': 0x0f1418}, 'lod2_ratio': 0.12,
}
