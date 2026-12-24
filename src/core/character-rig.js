/* CHARACTER-PIPELINE-001: Blender で作るキャラクターの共通骨格「SF-Humanoid-L1」。

   方針(.ai/decisions/DEC-055-character-pipeline.md):
     既存のモーション(CLIPS・applyPose・歩行の層・足首・視線のリグ)は、buildPlayer() が組む
     Group のピボット(legL / kneeL / ankleL / waist / armL / elbowL / headLookPivot / eyePivot …)を
     毎フレーム回して作られている。骨格を新しく作り直すとこれらを全部作り直すことになるので、
     **Blender の骨はこのピボットと 1 対 1 で、同じ位置に置く**。ゲームでは各骨がピボットの
     「休めの姿勢からの差分」をそのまま受け取る(src/render/character-glb.js)。
     → 旧モデルと新モデルが同じモーション・同じ判定・同じタイミングを共有する。

   座標: three.js のプレイヤーの root(player の Group)基準。+Y 上、+Z 前、+X はキャラクターの右。
         Blender へは (x, -z, y) で渡す(tools/blender/sfchar/coords.py)。

   ここは純粋関数だけ(three / state に依存しない)。骨の休めの位置は BUILD の行
   (core/body-proportion.js の makeBodyStandardRow = ゲームの BUILD と一致することを unit テストが確かめる)
   から、buildPlayer() と同じ式で出す。ゲーム内のピボットと一致することは tests/character-pipeline.spec.js が確かめる。 */
import { makeBodyStandardRow, makeSheetRowFor, BODY_CLASS_KEYS } from './body-proportion.js';

export const RIG_ID = 'SF-Humanoid-L1';
export const RIG_VERSION = 1;

/* buildPlayer() の定数(06-player-enemy.js)。変えたらここも変える(unit テストがソースと照合する) */
export const LEGACY_RIG_CONSTANTS = Object.freeze({
  HIP_JOINT_LIFT: 0.03,    // hipJointY(B) = hipY + 0.03 - hipJointDrop
  ANKLE_PIVOT_Y: 0.08,     // 足首のピボットの高さ(world)
  HAND_EXTRA: 0.02,        // HAND_Y = -(foreLen + 0.02)
  SHOULDER_Y_MUL: 0.90,    // shoulderY = hipY + height * (B.shoulderFrac || 0.90)(行ごとの値は K1、設定画の剣士)
});

/* 骨の一覧(親が先)。legacy = playerMixerParts のキー(null = ピボットを持たない。親の差分に付いて動く)。
   socket = 武器・装備を付けるための骨(変形には使わない) */
export const RIG_BONES = Object.freeze([
  { name: 'root',      parent: null,        legacy: null },
  { name: 'hipL',      parent: 'root',      legacy: 'legL' },
  { name: 'kneeL',     parent: 'hipL',      legacy: 'kneeL' },
  { name: 'ankleL',    parent: 'kneeL',     legacy: 'ankleL' },
  { name: 'hipR',      parent: 'root',      legacy: 'legR' },
  { name: 'kneeR',     parent: 'hipR',      legacy: 'kneeR' },
  { name: 'ankleR',    parent: 'kneeR',     legacy: 'ankleR' },
  { name: 'waist',     parent: 'root',      legacy: 'waist' },
  { name: 'shoulderL', parent: 'waist',     legacy: 'armL' },
  { name: 'elbowL',    parent: 'shoulderL', legacy: 'elbowL' },
  { name: 'handL',     parent: 'elbowL',    legacy: null, socket: true },
  { name: 'shoulderR', parent: 'waist',     legacy: 'armR' },
  { name: 'elbowR',    parent: 'shoulderR', legacy: 'elbowR' },
  { name: 'handR',     parent: 'elbowR',    legacy: null, socket: true },
  { name: 'head',      parent: 'waist',     legacy: 'headLookPivot' },
  { name: 'eyes',      parent: 'head',      legacy: 'eyePivot' },
]);

