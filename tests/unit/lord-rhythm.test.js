/* 館の主の戦いのリズム(core/lord-rhythm.js、DEC-083) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { LORD_CHAIN, LORD_CLOAK, LORD_POSTURE_GUARDED, LORD_VEIL, lordBodySpot, lordChains, lordCloakMul, lordFakeAt, lordFakeStruck, lordHoldDamage, lordPostureMul, lordVeilReady, lordVeilSpots } from '../../src/core/lord-rhythm.js';
import { lordPhaseFor } from '../../src/core/mansion-enemies.js';

const at = (phase, hp, extra) => ({ phase, hp, hpMax: 620, lordState: 'idle', ...extra });

test('段階を飛ばさない: どんな大きい一撃でも、次の区切りの 1 下で止まる', () => {
  for (const [phase, next] of [[1, 2], [2, 3]]) {
    const en = at(phase, 620);
    en.hp -= lordHoldDamage(en, 99999);
    assert.ok(en.hp > 0);
    assert.equal(lordPhaseFor(en.hp / en.hpMax), next, '区切りに届いたら次の段階と判定される');
    assert.equal(lordHoldDamage(en, 50), 0, '移るまでは減らない');
  }
  assert.equal(lordHoldDamage(at(3, 100), 99999), 99999, '段階 3 は止めない(倒せる)');
});

test('隙を斬ると深く、構えている間は浅い。離れる・戻る間は通らない', () => {
  assert.equal(lordCloakMul(at(1, 600)), LORD_CLOAK.guarded);
  for (const open of [{ lordState: 'recover' }, { stunT: 1 }, { knockedDown: true }]) assert.equal(lordCloakMul(at(1, 600, open)), LORD_CLOAK.open);
  for (const s of ['split', 'merge']) assert.equal(lordCloakMul(at(2, 400, { lordState: s })), 0);
  assert.ok(LORD_CLOAK.open / LORD_CLOAK.guarded > 3);
});

test('体勢: 崩し・見切りの反撃・隙はそのまま、ただ斬ると浅い', () => {
  assert.equal(lordPostureMul(at(1, 600)), LORD_POSTURE_GUARDED);
  assert.equal(lordPostureMul(at(1, 600), { breaker: true }), 1);
  assert.equal(lordPostureMul(at(1, 600), { counter: true }), 1);
  assert.equal(lordPostureMul(at(1, 600, { lordState: 'recover' })), 1);
});

test('影を見分ける: 段階 2 の待ちの間だけ始まる', () => {
  assert.ok(lordVeilReady(at(2, 400)));
  assert.ok(!lordVeilReady(at(1, 400)) && !lordVeilReady(at(3, 100)));
  assert.ok(!lordVeilReady(at(2, 400, { lordVeilCD: 1 })) && !lordVeilReady(at(2, 400, { lordState: 'windup' })));
});

test('3 つの影は同じ距離・別の場所に立ち、背中(カメラの側)と正面(主の手)は空ける', () => {
  const c = { x: 80, z: 160 }, body = 0.7;
  for (const pick of [0, 1, 2]) for (const left of [true, false]) {
    const s = lordVeilSpots(c, body, c, 99, pick, left);
    assert.equal(s.turns.length, LORD_VEIL.fakes);
    const all = [s.real, ...s.turns.map(t => lordFakeAt(c, s.real, t))];
    const ang = all.map(p => { const a = Math.atan2(p.x - c.x, p.z - c.z) - body; return Math.atan2(Math.sin(a), Math.cos(a)); });
    all.forEach(p => assert.ok(Math.abs(Math.hypot(p.x - c.x, p.z - c.z) - LORD_VEIL.radius) < 1e-6));
    ang.forEach(a => assert.ok(Math.abs(a) < 1.65 && Math.abs(a) > 0.4, `向き ${a}`));
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) > 3);
  }
});

test('部屋の端で戦っていても、本物は部屋の中に立つ', () => {
  const home = { x: 0, z: 0 }, lim = 13;
  for (let a = 0; a < 6.28; a += 0.3) for (const pick of [0, 1, 2]) {
    const c = { x: Math.sin(a) * 13, z: Math.cos(a) * 13 };
    const { real } = lordVeilSpots(c, Math.atan2(-c.x, -c.z), home, lim, pick, false);
    assert.ok(Math.hypot(real.x, real.z) <= lim + 0.01);
  }
});

test('主は遠い時だけ、指す手の見える所まで寄る', () => {
  const p = lordBodySpot({ x: 0, z: 0 }, { x: 0, z: 14 });
  assert.ok(Math.abs(p.z - LORD_VEIL.bodyDist) < 1e-6);
  assert.deepEqual(lordBodySpot({ x: 0, z: 0 }, { x: 3, z: 0 }), { x: 3, z: 0 });
});

test('偽物を斬ったかは、前にあって届く時だけ', () => {
  assert.ok(lordFakeStruck({ x: 0, z: 2.5 }, { x: 0, z: 0 }, 0, 2));
  assert.ok(!lordFakeStruck({ x: 0, z: 9 }, { x: 0, z: 0 }, 0, 2));
  assert.ok(!lordFakeStruck({ x: 0, z: -3 }, { x: 0, z: 0 }, 0, 2));
});

test('段階 3 の杖は 2 連まで。最後の隙が一番長い', () => {
  assert.ok(lordChains(at(3, 100, { lordAttack: 'cane' })));
  assert.ok(!lordChains(at(3, 100, { lordAttack: 'cane', lordChained: true })));
  assert.ok(!lordChains(at(1, 600, { lordAttack: 'cane' })) && !lordChains(at(3, 100, { lordAttack: 'sweep' })));
  assert.ok(LORD_CHAIN.recovery >= 1.8 && LORD_CHAIN.telegraph >= 0.5);
});
