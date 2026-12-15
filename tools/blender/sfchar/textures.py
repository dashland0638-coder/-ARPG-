"""Hand-designed painted textures generated with numpy (no external image files).

eye_image(): the anime eye drawn into the eye patch's own UV square
  u: 0 = inner corner (nose side) -> 1 = outer corner, v: 0 = lower lid -> 1 = upper lid.
  Layers: sclera with a soft lid shadow, big vertical iris with a dark rim and a warm
  lower glow, pupil, two catch-lights, a thick upper lash line with an outer flick and a
  short lower lash. The eye mesh is shaped to the lid curves, so the image fills it fully.
"""
import numpy as np


def _c(hexv):
    return np.array([(hexv >> 16) & 255, (hexv >> 8) & 255, hexv & 255], dtype=np.float32) / 255.0


def _blend(img, mask, col):
    m = np.clip(mask, 0, 1)[..., None]
    img[..., :3] = img[..., :3] * (1 - m) + col * m


def _sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def eye_image(size=256, iris_top=0x24160f, iris_mid=0x5b3520, iris_low=0xb07a3e, rim=0x150c08,
              lash=0x1c120e, sclera=0xfbf7f2, iris_c=(0.50, 0.43), iris_r=(0.25, 0.40)):
    h = w = size
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (u + 0.5) / w
    v = 1.0 - (v + 0.5) / h          # image row 0 = top (v = 1)
    img = np.ones((h, w, 4), dtype=np.float32)
    img[..., :3] = _c(sclera)
    # lid shadow on the sclera (upper lid casts a soft shade)
    _blend(img, _sstep(0.55, 1.0, v) * 0.35, _c(0xc9b8b4))
    _blend(img, _sstep(0.25, 0.0, v) * 0.15, _c(0xd9cbc6))
    # iris
    cx, cy = iris_c
    rx, ry = iris_r
    d = np.sqrt(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2)
    iris = _sstep(1.02, 0.97, d)
    grad = np.clip((cy + ry - v) / (2 * ry), 0, 1)       # 0 top -> 1 bottom
    col = np.where(grad[..., None] < 0.55,
                   _c(iris_top) * (1 - grad[..., None] / 0.55) + _c(iris_mid) * (grad[..., None] / 0.55),
                   _c(iris_mid) * (1 - (grad[..., None] - 0.55) / 0.45) + _c(iris_low) * ((grad[..., None] - 0.55) / 0.45))
    # radial fibres
    ang = np.arctan2(v - cy, (u - cx) * ry / rx)
    fib = 0.5 + 0.5 * np.sin(ang * 23.0)
    col = col * (0.88 + 0.12 * fib[..., None])
    m = iris[..., None]
    img[..., :3] = img[..., :3] * (1 - m) + col * m
    # dark rim + upper iris shade
    _blend(img, iris * _sstep(0.80, 0.98, d), _c(rim))
    _blend(img, iris * _sstep(0.15, 0.0, grad) * 0.6, _c(rim))
    # pupil
    dp = np.sqrt(((u - cx) / (rx * 0.42)) ** 2 + ((v - cy - 0.02) / (ry * 0.44)) ** 2)
    _blend(img, _sstep(1.05, 0.95, dp), _c(0x0d0806))
    # catch-lights
    dh = np.sqrt(((u - (cx - 0.08)) / 0.075) ** 2 + ((v - (cy + 0.17)) / 0.095) ** 2)
    _blend(img, _sstep(1.05, 0.9, dh), _c(0xffffff))
    dh2 = np.sqrt(((u - (cx + 0.10)) / 0.035) ** 2 + ((v - (cy - 0.17)) / 0.04) ** 2)
    _blend(img, _sstep(1.1, 0.9, dh2) * 0.9, _c(0xffffff))
    # upper lash line: thick band along the top edge, thicker toward the outer corner, with a flick
    lash_th = 0.13 + 0.10 * u + 0.06 * _sstep(0.75, 1.0, u)
    _blend(img, _sstep(1.0 - lash_th - 0.03, 1.0 - lash_th, v), _c(lash))
    flick = _sstep(0.80, 0.96, u) * _sstep(0.55, 0.75, v)
    _blend(img, flick, _c(lash))
    # lower lash: short, soft, outer half only
    _blend(img, _sstep(0.10, 0.03, v) * _sstep(0.45, 0.85, u) * 0.85, _c(lash))
    img = np.clip(img, 0, 1)
    return img


def to_blender_image(name, arr):
    """numpy HxWx4 (row 0 = top) -> bpy image (Blender stores rows bottom-up)."""
    import bpy
    h, w = arr.shape[:2]
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.colorspace_settings.name = 'sRGB'
    flat = np.ascontiguousarray(arr[::-1]).astype(np.float32).ravel()
    im.pixels.foreach_set(flat)
    im.pack()
    return im
