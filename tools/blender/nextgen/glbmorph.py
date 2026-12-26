"""Morph targets for a mesh of an exported GLB. Blender drops shape keys when it applies modifiers, and its exporter reorders and
splits the vertices, so the targets are written into the finished file: every exported vertex finds its source vertex by
position, UV and normal."""
import json
import struct

import numpy as np


def add(path, mesh, pos, nor, uv, shapes):
    """shapes: {name: (positions, normals)} for the same vertices as pos / nor / uv (v up). -> the largest matching error"""
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    js, out = json.loads(d[20:20 + n]), bytearray(d[20 + n + 8:])
    m = next(q for q in js['meshes'] if q['name'] == mesh)
    p, = m['primitives']

    def read(k, w):
        a = js['accessors'][p['attributes'][k]]
        v = js['bufferViews'][a['bufferView']]
        assert a['componentType'] == 5126 and not v.get('byteStride')
        return np.frombuffer(bytes(out), '<f4', a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w).astype(float)
    norm = lambda q: q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
    P, N, U = read('POSITION', 3), read('NORMAL', 3), read('TEXCOORD_0', 2)
    nor = norm(np.asarray(nor, float))
    src = np.c_[np.asarray(pos) * 1000, np.stack([uv[:, 0], 1 - uv[:, 1]], 1) * 300, nor * .05]
    dst = np.c_[P * 1000, U * 300, N * .05]
    at, worst = np.zeros(len(P), int), 0.0
    for i, q in enumerate(dst):
        e = ((src - q) ** 2).sum(1)
        at[i] = e.argmin()
        worst = max(worst, float(np.sqrt(e[at[i]])))
    assert worst < .15, worst

    def put(x, t, comp, **k):
        while len(out) % 4:
            out.append(0)
        raw = x.astype(t).tobytes()
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(out), byteLength=len(raw)))
        out.extend(raw)
        js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=comp, count=len(x), type='VEC3', **k))
        return len(js['accessors']) - 1
    p['targets'] = []
    for q, nq in shapes.values():
        dp = (np.asarray(q) - pos)[at]
        dp[np.abs(dp) < 1e-6] = 0
        dn = (norm(np.asarray(nq, float)) - nor)[at]
        p['targets'].append(dict(POSITION=put(dp, '<f4', 5126, min=dp.astype('<f4').min(0).tolist(), max=dp.astype('<f4').max(0).tolist()),
                                 NORMAL=put(dn, '<f4', 5126)))
    m['weights'] = [0.0] * len(shapes)
    m.setdefault('extras', {})['targetNames'] = list(shapes)
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out)
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(j) + len(out), len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)
    return round(worst, 4)
