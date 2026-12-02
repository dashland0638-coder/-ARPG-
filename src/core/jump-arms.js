/* =========================================================
   跳躍・着地の腕(CHARACTER-POSE-001 P2、Human 承認 2026-12-01)

   空中の腕は、これまで肩の前後(x)だけを踏み切りの瞬間に一気に動かしていた
   (13-update-loop.js の空中の処理)。腕の形が待機のまま固まって見え、踏み切りと
   接地のフレームで肩が跳んでいた。ここでは職ごとの「腕の層」を持つ:

     ・跳躍を 上昇 → 頂点 → 下降 の 3 つの形の重み(上下の速さから出す)で表し、
       接地後は着地の形を短い山(押し込み → 戻り)で重ねる
     ・各フレームの目標へ、肩・肘のオフセットを臨界減衰のばねで寄せる(stepJumpArmOffset)。
       踏み切り・接地で目標が切り替わっても、腕は速さ 0 から加速して途中を通る(突然回らない)
     ・先に動く腕(lead)を少し速く追わせ、左右が同時に動き出さない
     ・オフセットは休め / 構えの基準(P1 の STANCE_RELAXED など)へ足すだけで、
       基準そのものは変えない。着地の山が消えると 0 へ戻り、P1 の待機へ収まる

   肩は [前後 x(− が前), ひねり y, 開き z(左は − が外、右は + が外)]、肘は x(− で曲げる)。
   ひねりの向きは P1 と同じ(左 +・右 − で肘が外へ逃げる)。

   武器を持つ手は変えない:
     ・魔法使い / 魔導士の杖の右手は 0(杖の位置・握り・向きをそのまま)
     ・抜刀中(構え)の武器の手は、この層の代わりに従来の肩の前後の抱え込みだけ
       (legacy 側で weaponBlend により混ぜる。大剣の両手持ち・弓と弦の関係を崩さない)
   影の旅人(wanderer)はこの表に無く、従来の処理のまま。
   ========================================================= */

const Z = Object.freeze({ shL: [0, 0, 0], elL: 0, shR: [0, 0, 0], elR: 0 });

/* 職ごとの形(rad)。rise = 踏み切り〜上昇、apex = 空中の頂点、fall = 下降(接地へ備える)、
   land = 接地の押し込み(着地の強さ 1 のとき)。 */
export const JUMP_ARM_POSE = Object.freeze({
  /* 剣士: 両腕を前・外へ適度に開いて力強く跳び、頂点で外へ開いて安定させる。
     下降で前へ構え直し、接地で肘を曲げて衝撃を受け止める(腕だけが横へ突き出ない
     よう、開きは前後・肘と一緒に動かす) */
  warrior: {
    lead: 'L',
    rise: { shL: [-0.24, 0.06, -0.24], elL: -0.22, shR: [-0.20, -0.06, 0.22], elR: -0.20 },
    apex: { shL: [-0.10, 0.10, -0.34], elL: -0.16, shR: [-0.08, -0.10, 0.32], elR: -0.14 },
    fall: { shL: [-0.24, 0.06, -0.26], elL: -0.30, shR: [-0.22, -0.06, 0.24], elR: -0.28 },
    land: { shL: [-0.18, 0.04, -0.18], elL: -0.36, shR: [-0.16, -0.04, 0.17], elR: -0.34 },
  },
  /* 盗賊: 踏み切りで両腕を後ろへ流し(体の前へ閉じ込めない)、頂点で少し開き、
     下降で体の横へ戻す。接地は左を前・右を後ろに分け、次の一歩へ移りやすい形 */
  rogue: {
    lead: 'R',
    rise: { shL: [0.72, -0.04, -0.14], elL: -0.24, shR: [0.80, 0.04, 0.12], elR: -0.20 },
    apex: { shL: [0.46, 0.00, -0.22], elL: -0.32, shR: [0.52, 0.00, 0.20], elR: -0.30 },
    fall: { shL: [0.16, 0.04, -0.18], elL: -0.32, shR: [0.22, -0.04, 0.16], elR: -0.30 },
    land: { shL: [-0.14, 0.04, -0.12], elL: -0.34, shR: [0.26, -0.02, 0.12], elR: -0.22 },
  },
  /* 魔法使い: 杖の右手は動かさない。左手だけを柔らかく外へ開き、頂点で手のひらを返すように
     ひねって浮遊感を出す(肩当ては腕に付いているので、開きだけで上げると翼のように立つ ――
     開きは控えめにし、ひねりで手を外へ運ぶ。肘を深く曲げると手が体の前へ出るので浅く)。
     着地は小さく収め、杖の操作を妨げない */
  mage: {
    lead: 'L',
    rise: { shL: [-0.02, 0.20, -0.22], elL: -0.16, shR: [0, 0, 0], elR: 0 },
    apex: { shL: [0.00, 0.30, -0.30], elL: -0.22, shR: [0, 0, 0], elR: 0 },
    fall: { shL: [-0.04, 0.20, -0.24], elL: -0.20, shR: [0, 0, 0], elR: 0 },
    land: { shL: [-0.02, 0.10, -0.12], elL: -0.16, shR: [0, 0, 0], elR: 0 },
  },
  /* 弓師: 弓の手(左)を前へ、引き手(右)を後ろへ分けて釣り合いを取る。
     頂点で前後の差が最も大きく、下降・接地で差を縮めて体の横へ戻す。引き手の肘は浅く
     (深く曲げると前腕が前へ戻り、肩を後ろへ回しても手が後ろへ行かない) */
  archer: {
    lead: 'L',
    rise: { shL: [-0.42, 0.06, -0.16], elL: -0.30, shR: [0.46, -0.04, 0.14], elR: -0.12 },
    apex: { shL: [-0.32, 0.10, -0.24], elL: -0.24, shR: [0.54, -0.06, 0.20], elR: -0.18 },
    fall: { shL: [-0.34, 0.06, -0.18], elL: -0.28, shR: [0.30, -0.04, 0.16], elR: -0.14 },
    land: { shL: [-0.16, 0.04, -0.12], elL: -0.24, shR: [0.12, -0.02, 0.10], elR: -0.10 },
  },
});

