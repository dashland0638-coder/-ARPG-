/* CHARACTER-REBUILD-NEXT 鷹の目(弓師の上位職): 新しい鷹の目の動きの表。three / state に依存しない。
   仕組みと座標は弓師と同じ(core/motion-next-archer.js・render/motion-next.js の gripBow)。違い:
     ・大弓。握りが下から 1/3 の長い弓で、納めている間は背中に斜め。納めている間の左腕(骨の名前では R)は鷹の止まり木
     ・熟練の射手: 頭と体をほとんど揺らさず、足を据え、放した後の構え(残心)を長く残す。弓は手の中で大きく返る
   見た目だけ: 矢の出る時刻・位置・威力・間隔、移動の速さは今のまま。型の長さ(dur)も今の型と同じ */
import { AGILE, BODY } from './motion-next.js';
import { ARCHER_AGILE, ARCHER_ARM, ARCHER_ATTACK_STEP, ARCHER_AUX, ARCHER_BODY, ARCHER_HOLD, bowWep, shot } from './motion-next-archer.js';

export const HAWKEYE_ARM = ARCHER_ARM;   // 体は弓師と同じ寸法

/* 大弓(弓の座標系、m)。up / down = 上下の弦の付く所(tools/blender/nextgen/hawkeye.py TIP と同じ値) */
export const HAWKEYE_BOW = Object.freeze({ up: Object.freeze([0.205, 1.080]), down: Object.freeze([0.205, -0.775]), brace: 0.205, draw: 0.405, side: -0.029 });

