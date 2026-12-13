"""Comparison images for the report (PIL only, no bpy): python3 tools/blender/face/research/compose.py
Reads the renders under art/characters/warrior/head/work/research/{A,B,C}/ and writes jpgs to
.ai/reports/img/CHARACTER-REBUILD-003-B/."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps   # noqa: E402
import common as C   # noqa: E402

TOP, H = 2.518, 0.4788          # current Head top z / height (the contract keeps them; see metrics.json)
LABEL = {'A': 'A auto-fit (RBF)', 'B': 'B procedural (Variant F)', 'C': 'C wm5 reference', 'C2': 'C shrinkwrap test'}


def jpg(img, name, q=82):
    os.makedirs(C.IMG, exist_ok=True)
    p = os.path.join(C.IMG, name)
    img.convert('RGB').save(p, quality=q, optimize=True)
    print('[compose]', os.path.relpath(p, C.ROOT), os.path.getsize(p) // 1024, 'KB')


def ref_panel(which, res=C.RES):
    """sheet-3 panel scaled / placed into the render frame (same ortho camera)"""
    L = C.load_landmarks()
    box, ((ax, ay), (bx, by)) = C.ref_panel_placement(L, which, TOP, H, res)
    sheet = Image.open(C.SHEET3).convert('RGB').crop(tuple(box))
    sheet = sheet.resize((max(1, round(bx - ax)), max(1, round(by - ay))), Image.LANCZOS)
    canvas = Image.new('RGB', (res, res), (52, 54, 62))
    canvas.paste(sheet, (round(ax), round(ay)))
    return canvas


def outline(img, color):
    """outline of the bright subject on a dark background"""
    g = ImageOps.grayscale(img).point(lambda v: 255 if v > 78 else 0)
    edge = g.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(3))
    layer = Image.new('RGB', img.size, color)
    return layer, edge


def overlay(render, ref):
    out = Image.blend(render.convert('RGB'), ref, 0.45)
    layer, mask = outline(ref, (255, 70, 60))
    out.paste(layer, (0, 0), mask)
    return out


def label(img, text):
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, img.width, 18), fill=(20, 20, 24))
    d.text((5, 3), text, fill=(235, 235, 235))
    return img


def grid(rows, cell=300):
    """rows: [(row label, [(col label, image)])]"""
    ncol = max(len(r[1]) for r in rows)
    out = Image.new('RGB', (ncol * cell, len(rows) * (cell + 20)), (24, 24, 28))
    for j, (rl, cols) in enumerate(rows):
        for i, (cl, im) in enumerate(cols):
            if im is None:
                continue
            t = label(im.convert('RGB').resize((cell, cell), Image.LANCZOS), f'{rl} | {cl}')
            out.paste(t, (i * cell, j * (cell + 20)))
    return out


def R(method, kind, view):
    p = os.path.join(C.OUT, method, kind, view + '.png')
    return Image.open(p) if os.path.exists(p) else None


def main():
    methods = [m for m in ('B', 'A', 'C', 'C2') if os.path.isdir(os.path.join(C.OUT, m))]
    ref_f, ref_s = ref_panel('front'), ref_panel('side')
    # 1. hairless, 3 views + sheet reference
    rows = [('sheet3', [('front', ref_f), ('45 (none)', None), ('side', ref_s)])]
    rows += [(LABEL[m], [(v, R(m, 'nohair', v)) for v in C.VIEWS3]) for m in methods]
    jpg(grid(rows, 260), '01-nohair-front-45-90.jpg')
    # 2. overlays of the sheet head standard (front / side)
    rows = []
    for m in methods:
        f, s = R(m, 'nohair', 'front'), R(m, 'nohair', 'r90')
        rows.append((LABEL[m], [('front + sheet', overlay(f, ref_f) if f else None),
                                ('side + sheet', overlay(s, ref_s) if s else None)]))
    jpg(grid(rows, 300), '02-sheet-overlay.jpg')
    # 3. hair
    rows = [(LABEL[m], [(v, R(m, 'hair', v)) for v in C.VIEWS3]) for m in methods if R(m, 'hair', 'front')]
    jpg(grid(rows, 260), '03-with-frozen-hair.jpg')
    # 4. wireframe / topology, if present
    rows = [(LABEL[m], [(v, R(m, 'wire', v)) for v in ('front', 'r45', 'r90')]) for m in methods if R(m, 'wire', 'front')]
    if rows:
        jpg(grid(rows, 260), '04-topology.jpg')
    # 5. face close-ups (front / 45 / 90), sheet-3 45-degree head for reference
    box = {'front': (110, 150, 370, 410), 'r45': (70, 150, 330, 410), 'r90': (20, 150, 280, 410)}
    s45 = Image.open(C.SHEET3).convert('RGB').crop((1040, 515, 1155, 650))
    rows = [('sheet3', [('front', ref_f.crop(box['front'])), ('45 (sheet3)', s45), ('side', ref_s.crop(box['r90']))])]
    rows += [(LABEL[m], [(v, R(m, 'nohair', v).crop(box[v])) for v in C.VIEWS3]) for m in ('B', 'A', 'C2')
             if R(m, 'nohair', 'front')]
    jpg(grid(rows, 280), '05-face-closeup.jpg')
    # 6. sheet references used
    sh = Image.open(C.SHEET3).convert('RGB').crop((905, 500, 1410, 680))
    jpg(sh.resize((sh.width * 2, sh.height * 2), Image.LANCZOS), '00-sheet3-head-standard.jpg')


if __name__ == '__main__':
    main()
