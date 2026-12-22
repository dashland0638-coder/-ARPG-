"""Swordsman main costume, rebuilt from the GPT setting sheets (CHARACTER-REBUILD-003, plan
.ai/reports/CHARACTER-REBUILD-002-plan.md §2). Seven layers, outermost first:
  1 hood mantle   brown hooded over-coat: open front, double cape over the shoulders, wide short sleeves, a big
                  hood lying on the back, uneven hem (front tips to the knee, back longer)
  2 mid coat      charcoal long coat under it, longer at the front tails, side slits
  3 inner         cream shirt with a dark high neck, slim sleeves to the wrist
  4 belts / gear  waist belt with a brass buckle, a slung sword belt with a frog on the left hip, a crossed chest
                  harness with a ring at the sternum, pouches on the hips
  5 pants         cropped balloon pants: full at the thigh and knee, gathered into a cuff above the boot
  6 gloves        fingerless leather gloves (the stage-1 hands) and leather arm boards on the forearms
  7 boots         chunky boots above the ankle: turned-down cuff, two buckled straps

Stage 2 (silhouette): the outer shapes of 1, 2, 5 and 7 as coarse cloth shells.
Stage 3 (structure and layers): 3, 4 and 6, boot details; the stage-1 inner torso and sleeves are replaced (the
stage-1 hands stay as the gloves).

Builder coordinates (three-style): y up, z forward (+z = the face), x = the figure's side. Ring angles: 90 deg =
front, 270 = back, 0 = +x. Units: metres, rig SF_Humanoid_L1 (5-head, height 2.64).
"""
import math

from sfchar import cloth as C
from sfchar import model as M
from sfchar import weights as W
from sfchar.model import lerp, smoothstep

TAU = math.tau
D = math.radians


def arc(y, rx, rzf, rzb, gap, n, p=2.4, cx=0.0, cz=0.0, drop=None):
    """open-front section ring at height y: from 90 + gap round the back to 90 + 360 - gap (degrees).
    drop(a_deg) lowers points (an uneven hem)."""
    pts = []
    a0, a1 = 90.0 + gap, 450.0 - gap
    for i in range(n):
        a = lerp(a0, a1, i / (n - 1))
        r = D(a)
        c, s = math.cos(r), math.sin(r)
        z = (rzf if s >= 0 else rzb) * M.se(s, p)
        pts.append((cx + rx * M.se(c, p), y - (drop(a % 360.0) if drop else 0.0), cz + z))
    return pts


def ring(y, rx, rzf, rzb, n, p=2.4, cx=0.0, cz=0.0, ri=None):
    """closed section ring. ri: x radius of the half toward the centre line (x = 0), for a leg part centred at cx:
    keeps the left and right boots / cuffs apart between the legs"""
    pts = []
    for i in range(n):
        r = TAU * i / n
        c, s = math.cos(r), math.sin(r)
        x = rx if ri is None or c * cx >= 0 else ri
        pts.append((cx + x * M.se(c, p), y, cz + (rzf if s >= 0 else rzb) * M.se(s, p)))
    return pts


def shell(k, name, rings, mat, rule, thickness=0.012, closed=False, levels=1):
    ob = C.garment(name, rings, thickness, k.col, closed=closed, levels=levels)
    M.apply_modifiers(ob)
    k.add(ob, mat, rule, 1.0)
    return ob


def coat_rule(follow=0.6, shoulder_pull=0.5):
    """above the belt the torso (shoulder tops follow the arms a little), below it a coat tail that swings partly
    with the thighs"""
    top, tail = W.torso(shoulder_pull), W.coat_tail(follow)

    def rule(p, P):
        return top(p, P) if p[1] >= P['waist'][1] else tail(p, P)
    return rule


# ---------------------------------------------------------------- 1 hood mantle

# y, rx, rz front, rz back, front gap (deg). The over-coat hangs from the shoulders: narrow at the collar, the
# shoulder line drops over the arm, the body is straight and roomy (not inflated), the skirt flares below the belt.
MANTLE = [
    (2.010, 0.170, 0.135, 0.150, 34.0),
    (1.960, 0.270, 0.170, 0.190, 32.0),
    (1.900, 0.350, 0.205, 0.225, 34.0),     # dropped shoulder over the arm
    (1.820, 0.330, 0.228, 0.248, 36.0),     # the lapels fall open: the harness and the inner layers show
    (1.700, 0.292, 0.232, 0.250, 38.0),     # under the arm: the body narrows, the sleeves carry the width
    (1.520, 0.262, 0.228, 0.246, 38.0),
    (1.340, 0.260, 0.216, 0.236, 40.0),     # waist: the belt goes round the mantle and cinches it (sheets 1-3)
    (1.160, 0.312, 0.236, 0.262, 48.0),
    (0.980, 0.366, 0.248, 0.284, 56.0),
    (0.820, 0.414, 0.262, 0.304, 64.0),
    (0.700, 0.446, 0.272, 0.318, 68.0),     # hem ring: A-line flare, open front (the drop shapes the uneven edge)
]