const P = (gp, wep, o) => Object.freeze(Object.assign({ gp: Object.freeze(gp), wep: Object.freeze(wep) }, o));
export const HAWKEYE_HOLD = Object.freeze({
  // 背中: 上の弓幹が左肩(絵の右)の上、下の弓幹が右の腰の後ろ。弦は外側
  carry:   P([0.090, 0.190, -0.350], [0.44, 0.89, -0.10, 0.10, 0.06, -0.99], { root: false, free: Object.freeze([-0.320, -0.180, 0.080]) }),
  back:    Object.freeze({ free: Object.freeze([-0.320, -0.180, 0.080]) }),
  over:    Object.freeze([0.30, 0.16, 0.06]),          // 背中 → 前の間、肩の外を回るふくらみ
  // 鷹の止まる腕。gp = 拳、run = 走る時の拳(鷹は飛んでいる)、axis = 拳の筒の向き、pole = 肘の向き
  perch:   Object.freeze({ gp: Object.freeze([0.500, 0.330, 0.330]), run: Object.freeze([0.330, -0.060, 0.130]), axis: Object.freeze([-0.55, 0.80, 0.24]), pole: Object.freeze([0.55, -0.80, -0.20]) }),
  run:     P([0.480, -0.020, 0.080], [0.10, 0.10, 0.99, -0.20, 0.97, -0.08], { free: Object.freeze([-0.315, -0.080, 0.110]) }),
  guard:   P([0.030, 0.240, 0.590], [-0.42, 0.88, 0.22, 0.0, 0.24, -0.97], { root: true, draw: 0.08, waistY: -0.50 }),
  aim:     P([-0.130, 0.600, 0.790], [-0.06, 1.0, 0.0, 0.0, 0.0, -1.0], { root: true, waistY: -1.10 }),
  victory: P([0.430, 0.160, 0.250], [0.10, 0.99, -0.04, -0.99, 0.10, 0.0], { free: Object.freeze([-0.285, 0.020, 0.140]) }),
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R' }, o));
/* 押した瞬間に矢が出る(時刻は変えない)ので、型は引き切った所から始め、すぐ弦を放す。溜めは、次の矢を番えて引いておく終わりの側で見せる。
   押しただけの一射なら、そのまま構えへ弦を戻す */
function loose(S, o){
  const k = shot(S, o), g = k[2].gp, c = o.cant;
  return [
    S({ reload: 1.35, e: 'snap', drop: o.drop, waist: [o.lean, o.yaw, 0], gp: g, wep: bowWep(c), draw: 1 }),
    K(0.05, Object.assign({}, k[2], { t: 0.05, reload: 1.35, draw: 1 })),
    K(0.13, Object.assign({}, k[3], { t: 0.13, reload: 1.35 })),
    K(0.42, Object.assign({}, k[4], { t: 0.42, reload: 1.35 })),
    K(0.74, Object.assign({}, k[2], { t: 0.74, reload: 1.35, e: 'smooth', push: (o.push || 0) * 0.5, waist: [o.lean, o.yaw * 0.97, 0], wep: bowWep(c, 0.02), draw: 0.10 })),
    K(1.00, Object.assign({}, k[2], { t: 1, reload: 1.35, push: 0, waist: [o.lean, o.yaw * 0.97, 0], draw: 0.62 })),
  ];
}
const REST_LEGS = Object.freeze({ hipL: 0.15, hipR: -0.21, kneeL: 0.08, kneeR: 0.14 });
/** st = 構え(STANCE.archer)のフレーム */
export function buildHawkeyeClips(st){
  const S = (o) => K(0, Object.assign({}, st, REST_LEGS, { drop: 0.02 }, o));
  const aim = HAWKEYE_HOLD.aim.gp;
  return {
    // 1 段目: 足を据え、体をまっすぐ立てた一射。弓が大きく返る
    basic: loose(S, { t: [0.10, 0.31], cant: 0.05, yaw: -1.12, lean: 0.00, drop: 0.03, draw: 1.0, roll: 0.72, push: -0.01, legs: [0.22, -0.20, 0.10, 0.12] }),
    // 2 段目: 同じ的へ重ねる二の矢。上体は動かさず、引きだけを短く
    basic2: loose(S, { t: [0.10, 0.27], cant: 0.10, yaw: -1.06, lean: 0.03, drop: 0.05, draw: 0.86, roll: 0.46, push: -0.02, gp: [-0.125, 0.580, 0.790], legs: [0.24, -0.22, 0.14, 0.18] }),
    // 3 段目: 片膝へ沈み、低い所から射抜く
    spin: loose(S, { t: [0.18, 0.31], cant: 0.16, yaw: -1.16, lean: 0.06, drop: 0.21, draw: 1.0, roll: 0.60, push: -0.03, gp: [-0.130, 0.610, 0.790], legs: [0.52, -0.58, 0.96, 0.62] }),
    // 4 段目・三本の扇: 立ち上がりながら弓を高く取り、大きく引く
    volley: loose(S, { t: [0.18, 0.33], cant: 0.30, yaw: -1.12, lean: -0.03, drop: 0.10, draw: 1.0, roll: 0.86, push: -0.05, gp: [-0.125, 0.640, 0.790], legs: [0.38, -0.40, 0.18, 0.46] }),
    retreat: shot(S, { t: [0.20, 0.36], cant: 0.22, yaw: -1.04, lean: 0.03, drop: 0.12, draw: 1.0, roll: 0.62, push: -0.10, gp: [-0.125, 0.590, 0.790], legs: [0.22, -0.38, 0.24, 0.40] }),
    dash: [
      S({ reload: 3.2, e: 'snap', draw: 0.6, waist: [0.02, -0.8, 0], gp: [-0.02, 0.54, 0.70], wep: bowWep(0.12, 0.1) }),
      K(0.12, { reload: 3.2, e: 'snap', push: -0.08, drop: 0.09, waist: [0.02, -1.00, 0], gp: aim, wep: bowWep(0.12), draw: 1, hipL: 0.10, hipR: -0.32, kneeL: 0.20, kneeR: 0.34 }),
      K(0.26, { reload: 3.2, e: 'settle', push: -0.13, drop: 0.09, waist: [0.00, -1.04, 0], gp: [-0.03, 0.60, 0.80], wep: bowWep(0.12, 0, 0.16), draw: 0, hipL: 0.14, hipR: -0.34, kneeL: 0.22, kneeR: 0.36 }),
      K(0.52, { reload: 3.2, e: 'smooth', push: -0.19, drop: 0.09, waist: [0.02, -1.00, 0], gp: aim, wep: bowWep(0.18), draw: 0.9, hipL: 0.10, hipR: -0.32, kneeL: 0.20, kneeR: 0.34 }),
      K(0.62, { reload: 3.2, e: 'settle', push: -0.21, drop: 0.09, waist: [0.00, -1.04, 0], gp: [-0.03, 0.60, 0.80], wep: bowWep(0.18, 0, 0.16), draw: 0, hipL: 0.14, hipR: -0.34, kneeL: 0.22, kneeR: 0.36 }),
      K(1.00, { reload: 1, push: -0.08, drop: 0.05, waist: [0.02, -0.84, 0], gp: [0.05, 0.44, 0.66], wep: bowWep(0.25, 0.1, 0.4), draw: 0, hipL: 0.14, hipR: -0.22, kneeL: 0.12, kneeR: 0.18 }),
    ],
    // 鷹襲: 弓を左へ引き、右手を胸の前から敵へまっすぐ振り出して鷹を放つ。腕は指したまま残す
    skill2: [
      S({ e: 'snap', waist: [0.02, -0.40, 0], gp: [0.28, 0.24, 0.40], wep: bowWep(-0.20, 0.3), draw: 0, hand: [-0.10, 0.36, 0.34] }),
      K(0.16, { e: 'snap', push: -0.02, drop: 0.06, waist: [-0.06, -0.62, 0], gp: [0.40, 0.24, 0.26], wep: bowWep(-0.36, 0.25), draw: 0, hand: [0.06, 0.62, 0.26], hipL: 0.20, hipR: -0.20, kneeL: 0.12, kneeR: 0.18 }),
      K(0.36, { e: 'settle', push: 0.05, drop: 0.09, waist: [0.10, 0.42, 0], gp: [0.44, 0.10, 0.02], wep: bowWep(-0.46, 0.5), draw: 0, hand: [-0.16, 0.56, 0.70], hipL: -0.18, hipR: 0.20, kneeL: 0.22, kneeR: 0.10 }),
      K(0.74, { e: 'smooth', push: 0.05, drop: 0.08, waist: [0.08, 0.36, 0], gp: [0.44, 0.10, 0.04], wep: bowWep(-0.44, 0.5), draw: 0, hand: [-0.17, 0.55, 0.69], hipL: -0.16, hipR: 0.18, kneeL: 0.20, kneeR: 0.10 }),
      K(1.00, { push: 0.02, drop: 0.05, waist: [0.04, -0.10, 0], gp: [0.28, 0.20, 0.42], wep: bowWep(-0.10, 0.2), draw: 0, hand: [-0.14, 0.24, 0.46], hipL: 0.06, hipR: -0.08, kneeL: 0.12, kneeR: 0.12 }),
    ],
    /* 必殺技: 弓を頭の上まで打ち起こし、胸を開きながら引き分けて下ろす。放した後は両腕を開いたまま長く残る */
    ultHold: [
      S({ e: 'smooth', draw: 0.08, waist: [0.02, -0.72, 0], gp: [-0.06, 0.44, 0.66], wep: bowWep(-0.06, 0.16) }),
      K(0.40, { e: 'slow', push: -0.02, drop: 0.02, waist: [-0.12, -0.98, 0], gp: [-0.110, 0.900, 0.600], wep: bowWep(0.0, -0.42), draw: 0.20, hipL: 0.32, hipR: -0.36, kneeL: 0.06, kneeR: 0.28 }),
      K(1.00, { push: -0.05, drop: 0.12, waist: [0.00, -1.20, 0], gp: [-0.130, 0.610, 0.800], wep: bowWep(0.02), draw: 1.0, hipL: 0.50, hipR: -0.60, kneeL: 0.06, kneeR: 0.62 }),
    ],
    ultRelease: [
      K(0.00, { e: 'snap', push: -0.05, drop: 0.12, waist: [0.00, -1.20, 0], gp: [-0.130, 0.610, 0.800], wep: bowWep(0.02), draw: 1.0, hipL: 0.50, hipR: -0.60, kneeL: 0.06, kneeR: 0.62, reload: 0.34 }),
      K(0.07, { e: 'settle', push: -0.15, drop: 0.11, waist: [-0.12, -1.30, 0], gp: [-0.100, 0.630, 0.820], wep: bowWep(0.02, 0, 0.20), draw: 0, hipL: 0.54, hipR: -0.52, kneeL: 0.12, kneeR: 0.52, reload: 0.34 }),
      K(0.40, { e: 'smooth', push: -0.18, drop: 0.11, waist: [-0.10, -1.26, 0], gp: [-0.090, 0.610, 0.820], wep: bowWep(0.02, 0, 1.05), draw: 0, hipL: 0.54, hipR: -0.50, kneeL: 0.14, kneeR: 0.50, reload: 0.34 }),
      K(0.66, { e: 'smooth', push: -0.16, drop: 0.10, waist: [-0.08, -1.18, 0], gp: [-0.080, 0.590, 0.810], wep: bowWep(0.04, 0, 1.00), draw: 0, hipL: 0.50, hipR: -0.48, kneeL: 0.14, kneeR: 0.48, reload: 0.34 }),
      K(1.00, { push: -0.02, drop: 0.05, waist: [0.02, -0.74, 0], gp: [0.000, 0.340, 0.640], wep: bowWep(0.30, 0.14, 0.10), draw: 0, hipL: 0.20, hipR: -0.20, kneeL: 0.14, kneeR: 0.16, reload: 1.4 }),
    ],
    barrier: [
      S({ e: 'snap', waist: [0.04, -0.3, 0], gp: [0.20, 0.34, 0.44], wep: bowWep(-0.5), draw: 0, hand: [-0.18, 0.36, 0.40] }),
      ...[0.12, 0.76].map(t => K(t, { e: t < 0.5 ? 'smooth' : 'settle', drop: 0.09, waist: [0.08, -0.16, 0], gp: [0.10, 0.48, 0.54], wep: bowWep(-1.05), draw: 0, hand: [-0.15, 0.32, 0.46], hipL: 0.20, hipR: -0.22, kneeL: 0.22, kneeR: 0.24 })),
      K(1.00, { drop: 0.04, waist: [0.04, -0.38, 0], gp: HAWKEYE_HOLD.guard.gp, wep: HAWKEYE_HOLD.guard.wep, draw: 0, hand: [-0.16, 0.30, 0.30], hipL: 0.14, hipR: -0.18, kneeL: 0.10, kneeR: 0.14 }),
    ],
  };
}
/** 矢の出る所のずれ [横, 前](m)。今までの鷹の目は、2 段目と 4 段目で弓の位置が弓師と少し違う(本番で測った値)。当たり方を変えないため */
const SHIFT = Object.freeze({ basic2: Object.freeze([-0.102, 0.024]), basic3: Object.freeze([-0.006, 0]), basic4: Object.freeze([0.047, -0.018]) });
export function hawkeyeOriginShift(clip){ return SHIFT[clip] || null; }
export function hawkeyeClipName(n){ return n === 'basic3' ? 'spin' : n === 'basic4' ? 'volley' : n; }

/* 足: 弓師より歩幅の広い据えた立ち方で、1・2 段目は足を置き直さない(ほとんど動かない)。3 段目で膝を折り、4 段目で広く取る */
const PLANT = ARCHER_ATTACK_STEP.basic;
export const HAWKEYE_ATTACK_STEP = Object.freeze(Object.assign({}, ARCHER_ATTACK_STEP, {
  basic: Object.freeze(Object.assign({}, PLANT, { fwd: 0.21, back: -0.19, side: 0.165, hop: 0.03 })),
  basic2: Object.freeze(Object.assign({}, PLANT, { fwd: 0.21, back: -0.20, side: 0.165, hop: 0.03 })),
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.27, back: -0.30, side: 0.160, hop: 0.03 })),
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.29, back: -0.29, side: 0.180, lift: 0.045 })),
}));
export const HAWKEYE_REST = Object.freeze({ L: Object.freeze([0.15, -0.055, 0.08]), R: Object.freeze([-0.21, 0.055, 0.14]) });

