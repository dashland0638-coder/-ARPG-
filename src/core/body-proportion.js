/* CHARACTER-BODY-001 Phase 1: 体型(頭身)の比較プロトタイプ。?dev=1 の顔確認モードだけが使う。

   ゲームの BUILD(05-rendering-rig.js)の行は変えない。ここでは「基礎職の BUILD の行」と「頭身の案」から、
   buildPlayer() がそのまま読める BUILD 互換の行を作る。顔確認モードは組み立ての間だけ BUILD[職] を
   この行へ差し替えて戻す(影の旅人の BUILD.wanderer は対象にしない)。

   現行の体型の問題(Phase 0、.ai/reports/CHARACTER-BODY-001-analysis.md):
     股関節のピボットがベルトの線の 3cm 上(hipY + 0.03)にあり、骨盤のメッシュ(pelvisDrop 0.27・pelvisH 0.30)が
     ベルトから 0.42 下まで垂れて太腿の上(股関節から 0.45)を覆う。見える股下は身長の約 30%、胴 + 骨盤が約 48% に見える(胴長)。
   案の行は次の 2 つの新しい値で、股関節を骨盤の中(ベルトより下)へ下ろす:
     hipJointDrop  … ベルトから股関節のピボットまでの下げ幅(m)。既存の行には無く、無い = 0(今と同じ)
     torsoDepthMul … 胴のメッシュの奥行きの倍率。無い = 1(今と同じ)
   checkBuild の式: hipY - hipJointDrop = thighLen + calfLen、stature = hipY + height + headGap + headR。

   身長(stature)は基礎職の行のまま(ゲームの世界・カメラ・会話の画角の縮尺を変えない)。頭身は頭の大きさで決める:
     headR = stature / (2 × heads)。頭の形(案2)・目(T-1)は大きさが変わるだけで形は変えない。 */

/** 比較する頭身の案。縦の値は身長に対する割合、幅・太さは基礎職の行に対する倍率 */
export const BODY_PROTO_SPECS = Object.freeze({
  '4.5': Object.freeze({
    heads: 4.5,
    label: '4.5頭身',
    crotchFrac: 0.400,        // 見える股下(骨盤の下端)の高さ / 身長
    neckVis: 0.030,           // 見える首(headGap - headR、身長 2.54 のとき m)
    jointAboveCrotch: 0.065,  // 股関節のピボット - 股下(m、身長 2.54 のとき)
    hipJointDrop: 0.20,       // ベルト - 股関節(m、身長 2.54 のとき)
    thighShare: 0.51,         // 脚のうち太腿の割合
    wristAboveCrotch: 0.10,   // 腕を下ろした時の手首 - 股下(m、身長 2.54 のとき)
    upperShare: 0.52,         // 腕のうち上腕の割合
    chestMul: 0.98, chestDepthMul: 0.96, shoulderOutMul: 0.92,
    hipRMul: 1.05, pelvisHFrac: 0.100,
    thighMul: 1.15, calfMul: 1.12, upperMul: 1.06, forearmMul: 1.06, neckMul: 1.05,
  }),
  '5.0': Object.freeze({
    heads: 5.0,
    label: '5.0頭身',
    crotchFrac: 0.430,
    neckVis: 0.040,
    jointAboveCrotch: 0.065,
    hipJointDrop: 0.20,
    thighShare: 0.51,
    wristAboveCrotch: 0.03,
    upperShare: 0.52,
    chestMul: 1.00, chestDepthMul: 1.00, shoulderOutMul: 1.00,
    hipRMul: 1.04, pelvisHFrac: 0.098,
    thighMul: 1.08, calfMul: 1.06, upperMul: 1.02, forearmMul: 1.02, neckMul: 1.00,
  }),
  '5.5': Object.freeze({
    heads: 5.5,
    label: '5.5頭身',
    crotchFrac: 0.460,
    neckVis: 0.052,
    jointAboveCrotch: 0.065,
    hipJointDrop: 0.20,
    thighShare: 0.51,
    wristAboveCrotch: -0.04,
    upperShare: 0.52,
    chestMul: 1.02, chestDepthMul: 1.00, shoulderOutMul: 1.08,
    hipRMul: 1.02, pelvisHFrac: 0.094,
    thighMul: 1.02, calfMul: 1.00, upperMul: 0.98, forearmMul: 0.98, neckMul: 0.95,
  }),
});
export const BODY_PROTO_KEYS = Object.freeze(Object.keys(BODY_PROTO_SPECS));

const SHOULDER_FRAC = 0.90;   // buildPlayer: shoulderY = hipY + height × 0.90
const HIP_PIVOT_ABOVE_BELT = 0.03;   // buildPlayer: 股関節 = hipY + 0.03 - hipJointDrop
const round4 = v => Math.round(v * 1e4) / 1e4;