export const RIG_BONE_NAMES = Object.freeze(RIG_BONES.map(b => b.name));

/* CHARACTER-REBUILD-005 Phase C: 顔の骨(任意)。全職業共通、親は head。ピボットは持たず、表情(core/character-expression.js)が
   休めの位置からの差分で動かす。無い GLB はこれまで通り(表情は出ない) */
export const RIG_FACE_BONES = Object.freeze(['browL', 'browR', 'lidL', 'lidR', 'mouthL', 'mouthR', 'jaw']);

/* CHARACTER-REBUILD-NEXT: 任意の骨(胴の下半分・裾・袖・フード・鞘・髪)。ピボットは持たず、親の差分の上へ
   core/motion-next.js の揺れを足す。無い GLB はこれまで通り。位置は GLB の休めの位置を使う */
export const RIG_AUX_BONES = Object.freeze([
  { name: 'spine',   parent: 'root' },
  { name: 'clothFL', parent: 'hipL' },  { name: 'clothFR', parent: 'hipR' },
  { name: 'clothBL', parent: 'hipL' },  { name: 'clothBR', parent: 'hipR' },
  { name: 'capeL',   parent: 'shoulderL' }, { name: 'capeR', parent: 'shoulderR' },
  { name: 'hood',    parent: 'waist' }, { name: 'sheath', parent: 'root' },
  { name: 'hairF',   parent: 'head' },  { name: 'hairB',  parent: 'head' }, { name: 'ahoge', parent: 'head' },
]);
const RIG_AUX_NAMES = RIG_AUX_BONES.map(b => b.name);

/* 変形に使う骨(ソケット以外)。GLB の skin の joints はこの順で全部を含む */
export const RIG_DEFORM_BONES = Object.freeze(RIG_BONES.filter(b => !b.socket).map(b => b.name));

/* BUILD の行 → 各骨の休めの位置(root 基準、world と同じ向き)。buildPlayer() の式の写し:
     legL      (−stanceW, hipY + 0.03 − hipJointDrop, 0)   = hipJointY(B)
     kneeL     股 − thighLen
     ankleL    y = ANKLE_PIVOT_Y
     waist     (0, hipY, 0)
     armL      (−(chest + shoulderOut), hipY + height × (shoulderFrac || 0.90), 0)
     elbowL    肩 − upperLen
     hand      肘 − (foreLen + 0.02)
     head/eyes (0, hipY + height + headGap, 0)        */
export function rigRestPositions(B){
  const C = LEGACY_RIG_CONSTANTS;
  const hipJoint = B.hipY + C.HIP_JOINT_LIFT - (B.hipJointDrop || 0);
  const knee = hipJoint - B.thighLen;
  const shX = B.chest + B.shoulderOut;
  const shY = B.hipY + B.height * (B.shoulderFrac || C.SHOULDER_Y_MUL);
  const elY = shY - B.upperLen;
  const handY = elY - (B.foreLen + C.HAND_EXTRA);
  const headY = B.hipY + B.height + B.headGap;
  const P = {
    root: [0, 0, 0],
    hipL: [-B.stanceW, hipJoint, 0], kneeL: [-B.stanceW, knee, 0], ankleL: [-B.stanceW, C.ANKLE_PIVOT_Y, 0],
    hipR: [B.stanceW, hipJoint, 0],  kneeR: [B.stanceW, knee, 0],  ankleR: [B.stanceW, C.ANKLE_PIVOT_Y, 0],
    waist: [0, B.hipY, 0],
    shoulderL: [-shX, shY, 0], elbowL: [-shX, elY, 0], handL: [-shX, handY, 0],
    shoulderR: [shX, shY, 0],  elbowR: [shX, elY, 0],  handR: [shX, handY, 0],
    head: [0, headY, 0], eyes: [0, headY, 0],
  };
  return P;
}

