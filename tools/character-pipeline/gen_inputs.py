"""CHARACTER-REBUILD-005 Phase B: input images for the external 3D generation (image -> 3D), per class.

    python3 tools/character-pipeline/gen_inputs.py [class ...]

From the approved 8-class sheet (art/characters/_concept/main-pattern-sheet-v2.png) each class panel gives:
  body.png        the full-body figure (front, 3/4), isolated on a plain light background, 1024 x 1536
                  -> the body / costume / equipment model (like white_mesh_4 for the swordsman)
  head.png        the head of the full-body figure, isolated, 1024 x 1024
                  -> the head / hair model (like white_mesh_5)
  face-ref.png    the sheet's face close-up (side / 3/4), 1024 wide: reference for the head model
  turnaround.png  the sheet's small front / side / back figures, 1536 wide: reference for both models
written to art/characters/<class>/gen-inputs/. The figure is isolated as the largest connected shape that differs
from the paper colour (the class icon, title and text are separate shapes and are dropped). Upscaling is plain
Lanczos: the generator gets the sheet's own drawing, nothing is invented.
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SHEET = os.path.join(ROOT, 'art', 'characters', '_concept', 'main-pattern-sheet-v2.png')
# panel origin (x, y) on the 1536 x 1024 sheet; every panel has the same layout
PANELS = {'warknight': (384, 75), 'thief': (767, 75), 'berserker': (1150, 75), 'mage': (0, 495),
          'sorcerer': (384, 495), 'archer': (767, 495), 'hawkeye': (1150, 495)}
BODY = (5, 12, 200, 410)          # panel-relative box of the full-body figure
HEAD = (40, 8, 170, 95)           # panel-relative box around the full-body figure's head
# the mage's wide hat brim pushes the face below the common box: a taller, wider box keeps hat + face + collar
HEAD_BY_CLASS = {'mage': (10, 8, 200, 125)}
FACE = (222, 197, 370, 270)       # the face close-up frame
TURN = (197, 60, 368, 190)        # the small front / side / back figures
BG = (246, 244, 240)              # plain light background for the generator
TOL = 34                          # colour distance from the paper that counts as drawing


def isolate(img):
    """keep the largest connected shape that differs from the paper colour (4-neighbour flood fill)"""
    a = np.asarray(img).astype(np.int32)
    paper = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    fg = np.abs(a - paper).sum(axis=2) > TOL
    h, w = fg.shape
    lab = np.zeros((h, w), np.int32)
    best, best_n, n = 0, 0, 0
    for y0 in range(h):
        for x0 in range(w):
            if not fg[y0, x0] or lab[y0, x0]:
                continue
            n += 1
            q, cnt = deque([(y0, x0)]), 0
            lab[y0, x0] = n
            while q:
                y, x = q.popleft()
                cnt += 1
                for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= yy < h and 0 <= xx < w and fg[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        q.append((yy, xx))
            if cnt > best_n:
                best, best_n = n, cnt
    keep = lab == best
    # close the figure's inner paper-coloured areas (cream cloth, highlights): anything enclosed by the figure
    out = np.ones((h, w), bool)
    q = deque([(y, x) for y in (0, h - 1) for x in range(w)] + [(y, x) for x in (0, w - 1) for y in range(h)])
    seen = np.zeros((h, w), bool)
    while q:
        y, x = q.popleft()
        if seen[y, x] or keep[y, x]:
            continue
        seen[y, x] = True
        for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= yy < h and 0 <= xx < w and not seen[yy, xx]:
                q.append((yy, xx))
    mask = ~seen
    res = np.where(mask[..., None], a, np.array(BG)).astype(np.uint8)
    ys, xs = np.nonzero(mask)
    return Image.fromarray(res), (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)


def place(img, box, size, margin=0.06):
    """crop to box, scale to fit size with a margin (Lanczos), centre on the plain background"""
    c = img.crop(box)
    W, H = size
    k = min(W * (1 - 2 * margin) / c.width, H * (1 - 2 * margin) / c.height)
    c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    out = Image.new('RGB', size, BG)
    out.paste(c, ((W - c.width) // 2, (H - c.height) // 2))
    return out


def rel(panel, box):
    x, y = panel
    return (x + box[0], y + box[1], x + box[2], y + box[3])


def main(classes):
    sheet = Image.open(SHEET).convert('RGB')
    for k in classes:
        p = PANELS[k]
        out = os.path.join(ROOT, 'art', 'characters', k, 'gen-inputs')
        os.makedirs(out, exist_ok=True)
        body, bb = isolate(sheet.crop(rel(p, BODY)))
        place(body, bb, (1024, 1536)).save(os.path.join(out, 'body.png'))
        # the head: the same isolated figure, cut above the shoulders' top (the box HEAD inside BODY)
        H = HEAD_BY_CLASS.get(k, HEAD)
        hx0, hy0 = H[0] - BODY[0], H[1] - BODY[1]
        hb = (max(bb[0], hx0), max(bb[1], hy0), min(bb[2], hx0 + H[2] - H[0]), hy0 + H[3] - H[1])
        place(body, hb, (1024, 1024), margin=0.04).save(os.path.join(out, 'head.png'))
        face = sheet.crop(rel(p, FACE))
        face.resize((1024, round(1024 * face.height / face.width)), Image.LANCZOS).save(os.path.join(out, 'face-ref.png'))
        turn = sheet.crop(rel(p, TURN))
        turn.resize((1536, round(1536 * turn.height / turn.width)), Image.LANCZOS).save(os.path.join(out, 'turnaround.png'))
        print(k, 'figure box', bb, '->', out)


if __name__ == '__main__':
    main(sys.argv[1:] or list(PANELS))
