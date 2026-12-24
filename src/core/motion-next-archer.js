/* CHARACTER-REBUILD-NEXT 弓師: 新しい弓師の動き(比較用の姿だけ。?dev=1&body=sheet&costume=next)の表。three / state に依存しない。
   仕組みは剣士・盗賊と同じ(core/motion-next.js・render/motion-next.js)。違うのは、弓を片手に持ち、もう片方の手で弦を引くこと。
   見た目だけ: 矢の出る時刻(押した瞬間)・位置・威力・間隔、移動の速さは今のまま。型の長さ(dur)も今の型と同じ。
   座標: +Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手。設定画のとおり弓を持つ手)。
     gp / wep の [弓の軸(上の弓幹の向き) 3, 弦の側の向き 3]。矢は弦の側の逆へ飛ぶ
     root = 腰の位置を原点にした、体の向きのままの座標系(胴をひねっても狙いがずれない)。それ以外は腰の座標系 */
import { ATTACK_STEP, AGILE, BODY } from './motion-next.js';

/* 腕(設定画の弓師の体、m) */
export const ARCHER_ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.4350, shoulderX: 0.2350, shoulderY: 0.4288, palm: Object.freeze([0.000, -0.168, 0.004]), wristMax: 1.0 });

/* 弓(弓の座標系、m)。tip = 弦の付く所(tools/blender/nextgen/archer.py STRING と同じ値)、brace = 張っただけの弦の位置、
   draw = 目いっぱい引いた時に弦が下がる長さ、side = 矢を番える側(握りの横)へのずれ */
export const BOW = Object.freeze({ tip: Object.freeze({ x: 0.137, y: 0.765 }), brace: 0.137, draw: 0.47, side: -0.026 });
/** 引きの度合い(0..1)→ 弦の位置 */
export function nockAt(d){ return BOW.brace + BOW.draw * Math.max(0, Math.min(1, d)); }

const P = (gp, wep, o) => Object.freeze(Object.assign({ gp: Object.freeze(gp), wep: Object.freeze(wep) }, o));
/* 矢の出る所(体の向きで 横 x・高さ・前 z、m)= 今の弓師の構えで測った値(揺れの真ん中)。新しい構えの弓の位置では変えない */
export const ARCHER_ORIGIN = Object.freeze([0.187, 1.436, 0.797]);

/* スキルの矢の出る所(DEC-067 N-31)。今の弓師の型では、弓が体と一緒に動くので、出る所も動く。本番の弓師で 1/30 秒ごとに測った値
   [横 x, 前 z](高さは同じ)。charge = 溜め切った構え */
export const ARCHER_ORIGIN_CHARGE = Object.freeze([0.384, 1.432, 0.742]);
const TRACK = Object.freeze({
  dash: [[0.177, 0.796], [0.212, 0.663], [0.292, 0.595], [0.345, 0.486], [0.288, 0.457], [0.281, 0.446], [0.348, 0.363], [0.380, 0.317], [0.388, 0.302], [0.301, 0.499], [0.232, 0.631], [0.201, 0.699]],
  skill2alt: [[0.196, 0.795], [0.279, 0.708], [0.259, 0.730], [0.241, 0.750], [0.237, 0.754], [0.217, 0.774], [0.203, 0.787], [0.195, 0.794]],
});
/** 矢の出る所(体の向きで 横・高さ・前)。clip = 再生中の型(無ければ null)、t = 型の経過(秒)、charge = 放した瞬間の溜め(秒。それ以外は 0) */
export function archerOrigin(clip, t, charge){
  if(charge > 0 && t <= 0){
    const u = Math.max(0, Math.min(1, (charge - 0.35) / 0.65));
    return ARCHER_ORIGIN.map((v, i) => v + (ARCHER_ORIGIN_CHARGE[i] - v) * u);
  }
  const T = TRACK[clip]; if(!T || t <= 0) return ARCHER_ORIGIN;
  const f = Math.min(T.length - 1, t * 30), i = Math.min(T.length - 2, Math.floor(f)), k = f - i;
  return [T[i][0] + (T[i + 1][0] - T[i][0]) * k, clip === 'dash' ? 1.52 : ARCHER_ORIGIN[1], T[i][1] + (T[i + 1][1] - T[i][1]) * k];
}

