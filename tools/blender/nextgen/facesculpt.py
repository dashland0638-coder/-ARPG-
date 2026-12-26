"""CHARACTER-FACE-REBUILD-001: a head whose face is modelled, not only painted.

What was wrong before (headhair.head): the head was a smooth egg with a nose; eyes, lids and lips existed only in the
texture. From any other angle than the front the eyes lay flat on the cheek and the far eye was all white.

Here the head is one surface: for every row (height) a cross section of its own width, depth and squareness, read from the
design sheets' front and side heads, with the features added on top in depth (sockets, brow ridge, bridge, tip and wings of
the nose, cheek bones, lips, chin). The eyes are openings: the lids lie over an eyeball, have a thickness and a rim, and
the eyeball is a mesh of its own. The lids of every expression are shapes of the same mesh (morph targets).

Units: wire px of sheet 4's head (.002514 m): x from the centre line, row downwards (eye line 213, chin 279),
z from the tip of the nose (0) backwards. The distance from the eye line to the chin is 66 px.
Everything that makes a person is in a Spec: each character has its own (never a copy with another colour).
"""
import copy
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [p for p in (HERE, os.path.dirname(HERE)) if p not in sys.path]

import facepaint as FP  # noqa: E402
from geo import Geo, norm  # noqa: E402

U = .002514                                  # one px in metres, before the head's own scale
AXIS = -79.0                                 # the sections are drawn round this depth (the ears' plane)
FACE_AZ = 78.0
TOP, BOTTOM = 176.0, 278.6                   # the rows of the face mesh
CR = dict(row=186.0, z=-72.0, w=59.5, h=63.0, d=67.0)       # the cranium: an ellipsoid (sheet 4)
FACE_V, FACE_TOP = .826, .992                                 # the face takes this much of a tile's height; the eyeballs lie under it

SPEC = dict(
    # half width of the face by row: brow, eye, cheek bone, under the nose, mouth, jaw, chin (sheets 1 and 3, front heads)
    width=[(186, 59.5), (189, 59.5), (198, 58.8), (206, 57.6), (213, 55.9), (224, 52.6), (234, 49.6), (243, 45.0), (250, 41.8), (257, 36.8),
           (264, 30.8), (270, 25.4), (274, 20.2), (277, 14.4), (278.6, 10.0)],
    # the centre line in profile, without nose and lips (sheets 1, 3 and 4, side heads)
    depth=[(186, -5.0), (188, -5.0), (192, -6.0), (198, -9.4), (205, -13.6), (212, -16.0), (222, -17.0), (232, -15.6), (241, -14.4), (248, -14.4), (254, -14.9), (260, -16.6), (265, -16.9), (269, -16.8), (273, -18.4), (276, -21.6), (278, -26.0), (278.6, -28.6)],
    # how square each section is (2 = an ellipse): the front of the face is flatter at the eyes than at the chin
    square=[(186, 2.0), (189, 2.0), (200, 2.2), (213, 2.42), (228, 2.45), (243, 2.35), (257, 2.15), (270, 2.0), (278.6, 1.9)],
    nose=dict(height=[(198, 0), (203, .5), (208, 1.8), (214, 3.9), (220, 7.0), (226, 11.5), (229.5, 15.0), (231.5, 15.8), (234, 14.7), (236.5, 11.4),
                      (239, 7.4), (241, 4.0), (243.5, 1.3), (246, 0)],
              half=[(198, 6.0), (206, 4.8), (214, 4.1), (222, 4.2), (228, 4.6), (233, 5.2), (238, 5.8), (246, 5.8)],
              wing=(5.7, 237.2, 2.2, 2.6, 1.7), nostril=(3.4, 241.0, 1.7, 1.0, -.8)),
    # (x, row, sigma x, sigma row, height)
    masses=dict(brow=(25, 198.0, 17, 5.5, .8), socket=(27, 207.5, 15, 6.0, -1.7), inner=(11.5, 210, 4.5, 6.5, -1.7),
                cheek=(31, 232, 13, 10, 2.5), low_cheek=(25, 247, 11, 9, 1.3), muzzle=(0, 251, 17, 10, .4),
                chin=(0, 269.5, 11, 6.5, .9), crease=(0, 262.4, 9, 2.6, -.8), philtrum=(0, 247.0, 1.5, 2.4, -.5)),
    lips=dict(row=254.8, half=12.3, upper=1.7, lower=2.3, groove=.9),
    eye=dict(x=27.2, row=213.4, w=26.4, h=13.0, tilt=8.0, z=-23.6, yaw=23.0, rx=20.0, ry=19.0, thick=1.35),
)


# The archer (sheet 7, the only drawing of her face: main-pattern-sheet-v4.png, turned upright, eye line to chin = 66).
# Against the swordsman: eyes wider and further apart, thin brows close to them, a short flat nose, a small mouth lower down,
# full cheeks to the mouth and then a small chin. There is no side view: her profile is a proposal (flatter brow and nose).
ARCHER = dict(
    width=[(186, 59.5), (189, 59.5), (198, 58.0), (206, 55.6), (213, 53.4), (224, 49.6), (234, 46.6), (243, 43.0), (250, 41.0), (257, 37.0),
           (264, 31.4), (270, 23.6), (274, 17.0), (277, 11.0), (278.6, 7.8)],
    jaw=[(-20, 0), (28, .8), (36, 2.9), (45, 6.4), (52, 11.4), (62, 18.9), (73, 25.5), (84, 31), (140, 31)],
    depth=[(186, -5.0), (188, -5.0), (192, -5.7), (198, -8.2), (205, -11.8), (212, -14.4), (222, -15.6), (232, -14.8), (241, -13.9), (248, -14.3), (254, -15.2), (260, -16.8), (265, -16.8), (269, -16.6), (273, -18.5), (276, -21.9), (278, -26.2), (278.6, -28.6)],
    square=[(186, 2.0), (189, 2.0), (200, 2.18), (213, 2.36), (228, 2.40), (243, 2.32), (257, 2.02), (270, 1.70), (278.6, 1.58)],
    nose=dict(height=[(200, 0), (205, .4), (210, 1.3), (216, 2.8), (222, 5.0), (228, 9.1), (231.5, 12.6), (233.5, 13.4), (236, 12.4), (238.5, 9.6),
                      (241, 5.4), (243, 2.8), (245.0, .9), (246, 0)],
              half=[(200, 5.6), (208, 4.4), (216, 3.7), (224, 3.8), (230, 4.2), (235, 4.7), (240, 5.1), (246, 5.1)],
              wing=(5.0, 239.2, 2.0, 2.4, 1.3), nostril=(3.0, 242.6, 1.5, .9, -.65)),
    masses=dict(brow=(25, 198.0, 17, 5.5, .4), socket=(30, 207.5, 15, 6.0, -1.4), inner=(12.0, 210, 4.5, 6.5, -1.3),
                cheek=(30, 235, 13, 10, 1.7), low_cheek=(23, 250, 12, 10, .9), muzzle=(0, 252, 16, 11, .2),
                chin=(0, 270.5, 9, 6.0, .5), crease=(0, 263.8, 7.5, 2.8, -.3), philtrum=(0, 248.6, 1.4, 2.2, -.45)),
    one=.94, under=25.6,                                                                 # the lower face is one round form, as the hawkeye's: they are the same person
    lips=dict(row=256.6, half=10.6, upper=1.7, lower=2.2, groove=.85),
    eye=dict(x=29.6, row=215.8, w=29.4, h=11.6, tilt=5.5, z=-23.0, yaw=27.0, rx=18.0, ry=19.0, thick=1.3, iris_up=2.5),
    ear=dict(size=.84, row=232.0, out=20.0),
    paint=dict(skin=0xf3b8a1, brow=0x5f4236, lash=0x261a18, lip=0xbd584e, white=0xdcd2cc, blush=.8, blush_col=0xf48b7c,
               iris=(0x3c413b, 0x676e63, 0x999f8d, 0x242724, 0x161816), iris_r=8.6, pupil=.34,
               brow_at=((13.0, 201.6), (26, 197.6), (41, 193.6)), brow_th=(2.0, 2.4, 1.0), brow_bow=.9, lash_th=1.9, low_lash=.35, mouth_th=1.5),
    # her resting mouth goes down a little at the corners
    exp=dict(neutral=dict(mouth=dict(w=12.4, curve=-1.5, open=0)), closed=dict(mouth=dict(w=12.4, curve=-1.2, open=0))),
)

# The hawkeye (sheet 7, the only drawing of her: main-pattern-sheet-v4.png, turned upright; her head is turned about 14 degrees to
# her left, so the widths were fitted to both contours at that angle). Next to the archer: taller, rounder eyes with
# level corners, calm brows, a heavier dark lid, a higher nose, softer lips and a rounder jaw. No side view exists: her profile is a proposal.
HAWKEYE = dict(
    width=[(186, 59.5), (189, 59.5), (198, 58.2), (206, 56.4), (213, 54.2), (224, 50.9), (234, 47.4), (243, 43.2), (250, 40.2), (257, 37.3),
           (264, 30.8), (270, 20.8), (274, 11.2), (277, 6.0), (278.6, 3.4)],
    jaw=[(-20, 0), (28, .8), (36, 2.9), (45, 5.8), (52, 11.0), (62, 18.8), (73, 25.5), (84, 31), (140, 31)],
    depth=[(186, -5.0), (188, -5.0), (192, -5.9), (198, -8.6), (205, -12.4), (212, -15.2), (222, -16.4), (232, -15.2), (241, -14.2), (248, -14.7), (254, -15.6), (260, -16.5), (265, -16.1), (269, -15.8), (273, -17.9), (276, -21.8), (278, -26.2), (278.6, -28.8)],
    square=[(186, 2.0), (189, 2.0), (200, 2.16), (213, 2.32), (228, 2.36), (243, 2.28), (257, 2.0), (270, 1.64), (278.6, 1.5)],
    nose=dict(height=[(200, 0), (205, .5), (210, 1.7), (216, 3.6), (222, 6.2), (227, 9.6), (230.5, 12.4), (233, 13.3), (235.5, 12.2), (238, 9.6),
                      (240.5, 5.2), (242.5, 2.6), (245.0, .8), (246, 0)],
              half=[(200, 5.4), (208, 4.2), (216, 3.5), (224, 3.6), (230, 4.1), (235, 4.7), (240, 5.2), (246, 5.2)],
              wing=(5.1, 238.4, 2.0, 2.4, 1.3), nostril=(3.1, 241.8, 1.5, .9, -.4)),
    masses=dict(brow=(25, 197.5, 17, 5.5, .5), socket=(29, 207.0, 15, 6.5, -1.6), inner=(12.0, 210, 4.5, 6.5, -1.5),
                cheek=(29, 235, 13, 10, 1.6), low_cheek=(23, 250, 12, 10, .8), muzzle=(0, 252, 16, 11, .2),
                chin=(0, 270.5, 9, 6.0, .5), crease=(0, 263.8, 7.5, 2.8, -.3), philtrum=(0, 249.0, 1.4, 2.2, -.45)),
    one=.94, under=25.6,
    lips=dict(row=257.0, half=10.2, upper=1.8, lower=2.2, groove=.85),
    eye=dict(x=27.9, row=215.2, w=27.6, h=11.7, tilt=3.6, z=-23.6, yaw=26.0, rx=18.0, ry=19.0, thick=1.3, iris_up=2.5),
    ear=dict(size=.92, row=229.0, out=26.0),
    paint=dict(skin=0xf4bba4, brow=0x5a3f37, lash=0x1d1615, lip=0xb4503f, white=0xdbd1cb, nose_shade=.62, blush=1.0, blush_col=0xf0897a,
               iris=(0x2c2422, 0x4f433d, 0x8d7d6e, 0x191413, 0x0f0c0c), iris_r=8.8, pupil=.36,
               brow_at=((13.0, 199.4), (26, 196.4), (40, 195.2)), brow_th=(2.6, 2.8, .7), brow_bow=.9, lash_th=2.4, low_lash=.35, mouth_th=1.9),
    exp=dict(neutral=dict(mouth=dict(w=12.4, curve=-.7, open=0)), closed=dict(mouth=dict(w=12.4, curve=-.6, open=0))),
)

