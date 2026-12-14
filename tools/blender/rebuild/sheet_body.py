"""CHARACTER-REBUILD-004-C: the swordsman's body from sheet 3 (DEC-058: the sheet is the only design source), in the
game's frame, and its difference from the current skeleton (SF_Humanoid_L1, rig_warrior.json).

Inputs (both read by eye off sheet 3, rows in full-resolution sheet pixels, y down):
  - views.front: the dressed full-body figure (hair mass top, chin, sole ... see sheet3_landmarks.json)
  - mannequin_v2: the grey body-type figures (front / side / back). Their joints are visible, and the side figure's
    ruler carries the sheet's own tick marks (shoulder, crotch, knee, ankle; the same ticks run across the back
    figure, so those rows are not independent readings). +-1 px = +-0.9 % of the height.
The two figures do not share a head size (the mannequin is bald), so the mannequin gives only the body below the
chin, as fractions of its chin -> sole span; those fractions are laid onto the dressed figure's chin -> sole span.
The mapping itself has an error beyond the reading: the one landmark both figures show (the fingertip) misses by
mapping_check_m; joints are given with that band.

Frame (Agent decision, Task file `## Agent Decisions`): sole 0, the dressed figure's hair MASS top = the game's hair top 2.64 (the current
work model's hair top; it has no ahoge). The sheet's thin ahoge loop (hair_top) sits above it. The overall size on
screen, the camera and the level scale stay as they are; everything inside follows the sheet.

The head is as drawn (DEC-059, E-10 = A). Definitions (DEC-059 conditions 4 and 5, Task file Agent Decisions):
  頭頂 (head top)   the hair MASS top. The thin ahoge loop above it is not part of the height (2.64) nor of the head
  頭蓋 (skull top)  under the hair, estimated from the eye line: on the bald reference heads (頭部の造形基準) the eye
                   line sits at eye_frac of the skull height above the chin
  顎 (chin)
  頭身              height (sole -> 頭頂) / head (頭頂 -> 顎) = the sheet ruler's unit. Also given: with the ahoge
                   counted in (ahoge top -> sole / ahoge top -> chin), and the game's DEC-040 count (頭蓋 / 頭蓋 -> 顎)
row_inputs: the values the game's body row (K1, makeSwordsmanSheetRow) is built from, in metres (frame B).

  python3 tools/blender/rebuild/sheet_body.py   -> .ai/reports/img/CHARACTER-REBUILD-004/sheet-body.{json,md}, -front.jpg"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004')
TOTAL = 2.64                      # the work model's hair top (frame B)
# The current game body, copied from makeBodyStandardRow('warrior') + bodyMetrics (src/core/body-proportion.js) and
# rigRestPositions (src/core/character-rig.js) = tools/blender/specs/rig_warrior.json. Not checked by a test: re-copy
# if BUILD.warrior changes. hair_top is the work-model GLB's hair top (the BUILD row's own hair sphere top is 2.5595).
# Widths: hip = the pelvis mesh, 2 hipR x 1.10 (PELVIS_SECTION_RATIOS.hip.widthMul); the game has no waist width
# to compare like for like (chest is the chest). (leg_centres_*: the distance between the legs' centres = 2 stanceW in the rest pose); shoulder_outer = 2 (chest + shoulderOut + upper); thigh / calf = 2 x radius; waist = 2 chest.
GAME = {'hair_top': 2.64, 'stature_skull_top': 2.54, 'headR': 0.254, 'chin': 2.032, 'shoulder_joint': 1.9255,
        'elbow': 1.5078, 'wrist': 1.1222, 'hand_bone': 1.1022, 'hip_joint': 1.1572, 'crotch': 1.0923,
        'knee': 0.5823, 'ankle_pivot': 0.08, 'belt_waist_pivot': 1.3272,
        'w_shoulder_outer': 0.7428, 'w_hip': 0.4576, 'w_thigh_one': 0.2052, 'w_calf_one': 0.159,
        'w_leg_centres_at_crotch': 0.22, 'w_leg_centres_at_ankle': 0.22}   # 2 x stanceW (straight legs)
JOINT_ABOVE_CROTCH = 0.065 * TOTAL / 2.54   # the game's construction (BODY_PROTO_SPECS jointAboveCrotch, per 2.54)


def load():
    d = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))
    return d['views']['front'], d['mannequin_v2']


def mannequin_fracs(m):
    """fractions of the chin -> sole span, measured up from the sole (each landmark: mean of the views that show it)"""
    V = m['views']
    sole = sum(V[v]['sole'] for v in V) / len(V)
    cv = [v for v in V if 'chin' in V[v]]
    chin = sum(V[v]['chin'] for v in cv) / len(cv)
    out = {}
    for k in sorted({k for v in V.values() for k in v} - {'sole'}):
        rows = [V[v][k] for v in V if k in V[v]]
        y = sum(rows) / len(rows)
        out[k] = {'frac_of_chin_span': (sole - y) / (sole - chin), 'views': len(rows),
                  'spread_px': round(max(rows) - min(rows), 2)}
    out['_span_px'] = sole - chin
    heads = [(V[v]['sole'] - V[v]['top']) / (V[v]['chin'] - V[v]['top']) for v in cv]
    out['_heads_bald'] = {v: round(h, 2) for v, h in zip(cv, heads)}
    out['_heads_bald']['mean'] = round(sum(heads) / len(heads), 2)
    return out


def body(front, mf, m, variant):
    ppm = (front['sole'] - front['hair_mass_top']) / TOTAL
    drawn_head = (front['chin'] - front['hair_mass_top']) / ppm
    head = drawn_head if variant == 'drawn' else TOTAL / 5.0
    chin = TOTAL - head
    J = {'hair_mass_top': TOTAL, 'ahoge_top': (front['sole'] - front['hair_top']) / ppm, 'chin': chin}
    for k, v in mf.items():
        if k.startswith('_') or k in ('chin', 'top'):
            continue
        J[k] = v['frac_of_chin_span'] * chin
    J['hip_joint'] = J['crotch'] + JOINT_ABOVE_CROTCH
    # mapping check: the dressed figure's fingertip, in the same frame (the only landmark both figures show)
    drawn_fingertip = (front['sole'] - front['fingertip']) / (front['sole'] - front['chin']) * chin
    check = J['fingertip'] - drawn_fingertip
    read_tol = 1.0 / mf['_span_px'] * chin
    # widths: the mannequin front's widths, with the same m-per-px as its chin -> sole span
    mpp = chin / mf['_span_px']
    W = {k: v['px'] * mpp for k, v in m['front_widths_px']['rows'].items()}
    f = head / (GAME['hair_top'] - GAME['chin'])
    return {'variant': variant, 'head_hair_mass_to_chin': head, 'heads_hair_mass': TOTAL / head,
            # the count with the ahoge counted in the head too (ahoge top -> sole / ahoge top -> chin): drawn 5.60
            'heads_ahoge_incl': J['ahoge_top'] / (J['ahoge_top'] - chin),
            'head_scale_vs_game': f, 'joints': J, 'widths': W,
            'read_tol_m': read_tol, 'mapping_check_m': {'fingertip_mannequin': J['fingertip'],
                                                        'fingertip_dressed': drawn_fingertip, 'diff': check},
            'joint_band_m': max(read_tol, abs(check))}


def head_and_row(front, man, ref, mf, b):
    """skull top (estimate), the head counts, and the body row inputs (drawn variant)"""
    ppm = (front['sole'] - front['hair_mass_top']) / TOTAL

    def z(row):
        return (front['sole'] - row) / ppm
    bf = ref['bald_front']
    eye_frac = (bf['chin'] - bf['eye_line']) / (bf['chin'] - bf['skull_top'])
    skull_row = front['chin'] - (front['chin'] - front['eye_line']) / eye_frac
    J = b['joints']
    skull_raw, chin, top = z(skull_row), J['chin'], TOTAL
    # cross-check on the sheet's own hair panel (the same head with hair, 頭髪の詳細): the bald reference's eye fraction
    # puts that panel's skull ABOVE its hair mass top (negative hair), so the fraction does not transfer as is. The skull
    # is moved down by that overshoot (as a share of the hair-mass head): the thinnest hair both drawings allow.
    hp = ref['hair_panel_front']
    panel_skull = hp['chin'] - (hp['chin'] - hp['eye_line']) / eye_frac
    overshoot = max(0.0, (hp['hair_mass_top'] - panel_skull) / (hp['chin'] - hp['hair_mass_top']))
    skull = skull_raw - overshoot * (top - chin)
    # eye_frac +-0.02, and +-1 px on the eye line and the chin of the dressed figure
    t_frac = 0.02 / eye_frac * (z(front['eye_line']) - chin) / eye_frac
    t_read = (2 ** 0.5) / ppm / eye_frac
    skull_tol = (t_frac ** 2 + t_read ** 2) ** 0.5
    heads = {'by_head_top (定義)': top / (top - chin),
             'ahoge_counted_in': J['ahoge_top'] / (J['ahoge_top'] - chin),
             'game_DEC-040 (skull)': skull / (skull - chin)}
    mpp = chin / mf['_span_px']
    W = {k: v['px'] * mpp for k, v in man['front_widths_px']['rows'].items()}
    V = man['views']['front']
    sole_m = sum(man['views'][v]['sole'] for v in man['views']) / len(man['views'])
    cv = [man['views'][v]['chin'] for v in man['views'] if 'chin' in man['views'][v]]
    chin_m = sum(cv) / len(cv)

    def mz(row):
        return (sole_m - row) / (sole_m - chin_m) * chin
    headR = (skull - chin) / 2
    headY = skull - headR
    rows = {
        'stature_skull_top': skull, 'headR': headR, 'hairR': top - headY, 'headY': headY, 'chin': chin,
        'collar': J['shoulder_tick'],
        # the game's hipY is the belt line (the waist pivot: torso above, pelvis and legs below, 06 buildPlayer):
        # the drawn belt's centre on the dressed figure. The mannequin's narrowest waist is higher (reference only)
        'belt_hipY': z((front['belt_upper'] + front['belt_lower']) / 2), 'waist_narrow': mz(V['waist_narrow']),
        'shoulder_joint': J['shoulder_joint'], 'elbow': J['elbow'], 'wrist': J['wrist'],
        'hip_joint': J['hip_joint'], 'crotch': J['crotch'], 'knee': J['knee'],
        'chest_half': W['chest'] / 2, 'shoulder_joint_x': W['arm_centres_at_shoulder'] / 2,
        'upper_r': W['upper_arm_one'] / 2, 'forearm_r': W['forearm_one'] / 2, 'neck_r': W['neck'] / 2,
        'pelvis_half_visible': max(W['hip'], W['crotch_row_outer']) / 2,
        'thigh_r': W['thigh_one'] / 2, 'calf_r': W['calf_one'] / 2, 'stanceW': W['leg_centres_at_crotch'] / 2,
    }
    return {'definitions': {'頭頂': 'hair mass top (row %.1f) = %.3f m' % (front['hair_mass_top'], top),
                            'アホ毛の頂': 'row %.1f = %.3f m (above the height; not counted)' % (front['hair_top'], J['ahoge_top']),
                            '頭蓋の頂(推定)': '%.3f m (upper bound; +0 / -%.3f): eye line / eye_frac %.3f (bald reference) gives %.3f (row %.1f); '
                                           'on the hair panel the same fraction overshoots its hair top by %.3f of the '
                                           'head, so moved down %.3f m (thinnest hair both drawings allow)' % (
                                skull, skull_tol, eye_frac, skull_raw, skull_row, overshoot, skull_raw - skull),
                            '顎': 'row %.1f = %.3f m' % (front['chin'], chin)},
            'eye_frac': eye_frac, 'skull_top': skull, 'skull_top_uncorrected': skull_raw,
            'hair_panel_overshoot': overshoot, 'skull_tol_m': skull_tol, 'heads': heads,
            'row_inputs': {k: round(v, 4) for k, v in rows.items()}}


def diff_table(b):
    J, W = b['joints'], b['widths']
    rows = [('chin', 'chin', '顎'), ('shoulder_joint', 'shoulder_joint', '肩の関節'),
            ('elbow', 'elbow', '肘'), ('wrist', 'wrist', '手首'), ('fingertip', None, '指先'),
            ('hip_joint', 'hip_joint', '股関節(股下 + 0.068、ゲームの作り方)'), ('crotch', 'crotch', '股下'),
            ('knee', 'knee', '膝'), ('ankle_tick', None, '足首の目盛り(靴の口。関節ではない)')]
    out = []
    for k, g, label in rows:
        v, gv = J.get(k), (GAME.get(g) if g else None)
        out.append({'key': k, 'label': label, 'sheet_m': round(v, 3) if v is not None else None,
                    'game_m': gv, 'diff_m': round(v - gv, 3) if (v is not None and gv is not None) else None})
    segs = {
        'head (hair mass top -> chin)': (b['head_hair_mass_to_chin'], GAME['hair_top'] - GAME['chin']),
        'neck + upper chest (chin -> shoulder joint)': (J['chin'] - J['shoulder_joint'],
                                                        GAME['chin'] - GAME['shoulder_joint']),
        'torso (chin -> crotch)': (J['chin'] - J['crotch'], GAME['chin'] - GAME['crotch']),
        'thigh (hip joint -> knee)': (J['hip_joint'] - J['knee'], GAME['hip_joint'] - GAME['knee']),
        'shin (knee -> ankle pivot 0.08, kept)': (J['knee'] - GAME['ankle_pivot'], GAME['knee'] - GAME['ankle_pivot']),
        'upper arm (shoulder -> elbow)': (J['shoulder_joint'] - J['elbow'], GAME['shoulder_joint'] - GAME['elbow']),
        'forearm (elbow -> wrist)': (J['elbow'] - J['wrist'], GAME['elbow'] - GAME['wrist']),
        'crotch / height': (J['crotch'] / TOTAL, GAME['crotch'] / TOTAL),
        'knee / height': (J['knee'] / TOTAL, GAME['knee'] / TOTAL),
    }
    seg = [{'segment': k, 'sheet': round(a, 3), 'game': round(c, 3), 'ratio': round(a / c, 3)}
           for k, (a, c) in segs.items()]
    wid = [{'part': k, 'sheet_m': round(W[k], 3), 'game_m': GAME.get('w_' + k),
            'ratio': round(W[k] / GAME['w_' + k], 2) if GAME.get('w_' + k) else None} for k in W]
    return out, seg, wid


def draw(front, res, path):
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(ROOT, 'art', 'characters', '_concept', 'swordsman-sheet-3.png')).convert('RGB')
    x0, x1 = 60, 330
    c = im.crop((x0, 40, x1, 480)).resize(((x1 - x0) * 2, 880))
    d = ImageDraw.Draw(c)
    ppm = (front['sole'] - front['hair_mass_top']) / TOTAL

    def py(z):
        return ((front['sole'] - z * ppm) - 40) * 2
    J = res['drawn']['joints']
    for k in ('hair_mass_top', 'chin', 'shoulder_joint', 'elbow', 'wrist', 'hip_joint', 'crotch', 'knee'):
        y = py(J[k])
        d.line((0, y, c.width * 0.5, y), fill=(255, 200, 60), width=2)
        d.text((4, y + 2 if k in ('wrist',) else y - 13), f'sheet {k} {J[k]:.2f}', fill=(255, 200, 60))
        g = {'hair_mass_top': 'hair_top'}.get(k, k)
        if g in GAME:
            yg = py(GAME[g])
            d.line((c.width * 0.5, yg, c.width, yg), fill=(90, 170, 255), width=2)
            d.text((c.width * 0.66, yg + 2 if k in ('wrist', 'crotch') else yg - 13), f'game {k} {GAME[g]:.2f}',
                   fill=(90, 170, 255))
    d.text((4, 4), 'frame B: hair mass top = 2.64. sheet joints (gold, drawn) / current rig (blue)', fill=(255, 255, 255))
    c.save(path, quality=88)


def main():
    front, man = load()
    mf = mannequin_fracs(man)
    res = {'frame': 'B: sole 0, hair MASS top 2.64 m (the work model has no ahoge; the sheet\'s ahoge sits above)',
           'mannequin_fractions_of_chin_span': mf, 'game_current': GAME}
    ref = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))['head_reference']
    for v in ('drawn',):        # DEC-059: E-10 = A (the label variant is in git history, 004-C round 2)
        b = body(front, mf, man, v)
        b['diff'], b['segments'], b['width_table'] = diff_table(b)
        b.update(head_and_row(front, man, ref, mf, b))
        res[v] = b
    os.makedirs(IMG, exist_ok=True)
    with open(os.path.join(IMG, 'sheet-body.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    md = ['# 設定画 3 の体 → ゲームの枠(B: 足の裏 0、髪の塊の上端 2.64 m)と、今の骨格との差', '',
          f"素体図だけの頭身(髪なし): {mf['_heads_bald']}", '']
    for v in ('drawn',):
        b = res[v]
        md += ['## 定義(DEC-059 の条件 4・5)', ''] + [f'- {k}: {t}' for k, t in b['definitions'].items()] + [
            '', '頭身: ' + '、'.join(f'{k} {h:.2f}' for k, h in b['heads'].items()), '']
        mc = b['mapping_check_m']
        md += [f"## {v}: 頭(髪の塊の上端→顎) {b['head_hair_mass_to_chin']:.3f} m、今の {b['head_scale_vs_game']*100:.1f} %。"
               f"頭身: 髪の塊で数えて {b['heads_hair_mass']:.2f}、アホ毛も頭に含めて {b['heads_ahoge_incl']:.2f}", '',
               f"関節の幅: 読み ±{b['read_tol_m']:.3f} m、写し方の検査(指先: 素体図 {mc['fingertip_mannequin']:.3f} / "
               f"衣装の図 {mc['fingertip_dressed']:.3f}、差 {mc['diff']:+.3f})→ 関節は ±{b['joint_band_m']:.3f} m", '',
               '| 目印 | 設定画 m | 今のゲーム m | 差 m |', '|---|---|---|---|']
        md += [f"| {r['label']} | {r['sheet_m']} | {r['game_m']} | {r['diff_m']} |" for r in b['diff']]
        md += ['', '| 区間 | 設定画 | 今のゲーム | 比 |', '|---|---|---|---|']
        md += [f"| {s['segment']} | {s['sheet']} | {s['game']} | {s['ratio']} |" for s in b['segments']]
        md += ['', '幅(素体図の正面、±1 px、細い所ほど相対の誤差が大きい):', '',
               '| 部位 | 設定画 m | 今のゲーム m | 比 |', '|---|---|---|---|']
        md += [f"| {w['part']} | {w['sheet_m']} | {w['game_m']} | {w['ratio']} |" for w in b['width_table']]
        md += ['', '体の行(K1)の入力(m):', '', '| 値 | m |', '|---|---|']
        md += [f'| {k} | {v} |' for k, v in b['row_inputs'].items()]
        md.append('')
    with open(os.path.join(IMG, 'sheet-body.md'), 'w') as f:
        f.write('\n'.join(md) + '\n')
    draw(front, res, os.path.join(IMG, 'sheet-body-front.jpg'))
    print('\n'.join(md))


if __name__ == '__main__':
    main()
