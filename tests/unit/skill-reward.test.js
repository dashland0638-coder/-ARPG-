// 上達の見返り(GXR-002-10)。量の順序と、続けて出し過ぎない決まり
import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILL_REWARD as R, PUNISH_REPEAT_SEC, LIGHT_MAX, LIGHT_WINDOW_SEC, hitRewardKind, canPayHit, admitLight } from '../../src/core/skill-reward.js';

test('ゲージ: 見切り・崩しは通常の一撃(+3)より多く、ボスの崩しが一番多い。撃破(+18)の代わりにはならない', () => {
  assert.ok(R.dodge.gauge > 6 && R.brace.gauge > 6);
  assert.ok(R.windup.gauge > R.recovery.gauge);
  assert.ok(R.break.gauge > R.dodge.gauge && R.break.gauge < 18);
  assert.ok(R.breakBoss.gauge > R.break.gauge && R.breakBoss.gauge < 40);
});

test('光の色は予兆(赤〜橙)と混ざらない: 緑と青も明るい', () => {
  for (const [k, r] of Object.entries(R)) {
    assert.ok(((r.color >> 8) & 255) >= 0xe0 && (r.color & 255) >= 0xb0, k);
  }
});

test('一撃の見返りは 1 つだけ。反撃 > 振りかぶり > 振り抜き直後', () => {
  assert.equal(hitRewardKind({ counterOpen: true, midWindup: true }), 'counter');
  assert.equal(hitRewardKind({ midWindup: true, postAttackRecovery: true }), 'windup');
  assert.equal(hitRewardKind({ postAttackRecovery: true }), 'recovery');
  assert.equal(hitRewardKind({}), null);
  assert.equal(hitRewardKind(), null);
});

test('同じ敵の隙へは 0.8 秒に 1 回。反撃は制限しない', () => {
  assert.equal(canPayHit('windup', undefined, 0), true);
  assert.equal(canPayHit('windup', 1, 1.1), false);
  assert.equal(canPayHit('counter', 1, 1.1), true);
  assert.equal(canPayHit('recovery', 1, 1 + PUNISH_REPEAT_SEC), true);
});

test('光は短い間に 2 つまで。時間が経てばまた出る', () => {
  const recent = [];
  assert.deepEqual([0, 1, 2, 3].map(() => admitLight(recent, 5)), [true, true, false, false]);
  assert.ok(recent.length <= LIGHT_MAX);
  assert.equal(admitLight(recent, 5, R.dodge.always), true, '見切りの光は押し出されない');
  assert.equal(admitLight(recent, 5 + LIGHT_WINDOW_SEC), true);
});