# The war knight (sheet 7: main-pattern-sheet-v4.png, a front view; eye line to chin = 66, the chin's last px lies behind the collar).
# A grown man: narrow stern eyes whose lids press down towards the nose, straight brows that sink to it, the longest and strongest nose
# so far with a clear underside, a wide straight mouth and a lean jaw that stays broad to a blunt chin. No side view: his profile is a proposal.
WARKNIGHT = dict(
    width=[(186, 59.5), (189, 59.5), (198, 57.4), (206, 53.8), (213, 51.0), (224, 47.4), (234, 43.9), (243, 40.0), (250, 37.4), (257, 34.7),
           (264, 31.4), (270, 23.3), (274, 14.4), (277, 9.3), (278.6, 6.5)],
    jaw=[(-20, 0), (28, .7), (37, 2.4), (46, 4.7), (56, 7.8), (66, 11.6), (74, 16.6), (81, 23.6), (88, 28), (140, 28)],
    depth=[(186, -5.0), (188, -5.0), (192, -5.9), (198, -9.0), (205, -13.4), (212, -16.2), (222, -17.4), (232, -16.0), (241, -14.4), (248, -14.0), (254, -14.3), (260, -15.2), (265, -14.8), (269, -14.8), (273, -16.7), (276, -20.5), (278, -25.2), (278.6, -28.0)],
    square=[(186, 2.0), (189, 2.0), (200, 2.2), (213, 2.42), (228, 2.46), (243, 2.40), (257, 2.18), (270, 1.80), (278.6, 1.65)],
    nose=dict(height=[(198, 0), (203, .9), (208, 2.8), (214, 5.4), (220, 8.4), (226, 11.8), (230.5, 14.1), (234.0, 15.8), (237.0, 14.4), (239.4, 11.8),
                      (241.5, 7.2), (243.5, 3.4), (245.5, .8), (246, 0)],
              half=[(198, 6.2), (206, 4.8), (214, 4.2), (222, 4.3), (228, 4.8), (233, 5.4), (238, 5.9), (246, 5.9)],
              wing=(6.3, 239.4, 2.2, 2.6, 1.7), nostril=(3.6, 243.0, 1.7, 1.0, -.6)),
    masses=dict(brow=(24, 200.0, 17, 6.0, .9), socket=(27, 207.5, 15, 6.0, -1.8), inner=(11.5, 210, 4.5, 6.5, -1.9),
                cheek=(30, 231, 14, 10, 1.4), low_cheek=(23, 249, 12, 10, .5), muzzle=(0, 252, 17, 11, .4),
                chin=(0, 269.5, 11, 6.5, .9), crease=(0, 263.0, 9, 2.6, -.4), philtrum=(0, 249.0, 1.5, 2.4, -.5)),
    lash=.7, skin_floor=.44, hairline=(28, 54, 66), one=.90, under=26.5,
    lips=dict(row=255.9, half=13.4, upper=1.4, lower=2.0, groove=.85),
    eye=dict(x=27.4, row=214.4, w=26.6, h=8.2, tilt=3.0, press=2.4, hold=(3.3, 10.0), open_max=1.32, z=-23.8, yaw=23.0, rx=20.0, ry=19.0, thick=1.35, iris_up=1.2),
    ear=dict(size=.98, row=228.0, out=24.0),
    paint=dict(skin=0xf0b79b, brow=0x533524, lash=0x1b1614, lip=0xa9674f, white=0xd8d0cc, nose_shade=.74, nose_col=0x9c6a52, nose_at=(242.8, 6.4), blush=.35, blush_col=0xe88a74,
               iris=(0x2c3339, 0x4d5860, 0x828d92, 0x1b1f24, 0x101215), iris_r=7.6, pupil=.36,
               brow_at=((10.5, 207.0), (24, 203.6), (40, 200.2)), brow_th=(2.8, 3.4, 1.0), brow_bow=.6, lash_th=1.45, wing=1.07, low_lash=.25, mouth_th=1.7),
    exp=dict(neutral=dict(slant=1.6, mouth=dict(w=14.4, curve=-1.0, open=0)), closed=dict(mouth=dict(w=14.4, curve=-.9, open=0))),
)

# The berserker (sheet 7: main-pattern-sheet-v4.png, the head turned a little; both halves of the outline averaged). A young, strong man:
# long eyes half shut under one heavy lash line, brows drawn hard down to the nose, a strong nose with a broad blunt tip, a flat wide mouth
# with a full under-lip shadow, cheeks broad down to the mouth and a short rounded chin. No side view in this style: his profile is a
# proposal, with the lips behind the line from nose to chin (DEC-067 N-61).
BERSERKER = dict(
    width=[(186, 60.0), (189, 60.0), (198, 58.4), (206, 54.8), (213, 50.6), (224, 47.2), (234, 43.1), (243, 38.8), (250, 35.6), (257, 33.6),
           (264, 31.0), (270, 24.2), (274, 17.6), (277, 11.6), (278.6, 7.8)],
    jaw=[(-20, 0), (28, .6), (37, 2.6), (46, 6.0), (56, 10.4), (66, 15.4), (74, 19.6), (81, 23.6), (88, 28), (140, 28)],
    depth=[(186, -5.2), (188, -5.2), (192, -5.9), (198, -8.6), (205, -12.8), (212, -16.2), (222, -17.0), (232, -15.4), (241, -14.0), (248, -13.7), (254, -14.0), (260, -15.0), (265, -14.8), (269, -14.8), (273, -16.7), (276, -20.5), (278, -25.2), (278.6, -28.0)],
    square=[(186, 2.0), (189, 2.0), (200, 2.2), (213, 2.42), (228, 2.46), (243, 2.38), (257, 2.16), (270, 1.80), (278.6, 1.65)],
    nose=dict(height=[(200, 0), (205, .9), (210, 2.8), (216, 5.2), (222, 8.0), (228, 11.0), (232.0, 12.8), (235.5, 14.1), (238.4, 13.7), (240.6, 11.5),
                      (242.6, 7.0), (244.4, 3.3), (246.4, .8), (247, 0)],
              half=[(200, 6.4), (208, 5.0), (216, 4.4), (223, 4.6), (229, 5.2), (234, 5.9), (239, 6.3), (247, 6.2)],
              wing=(6.6, 240.4, 2.3, 2.6, 1.7), nostril=(3.8, 244.0, 1.8, 1.0, -.6)),
    masses=dict(brow=(24, 201.0, 17, 6.0, 1.2), socket=(26, 208.5, 15, 6.0, -1.8), inner=(11, 211, 4.5, 6.5, -2.0),
                cheek=(30, 232, 16, 12, 1.0), low_cheek=(24, 250, 14, 12, .5), muzzle=(0, 252, 17, 11, .3),
                chin=(0, 269.5, 11, 6.5, .9), crease=(0, 262.4, 10, 2.6, -.5), philtrum=(0, 249.6, 1.5, 2.2, -.4)),
    lash=.7, skin_floor=.44, one=.90, under=26.5,
    lips=dict(row=255.7, half=13.8, upper=1.3, lower=2.0, groove=.9),
    eye=dict(x=26.0, row=215.4, w=26.0, h=7.3, tilt=3.4, press=2.6, hold=(3.3, 10.0), open_max=1.36, z=-23.8, yaw=23.0, rx=20.0, ry=19.0, thick=1.35, iris_up=1.3),
    ear=dict(size=.87, row=232.6, out=24.0, z=-85.0),
    paint=dict(skin=0xecb090, brow=0x42221c, lash=0x1c1110, lip=0x9c5c46, white=0xd6c8bc, nose_shade=.68, nose_col=0xa06650, nose_at=(243.6, 6.8), blush=.45, blush_col=0xe08468,
               iris=(0x34201a, 0x523528, 0x80604c, 0x1d1210, 0x110c0b), iris_r=7.6, pupil=.36,
               brow_at=((9.5, 210.4), (22, 206.0), (37, 200.8)), brow_th=(3.6, 4.4, 1.3), brow_bow=.5, lash_th=2.2, wing=1.05, low_lash=.25, mouth_th=1.9),
    exp=dict(neutral=dict(slant=2.0, mouth=dict(w=14.8, curve=-.9, open=0)), closed=dict(mouth=dict(w=14.8, curve=-.8, open=0))),
)

