"""Put a packed foe GLB where core/foe-figures.js expects it and write its size and version there.
python install_foes.py manor packed.glb"""
import hashlib, os, re, shutil, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
p = os.path.join(ROOT, 'src/core/foe-figures.js')
s = open(p, encoding='utf-8').read()
k, f = sys.argv[1:3]
d = open(f, 'rb').read()
i = s.index(f'  {k}: Object.freeze({{')
out = os.path.join(ROOT, re.search(r"source: '([^']+)'", s[i:]).group(1))
os.makedirs(os.path.dirname(out), exist_ok=True)
shutil.copyfile(f, out)
v = hashlib.sha256(d).hexdigest()[:12]
s = s[:i] + re.sub(r"version: '[0-9a-f]*'", f"version: '{v}'", re.sub(r'bytes: \d+', f'bytes: {len(d)}', s[i:], count=1), count=1)
open(p, 'w', encoding='utf-8').write(s)
print(k, v, len(d))
