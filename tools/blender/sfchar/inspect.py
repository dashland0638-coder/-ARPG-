"""Pure-python GLB inspector / validator (no bpy). Used by build_character.py and validate_glb.py.

Reports: file size, meshes / primitives / triangles (per mesh), materials, textures
(format + pixel size + bytes), skins (joint names), node names, bounds of POSITION.
validate() checks a report against a budget and the SF-Humanoid-L1 joint list.
"""
import json
import struct

COMPONENT_SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}


def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, version, length = struct.unpack_from('<4sII', data, 0)
    if magic != b'glTF' or version != 2:
        raise ValueError('not a glTF 2.0 binary')
    off = 12
    js, binc = None, b''
    while off < length:
        clen, ctype = struct.unpack_from('<II', data, off)
        chunk = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode('utf-8'))
        elif ctype == 0x004E4942:
            binc = chunk
        off += 8 + clen
    return js, binc, len(data)


def _image_size(buf):
    if buf[:8] == b'\x89PNG\r\n\x1a\n':
        w, h = struct.unpack('>II', buf[16:24])
        return 'png', w, h
    if buf[:2] == b'\xff\xd8':
        i = 2
        while i < len(buf):
            if buf[i] != 0xFF:
                i += 1
                continue
            marker = buf[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack('>HH', buf[i + 5:i + 9])
                return 'jpeg', w, h
            seg = struct.unpack('>H', buf[i + 2:i + 4])[0]
            i += 2 + seg
        return 'jpeg', 0, 0
    if buf[:4] == b'RIFF' and buf[8:12] == b'WEBP':
        return 'webp', 0, 0
    return 'unknown', 0, 0


def inspect(path):
    js, binc, size = read_glb(path)
    acc = js.get('accessors', [])
    bvs = js.get('bufferViews', [])
    rep = {'file': path, 'bytes': size, 'meshes': [], 'materials': [m.get('name') for m in js.get('materials', [])],
           'textures': [], 'skins': [], 'nodes': [n.get('name') for n in js.get('nodes', [])], 'tris': 0}
    for m in js.get('meshes', []):
        tris = 0
        prims = []
        for p in m['primitives']:
            mode = p.get('mode', 4)
            if 'indices' in p:
                cnt = acc[p['indices']]['count']
            else:
                cnt = acc[p['attributes']['POSITION']]['count']
            t = cnt // 3 if mode == 4 else 0
            tris += t
            pa = acc[p['attributes']['POSITION']]
            prims.append({'material': p.get('material'), 'tris': t, 'verts': pa['count'],
                          'attributes': sorted(p['attributes'].keys()), 'min': pa.get('min'), 'max': pa.get('max'),
                          'targets': len(p.get('targets', []))})
        rep['meshes'].append({'name': m.get('name'), 'tris': tris, 'primitives': prims,
                              'targetNames': (m.get('extras') or {}).get('targetNames', [])})
        rep['tris'] += tris
    for im in js.get('images', []):
        if 'bufferView' in im:
            bv = bvs[im['bufferView']]
            buf = binc[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
            fmt, w, h = _image_size(buf)
            rep['textures'].append({'name': im.get('name'), 'mime': im.get('mimeType'), 'format': fmt, 'w': w, 'h': h, 'bytes': bv['byteLength']})
    nodes = js.get('nodes', [])
    for s in js.get('skins', []):
        rep['skins'].append({'name': s.get('name'), 'joints': [nodes[j].get('name') for j in s['joints']]})
    # which mesh nodes are skinned
    rep['meshNodes'] = [{'name': n.get('name'), 'mesh': js['meshes'][n['mesh']].get('name'), 'skinned': 'skin' in n}
                        for n in nodes if 'mesh' in n]
    return rep


def validate(rep, budget, joint_names, required_nodes=()):
    """Return a list of problems (empty = valid)."""
    bad = []
    if rep['bytes'] > budget['bytes']:
        bad.append(f"file {rep['bytes']} B > budget {budget['bytes']} B")
    if len(rep['materials']) > budget['materials']:
        bad.append(f"materials {len(rep['materials'])} > {budget['materials']}")
    if len(rep['meshes']) > budget['meshes']:
        bad.append(f"meshes {len(rep['meshes'])} > {budget['meshes']}")
    lod0 = [m for m in rep['meshes'] if '_LOD' not in (m['name'] or '')]
    lod1 = [m for m in rep['meshes'] if '_LOD1' in (m['name'] or '')]
    lod2 = [m for m in rep['meshes'] if '_LOD2' in (m['name'] or '')]
    t0 = sum(m['tris'] for m in lod0)
    t1 = sum(m['tris'] for m in lod1)
    t2 = sum(m['tris'] for m in lod2)
    if lod2 and t2 > budget.get('lod2Tris', 1e9):
        bad.append(f'LOD2 triangles {t2} > {budget["lod2Tris"]}')
    if t0 > budget['tris']:
        bad.append(f'LOD0 triangles {t0} > {budget["tris"]}')
    if lod1 and t1 > budget['lod1Tris']:
        bad.append(f'LOD1 triangles {t1} > {budget["lod1Tris"]}')
    for t in rep['textures']:
        if max(t['w'], t['h']) > budget['textureMax']:
            bad.append(f"texture {t['name']} {t['w']}x{t['h']} > {budget['textureMax']}")
    if not rep['skins']:
        bad.append('no skin')
    for s in rep['skins']:
        missing = [j for j in joint_names if j not in s['joints']]
        extra = [j for j in s['joints'] if j not in joint_names]
        if missing:
            bad.append(f"skin {s['name']} missing joints {missing}")
        if extra:
            bad.append(f"skin {s['name']} unknown joints {extra}")
    for n in required_nodes:
        if n not in rep['nodes']:
            bad.append(f'missing node {n}')
    for m in rep['meshes']:
        for p in m['primitives']:
            if 'TEXCOORD_0' not in p['attributes']:
                bad.append(f"{m['name']}: no TEXCOORD_0")
            if 'NORMAL' not in p['attributes']:
                bad.append(f"{m['name']}: no NORMAL")
    return bad
