"""G3 (CHARACTER-REBUILD-002 plan §4): rest-pose penetrations between the costume layers, before the parts are joined.

  python tools/blender/rebuild/layer_check.py [warrior_main] [--out FILE.json]

Builds the character's parts (no bake, no export) and runs sfchar.cloth.layer_penetrations for each pair:
  PAIRS   (inner, outer): a vertex of the inner layer outside the outer layer counts as a penetration; where the
          outer layer does not cover the inner one (above / below it at that angle, or at an opening rim) it counts
          as `uncovered`; `covered` = vertices outside their nearest face with the outer layer still just further
          out (inside the cloth's thickness).
  BESIDE  (part, layer): a part worn beside or on a layer (hands, sleeves, the hood lying on the cape) must not sink
          into it: vertices more than 3 mm under the layer's surface count.
Arms: the rig's rest pose hangs the arms straight down (hand x = +-0.30 m), against the hips; the game never shows it.
Hand and sleeve pairs are checked with the arms moved rigidly to the game's idle pose (IDLE, measured in the game
with tools/character-pipeline/idle-hand-probe.mjs), and the rest-pose contact is listed in EXPECTED.
Exit 1 when any pair is over its allowance.
"""
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(TOOLS))
sys.path.insert(0, TOOLS)
sys.path.insert(0, os.path.join(TOOLS, 'characters'))

import bpy  # noqa: E402

from sfchar import cloth as C  # noqa: E402
from sfchar import materials as MT  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import textures as TX  # noqa: E402

# (inner, outer, margin m, allowed count). Order = the sheets' layers, inside to outside.
PAIRS = {
    'warrior_main': [
        ('MidCoat', 'MantleCoat', 0.0, 0),
        ('MantleCoat', 'CapeLower', 0.0, 0),
        ('CapeLower', 'CapeUpper', 0.0, 0),
        ('InnerSleeveL', 'MantleSleeveL', 0.0, 0),
        ('InnerSleeveR', 'MantleSleeveR', 0.0, 0),
        ('MantleSleeveL', 'CapeLower', 0.0, 0),
        ('MantleSleeveR', 'CapeLower', 0.0, 0),
        ('InnerShirt', 'MidCoat', 0.0, 0),
        ('InnerNeck', 'HoodCollar', 0.0, 0),
        ('PantsLegL', 'MantleCoat', 0.0, 0),
        ('PantsLegR', 'MantleCoat', 0.0, 0),
        ('BootShaftL', 'PantCuffL', 0.0, 0),
        ('BootShaftR', 'PantCuffR', 0.0, 0),
        ('BootShaftL', 'BootCuffL', 0.0, 0),
        ('BootShaftR', 'BootCuffR', 0.0, 0),
        ('HoodCollar', 'CapeUpper', 0.0, 0),
        ('MidCoat', 'CapeLower', 0.0, 0),
        ('PantsLegL', 'MidCoat', 0.0, 0),
        ('PantsLegR', 'MidCoat', 0.0, 0),
        ('PantsSeat', 'MidCoat', 0.0, 0),
        ('Neck', 'HoodCollar', 0.0, 0),
        ('Head', 'HoodCollar', 0.0, 0),
        # stage 3 gear worn on the mid coat, under the mantle and the cape (the waist belt is over the mantle). The
        # pouches, the frog and the harness ring sit in the mantle's open front (nothing of the mantle over them):
        # they are checked against the mid coat / inner shirt under them in BESIDE (a test against the mantle covers
        # nothing there; the turnaround and layer images show them clear of its front edges)
        ('SwordBelt', 'MantleCoat', 0.0, 0),
        ('HarnessL', 'MantleCoat', 0.0, 0),
        ('HarnessR', 'MantleCoat', 0.0, 0),
        ('HarnessL', 'CapeLower', 0.0, 0),
        ('HarnessR', 'CapeLower', 0.0, 0),
        ('GloveCuffL', 'ArmBoardL', 0.0, 0),
        ('GloveCuffR', 'ArmBoardR', 0.0, 0),
    ],
}

