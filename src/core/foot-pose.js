/* CHARACTER-BODY-001 足首(A、Human 承認 2026-11-30): 足首の関節と足首の角度の規則。4 職だけ(影の旅人は対象外)。

   足(ブーツ・つま先・足首の帯)は今まで膝のピボットの子で、脛と一緒に傾いていた(足の傾き = 股 + 膝)。
   足首のピボットを足し、毎フレームの姿勢の最後に「足の裏が体(root)の床面に沿う」角度を当てる。
   手書きのクリップ・STANCE・歩きの式の角度は変えない(足首から先だけの後処理)。

   規則(脛の傾き tilt = 股 + 膝。+ = 脛の上端(膝)が足首より前 = 背屈が要る、− = 底屈が要る):
     ・足を床と平行に戻す角度 = −tilt
     ・後ろ足(tilt > 0)は、脛の傾きが dorsiSoft を超えた分だけ、かかとを上げる(つま先で蹴る形)。
       かかとの上がり(足の裏の最も低い点 = つま先の先端を支点にした、かかとの高さ)は heelCapM(初期 0.10 m)まで。
       足は 1 枚の板(つま先の関節は無い)なので、支点はつま先の先端(heelToBall にはかかと〜つま先の先端の長さを渡す)。
       常に上限まで上げるのではなく、脛の傾きに比例して上がる
     ・背屈は dorsiHard まで。かかとの上限(10cm)と背屈の上限が同時に満たせない(脛の傾きが dorsiHard + かかと上限の角度を
       超える)ときは、足の裏の自然さ(かかとの高さの上限)を優先し、背屈は dorsiHard を超えてよい(Human の指示: 足裏の自然さを優先)。
       既存のクリップの最大の脛の傾き(盗賊の踏み込み 46°)では起きない
     ・前足(tilt < 0)は底屈で床と平行に戻す。底屈は plantarMax まで(超えた分はつま先が上がったまま = かかとで着く)
     ・空中(plant = 0)では今までどおり足首を曲げない(0)。接地との間はなめらかに混ぜる(plant 0〜1) */

export const FOOT_POSE = Object.freeze({
  dorsiSoft: 20 * Math.PI / 180,    // ここまでの脛の傾きは、かかとを上げずに足首(背屈)で吸収する
  heelGain: 1.0,                    // dorsiSoft を超えた傾きのうち、かかとの上がりに回す割合
  dorsiHard: 40 * Math.PI / 180,    // 背屈の上限(かかとの上限と矛盾するときだけ超える)
  plantarMax: 46 * Math.PI / 180,   // 底屈の上限
  heelCapM: 0.10,                   // かかとの上がりの上限(m、つま先の先端を支点に)
});

/** かかとの上がりの上限(m)と、かかと〜つま先の先端の長さ(m)から、足の裏の傾きの上限(rad) */
export function heelLiftMaxAngle(heelToBall, heelCapM = FOOT_POSE.heelCapM){
  if(!(heelToBall > 0)) return 0;
  return Math.asin(Math.min(1, heelCapM / heelToBall));
}

/**
 * 足首の角度。
 * @param {number} tilt 脛の傾き(股の回転 + 膝の回転、rad)
 * @param {number} heelToBall かかと〜つま先の先端の長さ(足の裏の長さ、m)
 * @param {number} plant 接地の重み 0(空中)〜1(接地)
 * @returns {{ankle:number, footPitch:number, heelLift:number, dorsiOver:boolean}}
 *   ankle: 足首のピボットの rotation.x(膝のピボットに対して)
 *   footPitch: 足の裏の床に対する傾き(+ = かかとが上がる)、heelLift: かかとの上がり(m)
 */
export function footAnklePitch(tilt, heelToBall, plant = 1, opts = FOOT_POSE){
  const o = opts;
  const p = Math.max(0, Math.min(1, plant));
  let footPitch = 0;          // 接地のときの足の裏の傾き(+ = かかとが上がる)
  let dorsiOver = false;
  if(tilt > 0){
    const rMax = heelLiftMaxAngle(heelToBall, o.heelCapM);
    let r = Math.min(rMax, Math.max(0, tilt - o.dorsiSoft) * o.heelGain);
    // 背屈の上限: tilt - r <= dorsiHard になるよう、かかとの上限の範囲で r を増やす
    const needed = tilt - o.dorsiHard;
    if(needed > r) r = Math.min(rMax, needed);
    if(tilt - r > o.dorsiHard + 1e-9) dorsiOver = true;   // かかとの上限を優先して背屈が上限を超える
    footPitch = r;
  } else if(tilt < 0){
    // 底屈の上限を超えた分はつま先が上がったまま(足の裏の傾きは負 = つま先が上)
    footPitch = Math.min(0, tilt + o.plantarMax);
  }
  // 足の裏の床に対する傾き = tilt + ankle(足は膝のピボットの子なので、膝・股の回転が足に足される)
  const groundAnkle = footPitch - tilt;
  const ankle = groundAnkle * p;
  const pitch = tilt + ankle;
  return { ankle, footPitch: pitch, heelLift: Math.max(0, Math.sin(pitch) * heelToBall), dorsiOver: dorsiOver && p > 0 };
}
