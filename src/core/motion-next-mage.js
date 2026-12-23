/* CHARACTER-REBUILD-NEXT 魔法使い: 新しい魔法使いの動き(比較用の姿だけ。?dev=1&body=sheet&costume=next)の表。three / state に依存しない。
   仕組みは剣士・盗賊・弓師と同じ(core/motion-next.js・render/motion-next.js)。違うのは、背より長い杖を片手に持ち、立つ時と歩く時は
   石突を床に着くこと。杖の玉が先に動き、体が後から付いて行く。空いた手が狙いを示す。
   見た目だけ: 魔弾の出る時刻(押した瞬間)・位置・威力・間隔、移動の速さは今のまま。型の長さ(dur)も今の型と同じ。
   座標: +Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手。設定画のとおり杖を持つ手)。gp / hand は腰の位置を原点にした、
     体の向きのままの座標系(m)。wep = [杖の軸(玉の側) 3, 杖の幅(角の開く向き) 3] */
import { ATTACK_STEP, AGILE, BODY } from './motion-next.js';

/* 腕(肩幅は弓師と同じ体) */
export const MAGE_ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.4350, shoulderX: 0.2350, shoulderY: 0.4288, palm: Object.freeze([0.000, -0.168, 0.004]), wristMax: 1.0 });

/* 杖(持つ手が原点、m)。orb = 玉の中心、foot = 石突の先(tools/blender/nextgen/mage.py ORB / FOOT と同じ値) */
export const STAFF = Object.freeze({ orb: 0.505, foot: -1.830 });

/* 魔弾の出る所(体の向きで 横 x・高さ・前 z、m)= 今の魔法使いの構えで測った杖の先(揺れの真ん中)。新しい杖の玉の位置では変えない */
export const MAGE_ORIGIN = Object.freeze([0.222, 1.467, 0.439]);
/* 溜めた分だけ、今の型では杖が上がる(秒ごとに測った値) */
const CHARGE = Object.freeze([[0, ...MAGE_ORIGIN], [0.333, 0.218, 1.486, 0.473], [0.667, 0.125, 1.672, 0.575], [1.0, -0.011, 2.065, 0.428], [1.5, 0.008, 2.186, 0.238]].map(Object.freeze));
/** 魔弾の出る所。charge = 放した瞬間の溜め(秒。それ以外は 0) */
export function mageOrigin(charge = 0){
  const n = CHARGE.length - 1, c = Math.max(0, Math.min(CHARGE[n][0], charge || 0));
  let i = 0; while(i < n - 1 && c > CHARGE[i + 1][0]) i++;
  const a = CHARGE[i], b = CHARGE[i + 1], k = (c - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k);
}

/** 魔弾の見た目のずれの残り(1 → 0)。d = 飛んだ距離(m) */
export function boltShown(d){ const u = Math.max(0, Math.min(1, d / 5)); return 1 - u * u * (3 - 2 * u); }

const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
/** 杖の向き: 軸 = (x, y, z)。角は体の左右へ開く(幅の向き = 体の横を軸に直角へ直したもの) */
export function staffWep(x, y, z){
  const a = unit([x, y, z]), k = a[0], w = unit([1 - a[0] * k, -a[1] * k, -a[2] * k]);
  return [...a, ...w];
}
const P = (gp, axis, hand, o) => Object.freeze(Object.assign({ gp: Object.freeze(gp), wep: Object.freeze(staffWep(...axis)), hand: Object.freeze(hand) }, o));

