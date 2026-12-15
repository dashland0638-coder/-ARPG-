"""CHARACTER-GLB-IMPORT-TEST-002: combine the trial-surface-diag.mjs shots into one sheet and measure the outline.

Reads DIR/<label>-diag-<mode>.png and DIR/<label>-diag.json (written by trial-surface-diag.mjs) for each label.
Writes:
  DIR/diag-sheet.jpg            rows = labels, columns = modes; the player cut out of each shot and shown 2x
  DIR/diag-results.json         every label's diag.json merged, plus the outline measurement:
    outline_inside_pct_of_interior: share of the silhouette's interior (silhouette shrunk by 4 device px) that the
    dark outline shell darkens (base vs nooutline differ by > 40 in luminance). The silhouette comes from the
    normal-colour shot (saturated pixels). The rim of the silhouette is the outline's intended place and is excluded.

Usage: python3 tools/character-pipeline/trial-diag-sheet.py DIR game A B C     (needs Pillow)
"""
import json
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

MODES = ['base', 'nooutline', 'nosheen', 'plain', 'flat', 'normal']
CW, CH, SC = 220, 300, 2          # cut-out in device px around the player, shown at 2x


def cut(im):
    w, h = im.size
    x0, y0 = (w - CW) // 2, int(h * 0.08)
    return im.crop((x0, y0, x0 + CW, y0 + CH))


def outline_share(d, label):
    a = Image.open(os.path.join(d, f'{label}-diag-base.png')).convert('L')
    b = Image.open(os.path.join(d, f'{label}-diag-nooutline.png')).convert('L')
    dark = ImageChops.subtract(b, a).point(lambda p: 255 if p > 40 else 0)
    sil = Image.open(os.path.join(d, f'{label}-diag-normal.png')).convert('HSV').split()[1].point(lambda p: 255 if p > 90 else 0)
    inner = sil.filter(ImageFilter.MinFilter(9))
    dk, inn = dark.tobytes(), inner.tobytes()
    n_sil = sum(1 for p in sil.tobytes() if p)
    n_in = sum(1 for p in inn if p)
    rim = sum(1 for x, y in zip(dk, inn) if x and not y)
    inside = sum(1 for x, y in zip(dk, inn) if x and y)
    return {'silhouette_px': n_sil, 'interior_px': n_in, 'outline_on_rim_px': rim, 'outline_inside_px': inside,
            'outline_inside_pct_of_interior': round(100 * inside / max(1, n_in), 1)}


def main(d, labels):
    out = Image.new('RGB', (90 + CW * SC * len(MODES), 26 + CH * SC * len(labels)), (30, 30, 34))
    dr = ImageDraw.Draw(out)
    for j, m in enumerate(MODES):
        dr.text((90 + j * CW * SC + 6, 7), m, fill=(235, 235, 235))
    res = {}
    for i, label in enumerate(labels):
        dr.text((8, 26 + i * CH * SC + CH * SC // 2), label, fill=(235, 235, 235))
        for j, m in enumerate(MODES):
            im = cut(Image.open(os.path.join(d, f'{label}-diag-{m}.png')).convert('RGB'))
            out.paste(im.resize((CW * SC, CH * SC), Image.LANCZOS), (90 + j * CW * SC, 26 + i * CH * SC))
        with open(os.path.join(d, f'{label}-diag.json')) as f:
            r = json.load(f)
        r.pop('files', None)
        r['outline'] = outline_share(d, label)
        res[label] = r
    out.save(os.path.join(d, 'diag-sheet.jpg'), quality=85)
    with open(os.path.join(d, 'diag-results.json'), 'w') as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    print(json.dumps({k: v['outline'] for k, v in res.items()}))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
