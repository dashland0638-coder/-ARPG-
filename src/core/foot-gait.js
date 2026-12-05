/* VISUAL-REBUILD-001 VR-2m1(DEC-049 H-5 = A): 歩行・走行の接地。state・THREE・DOM に依存しない純粋関数と表。

   今の歩き(13-update-loop.js updateLocomotion)は、位相 strideT を距離で進めて脚を正弦波で前後に振るだけで、
   足が止まる区間(立脚)も上がって前へ出る区間(遊脚)も無い。計測では接地中の足が体の速さの 101〜109% で
   滑っていた(.ai/design/VR-2-body-shape-design.md §15)。ここでは

   ・位相 φ(0→1 で両足 1 周期)を**移動した距離 / 歩幅 S(v)** で進める(時間ではない。fps・速さの変化に強い)
   ・左足は φ、右足は φ + 0.5。足の位相 p が [0, β(v)) の間は立脚(足はワールドに止める)、[β, 1) は遊脚
     (持ち上げて次の着地点へ運ぶ)
   ・脚の角度は「決めた足首の位置に届く股(前後 x・開き z)と膝」を閉じた式で解く(solveLegXYZ)。
     届く範囲(脚の長さの REACH まで)を超える目標は、超えない所で止める(体を引っ張らない・伸び切らない)

   骨盤の運動(上下・左右・回旋)と、それに合わせた腕・胴の振り(既存の strideT を φ から決める)は
   updateLocomotion 側。歩幅・周期・上げる高さはこの表で決める(5.0 頭身の短い脚: 周期は実写より速く、
   上げる高さは低い)。 */

export const GAIT = Object.freeze({
  minSpeed: 0.35,          // m/s。これ未満は止まっている(updateLocomotion の moving と同じ)
  walkSpeed: 1.5,          // 歩き(この速さ以下は歩きの値)
  runSpeed: 5.0,           // 走り(この速さ以上は走りの値)
  maxSpeed: 6.5,           // これより速い間(回避の滑りの残り等)は層を外す。職の移動の速さ(spd)× maxOverSpd が上なら、そちら
  maxOverSpd: 1.15,        // 盗賊(spd 7.0)・成長で速くなった職でも、普通の移動は層の中に入れる(回避は spd の 3.6 倍で外れる)
  strideWalk: 0.90,        // 両足 1 周期の距離(m)= 2 歩。歩き(1 歩 0.45 m)
  strideRun: 2.00,         // 走り(1 歩 1.0 m。5.0 頭身の短い脚は歩数を多く = 5 m/s で毎秒約 5 歩)
  stanceWalk: 0.62,        // 立脚の割合 β。歩き(両足が着く時間がある)
  stanceRun: 0.38,         // 走り(両足が浮く時間がある)
  liftWalk: 0.07,          // 遊脚の足を上げる高さ(m)
  liftRun: 0.16,
  crouchWalk: 0.06,        // 移動中に骨盤を下げる量(m)。立った脚はほぼ伸び切っている(前後に届くのは ±0.2 m)ので、
  crouchRun: 0.10,         // 膝を曲げて立脚の前後の幅(歩幅 × 立脚の割合)が届く範囲に収まるようにする
  bobWalk: 0.018,          // 骨盤の上下の振幅(m)。歩き: 立脚の中央で高く、両足の時に低い
  bobRun: 0.035,           // 走り: 立脚の中央で低く、浮く時に高い
  swayWalk: 0.026,         // 骨盤の左右(立脚の足の側へ、m)
  swayRun: 0.012,
  yawWalk: 0.07,           // 骨盤の回旋(前へ出る足の側の骨盤が前へ、rad)
  yawRun: 0.11,
  landMax: 0.75,           // 遊脚の目標(着地点)の骨盤の真下からの距離の上限(m)
  landLead: 0.38,          // 着地点 = 立脚のこの割合の所で骨盤の真下(0.5 = 中央)。前は届く範囲が狭いので後ろ寄り
  heelMax: 0.08,           // 立脚の後半に足首が上がる高さの下限の目安(m、unit の届く範囲の確認用)
  heelPitch: 0.45,         // 立脚の後半の足の裏の傾きの上限(rad)。つま先の先端を支点に足首が上・前へ動き、後ろへ届く範囲が伸びる
  landPitch: -0.12,        // 着地の直前の足の裏の傾き(rad、− = つま先が上 = かかとから着く)
  rollIn: 0.14,            // 立脚の初めのこの割合で、かかとで着いた足を平らへ下ろす
  reach: 0.97,             // 足首までの距離の上限(太腿 + すねの長さに対する割合)。歩き・走りの間
  reachIdle: 0.999,        // 止まっている間(待機の姿勢の脚はほぼ伸び切っている。待機の位置に置いた足が浮かないように)
  settleDist: 0.045,       // 止まった時、足が待機の位置からこれ以上離れていれば、置き直す 1 歩を出す(m)
  releaseDist: 0.015,      // 止まった後、両足が待機の位置からこれ以内なら層を外す(m)。これより遠い間は足を杭に止めたまま
  settleTime: 0.22,        // 置き直す 1 歩の時間(秒)
  swingSettleTime: 0.10,   // 通常攻撃の振りの間の置き直す 1 歩の時間(踏み込みの足に遅れずに付いていく。W7)
  swingSettleDist: 0.03,   // 通常攻撃の振りの間、攻撃の姿勢の足からこれ以上離れたら 1 歩を出す(m)
  settleLift: 0.045,       // 置き直す 1 歩で足を上げる高さ(m)
  settleOut: 3,            // 止まって両足が待機の位置の近くに着いた後、残りの数 cm を寄せる速さ(/s。速いと足が滑って見える)
  twistMax: 0.6,           // 立っている足の向きと体の向きの差の上限(rad)。超えた分は足が地面の上で回る
  stopDecel: 7,            // この減速(m/s²)より強く減速していて、
  stopSpeed: 3.0,          // この速さ(m/s)より遅い間は、止まる所へ時間で足を置きに行く(回避の後の走りへの減速は含めない)
  blendIn: 12,             // 層の重みが入る速さ(/s)
  blendOut: 9,
});

