"""Put a built GLB into the dev-only review slot (E) and write its size and version into REVIEW_NEXT.
python install_review.py path/to/packed.glb (from pack.py)   (never touches public/)"""
import hashlib, os, re, shutil, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
d = open(sys.argv[1], 'rb').read()
shutil.copyfile(sys.argv[1], os.path.join(ROOT, 'art/characters/warrior/review/warrior_next.glb'))
p = os.path.join(ROOT, 'src/core/character-costume.js')
s = open(p, encoding='utf-8').read()
i = s.index('export const REVIEW_NEXT')
v = hashlib.sha256(d).hexdigest()[:12]
t = re.sub(r"bytes: \d+", f'bytes: {len(d)}', s[i:], count=1)
t = re.sub(r"version: '[0-9a-f]{12}'", f"version: '{v}'", t, count=1)
open(p, 'w', encoding='utf-8').write(s[:i] + t)
print(v, len(d))
