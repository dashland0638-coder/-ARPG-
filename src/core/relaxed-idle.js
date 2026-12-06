/* 非戦闘時の待機(Exploration / Social Idle)の純粋計算。
   state・three.js・シーンに一切依存しないので tests/unit/ から直接呼べる
   (core/combat-stance.js と同じ切り出し方)。

   ■ なぜ Combat Idle と別ファイルなのか
   調査の結果、この実装には「非戦闘時の立ち姿」というものが**存在しな
   かった**。buildPlayer() が腕の基準姿勢 armLBase/armRBase/elbowLBase を
   activeStance()(= 戦闘の構え)から複製しており、更に updateLocomotion は
   停止中 swing=0 になるため、腕・肘・脚・膝へ書く値がすべて基準姿勢
   そのものになる ―― つまり酒場でも探索でも、キャラクターは戦闘の構えの
   まま1ミリも動かずに立っていた。動いていたのは呼吸(胴体スケール)・
   全身の上下(bob)・腰のごく小さな傾き/横移動の4つだけで、腕も武器も
   完全に固定だった。

   ここで足すのはその欠けていた1段だけで、Combat Idle の設計には触れない。
   同じファイルへ書くと「Combat Idle を弱めたもの」に寄っていきやすいので、
   最初から別ファイルにしてある ―― 両者は別物として設計する:

     Combat Idle   : 構えたまま止まらない。武器を敵へ向けたまま動く
     Relaxed Idle  : 構えを解いて力を抜く。武器は下がり、重心が片側へ寄る

   ■ 揺れの計算そのものは Combat Idle と共有する
   combatIdleOffsets() は「プロファイル(振幅の表)と位相をもらって、
   加算値を返す」だけの関数で、戦闘専用の判断を何も持っていない。
   非戦闘側で同じ式を使い回せば、周期の取り方・fps 非依存性・
   チャンネルの意味がそのまま揃う ―― 新しい揺れの仕組みは増やさない。 */

import { combatIdleOffsets, withJobPostureBias, blendPose } from './combat-stance.js';

/* 非戦闘の揺れの振幅。チャンネルの意味は CLASS_IDLE と同じで、
   値だけが別(すべて戦闘時より小さく、そして遅い)。

     sway   : 重心の左右移動(腰の roll + 横移動)
     breath : 呼吸で上体がわずかに起きる/沈む
     weapon : 武器を持つ側の肩・肘
     rate   : 周期の倍率。小さいほどゆっくり
     crouch : 腰を落とす量。非戦闘では 0 ―― 沈み込みは戦闘の構えの印
     handL  : 空いている手(肩)。combat-stance.js の opt-in チャンネル
     wrist  : 武器を握る手首。同上

   handL / wrist は combatIdleOffsets が「プロファイルが持っていれば出す」
   任意チャンネルなので、ここで全職に持たせても Combat Idle 側(archmage
   以外は持たない)の計算は一切変わらない。

   設計の指示「Exploration Idle < Combat Idle < Attack」を数値で守るため、
   sway / breath / weapon / rate はすべて CLASS_IDLE の対応値より小さい。
   tests/unit/relaxed-idle.test.js がこの大小関係を固定している。 */
export const CLASS_RELAXED_IDLE = {
  // 剣士: 大剣の重さを腕と肩が受けている。ゆっくり、大きくは動かない
  warrior: {sway:0.018, breath:0.012, weapon:0.013, rate:0.62, crouch:0,
            handL:0.009, wrist:0.005},
  // 盗賊: 脱力しているが手数は速い。周期だけは4職で一番速い
  rogue:   {sway:0.016, breath:0.011, weapon:0.016, rate:0.95, crouch:0,
            handL:0.010, wrist:0.006},
  // 魔法使い: 考えながら待っている。呼吸が主で、杖はほとんど動かない
  mage:    {sway:0.008, breath:0.014, weapon:0.012, rate:0.48, crouch:0,
            handL:0.008, wrist:0.005},
  // 弓師: 射手の癖。上体は静かで、動くのは重心と弓を提げた手だけ
  archer:  {sway:0.011, breath:0.009, weapon:0.008, rate:0.72, crouch:0,
            handL:0.007, wrist:0.004},
};