# The mage (sheet 7: main-pattern-sheet-v4.png, a front view whose head leans about 5 degrees; turned upright, both halves of the outline
# averaged). A young woman: large calm eyes set wide under a soft heavy lash, thin arched red-brown brows, a small nose whose bridge
# hardly shows, a small mouth, full cheeks and a short round chin. No side view: her profile is a proposal behind the E line (DEC-067 N-61).
# The archmage is the same person later on (N-63).
MAGE = dict(
    width=[(186, 59.5), (189, 59.5), (198, 58.4), (206, 56.8), (213, 54.6), (224, 51.0), (234, 46.2), (243, 42.8), (250, 40.6), (257, 38.0),
           (264, 32.2), (270, 24.0), (274, 15.2), (277, 8.4), (278.6, 5.2)],
    jaw=[(-20, 0), (28, .8), (36, 3.0), (45, 6.6), (52, 10.6), (62, 17.0), (73, 24.6), (84, 31), (140, 31)],
    depth=[(186, -5.0), (188, -5.0), (192, -5.7), (198, -8.2), (205, -11.8), (212, -14.2), (222, -15.0), (232, -14.4), (241, -13.7), (248, -14.2), (254, -15.1), (260, -16.3), (265, -16.1), (269, -15.9), (273, -17.9), (276, -21.6), (278, -26.2), (278.6, -28.8)],
    square=[(186, 2.0), (189, 2.0), (200, 2.16), (213, 2.32), (228, 2.36), (243, 2.28), (257, 2.05), (270, 1.76), (278.6, 1.62)],
    nose=dict(height=[(202, 0), (207, .3), (212, 1.0), (218, 2.4), (224, 4.8), (230, 8.5), (233.5, 11.0), (236, 11.8), (238.4, 11.0), (240.6, 8.8),
                      (242.8, 4.8), (244.6, 2.3), (246.4, .7), (247, 0)],
              half=[(202, 5.4), (210, 4.2), (218, 3.5), (225, 3.6), (231, 4.0), (236, 4.5), (241, 4.9), (247, 4.9)],
              wing=(4.8, 240.8, 1.9, 2.3, 1.1), nostril=(2.9, 243.8, 1.4, .9, -.4)),
    masses=dict(brow=(25, 198.0, 17, 5.5, .3), socket=(30, 207.5, 15, 6.0, -1.3), inner=(12.5, 210, 4.5, 6.5, -1.2),
                cheek=(29, 235, 16, 13, 1.2), low_cheek=(23, 250, 14, 12, .7), muzzle=(0, 252, 16, 11, .2),
                chin=(0, 270.5, 9, 6.0, .5), crease=(0, 264.2, 7.5, 2.8, -.3), philtrum=(0, 249.4, 1.4, 2.2, -.4)),
    smooth_lid=.85, one=.90, under=25.6, lash=.8, hairline=(16, 50, 66),
    lips=dict(row=256.9, half=10.2, upper=1.6, lower=2.1, groove=.8),
    eye=dict(x=29.2, row=215.2, w=28.6, h=11.5, tilt=2.6, z=-22.6, yaw=27.0, rx=18.0, ry=19.0, thick=1.3, iris_up=2.2),
    ear=dict(size=.86, row=231.0, out=22.0),
    paint=dict(skin=0xf6c0ac, brow=0x8a5a50, lash=0x211820, lip=0xb85c4e, white=0xdcd2d0, nose_shade=.38, nose_col=0xc98d7a, blush=.85, blush_col=0xf48f80,
               iris=(0x2b2834, 0x5a566b, 0x9c98ae, 0x1d1a25, 0x121017), iris_r=9.3, pupil=.34,
               brow_at=((14.0, 201.6), (28, 200.2), (43, 200.6)), brow_th=(2.2, 2.7, 1.0), brow_bow=.5, brow_arc=1, lash_th=2.6, low_lash=.35, mouth_th=1.5),
    exp=dict(neutral=dict(mouth=dict(w=12.0, curve=-.5, open=0)), closed=dict(mouth=dict(w=12.0, curve=-.4, open=0))),
)

# The archmage is the mage later on (DEC-067 N-63), and her sheet's outline measures the same: the same skull, nose and jaw. What is
# different is what she does with it and what the sheet draws: heavier lids, warm grey eyes, brows sinking to the nose, a firmer mouth.
def archmage():
    s = copy.deepcopy(MAGE)
    s['eye'].update(h=10.1, tilt=1.6, iris_up=2.6)
    s['lips'].update(row=256.4)
    s['paint'].update(skin=0xf5bea8, brow=0x86584c, lash=0x231a19, lip=0xb06054, blush=.75, nose_shade=.44,
                      iris=(0x3a322f, 0x6f655f, 0xb0a598, 0x272120, 0x151111), iris_r=9.0,
                      brow_at=((13.0, 202.6), (27, 199.4), (42, 200.2)), brow_th=(2.5, 2.8, 1.0))
    s['exp'] = dict(neutral=dict(mouth=dict(w=12.2, curve=-1.5, open=0)), closed=dict(mouth=dict(w=12.2, curve=-1.2, open=0)))
    return s


# The shadow wanderer (sheet 7: main-pattern-sheet-v4.png, a front view leaning about 4 degrees; turned upright). A man: nearly black eyes
# half shut under a heavy flat lid, thin dark brows drawn down close over them, a slim nose, lean cheeks. The sheet shows him only down to
# the tip of the nose, where a grey cloth begins; nose base, mouth and chin are a proposal behind the E line (N-61), seen only in the studio.
def wanderer():
    s = copy.deepcopy(WARKNIGHT)
    s['width'] = [(186, 59.5), (189, 59.5), (198, 57.2), (206, 53.4), (213, 49.8), (224, 45.8), (234, 42.2), (243, 38.8), (250, 36.0), (257, 33.0),
                  (264, 29.4), (270, 22.0), (274, 14.0), (277, 9.0), (278.6, 6.3)]
    s['nose'].update(half=[(198, 5.8), (206, 4.5), (214, 3.9), (222, 4.0), (228, 4.4), (233, 5.0), (238, 5.5), (246, 5.5)])
    s['eye'].update(x=26.4, row=215.2, w=25.4, h=8.2, tilt=1.0, press=2.8, iris_up=1.7)
    s['ear'].update(size=.86, row=230.5, out=38.0, z=-81.0)
    s['masses'].update(brow=(23, 202.0, 17, 7.0, .8), cheek=(29, 231, 14, 10, 1.1))
    s['paint'].update(skin=0xeeb196, brow=0x2a2023, lash=0x15100f, lip=0x9f6350, white=0xc9bdb6, blush=.25, nose_shade=.62,
                      iris=(0x120f0e, 0x231e1b, 0x4a4038, 0x0b0909, 0x060505), iris_r=7.9,
                      brow_at=((10.5, 209.8), (22, 206.0), (37, 203.4)), brow_th=(2.7, 3.2, .9), lash_th=2.1, low_lash=.3)
    s.update(smooth_lid=True, mask=2.309)                                      # mask: the height of the cloth's upper edge, right under the tip of the nose
    s['exp'] = dict(neutral=dict(slant=1.4, mouth=dict(w=12.6, curve=-.7, open=0)), closed=dict(mouth=dict(w=12.6, curve=-.6, open=0)))
    s.pop('hairline')
    return s


OPEN_MAX = 1.10                              # how far beyond the resting face an expression may open the lids (use() sets the character's own)
EXP0 = copy.deepcopy(FP.EXP)                 # as facepaint has them, before a character's face_style() changes them


# The thief (sheet 7: main-pattern-sheet-v4.png, a front view leaning 2.6 degrees, turned upright; both halves of the outline agree within
# 2 px). A boy with a girl's fine features (DEC-067 N-67): the sheet's soft oval and short round chin, low heavy lids over near-black eyes,
# but level, fuller brows, a clear underside of the nose, a flat wide mouth and little red. His head is upright 6.5% shorter than wide in
# the game (headhair.configure(.925, .865)), so every width here is the sheet's / 1.069. No side view exists: his profile is a proposal.
ROGUE = dict(
    width=[(186, 59.5), (189, 59.5), (198, 57.8), (206, 56.0), (213, 53.8), (224, 49.4), (234, 44.6), (243, 41.0), (250, 39.4), (257, 37.8),
           (264, 32.2), (270, 23.2), (274, 15.4), (277, 8.8), (278.6, 5.2)],
    jaw=[(-20, 0), (28, .8), (36, 2.8), (45, 5.6), (52, 10.2), (62, 16.9), (73, 24.6), (84, 31), (140, 31)],
    depth=[(186, -5.0), (188, -5.0), (192, -5.8), (198, -8.3), (205, -11.9), (212, -14.4), (222, -15.4), (232, -14.7), (241, -13.9), (248, -14.4), (254, -15.3), (260, -16.4), (265, -16.1), (269, -15.8), (273, -17.8), (276, -21.6), (278, -26.2), (278.6, -28.8)],
    square=[(186, 2.0), (189, 2.0), (200, 2.16), (213, 2.32), (228, 2.36), (243, 2.28), (257, 2.05), (270, 1.76), (278.6, 1.62)],
    nose=dict(height=[(201, 0), (206, .4), (211, 1.3), (217, 2.9), (223, 5.3), (229, 9.0), (233.5, 12.0), (236.4, 12.9), (239, 11.9), (241.4, 9.2),
                      (243.4, 4.8), (245.2, 2.2), (246.8, .7), (247.4, 0)],
              half=[(201, 5.4), (209, 4.2), (217, 3.6), (224, 3.7), (231, 4.2), (236, 4.8), (241, 5.2), (247, 5.2)],
              wing=(5.1, 241.4, 2.0, 2.4, 1.2), nostril=(3.1, 244.4, 1.5, .9, -.5)),
    masses=dict(brow=(25, 198.0, 17, 5.5, .6), socket=(29, 207.5, 15, 6.0, -1.5), inner=(12.0, 210, 4.5, 6.5, -1.3),
                cheek=(31, 232, 17, 14, 1.2), low_cheek=(22, 250, 13, 11, .6), muzzle=(0, 252, 16, 11, .2),
                chin=(0, 270.5, 9, 6.0, .5), crease=(0, 264.0, 7.5, 2.8, -.4), philtrum=(0, 249.6, 1.4, 2.2, -.45)),
    smooth_lid=.85, one=.92, one_from=(211, 228), under=25.6, lash=.9,
    lips=dict(row=256.8, half=11.0, upper=1.5, lower=2.0, groove=.85),
    eye=dict(x=28.1, row=215.4, w=27.6, h=10.2, tilt=2.4, z=-23.2, yaw=26.0, rx=18.0, ry=19.0, thick=1.3, iris_up=2.6),
    ear=dict(size=.92, row=229.0, out=24.0),
    paint=dict(skin=0xf3bba5, brow=0x4a3631, lash=0x1a1415, lip=0xa9584a, white=0xdad0cb, nose_shade=.62, blush=.35, blush_col=0xf39a86,
               iris=(0x231d1c, 0x453a35, 0x85776d, 0x151110, 0x0d0a0a), iris_r=8.6, iris_w=.935, pupil=.36,
               brow_at=((12.0, 204.2), (27, 199.8), (41, 198.4)), brow_th=(2.8, 3.3, 1.2), brow_bow=.6, brow_arc=1, lash_th=2.3, low_lash=.4, mouth_th=1.8),
    exp=dict(neutral=dict(mouth=dict(w=12.6, curve=-.4, open=0)), closed=dict(mouth=dict(w=12.6, curve=-.3, open=0))),
)


def use(who, k='new'):
    """the spec of a character's modelled face; also sets the skin and the expressions for the paint.
    who has none: None. The swordsman's proposal B stays buildable (k='B')"""
    s = dict(warrior=lambda: variant('B' if k == 'B' else 'A'), archer=lambda: copy.deepcopy(ARCHER), hawkeye=lambda: copy.deepcopy(HAWKEYE),
             warknight=lambda: copy.deepcopy(WARKNIGHT), berserker=lambda: copy.deepcopy(BERSERKER), mage=lambda: copy.deepcopy(MAGE), archmage=archmage, wanderer=wanderer, rogue=lambda: copy.deepcopy(ROGUE)).get(who)
    if s is None:
        return None
    global OPEN_MAX
    s = s()
    OPEN_MAX = s['eye'].get('open_max', 1.10)
    FP.style(skin=dict(PAINT, **s.get('paint', {}))['skin'])                    # the baked skin (neck, ears, hands) has the same colour
    if who == 'warrior':                                                      # with the paint's own colour the game takes the shaded neck for cloth and leaves it dark (keep_skin)
        import mats
        mats.TABLE['skin'] = (0xe9ad8c,) * 3 + mats.TABLE['skin'][3:]
    FP.EXP.clear()
    FP.EXP.update(copy.deepcopy(EXP0))
    for n, q in s.get('exp', {}).items():
        FP.EXP[n].update(q)
    return s


