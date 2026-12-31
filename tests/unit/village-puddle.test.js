/* 水たまりに映るもの(GXR-006-village §16) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAZA_PUDDLE as P, newPuddleState, stepPuddle, PUDDLE_STEP, dawnPuddles } from '../../src/core/village-puddle.js';
import { MARKET_TRACES } from '../../src/core/village-decor.js';
import { duskRoomAt, DUSK_FLOOR_Y } from '../../src/core/dusk-village-map.js';
import { DUSK_NIGHT_LIGHTS } from '../../src/core/dusk-night-lights.js';
import { makePuddleFolk, makeDawnPuddles } from '../../src/render/village-puddle.js';

const run = (st, sec, d, calm = true) => { let ev = null; for(let t = 0; t < sec; t += 0.05) ev = stepPuddle(st, 0.05, d, calm) || ev; return ev; };
test('近づくと映り、踏むと消え、二度と映らない', () => {
  const st = newPuddleState();
  run(st, 2, 20); assert.equal(st.k, 0);
  run(st, 2, 8, false); assert.equal(st.phase, 'idle', '会話・戦いの間は始めない');
  run(st, 3, 8); assert.equal(st.k, 1);
  run(st, 5, 30); assert.equal(st.k, 1, '踏むまで残る');
  assert.equal(run(st, 0.1, PUDDLE_STEP - 0.5), 'step');
  run(st, 3, 1); assert.equal(st.phase, 'gone');
  assert.equal(run(st, 3, 8), null); assert.equal(st.k, 0);
});
test('人影は水たまりの中だけ。床の印より上、予兆の輪より下', () => {
  assert.equal(duskRoomAt(P.x, P.z).id, 'plaza');
  for(const m of MARKET_TRACES) assert.ok(Math.abs(m.x - P.x) > m.w / 2 + P.r || Math.abs(m.z - P.z) > m.d / 2 + P.r * P.squash, `市の跡 ${m.x},${m.z}`);
  const a = makePuddleFolk(P).geometry.attributes.position;
  for(let i = 0; i < a.count; i++){
    assert.ok(Math.hypot((a.getX(i) - P.x) / P.r, (a.getZ(i) - P.z) / (P.r * P.squash)) < 0.86, `はみ出し ${a.getX(i)},${a.getZ(i)}`);
    assert.ok(a.getY(i) > DUSK_FLOOR_Y && a.getY(i) < DUSK_FLOOR_Y + DUSK_NIGHT_LIGHTS.poolLift);
  }
});
test('夜明け: 足元に 1 つ、ほかは戦いの跡の床の上', () => {
  const l = dawnPuddles(3, 515); assert.deepEqual([l[0].x, l[0].z], [3, 515]);
  l.forEach(p => assert.equal(duskRoomAt(p.x, p.z).id, 'bossArea'));
  assert.equal(makeDawnPuddles(l).visible, false);
});
