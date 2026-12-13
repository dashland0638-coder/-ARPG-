"""Method B baseline: the current procedural face (Variant F, sfchar/headsdf.py) as stored in the hand-off scene.
Read only: renders hairless / hair front, 45, 90 and measures it with face_work.measure(). headsdf.py is not touched.
  $PY tools/blender/face/research/method_b_baseline.py </dev/null
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C   # noqa: E402

fw = C.fw


def main():
    objs = fw.open_blend(fw.ORIGINAL)
    m = fw.measure(objs)
    L = C.load_landmarks()
    top, bot, h = C.head_frame(objs)
    R = C.ref_to_blender(L, top, h)
    from fit_metrics import silhouette_error
    err = silhouette_error(objs, R)
    C.save_json(C.out('B', 'metrics.json'), {'measure': C.strip_profile(m), 'vs_sheet3': err})
    C.render_open_scene(C.out('B', 'nohair'), hair=False)
    objs = fw.open_blend(fw.ORIGINAL)
    C.render_open_scene(C.out('B', 'hair'), hair=True)
    fw.open_blend(fw.ORIGINAL)
    C.render_wire(C.out('B', 'wire'), ('Head',))
    print('[B] done', err['summary'])


if __name__ == '__main__':
    main()