/* 上位職の補正(職の形へ足す差分)。上位職は基礎職の形を使い、休め姿勢の違いで干渉が出る所だけ直す。
   バーサーカー: 休めの右肩を 34° ひねっている(P1)ため、後ろへ流すと手が腰の小物(右腰の袋)へ入る ――
   上昇〜下降の間だけ右腕の開きを足して外へ逃がす */
export const JOB_JUMP_ARM_ADJUST = Object.freeze({
  berserker: {
    rise: { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0.12], elR: 0 },
    apex: { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0.14], elR: 0 },
    fall: { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0.10], elR: 0 },
  },
});

/* 杖を持つ右手(この層で動かさない手)。武器の握りは legacy の updateGrip が手から決めるので、
   手を動かさなければ杖の位置・向きはそのまま */
export function isStaffHand(classKey, side, usingAlt) {
  return classKey === 'mage' && !usingAlt && side === 'R';
}

/* 追従の固さ(ω、1/s)。臨界減衰のばねで寄せるので、目標が切り替わった瞬間も腕の速さは 0 から
   立ち上がる(踏み切り・接地で肩が跳ばない)。lead の腕が固く、もう一方が少し遅れて付いてくる */
export const JUMP_ARM_RATE = Object.freeze({ lead: 18, follow: 13 });

/* 着地の山(秒): 0 → 1 を push で押し込み、hold だけ保ち、release で 0 へ戻る */
export const JUMP_LAND_ENVELOPE = Object.freeze({ push: 0.07, hold: 0.05, release: 0.40 });
const smooth01 = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export function landEnvelope(t) {
  const E = JUMP_LAND_ENVELOPE;
  if (!Number.isFinite(t) || t < 0) return 0;
  if (t < E.push) return smooth01(t / E.push);
  if (t < E.push + E.hold) return 1;
  return 1 - smooth01((t - E.push - E.hold) / E.release);
}

/* 跳躍の段階の重み。空中は上下の速さで 上昇 / 頂点 / 下降 を分け(和は gate)、接地後は着地の山だけ。
   v0 は踏み切りの初速(10-input.js tryJump の 8.0 m/s)。gate は jumpAirGate(跳んだときだけ 1) */
export function jumpArmPhase(yVel, grounded, landT, landK, v0 = 8, gate = 1) {
  if (grounded) {
    const k = Number.isFinite(landK) ? Math.max(0, Math.min(1, landK)) : 0;
    return { rise: 0, apex: 0, fall: 0, land: landEnvelope(landT) * k };
  }
  const g = Number.isFinite(gate) ? Math.max(0, Math.min(1, gate)) : 1;
  const v = Number.isFinite(yVel) ? yVel : 0;
  const rise = Math.max(0, Math.min(1, v / v0));
  const fall = Math.max(0, Math.min(1, -v / v0));
  return { rise: rise * g, apex: (1 - rise - fall) * g, fall: fall * g, land: 0 };
}

/* 跳んでいない「浮き」では形を出さない(Review Major-1)。坂を下ると、下がり方が重力より速い間は毎フレーム
   足が浮き、grounded が落ちる(13-update-loop.js の接地の処理。床へ吸い付けるのは road2 だけ)。そのとき
   上下の速さは 0 付近なので、重みだけで決めると頂点の形と着地の山が出てしまう。
     ・離地の最初のフレームの上向きの速さが launchVel 以上(跳躍・打ち上げ): すぐ 1
     ・それ以外(坂・段差から落ちた): 滞空が fallDelay を超えてから fallRamp かけて 0 → 1。
       坂の浮きは 1 回が 2·(下る速さ)/重力 22 秒(3 m/s で 0.27 秒)で、fallDelay に届かない
   着地の山の強さには、その滞空の間の gate の最大を掛ける(浮きでは着地の山も出ない) */