def mantle_hem_drop(a):
    """uneven hem: the two front tips hang to the knee, short at the sides (slits), the back falls a little lower.
    a = degrees (90 front, 270 back)."""
    tip = 0.0
    for c in (90.0 + 72.0, 90.0 - 72.0 + 360.0):        # just beside each front edge
        d = min(abs(a - c), 360 - abs(a - c))
        tip = max(tip, 0.16 * math.exp(-(d / 14.0) ** 2))
    side = -0.07 * math.exp(-(min(abs(a - 0), abs(a - 180), abs(a - 360)) / 18.0) ** 2)
    back = 0.08 * math.exp(-((a - 270.0) / 55.0) ** 2)
    return tip + side + back


def build_mantle(k):
    rings = []
    last = len(MANTLE) - 1
    for i, (y, rx, rzf, rzb, gap) in enumerate(MANTLE):
        # the uneven hem on the last ring, a third of it on the ring above so the tips hang from higher up
        scale = 1.0 if i == last else 0.35 if i == last - 1 else 0.0
        drop = (lambda a, f=scale: f * mantle_hem_drop(a)) if scale else None
        rings.append(arc(y, rx, rzf, rzb, gap, 25, p=2.5, drop=drop))
    shell(k, 'MantleCoat', rings, 'waxed', coat_rule(0.65), 0.014)


# double cape over the shoulders (two tiers), open at the front like the coat. Each tier hangs soft from the collar:
# its hem is cut on a diagonal, high at the front edges, lowest over the arms, a little lower again at the back, so
# it reads as draped cloth rather than a stacked armour plate.
CAPE_TIERS = [
    # name, rows (y, rx, rz front, rz back, gap), hem (front rise, back drop, wave)
    # stage 3: the second row lower and narrower, so each tier falls from the collar over the shoulder in a slope
    # instead of a flat shelf under the chin
    # REBUILD-004 stage 2: the upper rows narrower, so the shoulders slope down from the collar as on sheet 3
    # (front overlay st2d: the shelf at the shoulder was 0.12 m too wide each side; st2l: still 0.05-0.07)
    ('CapeLower', [(2.000, 0.218, 0.168, 0.184, 30.0), (1.930, 0.345, 0.232, 0.252, 24.0),
                   (1.840, 0.390, 0.300, 0.302, 22.0), (1.700, 0.460, 0.338, 0.320, 22.0)], (0.11, 0.03, 0.018)),
    ('CapeUpper', [(2.025, 0.218, 0.172, 0.188, 32.0), (1.955, 0.330, 0.246, 0.264, 26.0),
                   (1.880, 0.385, 0.320, 0.324, 24.0), (1.800, 0.470, 0.350, 0.340, 24.0)], (0.09, 0.02, 0.012)),
]


def cape_hem(rise, back, wave):
    def drop(a):
        front = math.exp(-((a - 90.0) / 70.0) ** 2) + math.exp(-((a - 450.0) / 70.0) ** 2)
        return -rise * front + back * math.exp(-((a - 270.0) / 60.0) ** 2) + wave * math.sin(D(5 * a))
    return drop


def build_cape(k):
    for name, rows, hem in CAPE_TIERS:
        rr = []
        n = len(rows)
        for j, (y, rx, rzf, rzb, gap) in enumerate(rows):
            f = (j / (n - 1)) ** 2                      # the diagonal cut grows toward the hem
            h = cape_hem(*hem)
            rr.append(arc(y, rx, rzf, rzb, gap, 25, p=2.3, drop=lambda a, f=f, h=h: f * h(a)))
        shell(k, name, rr, 'brown', W.torso(0.75), 0.012)