export const HAWKEYE_BODY = Object.freeze(Object.assign({}, BODY, ARCHER_BODY, {
  lean: 0.025, runLean: 0.095, idleSway: 0.007, idleBreath: 0.016, idleRate: 0.40, holdRun: 0.15, holdWalk: 0.055, bowRun: 0.028, bowSway: 0.04, headHold: 0.96,
}));
/* 長く重い束ね髪と、長い外套(裾の重さで、弓師よりゆっくり大きく流れる) */
const cloth = (n, o) => Object.freeze(Object.assign({}, ARCHER_AUX[n], o));
export const HAWKEYE_AUX = Object.freeze(Object.assign({}, ARCHER_AUX, {
  hairB: cloth('hairB', { w: 8.2, z: 0.30, len: 0.50, max: 0.58 }), ahoge: cloth('ahoge', { w: 6.8, z: 0.28, len: 0.42, max: 0.55 }),
  clothBL: cloth('clothBL', { w: 8.6, drag: 2.7 }), clothBR: cloth('clothBR', { w: 8.2, drag: 2.9 }),
}));
export const HAWKEYE_DODGE = Object.freeze({ waist: 0.50, head: -0.42, hipF: -1.05, kneeF: 1.45, hipB: 0.72, kneeB: 0.42 });
export const HAWKEYE_AGILE = Object.freeze(Object.assign({}, AGILE, ARCHER_AGILE, { turnRate: 26, lead: 0.34 }));

/** 歩行の表: 長い脚で静かに運ぶ。弓師より歩幅が広く、上下と左右の揺れが小さい。移動の速さ(m/s)は変えない */
export function hawkeyeGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.88, 0.87), stance: g.stance * mix(0.98, 0.98), lift: g.lift * mix(1.00, 1.30),
    bob: g.bob * mix(0.45, 0.46), crouch: g.crouch * mix(1.0, 1.0) + 0.005, yaw: g.yaw * mix(0.95, 1.0),
  });
}
