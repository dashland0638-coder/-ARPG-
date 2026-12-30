import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARCHER_EYE, eyeAimYaw, eyeMarkLook } from '../../src/core/archer-eye.js';

test('急所へ寄せる: 約 60 度までは真っすぐ急所へ、背を向けた矢と遠すぎる矢は曲げない', () => {
  assert.ok(Math.abs(eyeAimYaw(0, 3, 4) - Math.atan2(3, 4)) < 1e-9);
  assert.equal(eyeAimYaw(0, 5, 0), null);                     // 真横
  assert.equal(eyeAimYaw(0, 0, -5), null);                    // 真後ろ
  assert.ok(eyeAimYaw(Math.PI - 0.1, -0.5, -5) !== null);     // 向きの境目(±π)をまたいでも寄る
  assert.equal(eyeAimYaw(0, 0, ARCHER_EYE.range + 1), null);
  assert.equal(eyeAimYaw(0, 0, 0), null);
});
test('印: 開いた時は大きく、すぐ締まり、終われば消える', () => {
  assert.ok(eyeMarkLook(ARCHER_EYE.sec).scale > 2);
  assert.equal(eyeMarkLook(ARCHER_EYE.sec - 0.2).scale, 1);
  for(let t = 0.01; t <= ARCHER_EYE.sec; t += 0.01) assert.ok(eyeMarkLook(t).alpha >= 0.1 && eyeMarkLook(t).alpha <= 1);
  assert.deepEqual(eyeMarkLook(0), { scale: 0, alpha: 0 });
});
