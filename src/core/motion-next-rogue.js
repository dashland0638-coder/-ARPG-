/* CHARACTER-REBUILD-NEXT 盗賊: 新しい盗賊の動き(比較用の姿だけ。?dev=1&body=sheet&costume=next)の表。three / state に依存しない。
   仕組みは剣士と同じ(core/motion-next.js・render/motion-next.js)。違うのは、短い刃を左右の手に 1 本ずつ、逆手(刃が小指の側)で持つこと。
   見た目だけ: 判定・入力・コンボ・クールダウン・無敵時間・移動の速さは読むだけで、書かない。型の長さ(dur)も今の型と同じ。
   座標: 腰(waist)の座標系。+Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手)。
     gp / wep = 主武器(R の手。絵の左手の、短く反った刃)、gpL / wepL = もう一方(L の手。絵の右手の、細長い刃)
     wep = [刃の向き 3, 刃の幅の向き 3] */
import { ATTACK_STEP, AGILE } from './motion-next.js';

/* 腕(設定画の盗賊の体、m)。長さは剣士と同じで、肩幅が狭い */
export const ROGUE_ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.4350, shoulderX: 0.2050, shoulderY: 0.4538, palm: Object.freeze([-0.022, -0.127, 0.004]), wristMax: 1.0 });

const H = (gp, wep, gpL, wepL) => Object.freeze({ gp: Object.freeze(gp), wep: Object.freeze(wep), gpL: Object.freeze(gpL), wepL: Object.freeze(wepL) });

/* 武器を手に持っている間の両手。guard = 立って構える(L の長い刃を前で受け、R は腰で待つ)、run = 走る(両手を低く、刃を後ろへ流す)、
   victory = 勝利、barrier = 受け */
