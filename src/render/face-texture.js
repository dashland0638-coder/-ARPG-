/* CHARACTER-REBUILD-007: the face texture driver (model D). Draws the eyes, brows, mouth and blush of one expression
   into a canvas over the skin colour, and puts it on the head material as its map (the head mesh carries a front planar
   UV over FACE_UV_REGION, so the drawing lies on the face surface itself: no plates in front of or behind the face).

   drawFaceTexture(ctx, classKey, expr)      pure canvas drawing (also used to export the expression atlas)
   createFaceTexture({ head, classKey })     -> { texture, set(expr) -> bool, cur, blinking, redraws, dispose() }
     . swaps the head's material for a clone with map = the canvas (colour white: the skin is in the texture)
     . set(expr) redraws only when the expression changes (one 512 px upload); a blink (closed eyes, 0.12 s every
       2.5-5 s) runs while the eyes are open, and pauses for 2 s after an instant set (the expression sheet).
       The blink is driven by the head's render (onBeforeRender): nothing runs while the figure is not drawn (008) */
import * as THREE from 'three';
import {
  FACE_TEXTURE_W, FACE_TEXTURE_H, FACE_TEXTURE_TABLE, FACE_TEXTURE_CLASSES, FACE_MOUTH_SHAPES, FACE_PX_PER_M,
  faceUvToPx, eyeOutline, browOutline, faceExpressionFor,
} from '../core/face-texture-spec.js';

function path(ctx, pts){
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
}
/* head-local offsets from a centre -> canvas px */
const toPx = (c, pts) => pts.map(p => faceUvToPx(c.x + p.x, c.y + p.y));

