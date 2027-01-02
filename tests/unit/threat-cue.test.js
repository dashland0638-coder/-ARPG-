import test from 'node:test';
import assert from 'node:assert/strict';
import { threatOf, hasOwnTell, onScreen, threatGain, THREAT_GAIN_ON, THREAT_RANGE } from '../../src/core/threat-cue.js';

const last = { on: -9, off: -9 };
const ask = o => threatGain({ kind: 'swing', visible: false, dist: 4, dy: 0, told: false, now: 0, last, ...o });

test('予兆の状態だけを、型に分ける', () => {
  assert.equal(threatOf({ chargeState: 'telegraph' }), 'rush');
  assert.equal(threatOf({ chargeState: 'telegraph', hornLeap: {} }), 'drop');
  assert.equal(threatOf({ servantState: 'windup' }), 'swing');
  assert.equal(threatOf({ servantState: 'windup', guardBreak: true }), 'heavy');
  for (const k of ['lordState', 'capState', 'keeperState']) assert.equal(threatOf({ [k]: 'windup' }), 'heavy');
  assert.equal(threatOf({ jumpState: 'air' }), 'drop');
  for (const en of [null, {}, { chargeState: 'dash' }, { servantState: 'strike' }, { chargeState: 'telegraph', dead: true }]) assert.equal(threatOf(en), null);
});
test('弾を撃つ敵の構えでは鳴らさない', () => {
  assert.equal(threatOf({ behavior: 'turret', shootT: 0.3, aimT: 0.3 }), null);
});
test('村の影: 本体と写しは同じ音(音で本体を教えない)', () => {
  assert.equal(threatOf({ mirrorState: 'windup', isBoss: true }), threatOf({ mirrorState: 'windup', mirrorCloneOf: {} }));
});
test('画面の外は、届く距離ならどの型でも元の大きさで鳴る', () => {
  for (const kind of Object.keys(THREAT_RANGE)) {
    assert.equal(ask({ kind, dist: THREAT_RANGE[kind] }), 1);
    assert.equal(ask({ kind, dist: THREAT_RANGE[kind] + 0.1 }), 0);
  }
  assert.equal(ask({ dy: 5 }), 0, '別の階');
});
test('画面の中は突進と大技だけ、小さく。専用の音がある物には重ねない', () => {
  assert.equal(ask({ visible: true }), 0);
  assert.equal(ask({ visible: true, kind: 'rush' }), THREAT_GAIN_ON);
  assert.equal(ask({ visible: true, kind: 'heavy', told: true }), 0);
  assert.equal(hasOwnTell({ capState: 'windup' }), true);
  assert.equal(hasOwnTell({ lordState: 'windup' }), false);
  assert.equal(hasOwnTell({ lordState: 'windup', lordChained: true }), true);
});
test('続けて鳴らしすぎない。画面の中の音は、画面の外の音を止めない', () => {
  assert.equal(ask({ now: 1, last: { on: 0.99, off: 0 } }), 1);
  assert.equal(ask({ now: 1, last: { on: 0, off: 0.95 } }), 0);
  assert.equal(ask({ visible: true, kind: 'rush', now: 1, last: { on: 0, off: 0.8 } }), 0);
});
test('画面の端とカメラの後ろは「外」', () => {
  assert.equal(onScreen({ x: 0, y: 0, z: 0.9 }), true);
  assert.equal(onScreen({ x: 0.97, y: 0, z: 0.9 }), false);
  assert.equal(onScreen({ x: 0, y: 0, z: 1.1 }), false);
});