def build_hood(k):
    """the hood down on the back: a deep fold of cloth from the collar to the shoulder blades, with its rim lying
    round the neck in front (the high collar of the sheets)"""
    # the upper rows dip at the front, under the chin (2.035): high at the sides and back, open under the face
    collar = []
    # REBUILD-004 stage 2: up to the sheet's collar (2.19 on the sheet body = 2.11 here, body_remap)
    for y, rx, rzf, rzb, dip in ((1.930, 0.184, 0.160, 0.175, 0.0), (2.000, 0.180, 0.152, 0.172, 0.0),
                                 (2.070, 0.172, 0.140, 0.168, 0.050), (2.110, 0.176, 0.140, 0.172, 0.085)):
        collar.append([(px, py - dip * max(0.0, (pz + 0.01) / rzf) ** 2, pz)
                       for px, py, pz in ring(y, rx, rzf, rzb, 18, p=2.2, cz=-0.01)])
    shell(k, 'HoodCollar', collar, 'brown', W.neck(), 0.016, closed=False)
    # the hood bag behind the neck: centred behind the upper back, wider at its middle, flattened against the back
    bag = []
    # shield-shaped: wide at the top where it folds over the cape, tapering to the hood's point between the shoulder
    # blades; flattened against the back (thin front-back), not a ball
    # lying ON the back of the cape: each row's front sits just behind the cape's back at that height (`back`, the
    # cape's centre-back depth: collar, upper tier, lower tier, then the coat)
    # REBUILD-004 stage 2 (sheet 3 back / side): a short hood resting on the shoulders, 2.22 -> point 1.93 and 0.63
    # wide on the sheet body (here 2.124 -> 1.826, body_remap carries it), close to the back
    for y, rx, rzf, rzb, back in ((2.124, 0.290, 0.030, 0.045, 0.172), (2.050, 0.360, 0.040, 0.060, 0.205),
                                  (1.974, 0.280, 0.045, 0.066, 0.288), (1.900, 0.190, 0.040, 0.056, 0.332),
                                  (1.855, 0.100, 0.030, 0.040, 0.345), (1.826, 0.012, 0.012, 0.014, 0.350)):
        bag.append(ring(y, rx, rzf, rzb, 16, p=2.4, cz=-(back + rzf + 0.008)))
    ob = M.loft('HoodBag', bag, True, True, True, None, None, k.col)
    M.subsurf(ob, 1)
    M.apply_modifiers(ob)
    k.add(ob, 'brown', W.rigid('waist'), 1.0)


def sleeve_ring(y, cx, sx, r_out, r_in, rz, n, p=2.2):
    """arm section: the half away from the body (sx side) r_out wide, the half toward it r_in"""
    pts = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        r = r_out if c * sx >= 0 else r_in
        pts.append((cx + r * M.se(c, p), y, rz * M.se(s, p)))
    return pts


def build_sleeves(k):
    """wide short over-sleeves of the mantle: dropped shoulder, bell-shaped, ending at mid forearm (the inner
    sleeve and the glove's arm board show below)"""
    for side, sx in (('L', -1), ('R', 1)):
        sh = k.P['shoulder' + side]
        el = k.P['elbow' + side]
        x = sh[0]
        rr = []
        # y, outer half-width, inner half-width, depth, inward shift. The bell opens to the outside, front and back;
        # the inner side stays close to the arm so it hangs beside the coat, not into it
        # REBUILD-004 stage 2: the sleeve head further in and narrower, under the sloped cape shoulder (sheet 3: the
        # shoulders +-0.31-0.33 m)
        for y, ro, ri, rz, dx in ((sh[1] - 0.005, 0.104, 0.104, 0.110, 0.066), (sh[1] - 0.040, 0.115, 0.122, 0.132, 0.030),
                                  (sh[1] - 0.160, 0.130, 0.086, 0.134, 0.0), (el[1] + 0.060, 0.142, 0.082, 0.144, 0.0),
                                  (el[1] - 0.080, 0.170, 0.100, 0.168, 0.0), (el[1] - 0.180, 0.184, 0.102, 0.180, 0.0)):
            rr.append(sleeve_ring(y, x - sx * dx, sx, ro, ri, rz, 12))
        shell(k, 'MantleSleeve' + side, rr, 'waxed', W.arm(), 0.012, closed=True)


# ---------------------------------------------------------------- 2 mid coat

MIDCOAT = [   # y, rx, rz front, rz back, front gap (deg)
    (1.940, 0.200, 0.160, 0.175, 14.0),
    (1.820, 0.262, 0.200, 0.215, 12.0),
    (1.600, 0.252, 0.198, 0.214, 12.0),
    (1.340, 0.240, 0.190, 0.210, 14.0),
    (1.160, 0.280, 0.206, 0.236, 20.0),
    (0.980, 0.330, 0.224, 0.258, 26.0),
    (0.800, 0.386, 0.252, 0.280, 30.0),
]


