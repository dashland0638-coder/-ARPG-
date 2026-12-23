/* CHARACTER-REBUILD-NEXT: 新しい剣士の動き(比較用の姿だけ。?dev=1&body=sheet&costume=next)の表と式。three / state に依存しない。

   見た目だけの層: 判定・入力・コンボ・クールダウン・無敵時間・移動の速さは読むだけで、書かない。
     1. 通常攻撃 4 段の型(NEXT_CLIPS): 剣の柄の位置(gp)と刃の向き(wep)を先に決め、腕は両手が柄に届くように解く。
        長さ(dur)と刃が届く時刻は今の型(05-rendering-rig.js CLIPS.warrior)と同じ
     2. 歩き・走りの表(nextGait)と、走り・加減速・曲がる時の上体
     3. 揺れる骨(NEXT_AUX): 裾・袖・フード・髪・鞘
   座標: 体の +Z が前、+Y が上、+X が骨の名前の R の側。gp と wep は腰(waist)の座標系 */
import { nextLookOn } from './character-costume.js';
/* 剣の柄の上で両手が握る所(剣の原点 = 握りの中心、刃の向きが +)。左腰の剣を抜く手(骨の名前では L = 絵の右手)が鍔の側 */
export const HILT = Object.freeze({ L: 0.045, R: -0.125 });

/* 腕(設定画の体、m)。手首は手袋の付け根。palm = 手首から見た、握った手の中心(R の側。L は x を反転) */
export const ARM = Object.freeze({ upper: 0.4373, fore: 0.1542, wristY: 1.410, shoulderX: 0.2711, palm: Object.freeze([-0.022, -0.127, 0.004]), wristMax: 1.0 });

/* 構えの時に updateGrip が置く柄の位置(腰の座標系) */
export const STANCE_GP = Object.freeze([0.10, 0.14, 0.38]);

const K = (t, o) => Object.freeze(Object.assign({ t, grip: 'BOTH' }, o));

/* 1 段目の振り下ろしは R の肩から L の腰へ、2 段目はそこから斬り上げ、3 段目は横薙ぎ、4 段目は踏み込んで真上から。
   踏み込む足は段ごとに入れ替わる。最後のフレームは構えではなく「戻りの途中」で、構えへは切り替わりの慣性(BLEND)が運ぶ。
   st = 構え(STANCE.warrior)のフレーム */