export const ROGUE_HOLD = Object.freeze({
  guard:   H([0.300, 0.020, 0.200], [0.34, -0.62, -0.70, 0.90, 0.0, 0.44],   [-0.215, 0.165, 0.390], [-0.74, -0.52, 0.10, 0.10, 0.0, 0.99]),
  run:     H([0.300, -0.020, 0.080], [0.22, -0.42, -0.88, 0.97, 0.0, 0.24],  [-0.300, -0.010, 0.080], [-0.22, -0.42, -0.88, -0.97, 0.0, 0.24]),
  victory: H([0.120, 0.330, 0.300], [0.62, -0.10, -0.40, 0.2, 0.9, 0.1],     [-0.340, -0.060, 0.060], [-0.30, -0.80, 0.30, 0.0, 0.3, 0.95]),
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R' }, o));

/* 通常攻撃 4 段と、スキルの型。溜めは短く、足と腰が先に出て、手が遅れて鞭のように走る。1 = R の手、2 = L の手、3 = 両手を外へ開く、
   4(疾風連撃と同じ型)= 低く踏み込んで R → L の 2 突き。最後のフレームは戻りの途中で、次の段へそのまま流れる */
export function buildRogueClips(st){
  const S = (o) => K(0, Object.assign({}, st, ROGUE_HOLD.guard, o));
  return {
    basic: [
      S({ e: 'smooth' }),
      K(0.14, { e: 'snap', push: -0.03, drop: 0.15, waist: [0.10, 0.82, -0.12], gp: [0.38, 0.27, -0.02], wep: [0.62, -0.22, -0.75, 0.62, 0.0, 0.78],
                gpL: [-0.14, 0.25, 0.34], wepL: [-0.76, -0.50, 0.02, 0.1, 0, 0.99], hipL: -0.26, hipR: 0.22, kneeL: 0.30, kneeR: 0.24 }),
      K(0.32, { e: 'smooth', push: 0.15, drop: 0.15, waist: [0.22, 0.02, 0.04], gp: [0.16, 0.31, 0.53], wep: [0.42, -0.16, 0.89, -0.90, 0.0, 0.42],
                gpL: [-0.22, 0.16, 0.26], wepL: [-0.72, -0.60, -0.20, 0.1, 0, 0.99], hipL: -0.34, hipR: 0.30, kneeL: 0.36, kneeR: 0.12 }),
      K(0.52, { e: 'settle', push: 0.18, drop: 0.13, waist: [0.22, -0.72, 0.13], gp: [-0.20, 0.27, 0.42], wep: [-0.62, -0.22, 0.75, -0.75, 0.0, -0.62],
                gpL: [-0.32, 0.07, 0.08], wepL: [-0.45, -0.62, -0.62, 0.5, 0, 0.85], hipL: -0.36, hipR: 0.32, kneeL: 0.36, kneeR: 0.10 }),
      K(1.00, { push: 0.13, drop: 0.10, waist: [0.16, -0.66, 0.06], gp: [-0.10, 0.20, 0.36], wep: [-0.50, -0.45, 0.70, -0.80, 0.0, -0.58],
                gpL: [-0.35, 0.12, 0.02], wepL: [-0.50, -0.45, -0.74, 0.6, 0, 0.80], hipL: -0.30, hipR: 0.28, kneeL: 0.30, kneeR: 0.12 }),
    ],
    basic2: [
      S({ e: 'smooth' }),
      K(0.12, { e: 'snap', push: 0.02, drop: 0.18, waist: [0.24, -0.84, 0.14], gp: [0.02, 0.18, 0.38], wep: [0.10, -0.80, 0.50, -0.90, 0.0, 0.2],
                gpL: [-0.38, 0.24, -0.02], wepL: [-0.62, -0.12, -0.77, -0.62, 0, 0.78], hipL: -0.26, hipR: 0.24, kneeL: 0.32, kneeR: 0.18 }),
      K(0.32, { e: 'smooth', push: -0.05, drop: 0.11, waist: [0.12, 0.04, 0.0], gp: [0.24, 0.10, 0.24], wep: [0.40, -0.75, -0.40, 0.7, 0.0, 0.7],
                gpL: [-0.14, 0.33, 0.53], wepL: [-0.40, 0.02, 0.92, 0.92, 0, 0.40], hipL: -0.30, hipR: 0.26, kneeL: 0.30, kneeR: 0.14 }),
      K(0.52, { e: 'settle', push: -0.06, drop: 0.06, waist: [0.02, 0.80, -0.14], gp: [0.32, 0.04, 0.06], wep: [0.42, -0.62, -0.66, 0.8, 0.0, 0.5],
                gpL: [0.18, 0.36, 0.42], wepL: [0.66, 0.16, 0.73, 0.73, 0, -0.66], hipL: -0.30, hipR: 0.26, kneeL: 0.28, kneeR: 0.14 }),
      K(1.00, { push: -0.03, drop: 0.09, waist: [0.12, 0.58, -0.06], gp: [0.32, 0.08, 0.06], wep: [0.45, -0.55, -0.70, 0.8, 0.0, 0.5],
                gpL: [0.08, 0.28, 0.40], wepL: [0.40, -0.10, 0.90, 0.9, 0, -0.40], hipL: -0.26, hipR: 0.24, kneeL: 0.26, kneeR: 0.14 }),
    ],
    spin: [   // 3 段目・双刃旋風: 胸の前で交差 → 腰を切りながら両手を外へ開く
      S({ e: 'smooth' }),
      K(0.20, { e: 'snap', push: -0.02, drop: 0.20, waist: [0.36, 0.92, 0.0], gp: [-0.10, 0.34, 0.33], wep: [-0.86, -0.30, 0.10, 0.1, 0.0, 0.99],
                gpL: [0.10, 0.20, 0.36], wepL: [0.86, -0.34, 0.10, 0.1, 0, 0.99], hipL: -0.30, hipR: 0.24, kneeL: 0.40, kneeR: 0.30 }),
      K(0.38, { e: 'smooth', push: 0.08, drop: 0.16, waist: [0.16, 0.16, 0.0], gp: [0.17, 0.35, 0.51], wep: [-0.20, 0.0, 0.98, 0.98, 0.0, 0.20],
                gpL: [-0.17, 0.27, 0.51], wepL: [0.20, -0.06, 0.98, -0.98, 0, 0.20], hipL: -0.34, hipR: 0.30, kneeL: 0.34, kneeR: 0.16 }),
      K(0.58, { e: 'settle', push: 0.12, drop: 0.09, waist: [-0.06, -0.86, 0.0], gp: [0.50, 0.36, 0.24], wep: [0.86, 0.08, 0.50, 0.50, 0.0, -0.86],
                gpL: [-0.50, 0.24, 0.20], wepL: [-0.86, -0.10, 0.50, -0.50, 0, -0.86], hipL: -0.32, hipR: 0.30, kneeL: 0.28, kneeR: 0.12 }),
      K(1.00, { push: 0.06, drop: 0.09, waist: [0.08, -0.52, 0.0], gp: [0.42, 0.20, 0.16], wep: [0.80, -0.36, -0.10, 0.1, 0.0, 0.99],
                gpL: [-0.42, 0.14, 0.14], wepL: [-0.80, -0.40, -0.10, 0.1, 0, 0.99], hipL: -0.28, hipR: 0.26, kneeL: 0.28, kneeR: 0.16 }),
    ],
    dash: [   // 4 段目・疾風連撃: 低く踏み込み、R の突き → 腰を返して L の突き
      S({ e: 'smooth', push: 0.02 }),
      K(0.18, { e: 'snap', push: 0.06, drop: 0.15, waist: [0.30, 0.62, 0.0], gp: [0.33, 0.33, -0.04], wep: [0.30, 0.16, -0.94, 0.9, 0.0, 0.3],
                gpL: [-0.22, 0.20, 0.36], wepL: [-0.72, -0.55, 0.2, 0.2, 0, 0.98], hipL: -0.40, hipR: 0.30, kneeL: 0.52, kneeR: 0.30 }),
      K(0.36, { e: 'smooth', push: 0.20, drop: 0.22, waist: [0.44, -0.34, 0.0], gp: [0.06, 0.34, 0.58], wep: [0.02, -0.34, 0.94, 0.0, 0.94, 0.34],
                gpL: [-0.36, 0.20, -0.02], wepL: [-0.34, 0.02, -0.94, -0.9, 0, 0.3], hipL: -0.52, hipR: 0.46, kneeL: 0.56, kneeR: 0.16 }),
      K(0.58, { e: 'settle', push: 0.27, drop: 0.22, waist: [0.44, 0.46, 0.0], gp: [0.32, 0.12, 0.10], wep: [0.30, -0.40, -0.80, 0.9, 0.0, 0.3],
                gpL: [-0.04, 0.33, 0.58], wepL: [-0.02, -0.30, 0.95, 0.0, 0.95, 0.30], hipL: -0.54, hipR: 0.48, kneeL: 0.56, kneeR: 0.14 }),
      K(1.00, { push: 0.12, drop: 0.14, waist: [0.28, 0.36, 0.0], gp: [0.31, 0.08, 0.14], wep: [0.32, -0.55, -0.76, 0.9, 0.0, 0.4],
                gpL: [-0.16, 0.26, 0.42], wepL: [-0.50, -0.45, 0.70, 0.8, 0, 0.50], hipL: -0.40, hipR: 0.36, kneeL: 0.40, kneeR: 0.20 }),
    ],
    skill2: [ // 投げナイフ: 耳の後ろへ引き、肘から先に出して振り抜く
      S({ e: 'smooth' }),
      K(0.28, { e: 'snap', push: 0.02, drop: 0.07, waist: [-0.10, 0.70, -0.10], gp: [0.30, 0.66, -0.02], wep: [0.30, 0.50, -0.80, 0.9, 0.0, 0.3],
                gpL: [-0.14, 0.36, 0.44], wepL: [-0.80, -0.40, 0.2, 0.2, 0, 0.98], hipL: -0.10, hipR: 0.24, kneeL: 0.18, kneeR: 0.30 }),
      K(0.50, { e: 'settle', push: 0.10, drop: 0.12, waist: [0.30, -0.44, 0.06], gp: [0.02, 0.36, 0.58], wep: [0.0, -0.20, 0.98, 0.98, 0.0, 0.0],
                gpL: [-0.36, 0.14, 0.04], wepL: [-0.45, -0.50, -0.74, 0.5, 0, 0.8], hipL: -0.36, hipR: 0.32, kneeL: 0.34, kneeR: 0.10 }),
      K(1.00, { push: 0.05, drop: 0.08, waist: [0.20, -0.30, 0.04], gp: [0.06, 0.12, 0.42], wep: [0.20, -0.75, 0.55, 0.9, 0.0, -0.2],
                gpL: [-0.32, 0.16, 0.14], wepL: [-0.60, -0.55, -0.45, 0.4, 0, 0.9], hipL: -0.28, hipR: 0.26, kneeL: 0.28, kneeR: 0.14 }),
    ],
    retreat: [ // 影退きの一閃: 沈んで斬り上げ、後ろへ退く
      S({ e: 'smooth' }),
      K(0.18, { e: 'snap', push: 0.04, drop: 0.16, waist: [0.34, 0.56, 0.0], gp: [0.34, -0.02, 0.06], wep: [0.40, -0.70, -0.55, 0.8, 0.0, 0.5],
                gpL: [-0.16, 0.24, 0.36], wepL: [-0.76, -0.50, 0.1, 0.1, 0, 0.99], hipL: -0.34, hipR: 0.24, kneeL: 0.46, kneeR: 0.36 }),
      K(0.40, { e: 'smooth', push: 0.02, drop: 0.06, waist: [0.02, -0.20, 0.06], gp: [0.05, 0.42, 0.52], wep: [0.30, 0.20, 0.93, -0.5, 0.85, 0.0],
                gpL: [-0.30, 0.18, 0.18], wepL: [-0.65, -0.55, -0.40, 0.4, 0, 0.9], hipL: -0.20, hipR: 0.24, kneeL: 0.20, kneeR: 0.20 }),
      K(0.58, { e: 'settle', push: -0.05, drop: 0.05, waist: [-0.12, -0.50, 0.10], gp: [-0.12, 0.66, 0.36], wep: [-0.35, 0.80, 0.48, -0.8, 0.0, -0.6],
                gpL: [-0.36, 0.14, 0.06], wepL: [-0.55, -0.50, -0.60, 0.5, 0, 0.85], hipL: -0.14, hipR: 0.24, kneeL: 0.16, kneeR: 0.26 }),
      K(1.00, { push: -0.02, drop: 0.10, waist: [0.14, -0.10, 0.04], gp: [0.18, 0.26, 0.34], wep: [0.30, -0.50, 0.40, 0.9, 0.0, 0.0],
                gpL: [-0.26, 0.20, 0.24], wepL: [-0.74, -0.52, -0.10, 0.1, 0, 0.99], hipL: -0.20, hipR: 0.24, kneeL: 0.30, kneeR: 0.30 }),
    ],
    barrier: [ // 両の刃を胸の前で交差させて受ける。窓が終わるまで保つ
      S({ e: 'snap' }),
      ...[0.12, 0.76].map(t => K(t, { e: t < 0.5 ? 'smooth' : 'settle', drop: 0.12, waist: [0.16, 0.06, 0.0], gp: [-0.03, 0.36, 0.42], wep: [-0.70, 0.62, 0.34, 0.0, -0.4, 0.9],
                gpL: [0.03, 0.29, 0.46], wepL: [0.70, 0.62, 0.34, 0.0, -0.4, 0.9], hipL: -0.26, hipR: 0.26, kneeL: 0.34, kneeR: 0.30 })),
      K(1.00, Object.assign({}, ROGUE_HOLD.guard, { drop: 0.08, waist: [0.14, 0.20, 0.0], hipL: -0.22, hipR: 0.24, kneeL: 0.26, kneeR: 0.26 })),
    ],
  };
}
/** ゲームの型の名前 → 上の表の名前 */
export function rogueClipName(n){ return n === 'basic3' ? 'spin' : n === 'basic4' ? 'dash' : n; }

/* 収めた 2 本(腰の座標系): 腰の横の後ろ、ズボンの外側。刃は下・後ろ。hilt = 握りの中心 */
export const ROGUE_STOW = Object.freeze({
  gp: Object.freeze([0.265, -0.115, -0.170]), wep: Object.freeze([0.16, -0.80, -0.58, 0.0, -0.58, 0.80]),
  gpL: Object.freeze([-0.265, -0.115, -0.170]), wepL: Object.freeze([-0.16, -0.80, -0.58, 0.0, -0.58, 0.80]),
  reach: 0.34,   // 抜く時、手が柄へ届くまで(0..1)
  out: 0.16,     // 手と腰の間を回す、外への膨らみ(m)
});

/* 足: 剣士は据えて振る。盗賊は 1 段ごとに両足を小さく速く踏み替える(quick = 体が前へ出なくても足を運ぶ。前後の足は入れ替えない)。
   hop = 足を上げる高さ(m)。1 段目 前へ小さく差し込む → 2 段目 半歩引いて返す → 3 段目 横へ開いて腰を回す → 4 段目 低く深く踏み込む */
const PLANT = Object.freeze({ lead: 'L', quick: true, min: 0.05, hold: 0.26, hop: 0.11, fwd: 0.36, back: -0.24, side: 0.235, step: Object.freeze([0.00, 0.28]), gather: Object.freeze([0.20, 0.46]), lift: 0.045 });
export const ROGUE_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT,
  basic2: Object.freeze(Object.assign({}, PLANT, { fwd: 0.10, back: -0.36, side: 0.215 })),
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.27, back: -0.17, side: 0.320, gather: Object.freeze([0.16, 0.36]) })),
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.46, back: -0.42, side: 0.255, step: Object.freeze([0.00, 0.26]), gather: Object.freeze([0.24, 0.50]), lift: 0.08 })),
}));

