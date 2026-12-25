/* CHARACTER-REBUILD-NEXT 影の旅人: 新しい影の旅人の動きの表。three / state に依存しない。
   仕組みはほかの職と同じ(core/motion-next.js・render/motion-next.js の gripHands)。武器は持たない。
   攻撃は影を指揮する舞のように、腰から手へ一続きに流れ、地面の影の巨大な手がその動きを大きくなぞる。足音を立てず滑るように歩き、裂けた裾だけが遅れて付いて来る。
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
const LOW = Object.freeze({ hipL: -0.40, hipR: 0.26, kneeL: 0.56, kneeR: 0.44 }), STEP = Object.freeze({ hipL: -0.26, hipR: 0.26, kneeL: 0.28, kneeR: 0.20 });
const DEEP = Object.freeze({ hipL: -0.56, hipR: 0.28, kneeL: 0.78, kneeR: 0.70 });   // 沈む / 踏み込む / 深く沈む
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
    /* 通常の 3 段は、一続きの舞: 前の段の振り抜きが、次の段の溜めになる(段の間で構えへ戻らない)。
       腰が先に回り、手が後から付いて来る。左手は右手と釣り合う向きへ流れる */
    // 1 段目・突き上げ: 右の腰の後ろへ沈めた手を、体ごと返しながら天へすくい上げる。左手は後ろへ流れて釣り合う
    basic: [
      S({ e: 'smooth', drop: 0.10, waist: [0.20, -0.38, 0.04], hL: [-0.430, -0.190, 0.060], bL: UP, hR: [0.310, 0.000, 0.400] }),
      F(0.12, { e: 'smooth', push: -0.04, drop: 0.19, waist: [0.40, -0.66, 0.10], hL: [-0.520, -0.180, -0.120], bL: UP, hR: [0.300, 0.160, 0.560], bR: [0.30, 0.90, 0.30], ...LOW }),
      F(C.basic, { e: 'settle', push: 0.10, drop: 0.05, waist: [-0.08, 0.42, -0.09], hL: [-0.240, 0.800, 0.620], bL: UP, rL: 0.5, hR: [0.660, 0.040, -0.360], bR: [0.20, 0.30, -0.93], ...STEP }),
      F(0.64, { e: 'smooth', push: 0.11, drop: 0.03, waist: [-0.24, 0.84, -0.17], hL: [0.020, 1.040, 0.320], bL: [-0.80, 0.55, 0.22], rL: 0.4, hR: [0.690, 0.260, -0.500], bR: [0.20, 0.40, -0.89], ...STEP }),
      F(1.00, { push: 0.05, drop: 0.10, waist: [0.03, 0.90, -0.03], hL: [0.300, 0.560, 0.560], bL: [-0.10, 0.98, 0.15], hR: [0.560, 0.040, -0.260], bR: [0.20, 0.20, -0.96], ...STEP }),
    ],
    // 2 段目・薙ぎ払い: 左の肩の外に残った手を、腰の返しで右の後ろまで大きく払う。両腕は開き続け、手は高く抜けて次の掲げへ
    basic2: [
      S({ e: 'smooth', drop: 0.11, waist: [0.05, 0.92, 0.00], hL: [0.310, 0.540, 0.560], bL: [-0.10, 0.98, 0.15], hR: [0.550, 0.040, -0.250], bR: [0.20, 0.20, -0.96] }),
      F(0.12, { e: 'smooth', drop: 0.17, waist: [0.18, 1.10, 0.10], hL: [0.420, 0.440, 0.520], bL: [0.20, 0.96, 0.15], hR: [0.500, 0.060, -0.260], bR: [0.20, 0.20, -0.96], ...LOW }),
      F(C.basic2, { e: 'settle', push: 0.10, drop: 0.16, waist: [0.18, 0.02, -0.04], hL: [-0.440, 0.380, 0.700], bL: [0.10, 0.98, 0.10], hR: [0.600, 0.000, -0.060], bR: [0.60, 0.40, 0.69], ...LOW }),
      F(0.68, { e: 'smooth', push: 0.12, drop: 0.14, waist: [0.10, -0.80, -0.20], hL: [-0.840, 0.440, 0.040], bL: [0.10, 0.97, -0.20], rL: 0.4, hR: [0.560, 0.060, 0.460], bR: [-0.20, 0.30, 0.93], ...LOW }),
      F(1.00, { push: 0.05, drop: 0.08, waist: [0.00, -0.66, -0.12], hL: [-0.780, 0.640, -0.100], bL: [0.40, 0.88, 0.00], rL: 0.6, hR: [0.560, 0.260, 0.440], bR: [-0.50, 0.60, 0.62], ...STEP }),
    ],
    // 3 段目・握砕: 開いた両腕がそのまま天へ昇り(影の手が立つ)、のび切ってから、全身で前へ握り下ろす(握り潰す瞬間 = 0.56)
    basic3: [
      S({ e: 'smooth', drop: 0.08, waist: [-0.02, -0.62, -0.11], hL: [-0.780, 0.660, -0.080], bL: [0.40, 0.88, 0.00], rL: 0.6, hR: [0.560, 0.280, 0.430], bR: [-0.50, 0.60, 0.62] }),
      F(C.basic3, { e: 'smooth', lift: 0.02, drop: 0.02, waist: [-0.20, -0.10, 0], hL: [-0.700, 0.840, 0.180], bL: PALM, rL: 0.9, hR: [0.700, 0.820, 0.180], bR: [-0.96, 0.26, 0.06], rR: 0.9, ...STEP }),
      F(0.38, { e: 'smooth', lift: 0.04, drop: 0, waist: [-0.32, 0.06, 0], hL: [-0.580, 0.980, 0.080], bL: PALM, rL: 0.8, hR: [0.600, 0.960, 0.080], bR: [-0.96, 0.26, 0.06], rR: 0.8, ...STEP }),
      F(0.48, { e: 'smooth', push: 0.07, drop: 0.12, waist: [0.14, 0.12, 0], hL: [-0.360, 0.520, 0.700], bL: PALM, rL: 0.8, hR: [0.380, 0.490, 0.680], bR: [-0.96, 0.26, 0.06], rR: 0.8, ...DEEP }),
      F(WANDERER_GRAB_CLOSE_FRAC, { e: 'settle', push: 0.14, drop: 0.27, waist: [0.58, 0.20, 0], hL: [-0.100, -0.080, 0.720], bL: [0.30, 0.95, 0.10], hR: [0.140, -0.100, 0.620], bR: [-0.30, 0.95, 0.10], ...DEEP }),
      F(0.74, { e: 'smooth', push: 0.13, drop: 0.25, waist: [0.54, 0.16, 0.02], hL: [-0.130, -0.190, 0.660], bL: [0.30, 0.95, 0.10], hR: [0.160, -0.190, 0.560], bR: [-0.30, 0.95, 0.10], ...DEEP }),
      F(1.00, { push: 0.02, drop: 0.11, waist: [0.20, -0.18, 0.03], hL: [-0.370, -0.180, 0.200], bL: [-0.60, 0.40, 0.69], hR: [0.320, -0.120, 0.340], bR: [0.00, 0.30, 0.95], ...STEP }),
    ],
    // 影残し: 腰の後ろから手のひらを突き出し、その手を前へ残したまま、体だけが後ろへ抜ける
    retreat: [
      S({ e: 'smooth', drop: 0.06, waist: [0.10, -0.34, 0], hL: [-0.340, 0.020, 0.220], bL: PALM, rL: 0.6, hR: [0.300, 0.060, 0.440] }),
      F(C.retreat, { e: 'settle', push: 0.08, drop: 0.11, waist: [0.22, 0.62, -0.06], hL: [-0.040, 0.380, 0.860], bL: PALM, rL: 1, hR: [0.660, 0.060, -0.440], ...LOW }),
      F(0.58, { e: 'smooth', drop: 0.15, waist: [0.30, 0.44, -0.04], hL: [-0.110, 0.330, 0.840], bL: PALM, rL: 0.9, hR: [0.700, 0.160, -0.400], ...LOW }),
      F(1.00, { drop: 0.06, waist: [0.10, 0.16, 0], hL: [-0.270, -0.020, 0.440], bL: [0.10, 0.30, 0.95], rL: 0.2, hR: [0.400, -0.210, 0.060], ...STEP }),
    ],
    // 影渡り: 掲げた手を、体ごと沈んで地面へ押し出す。影の手がそこから這い出す
    shadowPass: [
      S({ e: 'smooth', waist: [0.02, -0.20, 0] }),
      F(0.14, { e: 'snap', drop: 0.03, waist: [-0.12, -0.46, 0.06], hL: [-0.460, 0.780, 0.120], bL: DOWN, hR: [0.300, 0.060, 0.420] }),
      F(C.shadowPass, { e: 'settle', push: 0.10, drop: 0.23, waist: [0.52, 0.42, 0], hL: [-0.110, -0.120, 0.760], bL: DOWN, hR: [0.640, 0.120, -0.340], ...DEEP }),
      F(0.68, { e: 'smooth', push: 0.10, drop: 0.21, waist: [0.46, 0.50, 0], hL: [-0.060, -0.060, 0.760], bL: DOWN, hR: [0.660, 0.180, -0.360], ...DEEP }),
      F(1.00, { push: 0.02, drop: 0.08, waist: [0.14, 0.18, 0], hL: [-0.260, -0.110, 0.400], bL: [0.10, 0.20, 0.97], hR: [0.400, -0.210, 0.060], ...STEP }),
    ],
    // 回避からの一撃: 低いまま、手のひらを返して前へすくう
    dash: [
      S({ e: 'smooth', drop: 0.14, waist: [0.34, -0.50, 0.06], hL: [-0.420, -0.200, 0.040], bL: UP, hR: [0.280, 0.040, 0.440] }),
      F(C.dash, { e: 'settle', push: 0.10, drop: 0.11, waist: [0.12, 0.56, -0.07], hL: [-0.080, 0.360, 0.820], bL: UP, rL: 0.3, hR: [0.640, 0.080, -0.420], ...LOW }),
      F(0.56, { e: 'smooth', push: 0.10, drop: 0.08, waist: [0.02, 0.76, -0.10], hL: [0.040, 0.800, 0.620], bL: UP, rL: 0.3, hR: [0.660, 0.160, -0.480], ...LOW }),
      F(1.00, { push: 0.03, drop: 0.06, waist: [0.04, 0.34, -0.02], hL: [-0.110, 0.200, 0.440], bL: [-0.50, 0.50, 0.70], hR: [0.410, -0.180, 0.020], ...STEP }),
    ],
    // 切り上げ: 沈めた両手で掬い上げ、のび切る
    spin: [
      S({ e: 'smooth', drop: 0.16, waist: [0.36, -0.10, 0], hL: [-0.280, -0.230, 0.310], bL: UP, hR: [0.280, -0.230, 0.310], bR: [0.97, 0.20, 0.12] }),
      F(C.spin, { e: 'settle', push: 0.05, lift: 0.02, drop: 0, waist: [-0.16, 0.08, 0], hL: [-0.340, 0.900, 0.420], bL: UP, rL: 0.4, hR: [0.340, 0.870, 0.420], bR: [0.97, 0.20, 0.12], rR: 0.4, ...STEP }),
      F(0.56, { e: 'smooth', push: 0.05, lift: 0.02, drop: 0, waist: [-0.26, 0.10, 0], hL: [-0.520, 0.980, 0.120], bL: UP, rL: 0.4, hR: [0.520, 0.950, 0.120], bR: [0.97, 0.20, 0.12], rR: 0.4, ...STEP }),
      F(1.00, { drop: 0.05, waist: [0.04, 0.10, 0], hL: [-0.400, 0.180, 0.320], bL: [-0.80, 0.30, 0.50], hR: [0.420, 0.080, 0.260], bR: [0.60, 0.20, 0.77], ...STEP }),
    ],
    // 影送り: 沈んで両手を胸の前へ集め(〜0.32)、0.45 で一気に両腕を開く。まわりの影の手が一斉に倒れ込む
    ult: [
      S({ e: 'smooth' }),
      F(0.32, { e: 'snap', drop: 0.28, waist: [0.60, 0.06, 0], hL: [-0.050, 0.000, 0.430], bL: [0.55, 0.80, 0.20], hR: [0.070, -0.050, 0.390], bR: [-0.55, 0.80, 0.20], ...DEEP }),
      F(C.ult, { e: 'settle', lift: 0.03, drop: 0, waist: [-0.18, 0.04, 0], hL: [-0.780, 0.680, 0.200], bL: PALM, rL: 0.9, hR: [0.780, 0.680, 0.200], bR: [-0.96, 0.26, 0.06], rR: 0.9, ...STEP }),
      F(0.72, { e: 'smooth', lift: 0.02, drop: 0, waist: [-0.26, 0.04, 0], hL: [-0.820, 0.600, 0.020], bL: PALM, rL: 0.9, hR: [0.820, 0.600, 0.020], bR: [-0.96, 0.26, 0.06], rR: 0.9, ...STEP }),
      end,
    ],
  };
}
export function wandererClipName(n){ return n === 'uppercut' ? 'spin' : n; }

/* 足: 踏み込み(0.30 m)の分だけ前足を送り、後ろ足を寄せる */
const PLANT = Object.freeze({ lead: 'L', quick: true, min: 0.06, hold: 0.34, hop: 0.03, fwd: 0.32, back: -0.34, side: 0.215, step: Object.freeze([0.02, 0.30]), gather: Object.freeze([0.28, 0.54]), lift: 0.030 });
export const WANDERER_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT, basic2: PLANT,
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.44, back: -0.38, side: 0.250, step: Object.freeze([0.26, 0.52]), gather: Object.freeze([0.50, 0.70]) })),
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
