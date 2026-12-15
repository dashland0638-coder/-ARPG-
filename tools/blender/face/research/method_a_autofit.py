"""Method A prototype: auto-fit the existing head mesh to the sheet-3 head standard (front / side silhouettes and
feature landmarks) with a radial-basis-function (RBF) space deformation. Research only.

Input : the hand-off scene (read only) -- Head, EyeL/R, BrowL/R, Mouth, EarL/R are deformed by one smooth field.
Target: tools/blender/face/research/sheet3_landmarks.json (hand-read 2D landmarks, see _doc there).
Output: art/characters/warrior/head/work/research/A/head_fit.blend, metrics.json, renders.

Steps
  1. vertical pass  : eyes, nose tip, subnasale, mouth move to the sheet heights / eye spacing (top, menton, ears, crown fixed)
  2. outline passes : the silhouette vertex of each sheet row (front half width, side front / back profile) is
                      pulled onto the sheet outline; 4 iterations, the extremal vertex is re-picked each time
  3. symmetry       : the Head is made exactly symmetric with its mirror-vertex map
  4. feature depth  : eyes / brows / mouth conform to the new face: every vertex keeps its depth to the surface
Kernel: phi(r) = r (biharmonic in 3D) + affine term, one field per axis, light regularisation.
  $PY tools/blender/face/research/method_a_autofit.py </dev/null
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np   # noqa: E402
import common as C   # noqa: E402

fw = C.fw
PARTS = ('Head', 'EyeL', 'EyeR', 'BrowL', 'BrowR', 'Mouth', 'EarL', 'EarR')
BAND = 0.007          # m: half height of a silhouette row band
LAMBDA = 2e-4         # RBF regularisation (smoothness vs exact interpolation)
ITER = 4
# subnasale control: tried and left off. On this lat-long Head the nose base and the upper lip share vertices,
# so pulling the subnasale up collapsed the nose / lip profile (philtrum 4 mm, see the report).
USE_SUBNASALE = False
FEATURES = ('EyeL', 'EyeR', 'BrowL', 'BrowR', 'Mouth')


def rbf_field(ctrl, disp, lam=LAMBDA):
    """ctrl (k,3), disp (k,) -> f(points) scalar displacement field (polyharmonic r + affine)"""
    ctrl = np.asarray(ctrl, float)
    disp = np.asarray(disp, float)
    k = len(ctrl)
    if k == 0:
        return lambda P: np.zeros(len(P))
    K = np.linalg.norm(ctrl[:, None, :] - ctrl[None, :, :], axis=2) + lam * np.eye(k)
    Pm = np.hstack([np.ones((k, 1)), ctrl])
    A = np.zeros((k + 4, k + 4))
    A[:k, :k], A[:k, k:], A[k:, :k] = K, Pm, Pm.T
    b = np.concatenate([disp, np.zeros(4)])
    sol = np.linalg.lstsq(A, b, rcond=None)[0]
    w, a = sol[:k], sol[k:]

    def f(P):
        P = np.asarray(P, float)
        r = np.linalg.norm(P[:, None, :] - ctrl[None, :, :], axis=2)
        return r @ w + a[0] + P @ a[1:]
    return f


class Scene:
    def __init__(self, objs):
        self.objs = {n: objs[n] for n in PARTS if n in objs}
        self.V = {}
        for n, ob in self.objs.items():
            mw = np.array(ob.matrix_world)
            co = np.array([v.co[:] for v in ob.data.vertices])
            self.V[n] = co @ mw[:3, :3].T + mw[:3, 3]
        H = self.V['Head']
        from mathutils.kdtree import KDTree
        kd = KDTree(len(H))
        for i, p in enumerate(H):
            kd.insert(p, i)
        kd.balance()
        self.mirror = np.array([kd.find((-p[0], p[1], p[2]))[1] for p in H])

    def centre(self, n):
        P = self.V[n]
        return (P.min(0) + P.max(0)) / 2

    def apply(self, fields):
        """fields: (fx, fy, fz) scalar fields evaluated at the current positions"""
        for n in self.V:
            P = self.V[n]
            d = np.stack([f(P) if f else np.zeros(len(P)) for f in fields], 1)
            self.V[n] = P + d

    def symmetrise(self):
        H = self.V['Head']
        M = H[self.mirror] * np.array([-1, 1, 1])
        self.V['Head'] = (H + M) / 2

    def write(self):
        for n, ob in self.objs.items():
            mwi = np.linalg.inv(np.array(ob.matrix_world))
            P = self.V[n] @ mwi[:3, :3].T + mwi[:3, 3]
            for v, p in zip(ob.data.vertices, P):
                v.co = p
            ob.data.update()
        import bpy
        bpy.context.view_layer.update()

    def _bvh(self):
        from mathutils.bvhtree import BVHTree
        ob = self.objs['Head']
        return BVHTree.FromPolygons([tuple(p) for p in self.V['Head']], [tuple(p.vertices) for p in ob.data.polygons])

    def surface_offsets(self):
        """per feature vertex: depth in front of the Head surface along the view axis (ray +Y at its x, z)"""
        bvh, out = self._bvh(), {}
        for n in FEATURES:
            if n in self.V:
                offs = []
                for p in self.V[n]:
                    loc = bvh.ray_cast((p[0], -1.5, p[2]), (0, 1, 0))[0]
                    offs.append(None if loc is None else p[1] - loc[1])
                out[n] = offs
        return out

    def keep_offsets(self, before):
        """eyes / brows / mouth conform to the deformed face: each vertex keeps its own depth to the surface"""
        bvh, moved = self._bvh(), {}
        for n, offs in before.items():
            P = self.V[n].copy()
            d = []
            for i, (p, off) in enumerate(zip(P, offs)):
                if off is None:
                    continue
                loc = bvh.ray_cast((p[0], -1.5, p[2]), (0, 1, 0))[0]
                if loc is not None:
                    d.append(loc[1] + off - p[1])
                    P[i, 1] = loc[1] + off
            self.V[n] = P
            moved[n] = round(1000 * float(np.mean(np.abs(d))), 1) if d else 0.0
        return moved


def vertical_pass(S, R, top, bot, sub=None):
    H = S.V['Head']
    i_top, i_bot = int(H[:, 2].argmax()), int(H[:, 2].argmin())
    # nose tip: forward-most vertex near the midline between eyes and mouth
    mid = np.abs(H[:, 0]) < 0.02
    band = mid & (H[:, 2] < S.centre('EyeR')[2] - 0.02) & (H[:, 2] > S.centre('Mouth')[2] + 0.01)
    i_nose = int(np.where(band)[0][H[band, 1].argmin()])
    # crown / back anchors keep the skull under the frozen hair
    back = np.where((H[:, 1] > 0.12) & (H[:, 2] > 2.2))[0][::9]
    cz, dz, cx, dx = [], [], [], []
    for p, t in ((H[i_top], 0.0), (H[i_bot], 0.0), (H[i_nose], R['nose_tip'][1] - H[i_nose][2])):
        cz.append(p); dz.append(t)
    for p in H[back]:
        cz.append(p); dz.append(0.0)
    i_sub = None
    if sub is not None:                        # subnasale (measured on the original profile): short philtrum
        mids = np.where(np.abs(H[:, 0]) < 0.004)[0]
        i_sub = int(mids[np.linalg.norm(H[mids][:, 1:] - np.array(sub), axis=1).argmin()])
        cz.append(H[i_sub]); dz.append(R['subnasale'][1] - H[i_sub][2])
    for side, ex in (('EyeR', 1), ('EyeL', -1)):
        c = S.centre(side)
        cz.append(c); dz.append(R['eye'][1] - c[2])
        cx.append(c); dx.append(ex * R['eye'][0] - c[0])
    c = S.centre('Mouth')
    cz.append(c); dz.append(R['mouth_z'] - c[2])
    for e in ('EarL', 'EarR'):
        c = S.centre(e)
        cz.append(c); dz.append(0.0)
        cx.append(c); dx.append(0.0)
    for p in H[back]:
        cx.append(p); dx.append(0.0)
    S.apply((rbf_field(cx, dx), None, rbf_field(cz, dz)))
    return {'nose_vertex': i_nose, 'subnasale_vertex': i_sub}


def outline_controls(S, R):
    H = S.V['Head']
    cx, dx, cy, dy = {}, {}, {}, {}
    for z, w in R['width']:
        b = np.where((np.abs(H[:, 2] - z) < BAND) & (H[:, 0] > 0))[0]
        if len(b):
            i = int(b[H[b, 0].argmax()])
            for j, sgn in ((i, 1), (int(S.mirror[i]), -1)):
                cx[j] = sgn * w - H[j, 0]
    for key, pick in (('front', np.argmin), ('back', np.argmax)):
        for z, y in R[key]:
            b = np.where(np.abs(H[:, 2] - z) < BAND)[0]
            if len(b):
                i = int(b[pick(H[b, 1])])
                for j in (i, int(S.mirror[i])):
                    cy[j] = y - H[j, 1]
    return cx, cy


def outline_pass(S, R):
    H = S.V['Head']
    cx, cy = outline_controls(S, R)
    px = [H[i] for i in cx] + [S.centre('EyeR'), S.centre('EyeL')]
    vx = list(cx.values()) + [0.0, 0.0]
    py_ = [H[i] for i in cy]
    vy = list(cy.values())
    S.apply((rbf_field(px, vx), rbf_field(py_, vy), None))
    res = [abs(v) for v in vx[:-2]] + [abs(v) for v in vy]
    return {'controls_x': len(cx), 'controls_y': len(cy), 'mean_residual_before_mm': round(1000 * float(np.mean(res)), 1),
            'max_residual_before_mm': round(1000 * float(np.max(res)), 1)}


def main():
    objs = fw.open_blend(fw.ORIGINAL)
    L = C.load_landmarks()
    top, bot, h = C.head_frame(objs)
    R = C.ref_to_blender(L, top, h)
    sub = fw.measure(objs)['_profile']['marks']['subnasale']
    S = Scene(objs)
    offsets = S.surface_offsets()
    log = {'vertical': vertical_pass(S, R, top, bot, sub if USE_SUBNASALE else None), 'outline': []}
    for _ in range(ITER):
        log['outline'].append(outline_pass(S, R))
    S.symmetrise()
    log['feature_depth_fix_mm'] = S.keep_offsets(offsets)
    S.write()
    from fit_metrics import silhouette_error
    err = silhouette_error(objs, R)
    path = C.out('A', 'head_fit.blend')
    import bpy
    bpy.ops.wm.save_as_mainfile(filepath=path, copy=True)
    C.save_json(C.out('A', 'metrics.json'), {'fit_log': log, 'vs_sheet3': err,
                                             'measure': C.strip_profile(fw.measure(objs))})
    print('[A] log', log)
    print('[A] summary', err['summary'])
    C.render_open_scene(C.out('A', 'nohair'), hair=False)
    fw.open_blend(path)
    C.render_open_scene(C.out('A', 'hair'), hair=True)
    fw.open_blend(path)
    C.render_wire(C.out('A', 'wire'), ('Head',))


if __name__ == '__main__':
    main()
