"""SF-Humanoid-L1 armature (the common skeleton) from tools/blender/specs/rig_<class>.json.

The bone heads sit exactly on the game's legacy pivots (src/core/character-rig.js), so the
game can drive every bone with the existing procedural motion. Bone *orientation* does not
matter to the game (it applies pivot deltas, see src/render/character-glb.js); tails are
chosen only so the rig reads well in Blender (limbs point down the limb, head up, eyes forward).
"""
import json
import os

import bpy

from .coords import tb

SPEC_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'specs')


def load_spec(class_key):
    with open(os.path.join(SPEC_DIR, f'rig_{class_key}.json'), encoding='utf-8') as f:
        spec = json.load(f)
    spec['pos'] = {b['name']: tuple(b['head']) for b in spec['bones']}
    return spec


def _tail(name, P):
    x, y, z = P[name]
    nxt = {
        'hipL': 'kneeL', 'kneeL': 'ankleL', 'hipR': 'kneeR', 'kneeR': 'ankleR',
        'shoulderL': 'elbowL', 'elbowL': 'handL', 'shoulderR': 'elbowR', 'elbowR': 'handR',
    }
    if nxt.get(name) in P:
        return P[nxt[name]]
    if name in ('browL', 'browR', 'lidL', 'lidR', 'mouthL', 'mouthR', 'jaw'):
        return (x, y, z + 0.03)          # face bones (sfchar.face_rig): short, pointing forward (axis aligned)
    return {
        'root': (x, y, z + 0.25),
        'ankleL': (x, 0.02, z + 0.18), 'ankleR': (x, 0.02, z + 0.18),
        'waist': (x, y + 0.35, z),
        'handL': (x, y - 0.10, z), 'handR': (x, y - 0.10, z),
        'head': (x, y + 0.30, z),
        'eyes': (x, y, z + 0.22),
    }.get(name, (x, y + 0.10, z))         # aux bones (spine, cloth, hair: src/core/character-rig.js RIG_AUX_BONES)


def build_armature(spec, name='SF_Humanoid_L1'):
    arm = bpy.data.armatures.new(name)
    arm.display_type = 'OCTAHEDRAL'
    obj = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(obj)
    obj.show_in_front = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    P = spec['pos']
    for b in spec['bones']:
        eb = arm.edit_bones.new(b['name'])
        eb.head = tb(P[b['name']])
        eb.tail = tb(_tail(b['name'], P))
        eb.use_deform = not b.get('socket', False)
    for b in spec['bones']:
        if b['parent']:
            eb = arm.edit_bones[b['name']]
            eb.parent = arm.edit_bones[b['parent']]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    obj['sf_rig'] = spec['rig']
    obj['sf_rig_version'] = spec['version']
    return obj


def bind(mesh_obj, arm_obj):
    """Parent with an Armature modifier (weights come from sfchar.weights, not bone heat)."""
    mesh_obj.parent = arm_obj
    m = mesh_obj.modifiers.new('Armature', 'ARMATURE')
    m.object = arm_obj
    m.use_vertex_groups = True
    return m
