/* CHARACTER-REBUILD-006: 表情差分(板の顔: 本番の剣士 A・ハイブリッド C)

   本番の剣士の顔は、白目・黒目・光の 3 枚の板の目と、1 枚の板の口(陰影を受けない色)で描く。この顔では
   顔の骨よりも「板の形を替える」方が、アニメの表情として強く読める(B の顔の骨では差が小さかった:
   CHARACTER-REBUILD-005 Phase C)。表情は設定図 Ver.1.0(DEC-061)の 6 表情 + 被弾の苦痛。

   目: sy / sx = 白目の縦横の倍率、top = 上を削る(上まぶたが下りる: 縮めた分だけ板を下げ、下の縁は動かさない)、
       tilt = 内側の端を下げる角度(rad、負 = 内側が上がる: 悲しみ)、pupil = 黒目の倍率、
       closed = 'arc'(閉じた目「^ ^」) | 'down'(伏せた目「︶」) | 'squeeze'(ぎゅっと閉じた「> <」)
   口: 形の名前(下の MOUTH_SHAPES)。'base' = 元の微笑みの板のまま
   値は Agent の判断(設定図の絵: 喜び = 閉じた目と開いた笑顔、驚き = 丸い目と丸い口、怒り = つり目と開いた口、
   悲しみ = 伏せ目と下がった口角、決意 = 細めた目と結んだ口)。 */

export const PLATE_EXPRESSIONS = Object.freeze({
  neutral:       Object.freeze({ eye: Object.freeze({}), mouth: 'base' }),
  joy:           Object.freeze({ eye: Object.freeze({ closed: 'arc' }), mouth: 'openSmile' }),
  surprise:      Object.freeze({ eye: Object.freeze({ sx: 1.06, sy: 1.14, pupil: 0.72 }), mouth: 'o', mouthScale: 1.15,
                                 brow: Object.freeze({ lift: 0.22, tilt: -0.10, arch: 0.26 }) }),
  anger:         Object.freeze({ eye: Object.freeze({ sy: 0.66, top: true, tilt: 0.30, pupil: 0.86 }), mouth: 'openFrown', mouthScale: 1.25,
                                 brow: Object.freeze({ lift: 0.02, tilt: 0.46, arch: 0.00 }) }),
  sadness:       Object.freeze({ eye: Object.freeze({ sy: 0.58, top: true, tilt: -0.28, pupil: 0.95 }), mouth: 'frown',
                                 brow: Object.freeze({ lift: 0.12, tilt: -0.40, arch: 0.06 }) }),
  determination: Object.freeze({ eye: Object.freeze({ sy: 0.78, top: true, tilt: 0.14 }), mouth: 'line',
                                 brow: Object.freeze({ lift: 0.06, tilt: 0.24, arch: 0.04 }) }),
  pain:          Object.freeze({ eye: Object.freeze({ closed: 'squeeze' }), mouth: 'grimace', mouthScale: 1.1,
                                 brow: Object.freeze({ lift: 0.10, tilt: -0.36, arch: 0.00 }) }),
});

/* 眉(本番の顔は通常は眉を描かない: 帽子のつばの下。表情の時だけ出す)。白目の高さ h・幅 w の単位:
   lift = 白目の上の縁から眉の中心までの高さ(h の倍)、tilt = 内側の端を下げる角度(rad、負 = 内側が上がる)、
   arch = 弓なりの高さ(h の倍)。返り値は白目の中心からの輪郭(反時計回り) */