/* 上位職の上乗せ。基礎職の非戦闘プロファイルへ倍率で乗せるだけなので、
   将来キーを足せば8職ぶんの差別化を続けられる(Combat Idle 側の
   JOB_IDLE_MUL と同じ作法)。 */
export const JOB_RELAXED_MUL = {
  battleKnight: {sway:0.65, breath:0.90, rate:0.85},   // 重厚。ほとんど揺れない
  berserker:    {sway:1.25, breath:1.15, rate:1.10},   // 呼吸が一番荒い
  archmage:     {sway:0.70, weapon:0.80, rate:0.85},   // 静か。杖を持て余さない
  hawkEye:      {sway:0.70, rate:0.90},                // 観察している。動かない
};

export function relaxedIdleProfile(classKey, jobKey){
  const base = CLASS_RELAXED_IDLE[classKey] || CLASS_RELAXED_IDLE.warrior;
  const mul = JOB_RELAXED_MUL[jobKey];
  if(!mul) return Object.assign({}, base);
  return {
    sway:   base.sway   * (mul.sway   || 1),
    breath: base.breath * (mul.breath || 1),
    weapon: base.weapon * (mul.weapon || 1),
    rate:   base.rate   * (mul.rate   || 1),
    crouch: base.crouch * (mul.crouch || 1),
    handL:  base.handL  * (mul.handL  || 1),
    wrist:  base.wrist  * (mul.wrist  || 1),
  };
}

/* 非戦闘の待機ターゲットの組み立て。

   buildCombatIdleTarget() と同じ形で「構え + 揺れ」を返すが、違いが3つある:

     1. 土台が STANCE ではなく STANCE_RELAXED(力を抜いた立ち姿)
     2. settleBoost(振り終わり直後の上乗せ)を取らない ―― 非戦闘には
        「振り終わった直後」が無い
     3. drop を常に 0 にする ―― 腰を落とすのは構えの印なので、
        非戦闘で沈ませると結局「戦闘態勢の弱い版」に見える

   戻り値の形(target / idle)は buildCombatIdleTarget と揃えてある。
   呼び出し側(05-rendering-rig.js)が2つを同じ手順で混ぜられるようにする
   ため ―― クロスフェードの実装を分岐だらけにしないための取り決め。 */
export function buildRelaxedIdleTarget(stance, profile, phase, weight, jobKey){
  const idle = combatIdleOffsets(phase, profile, weight, 1);
  const out = Object.assign({}, stance);
  out.waist = [stance.waist[0] + idle.waistPitch, stance.waist[1], stance.waist[2] + idle.waistRoll];
  /* 武器を持つ側。手首(wristSway)は肩の roll へ載せる ―― この実装に
     手首ピボットは無く、前腕から先を捻る一番近いチャンネルがここ。
     Combat Idle の魔導士と同じ扱いにしてあるので、見え方の理屈が揃う。 */
  out.shR = [stance.shR[0] + idle.weaponSway, stance.shR[1],
             stance.shR[2] + (idle.wristSway || 0)];
  /* 空いている手は武器側の巻き添えではなく、独立した位相で動く。
     力が抜けている手は武器の揺れに同調しない ―― そこが「構えている」
     との違いとして読めるので、非戦闘では全職にこのチャンネルを持たせる。 */
  out.shL = [stance.shL[0] - idle.weaponSway*0.25 + (idle.handSway || 0),
             stance.shL[1], stance.shL[2]];
  out.elR = stance.elR + idle.elbowSway;
  out.elL = stance.elL - idle.elbowSway*0.25 + (idle.handElbowSway || 0);
  out.drop = 0;   // 非戦闘では腰を落とさない(上記3)
  /* 恒久バイアス(バーサーカーの前傾と低い膝)はここでも載せ直す。
     この関数は姿勢を絶対値で当てるので、載せないと歩行側が書いた分を
     消してしまう ―― Combat Idle で実際に起きた事故と同じ理屈。
     これは「戦闘の構え」ではなくそのキャラクターの常時のシルエットなので、
     非戦闘でも維持する。ただし探索で残すのは JOB_POSTURE_RELAX_KEEP の割合だけ
     (CHARACTER-MOTION-REBUILD-002: バーサーカーは前傾を半分残し、膝の曲げ・沈みはほぼ外す = 自然に立つ) */
  return { target: withJobPostureBias(out, jobKey, 0), idle };
}

