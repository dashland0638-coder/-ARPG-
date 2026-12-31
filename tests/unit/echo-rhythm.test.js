import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ECHO_MIRROR, ECHO_CHAIN, ECHO_FLOW, echoNextMove, echoHideMul, echoPostureMul, echoHoldDamage, echoFlowLine, echoOnLine, echoMark, echoOpen, echoInRoom } from '../../src/core/echo-rhythm.js';
import { foeMarksFor } from '../../src/core/foe-marks.js';
import { ECHO_HARM_FRAC, PROVISIONAL_ECHO_LIFE_SEC } from '../../src/core/warden-echo.js';

const R = [0.65, 0.30];
test('段階を飛ばさない', () => {
  assert.equal(echoHoldDamage({ hp: 760, hpMax: 760, phase: 1 }, 1e6, R), 760 - 493);
  assert.equal(echoHoldDamage({ hp: 493, hpMax: 760, phase: 1 }, 50, R), 0);
  assert.equal(echoHoldDamage({ hp: 493, hpMax: 760, phase: 2 }, 1e6, R), 493 - 227);
  assert.equal(echoHoldDamage({ hp: 227, hpMax: 760, phase: 3 }, 1e6, R), 1e6);
});
test('段階ごとの最初の手', () => assert.deepEqual([1, 2, 3].map(p => echoNextMove(p, 0)), ['mirror', 'flow', 'chain']));
test('沈んでいる間は通らず、隙には深く入る', () => {
  assert.equal(echoHideMul({ echoMove: { step: 'sink' } }), 0);
  assert.ok(echoHideMul({}) < 1);
  assert.ok(echoOpen({ echoMove: { step: 'rest' } }) && echoHideMul({ echoMove: { step: 'rest' } }) > 1);
  assert.equal(echoPostureMul({}, { breaker: true }), 1);
  assert.ok(echoPostureMul({}) < 1);
});
test('流れ抜ける線: プレイヤーの所を通り、部屋の外へ出ない', () => {
  const l = echoFlowLine({ x: 0, z: 520 }, { x: 10, z: 520 }, true);
  assert.ok(echoOnLine(l, { x: 10, z: 520 }) && !echoOnLine(l, { x: 10, z: 520 + ECHO_FLOW.halfW + 0.1 }));
  assert.deepEqual(echoInRoom({ x: l.ex, z: l.ez }), { x: l.ex, z: l.ez });
});
test('印: 映る手は振る直前だけ。沈む間と隙には出さない', () => {
  const m = { kind: 'mirror', step: 'tell', x: 1, z: 2, t: ECHO_MIRROR.tell, dur: ECHO_MIRROR.tell };
  assert.equal(echoMark(m), null);
  m.t = ECHO_MIRROR.mark / 2; assert.equal(echoMark(m).k, 0.5);
  assert.equal(echoMark({ ...m, step: 'rest' }), null);
  const en = { isBoss: true, key: 'duskEcho', group: { position: { x: 0, z: 0 } }, echoMove: m };
  assert.deepEqual(foeMarksFor(en, { x: 0, z: 0 }, []).map(o => [o.x, o.z, o.reach]), [[1, 2, ECHO_MIRROR.reach]]);
  assert.equal(foeMarksFor({ ...en, knockedDown: true }, { x: 0, z: 0 }, []).length, 0);
});
test('段階 3: 残響は 3 つとも、隙が終わる前に当たり終える', () => {
  const last = ECHO_CHAIN.echoFirst + (ECHO_CHAIN.times - 1) * ECHO_CHAIN.echoGap + PROVISIONAL_ECHO_LIFE_SEC * ECHO_HARM_FRAC;
  assert.ok(last < ECHO_CHAIN.rest, String(last));
});
