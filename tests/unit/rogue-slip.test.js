import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROGUE_SLIP, slipClear, slipPath } from '../../src/core/rogue-slip.js';
import { isBackAttack } from '../../src/core/rogue-back-attack.js';
import { resolveTurnRate } from '../../src/core/enemy-facing.js';

test('どこから見切っても、敵の背後へ出て敵を向く。途中で敵の体を突き抜けない', () => {
  for(let a = 0; a < 6.28; a += 0.3) for(const yaw of [0, 2, -3]) for(const r of [1.2, 2.5, 4]){
    const foe = { x: 5, z: -3, yaw, r: 0.4 }, px = 5 + Math.sin(a) * r, pz = -3 + Math.cos(a) * r, p = slipPath(px, pz, foe), s = p.at(0), e = p.at(1);
    assert.ok(Math.hypot(s.x - px, s.z - pz) < 1e-6);
    assert.ok(isBackAttack(yaw, foe, e));
    assert.ok(Math.abs(Math.hypot(e.x - foe.x, e.z - foe.z) - (0.4 + ROGUE_SLIP.gap)) < 1e-6);
    assert.ok(Math.cos(p.yaw - Math.atan2(foe.x - e.x, foe.z - e.z)) > 0.999);
    for(let k = 0; k <= 1; k += 0.05){ const q = p.at(k); assert.ok(Math.hypot(q.x - foe.x, q.z - foe.z) >= Math.min(r, 0.4 + ROGUE_SLIP.pass) - 1e-6); }
  }
});
test('遠い敵の所へは飛ばない。道に壁や谷があれば使わない', () => {
  assert.equal(slipPath(0, 6, { x: 0, z: 0, yaw: 0, r: 0.4 }), null);
  const p = slipPath(0, 2, { x: 0, z: 0, yaw: 0, r: 0.4 });
  assert.equal(slipClear(p, () => false), true);
  assert.equal(slipClear(p, (x, z) => z < -1), false);
});
test('背後を取られた敵は、向き直るのが遅れる', () => {
  assert.ok(Math.abs(resolveTurnRate({ turnRate: 4, slipT: 0.5 }) - 4 * ROGUE_SLIP.turnMul) < 1e-9);
  assert.equal(resolveTurnRate({ turnRate: 4, slipT: 0 }), 4);
});