def midcoat_hem_drop(a):
    """long front tails either side of the opening, slits at the sides, the back to the back of the knee"""
    tails = 0.0
    for c in (90.0 + 28.0, 90.0 - 28.0 + 360.0):
        d = min(abs(a - c), 360 - abs(a - c))
        tails = max(tails, 0.10 * math.exp(-(d / 22.0) ** 2))
    side = -0.05 * math.exp(-(min(abs(a - 0), abs(a - 180), abs(a - 360)) / 14.0) ** 2)
    back = 0.06 * math.exp(-((a - 270.0) / 50.0) ** 2)
    return tails + side + back


def build_midcoat(k):
    rings = []
    last = len(MIDCOAT) - 1
    for i, (y, rx, rzf, rzb, gap) in enumerate(MIDCOAT):
        rings.append(arc(y, rx, rzf, rzb, gap, 31, p=2.5, drop=midcoat_hem_drop if i == last else None))
    shell(k, 'MidCoat', rings, 'charcoal', coat_rule(0.7, 0.45), 0.010, levels=0)


# ---------------------------------------------------------------- 5 pants

def leg_ring(y, cx, sx, r_out, r_in, rzf, rzb, n=16, p=2.3):
    """leg section: the outer half (away from the centre line) fuller than the inner half"""
    pts = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        rx = r_out if c * sx >= 0 else r_in
        pts.append((cx + rx * M.se(c, p), y, (rzf if s >= 0 else rzb) * M.se(s, p)))
    return pts


# y, outer r, inner r, front depth, back depth. REBUILD-004 stage 2: sized to sheet 3 on the sheet body (heights here are
# the current body's, carried by sfchar.body_remap: 0.44 -> 0.555 cuff top, 0.50 -> 0.65 the fullest, 0.56 -> 0.75,
# 1.08 -> 1.21 under the coat). Each leg about 0.31 m wide round the sheet's leg centre (0.169) and 0.38 m deep at
# the balloon (front / side rulers), nearly even inside and out: the legs almost meet. The balloon drops below the knee
# with its weight and is gathered hard into the cuff
PANT_LEG = [
    (1.080, 0.150, 0.130, 0.170, 0.185),
    (0.950, 0.152, 0.138, 0.174, 0.188),
    (0.800, 0.152, 0.140, 0.178, 0.192),
    (0.660, 0.154, 0.142, 0.182, 0.195),
    (0.560, 0.158, 0.146, 0.186, 0.196),
    (0.500, 0.162, 0.150, 0.186, 0.196),     # fullest just below the knee (0.65 on the sheet body)
    (0.465, 0.148, 0.138, 0.170, 0.180),     # the overhang above the cuff
    (0.445, 0.108, 0.100, 0.120, 0.126),
    (0.420, 0.084, 0.080, 0.094, 0.096),     # inside the cuff
]


def build_pants(k):
    seat = [ring(y, rx, rzf, rzb, 20, p=2.3) for y, rx, rzf, rzb in
            ((1.380, 0.220, 0.170, 0.178), (1.260, 0.252, 0.192, 0.204), (1.150, 0.276, 0.208, 0.226),
             (1.070, 0.282, 0.212, 0.232))]
    ob = M.loft('PantsSeat', seat, True, False, True, None, (0.0, 1.02, 0.004), k.col)
    M.subsurf(ob, 1)
    M.apply_modifiers(ob)
    k.add(ob, 'pants', W.leg(), 1.0)
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['hip' + side][0]
        rr = []
        for y, ro, ri, zf, zb in PANT_LEG:
            # soft bloused folds where the full leg is gathered into the cuff
            f = smoothstep(0.55, 0.43, y)
            rg = leg_ring(y, hx, sx, ro, ri, zf, zb)
            rg = [(px, py + 0.012 * f * math.sin(5 * TAU * i / 16 + sx), pz) for i, (px, py, pz) in enumerate(rg)]
            rr.append(rg)
        ob = M.loft('PantsLeg' + side, rr, True, False, False, None, None, k.col)
        M.subsurf(ob, 1)
        M.apply_modifiers(ob)
        k.add(ob, 'pants', W.leg(), 1.0)
        # ribbed cuff gathering the leg above the boot
        # sheet 3: the ribbed cuff about 0.18 m wide and 0.24 m deep (front / side rulers)
        cr = [ring(y, r, r * 1.22, r * 1.32, 16, p=2.2, cx=hx, cz=-0.008) for y, r in
              ((0.440, 0.092), (0.410, 0.096), (0.385, 0.094))]
        shell(k, 'PantCuff' + side, cr, 'pants2', W.leg(False), 0.010, closed=True, levels=0)


