import { FOOT_POSE, heelLiftMaxAngle } from './foot-pose.js';

/* CHARACTER-BODY-001 接地の補正(B、Human 承認 2026-11-30): 地面より下に沈んだ足だけを、脚の 2 関節 IK で地面へ上げる。
   4 職だけ(影の旅人は足首が無いので対象外)。平らな地面だけ(傾斜は対象外)。

   方針(Human):
     ・攻撃の重さと体の下降(クリップの drop)を保つ。体の下降量は変えない(体を持ち上げて解決しない)
     ・地面より上の足は変えない(踏み込み・ジャンプの浮きはそのまま)。浮いている足は補正しない
     ・股・膝の元の角度をできるだけ保ち、必要最小限の膝の補正で接地させる
     ・足首(A、core/foot-pose.js)の角度の規則と整合させる(補正の後の脛の傾きで足首を決め直す)

   方式: 脚は股(rotation.x)・膝(rotation.x)の 2 関節で、足首(A)が足の裏の向きを決める。沈んだ足について、
     足首のピボットを真上へ(前後の位置 z は元のまま = 足が滑らない)、足の裏の最も低い点が地面に着く高さまで上げる
     2 関節 IK(余弦定理の閉じた式)を解く。膝は前へだけ曲がる。足の裏の傾きは元の姿勢の値を保つので、足の裏の最も低い点の
     足首からの位置が変わらず、1 回で解ける(足首の上限に触れる時だけ、かかと / つま先の傾きを決め直して数回で合わせる)。補正の量は今の姿勢だけから決まる(状態を持たない)ので、
     沈み始め・沈み終わりで 0 から連続に変わる(伸びた脚ほど、少しの沈みで膝が大きく曲がる = 脚を縮める幾何の性質)。
     クリップの drop がキーフレームの境で不連続に変わる所(sampleClip は drop の無いフレームでは 0 に戻す)では、元の体が
     1 フレームで沈み、補正もその 1 フレームで膝が曲がる(体の下降は変えない方針なので、補正では均さない)。

   座標: 体(root)のローカル。y 上・z 前。股のピボット = (hipY, z 0)。脚がまっすぐ下 = 角度 0、
   股・膝の rotation.x が + = 足が後ろ(z −)へ。足首のピボットは膝の下 shin(膝からの長さ)。
   足の裏(足首のピボットからの位置): 高さ −soleBelow、かかと z = heelZ、つま先の先端 z = toeZ。 */

/** 足の裏の最も低い点の高さ(root ローカル)と、足首のピボットの位置 */
export function legSoleLowest(dims, hip, knee, ankle){
  const kz = -Math.sin(hip) * dims.thigh, ky = dims.hipY - Math.cos(hip) * dims.thigh;
  const s = hip + knee;
  const az = kz - Math.sin(s) * dims.shin, ay = ky - Math.cos(s) * dims.shin;
  const phi = s + ankle;   // 足の裏の床に対する傾き(+ = かかとが上がる)
  const c = Math.cos(phi), sn = Math.sin(phi);
  // 足首のピボットに対する点 (y = −soleBelow, z) を x 軸回りに phi 回す: y' = y·cos − z·sin
  const heelY = -dims.soleBelow * c - dims.heelZ * sn;
  const toeY = -dims.soleBelow * c - dims.toeZ * sn;
  return { lowest: ay + Math.min(heelY, toeY), ankleY: ay, ankleZ: az };
}

/** 股のピボットから見た足首のピボットの位置 (y, z) に届く股・膝の角度(膝は前へ曲がる)。届かなければ伸び切り */
export function solveTwoBone(dims, ty, tz){
  const a = dims.thigh, b = dims.shin;
  const dy = ty - dims.hipY, dz = tz;
  let d = Math.hypot(dy, dz);
  d = Math.max(Math.abs(a - b) + 1e-6, Math.min(a + b - 1e-6, d));
  const psi = Math.atan2(-dz, -dy);                                   // まっすぐ下から、足首の方向までの角度
  const cosG = Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b)));
  const cosA = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  const knee = Math.PI - Math.acos(cosG);                            // 膝の曲がり(+)
  const hip = psi - Math.acos(cosA);                                 // 膝が前へ出る側
  return { hip, knee };
}

