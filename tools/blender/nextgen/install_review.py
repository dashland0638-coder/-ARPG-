"""Put a built GLB into public/ (the look of normal play) and write its size and version into REVIEW_NEXT.
python install_review.py path/to/packed.glb [warrior|rogue|archer|mage|warknight|hawkeye] (from pack.py)   Show the user before pushing: this replaces the shipped model."""
import hashlib, os, re, shutil, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
d = open(sys.argv[1], 'rb').read()
who = sys.argv[2] if len(sys.argv) > 2 else 'warrior'
JOB = {'wanderer': 'review'}.get(who)         # an upper job that is not adopted yet: kept out of public/, served to previews only (REVIEW_CHARS)
out = os.path.join(ROOT, 'art/characters', who, 'review') if JOB else os.path.join(ROOT, 'public/models/characters', who)
os.makedirs(out, exist_ok=True)
shutil.copyfile(sys.argv[1], os.path.join(out, who + '_next.glb'))
p = os.path.join(ROOT, 'src/core/character-costume.js')
s = open(p, encoding='utf-8').read()
i = s.index(f"id: '{who}_next'", s.index('export const REVIEW_CHARS' if JOB else 'export const REVIEW_NEXT'))
v = hashlib.sha256(d).hexdigest()[:12]
t = re.sub(r"bytes: \d+", f'bytes: {len(d)}', s[i:], count=1)
t = re.sub(r"version: '[0-9a-f]{12}'", f"version: '{v}'", t, count=1)
open(p, 'w', encoding='utf-8').write(s[:i] + t)
print(v, len(d))
