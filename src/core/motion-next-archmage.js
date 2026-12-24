/* CHARACTER-REBUILD-NEXT 魔導士(魔法使いの上位職): 新しい魔導士の動きの表。three / state に依存しない。
   仕組みはほかの職と同じ(core/motion-next.js・render/motion-next.js の gripBook)。杖は持たない。閉じた本を右腰に下げ、
   戦う時は右手で取り上げて左手に渡し、開く。左手の本は動かず、頁だけがめくれ、右の素手が術を放つ。体はほとんど動かさない(熟練の所作)。
   見た目だけ: 魔弾の出る時刻・位置・威力・間隔、移動の速さは今のまま。型の長さ(dur)も今の型と同じ。
   座標: +Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手。本を持つ手)。gp / hand は腰の位置を原点にした、体の向きのままの座標系(m)。
     wep = [本の縦(背に沿った上) 3, 本の開く向き(背から小口。開いた時は頁の面の向き) 3] */
import { AGILE, BODY } from './motion-next.js';
import { MAGE_ARM, MAGE_ATTACK_STEP, MAGE_REST, mageClipName, mageSwingClip } from './motion-next-mage.js';

export const ARCHMAGE_ARM = Object.freeze(Object.assign({}, MAGE_ARM, { wristMax: 1.25 }));   // 手のひらを相手へ向けるため、手首は深く返す
/* 本の片側(m)。tools/blender/nextgen/archmage.py BOOK と同じ値。lift = 開いた時に頁が背から上がる高さ、open = 片側の開く角(rad) */
export const BOOK = Object.freeze({ w: 0.262, h: 0.366, t: 0.050, lift: 0.046, open: 1.36 });

