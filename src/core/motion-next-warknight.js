/* CHARACTER-REBUILD-NEXT 戦騎士: 新しい戦騎士の動き(比較用の姿だけ。?dev=1&body=sheet&costume=next)の表。three / state に依存しない。
   仕組みは剣士と同じ(core/motion-next.js・render/motion-next.js)。違うのは、左の前腕に盾、右手に片手の長剣を持つこと。盾は見た目だけ(防御の性能は無い)。
   見た目だけ: 判定・入力・コンボ・クールダウン・無敵時間・移動の速さは読むだけで、書かない。型の長さ(dur)も今の型と同じ。
   座標: 腰の位置を原点にした、体の向きのままの座標系(胴をひねっても盾と剣先がぶれない)。+Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手 = 盾)。
     gp / wep = 剣(L の手。絵の右手)の [刃の向き 3, 刃の幅の向き 3]、sp / sw = 盾の握りの位置と [盾の上 3, 盾の表 3] */
import { ATTACK_STEP, AGILE, BODY } from './motion-next.js';

/* 腕(設定画の戦騎士の体、m)。体は剣士と同じ寸法 */
export const KNIGHT_ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.410, shoulderX: 0.2711, palm: Object.freeze([-0.022, -0.127, 0.004]), wristMax: 1.0 });

/* 左腰の鞘(休めの姿勢、root 基準、m)。tools/blender/nextgen/warknight.py の SHEATH_* と同じ値(tests/unit/motion-next-warknight.test.js が照合する) */
export const KNIGHT_SHEATH = Object.freeze({
  a: Object.freeze([0.130, 1.660, 0.270]), b: Object.freeze([0.590, 0.290, -0.190]), face: Object.freeze([0.60, 0, 0.80]),
  origin: 0.170, guard: 0.285, throat: 0.300, pivot: Object.freeze([0.24, 1.40, 0.15]),
});
/* 抜刀・納刀。長い剣なので、引き抜く向きは剣士より上 */
export const KNIGHT_DRAW = Object.freeze({ start: 0.14, clear: 0.62, slide: 0.80, tilt: 0.3, pull: Object.freeze([-0.56, 0.62, 0.55]) });

const H = (gp, wep, sp, sw) => Object.freeze({ gp: Object.freeze(gp), wep: Object.freeze(wep), sp: Object.freeze(sp), sw: Object.freeze(sw) });
/* 剣と盾の持ち方。guard = 構え(盾の側の肩を前へ、剣は腰に引いて剣先を前へ)、carry = 休め(盾は左の前腕の外側)、run = 走る、dodge = 盾を前に出して詰める、
   victory = 勝利、aim = この表の型が無い動き(溜め・狙い) */
export const KNIGHT_HOLD = Object.freeze({
  guard:   Object.assign({ waistY: -0.46 }, H([-0.380, 0.040, 0.130], [0.13, 0.36, 0.92, 0.0, -0.92, 0.36], [0.150, 0.075, 0.470], [0.03, 0.99, -0.10, 0.20, 0.09, 0.97])),
  carry:   H([-0.400, -0.130, 0.080], [-0.10, -0.30, 0.95, 0.0, 0.95, 0.30], [0.515, -0.190, 0.080], [0.12, 0.99, 0.04, 0.96, -0.12, 0.18]),
  run:     H([-0.400, -0.060, 0.100], [-0.16, -0.12, 0.98, 0.0, 0.98, 0.12], [0.485, 0.010, 0.250], [0.12, 0.98, 0.16, 0.88, -0.17, 0.42]),
  dodge:   H([-0.390, 0.000, -0.020], [0.06, 0.10, 0.99, 0.0, 0.99, -0.10], [0.100, 0.200, 0.520], [0.0, 0.97, -0.24, 0.05, 0.22, 0.97]),
  victory: H([-0.300, 0.230, 0.330], [-0.10, 0.98, 0.17, 0.98, 0.10, 0.0], [0.490, -0.180, 0.100], [0.31, 0.95, 0.05, 0.92, -0.31, 0.24]),
  aim:     Object.assign({ waistY: -0.62 }, H([-0.420, 0.300, -0.060], [0.12, 0.10, 0.98, 0.0, 0.98, -0.10], [0.120, 0.200, 0.500], [0.0, 0.99, -0.10, 0.10, 0.09, 0.98])),
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'L' }, o));
/* 構えの脚(KNIGHT_REST と同じ)。盾の側が前 */
const LEGS = Object.freeze({ hipL: 0.24, hipR: -0.22, kneeL: 0.18, kneeR: 0.22 });
const DEEP = Object.freeze({ hipL: 0.36, hipR: -0.36, kneeL: 0.14, kneeR: 0.40 });
/* 盾を左の外へ開いて、剣の通り道を空ける */
const OPEN = { sp: [0.470, 0.130, 0.170], sw: [0.20, 0.97, 0.08, 0.88, -0.20, 0.44] };