function drawEye(ctx, F, spec, side){
  const E = F.eye, C = F.colors;
  const c = { x: side * E.cx, y: E.cy };
  const k = FACE_PX_PER_M;
  const ctr = faceUvToPx(c.x, c.y);
  const e = spec.eye || {};
  if(e.closed){
    ctx.save();
    ctx.strokeStyle = C.line; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = E.h * 0.085 * k;
    const a = E.w / 2 * k * 0.92;
    ctx.beginPath();
    if(e.closed === 'arc'){          // ^ : an arch
      for(let i = 0; i <= 16; i++){ const t = -1 + i / 8; ctx[i ? 'lineTo' : 'moveTo'](ctr.x + t * a, ctr.y + E.h * k * (0.02 - 0.24 * (1 - t * t))); }
    } else if(e.closed === 'down'){  // gently closed: a low curve with a lash at the outer end
      for(let i = 0; i <= 16; i++){ const t = -1 + i / 8; ctx[i ? 'lineTo' : 'moveTo'](ctr.x + t * a, ctr.y + E.h * k * (0.10 + 0.12 * (1 - t * t))); }
    } else {                          // > < : the point toward the face centre
      const tip = { x: ctr.x - side * a * 0.75, y: ctr.y + E.h * k * 0.04 };
      ctx.moveTo(ctr.x + side * a * 0.8, ctr.y - E.h * k * 0.26);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(ctr.x + side * a * 0.8, ctr.y + E.h * k * 0.32);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  const ol = eyeOutline(e, E, side);
  if(ol.length < 3) return;
  const px = toPx(c, ol);
  ctx.save();
  path(ctx, px);
  ctx.fillStyle = C.white; ctx.fill();
  ctx.clip();
  // iris (large and dark, the legacy face's look), pupil, highlights
  const s = (e.scale || 1);
  const is = s * (e.iris || 1) * (E.irisScale || 1);
  const ir = { w: E.w * 0.60 * is, h: E.h * 0.74 * is };
  const ic = { x: ctr.x - side * E.w * 0.02 * k, y: ctr.y + ((e.irisDy || 0) + 0.04) * E.h * k };
  const g = ctx.createLinearGradient(0, ic.y - ir.h / 2 * k, 0, ic.y + ir.h / 2 * k);
  g.addColorStop(0, C.pupil); g.addColorStop(0.55, C.iris); g.addColorStop(1, C.irisLight);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(ic.x, ic.y, ir.w / 2 * k, ir.h / 2 * k, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = C.pupil;
  ctx.beginPath(); ctx.ellipse(ic.x, ic.y + ir.h * 0.04 * k, ir.w * 0.24 * k, ir.h * 0.27 * k, 0, 0, 2 * Math.PI); ctx.fill();
  // the shadow of the upper lid on the white
  const sh = ctx.createLinearGradient(0, ctr.y - E.h / 2 * s * k, 0, ctr.y);
  sh.addColorStop(0, 'rgba(90,60,50,0.35)'); sh.addColorStop(1, 'rgba(90,60,50,0)');
  ctx.fillStyle = sh; ctx.fillRect(ctr.x - E.w * k, ctr.y - E.h * k, E.w * 2 * k, E.h * k);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(ic.x + side * ir.w * 0.20 * k, ic.y - ir.h * 0.22 * k, ir.w * 0.17 * k, ir.h * 0.15 * k, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ic.x - side * ir.w * 0.18 * k, ic.y + ir.h * 0.22 * k, ir.w * 0.08 * k, ir.h * 0.07 * k, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.restore();
  // upper lid line: the upper half of the visible outline, thick in the middle, with a lash at the outer corner
  const top = [];
  for(let i = 0; i < ol.length; i++){ if(ol[i].y >= -0.05 * E.h) top.push({ ...ol[i], i }); }
  top.sort((p, q) => p.x - q.x);
  if(top.length > 1){
    ctx.save();
    ctx.strokeStyle = C.line; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = E.h * 0.075 * k;
    ctx.beginPath();
    toPx(c, top).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
    const outer = side > 0 ? top[top.length - 1] : top[0];
    const o = faceUvToPx(c.x + outer.x, c.y + outer.y);
    ctx.lineWidth = E.h * 0.05 * k;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + side * E.w * 0.10 * k, o.y - E.h * 0.06 * k); ctx.stroke();
    ctx.restore();
  }
  // lower lid: a short light line under the middle
  ctx.save();
  ctx.strokeStyle = 'rgba(120,70,60,0.55)'; ctx.lineWidth = E.h * 0.025 * k; ctx.lineCap = 'round';
  const bot = ol.filter(p => p.y < -0.25 * E.h && Math.abs(p.x) < E.w * 0.32).sort((p, q) => p.x - q.x);
  if(bot.length > 1){ ctx.beginPath(); toPx(c, bot).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
  ctx.restore();
}

function drawBrow(ctx, F, brow, side){
  if(!brow) return;
  const E = F.eye;
  ctx.save();
  path(ctx, toPx({ x: side * E.cx, y: E.cy }, browOutline(brow, E, side)));
  ctx.fillStyle = F.colors.brow; ctx.fill();
  ctx.restore();
}

function drawMouth(ctx, F, spec){
  const M = F.mouth, C = F.colors;
  const sh = FACE_MOUTH_SHAPES[spec.mouth] || FACE_MOUTH_SHAPES.smile;
  const k = M.half * (spec.mouthScale || 1);
  const px = sh.pts().map(p => faceUvToPx(p.x * k, M.cy + p.y * k));
  ctx.save();
  path(ctx, px);
  if(!sh.open){ ctx.fillStyle = C.mouth; ctx.fill(); ctx.restore(); return; }
  ctx.fillStyle = C.mouthIn; ctx.fill();
  ctx.clip();
  const b = px.reduce((a, p) => ({ x0: Math.min(a.x0, p.x), x1: Math.max(a.x1, p.x), y0: Math.min(a.y0, p.y), y1: Math.max(a.y1, p.y) }),
    { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  if(sh.teeth){
    ctx.fillStyle = C.teeth; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.strokeStyle = 'rgba(110,60,55,0.85)'; ctx.lineWidth = Math.max(1.5, (b.y1 - b.y0) * 0.10);
    ctx.beginPath(); ctx.moveTo(b.x0, (b.y0 + b.y1) / 2); ctx.lineTo(b.x1, (b.y0 + b.y1) / 2);
    for(let i = 1; i < 5; i++){ const x = b.x0 + (b.x1 - b.x0) * i / 5; ctx.moveTo(x, b.y0); ctx.lineTo(x, b.y1); }
    ctx.stroke();
  } else {
    ctx.fillStyle = C.tongue;
    ctx.beginPath(); ctx.ellipse((b.x0 + b.x1) / 2, b.y1, (b.x1 - b.x0) * 0.34, (b.y1 - b.y0) * 0.42, 0, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.restore();
  ctx.save();
  path(ctx, px);
  ctx.strokeStyle = C.mouth; ctx.lineWidth = Math.max(1.5, M.half * (sh.teeth ? 0.16 : 0.10) * FACE_PX_PER_M); ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawBlush(ctx, F, a){
  if(!(a > 0)) return;
  const E = F.eye, k = FACE_PX_PER_M;
  [-1, 1].forEach(side => {
    const c = faceUvToPx(side * (E.cx + E.w * 0.08), E.cy - E.h * 0.78);
    const r = E.w * 0.55 * k;
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    g.addColorStop(0, hexA(F.colors.blush, 0.8 * a)); g.addColorStop(1, hexA(F.colors.blush, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.55, 0, 0, 2 * Math.PI); ctx.fill();
  });
}
function hexA(hex, a){
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

/* draw one expression of one class into ctx (FACE_TEXTURE_W x FACE_TEXTURE_H at the current transform) */
export function drawFaceTexture(ctx, classKey, expr, opts = {}){
  const F = FACE_TEXTURE_CLASSES[classKey];
  const spec = faceExpressionFor(classKey, expr);   // the table + the class's own eyes / brows / mouth / strength (008)
  ctx.fillStyle = F.colors.skin;
  ctx.fillRect(0, 0, FACE_TEXTURE_W, FACE_TEXTURE_H);
  drawBlush(ctx, F, spec.blush);
  const eyeSpec = opts.blink && !spec.eye.closed ? { ...spec, eye: { closed: 'down' } } : spec;
  [-1, 1].forEach(side => { drawEye(ctx, F, eyeSpec, side); drawBrow(ctx, F, spec.brow, side); });
  drawMouth(ctx, F, spec);
}

/* how much a mip level of width w is pulled back to the skin colour (0 = not at all). From 64 px down: the face is then
   under about 30 px on screen, where the drawn features only darken the skin */
export function mipFade(w){ return w >= 128 ? 0 : w >= 64 ? 0.2 : w >= 32 ? 0.45 : 0.7; }

export function createFaceTexture({ head, classKey = 'warrior' }){
  if(!head || !FACE_TEXTURE_CLASSES[classKey] || !head.geometry.getAttribute('uv')) return null;
  const canvas = document.createElement('canvas');
  canvas.width = FACE_TEXTURE_W; canvas.height = FACE_TEXTURE_H;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.flipY = false;   // glTF UV: v = 0 at the top of the image (the head GLB's UV), i.e. the canvas's first row
  const oldMat = head.material;
  const mat = oldMat.clone();
  // Material.clone() does not carry the game's character shading hook (onBeforeCompile / its cache key): keep them,
  // or the face is lit by plain MeshStandard and turns grey next to the rest of the figure
  mat.onBeforeCompile = oldMat.onBeforeCompile;
  mat.customProgramCacheKey = oldMat.customProgramCacheKey;
  mat.color = new THREE.Color(0xffffff);
  mat.map = texture;
  mat.needsUpdate = true;
  head.material = mat;
  let cur = null, blinking = false, holdUntil = 0, disposed = false, nextBlink = 0, blinkEnd = 0;
  // own mip chain: each level is the level above halved, and the small levels (the face a few px tall: the game
  // camera) fade the eyes / brows / mouth toward the skin, so the far face does not turn grey from averaging the dark
  // eyes into it (GPU-made mipmaps did). Sizes are floor(w / 2^i) down to 1 x 1 (a complete chain)
  const mips = [canvas];
  for(let w = FACE_TEXTURE_W, h = FACE_TEXTURE_H; w > 1 || h > 1;){
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    const c = document.createElement('canvas'); c.width = w; c.height = h; mips.push(c);
  }
  texture.mipmaps = mips;
  texture.generateMipmaps = false;
  const skin = FACE_TEXTURE_CLASSES[classKey].colors.skin;
  function buildMips(){
    for(let i = 1; i < mips.length; i++){
      const c = mips[i], g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(mips[i - 1], 0, 0, c.width, c.height);
      const fade = mipFade(c.width);
      if(fade > 0){ g.globalAlpha = fade; g.fillStyle = skin; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1; }
    }
  }
  let redraws = 0;
  function draw(){ drawFaceTexture(ctx, classKey, cur, { blink: blinking }); buildMips(); texture.needsUpdate = true; redraws++; }
  // blink: driven by the head's own render (onBeforeRender), not by a timer. A figure that is not drawn (hidden,
  // off screen, never added to a scene, already thrown away) does no work and holds no timer; it resumes when it is
  // drawn again, and one head has exactly one driver (CHARACTER-REBUILD-008)
  const blinkGap = () => 2500 + Math.random() * 2500;
  const prevBeforeRender = head.onBeforeRender;
  function onBeforeRender(){
    if(disposed) return;
    const now = performance.now();
    if(blinking){
      if(now >= blinkEnd){ blinking = false; nextBlink = now + blinkGap(); draw(); }
      return;
    }
    if(!nextBlink || now - nextBlink > 2000){ nextBlink = now + blinkGap(); return; }   // first draw / long unseen: wait a fresh gap
    if(now < nextBlink) return;
    const spec = cur ? faceExpressionFor(classKey, cur) : null;
    const off = typeof document !== 'undefined' && document.documentElement.dataset.faceBlink === 'off';   // 撮影用
    if(spec && !spec.eye.closed && !off && now > holdUntil){ blinking = true; blinkEnd = now + 120; draw(); }
    else nextBlink = now + blinkGap();
  }
  head.onBeforeRender = function(...a){ onBeforeRender(); if(prevBeforeRender) prevBeforeRender.apply(this, a); };
  function set(expr, opts){
    if(!FACE_TEXTURE_TABLE[expr]) return false;
    if(opts && opts.instant){ holdUntil = performance.now() + 2000; if(blinking){ blinking = false; cur = null; } }
    if(expr === cur) return true;
    cur = expr; draw();
    return true;
  }
  set('neutral');
  return {
    texture, set, kind: 'texture',
    get cur(){ return cur; },
    get blinking(){ return blinking; },
    get redraws(){ return redraws; },
    dispose(){
      if(disposed) return;
      disposed = true;
      head.onBeforeRender = prevBeforeRender;
      head.material = oldMat; mat.dispose(); texture.dispose();
      mips.length = 0;
    },
  };
}
