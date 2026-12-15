"""CHARACTER-REBUILD-004-A: the design sheet, the external GLB (white_mesh_4) and the shipping game model in one
coordinate system, in numbers.

Two normalisations, both with the sole at 0:
  - head units: every height and width divided by the subject's own head (hair top - chin). Independent of scale.
  - B (total height): every subject scaled so hair top = 2.64 m (the game height). Same as the overlay images.
Sources (all measured, none guessed):
  - sheet: art/characters/_concept/swordsman-sheet-3.png, landmark rows from tools/blender/rebuild/data/
    sheet3_landmarks.json (read by eye, +-3 px), widths from the figure mask (reference_scene.sheet_masks) at those rows
  - white_mesh_4: the slice analysis of tools/blender/external/glb_parts.py (<img>/white_mesh_4-parts.json), widths
    from the outer silhouette of the fitted mesh (vertices in a 2 cm band)
  - game: public/models/characters/warrior/warrior_main.glb (body LOD0, weapon excluded), landmark heights from
    tools/blender/rebuild/landmarks.py MODEL (the build's own part heights)
A landmark the geometry does not show is None with the reason, never filled in.
Outer widths include the hands, sleeves, pouches and the sword where they stick out (the sheet's mask does too).

  PY tools/blender/rebuild/compare_proportions.py [--out DIR] </dev/null
Writes <out>/proportions-compare.json and .md."""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'external'))
import reference_scene as RS          # noqa: E402
import glb_import_test as G           # noqa: E402
from landmarks import MODEL           # noqa: E402

ROOT = G.ROOT
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004')
TOTAL = G.GAME_HEIGHT


def verts_world(meshes):
    out = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        mw = o.matrix_world
        out += [mw @ v.co for v in me.vertices]
        e.to_mesh_clear()
    return out


def band_width(vs, z, axis, half=0.01):
    xs = [getattr(v, axis) for v in vs if z - half <= v.z <= z + half]
    return (max(xs) - min(xs)) if xs else None


def max_width(vs, z_lo, z_hi, axis, step=0.02):
    best = None
    z = z_lo
    while z <= z_hi:
        w = band_width(vs, z, axis)
        if w is not None and (best is None or w > best[0]):
            best = (w, z)
        z += step
    return best


def figure_only(rows, seed_row):
    """the mask pixels 4-connected (row to row through overlapping runs) to the run at the seed row's middle: drops
    the sheet's text labels and other drawings beside the figure"""
    def runs(xs):
        out, cur = [], []
        for x in sorted(xs):
            if cur and x > cur[-1] + 2:
                out.append((cur[0], cur[-1]))
                cur = []
            cur.append(x)
        if cur:
            out.append((cur[0], cur[-1]))
        return out
    R = {y: runs(xs) for y, xs in rows.items()}
    seed = max(R[seed_row], key=lambda r: r[1] - r[0])
    keep = {seed_row: [seed]}
    for step in (-1, 1):
        y, prev = seed_row, [seed]
        while (y + step) in R and prev:
            y += step
            cur = [r for r in R[y] if any(r[0] <= p[1] + 1 and r[1] >= p[0] - 1 for p in prev)]
            keep[y] = cur
            prev = cur
    return {y: [x for r in rs for x in range(r[0], r[1] + 1)] for y, rs in keep.items() if rs}