/* 魔弾の出る所(体の向きで 横 x・高さ・前 z、m)= 今までの魔導士の構えで測った杖の先(揺れの真ん中)。溜め・型の途中も、今までの型で測った値 */
export const ARCHMAGE_ORIGIN = Object.freeze([0.236, 1.615, 0.444]);
const CHARGE = Object.freeze([[0, 0.246, 1.617, 0.446], [0.167, 0.242, 1.618, 0.454], [0.333, 0.228, 1.637, 0.478], [0.5, 0.198, 1.69, 0.518], [0.667, 0.146, 1.799, 0.549], [0.833, 0.077, 1.98, 0.51], [1, 0.028, 2.19, 0.307], [1.167, 0.039, 2.261, 0.128]].map(Object.freeze));   // [溜めた秒, x, y, z]
const TRACK = Object.freeze({   // 振り始めから 1/30 秒ごと
  basic: [[0.23, 1.62, 0.44], [0.2, 1.66, 0.39], [0.16, 1.84, 0.31], [0.3, 1.9, 1.61], [0.56, 1.77, 1.79], [0.47, 1.73, 1.61], [0.32, 1.7, 1.07], [0.25, 1.66, 0.67], [0.23, 1.64, 0.49], [0.24, 1.61, 0.41]],
  basic4: [[0.24, 1.59, 0.44], [0.24, 1.53, 0.43], [0.23, 1.59, 0.54], [0.2, 1.78, 0.73], [0.15, 2.25, 0.85], [0.07, 2.98, 0.6], [0.04, 3.03, 0.59], [0.02, 3.06, 0.59], [0.02, 3.06, 0.59], [0.04, 2.96, 0.68], [0.13, 2.32, 0.89], [0.19, 1.88, 0.76], [0.22, 1.68, 0.58], [0.23, 1.61, 0.48], [0.24, 1.6, 0.45]],
  skill2: [[0.24, 1.62, 0.46], [0.25, 1.54, 0.43], [0.24, 1.59, 0.51], [0.22, 1.73, 0.67], [0.18, 2.07, 0.83], [0.11, 2.66, 0.73], [0.07, 2.93, 0.69], [0.05, 2.96, 0.69], [0.05, 2.97, 0.69], [0.04, 2.98, 0.69], [0.11, 2.55, 0.87], [0.17, 2.06, 0.82], [0.22, 1.79, 0.66], [0.24, 1.68, 0.53], [0.25, 1.64, 0.46], [0.23, 1.64, 0.49]],
  dash: [[0.24, 1.64, 0.46], [0.23, 1.6, 0.39], [0.16, 1.76, 0.52], [0.04, 2.16, 0.47], [0.02, 2.35, 1.42], [0.19, 1.76, 1.96], [0.23, 1.69, 1.98], [0.24, 1.69, 1.59], [0.24, 1.68, 1.07], [0.24, 1.65, 0.7], [0.25, 1.64, 0.51], [0.25, 1.63, 0.45]],
  spin: [[0.24, 1.6, 0.44], [0.24, 1.58, 0.43], [0.23, 1.67, 0.49], [0.24, 1.82, 0.5], [0.24, 2.23, 0.6], [-0.06, 2.26, 1.36], [0.18, 2.11, 1.47], [0.3, 2.08, 1.47], [0.32, 2.07, 1.47], [0.28, 1.99, 1.45], [0.21, 1.84, 1.18], [0.22, 1.72, 0.84], [0.23, 1.64, 0.61], [0.24, 1.61, 0.49], [0.24, 1.6, 0.45]],
  barrier: [[0.23, 1.6, 0.43], [0.14, 1.67, 0.59], [0.14, 1.67, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.14, 1.68, 0.59], [0.18, 1.65, 0.53], [0.21, 1.63, 0.48], [0.23, 1.63, 0.45], [0.23, 1.61, 0.41]],
  ult: [[0.23, 1.63, 0.44], [0.22, 1.56, 0.31], [0.15, 1.74, 0.38], [0.17, 2.02, 0.1], [0.14, 2.08, 0.14], [0.07, 2.31, 0.28], [0.08, 2.87, 0.36], [0.14, 1.59, 1.94], [0.12, 0.78, 1.77], [0.12, 0.68, 1.72], [0.14, 0.43, 1.68], [0.16, 0.49, 1.65], [0.17, 0.5, 1.64], [0.15, 0.62, 1.68], [0.12, 0.94, 1.71], [0.1, 1.15, 1.68], [0.09, 1.25, 1.66], [0.09, 1.27, 1.65], [0.2, 1.56, 1.27], [0.23, 1.64, 0.64], [0.23, 1.62, 0.46]],
  ultArchmage: [[0.24, 1.6, 0.46], [0.23, 1.52, 0.25], [0.18, 1.54, 0.26], [0.07, 1.58, 0.24], [-0.08, 1.67, 0.09], [-0.13, 1.74, -0.14], [-0.14, 1.76, -0.1], [-0.14, 1.87, 0.03], [-0.1, 2.22, 0.23], [0.11, 3.06, 0.08], [0.11, 3.06, 0.14], [0.12, 3.02, 0.41], [0.15, 2.8, 1.06], [0.17, 1.58, 1.87], [0.14, 0.55, 1.72], [0.13, 1.12, 1.63], [0.13, 1.38, 1.49], [0.13, 1.46, 1.44], [0.13, 1.47, 1.44], [0.12, 1.51, 1.5], [0.11, 1.54, 1.54], [0.1, 1.56, 1.55], [0.1, 1.56, 1.56], [0.13, 1.58, 1.5], [0.21, 1.64, 0.97], [0.24, 1.61, 0.58], [0.25, 1.6, 0.45]],
});
/** 魔弾の出る所。charge = 放した瞬間の溜め(秒)、clip / t = 最後に描いた型と、その経過(秒)。型の途中なら溜めより型が先 */
export function archmageOrigin(charge = 0, clip = null, t = 0){
  const T = TRACK[clip];
  if(T && t > 0){
    const f = Math.min(T.length - 1, t * 30), j = Math.min(T.length - 2, Math.floor(f));
    return [0, 1, 2].map(i => T[j][i] + (T[j + 1][i] - T[j][i]) * (f - j));
  }
  if(!(charge > 0)) return ARCHMAGE_ORIGIN.slice();
  const n = CHARGE.length - 1, c = Math.min(CHARGE[n][0], charge);
  let i = 0; while(i < n - 1 && c > CHARGE[i + 1][0]) i++;
  const a = CHARGE[i], b = CHARGE[i + 1], k = (c - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k);
}