export const JUMP_ARM_GATE = Object.freeze({ launchVel: 2.5, fallDelay: 0.30, fallRamp: 0.15 });
export function jumpAirGate(airT, liftoffVel) {
  const G = JUMP_ARM_GATE;
  if (Number.isFinite(liftoffVel) && liftoffVel >= G.launchVel) return 1;
  const t = Number.isFinite(airT) ? airT : 0;
  return smooth01((t - G.fallDelay) / G.fallRamp);
}

const addScaled = (out, pose, w) => {
  if (!pose || !(w > 0)) return;
  for (let i = 0; i < 3; i++) { out.shL[i] += pose.shL[i] * w; out.shR[i] += pose.shR[i] * w; }
  out.elL += pose.elL * w; out.elR += pose.elR * w;
};

/* その場で 0 に戻す(毎フレーム新しいオブジェクトを作らない) */
export function resetJumpArm(o) {
  for (const t of [o, o.v]) { if (!t) continue; t.shL[0] = t.shL[1] = t.shL[2] = 0; t.shR[0] = t.shR[1] = t.shR[2] = 0; t.elL = 0; t.elR = 0; }
  return o;
}

export function zeroJumpArm() {
  return { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0], elR: 0, v: { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0], elR: 0 } };
}

/* その段階の目標オフセット。free は 腕ごとの「この層を使える度合い」(0〜1):
   武器を収納しきった手・空いた手は 1、抜刀中の武器の手は 0。0 の分は fallback
   (従来の肩の前後の抱え込み、{L, R} の x)を使う。杖の右手は常に 0 */
export function jumpArmTarget(classKey, phase, free = { L: 1, R: 1 }, fallback = { L: 0, R: 0 }, usingAlt = false, jobKey = null) {
  const P = JUMP_ARM_POSE[classKey];
  const out = zeroJumpArm();
  if (!P || !phase) return out;
  const J = (jobKey && JOB_JUMP_ARM_ADJUST[jobKey]) || {};
  for (const k of ['rise', 'apex', 'fall', 'land']) { addScaled(out, P[k], phase[k]); addScaled(out, J[k], phase[k]); }
  for (const side of ['L', 'R']) {
    const sh = side === 'L' ? 'shL' : 'shR', el = side === 'L' ? 'elL' : 'elR';
    if (isStaffHand(classKey, side, usingAlt)) { out[sh] = [0, 0, 0]; out[el] = 0; continue; }
    const f = Number.isFinite(free[side]) ? Math.max(0, Math.min(1, free[side])) : 1;
    const fb = Number.isFinite(fallback[side]) ? fallback[side] : 0;
    // + 0 で −0 を 0 にそろえる(f = 0 のとき)
    out[sh] = [out[sh][0] * f + fb * (1 - f) + 0, out[sh][1] * f + 0, out[sh][2] * f + 0];
    out[el] = out[el] * f + 0;
  }
  return out;
}

/* 目標へ臨界減衰のばねで寄せる。目標が一定の間は厳密解で進めるので、フレームレートに依らない。
   cur.v に各チャンネルの速さを持つ(zeroJumpArm が用意する)。lead の側が固い */
function springStep(x, v, target, w, d) {
  const e = x - target, ex = Math.exp(-w * d), tmp = (v + w * e) * d;
  return [target + (e + tmp) * ex, (v - w * tmp) * ex];
}
export function stepJumpArmOffset(cur, target, dt, lead = 'L') {
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (!cur.v) cur.v = { shL: [0, 0, 0], elL: 0, shR: [0, 0, 0], elR: 0 };
  const t = target || Z;
  for (const side of ['L', 'R']) {
    const w = lead === side ? JUMP_ARM_RATE.lead : JUMP_ARM_RATE.follow;
    const sh = 'sh' + side, el = 'el' + side;
    for (let i = 0; i < 3; i++) [cur[sh][i], cur.v[sh][i]] = springStep(cur[sh][i], cur.v[sh][i], t[sh][i], w, d);
    [cur[el], cur.v[el]] = springStep(cur[el], cur.v[el], t[el], w, d);
  }
  return cur;
}

export function jumpArmLead(classKey) {
  const P = JUMP_ARM_POSE[classKey];
  return P ? P.lead : 'L';
}

/* 小さくなったら 0 に落とす(待機で微小なオフセットが残り続けない)。位置も速さも小さいとき */
export function jumpArmIsZero(o, eps = 1e-4) {
  const v = o.v || { shL: [0, 0, 0], shR: [0, 0, 0], elL: 0, elR: 0 };
  return [o.shL, o.shR, v.shL, v.shR].flat().concat([o.elL, o.elR, v.elL, v.elR]).every(x => Math.abs(x) < eps);
}
