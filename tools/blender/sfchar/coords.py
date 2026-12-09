"""three.js (game) <-> Blender coordinates.

Game (three.js, glTF): +Y up, +Z forward (the character faces +Z), +X is the character's right.
Blender:               +Z up, the character faces -Y (Blender's "front" view looks along +Y).
The glTF exporter (export_yup=True) maps Blender (x, y, z) -> glTF (x, z, -y), so
three (x, y, z) == Blender (x, -z, y).

Every modelling helper in this package takes and returns *three* coordinates so the
design numbers can be read directly against the game's BUILD rows; only the final
vertex write converts with tb().
"""


def tb(p):
    """three -> blender"""
    return (p[0], -p[2], p[1])


def bt(p):
    """blender -> three"""
    return (p[0], p[2], -p[1])
