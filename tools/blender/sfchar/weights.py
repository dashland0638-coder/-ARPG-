"""Rule based skin weights for SF-Humanoid-L1.

Why not bone-heat (automatic weights): the clothes are layered, partly open shells
(coat tails, collars, hair locks) where heat diffusion bleeds across layers and fails on
non-manifold parts. Every part of the character already knows which body region it
belongs to, so each part gets a rule that blends between the joints of *that* region,
with smooth falloffs centred on the joint positions taken from the rig spec. The result
is deterministic, mirror-exact and re-usable for every class (positions come from the
class's own spec).

A rule is rule(p3, P) -> {bone: weight}; p3 is a vertex in three coords, P the joint
positions (spec['pos']).
"""
from .coords import bt
from .model import smoothstep


def _side(p):
    return 'L' if p[0] < 0 else 'R'


def rigid(bone):
    return lambda p, P: {bone: 1.0}


def rigid_side(prefix):
    """e.g. rigid_side('elbow') -> elbowL / elbowR by the vertex's side"""
    return lambda p, P: {prefix + _side(p): 1.0}


def torso(shoulder_pull=0.55):
    """Root (pelvis) below the belt, waist above; the shoulder tops follow the arms a little."""
    def rule(p, P):
        belt = P['waist'][1]
        w_waist = smoothstep(belt - 0.07, belt + 0.07, p[1])
        w = {'root': 1 - w_waist, 'waist': w_waist}
        s = _side(p)
        shx, shy = abs(P['shoulder' + s][0]), P['shoulder' + s][1]
        k = smoothstep(shx - 0.17, shx - 0.04, abs(p[0])) * smoothstep(shy - 0.20, shy - 0.05, p[1]) * shoulder_pull
        if k > 0:
            w = {b: v * (1 - k) for b, v in w.items()}
            w['shoulder' + s] = w.get('shoulder' + s, 0) + k
        return w
    return rule


def neck():
    def rule(p, P):
        h = smoothstep(P['head'][1] - 0.30, P['head'][1] - 0.20, p[1])
        return {'waist': 1 - h, 'head': h}
    return rule


def arm(include_hand=True, cap_to_waist=0.35):
    """Sleeve / arm: shoulder -> elbow at the elbow, waist blend at the shoulder cap.
    Rest pose has the arms hanging straight down, so 'along the arm' is -Y."""
    def rule(p, P):
        s = _side(p)
        el = P['elbow' + s][1]
        sh = P['shoulder' + s]
        we = smoothstep(el + 0.06, el - 0.06, p[1])
        w = {'shoulder' + s: 1 - we, 'elbow' + s: we}
        # shoulder cap: inner-top vertices keep some waist so the armpit doesn't tear
        k = smoothstep(sh[1] - 0.10, sh[1] + 0.02, p[1]) * smoothstep(abs(sh[0]) - 0.02, abs(sh[0]) - 0.12, abs(p[0])) * cap_to_waist
        if k > 0:
            w = {b: v * (1 - k) for b, v in w.items()}
            w['waist'] = w.get('waist', 0) + k
        return w
    return rule


def leg(top_to_root=True):
    """Pants / legs: root at the crotch -> hip -> knee."""
    def rule(p, P):
        s = _side(p)
        hip = P['hip' + s][1]
        kn = P['knee' + s][1]
        wk = smoothstep(kn + 0.07, kn - 0.07, p[1])
        w = {'hip' + s: 1 - wk, 'knee' + s: wk}
        if top_to_root:
            r = smoothstep(hip - 0.10, hip + 0.10, p[1])
            # the crotch seam (x ~ 0) shares both legs + root
            centre = 1 - smoothstep(0.0, 0.07, abs(p[0]))
            r = max(r, centre * smoothstep(hip - 0.25, hip, p[1]) * 0.8)
            if r > 0:
                w = {b: v * (1 - r) for b, v in w.items()}
                w['root'] = w.get('root', 0) + r
        return w
    return rule


def shin_to_foot(split=None):
    """Boots: the shaft follows the shin (knee bone), the foot follows the ankle."""
    def rule(p, P):
        s = _side(p)
        a = P['ankle' + s][1]
        lo, hi = (split or (a - 0.01, a + 0.09))
        wf = smoothstep(hi, lo, p[1])
        return {'knee' + s: 1 - wf, 'ankle' + s: wf}
    return rule


def coat_tail(follow=0.6):
    """Coat / jacket skirt below the belt: mostly pelvis, swinging partly with the thighs."""
    def rule(p, P):
        belt = P['waist'][1]
        k = smoothstep(belt - 0.08, belt - 0.55, p[1]) * follow
        side = smoothstep(-0.08, 0.08, p[0])          # 0 = left, 1 = right
        w = {'root': 1 - k}
        if k > 0:
            w['hipL'] = k * (1 - side)
            w['hipR'] = k * side
        wt = smoothstep(belt - 0.10, belt + 0.06, p[1])  # above the belt -> waist
        if wt > 0:
            w = {b: v * (1 - wt) for b, v in w.items()}
            w['waist'] = w.get('waist', 0) + wt
        return w
    return rule


def assign(obj, rule, P, max_influences=4, threshold=0.01):
    """Write vertex groups for obj from rule (evaluated at each vertex)."""
    groups = {}
    for v in obj.data.vertices:
        p = bt(tuple(v.co))
        w = rule(p, P)
        items = sorted(((b, x) for b, x in w.items() if x > threshold), key=lambda t: -t[1])[:max_influences]
        tot = sum(x for _, x in items) or 1.0
        for b, x in items:
            g = groups.get(b)
            if g is None:
                g = obj.vertex_groups.get(b) or obj.vertex_groups.new(name=b)
                groups[b] = g
            g.add([v.index], x / tot, 'REPLACE')
