"""CHARACTER-REBUILD-004-C: the swordsman's body from sheet 3 (DEC-058: the sheet is the only design source), in the
game's frame, and its difference from the current skeleton (SF_Humanoid_L1, rig_warrior.json).

Inputs (both read by eye off sheet 3, rows in full-resolution sheet pixels, y down):
  - views.front: the dressed full-body figure (hair top, chin, sole ... see sheet3_landmarks.json)
  - mannequin_v2: the grey body-type figures (front / side / back). Their joints are visible, and the side figure's
    ruler carries the sheet's own tick marks (shoulder, crotch, knee, ankle). +-1 px = +-0.9 % of the height.
The two figures do not share a head size (the mannequin is bald), so the mannequin gives only the body below the
chin, as fractions of its chin -> sole span; those fractions are laid onto the dressed figure's chin -> sole span.

Frame (Agent decision, DEC-058 note): sole 0, the dressed figure's hair top = the game's hair top 2.64 (frame B).
The overall height on screen, the camera and the level scale stay as they are; everything inside follows the sheet.

Head-count variants (see the report: the sheet's printed "5.0" and its drawing disagree):
  drawn  the head as drawn: hair top -> chin = 1 / 5.60 of the height
  label  the printed 5.0, counted the way the drawing can be counted (hair top -> chin = 1 / 5.0 of the height);
         the body below the chin keeps the drawn fractions, compressed into the remaining span
For each, the game's own count (stature = skull top / 2 headR, DEC-040) is given too: the head group (skull and hair)
is scaled about the chin by sheet head / game head, the way the game's head is built (hairR / headR fixed).

  python3 tools/blender/rebuild/sheet_body.py   -> .ai/reports/img/CHARACTER-REBUILD-004/sheet-body.{json,md,jpg}"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
IMG = os.path.join(ROOT, '.ai', 'reports', 'img', 'CHARACTER-REBUILD-004')
TOTAL = 2.64                      # the game's hair top (frame B)
# the current game body (makeBodyStandardRow('warrior') / bodyMetrics, rig_warrior.json); checked by the unit test
GAME = {'hair_top': 2.64, 'stature_skull_top': 2.54, 'headR': 0.254, 'chin': 2.032, 'shoulder_joint': 1.9255,
        'elbow': 1.5078, 'wrist': 1.1222, 'hand_bone': 1.1022, 'hip_joint': 1.1572, 'crotch': 1.0923,
        'knee': 0.5823, 'ankle_pivot': 0.08, 'belt_waist_pivot': 1.3272}
JOINT_ABOVE_CROTCH = 0.065 * TOTAL / 2.54   # the game's construction (BODY_PROTO_SPECS jointAboveCrotch, per 2.54)


def load():
    d = json.load(open(os.path.join(HERE, 'data', 'sheet3_landmarks.json')))
    return d['views']['front'], d['mannequin_v2']


def mannequin_fracs(m):
    """fractions of the chin -> sole span, measured up from the sole (each landmark: mean of the views that show it)"""
    out = {}
    sole = sum(m['views'][v]['sole'] for v in m['views']) / len(m['views'])
    chin = sum(m['views'][v]['chin'] for v in m['views'] if 'chin' in m['views'][v])
    chin /= sum(1 for v in m['views'] if 'chin' in m['views'][v])
    keys = sorted({k for v in m['views'].values() for k in v} - {'sole'})
    for k in keys:
        rows = [m['views'][v][k] for v in m['views'] if k in m['views'][v]]
        y = sum(rows) / len(rows)
        out[k] = {'frac_of_chin_span': (sole - y) / (sole - chin), 'views': len(rows),
                  'spread_px': max(rows) - min(rows)}
    out['_span_px'] = sole - chin
    out['_px_tol'] = 1.0
    return out


def body(front, mf, variant):
    ppm = (front['sole'] - front['hair_top']) / TOTAL
    drawn_head = (front['chin'] - front['hair_top']) / ppm
    head = drawn_head if variant == 'drawn' else TOTAL / 5.0
    chin = TOTAL - head
    J = {'hair_top': TOTAL, 'chin': chin}
    for k, v in mf.items():
        if k.startswith('_') or k in ('chin', 'top'):
            continue
        J[k] = v['frac_of_chin_span'] * chin
    J['hip_joint'] = J['crotch'] + JOINT_ABOVE_CROTCH
    # the head group scaled about the chin the way the game builds it (hairR / headR fixed)
    f = head / (GAME['hair_top'] - GAME['chin'])
    headR = GAME['headR'] * f
    stature = chin + 2 * headR
    tol = mf['_px_tol'] / mf['_span_px'] * chin      # +-1 px of the mannequin, in m
    return {'variant': variant, 'head_hair_top_to_chin': head, 'heads_hair_incl': TOTAL / head,
            'head_scale_vs_game': f, 'headR': headR, 'stature_skull_top': stature,
            'heads_game_count': stature / (2 * headR), 'joints': J, 'mannequin_tol_m': tol}


def diff_table(b):
    J = b['joints']
    rows = [('chin', 'chin', '顎'), ('shoulder_joint', 'shoulder_joint', '肩の関節'),
            ('elbow', 'elbow', '肘'), ('wrist', 'wrist', '手首'), ('fingertip', None, '指先'),
            ('hip_joint', 'hip_joint', '股関節(股下 + 0.068、ゲームの作り方)'), ('crotch', 'crotch', '股下'),
            ('knee', 'knee', '膝'), ('ankle_tick', None, '足首の目盛り(靴の口)')]
    out = []
    for k, g, label in rows:
        v = J.get(k)
        gv = GAME.get(g) if g else None
        out.append({'key': k, 'label': label, 'sheet_m': round(v, 3) if v is not None else None,
                    'game_m': gv, 'diff_m': round(v - gv, 3) if (v is not None and gv is not None) else None})
    segs = {
        'head (hair top -> chin)': (b['head_hair_top_to_chin'], GAME['hair_top'] - GAME['chin']),
        'torso (chin -> crotch)': (J['chin'] - J['crotch'], GAME['chin'] - GAME['crotch']),
        'thigh (hip joint -> knee)': (J['hip_joint'] - J['knee'], GAME['hip_joint'] - GAME['knee']),
        'shin (knee -> ankle pivot 0.08)': (J['knee'] - GAME['ankle_pivot'], GAME['knee'] - GAME['ankle_pivot']),
        'upper arm (shoulder -> elbow)': (J['shoulder_joint'] - J['elbow'], GAME['shoulder_joint'] - GAME['elbow']),
        'forearm (elbow -> wrist)': (J['elbow'] - J['wrist'], GAME['elbow'] - GAME['wrist']),
        'crotch / height': (J['crotch'] / TOTAL, GAME['crotch'] / TOTAL),
        'knee / height': (J['knee'] / TOTAL, GAME['knee'] / TOTAL),
    }
    seg = [{'segment': k, 'sheet': round(a, 3), 'game': round(c, 3), 'ratio': round(a / c, 3)}
           for k, (a, c) in segs.items()]
    return out, seg


def draw(front, res, path):
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(ROOT, 'art', 'characters', '_concept', 'swordsman-sheet-3.png')).convert('RGB')
    x0, x1 = 60, 330
    c = im.crop((x0, 40, x1, 480)).resize(((x1 - x0) * 2, 880))
    d = ImageDraw.Draw(c)
    ppm = (front['sole'] - front['hair_top']) / TOTAL

    def py(z):
        return ((front['sole'] - z * ppm) - 40) * 2
    J = res['drawn']['joints']
    for k in ('chin', 'shoulder_joint', 'elbow', 'wrist', 'hip_joint', 'crotch', 'knee'):
        y = py(J[k])
        d.line((0, y, c.width * 0.55, y), fill=(255, 200, 60), width=2)
        d.text((4, y - 13), f'sheet {k} {J[k]:.2f}', fill=(255, 200, 60))
        g = {'shoulder_joint': 'shoulder_joint', 'hip_joint': 'hip_joint'}.get(k, k)
        if g in GAME:
            yg = py(GAME[g])
            d.line((c.width * 0.45, yg, c.width, yg), fill=(90, 170, 255), width=2)
            d.text((c.width * 0.62, yg - 13), f'game {k} {GAME[g]:.2f}', fill=(90, 170, 255))
    d.text((4, 4), 'sheet 3 front, frame B (hair top 2.64): sheet joints (gold, drawn variant) / game rig (blue)',
           fill=(255, 255, 255))
    c.save(path, quality=88)


def main():
    front, man = load()
    mf = mannequin_fracs(man)
    res = {'frame': 'B: sole 0, hair top 2.64 m (the game height); x / depth not used here',
           'mannequin_fractions_of_chin_span': mf,
           'game_current': GAME}
    for v in ('drawn', 'label'):
        b = body(front, mf, v)
        b['diff'], b['segments'] = diff_table(b)
        res[v] = b
    os.makedirs(IMG, exist_ok=True)
    with open(os.path.join(IMG, 'sheet-body.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    md = ['# 設定画 3 の体 → ゲームの枠(B: 足の裏 0、髪の頂 2.64 m)と、今の骨格との差', '']
    for v in ('drawn', 'label'):
        b = res[v]
        md += [f"## {v}: 頭(髪の頂→顎) {b['head_hair_top_to_chin']:.3f} m = 全高の 1/{b['heads_hair_incl']:.2f}、"
               f"頭の倍率 {b['head_scale_vs_game']:.3f}、ゲームの数え方で {b['heads_game_count']:.2f} 頭身"
               f"(頭頂 {b['stature_skull_top']:.3f}、headR {b['headR']:.4f})、関節の許容 ±{b['mannequin_tol_m']:.3f} m", '',
               '| 目印 | 設定画 m | 今のゲーム m | 差 m |', '|---|---|---|---|']
        md += [f"| {r['label']} | {r['sheet_m']} | {r['game_m']} | {r['diff_m']} |" for r in b['diff']]
        md += ['', '| 区間 | 設定画 | 今のゲーム | 比 |', '|---|---|---|---|']
        md += [f"| {s['segment']} | {s['sheet']} | {s['game']} | {s['ratio']} |" for s in b['segments']]
        md.append('')
    with open(os.path.join(IMG, 'sheet-body.md'), 'w') as f:
        f.write('\n'.join(md) + '\n')
    draw(front, res, os.path.join(IMG, 'sheet-body-front.jpg'))
    print('\n'.join(md))


if __name__ == '__main__':
    main()
