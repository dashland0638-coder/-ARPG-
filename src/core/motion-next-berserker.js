/* CHARACTER-REBUILD-NEXT バーサーカー: 新しいバーサーカーの動きの表。three / state に依存しない。
   仕組みは盗賊(左右の手に 1 本ずつ。core/motion-next-rogue.js・render/motion-next.js gripPair)と同じ。違うのは、長い斧と幅広の刃を順手で持ち、
   体ごと振り回すこと: 背中まで振りかぶり、重さに引かれて深くねじれ、低く沈む。
   見た目だけ: 判定・入力・コンボ・クールダウン・スライド・無敵時間・移動の速さは読むだけで、書かない。型の長さ(dur)も今の型と同じ。
   座標: 腰(waist)の座標系。+Z が前、+Y が上、+X が骨の名前の R の側(= キャラクターの左手)。
     gp / wep = 斧(R の手。絵で左肩の上に柄がある側)、gpL / wepL = 幅広の刃(L の手。絵の右腰)。wep = [柄 → 刃先の向き 3, 刃の付いた側 3] */
import { ATTACK_STEP, AGILE, SHEATH } from './motion-next.js';

/* 腕(設定画のバーサーカーの体、m)。長さは剣士と同じで、肩幅が広い */
export const BERSERKER_ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.410, shoulderX: 0.3050, palm: Object.freeze([-0.022, -0.133, 0.004]), wristMax: 1.0 });

const H = (gp, wep, gpL, wepL) => Object.freeze({ gp: Object.freeze(gp), wep: Object.freeze(wep), gpL: Object.freeze(gpL), wepL: Object.freeze(wepL) });
/* guard = 低く広い構え(斧は左の前に立てる。柄が広い袖を通らない向き、幅広の刃は右の前で低く)、run = 走る(両方とも後ろへ引きずるように)、victory = 斧を肩へ */
export const BERSERKER_HOLD = Object.freeze({
  guard:   H([0.580, -0.020, 0.410], [0.30, 0.86, 0.36, 0.88, -0.42, 0.10],   [-0.570, -0.130, 0.330], [-0.34, -0.30, 0.89, 0.0, -0.95, -0.32]),
  run:     H([0.580, -0.130, 0.060], [0.36, 0.30, -0.88, 0.60, -0.80, 0.0],   [-0.580, -0.120, 0.050], [-0.34, -0.22, -0.91, 0.0, -0.97, 0.23]),
  victory: H([0.370, 0.250, 0.270], [0.22, 0.84, -0.50, 0.95, -0.10, 0.25],   [-0.480, -0.120, 0.120], [-0.30, -0.62, 0.72, 0.0, -0.76, -0.65]),
});

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'R' }, o));
const LOW = Object.freeze({ hipL: -0.40, hipR: 0.40, kneeL: 0.50, kneeR: 0.24 });
const WIDE = Object.freeze({ hipL: -0.26, hipR: 0.28, kneeL: 0.36, kneeR: 0.30 });

/* 通常攻撃 4 段と、スキル・必殺技の型。1 = 斧を肩の後ろから袈裟に、2 = 返す体で幅広の刃を横に薙ぐ、3 = 両方をまとめて体ごと反対へ振り回す、
   4 = 両方を頭の上から叩きつける。最後のフレームは振り抜いた先に残り、次の段がそのねじれから出る */