/* Relaxed ↔ Combat のクロスフェード速度(1/秒、指数追従)。
   1-exp(-k*t) なので、k=4.5 なら約 0.67 秒で 95% まで寄る ――
   指示の「0.5〜0.8秒程度」に収まる。戦闘態勢が切れる側は、これに加えて
   combatStanceWeight の smoothstep(0.75秒)も掛かるので更に緩やかになる。 */
export const REST_BLEND_RATE = 4.5;

/* 移動 ↔ 停止 の追従速度。構えの切り替えより少しだけ速い ―― 歩き出しは
   本人の意思なので、戦闘態勢が抜けるときのようにためらう理由が無い。
   k=6.0 で約 0.50 秒。 */
export const REST_STOP_RATE = 6.0;

/* dt に依存しない収束率。updateLocomotion / look-rig の followValue と
   同じ形(1-exp(-k*dt))で、フレームレートが変わっても寄る速さが変わらない。 */
export function stepRestBlend(current, target, dt, rate = REST_BLEND_RATE){
  if(!(dt > 0)) return current;
  const k = 1 - Math.exp(-Math.max(0, rate) * dt);
  return current + (target - current) * k;
}

/* =========================================================
   非戦闘の移動(CHARACTER-VIS-001 T-1)

   updateLocomotion の腕は、これまで armLBase 等(buildPlayer() が
   activeStance() = 戦闘の構え から1回だけ複製した値)を基準に振っていた。
   休め姿勢(STANCE_RELAXED)は移動中ウェイト 0 になるので、非戦闘の移動は
   「武器を収納した空手のまま、構えの腕で走る」絵になっていた。

   ここで足すのは「移動中の腕の基準を、構え ↔ 休め で混ぜる」1段だけ。
   新しい歩行システムは作らない:
     - 補間は blendPose(core/combat-stance.js)をそのまま使う
     - ウェイトは relaxCombatBlend(05-rendering-rig.js、戦闘態勢を
       REST_BLEND_RATE で追う既存の係数)を呼び出し側が渡す
     - 脚の swing・歩調(strideT の 2.7)・移動速度・inputMag には触れない
   combatW = 1 のとき構えそのもの(= 従来の armLBase)に一致するので、
   戦闘態勢中の移動は従来どおり。
   ========================================================= */

/* 移動中の腕の基準姿勢。combatW = 0 で休め、1 で構え。
   返すのは腕の4チャンネル(shL / shR / elL / elR)だけ ―― 腰・脚は
   歩行側が書くので、ここで混ぜると歩行の式を上書きしてしまう。 */
export function locomotionArmBase(combatStance, relaxedStance, combatW){
  const pick = st => ({ shL: st.shL, shR: st.shR, elL: st.elL, elR: st.elR });
  const w = Number.isFinite(combatW) ? combatW : 1;
  const pose = blendPose(pick(relaxedStance), pick(combatStance), w);
  return { shL: pose.shL, shR: pose.shR, elL: pose.elL, elR: pose.elR };
}

/* 非戦闘で歩くときの腕振り係数(STANCE.*.armSwing と同じ意味)。
   構え側の値は武器の握り方で決まっていて(剣士 0.22 = 両手で大剣、
   魔法使い 0.85 = 片手の杖)、空手で歩くときの振りとしては両極端 ――
   武器は収納済みなので、非戦闘側は職ごとの差を小さくした「普通に
   歩く腕」の値にする。上位職は基礎職の値を使う。

   CH1-EXP X-3(DEC-006): 以前の値(0.40〜0.50)では、歩く速さでの肩の
   振れが前後 ±7° ほどしかなく、腕が体の前に張り付いて見えていた
   (.ai/reports/CHAPTER-1-experience-audit.md §4)。各職の素の速さ
   (CLASSES.spd)と体格(BUILD の strideAmp / armSwing)で、肩の振れが
   前後 ±20° 前後になるように決め直した。値の検算は relaxedWalkArmAmplitude
   と tests/unit/relaxed-idle.test.js

   CH1 follow-up A(iPhone 実機で「肘から先だけで振っている」): 肩の振れを
   ±22〜28° へ上げ、肘はその 35% だけ追従させる(locomotionElbowBend)。
   腕全体が肩から振れ、前腕だけがはためく形にならない */
