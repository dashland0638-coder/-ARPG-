/* CHARACTER-REBUILD-NEXT 影の旅人: 新しい影の旅人の動きの表。three / state に依存しない。
   仕組みはほかの職と同じ(core/motion-next.js・render/motion-next.js の gripHands)。武器は持たない。体は据えたまま、手だけが静かに動き、
   地面の影の巨大な手がその動きを大きくなぞる。足音を立てず滑るように歩き、裂けた裾だけが遅れて付いて来る。
   見た目だけ: 影の手が当たる時刻(core/wanderer-style.js WANDERER_STRIKE)・型の長さ・移動の速さは今のまま。
   座標: +Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手)。hL / hR = 骨の L / R の手の所(L = キャラクターの右手)、bL / bR = その親指の側の向き。
   どちらも腰の位置を原点にした、体の向きのままの座標系(m)。rL / rR = 指先を起こす割合(手のひらを相手へ向ける) */
import { AGILE, ARM, ATTACK_STEP, BODY } from './motion-next.js';
import { WANDERER_CLIP_CONTACT, WANDERER_GRAB_CLOSE_FRAC } from './wanderer-style.js';

export const WANDERER_ARM = Object.freeze(Object.assign({}, ARM, { wristMax: 1.15 }));   // 体は剣士と同じ寸法
const P = (o) => Object.freeze(Object.assign({ bL: [0.12, -0.10, 0.99], bR: [-0.12, -0.10, 0.99], rL: 0, rR: 0 }, o));
export const WANDERER_HOLD = Object.freeze({
  // 休め: 腕を自然に下ろす(設定画の立ち方。両腕は外套の内)
  rest: P({ hL: [-0.330, -0.305, 0.080], hR: [0.345, -0.300, 0.060] }),
  // 構え: 右手だけがわずかに前へ開き、影を呼ぶ用意をする
  guard: P({ hL: [-0.330, -0.130, 0.300], bL: [-0.42, 0.10, 0.90], hR: [0.350, -0.250, 0.130], bR: [-0.05, -0.05, 1] }),
  run: P({ hL: [-0.340, -0.260, -0.060], hR: [0.350, -0.260, -0.060] }),                   // 走り・回避: 腕を振らず、後ろへ流す
  aim: P({ hL: [-0.330, 0.020, 0.080], bL: [0.30, 0.60, 0.74], hR: [0.200, 0.080, 0.520], bR: [-0.96, 0.10, 0.10], rR: 0.8 }),   // 溜め: 右手を引き、左の手のひらを前へ
  victory: P({ hL: [-0.110, 0.170, 0.330], bL: [0.40, 0.90, 0.10], hR: [0.345, -0.290, 0.080] }),                               // 勝利: 右手を襟元へ
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R', both: 0 }, o));
const REST_LEGS = Object.freeze({ hipL: -0.10, hipR: 0.11, kneeL: 0.12, kneeR: 0.11 });
export const WANDERER_REST = Object.freeze({ L: Object.freeze([-0.10, -0.04, 0.12]), R: Object.freeze([0.11, 0.04, 0.11]) });
const UP = Object.freeze([-0.97, 0.20, 0.12]), DOWN = Object.freeze([0.97, 0.16, 0.16]), PALM = Object.freeze([0.96, 0.26, 0.06]);   // 右手の向き: 手のひらが上 / 下 / 前

/** st = 構え(STANCE.wanderer)のフレーム */
export function buildWandererNextClips(st){
  const G = WANDERER_HOLD.guard, C = WANDERER_CLIP_CONTACT;
  const base = { hL: G.hL, bL: G.bL, hR: G.hR, bR: G.bR, rL: 0, rR: 0 };
  const S = (o) => K(0, Object.assign({}, st, REST_LEGS, { push: 0, lift: 0, drop: 0.02 }, base, o));
  const F = (t, o) => K(t, Object.assign({ push: 0, lift: 0, drop: 0.02 }, REST_LEGS, base, o));
  const end = F(1.00, { waist: [0.03, 0.06, 0] });
  return {
    // 1 段目・突き上げ: 下ろした右手の手のひらを返し、すくい上げる。影の手が足元から突き上げる
    basic: [
      S({ e: 'smooth', waist: [0.05, 0.04, 0] }),
      F(0.12, { e: 'smooth', drop: 0.05, waist: [0.12, -0.10, 0.02], hL: [-0.300, -0.220, 0.285], bL: UP }),
      F(C.basic, { e: 'smooth', lift: 0.005, drop: 0.01, waist: [-0.05, 0.16, -0.02], hL: [-0.210, 0.660, 0.560], bL: UP, rL: 0.3, hR: [0.375, -0.275, 0.020] }),
      F(0.62, { e: 'smooth', waist: [-0.03, 0.13, -0.01], hL: [-0.230, 0.580, 0.560], bL: UP, rL: 0.3, hR: [0.370, -0.270, 0.050] }),
      end,
    ],
    // 2 段目・薙ぎ払い: 左の肩の前から、手の甲で外へ払う。胸が先に開き、腕が後から付いて来る
    basic2: [
      S({ e: 'smooth', waist: [0.02, 0.14, 0], hL: [-0.150, 0.200, 0.480], bL: [-0.50, 0.80, 0.30] }),
      F(0.12, { e: 'smooth', drop: 0.04, waist: [0.06, 0.42, 0.02], hL: [0.190, 0.300, 0.440], bL: [0.20, 0.96, 0.15] }),
      F(C.basic2, { e: 'smooth', drop: 0.04, waist: [0.05, -0.34, -0.03], hL: [-0.800, 0.260, 0.330], bL: [0.10, 0.98, 0.10], hR: [0.340, -0.210, 0.200] }),
      F(0.62, { e: 'smooth', drop: 0.03, waist: [0.04, -0.30, -0.02], hL: [-0.810, 0.180, 0.220], bL: [0.10, 0.97, 0.20], hR: [0.345, -0.225, 0.180] }),
      end,
    ],
    // 3 段目・握砕: 両手を開いて影の手を立たせ(〜0.24)、右手をゆっくり握り下ろす(握り潰す瞬間 = 0.56)
    basic3: [
      S({ e: 'smooth', waist: [0.02, -0.06, 0] }),
      F(C.basic3, { e: 'smooth', lift: 0.01, drop: 0, waist: [-0.10, 0.02, 0], hL: [-0.500, 0.560, 0.430], bL: PALM, rL: 0.9, hR: [0.500, 0.300, 0.360], bR: [-0.96, 0.20, 0.10], rR: 0.7 }),
      F(0.40, { e: 'smooth', push: 0.02, drop: 0.02, waist: [-0.04, 0.10, 0], hL: [-0.280, 0.560, 0.590], bL: PALM, rL: 0.8, hR: [0.430, -0.020, 0.250], bR: [-0.60, 0.10, 0.79], rR: 0.3 }),
      F(WANDERER_GRAB_CLOSE_FRAC, { e: 'smooth', push: 0.06, drop: 0.09, waist: [0.20, 0.30, 0], hL: [-0.110, 0.040, 0.480], bL: [0.20, 0.97, 0.10], hR: [0.380, -0.240, 0.020], hipL: -0.22, hipR: 0.24, kneeL: 0.26, kneeR: 0.22 }),
      F(0.80, { e: 'smooth', push: 0.04, drop: 0.07, waist: [0.16, 0.26, 0], hL: [-0.130, 0.020, 0.450], bL: [0.20, 0.97, 0.10], hR: [0.370, -0.245, 0.050], hipL: -0.19, hipR: 0.21, kneeL: 0.23, kneeR: 0.20 }),
      end,
    ],
    // 影残し: 払った手を前へ残したまま、体だけが後ろへ抜ける
    retreat: [
      S({ e: 'smooth', waist: [0.06, 0.10, 0], hL: [-0.180, 0.120, 0.500], bL: PALM, rL: 0.6 }),
      F(C.retreat, { e: 'smooth', drop: 0.07, waist: [0.14, 0.34, 0], hL: [-0.090, 0.260, 0.680], bL: PALM, rL: 1, hR: [0.380, -0.230, -0.050], hipL: -0.30, hipR: 0.26, kneeL: 0.40, kneeR: 0.34 }),
      F(0.58, { e: 'smooth', drop: 0.10, waist: [0.16, 0.26, 0], hL: [-0.130, 0.220, 0.640], bL: PALM, rL: 0.9, hR: [0.390, -0.220, -0.040], hipL: -0.26, hipR: 0.24, kneeL: 0.40, kneeR: 0.36 }),
      F(0.82, { e: 'smooth', drop: 0.05, waist: [0.08, 0.14, 0], hL: [-0.230, 0.050, 0.480], bL: [0.40, 0.40, 0.82], rL: 0.3, hipL: -0.16, hipR: 0.17, kneeL: 0.20, kneeR: 0.18 }),
      end,
    ],
    // 影渡り: 沈んで、手のひらを伏せて地面へ差し出す。影の手がそこから這い出す
    shadowPass: [
      S({ e: 'smooth', waist: [0.06, 0.06, 0] }),
      F(0.14, { e: 'smooth', drop: 0.04, waist: [0.04, -0.12, 0], hL: [-0.300, 0.080, 0.330], bL: DOWN }),
      F(C.shadowPass, { e: 'smooth', push: 0.04, drop: 0.20, waist: [0.44, 0.24, 0], hL: [-0.150, -0.130, 0.600], bL: DOWN, hR: [0.400, -0.160, 0.020], hipL: -0.52, hipR: 0.24, kneeL: 0.72, kneeR: 0.68 }),
      F(0.68, { e: 'smooth', push: 0.04, drop: 0.18, waist: [0.40, 0.22, 0], hL: [-0.155, -0.110, 0.590], bL: DOWN, hR: [0.400, -0.165, 0.030], hipL: -0.48, hipR: 0.23, kneeL: 0.66, kneeR: 0.62 }),
      end,
    ],
    // 回避からの一撃: 低いまま、手のひらを返して前へすくう
    dash: [
      S({ e: 'smooth', drop: 0.10, waist: [0.26, -0.12, 0], hL: [-0.330, -0.280, 0.180], bL: UP }),
      F(C.dash, { e: 'smooth', push: 0.05, drop: 0.09, waist: [0.10, 0.28, 0], hL: [-0.150, 0.180, 0.660], bL: UP, hR: [0.390, -0.230, -0.060], hipL: -0.32, hipR: 0.30, kneeL: 0.36, kneeR: 0.24 }),
      F(0.58, { e: 'smooth', push: 0.04, drop: 0.07, waist: [0.08, 0.22, 0], hL: [-0.180, 0.200, 0.600], bL: UP, hR: [0.385, -0.235, -0.030], hipL: -0.27, hipR: 0.26, kneeL: 0.31, kneeR: 0.22 }),
      end,
    ],
    // 切り上げ: 両手で掬い上げる
    spin: [
      S({ e: 'smooth', drop: 0.08, waist: [0.16, 0.02, 0], hL: [-0.270, -0.190, 0.310], bL: UP, hR: [0.270, -0.190, 0.310], bR: [0.97, 0.20, 0.12] }),
      F(C.spin, { e: 'smooth', lift: 0.02, drop: 0, waist: [-0.13, 0.02, 0], hL: [-0.250, 0.680, 0.330], bL: UP, rL: 0.3, hR: [0.250, 0.660, 0.330], bR: [0.97, 0.20, 0.12], rR: 0.3 }),
      F(0.60, { e: 'smooth', lift: 0.01, drop: 0, waist: [-0.08, 0.03, 0], hL: [-0.270, 0.580, 0.390], bL: UP, rL: 0.3, hR: [0.290, 0.540, 0.380], bR: [0.97, 0.20, 0.12], rR: 0.3 }),
      end,
    ],
    // 影送り: 沈んで両手を胸の前へ集め(〜0.30)、0.45 で静かに両腕を開く。まわりの影の手が一斉に倒れ込む
    ult: [
      S({ e: 'smooth' }),
      F(0.30, { e: 'smooth', drop: 0.18, waist: [0.34, 0.02, 0], hL: [-0.060, 0.020, 0.400], bL: [0.55, 0.80, 0.20], hR: [0.080, -0.030, 0.360], bR: [-0.55, 0.80, 0.20], hipL: -0.46, hipR: 0.12, kneeL: 0.66, kneeR: 0.58 }),
      F(C.ult, { e: 'smooth', lift: 0.02, drop: 0, waist: [-0.14, 0.04, 0], hL: [-0.600, 0.350, 0.260], bL: PALM, rL: 0.8, hR: [0.600, 0.350, 0.260], bR: [-0.96, 0.26, 0.06], rR: 0.8 }),
      F(0.80, { e: 'smooth', lift: 0.01, drop: 0, waist: [-0.09, 0.04, 0], hL: [-0.580, 0.240, 0.280], bL: PALM, rL: 0.7, hR: [0.590, 0.230, 0.280], bR: [-0.96, 0.26, 0.06], rR: 0.7 }),
      end,
    ],
  };
}
export function wandererClipName(n){ return n === 'uppercut' ? 'spin' : n; }

/* 足: 体は据えたまま。踏み込み(0.30 m)の分だけ前足を送り、後ろ足を寄せる */
const PLANT = Object.freeze({ lead: 'L', quick: true, min: 0.05, hold: 0.34, hop: 0.03, fwd: 0.12, back: -0.20, side: 0.150, step: Object.freeze([0.06, 0.32]), gather: Object.freeze([0.36, 0.64]), lift: 0.018 });
export const WANDERER_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT, basic2: PLANT,
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.22, back: -0.24, side: 0.165, step: Object.freeze([0.10, 0.36]), gather: Object.freeze([0.40, 0.62]) })),
}));

