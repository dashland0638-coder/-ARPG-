// 高原の大角の戦い方(GXR-002-7 の道の分、DEC-089)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../../src/core/bighorn.js';
import { foeMarksFor, foeMarkAt } from '../../src/core/foe-marks.js';
import { roadNearChoice } from '../../src/core/road-foes.js';
import { road2Obstacles, road2GroundAt, ROAD2_RING, ROAD2_FINALE } from '../../src/core/road-map.js';

const R = ROAD2_FINALE.phases, foe = o => Object.assign({ hp: 1500, hpMax: 1500, hornPhase: 1, chargeState: 'idle' }, o);
const pillars = road2Obstacles().filter(o => o.area === 5 && o.kind === 'pillar');

test('段階は飛ばない: どんな一撃でも区切りを 1 だけ下回って止まり、次の段階になる', () => {
  let en = foe();
  for (const ph of [1, 2]) {
    en.hornPhase = ph;
    en.hp -= H.hornHoldDamage(en, 1e7, R);
    assert.equal(H.hornPhaseFor(en.hp / en.hpMax, R), ph + 1);
    assert.equal(H.hornHoldDamage(en, 100, R), 0, '移るまで減らない');
  }
  en.hornPhase = 3;
  assert.equal(H.hornHoldDamage(en, 1e7, R), 1e7);
});

test('普段も必ず通り、隙には深く入る。段階 3 は普段の一撃も深くなる', () => {
  const mul = o => H.hornHideMul(foe(o));
  assert.ok(mul({}) >= 0.3 && mul({}) < 1);
  assert.ok(mul({ hornPhase: 3 }) > mul({ hornPhase: 2 }));
  for (const o of [{ chargeState: 'cooldown' }, { servantState: 'recover' }, { hornDazeT: 1 }, { knockedDown: true }, { stunT: 0.2 }]) assert.ok(mul(o) > 1, JSON.stringify(o));
  assert.ok(mul({ chargeState: 'cooldown', hornShift: true }) < 1, '段階の移り変わりは隙ではない');
  assert.equal(H.hornPostureMul(foe(), { breaker: true }), 1);
  assert.ok(H.hornPostureMul(foe()) < 1);
});

test('手: 段階 1・3 は突進、段階 2 は突進と跳びかかりが交互', () => {
  const seq = ph => [1, 2, 3, 4].map(n => H.hornNext(ph, n));
  assert.deepEqual(seq(1), Array(4).fill('charge'));
  assert.deepEqual(seq(2), ['leap', 'charge', 'leap', 'charge']);
  assert.deepEqual(seq(3), Array(4).fill('charge'));
});

test('どの段階も、近くの手でなく大きい手から始まる', () => {
  for (const k of ['road_bigHornCalm', 'road_bigHorn']) assert.equal(roadNearChoice(k, 1, H.hornOpening('gore')), null, k);
});

test('床の印 = 当たる範囲。突進は長い直線、跳びかかりは着地点の円で、満ちる瞬間に着地する', () => {
  const at = (x, z) => ({ position: { x, y: 0, z } }), you = { x: 0, y: 0, z: 6 };
  const base = { group: at(0, 0), visLevel: 'visible', chargeDir: { x: 0, z: 1 }, chargeTelegraphDur: 0.9, dashPlan: H.HORN_CHARGE };
  const [lane] = foeMarksFor({ ...base, chargeState: 'telegraph', chargeT: 0 }, you, []);
  assert.equal(lane.kind, 'lane');
  assert.equal(foeMarkAt(lane, 0, H.HORN_CHARGE.speed * H.HORN_CHARGE.sec), 1);
  const hornLeap = { ...H.hornLanding({ x: 0, z: 0 }, you), r: H.HORN_LEAP.radius, sec: H.HORN_LEAP.sec };
  const [a] = foeMarksFor({ ...base, hornLeap, chargeState: 'telegraph', chargeT: 0 }, you, []);
  const [b] = foeMarksFor({ ...base, hornLeap, chargeState: 'dash', chargeT: 0 }, you, []);
  assert.deepEqual([a.x, a.z, b.x, b.z], [0, 6, 0, 6]);
  assert.ok(a.k < 1 && b.k === 1, '踏み切りではまだ満ちない');
});

test('石環の柱: 12 本。石環の中から突進すれば、柱に届いて当たる。離れていく時は当たらない', () => {
  assert.equal(pillars.length, 12);
  const reach = H.HORN_CHARGE.speed * H.HORN_CHARGE.sec;
  for (const p of pillars) {
    const c = { x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2 }, d = Math.hypot(c.x - ROAD2_RING.x, c.z - ROAD2_RING.z);
    const dir = { x: (c.x - ROAD2_RING.x) / d, z: (c.z - ROAD2_RING.z) / d };
    let hit = null; const pos = { x: c.x - dir.x * 7, z: c.z - dir.z * 7 };   // 柱を背にしたプレイヤーを、7 m 手前から狙う
    for (let s = 0; s < reach && !hit; s += 0.25) { pos.x += dir.x * 0.25; pos.z += dir.z * 0.25; hit = H.hornHitsPillar(pos, dir, pillars); }
    assert.equal(hit, p);
    assert.notEqual(road2GroundAt(pos.x, pos.z), null);
    assert.equal(H.hornHitsPillar(pos, { x: -dir.x, z: -dir.z }, pillars), null);
  }
});
