/* CHARACTER-BODY-001: 4 職共通の体型・骨格の基準(Phase 2、5.0 頭身)と、体型の比較(Phase 1、?dev=1 の顔確認モード)。

   Phase 2(Human Gate 2 の決定: 5.0 頭身・股下 43% を初期基準、4 職共通、影の旅人は対象外):
     ゲームの BUILD(05-rendering-rig.js)の 4 職の行は makeBodyStandardRow(職) の値を書き写したもの
     (tests/unit/body-proportion.test.js が一致を確かめる)。作り方は「旧 4.75 頭身の行(BODY_LEGACY_475)」+
     「共通の基準(BODY_PROTO_SPECS['5.0'])」+「職の個性 = 旧の行での剣士との差(股下の割合・腕の長さの割合・幅・太さ)」。
     職ごとの身長・動きの係数(歩幅・腕の振り等)は旧の行のまま。
   Phase 1(比較): 旧 4.75 / 4.5 / 5.0(採用)/ 5.5 を顔確認モードで並べる。比較の行は組み立ての間だけ
     BUILD[職] を差し替えて戻す(影の旅人の BUILD.wanderer は対象にしない)。

   現行の体型の問題(Phase 0、.ai/reports/CHARACTER-BODY-001-analysis.md):
     股関節のピボットがベルトの線の 3cm 上(hipY + 0.03)にあり、骨盤のメッシュ(pelvisDrop 0.27・pelvisH 0.30)が
     ベルトから 0.42 下まで垂れて太腿の上(股関節から 0.45)を覆う。見える股下は身長の約 30%、胴 + 骨盤が約 48% に見える(胴長)。
   案の行は次の 2 つの新しい値で、股関節を骨盤の中(ベルトより下)へ下ろす:
     hipJointDrop  … ベルトから股関節のピボットまでの下げ幅(m)。既存の行には無く、無い = 0(今と同じ)
     torsoDepthMul … 胴のメッシュの奥行きの倍率。無い = 1(今と同じ)
   checkBuild の式: hipY - hipJointDrop = thighLen + calfLen、stature = hipY + height + headGap + headR。

   身長(stature)は基礎職の行のまま(ゲームの世界・カメラ・会話の画角の縮尺を変えない)。頭身は頭の大きさで決める:
     headR = stature / (2 × heads)。頭の形(案2)・目(T-1)は大きさが変わるだけで形は変えない。 */

/* 旧 4.75 頭身の行(CHARACTER-VIS-002 T-1 / DEC-036 の値、2026-11-29 までの BUILD)。Phase 2 の行の出発点と、
   顔確認モードの「旧 4.75」の比較だけに使う。ゲームの組み立ては読まない */