# ---------------------------------------------------------------- 7 boots

def build_shins(k):
    """the bare shin between the boot top and the pant cuff (sheet 3: 0.38-0.49 on the sheet body; body_remap SHIN_Y
    carries 0.36-0.43 here onto 0.34-0.53, into the boot and the cuff at both ends)"""
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        rr = [ring(y, r, r * 0.92, r * 1.02, 12, p=2.2, cx=hx, cz=-0.012) for y, r in
              ((0.360, 0.050), (0.395, 0.054), (0.430, 0.058))]
        ob = M.loft('Shin' + side, rr, True, False, False, None, None, k.col)
        k.add(ob, 'skin', W.shin_to_foot(), 1.0)


def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        sr = [ring(y, rx, rz, rz * 1.05, 16, p=2.4, cx=hx, cz=-0.010, ri=0.090) for y, rx, rz in     # inner half narrow
              ((0.400, 0.120, 0.126), (0.370, 0.128, 0.134), (0.260, 0.126, 0.132), (0.160, 0.122, 0.130),
               (0.090, 0.120, 0.128))]
        ob = M.loft('BootShaft' + side, sr, True, False, False, None, None, k.col)
        M.subsurf(ob, 1)
        M.apply_modifiers(ob)
        k.add(ob, 'boot', W.shin_to_foot(), 1.0)
        secs = []
        for z, w, top, bot in ((-0.140, 0.070, 0.13, 0.040), (-0.100, 0.108, 0.20, 0.036), (-0.020, 0.116, 0.20, 0.036),
                               (0.070, 0.120, 0.172, 0.036), (0.160, 0.118, 0.140, 0.036), (0.230, 0.104, 0.124, 0.038),
                               (0.285, 0.070, 0.100, 0.042)):
            rg = []
            for i in range(16):
                a = TAU * i / 16
                c, s = math.cos(a), math.sin(a)
                ww = w if c * hx >= 0 else min(w, 0.096)      # the inner side clear of the other foot
                rg.append((hx + ww * M.se(c, 2.6), (top + bot) / 2 + (top - bot) / 2 * M.se(s, 2.4), z))
            secs.append(rg)
        foot = M.loft('BootFoot' + side, secs, True, True, True, None, None, k.col)
        k.add(foot, 'boot', W.shin_to_foot(), 1.0)
        # thick lugged sole with a heel step
        so = []
        for y, g in ((0.0, 1.0), (0.040, 1.04)):
            rg = []
            for i in range(20):
                a = TAU * i / 20
                c, s = math.cos(a), math.sin(a)
                gx = 0.124 if c * hx >= 0 else 0.100            # the inner edge clear of the other sole
                rg.append((hx + gx * g * M.se(c, 2.8), y, 0.072 + 0.222 * g * M.se(s, 2.6)))
            so.append(rg)
        sole = M.loft('BootSole' + side, so, True, True, True, None, None, k.col)
        k.add(sole, 'rubber', W.rigid('ankle' + side), 1.0)


# ---------------------------------------------------------------- 3 inner

INNER = [   # y, rx, rz front, rz back: the body under the clothes (cream shirt), then the dark high neck
    (1.300, 0.196, 0.150, 0.144), (1.440, 0.190, 0.148, 0.142), (1.600, 0.200, 0.156, 0.150),
    (1.740, 0.210, 0.158, 0.152), (1.850, 0.202, 0.148, 0.142), (1.925, 0.150, 0.116, 0.112),
]
NECK = [(1.925, 0.118, 0.104, 0.110), (1.975, 0.096, 0.090, 0.098), (2.030, 0.088, 0.084, 0.092),
        (2.070, 0.090, 0.086, 0.094)]


