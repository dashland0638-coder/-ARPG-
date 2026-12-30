import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../src/core/ally-role.js';
import { foeMarkAt } from '../../src/core/foe-marks.js';

test('主人公が当てている間だけ、今までの強さ。離れると約 1/3', () => {
  assert.equal(A.allyDamageMul(0), 1);
  assert.equal(A.allyDamageMul(3.9), 1);
  assert.ok(Math.abs(A.allyDamageMul(4.1) - 1 / 3) < 1e-9);
  assert.ok(Math.abs(A.allyDamageMul(Infinity) - 1 / 3) < 1e-9);
});

test('狙いは、崩れた敵 → 主人公が斬っている敵 → 近い敵。とどめは譲る', () => {
  const a = { en: 'near', dist: 1, down: false, sinceHit: Infinity, hpK: 1 };
  const b = { en: 'mine', dist: 6, down: false, sinceHit: 1, hpK: 1 };
  const c = { en: 'down', dist: 8, down: true, sinceHit: Infinity, hpK: 1 };
  assert.equal(A.pickAllyTarget([a, b, c], null, true), 'down');
  assert.equal(A.pickAllyTarget([a, b], null, true), 'mine');
  assert.equal(A.pickAllyTarget([a], null, true), 'near');
  assert.equal(A.pickAllyTarget([], null, true), null);
  const low = { ...b, hpK: 0.05 };
  assert.equal(A.pickAllyTarget([a, low], null, true), 'near');
  assert.equal(A.pickAllyTarget([low], null, true), 'mine', 'ほかに相手がいなければ、倒しに行く');
  assert.equal(A.pickAllyTarget([a, { ...low, boss: true }], null, true), 'mine');
  // 同じくらいの近さでは相手を替えない
  assert.equal(A.pickAllyTarget([a, { ...a, en: 'b', dist: 1.8 }], 'b', true), 'b');
});

test('弓師・魔法使いは 4.5〜8 m に居続け、下がり始めたら 6.5 m まで下がる', () => {
  assert.equal(A.allyShotMove(10, true, false), 'in');
  assert.equal(A.allyShotMove(7, true, false), 'hold');
  assert.equal(A.allyShotMove(5, true, false), 'hold');
  assert.equal(A.allyShotMove(4, true, false), 'out');
  assert.equal(A.allyShotMove(5, true, true), 'out');
  assert.equal(A.allyShotMove(7, true, true), 'hold');
  assert.equal(A.allyShotMove(3, false, true), 'in', '見えなければ寄る');
});

test('印から出る向きへ進むと、必ず外へ出る', () => {
  const marks = [
    { kind: 'fan', x: 2, z: 3, yaw: 0.7, reach: 3, inner: 0, half: Math.PI, k: 0.5 },
    { kind: 'fan', x: 0, z: 0, yaw: -2, reach: 4, inner: 0, half: 0.8, k: 0.5 },
    { kind: 'lane', x: 1, z: 1, yaw: 2.2, reach: 6, halfW: 1.2, round: true, k: 0.5 },
  ];
  for (const m of marks) for (const f of [0, 0.4, 0.9]) {
    let x = m.x + Math.sin(m.yaw) * m.reach * f, z = m.z + Math.cos(m.yaw) * m.reach * f, n = 0;
    while (foeMarkAt(m, x, z) >= 0 && n++ < 100) { const d = A.markExit(m, x, z); x += d.x * 0.1; z += d.z * 0.1; }
    assert.ok(n < 60, `${m.kind} ${f}: ${n}`);
  }
});

test('続けては受けない。膝をついても 8 秒以内に起き、そばにいれば半分', () => {
  const fight = near => ({ near, fighting: true });
  const L = A.createAllyLife();
  assert.equal(A.hurtAlly(L, 0.4, false), 'hit');
  assert.equal(A.hurtAlly(L, 0.4, false), null);
  const rise = near => {
    const K = A.createAllyLife();
    assert.equal(A.hurtAlly(K, 2, false), 'kneel');
    let t = 0; while (A.stepAllyLife(K, 0.05, fight(near)) !== 'rise') { t += 0.05; assert.ok(t < 9); assert.equal(A.hurtAlly(K, 1, false), null); }
    assert.ok(K.hp > 0.5 && !A.allyKneeling(K));
    assert.equal(A.hurtAlly(K, 1, false), null, '起きてすぐは受けない');
    return t;
  };
  assert.ok(rise(false) <= 8.05); assert.ok(rise(true) <= 4.05);
});

test('戦いが終われば、膝をついていてもすぐ起き、3 秒で元気になる', () => {
  const L = A.createAllyLife(); A.hurtAlly(L, 5, false);
  assert.equal(A.stepAllyLife(L, 0.1, { fighting: false }), 'rise');
  for (let i = 0; i < 30; i++) A.stepAllyLife(L, 0.1, { fighting: false });
  assert.equal(L.hp, 1);
});

test('一緒に戦っている間は、受ける量が半分', () => {
  const a = A.createAllyLife(), b = A.createAllyLife();
  A.hurtAlly(a, 0.4, true); A.hurtAlly(b, 0.4, false);
  assert.ok(Math.abs((1 - a.hp) * 2 - (1 - b.hp)) < 1e-9);
});
