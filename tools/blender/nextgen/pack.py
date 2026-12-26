"""Shrink a built GLB for delivery without a visible change (python pack.py IN.glb OUT.glb [quality of the colour picture]).

colour and face pictures: WebP (EXT_texture_webp). normal / occlusion-roughness-metal: JPEG kept, because WebP halves the
chroma and these maps carry data there (measured: 30 dB, against 39-43 dB). Then pack_mesh.mjs packs the vertices (meshopt)."""
import io, json, os, struct, subprocess, sys
from PIL import Image

WEBP = {'base': 92, 'face': 92}
HERE = os.path.dirname(os.path.abspath(__file__))


def main(src, dst):
    d = open(src, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    js, b0 = json.loads(d[20:20 + n]), 20 + n + 8
    views, out = js['bufferViews'], bytearray()
    new = {}
    for i, im in enumerate(js['images']):
        if im.get('name') in WEBP:
            v = views[im['bufferView']]
            f = io.BytesIO()
            Image.open(io.BytesIO(d[b0 + v.get('byteOffset', 0):][:v['byteLength']])).convert('RGB').save(f, 'WEBP', quality=WEBP[im['name']], method=6)
            new[im['bufferView']], im['mimeType'] = f.getvalue(), 'image/webp'
            for t in js['textures']:
                if t.get('source') == i:
                    t.pop('source')
                    t['extensions'] = {'EXT_texture_webp': {'source': i}}
    assert new and len(new) == sum(im.get('name') in WEBP for im in js['images']), [im.get('name') for im in js['images']]
    for i, v in enumerate(views):
        raw = new.get(i, d[b0 + v.get('byteOffset', 0):][:v['byteLength']])
        v.update(byteOffset=len(out), byteLength=len(raw))
        out += raw + b'\0' * (-len(raw) % 4)
    js['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'):
        js[k] = sorted(set(js.get(k, [])) | {'EXT_texture_webp'})
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    tmp = dst + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(out), len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)
    try:
        subprocess.run(['node', os.path.join(HERE, 'pack_mesh.mjs'), tmp, dst], check=True)
    finally:
        os.remove(tmp)
    print(os.path.getsize(src), '->', os.path.getsize(dst))


if len(sys.argv) > 3:
    WEBP['base'] = int(sys.argv[3])          # the shadow wanderer: 90, to stay under 2.80 MB
main(*sys.argv[1:3])
