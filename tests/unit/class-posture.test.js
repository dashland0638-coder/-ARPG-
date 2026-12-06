// CHARACTER-MOTION-REBUILD-002: 職業別の重心・姿勢(探索では自然に立つ・構えで職の低さが戻る・戦闘態勢の走りで上体が反らない)
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOB_POSTURE_BIAS, JOB_POSTURE_RELAX_KEEP, jobPostureBias, jobPostureBiasAt, withJobPostureBias, idleProfile } from '../../src/core/combat-stance.js';
import { buildRelaxedIdleTarget } from '../../src/core/relaxed-idle.js';
import { COMBAT_RUN, applyCombatRun } from '../../src/core/foot-gait.js';

const near = (a, b, e = 1e-12) => Math.abs(a - b) < e;

test('恒久の姿勢: 構え(1)では全部、探索(0)では前傾を残して膝・沈みをほぼ外す。間は単調', () => {
  const full = jobPostureBias('berserker');
  const at1 = jobPostureBiasAt('berserker', 1), at0 = jobPostureBiasAt('berserker', 0);
  for (const k of ['waistPitch', 'knee', 'bodyY']) assert.ok(near(at1[k], full[k]), k);
  assert.ok(at0.waistPitch > 0 && at0.waistPitch < full.waistPitch, '探索でも前傾は残る(飛びかかりそうなシルエット)');
  assert.ok(Math.abs(at0.knee) <= Math.abs(full.knee) * 0.2, '探索では膝をほぼ伸ばす');
  assert.ok(Math.abs(at0.bodyY) <= Math.abs(full.bodyY) * 0.2, '探索では沈まない');
  let prev = -1;
  for (let w = 0; w <= 1.0001; w += 0.1) { const v = jobPostureBiasAt('berserker', w).knee; assert.ok(v >= prev - 1e-12); prev = v; }
  // 表に無い職は今までどおり(常に全部 = 0)
  assert.deepEqual(jobPostureBiasAt('battleKnight', 0), jobPostureBias('battleKnight'));
  assert.ok(Object.keys(JOB_POSTURE_RELAX_KEEP).every(j => JOB_POSTURE_BIAS[j]));
});

test('探索の待機の目標は、構えの目標より膝のバイアスが小さい(バーサーカー)。前傾は残る', () => {
  const ST = { waist: [0.05, 0.1, 0], shL: [-0.5, 0, 0.3], shR: [-0.3, 0, -0.2], elL: -0.6, elR: -0.6, kneeL: 0.1, kneeR: 0.05, hipL: 0, hipR: 0 };
  const prof = idleProfile('rogue', 'berserker');
  const rel = buildRelaxedIdleTarget(ST, prof, 0, 1, 'berserker').target;
  const plain = buildRelaxedIdleTarget(ST, prof, 0, 1, null).target;
  const cmb = withJobPostureBias(plain, 'berserker');
  assert.ok(rel.kneeL - plain.kneeL < cmb.kneeL - plain.kneeL, '探索の膝は構えより伸びる');
  assert.ok(rel.waist[0] > plain.waist[0], '前傾は残る');
});

test('構えの沈み: 鷹の目は弓師より高く(沈みが小さい)、戦騎士は剣士以下、バーサーカーは盗賊より低く構える(従来の順序)', () => {
  assert.ok(idleProfile('archer', 'hawkEye').crouch < idleProfile('archer', null).crouch);
  assert.ok(idleProfile('warrior', 'battleKnight').crouch <= idleProfile('warrior', null).crouch);
  assert.ok(idleProfile('rogue', 'berserker').crouch > idleProfile('rogue', null).crouch);
});