/**
 * 沈んだ足の接地の補正。
 * 足の裏の向き: 補正の間は「元の姿勢に足首(A)の規則を当てた足の裏の傾き」を保つ(体が沈んで膝が曲がっても、足の裏は
 * 地面に着いたまま = 足首の背屈が増える)。背屈が足首(A)の上限(40°)を超える時だけ、足首(A)と同じ優先で
 * かかとを上げ(上限 10cm)、それでも超える分は背屈が上限を超えてよい(足首 A の「足の裏の自然さを優先」と同じ)。
 * 底屈の上限(46°)を超える時は、超えた分だけつま先を上げる。
 * @param dims {hipY, thigh, shin, soleBelow, heelZ, toeZ, heelToToe}(root ローカル、m)
 * @param hip 股の角度(クリップ・歩きの式の値) @param knee 膝の角度
 * @param groundY 地面の高さ(root ローカル)
 * @param ankleOf (tilt) => 足首の角度(足首 A の規則。接地の重み込み)
 * @returns {{hip, knee, ankle, corrected:boolean, sinkBefore:number, sinkAfter:number, dorsiOver:boolean}}
 *   sinkBefore / sinkAfter: 地面からの足の裏の最も低い点の高さ(− = 沈み)
 */
export const GROUND_IK = Object.freeze({
  /* 補正の範囲: 足の裏の最も低い点が地面より下(沈み > 0)の時だけ。地面の上の足は 1mm も動かさない。
     (接地の直前から なめらかに始める案は、立っている足も直してしまう(待機で膝 +12°)ので採らない) */
  sinkEps: 1e-4,
});

export function groundLegIK(dims, hip, knee, groundY, ankleOf, eps = GROUND_IK.sinkEps){
  const ankle0 = ankleOf(hip + knee);
  const s0 = legSoleLowest(dims, hip, knee, ankle0);
  const sinkBefore = s0.lowest - groundY;
  const none = { hip, knee, ankle: ankle0, corrected:false, sinkBefore, sinkAfter: sinkBefore, dorsiOver:false };
  if(sinkBefore >= -eps) return none;
  const targetLowest = groundY;   // 足の裏の最も低い点を地面へ
  const heelMax = heelLiftMaxAngle(dims.heelToToe || (dims.toeZ - dims.heelZ), FOOT_POSE.heelCapM);
  // 足首のピボットに対する、足の裏の最も低い点の高さ(足の裏の傾き phi のとき)
  const lowOff = phi => { const c = Math.cos(phi), sn = Math.sin(phi);
    return Math.min(-dims.soleBelow * c - dims.heelZ * sn, -dims.soleBelow * c - dims.toeZ * sn); };
  let phi = hip + knee + ankle0, h = hip, k = knee, dorsiOver = false;
  for(let i = 0; i < 16; i++){
    // 足首のピボットを真上へ(z は元のまま)、足の裏の最も低い点が地面に着く高さへ
    const r = solveTwoBone(dims, targetLowest - lowOff(phi), s0.ankleZ);
    h = r.hip; k = r.knee;
    const tilt = h + k, ankle = phi - tilt;
    let next = phi;
    dorsiOver = false;
    if(-ankle > FOOT_POSE.dorsiHard){
      next = tilt - FOOT_POSE.dorsiHard;                   // かかとを上げて背屈を上限に戻す
      if(next > heelMax){ next = Math.max(phi, heelMax); dorsiOver = true; }   // かかとの上限を優先(足首 A と同じ)
    } else if(ankle > FOOT_POSE.plantarMax){
      next = tilt + FOOT_POSE.plantarMax;                  // つま先を上げる
    }
    if(Math.abs(next - phi) < 1e-6) break;
    phi = next;
  }
  // 膝は元より伸ばさない(必要最小限の補正 = 曲げる方向だけ)。伸ばす解になったら補正しない
  if(k < knee - 1e-6) return none;
  const ankle = phi - (h + k);
  const s = legSoleLowest(dims, h, k, ankle);
  return { hip: h, knee: k, ankle, corrected:true, sinkBefore, sinkAfter: s.lowest - groundY, dorsiOver };
}