/* 型の時刻は、振りの経過の割合そのまま(戦騎士の今の型に掛かる「静→動」の歪みは掛けない)。当たりの時刻 0.45(core/swing-timing.js)で刃が前に来る。
   1 段目 盾の縁から腰で突く → 2 段目 右から左へ短く払う → 3 段目 切り返して右へ払う → 4 段目 盾で押し、上から打ち下ろす */
export function buildKnightClips(st){
  const G = KNIGHT_HOLD.guard;
  const S = (o) => K(0, Object.assign({}, st, LEGS, { push: 0, lift: 0, drop: 0.03, waist: [0.04, G.waistY, 0], gp: G.gp, wep: G.wep, sp: G.sp, sw: G.sw }, o));
  const F = (t, o) => K(t, Object.assign({ push: 0, lift: 0, drop: 0.03 }, LEGS, o));
  const chop = (raise, hit) => [
    S({ e: 'smooth' }),
    F(raise * 0.55, { e: 'smooth', push: 0.05, drop: 0.09, waist: [0.10, -0.78, 0.0], gp: [-0.45, 0.34, 0.06], wep: [-0.10, 0.80, 0.59, 0.0, -0.59, 0.80], sp: [0.060, 0.250, 0.640], sw: [0.0, 0.98, -0.18, 0.02, 0.18, 0.98] }),
    F(raise, { e: 'snap', push: 0.06, drop: 0.05, waist: [-0.10, -0.56, -0.04], gp: [-0.34, 0.76, 0.10], wep: [0.05, 0.62, -0.78, 0.0, 0.78, 0.62], sp: [0.120, 0.250, 0.560], sw: [0.0, 0.98, -0.18, 0.10, 0.18, 0.98] }),
    F(hit, { e: 'smooth', push: 0.18, drop: 0.16, waist: [0.28, 0.16, 0.03], gp: [-0.15, 0.40, 0.64], wep: [0.04, 0.16, 0.99, 0.0, 0.99, -0.16], sp: [0.360, 0.170, 0.300], sw: [0.18, 0.98, -0.02, 0.65, -0.12, 0.75], ...DEEP }),
    F(hit + 0.10, { e: 'settle', push: 0.21, drop: 0.20, waist: [0.36, 0.26, 0.04], gp: [-0.09, 0.08, 0.57], wep: [0.10, -0.40, 0.91, 0.0, 0.91, 0.40], sp: [0.380, 0.150, 0.250], sw: [0.18, 0.98, -0.02, 0.71, -0.14, 0.69], ...DEEP }),
    F(Math.min(0.86, hit + 0.32), { e: 'smooth', push: 0.20, drop: 0.18, waist: [0.32, 0.20, 0.03], gp: [-0.10, 0.07, 0.54], wep: [0.11, -0.38, 0.92, 0.0, 0.92, 0.38], sp: [0.340, 0.160, 0.300], sw: [0.18, 0.98, -0.02, 0.60, -0.12, 0.79], ...DEEP }),
    F(1.00, { push: 0.10, drop: 0.09, waist: [0.16, -0.14, 0.0], gp: [-0.27, 0.08, 0.36], wep: [0.12, 0.10, 0.99, 0.0, -0.99, 0.10], sp: [0.220, 0.150, 0.420], sw: [0.02, 0.99, -0.08, 0.32, 0.06, 0.95] }),
  ];
  const thrust = (pull, hit, deep) => [
    S({ e: 'smooth' }),
    F(pull, { e: 'snap', push: 0.0, drop: 0.08 + deep * 0.06, waist: [0.08 + deep * 0.12, -0.72, 0.0], gp: [-0.43, 0.15, -0.08], wep: [0.12, 0.06, 0.99, 0.0, 0.99, -0.06], sp: [0.090, 0.200, 0.530], sw: [0.0, 0.99, -0.12, 0.08, 0.12, 0.99] }),
    F(hit, { e: 'settle', push: 0.09 + deep * 0.14, drop: 0.09 + deep * 0.08, waist: [0.15 + deep * 0.12, 0.40, 0.0], gp: [-0.10, 0.31, 0.68], wep: [0.05, -0.02, 1.0, 0.0, 1.0, 0.02], sp: [0.360, 0.140, 0.260], sw: [0.0, 0.99, -0.05, 0.70, 0.04, 0.71], ...(deep ? DEEP : LEGS) }),
    F(hit + 0.17, { e: 'smooth', push: 0.10 + deep * 0.14, drop: 0.09 + deep * 0.07, waist: [0.15 + deep * 0.10, 0.42, 0.0], gp: [-0.09, 0.30, 0.68], wep: [0.06, -0.04, 1.0, 0.0, 1.0, 0.04], sp: [0.350, 0.140, 0.270], sw: [0.0, 0.99, -0.05, 0.68, 0.04, 0.73], ...(deep ? DEEP : LEGS) }),
    F(1.00, { push: 0.05, drop: 0.05, waist: [0.08, -0.12, 0.0], gp: [-0.30, 0.14, 0.32], wep: [0.02, 0.14, 0.99, 0.0, -0.99, 0.14], sp: [0.240, 0.140, 0.390], sw: [0.02, 0.99, -0.08, 0.40, 0.06, 0.91] }),
  ];
  return {
    basic: thrust(0.23, 0.44, 0),
    basic2: [
      S({ e: 'smooth' }),
      F(0.24, { e: 'snap', push: 0.0, drop: 0.08, waist: [0.06, -0.66, 0.05], gp: [-0.54, 0.28, 0.06], wep: [-0.84, 0.24, -0.20, -0.20, 0.10, 0.97], ...OPEN }),
      F(0.45, { e: 'smooth', push: 0.07, drop: 0.11, waist: [0.14, 0.16, 0.0], gp: [-0.17, 0.26, 0.64], wep: [-0.12, 0.02, 0.99, 0.99, 0.0, 0.12], ...OPEN }),
      F(0.58, { e: 'settle', push: 0.09, drop: 0.11, waist: [0.15, 0.50, -0.03], gp: [0.07, 0.22, 0.58], wep: [0.56, -0.10, 0.82, 0.82, 0.0, -0.56], sp: [0.500, 0.130, 0.060], sw: [0.20, 0.97, 0.06, 0.96, -0.20, 0.18] }),
      F(0.78, { e: 'smooth', push: 0.09, drop: 0.10, waist: [0.14, 0.54, -0.03], gp: [0.09, 0.21, 0.55], wep: [0.62, -0.10, 0.78, 0.78, 0.0, -0.62], sp: [0.500, 0.130, 0.060], sw: [0.20, 0.97, 0.06, 0.96, -0.20, 0.18] }),
      F(1.00, { push: 0.06, drop: 0.07, waist: [0.10, 0.32, -0.02], gp: [0.02, 0.22, 0.52], wep: [0.48, 0.04, 0.88, 0.88, 0.0, -0.48], sp: [0.480, 0.130, 0.120], sw: [0.0, 0.99, 0.08, 0.94, 0.0, 0.34] }),
    ],
    cut: [
      S({ e: 'smooth' }),
      F(0.22, { e: 'snap', push: 0.02, drop: 0.12, waist: [0.16, 0.56, -0.04], gp: [0.11, 0.20, 0.52], wep: [0.74, -0.06, 0.66, 0.66, 0.0, -0.74], sp: [0.500, 0.130, 0.040], sw: [0.20, 0.97, 0.06, 0.96, -0.20, 0.18] }),
      F(0.45, { e: 'smooth', push: 0.08, drop: 0.11, waist: [0.12, -0.02, 0.0], gp: [-0.14, 0.29, 0.65], wep: [0.05, 0.05, 0.99, -0.99, 0.0, 0.05], sp: [0.440, 0.140, 0.200], sw: [0.20, 0.97, 0.05, 0.82, -0.20, 0.54] }),
      F(0.58, { e: 'settle', push: 0.09, drop: 0.09, waist: [0.08, -0.44, 0.04], gp: [-0.46, 0.33, 0.42], wep: [-0.66, 0.16, 0.74, -0.74, 0.0, -0.66], sp: [0.280, 0.170, 0.420], sw: [0.0, 0.99, -0.05, 0.40, 0.05, 0.91] }),
      F(0.78, { e: 'smooth', push: 0.08, drop: 0.08, waist: [0.07, -0.54, 0.04], gp: [-0.50, 0.32, 0.34], wep: [-0.74, 0.18, 0.64, -0.64, 0.0, -0.74], sp: [0.200, 0.180, 0.470], sw: [0.0, 0.99, -0.08, 0.24, 0.08, 0.97] }),
      F(1.00, { push: 0.05, drop: 0.05, waist: [0.06, -0.50, 0.02], gp: [-0.44, 0.18, 0.24], wep: [-0.30, 0.28, 0.91, -0.9, 0.0, -0.30], sp: [0.170, 0.160, 0.470], sw: [0.02, 0.99, -0.10, 0.20, 0.09, 0.97] }),
    ],
    finish: chop(0.30, 0.45),
    skill2: chop(0.28, 0.42),
    crushSlash: chop(0.20, 0.32),
    dash: thrust(0.16, 0.36, 1),
    rise: [   // 切り上げ: 腰の下から、剣先を前へ通して頭の上まで
      S({ e: 'smooth' }),
      F(0.18, { e: 'snap', drop: 0.18, waist: [0.24, -0.52, 0.04], gp: [-0.42, -0.10, 0.12], wep: [-0.08, -0.42, 0.90, 0.0, 0.90, 0.42], ...OPEN }),
      F(0.36, { e: 'smooth', push: 0.06, drop: 0.06, waist: [0.02, 0.10, 0.0], gp: [-0.14, 0.36, 0.64], wep: [0.02, 0.34, 0.94, 0.0, 0.94, -0.34], ...OPEN }),
      F(0.56, { e: 'settle', push: 0.06, drop: 0.0, waist: [-0.12, 0.24, 0.0], gp: [-0.14, 0.82, 0.40], wep: [0.05, 0.97, 0.22, 0.0, 0.22, -0.97], ...OPEN }),
      F(1.00, { push: 0.03, drop: 0.04, waist: [0.02, -0.20, 0.0], gp: [-0.32, 0.36, 0.30], wep: [0.05, 0.80, 0.60, 0.0, 0.60, -0.80], sp: [0.260, 0.150, 0.380], sw: [0.02, 0.99, -0.08, 0.42, 0.06, 0.90] }),
    ],
    barrier: [   // 盾を立てて受ける。窓が終わるまで保つ
      S({ e: 'snap' }),
      ...[0.12, 0.78].map(t => F(t, { e: t < 0.5 ? 'smooth' : 'settle', drop: 0.13, waist: [0.18, -0.62, 0.0], gp: [-0.41, 0.06, 0.02], wep: [0.14, 0.24, 0.96, 0.0, -0.96, 0.24], sp: [0.060, 0.230, 0.560], sw: [0.0, 0.99, -0.12, 0.02, 0.12, 0.99], ...DEEP })),
      F(1.00, { drop: 0.05, waist: [0.08, G.waistY, 0.0], gp: G.gp, wep: G.wep, sp: G.sp, sw: G.sw }),
    ],
    ultBattleKnight: [   // 覇王の一閃: 剣を顔の前へ立て、引き、正面を一直線に薙ぐ。当たりは 0.40(core/ult-clips.js)
      S({ e: 'smooth' }),
      F(0.13, { e: 'smooth', push: -0.03, drop: 0.05, waist: [-0.04, -0.20, 0.0], gp: [-0.12, 0.44, 0.42], wep: [0.02, 1.0, 0.04, 1.0, -0.02, 0.0], sp: [0.360, 0.080, 0.300], sw: [0.0, 0.99, -0.05, 0.60, 0.0, 0.80] }),
      F(0.27, { e: 'snap', push: -0.02, drop: 0.16, waist: [0.14, -0.94, 0.05], gp: [-0.52, 0.32, -0.06], wep: [-0.70, 0.14, -0.70, -0.70, 0.0, 0.70], ...OPEN, ...DEEP }),
      F(0.40, { e: 'smooth', push: 0.22, drop: 0.18, waist: [0.20, 0.14, 0.0], gp: [-0.16, 0.28, 0.65], wep: [-0.06, 0.02, 1.0, 1.0, 0.0, 0.06], ...OPEN, ...DEEP }),
      F(0.52, { e: 'settle', push: 0.26, drop: 0.18, waist: [0.20, 0.66, -0.04], gp: [0.14, 0.24, 0.55], wep: [0.80, -0.04, 0.60, 0.60, 0.0, -0.80], sp: [0.500, 0.130, 0.000], sw: [0.0, 0.99, 0.08, 1.0, 0.0, 0.05], ...DEEP }),
      F(0.78, { e: 'smooth', push: 0.24, drop: 0.16, waist: [0.18, 0.72, -0.04], gp: [0.16, 0.24, 0.52], wep: [0.86, -0.02, 0.50, 0.50, 0.0, -0.86], sp: [0.500, 0.130, 0.000], sw: [0.0, 0.99, 0.08, 1.0, 0.0, 0.05], ...DEEP }),
      F(1.00, { push: 0.10, drop: 0.08, waist: [0.08, 0.10, 0.0], gp: [-0.12, 0.20, 0.46], wep: [0.34, 0.16, 0.92, 0.92, 0.0, -0.34], sp: [0.360, 0.140, 0.300], sw: [0.0, 0.99, 0.0, 0.66, 0.0, 0.75] }),
    ],
  };
}
/** ゲームの型の名前 → 上の表の名前。両手で持つ今の型へは落とさない(盾を持った手が柄に無い) */
const NAMES = Object.freeze({ basic: 'basic', basic2: 'basic2', basic3: 'cut', basic4: 'finish', spin: 'rise', retreat: 'cut', dash: 'dash', skill2: 'skill2', crushSlash: 'crushSlash', barrier: 'barrier', ultBattleKnight: 'ultBattleKnight' });
export function knightClipName(n){ return NAMES[n] || 'finish'; }

