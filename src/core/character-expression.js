/* CHARACTER-REBUILD-005 Phase C: 全職業共通の表情(顔の骨)。
   顔の骨は頭の骨の子で、全職業で同じ名前・同じ意味(SF-Humanoid-L1 の任意の追加。無い GLB はこれまで通り)。
     browL/R  眉(上下・内側の傾き)     lidL/R  上まぶた(目の上半分を縦に詰める = 細める・見開く)
     mouthL/R 口角(上下・左右)         jaw     下唇〜顎(開く)
   値は「顔の単位」(左右の目の中心の間隔)で持つ。顔の大きさの違う職でも同じ表を使う。
   x の移動は「外向き」が正(左右で鏡写し)、z の回転は「眉の内側が上がる」が正(左右で鏡写し)。
   座標は three(+Y 上、+Z 前、+X キャラクターの右)。L = キャラクターの左 = −X。
   形は変えない: 骨は顔の部品を少し動かすだけで、頭の形・輪郭・目の位置の休めの値は GLB のまま。 */

import { RIG_FACE_BONES } from './character-rig.js';

export const FACE_BONES = RIG_FACE_BONES;
export const FACE_BONE_PARENT = 'head';

export const EXPRESSIONS = Object.freeze(['neutral', 'smile', 'serious', 'anger', 'surprise', 'pain']);
export const EXPRESSION_LABELS = Object.freeze({
  neutral: '通常', smile: '微笑み', serious: '真剣', anger: '怒り', surprise: '驚き', pain: '苦痛',
});

/* 片側(L)の値。t = 移動(顔の単位。x は外向き)、r = 回転(rad。x: 顎は正で開く、z: 眉は正で内側が上がる)、
   s = 拡大(1 = そのまま。上まぶたの y が 1 未満で細める) */
const SPEC = Object.freeze({
  neutral: {},
  smile: {
    brow:  { t: [0, 0.035, 0], r: [0, 0, 0.06] },
    lid:   { s: [1, 0.74, 1] },
    mouth: { t: [0.035, 0.050, -0.010] },
    jaw:   { r: [0.025, 0, 0] },
  },
  serious: {
    brow:  { t: [0, -0.035, 0], r: [0, 0, -0.10] },
    lid:   { s: [1, 0.80, 1] },          // 前髪で眉が隠れる職でも読めるよう、目と口で作る
    mouth: { t: [-0.020, -0.020, 0] },
  },
  anger: {
    brow:  { t: [0, -0.070, 0.008], r: [0, 0, -0.26] },
    lid:   { s: [1, 0.68, 1] },
    mouth: { t: [-0.030, -0.050, 0] },
    jaw:   { r: [0.05, 0, 0] },
  },
  surprise: {
    brow:  { t: [0, 0.100, 0], r: [0, 0, 0.05] },
    lid:   { s: [1, 1.12, 1] },
    mouth: { t: [-0.030, -0.010, 0] },
    jaw:   { r: [0.20, 0, 0] },
  },
  pain: {
    brow:  { t: [0, 0.020, 0], r: [0, 0, 0.30] },
    lid:   { s: [1, 0.55, 1] },
    mouth: { t: [0.030, -0.040, 0] },
    jaw:   { r: [0.09, 0, 0] },
  },
});

/* 職ごとの強さ(性格)。1 = 表のまま。表情ごとの上書きは by に。キーはゲームの職(job)の id */
export const CLASS_EXPRESSION = Object.freeze({
  warrior:      { all: 1.00 },
  battleKnight: { all: 0.80, by: { smile: 0.75, surprise: 0.80 } },   // 重厚・防御的: 表情は控えめ
  rogue:        { all: 1.00, by: { smile: 1.10 } },                   // 軽快
  berserker:    { all: 1.20, by: { anger: 1.35, smile: 0.90 } },      // 荒々しい
  mage:         { all: 1.00, by: { smile: 1.15, anger: 0.85 } },      // 柔らかく親しみやすい
  archmage:     { all: 0.75, by: { surprise: 0.70 } },                // 威厳: 崩れにくい
  archer:       { all: 1.00 },
  hawkEye:      { all: 0.85, by: { serious: 1.10 } },                 // 精密・熟練: 集中は強く、ほかは控えめ
});

