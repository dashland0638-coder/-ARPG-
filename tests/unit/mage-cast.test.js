// MAGE-CAST-001: 魔法使い・魔導士の通常攻撃(詠唱して、大きな追尾弾をゆっくり放つ)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST_CROWD, CAST_HASTE, castCrowdMul, CAST_SEEK, CAST_SWING, MAGE_CAST, castGrow, castPlan, castSink, castSteer, castTarget, isCastClip } from '../../src/core/mage-cast.js';
import { isBasicComboClip, moveOutReady } from '../../src/core/swing-timing.js';

test('時間あたりの威力は以前の魔弾と同じ(1 段 1.00・フィニッシュ 1.28 を 0.6 秒ごと)', () => {
  const now = (1.00 * MAGE_CAST[1].k + 1.28 * MAGE_CAST[2].k) / (0.6 * (MAGE_CAST[1].k + MAGE_CAST[2].k)), before = (1.00 + 1.28) / 1.2;
  assert.ok(Math.abs(now / before - 1) < 0.02, now / before);
});
test('詠唱が見えるだけの時間があり、放つのは振りの途中、振りは次の攻撃までに終わる', () => {
  for (const s of [1, 2]) for (const cd of [0.6, 0.6 * 0.78]) {
    const p = castPlan(s, cd);
    assert.ok(p.at >= 0.42 && p.at <= 0.80, `${s} ${p.at}`); assert.ok(p.at < p.dur && p.dur < p.cd); assert.ok(Math.abs(p.dur / p.cd - CAST_SWING) < 1e-9);
  }
  assert.ok(isCastClip('basicCast') && isBasicComboClip('basicCastFin') && !isCastClip('basic'));
  assert.equal(castGrow(0, 0.5), 0); assert.equal(castGrow(0.5, 0.5), 1); assert.ok(castGrow(0.2, 0.5) > 0.4);
});
test('以前の魔弾(20 m/s・半径 0.14 m)よりずっと遅く、大きい。フィニッシュはさらに大きい', () => {
  for (const s of [1, 2]) assert.ok(MAGE_CAST[s].speed <= 8 && MAGE_CAST[s].r >= 0.30 && MAGE_CAST[s].speed * MAGE_CAST[s].life > CAST_SEEK.range);
  assert.ok(MAGE_CAST[2].r > MAGE_CAST[1].r);
});
test('狙い: 近い敵が先、背中の敵は追わない、届かない敵は選ばない', () => {
  const o = { x: 0, z: 0 };
  assert.equal(castTarget([{ x: 0, z: 9 }, { x: 1, z: 5 }], o, 0), 1);
  assert.equal(castTarget([{ x: 0, z: -4 }], o, 0), -1); assert.equal(castTarget([{ x: 0, z: 30 }], o, 0), -1);
  assert.equal(castTarget([{ x: 0, z: -4 }], o), 0);
});
test('追尾: 斜め・横へ動く敵に当たり、周りを回り続けない', () => {
  for (const s of [1, 2]) for (const [x, z, vx] of [[4, 6, 0], [6, 2, 0], [2, 1, 0], [0, 12, 3.5], [-5, 5, -3], [1.6, -0.4, 0]]) {
    const C = MAGE_CAST[s], p = { x: 0, z: 0.6 }; let yaw = 0, ex = x, hit = false, dt = 1 / 30;
    for (let t = 0; t < C.life && !hit; t += dt) { ex += vx * dt; yaw = castSteer(yaw, ex - p.x, z - p.z, C.turn, dt); p.x += Math.sin(yaw) * C.speed * dt; p.z += Math.cos(yaw) * C.speed * dt; hit = Math.hypot(ex - p.x, z - p.z) < C.hitR; }
    assert.ok(hit, `${s} ${x},${z},${vx}`);
  }
});
test('高さは決まった速さで合わせる(跳ばない)', () => { assert.ok(Math.abs(castSink(2, 1, 0.1) - (2 - CAST_SEEK.sink * 0.1)) < 1e-9); assert.equal(castSink(1.05, 1, 0.1), 1); });
test('弾を放った後は、押し続けていても歩き出せる(ほかの職は今までどおり、離した時だけ)', () => {
  const at = o => moveOutReady(Object.assign({ job: null, clip: 'basicCast', t: 0.75, moving: true, attackHeld: true }, o));
  assert.equal(at({}), true); assert.equal(at({ t: 0.6 }), false); assert.equal(at({ moving: false }), false);
  assert.equal(at({ job: 'battleKnight', clip: 'basic', t: 0.9 }), false); assert.equal(at({ job: 'battleKnight', clip: 'basic', t: 0.9, attackHeld: false }), true);
});

test('見切った後の詠唱は半分の時間で満ちる。大きさ・追い方・1 発の重さは同じ(GXR-004-7)', () => {
  for (const s of [1, 2]) {
    const a = castPlan(s, 0.6), q = castPlan(s, 0.6, true);
    assert.ok(Math.abs(q.at / a.at - CAST_HASTE) < 1e-9 && Math.abs(q.cd / a.cd - CAST_HASTE) < 1e-9);
    assert.ok(q.quick && !a.quick);
    for (const k of ['r', 'hitR', 'speed', 'k', 'clip']) assert.equal(q[k], a[k]);
  }
});
test('敵が集まった所ほど強い。1 体だけなら今までと同じで、上限がある', () => {
  assert.equal(castCrowdMul(0), 1); assert.equal(castCrowdMul(undefined), 1); assert.equal(castCrowdMul(-2), 1);
  assert.ok(castCrowdMul(1) > 1 && castCrowdMul(2) > castCrowdMul(1));
  assert.ok(Math.abs(castCrowdMul(9) - (1 + CAST_CROWD.max)) < 1e-9);
});
