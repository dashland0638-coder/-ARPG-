"""CHARACTER-REBUILD-010 materials: one procedural Principled material per substance, baked to the atlas.

Low-contrast on purpose: the forms carry the detail. What is drawn: slow colour change over the cloth, worn edges
(from the panels' own edge distances), sewn hems, and per-substance roughness / metalness."""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from sfchar.materials import N, _bsdf, _new, srgb  # noqa: E402

# colour, second colour, worn-edge colour, stitch colour or None, roughness, metal, grain (bump), kind
AO = {}                                        # how much of the baked occlusion darkens a material's colour, where it is not all
TABLE = {
    'coat': (0x584538, 0x43342a, 0x79614d, 0x94784f, .90, 0, .30, 'cloth'),
    'tan': (0x634930, 0x4a3524, 0x876a48, 0x46311e, .72, 0, .30, 'leather'),
    'dark': (0x312c2b, 0x252120, 0x4f4744, 0x6f5e4b, .88, 0, .30, 'cloth'),
    'pants': (0x2d2928, 0x231f1e, 0x443e3b, None, .92, 0, .35, 'cloth'),
    'rib': (0x363130, 0x282423, 0x4d4643, None, .92, 0, .5, 'rib'),
    'leather': (0x5d3d29, 0x432b1d, 0x8a6343, 0xa07c53, .56, 0, .35, 'leather'),
    'leather_dk': (0x352a24, 0x261e1a, 0x5c4839, None, .58, 0, .35, 'leather'),
    'boot_cap': (0x443128, 0x31231c, 0x6b503e, None, .46, 0, .30, 'leather'),
    'brass': (0xa98450, 0x785a35, 0xd2b27c, None, .34, 1, .15, 'metal'),
    'rubber': (0x393431, 0x2c2826, 0x514a45, None, .86, 0, .3, 'leather'),
    'grip': (0x523826, 0x3c281b, 0x765436, None, .62, 0, .3, 'leather'),
    'cord': (0x5d4633, 0x47351f, 0x7a6048, None, .8, 0, .2, 'cloth'),
    'skin': (0xe6ae8a, 0xe6ae8a, 0xe6ae8a, None, .58, 0, .0, 'skin'),
    'hair': (0x35221c, 0x1e1310, 0x74523f, None, .60, 0, .5, 'tuft'),
    'steel': (0xa3a8ad, 0x7d8288, 0xd6dade, None, .32, 1, .15, 'metal'),
    'gold': (0xa98450, 0x785a35, 0xd2b27c, None, .34, 1, .15, 'metal'),
    'gem': (0xa8322c, 0x7a1f1c, 0xa8322c, None, .2, 0, 0, 'skin'),
    'wrap': (0x3a2f2a, 0x2a2220, 0x5a4a40, None, .7, 0, .3, 'leather'),
    'hair_dk': (0x62443a, 0x533a31, 0x62443a, None, .75, 0, .0, 'skin'),
}


SHEEN = 0xc09a7a                               # the band of light on the hair
PELT = {}                                      # an animal's coat: name -> (belly colour, its height, reach, leg colour, its height, reach)
FADE = {}                                      # cloth that changes colour toward its hem: name -> (colour, reach in metres, strength)