/* 持ち方。plant = 石突を床に着ける(手の高さは床から決まる) */
export const MAGE_HOLD = Object.freeze({
  carry:   P([0.450, 0.290, 0.350], [0.120, 0.992, 0.000], [-0.300, -0.140, 0.070], { plant: true }),    // 休め: 設定画の立ち方
  walk:    P([0.500, 0.200, 0.360], [-0.110, 0.990, 0.020], [-0.310, -0.120, 0.080], { plant: true }),    // 歩き: 1 周期に 1 回、杖をつく
  run:     P([0.450, -0.010, 0.170], [-0.230, 0.550, 0.800], [-0.310, -0.040, 0.130]),                   // 走り・回避: 玉を前に、石突を後ろの外へ流す
  guard:   P([0.320, 0.060, 0.400], [-0.270, 0.680, 0.680], [-0.190, 0.140, 0.330], { waistY: -0.26 }),  // 構え: 玉を相手へ向け、空いた手を胸の前に
  aim:     P([0.420, 0.360, 0.400], [0.060, 0.985, 0.120], [-0.330, 0.330, 0.330], { waistY: -0.10 }),  // 溜め・必殺技の狙い: 杖を立てて掲げる
  victory: P([0.450, 0.290, 0.350], [0.120, 0.992, 0.000], [-0.310, 0.790, 0.330], { plant: true, blade: Object.freeze([0.30, 0.94, 0.05]) }),     // 勝利: 杖をついたまま、帽子のつばに手を添える
});

/* 歩く杖: 1 周期の半分は石突が床に着いたまま(体の進みの分だけ後ろへ下がる)、残りで前へ運ぶ。
   u = 杖が着いてからの割合(0..1)、stride = 1 周期の歩幅(m) → 石突の [前後 z, 高さ y](休めの位置からのずれ、m) */
