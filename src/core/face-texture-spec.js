/* CHARACTER-REBUILD-007: the face texture (model D). The eyes, brows and mouth are drawn into one texture on the face
   mesh (front planar UV), not built as plates or bones. This file is pure data + pure math (no DOM, no three): the UV
   box, where each class's eyes / mouth sit, the colours and the expression table. src/render/face-texture.js draws it.

   What is shared by every class: the UV box, the texture size, the expression names and parameter meanings, and the
   switching mechanism. What is per class: the eye / brow / mouth positions, sizes, colours and the face's character
   (FACE_TEXTURE_CLASSES). Only the swordsman is filled in: the other classes wait for the swordsman D review.

   Units: head-local metres (the legacy head's frame: x right, y up, z forward, origin at the head centre). Eye sizes
   are the white of the eye; expression values are fractions of the eye height h / width w, or of the mouth half width. */

/* head-local box mapped to UV 0..1 (u = x, v = y). tools/blender/rebuild/hybrid_face.py FACE_UV_REGION (same numbers;
   tests/unit/character-face-texture.test.js compares them with the GLB's report) */
export const FACE_UV_REGION = Object.freeze({ x0: -0.17, x1: 0.17, y0: -0.155, y1: 0.135 });

/* texture size: one 512 px wide canvas (square pixels over the box), redrawn when the expression changes.
   An atlas of all 9 expressions would be 9 x this on the GPU: about 8.1 MB (10.7 MB with mipmaps), against 0.9 MB (1.2 MB) */
export const FACE_TEXTURE_W = 512;
export const FACE_TEXTURE_H = Math.round(FACE_TEXTURE_W * (FACE_UV_REGION.y1 - FACE_UV_REGION.y0) / (FACE_UV_REGION.x1 - FACE_UV_REGION.x0));

/* head-local (x, y) -> canvas px (canvas y down). The GLB's UV is glTF's (v = 0 at the image top = 1 - Blender's v),
   and the canvas texture is uploaded with flipY = false, so canvas y = (1 - (y - y0) / (y1 - y0)) * H */
export function faceUvToPx(x, y){
  const R = FACE_UV_REGION;
  return {
    x: (x - R.x0) / (R.x1 - R.x0) * FACE_TEXTURE_W,
    y: (1 - (y - R.y0) / (R.y1 - R.y0)) * FACE_TEXTURE_H,
  };
}
export const FACE_PX_PER_M = FACE_TEXTURE_W / (FACE_UV_REGION.x1 - FACE_UV_REGION.x0);

