"""The party members standing in the tavern and at the campfire: the player characters' own parts, posed and baked as still figures (build_tavern.py --set cast)."""
import importlib

import numpy as np

ROLES = ('warrior', 'mage', 'archer', 'rogue')
FEET = dict(hipL=(-3, 0, -4), hipR=(3, 0, 4), kneeL=(4, 0, 0), kneeR=(2, 0, 0), ankleL=(-1, 0, 0), ankleR=(-5, 0, 0))
POSES = {
    'warrior': {'stand': dict(FEET, waist=(1, -4, 0), head=(3, 6, 0), shoulderR=(2, 0, 9), elbowR=(-22, -8, 0), shoulderL=(-2, 0, -9), elbowL=(-24, 8, 0))},
    'mage': {'stand': dict(FEET, waist=(1, 4, 0), head=(3, -5, 0), shoulderR=(-6, 0, 7), elbowR=(-40, -30, 0), shoulderL=(-16, 0, -12), elbowL=(-56, 0, 0))},
    'archer': {'stand': dict(FEET, waist=(1, 3, 0), head=(2, 5, 0), shoulderR=(3, 0, 7), elbowR=(-18, -8, 0), shoulderL=(0, 0, -8), elbowL=(-26, 10, 0))},
    'rogue': {'stand': dict(FEET, waist=(4, 4, 0), head=(3, -6, 0), shoulderR=(-10, 0, 8), elbowR=(-58, -44, 0), shoulderL=(-8, 0, -10), elbowL=(-34, 12, 0))},
}


def _one(rule_bone):
    return lambda p, P: {rule_bone: 1.0}


def make(n):
    def f():
        if n == 'warrior':
            import garment as C
            HH = importlib.import_module('headhair')
            HH.face_style()
            p = C.parts()
            HH.style(short=.0)                                                 # the hair of build_next.swordsman_parts: the cast are the same people. Bake them again when the new hair is adopted
            p.update(HH.parts())
            ax, side, out, _ = C._sheath_frame()
            o = C.SHEATH_A + ax * C.SWORD_ORIGIN
            g = C.sword().map(lambda V: o + V[:, :1] * side + V[:, 1:2] * ax + V[:, 2:3] * out)
            p['weapon'] = dict(geo=g, rule=_one('sheath'), boost=1.0, mirror=False)
            return p, {}
        C = importlib.import_module(n)
        C.face_style()                                                         # first: it also sets the widths of the head
        p = C.parts()
        if n == 'mage':                                                        # upright in the left hand
            g = C.staff().map(lambda V: V + [-.2711, 1.330, .02])
            p['weapon'] = dict(geo=g, rule=_one('propL'), boost=.8, mirror=False)
        if n == 'archer':                                                      # across the back, the string to the outside
            a = np.radians(28)
            g = C.bow().map(lambda V: np.c_[V[:, 0] * np.cos(a) - V[:, 1] * np.sin(a), V[:, 1] * np.cos(a) + V[:, 0] * np.sin(a), V[:, 2]] + [.03, 1.72, -.36])
            p['weapon'] = dict(geo=g, rule=_one('waist'), boost=.8, mirror=False)
        return p, {}
    return f


def makers():
    return {n: make(n) for n in ROLES}