/* 足: 盾の側の足を前に据えたまま、体が前へ出た分だけ押すように半歩送る。踏み替えない。4 段目だけ深く */
const PLANT = Object.freeze({ lead: 'R', fwd: 0.17, back: -0.30, side: 0.300, step: Object.freeze([0.10, 0.44]), gather: Object.freeze([0.40, 0.66]), lift: 0.035 });
export const KNIGHT_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT, basic2: PLANT, basic3: PLANT,
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.38, back: -0.33, step: Object.freeze([0.12, 0.45]), gather: Object.freeze([0.46, 0.74]), lift: 0.06 })),
}));
/** 構えの足 [股の前後, 股の開き, 膝] */
export const KNIGHT_REST = Object.freeze({ L: Object.freeze([LEGS.hipL, -0.10, LEGS.kneeL]), R: Object.freeze([LEGS.hipR, 0.10, LEGS.kneeR]) });

/* 上体: 揺れは遅く小さく、走っても盾の側は振らない */
export const KNIGHT_BODY = Object.freeze(Object.assign({}, BODY, {
  lean: 0.035, runLean: 0.125, runLeanFree: 0.02, armRun: 0.36, armWalk: 0.10, elbowRun: 0.80, idleSway: 0.012, idleBreath: 0.018, idleRate: 0.42,
  armOut: 0.10, holdRun: 0.075, holdWalk: 0.030, shieldRun: 0.035, shieldTurn: Object.freeze([0.07, 0.06]), headHold: 0.72,
}));
/* 回避: 跳ばずに、盾を前に出して低く詰める */
export const KNIGHT_DODGE = Object.freeze({ waist: 0.40, head: -0.30, hipF: -0.95, kneeF: 1.15, hipB: 0.55, kneeB: 0.40 });
/* 重さ: 向き直り・置き直しは剣士(AGILE)よりゆっくり。移動の速さ・入力の応答は同じ(見た目だけ) */
export const KNIGHT_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 19, phaseSpeed: 2.7, settleTime: 0.17, settleDist: 0.18, settleRest: 14, lead: 0.30 }));