/** 矢の見た目だけのずれ [横, 上](m): 矢は新しい弓の高さから出て、飛ぶうちに当たりの線へ寄る。d = 飛んだ距離(m)。当たりの位置は動かさない */
export function arrowShowOffset(d){
  const u = Math.max(0, Math.min(1, d / 6)), k = 1 - u * u * (3 - 2 * u);
  return [-0.32 * k, 0.66 * k];
}

/* 弓の持ち方。free = 弦から離れた手の位置(腰の座標系) */
export const ARCHER_HOLD = Object.freeze({
  carry:   P([0.500, -0.060, 0.150], [0.40, 0.88, -0.25, -0.90, 0.42, 0.04], { free: Object.freeze([-0.330, -0.150, 0.060]) }),           // 休め: 設定画の持ち方(下の弓幹は脚の前)
  run:     P([0.500, -0.050, 0.110], [0.12, -0.12, 0.98, -0.25, 0.93, 0.15], { free: Object.freeze([-0.315, -0.080, 0.110]) }),          // 走る: 弓を下げ、体の横に寝かせる
  guard:   P([-0.020, 0.200, 0.590], [-0.60, 0.78, 0.17, 0.0, 0.21, -0.98], { root: true, draw: 0.10, waistY: -0.42 }),                   // 構え: 番えて、矢先を下げて待つ
  aim:     P([-0.130, 0.600, 0.790], [-0.12, 0.99, 0.0, 0.0, 0.0, -1.0], { root: true, waistY: -1.08 }),                                 // 狙い(この表の型が無い動き: 溜め・必殺技の構え)
  victory: P([0.450, 0.120, 0.230], [0.14, 0.99, -0.06, -0.99, 0.14, 0.0], { free: Object.freeze([-0.285, 0.020, 0.140]) }),
});

/* 放した後の、弦を引く手(root)。t = 放してからの秒。弦に弾かれて横へ開き、腕を下ろしながら次の矢を持って、弦へ戻して番える(肘を深く畳むと、広い袖の筒から手が横に出る) */
export const RELOAD = Object.freeze({
  path: Object.freeze([
    Object.freeze([0.00, -0.150, 0.600, 0.190]), Object.freeze([0.055, -0.420, 0.590, 0.100]), Object.freeze([0.13, -0.590, 0.340, 0.110]),
    Object.freeze([0.20, -0.420, 0.190, 0.290]), Object.freeze([0.265, -0.240, 0.350, 0.370]),
  ]),
  arrow: 0.22,           // 次の矢が手に見える
  nock: 0.32,            // 番え終わる(次の攻撃は、いちばん早くて放してから約 0.32 秒後)
});
/** 手の位置(root)。k = 弦へ寄せる割合(1 = 弦の上) */
export function reloadHand(t){
  const p = RELOAD.path, n = p.length - 1;
  let i = 0; while(i < n - 1 && t > p[i + 1][0]) i++;
  const u = Math.max(0, Math.min(1, (t - p[i][0]) / (p[i + 1][0] - p[i][0]))), s = u * u * (3 - 2 * u);
  const e = Math.max(0, Math.min(1, (t - 0.20) / (RELOAD.nock - 0.20))), k = e * e * (3 - 2 * e);
  return { p: [1, 2, 3].map(j => p[i][j] + (p[i + 1][j] - p[i][j]) * s), k };
}

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R' }, o));
/* 弓の向き: cant = 弓を寝かせる角度(+ = 上の弓幹が体の右へ)、pitch = 矢先を下げる角度、roll = 放した後、弓の上が前へ倒れる角度 */
export function bowWep(cant, pitch = 0, roll = 0){
  const a = pitch + roll, c = Math.cos(cant), s = Math.sin(cant);
  return [-s, c * Math.cos(a), c * Math.sin(a), 0, Math.sin(a), -Math.cos(a)];
}