def build_inner(k):
    rr = [ring(y, rx, rzf, rzb, 16, p=2.3) for y, rx, rzf, rzb in INNER]
    ob = M.loft('InnerShirt', rr, True, True, False, None, None, k.col)
    k.add(ob, 'greige', W.torso(0.4), 0.8)
    nr = [ring(y, rx, rzf, rzb, 14, p=2.2, cz=-0.03) for y, rx, rzf, rzb in NECK]
    ob = M.loft('InnerNeck', nr, True, False, False, None, None, k.col)
    k.add(ob, 'charcoal', W.neck(), 1.0)
    # slim sleeves to the wrist (under the mantle's bell sleeves and the arm boards)
    for side, sx in (('L', -1), ('R', 1)):
        sh, el, x = k.P['shoulder' + side], k.P['elbow' + side], k.P['shoulder' + side][0]
        # REBUILD-004 stage 2: the shoulder ring 0.02 further in, with the mantle sleeve's head
        prof = ((sh[1] + 0.040, 0.060, 0.070, 0.050), (sh[1] - 0.010, 0.074, 0.090, 0.040),
                (sh[1] - 0.150, 0.080, 0.084, 0.0), (el[1] + 0.040, 0.066, 0.066, 0.0),
                (el[1] - 0.080, 0.070, 0.068, 0.0), (el[1] - 0.230, 0.058, 0.056, 0.0),
                (el[1] - 0.330, 0.050, 0.048, 0.0))
        rr = [M.hring(y, rx, rz, 10, cx=x - sx * dx) for y, rx, rz, dx in prof]
        ob = M.loft('InnerSleeve' + side, rr, True, True, False, None, None, k.col)
        k.add(ob, 'greige', W.arm(), 1.0)


# ---------------------------------------------------------------- 4 belts, harness, pouches

def _rows_r(rows, y, a):
    """radius of a garment table (y, rx, rz front, rz back[, ...]) at height y, angle a (degrees, 90 = front)"""
    rows = sorted(rows, key=lambda r: r[0])
    if y <= rows[0][0]:
        lo = hi = rows[0]
    elif y >= rows[-1][0]:
        lo = hi = rows[-1]
    else:
        hi = next(r for r in rows if r[0] >= y)
        lo = [r for r in rows if r[0] <= y][-1]
    t = 0.0 if hi[0] == lo[0] else (y - lo[0]) / (hi[0] - lo[0])
    rx, rzf, rzb = (lerp(lo[j], hi[j], t) for j in (1, 2, 3))
    r = D(a)
    c, s = abs(math.cos(r)), abs(math.sin(r))
    rz = rzf if math.sin(r) >= 0 else rzb
    p = 2.5
    return 1.0 / ((c / rx) ** p + (s / rz) ** p) ** (1.0 / p)


def on_coat(y, a, off):
    """a point `off` metres out from the mid coat at height y, angle a"""
    r = _rows_r(MIDCOAT, y, a) + off
    return (r * math.cos(D(a)), y, r * math.sin(D(a)))


def outer_r(obj, y, a, fallback):
    """radius of the outside of a built shell at height y, angle a (degrees, 90 = front): a ray from outside in,
    first hit. Builder coordinates (y up, z forward) map to Blender (x, -z, y)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    import bpy
    key = '_bvh_' + obj.name
    bvh = _BVH.get(key)
    if bvh is None:
        dg = bpy.context.evaluated_depsgraph_get()
        bvh = _BVH[key] = BVHTree.FromObject(obj, dg)
    r = D(a)
    d = Vector((math.cos(r), -math.sin(r), 0.0))
    hit = bvh.ray_cast(Vector((0.0, 0.0, y)) + d * 1.5, -d, 1.5)
    if hit[0] is None:
        return fallback
    return Vector((hit[0].x, hit[0].y, 0.0)).length


_BVH = {}


def on_mantle(k, y, a, off):
    """a point `off` metres out from the built mantle's outside; across its open front the belt runs on at the
    mantle's table radius (it closes the opening the way a belt over an open coat does)"""
    ob = k.parts['MantleCoat']['obj']
    r = outer_r(ob, y, a, _rows_r(MANTLE, y, a)) + off
    return (r * math.cos(D(a)), y, r * math.sin(D(a)))


def band(name, path_fn, n, width, thick, closed=False, col=None):
    """a flat strap along path_fn(t) -> (x, y, z) lying on the body: width along the body, thickness out from the
    vertical axis"""
    from mathutils import Vector
    pts = [Vector(path_fn(i / (n if closed else n - 1))) for i in range(n)]
    rings = []
    m = len(pts)
    for i, pnt in enumerate(pts):
        tan = (pts[(i + 1) % m] - pts[i - 1]) if closed or 0 < i < m - 1 else (pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)])
        out = Vector((pnt.x, 0.0, pnt.z)).normalized()
        side = out.cross(tan.normalized()).normalized()
        w, h = side * (width / 2), out * thick
        rings.append([tuple(pnt - w), tuple(pnt + w), tuple(pnt + w + h), tuple(pnt - w + h)])
    if closed:
        rings.append(rings[0])
    ob = M.loft(name, rings, True, not closed, not closed, None, None, col)
    M.weld(ob)
    M.apply_modifiers(ob)
    return ob