export function buildBerserkerClips(st){
  const S = (o) => K(0, Object.assign({}, st, BERSERKER_HOLD.guard, o));
  return {
    basic: [
      S({ e: 'smooth' }),
      K(0.16, { e: 'snap', push: -0.04, drop: 0.12, waist: [-0.10, 0.98, -0.14], gp: [0.34, 0.64, -0.10], wep: [0.26, 0.55, -0.79, 0.0, 0.82, 0.57],
                gpL: [-0.24, 0.10, 0.40], wepL: [-0.50, 0.10, 0.86, 0.0, -0.99, 0.11], ...WIDE }),
      K(0.34, { e: 'smooth', push: 0.20, drop: 0.27, waist: [0.32, 0.02, 0.06], gp: [0.12, 0.34, 0.57], wep: [0.14, 0.12, 0.98, -0.55, -0.82, 0.18],
                gpL: [-0.38, 0.06, 0.14], wepL: [-0.55, -0.10, 0.60, 0.0, -0.98, -0.16], ...LOW }),
      K(0.54, { e: 'settle', push: 0.30, drop: 0.29, waist: [0.54, -1.00, 0.22], gp: [-0.14, 0.08, 0.44], wep: [-0.74, -0.30, 0.60, -0.55, -0.24, -0.80],
                gpL: [-0.47, 0.06, -0.06], wepL: [-0.52, 0.06, -0.72, -0.30, -0.93, 0.14], ...LOW }),
      K(1.00, { push: 0.18, drop: 0.16, waist: [0.32, -0.86, 0.12], gp: [-0.10, 0.08, 0.44], wep: [-0.70, -0.16, 0.70, -0.60, -0.40, -0.69],
                gpL: [-0.46, 0.12, -0.08], wepL: [-0.62, 0.10, -0.70, -0.40, -0.80, 0.20], ...WIDE }),
    ],
    basic2: [
      S({ e: 'smooth', push: 0.10, drop: 0.14, waist: [0.30, -0.80, 0.12], gp: [-0.10, 0.08, 0.44], wep: [-0.70, -0.16, 0.70, -0.60, -0.40, -0.69], gpL: [-0.46, 0.12, -0.08], wepL: [-0.62, 0.10, -0.70, -0.40, -0.80, 0.20] }),
      K(0.14, { e: 'snap', push: 0.04, drop: 0.20, waist: [0.26, -1.06, 0.14], gp: [0.14, 0.08, 0.44], wep: [0.10, 0.46, 0.88, 0.60, -0.70, 0.30],
                gpL: [-0.45, 0.24, -0.08], wepL: [-0.70, 0.12, -0.70, -0.70, 0.0, 0.70], ...WIDE }),
      K(0.34, { e: 'smooth', push: 0.18, drop: 0.24, waist: [0.26, 0.04, 0.0], gp: [0.40, 0.04, 0.20], wep: [0.62, 0.42, 0.30, 0.50, -0.80, 0.10],
                gpL: [-0.12, 0.30, 0.61], wepL: [-0.34, 0.0, 0.94, 0.94, 0.0, 0.34], ...LOW }),
      K(0.54, { e: 'settle', push: 0.27, drop: 0.23, waist: [0.24, 1.08, -0.22], gp: [0.47, 0.10, -0.04], wep: [0.66, 0.20, -0.72, 0.62, 0.0, 0.66],
                gpL: [0.14, 0.28, 0.48], wepL: [0.76, 0.08, 0.64, 0.64, 0.0, -0.76], ...LOW }),
      K(1.00, { push: 0.14, drop: 0.14, waist: [0.14, 0.92, -0.10], gp: [0.47, 0.16, -0.06], wep: [0.68, 0.14, -0.72, 0.68, 0.0, 0.68],
                gpL: [0.10, 0.24, 0.46], wepL: [0.78, 0.06, 0.62, 0.62, 0.0, -0.78], ...WIDE }),
    ],
    spin: [   // 返す時に手首を返し、刃の側を先にして戻る
      S({ e: 'smooth', push: 0.10, drop: 0.14, waist: [0.14, 0.86, -0.10], gp: [0.47, 0.16, -0.06], wep: [0.68, 0.14, -0.72, 0.68, 0.0, 0.68], gpL: [0.10, 0.24, 0.46], wepL: [0.78, 0.06, 0.62, 0.62, 0.0, -0.78] }),
      K(0.18, { e: 'snap', push: 0.00, drop: 0.24, waist: [0.24, 1.14, 0.08], gp: [0.47, 0.26, -0.08], wep: [0.70, 0.08, -0.70, 0.70, 0.0, 0.70],
                gpL: [0.06, 0.18, 0.44], wepL: [0.88, 0.04, 0.46, -0.46, 0.0, 0.88], ...WIDE }),
      K(0.36, { e: 'smooth', push: 0.18, drop: 0.26, waist: [0.16, 0.10, 0.0], gp: [0.20, 0.30, 0.59], wep: [0.30, 0.02, 0.95, -0.95, 0.0, 0.30],
                gpL: [-0.24, 0.16, 0.52], wepL: [-0.10, 0.0, 0.99, -0.99, 0.0, -0.10], ...LOW }),
      K(0.58, { e: 'settle', push: 0.31, drop: 0.24, waist: [0.26, -1.18, 0.14], gp: [-0.02, 0.28, 0.52], wep: [-0.80, 0.04, 0.60, -0.60, 0.0, -0.80],
                gpL: [-0.52, 0.18, 0.08], wepL: [-0.86, 0.02, -0.50, 0.50, 0.0, -0.86], ...LOW }),
      K(1.00, { push: 0.16, drop: 0.14, waist: [0.10, -0.80, 0.0], gp: [0.04, 0.24, 0.50], wep: [-0.70, 0.12, 0.70, -0.70, 0.0, -0.70],
                gpL: [-0.50, 0.20, 0.04], wepL: [-0.80, 0.16, -0.56, 0.56, 0.0, -0.80], ...WIDE }),
    ],
    dash: slam(S, 0.20, 0.37),
    skill2: [ // 斧を耳の後ろから横へ放るように振る
      S({ e: 'smooth' }),
      K(0.28, { e: 'snap', push: -0.02, drop: 0.12, waist: [-0.06, 0.96, -0.12], gp: [0.42, 0.52, -0.06], wep: [0.60, 0.40, -0.69, 0.40, 0.60, 0.69],
                gpL: [-0.20, 0.18, 0.44], wepL: [-0.45, 0.20, 0.87, 0.0, -0.97, 0.22], ...WIDE }),
      K(0.50, { e: 'settle', push: 0.16, drop: 0.18, waist: [0.26, -0.40, 0.06], gp: [0.04, 0.34, 0.60], wep: [-0.20, 0.04, 0.98, -0.98, 0.0, -0.20],
                gpL: [-0.46, 0.08, 0.00], wepL: [-0.60, -0.10, -0.70, 0.0, -0.99, 0.14], ...LOW }),
      K(1.00, { push: 0.10, drop: 0.13, waist: [0.22, -0.60, 0.06], gp: [-0.04, 0.18, 0.50], wep: [-0.60, -0.10, 0.79, -0.76, -0.20, -0.60],
                gpL: [-0.46, 0.08, 0.04], wepL: [-0.55, -0.20, 0.10, 0.0, -0.98, -0.18], ...WIDE }),
    ],
    retreat: [ // 沈んで、斧を足元から斬り上げる
      S({ e: 'smooth' }),
      K(0.18, { e: 'snap', push: 0.02, drop: 0.22, waist: [0.40, 0.86, 0.0], gp: [0.48, 0.06, -0.04], wep: [0.52, -0.16, -0.84, 0.20, -0.97, 0.0],
                gpL: [-0.24, 0.14, 0.42], wepL: [-0.50, 0.10, 0.86, 0.0, -0.99, 0.11], ...LOW }),
      K(0.40, { e: 'smooth', push: 0.06, drop: 0.08, waist: [0.04, -0.20, 0.06], gp: [0.10, 0.36, 0.59], wep: [0.10, 0.20, 0.97, -0.20, 0.96, -0.18],
                gpL: [-0.42, 0.06, 0.10], wepL: [-0.60, -0.10, 0.50, 0.0, -0.98, -0.18], ...WIDE }),
      K(0.60, { e: 'settle', push: -0.02, drop: 0.04, waist: [-0.18, -0.62, 0.12], gp: [-0.04, 0.68, 0.42], wep: [-0.46, 0.80, 0.38, -0.60, 0.0, -0.76],
                gpL: [-0.48, 0.04, -0.02], wepL: [-0.55, -0.20, -0.70, 0.0, -0.96, 0.27], ...WIDE }),
      K(1.00, { push: 0.0, drop: 0.10, waist: [0.10, -0.10, 0.04], gp: [0.26, 0.30, 0.40], wep: [0.10, 0.86, 0.10, 0.90, -0.10, 0.20],
                gpL: [-0.44, 0.00, 0.18], wepL: [-0.45, -0.30, 0.60, 0.0, -0.90, -0.45], ...WIDE }),
    ],
    barrier: [ // 斧の柄と幅広の刃を胸の前で交差させて受ける。窓が終わるまで保つ
      S({ e: 'snap' }),
      ...[0.12, 0.76].map(t => K(t, { e: t < 0.5 ? 'smooth' : 'settle', drop: 0.18, waist: [0.20, 0.06, 0.0], gp: [0.20, 0.18, 0.46], wep: [-0.52, 0.84, 0.10, 0.10, -0.05, 0.99],
                gpL: [-0.20, 0.14, 0.52], wepL: [0.52, 0.84, 0.10, -0.10, -0.05, 0.99], ...WIDE })),
      K(1.00, Object.assign({}, BERSERKER_HOLD.guard, { drop: 0.10, waist: [0.16, 0.16, 0.0] }, WIDE)),
    ],
    ultBerserker: slam(S, 0.27, 0.42),   // 血刃乱舞: 当たりは 0.42(core/ult-clips.js)
  };
}
/* 両方を頭の上へ振りかぶり、体を折って叩きつける */
function slam(S, up, hit){
  return [
    S({ e: 'smooth' }),
    K(up * 0.55, { e: 'smooth', push: 0.0, drop: 0.24, waist: [0.26, 0.0, 0.0], gp: [0.46, 0.20, 0.10], wep: [0.45, 0.50, -0.74, 0.30, 0.70, 0.64],
                   gpL: [-0.46, 0.20, 0.10], wepL: [-0.45, 0.30, -0.84, -0.20, 0.90, 0.42], ...WIDE }),
    K(up, { e: 'snap', push: 0.06, drop: 0.02, waist: [-0.32, 0.0, 0.0], gp: [0.25, 0.82, 0.02], wep: [0.10, 0.42, -0.90, 0.0, 0.90, 0.42],
            gpL: [-0.25, 0.82, 0.02], wepL: [-0.10, 0.42, -0.90, 0.0, 0.90, 0.42], ...WIDE }),
    K(hit, { e: 'smooth', push: 0.26, drop: 0.20, waist: [0.34, 0.0, 0.0], gp: [0.17, 0.42, 0.61], wep: [0.06, 0.18, 0.98, 0.0, -0.98, 0.18],
             gpL: [-0.17, 0.42, 0.61], wepL: [-0.06, 0.18, 0.98, 0.0, -0.98, 0.18], ...LOW }),
    K(hit + 0.17, { e: 'settle', push: 0.34, drop: 0.30, waist: [0.58, 0.0, 0.0], gp: [0.17, 0.06, 0.54], wep: [0.12, -0.12, 0.98, 0.0, -0.98, -0.12],
                    gpL: [-0.17, 0.06, 0.54], wepL: [-0.12, -0.14, 0.98, 0.0, -0.98, -0.14], ...LOW }),
    K(1.00, { push: 0.20, drop: 0.20, waist: [0.38, 0.0, 0.0], gp: [0.32, 0.02, 0.40], wep: [0.36, 0.06, 0.92, 0.0, -0.99, 0.06],
              gpL: [-0.32, 0.02, 0.40], wepL: [-0.36, -0.06, 0.92, 0.0, -0.99, -0.06], ...WIDE }),
  ];
}
/** ゲームの型の名前 → 上の表の名前 */
const NAMES = Object.freeze({ basic: 'basic', basic2: 'basic2', basic3: 'spin', basic4: 'dash', spin: 'spin', dash: 'dash', skill2: 'skill2', retreat: 'retreat', barrier: 'barrier', ultBerserker: 'ultBerserker' });
export function berserkerClipName(n){ return NAMES[n] || 'dash'; }

