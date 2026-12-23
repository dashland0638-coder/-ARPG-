"""Silhouette / landmark error of the open scene's Head against the sheet-3 targets (common.ref_to_blender).
Numbers support the images; they do not decide face quality."""
import math

import common as C

fw = C.fw


def _sil(objs, yaw, zs):
    bvh = fw._bvh([objs['Head']])
    return fw.silhouette(bvh, yaw, zs, half=0.36, step=0.001)


def silhouette_error(objs, R):
    cy = fw.FRAME_CENTRE[1]
    mm = lambda v: round(v * 1000.0, 1)
    rows = {'width': [], 'front': [], 'back': []}
    zs = [z for z, _ in R['width']]
    for (z, tgt), (lo, hi) in zip(R['width'], _sil(objs, 0, zs)):
        if lo is not None:
            rows['width'].append((z, tgt, (hi - lo) / 2))
    zs = [z for z, _ in R['front']] + [z for z, _ in R['back']]
    side = _sil(objs, 90, zs)
    nf = len(R['front'])
    for (z, tgt), (lo, hi) in zip(R['front'], side[:nf]):
        if lo is not None:
            rows['front'].append((z, tgt, cy + lo))
    for (z, tgt), (lo, hi) in zip(R['back'], side[nf:]):
        if lo is not None:
            rows['back'].append((z, tgt, cy + hi))
    out = {}
    for k, r in rows.items():
        e = [abs(a - b) for _z, a, b in r]
        out[k] = {'n': len(r), 'mean_mm': mm(sum(e) / len(e)) if e else None, 'max_mm': mm(max(e)) if e else None,
                  'rows_mm': [[mm(z), mm(t), mm(a)] for z, t, a in r]}
    m = fw.measure(objs)
    P = m['_profile']['marks']
    L = fw.landmarks(objs)
    eye = fw._bbox(objs['EyeR'])
    ex = (eye[0].x + eye[1].x) / 2
    lm = {
        'eye_z': (L['eye_z'], R['eye'][1]), 'eye_x': (ex, R['eye'][0]),
        'mouth_z': (L['mouth_z'], R['mouth_z']),
        'nose_tip_y': (P['nose tip'][0], R['nose_tip'][0]), 'nose_tip_z': (P['nose tip'][1], R['nose_tip'][1]),
        'subnasale_z': (P['subnasale'][1], R['subnasale'][1]),
        'chin_point_y': (P['chin point'][0], R['chin_point'][0]),
    }
    out['landmarks_mm'] = {k: {'model': mm(a), 'target': mm(b), 'error': mm(a - b)} for k, (a, b) in lm.items()
                           if a is not None}
    le = [abs(v['error']) for v in out['landmarks_mm'].values()]
    allsil = [abs(a - b) for r in rows.values() for _z, a, b in r]
    out['summary'] = {
        'silhouette_mean_mm': mm(sum(allsil) / len(allsil)), 'silhouette_max_mm': mm(max(allsil)),
        'landmark_mean_mm': round(sum(le) / len(le), 1), 'landmark_max_mm': round(max(le), 1),
        'head_height_mm': mm(L['top_z'] - L['bottom_z']),
    }
    out['issues'] = m['issues']
    out['hair'] = m['hair']
    out['face_tris'] = m['face_tris']
    return out
