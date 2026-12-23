"""CHARACTER-REBUILD-004 costume stage 2: carry parts modelled on the current body onto the sheet body (DEC-058/059).

The costume builders (warrior_main.py / warrior_costume.py) are written in metres against the current swordsman
body (rig_warrior). The sheet body (rig_warrior_sheet, E-10 = A) has other joint heights, a smaller head and other
widths. Rather than retyping ~180 literal heights, every vertex is carried from the current body to the sheet body
through the body landmarks both share, measured on the sheet (.ai/reports/img/CHARACTER-REBUILD-004/sheet-body.json):

  head   (head, face, hair):  one uniform scale about the chin, so the hair-mass top (2.64) and the chin land on the
                              sheet's (head_scale_vs_game = sheet hair-mass-to-chin / game's). The face is a
                              placeholder (on hold, Human Decision 4 = C); it is only carried, not redesigned.
  neck:                       shoulder -> chin span to the sheet's (the sheet neck is longer); x/z blend from the
                              torso width to the head scale.
  torso  (coat, inner, belts, gear; the pants seat also blends into the legs' x below the hip joint): heights
                              piecewise-linear through sole / ankle pivot / knee / crotch / hip joint / belt /
                              shoulder (above the shoulder: shifted, not stretched, so collars stay under the sheet
                              chin); x scaled by height (SKIRT_X, X_TORSO_HIP, the arm-centre ratio at the shoulder).
  legs   (pants legs, cuffs, boots, shins): heights below the knee from the sheet's costume (BOOT_TOP / PANT_Y /
                              SHIN_Y), above it as the torso; x moved with the leg centre (stanceW), widths kept (the
                              pants are sized to sheet 3 in warrior_costume.PANT_LEG).
  arms   (sleeves, gloves, arm boards): heights through shoulder / elbow / wrist / fingertip; x scaled by the
                              arm-centre ratio (as the torso at the shoulder); z shifted with the torso; the hand is
                              scaled about the wrist (y by the sheet's hand length, x/z by the geometric mean so it
                              does not look stretched).

Depth (z): the head scales with it; the torso is made shallower above the waist (Z_TORSO about Z_PIVOT, from the side
overlay), back to 1 at the collar; the arms take the torso's forward shift; legs keep it.
The output is the starting silhouette for stage 2, judged against the sheet overlay; it is not the stage result.
"""
import json
import math
import os

from .coords import bt, tb

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
SHEET_BODY = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004', 'sheet-body.json')

