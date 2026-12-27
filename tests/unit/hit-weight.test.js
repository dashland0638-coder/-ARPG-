/* GXR-002-2: 一撃の重さ(core/hit-weight.js) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIT_WEIGHT, STOP_REFRACTORY, STOP_SCALE, LIGHT, MEDIUM, HEAVY, hitWeightLevel, stepHitStop } from '../../src/core/hit-weight.js';

test('重さ: 武器と段で 3 段階に分かれる', () => {
  const lv = o => hitWeightLevel({ power: 1, ...o });
  assert.equal(lv({ key: 'rogue' }), LIGHT);
  assert.equal(lv({ key: 'archer' }), LIGHT);
  assert.equal(lv({ key: 'warrior' }), MEDIUM);
  assert.equal(lv({ key: 'battleKnight' }), MEDIUM);
  assert.equal(lv({ key: 'rogue', power: 1.6 }), MEDIUM, '大きな技');
  for (const key of ['warrior', 'rogue', 'mage', 'archer']) assert.equal(lv({ key, isFinish: true }), HEAVY);
  assert.equal(lv({ key: 'warrior', isFinish: true, guarded: true }), LIGHT, '盾に弾かれた');
});

test('重いほど、停止・仰け反り・揺れがどれも強い', () => {
  for (const k of ['stop', 'flinch', 'sturdy', 'shake']) assert.ok(HIT_WEIGHT[0][k] < HIT_WEIGHT[1][k] && HIT_WEIGHT[1][k] < HIT_WEIGHT[2][k], k);
});

/* seconds の間 fps で回し、every 秒ごとに stop を当て続けた時に進んだゲームの時間 */
function run(fps, seconds, stop, every) {
  let left = 0, cd = 0, sim = 0, next = 0;
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    const t = i / fps, dt = 1 / fps;
    if (t >= next - 1e-9) { next += every; if (cd <= 1e-9) { left = Math.max(left, stop); cd = STOP_REFRACTORY; } }
    cd = Math.max(0, cd - dt);
    const s = stepHitStop(left, dt); left = s.left; sim += s.dt;
    assert.ok(s.dt > 0, '時間は必ず少し進む');
  }
  return sim;
}

test('60fps でも 30fps でも、1 回の停止で失う時間は同じ', () => {
  for (const { stop } of HIT_WEIGHT) {
    const lost = [60, 30, 144].map(fps => 1 - run(fps, 1, stop, 99));
    for (const l of lost) assert.ok(Math.abs(l - stop * (1 - STOP_SCALE)) < 1e-9, `${stop}: ${lost}`);
  }
});

test('連続で当て続けても、失う時間には上限がある', () => {
  const lost = lv => 1 - run(60, 10, HIT_WEIGHT[lv].stop, 0.05) / 10;
  assert.ok(lost(LIGHT) < 0.13, `軽: ${lost(LIGHT)}`);
  assert.ok(lost(MEDIUM) < 0.20, `中: ${lost(MEDIUM)}`);
});
