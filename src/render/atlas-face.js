/* CHARACTER-REBUILD-010: the painted face of the next-generation swordsman (review model E).
   The GLB carries the face as its own skinned mesh whose material maps one image of 3 x 3 expressions
   (tools/blender/nextgen/facepaint.py); the mesh's UV lies on the first tile. Changing the expression only moves the
   texture's offset: no canvas, no upload.

   createAtlasFace(mesh) -> { kind: 'texture', cur, blinking, set(expr, opts) -> bool, dispose() }
     . the same interface as createFaceTexture (render/face-texture.js), so the expression rules of the game drive it
     . the material and its texture object are cloned per figure (the image and its GPU upload stay shared)
     . a modelled face (CHARACTER-FACE-REBUILD-001, tools/blender/nextgen/facesculpt.py) also carries a shape for every
       expression (morph targets): lids over the eyeballs, lips. The shape follows the tile within SHAPE_MS, and a blink
       closes the lids and changes the picture half way down. A face without shapes works as before
     . a blink (the closed-eyes tile, 0.12 s every 2.5-5 s) runs from the mesh's own render: a figure that is not
       drawn does no work */
import { ATLAS_FACE_EXPRESSIONS, ATLAS_FACE_COLS, atlasFaceOffset } from '../core/atlas-face-spec.js';

/* the closed-eyes tile carries the neutral brows and mouth, so only the neutral face blinks (any other would lose its
   mouth and brows for the blink) */
const BLINKS = new Set(['neutral']);

const SHAPE_MS = 90;
/* how far the lids are shut, t ms into a blink: down in 60, shut for 40, up in 90 */
export const BLINK_SHAPE_MS = 190;
export function blinkAmount(t){
  if(t <= 0 || t >= BLINK_SHAPE_MS) return 0;
  const k = t < 60 ? t / 60 : t < 100 ? 1 : (BLINK_SHAPE_MS - t) / 90;
  return k * k * (3 - 2 * k);
}

export function createAtlasFace(mesh){
  const src = mesh.material;
  if(!src || !src.map) throw new Error('the face material has no texture');
  const mat = src.clone();
  mat.userData = {};                       // the shading hook of the game is attached to the clone, not copied
  const map = src.map.clone();             // same Source: three uploads the image once
  map.repeat.set(1, 1);
  mat.map = map;
  mesh.material = mat;
  let cur = null, blinking = false, nextBlink = 0, blinkEnd = 0, holdUntil = 0, disposed = false;
  const slots = mesh.morphTargetDictionary, weights = mesh.morphTargetInfluences;
  const shaped = !!(slots && weights && slots.closed !== undefined);
  let from = null, fromAt = 0, want = null, blinkAt = 0, shut = false;
  function reshape(now){
    const k = Math.min(1, (now - fromAt) / SHAPE_MS), e = k * (2 - k);
    for(let i = 0; i < weights.length; i++) weights[i] = from[i] + ((i === want ? 1 : 0) - from[i]) * e;
    if(!blinking) return;
    let b = blinkAmount(now - blinkAt);
    if(!shut && now - blinkAt >= 60){ b = 1; shut = true; blinkEnd = Math.max(blinkEnd, now + 1); }   // at a low frame rate too, one frame shows the lids shut
    weights[slots.closed] = Math.max(weights[slots.closed], b);
    show(b > .5 ? 'closed' : cur);   // the closed picture has its brows drawn for the lowered lid
  }
  function aim(name, now){
    from = weights.slice(); fromAt = now;
    want = slots[name] === undefined ? -1 : slots[name];
  }
  function show(name){
    const [x, y] = atlasFaceOffset(name);
    map.offset.set(x, y);
  }
  const gap = () => 2500 + Math.random() * 2500;
  mesh.onBeforeRender = () => {
    if(disposed) return;
    const now = performance.now();
    if(shaped) reshape(now);
    if(blinking){
      if(now >= blinkEnd){ blinking = false; nextBlink = now + gap(); show(cur); }
      return;
    }
    if(!nextBlink || now - nextBlink > 2000){ nextBlink = now + gap(); return; }
    if(now < nextBlink) return;
    const off = typeof document !== 'undefined' && document.documentElement.dataset.faceBlink === 'off';   // for captures
    if(!off && now > holdUntil && BLINKS.has(cur)){ blinking = true; shut = false; blinkAt = now; blinkEnd = now + (shaped ? BLINK_SHAPE_MS : 120); if(!shaped) show('closed'); }
    else nextBlink = now + gap();
  };
  function set(expr, opts){
    if(!ATLAS_FACE_EXPRESSIONS.includes(expr)) return false;
    if(opts && opts.instant){ holdUntil = performance.now() + 2000; blinking = false; }
    const snap = cur === null || !!(opts && opts.instant);
    if(shaped && (snap || expr !== cur)){
      aim(expr, performance.now());
      if(snap){ fromAt = -SHAPE_MS; reshape(performance.now()); }
    }
    cur = expr;
    if(!blinking || !BLINKS.has(expr)){ blinking = false; show(expr); }
    return true;
  }
  set('neutral');
  return {
    kind: 'texture', set, cols: ATLAS_FACE_COLS,
    get cur(){ return cur; },
    get blinking(){ return blinking; },
    dispose(){ disposed = true; mesh.onBeforeRender = () => {}; map.dispose(); mat.dispose(); },
  };
}