def variant(k):
    """the proposals for the swordsman. A: the portraits (straight brows, narrow jaw), adopted. B: the bald model heads of the
    same sheets (rounder cheeks, taller eyes, calm brows)"""
    s = copy.deepcopy(SPEC)
    if k == 'B':
        s['width'] = [(r, w + 2.2 * math.exp(-((r - 254) / 14) ** 2)) for r, w in s['width']]
        s['eye'].update(h=14.4, tilt=6.5)
        s['lips'].update(half=12.0)
        s['paint'] = dict(brow_at=((10.5, 203.4), (25, 198.6), (41, 197.2)), brow_th=(2.2, 2.9, 1.0), brow_bow=1.4, iris_r=7.3, blush=.7)
    return s


def pchip(t):
    """a smooth curve through the points that never overshoots them"""
    x, y = np.array([q[0] for q in t], float), np.array([q[1] for q in t], float)
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    m = np.zeros(len(x))
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    m[0], m[-1] = d[0], d[-1]

    def f(q):
        q = np.clip(np.asarray(q, float), x[0], x[-1])
        i = np.clip(np.searchsorted(x, q) - 1, 0, len(h) - 1)
        s = (q - x[i]) / h[i]
        return (y[i] * (1 + 2 * s) + m[i] * h[i] * s) * (1 - s) ** 2 + (y[i + 1] * (3 - 2 * s) - m[i + 1] * h[i] * (1 - s)) * s * s
    return f


def soft(t, w=2.2):
    """pchip without its kinks: they show as bands in the light"""
    f = pchip(t)
    q = np.linspace(t[0][0], t[-1][0], 600)
    k = np.exp(-(np.linspace(-3, 3, 41)) ** 2 / 2)
    k /= k.sum()
    y = sum(c * f(q + d) for c, d in zip(k, np.linspace(-3 * w, 3 * w, 41)))
    fade = np.clip(np.minimum(q - q[0], q[-1] - q) / (3 * w), 0, 1)            # the ends stay where they are
    y = f(q) * (1 - fade) + y * fade
    return lambda v: np.interp(v, q, y)


sst = FP.sstep
bump = lambda x, r, c: c[4] * np.exp(-((x - c[0]) / c[2]) ** 2 - ((r - c[1]) / c[3]) ** 2)