# (part, layer, zmax Blender height or None, idle arms?)
BESIDE = {
    'warrior_main': [
        ('HoodBag', 'CapeUpper', None, False),
        ('HoodBag', 'CapeLower', None, False),
        ('MantleSleeveL', 'MantleCoat', 1.58, True),     # below the armpit
        ('MantleSleeveR', 'MantleCoat', 1.58, True),
        ('InnerSleeveL', 'MantleCoat', 1.58, True),
        ('InnerSleeveR', 'MantleCoat', 1.58, True),
    ] + [(p + s, c, None, True) for s in 'LR' for p in ('Palm', 'Fingers', 'Thumb', 'GloveCuff', 'ArmBoard', 'ArmStrap')
         for c in ('MantleCoat', 'MidCoat')]
      + [(p, 'MantleCoat', None, False) for p in ('WaistBelt', 'BackPouch', 'BackPouchFlap')]
      + [('InnerNeck', 'Neck', None, False), ('InnerNeck', 'Head', None, False)]
      + [('ArmStrap' + s, 'ArmBoard' + s, None, False) for s in 'LR']
      + [('BackPouchFlap', 'BackPouch', None, False)]
      + [(p, 'InnerShirt', None, False) for p in ('WaistBelt', 'WaistBuckle', 'HarnessL', 'HarnessR', 'HarnessRing')]
      + [(p, 'MidCoat', None, False) for p in ('SwordBelt', 'SwordFrog', 'FrogRing',
                                                 'HarnessL', 'HarnessR', 'PouchL', 'PouchR',
                                                 'PouchLFlap', 'PouchRFlap')]
      + [('WaistBuckle', 'WaistBelt', None, False), ('PouchLFlap', 'PouchL', None, False),
         ('PouchRFlap', 'PouchR', None, False)]
      + [(p + s, 'BootShaft' + s, None, False) for s in 'LR' for p in ('BootCuff', 'BootStrap0', 'BootStrap1',
                                                                       'BootBuckle0', 'BootBuckle1')]
      + [('BootStrap1' + s, 'BootFoot' + s, None, False) for s in 'LR']
      # the two legs: each part of one leg must not sink into the same part of the other
      + [(p + 'L', p + 'R', None, False) for p in ('BootShaft', 'BootCuff', 'BootStrap0', 'BootStrap1', 'BootFoot',
                                                    'BootSole', 'PantCuff', 'PantsLeg')]
      + [('BootBuckle%d%s' % (i, s), 'BootStrap%d%s' % (i, s), None, False) for s in 'LR' for i in (0, 1)]
      + [('ArmBoard' + s, 'InnerSleeve' + s, None, False) for s in 'LR'],
}

# the game's idle pose (player frame, three-style metres; idle-hand-probe.mjs, 20 samples over 2 s, rounded mean)
IDLE = {
    'L': {'shoulder': (-0.305, 1.920, -0.004), 'elbow': (-0.362, 1.506, -0.008), 'hand': (-0.374, 1.116, 0.100)},
    'R': {'shoulder': (0.295, 1.930, 0.026), 'elbow': (0.368, 1.520, 0.021), 'hand': (0.385, 1.127, 0.123)},
}
ARM_PARTS = ('InnerSleeve', 'MantleSleeve', 'Palm', 'Fingers', 'Thumb', 'GloveCuff', 'GloveTab', 'Knuckle',
             'ArmBoard', 'ArmStrap')

# intended contacts that the pairs above do not test, with the reason (plan G3: "意図した重なりは除外リストに書く")
EXPECTED = [
    'rest pose only: the hands (x 0.25-0.35 m) lie against the hips (v4 PantsSeat 0.27 m at y 1.12) and overlap the '
    'sides of the coat and the mid coat, because the rig hangs the arms straight down; in the game the idle pose '
    'moves them out and forward (IDLE), checked in BESIDE. Swinging arms (walk, run, attack) are stage 5',
    'the sleeves meet the coat at the armhole and the armpit (above 1.58 m; the shoulder joint is 1.93 m): the sleeve '
    'is sewn into it, and the upper arm lies against the side of the chest',
    'the waist belt crosses the mantle\'s open front at the mantle\'s table radius, over the mid coat and its '
    'buckle (it closes the opening like a belt over an open coat): tested as WaistBelt / WaistBuckle on InnerShirt '
    'and WaistBuckle on WaistBelt',
    'the glove cuff ends under the arm board\'s wrist ring (GloveCuff in ArmBoard), the arm strap lies on the board '
    '(ArmStrap on ArmBoard)',
    'deferred to stage 4: InnerNeck against the hair. The stage-4 hair is rebuilt from the sheets (DEC-056); a pair '
    'against the v4 hair would test a mesh that is about to be replaced',
]


def _b(p):          # three-style -> Blender
    return (p[0], -p[2], p[1])


def pose_arms_idle(parts, P):
    """move the arm parts rigidly: the upper arm about the shoulder to the idle elbow, the forearm (below the rest
    elbow) about the elbow to the idle hand"""
    from mathutils import Matrix, Vector

    def seg(a0, b0, a1, b1):
        d0, d1 = Vector(b0) - Vector(a0), Vector(b1) - Vector(a1)
        R = d0.rotation_difference(d1).to_matrix().to_4x4()
        return Matrix.Translation(Vector(a1)) @ R @ Matrix.Translation(-Vector(a0))
    for side in 'LR':
        sh0, el0, ha0 = (_b(P[j + side]) for j in ('shoulder', 'elbow', 'hand'))
        sh1, el1, ha1 = (_b(IDLE[side][j]) for j in ('shoulder', 'elbow', 'hand'))
        up = seg(sh0, el0, sh1, el1)
        fore = seg(el1, (up @ Vector(ha0))[:], el1, ha1) @ up
        for name, ob in parts.items():
            if name.endswith(side) and name[:-1] in ARM_PARTS:
                me = ob.data
                for v in me.vertices:
                    w = ob.matrix_world @ v.co
                    v.co = ob.matrix_world.inverted() @ ((up if w.z > el0[2] else fore) @ w)
                me.update()