ARM_KEYS = ('Sleeve', 'Palm', 'Fingers', 'Thumb', 'GloveCuff', 'GloveTab', 'Knuckle', 'ArmBoard', 'ArmStrap')
LEG_KEYS = ('PantsLeg', 'PantCuff', 'Boot', 'Shin')
# sheet-3 costume heights (frame B, read on the 0.1 m ruler: .ai/reports/img/CHARACTER-REBUILD-004/stage2/ruler-*.jpg).
# The legs below the knee are not the body's: the sheet's boot top (0.38) and pant cuff (0.49-0.55) are where the
# costume puts them, so these parts take their own heights instead of the knee-to-ankle stretch
BOOT_TOP = (0.40, 0.38)                 # current boot shaft top -> sheet boot top (boots keep their shape, x0.95)
PANT_Y = [(0.385, 0.49), (0.44, 0.555)]  # current cuff bottom / top -> sheet cuff bottom / top, then the knee
# torso depth (side view): the sheet's coat is shallower front-to-back than the current one above the waist (stage-2
# overlay st2c, sheet 3 side: chest 0.43 vs 0.62 m, front edge 0.04 behind and back edge 0.13 in front). Scaled about
# Z_PIVOT (the chest front, so the front stays and the back comes in; st2d moved the front 0.03 back with the pivot at
# 0.06): (current y, scale)
# Above the shoulder it returns to 1 by 2.03 (collar, hood rim): the neck and the head keep their place.
# The arms take the same forward shift as the torso at their height (not the scale: the sleeves keep their depth).
Z_TORSO = [(1.157, 1.0), (1.327, 0.92), (1.65, 0.78), (1.9255, 0.72), (2.03, 1.0)]
Z_PIVOT = 0.20
# torso width (current y, x scale). Not the mannequin's hip / shoulder ratios (1.16 / 0.84): the coat is sized to the
# sheet's coat, which the hips do not push out the same way (stage-2 G3 / overlay st2f):
#   shoulder: the arm-centre ratio (0.271 / 0.30), so the cape over the shoulder moves with the sleeves under it
#   hip:      the sheet's coat half-width at the hands' height (0.31-0.33 m on the front ruler) -> 1.05
#   hem:      1.06, the coat skirts just outside the pants (now on the sheet's leg centres)
X_TORSO_HIP = 1.05
SKIRT_X = [(0.70, 1.10), (0.95, 1.06)]
# the coats below the crotch hang to the sheet's hem, not to the body's knee: sheet 3 has the mantle hem at about
# 0.65 m (flap tips 0.60, the back 0.62-0.70), below its knee (0.787); the current hem row 0.70 (above its knee 0.582)
# goes there (current y, sheet y). Above the crotch the torso table as before.
SKIRT_Y = (0.70, 0.64)
# and they hang further forward than the hips (sheet 3 side, hem / thigh bands: front edge 0.09-0.11 m ahead of the
# model's, back edge level): below the hip joint the depth grows about the back (SKIRT_ZB) up to SKIRT_Z at the hem
SKIRT_Z, SKIRT_ZB = 1.17, -0.28
HAND_BLEND = 0.03                       # m either side of the wrist over which the hand scale eases in
SHIN_Y = [(0.36, 0.34), (0.43, 0.53)]    # the bare shin between the boot and the cuff (warrior_costume.build_shins)
HEAD_MATS = ('hair',)
HEAD_KEYS = ('Head', 'Eye', 'Brow', 'Lash', 'Mouth', 'Nose', 'Ear', 'Iris', 'Lid', 'Tuft', 'Fringe', 'Side_', 'Back_',
             'Nape_', 'HairCap', 'Earring')


def _table(pairs, v, slope_hi=None):
    """piecewise linear through (src, dst) pairs (sorted by src); linear extrapolation at both ends
    (slope_hi overrides the slope above the last pair)"""
    assert all(a[0] < b[0] for a, b in zip(pairs, pairs[1:])), 'table not sorted by src'
    if v <= pairs[0][0]:
        (a0, b0), (a1, b1) = pairs[0], pairs[1]
        return b0 + (v - a0) * (b1 - b0) / (a1 - a0)
    for (a0, b0), (a1, b1) in zip(pairs, pairs[1:]):
        if v <= a1:
            return b0 + (v - a0) * (b1 - b0) / (a1 - a0)
    (a0, b0), (a1, b1) = pairs[-2], pairs[-1]
    s = slope_hi if slope_hi is not None else (b1 - b0) / (a1 - a0)
    return b1 + (v - a1) * s