export function plateBrowOutline(spec, side, w, h){
  const b = spec || {};
  const half = w * 0.50, thick = h * 0.13, n = 10;
  const cy = h / 2 + (0.10 + (b.lift || 0)) * h;
  const rz = (b.tilt || 0) * (side < 0 ? -1 : 1);
  const cos = Math.cos(rz), sin = Math.sin(rz);
  const pts = [];
  const at = (t, off) => {
    const x = t * half, y = (b.arch || 0) * h * (1 - t * t) + off * (1 - 0.45 * t * t);
    return { x: x * cos - y * sin, y: cy + x * sin + y * cos };
  };
  for(let i = 0; i <= n; i++) pts.push(at(-1 + 2 * i / n, -thick / 2));
  for(let i = n; i >= 0; i--) pts.push(at(-1 + 2 * i / n, thick / 2));
  return pts;
}

/* 口の輪郭(反時計回りの {x, y}、口の幅の半分 = 1 の単位)。元の微笑みの板と同じ中心・同じ面に置く */
function arcBand(n, f, half, thick){
  const pts = [];
  for(let i = 0; i <= n; i++){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: f(t) - thick / 2 }); }
  for(let i = n; i >= 0; i--){ const t = -1 + 2 * i / n; pts.push({ x: t * half * 0.94, y: f(t) + thick / 2 }); }
  return pts;
}
function filled(n, top, bottom, half){
  const pts = [];
  for(let i = 0; i <= n; i++){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: bottom(t) }); }
  for(let i = n; i >= 0; i--){ const t = -1 + 2 * i / n; pts.push({ x: t * half, y: top(t) }); }
  return pts;
}
export const MOUTH_SHAPES = Object.freeze({
  // 開いた笑顔(D の形): 上の縁はほぼ平ら、下は深い弧
  openSmile: () => filled(12, t => 0.10 - 0.06 * t * t, t => 0.10 - 0.62 * (1 - t * t) ** 0.8, 0.82),
  // 丸い口
  o: () => { const p = []; for(let i = 0; i < 16; i++){ const a = 2 * Math.PI * i / 16; p.push({ x: 0.30 * Math.cos(a), y: -0.18 + 0.38 * Math.sin(a) }); } return p; },
  // 開いた「へ」の字(怒り): 上の縁は山なり、口角が下がる
  openFrown: () => filled(12, t => 0.12 * (1 - t * t) - 0.10, t => -0.10 - 0.36 * (1 - t * t) ** 0.7, 0.72),
  // 下がった口角(悲しみ)
  frown: () => arcBand(10, t => 0.16 * (1 - t * t) - 0.12, 0.62, 0.11),
  // 結んだ口(決意)
  line: () => arcBand(8, t => -0.02 * t * t, 0.62, 0.10),
  // 歯を食いしばる(苦痛): 横長の開いた口、口角が下がる
  grimace: () => filled(12, t => 0.02 - 0.10 * t * t, t => -0.20 + 0.02 * t * t - 0.06 * (1 - t * t), 0.80),
});

/* 閉じた目の線(白目の幅の半分 = 1 の単位) */
export const CLOSED_EYE_SHAPES = Object.freeze({
  arc:     () => arcBand(12, t => 0.42 * (1 - t * t), 0.92, 0.16),        // ^
  down:    () => arcBand(12, t => -0.30 * (1 - t * t), 0.90, 0.15),       // ︶
  squeeze: () => [{ x: -0.72, y: -0.05 }, { x: -0.9, y: -0.42 }, { x: 0.55, y: -0.12 }, { x: 0.55, y: 0.02 }, { x: -0.9, y: 0.32 }],   // > (内側が先)
});

/* 目の板の変換(純粋関数): 白目の中心から見た位置・倍率・回転。side: -1 = 左の目(x < 0)、+1 = 右 */
export function plateEyeTransform(spec, side, h){
  const e = spec || {};
  const sy = e.sy || 1, sx = e.sx || 1;
  const dy = e.top ? -(1 - sy) * h / 2 : 0;          // 上の縁だけが下りる(下の縁は元の高さ)
  const rz = (e.tilt || 0) * (side < 0 ? -1 : 1);    // 内側の端を下げる: 左の目は時計回り
  return { sx, sy, dy, rz, pupil: e.pupil || 1, closed: e.closed || null };
}
