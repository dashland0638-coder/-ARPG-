"""Build a character: Blender master (.blend) + game asset (.glb) + build report.

  python tools/blender/build_character.py warrior_main [--no-bake] [--render OUT_DIR] [--ship] [--body sheet]

Output (CHARACTER-REBUILD-002 §1.1: a rebuild in progress never ships by accident):
  default   the work folder META['work_dir'] (git-ignored): <id>.blend, <id>.glb, <id>.report.json
  --ship    the shipped master and game asset: META['out_blend'] and META['out_glb'] (public/). Use only when the
            costume has passed its quality gates (.ai/reports/CHARACTER-REBUILD-002-plan.md §4).
  --body sheet  build on the swordsman sheet body (tools/blender/specs/rig_<class>_sheet.json, CHARACTER-REBUILD-004-C
            K1/K2) into the work folder as <id>_sheet.*. Refused with --ship until K8 (the game's BUILD.warrior and the
            shipped GLB switch together)

Runs with the `bpy` module (pip install bpy==5.3.1, Python 3.13) or inside Blender:
  blender -b -P tools/blender/build_character.py -- warrior_main

Stages
  1  rig spec      tools/blender/specs/rig_<class>.json (node tools/character-pipeline/export-rig-spec.mjs)
  2  model         tools/blender/characters/<id>.py builds every part (cages + modifiers + sculpt passes)
  3  per part      material slot, rule-based skin weights, atlas UV (texel density normalised)
  4  join          one skinned body mesh + the weapon mesh; Pack Islands over both
  5  bake          Cycles: colour / roughness / metallic / normal / AO / emission -> 1024 atlas
  6  LODs          decimated copies of the body (LOD1 in game, LOD2 for the x-ray shell; same skeleton, same atlas)
  7  bind          SF-Humanoid-L1 armature (bones on the legacy pivots)
  8  save master   <out>/<id>.blend (procedural materials kept, bakes packed)
  9  export        <out>/<id>.glb (one atlas material)
  10 validate      sfchar.inspect -> <out>/<id>.report.json
"""
import importlib
import json
import os
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'characters'))

import bpy  # noqa: E402

from sfchar import bake as BK  # noqa: E402
from sfchar import inspect as INS  # noqa: E402
from sfchar import materials as MT  # noqa: E402
from sfchar import model as M  # noqa: E402
from sfchar import rig as RG  # noqa: E402
from sfchar import textures as TX  # noqa: E402
from sfchar import weights as W  # noqa: E402


def log(*a):
    print('[build]', *a, flush=True)


