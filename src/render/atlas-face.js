/* CHARACTER-REBUILD-010: the painted face of the next-generation swordsman (review model E).
   The GLB carries the face as its own skinned mesh whose material maps one image of 3 x 3 expressions
   (tools/blender/nextgen/facepaint.py); the mesh's UV lies on the first tile. Changing the expression only moves the
   texture's offset: no canvas, no upload.

   createAtlasFace(mesh) -> { kind: 'texture', cur, blinking, set(expr, opts) -> bool, dispose() }
     . the same interface as createFaceTexture (render/face-texture.js), so the expression rules of the game drive it
     . the material and its texture object are cloned per figure (the image and its GPU upload stay shared)
     . a blink (the closed-eyes tile, 0.12 s every 2.5-5 s) runs from the mesh's own render: a figure that is not
       drawn does no work */
import { ATLAS_FACE_EXPRESSIONS, ATLAS_FACE_COLS, atlasFaceOffset } from '../core/atlas-face-spec.js';

/* the closed-eyes tile carries the neutral brows and mouth, so only the neutral face blinks (any other would lose its
   mouth and brows for the blink) */
const BLINKS = new Set(['neutral']);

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
  function show(name){
    const [x, y] = atlasFaceOffset(name);
    map.offset.set(x, y);
  }
  const gap = () => 2500 + Math.random() * 2500;
  mesh.onBeforeRender = () => {
    if(disposed) return;
    const now = performance.now();
    if(blinking){
      if(now >= blinkEnd){ blinking = false; nextBlink = now + gap(); show(cur); }
      return;
    }
    if(!nextBlink || now - nextBlink > 2000){ nextBlink = now + gap(); return; }
    if(now < nextBlink) return;
    const off = typeof document !== 'undefined' && document.documentElement.dataset.faceBlink === 'off';   // for captures
    if(!off && now > holdUntil && BLINKS.has(cur)){ blinking = true; blinkEnd = now + 120; show('closed'); }
    else nextBlink = now + gap();
  };
  function set(expr, opts){
    if(!ATLAS_FACE_EXPRESSIONS.includes(expr)) return false;
    if(opts && opts.instant){ holdUntil = performance.now() + 2000; blinking = false; }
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