class Sculpt:
    def __init__(self, spec=SPEC):
        self.s = spec
        self.fw, self.fz, self.fn = soft(spec['width']), soft(spec['depth']), soft(spec['square'])
        self.nh, self.nw = soft(spec['nose']['height'], .9), soft(spec['nose']['half'])
        self.open = self.outline()
        self.jaw = pchip(spec.get('jaw', [(-20, 0), (26, 0), (36, 2.0), (51, 10.5), (62, 20), (73, 28), (84, 31), (140, 31)]))
        self.back = pchip([(186, 60), (200, 58.5), (212, 55), (226, 46), (240, 36), (256, 30), (278.6, 27)])

    # ---- the plain head
    @staticmethod
    def axis(row):
        return AXIS + (CR['z'] - AXIS) * sst(CR['row'], 158, row)

    def section(self, row):
        """(half width, front depth from the axis, back depth, squareness) of the section at a row"""
        k = np.sqrt(np.clip(1 - ((CR['row'] - row) / CR['h']) ** 2, 0, 1))
        up = row < CR['row']
        w = np.where(up, CR['w'] * k, self.fw(row))
        f = np.where(up, CR['z'] + CR['d'] * k - self.axis(row), self.fz(row) - AXIS)
        b = np.where(up, self.axis(row) - CR['z'] + CR['d'] * k, self.back(row))
        return w, f, np.maximum(b, .3), np.where(up, 2.0, self.fn(row))

    def base(self, az, row):
        """x and z of the head without features"""
        az, row = np.broadcast_arrays(np.asarray(az, float), np.asarray(row, float))
        w, f, b, n = self.section(row)
        s, c = np.abs(np.sin(np.radians(az))), np.cos(np.radians(az))
        d = np.where(c >= 0, f, b)
        n = np.where(c >= 0, n, 2.0)
        size = lambda w: ((s / np.maximum(w, .02)) ** n + (np.abs(c) / np.maximum(d, .02)) ** n) ** (-1 / n)
        # the jaw's edge rises towards the ears (rise): the width is the one of the row where the skin ends up,
        # and the last rows turn in under the jaw to the neck
        low = row > CR['row'] + 25
        if low.any():
            back = -(self.axis(row) + size(w) * c)
            w = np.where(low, self.fw(row - self.rise(back) * sst(222, 277, row)), w)
            w = w + (np.minimum(w, self.s.get('under', 27.0) - 6.0 * sst(30, 60, np.abs(az))) - w) * sst(2, 20, np.abs(az)) * sst(265, 277.5, row)
        r = size(w)
        return r * np.sin(np.radians(az)), self.axis(row) + r * c

    def az_of(self, x, row):
        """the azimuth at which the plain head has this x (front half)"""
        x, row = np.broadcast_arrays(np.asarray(x, float), np.asarray(row, float))
        lo, hi = np.zeros(x.shape), np.full(x.shape, 90.0)
        for _ in range(40):
            m = (lo + hi) / 2
            less = self.base(m, row)[0] < np.abs(x)
            lo, hi = np.where(less, m, lo), np.where(less, hi, m)
        return np.sign(x) * (lo + hi) / 2

    # ---- the eye
    def eye_ab(self, x, row):
        """along (inner corner 0 .. outer corner w) and across (up) the +x eye"""
        e, t = self.s['eye'], math.radians(self.s['eye']['tilt'])
        dx, dy = x - e['x'] + e['w'] / 2 * math.cos(t), e['row'] - row + e['w'] / 2 * math.sin(t)
        return dx * math.cos(t) + dy * math.sin(t), dy * math.cos(t) - dx * math.sin(t)

    def eye_xr(self, a, b):
        e, t = self.s['eye'], math.radians(self.s['eye']['tilt'])
        dx, dy = a * math.cos(t) - b * math.sin(t), a * math.sin(t) + b * math.cos(t)
        return e['x'] - e['w'] / 2 * math.cos(t) + dx, e['row'] + e['w'] / 2 * math.sin(t) - dy

    def lids(self, a, ex=None):
        """heights of the upper and the lower lid over the line between the corners"""
        ex = ex or {}
        e = self.s['eye']
        u = np.clip(a / e['w'], 0, 1)
        s = np.sin(np.pi * u ** .86)
        top = e['h'] * .66 * np.maximum(s, 0) ** .66
        if 'press' in e:                                                       # a stern eye: the upper lid is lower towards the nose
            top = top - e['press'] * np.clip(1 - u * 1.25, 0, 1) * np.maximum(s, 0) ** .5
        bot = -e['h'] * .34 * np.maximum(np.sin(np.pi * u ** 1.25), 0) ** .85
        if ex.get('shut'):
            m = -e['h'] * (.17 if ex['shut'] == 1 else .10) * np.maximum(np.sin(np.pi * u), 0) ** .8
            if ex['shut'] == 3:                                                # pressed shut: a flatter line, pulled up by the cheek
                m = e['h'] * .03 * np.sin(np.pi * u)
            return m + .02, m - .02
        up, lo, sl = ex.get('up', 1), ex.get('lo', 1), ex.get('slant', 0)
        return top * up - sl * np.maximum(0, 1 - u * 1.4) * np.maximum(s, 0) ** .5, bot * lo

    def shift(self, a, b, ex):
        """where the lids of an expression take the skin at height b. The lash line moves whole, the skin above it stretches"""
        t0, l0 = self.lids(a)
        t1, l1 = self.lids(a, ex)
        over = lambda q, w, w1: np.clip((w1 - q) / (w1 - w), 0, 1)
        return np.where(b >= (t0 + l0) / 2, b + (t1 - t0) * over(b - t0, *self.s['eye'].get('hold', (1.8, 8.6))), b + (l1 - l0) * over(l0 - b, .8, 8.0))

    def eyeball(self, x, row):
        """depth of the eyeball's front under (x, row), +x eye"""
        e = self.s['eye']
        dx, dy = x - e['x'], row - e['row']
        return e['z'] - dx * math.tan(math.radians(e['yaw'])) - dx * dx / (2 * e['rx']) - dy * dy / (2 * e['ry'])

    def outline(self, ex=None, n=40):
        """the opening of the +x eye as a loop of (x, row), from the inner corner over the top"""
        w = self.s['eye']['w']
        a = w * (1 - np.cos(np.linspace(0, np.pi, n // 2 + 1))) / 2
        t, b = self.lids(a, ex)
        A, B = np.r_[a, a[-2:0:-1]], np.r_[t, b[-2:0:-1]]
        return np.stack(self.eye_xr(A, B), 1)

    # ---- the features
    def relief(self, x, row, ex=None):
        """what the features add to the depth at (x, row)"""
        s, ax = self.s, np.abs(x)
        m = (ex or {}).get('m', {})
        z = sum(bump(ax, row, c) for c in s['masses'].values())
        t = ax / self.nw(row)
        z = z + self.nh(row) * (.70 * np.exp(-np.abs(t) ** 2.1) + .30 * np.exp(-(t / 2.0) ** 2)) * (row > 198) * (row < 246)
        z = z + bump(ax, row, s['nose']['wing']) + bump(ax, row, s['nose']['nostril'])
        L = s['lips']
        h, k = L['half'] * m.get('wide', 1), m.get('lips', 1)
        c = L['row'] - m.get('curve', 0) * (np.minimum(ax / h, 1.2) ** 2 - .35) + self.dip(x) * (k == 1)
        w = np.maximum(0, 1 - (ax / h) ** 2)
        z = z + k * L['upper'] * np.exp(-((row - c + 3.6) / 2.1) ** 2) * w ** .8 * (1 - .22 * np.exp(-(ax / 1.8) ** 2))
        z = z + k * L['lower'] * np.exp(-((row - c - 3.5) / 2.3) ** 2) * np.maximum(0, 1 - (ax / (h * .86)) ** 2) ** .9
        z = z - k * L['groove'] * np.exp(-((row - c) / .85) ** 2) * sst(1.06, .86, ax / h)
        z = z - .6 * np.exp(-((ax - h - .6) / 2.4) ** 2 - ((row - c) / 2.0) ** 2)
        return z

    def rise(self, back):
        """how far the jaw's lower edge lies above the chin, by the depth behind the nose tip (side view of the sheet)"""
        return self.jaw(np.clip(back, -20, 140))

    @staticmethod
    def dip(x):
        """the line between closed lips: down in the middle, up beside it"""
        return .26 * np.exp(-(x / 3.4) ** 2) - .15 * np.exp(-((np.abs(x) - 5.6) / 2.8) ** 2)

    def dist(self, x, row, loop):
        """distance to the opening's outline"""
        a, b = loop, np.roll(loop, -1, 0)
        p = np.stack([x, row], -1)[..., None, :]
        t = np.clip(((p - a) * (b - a)).sum(-1) / np.maximum(((b - a) ** 2).sum(-1), 1e-9), 0, 1)
        return np.sqrt((((p - a) - t[..., None] * (b - a)) ** 2).sum(-1)).min(-1)

    def point(self, az, row, ex=None, loop=None):
        """(x, row, z) of the finished surface"""
        x, z = self.base(az, row)
        front = sst(FACE_AZ + 10, FACE_AZ - 12, np.abs(az))
        z = z + self.relief(x, row, ex) * front
        if loop is not None:
            ax = np.abs(x)
            near = (ax > 3) & (ax < 58) & (row > 190) & (row < 238)
            if near.any():
                q, r = ax[near], row[near]
                d = self.dist(q, r, loop)
                lid = self.eyeball(q, r) + self.s['eye']['thick']
                a, b = self.eye_ab(q, r)
                t0, l0 = self.lids(a)
                dn = np.where((a > 0) & (a < self.s['eye']['w']) & (b < t0) & (b > l0), 0, self.dist(q, r, self.open))
                z0 = z[near]
                k = 1.6
                h = np.clip(.5 + .5 * (lid - z0) / k, 0, 1)
                over = z0 * (1 - h) + lid * h + k * h * (1 - h)               # the lids lie over the ball wherever it stands higher
                z1 = z0 + (over - z0) * np.exp(-(dn / 7.0) ** 2) * sst(13, 9, dn)
                z1 = z1 + (lid - z1) * np.exp(-(d / 2.4) ** 2)
                z1 = z1 - (0 if (ex or {}).get('shut') else .12) * np.exp(-((b - self.lids(a, ex)[0] - 4.2) / .8) ** 2) * sst(2, 8, a) * sst(33, 24, a)   # the crease
                z = z.copy()
                z[near] = z0 + (z1 - z0) * sst(FACE_AZ - 1, FACE_AZ - 14, np.abs(np.broadcast_to(az, z.shape)[near]))    # nothing of the eye at the border: the skull does not know it
        # the jaw line rises towards the ears: the chin alone is the lowest place
        row = row - self.rise(-z) * sst(222, 277, row)
        return np.stack(np.broadcast_arrays(x, row, z), -1)

    def normal(self, az, row, ex=None, loop=None):
        k = np.array([1, -1, 1])                                                # rows run downwards
        wide = 1.0 if (ex or {}).get('shut') else sst(262, 272, np.broadcast_arrays(np.asarray(row, float), az)[0])   # broad steps on the lids and under the jaw
        side = sst(24, 46, np.abs(np.broadcast_arrays(np.asarray(az, float), row)[0])) * sst(228, 246, np.broadcast_arrays(np.asarray(row, float), az)[0])
        calm = self.s.get('calm', 0) * sst(12, 26, np.abs(np.broadcast_arrays(np.asarray(az, float), row)[0])) * sst(246, 258, np.broadcast_arrays(np.asarray(row, float), az)[0])
        e, g = .35 + 2.2 * wide + 6.0 * side + calm, .30 + 2.0 * wide + 6.0 * side + calm        # the cheek's side has no folds of its own
        along = (self.point(az + e, row, ex, loop) - self.point(az - e, row, ex, loop)) * k
        up = (self.point(az, row - g, ex, loop) - self.point(az, row + g, ex, loop)) * k
        n = norm(np.cross(along, up))
        # the nose keeps its silhouette but not all of its own shade: one hard key light would cut the face in two
        x, z = self.base(az, row)
        plain = lambda a, q: np.stack([*self.base(a, q), q], -1)[..., [0, 2, 1]]
        m = norm(np.cross((plain(az + e, row) - plain(az - e, row)) * k, (plain(az, row - g) - plain(az, row + g)) * k))
        w = ((.34 + .36 * sst(233, 238, row) * sst(250, 246, row)) * np.exp(-(x / 11.0) ** 2) * sst(200, 210, row) * sst(248, 240, row))[..., None]
        n = norm(n * (1 - w) + m * w)
        if self.s.get('smooth_lid') and (ex or {}).get('shut'):                 # a closed lid is one round form: the ring of its opening leaves no pleats
            a, b = self.eye_ab(np.abs(x), np.broadcast_to(row, np.shape(x)))
            w = self.s['smooth_lid'] * sst(-9, 0, a) * sst(self.s['eye']['w'] + 9, self.s['eye']['w'], a) * sst(-13, -8, b) * sst(20, 11, b)
            n = norm(n * (1 - w[..., None]) + m * w[..., None])
        low = .30 * sst(236, 254, row) * sst(286, 270, row) * sst(84, 40, np.abs(az))
        n = norm(n + np.stack([0 * low, low, 0 * low], -1))
        # under the jaw the skin turns to the neck: a soft shade, not a groove
        q = np.radians(az)
        out = np.stack([np.sin(q), 0 * q - .12, np.cos(q)], -1)
        t = .80 * sst(240, 268, row) * sst(16, 44, np.abs(az))
        t = np.maximum(t, self.s.get('even', 0) * sst(258, 266, row))[..., None]   # a small chin: its mound shows in the outline, not as a smudge
        n = norm(n * (1 - t) + norm(out) * t)
        if 'one' in self.s:                                                     # the lower face is lit as one round form, as it is drawn; lips and nose keep a part of their own shade
            # a small face shows every mound of cheek, mouth and chin as a dent: they stay in the outline only
            down = np.interp(row, [226, 246, 258, 265, 270, 274, 277, 278.6], [.10, .02, -.08, -.20, -.40, -.70, -1.05, -1.25]) * sst(100, 50, np.abs(az))
            q = q * (1 - .12 * sst(60, 20, np.abs(az)))
            form = norm(np.stack([np.sin(q), 0 * q + down, np.cos(q)], -1))
            L = self.s['lips']
            lips = np.exp(-(x / (L['half'] * .95)) ** 4 - ((row - L['row']) / 5.0) ** 4)
            nose = np.exp(-(x / 7.5) ** 4) * sst(249, 243, row)
            t = (self.s['one'] * sst(*self.s.get('one_from', (222, 242)), row) * (1 - .55 * np.maximum(lips, nose)))[..., None]
            n = norm(n * (1 - t) + form * t)
        return n


def metres(P):
    """px -> the unscaled head frame of headhair"""
    import headhair as HH
    P = np.asarray(P, float)
    return np.stack([P[..., 0] * U, HH.CHIN + (278 - P[..., 1]) * U, HH.NOSE_Z + P[..., 2] * U], -1)


# what an expression does to the shape: the lids as in facepaint.EXP, m: the mouth
def shape_of(name, side):
    e = FP.EXP[name]
    ex = {k: e[k] for k in ('up', 'lo', 'slant') if k in e}
    if name == 'neutral':
        ex = {}
    else:
        n = FP.EXP['neutral']
        for k in ('up', 'lo'):
            ex[k] = min(ex.get(k, n[k]) / n[k], OPEN_MAX)
    if e.get('shut'):
        ex = dict(shut=e['shut'])
    if e.get('shut_side') == side:
        ex = dict(shut=3)
    m = e['mouth']
    if name not in ('neutral', 'closed'):
        ex['m'] = dict(wide=m['w'] / 12.4, curve=m['curve'], lips=.35 if m['open'] else 1)
    return ex


def topology(S):
    """points (az, row) of the face mesh, its triangles, the ring of the opening of each eye"""
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    pts, gap, edges = [], [], []

    def put(az, row, g, force=False):
        q = np.array([az * .80, row])                                          # about px on the front of the face
        if not force:
            a, b = S.eye_ab(abs(float(S.base(az, row)[0])), row)
            t, l = S.lids(a)
            if 0 < a < S.s['eye']['w'] and l < b < t:                          # in the opening
                return None
        if not force and pts and (np.hypot(*(np.array(pts) - q).T) < np.maximum(np.array(gap), g) * .62).any():
            return None
        pts.append(q)
        gap.append(g)
        return len(pts) - 1

    # the border: shared with the skull, vertex by vertex
    A, R = border()
    ring = [(a, TOP) for a in A] + [(FACE_AZ, r) for r in R[1:-1]] + [(a, BOTTOM) for a in A[::-1]] + [(-FACE_AZ, r) for r in R[1:-1][::-1]]
    b = [put(a, r, 2.0, True) for a, r in ring]
    edges += [(b[i], b[(i + 1) % len(b)]) for i in range(len(b))]
    rim = {}
    for side in (1, -1):
        for off, n in ((0, 40), (1.3, 36), (2.5, 32), (3.7, 30), (5.0, 28), (6.6, 26), (9.6, 22)):
            L = S.outline(n=n if n % 2 == 0 else n + 1)
            c = L.mean(0)
            if off:
                t = np.roll(L, -1, 0) - np.roll(L, 1, 0)
                nrm = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]
                nrm *= np.sign((nrm * (L - c)).sum(1))[:, None]
                L = L + nrm * off
            az = S.az_of(L[:, 0], L[:, 1])
            ids = [put(side * a, r, .9 + off * .33, off == 0) for a, r in zip(az, L[:, 1]) if not off or a < FACE_AZ - 3]    # wide eyes: not past the face's border
            if not off:
                rim[side] = ids
                edges += [(ids[i], ids[(i + 1) % len(ids)]) for i in range(len(ids))]
    lip = S.s['lips']['row']
    for r, n in ((lip, 21), (lip - 1.3, 17), (lip + 1.4, 17), (lip - 3.4, 13), (lip + 3.6, 13), (lip - 5.6, 11), (lip + 6.2, 9)):
        for x in np.linspace(-15.5, 15.5, n):
            put(float(S.az_of(x, r)), r, 1.4)
    for r in np.arange(200, 248, 1.9):                                       # the nose
        for x in np.arange(-10.2, 10.3, 1.7 if r > 224 else 2.6):
            put(float(S.az_of(x, r)), r, 1.7 if r > 224 else 2.4)
    for r in np.arange(TOP + 6, BOTTOM - 1, 4.2):
        if r < 192 and int((r - TOP) / 4.2) % 2:
            continue
        w = float(S.section(np.array(r))[0])
        for x in np.r_[np.arange(0, w * .93, 4.4 if r > 192 else 8)]:
            for sg in ((1, -1) if x else (1,)):
                put(sg * float(S.az_of(x, r)), r, 4.2)
        for a in np.arange(float(S.az_of(w * .93, r)) + 7, FACE_AZ - 4, 8):
            for sg in (1, -1):
                put(sg * a, r, 5.0)
    if 'one' in S.s:                                                       # the chin's outline: enough points for a round line
        for r in (274.6, 271.4):
            for x in (0, 3.2, 6.4, 9.4, 12.2, 14.8, 17.2):
                for sg in ((1, -1) if x else (1,)):
                    put(sg * float(S.az_of(x, r)), r, 1.6)
    for r in (276.8,):                                                 # the chin's underside
        for a in (-55, -35, -20, -12, -7, -3, 0, 3, 7, 12, 20, 35, 55):
            put(a, r, 1.2)
    V, _, F, ov, _, _ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-5)
    keep = [o[0] if o else None for o in ov]
    if len(V) != len(pts) or None in keep:
        raise SystemExit(f'the triangulation added vertices: {len(pts)} -> {len(V)}')
    Q = np.array(pts)
    F = np.array([[keep[i] for i in f] for f in F])
    ce = Q[F].mean(1)
    ax, w = np.abs(S.base(ce[:, 0] / .80, ce[:, 1])[0]), S.s['eye']['w']
    a, bb = S.eye_ab(ax, ce[:, 1])
    t, l = S.lids(a)
    hole = (a > 0) & (a < w) & (bb < t) & (bb > l)
    on = {i for ids in rim.values() for i in ids}
    hole &= np.array([all(i in on for i in f) for f in F])
    F = F[~hole]
    q = Q[F]
    e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    flip = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0] > 0
    F[flip] = F[flip][:, ::-1]
    return Q[:, 0] / .80, Q[:, 1], F, rim


