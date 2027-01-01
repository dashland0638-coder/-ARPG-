/* 止刻の残響の決まり(core/tower-warden.js、DEC-106) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WARDEN_HAND, WARDEN_DIAL, WARDEN_REWIND, wardenBeat, wardenFill, wardenHeld, wardenHandHit, wardenDialYaw, wardenGuardMul, wardenHoldDamage, wardenNextMove,
  wardenInRoom, wardenRewindTo, wardenMarks } from '../../src/core/tower-warden.js';
import { foeMarksFor, foeMarkAt, MARK_WAIT_COLOR } from '../../src/core/foe-marks.js';

test('段階ごとの手と、隙だけ深く入る・区切りで止まる', () => {
  assert.equal(wardenNextMove(1, 5), 'hand'); assert.equal(wardenNextMove(2, 0), 'rewind'); assert.equal(wardenNextMove(3, 0), 'dial');
  assert.ok(wardenGuardMul({ wardenMove: { step: 'tell' } }) < 0.5); assert.ok(wardenGuardMul({ wardenMove: { step: 'rest' } }) > 1);
  const en = { hp: 1180, hpMax: 1180, phase: 1 };
  en.hp -= wardenHoldDamage(en, 1e6); assert.equal(en.hp, 766); assert.ok(en.hp / 1180 <= 0.65); en.phase = 2;
  en.hp -= wardenHoldDamage(en, 1e6); assert.ok(en.hp > 0 && en.hp / 1180 <= 0.3); en.phase = 3;
  assert.equal(wardenHoldDamage(en, 1e6), 1e6);
});
test('拍: 段階 1 は同じ間隔。段階 2 は 3 度目だけ途中で止まり、塗りも一緒に止まって、枠に届いた時に当たる', () => {
  assert.equal(wardenBeat('hand', 2, 1).sec, wardenBeat('hand', 3, 1).sec);
  const b = wardenBeat('hand', 3, 2); assert.equal(b.hold, WARDEN_HAND.hold);
  const m = (t) => ({ dur: b.sec, hold: b.hold, t }), run = b.sec - b.hold;
  assert.equal(wardenFill(m(b.sec)), 0); assert.equal(wardenFill(m(0)), 1);
  assert.ok(wardenHeld(m(b.sec - run / 2 - 0.01)) && wardenHeld(m(run / 2 + 0.01)));
  assert.ok(!wardenHeld(m(run / 2 - 0.05)));
  let last = -1; for(let t = b.sec; t >= 0; t -= 0.02){ const k = wardenFill(m(t)); assert.ok(k >= last - 1e-9); last = k; }
  assert.ok(WARDEN_DIAL.rest > WARDEN_HAND.rest, '最後が一番長い隙');
});
test('床の印と当たりは同じ形。前後二本の針は、同じ向きへ一定に回る', () => {
  const o = { x: 3, z: -2 }, en = (wardenMove) => ({ isBoss: true, key: 'towerWarden', group: { position: { ...o } }, wardenMove });
  for(const two of [false, true]) for(const yaw of [0, 1.1, -2.4]){
    const marks = foeMarksFor(en({ kind: two ? 'dial' : 'hand', step: 'tell', from: o, yaw, t: 0, dur: 1, hold: 0 }), { x: 0, z: 0 }, []);
    assert.equal(marks.length, two ? 2 : 1);
    for(let x = -12; x <= 12; x += 0.83) for(let z = -12; z <= 12; z += 0.79){ const p = { x: o.x + x, z: o.z + z };
      assert.equal(marks.some(m => foeMarkAt(m, p.x, p.z) >= 0), wardenHandHit(o, yaw, two, p), `${two} ${yaw} ${x} ${z}`); }
  }
  assert.ok(Math.abs(wardenDialYaw(1, 4, -1) - (1 - 3 * WARDEN_DIAL.step)) < 1e-9);
  // 回る針と針の間に、立てる場所がある(中心から 6m)
  assert.ok(6 * Math.sin(WARDEN_DIAL.step / 2) > WARDEN_HAND.halfW + 0.3);
});
test('巻き戻る先: 覚えている足取りの一番遠い所。近ければ相手から離れる。印は「待つ所」の色で、着くまで満ちる', () => {
  assert.deepEqual(wardenRewindTo({ x: 0, z: 0 }, [{ x: 1, z: 0 }, { x: 0, z: 7 }], { x: 5, z: 0 }), { x: 0, z: 7 });
  const p = wardenRewindTo({ x: -264, z: 44 }, [{ x: -264, z: 43 }], { x: -260, z: 44 }, wardenInRoom);
  assert.ok(p.x < -269, JSON.stringify(p)); assert.deepEqual(wardenInRoom(p), p);
  for(const at of [{ x: -276, z: 26 }, { x: -252, z: 55 }, { x: -276, z: 55 }]){ const q = wardenRewindTo(at, [], { x: -264, z: 40 }, wardenInRoom); assert.ok(Math.hypot(q.x - at.x, q.z - at.z) >= WARDEN_REWIND.min); }
  const mark = (step, t) => foeMarksFor({ isBoss: true, special: 'rewind', group: { position: { x: 0, z: 0 } }, wardenMove: { kind: 'rewind', step, t, to: { x: 7, z: 0 } } }, { x: 0, z: 0 }, [])[0];
  assert.equal(mark('tell', WARDEN_REWIND.tell).k, 0); assert.equal(mark('go', 0).k, 1); assert.equal(mark('go', 0).color, MARK_WAIT_COLOR);
  assert.deepEqual(wardenMarks({ kind: 'hand', step: 'rest' }), []);
});