export const BODY_LEGACY_475 = Object.freeze({
  warrior: Object.freeze({
    stature:2.54, headR:0.2674, hairR:0.2879, headGap:0.3034,
    height:0.7853, hipY:1.1840, thighLen:0.6068, calfLen:0.5772,
    upperLen:0.42, foreLen:0.40,
    chest:0.24, shoulderOut:0.060, hipR:0.20, pelvisH:0.30, pelvisDrop:0.27,
    stanceW:0.110, thigh:0.095, calf:0.075, upper:0.070, forearm:0.058, neck:0.065,
    strideAmp:1.00, armSwing:1.00, hipSway:0.55, shoulderRoll:1.15,
    bobAmp:1.05, kneeLift:1.00, idleShift:0.7,
  }),
  mage: Object.freeze({
    stature:2.40, headR:0.2526, hairR:0.2721, headGap:0.2926,
    height:0.7299, hipY:1.1248, thighLen:0.5772, calfLen:0.5476,
    upperLen:0.41, foreLen:0.38,
    chest:0.20, shoulderOut:0.045, hipR:0.19, pelvisH:0.27, pelvisDrop:0.24,
    stanceW:0.095, thigh:0.085, calf:0.066, upper:0.058, forearm:0.050, neck:0.056,
    strideAmp:0.93, armSwing:1.18, hipSway:1.45, shoulderRoll:0.80,
    bobAmp:0.92, kneeLift:1.12, idleShift:1.35,
  }),
  archer: Object.freeze({
    stature:2.40, headR:0.2526, hairR:0.2721, headGap:0.2926,
    height:0.6999, hipY:1.1548, thighLen:0.5922, calfLen:0.5626,
    upperLen:0.41, foreLen:0.38,
    chest:0.21, shoulderOut:0.050, hipR:0.19, pelvisH:0.27, pelvisDrop:0.24,
    stanceW:0.100, thigh:0.088, calf:0.068, upper:0.060, forearm:0.052, neck:0.056,
    strideAmp:0.93, armSwing:1.18, hipSway:1.45, shoulderRoll:0.80,
    bobAmp:0.92, kneeLift:1.12, idleShift:1.35,
  }),
  rogue: Object.freeze({
    stature:2.42, headR:0.2547, hairR:0.2742, headGap:0.2927,
    height:0.7478, hipY:1.1248, thighLen:0.5772, calfLen:0.5476,
    upperLen:0.40, foreLen:0.38,
    chest:0.215, shoulderOut:0.045, hipR:0.185, pelvisH:0.28, pelvisDrop:0.25,
    stanceW:0.100, thigh:0.085, calf:0.066, upper:0.060, forearm:0.052, neck:0.058,
    strideAmp:1.00, armSwing:1.00, hipSway:0.55, shoulderRoll:1.15,
    bobAmp:1.05, kneeLift:1.00, idleShift:0.7,
  }),
});
export const BODY_CLASS_KEYS = Object.freeze(['warrior', 'mage', 'archer', 'rogue']);
/** 採用した頭身(Human Gate 2、2026-11-29) */
export const BODY_STANDARD_KEY = '5.0';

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

const SHOULDER_FRAC = 0.90;   // buildPlayer: shoulderY = hipY + height × (B.shoulderFrac || 0.90)
const shoulderFracOf = B => B.shoulderFrac || SHOULDER_FRAC;
const HIP_PIVOT_ABOVE_BELT = 0.03;   // buildPlayer: 股関節 = hipY + 0.03 - hipJointDrop
const round4 = v => Math.round(v * 1e4) / 1e4;

const legacyCrotchFrac = B => (B.hipY - B.pelvisDrop - B.pelvisH / 2) / B.stature;
const legacyArmFrac = B => (B.upperLen + B.foreLen) / B.stature;

/** 基礎職の行 + 案 → BUILD 互換の行(新しいオブジェクト。base は変えない)。
    ref(旧の剣士の行)を渡すと、職の個性(旧の行での剣士との差: 股下の割合・腕の長さの割合)を保つ。
    ref = base(剣士)では差が 0 なので、渡さない時と同じ値 */