def _smooth(e0, e1, v):
    t = min(1.0, max(0.0, (v - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def _sgn(x, w=0.04):
    return max(-1.0, min(1.0, x / w))


class BodyRemap:
    def __init__(self, src_spec, dst_spec, sheet_path=SHEET_BODY):
        with open(sheet_path, encoding='utf-8') as f:
            sb = json.load(f)
        g, d = sb['game_current'], sb['drawn']
        J, Wd = d['joints'], d['widths']
        Ps, Pd = src_spec['pos'], dst_spec['pos']
        self.chin_s, self.chin_d = g['chin'], J['chin']
        self.sh_s, self.sh_d = Ps['shoulderR'][1], Pd['shoulderR'][1]
        self.head_s = d['head_scale_vs_game']
        self.head_z = -0.045                                   # head centre z (warrior_main.build_head)
        self.y_torso = [(0.0, 0.0), (g['ankle_pivot'], Pd['ankleR'][1]), (g['knee'], J['knee']),
                        (g['crotch'], J['crotch']), (g['hip_joint'], J['hip_joint']),
                        (g['belt_waist_pivot'], d['row_inputs']['belt_hipY']), (self.sh_s, self.sh_d)]
        self.y_pant = PANT_Y + [q for q in self.y_torso if q[0] >= g['knee']]
        self.y_arm = sorted([(self.sh_s, self.sh_d), (g['elbow'], J['elbow']), (g['wrist'], J['wrist'])])
        self.wrist_s, self.wrist_d = g['wrist'], J['wrist']
        self.elbow_s = g['elbow']
        tip_s = 1.00                                           # current glove fingertip (FingersL/R lowest point)
        self.hand_y = (J['wrist'] - J['fingertip']) / (g['wrist'] - tip_s)
        self.hand_xz = math.sqrt(self.hand_y)
        self.crotch_s, self.hip_s = g['crotch'], g['hip_joint']
        # torso width scale by (current) height: shoulder outer, hip
        # below the hip joint the coat skirts hang free of the hips: back toward their own width at the hem (stage-2
        # overlay st2e, front and back: the skirt 0.08 m too wide each side with the hip scale held down to the hem)
        self.armc_s, self.armc_d = Ps['shoulderR'][0], Pd['shoulderR'][0]
        self.arm_x = self.armc_d / self.armc_s
        self.x_torso = SKIRT_X + [(g['hip_joint'], X_TORSO_HIP), (self.sh_s, self.arm_x)]
        self.y_coat = [q for q in self.y_torso if q[0] < g['ankle_pivot'] + 1e-6 or q[0] >= g['crotch']]
        self.y_coat = sorted(self.y_coat + [SKIRT_Y])
        self.hem_s = SKIRT_Y[0]
        self.legc_s, self.legc_d = Ps['hipR'][0], Pd['hipR'][0]
        self.pairs = {'y_torso': self.y_torso, 'y_arm': self.y_arm, 'x_torso': self.x_torso, 'arm_x': self.arm_x,
                      'leg_centre': (self.legc_s, self.legc_d), 'z_torso': Z_TORSO, 'z_pivot': Z_PIVOT,
                      'y_coat': self.y_coat, 'skirt_z': (SKIRT_Z, SKIRT_ZB),
                      'head_scale': self.head_s, 'hand_y': self.hand_y, 'hand_xz': self.hand_xz}

    # ---- per region (three coordinates)
    def head(self, p):
        s = self.head_s
        return (p[0] * s, self.chin_d + (p[1] - self.chin_s) * s, self.head_z + (p[2] - self.head_z) * s)

    def neck(self, p):
        x, y, z = p
        t = (y - self.sh_s) / (self.chin_s - self.sh_s)
        yy = self.sh_d + t * (self.chin_d - self.sh_d)
        tc = min(1.0, max(0.0, t))
        sx = self.x_torso[-1][1] + tc * (self.head_s - self.x_torso[-1][1])
        # depth: as the collar round it at the base (the torso's, Z_TORSO), the head's own at the chin
        zt = self._torso_z(z, y)
        return (x * sx, yy, zt + tc * (z - zt))

    def torso_y(self, y):
        return _table(self.y_torso, y, slope_hi=1.0)

    def torso(self, p, seat=False):
        x, y, z = p
        sx = _table(self.x_torso, min(max(y, self.x_torso[0][0]), self.sh_s))
        xt = x * sx
        if seat and y < self.hip_s:                           # the pants seat: where the legs part, blend into the leg
            w = _smooth(self.crotch_s - 0.10, self.hip_s, y)  # mapping (the coats hang free and keep the torso's)
            xt = w * xt + (1 - w) * self._leg_x(x, y)
        zt = self._torso_z(z, y)
        yy = self.torso_y(y)
        if not seat and y < self.crotch_s:                    # the coat skirts: to the sheet's hem, further forward
            yy = _table(self.y_coat, y)
        if not seat and y < self.hip_s:
            w = _smooth(self.hip_s, self.hem_s, y)
            zt = SKIRT_ZB + (zt - SKIRT_ZB) * (1 + w * (SKIRT_Z - 1))
        return (xt, yy, zt)

    def _torso_z(self, z, y):
        sz = _table(Z_TORSO, min(max(y, Z_TORSO[0][0]), Z_TORSO[-1][0]))
        return Z_PIVOT + (z - Z_PIVOT) * sz

    def _leg_x(self, x, y, side=None):
        """the legs move out with the leg centre (stanceW); their widths are the costume's own (PANT_LEG etc. are
        sized to sheet 3). side: -1 / +1 for a part of one leg (its inner edge may cross x = 0), else by the vertex"""
        return x + (side if side is not None else _sgn(x)) * (self.legc_d - self.legc_s)

    def _zshift(self, y):
        return Z_PIVOT * (1 - _table(Z_TORSO, min(max(y, Z_TORSO[0][0]), Z_TORSO[-1][0])))

    def leg(self, p, ytab=None, side=None):
        x, y, z = p
        yy = _table(ytab, y) if ytab else self.torso_y(y)
        xx = self._leg_x(x, y, side)
        if y >= self.crotch_s - 0.10:                         # the top of a pant leg: as the seat it meets
            w = _smooth(self.crotch_s - 0.10, self.hip_s, y)
            t = self.torso(p, seat=True)
            return (w * t[0] + (1 - w) * xx, yy if y < self.crotch_s else t[1], t[2])
        return (xx, yy, z)

    def seat(self, p, side=None):
        return self.torso(p, seat=True)

    def boot(self, p, side=None):
        return (self._leg_x(p[0], p[1], side), p[1] * BOOT_TOP[1] / BOOT_TOP[0], p[2])

    def pant(self, p, side=None):
        return self.leg(p, self.y_pant, side)

    def shin(self, p, side=None):
        return self.leg(p, SHIN_Y, side)

    def arm(self, p):
        x, y, z = p
        xx = x * self.arm_x                                   # the arm axis onto the sheet's shoulder (as the torso)
        # depth: the torso's forward shift; at the shoulder the torso's scale too (the sleeve head sits in the cape's
        # shoulder, which Z_TORSO makes shallower), eased out down to the elbow
        wt = _smooth(self.elbow_s, self.sh_s, y)
        zz = wt * self._torso_z(z, y) + (1 - wt) * (z + self._zshift(y))
        if y >= self.wrist_s + HAND_BLEND:
            return (xx, _table(self.y_arm, y), zz)
        # the hand: scaled about the wrist on the arm axis, eased in over HAND_BLEND either side of the wrist so the
        # glove cuff under the arm board's wrist ring is not kinked
        c = _sgn(x) * self.armc_d
        w = _smooth(self.wrist_s + HAND_BLEND, self.wrist_s - HAND_BLEND, y)
        sxz = 1 + w * (self.hand_xz - 1)
        ya = _table(self.y_arm, y)
        yh = self.wrist_d + (y - self.wrist_s) * self.hand_y
        return (c + (xx - c) * sxz, ya + w * (yh - ya), zz * sxz)

    # ---- per part
    def region(self, name, mat):
        if name == 'Neck':
            return 'neck'
        if mat in HEAD_MATS or name.startswith(HEAD_KEYS):
            return 'head'
        if any(k in name for k in ARM_KEYS):
            return 'arm'
        if name == 'PantsSeat':
            return 'seat'
        if name.startswith('Boot'):
            return 'boot'
        if name.startswith(('PantsLeg', 'PantCuff')):
            return 'pant'
        if name.startswith('Shin'):
            return 'shin'
        if name.startswith(LEG_KEYS):
            return 'leg'
        return 'torso'

    def apply(self, kit, log=print):
        counts = {}
        for name, d in kit.parts.items():
            reg = self.region(name, d['mat'])
            fn = getattr(self, reg)
            kw = {}
            if reg in ('pant', 'boot', 'shin') and name[-1] in 'LR':
                kw['side'] = -1.0 if name[-1] == 'L' else 1.0
            for v in d['obj'].data.vertices:
                v.co = tb(fn(bt(v.co), **kw))
            d['obj'].data.update()
            counts[reg] = counts.get(reg, 0) + 1
        log('  body remap (current -> sheet body):', counts)
        return counts
