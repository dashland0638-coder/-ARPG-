"""Swordsman main costume, rebuilt from the GPT setting sheets (CHARACTER-REBUILD-003, plan
.ai/reports/CHARACTER-REBUILD-002-plan.md §2). Seven layers, outermost first:
  1 hood mantle   brown hooded over-coat: open front, double cape over the shoulders, wide short sleeves, a big
                  hood lying on the back, uneven hem (front tips to the knee, back longer)
  2 mid coat      charcoal long coat under it, longer at the front tails, side slits
  3 inner         (stage 3) cream shirt, dark high neck
  4 belts / gear  (stage 3)
  5 pants         cropped balloon pants: full at the thigh and knee, gathered into a cuff above the boot
  6 gloves        (stage 3)
  7 boots         chunky boots above the ankle

Stage 2 (silhouette): the outer shapes of 1, 2, 5 and 7 as coarse cloth shells over the current body (the stage-1
inner torso, arms and hands stay underneath until stage 3).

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


def ring(y, rx, rzf, rzb, n, p=2.4, cx=0.0, cz=0.0):
    pts = []
    for i in range(n):
        r = TAU * i / n
        c, s = math.cos(r), math.sin(r)
        pts.append((cx + rx * M.se(c, p), y, cz + (rzf if s >= 0 else rzb) * M.se(s, p)))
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
    (1.960, 0.270, 0.170, 0.190, 30.0),
    (1.900, 0.350, 0.205, 0.225, 26.0),     # dropped shoulder over the arm
    (1.820, 0.330, 0.228, 0.248, 24.0),
    (1.700, 0.292, 0.232, 0.250, 24.0),     # under the arm: the body narrows, the sleeves carry the width
    (1.520, 0.266, 0.228, 0.246, 26.0),
    (1.340, 0.246, 0.214, 0.236, 32.0),     # belted waist (the belt sits on it at stage 3)
    (1.160, 0.312, 0.230, 0.258, 44.0),
    (0.980, 0.366, 0.246, 0.282, 56.0),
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
        drop = mantle_hem_drop if i == last else (lambda a, i=i: 0.35 * mantle_hem_drop(a) if i == last - 1 else 0.0)
        rings.append(arc(y, rx, rzf, rzb, gap, 25, p=2.5, drop=drop))
    shell(k, 'MantleCoat', rings, 'waxed', coat_rule(0.65), 0.014)


# double cape over the shoulders (two tiers), open at the front like the coat. Each tier hangs soft from the collar:
# its hem is cut on a diagonal, high at the front edges, lowest over the arms, a little lower again at the back, so
# it reads as draped cloth rather than a stacked armour plate.
CAPE_TIERS = [
    # name, rows (y, rx, rz front, rz back, gap), hem (front rise, back drop, wave)
    ('CapeLower', [(2.000, 0.222, 0.168, 0.184, 30.0), (1.950, 0.424, 0.250, 0.268, 24.0),
                   (1.840, 0.446, 0.306, 0.306, 22.0), (1.700, 0.458, 0.338, 0.320, 22.0)], (0.11, 0.03, 0.018)),
    ('CapeUpper', [(2.025, 0.218, 0.172, 0.188, 32.0), (1.975, 0.414, 0.262, 0.278, 26.0),
                   (1.880, 0.472, 0.326, 0.328, 24.0), (1.800, 0.488, 0.350, 0.340, 24.0)], (0.09, 0.02, 0.012)),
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
    for y, rx, rzf, rzb, dip in ((1.930, 0.184, 0.160, 0.175, 0.0), (1.990, 0.180, 0.152, 0.172, 0.0),
                                 (2.050, 0.172, 0.140, 0.168, 0.045), (2.080, 0.176, 0.140, 0.172, 0.075)):
        collar.append([(px, py - dip * max(0.0, (pz + 0.01) / rzf) ** 2, pz)
                       for px, py, pz in ring(y, rx, rzf, rzb, 18, p=2.2, cz=-0.01)])
    shell(k, 'HoodCollar', collar, 'brown', W.neck(), 0.016, closed=False)
    # the hood bag behind the neck: centred behind the upper back, wider at its middle, flattened against the back
    bag = []
    # shield-shaped: wide at the top where it folds over the cape, tapering to the hood's point between the shoulder
    # blades; flattened against the back (thin front-back), not a ball
    # lying ON the back of the cape: each row's front sits just behind the cape's back at that height (`back`, the
    # cape's centre-back depth: collar, upper tier, lower tier, then the coat)
    for y, rx, rzf, rzb, back in ((2.060, 0.170, 0.030, 0.050, 0.190), (1.980, 0.232, 0.045, 0.080, 0.285),
                                  (1.880, 0.238, 0.050, 0.085, 0.340), (1.780, 0.192, 0.045, 0.075, 0.352),
                                  (1.700, 0.112, 0.035, 0.055, 0.335), (1.630, 0.030, 0.020, 0.024, 0.285)):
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
        for y, ro, ri, rz, dx in ((sh[1] + 0.030, 0.116, 0.116, 0.120, 0.034), (sh[1] - 0.030, 0.132, 0.120, 0.134, 0.012),
                                  (sh[1] - 0.160, 0.130, 0.096, 0.134, 0.0), (el[1] + 0.060, 0.142, 0.082, 0.144, 0.0),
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


# y, outer r, inner r, front depth, back depth: balloon full at the thigh and the knee, dropping a little below the
# knee (the cloth's weight), then gathered hard into the cuff above the boot
PANT_LEG = [
    (1.080, 0.180, 0.098, 0.180, 0.192),
    (0.950, 0.212, 0.096, 0.200, 0.210),
    (0.800, 0.236, 0.096, 0.218, 0.220),
    (0.660, 0.258, 0.096, 0.236, 0.224),
    (0.560, 0.266, 0.094, 0.242, 0.222),     # fullest just below the knee: the balloon drops with its weight
    (0.490, 0.248, 0.092, 0.226, 0.206),
    (0.445, 0.196, 0.086, 0.180, 0.170),
    (0.420, 0.130, 0.082, 0.124, 0.122),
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
        cr = [ring(y, r, r * 0.97, r * 1.12, 16, p=2.2, cx=hx, cz=-0.008) for y, r in ((0.440, 0.126), (0.410, 0.132), (0.385, 0.130))]
        shell(k, 'PantCuff' + side, cr, 'pants2', W.leg(False), 0.010, closed=True, levels=0)


# ---------------------------------------------------------------- 7 boots

def build_boots(k):
    for side, sx in (('L', -1), ('R', 1)):
        hx = k.P['ankle' + side][0]
        sr = [ring(y, rx, rz, rz * 1.05, 16, p=2.4, cx=hx, cz=-0.010) for y, rx, rz in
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
                rg.append((hx + w * M.se(c, 2.6), (top + bot) / 2 + (top - bot) / 2 * M.se(s, 2.4), z))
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
                rg.append((hx + 0.124 * g * M.se(c, 2.8), y, 0.072 + 0.222 * g * M.se(s, 2.6)))
            so.append(rg)
        sole = M.loft('BootSole' + side, so, True, True, True, None, None, k.col)
        k.add(sole, 'rubber', W.rigid('ankle' + side), 1.0)


def build_costume(k):
    """stage 2: the silhouette layers"""
    build_midcoat(k)
    build_mantle(k)
    build_sleeves(k)
    build_cape(k)
    build_hood(k)
    build_pants(k)
    build_boots(k)
