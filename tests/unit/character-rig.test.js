// CHARACTER-PIPELINE-001(DEC-055)の単体テスト: 共通骨格 SF-Humanoid-L1(src/core/character-rig.js)が、
// buildPlayer() の組み立ての式(ピボットの位置)と一致し続けることを確かめる。骨の位置がずれると、GLB の骨を
// ピボットの差分で動かす方式(render/character-glb.js)で衣装が体からずれる。Run with `npm run test:unit`。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RIG_ID, RIG_BONES, RIG_BONE_NAMES, RIG_DEFORM_BONES, LEGACY_RIG_CONSTANTS,
  rigRestPositions, rigLocalOffsets, rigSpecFor, checkRigJoints, RIG_SPEC_KEYS,
} from '../../src/core/character-rig.js';
import { makeBodyStandardRow, BODY_CLASS_KEYS } from '../../src/core/body-proportion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = f => fs.readFileSync(path.join(root, f), 'utf8');
const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

test('骨の階層: 16 本、親は先に並ぶ、レガシーのピボット名は buildPlayer の playerMixerParts と同じ', () => {
  assert.equal(RIG_ID, 'SF-Humanoid-L1');
  assert.equal(RIG_BONES.length, 16);
  const seen = new Set();
  for (const b of RIG_BONES) {
    if (b.parent) assert.ok(seen.has(b.parent), `${b.name} の親 ${b.parent} が先に並ぶ`);
    seen.add(b.name);
  }
  const legacy = Object.fromEntries(RIG_BONES.filter(b => b.legacy).map(b => [b.name, b.legacy]));
  assert.deepEqual(legacy, {
    hipL: 'legL', kneeL: 'kneeL', ankleL: 'ankleL', hipR: 'legR', kneeR: 'kneeR', ankleR: 'ankleR',
    waist: 'waist', shoulderL: 'armL', elbowL: 'elbowL', shoulderR: 'armR', elbowR: 'elbowR',
    head: 'headLookPivot', eyes: 'eyePivot',
  });
  // 06-player-enemy.js で playerMixerParts.<名前> として公開されている
  const s06 = src('src/legacy/parts/06-player-enemy.js');
  for (const k of Object.values(legacy)) {
    assert.ok(new RegExp(`playerMixerParts\\.${k}\\s*=|playerMixerParts\\s*,\\s*\\{[^}]*\\b${k}\\b|\\b${k}\\s*[,}]`).test(s06), `${k} が buildPlayer にある`);
  }
  // 手のソケットは変形しない(武器はレガシーの武器の枠が持つ)
  assert.ok(!RIG_DEFORM_BONES.includes('handL') && !RIG_DEFORM_BONES.includes('handR'));
  assert.equal(RIG_BONE_NAMES.length, 16);
});

test('式の定数が buildPlayer() の書き方と一致する(06-player-enemy.js のソースを読む)', () => {
  const s06 = src('src/legacy/parts/06-player-enemy.js');
  assert.match(s06, /return B\.hipY \+ 0\.03 - \(B\.hipJointDrop \|\| 0\);/, 'hipJointY = hipY + 0.03 − hipJointDrop');
  assert.equal(LEGACY_RIG_CONSTANTS.HIP_JOINT_LIFT, 0.03);
  assert.match(s06, /const ANKLE_PIVOT_Y = 0\.08;/);
  assert.equal(LEGACY_RIG_CONSTANTS.ANKLE_PIVOT_Y, 0.08);
  assert.match(s06, /HAND_Y = -\(FA \+ 0\.02\)/);
  assert.equal(LEGACY_RIG_CONSTANTS.HAND_EXTRA, 0.02);
  assert.match(s06, /const shoulderY = HIP_Y \+ bodyH\*\(B\.shoulderFrac \|\| 0\.90\);/);
  assert.equal(LEGACY_RIG_CONSTANTS.SHOULDER_Y_MUL, 0.90);
});

test('剣士の休めの位置: ゲームで測ったピボットの位置(root 基準)と一致する', () => {
  const P = rigRestPositions(makeBodyStandardRow('warrior'));
  // 実測(Playwright で playerMixerParts の matrixWorld を読んだ値。.ai/reports/CHARACTER-PIPELINE-001-analysis.md)
  const live = {
    hipL: [-0.11, 1.1572, 0], kneeL: [-0.11, 0.5823, 0], ankleL: [-0.11, 0.08, 0],
    waist: [0, 1.3272, 0], shoulderL: [-0.3, 1.9255, 0], elbowL: [-0.3, 1.5078, 0], handL: [-0.3, 1.1022, 0],
    head: [0, 2.286, 0], eyes: [0, 2.286, 0],
  };
  for (const [k, v] of Object.entries(live)) {
    for (let i = 0; i < 3; i++) assert.ok(near(P[k][i], v[i], 2e-3), `${k}[${i}] ${P[k][i]} ≈ ${v[i]}`);
  }
  // 左右対称
  for (const [l, r] of [['hipL', 'hipR'], ['shoulderL', 'shoulderR'], ['handL', 'handR']]) {
    assert.ok(near(P[l][0], -P[r][0]) && near(P[l][1], P[r][1]));
  }
  // 5 頭身(背丈 / 頭の直径)
  const B = makeBodyStandardRow('warrior');
  assert.ok(near(B.stature / (2 * B.headR), 5, 0.01), '5 頭身');
});

test('親からの相対位置の和が休めの位置に戻る / 4 職すべてで作れる', () => {
  for (const k of BODY_CLASS_KEYS) {
    const B = makeBodyStandardRow(k);
    const P = rigRestPositions(B), L = rigLocalOffsets(B);
    for (const b of RIG_BONES) {
      const acc = [0, 0, 0];
      for (let n = b; n; n = RIG_BONES.find(x => x.name === n.parent)) for (let i = 0; i < 3; i++) acc[i] += L[n.name][i];
      for (let i = 0; i < 3; i++) assert.ok(near(acc[i], P[b.name][i]), `${k}.${b.name}`);
    }
    assert.ok(P.kneeL[1] > P.ankleL[1] && P.hipL[1] > P.kneeL[1] && P.head[1] > P.shoulderL[1], `${k}: 上下の順`);
  }
  assert.throws(() => rigSpecFor('nope'));
});

test('Blender 用の骨格仕様(tools/blender/specs/rig_*.json)が今の式から作り直されている', () => {
  for (const k of RIG_SPEC_KEYS) {
    const file = path.join(root, 'tools/blender/specs', `rig_${k}.json`);
    assert.ok(fs.existsSync(file), `${k} の仕様がある(node tools/character-pipeline/export-rig-spec.mjs)`);
    const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(disk, JSON.parse(JSON.stringify(rigSpecFor(k))), `${k}: 体格を変えたら仕様を書き出し直して GLB を作り直す`);
  }
});

test('checkRigJoints: 足りない骨・余分な骨を見つける', () => {
  assert.equal(checkRigJoints(RIG_BONE_NAMES.slice()).ok, true);
  assert.equal(checkRigJoints(RIG_DEFORM_BONES.slice()).ok, true, 'ソケットは無くてもよい');
  const r = checkRigJoints(RIG_BONE_NAMES.filter(n => n !== 'kneeL').concat(['tail']));
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, ['kneeL']);
  assert.deepEqual(r.extra, ['tail']);
});