def head_rows_width(v, head):
    lo, hi = v['rows']['hair_top'] + 0.25 * head * v['ppm'], v['rows']['chin'] - 0.1 * head * v['ppm']
    ws = [max(v['mask'][y]) - min(v['mask'][y]) for y in range(int(lo), int(hi) + 1) if y in v['mask']]
    med = sorted(ws)[len(ws) // 2]
    return max(w for w in ws if w <= 1.5 * med) / v['ppm']


def sheet_subject():
    lm = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))
    ms, _ = RS.sheet_masks(RS.SHEETS['sheet3'])
    out = {}
    for view, axis in (('front', 'width'), ('side', 'depth')):
        rows = lm['views'][view]
        sole, top = rows['sole'], rows['hair_top']
        ppm = (sole - top) / TOTAL                       # B: hair top -> 2.64
        mask = figure_only(ms[view]['rows'], rows['belt_upper'])

        def w_at(y, mask=mask, ppm=ppm):   # bind this view's mask (not the loop's last)
            # the median over 9 rows: thin guide lines that touch the figure do not count as width
            ws = sorted((max(mask[r]) - min(mask[r])) for r in range(int(y) - 4, int(y) + 5) if r in mask)
            return ws[len(ws) // 2] / ppm if ws else None

        def wmax(y0, y1, w_at=w_at):
            ws = [(w_at(y), y) for y in range(int(y0), int(y1) + 1)]
            ws = [t for t in ws if t[0] is not None]
            return max(ws) if ws else None
        def legs_w(y, mask=mask, ppm=ppm, rows=rows):
            """width of the mask runs at row y that overlap the boots' columns (mid-boot row): the legs only, not
            the mantle tails or hands beside them"""
            yb = int((rows['boot_top'] + rows['sole']) / 2)
            b0, b1 = min(mask[yb]), max(mask[yb])
            xs = sorted(mask.get(int(y), []))
            runs, cur = [], []
            for x in xs:
                if cur and x > cur[-1] + 2:
                    runs.append(cur)
                    cur = []
                cur.append(x)
            if cur:
                runs.append(cur)
            keep = [r for r in runs if r[-1] >= b0 and r[0] <= b1]
            return (max(r[-1] for r in keep) - min(r[0] for r in keep)) / ppm if keep else None
        h = {k: (sole - y) / ppm for k, y in rows.items()}
        out[view] = {'h': h, 'w_at': w_at, 'wmax': wmax, 'legs_w': legs_w, 'ppm': ppm, 'rows': rows, 'mask': mask}
    f, s = out['front'], out['side']
    chin = f['h']['chin']
    head = TOTAL - chin
    coat = f['wmax'](f['rows']['chin'] + 0.6 * head * f['ppm'], f['rows']['legs_seen_apart'])
    pants_w = f['legs_w'](f['rows']['pants_widest'])
    boot_mid = (f['rows']['boot_top'] + f['rows']['sole']) / 2
    return {
        'head_m': head, 'chin': chin,
        # the hair mass between a quarter head below the hair top and 0.1 head above the chin. The sheet's label
        # ("頭身 5.0") and guide lines join the hair in the mask on some rows: rows wider than 1.5 x the median of the
        # range are dropped
        'head_width': head_rows_width(out['front'], head),
        'head_depth': head_rows_width(out['side'], head),
        'shoulder_width': f['wmax'](f['rows']['sole'] - SH_BAND[1] * f['ppm'], f['rows']['sole'] - SH_BAND[0] * f['ppm'])[0],
        'coat_width': coat[0], 'coat_depth': s['wmax'](s['rows']['chin'] + 0.6 * head * s['ppm'],
                                                       s['rows']['midcoat_back_hem'])[0],
        'belt_upper': f['h']['belt_upper'],
        'legs_seen_apart': f['h']['legs_seen_apart'],
        'coat_front_hem': f['h']['midcoat_front_hem'],
        'coat_lowest_hem': min(f['h']['mantle_front_tip'], s['h']['mantle_back_hem']),
        'pants_widest_z': f['h']['pants_widest'], 'pants_width_both_legs': pants_w,
        'pant_cuff_bottom': f['h']['pant_cuff_bottom'],
        'boot_top': f['h']['boot_top'], 'boot_width_both': f['w_at'](boot_mid),
        'fingertip': f['h']['fingertip'],
    }


def wm4_subject():
    parts = json.load(open(os.path.join(IMG, 'white_mesh_4-parts.json')))
    lm, ext = parts['landmarks_m'], parts['part_extents_m']
    G.reset()
    root, meshes = G.import_glb(os.path.join(ROOT, parts['glb']), 'wm4')
    G.fit(root, meshes)
    vs = verts_world(meshes)
    # Blender: z up, -y front. Fitted: sole 0, top 2.64 (= B)
    chin = lm['chin_estimate']
    head = TOTAL - chin
    legw = parts['leg_widths']
    pw = max(legw, key=lambda r: r['w'])
    # boot top: not a geometric boundary. Estimate shown separately: the narrowest leg row in 30-50 % of the visible
    # leg (the boot's ankle straps) below where the leg widens into the pants
    # boot top estimate: from the pants' widest row walk down while the leg keeps narrowing (5 mm noise); the first
    # row where it widens again is the top of the boot's strapped shaft
    k = legw.index(pw)
    while k > 0 and legw[k - 1]['w'] <= legw[k]['w'] + 0.005:
        k -= 1
    boot_est = legw[k]['z']
    return {
        'head_m': head, 'chin': chin,
        'head_width': max_width(vs, chin + 0.1 * head, TOTAL - 0.25 * head, 'x')[0],
        'head_depth': max_width(vs, chin + 0.1 * head, TOTAL - 0.25 * head, 'y')[0],
        'shoulder_width': max_width(vs, SH_BAND[0], SH_BAND[1], 'x')[0],
        'coat_width': max_width(vs, lm['legs_separate_up_to'], chin - 0.6 * head, 'x')[0],
        'coat_depth': max_width(vs, lm['legs_separate_up_to'], chin - 0.6 * head, 'y')[0],
        'belt_upper': None,
        'legs_seen_apart': lm['legs_separate_up_to'],
        'coat_front_hem': lm['legs_separate_up_to'],
        # the lowest hem: the mantle's tail hanging at the back (hanging_back), not the sword tip in front
        'coat_lowest_hem': min(ext['hanging_back']['z'][0], ext['outer_wear']['z'][0]),
        'hanging_extents': {k: ext[k] for k in ('hanging_front', 'hanging_back') if k in ext},
        'pants_widest_z': pw['z'], 'pants_width_both_legs': 2 * pw['w'] + pw['gap'],
        'pant_cuff_bottom': None,
        'boot_top': None, 'boot_top_estimate': boot_est,
        'boot_width_both': band_width(vs, (boot_est or 0.3) / 2, 'x'),
        'fingertip': lm['hand_low'],
    }


def game_subject():
    G.reset()
    root, meshes = G.import_glb(os.path.join(ROOT, 'public', 'models', 'characters', 'warrior', 'warrior_main.glb'),
                                'game')
    body = [o for o in meshes if not o.name.endswith(('_LOD1', '_LOD2')) and not o.name.startswith('weapon')]
    vs = verts_world(body)
    chin = MODEL['chin']
    head = MODEL['hair_top'] - chin
    sole_z = min(v.z for v in vs)
    return {
        'head_m': head, 'chin': chin,
        'head_width': max_width(vs, chin + 0.1 * head, MODEL['hair_top'] - 0.25 * head, 'x')[0],
        'head_depth': max_width(vs, chin + 0.1 * head, MODEL['hair_top'] - 0.25 * head, 'y')[0],
        'shoulder_width': max_width(vs, SH_BAND[0], SH_BAND[1], 'x')[0],
        'coat_width': max_width(vs, MODEL['legs_seen_apart'], chin - 0.6 * head, 'x')[0],
        'coat_depth': max_width(vs, MODEL['legs_seen_apart'], chin - 0.6 * head, 'y')[0],
        'belt_upper': MODEL['belt_upper'],
        'legs_seen_apart': MODEL['legs_seen_apart'],
        'coat_front_hem': MODEL['midcoat_front_hem'],
        'coat_lowest_hem': min(MODEL['mantle_front_tip'], MODEL['mantle_back_hem']),
        'pants_widest_z': MODEL['pants_widest'], 'pants_width_both_legs': band_width(vs, MODEL['pants_widest'], 'x'),
        'pant_cuff_bottom': MODEL['pant_cuff_bottom'],
        'boot_top': MODEL['boot_top'], 'boot_width_both': band_width(vs, MODEL['boot_top'] / 2, 'x'),
        'fingertip': None, '_sole': sole_z,
    }


SH_BAND = (1.80, 2.00)   # the shoulder band, the same B metres for all three (finding: like-for-like)


ROWS = [  # (key, label, kind): kind 'h' = height above the sole, 'w' = width / depth, 'len' = derived length
    ('heads', '頭身(全高 / 頭)', 'ratio'),
    ('head_m', '頭の高さ(髪の頂 → 顎)', 'w'),
    ('head_width', '頭の幅(髪込み、頂から 0.25 頭下 〜 顎から 0.1 頭上)', 'w'),
    ('head_depth', '頭の奥行き(髪込み、同じ範囲)', 'w'),
    ('shoulder_width', '肩幅(B の同じ高さ帯 1.80–2.00 m の外形の最大幅)', 'w'),
    ('torso_length', '胴の長さ(顎 → 脚が分かれて見える所)', 'len'),
    ('belt_upper', '腰の位置(上のベルト)', 'h'),
    ('legs_seen_apart', '脚の長さ(脚が分かれて見える所 → 足の裏)', 'h'),
    ('coat_width', '外套の幅(肩より下〜裾、手・袖込み)', 'w'),
    ('coat_depth', '外套の奥行き(同じ範囲、側面)', 'w'),
    ('coat_length_front', '外套の丈(顎 → 前の裾)', 'len'),
    ('coat_length_lowest', '外套の丈(顎 → いちばん下の裾・垂れ)', 'len'),
    ('pants_width_both_legs', 'パンツの幅(いちばん広い所、両脚の外形。外套の垂れ・手は除く)', 'w'),
    ('pants_length', 'パンツの丈(脚が分かれる所 → 裾の下端)', 'len'),
    ('boot_top', 'ブーツの高さ(上端)', 'h'),
    ('boot_width_both', 'ブーツの幅(ブーツの中ほど、両足の外形)', 'w'),
    ('fingertip', '指先の高さ', 'h'),
]


def derive(s):
    d = dict(s)
    d['heads'] = TOTAL / s['head_m'] if s['chin'] != TOTAL else None
    d['torso_length'] = s['chin'] - s['legs_seen_apart']
    d['coat_length_front'] = s['chin'] - s['coat_front_hem']
    d['coat_length_lowest'] = s['chin'] - s['coat_lowest_hem']
    d['pants_length'] = (s['legs_seen_apart'] - s['pant_cuff_bottom']) if s.get('pant_cuff_bottom') else None
    return d


def main(argv):
    out = argv[argv.index('--out') + 1] if '--out' in argv else IMG
    os.makedirs(G.guard(out), exist_ok=True)
    subj = {'sheet': derive(sheet_subject()), 'wm4': derive(wm4_subject()), 'game': derive(game_subject())}
    # the game model's hair top is 2.6396 = TOTAL already (B); white_mesh_4 is fitted to it; the sheet is scaled to it
    res = {'normalisation': 'B: sole 0, hair top 2.64 m; head units: / own head height (hair top - chin)',
           'not_determinable_wm4': {
               'belt_upper': 'one outer surface: the belt has no geometric boundary',
               'pant_cuff_bottom / boot_top': 'one surface per leg (see boot_top_estimate: narrowest leg row)',
               'crotch': 'hidden under the coat in all three; legs_seen_apart is used instead'},
           'rows': []}
    for key, label, kind in ROWS:
        row = {'key': key, 'label': label, 'kind': kind}
        for name, d in subj.items():
            v = d.get(key)
            row[name + '_m'] = round(v, 3) if isinstance(v, (int, float)) and kind != 'ratio' else None
            row[name + '_head'] = round(v / d['head_m'], 2) if isinstance(v, (int, float)) and kind != 'ratio' else (
                round(v, 2) if isinstance(v, (int, float)) else None)
        for name in ('wm4', 'game'):
            a, b = row['sheet_head'], row[name + '_head']
            row[name + '_vs_sheet_head'] = round(b - a, 2) if a is not None and b is not None else None
        res['rows'].append(row)
    res['wm4_boot_top_estimate_m'] = subj['wm4'].get('boot_top_estimate')
    with open(os.path.join(out, 'proportions-compare.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    md = ['# 設定画 3 / white_mesh_4 / 現行ゲームモデルの比率比較', '',
          res['normalisation'] + '。差は「頭単位」で、モデル − 設定画。None は形状から決められない項目(理由は json)。', '',
          '| 項目 | 設定画 m | 設定画 頭 | wm4 m | wm4 頭 | wm4−設定画 | ゲーム m | ゲーム 頭 | ゲーム−設定画 |',
          '|---|---|---|---|---|---|---|---|---|']
    for r in res['rows']:
        md.append('| {} | {} | {} | {} | {} | {} | {} | {} | {} |'.format(
            r['label'], r['sheet_m'], r['sheet_head'], r['wm4_m'], r['wm4_head'], r['wm4_vs_sheet_head'],
            r['game_m'], r['game_head'], r['game_vs_sheet_head']))
    md += ['', f"wm4 のブーツ上端の推定(パンツの最大幅から下へ細くなり続ける所の下端): {res['wm4_boot_top_estimate_m']} m"]
    with open(os.path.join(out, 'proportions-compare.md'), 'w') as f:
        f.write('\n'.join(md) + '\n')
    print('\n'.join(md), flush=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