export const RELAXED_WALK_ARM_SWING = {
  warrior: 1.45,
  rogue:   1.15,
  mage:    1.45,
  archer:  1.20,
};

/* 非戦闘で歩くときの腕の基準(CH1-EXP X-3)。
   休め姿勢(STANCE_RELAXED)は「立ち止まっているとき」の形で、肩が少し前・
   肘を前へ 14〜24° 曲げている。歩くときもその形を基準に振ると、手がベルトの
   前に残ったまま前後するので、腕が体の前に張り付いて見える。
   歩くときは肩の前後と肘の曲げを、腕を体の横へ下ろした形に置き換える。

   CH1 follow-up A: 肩の横方向(y = 捻り、z = 開き)も歩くときの値にする。
   休め姿勢の z(左 +0.20〜+0.30 / 右 −0.18〜−0.26)は、リグの Euler 順(XYZ、
   z が先)では**手を体の中心へ寄せる**向きで、歩くとき手が骨盤の前(ベルトの前)
   を通っていた(剣士の左手 x = −0.13、骨盤の半幅 0.20 の内側)。歩くときは
   捻りを 0(肘が前へ真っ直ぐ曲がる)、開きを外へ 0.08 rad(約 4.6°)にして、
   手と肘を腰・胴の外に出す(4 職とも手 |x| ≥ 0.28、肘も胴の外。値の検算は
   tests/unit/relaxed-idle.test.js)。左右で z の符号が逆(左は − が外、右は + が外)。
   止まったときに休め姿勢へ戻る遷移は、既存の relaxStopBlend がそのまま担う */
export const RELAXED_WALK_ARM_BASE = Object.freeze({ sh: -0.03, el: -0.17, twist: 0, out: 0.08 });

/* 休め姿勢から「歩くときの休め」を作る。腕の4チャンネルだけを返す
   (locomotionArmBase に渡す形)。stance が足りないときは触らずに返す。

   stopW は「止まっている度合い」(05-rendering-rig.js の relaxStopBlend。歩いて
   いる間 0、止まると 0.5 秒ほどで 1 へ)。0 で歩くときの形、1 で休め姿勢
   そのもの。歩き出し・止まりのどちらでも、この補間で基準が連続に変わる
   (止まった瞬間に肩・肘が跳ばない) */
export function relaxedWalkStance(relaxed, stopW = 0){
  if(!relaxed || !Array.isArray(relaxed.shL) || !Array.isArray(relaxed.shR)) return relaxed;
  const w = Number.isFinite(stopW) ? Math.max(0, Math.min(1, stopW)) : 0;
  const mix = (walk, rest)=> walk + (rest - walk) * w;
  const W = RELAXED_WALK_ARM_BASE;
  return {
    shL: [mix(W.sh, relaxed.shL[0]), mix(W.twist, relaxed.shL[1]), mix(-W.out, relaxed.shL[2])],
    shR: [mix(W.sh, relaxed.shR[0]), mix(-W.twist, relaxed.shR[1]), mix(W.out, relaxed.shR[2])],
    elL: mix(W.el, relaxed.elL),
    elR: mix(W.el, relaxed.elR),
  };
}

/* 肩の前後の振れ幅(rad、片側)。updateLocomotion の式と同じ:
     swing = min(0.62, 0.045 + 0.085·速さ)·strideAmp
     振れ  = swing · 腕振り係数 · 0.62 · BUILD.armSwing
   ここでは非戦闘(walkW = 0)の振れを返す。値の検算と、Motion Panel を
   読まずに振れを確かめるためのもの */
