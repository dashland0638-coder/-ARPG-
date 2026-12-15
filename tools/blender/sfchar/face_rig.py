"""CHARACTER-REBUILD-005 Phase C: the common face bones (all classes) and their rule-based weights.

Bones (children of 'head', names shared with src/core/character-rig.js RIG_FACE_BONES):
  browL/R   the brows                     lidL/R   the upper lid: the upper half of the eye and the upper lash
  mouthL/R  the mouth corners (lip line,   jaw      the lower lip and chin (opens the mouth)
            and the skin around them)
Every bone head is taken from the class's own face parts (no fixed numbers), so the same module serves all classes.
The game drives the bones from expression deltas (src/core/character-expression.js); at rest they change nothing:
the shapes and the rest pose are the same as without the face rig. 'L' is the character's left = three -X.

Parts it needs (by name): Head, EyeL/R, BrowL/R, Mouth, EarL/R; optional LashL/R (upper), LashLoL/R (lower).
If any required part is missing the face rig is skipped (the GLB then has no face bones, as before).
"""
from .coords import bt
from .model import smoothstep

FACE_BONES = ('browL', 'browR', 'lidL', 'lidR', 'mouthL', 'mouthR', 'jaw')
REQUIRED = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'Mouth', 'EarL', 'EarR')


def _pts(ob):
    mw = ob.matrix_world
    return [bt(tuple(mw @ v.co)) for v in ob.data.vertices]


def _centre(pts):
    n = len(pts)
    return tuple(sum(p[i] for p in pts) / n for i in range(3))


def _side(x):
    return 'L' if x < 0 else 'R'


def setup(kit, spec, log=print):
    parts = kit.parts
    if any(n not in parts for n in REQUIRED):
        log('  face rig: skipped (face parts missing)')
        return None
    pos, info = {}, {}
    for n in ('EyeL', 'EyeR'):
        pts = _pts(parts[n]['obj'])
        c = _centre(pts)
        s = _side(c[0])
        ys = [p[1] for p in pts]
        pos['lid' + s] = c
        info['eye' + s] = (c, (max(ys) - min(ys)) / 2)
    for n in ('BrowL', 'BrowR'):
        c = _centre(_pts(parts[n]['obj']))
        pos['brow' + _side(c[0])] = c
    mp = _pts(parts['Mouth']['obj'])
    mc = _centre(mp)
    left = min(mp, key=lambda p: p[0])
    right = max(mp, key=lambda p: p[0])
    pos['mouthL'], pos['mouthR'] = left, right
    ear = _centre(_pts(parts['EarL']['obj']) + _pts(parts['EarR']['obj']))
    # the jaw hinges below and in front of the ears (the temporomandibular joint), on the centre line
    pos['jaw'] = (0.0, ear[1] - 0.25 * abs(ear[1] - mc[1]), ear[2] + 0.15 * abs(mc[2] - ear[2]))
    unit = abs(pos['lidL'][0] - pos['lidR'][0])
    half_mouth = (right[0] - left[0]) / 2
    for n in FACE_BONES:
        spec['bones'].append({'name': n, 'parent': 'head', 'socket': False, 'head': list(pos[n]), 'face': True})
        spec['pos'][n] = tuple(pos[n])

    def brow(p, P):
        return {'brow' + _side(p[0]): 1.0}

    def lash_up(p, P):
        return {'lid' + _side(p[0]): 1.0}

    def eye(p, P):
        s = _side(p[0])
        c, h = info['eye' + s]
        w = smoothstep(c[1] - 0.15 * h, c[1] + 0.55 * h, p[1])
        return {'lid' + s: w, 'eyes': 1.0 - w}

    def mouth(p, P):
        wl = smoothstep(0.15 * half_mouth, 0.85 * half_mouth, mc[0] - p[0])
        wr = smoothstep(0.15 * half_mouth, 0.85 * half_mouth, p[0] - mc[0])
        return {'mouthL': wl, 'mouthR': wr, 'head': max(0.0, 1.0 - wl - wr)}

    jaw_p = pos['jaw']

    def skin(p, P):
        w = {}
        front = smoothstep(jaw_p[2] + 0.35 * unit, jaw_p[2] + 0.95 * unit, p[2])
        for s, c in (('L', left), ('R', right)):
            d = ((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) ** 0.5
            k = 0.85 * (1.0 - smoothstep(0.12 * unit, 0.45 * unit, d)) * front
            if k > 0:
                w['mouth' + s] = k
        # the jaw: below the lip line, in front, inside the jaw's width, above the neck
        below = 1.0 - smoothstep(mc[1] - 0.30 * unit, mc[1] - 0.02 * unit, p[1])
        side = 1.0 - smoothstep(0.55 * unit, 1.05 * unit, abs(p[0]))
        neck = smoothstep(mc[1] - 1.05 * unit, mc[1] - 0.75 * unit, p[1])
        j = below * side * neck * front
        if j > 0:
            w['jaw'] = j
        tot = sum(w.values())
        if tot > 1.0:
            w = {b: v / tot for b, v in w.items()}
            tot = 1.0
        w['head'] = 1.0 - tot
        return w

    parts['Head']['rule'] = skin
    parts['Mouth']['rule'] = mouth
    for n in ('EyeL', 'EyeR'):
        parts[n]['rule'] = eye
    for n in ('BrowL', 'BrowR'):
        parts[n]['rule'] = brow
    for n in ('LashL', 'LashR'):
        if n in parts:
            parts[n]['rule'] = lash_up
    log(f'  face rig: {len(FACE_BONES)} bones (face unit {unit * 1000:.1f} mm, jaw pivot '
        f'{", ".join(f"{v:+.3f}" for v in pos["jaw"])})')
    return {'unit': unit, 'pos': pos}