export function makeBodyProtoRow(base, spec, ref){
  if(!base || !spec) throw new Error('makeBodyProtoRow: base and spec are required');
  const S = base.stature;
  const k = S / 2.54;                       // 身長 2.54 基準の m の値を職の身長へ合わせる
  const headR = S / (2 * spec.heads);
  const hairR = headR * (base.hairR / base.headR);
  const headGap = headR + spec.neckVis * k;
  const crotch = S * (spec.crotchFrac + (ref ? legacyCrotchFrac(base) - legacyCrotchFrac(ref) : 0));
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
  // 腕: 案の手首の高さで決めた長さ。ref があれば、剣士(ref)の案の行の腕の割合 × 職の腕の割合の比(旧の行での剣士との比)
  let armLen = shoulderY - (crotch + spec.wristAboveCrotch * k);
  if(ref){
    const refRow = makeBodyProtoRow(ref, spec);
    armLen = S * ((refRow.upperLen + refRow.foreLen) / refRow.stature) * (legacyArmFrac(base) / legacyArmFrac(ref));
  }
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

/** Phase 2 の 4 職の行(5.0 頭身の共通基準 + 職の個性)。BUILD の 4 職の行はこの値の写し */
export function makeBodyStandardRow(classKey){
  const base = BODY_LEGACY_475[classKey];
  if(!base) throw new Error(`makeBodyStandardRow: unknown class ${classKey}`);
  return makeBodyProtoRow(base, BODY_PROTO_SPECS[BODY_STANDARD_KEY], BODY_LEGACY_475.warrior);
}

/* CHARACTER-REBUILD-004-C K1(DEC-058 / DEC-059 E-10 = A): 剣士の設定画(swordsman-sheet-3.png)の体を測った値。
   枠 B(足の裏 0、髪の塊の上端 = 2.64 m)、m。tools/blender/rebuild/sheet_body.py の出力
   (.ai/reports/img/CHARACTER-REBUILD-004/sheet-body.json の drawn.row_inputs)の写し。単体テストが一致を確かめる。
   頭頂・頭蓋・顎の定義は .ai/reports/CHARACTER-REBUILD-004-C-body-skeleton-plan.md §2 */
export const SWORDSMAN_SHEET_BODY = Object.freeze({
  stature_skull_top: 2.6017,
  headR: 0.1947,
  hairR: 0.233,
  chin: 2.2124,
  collar: 2.1088,
  belt_hipY: 1.5727,
  shoulder_joint: 2.0015,
  elbow: 1.5642,
  wrist: 1.3028,
  hip_joint: 1.2844,
  crotch: 1.2168,
  knee: 0.7871,
  chest_half: 0.1928,
  shoulder_joint_x: 0.2711,
  upper_r: 0.0542,
  forearm_r: 0.0542,
  neck_r: 0.0602,
  pelvis_half_visible: 0.3012,
  thigh_r: 0.1205,
  calf_r: 0.0964,
  stanceW: 0.1687,
});

/** 剣士の設定画の体の行(BUILD 互換)。動きの係数などは今の剣士の行(5.0 頭身)のまま、体の寸法だけを設定画にする。
    BUILD.warrior はまだこれにしない(K8: 新しい GLB の出荷と同じ変更で切り替える)。?dev=1&body=sheet で使う(K2) */
export function makeSwordsmanSheetRow(){ return makeSheetRow('warrior', SWORDSMAN_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 盗賊: 設定画(メイン 9 人の図の盗賊)から測った体。頭と身長の比は剣士とほぼ同じで、肩幅が狭く、肩の位置が
   少し高い。脚・骨盤・頭の高さは剣士の測定値のまま(絵の靴底〜顎の比が一致する)。腕の長さは剣士と同じ */
export const ROGUE_SHEET_BODY = Object.freeze(Object.assign({}, SWORDSMAN_SHEET_BODY, {
  shoulder_joint: 2.0265, elbow: 1.5892, wrist: 1.3278,
  shoulder_joint_x: 0.2050, chest_half: 0.1600, upper_r: 0.0470, forearm_r: 0.0470,
}));
export function makeRogueSheetRow(){ return makeSheetRow('rogue', ROGUE_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 弓師: 設定画(メイン 9 人の図の弓師)から測った体。靴底〜顎・膝・股下・ベルトの高さの比は剣士の測定値と一致する。
   上半身が軽く、肩と胸の幅だけが剣士より狭い(絵の肩掛けの下の腕の付け根) */
export const ARCHER_SHEET_BODY = Object.freeze(Object.assign({}, SWORDSMAN_SHEET_BODY, {
  shoulder_joint_x: 0.2350, chest_half: 0.1740, upper_r: 0.0490, forearm_r: 0.0480,
}));
export function makeArcherSheetRow(){ return makeSheetRow('archer', ARCHER_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 魔法使い: 設定画(メイン 9 人の図の魔法使い)の靴底〜顎・ベルト・膝の高さの比は剣士の測定値と一致する。
   細い上体に広い袖の外套を羽織るので、肩と胸の幅は弓師と同じにする(絵の外套の下の腕の付け根) */
export const MAGE_SHEET_BODY = Object.freeze(Object.assign({}, ARCHER_SHEET_BODY));
export function makeMageSheetRow(){ return makeSheetRow('mage', MAGE_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 戦騎士(剣士の上位職): 設定画(メイン 9 人の図の聖戦士)の靴底〜顎・ベルト・膝・肩の比は剣士の測定値と一致する。
   大きく見えるのは外套と肩当てなので、骨格は剣士と同じにする */
export const WARKNIGHT_SHEET_BODY = Object.freeze(Object.assign({}, SWORDSMAN_SHEET_BODY));
export function makeWarknightSheetRow(){ return makeSheetRow('warrior', WARKNIGHT_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 鷹の目(弓師の上位職): 設定画(メイン 9 人の図の鷹の目)の靴底〜顎・ベルト・膝・肩の比は弓師の測定値と一致する */
export const HAWKEYE_SHEET_BODY = Object.freeze(Object.assign({}, ARCHER_SHEET_BODY));
export function makeHawkeyeSheetRow(){ return makeSheetRow('archer', HAWKEYE_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 魔導士(魔法使いの上位職): 設定画(メイン 9 人の図の魔導士)の靴底〜顎・ベルト・肩の比は魔法使いの測定値と一致する */
export const ARCHMAGE_SHEET_BODY = Object.freeze(Object.assign({}, MAGE_SHEET_BODY));
export function makeArchmageSheetRow(){ return makeSheetRow('mage', ARCHMAGE_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT バーサーカー(盗賊の上位職): 設定画(メイン 9 人の図の狂戦士)の靴底〜顎・ベルト・膝の高さの比は剣士の測定値と一致し、肩幅だけが広い */
export const BERSERKER_SHEET_BODY = Object.freeze(Object.assign({}, SWORDSMAN_SHEET_BODY, { shoulder_joint_x: 0.3050 }));
export function makeBerserkerSheetRow(){ return makeSheetRow('rogue', BERSERKER_SHEET_BODY); }

/* CHARACTER-REBUILD-NEXT 影の旅人: 設定画(メイン 9 人の図の影の旅人)の靴底〜顎・ベルト・膝・肩の比は剣士の測定値と一致する。BUILD.wanderer(今までの姿)は変えない */
export const WANDERER_SHEET_BODY = Object.freeze(Object.assign({}, SWORDSMAN_SHEET_BODY));
export function makeWandererSheetRow(){ return makeSheetRow('warrior', WANDERER_SHEET_BODY); }

/** 設定画の体で組む職 → 行(?dev=1&body=sheet)。無い職は null(今の BUILD のまま) */
export function makeSheetRowFor(classKey){
  return classKey === 'warrior' ? makeSwordsmanSheetRow() : classKey === 'wanderer' ? makeWandererSheetRow() : classKey === 'rogue' ? makeRogueSheetRow() : classKey === 'archer' ? makeArcherSheetRow() : classKey === 'mage' ? makeMageSheetRow() : classKey === 'warknight' ? makeWarknightSheetRow() : classKey === 'hawkeye' ? makeHawkeyeSheetRow() : classKey === 'archmage' ? makeArchmageSheetRow() : classKey === 'berserker' ? makeBerserkerSheetRow() : null;
}

function makeSheetRow(classKey, D){
  const base = makeBodyStandardRow(classKey);
  const hipY = D.belt_hipY;
  const headY = D.stature_skull_top - D.headR;
  const height = D.collar - hipY;                       // 胴の上端 = 肩の上(襟)の目盛り
  const drop = hipY + HIP_PIVOT_ABOVE_BELT - D.hip_joint;
  const pelvisH = hipY - D.crotch;                      // 骨盤: ベルトから股下まで
  const row = Object.assign({}, base, {
    stature: D.stature_skull_top, headR: D.headR, hairR: D.hairR,
    headGap: headY - D.collar, height, hipY,
    shoulderFrac: (D.shoulder_joint - hipY) / height,
    hipJointDrop: drop,
    thighLen: D.hip_joint - D.knee,
    upperLen: D.shoulder_joint - D.elbow,
    foreLen: D.elbow - D.wrist,
    chest: D.chest_half, shoulderOut: D.shoulder_joint_x - D.chest_half,
    hipR: D.pelvis_half_visible / 1.10,
    pelvisH, pelvisDrop: pelvisH / 2,
    thigh: D.thigh_r, calf: D.calf_r, upper: D.upper_r, forearm: D.forearm_r, neck: D.neck_r,
    stanceW: D.stanceW,
  });
  for(const key of Object.keys(row)) if(typeof row[key] === 'number') row[key] = round4(row[key]);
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
  const shoulderY = B.hipY + B.height * shoulderFracOf(B);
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