/** 基礎職の行 + 案 → BUILD 互換の行(新しいオブジェクト。base は変えない) */
export function makeBodyProtoRow(base, spec){
  if(!base || !spec) throw new Error('makeBodyProtoRow: base and spec are required');
  const S = base.stature;
  const k = S / 2.54;                       // 身長 2.54 基準の m の値を職の身長へ合わせる
  const headR = S / (2 * spec.heads);
  const hairR = headR * (base.hairR / base.headR);
  const headGap = headR + spec.neckVis * k;
  const crotch = S * spec.crotchFrac;
  const joint = crotch + spec.jointAboveCrotch * k;
  const drop = spec.hipJointDrop * k;
  const legLen = joint - HIP_PIVOT_ABOVE_BELT;
  const thighLen = legLen * spec.thighShare;
  const calfLen = legLen - thighLen;
  const hipY = legLen + drop;
  const height = S - hipY - headGap - headR;
  const pelvisH = S * spec.pelvisHFrac;
  // 骨盤の下端を股下に合わせる(pelvis.position.y = hipY - pelvisDrop、高さ pelvisH の中心)
  const pelvisDrop = hipY - crotch - pelvisH / 2;
  const shoulderY = hipY + height * SHOULDER_FRAC;
  const armLen = shoulderY - (crotch + spec.wristAboveCrotch * k);
  const upperLen = armLen * spec.upperShare;
  const foreLen = armLen - upperLen;
  const row = Object.assign({}, base, {
    headR, hairR, headGap, height, hipY, thighLen, calfLen, upperLen, foreLen,
    chest: base.chest * spec.chestMul,
    shoulderOut: base.shoulderOut * spec.shoulderOutMul,
    hipR: base.hipR * spec.hipRMul,
    pelvisH, pelvisDrop,
    thigh: base.thigh * spec.thighMul,
    calf: base.calf * spec.calfMul,
    upper: base.upper * spec.upperMul,
    forearm: base.forearm * spec.forearmMul,
    neck: base.neck * spec.neckMul,
    hipJointDrop: drop,
    torsoDepthMul: spec.chestDepthMul,
  });
  // 脚の付け根が骨盤の内側に収まる(checkBuild の条件)。はみ出すなら足の開きを詰める
  const maxStance = row.hipR * 1.10 - row.thigh;
  if(row.stanceW > maxStance) row.stanceW = maxStance;
  for(const key of Object.keys(row)) if(typeof row[key] === 'number') row[key] = round4(row[key]);
  // 丸めの後で式をちょうど満たすよう、従属する値を計算し直す
  row.calfLen = round4(row.hipY - row.hipJointDrop - row.thighLen);
  row.height = round4(row.stature - row.hipY - row.headGap - row.headR);
  return row;
}

/** checkBuild(06-player-enemy.js)と同じ条件。破れている項目の配列(空 = 整合) */
export function bodyRowProblems(B){
  const EPS = 0.001, bad = [];
  const drop = B.hipJointDrop || 0;
  if(Math.abs(B.hipY - drop - (B.thighLen + B.calfLen)) > EPS) bad.push('hipY - hipJointDrop != thighLen + calfLen');
  if(Math.abs(B.stature - (B.hipY + B.height + B.headGap + B.headR)) > EPS) bad.push('stature != hipY + height + headGap + headR');
  if(!(B.headGap - B.headR > 0)) bad.push('neck hidden (headGap <= headR)');
  if(B.stanceW + B.thigh > B.hipR * 1.10 + EPS) bad.push('leg root outside pelvis (stanceW + thigh > hipR*1.10)');
  return bad;
}

/** 体型の読み取り(ラベル・比較表・テスト用)。長さは m、割合は身長に対する値 */
export function bodyMetrics(B){
  const S = B.stature;
  const drop = B.hipJointDrop || 0;
  const crotch = B.hipY - B.pelvisDrop - B.pelvisH / 2;   // 骨盤の下端 = 見える股下
  const hipJoint = B.hipY + HIP_PIVOT_ABOVE_BELT - drop;
  const shoulderY = B.hipY + B.height * SHOULDER_FRAC;
  const chin = S - 2 * B.headR;
  return {
    heads: S / (2 * B.headR),
    stature: S,
    headR: B.headR,
    crotch, crotchFrac: crotch / S,
    hipJoint, hipJointFrac: hipJoint / S,
    hipJointBelowBelt: drop - HIP_PIVOT_ABOVE_BELT,   // + = ベルトより下(新しい骨格)、- = ベルトより上(現行)
    torsoVisFrac: (chin - crotch) / S,                // 顎から股下まで(首・胴・骨盤)
    legHeads: crotch / (2 * B.headR),
    shoulderY,
    wristY: shoulderY - B.upperLen - B.foreLen,
    shoulderHalfWidth: B.chest * 1.15 + B.shoulderOut,
  };
}

/* 比較に使う姿勢。ゲームのクリップ(05-rendering-rig.js の CLIPS)から機械的に選ぶ(新しい攻撃モーションは作らない)。
   clips = { 名前: フレームの配列 }。dur などフレームの配列でないものは無視する。
   alt* (サブ武器)・ult は除く ―― その職の基本の武器の動きで比べる */
export function pickProtoPoseFrames(clips){
  const best = { lunge:null, twist:null, jump:null };
  const score = { lunge:-1, twist:-1, jump:-1 };
  for(const name of Object.keys(clips || {})){
    if(/^alt/i.test(name) || /^ult/i.test(name)) continue;
    const frames = clips[name];
    if(!Array.isArray(frames)) continue;
    frames.forEach((f, i)=>{
      if(!f || typeof f !== 'object') return;
      const split = (typeof f.hipL === 'number' && typeof f.hipR === 'number') ? Math.abs(f.hipL - f.hipR) : 0;
      const lunge = split + (f.push || 0) * 0.5;
      const twist = Array.isArray(f.waist) ? Math.abs(f.waist[1]) : 0;
      const jump = f.lift || 0;
      if(lunge > score.lunge){ score.lunge = lunge; best.lunge = { clip:name, index:i }; }
      if(twist > score.twist){ score.twist = twist; best.twist = { clip:name, index:i }; }
      if(jump > score.jump){ score.jump = jump; best.jump = { clip:name, index:i }; }
    });
  }
  if(score.jump <= 0) best.jump = null;   // 跳ぶクリップが無い職: 呼び出し側が着地の姿勢を作る
  return best;
}