def border():
    A = np.r_[-FACE_AZ, -66, -54, -42, -30, -20, -10, 0, 10, 20, 30, 42, 54, 66, FACE_AZ]
    R = np.r_[TOP, 188, 199, 210, 221, 232, 243, 253, 262, 270, 276, BOTTOM]
    return A, R


def face_uv(az, row):
    """the place in a tile (v up)"""
    return np.stack([.5 + az / (2 * FACE_AZ + 8), FACE_TOP - (row - TOP) / (BOTTOM - TOP) * FACE_V], -1)


BALL = dict(nx=13, ny=9, over=1.16, up=2.6)    # the eyeball's grid; it reaches this far behind the lids, also when they open wide
BALL_UV = (.012, .010, .30, .148)              # u, v, width, height of the +x eye's piece of a tile; the -x eye's lies beside it
DARK_UV = (.80, .07)                           # a dark place of the tile: the lashes


def ball_uv(a, b, side, e):
    """eye coordinates -> tile"""
    u0, v0, w, h = BALL_UV
    k = w / (e['w'] * BALL['over'])
    return np.stack([u0 + (0 if side > 0 else w + .03) + w / 2 + (a - e['w'] / 2) * k, v0 + h / 2 + (b - BALL['up']) * k], -1)


def build(spec=SPEC):
    """dict(face=Geo, skull=Geo, shapes={name: (positions, normals)}, wire=(x, row) of the face's vertices)"""
    import headhair as HH
    S = Sculpt(spec)
    e = spec['eye']
    az, row, F, rim = topology(S)
    n0 = len(az)
    x0, _ = S.base(az, row)
    side = np.sign(x0)

    def moved(ex_of):
        """where the lids take the skin: (az, row) for an expression"""
        A, R = az.copy(), row.copy()
        for sd in (1, -1):
            ex = ex_of(sd)
            if not any(k in ex for k in ('up', 'lo', 'slant', 'shut')):
                continue
            k = (side == sd) & (np.abs(x0) > 2) & (row > 188) & (row < 240)
            a, b = S.eye_ab(np.abs(x0[k]), row[k])
            X, Rr = S.eye_xr(a, S.shift(a, b, ex))
            A[k], R[k] = sd * S.az_of(X, Rr), Rr
        return A, R

    def verts(ex_of):
        """every vertex of the face mesh for an expression: skin, rims, lashes (the eyeballs do not move)"""
        A, R = moved(ex_of)
        P, N = np.zeros((n0, 3)), np.zeros((n0, 3))
        loops = {sd: S.outline(ex_of(sd), 80) for sd in (1, -1)}
        for sd in (1, -1):
            k = side == sd if sd < 0 else side >= 0
            P[k] = S.point(A[k], R[k], ex_of(sd), loops[sd])
            N[k] = S.normal(A[k], R[k], ex_of(sd), loops[sd])
        out, nrm = [P], [N]
        for sd in (1, -1):
            ids, ex = rim[sd], ex_of(sd)
            E = P[ids]
            m = len(ids)
            shut = bool(ex.get('shut'))
            c = E.mean(0)
            inn = E + (c - E) * [.03, .03, 0]
            inn[:, 2] = S.eyeball(np.abs(inn[:, 0]), inn[:, 1]) - .7
            d = norm((c - E) * [1, 1, 0])
            out.append(np.vstack([E, inn]))
            q = norm(d * .8 + [0, 0, .6]) * [1, -1, 1]
            nrm.append(np.vstack([q, q]))
            # the upper lashes: a blade that leaves the lid's edge forwards and up, longest at the outer corner
            up = E[:m // 2 + 1]
            u = np.linspace(0, 1, len(up))
            ln = np.interp(u, [0, .12, .45, .80, .93, 1], [.15, .9, 1.5, 2.1, 2.3, .5]) * spec.get('lash', 1)
            t = norm(np.gradient(up, axis=0))
            dirn = np.stack([sd * np.interp(u, [0, .5, 1], [-.25, .10, 1.05]), np.full(len(u), .15 if shut else -.62), np.interp(u, [0, 1], [.95, .75])], 1)
            tip = up + norm(dirn) * ln[:, None]
            root = up + [0, -.15, .10]
            low = up + [0, .55, .25]
            out.append(np.vstack([root, tip, low]))
            nl = np.tile([sd * .15, .25, .95], (len(u) * 3, 1))
            nrm.append(norm(nl))
        return np.vstack(out), np.vstack(nrm)

    flat = lambda sd: {}
    P, N = verts(flat)
    tris = [list(f) for f in F]
    X, _ = S.base(az, row)
    uv = [face_uv(az, row)]
    wire = [np.stack([X, row], 1)]
    kind = [np.zeros(n0)]
    at = n0
    for sd in (1, -1):
        ids = rim[sd]
        m = len(ids)
        for i in range(m):
            j = (i + 1) % m
            q = [at + i, at + j, at + m + j, at + m + i]
            q = q if sd > 0 else q[::-1]
            tris += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
        uv += [uv[0][ids], uv[0][ids]]
        wire += [wire[0][ids]] * 2
        kind.append(np.ones(2 * m))
        at += 2 * m
        k = m // 2 + 1
        for i in range(k - 1):
            for a, b, turn in ((0, k, 1), (2 * k, k, -1)):                   # the upper side and the underside of the blade
                q = [at + a + i, at + a + i + 1, at + b + i + 1, at + b + i][::turn * (1 if sd < 0 else -1)]
                tris += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
        uv.append(np.tile(DARK_UV, (3 * k, 1)))
        wire.append(np.tile([0.0, 0.0], (3 * k, 1)))
        kind.append(np.full(3 * k, 2))
        at += 3 * k
    # the eyeballs
    nx, ny = BALL['nx'], BALL['ny']
    a, b = np.meshgrid(e['w'] / 2 + np.linspace(-.5, .5, nx) * e['w'] * BALL['over'], BALL['up'] + np.linspace(-.5, .5, ny) * e['h'] * 1.32)
    x, r = S.eye_xr(a.ravel(), b.ravel())
    z = S.eyeball(x, r)
    t, l = S.lids(a.ravel())
    hid = (a.ravel() < 0) | (a.ravel() > e['w']) | (b.ravel() > t) | (b.ravel() < l)
    z = z - .9 * hid * np.maximum(0, S.dist(x, r, S.open) - 1.8)               # behind the lids it sinks: it must not come through the skin at the corners
    g = lambda q, w: (S.eyeball(*q) - S.eyeball(*w)) / .2
    nb = norm(np.stack([-g((x + .1, r), (x - .1, r)), g((x, r + .1), (x, r - .1)), np.ones(len(x))], 1))
    balls = []
    for sd in (1, -1):
        P = np.vstack([P, np.stack([sd * x, r, z], 1)])
        N = np.vstack([N, nb * [sd, 1, 1]])
        for j in range(ny - 1):
            for i in range(nx - 1):
                q = [at + j * nx + i, at + j * nx + i + 1, at + (j + 1) * nx + i + 1, at + (j + 1) * nx + i]
                q = q if sd > 0 else q[::-1]
                tris += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
        uv.append(ball_uv(a.ravel(), b.ravel(), sd, e))
        wire.append(np.zeros((nx * ny, 2)))
        kind.append(np.full(nx * ny, 3))
        balls.append((at, nx * ny))
        at += nx * ny
    uv, wire, kind = np.vstack(uv), np.vstack(wire), np.concatenate(kind)
    M = lambda q: HH.to_world(metres(q))
    # triangles face outwards
    T = np.array(tris)
    W = M(P)
    fn = np.cross(W[T[:, 1]] - W[T[:, 0]], W[T[:, 2]] - W[T[:, 0]])
    bad = ((fn * N[T].mean(1)).sum(1) < 0) & (kind[T].max(1) != 2)
    if (bad & (kind[T].max(1) == 0)).any():                                 # the skin folds over itself: a hole in the chin's underside
        raise SystemExit(f'{(bad & (kind[T].max(1) == 0)).sum()} triangles of the face are folded over: check width, square and jaw at the chin')
    T[bad] = T[bad][:, ::-1]
    G = Geo().add(W, [list(t) for t in T], 'face', [[tuple(uv[i]) for i in t] for t in T])
    G.normals = N
    G.wire = (wire[:, 0], wire[:, 1])
    G.kind = kind
    shapes, S.mesh = {}, dict(uv=uv[:n0], tris=[t for t in T if max(t) < n0], at={})
    for name in FP.EXPRESSIONS[1:]:
        mA, mR = moved(lambda sd: shape_of(name, sd))
        S.mesh['at'][name] = np.stack([np.abs(S.base(mA, mR)[0]), mR], 1)
        q, nq = verts(lambda sd: shape_of(name, sd))
        full, fulln = P.copy(), N.copy()
        full[:len(q)], fulln[:len(q)] = q, nq
        shapes[name] = (M(full), fulln)
    sk = skull(S)
    K, n = sk.V(), 2 * len(border()[0]) + 2 * (len(border()[1]) - 2)          # the border comes first in the face mesh
    for name, q in [('neutral', M(P))] + [(k, v[0]) for k, v in shapes.items()]:
        gap = max(np.linalg.norm(K - v, axis=1).min() for v in q[:n])
        if gap > 4e-4:
            raise SystemExit(f'a gap of {gap * 1000:.1f} mm between the face and the skull ({name})')
    return dict(face=G, skull=sk, shapes=shapes, sculpt=S)


def skull(S):
    """the rest of the head: one grid whose lines pass through the face's border"""
    import headhair as HH
    A, R = border()
    az = np.r_[A, np.array([88, 100, 114, 130, 147, 164, 180, 196, 213, 230, 246, 260, 272])]
    top = CR['row'] - CR['h'] * np.cos(np.radians(np.array([4, 14, 25, 36, 47, 58, 69])))
    rows = np.r_[top, R]
    nA, nR = len(az), len(rows)
    a, r = np.meshgrid(np.where(az > 180, az - 360, az), rows)
    P = S.point(a.ravel(), r.ravel()).reshape(nR, nA, 3)
    N = S.normal(a.ravel(), r.ravel()).reshape(nR, nA, 3)
    N[0] = [0, 1, 0]
    V = np.vstack([P.reshape(-1, 3), [[0, CR['row'] - CR['h'], CR['z']]]])
    N = np.vstack([N.reshape(-1, 3), [[0, 1, 0]]])
    F, k0 = [], len(top)
    for j in range(nR - 1):
        for i in range(nA):
            if j >= k0 and i < len(A) - 1:
                continue                                                     # the face's place
            q = [j * nA + i, (j + 1) * nA + i, (j + 1) * nA + (i + 1) % nA, j * nA + (i + 1) % nA]
            F += [q[:3], [q[0], q[2], q[3]]]
    F += [[len(V) - 1, i, (i + 1) % nA] for i in range(nA)]
    ring = P[-1]                                                             # the floor under the jaw: it runs up into the neck
    for q, up in ((.80, .6), (.45, 4.0)):
        o = len(V)
        c = np.array([0, 0, AXIS - 8.0])
        V = np.vstack([V, np.stack([ring[:, 0] * q, ring[:, 1] - up, c[2] + (ring[:, 2] - c[2]) * q], 1)])
        N = np.vstack([N, np.tile(norm(np.array([[0, -1, .25]])), (nA, 1))])
        a = (nR - 1) * nA if q == .80 else o - nA
        for i in range(nA):
            j = (i + 1) % nA
            F += [[a + i, o + i, o + j], [a + i, o + j, a + j]]
    used = sorted({i for f in F for i in f})
    m = {i: k for k, i in enumerate(used)}
    W = HH.to_world(metres(V[used]))
    c = W.mean(0)
    uvs = []
    for f in F:
        q = W[[m[i] for i in f]].mean(0) - c
        k = int(np.argmax(np.abs(q) * [1.7, .75, 1.0]))
        o = [i for i in range(3) if i != k]
        s = 7 * (k * 2 + (q[k] > 0))
        uvs.append([(W[m[i], o[0]] + s, W[m[i], o[1]]) for i in f])
    g = Geo().add(W, [[m[i] for i in f] for f in F], 'skin', uvs)
    g.normals = N[used]
    return g


def install(parts, spec):
    """put the modelled head into a character's parts; what hangs on the ear moves with it"""
    low = lambda g: (lambda V: V[np.argmin(V[:, 1])] * [np.sign(V[:, 0].mean()), 1, 1])(g.V())
    old = low(parts['ear']['geo'])
    d = build(spec)
    parts['face']['geo'], parts['skull']['geo'], parts['ear']['geo'] = d['face'], d['skull'], ear(spec)
    if 'hairline' in spec:                                                     # (from, to azimuth, elevation): the dark under-hair ends higher where the parted hair shows the forehead
        import headhair as HH
        a0, a1, el1 = spec['hairline']
        g, R = parts['scalp']['geo'], np.array([HH.RX, HH.RY, HH.RZ])
        Q = (g.V() - HH.CC) / R
        r = np.linalg.norm(Q, axis=1)
        q, el = np.degrees(np.arctan2(np.abs(Q[:, 0]), Q[:, 2])), np.degrees(np.arcsin(np.clip(Q[:, 1] / r, -1, 1)))
        edge = np.interp(q, [0, 25, 45, 58, 70], [46, 44, 30, 10, -10])                                     # headhair.scalp
        k = sst(a0 - 8, a0, q) * sst(a1 + 8, a1, q) * (el < 87)
        new = np.radians(np.where(k > 0, 88 - (88 - el) * (1 - k + k * (88 - el1) / (88 - edge)), el))
        az = np.arctan2(Q[:, 0], Q[:, 2])
        g.v = list(HH.CC + np.stack([np.cos(new) * np.sin(az), np.sin(new), np.cos(new) * np.cos(az)], 1) * r[:, None] * R)
    if 'mask' in spec:                                                         # his cloth is laid on the new face
        import wanderer as WA
        parts['mask']['geo'] = WA.mask(WA.merged(d['face'], d['skull']), spec['mask'])
    if 'earring' in parts:
        by = low(parts['ear']['geo']) - old
        g = parts['earring']['geo']
        g.v = [np.asarray(v) + by * [np.sign(g.V()[:, 0].mean()), 1, 1] for v in g.v]
    return d


# ------------------------------------------------------------------------------------------------ the paint

PAINT = dict(skin=0xeaa888, brow=0x54382d, lash=0x2a1814, lip=0xc9685a, white=0xd8cbc3, blush=1.35,
             iris=(0x573324, 0x865036, 0xa86c48, 0x361c13, 0x21100b), iris_r=7.1, pupil=.36,
             # the brow: rows of its inner, middle and outer end, x of the ends, thickness
             brow_at=((10.0, 204.6), (25, 200.2), (41, 195.8)), brow_th=(3.2, 3.9, 1.9), brow_bow=.6)


def tile_edge(size):
    """1 where a tile meets the baked skin of the head (above the brow, in front of the ears), 0 inside the face"""
    u, v = np.meshgrid((np.arange(size) + .5) / size, 1 - (np.arange(size) + .5) / size)
    az, row = (u - .5) * (2 * FACE_AZ + 8), TOP + (FACE_TOP - v) / FACE_V * (BOTTOM - TOP)
    return np.maximum(sst(190, 178, row), sst(FACE_AZ - 16, FACE_AZ - 2, np.abs(az)))[..., None]


def soften(shade, ao, r=.011):
    """the occlusion of the face without its small folds; empty places of the tile do not bleed in"""
    n = shade.shape[0]
    t = np.arange(-int(3 * r * n), int(3 * r * n) + 1)
    g = np.exp(-.5 * (t / (r * n)) ** 2)
    line = lambda q: np.convolve(q, g / g.sum(), 'same')
    blur = lambda q: np.apply_along_axis(line, 1, np.apply_along_axis(line, 0, q))
    v = 1 - (np.arange(n) + .5) / n
    face = (v > 1 - FACE_V - .006)[:, None]                                   # not the eyeballs' pieces
    m = ((ao[..., 0] > .02) & face).astype(np.float32)
    w = np.maximum(blur(m), 1e-3)
    out = np.dstack([blur(shade[..., k] * m) / w for k in range(3)])
    return np.where((face & (w > .02))[..., None], out, shade)


def keep_skin(c, w, v):
    """the game lifts what it takes for skin (character-shading.js, csSkinMask: blue at least about .29 of red, linear).
    Blood, lid and jaw shades with less blue fell out of it and looked like dirt, so they keep that much blue"""
    lin = np.clip(c, 0, 1) ** 2.2
    R, G, B = lin[..., 0], lin[..., 1], lin[..., 2]
    skin = w * sst(.27, .33, G / np.maximum(R, 1e-4)) * sst(.10, .22, R) * (v > 1 - FACE_V - .004)
    B = np.maximum(B, B + (R * .288 - B) * skin)
    return np.dstack([c[..., 0], c[..., 1], B ** (1 / 2.2)])


def paint(S, name, size, shade=None):
    """one expression's tile (size, size, 3), sRGB. shade: (size, size, 1 or 3) baked occlusion of the same tile"""
    rgb, inside = FP.rgb, FP.inside
    c = dict(PAINT, **S.s.get('paint', {}))
    e, ex = FP.EXP[name], S.s['eye']
    if name == 'closed':
        e = dict(e, brow=FP.EXP['neutral']['brow'], mouth=FP.EXP['neutral']['mouth'])
    u, v = np.meshgrid((np.arange(size) + .5) / size, 1 - (np.arange(size) + .5) / size)
    az, row = (u - .5) * (2 * FACE_AZ + 8), TOP + (FACE_TOP - v) / FACE_V * (BOTTOM - TOP)
    row = np.clip(row, TOP, BOTTOM)
    x = S.base(np.clip(az, -FACE_AZ, FACE_AZ), row)[0]
    ax = np.abs(x)
    if name != 'neutral':
        at, hit = FP.rasterize(S.mesh['uv'], S.mesh['tris'], S.mesh['at'][name], size)
        at = np.where(hit[..., None] > 0, at, np.stack([np.abs(x), row], -1))
    cv = FP.Canvas(x, row, np.ones((size, size, 3)) * rgb(c['skin']))
    g = lambda px, pr, sx, sr: np.exp(-((ax - px) / sx) ** 2 - ((row - pr) / sr) ** 2)
    # the skin: blood under the cheeks, nose and chin, as in the portraits
    cv.over(rgb(c.get('blush_col', 0xf89a70)), (.40 * c['blush'] + (.25 if name == 'joy' else 0)) * g(28, 230, 14.5, 7.5))
    cv.over(rgb(0xf8967c), .20 * g(0, 231.5, 8, 5) + .10 * g(0, 272, 9, 5))
    cv.over([1, .90, .82], .30 * np.exp(-((x - .8) / 1.7) ** 2 - ((row - 231.5) / 2.2) ** 2))
    cv.mul(rgb(0xd8ae98), .14 * sst(212, 201, row) * sst(182, 197, row) * sst(52, 36, ax))
    cv.mul(rgb(0x7d4a38), .36 * g(3.5, 240.9, 1.5, .8))                      # nostrils
    if c.get('nose_shade'):                                                  # the drawn shadow under the nose: seen from the game's camera it is all there is of the nose
        cv.mul(rgb(c.get('nose_col', 0xa8604a)), c['nose_shade'] * np.maximum(g(0, c.get('nose_at', (241.6, 5.4))[0], c.get('nose_at', (241.6, 5.4))[1], 1.5), .5 * g(c.get('nose_at', (0, 5.4))[1] + .2, c.get('nose_at', (241.6, 0))[0] - 3.0, 1.5, 2.2)))
    cv.mul(rgb(0xd0a084), .34 * g(0, 242.6, 4.6, 1.7))
    cv.over([1, .93, .87], .20 * g(1.0, 234.6, 2.2, 2.4))
    for sd in (1, -1):
        k = (x * sd > 0) & (ax < 62) & (row > 186) & (row < 240)
        a, b = S.eye_ab(ax, row)
        w = ex['w']
        t, l = S.lids(a)
        q = np.clip(a / w, 0, 1)
        on = k * (a > -8) * (a < w + 9)
        cv.mul(rgb(0xdcb09c), .16 * on * np.exp(-((a - w * .5) / 15) ** 2 - ((b - t - 3.2) / 3.4) ** 2))           # the lid
        cv.mul(rgb(0xe0a08c), .36 * on * np.exp(-((a - w * .45) / 12) ** 2 - ((b - l + 2.4) / 2.2) ** 2))          # under the eye
        cv.mul(rgb(0xb88674), (.42 if not S.s.get('smooth_lid') or name == 'neutral' else .24) * on * inside(np.abs(b - t - 4.3 - .4 * q) - .20, .45) * sst(.06, .3, q) * sst(1.0, .86, q))   # crease
        out = (a > w)
        hole = np.maximum.reduce([b - t, l - b, -a, a - w])
        up = b > (t + l) / 2
        line = np.interp(a / w, [-.02, .08, .4, .8, 1.0, c.get('wing', 1.10)], [.1, .9, 1.7, 2.1, 1.7, .1]) * (1.0 if e.get('shut') or e.get('shut_side') == sd else c.get('lash_th', 1.0))                    # the lash line over the opening
        edge = np.where(out, (a - w) * .5, t)
        d = np.maximum(b - edge - line, np.where(out, edge - .5 - b, -1))
        cv.over(rgb(c['lash']), on * np.where(up | out, inside(np.maximum(d, np.maximum(-a - .3, a - w * c.get('wing', 1.10))), .35), 0))
        cv.over(rgb(0xb8705f), .75 * on * ~up * (a > 0) * (a < w) * inside(np.maximum(l - b, b - l - 9), .4))       # the wet rim below
        cv.over(rgb(0x7a4a3a), .60 * on * ~up * inside(np.abs(b - l + .55) - np.interp(q, [0, .35, .8, 1], [.05, .16, .42, .30]), .35) * (a > w * .1) * (a < w))
        for i, f in enumerate(np.linspace(.36, .95, 9)):                      # single lower lashes
            a0, L = w * f, 1.5 + .5 * (i % 2)
            h = l - .4 - b
            cv.over(rgb(c['lash']), .55 * c.get('low_lash', 1.0) * on * ~up * inside(np.abs(a - a0 - h * .45 * (f - .15)) - .22 * np.clip(1 - h / L, 0, 1), .28) * (h > 0) * (h < L))
        cv.over(rgb(0xd98a78), .7 * on * np.exp(-((a - .3) / 1.6) ** 2 - (b / 1.3) ** 2))                          # the tear duct
        # the brow: drawn where it stays, although the skin under it is pulled down with the lid
        r, bx = (row, ax) if name == 'neutral' else (at[..., 1], at[..., 0])
        (x0, r0), (x1, r1), (x2, r2) = c['brow_at']
        i, o, bow = e['brow']
        m = np.clip((bx - x0) / (x2 - x0), 0, 1)
        knots = [x0, x1, x2], [r0 - i, r1 - (i + o) / 2, r2 - o]
        cen = (np.polyval(np.polyfit(*knots, 2), np.clip(bx, x0, x2)) if c.get('brow_arc') else np.interp(bx, *knots)) - (c['brow_bow'] + bow) * np.sin(np.pi * m)
        th = np.interp(m, [0, .5, 1], c['brow_th'])
        hairs = .5 + .5 * np.sin((bx * 1.5 + (r - cen) * 1.3) * 3.1)
        d = np.maximum(np.abs(r - cen) - th * .55, np.maximum(x0 - bx, bx - x2))
        cv.over(rgb(c['brow']), k * inside(d, .55) * (.90 + .07 * hairs) * sst(x0 - .8, x0 + 5.5, bx))
    # the mouth
    m, L = e['mouth'], S.s['lips']
    old = FP.MOUTH, FP.LIP
    FP.MOUTH, FP.LIP = L['half'] / 12.4, 0
    if m['open']:
        cv.r = row + (256 - L['row'])
        FP.mouth(cv, m)
        cv.r = row
    else:
        h = L['half'] * m['w'] / 12.4
        z = ax / h
        ln = L['row'] - m['curve'] * (np.minimum(z, 1.2) ** 2 - .35) - m.get('tilt', 0) * x / h * 1.6 + S.dip(x)
        full = np.maximum(0, 1 - z ** 2)
        bow = 4.4 * full ** .7 * (1 - .20 * np.exp(-(x / 1.9) ** 2))
        cv.over(rgb(0xd88870), .34 * inside(np.maximum(ln - row - bow, row - ln), 1.0) * (z < 1))
        cv.over(rgb(c['lip']) * .55 + np.array([.42, .32, .29]), .70 * inside(np.maximum(row - ln - 5.0 * full ** .8, ln - row), .9) * (z < 1))
        cv.over([1, .90, .85], .26 * np.exp(-((x - 1) / 3.4) ** 2 - ((row - ln - 2.7) / .8) ** 2))
        cv.mul(rgb(0xcf937e), .36 * np.exp(-(x / 7.0) ** 2 - ((row - ln - 7.4) / 1.5) ** 2))
        th = np.interp(z, [0, .6, .95, 1.03], [.40, .42, .30, .05]) * c.get('mouth_th', 1.0)
        cv.over(rgb(0x6a2f27), .84 * inside(np.maximum(np.abs(row - ln) - th, ax - h * 1.03), .35) * (.45 + .55 * sst(1.0, .55, z)))
        cv.mul(rgb(0xc08470), .22 * np.exp(-((ax - h - .4) / 1.2) ** 2 - ((row - ln) / 1.2) ** 2))
    FP.MOUTH, FP.LIP = old
    # the eyeballs' own pieces
    u0, v0, bw, bh = BALL_UV
    kk = bw / (ex['w'] * BALL['over'])
    for sd in (1, -1):
        a = (u - u0 - (0 if sd > 0 else bw + .03) - bw / 2) / kk + ex['w'] / 2
        b = (v - v0 - bh / 2) / kk + BALL['up']
        on = (np.abs(a - ex['w'] / 2) < ex['w'] * .66) & (v < v0 + bh + .002)
        shut = e.get('shut') or e.get('shut_side') == sd
        look = {} if shut else shape_of(name, sd)
        t, l = S.lids(a, look)
        wh = rgb(c['white']) * (1 - .10 * sst(6, 0, a) - .12 * sst(7, 0, ex['w'] - a))[..., None]
        wh = wh * np.stack([np.ones(a.shape), 1 - .05 * sst(7, 0, a), 1 - .07 * sst(7, 0, a)], -1)
        gz = (0, 0) if shut else e.get('gaze', (0, 0))
        ia, ib = a - ex['w'] * .50 - gz[0], b - ex.get('iris_up', 2.4) - gz[1]
        ia = ia / c.get('iris_w', 1)                                         # round again where the head is scaled wider than high
        R = c['iris_r'] * (1 if shut else max(e.get('iris', 1), .94))
        rr, th = np.hypot(ia, ib) / R, np.arctan2(ib, ia)
        I = c['iris']
        ir = np.ones(a.shape + (3,)) * rgb(I[0])
        mix = lambda col, f: ir * (1 - np.clip(f, 0, 1)[..., None]) + col * np.clip(f, 0, 1)[..., None]
        ir = mix(rgb(I[1]), .90 * sst(.45, -.55, ib / R))
        ir = mix(rgb(I[2]), .70 * np.exp(-((rr - .62) / .20) ** 2) * sst(.15, -.6, ib / R))
        ray = .5 + .5 * np.sin(th * 34 + 2 * np.sin(th * 7))
        ir = mix(rgb(I[3]), .34 * ray * sst(.40, .55, rr) * sst(1, .8, rr))
        ir = mix(rgb(I[4]), .85 * sst(.80, 1.0, rr))
        ir = mix(rgb(I[4]), .62 * sst(-.15, .75, ib / R))                    # the lashes' shade
        ir = mix(rgb(0x100705), .97 * sst(c['pupil'] + .06, c['pupil'] - .04, rr))
        f = inside((rr - 1) * R, .45)[..., None]
        ball = wh * (1 - f) + ir * f
        sh = 1 - .68 * sst(5.0, -.2, t - b)                                 # the upper lid's shadow lies on the ball
        ball = ball * (sh[..., None] ** np.array([.9, 1.06, 1.10]))
        for ha, hb, hr, al in ((2.3, 2.6, 1.1, .95), (-2.4, -2.9, .7, .38)):   # the light comes from one side for both eyes
            q = inside(np.hypot(ia - sd * ha, ib - hb) - hr, .45)[..., None] * al
            ball = ball * (1 - q) + q
        cv.c[on] = ball[on]
    dk = (np.abs(u - DARK_UV[0]) < .06) & (v < .135)
    cv.c[dk] = rgb(c['lash'])
    if shade is not None:
        if S.s.get('smooth_lid') and (e.get('shut') or e.get('shut_side')):      # the shade was baked with the eye open: drawn out over the lid it makes stripes
            shade = np.broadcast_to(shade, cv.c.shape).copy()
            for sd in ((1, -1) if e.get('shut') else (e['shut_side'],)):
                a, b = S.eye_ab(ax, row)
                t, _ = S.lids(a)
                k = (x * sd > 0) & (ax < 62) & (row > 186) & (row < 240)
                f = k * sst(-6, 1, a) * sst(ex['w'] + 6, ex['w'] - 1, a) * sst(-1, .3, b - t) * sst(12, 7, b - t)
                rest = np.median(shade[k & (b - t > 5) & (b - t < 11) & (a > 4) & (a < ex['w'] - 4)], 0)
                shade = shade * (1 - f[..., None]) + rest * f[..., None]
        cv.c = cv.c * shade
    return np.clip(keep_skin(cv.c, 1 - tile_edge(size)[..., 0], v), 0, 1)


# ------------------------------------------------------------------------------------------------ the ear

# the outline seen from the side: (back, up) px round the ear's middle, from the front of the root over the top
EAR = [(-7.0, 5.0), (-6.5, 12.0), (-2.0, 17.6), (5.0, 18.6), (11.0, 14.4), (12.6, 6.0), (11.0, -3.0), (8.0, -11.0), (4.0, -16.6), (-1.0, -18.0),
       (-5.4, -14.8), (-7.2, -6.0)]


def ear(spec=SPEC):
    """+x ear: helix, the hollow under it, the inner fold, the concha and a plain lobe; one closed sheet"""
    import headhair as HH
    from geo import catmull
    S = Sculpt(spec)
    e = spec.get('ear', {})
    rim = np.array(catmull(EAR, 30)) * np.array([1.50, 1.08]) * e.get('size', 1.0)
    n = len(rim)
    mid = np.array([1.2, 2.0])
    # (share of the way from the outline to the middle, height over the root plane) for the shell; the lobe has no folds
    rings = [(-.02, -3.6), (.0, 0.0), (.03, 1.5), (.10, 2.0), (.17, 1.2), (.25, -.5), (.34, .3), (.42, .7), (.50, -.6), (.60, -2.6), (.78, -3.6)]
    lobe = sst(-6.0, -13.0, rim[:, 1])
    front = np.exp(-((rim[:, 0] + 7.5) / 3.2) ** 2) * sst(-13, -6, rim[:, 1]) * sst(12, 4, rim[:, 1])
    t = math.radians(e.get('out', 34.0))
    row0, z0 = e.get('row', 222.5), e.get('z', -88.0)
    P = []
    for k, h in rings:
        q = rim + (mid - rim) * max(k, 0) if k >= 0 else rim * [1, 1] + (mid - rim) * .10
        plain = 1.3 - 2.0 * max(k - .1, 0)
        hh = h * (1 - lobe) + (plain if k > 0 else h) * lobe
        hh = hh * (1 - .55 * front) + (1.4 if .4 < k < .6 else 0) * front      # the little flap before the hollow
        b, u = q[:, 0], q[:, 1]
        out = (b + 10.8) * math.sin(t) + hh * math.cos(t)
        back = b * math.cos(t) - hh * math.sin(t)
        row = row0 - u
        x0 = S.point(90.0, np.full(n, row0))[:, 0] - .8
        P.append(np.stack([x0 + out + .10 * u, row, z0 - back - .08 * u], 1))
    V = np.vstack([*P, P[-1].mean(0)[None]])
    W = HH.to_world(metres(V))
    F = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            F += [[a, a + n, b + n], [a, b + n, b]]
    c, j = len(V) - 1, (len(rings) - 1) * n
    F += [[j + i, c, j + (i + 1) % n] for i in range(n)]
    N = np.zeros_like(W)
    for f in F:
        N[f] += np.cross(W[f[1]] - W[f[0]], W[f[2]] - W[f[0]])
    if N[c][0] < 0:
        F, N = [f[::-1] for f in F], -N
    g = Geo().add(W, F, 'skin', [[(W[i][2], W[i][1] - 80 - (3 if min(f) < n else 0)) for i in f] for f in F])
    g.normals = norm(N)
    return g