/* 通常の一射。押した瞬間に矢が出るので、引き切った姿を最初に短く見せ、すぐ放す。力は背中(胸を開く)で、放した後は弓が手の中で前へ倒れる */
export function shot(S, o){
  const g = o.gp || ARCHER_HOLD.aim.gp, c = o.cant, y = o.yaw;
  const L = { hipL: o.legs[0], hipR: o.legs[1], kneeL: o.legs[2], kneeR: o.legs[3] };
  const lift = (v, a) => [v[0] + a[0], v[1] + a[1], v[2] + a[2]];
  return [
    S({ e: 'snap', draw: 0.55, waist: [0.02, y * 0.8, 0], gp: lift(g, [0.04, -0.08, -0.10]), wep: bowWep(c + 0.1, 0.18) }),
    K(o.t[0], Object.assign({ e: 'smooth', push: o.push || 0, drop: o.drop, waist: [o.lean, y, o.tilt || 0], gp: g, wep: bowWep(c), draw: o.draw }, L)),
    K(o.t[1], Object.assign({ e: 'snap', push: (o.push || 0) - 0.01, drop: o.drop, waist: [o.lean - 0.02, y - 0.03, o.tilt || 0], gp: g, wep: bowWep(c), draw: o.draw }, L)),
    K(o.t[1] + 0.07, Object.assign({ e: 'settle', push: (o.push || 0) - 0.03, drop: o.drop, waist: [o.lean - 0.05, y - 0.12, o.tilt || 0], gp: lift(g, [0.03, 0.0, 0.03]), wep: bowWep(c, 0, 0.10), draw: 0 }, L)),
    K(0.62, Object.assign({ e: 'smooth', push: (o.push || 0) - 0.02, drop: o.drop * 0.9, waist: [o.lean - 0.02, y - 0.06, o.tilt || 0], gp: lift(g, [0.05, -0.05, 0.0]), wep: bowWep(c * 0.9, 0, o.roll), draw: 0 }, L)),
    K(1.00, Object.assign({ push: 0, drop: o.drop * 0.7, waist: [o.lean, y * 0.82, 0], gp: lift(g, [0.10, -0.18, -0.12]), wep: bowWep(c * 0.8 + 0.15, 0.10, o.roll * 0.6), draw: 0 }, L)),
  ];
}
/* 型の初めの脚 = 構えの脚(ARCHER_REST)。今の構えの脚から始めると、足が 1 コマで飛ぶ */
const REST_LEGS = Object.freeze({ hipL: 0.13, hipR: -0.19, kneeL: 0.10, kneeR: 0.12 });
/** st = 構え(STANCE.archer)のフレーム */
export function buildArcherClips(st){
  const S = (o) => K(0, Object.assign({}, st, REST_LEGS, { drop: 0.02 }, o));
  const aim = ARCHER_HOLD.aim.gp;
  return {
    // 1 段目: 弓を立てた基本の一射
    basic: shot(S, { t: [0.12, 0.30], cant: 0.12, yaw: -1.08, lean: 0.02, drop: 0.03, draw: 1.0, roll: 0.42, legs: [0.20, -0.18, 0.12, 0.10] }),
    // 2 段目・返し矢: 弓を少し寝かせ、浅く引いて素早く
    basic2: shot(S, { t: [0.12, 0.28], cant: 0.34, yaw: -0.94, lean: 0.10, tilt: 0, drop: 0.06, draw: 0.82, roll: 0.30, gp: [-0.115, 0.545, 0.780], legs: [0.22, -0.20, 0.20, 0.18] }),
    // 3 段目: 腰を切って構え直し、低く速い一射
    spin: shot(S, { t: [0.16, 0.28], cant: -0.10, yaw: -1.20, lean: 0.05, tilt: -0.06, drop: 0.09, draw: 1.0, roll: 0.50, gp: [-0.130, 0.570, 0.780], legs: [0.26, -0.24, 0.28, 0.24] }),
    // 4 段目・三本の扇: 弓を大きく寝かせ、深く据えて強く引く
    volley: shot(S, { t: [0.16, 0.30], cant: 0.48, yaw: -1.00, lean: 0.12, tilt: 0, drop: 0.13, draw: 1.0, roll: 0.36, push: -0.02, gp: [-0.125, 0.530, 0.780], legs: [0.34, -0.30, 0.34, 0.30] }),
    // 五月雨射ち
    retreat: shot(S, { t: [0.20, 0.36], cant: 0.42, yaw: -0.98, lean: 0.06, tilt: 0, drop: 0.10, draw: 1.0, roll: 0.40, push: -0.10, gp: [-0.125, 0.560, 0.780], legs: [0.20, -0.34, 0.24, 0.34] }),
    // 三連射: 退きながら 2 回引く
    dash: [   // reload = 次の矢を番える速さ(倍)
      S({ reload: 3.2, e: 'snap', draw: 0.6, waist: [0.02, -0.8, 0], gp: [-0.02, 0.52, 0.70], wep: bowWep(0.2, 0.1) }),
      K(0.12, { reload: 3.2, e: 'snap', push: -0.08, drop: 0.08, waist: [0.04, -0.94, 0], gp: aim, wep: bowWep(0.2), draw: 1, hipL: 0.10, hipR: -0.30, kneeL: 0.20, kneeR: 0.30 }),
      K(0.26, { reload: 3.2, e: 'settle', push: -0.14, drop: 0.08, waist: [0.02, -0.98, 0], gp: [-0.03, 0.60, 0.80], wep: bowWep(0.2, 0, 0.12), draw: 0, hipL: 0.14, hipR: -0.32, kneeL: 0.22, kneeR: 0.32 }),
      K(0.52, { reload: 3.2, e: 'smooth', push: -0.20, drop: 0.08, waist: [0.04, -0.94, 0], gp: aim, wep: bowWep(0.3), draw: 0.9, hipL: 0.10, hipR: -0.30, kneeL: 0.20, kneeR: 0.30 }),
      K(0.62, { reload: 3.2, e: 'settle', push: -0.22, drop: 0.08, waist: [0.02, -0.98, 0], gp: [-0.03, 0.60, 0.80], wep: bowWep(0.3, 0, 0.12), draw: 0, hipL: 0.14, hipR: -0.32, kneeL: 0.22, kneeR: 0.32 }),
      K(1.00, { reload: 1, push: -0.08, drop: 0.05, waist: [0.02, -0.80, 0], gp: [0.05, 0.42, 0.66], wep: bowWep(0.35, 0.1, 0.3), draw: 0, hipL: 0.12, hipR: -0.20, kneeL: 0.14, kneeR: 0.18 }),
    ],
    // 爆弾投擲: 弓を左へ開き、右手で上から投げる。hand = 弦から離した手の位置(root)
    skill2: [
      S({ e: 'smooth', waist: [0.02, -0.5, 0], gp: [0.30, 0.20, 0.42], wep: bowWep(-0.35, 0.3), draw: 0, hand: [-0.32, 0.30, 0.10] }),
      K(0.30, { e: 'snap', push: 0.02, drop: 0.08, waist: [-0.12, -0.80, -0.06], gp: [0.42, 0.36, 0.42], wep: bowWep(-0.60, 0.2), draw: 0, hand: [-0.34, 0.80, -0.26], hipL: 0.22, hipR: -0.22, kneeL: 0.18, kneeR: 0.18 }),
      K(0.52, { e: 'settle', push: 0.14, drop: 0.12, waist: [0.28, 0.30, 0.04], gp: [0.50, 0.14, 0.10], wep: bowWep(-0.80, 0.4), draw: 0, hand: [-0.12, 0.42, 0.62], hipL: 0.26, hipR: -0.27, kneeL: 0.18, kneeR: 0.26 }),
      K(1.00, { push: 0.06, drop: 0.07, waist: [0.18, -0.06, 0], gp: [0.28, 0.18, 0.50], wep: bowWep(-0.10, 0.1), draw: 0, hand: [-0.10, 0.10, 0.46], hipL: 0.20, hipR: -0.24, kneeL: 0.14, kneeR: 0.20 }),
    ],
    /* 必殺技「引き絞りの一矢」(core/bow-ult.js)。ultHold = 押している間: 弓を高く掲げてから、腰を落としながら顔の横まで引き絞る。
       ultRelease = 放した後: 弦に弾かれた右手が大きく後ろへ開き、弓は手の中で前へ倒れ、後ろ足で反動を受けて一拍残る */
    ultHold: [
      S({ e: 'smooth', draw: 0.10, waist: [0.02, -0.70, 0], gp: [-0.06, 0.42, 0.66], wep: bowWep(-0.10, 0.16) }),
      K(0.36, { e: 'slow', push: -0.02, drop: 0.05, waist: [-0.06, -1.00, 0], gp: [-0.120, 0.760, 0.720], wep: bowWep(0.02, -0.20), draw: 0.26, hipL: 0.28, hipR: -0.34, kneeL: 0.08, kneeR: 0.36 }),
      K(1.00, { push: -0.05, drop: 0.14, waist: [0.05, -1.16, 0.02], gp: [-0.130, 0.590, 0.800], wep: bowWep(0.06), draw: 1.0, hipL: 0.46, hipR: -0.62, kneeL: 0.08, kneeR: 0.74 }),
    ],
    ultRelease: [
      K(0.00, { e: 'snap', push: -0.05, drop: 0.14, waist: [0.05, -1.16, 0.02], gp: [-0.130, 0.590, 0.800], wep: bowWep(0.06), draw: 1.0, hipL: 0.46, hipR: -0.62, kneeL: 0.08, kneeR: 0.74, reload: 0.42 }),
      K(0.08, { e: 'settle', push: -0.13, drop: 0.13, waist: [-0.08, -1.24, 0], gp: [-0.090, 0.610, 0.820], wep: bowWep(0.06, 0, 0.12), draw: 0, hipL: 0.50, hipR: -0.54, kneeL: 0.14, kneeR: 0.62, reload: 0.42 }),
      K(0.46, { e: 'smooth', push: -0.17, drop: 0.13, waist: [-0.06, -1.16, 0], gp: [-0.070, 0.560, 0.810], wep: bowWep(0.05, 0, 0.62), draw: 0, hipL: 0.50, hipR: -0.52, kneeL: 0.16, kneeR: 0.60, reload: 0.42 }),
      K(1.00, { push: -0.02, drop: 0.05, waist: [0.02, -0.72, 0], gp: [-0.020, 0.330, 0.640], wep: bowWep(0.40, 0.14, 0.10), draw: 0, hipL: 0.20, hipR: -0.18, kneeL: 0.16, kneeR: 0.14, reload: 1.4 }),
    ],
    // 受け: 弓を体の前に横に掲げ、両手で支える。窓が終わるまで保つ
    barrier: [
      S({ e: 'snap', waist: [0.04, -0.3, 0], gp: [0.20, 0.34, 0.44], wep: bowWep(-0.5), draw: 0, hand: [-0.18, 0.36, 0.40] }),
      ...[0.12, 0.76].map(t => K(t, { e: t < 0.5 ? 'smooth' : 'settle', drop: 0.09, waist: [0.10, -0.12, 0], gp: [0.06, 0.47, 0.52], wep: bowWep(-0.90), draw: 0, hand: [-0.15, 0.30, 0.44], hipL: 0.20, hipR: -0.20, kneeL: 0.24, kneeR: 0.22 })),
      K(1.00, { drop: 0.04, waist: [0.04, -0.34, 0], gp: ARCHER_HOLD.guard.gp, wep: ARCHER_HOLD.guard.wep, draw: 0, hand: [-0.16, 0.30, 0.30], hipL: 0.14, hipR: -0.16, kneeL: 0.12, kneeR: 0.12 }),
    ],
  };
}
/** ゲームの型の名前 → 上の表の名前(4 段目は 3 本の矢なので、投擲の型ではなく弓の型) */
export function archerClipName(n){ return n === 'basic3' ? 'spin' : n === 'basic4' ? 'volley' : n; }