export function staffStep(u, stride){
  const a = stride / 4;                                                       // 半周期に体が進むのは stride / 2
  if(u < 0.5) return [a * (1 - 4 * u), 0];
  const t = (u - 0.5) * 2, v = -2 * a;                                        // 離れる・着く時の速さを床に合わせる(Hermite)
  const h = (2 * t * t * t - 3 * t * t + 1) * -a + (t * t * t - 2 * t * t + t) * v + (-2 * t * t * t + 3 * t * t) * a + (t * t * t - t * t) * v;
  return [h, 0.10 * Math.sin(Math.PI * t) ** 2];
}

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R' }, o));
/* 型の初めの脚 = 構えの脚(MAGE_REST) */
const REST_LEGS = Object.freeze({ hipL: 0.14, hipR: -0.15, kneeL: 0.12, kneeR: 0.10 });
/** st = 構え(STANCE.mage)のフレーム。both = 空いた手が杖を握る割合、shaft = 握る所(杖の軸に沿った、持つ手からの距離) */
export function buildMageClips(st){
  const G = MAGE_HOLD.guard;
  const S = (o) => K(0, Object.assign({}, st, REST_LEGS, { drop: 0.02, both: 0, shaft: -0.42, gp: G.gp, wep: G.wep, hand: G.hand }, o));
  const F = (t, o) => K(t, Object.assign({ both: 0, shaft: -0.42 }, o));
  const back = { waist: [0.02, G.waistY, 0], gp: G.gp, wep: G.wep, hand: G.hand, drop: 0.02, hipL: 0.14, hipR: -0.15, kneeL: 0.12, kneeR: 0.10 };
  return {
    // 1 段目・魔弾: 押した瞬間に弾が出る。玉がまっすぐ前へ走り、放した反動で胸が開いて半歩退く
    basic: [
      S({ e: 'snap', waist: [0.12, -0.62, 0], gp: [0.180, 0.300, 0.700], wep: staffWep(-0.08, 0.36, 0.93), hand: [-0.230, 0.170, 0.330] }),
      F(0.16, { e: 'smooth', push: 0.02, drop: 0.05, waist: [0.18, -0.78, 0], gp: [0.130, 0.340, 0.790], wep: staffWep(-0.06, 0.26, 0.96), hand: [-0.420, 0.060, -0.060],
                hipL: 0.22, hipR: -0.24, kneeL: 0.18, kneeR: 0.22 }),
      F(0.50, { e: 'settle', push: -0.05, drop: 0.05, waist: [-0.12, -0.36, 0.04], gp: [0.300, 0.420, 0.520], wep: staffWep(-0.06, 0.84, 0.54), hand: [-0.500, 0.240, 0.060],
                hipL: 0.20, hipR: -0.20, kneeL: 0.22, kneeR: 0.14 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 返し(空いた手で放つ)
    basic2: [
      S({ e: 'snap', waist: [0.08, 0.34, 0], gp: [0.300, 0.140, 0.340], wep: staffWep(-0.10, 0.82, 0.56), hand: [-0.090, 0.360, 0.680] }),
      F(0.22, { e: 'smooth', push: 0.02, drop: 0.05, waist: [0.14, 0.56, 0], gp: [0.330, 0.120, 0.240], wep: staffWep(0.02, 0.90, 0.42), hand: [-0.040, 0.400, 0.780], hipL: 0.22, hipR: -0.22, kneeL: 0.16, kneeR: 0.20 }),
      F(0.52, { e: 'settle', push: -0.03, drop: 0.04, waist: [-0.05, 0.10, 0], gp: [0.310, 0.130, 0.330], wep: staffWep(-0.08, 0.80, 0.60), hand: [-0.250, 0.330, 0.450], hipL: 0.18, hipR: -0.18, kneeL: 0.18, kneeR: 0.14 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 2 段目・貫く魔弾: 両手で杖を押し出し、玉が前から頭上へ抜ける。裾と袖が大きく流れる
    finish: [
      S({ e: 'snap', both: 0.6, shaft: -0.34, waist: [0.18, -0.44, 0], gp: [0.130, 0.320, 0.680], wep: staffWep(-0.06, 0.30, 0.95), hand: [-0.150, 0.180, 0.360] }),
      F(0.13, { e: 'smooth', both: 1, shaft: -0.34, push: 0.05, drop: 0.09, waist: [0.28, -0.52, 0], gp: [0.080, 0.350, 0.760], wep: staffWep(-0.06, 0.24, 0.97), hand: [-0.150, 0.180, 0.360],
                hipL: 0.30, hipR: -0.32, kneeL: 0.20, kneeR: 0.32 }),
      F(0.28, { e: 'smooth', both: 0.7, shaft: -0.34, push: 0.02, drop: 0.09, waist: [0.14, -0.42, 0], gp: [0.140, 0.420, 0.680], wep: staffWep(-0.06, 0.46, 0.88), hand: [-0.200, 0.260, 0.400],
                hipL: 0.28, hipR: -0.30, kneeL: 0.22, kneeR: 0.28 }),
      F(0.52, { e: 'settle', push: -0.06, drop: 0.03, waist: [-0.16, -0.12, 0.04], gp: [0.440, 0.500, 0.400], wep: staffWep(0.08, 0.98, 0.12), hand: [-0.480, 0.330, 0.120],
                hipL: 0.20, hipR: -0.18, kneeL: 0.16, kneeR: 0.10 }),
      F(0.70, { e: 'smooth', push: -0.05, drop: 0.03, waist: [-0.14, -0.10, 0.03], gp: [0.445, 0.480, 0.400], wep: staffWep(0.09, 0.98, 0.12), hand: [-0.470, 0.290, 0.130],
                hipL: 0.18, hipR: -0.17, kneeL: 0.15, kneeR: 0.10 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 観測の灯: 杖を真上へ掲げ、空いた手を開いて灯りを広げる
    skill2: [
      S({ e: 'smooth', waist: [0.08, -0.10, 0], drop: 0.05 }),
      F(0.32, { e: 'smooth', push: 0, lift: 0.02, waist: [-0.12, -0.04, 0], gp: [0.430, 0.560, 0.400], wep: staffWep(0.02, 0.995, 0.08), hand: [-0.420, 0.270, 0.270], hipL: 0.10, hipR: -0.10, kneeL: 0.04, kneeR: 0.04 }),
      F(0.66, { e: 'settle', push: 0, lift: 0.02, waist: [-0.14, 0.00, 0], gp: [0.440, 0.580, 0.380], wep: staffWep(0.03, 0.997, 0.05), hand: [-0.500, 0.330, 0.200], hipL: 0.10, hipR: -0.10, kneeL: 0.04, kneeR: 0.04 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 巨大魔弾: 引き寄せて両手で押し出す
    dash: [
      S({ e: 'snap', both: 0.4, waist: [0.10, -0.42, 0], gp: [0.220, 0.260, 0.480], wep: staffWep(-0.08, 0.46, 0.88), hand: [-0.140, 0.200, 0.400] }),
      F(0.24, { e: 'smooth', both: 1, push: 0.08, drop: 0.11, waist: [0.28, -0.52, 0], gp: [0.080, 0.350, 0.760], wep: staffWep(-0.05, 0.28, 0.96), hand: [-0.140, 0.200, 0.400], hipL: 0.34, hipR: -0.34, kneeL: 0.20, kneeR: 0.36 }),
      F(0.52, { e: 'settle', both: 1, push: 0.02, drop: 0.10, waist: [0.12, -0.40, 0], gp: [0.170, 0.340, 0.560], wep: staffWep(-0.06, 0.48, 0.87), hand: [-0.140, 0.200, 0.400], hipL: 0.28, hipR: -0.28, kneeL: 0.24, kneeR: 0.26 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 退く歩法(幻影歩法・退避の魔陣): 杖で体の前を一払いし、後ろへ軽く跳ぶ
    retreat: [
      S({ e: 'smooth', waist: [0.12, 0.34, 0], gp: [0.180, 0.220, 0.480], wep: staffWep(-0.52, 0.66, 0.54), hand: [-0.300, 0.080, 0.180] }),
      F(0.42, { e: 'smooth', push: -0.02, lift: 0.05, waist: [0.20, -0.50, -0.05], gp: [0.460, 0.260, 0.420], wep: staffWep(-0.06, 0.70, 0.71), hand: [-0.280, 0.330, 0.460], hipL: -0.42, hipR: 0.24, kneeL: 0.60, kneeR: 0.46 }),
      F(0.76, { e: 'settle', push: 0, drop: 0.09, waist: [0.24, -0.44, -0.02], gp: [0.420, 0.150, 0.420], wep: staffWep(-0.16, 0.72, 0.68), hand: [-0.290, 0.230, 0.400], hipL: 0.24, hipR: -0.24, kneeL: 0.30, kneeR: 0.30 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 魔導旋風: 杖を外へ伸ばして回る
    spin: [
      S({ e: 'smooth', waist: [0.08, 0.30, 0], gp: [0.260, 0.160, 0.400], wep: staffWep(-0.30, 0.70, 0.64), hand: [-0.240, 0.140, 0.300] }),
      F(0.30, { e: 'smooth', drop: 0.07, waist: [0.06, -0.20, -0.04], gp: [0.520, 0.280, 0.260], wep: staffWep(0.66, 0.60, 0.44), hand: [-0.460, 0.240, 0.140], hipL: 0.14, hipR: -0.14, kneeL: 0.20, kneeR: 0.20 }),
      F(0.72, { e: 'settle', drop: 0.05, waist: [-0.04, -0.26, -0.03], gp: [0.500, 0.340, 0.240], wep: staffWep(0.52, 0.74, 0.42), hand: [-0.470, 0.290, 0.120], hipL: 0.14, hipR: -0.14, kneeL: 0.16, kneeR: 0.16 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // 魔導障壁: 杖を体の前に斜めに立て、両手で支える。窓が終わるまで保つ
    barrier: [
      S({ e: 'snap', both: 0.5, waist: [0.05, -0.12, 0], gp: [0.260, 0.260, 0.450], wep: staffWep(0.10, 0.97, 0.20) }),
      ...[0.12, 0.78].map(t => F(t, { e: t < 0.5 ? 'smooth' : 'settle', both: 1, shaft: -0.40, drop: 0.08, waist: [0.08, -0.06, 0], gp: [0.190, 0.400, 0.480], wep: staffWep(0.42, 0.90, 0.08), hand: [-0.140, 0.120, 0.430], hipL: 0.20, hipR: -0.20, kneeL: 0.22, kneeR: 0.20 })),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
    // メテオフォール: 沈んで集め(〜0.14)、伸び上がって掲げ(0.30)、0.46 で振り下ろす(core/ult-clips.js の接触と同じ割合)
    ult: [
      S({ e: 'smooth', waist: [0.10, -0.10, 0], drop: 0.10, gp: [0.300, 0.360, 0.440], wep: staffWep(-0.04, 0.98, 0.18), hand: [-0.300, 0.300, 0.330] }),
      F(0.14, { e: 'smooth', both: 1, shaft: -0.26, push: -0.04, drop: 0.14, waist: [0.20, -0.06, 0], gp: [0.150, 0.240, 0.440], wep: staffWep(-0.42, 0.80, 0.42), hand: [-0.120, 0.060, 0.400], hipL: 0.14, hipR: -0.12, kneeL: 0.34, kneeR: 0.34 }),
      F(0.30, { e: 'snap', both: 0.2, push: 0, lift: 0.05, waist: [-0.22, 0, 0], gp: [0.390, 0.600, 0.430], wep: staffWep(0.10, 0.99, 0.02), hand: [-0.340, 0.620, 0.220], hipL: 0.10, hipR: -0.10, kneeL: 0.04, kneeR: 0.04 }),
      F(0.46, { e: 'settle', push: 0.10, drop: 0.16, waist: [0.36, -0.22, 0], gp: [0.200, 0.200, 0.620], wep: staffWep(-0.08, 0.10, 0.99), hand: [-0.360, 0.060, 0.120], hipL: 0.36, hipR: -0.36, kneeL: 0.22, kneeR: 0.44 }),
      F(0.68, { e: 'smooth', push: 0.08, drop: 0.14, waist: [0.30, -0.24, 0], gp: [0.210, 0.190, 0.600], wep: staffWep(-0.08, 0.20, 0.97), hand: [-0.380, 0.100, 0.130], hipL: 0.32, hipR: -0.32, kneeL: 0.22, kneeR: 0.38 }),
      F(1.00, Object.assign({ push: 0 }, back)),
    ],
  };
}
/** ゲームの型の名前 → 上の表の名前。anim = 体を運ぶ技(state.skillAnim)の種類: 幻影歩法は型を持たず 'basic' を借りているので、ここで分ける */
export function mageClipName(n, anim = null){
  if(anim === 'retreat' && n === 'basic') return 'retreat';
  return n === 'basic4' ? 'finish' : n === 'basic3' ? 'spin' : n === 'ultMage' ? 'ult' : n;
}

/* 足: 左足(杖の側)が前の半身。放つ時に後ろ足を半歩引いて受け、次の段までに構えの幅へ戻す。体は前へ出ない */
const PLANT = Object.freeze({ lead: 'R', quick: true, min: 0.05, hold: 0.34, hop: 0.05, fwd: 0.13, back: -0.24, side: 0.145, step: Object.freeze([0.50, 0.86]), gather: Object.freeze([0.10, 0.46]), lift: 0.030 });
export const MAGE_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT, basic2: PLANT, basic3: PLANT,
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.23, back: -0.27, side: 0.165, step: Object.freeze([0.02, 0.26]), gather: Object.freeze([0.28, 0.56]) })),
}));
/** 構えの足 [股の前後, 股の開き, 膝] */
export const MAGE_REST = Object.freeze({ L: Object.freeze([0.14, -0.05, 0.12]), R: Object.freeze([-0.15, 0.05, 0.10]) });

/* 背筋を伸ばして静かに歩く。走っても前傾は浅い(長い裾と帽子が後ろへ流れる) */
export const MAGE_BODY = Object.freeze(Object.assign({}, BODY, {
  lean: 0.020, runLean: 0.110, runLeanFree: 0, idleSway: 0.013, idleBreath: 0.022, idleRate: 0.44,
  holdRun: 0.15, holdWalk: 0.070, staffRun: 0.030, staffSway: 0.05,          // 空いた手 / 走る杖が前後に振れる幅(m)・杖の先の上下(rad)
  headHold: 0.90,
}));
export const MAGE_AUX = Object.freeze({
  // 帽子の折れた先(ahoge の骨)
  ahoge: Object.freeze({ dir: [0.82, -0.55, -0.15], len: 0.26, w: 10, z: 0.22, drag: 2.4, max: 0.42 }),
  hairF: Object.freeze({ dir: [0, -1, 0.05], len: 0.30, w: 11, z: 0.34, drag: 2.0, max: 0.22 }),
  hairB: Object.freeze({ dir: [0, -1, -0.1], len: 0.26, w: 12, z: 0.36, drag: 2.0, max: 0.26 }),
  clothFL: Object.freeze({ dir: [0, -1, 0.1], len: 0.70, w: 10, z: 0.40, drag: 1.0, max: 0.55, hang: 'front', inner: 0.02 }),
  clothFR: Object.freeze({ dir: [0, -1, 0.1], len: 0.70, w: 10, z: 0.40, drag: 1.0, max: 0.55, hang: 'front', inner: 0.02 }),
  clothBL: Object.freeze({ dir: [0, -1, -0.1], len: 0.85, w: 8.0, z: 0.36, drag: 2.8, max: 0.80, hang: 'back', inner: 0.02 }),
  clothBR: Object.freeze({ dir: [0, -1, -0.1], len: 0.85, w: 8.0, z: 0.36, drag: 2.8, max: 0.80, hang: 'back', inner: 0.02 }),
  hood: Object.freeze({ dir: [0, -0.7, -0.7], len: 0.22, w: 18, z: 0.45, drag: 0.5, max: 0.08 }),
  capeL: Object.freeze({ dir: [0, -1, 0], len: 0.45, w: 10, z: 0.36, drag: 1.8, max: 0.40 }),
  capeR: Object.freeze({ dir: [0, -0.10, -1], len: 0.50, w: 8.5, z: 0.36, drag: 2.4, max: 1.25, fall: 0.92 }),   // 杖の手の袖の袋(前腕の骨に付く)
});
/* 回避: 低く潜らず、裾を引いて軽く跳ぶ */
export const MAGE_DODGE = Object.freeze({ waist: 0.34, head: -0.26, hipF: -0.80, kneeF: 1.10, hipB: 0.48, kneeB: 0.60 });
/* 軽いが、急がない: 向き直り・踏み出しは剣士と弓師の間 */
export const MAGE_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 25, phaseSpeed: 3.2, phaseCycle: 0.38, snapRest: true, peel: 1.4, clear: 0.010, clearMax: 0.07, settleTime: 0.14, settleDist: 0.16, settleRest: 17, lead: 0.36, dustRun: 0.3 }));

/** 歩行の表: 小さめの歩幅で、低く静かに運ぶ(長い裾が揺れるだけで、上体は上下しない)。移動の速さ(m/s)は変えない */
export function mageGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.80, 0.77),
    stance: g.stance * mix(0.93, 1.00),
    lift: g.lift * mix(1.05, 1.25),
    bob: g.bob * mix(0.60, 0.60),
    crouch: g.crouch * mix(1.8, 0.95) + 0.006 * (1 - r),
    yaw: g.yaw * mix(1.05, 1.05),
  });
}
