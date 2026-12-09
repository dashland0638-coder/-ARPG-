"""Procedural material recipes (the editable master materials of the .blend).

Each part of a character is assigned one of these Principled-BSDF node trees. They are
real Cycles/EEVEE materials - an artist can open the .blend and tune colours, weave
scale, grain, wear - and sfchar.bake renders them into one texture atlas for the game
(base colour, roughness / metallic, tangent normal, emission).

Patterns are driven by Object coordinates (metres, the character stands at the origin),
so texel density / weave size is the same on every part regardless of its UV island.
"""
import math

import bpy

from .coords import tb


def srgb(hexv):
    """0xRRGGBB (sRGB) -> linear RGBA"""
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c((hexv >> 16) & 255), c((hexv >> 8) & 255), c(hexv & 255), 1.0)


class N:
    """tiny node-tree builder"""

    def __init__(self, mat):
        self.mat = mat
        self.nt = mat.node_tree
        self.x = -1400

    def node(self, kind, **props):
        n = self.nt.nodes.new(kind)
        n.location = (self.x, 0)
        self.x += 180
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, out, inp):
        self.nt.links.new(out, inp)

    @staticmethod
    def inp(node, name, idx=0):
        socks = [s for s in node.inputs if s.name == name and getattr(s, 'enabled', True)]
        return socks[idx]

    @staticmethod
    def out(node, name):
        socks = [s for s in node.outputs if s.name == name and getattr(s, 'enabled', True)]
        return socks[0]

    def coord(self, scale=(1, 1, 1), rot=(0, 0, 0)):
        tc = self.node('ShaderNodeTexCoord')
        mp = self.node('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = scale
        mp.inputs['Rotation'].default_value = rot
        self.link(tc.outputs['Object'], mp.inputs['Vector'])
        return mp.outputs['Vector']

    def mix(self, fac, a, b, blend='MIX'):
        m = self.node('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        if isinstance(fac, float):
            self.inp(m, 'Factor').default_value = fac
        else:
            self.link(fac, self.inp(m, 'Factor'))
        for sock, v in ((self.inp(m, 'A'), a), (self.inp(m, 'B'), b)):
            if isinstance(v, tuple):
                sock.default_value = v
            else:
                self.link(v, sock)
        return self.out(m, 'Result')

    def math(self, op, a, b=None, clamp=False):
        m = self.node('ShaderNodeMath', operation=op)
        m.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                self.link(v, m.inputs[i])
        return m.outputs[0]

    def ramp(self, fac, stops):
        r = self.node('ShaderNodeValToRGB')
        el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0]
        el[1].position, el[1].color = stops[-1]
        for pos, col in stops[1:-1]:
            e = el.new(pos)
            e.color = col
        self.link(fac, r.inputs['Fac'])
        return r.outputs['Color']

    def wave(self, vec, scale, direction='X', profile='SIN', distortion=0.0, detail=0.0):
        w = self.node('ShaderNodeTexWave', wave_type='BANDS', bands_direction=direction, wave_profile=profile)
        self.link(vec, w.inputs['Vector'])
        w.inputs['Scale'].default_value = scale
        w.inputs['Distortion'].default_value = distortion
        w.inputs['Detail'].default_value = detail
        return w.outputs['Fac']

    def noise(self, vec, scale, detail=2.0, rough=0.5):
        n = self.node('ShaderNodeTexNoise')
        self.link(vec, n.inputs['Vector'])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        return n.outputs['Fac']

    def voronoi(self, vec, scale, feature='F1'):
        v = self.node('ShaderNodeTexVoronoi', feature=feature)
        self.link(vec, v.inputs['Vector'])
        v.inputs['Scale'].default_value = scale
        return v.outputs['Distance']

    def bump(self, height, strength, distance=0.004):
        b = self.node('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = distance
        self.link(height, b.inputs['Height'])
        return b.outputs['Normal']

    def mask_sphere(self, centre3, radius, soft):
        """1 inside a sphere around a three-space point, soft edge (object coords)."""
        tc = self.node('ShaderNodeTexCoord')
        d = self.node('ShaderNodeVectorMath', operation='DISTANCE')
        self.link(tc.outputs['Object'], d.inputs[0])
        d.inputs[1].default_value = tb(centre3)
        m = self.node('ShaderNodeMapRange')
        self.link(d.outputs['Value'], m.inputs['Value'])
        m.inputs['From Min'].default_value = radius - soft
        m.inputs['From Max'].default_value = radius + soft
        m.inputs['To Min'].default_value = 1.0
        m.inputs['To Max'].default_value = 0.0
        m.clamp = True
        return m.outputs['Result']


def _new(name):
    m = bpy.data.materials.get(name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m


def _bsdf(m):
    return m.node_tree.nodes.get('Principled BSDF')


def make(name, recipe, color, rough=0.7, metal=0.0, **kw):
    """Create material `name` from a recipe. Returns the material.
    kw: color2 (secondary colour), scale (pattern scale), bump (strength), emit (strength),
        blush (list of (centre3, radius)), image (bpy image for 'eye'), uv (uv map name for 'eye'),
        ao (AO weight 0..1; skin/eye default 0.45)."""
    m = _new(name)
    m['sf_recipe'] = recipe
    n = N(m)
    b = _bsdf(m)
    base = srgb(color)
    c2 = srgb(kw.get('color2', color))
    sc = kw.get('scale', 1.0)
    bs = kw.get('bump', 0.3)
    col_out = None
    height = None
    rough_out = None

    if recipe == 'skin':
        v = n.coord((1, 1, 1))
        nz = n.noise(v, 30.0, 2.0, 0.5)
        col_out = n.mix(n.math('MULTIPLY', nz, 0.06), base, srgb(0xe8b8a0))
        for centre, rad in kw.get('blush', []):
            col_out = n.mix(n.math('MULTIPLY', n.mask_sphere(centre, rad, rad * 0.8), 0.55), col_out, srgb(0xf4a39a))
        height = n.math('MULTIPLY', nz, 0.2)
    elif recipe == 'hair':
        v = n.coord((70 * sc, 70 * sc, 6 * sc))
        streak = n.noise(v, 1.0, 3.0, 0.6)
        tip = n.mask_sphere(kw.get('centre', (0, 2.29, -0.04)), kw.get('radius', 0.36), 0.12)
        col_out = n.mix(tip, c2, base)          # tips (outside the sphere) lighter
        col_out = n.mix(n.math('MULTIPLY', streak, 0.35), col_out, srgb(0x120c0a), 'MULTIPLY')
        height = streak
        rough_out = n.math('ADD', n.math('MULTIPLY', streak, 0.18), rough - 0.09)
    elif recipe == 'twill':
        v = n.coord((1, 1, 1), (0, 0, math.radians(35)))
        w = n.wave(v, 48 * sc, 'X', 'SIN')
        nz = n.noise(n.coord(), 18.0, 3.0, 0.55)
        col_out = n.mix(n.math('MULTIPLY', nz, 0.35), base, c2)
        col_out = n.mix(n.math('MULTIPLY', w, 0.10), col_out, srgb(0x000000), 'MULTIPLY')
        height = n.math('ADD', w, n.math('MULTIPLY', nz, 0.6))
    elif recipe == 'ripstop':
        v = n.coord()
        gx = n.math('GREATER_THAN', n.wave(v, 30 * sc, 'X', 'SIN'), 0.90)
        gy = n.math('GREATER_THAN', n.wave(v, 30 * sc, 'Z', 'SIN'), 0.90)
        grid = n.math('MAXIMUM', gx, gy)
        nz = n.noise(v, 14.0, 3.0, 0.5)
        col_out = n.mix(n.math('MULTIPLY', nz, 0.4), base, c2)
        col_out = n.mix(n.math('MULTIPLY', grid, 0.05), col_out, srgb(0xffffff), 'SCREEN')   # subtle: a 3 cm grid reads as plaid if it is strong
        height = n.math('ADD', grid, n.math('MULTIPLY', nz, 0.4))
    elif recipe == 'knit':
        v = n.coord()
        rib = n.wave(v, 42 * sc, 'X', 'SIN')
        nz = n.noise(v, 40.0, 2.0, 0.6)
        col_out = n.mix(n.math('MULTIPLY', rib, 0.12), base, c2)
        height = n.math('ADD', rib, n.math('MULTIPLY', nz, 0.3))
    elif recipe == 'leather':
        v = n.coord()
        cell = n.voronoi(v, 70 * sc)
        nz = n.noise(v, 9.0, 4.0, 0.6)
        col_out = n.mix(nz, base, c2)
        col_out = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, cell), 0.25), col_out, srgb(0x000000), 'MULTIPLY')
        height = n.math('ADD', cell, n.math('MULTIPLY', nz, 0.8))
        rough_out = n.math('ADD', n.math('MULTIPLY', nz, 0.25), rough - 0.12)
    elif recipe == 'webbing':
        v = n.coord()
        w = n.wave(v, 70 * sc, 'Z', 'SIN')
        nz = n.noise(v, 30.0, 2.0, 0.5)
        col_out = n.mix(n.math('MULTIPLY', w, 0.25), base, c2)
        height = n.math('ADD', w, n.math('MULTIPLY', nz, 0.3))
    elif recipe in ('metal', 'steel'):
        v = n.coord((1, 1, 30 if recipe == 'steel' else 1))
        scratch = n.noise(v, 30.0 * sc, 4.0, 0.6)
        wear = n.noise(n.coord(), 12.0, 3.0, 0.5)
        col_out = n.mix(n.math('MULTIPLY', wear, 0.5), base, c2)
        rough_out = n.math('ADD', n.math('MULTIPLY', scratch, 0.22), rough - 0.1)
        height = n.math('MULTIPLY', scratch, 0.5)
    elif recipe == 'wrap':
        v = n.coord((1, 1, 1), (0, 0, 0))
        band = n.wave(v, 60 * sc, 'Z', 'TRI', distortion=0.0)
        col_out = n.mix(n.math('MULTIPLY', band, 0.45), c2, base)
        height = band
        rough_out = n.math('ADD', n.math('MULTIPLY', band, 0.15), rough - 0.08)
    elif recipe == 'rubber':
        v = n.coord()
        nz = n.noise(v, 50.0, 2.0, 0.5)
        col_out = n.mix(n.math('MULTIPLY', nz, 0.3), base, c2)
        height = nz
    elif recipe == 'gem':
        col_out = base
    elif recipe == 'eye':
        uvn = n.node('ShaderNodeUVMap')
        uvn.uv_map = kw.get('uv', 'eyeuv')
        it = n.node('ShaderNodeTexImage')
        it.image = kw['image']
        it.interpolation = 'Cubic'
        n.link(uvn.outputs['UV'], it.inputs['Vector'])
        col_out = it.outputs['Color']
    else:  # plain
        col_out = base

    if isinstance(col_out, tuple):
        b.inputs['Base Color'].default_value = col_out
    else:
        n.link(col_out, b.inputs['Base Color'])
    if rough_out is not None:
        n.link(n.math('MAXIMUM', rough_out, 0.05, clamp=True), b.inputs['Roughness'])
    else:
        b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if height is not None and bs > 0:
        n.link(n.bump(height, bs, kw.get('bump_dist', 0.003)), b.inputs['Normal'])
    emit = kw.get('emit', 0.0)
    if emit > 0:
        if isinstance(col_out, tuple):
            b.inputs['Emission Color'].default_value = col_out
        else:
            n.link(col_out, b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    m['sf_metal'] = metal
    m['sf_emit'] = emit
    # AO weight (1 = full). Skin under hair locks bakes too dark otherwise (the face read grey)
    m['sf_ao'] = float(kw.get('ao', 0.45 if recipe in ('skin', 'eye') else 1.0))
    return m