/* 足: 小さく足を揃えて射る。左足(絵の右の足)が前の半身。1 段ごとに足の幅だけ小さく置き直し、4 段目だけ深く開く。体は前へ出ない */
const PLANT = Object.freeze({ lead: 'R', quick: true, min: 0.05, hold: 0.30, hop: 0.07, fwd: 0.17, back: -0.15, side: 0.150, step: Object.freeze([0.06, 0.44]), gather: Object.freeze([0.34, 0.74]), lift: 0.035 });
export const ARCHER_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT,
  basic2: Object.freeze(Object.assign({}, PLANT, { fwd: 0.19, back: -0.17 })),
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.13, back: -0.21, side: 0.185 })),
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.27, back: -0.24, side: 0.190, lift: 0.05 })),
}));
/** 構えの足 [股の前後, 股の開き, 膝](1 段目の足の置き場所とほぼ同じ) */
export const ARCHER_REST = Object.freeze({ L: Object.freeze([0.13, -0.05, 0.10]), R: Object.freeze([-0.19, 0.05, 0.12]) });

/* 上体は揺らさない。走る時の前傾も剣士より浅い */
export const ARCHER_BODY = Object.freeze(Object.assign({}, BODY, {
  lean: 0.035, runLean: 0.105, runLeanFree: 0, idleSway: 0.012, idleBreath: 0.020, idleRate: 0.52,
  holdRun: 0.17, holdWalk: 0.075, bowRun: 0.035, bowSway: 0.06,              // 空いた手 / 弓を持つ手が前後に振れる幅(m)
  headHold: 0.92,                                             // 射る間、頭は相手を向いたまま
}));
/* 高く束ねた髪: hairB = 結び目から、ahoge = 中ほどから先(骨の名前は共通の表のまま) */
export const ARCHER_AUX = Object.freeze({
  hairB: Object.freeze({ dir: [-0.28, -0.90, -0.33], len: 0.42, w: 9.5, z: 0.30, drag: 2.2, max: 0.62 }),
  ahoge: Object.freeze({ dir: [-0.22, -0.97, -0.05], len: 0.34, w: 8.0, z: 0.28, drag: 2.0, max: 0.50, follow: 'hairB' }),
  // 長い外套: 向き直りで裾が脚の内側へ流れると、脚が外へ出る。inner = 内側へ寄れる角度(rad)
  clothFL: Object.freeze({ dir: [0, -1, 0.1], len: 0.55, w: 12, z: 0.42, drag: 0.8, max: 0.60, hang: 'front', inner: 0.02 }),
  clothFR: Object.freeze({ dir: [0, -1, 0.1], len: 0.55, w: 12, z: 0.42, drag: 0.8, max: 0.60, hang: 'front', inner: 0.02 }),
  clothBL: Object.freeze({ dir: [0, -1, -0.1], len: 0.65, w: 10, z: 0.40, drag: 2.4, max: 0.80, hang: 'back', inner: 0.02 }),
  clothBR: Object.freeze({ dir: [0, -1, -0.1], len: 0.65, w: 10, z: 0.40, drag: 2.4, max: 0.80, hang: 'back', inner: 0.02 }),
  hood: Object.freeze({ dir: [0, -0.7, -0.7], len: 0.22, w: 18, z: 0.45, drag: 0.5, max: 0.08 }),
  capeL: Object.freeze({ dir: [0, -1, 0], len: 0.38, w: 13, z: 0.42, drag: 1.2, max: 0.22 }),
  capeR: Object.freeze({ dir: [0, -1, 0], len: 0.38, w: 13, z: 0.42, drag: 1.2, max: 0.22 }),
});
export const ARCHER_DODGE = Object.freeze({ waist: 0.54, head: -0.44, hipF: -1.15, kneeF: 1.55, hipB: 0.70, kneeB: 0.50 });
/* 軽い: 向き直り・踏み出しは剣士より少し速く、盗賊ほど細かくない */
export const ARCHER_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 27, phaseSpeed: 3.6, phaseCycle: 0.36, snapRest: true, peel: 1.6, clear: 0.010, clearMax: 0.07, settleTime: 0.125, settleDist: 0.15, settleRest: 19, lead: 0.30 }));

/** 歩行の表: 軽く滑らかな足。剣士より歩幅をやや詰めて歩数を少し増やし、上下を小さく(狙いがぶれない)。移動の速さ(m/s)は変えない */
export function archerGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.80, 0.80),
    stance: g.stance * mix(0.98, 0.98),
    lift: g.lift * mix(1.15, 1.40),
    bob: g.bob * mix(0.60, 0.55),
    crouch: g.crouch * mix(1.0, 0.95) + 0.005,
    yaw: g.yaw * mix(1.05, 1.10),
  });
}
