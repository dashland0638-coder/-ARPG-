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

/* 基本 6 表情は表情差分の設定画(art/characters/_concept/expression-sheet-v1.png「共通表情基準 Ver.1.0」)の通り。
   派生の表情(設定画の「必要に応じて派生表情を追加可」)は DERIVED_EXPRESSIONS。苦痛 = 被弾の一瞬(ゲームが自動で出す) */
export const EXPRESSIONS = Object.freeze(['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination']);
export const DERIVED_EXPRESSIONS = Object.freeze(['pain']);
export const ALL_EXPRESSIONS = Object.freeze([...EXPRESSIONS, ...DERIVED_EXPRESSIONS]);
export const EXPRESSION_LABELS = Object.freeze({
  neutral: '通常', joy: '喜び', surprise: '驚き', anger: '怒り', sadness: '悲しみ', determination: '決意',
  pain: '苦痛',
});

/* 設定画の「主要パラメータ例」(目安値 −1.0〜+1.0)。左右共通の値。
   brow: 眉の上下(+ 上)、knit: 眉の寄せ(+ 寄せる)、lid: まぶた(+ 開く、− 閉じる・細める)、
   mouth: 口角(+ 上がる)、jaw: あご(+ 開く) */
export const EXPRESSION_PARAMS = Object.freeze({
  neutral:       { brow:  0.0, knit:  0.0, lid:  0.0, mouth:  0.0, jaw: 0.0 },
  joy:           { brow:  0.3, knit: -0.2, lid: -0.6, mouth:  0.8, jaw: 0.4 },
  surprise:      { brow:  0.8, knit: -0.3, lid:  0.8, mouth:  0.2, jaw: 0.8 },
  anger:         { brow: -0.6, knit:  0.8, lid:  0.2, mouth: -0.6, jaw: 0.7 },
  sadness:       { brow: -0.4, knit:  0.4, lid: -0.6, mouth: -0.5, jaw: 0.1 },
  determination: { brow: -0.3, knit:  0.6, lid: -0.2, mouth: -0.2, jaw: 0.2 },
  // 派生(設定画に無い。Agent の値): 被弾の一瞬。眉を寄せて目を強く細め、口角を下げて少し開く
  pain:          { brow: -0.2, knit:  0.7, lid: -0.7, mouth: -0.6, jaw: 0.3 },
});

/* パラメータ 1.0 あたりの骨の動き(顔の単位。左右の目の間隔 = 1)。設定画の値をそのまま骨へ移す変換の正本 */
export const PARAM_SCALE = Object.freeze({
  browY: 0.10,        // 眉の上下
  knitX: 0.05,        // 眉の寄せ: 内側へ
  knitRz: 0.22,       // 眉の寄せ: 内側の端が下がる(rad)
  lidOpen: 0.15,      // まぶたを開く(上まぶたの縦の拡大)
  lidClose: 0.60,     // まぶたを閉じる・細める(上まぶたの縦の縮小。目の半分より細めない上限は scaled で)
  mouthY: 0.10,       // 口角の上下
  mouthOut: 0.035,    // 口角が上がる時に外へ
  mouthIn: 0.02,      // 口角が下がる時に内へ
  jawRx: 0.30,        // あごを開く(rad)
});

function paramsToSpec(p){
  const S = PARAM_SCALE;
  return {
    brow:  { t: [-S.knitX * p.knit, S.browY * p.brow, 0], r: [0, 0, -S.knitRz * p.knit] },
    lid:   { s: [1, 1 + (p.lid >= 0 ? S.lidOpen : S.lidClose) * p.lid, 1] },
    mouth: { t: [p.mouth >= 0 ? S.mouthOut * p.mouth : S.mouthIn * p.mouth, S.mouthY * p.mouth, 0] },
    jaw:   { r: [S.jawRx * Math.max(0, p.jaw), 0, 0] },
  };
}
const SPEC = Object.freeze(Object.fromEntries(Object.entries(EXPRESSION_PARAMS).map(([k, p]) => [k, paramsToSpec(p)])));

/* 職ごとの強さ(性格)。1 = 表のまま。表情ごとの上書きは by に。キーはゲームの職(job)の id */
export const CLASS_EXPRESSION = Object.freeze({
  warrior:      { all: 1.00 },
  battleKnight: { all: 0.80, by: { joy: 0.75, surprise: 0.80 } },        // 重厚・防御的: 表情は控えめ
  rogue:        { all: 1.00, by: { joy: 1.10 } },                        // 軽快
  berserker:    { all: 1.20, by: { anger: 1.35, joy: 0.90 } },           // 荒々しい
  mage:         { all: 1.00, by: { joy: 1.15, anger: 0.85 } },           // 柔らかく親しみやすい
  archmage:     { all: 0.75, by: { surprise: 0.70 } },                   // 威厳: 崩れにくい
  archer:       { all: 1.00 },
  hawkEye:      { all: 0.85, by: { determination: 1.10 } },              // 精密・熟練: 決意(集中)は強く、ほかは控えめ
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

/* 表情 → 骨ごとの差分 { 骨: { t, r, s } }(純粋関数)。weight 0..1(1 を超える値は 1 で止める)、unit = 顔の単位(m) */
export function facePose(expr, { weight = 1, unit = 1, classKey = 'warrior' } = {}){
  const spec = SPEC[expr] || SPEC.neutral;
  const k = Math.max(0, Math.min(1, weight)) * expressionStrength(classKey, expr);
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
      if(!ALL_EXPRESSIONS.includes(expr)) return false;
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
