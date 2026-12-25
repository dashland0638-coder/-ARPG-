"""Put the packed tavern GLBs where core/tavern-folk.js expects them and write their size and version there.
python install_tavern.py folk.glb cast.glb   (review: art/characters/tavern/review, served to previews only)"""
import hashlib, os, re, shutil, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
p = os.path.join(ROOT, 'src/core/tavern-folk.js')
s = open(p, encoding='utf-8').read()
for f, k in zip(sys.argv[1:3], ('folk', 'cast')):
    d = open(f, 'rb').read()
    i = s.index(f'  {k}: S({{')
    out = os.path.join(ROOT, re.search(r"source: '([^']+)'", s[i:]).group(1))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    shutil.copyfile(f, out)
    v = hashlib.sha256(d).hexdigest()[:12]
    s = s[:i] + re.sub(r"version: '[0-9a-f]*'", f"version: '{v}'", re.sub(r'bytes: \d+', f'bytes: {len(d)}', s[i:], count=1), count=1)
    print(k, v, len(d))
open(p, 'w', encoding='utf-8').write(s)