export function buildNextClips(st){
  const S = (o) => K(0, Object.assign({ gp: STANCE_GP.slice() }, st, o));   // 構えの表には柄の位置が無い(無いと、最初の区間で剣が動かず次のコマへ飛ぶ)
  return {
    basic: [
      S({ e: 'smooth', push: -0.01 }),
      K(0.20, { e: 'snap', push: 0.01, drop: 0.10, waist: [-0.12, 0.66, 0.12], gp: [0.29, 0.52, 0.24], wep: [0.36, 0.80, -0.48, -0.62, 0.55, 0.45],
                hipL: 0.10, hipR: -0.30, kneeL: 0.18, kneeR: 0.26 }),
      K(0.33, { e: 'smooth', push: 0.06, drop: 0.13, waist: [0.16, 0.02, 0.0], gp: [0.10, 0.42, 0.47], wep: [0.22, 0.42, 0.88, -0.70, 0.62, -0.12],
                hipL: -0.30, hipR: 0.24, kneeL: 0.40, kneeR: 0.12 }),
      K(0.44, { e: 'settle', push: 0.09, drop: 0.17, waist: [0.28, -0.62, -0.14], gp: [-0.17, 0.12, 0.44], wep: [-0.56, -0.36, 0.75, -0.62, -0.42, -0.66],
                hipL: -0.42, hipR: 0.44, kneeL: 0.48, kneeR: 0.05 }),
      K(0.68, { e: 'smooth', push: 0.08, drop: 0.13, waist: [0.30, -0.88, -0.18], gp: [-0.30, 0.07, 0.27], wep: [-0.82, -0.52, 0.22, -0.30, 0.02, -0.95],
                hipL: -0.42, hipR: 0.44, kneeL: 0.46, kneeR: 0.06 }),
      K(1.00, { push: 0.06, drop: 0.09, waist: [0.18, -0.50, -0.08], gp: [-0.20, 0.10, 0.34], wep: [-0.58, -0.46, 0.67, -0.40, 0.0, -0.90],
                hipL: -0.34, hipR: 0.34, kneeL: 0.36, kneeR: 0.10 }),
    ],
    basic2: [
      S({ e: 'smooth', push: 0.01, drop: 0.05 }),
      K(0.15, { e: 'snap', push: 0.02, drop: 0.13, waist: [0.28, -0.74, -0.14], gp: [-0.27, 0.08, 0.30], wep: [-0.80, -0.46, 0.38, -0.40, 0.70, -0.55],
                hipL: -0.26, hipR: 0.22, kneeL: 0.42, kneeR: 0.20 }),
      K(0.34, { e: 'smooth', push: 0.07, drop: 0.05, waist: [0.02, 0.20, 0.06], gp: [0.05, 0.36, 0.50], wep: [0.10, 0.36, 0.93, 0.62, 0.70, -0.30],
                hipL: 0.16, hipR: -0.30, kneeL: 0.12, kneeR: 0.34 }),
      K(0.50, { e: 'settle', push: 0.08, drop: 0.02, waist: [-0.16, 0.78, 0.18], gp: [0.31, 0.56, 0.26], wep: [0.68, 0.66, 0.30, 0.36, 0.05, -0.92],
                hipL: 0.32, hipR: -0.38, kneeL: 0.08, kneeR: 0.32 }),
      K(0.74, { e: 'smooth', push: 0.07, drop: 0.02, waist: [-0.18, 0.92, 0.20], gp: [0.34, 0.58, 0.12], wep: [0.62, 0.75, -0.20, 0.10, -0.33, -0.93],
                hipL: 0.32, hipR: -0.38, kneeL: 0.08, kneeR: 0.32 }),
      K(1.00, { push: 0.05, drop: 0.04, waist: [-0.04, 0.60, 0.12], gp: [0.30, 0.40, 0.22], wep: [0.70, 0.52, 0.20, 0.20, 0.10, -0.97],
                hipL: 0.24, hipR: -0.30, kneeL: 0.12, kneeR: 0.28 }),
    ],
    spin: [
      S({ e: 'smooth', push: 0.01 }),
      K(0.20, { e: 'snap', push: 0.01, drop: 0.12, waist: [0.04, 0.98, 0.06], gp: [0.37, 0.30, 0.14], wep: [0.80, 0.12, -0.58, -0.55, 0.15, -0.80],
                hipL: 0.16, hipR: -0.32, kneeL: 0.22, kneeR: 0.36 }),
      K(0.40, { e: 'smooth', push: 0.07, drop: 0.13, waist: [0.12, 0.12, 0.0], gp: [0.08, 0.25, 0.54], wep: [0.28, 0.04, 0.96, -0.96, 0.0, 0.28],
                hipL: -0.26, hipR: 0.18, kneeL: 0.40, kneeR: 0.16 }),
      K(0.55, { e: 'settle', push: 0.09, drop: 0.13, waist: [0.14, -0.76, -0.05], gp: [-0.26, 0.23, 0.43], wep: [-0.86, 0.0, 0.50, -0.50, 0.0, -0.86],
                hipL: -0.40, hipR: 0.38, kneeL: 0.44, kneeR: 0.08 }),
      K(0.78, { e: 'smooth', push: 0.08, drop: 0.11, waist: [0.14, -1.06, -0.08], gp: [-0.38, 0.23, 0.17], wep: [-0.93, 0.05, -0.36, 0.36, 0.0, -0.93],
                hipL: -0.40, hipR: 0.38, kneeL: 0.42, kneeR: 0.08 }),
      K(1.00, { push: 0.06, drop: 0.08, waist: [0.10, -0.66, -0.04], gp: [-0.30, 0.20, 0.28], wep: [-0.86, -0.10, 0.50, -0.50, 0.0, -0.86],
                hipL: -0.32, hipR: 0.30, kneeL: 0.34, kneeR: 0.12 }),
    ],
    skill2: [
      S({ e: 'smooth', push: 0.00, drop: 0.08 }),
      K(0.30, { e: 'snap', push: 0.05, drop: 0.15, waist: [-0.28, 0.14, 0.02], gp: [0.02, 0.92, 0.14], wep: [0.08, 0.40, -0.91, 0.02, 0.91, 0.40],
                hipL: -0.10, hipR: -0.36, kneeL: 0.16, kneeR: 0.62 }),
      K(0.42, { e: 'smooth', push: 0.20, drop: 0.20, waist: [0.14, 0.04, 0.0], gp: [0.0, 0.64, 0.54], wep: [0.02, 0.58, 0.81, 0.0, 0.81, -0.58],
                hipL: 0.24, hipR: -0.44, kneeL: 0.10, kneeR: 0.44 }),
      K(0.52, { e: 'settle', push: 0.28, drop: 0.26, waist: [0.44, -0.04, 0.0], gp: [0.0, 0.10, 0.50], wep: [0.0, -0.42, 0.91, 0.0, -0.91, -0.42],
                hipL: 0.46, hipR: -0.44, kneeL: 0.10, kneeR: 0.60 }),
      K(0.76, { e: 'smooth', push: 0.26, drop: 0.24, waist: [0.40, -0.05, 0.0], gp: [0.0, 0.08, 0.47], wep: [0.02, -0.46, 0.89, 0.0, -0.89, -0.46],
                hipL: 0.46, hipR: -0.44, kneeL: 0.10, kneeR: 0.58 }),
      K(1.00, { push: 0.12, drop: 0.13, waist: [0.24, -0.08, 0.0], gp: [0.04, 0.12, 0.43], wep: [0.22, -0.42, 0.88, 0.05, -0.90, -0.42],
                hipL: 0.34, hipR: -0.34, kneeL: 0.14, kneeR: 0.44 }),
    ],
  };
}