def frame_loop(name, c, w, h, r, nrm_a, col):
    """a rectangular metal frame (a buckle) centred at c, facing out at angle nrm_a"""
    a = D(nrm_a)
    tx, tz = -math.sin(a), math.cos(a)            # along the body, horizontal
    pts = []
    for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)):
        pts.append((c[0] + tx * u * w / 2, c[1] + v * h / 2, c[2] + tz * u * w / 2))
    return M.tube(name, pts, lambda t: (r, r), n=5, cap0=False, cap1=False, col=col)


BELT_Y = 1.330            # waist belt: round the outside of the mantle, cinching it (sheets 1-3, the back view)
SWORD_BELT = (1.215, 1.105)   # slung belt: high on the right hip, low on the left (the frog side)
FROG_A = 134.0            # the frog hangs at the front left, inside the mantle's opening (sheets: hilt front left)


def build_belts(k):
    ob = band('WaistBelt', lambda t: on_mantle(k, BELT_Y, 90.0 + 360.0 * t, 0.006), 28, 0.058, 0.008, closed=True,
              col=k.col)
    k.add(ob, 'brown', W.torso(0.2), 1.0)
    bk = frame_loop('WaistBuckle', on_mantle(k, BELT_Y, 90.0, 0.014), 0.070, 0.064, 0.0065, 90.0, k.col)
    k.add(bk, 'brass', W.torso(0.2), 1.0)

    def sword_path(t):
        a = 90.0 + 360.0 * t
        y = lerp(SWORD_BELT[0], SWORD_BELT[1], 0.5 - 0.5 * math.cos(D(a)))    # +x (right) high, -x (left) low
        return on_coat(y, a, 0.006)
    ob = band('SwordBelt', sword_path, 28, 0.040, 0.007, closed=True, col=k.col)
    k.add(ob, 'brown', W.coat_tail(0.5), 1.0)
    # the frog on the left hip: a leather loop hanging from the sword belt (the greatsword is carried in the hand;
    # the frog keeps the sheets' sword-carry detail)
    fx, fy, fz = on_coat(SWORD_BELT[1] - 0.05, FROG_A, 0.018)
    fr = band('SwordFrog', lambda t: (fx, SWORD_BELT[1] + 0.01 - 0.12 * t, fz), 4, 0.050, 0.010, col=k.col)
    k.add(fr, 'brown', W.coat_tail(0.6), 1.0)
    rg = frame_loop('FrogRing', on_coat(SWORD_BELT[1] - 0.11, FROG_A, 0.032), 0.040, 0.030, 0.005, FROG_A, k.col)
    k.add(rg, 'brass', W.coat_tail(0.6), 1.0)


def build_harness(k):
    """two straps crossed on the chest, meeting at a ring on the sternum; their ends go under the cape at the
    shoulders and under the waist belt"""
    ring_y = 1.640
    for name, a0 in (('HarnessR', 56.0), ('HarnessL', 124.0)):
        a1 = 180.0 - a0 + (12.0 if a0 < 90 else -12.0)

        def path(t, a0=a0, a1=a1):
            y = lerp(1.900, BELT_Y + 0.02, t)
            a = lerp(a0, a1, t)
            return on_coat(y, a, 0.006 + 0.004 * math.exp(-((y - ring_y) / 0.05) ** 2))
        ob = band(name, path, 9, 0.032, 0.006, col=k.col)
        k.add(ob, 'brown', W.torso(0.35), 1.0)
    rc = on_coat(ring_y, 90.0, 0.018)
    pts = [(rc[0] + 0.026 * math.cos(TAU * i / 10), rc[1] + 0.026 * math.sin(TAU * i / 10), rc[2]) for i in range(11)]
    ob = M.tube('HarnessRing', pts, lambda t: (0.006, 0.006), n=5, cap0=False, cap1=False, col=k.col)
    k.add(ob, 'brass', W.torso(0.3), 1.0)