export const LOCOMOTION_ARM_SWING_SCALE = 0.62;
export function locomotionStrideSwing(moveSpeed, strideAmp = 1){
  return Math.min(0.62, 0.045 + 0.085 * Math.max(0, moveSpeed)) * strideAmp;
}
export function relaxedWalkArmAmplitude(classKey, moveSpeed, build){
  const b = build || {};
  const c = RELAXED_WALK_ARM_SWING[classKey];
  if(!Number.isFinite(c)) return 0;
  return locomotionStrideSwing(moveSpeed, b.strideAmp ?? 1) * c * LOCOMOTION_ARM_SWING_SCALE * (b.armSwing ?? 1);
}

/* 腕を振るときの肘(CH1-EXP X-3)。人の歩きでは、前へ振った腕の肘が曲がり、
   後ろへ振った腕は伸びる。構え(戦闘態勢)の歩行は、従来どおり後ろへ振った
   側の肘を曲げる式のまま ―― combatW = 1 で従来の値に一致する。
   phase = sin(strideT)。返すのは「基準から引く量」(左・右) */
/* CH1 follow-up A: 非戦闘の肘は肩の振れ(shoulderAmp、rad)に**追従**させる。
   以前の非戦闘は 0.5·swing を max(0, s) で足していた ―― 肩の振れ(約 0.74·swing)の
   7 割近くを肘だけで動かし、s = 0 で折れ曲がる(前へ出るときに急に曲がり始める)
   ため、実機で「肘から先だけで振っている」ように見えた。
   今は肩の振れの ELBOW_FOLLOW 倍を、前へ出た量に比例してなめらかに((1 + s)/2)
   足す。肘は振りの頂点で一番曲がり、後ろへ振ったときは基準の軽い曲げまで伸びる。
   shoulderAmp を渡さない呼び出しは従来の非戦闘の式のまま(互換)。
   構え(combatW = 1)の式は変えていない */
export const ELBOW_FOLLOW = 0.35;
export function locomotionElbowBend(phase, swing, combatW, shoulderAmp){
  const s = Number.isFinite(phase) ? phase : 0;
  const w = Number.isFinite(combatW) ? Math.max(0, Math.min(1, combatW)) : 1;
  const k = 0.5 * (Number.isFinite(swing) ? swing : 0);
  // 左腕は s > 0 で前へ出る(armL = 基準 − s·…)。右はその逆
  let relaxedL, relaxedR;
  if(Number.isFinite(shoulderAmp)){
    const f = ELBOW_FOLLOW * Math.max(0, shoulderAmp);
    relaxedL = f * (1 + s) / 2; relaxedR = f * (1 - s) / 2;
  } else {
    relaxedL = Math.max(0,  s) * k; relaxedR = Math.max(0, -s) * k;
  }
  const combatL  = Math.max(0, -s) * k, combatR  = Math.max(0,  s) * k;
  return { l: relaxedL + (combatL - relaxedL) * w, r: relaxedR + (combatR - relaxedR) * w };
}

/* CH1 follow-up A: 腕の振れの大きさ(swing)は、歩き出し・止まりで一気に変えず、
   この速さで追わせる(stepRestBlend と同じ 1 − exp(−k·dt)、fps に依存しない)。
   以前は止まった瞬間に swing = 0 になり、振り途中の腕が 1 フレームで基準へ跳んでいた。
   k = 7 で約 0.43 秒で 95%。腕だけに使い、脚(接地)には使わない */
export const ARM_SWING_SETTLE_RATE = 7.0;
export function stepArmSwingAmp(current, target, dt){
  return stepRestBlend(Number.isFinite(current) ? current : 0, Math.max(0, target || 0), dt, ARM_SWING_SETTLE_RATE);
}

/* 非戦闘の移動で、上半身の run 由来項に掛ける倍率。
     run  : 腰の前傾(0.02 + run*0.11)と上下動(0.05 + run*0.035)の run
     lean : 進行方向への前傾 min(0.13, v*0.019)
   脚・足音・土煙の run には掛けない(下半身は従来の歩調のまま)。 */
export const RELAXED_WALK_UPPER = { run: 0.35, lean: 0.5 };

/* 非戦闘値 ↔ 戦闘値 の線形補間。combatW = 1 で戦闘側の値そのもの。 */
export function locomotionMix(relaxedValue, combatValue, combatW){
  const k = Number.isFinite(combatW) ? Math.max(0, Math.min(1, combatW)) : 1;
  return relaxedValue + (combatValue - relaxedValue) * k;
}