test('戦闘態勢の走り: 盗賊・バーサーカー以外は胴に前傾(runLean)を足す。止まれば足さない', () => {
  const pose = { waist: [0.02, 0, 0], shL: [-0.4, 0, 0], shR: [-0.2, 0, 0], drop: 0.03 };
  for (const [job, cr] of Object.entries(COMBAT_RUN)) {
    if (!cr) continue;
    if (job === 'berserker') { assert.ok(!cr.runLean, 'バーサーカーは恒久の前傾がある'); continue; }
    assert.ok(cr.runLean > 0 && cr.runLean <= 0.1, job);
    const run = applyCombatRun(pose, cr, 1, 1, 0);
    assert.ok(near(run.waist[0], pose.waist[0] + cr.runLean), job);
    assert.equal(applyCombatRun(pose, cr, 0, 1, 0), pose, job + ': 止まっている間は構えのまま');
  }
  assert.equal(COMBAT_RUN.rogue, null, '盗賊は今のまま');
});

import { createHipSpreadMemory, easeHipSpreadSwitch, HIP_SPREAD_RATE } from '../../src/core/combat-stance.js';
test('股関節の開き: 切り替わりの跳びだけを時間で消し、その後は姿勢の値そのまま。持たない姿勢はそのまま', () => {
  const stance = { hipLz: -0.12, hipRz: 0.12, kneeL: 0.1 };
  const clip = { hipLz: -0.02, hipRz: 0.02, kneeL: 0.3 };
  const m = createHipSpreadMemory();
  // 前のフレームに誰も書いていなければ(探索・回避の後)今までどおりそのまま当てる
  let s = easeHipSpreadSwitch(stance, m, 'stance', false, 0, 0, 1 / 60);
  assert.equal(s, stance);
  s = easeHipSpreadSwitch(stance, m, 'stance', false, -0.12, 0.12, 1 / 60);
  assert.equal(s, stance, '跳びが無ければ同じ物を返す');
  // 構え → クリップ: 初めのフレームは構えの値のまま、あとは寄っていく
  let l = -0.12, r = 0.12;
  s = easeHipSpreadSwitch(clip, m, 'clip:basic', false, l, r, 1 / 60);
  assert.ok(Math.abs(s.hipLz + 0.12) < 1e-9 && s.kneeL === 0.3);
  let maxStep = 0;
  for (let i = 0; i < 60; i++) { const n = easeHipSpreadSwitch(clip, m, 'clip:basic', false, l, r, 1 / 60); maxStep = Math.max(maxStep, Math.abs(n.hipLz - l)); l = n.hipLz; r = n.hipRz; }
  assert.ok(Math.abs(l + 0.02) < 1e-3 && Math.abs(r - 0.02) < 1e-3, '1 秒でクリップの値に着く');
  assert.ok(maxStep < 0.1 * 0.25, `1 フレームの変化 ${maxStep}`);
  // クリップの値が動けば、跳びが消えた後はその動きそのまま
  const moved = { hipLz: -0.05, hipRz: 0.05 };
  assert.equal(easeHipSpreadSwitch(moved, m, 'clip:basic', false, l, r, 1 / 60), moved);
  // 同じクリップを始めから再生し直したら、そこでも跳ばない
  s = easeHipSpreadSwitch(stance, m, 'clip:basic', true, -0.05, 0.05, 1 / 60);
  assert.ok(Math.abs(s.hipLz + 0.05) < 1e-9);
  const noSpread = { kneeL: 0.2 };
  assert.equal(easeHipSpreadSwitch(noSpread, createHipSpreadMemory(), 'x', false, 0.1, -0.1, 1 / 60), noSpread);
  // fps に依らない
  const run = (fps) => { const mm = createHipSpreadMemory(); easeHipSpreadSwitch(stance, mm, 's', false, 0, 0, 1 / fps); easeHipSpreadSwitch(clip, mm, 'a', false, -0.12, 0.12, 1 / fps); let v; for (let i = 0; i < fps / 2; i++) v = easeHipSpreadSwitch(clip, mm, 'a', false, 0, 0, 1 / fps).hipLz; return v; };
  assert.ok(Math.abs(run(30) - run(60)) < 1e-9);
  assert.ok(HIP_SPREAD_RATE > 5 && HIP_SPREAD_RATE < 30);
});