/* 腰の剣と鞘(休めの姿勢、root 基準、m)。a → b = 柄頭の端 → 鞘の先。origin / guard / throat = その線に沿った、両手の中心・鍔・鞘口の所。
   Blender の garment.py SHEATH_* と同じ値(tests/unit/motion-next.test.js が照合する)。pivot = 骨 sheath の位置 */
export const SHEATH = Object.freeze({
  a: Object.freeze([0.100, 1.745, 0.278]), b: Object.freeze([0.560, 0.530, -0.095]), face: Object.freeze([0.55, 0, 0.83]),
  origin: 0.225, guard: 0.335, throat: 0.350, pivot: Object.freeze([0.20, 1.45, 0.20]),
});
/** 鞘に納まった剣の軸(root 基準): y = 刃の向き、x = 刃の幅、z = 面、p = 両手の中心 */
export function sheathFrame(SHEATH_ = SHEATH){
  const sub = (p, q) => p.map((v, i) => v - q[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const unit = p => { const l = Math.hypot(...p); return p.map(v => v / l); };
  const y = unit(sub(SHEATH_.b, SHEATH_.a)), f = SHEATH_.face, k = dot(y, f);
  const z = unit(f.map((v, i) => v - y[i] * k)), x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return { x, y, z, p: SHEATH_.a.map((v, i) => v + y[i] * SHEATH_.origin) };
}

/* 抜刀・納刀(u: 0 = 鞘の中 → 1 = 構え。時間は今の型と同じ)。絵の左腰の剣を、体の反対側の手で抜く:
     u < start  手が柄へ届く。鞘は口が前へ出るように傾き始める(pull = 引き抜く向き)
     〜 clear   鞘の軸に沿って slide だけ引き抜く(刃は鞘から出ない向きにぶれない)
     〜 1       外から前へ回して構えへ。もう片方の手が柄頭の側を握る */
export const DRAW = Object.freeze({ start: 0.14, clear: 0.62, slide: 0.84, pull: Object.freeze([-0.60, 0.55, 0.58]) });
export function drawSlide(u, D = DRAW){ return D.slide * ramp(D.start, D.clear, u); }
/** 鞘の傾き(0..1) */
export function sheathTilt(u){ return ramp(0, 0.42, u) * (1 - ramp(0.66, 1, u)); }
function ramp(a, b, x){ const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

/* 上半身の演技: 表情に合わせて足す角度(rad)。w = 腰 [前後, 左右の回旋, 傾き]、h = 頭、arm / el = R の腕と肘(剣を持たない時の手ぶり)、
   sh = 肩の上がり(m)。会話は台詞の表情(state.dialogueExpr)、勝利は victory */
export const ACT = Object.freeze({
  neutral:       { w: [0, 0, 0],          h: [0, 0, 0],           arm: [0, 0, 0],       el: 0,     sh: 0 },
  joy:           { w: [-0.06, 0.05, 0.02], h: [-0.05, 0.02, -0.07], arm: [-0.25, 0, 0.10], el: -1.05, sh: 0.012 },
  surprise:      { w: [-0.13, 0, 0],      h: [-0.05, 0, 0],       arm: [-0.30, 0, 0.22], el: -0.85, sh: 0.024 },
  anger:         { w: [0.12, -0.08, 0],   h: [-0.02, 0.04, 0],    arm: [0.12, 0, 0.12], el: -0.90, sh: 0.016 },
  sadness:       { w: [0.10, 0.04, 0],    h: [0.20, -0.06, 0.05], arm: [0, 0, -0.03],   el: -0.10, sh: -0.014 },
  determination: { w: [-0.03, -0.06, 0],  h: [0.05, 0.03, 0],     arm: [-0.38, 0, -0.10], el: -1.75, sh: 0.004 },
  closed:        { w: [0.04, 0, 0],       h: [0.12, 0, 0],        arm: [0, 0, 0],       el: 0,     sh: -0.006 },
  damage:        { w: [0.16, 0.10, 0.05], h: [0.10, 0, 0.06],     arm: [-0.20, 0, -0.25], el: -1.35, sh: 0.012 },
  pain:          { w: [0.16, 0.10, 0.05], h: [0.10, 0, 0.06],     arm: [-0.20, 0, -0.25], el: -1.35, sh: 0.012 },
  victory:       { w: [-0.08, 0.04, 0],   h: [-0.02, 0, -0.04],   arm: [-0.45, 0, 0.05], el: -2.05, sh: 0.012 },
});
/* 勝利で剣を抜いている時: 剣を体の左へ斜めに立てて、力を抜いて持つ(腰の剣は短く、突き立てると床に届かない) */
export const VICTORY_SWORD = Object.freeze({ gp: [0.10, 0.10, 0.36], wep: [0.56, 0.80, 0.22, 0.80, -0.59, 0.10] });

/* 回避(0.2 秒の低い踏み切り)。前の脚を畳んで胸へ引き、後ろの脚で床を蹴り、胴を低く前へ。k = 0 → 1 → 0 */
export const DODGE = Object.freeze({ waist: 0.62, head: -0.50, hipF: -1.25, kneeF: 1.55, hipB: 0.62, kneeB: 0.55 });

/* 歩き・走りの上体と、立っている時の揺れ(職ごとの値。盗賊は core/motion-next-rogue.js) */
export const BODY = Object.freeze({ lean: 0.05, runLean: 0.12, runLeanFree: 0.02, armRun: 0.42, armWalk: 0.10, elbowRun: 0.95, idleSway: 0.018, idleBreath: 0.020, idleRate: 0.62 });

/* 切り替わりの慣性(秒): 切り替わった瞬間の姿勢の差を、この時間で 0 にする */
export const BLEND = Object.freeze({ swing: 0.085, afterSwing: 0.26, dodge: 0.07, afterDodge: 0.24, air: 0.14, victory: 0.45, other: 0.22 });
export function blendTime(from, to){
  if(to.startsWith('swing')) return BLEND.swing;
  if(from.startsWith('swing')) return BLEND.afterSwing;
  if(to === 'victory' || from === 'victory') return BLEND.victory;
  if(to === 'dodge') return BLEND.dodge;
  if(from === 'dodge') return BLEND.afterDodge;
  if(to === 'air' || from === 'air') return BLEND.air;
  return BLEND.other;
}
/** 残りの割合(1 → 0)。始めと終わりの速さが 0(跳ねない) */
export function blendLeft(t, T){
  if(!(T > 0) || t >= T) return 0;
  const k = Math.max(0, t / T);
  return 1 - k * k * k * (k * (k * 6 - 15) + 10);
}

/* 軽い足運び(PR #174 追加改修)。前の版は 1 周期 3.26 m・0.60 秒の大股で、上下も大きく重く見えた。
   歩幅を詰めて歩数を増やし、接地・上下・足の上がりを小さくする。移動の速さ(m/s)と入力の応答は変えない */
export const AGILE = Object.freeze({
  turnRate: 24,          // 見た目の向きが state.facing を追う速さ(rad/s。今の型は 13)。狙い・判定の向き(state.facing)は変えない
  phaseSpeed: 3.0,       // 向き直り・踏み出しで体がまだ遅い間も、足はこの速さ(m/s)の分だけ運ぶ(足が宙で止まらない)
  phaseAccel: 9,         // その足運びを使う加速の大きさ(m/s²)
  releadCos: 0.25,       // 進む向きがこれより大きく変わったら(cos)、新しい向きに対して後ろの足から踏み出し直す
  stopTime: 0.055,       // 止まる所の見込み = 今の位置 + 速さ × この時間(入力を離した後の減速は毎秒 20 の指数)
  settleTime: 0.15,      // 置き直す 1 歩(秒)+ 距離(m)× settleDist
  settleDist: 0.16,
  settleRest: 16,        // 置く先が待機の位置へ寄る速さ(/s)
  peel: 0.75,            // 届かなくなった立ち足を、引きずらずに床から離す速さ(m/s)
  peelMax: 0.11,
  restMoved: 0.010,      // 立ったままの姿勢の足が 1 コマにこれより動いたら(m)、足を据えて置き直す
  heelDown: 5,           // 立っている足のかかとを下ろす速さの上限(rad/s)
  dustRun: 0.5,          // 着地の土煙の大きさ(今の型に対する割合)。歩きでは出さない
  lead: 0.42,            // 向き直る間、胸が腰より先に回る割合(頭はさらに先)
  leadMax: 0.45,
});

/* その場での通常攻撃の足。足は構えの位置に据え、体が前へ出た分(attackLunge)だけ、振りの前半に「送り足」で詰める:
   前足 → すぐ後ろ足。前後の足は入れ替えない(歩きに見えない)。振り抜きから次の段までは両足とも床に据える。体が出なければ足は動かない。
   fwd / back / side = 体から見た前足・後ろ足の足首(m)。1〜3 段目は構えの足と同じ = 振り終わっても置き直しが要らない。
   step / gather = 前足・後ろ足を運ぶ区間(振りの長さに対する割合)。lift = 足を上げる高さ(m)。最後の段だけ深く踏み込む */
const PLANT = { lead: 'L', fwd: 0.10, back: -0.31, side: 0.305, step: Object.freeze([0.04, 0.32]), gather: Object.freeze([0.26, 0.50]), lift: 0.05 };
export const ATTACK_STEP = Object.freeze({
  basic:  Object.freeze(PLANT),
  basic2: Object.freeze(PLANT),
  basic3: Object.freeze(PLANT),
  basic4: Object.freeze(Object.assign({}, PLANT, { fwd: 0.40, back: -0.32, step: Object.freeze([0.12, 0.50]), gather: Object.freeze([0.46, 0.72]), lift: 0.10 })),
  moved: 0.03,           // 体がこれだけ前へ出てから足を運び始める(m。壁・敵に止められた振りでは足踏みしない)
  min: 0.10,             // 置き場所との差がこれより小さければ、足を動かさない(m)
  hold: 0.26,            // 振り終わってから構えの足へ置き直し始めるまで(秒)
});
/** 前足。今前にある足のまま。両足がほぼ並んでいる時は型の足。zL / zR = 体の向きに沿った、今の左右の足の前後の位置(m) */
export function attackLead(plan, zL, zR){
  if(Math.abs(zL - zR) < 0.08) return plan.lead;
  return zL > zR ? 'L' : 'R';
}
/** 足 side の、その段での置き場所(体の向きで右 = x、前 = z、m)と動く区間 */
export function attackFoot(plan, side, lead = plan.lead){
  const front = side === lead;
  return { front, x: side === 'R' ? plan.side : -plan.side, z: front ? plan.fwd : plan.back, span: front ? plan.step : plan.gather };
}

/* 比較用(判断の材料): ?dev=1&body=sheet&costume=next&lunge=0 = 通常攻撃で体を前へ出さない。間合いが変わるので、既定では使わない */
export function lungeOffRequested(search){
  try { const q = new URLSearchParams(search || ''); return q.get('dev') === '1' && q.get('lunge') === '0' && motionNextRequested(search); } catch(e){ return false; }
}

/** 歩行の表(core/foot-gait.js gaitParams の結果)を、軽く速い足運びの値へ。歩く速さ(m/s)は変えない */
export function nextGait(g){
  const r = g.run;
  const mix = (a, b) => a + (b - a) * r;
  return Object.assign({}, g, {
    stride: g.stride * mix(0.94, 0.86),
    stance: g.stance * mix(0.98, 1.00),
    lift: g.lift * mix(1.25, 1.60),
    bob: g.bob * mix(1.05, 0.95),
    crouch: g.crouch * mix(1.0, 0.9),
    yaw: g.yaw * mix(1.15, 1.20),
  });
}

/** 位相を進める距離(m)。加速が大きい間は、体が遅くても足を運ぶ(speed・accel = 体の速さと加速の大きさ) */
export function phaseDistance(dist, speed, accel, dt, A = AGILE, stride = 0){
  const V = A.phaseCycle ? Math.min(A.phaseSpeed, stride / A.phaseCycle) : A.phaseSpeed;   // 歩幅の小さい間に足が 1 コマで飛ばないように、1 周期の時間を下限で止める
  if(!(accel > A.phaseAccel) || speed >= V) return dist;
  const k = Math.min(1, (accel - A.phaseAccel) / A.phaseAccel);
  return Math.max(dist, dist + (V * dt - dist) * k);
}

/** 踏み込み(push)・沈み(drop / lift)の戻り: 振りの間は型のとおり、終わったら時間で戻す(1 段ごとに元の場所へ跳ね戻らない) */
export function settleShift(cur, target, swinging, dt){
  if(swinging && target * cur >= 0 && Math.abs(target) >= Math.abs(cur)) return target;   // 向きが逆の時は飛ばずに寄せる
  const rate = swinging ? 22 : 12;
  const v = target + (cur - target) * Math.exp(-rate * Math.max(0, dt));
  return Math.abs(v - target) < 1e-4 ? target : v;
}

/** 体の高さ(構えの沈み・型の沈みの合計、m)の 1 フレームの変化を抑える。構え → 振りの切り替わりで体が 1 コマに 9 cm 跳ねていた */
export const HEIGHT_RATE = Object.freeze({ up: 1.7, down: 6.0 });
export function easeHeight(last, want, dt){
  const d = want - last;
  return last + Math.max(-HEIGHT_RATE.down * dt, Math.min(HEIGHT_RATE.up * dt, d));
}

/** ばね(減衰つき)を 1 フレーム進める。s = { x, v }、w = 固有の速さ(rad/s)、z = 減衰比 */
export function spring(s, target, w, z, dt){
  let left = Math.min(0.1, Math.max(0, dt));
  while(left > 1e-6){
    const h = Math.min(1 / 120, left); left -= h;
    s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

/* 揺れる骨。dir = 骨から先への休めの向き、len(m)、w / z = ばね、drag = 空気の抵抗(進むと後ろへなびく)、max = 角度の上限(rad)。
   hang: 裾。太腿の骨の子なので、太腿が離れる側では太腿に付いて行かず垂れる(front = 前の裾、back = 後ろの裾) */
export const NEXT_AUX = Object.freeze({
  clothFL: { dir: [0, -1, 0.1], len: 0.55, w: 10, z: 0.34, drag: 1.2, max: 0.75, hang: 'front' },
  clothFR: { dir: [0, -1, 0.1], len: 0.55, w: 10, z: 0.34, drag: 1.2, max: 0.75, hang: 'front' },
  clothBL: { dir: [0, -1, -0.1], len: 0.65, w: 8.5, z: 0.32, drag: 3.4, max: 0.95, hang: 'back' },
  clothBR: { dir: [0, -1, -0.1], len: 0.65, w: 8.5, z: 0.32, drag: 3.4, max: 0.95, hang: 'back' },
  capeL: { dir: [0, -1, 0], len: 0.38, w: 11, z: 0.36, drag: 2.2, max: 0.45 },
  capeR: { dir: [0, -1, 0], len: 0.38, w: 11, z: 0.36, drag: 2.2, max: 0.45 },
  hood: { dir: [0, -0.7, -0.7], len: 0.22, w: 15, z: 0.38, drag: 1.0, max: 0.30 },
  sheath: { dir: [0.3, -0.85, -0.25], len: 0.6, w: 13, z: 0.30, drag: 0.8, max: 0.28 },
  hairF: { dir: [0, -0.9, 0.4], len: 0.16, w: 19, z: 0.34, drag: 3.0, max: 0.26 },
  hairB: { dir: [0, -0.8, -0.6], len: 0.20, w: 17, z: 0.34, drag: 3.0, max: 0.34 },
  ahoge: { dir: [-0.4, 0.9, 0], len: 0.14, w: 21, z: 0.20, drag: 4.0, max: 0.55 },
});

/** 裾の、太腿の骨に対する前後の角度(rad、+ = 後ろへ)。hip = 太腿の前後(+ = 後ろ)。side = 'front' | 'back' */
export function hangAngle(hip, side){
  if(side === 'front') return hip > 0 ? -hip * 0.9 : 0;
  return hip < 0 ? -hip * 0.9 : 0;
}

/* 新しい姿の時はいつも新しい動き。?dev=1&motion=old: 新しい姿のまま、動きだけ今の型(改善前後の比較用) */
export function motionNextRequested(search){
  try {
    const q = new URLSearchParams(search || '');
    return nextLookOn(search) && !(q.get('dev') === '1' && q.get('motion') === 'old');
  } catch(e){ return true; }
}