def pouch(k, name, a, y, w, h, d, surf=None):
    """a leather pouch hanging on a belt at angle a: rounded box with a flap. surf(y, a, off) gives the surface it
    hangs on (default the mid coat)"""
    c = (surf or on_coat)(y, a, d / 2 + 0.010)
    r = D(a)
    out = (math.cos(r), 0.0, math.sin(r))
    side = (-math.sin(r), 0.0, math.cos(r))
    rows = []
    for v in (-0.5, -0.15, 0.5):
        ww = w * (0.9 if v < 0 else 1.0)
        dd = d * (0.85 if v < 0 else 1.0)
        rows.append([(c[0] + side[0] * u * ww / 2 + out[0] * q * dd / 2, c[1] + v * h, c[2] + side[2] * u * ww / 2 + out[2] * q * dd / 2)
                     for u, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    ob = M.loft(name, rows, True, True, True, None, None, k.col)
    M.bevel(ob, 0.006, 1)
    M.apply_modifiers(ob)
    k.add(ob, 'brown', W.coat_tail(0.5), 1.0)
    fl = band(name + 'Flap', lambda t: (c[0] + out[0] * (d / 2 + 0.004), c[1] + h * (0.52 - 0.45 * t),
                                        c[2] + out[2] * (d / 2 + 0.004)), 3, w * 1.04, 0.006, col=k.col)
    k.add(fl, 'boot', W.coat_tail(0.5), 1.0)


def build_pouches(k):
    # REBUILD-004: hung 6 mm further out, clear of the mid coat where the sheet body's longer hips round it out
    pouch(k, 'PouchR', 52.0, 1.150, 0.090, 0.100, 0.050, surf=lambda y, a, o: on_coat(y, a, o + 0.006))
    pouch(k, 'PouchL', 128.0, 1.090, 0.075, 0.085, 0.045)
    # the big pouch on the back, on the waist belt over the mantle (sheets 1-3 back view)
    pouch(k, 'BackPouch', 270.0, BELT_Y - 0.075, 0.130, 0.110, 0.055, surf=lambda y, a, o: on_mantle(k, y, a, o))


# ---------------------------------------------------------------- 6 arm boards (the gloves are the stage-1 hands)

def build_arm_boards(k):
    for side, sx in (('L', -1), ('R', 1)):
        el, x = k.P['elbow' + side], k.P['elbow' + side][0]
        rr = [M.hring(y, rx, rz, 12, cx=x) for y, rx, rz in
              ((el[1] - 0.225, 0.074, 0.070), (el[1] - 0.270, 0.068, 0.064), (el[1] - 0.345, 0.070, 0.066))]   # wide at the wrist: over the glove cuff
        ob = M.loft('ArmBoard' + side, rr, True, False, False, None, None, k.col)
        M.solidify(ob, 0.006, 1.0)
        M.apply_modifiers(ob)
        k.add(ob, 'brown', W.arm(cap_to_waist=0.0), 1.0)
        st = [M.hring(y, 0.080, 0.076, 12, cx=x) for y in (el[1] - 0.300, el[1] - 0.318)]
        ob = M.loft('ArmStrap' + side, st, True, False, False, None, None, k.col)       # thin: one surface
        k.add(ob, 'boot', W.arm(cap_to_waist=0.0), 1.0)


# ---------------------------------------------------------------- 7 boot details

def build_boot_details(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        # turned-down cuff: a short flared band below the boot mouth (the pant cuff blouses over the mouth above it)
        cr = [ring(y, rx, rz, rz * 1.05, 16, p=2.4, cx=hx, cz=-0.010, ri=0.100) for y, rx, rz in
              ((0.372, 0.132, 0.138), (0.340, 0.140, 0.146), (0.310, 0.136, 0.142))]
        shell(k, 'BootCuff' + side, cr, 'boot', W.shin_to_foot(), 0.008, closed=True, levels=0)
        for i, y in enumerate((0.255, 0.200)):      # the lower strap clear of the instep (stage 3 R1)
            sr = [ring(y + dy, 0.133, 0.139, 0.146, 16, p=2.4, cx=hx, cz=-0.010, ri=0.096) for dy in (0.014, -0.014)]
            ob = M.loft('BootStrap%d%s' % (i, side), sr, True, False, False, None, None, k.col)   # thin: one surface
            k.add(ob, 'brown', W.shin_to_foot(), 1.0)
            bk = frame_loop('BootBuckle%d%s' % (i, side), (hx + sx * 0.140, y, 0.02), 0.030, 0.030, 0.004,
                            0.0 if sx > 0 else 180.0, k.col)
            k.add(bk, 'brass', W.shin_to_foot(), 1.0)


def build_costume(k):
    """stage 2: the silhouette layers; stage 3: inner, gear, arm boards, boot details"""
    _BVH.clear()
    build_inner(k)
    build_midcoat(k)
    build_mantle(k)
    build_sleeves(k)
    build_cape(k)
    build_hood(k)
    build_pants(k)
    build_boots(k)
    build_shins(k)
    build_belts(k)
    build_harness(k)
    build_pouches(k)
    build_arm_boards(k)
    build_boot_details(k)
