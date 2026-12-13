"""CHARACTER-REBUILD-004 step 2: the swordsman sheet's proportions as numbers, against the game skeleton and the
current model (plain Python + Pillow, no Blender).

Reads tools/blender/rebuild/data/sheet3_landmarks.json (rows read off the sheet) and writes:
  <out>/sheet3-landmarks.json   heights (m) under two alignments, head units, and the game / model values
  <out>/sheet3-landmarks.md     the same as tables
  <out>/sheet3-landmarks-<view>.jpg  the sheet view with every landmark row, and the game's joint heights (both
                                     alignments) drawn at the side

Alignments (the sheet has no metric scale):
  A chin: sole -> 0, chin -> the game chin 2.035 (the convention of CHARACTER-REBUILD-003 stage 1; the head comes out
          smaller than the game head)
  B total: sole -> 0, top of the hair -> the game height 2.64 (keeps the overall height; every landmark below the
          head moves up)
  python3 tools/blender/rebuild/landmarks.py --out DIR"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'sheet3_landmarks.json')
GAME_HEIGHT, GAME_CHIN = 2.6396, 2.035
# SF_Humanoid_L1 joint heights (tools/blender/specs/rig_warrior.json, three y)
JOINTS = {'ankle': 0.08, 'knee': 0.5823, 'hip': 1.1572, 'waist': 1.3272, 'hand': 1.1022, 'elbow': 1.5078,
          'shoulder': 1.9255, 'chin': GAME_CHIN, 'head top': GAME_HEIGHT}
# the same features on the current work model (CHARACTER-REBUILD-003 stage 3, warrior_costume.py tables), m;
# None = the model has no such feature
# (hood collar top 2.08 at the back; cape top 2.025; harness ring 1.64; waist belt 1.33; sword belt 1.215 / 1.105;
# cape hem over the arm ~1.70; glove cuff top elbow - 0.345; mid coat hem 0.80, front tails -0.10, back -0.06; legs
# show apart below the mid coat hem; pant balloon fullest 0.56; mantle hem 0.70, front tips -0.16, back -0.08, sides
# +0.07; pant cuff 0.385-0.44; boot shaft top 0.40; hood point 1.585; back pouch 1.20-1.31). The fingertip is not
# tabled (v4 hands) and is left out.
# cape_hem_over_arm: the model's mantle sleeve hem (elbow - 0.18). Its two short capes end at 1.70, but the sheet's
# hood mantle is one sleeveless poncho cape whose hem over the arm is that same line (Reviewer REBUILD-004 1-3, round 1)
MODEL = {'hair_top': GAME_HEIGHT, 'chin': GAME_CHIN, 'hood_collar_top': 2.08, 'cape_shoulder_top': 2.025,
         'harness_ring': 1.64, 'belt_upper': 1.33, 'belt_lower': 1.16, 'cape_hem_over_arm': 1.33,
         'glove_cuff_top': 1.163, 'midcoat_front_hem': 0.70, 'legs_seen_apart': 0.70,
         'pants_widest': 0.56, 'mantle_front_tip': 0.54, 'pant_cuff_top': 0.44, 'pant_cuff_bottom': 0.385,
         'boot_top': 0.40, 'sole': 0.0, 'midcoat_back_hem': 0.74, 'mantle_back_hem': 0.62, 'hood_point': 1.585,
         'belt_back': 1.33, 'back_pouch_top': 1.31, 'back_pouch_bottom': 1.20, 'mantle_side_tail': 0.77}


def heights(view, chin_mean):
    # the back view has no chin: it takes the mean of the front and side chins (as reference_scene.py does)
    sole, top, chin = view['sole'], view['hair_top'], view.get('chin', chin_mean)
    a = (sole - chin) / GAME_CHIN if chin else None          # px per m, alignment A
    b = (sole - top) / GAME_HEIGHT                           # alignment B
    head = (chin - top) if chin else None
    out = {}
    for k, y in view.items():
        out[k] = {'px': y, 'A_chin_m': round((sole - y) / a, 3) if a else None,
                  'B_total_m': round((sole - y) / b, 3),
                  'heads_from_top': round((y - top) / head, 2) if head else None,
                  'model_m': MODEL.get(k)}
    return out, a, b


def main(argv):
    out = argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(ROOT, '.ai', 'reports', 'img',
                                                                              'CHARACTER-REBUILD-004')
    os.makedirs(out, exist_ok=True)
    d = json.load(open(DATA))
    res = {'sheet': d['sheet'], 'printed_spec': d['printed_spec'], 'views': {}, 'game_joints': JOINTS}
    md = ['# 設定画 3 の目印の高さ', '', f"出典: `{d['sheet']}`。{d['read_by']}", '']
    chin_mean = (d['views']['front']['chin'] + d['views']['side']['chin']) / 2
    for name, view in d['views'].items():
        h, a, b = heights(view, chin_mean)
        res['views'][name] = {'px_per_m_A': round(a, 2) if a else None, 'px_per_m_B': round(b, 2), 'landmarks': h}
        md += [f'## {name}', '', '| 目印 | 行 px | A: 顎合わせ m | B: 全高合わせ m | 頭頂から(頭の高さ単位) | 現行モデル m |',
               '|---|---|---|---|---|---|']
        for k, v in h.items():
            md.append(f"| {k} | {v['px']} | {v['A_chin_m'] if v['A_chin_m'] is not None else '—'} | {v['B_total_m']} | "
                      f"{v['heads_from_top'] if v['heads_from_top'] is not None else '—'} | "
                      f"{v['model_m'] if v['model_m'] is not None else '—'} |")
        md.append('')
    f = d['views']['front']
    total_heads = (f['sole'] - f['hair_top']) / (f['chin'] - f['hair_top'])
    mq = d['mannequin']
    mq_heads = (mq['sole'] - mq['head_top']) / (mq['chin'] - mq['head_top'])
    res['head_units'] = {'printed': d['printed_spec']['body']['head_units'], 'costume_front_with_hair': round(total_heads, 2),
                         'mannequin': round(mq_heads, 2), 'game_chin_measure': round(GAME_HEIGHT / (GAME_HEIGHT - GAME_CHIN), 2)}
    res['head_height_m'] = {'game': round(GAME_HEIGHT - GAME_CHIN, 3),
                            'sheet_A_chin': round((f['chin'] - f['hair_top']) / res['views']['front']['px_per_m_A'], 3),
                            'sheet_B_total': round((f['chin'] - f['hair_top']) / res['views']['front']['px_per_m_B'], 3)}
    md += ['## 頭身', '', '| 測り方 | 値 |', '|---|---|',
           f"| 設定画の表記 | {res['head_units']['printed']} |",
           f"| 衣装の全身図(正面、髪の頂から足の裏 / 髪の頂から顎) | {res['head_units']['costume_front_with_hair']} |",
           f"| 体型の素体図(右下の灰色の図) | {res['head_units']['mannequin']} |",
           f"| ゲーム(全高 / 頭頂から顎) | {res['head_units']['game_chin_measure']} |", '',
           f"頭の高さ(髪の頂から顎): ゲーム {res['head_height_m']['game']} m、設定画を顎で合わせると "
           f"{res['head_height_m']['sheet_A_chin']} m、全高で合わせると {res['head_height_m']['sheet_B_total']} m。", '']
    # the mannequin (body-type figure) scaled to the game height, against the game joints
    H = mq['sole'] - mq['head_top']
    res['mannequin_B_total_m'] = {k: round((mq['sole'] - v) / H * GAME_HEIGHT, 3) for k, v in mq.items() if k != 'note'}
    pairs = (('chin', 'chin'), ('shoulder', 'shoulder'), ('wrist', 'hand'), ('crotch', 'hip'), ('knee', 'knee'))
    md += ['## 体型の素体図(全高をゲームに合わせた時)と、ゲームの関節', '',
           '素体図は小さい(1 px が全高の約 1 %、±2.4 cm)。股は股の下の点、ゲームの hip は股関節(股の下より約 7 cm 上)。', '',
           '| 目印 | 素体図 m | ゲームの関節 | ゲーム m | 差 m |', '|---|---|---|---|---|']
    for a_, b_ in pairs:
        v, g = res['mannequin_B_total_m'][a_], JOINTS[b_]
        md.append(f'| {a_} | {v} | {b_} | {g} | {v - g:+.3f} |')
    md.append('')
    json.dump(res, open(os.path.join(out, 'sheet3-landmarks.json'), 'w'), indent=1, ensure_ascii=False)
    open(os.path.join(out, 'sheet3-landmarks.md'), 'w').write('\n'.join(md))
    draw(d, res, out)
    print('[landmarks]', json.dumps(res['head_units']), json.dumps(res['head_height_m']))


def draw(d, res, out):
    from PIL import Image, ImageDraw
    im = Image.open(os.path.join(ROOT, d['sheet'])).convert('RGB')
    cols = {'front': (60, 255), 'side': (415, 560), 'back': (555, 735)}
    for name, view in d['views'].items():
        x0, x1 = cols[name]
        y0, y1 = view['hair_top'] - 20, view['sole'] + 12
        z = 3
        c = im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * z, (y1 - y0) * z))
        W = c.width + 520
        can = Image.new('RGB', (W, c.height), (30, 31, 36))
        can.paste(c, (0, 0))
        dr = ImageDraw.Draw(can)
        for k, y in view.items():
            yy = (y - y0) * z
            dr.line((0, yy, c.width + 10, yy), fill=(255, 220, 60))
            dr.text((c.width + 14, yy - 6), f"{k} {res['views'][name]['landmarks'][k]['A_chin_m']}", fill=(255, 220, 60))
        # the game joints under each alignment
        for key, col, xx in (('px_per_m_A', (90, 170, 255), c.width + 250), ('px_per_m_B', (255, 120, 90), c.width + 390)):
            ppm = res['views'][name][key]
            if not ppm:
                continue
            dr.text((xx, 4), 'game joints ' + ('A chin' if key.endswith('A') else 'B total'), fill=col)
            for j, h in JOINTS.items():
                yy = (view['sole'] - h * ppm - y0) * z
                dr.line((xx, yy, xx + 120, yy), fill=col, width=2)
                dr.text((xx + 4, yy - 12), f'{j} {h:.2f}', fill=col)
        can.save(os.path.join(out, f'sheet3-landmarks-{name}.jpg'), quality=86)


if __name__ == '__main__':
    main(sys.argv[1:])