export function expressionStrength(classKey, expr){
  const c = CLASS_EXPRESSION[classKey] || { all: 1 };
  return (c.by && c.by[expr] != null) ? c.by[expr] : c.all;
}

const ZERO = Object.freeze({ t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] });

function scaled(part, k, unit, side){
  if(!part) return ZERO;
  const t = part.t || [0, 0, 0], r = part.r || [0, 0, 0], s = part.s || [1, 1, 1];
  const m = side === 'L' ? -1 : (side === 'R' ? 1 : 1);   // 外向き: 左は −X
  const rz = side === 'R' ? -1 : 1;                        // 眉の内側: 右は回転を逆に
  const z = (v) => v + 0;   // −0 → 0
  return {
    t: [z(t[0] * k * unit * (side ? m : 1)), z(t[1] * k * unit), z(t[2] * k * unit)],
    r: [z(r[0] * k), z(r[1] * k * (side ? rz : 1)), z(r[2] * k * (side ? rz : 1))],
    s: [1 + (s[0] - 1) * k, Math.max(0.5, 1 + (s[1] - 1) * k), 1 + (s[2] - 1) * k],   // 目は半分より細めない
  };
}

/* 表情 → 骨ごとの差分 { 骨: { t, r, s } }(純粋関数)。weight 0..1、unit = 顔の単位(m) */
export function facePose(expr, { weight = 1, unit = 1, classKey = 'warrior' } = {}){
  const spec = SPEC[expr] || SPEC.neutral;
  const k = Math.max(0, Math.min(1.5, weight)) * expressionStrength(classKey, expr);
  return {
    browL: scaled(spec.brow, k, unit, 'L'), browR: scaled(spec.brow, k, unit, 'R'),
    lidL: scaled(spec.lid, k, unit, 'L'),   lidR: scaled(spec.lid, k, unit, 'R'),
    mouthL: scaled(spec.mouth, k, unit, 'L'), mouthR: scaled(spec.mouth, k, unit, 'R'),
    jaw: scaled(spec.jaw, k, unit, null),
  };
}

/* 2 つの差分の間(遷移用。純粋関数) */
export function blendFacePose(a, b, k){
  const out = {};
  const lerp = (x, y) => x * (1 - k) + y * k;   // 両端で元の値そのもの
  for(const n of FACE_BONES){
    const p = a[n] || ZERO, q = b[n] || ZERO;
    out[n] = {
      t: [lerp(p.t[0], q.t[0]), lerp(p.t[1], q.t[1]), lerp(p.t[2], q.t[2])],
      r: [lerp(p.r[0], q.r[0]), lerp(p.r[1], q.r[1]), lerp(p.r[2], q.r[2])],
      s: [lerp(p.s[0], q.s[0]), lerp(p.s[1], q.s[1]), lerp(p.s[2], q.s[2])],
    };
  }
  return out;
}

/* 表情の遷移(時間で追う)。set() で目標を変え、step(dt) で今の差分を返す。
   hold: 一時的な表情(被弾の苦痛など)を秒数だけ出して元へ戻す */
export const EXPRESSION_BLEND_TIME = 0.14;   // 秒。ちらつかず、間延びもしない速さ
export function createExpressionState(classKey = 'warrior', unit = 1){
  const st = {
    classKey, unit, base: 'neutral', cur: 'neutral', target: 'neutral', k: 1, hold: 0,
    from: facePose('neutral', { unit, classKey }), pose: facePose('neutral', { unit, classKey }),
    set(expr, { hold = 0 } = {}){
      if(!EXPRESSIONS.includes(expr)) return false;
      if(hold > 0){ st.hold = hold; } else { st.base = expr; if(st.hold > 0) return true; }
      if(expr === st.target) return true;
      st.from = st.pose; st.target = expr; st.k = 0;
      return true;
    },
    step(dt){
      if(st.hold > 0){
        st.hold -= dt;
        if(st.hold <= 0){ st.hold = 0; st.from = st.pose; st.target = st.base; st.k = 0; }
      }
      st.k = Math.min(1, st.k + dt / EXPRESSION_BLEND_TIME);
      const e = st.k * st.k * (3 - 2 * st.k);
      st.pose = blendFacePose(st.from, facePose(st.target, { unit: st.unit, classKey: st.classKey }), e);
      st.cur = st.k >= 1 ? st.target : st.cur;
      return st.pose;
    },
  };
  return st;
}