/* 布は厚く重い(揺れが小さく、遅い) */
export const KNIGHT_AUX = Object.freeze({
  clothFL: Object.freeze({ dir: [0, -1, 0.1], len: 0.62, w: 12.0, z: 0.60, drag: 0.9, max: 0.34, hang: 'front', inner: 0.03, outer: 0.05 }),
  clothFR: Object.freeze({ dir: [0, -1, 0.1], len: 0.62, w: 12.0, z: 0.60, drag: 0.9, max: 0.34, hang: 'front', inner: 0.03, outer: 0.05 }),
  clothBL: Object.freeze({ knee: 0.25, dir: [0, -1, -0.1], len: 0.75, w: 9.0, z: 0.50, drag: 2.4, max: 0.50, hang: 'back', inner: 0.02, outer: 0.06 }),
  clothBR: Object.freeze({ knee: 0.25, dir: [0, -1, -0.1], len: 0.75, w: 9.0, z: 0.50, drag: 2.4, max: 0.50, hang: 'back', inner: 0.02, outer: 0.06 }),
  capeL: Object.freeze({ dir: [0, -1, 0], len: 0.38, w: 12, z: 0.45, drag: 1.4, max: 0.32 }),
  capeR: Object.freeze({ dir: [0, -1, 0], len: 0.38, w: 12, z: 0.45, drag: 1.4, max: 0.32 }),
  hood: Object.freeze({ dir: [0, -0.7, -0.7], len: 0.22, w: 16, z: 0.45, drag: 0.6, max: 0.14 }),
  sheath: Object.freeze({ dir: [0.3, -0.88, -0.30], len: 0.8, w: 11, z: 0.36, drag: 0.6, max: 0.24, under: Object.freeze({ at: Object.freeze([0.486, 0.600, -0.086]), by: Object.freeze({ clothFR: 0.08, clothBR: 0.62 }) }) }),
});

/** 歩行の表: 歩幅は普通で、接地が長く、足を低く置く。上下は小さい。移動の速さ(m/s)は変えない */
export function knightGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.96, 0.94),
    stance: g.stance * mix(1.06, 1.12),
    lift: g.lift * mix(1.05, 1.35),
    bob: g.bob * mix(0.85, 0.85),
    yaw: g.yaw * mix(0.90, 0.95),
  });
}