/* 納めた 2 本(腰の座標系)。斧は背に斜め(頭が左肩の上)、幅広の刃は右の腰から後ろへ。tools/blender/nextgen/berserker.py の STOW と同じ値(tests/unit/motion-next-berserker.test.js が照合する)。
   grab = 抜く時に柄を握る所(原点から頭の側へ、m)。抜く間に手が柄を滑り下りる。over = 斧が背中から肩の外を回る膨らみ。pole = 肩の後ろへ伸ばす腕の肘の向き。tilt = 途中で斧の頭を後ろへ倒す角、low = 途中で手を石突きの側へ滑らせる長さ(柄が広い袖を通らない) */
export const BERSERKER_STOW = Object.freeze({
  gp: Object.freeze([0.002, 0.1043, -0.318]), wep: Object.freeze([0.440, 0.890, 0.075, 0.890, -0.440, 0.0]),
  gpL: Object.freeze([-0.470, -0.2127, -0.100]), wepL: Object.freeze([-0.300, -0.800, -0.520, 0.80, -0.55, 0.30]),
  reach: 0.36, out: 0.10, grab: 0.42, over: Object.freeze([0.42, 0.50, -0.06]), pole: Object.freeze([0.80, 0.50, 0.10]), tilt: -0.60, low: 0.42,
});
/* 背中の留め具(骨 sheath)は胴に付いて動くだけ */
export const BERSERKER_SHEATH = Object.freeze(Object.assign({}, SHEATH, { ride: 1.5727 }));