export const WANDERER_BODY = Object.freeze(Object.assign({}, BODY, {
  lean: 0.030, runLean: 0.170, runLeanFree: 0, idleSway: 0.010, idleBreath: 0.018, idleRate: 0.34,
  holdRun: 0.030, holdWalk: 0.035, headHold: 0.94,
}));
const tail = (o) => Object.freeze(Object.assign({ knee: 0.26, dir: [0, -1, -0.1], len: 1.00, w: 5.4, z: 0.32, drag: 3.6, max: 0.85, hang: 'back' }, o));
const front = Object.freeze({ dir: [0, -1, 0.1], len: 0.70, w: 8.0, z: 0.40, drag: 1.4, max: 0.50, hang: 'front', inner: 0.02 });
/* 裂けた裾は、体よりゆっくり、大きく遅れて付いて来る(影の 0.45 秒の遅れに合わせる) */
export const WANDERER_AUX = Object.freeze({
  hairF: Object.freeze({ dir: [0, -1, 0.05], len: 0.26, w: 12, z: 0.34, drag: 2.0, max: 0.20 }),
  hairB: Object.freeze({ dir: [0, -1, -0.1], len: 0.24, w: 12, z: 0.36, drag: 2.0, max: 0.24 }),
  ahoge: Object.freeze({ dir: [0, 1, 0], len: 0.10, w: 16, z: 0.20, drag: 1.6, max: 0.30 }),
  hood: Object.freeze({ dir: [0, -1, -0.2], len: 0.45, w: 7.0, z: 0.36, drag: 2.4, max: 0.34 }),
  clothFL: front, clothFR: front, clothBL: tail(), clothBR: tail(),
  capeL: Object.freeze({ dir: [0, -1, 0], len: 0.42, w: 8.0, z: 0.34, drag: 2.0, max: 0.40 }),
  capeR: Object.freeze({ dir: [0, -1, 0], len: 0.42, w: 8.0, z: 0.34, drag: 2.0, max: 0.40 }),
});
/* 回避: 踏み切らず、足元の影へ沈むように膝を抜いて滑る */
export const WANDERER_DODGE_NEXT = Object.freeze({ waist: 0.46, head: -0.24, hipF: -1.05, kneeF: 1.62, hipB: -0.10, kneeB: 1.30 });
export const WANDERER_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 25, phaseSpeed: 3.0, phaseCycle: 0.40, snapRest: true, peel: 1.3, clear: 0.008, clearMax: 0.05, settleTime: 0.15, settleDist: 0.15, settleRest: 16, lead: 0.32, dustRun: 0 }));
/** 歩行の表: 足を上げず、上下動も無い。長い接地で床を滑るように運ぶ。移動の速さ(m/s)は変えない */
export function wandererGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.84, 0.78), stance: g.stance * mix(1.00, 1.00), lift: g.lift * mix(0.80, 1.00),
    bob: g.bob * mix(0.25, 0.35), crouch: g.crouch * mix(1.5, 1.10) + 0.008 * (1 - r), yaw: g.yaw * mix(0.65, 0.75),
  });
}