/* the base expressions (DEC-061: 6) + closed eyes, damage (a sudden hit) and pain (held) */
export const FACE_TEXTURE_EXPRESSIONS = Object.freeze(['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'damage', 'pain']);
export const FACE_TEXTURE_LABELS = Object.freeze({
  neutral: '通常', joy: '喜び', surprise: '驚き', anger: '怒り', sadness: '悲しみ', determination: '決意',
  closed: '目閉じ', damage: 'ダメージ', pain: '苦痛',
});

/* expression table (shared meaning; a class may scale it with `strength`).
   eye.open     how far the upper lid is up (1 = fully open, 0 = shut). The lid line pivots at the eye centre.
   eye.lidTilt  rad, + = the lid's inner end lower (anger), - = inner end higher (sadness)
   eye.lower    how far the lower lid comes up (0 = not at all; fraction of h)
   eye.scale    size of the eye white; eye.iris = iris size; eye.irisDy = iris moves down (fraction of h)
   eye.closed   'arc' (^ ^, smiling) | 'down' (gently closed) | 'squeeze' (> <)
   brow         null = not drawn (the swordsman's neutral face has no brows: the cap) | { lift, tilt, arch, thick }
                lift = brow centre above the eye top (fraction of h), tilt + = inner end lower
   mouth        shape name (FACE_MOUTH_SHAPES) and scale; blush 0..1 (pink under the eyes) */
export const FACE_TEXTURE_TABLE = Object.freeze({
  neutral:       { eye: { open: 1 }, brow: null, mouth: 'smile', mouthScale: 1.0, blush: 0.15 },
  joy:           { eye: { closed: 'arc' }, brow: { lift: 0.30, tilt: -0.10, arch: 0.10, thick: 0.10 }, mouth: 'openSmile', mouthScale: 1.25, blush: 1.0 },
  surprise:      { eye: { open: 1, scale: 1.10, iris: 0.62 }, brow: { lift: 0.36, tilt: -0.08, arch: 0.18, thick: 0.10 }, mouth: 'o', mouthScale: 1.25, blush: 0.0 },
  anger:         { eye: { open: 0.62, lidTilt: 0.42, lower: 0.10, iris: 0.92 }, brow: { lift: 0.05, tilt: 0.55, arch: 0.0, thick: 0.15 }, mouth: 'openFrown', mouthScale: 1.25, blush: 0.0 },
  sadness:       { eye: { open: 0.62, lidTilt: -0.38, iris: 0.95, irisDy: 0.06 }, brow: { lift: 0.16, tilt: -0.48, arch: 0.04, thick: 0.11 }, mouth: 'frown', mouthScale: 1.1, blush: 0.0 },
  determination: { eye: { open: 0.78, lidTilt: 0.16, lower: 0.06 }, brow: { lift: 0.08, tilt: 0.24, arch: 0.02, thick: 0.13 }, mouth: 'line', mouthScale: 1.0, blush: 0.0 },
  closed:        { eye: { closed: 'down' }, brow: null, mouth: 'smile', mouthScale: 1.0, blush: 0.15 },
  damage:        { eye: { closed: 'squeeze' }, brow: { lift: 0.18, tilt: -0.42, arch: 0.0, thick: 0.12 }, mouth: 'o', mouthScale: 1.0, blush: 0.0 },
  pain:          { eye: { closed: 'squeeze' }, brow: { lift: 0.14, tilt: -0.50, arch: 0.0, thick: 0.13 }, mouth: 'teeth', mouthScale: 1.45, blush: 0.0 },
});

/* the per-class face (only the swordsman: the legacy head's eyes / mouth, dumped from main into
   art/characters/warrior/hybrid/legacy_head_main-449e967.json; the eyes keep their size and place) */
export const FACE_TEXTURE_CLASSES = Object.freeze({
  warrior: Object.freeze({
    eye: Object.freeze({ cx: 0.0888, cy: 0.020, w: 0.098, h: 0.112 }),
    mouth: Object.freeze({ cy: -0.1124, half: 0.033 }),
    colors: Object.freeze({
      skin: '#ffe6d2', white: '#fbf7f2', iris: '#26140d', irisLight: '#5c3520', pupil: '#0c0605', line: '#2a1a14',
      brow: '#3b2518', mouth: '#6a2e2a', mouthIn: '#5a1e1c', tongue: '#d8727a', teeth: '#fffaf4', blush: '#f4a2a0',
    }),
  }),
});

/* ---------- pure shapes (canvas px are made from these in face-texture.js) ---------- */

/* the eye white's outline (head-local m, centred on the eye centre), clipped by the upper and lower lids.
   side: -1 = the character's right eye on screen left (x < 0), +1 = x > 0. Returns [] when shut */
export function eyeOutline(spec, eye, side, n = 40){
  const e = spec || {};
  const s = e.scale || 1;
  const a = eye.w / 2 * s, b = eye.h / 2 * s;
  let pts = [];
  for(let i = 0; i < n; i++){ const t = 2 * Math.PI * i / n; pts.push({ x: a * Math.cos(t), y: b * Math.sin(t) }); }
  const open = e.open == null ? 1 : e.open;
  // upper lid: a line through (0, b - 2b(1-open)) tilted so that the inner end (toward x = 0 of the face) goes down
  const ly = b - 2 * b * (1 - open);
  const k = Math.tan(e.lidTilt || 0) * side;     // inner = -side direction: y = ly + k * x (k > 0 lowers the inner end)
  pts = clipHalf(pts, p => ly + k * p.x - p.y);   // keep below the lid
  if(e.lower){ const by = -b + 2 * b * e.lower; pts = clipHalf(pts, p => p.y - by); }
  return pts;
}
/* Sutherland-Hodgman against f(p) >= 0 */
export function clipHalf(pts, f){
  const out = [];
  for(let i = 0; i < pts.length; i++){
    const p = pts[i], q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
    if(fp >= 0) out.push(p);
    if((fp >= 0) !== (fq >= 0)){ const t = fp / (fp - fq); out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); }
  }
  return out;
}

/* brow outline (head-local m, from the eye centre). tilt + = inner end lower; inner is toward x = 0 */
export function browOutline(brow, eye, side, n = 12){
  const half = eye.w * 0.52, thick = eye.h * (brow.thick || 0.12);
  const cy = eye.h / 2 + (brow.lift || 0) * eye.h + thick;
  const rz = (brow.tilt || 0) * side;             // + tilt: the inner end (toward the face centre, x * side < 0) goes down
  const c = Math.cos(rz), s = Math.sin(rz);
  const at = (t, off) => {
    const x = t * half, y = (brow.arch || 0) * eye.h * (1 - t * t) + off * (1 - 0.55 * t * t);
    return { x: x * c - y * s, y: cy + x * s + y * c };
  };
  const pts = [];
  for(let i = 0; i <= n; i++) pts.push(at(-1 + 2 * i / n, -thick / 2));
  for(let i = n; i >= 0; i--) pts.push(at(-1 + 2 * i / n, thick / 2));
  return pts;
}

/* mouth outlines (units of the mouth half width, y up, centred on the mouth centre), counter-clockwise */
function band(n, f, half, thick){
  const pts = [];
  for(let i = 0; i <= n; i++){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: f(t) - thick / 2 * (1 - 0.6 * t * t) }); }
  for(let i = n; i >= 0; i--){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: f(t) + thick / 2 * (1 - 0.6 * t * t) }); }
  return pts;
}
function filled(n, top, bottom, half){
  const pts = [];
  for(let i = 0; i <= n; i++){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: bottom(t) }); }
  for(let i = n; i >= 0; i--){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: top(t) }); }
  return pts;
}
export const FACE_MOUTH_SHAPES = Object.freeze({
  smile:     { open: false, pts: () => band(16, t => 0.26 * t * t - 0.12, 0.92, 0.16) },
  line:      { open: false, pts: () => band(10, t => -0.03 * t * t, 0.72, 0.15) },
  frown:     { open: false, pts: () => band(14, t => 0.20 * (1 - t * t) - 0.12, 0.70, 0.15) },
  openSmile: { open: true,  pts: () => filled(18, t => 0.14 - 0.06 * t * t, t => 0.14 - 0.78 * (1 - t * t) ** 0.8, 0.95) },
  o:         { open: true,  pts: () => { const p = []; for(let i = 0; i < 20; i++){ const a = 2 * Math.PI * i / 20; p.push({ x: 0.32 * Math.cos(a), y: -0.22 + 0.40 * Math.sin(a) }); } return p; } },
  openFrown: { open: true,  pts: () => filled(16, t => 0.14 * (1 - t * t) - 0.10, t => -0.10 - 0.42 * (1 - t * t) ** 0.7, 0.80) },
  teeth:     { open: true, teeth: true, pts: () => filled(16, t => 0.10 - 0.12 * t * t, t => -0.30 + 0.06 * t * t, 0.86) },
});

/* polygon area (counter-clockwise > 0); used by the tests */
export function polyArea(pts){
  return pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p.x * q.y - q.x * p.y; }, 0) / 2;
}