def build(name):
    col, c2, edge, stitch, rough, metal, grain, kind = TABLE[name]
    m = _new('N_' + name)
    n = N(m)
    b = _bsdf(m)
    base, two, ed = srgb(col), srgb(c2), srgb(edge)

    def uv(layer):
        u = n.node('ShaderNodeUVMap')
        u.uv_map = layer
        s = n.node('ShaderNodeSeparateXYZ')
        n.link(u.outputs['UV'], s.inputs['Vector'])
        return s.outputs['X'], s.outputs['Y']

    def ss(v, a, c):
        r = n.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        n.link(v, r.inputs['Value'])
        r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = min(a, c), max(a, c)
        r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = (0, 1) if a < c else (1, 0)
        return r.outputs['Result']
    height = None
    slow = n.noise(n.coord(), 5.0, 3.0, .55)
    c = n.mix(ss(slow, .32, .68), base, two)
    ro = None
    if kind in ('cloth', 'leather', 'metal', 'rib'):
        pu, pv = uv('puv')
        qu, qv = uv('pdim')
        du, dv = n.math('MINIMUM', pu, qu), n.math('MINIMUM', pv, qv)
        d = n.math('MINIMUM', du, dv)
        if name in FADE:
            col2, reach, k = FADE[name]
            q = n.math('ADD', qv, n.math('MULTIPLY', n.math('SUBTRACT', slow, .5), reach * .5))
            c = n.mix(n.math('MULTIPLY', ss(q, reach, .0), k), c, srgb(col2))
        fine = n.noise(n.coord(), 26.0 if kind != 'cloth' else 60.0, 3.0, .6)
        c = n.mix(n.math('MULTIPLY', ss(fine, .45, .75), .22), c, two)
        c = n.mix(n.math('MULTIPLY', ss(fine, .52, .25), .14), c, ed)
        # worn edge: a broken light line on the rim, fading inward
        w = n.math('MULTIPLY', ss(d, .011, .0), ss(n.noise(n.coord(), 14.0, 3.0, .6), .28, .62))
        c = n.mix(n.math('MULTIPLY', w, .80 if kind != 'cloth' else .62), c, ed)
        if kind == 'cloth' and stitch:
            # hem: a shallow sewn line 16 mm in, with thread
            groove = n.math('MULTIPLY', ss(d, .0125, .0155), ss(d, .0215, .0185))
            c = n.mix(n.math('MULTIPLY', groove, .45), c, srgb(0x15110f))
        if stitch:
            at = .017 if kind == 'cloth' else .0065
            hw = .0017 if kind == 'cloth' else .0013
            on = n.math('LESS_THAN', n.math('ABSOLUTE', n.math('SUBTRACT', d, at)), hw)
            along = n.mix(n.math('LESS_THAN', du, dv), _vec(n, pu), _vec(n, pv))
            sep = n.node('ShaderNodeSeparateColor')
            n.link(along, sep.inputs['Color'])
            dash = n.math('LESS_THAN', n.math('FRACT', n.math('DIVIDE', sep.outputs['Red'], .0155)), .62)
            real = n.math('LESS_THAN', d, .5)
            th = n.math('MULTIPLY', n.math('MULTIPLY', on, dash), real)
            c = n.mix(n.math('MULTIPLY', th, .85), c, srgb(stitch))
            height = th
        gr = n.noise(n.coord(), 180.0 if kind == 'cloth' else 95.0, 2.0, .6)
        height = n.math('ADD', height, n.math('MULTIPLY', gr, .5)) if height is not None else gr
        if kind in ('leather', 'metal'):
            ro = n.math('ADD', n.math('MULTIPLY', slow, .22), rough - .13)
            ro = n.math('SUBTRACT', ro, n.math('MULTIPLY', w, .10))
        if kind == 'metal':
            c = n.mix(n.math('MULTIPLY', ss(n.noise(n.coord(), 34.0, 3.0, .6), .5, .75), .55), c, two)
    elif kind == 'pelt':                                                     # short hair: strands along the body, paler below, darker down the legs
        lay = n.math('MULTIPLY', n.math('SUBTRACT', slow, .5), .22)
        up = n.node('ShaderNodeSeparateXYZ')
        n.link(n.coord(), up.inputs['Vector'])
        y = n.math('ADD', up.outputs['Z'], lay)
        if name in PELT:
            belly, y0, r0, leg, y1, r1 = PELT[name]
            c = n.mix(ss(y, y0 + r0, y0 - r0), c, srgb(belly))
            c = n.mix(ss(y, y1 + r1, y1 - r1), c, srgb(leg))
        st = n.noise(n.coord((58, 13, 30)), 1.0, 3.0, .62)
        big = n.noise(n.coord((15, 4, 8)), 1.0, 2.0, .5)
        c = n.mix(n.math('MULTIPLY', ss(big, .42, .70), .42), c, two)
        c = n.mix(n.math('MULTIPLY', ss(st, .50, .34), .42), c, two)
        c = n.mix(n.math('MULTIPLY', ss(st, .52, .70), .34), c, ed)
        height = n.math('ADD', n.math('MULTIPLY', st, .8), n.math('MULTIPLY', big, .5))
        ro = n.math('ADD', n.math('MULTIPLY', st, .10), rough - .05)
    elif kind == 'tuft':                                                     # one full lock: dark where it leaves the head and along its edges, light to the tip
        u, v = uv('puv')
        idu, _ = uv('pdim')
        cb = n.node('ShaderNodeCombineXYZ')
        n.link(n.math('ADD', n.math('MULTIPLY', u, 3.2), n.math('MULTIPLY', idu, 13.0)), cb.inputs['X'])
        n.link(n.math('MULTIPLY', v, .35), cb.inputs['Y'])
        n.link(n.math('MULTIPLY', idu, 7.0), cb.inputs['Z'])
        st = n.noise(cb.outputs['Vector'], 1.5, 1.0, .4)                       # broad soft strands
        c = n.mix(ss(v, .02, .55), two, base)
        c = n.mix(n.math('MULTIPLY', ss(v, .45, 1.0), .85), c, ed)
        c = n.mix(n.math('MULTIPLY', ss(st, .50, .32), .30), c, two)
        c = n.mix(n.math('MULTIPLY', ss(st, .52, .74), .24), c, ed)
        rim = n.math('MINIMUM', u, n.math('SUBTRACT', 1.0, u))
        c = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', ss(rim, .16, .0), ss(v, 1.0, .6)), .45), c, two)
        height = st
        ro = n.math('ADD', n.math('MULTIPLY', st, .10), rough - .02)
    elif kind == 'hair':
        u, v = uv('puv')
        idu, _ = uv('pdim')
        cb = n.node('ShaderNodeCombineXYZ')
        n.link(n.math('ADD', n.math('MULTIPLY', u, 7.0), n.math('MULTIPLY', idu, 13.0)), cb.inputs['X'])
        n.link(n.math('MULTIPLY', v, .55), cb.inputs['Y'])
        n.link(n.math('MULTIPLY', idu, 7.0), cb.inputs['Z'])
        st = n.noise(cb.outputs['Vector'], 1.6, 2.0, .5)
        # dark at the root and in the strand valleys, warm light toward the tip, a soft sheen band where the lock arches
        c = n.mix(ss(v, .0, .50), two, base)
        c = n.mix(n.math('MULTIPLY', ss(v, .55, 1.0), .60), c, ed)
        c = n.mix(n.math('MULTIPLY', ss(st, .50, .30), .55), c, two)
        c = n.mix(n.math('MULTIPLY', ss(st, .52, .72), .42), c, ed)
        fine = n.node('ShaderNodeCombineXYZ')                              # single strands inside the lock
        n.link(n.math('ADD', n.math('MULTIPLY', u, 26.0), n.math('MULTIPLY', idu, 41.0)), fine.inputs['X'])
        n.link(n.math('MULTIPLY', v, .9), fine.inputs['Y'])
        sf = n.noise(fine.outputs['Vector'], 1.5, 2.0, .5)
        c = n.mix(n.math('MULTIPLY', ss(sf, .48, .34), .26), c, two)
        c = n.mix(n.math('MULTIPLY', ss(sf, .56, .72), .22), c, ed)
        band = n.math('MULTIPLY', ss(v, .16, .34), ss(v, .56, .38))
        c = n.mix(n.math('MULTIPLY', band, .20), c, srgb(SHEEN))
        height = n.math('ADD', n.math('MULTIPLY', st, .6), n.math('MULTIPLY', sf, .4))
        ro = n.math('ADD', n.math('MULTIPLY', st, .20), rough - .10)
    if isinstance(c, tuple):
        b.inputs['Base Color'].default_value = c
    else:
        n.link(c, b.inputs['Base Color'])
    if ro is not None:
        n.link(ro, b.inputs['Roughness'])
    else:
        b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if height is not None and grain:
        n.link(n.bump(height, grain, .006 if kind == 'pelt' else .0025 if kind != 'hair' else .004), b.inputs['Normal'])
    m['sf_metal'] = float(metal)
    m['sf_emit'] = 0.0
    m['sf_ao'] = .55 if name == 'skin' else AO.get(name, .6 if kind in ('hair', 'tuft') else 1.0)
    return m


def _vec(n, v):
    c = n.node('ShaderNodeCombineColor')
    for k in ('Red', 'Green', 'Blue'):
        n.link(v, c.inputs[k])
    return c.outputs['Color']