/* 足: 重さに引かれて 1 段ごとに深く踏み込む。前後の足は入れ替えない */
const PLANT = Object.freeze({ lead: 'L', quick: true, min: 0.06, hold: 0.30, hop: 0.05, fwd: 0.46, back: -0.40, side: 0.330, step: Object.freeze([0.02, 0.32]), gather: Object.freeze([0.28, 0.56]), lift: 0.10 });
export const BERSERKER_ATTACK_STEP = Object.freeze(Object.assign({}, ATTACK_STEP, {
  basic: PLANT,
  basic2: Object.freeze(Object.assign({}, PLANT, { fwd: 0.40, back: -0.46 })),
  basic3: Object.freeze(Object.assign({}, PLANT, { fwd: 0.44, back: -0.38, side: 0.380 })),
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.56, back: -0.46, side: 0.350, step: Object.freeze([0.04, 0.34]), gather: Object.freeze([0.32, 0.60]), lift: 0.10 })),
}));
/** 構えの足 [股の前後, 股の開き, 膝]: 広く低い */
export const BERSERKER_REST = Object.freeze({ L: Object.freeze([-0.24, -0.15, 0.30]), R: Object.freeze([0.20, 0.15, 0.28]) });

export const BERSERKER_BODY = Object.freeze({
  lean: 0.08, runLean: 0.20, runLeanFree: 0.03, armRun: 0.34, armWalk: 0.14, elbowRun: 0.70,
  idleSway: 0.022, idleBreath: 0.030, idleRate: 0.55,           // 肩で息をする
  armOut: 0.20, holdRun: 0.09, holdWalk: 0.05, headHold: 0.62,
});
/* 揺れる物。上着は脚の内側へ寄らない・外へも開き過ぎない(切り返しと走り出しで、脚が布の外へ出ない) */
const coat = (o) => Object.freeze(Object.assign({ len: 0.62, w: 10.5, z: 0.52, drag: 1.0, max: 0.40, inner: 0.02, outer: 0.08 }, o));
export const BERSERKER_AUX = Object.freeze({
  clothFL: coat({ dir: [0, -1, 0.1], hang: 'front' }), clothFR: coat({ dir: [0, -1, 0.1], hang: 'front' }),
  clothBL: coat({ knee: 0.28, dir: [0, -1, -0.1], len: 0.80, w: 8.4, drag: 2.6, max: 0.60, hang: 'back' }),
  clothBR: coat({ knee: 0.28, dir: [0, -1, -0.1], len: 0.80, w: 8.4, drag: 2.6, max: 0.60, hang: 'back' }),
});
/* 回避: 肩から当たる */
export const BERSERKER_DODGE = Object.freeze({ waist: 0.66, head: -0.46, hipF: -1.10, kneeF: 1.40, hipB: 0.70, kneeB: 0.45 });
/* 重さ: 向き直りは剣士より遅く、止まる時に一歩余る。移動の速さ・入力の応答は同じ(見た目だけ) */
export const BERSERKER_AGILE = Object.freeze(Object.assign({}, AGILE, { turnRate: 20, settleTime: 0.16, settleDist: 0.18 }));

/** 歩行の表: 肩を揺らす大股。歩数が少なく、着地で沈む。移動の速さ(m/s)は変えない */
export function berserkerGait(g){
  const r = g.run, mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.92, 0.94),
    stance: g.stance * mix(1.00, 1.04),
    lift: g.lift * mix(1.15, 1.45),
    bob: g.bob * mix(1.05, 1.00),
    crouch: g.crouch + mix(0.015, 0.020),
    yaw: g.yaw * mix(1.25, 1.25),
  });
}
