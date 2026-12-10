"""sfchar: Blender (bpy) helpers for the SoulForge character pipeline (CHARACTER-PIPELINE-001).

Modules
  coords     three.js <-> Blender axis conversion
  rig        SF-Humanoid-L1 armature from tools/blender/specs/rig_<class>.json
  model      mesh construction: lofts, tubes, strands, modifiers (subsurf / bevel / solidify / shrinkwrap)
  weights    rule based skin weights (per part, from the rig spec joint positions)
  materials  procedural material recipes (Principled BSDF node trees) used as the editable master
  textures   numpy painted images (eye texture)
  bake       atlas UV packing + Cycles baking (color / roughness / metallic / normal / AO / emission)
  export     glTF (GLB) export and the build report
  inspect    pure-python GLB parser + validator (no bpy needed)
"""