const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
/** 本の向き。y = 背に沿った上、x = 背から小口(y に直角へ直す) */
export function bookWep(y, x){
  const a = unit(y), d = a[0] * x[0] + a[1] * x[1] + a[2] * x[2];
  return [...a, ...unit(x.map((v, i) => v - a[i] * d))];
}
/** 左の手のひらに開いて載せた本: up = 奥の端の上がり(rad)、yaw = 体の横への向き(rad) */
export function openWep(up, yaw = 0){
  const s = Math.sin(up), c = Math.cos(up), sy = Math.sin(yaw), cy = Math.cos(yaw);
  return bookWep([sy * c, s, cy * c], [-sy * s, c, -cy * s]);
}
const P = (o) => Object.freeze(Object.assign({ open: 1, blade: [0.90, 0.35, 0.25] }, o));

/* 持ち方。open = 本の開き(0 = 閉じる)、blade = 右手の親指の側の向き、rise = 指先を起こして手のひらを相手へ向ける割合 */
export const ARCHMAGE_HOLD = Object.freeze({
  // 腰: 閉じた本を右の前に下げ、右手を本の上の端に添える(設定画の立ち方)。free = 左手
  hip: P({ open: 0, gp: [-0.305, -0.275, 0.370], wep: bookWep([0.10, 0.99, 0.02], [0.95, -0.10, 0.31]), top: [0.120, 0.196, 0.004], blade: [0.95, 0.10, -0.25], free: [0.415, -0.205, 0.215] }),
  carryMid: Object.freeze([-0.030, 0.020, 0.500]),                          // 取り上げた本が通る、体の前
  guard: P({ gp: [0.205, 0.115, 0.480], wep: openWep(0.42, -0.10), hand: [-0.235, 0.215, 0.440], waistY: 0.10 }),
  walk: P({ gp: [0.205, 0.100, 0.465], wep: openWep(0.40, -0.10), hand: [-0.300, 0.020, 0.320] }),                                       // 開いたまま歩く
  run: P({ open: 0.24, gp: [0.170, 0.100, 0.315], wep: bookWep([0.30, 0.78, 0.55], [-0.62, 0.55, -0.45]), hand: [-0.330, -0.030, 0.150] }),   // 走り・回避: 閉じかけて胸に抱える
  aim: P({ gp: [0.215, 0.160, 0.485], wep: openWep(0.50, -0.08), hand: [-0.290, 0.500, 0.450], blade: [0.95, 0.20, -0.05], rise: 0.9, waistY: 0.06 }),   // 溜め・必殺技の狙い: 右手を掲げて集める
  victory: P({ open: 0, gp: [0.250, 0.110, 0.290], wep: bookWep([0.06, 0.98, 0.16], [-0.93, 0.02, 0.36]), hand: [-0.070, 0.190, 0.395], blade: [0.30, 0.94, 0.10] }),   // 勝利: 閉じた本を胸に抱え、右手を表紙に置く
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R', both: 0 }, o));
const REST_LEGS = Object.freeze({ hipL: 0.14, hipR: -0.15, kneeL: 0.12, kneeR: 0.10 });   // = MAGE_REST
/** st = 構え(STANCE.mage)のフレーム。page = 頁のめくれ(0 → 1 で 1 枚) */
export function buildArchmageClips(st){
  const G = ARCHMAGE_HOLD.guard, w = openWep;
  const base = { gp: G.gp, wep: G.wep, hand: G.hand, blade: G.blade, open: 1, page: 1, rise: 0 };
  const S = (o) => K(0, Object.assign({}, st, REST_LEGS, { push: 0, lift: 0, drop: 0.02 }, base, { page: 0 }, o));
  const F = (t, o) => K(t, Object.assign({ push: 0, lift: 0, drop: 0.02 }, REST_LEGS, base, o));
  const back = { e: 'smooth', waist: [0.02, G.waistY, 0] };
  const palm = [0.96, 0.26, 0.06];                                          // 手のひらを前へ、指を上へ
  return {
    // 1 段目・魔弾: 押した瞬間に弾が出る。右の手のひらを静かに突き出すだけ。頁が 1 枚めくれる
    basic: [
      S({ e: 'snap', waist: [0.06, 0.40, 0], hand: [-0.110, 0.400, 0.640], blade: palm, rise: 1, gp: [0.225, 0.110, 0.445], wep: w(0.44, -0.16) }),
      F(0.18, { e: 'smooth', waist: [0.09, 0.50, 0], hand: [-0.080, 0.415, 0.700], blade: palm, rise: 1, gp: [0.235, 0.108, 0.430], wep: w(0.44, -0.18), page: 0.5, drop: 0.03 }),
      F(0.55, { e: 'smooth', waist: [0.02, 0.30, 0], hand: [-0.170, 0.360, 0.560], blade: [0.95, 0.30, 0.10], gp: [0.215, 0.115, 0.460], page: 0.95 }),
      F(1.00, back),
    ],
    // 詠唱弾 1(MAGE-CAST-001): 頁を読みながら、起こした手のひらの前に魔力を集める(〜0.42)。0.52 で静かに押し出す
    basicCast: [
      S({ e: 'smooth' }),
      F(0.22, { e: 'smooth', waist: [-0.02, 0.16, 0], hand: [-0.250, 0.420, 0.470], blade: [0.95, 0.28, 0.04], rise: 0.9, gp: [0.215, 0.135, 0.480], wep: w(0.48, -0.12), page: 0.45, drop: 0.03 }),
      F(0.42, { e: 'snap', waist: [-0.05, 0.12, 0], hand: [-0.270, 0.470, 0.430], blade: palm, rise: 1, gp: [0.215, 0.145, 0.480], wep: w(0.50, -0.12), page: 0.95, drop: 0.04 }),
      F(0.54, { e: 'smooth', push: 0.02, waist: [0.09, 0.50, 0], hand: [-0.080, 0.415, 0.700], blade: palm, rise: 1, gp: [0.235, 0.123, 0.460], wep: w(0.44, -0.18), page: 1, drop: 0.04 }),
      F(0.76, { e: 'smooth', waist: [0.03, 0.32, 0], hand: [-0.160, 0.370, 0.580], blade: [0.95, 0.30, 0.10], rise: 0.6, gp: [0.215, 0.125, 0.475], page: 1 }),
      F(1.00, back),
    ],
    // 詠唱弾 2(フィニッシュ): 右手を高く掲げて大きく集め(〜0.46)、手のひらで押し出す(0.56)
    basicCastFin: [
      S({ e: 'smooth' }),
      F(0.24, { e: 'smooth', lift: 0.01, drop: 0, waist: [-0.09, 0.10, 0], hand: [-0.290, 0.680, 0.360], blade: [0.96, 0.18, -0.08], rise: 0.9, gp: [0.210, 0.170, 0.495], wep: w(0.52, -0.08), page: 0.45 }),
      F(0.46, { e: 'snap', lift: 0.01, drop: 0, waist: [-0.12, 0.08, 0], hand: [-0.310, 0.740, 0.310], blade: [0.96, 0.14, -0.12], rise: 1, gp: [0.210, 0.180, 0.495], wep: w(0.54, -0.08), page: 0.95 }),
      F(0.58, { e: 'smooth', push: 0.05, drop: 0.08, waist: [0.17, 0.58, 0], hand: [-0.040, 0.400, 0.750], blade: palm, rise: 1, gp: [0.250, 0.155, 0.445], wep: w(0.48, -0.20), page: 1, hipL: 0.24, hipR: -0.26, kneeL: 0.20, kneeR: 0.26 }),
      F(0.78, { e: 'smooth', push: 0.02, drop: 0.05, waist: [0.05, 0.36, 0], hand: [-0.150, 0.420, 0.600], blade: palm, rise: 0.8, gp: [0.225, 0.140, 0.470], wep: w(0.46, -0.14), page: 1, hipL: 0.20, hipR: -0.22, kneeL: 0.17, kneeR: 0.18 }),
      F(1.00, back),
    ],
    // 返し: 手の甲から外へ払う
    basic2: [
      S({ e: 'snap', waist: [0.05, 0.16, 0], hand: [0.010, 0.330, 0.600], blade: [0.60, 0.70, 0.35] }),
      F(0.22, { e: 'smooth', waist: [0.06, -0.10, 0], hand: [-0.360, 0.390, 0.560], blade: [0.80, 0.55, 0.20], page: 0.5 }),
      F(0.55, { e: 'smooth', waist: [0.02, 0.00, 0], hand: [-0.350, 0.330, 0.480], blade: [0.88, 0.42, 0.20], page: 0.95 }),
      F(1.00, back),
    ],
    // 2 段目・貫く魔弾: 頁の上で掬い上げた力を、指先からまっすぐ前へ。振り終わりに手を上へ抜く
    finish: [
      S({ e: 'snap', waist: [0.10, 0.44, 0], hand: [-0.060, 0.330, 0.600], blade: [0.86, 0.50, 0.05], gp: [0.225, 0.130, 0.455], wep: w(0.46, -0.16) }),
      F(0.15, { e: 'smooth', push: 0.03, drop: 0.06, waist: [0.15, 0.58, 0], hand: [-0.040, 0.390, 0.740], blade: palm, rise: 1, gp: [0.245, 0.150, 0.425], wep: w(0.50, -0.20), page: 0.45, hipL: 0.20, hipR: -0.22, kneeL: 0.18, kneeR: 0.20 }),
      F(0.34, { e: 'smooth', push: 0.02, drop: 0.05, waist: [0.10, 0.50, 0], hand: [-0.060, 0.460, 0.690], blade: palm, rise: 1, gp: [0.240, 0.150, 0.435], wep: w(0.50, -0.18), page: 0.80, hipL: 0.19, hipR: -0.20, kneeL: 0.17, kneeR: 0.18 }),
      F(0.62, { e: 'smooth', push: -0.02, waist: [-0.04, 0.24, 0], hand: [-0.230, 0.560, 0.480], blade: [0.95, 0.22, -0.10], gp: [0.215, 0.135, 0.465], page: 1 }),
      F(1.00, back),
    ],
    // 観測の灯: 右手を高く上げ、手のひらから灯りを放つ
    skill2: [
      S({ e: 'smooth', waist: [0.05, 0.12, 0], hand: [-0.120, 0.260, 0.460], blade: [0.90, 0.40, 0.10] }),
      F(0.32, { e: 'smooth', lift: 0.015, drop: 0, waist: [-0.10, 0.10, 0], hand: [-0.240, 0.780, 0.300], blade: [0.96, 0.10, -0.20], gp: [0.210, 0.170, 0.475], wep: w(0.50, -0.08), page: 0.5 }),
      F(0.66, { e: 'smooth', lift: 0.015, drop: 0, waist: [-0.11, 0.08, 0], hand: [-0.290, 0.800, 0.250], blade: [0.96, 0.10, -0.24], gp: [0.210, 0.175, 0.475], wep: w(0.52, -0.08), page: 1 }),
      F(1.00, back),
    ],
    // 巨大魔弾: 頁の上に集めた力を、手のひらで押し出す
    dash: [
      S({ e: 'snap', waist: [0.08, 0.30, 0], hand: [-0.080, 0.360, 0.540], blade: palm, rise: 1, gp: [0.225, 0.150, 0.465], wep: w(0.50, -0.12) }),
      F(0.24, { e: 'smooth', push: 0.05, drop: 0.08, waist: [0.18, 0.60, 0], hand: [-0.030, 0.400, 0.760], blade: palm, rise: 1, gp: [0.250, 0.140, 0.415], wep: w(0.46, -0.20), page: 0.5, hipL: 0.24, hipR: -0.26, kneeL: 0.20, kneeR: 0.26 }),
      F(0.58, { e: 'smooth', push: 0.02, drop: 0.04, waist: [-0.02, 0.10, 0], hand: [-0.480, 0.620, 0.380], blade: palm, rise: 1, gp: [0.240, 0.135, 0.430], wep: w(0.46, -0.18), page: 0.9, hipL: 0.22, hipR: -0.24, kneeL: 0.20, kneeR: 0.24 }),
      F(1.00, back),
    ],
    // 退く歩法: 手のひらを前へ残し、本を引いて滑るように下がる
    retreat: [
      S({ e: 'smooth', waist: [0.08, 0.20, 0], hand: [-0.140, 0.340, 0.540], blade: palm, rise: 1 }),
      F(0.42, { e: 'smooth', lift: 0.03, drop: 0, waist: [0.14, 0.40, 0], hand: [-0.120, 0.360, 0.640], blade: palm, rise: 1, gp: [0.225, 0.130, 0.405], page: 0.5, hipL: -0.30, hipR: 0.20, kneeL: 0.46, kneeR: 0.36 }),
      F(0.76, { e: 'smooth', drop: 0.06, waist: [0.14, 0.30, 0], hand: [-0.160, 0.320, 0.580], blade: palm, rise: 1, gp: [0.215, 0.115, 0.445], page: 0.95, hipL: 0.20, hipR: -0.20, kneeL: 0.24, kneeR: 0.24 }),
      F(1.00, back),
    ],
    // 魔導旋風: 手のひらを下へ向けて腕を広げ、足元の風を回す
    spin: [
      S({ e: 'smooth', waist: [0.05, 0.24, 0], hand: [-0.080, 0.240, 0.500], blade: [0.85, 0.45, 0.20] }),
      F(0.30, { e: 'smooth', drop: 0.05, waist: [0.05, -0.16, 0], hand: [-0.480, 0.250, 0.330], blade: [0.62, 0.35, 0.70], page: 0.4 }),
      F(0.70, { e: 'smooth', drop: 0.04, waist: [0.00, -0.20, 0], hand: [-0.500, 0.300, 0.250], blade: [0.60, 0.35, 0.72], page: 0.9 }),
      F(1.00, back),
    ],
    // 魔導障壁: 開いた本を体の前に立て、右の手のひらで支える。窓が終わるまで保つ
    barrier: [
      S({ e: 'snap', waist: [0.04, 0.14, 0], hand: [-0.120, 0.320, 0.540], blade: palm, rise: 1, gp: [0.180, 0.200, 0.505], wep: w(0.80, -0.06) }),
      ...[0.12, 0.78].map(t => F(t, { e: 'smooth', drop: 0.05, waist: [0.05, 0.10, 0], hand: [-0.150, 0.360, 0.630], blade: palm, rise: 1, gp: [0.170, 0.230, 0.525], wep: w(0.95, -0.04), page: t < 0.5 ? 0.4 : 1, hipL: 0.18, hipR: -0.18, kneeL: 0.18, kneeR: 0.18 })),
      F(1.00, back),
    ],
    // 天変異変: 頁の上へ力を集め(〜0.18)、右手を天へ掲げ(0.34)、0.52 で振り下ろす(core/ult-clips.js の接触と同じ割合)。本は揺れず、頁だけがめくれ続ける
    ult: [
      S({ e: 'smooth', waist: [0.06, 0.16, 0], hand: [-0.060, 0.260, 0.480], blade: [0.86, 0.45, 0.20] }),
      F(0.18, { e: 'smooth', drop: 0.10, waist: [0.16, 0.24, 0], hand: [0.010, 0.190, 0.520], blade: [0.80, 0.30, 0.52], gp: [0.210, 0.090, 0.475], page: 0.5, hipL: 0.16, hipR: -0.16, kneeL: 0.24, kneeR: 0.24 }),
      F(0.34, { e: 'snap', drop: 0, lift: 0.03, waist: [-0.16, 0.10, 0], hand: [-0.250, 0.860, 0.200], blade: [0.95, 0.06, -0.28], gp: [0.215, 0.210, 0.475], wep: w(0.56, -0.08), page: 1, hipL: 0.10, hipR: -0.10, kneeL: 0.04, kneeR: 0.04 }),
      F(0.52, { e: 'smooth', push: 0.05, drop: 0.11, waist: [0.22, 0.52, 0], hand: [-0.070, 0.180, 0.690], blade: [0.92, 0.12, 0.36], gp: [0.245, 0.120, 0.425], wep: w(0.42, -0.18), page: 0.3, hipL: 0.26, hipR: -0.28, kneeL: 0.20, kneeR: 0.30 }),
      F(0.72, { e: 'smooth', push: 0.04, drop: 0.09, waist: [0.17, 0.46, 0], hand: [-0.100, 0.210, 0.640], blade: [0.92, 0.18, 0.32], gp: [0.235, 0.120, 0.435], wep: w(0.42, -0.16), page: 0.9, hipL: 0.24, hipR: -0.25, kneeL: 0.20, kneeR: 0.27 }),
      F(1.00, back),
    ],
  };
}
const asMage = n => n === 'ultArchmage' ? 'ultMage' : n;
export function archmageClipName(n, anim = null){ return mageClipName(asMage(n), anim); }
export function archmageSwingClip(m, n, t, anim){ return mageSwingClip(m, asMage(n), t, anim); }

/** 頁のめくれ(構えて立っている間)。t = 秒 → 0..1(0 と 1 は寝ている)。7 秒に 1 枚 */
export function idlePage(t){ const u = (t % 7) / 0.9; return u >= 1 ? 1 : u * u * (3 - 2 * u); }

export const ARCHMAGE_ATTACK_STEP = MAGE_ATTACK_STEP;
export const ARCHMAGE_REST = MAGE_REST;
/* 背筋を伸ばし、滑るように運ぶ。頭と本が揺れない */
export const ARCHMAGE_BODY = Object.freeze(Object.assign({}, BODY, {
  lean: 0.012, runLean: 0.090, runLeanFree: 0, idleSway: 0.009, idleBreath: 0.020, idleRate: 0.36,
  holdRun: 0.13, holdWalk: 0.060, headHold: 0.94,
}));
const skirt = (o) => Object.freeze(Object.assign({ dir: [0, -1, 0.1], len: 0.80, w: 7.6, z: 0.42, drag: 1.2, max: 0.46, hang: 'front', inner: 0.02 }, o));
export const ARCHMAGE_AUX = Object.freeze({
  hairF: Object.freeze({ dir: [0, -1, 0.05], len: 0.30, w: 11, z: 0.34, drag: 2.0, max: 0.20 }),
  // 三つ編み: 上の半分(hairB)に、下の半分(ahoge)が遅れて付いて行く
  hairB: Object.freeze({ dir: [-0.10, -1, 0.10], len: 0.46, w: 8.4, z: 0.34, drag: 1.2, max: 0.22, right: 0.04, ahead: 0.02 }),
  ahoge: Object.freeze({ dir: [-0.40, -1, 0.10], len: 0.46, w: 7.4, z: 0.42, drag: 1.3, max: 0.26, right: 0.03, ahead: 0.02, follow: 'hairB' }),
  hood: Object.freeze({ dir: [0, -0.9, -0.4], len: 0.34, w: 13, z: 0.42, drag: 0.9, max: 0.14 }),
  clothFL: skirt(), clothFR: skirt(),
  clothBL: skirt({ knee: 0.26, dir: [0, -1, -0.1], len: 1.00, w: 6.4, z: 0.38, drag: 3.0, max: 0.66, hang: 'back' }),
  clothBR: skirt({ knee: 0.26, dir: [0, -1, -0.1], len: 1.00, w: 6.4, z: 0.38, drag: 3.0, max: 0.66, hang: 'back' }),
  capeL: Object.freeze({ dir: [0, -1, 0], len: 0.40, w: 10, z: 0.36, drag: 1.6, max: 0.30 }),
  capeR: Object.freeze({ dir: [0, -1, 0], len: 0.40, w: 10, z: 0.36, drag: 1.6, max: 0.30 }),
});
/* 回避: 低く潜らず、裾を引いて滑る */
export const ARCHMAGE_DODGE = Object.freeze({ waist: 0.28, head: -0.20, hipF: -0.66, kneeF: 0.92, hipB: 0.40, kneeB: 0.50 });
export const ARCHMAGE_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 22, phaseSpeed: 3.0, phaseCycle: 0.40, snapRest: true, peel: 1.4, clear: 0.010, clearMax: 0.07, settleTime: 0.15, settleDist: 0.15, settleRest: 16, lead: 0.32, dustRun: 0.2 }));
/** 歩行の表: 歩幅を詰めて低く運び、上下動はほとんど無い(長い裾が床を滑るように見える)。移動の速さ(m/s)は変えない */
export function archmageGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.76, 0.74), stance: g.stance * mix(0.92, 1.00), lift: g.lift * mix(1.06, 1.15),
    bob: g.bob * mix(0.40, 0.45), crouch: g.crouch * mix(1.7, 0.95) + 0.006 * (1 - r), yaw: g.yaw * mix(0.80, 0.85),
  });
}