def args():
    argv = sys.argv
    if '--' in argv:
        argv = argv[argv.index('--') + 1:]
    else:
        argv = argv[1:]
    opts = {'id': None, 'bake': True, 'render': None, 'ship': False, 'body': None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--no-bake':
            opts['bake'] = False
        elif a == '--ship':
            opts['ship'] = True
        elif a == '--body':
            opts['body'] = argv[i + 1]
            i += 1
        elif a == '--render':
            opts['render'] = argv[i + 1]
            i += 1
        elif not a.startswith('-'):
            opts['id'] = a
        i += 1
    if not opts['id']:
        raise SystemExit('usage: build_character.py <character id> [--no-bake] [--render DIR] [--ship] [--body sheet]')
    if opts['body'] not in (None, 'sheet'):
        raise SystemExit('--body: only "sheet"')
    if opts['body'] and opts['ship']:
        raise SystemExit('--body sheet cannot --ship before CHARACTER-REBUILD-004-C K8')
    return opts


def out_paths(meta, ship):
    """(blend, glb) relative to ROOT. Without --ship both go to the work folder; public/ is never written."""
    if ship:
        return meta['out_blend'], meta['out_glb']
    work = meta.get('work_dir') or os.path.join(os.path.dirname(meta['out_blend']), 'rebuild')
    blend, glb = os.path.join(work, meta['id'] + '.blend'), os.path.join(work, meta['id'] + '.glb')
    pub = os.path.realpath(os.path.join(ROOT, 'public'))
    for p in (blend, glb):                        # relative, absolute or through a symlink: never under public/
        real = os.path.realpath(os.path.join(ROOT, p))
        if os.path.commonpath([real, pub]) == pub:
            raise SystemExit(f'work output must not be under public/: {p}')
    return blend, glb


def main():
    o = args()
    t0 = time.time()
    char = importlib.import_module(o['id'])
    meta = dict(char.META)
    if o['body']:
        meta['id'] = meta['id'] + '_' + o['body']
        meta['classKey'] = meta['classKey'] + '_' + o['body']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    spec = RG.load_spec(meta['classKey'])
    col = M.collection(meta['id'])
    eye = TX.to_blender_image('T_Eye_' + meta['id'], TX.eye_image(**meta.get('eye', {})))

    log('model ...')
    if o['body']:
        # the builders are written against the current body: model there, then carry every part onto the sheet body
        # through the shared landmarks (sfchar.body_remap); weights and the armature use the sheet spec
        from sfchar import body_remap as BR
        src = RG.load_spec(char.META['classKey'])
        kit, mats, weapon_parts = char.build(src, MT.make, eye, col)
        remap = BR.BodyRemap(src, spec)
        remap.apply(kit, log=log)
        if hasattr(char, 'post_remap'):     # parts made directly on the sheet body (warrior_wm4.py: mesh reuse)
            char.post_remap(kit, spec, log)
    elif getattr(char, 'SHEET_BODY_ONLY', False):
        raise SystemExit(f"{o['id']}: build with --body sheet")
    else:
        kit, mats, weapon_parts = char.build(spec, MT.make, eye, col)
    log(f'  {len(kit.parts)} body parts, {len(weapon_parts)} weapon parts ({time.time() - t0:.1f}s)')
    if meta.get('face_rig'):
        # CHARACTER-REBUILD-005 Phase C: the common face bones (expressions), positions from this class's face parts
        from sfchar import face_rig
        face_rig.setup(kit, spec, log)

    # ---- per part: material, weights, UV
    P = spec['pos']
    part_tris = {}
    for name, d in kit.parts.items():
        ob = d['obj']
        ob.data.materials.clear()
        ob.data.materials.append(mats[d['mat']])
        if d['rule'] is not None:           # None: the part brings its own weights (vertex groups named as bones)
            W.assign(ob, d['rule'], P)
        # uv_method 'angle': one angle-based unwrap without smart-projection islands (noisy remeshed surfaces, whose
        # islands would split nearly every vertex in the GLB)
        BK.unwrap_part(ob, d['boost'], angle=d.get('uv_angle', 66.0), method=d.get('uv_method', 'smart'))
        part_tris[name] = M.triangles(ob)
        if os.environ.get('SF_UV_DEBUG'):
            uv = ob.data.uv_layers[BK.ATLAS_UV].data
            xs = [l.uv.x for l in uv]
            ys = [l.uv.y for l in uv]
            log(f'  uv {name}: {max(xs) - min(xs):.3f} x {max(ys) - min(ys):.3f}')
    for ob, mk in weapon_parts:
        ob.data.materials.clear()
        ob.data.materials.append(mats[mk])
        BK.unwrap_part(ob, 1.0)
        part_tris[ob.name] = M.triangles(ob)
    log(f'  weights + uv ({time.time() - t0:.1f}s)')

    body = M.join([d['obj'] for d in kit.parts.values()], meta['id'] + '_body')
    weapon = M.join([ob for ob, _ in weapon_parts], meta['weapon_node'])
    for ob in (body, weapon):
        if 'eyeuv' in ob.data.uv_layers and ob is weapon:
            ob.data.uv_layers.remove(ob.data.uv_layers['eyeuv'])
    BK.pack([body, weapon])
    usage = BK.uv_usage([body, weapon])
    log(f'  joined: body {M.triangles(body)} tris, weapon {M.triangles(weapon)} tris, uv usage {usage:.2f}')

    tex_dir = tempfile.mkdtemp(prefix='sfbake_')
    tex = None
    if o['bake']:
        log('bake ...')
        weapon.location.x = 3.0      # keep the sword out of the body's AO
        tex_imgs = BK.bake_all([body, weapon], meta['atlas'], log=log)
        weapon.location.x = 0.0
        tex = BK.compose(tex_imgs, tex_dir)
        for im in tex.values():
            im.pack()
        log(f'  baked ({time.time() - t0:.1f}s)')
    # bake-only attributes (e.g. the face's 'sf_lip' tint mask) are not shipped
    for ob in (body, weapon):
        for ca in [c.name for c in ob.data.color_attributes if c.name.startswith('sf_')]:
            ob.data.color_attributes.remove(ob.data.color_attributes[ca])

    # ---- LODs (before binding, so the decimate doesn't bake the armature)
    #   LOD1: the in-game body at gameplay camera distance (+ its outline shell)
    #   LOD2: the coarse silhouette for the see-through-walls (x-ray) shell
    lods = []
    for suffix, ratio in (('LOD1', meta['lod1_ratio']), ('LOD2', meta.get('lod2_ratio'))):
        if not ratio:
            continue
        lod = body.copy()
        lod.data = body.data.copy()
        lod.name = meta['id'] + '_body_' + suffix
        lod.data.name = lod.name
        for c in body.users_collection:
            c.objects.link(lod)
        dm = lod.modifiers.new('Decimate', 'DECIMATE')
        dm.decimate_type = 'COLLAPSE'
        dm.ratio = ratio
        M.apply_modifiers(lod)
        lod.data.name = lod.name
        lods.append(lod)

    arm = RG.build_armature(spec)
    RG.bind(body, arm)
    for lod in lods:
        RG.bind(lod, arm)
    for ob in (body, *lods, weapon):
        ob['sf_costume'] = meta['id']
        ob['sf_rig'] = spec['rig']
    arm['sf_costume'] = meta['id']

    rel_blend, rel_glb = out_paths(meta, o['ship'])
    log('output:', 'SHIP' if o['ship'] else 'work', rel_blend, rel_glb)
    blend_path = os.path.join(ROOT, rel_blend)
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    if tex:
        atlas = BK.atlas_material('SF_Atlas_' + meta['id'], tex)
        atlas.use_fake_user = True
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)
    log('saved master', os.path.relpath(blend_path, ROOT))


    # ---- export (single atlas material on the exported meshes)
    glb_path = os.path.join(ROOT, rel_glb)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    if tex:
        for ob in (body, *lods, weapon):
            ob.data.materials.clear()
            ob.data.materials.append(atlas)
            if 'eyeuv' in ob.data.uv_layers:
                ob.data.uv_layers.remove(ob.data.uv_layers['eyeuv'])
    bpy.ops.object.select_all(action='DESELECT')
    for ob in (arm, body, *lods, weapon):
        ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format='GLB', use_selection=True,
        export_yup=True, export_apply=True, export_skins=True, export_animations=False,
        export_texcoords=True, export_normals=True, export_tangents=False,
        export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=90,
        export_extras=True, export_def_bones=False, export_morph=False,
    )
    if o['render']:
        # turnaround with the shipped atlas material (what the game shows), not the procedural masters
        import render_turnaround
        render_turnaround.render(o['render'], meta['id'])

    rep = INS.inspect(glb_path)
    rep['parts'] = part_tris
    rep['uvUsage'] = usage
    rep['buildSeconds'] = round(time.time() - t0, 1)
    rep['blender'] = bpy.app.version_string
    rep['file'] = os.path.relpath(glb_path, ROOT)
    import hashlib
    with open(glb_path, 'rb') as fh:
        rep['sha256'] = hashlib.sha256(fh.read()).hexdigest()
    if o['ship']:
        # CHARACTER-REBUILD-004-B: the game loads <url>?v=<version>; tests/unit/character-glb-asset.test.js fails until
        # MAIN_COSTUMES.<class>.version in src/core/character-costume.js is this prefix
        log('shipped: set MAIN_COSTUMES version to', repr(rep['sha256'][:12]), '(src/core/character-costume.js)')
    joints = [b['name'] for b in spec['bones']]
    # keep in step with MAIN_COSTUMES.<class>.budget (src/core/character-costume.js; the unit test checks the GLB against it)
    budget = {'tris': 30000, 'lod1Tris': 16000, 'lod2Tris': 4500, 'materials': 1, 'meshes': 4, 'textureMax': 1024, 'bytes': 2_800_000}
    rep['problems'] = INS.validate(rep, budget, joints, (meta['weapon_node'],))
    rep['headSource'] = getattr(kit, 'head_source', None)
    # frozen parts (Human Decision 3 = B): everything but the face must build exactly as approved
    frozen_path = os.path.join(ROOT, meta['frozen']) if meta.get('frozen') else None
    if frozen_path and os.path.exists(frozen_path) and not os.environ.get('SF_HEAD_ONLY'):
        with open(frozen_path, encoding='utf-8') as f:
            frozen = json.load(f)['parts']
        face = set(getattr(char, 'FACE_PARTS', {}))
        for name, tris in frozen.items():
            if name in face:
                continue
            if part_tris.get(name) != tris:
                rep['problems'].append(f'frozen part {name} changed: {part_tris.get(name)} tris (approved {tris})')
        extra = sorted(n for n in part_tris if n not in frozen and n not in face)
        if extra:
            rep['problems'].append(f'parts not in the frozen set: {extra[:8]}')
    rep_path = os.path.splitext(blend_path)[0] + '.report.json'
    with open(rep_path, 'w', encoding='utf-8') as f:
        json.dump(rep, f, indent=2, ensure_ascii=False)
    log(f"glb {rep['bytes'] / 1024:.0f} KiB, tris {rep['tris']}, materials {len(rep['materials'])}, "
        f"textures {[(t['w'], t['bytes'] // 1024) for t in rep['textures']]}")
    log('problems:', rep['problems'] or 'none')
    log(f'done in {time.time() - t0:.1f}s')
    if rep['problems']:
        sys.exit(2)


if __name__ == '__main__':
    main()
