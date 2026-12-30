/* 道標の鈴と朝日の影(GXR-009-5): 置き場所・鳴り方・静まり方・遅れる影 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROAD2_BELLS, bellSwing, bellCalm, dawnStretch, DAWN_LATE, DAWN_GROW } from '../../src/core/road-bells.js';
import { ROAD2_CHESTS } from '../../src/core/road-rewards.js';
import { ROAD2_FIGHTS, ROAD2_ROUTES, road2GroundAt, road2Obstacles } from '../../src/core/road-map.js';

const segDist = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};

test('本道の必ずの戦いに、鈴が一つずつ。寄り道の戦いには無い', () => {
  assert.deepEqual(ROAD2_BELLS.map(b => b.fight), ROAD2_FIGHTS.filter(f => f.must).map(f => f.id));
});

test('鈴は道端に立つ: 歩く道の上ではなく、物に重ならず、戦った場所から見える近さ', () => {
  const obs = road2Obstacles();
  for (const b of ROAD2_BELLS) {
    for (const c of ROAD2_CHESTS) assert.ok(Math.hypot(c.x - b.x, c.z - b.z) > 2, `${b.fight}: 宝箱 ${c.id}`);
    const f = ROAD2_FIGHTS.find(k => k.id === b.fight), foes = f.waves.at(-1);
    assert.notEqual(road2GroundAt(b.x, b.z), null, b.fight);
    for (const r of ROAD2_ROUTES) for (let i = 1; i < r.pts.length; i++)
      assert.ok(segDist(b.x, b.z, r.pts[i - 1], r.pts[i]) > r.width / 2 + 0.5, `${b.fight}: 道の上`);
    for (const o of obs) assert.ok(Math.hypot(Math.max(o.x0 - b.x, 0, b.x - o.x1), Math.max(o.z0 - b.z, 0, b.z - o.z1)) > 0.8, `${b.fight}: ${o.kind}`);
    const cx = foes.reduce((s, e) => s + e.x, 0) / foes.length, cz = foes.reduce((s, e) => s + e.z, 0) / foes.length;
    assert.ok(Math.hypot(cx - b.x, cz - b.z) < 5.5, `${b.fight}: 近さ`);
  }
});

test('鳴る前は動かない。鳴ると振れて止まり、草は静まってから風が戻る', () => {
  assert.equal(bellSwing(0), 0); assert.equal(bellCalm(0), 0);
  assert.ok(Math.abs(bellSwing(0.2)) > 0.25);
  assert.equal(bellSwing(4), 0);
  assert.equal(bellCalm(3), 1);
  assert.ok(bellCalm(10) < 1 && bellCalm(10) > 0);
  assert.equal(bellCalm(20), 0);
});

test('朝日の影: 影の旅人の影だけが後から伸び、最後は同じ長さになる', () => {
  assert.ok(dawnStretch(0.8, false) > 0.7);
  assert.equal(dawnStretch(0.8, true), 0);
  assert.equal(dawnStretch(DAWN_LATE + DAWN_GROW, true), 1);
  assert.equal(dawnStretch(DAWN_LATE + DAWN_GROW, false), 1);
});
