"""Put a built GLB into public/ (the look of normal play) and write its size and version into REVIEW_NEXT.
python install_review.py path/to/packed.glb [warrior|rogue|archer|mage|warknight|hawkeye|archmage|berserker|wanderer] (from pack.py)   Show the user before pushing: this replaces the shipped model."""
import hashlib, json, os, re, shutil, subprocess, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
who = sys.argv[2] if len(sys.argv) > 2 else 'warrior'
# the coarse shells behind the weapons' outlines (shell_lod.mjs): without them a character is over the 35,000 triangles of DEC-048 E-2
SHELLS = {'archer': {'weapon_bow': 900}, 'mage': {'weapon_staff': 900}, 'warknight': {'weapon_shield': 460, 'weapon_sword': 380},
          'hawkeye': {'hawk_body': 240, 'hawk_perched': 510, 'hawk_tip': 80, 'hawk_wing': 90, 'weapon_bow': 380},
          'archmage': {'book_half': 552, 'weapon_book': 48}, 'berserker': {'weapon_axe': 134, 'weapon_blade': 249}}
for node, tris in SHELLS.get(who, {}).items():
    subprocess.run(['node', os.path.join(ROOT, 'tools/blender/nextgen/shell_lod.mjs'), sys.argv[1], node, str(tris)], check=True)
d = open(sys.argv[1], 'rb').read()
if len(sys.argv) > 3:                          # python install_review.py packed.glb archer new: a face to compare (CHARACTER-FACE-REBUILD-001), never in public/
    k = sys.argv[3]
    p = os.path.join(ROOT, 'src/core/character-costume.js')
    s = open(p, encoding='utf-8').read()
    v = hashlib.sha256(d).hexdigest()[:12]
    s, n = re.subn(rf"(sculptFace\('{who}', '{k}', '[^']*', )\d+, '[0-9a-f]{{12}}'", rf"\g<1>{len(d)}, '{v}'", s)
    assert n == 1
    shutil.copyfile(sys.argv[1], os.path.join(ROOT, f'art/characters/{who}/review/{who}_face_{k}.glb'))
    open(p, 'w', encoding='utf-8').write(s)
    print(v, len(d))
    sys.exit()
face = [m for m in json.loads(d[20:20 + int.from_bytes(d[12:16], 'little')])['meshes'] if m['name'].endswith('_face')][0]
src = open(os.path.join(ROOT, 'src/core/character-costume.js'), encoding='utf-8').read()
for k in ('new', 'hair'):                      # adopting = take its line out of REVIEW_SCULPTS first
    if face['primitives'][0].get('targets') and f"sculptFace('{who}', '{k}'" in src:
        sys.exit(f'{who}: this look is not adopted yet. To compare it: install_review.py GLB {who} {k}')
JOB = {}.get(who)         # {name: 'review'}: a character that is not adopted yet, kept out of public/ and served to previews only
out = os.path.join(ROOT, 'art/characters', who, 'review') if JOB else os.path.join(ROOT, 'public/models/characters', who)
os.makedirs(out, exist_ok=True)
shutil.copyfile(sys.argv[1], os.path.join(out, who + '_next.glb'))
p = os.path.join(ROOT, 'src/core/character-costume.js')
s = open(p, encoding='utf-8').read()
i = s.index(f"id: '{who}_next'", s.index('export const REVIEW_NEXT'))
v = hashlib.sha256(d).hexdigest()[:12]
t = re.sub(r"bytes: \d+", f'bytes: {len(d)}', s[i:], count=1)
t = re.sub(r"version: '[0-9a-f]{12}'", f"version: '{v}'", t, count=1)
open(p, 'w', encoding='utf-8').write(s[:i] + t)
print(v, len(d))