/* 親の骨からの相対位置(legacy のピボットの position と同じ値になる) */
export function rigLocalOffsets(B){
  const P = rigRestPositions(B);
  const out = {};
  for(const b of RIG_BONES){
    const p = P[b.name], q = b.parent ? P[b.parent] : [0, 0, 0];
    out[b.name] = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  }
  return out;
}

/* Blender の制作用の骨格仕様(tools/blender が読む JSON)。体の寸法の目安(頭・胴・手足の太さ)も渡す ――
   衣装を体の寸法から作るため(体格の違う職へ横展開するときに式のまま使える) */
/* 仕様を書き出す体の一覧。*_sheet = 設定画の体(剣士・盗賊。CHARACTER-REBUILD-004-C K2。ゲームの BUILD.warrior は
   K8 まで今の行のまま。?dev=1&body=sheet と、新しい衣装の制作がこれを使う) */
export const RIG_SPEC_KEYS = Object.freeze([...BODY_CLASS_KEYS, 'warrior_sheet', 'rogue_sheet', 'archer_sheet', 'mage_sheet', 'warknight_sheet', 'hawkeye_sheet', 'archmage_sheet', 'berserker_sheet', 'wanderer_sheet']);

export function rigSpecFor(specKey){
  if(!RIG_SPEC_KEYS.includes(specKey)) throw new Error(`rigSpecFor: unknown class ${specKey}`);
  const sheet = specKey.endsWith('_sheet');
  const classKey = sheet ? specKey.slice(0, -6) : specKey;
  const B = sheet ? makeSheetRowFor(classKey) : makeBodyStandardRow(classKey);
  const P = rigRestPositions(B);
  return {
    rig: RIG_ID, version: RIG_VERSION, classKey, ...(sheet ? { body: 'sheet' } : {}),
    axes: 'three: +Y up, +Z forward, +X character right',
    bones: RIG_BONES.map(b => ({ name: b.name, parent: b.parent, legacy: b.legacy, socket: !!b.socket, head: P[b.name] })),
    build: B,
  };
}

/* CHARACTER-REBUILD-004-C K0: GLB の骨の休めの位置と、その体の行(BUILD)から出るピボットの休めの位置のずれ。
   ゲームは骨を毎フレームピボットへ置く(render/character-glb.js createPivotDriver)ので、ここがずれた GLB を付けると
   メッシュがずれの分だけ裂ける(体の行だけ変わって GLB が古い時など)。rest = { 骨の名前: [x, y, z] }(root 基準)。
   tol(m)を超える骨の一覧を返す(空 = 付けてよい)。rest に無い骨(GLB に無いソケットなど)は比べない */
export function rigRestMismatch(rest, B, tol = 0.01){
  const want = rigRestPositions(B);
  const bad = [];
  for(const b of RIG_BONES){
    const got = rest && rest[b.name];
    if(!got) continue;
    const w = want[b.name];
    const d = Math.hypot(got[0] - w[0], got[1] - w[1], got[2] - w[2]);
    if(d > tol) bad.push({ bone: b.name, got: got.map(v => Math.round(v * 1e4) / 1e4), want: w, d: Math.round(d * 1e4) / 1e4 });
  }
  return bad;
}

/* GLB の skin の joints 名の検査(unit テスト・ゲームの読み込みで使う)。足りない骨・余分な骨を返す */
export function checkRigJoints(jointNames){
  const have = new Set(jointNames);
  const missing = RIG_DEFORM_BONES.filter(n => !have.has(n));
  const extra = jointNames.filter(n => !RIG_BONE_NAMES.includes(n) && !RIG_FACE_BONES.includes(n) && !RIG_AUX_NAMES.includes(n));
  const face = RIG_FACE_BONES.filter(n => have.has(n));
  return { ok: missing.length === 0 && extra.length === 0, missing, extra, face };
}
