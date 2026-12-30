import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TURN_STRIKE, spinOffset, stickUnchanged, turnStrikeAim } from '../../src/core/turn-strike.js';

const up = { x: 0, y: 1 }, none = { x: 0, y: 0 };
test('避けた方向へ倒したまま・離した時は振り向く。別の方向へ倒し直した時は、そちらを優先する', () => {
  assert.equal(stickUnchanged(up, up), true);
  assert.equal(stickUnchanged(up, none), true);
  assert.equal(stickUnchanged(up, { x: 0.4, y: 0.9 }), true);
  assert.equal(stickUnchanged(up, { x: 1, y: 0 }), false);
  assert.equal(stickUnchanged(up, { x: 0, y: -1 }), false);
  assert.equal(stickUnchanged({ x: 0.1, y: -1 }, { x: -0.1, y: -1 }), true);   // 角度の境目
  assert.equal(stickUnchanged(none, up), false);
});
test('真後ろの敵へも向く。近接は届く所まで少し詰め、遠すぎる敵には振り向かない', () => {
  const a = turnStrikeAim(0, -3, 0.4, 3.6);
  assert.ok(Math.abs(Math.abs(a.yaw) - Math.PI) < 1e-9);
  assert.equal(a.step, TURN_STRIKE.step);
  assert.equal(turnStrikeAim(0, 1.2, 0.4, 3.6).step, 0);
  assert.equal(turnStrikeAim(0, 9, 0.4, 3.6), null);
  assert.deepEqual(turnStrikeAim(0, 9, 0.4, 0), { yaw: 0, step: 0 });
  assert.equal(turnStrikeAim(0, 30, 0.4, 0), null);
});
test('体は滑らかに回り切る。近い方へ回る', () => {
  assert.ok(Math.abs(spinOffset(1, 0) - 1) < 1e-9);
  assert.equal(spinOffset(1, TURN_STRIKE.spin), 0);
  assert.ok(Math.abs(spinOffset(2 * Math.PI - 0.5, 0) + 0.5) < 1e-9);
  assert.ok(TURN_STRIKE.at <= TURN_STRIKE.spin);
});