const clamp01 = x => x < 0 ? 0 : (x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;

/** 速さ v(m/s)→ 0(歩き)〜 1(走り) */
export function runFactor(v){
  return clamp01((v - GAIT.walkSpeed) / (GAIT.runSpeed - GAIT.walkSpeed));
}

/** 速さに応じた歩行の値 */
export function gaitParams(v){
  const r = runFactor(v);
  // 走りより速い間(盗賊など)は、歩幅を √(v / 走り) で伸ばし、立脚の割合を同じ比で縮める
  // (立脚の間に体が進む距離 = 歩幅 × 割合 を走りと同じにする = 足が届く範囲に収まる)
  const over = v > GAIT.runSpeed ? Math.sqrt(v / GAIT.runSpeed) : 1;
  const stride = v < GAIT.walkSpeed
    ? GAIT.strideWalk * Math.max(0.55, v / GAIT.walkSpeed)     // ゆっくり歩く時は歩幅も詰める
    : lerp(GAIT.strideWalk, GAIT.strideRun, r) * over;
  return {
    run: r,
    stride,
    stance: lerp(GAIT.stanceWalk, GAIT.stanceRun, r) / over,
    lift: lerp(GAIT.liftWalk, GAIT.liftRun, r),
    crouch: lerp(GAIT.crouchWalk, GAIT.crouchRun, r),
    bob: lerp(GAIT.bobWalk, GAIT.bobRun, r),
    sway: lerp(GAIT.swayWalk, GAIT.swayRun, r),
    yaw: lerp(GAIT.yawWalk, GAIT.yawRun, r),
  };
}

/** 位相を距離で進める。dist = このフレームに進んだ水平の距離(m) */
export function advancePhase(phi, dist, stride){
  if(!(stride > 0)) return phi;
  const p = phi + dist / stride;
  return p - Math.floor(p);
}

/** 足の位相(左 = 0、右 = 0.5 ずらす) */
export function footPhase(phi, side){
  const p = phi + (side === 'R' ? 0.5 : 0);
  return p - Math.floor(p);
}

/** 遊脚の進み(0→1)。立脚なら -1 */
export function swingProgress(p, stance){
  return p < stance ? -1 : (p - stance) / (1 - stance);
}

/** 遊脚の足の高さ(進み u に対する、上げる高さ h の弧。着地の前に早く下ろす) */
export function swingHeight(u, h){
  if(u <= 0 || u >= 1) return 0;
  return h * Math.sin(Math.PI * Math.pow(u, 0.85));
}

/** 遊脚の前後の進み(ゆっくり離れ、速く運び、着地の前に緩める) */
export function swingEase(u){
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
}

/** 既存の strideT(腕・胴の振りの位相)を φ から決める。左足の立脚の中央で sin(strideT) = 0 を上へ横切る
 *  (今の歩きで legL.rotation.x = sin·swing が + = 太腿が後ろ、の向きに合わせる) */
export function strideFromPhase(phi, stance){
  return Math.PI * 2 * (phi - stance / 2);
}

/** 骨盤の上下(m、0 が基準)。歩き: 立脚の中央で高い。走り: 立脚の中央で低い */
export function pelvisBob(strideT, g){
  const c = Math.cos(2 * strideT);   // 立脚の中央(strideT = 0, π)で 1
  return -g.crouch + g.bob * lerp(0.5 * (c - 1), -0.5 * (c + 1), g.run);
}

/**
 * 脚の 2 関節 + 股の開き。股のピボットから見た足首のピボットの位置 (tx, ty, tz)(root ローカル、ty は下が −)に届く
 * 股の前後 hipX(+ = 足が後ろ)・股の開き hipZ・膝 knee(+ = 曲がる)。three の Euler 'XYZ'(股の z → x の順)で
 * 足首 = Rx(hipX)·Rz(hipZ)·[(0,−a,0) + Rx(knee)(0,−b,0)] になる閉じた式。届かなければ reach で止める。
 * @returns {{hipX:number, hipZ:number, knee:number, d:number, clamped:boolean}}
 */
export function solveLegXYZ(a, b, tx, ty, tz, reach = GAIT.reach){
  let d = Math.hypot(tx, ty, tz);
  const dMax = (a + b) * reach, dMin = Math.abs(a - b) + 1e-4;
  let clamped = false;
  if(d > dMax){ const k = dMax / d; tx *= k; ty *= k; tz *= k; d = dMax; clamped = true; }
  if(d < dMin){ d = dMin; }
  const cosK = Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b)));
  const knee = Math.PI - Math.acos(cosK);
  const wy = -a - b * Math.cos(knee), wz = -b * Math.sin(knee);
  const sinZ = Math.max(-1, Math.min(1, tx / -wy));
  const hipZ = Math.asin(sinZ);
  const hipX = Math.atan2(tz, ty) - Math.atan2(wz, wy * Math.cos(hipZ));
  return { hipX: wrapPi(hipX), hipZ, knee, d, clamped };
}