def check_beside(parts, res, part, layer, zmax, idle):
    """one BESIDE pair; returns 1 when it fails"""
    if part not in parts or layer not in parts:
        res.append({'part': part, 'layer': layer, 'missing': True})
        return 1
    pts = []
    n, checked, worst, unc = C.layer_penetrations(parts[part], parts[layer], 0.003, where=pts, inside=True,
                                                  zmax=zmax)
    pts.sort(key=lambda t: -t[3])
    ok = n == 0
    tested = unc < checked
    res.append({'part': part, 'layer': layer, 'pose': 'game idle arms' if idle else 'rest', 'sunk': n, 'tested': tested,
                'measured_share': round((checked - unc) / checked, 3) if checked else 0.0,
                'checked': checked, 'worst_mm': round(worst * 1000, 1), 'uncovered': unc, 'pass': ok,
                'deepest': [(x, z, -y, d) for x, y, z, d in pts[:6]]})
    print(f'[G3] {part:>14} on {layer:<14} sunk {n:5d}/{checked:<5d} worst {worst * 1000:6.1f} mm '
          f'({"idle arms" if idle else "rest"}) {"PASS" if ok else "FAIL"}'
          f'{"" if tested else " (not tested: nothing covered)"}', flush=True)
    if pts:
        print('       deepest (x, y, z three-style, depth):', res[-1]['deepest'][:3], flush=True)
    return 0 if ok else 1


def main(argv):
    cid = next((a for a in argv if not a.startswith('-')), 'warrior_main')
    out = argv[argv.index('--out') + 1] if '--out' in argv else None
    char = importlib.import_module(cid)
    meta = char.META
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spec = RG.load_spec(meta['classKey'])
    col = M.collection(meta['id'])
    eye = TX.to_blender_image('T_Eye_' + meta['id'], TX.eye_image(**meta.get('eye', {})))
    kit, _, _ = char.build(spec, MT.make, eye, col)
    parts = {n: d['obj'] for n, d in kit.parts.items()}
    res, bad = [], 0
    for inner, outer, margin, allow in PAIRS[cid]:
        if inner not in parts or outer not in parts:
            res.append({'inner': inner, 'outer': outer, 'missing': True})
            bad += 1
            continue
        pts, st = [], {}
        n, checked, worst, unc = C.layer_penetrations(parts[inner], parts[outer], margin, where=pts, stats=st)
        pts.sort(key=lambda t: -t[3])
        ok = n <= allow
        bad += not ok
        tested = unc < checked
        res.append({'inner': inner, 'outer': outer, 'penetrations': n, 'checked': checked, 'tested': tested,
                    'measured_share': round((checked - unc) / checked, 3) if checked else 0.0,
                    'worst_mm': round(worst * 1000, 1), 'uncovered': unc, 'covered': st['covered'],
                    'allowed': allow, 'pass': ok,
                    # three-style (x, y up, z forward) for the deepest few
                    'deepest': [(x, z, -y, d) for x, y, z, d in pts[:6]]})
        print(f'[G3] {inner:>14} in {outer:<14} {n:5d}/{checked:<5d} worst {worst * 1000:6.1f} mm '
              f'uncovered {unc:5d} covered {st["covered"]:4d} {"PASS" if ok else "FAIL"}'
              f'{"" if tested else " (not tested: nothing covered)"}', flush=True)
        if pts:
            print('       deepest (x, y, z three-style, depth):', res[-1]['deepest'][:3], flush=True)
    beside = BESIDE.get(cid, [])
    # rest-pose pairs first, then the arms go to the game's idle pose for the rest
    for posed in (False, True):
        if posed:
            pose_arms_idle(parts, kit.P)
        for part, layer, zmax, idle in beside:
            if idle != posed:
                continue
            bad += check_beside(parts, res, part, layer, zmax, idle)
    if out:
        with open(out, 'w') as f:
            json.dump({'character': cid, 'pairs': res, 'tested_pairs': sum(1 for r in res if r.get('tested')),
                       'low_share': {r.get('inner', r.get('part')) + ' / ' + r.get('outer', r.get('layer', '')):
                                     r['measured_share'] for r in res if r.get('tested') and r['measured_share'] < 0.5},
                       'not_tested': [r.get('inner', r.get('part')) + ' / ' + r.get('outer', r.get('layer', ''))
                                      for r in res if not r.get('missing') and not r.get('tested')], 'expected_contacts': EXPECTED, 'idle_pose': IDLE,
                       'pass': bad == 0}, f, indent=1)
    nt = sum(1 for r in res if not r.get('missing') and not r.get('tested'))
    print(f'[G3] pairs {len(res)}, tested {len(res) - nt}, not tested {nt}', flush=True)
    for r in res:
        if r.get('tested') and r['measured_share'] < 0.5:
            print(f"[G3] low share measured: {r.get('inner', r.get('part'))} / {r.get('outer', r.get('layer'))} "
                  f"{r['measured_share']:.2f}", flush=True)
    print('[G3]', 'PASS' if bad == 0 else f'FAIL ({bad} pairs)', flush=True)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