/* 上体・回避 */
export const ROGUE_BODY = Object.freeze({
  lean: 0.05, runLean: 0.17, runLeanFree: 0.03, armRun: 0.26, armWalk: 0.07, elbowRun: 0.95,
  idleSway: 0.026, idleBreath: 0.016, idleRate: 0.95,          // 重心を細かく移す
  armOut: 0.15,                                                 // 立ち・歩きで、腕を腰の小物入れの外へ開く
  holdRun: 0.12, holdWalk: 0.04,                                 // 走り・歩きで手が前後に振れる幅(m)
});
export const ROGUE_DODGE = Object.freeze({ waist: 0.52, head: -0.42, hipF: -1.15, kneeF: 1.70, hipB: 0.80, kneeB: 0.40 });
/* 身軽さ: 剣士(AGILE)より向き直り・踏み出し・置き直しが速い。移動の速さ・入力の応答は同じ(見た目だけ) */
export const ROGUE_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 30, phaseSpeed: 4.4, phaseCycle: 0.30, snapRest: true, peel: 2.4, clear: 0.010, clearMax: 0.07, settleTime: 0.100, settleDist: 0.13, settleRest: 22 }));
/** 構えて立つ間の弾み(m、沈む側)。1 秒に約 2 回、つま先で軽く */
export function rogueBounce(t){ return 0.013 * (1 - Math.cos(t * Math.PI * 2 * 1.9)); }

/** 歩行の表: 細かい足捌き。剣士より歩幅を詰め、歩数を増やす(走り: 剣士は毎秒 約 4.4 歩、盗賊は 約 7 歩)。
    足は低く、接地は短く、上下は小さく。移動の速さ(m/s)は変えない */
export function rogueGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.70, 0.88),
    stance: g.stance * mix(0.88, 0.90),
    lift: g.lift * mix(1.00, 1.05),
    bob: g.bob * 0.55,
    crouch: g.crouch + mix(0.020, 0.030),
    yaw: g.yaw * mix(1.00, 1.05),
  });
}