/** solveLegXYZ の逆(足首の位置)。テスト・待機の足の位置の計算用 */
export function legAnkleXYZ(a, b, hipX, hipZ, knee){
  const wy = -a - b * Math.cos(knee), wz = -b * Math.sin(knee);
  const x = -wy * Math.sin(hipZ), y0 = wy * Math.cos(hipZ), z0 = wz;
  const c = Math.cos(hipX), s = Math.sin(hipX);
  return { x, y: y0 * c - z0 * s, z: y0 * s + z0 * c };
}

function wrapPi(x){
  while(x > Math.PI) x -= Math.PI * 2;
  while(x < -Math.PI) x += Math.PI * 2;
  return x;
}

/** 立脚の後半の足の裏の傾き(rad、+ = かかとが上がる)。q = 立脚の進み 0→1。中央から上がり始め、離れる時に heelPitch */
export function heelPitch(q){
  const t = clamp01((q - 0.45) / 0.55);
  return GAIT.heelPitch * t * t * (3 - 2 * t);
}

/** かかとを heelPitch だけ上げた時の足首のピボットの上がり(m)。つま先の先端(前 toeZ・下 sole)を支点にする */
export function ankleRiseAtPitch(th, toeZ, sole){
  return sole * Math.cos(th) + toeZ * Math.sin(th) - sole;
}
