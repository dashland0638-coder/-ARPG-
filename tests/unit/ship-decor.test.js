import test from 'node:test';
import assert from 'node:assert/strict';
import { GS_PASSAGES, GS_DOORS, gsRoomById, gsCopyOffset } from '../../src/core/ghostship-map.js';
import { decorRooms, ribs, portholes, wallProps, wallRuns, hangingLamps, lampSwing, rollcallStands, PROP_W, SEA_IN_PORT } from '../../src/core/ship-decor.js';

test('船の飾り: 肋材・舷窓・壁の飾りは、通路・扉・開口を塞がない', () => {
  for (const r of decorRooms()) {
    const things = [...ribs(r).map(p => [p.side, p.z, 0.15]), ...portholes(r).map(p => [p.side, p.z, 0.3]), ...wallProps(r).map(p => [p.side, p.at, PROP_W[p.kind] / 2])];
    for (const [side, at, w] of things) {
      const g = (r.gaps || {})[side];
      if (g) assert.ok(at + w <= g[0] || at - w >= g[1], `${r.id} ${side} ${at}`);
      for (const p of GS_PASSAGES) if (p.room === r.id && p.wall === side) assert.ok(Math.abs((side === 'W' || side === 'E' ? p.z : p.x) - at) >= 1.2, `${r.id} ${p.id}`);
    }
    for (const side of ['S', 'N']) for (const [a, b] of wallRuns(r, side)) for (const d of GS_DOORS) if (Math.abs(d.z - (side === 'S' ? r.z0 : r.z1)) < 0.4) assert.ok(b <= d.x - d.width / 2 + 1e-6 || a >= d.x + d.width / 2 - 1e-6, `${r.id} の扉 ${d.key}`);
  }
});

test('船の飾り: 深部へ下りるほど、舷窓の水面が上がる', () => {
  assert.deepEqual([...SEA_IN_PORT].sort((a, b) => a - b), SEA_IN_PORT);
  const sea = id => portholes(gsRoomById(id))[0].sea;
  assert.equal(sea('gsMess'), 0);
  assert.ok(sea('xMess') > sea('gsMess')); assert.ok(sea('xHold') > sea('xMess')); assert.equal(sea('xCabin'), 1);
});

test('船の飾り: 写しの部屋は元と同じ並びで、段階が進むほど大きくずれる', () => {
  const off = (id) => { const r = gsRoomById(id), o = gsCopyOffset(r), base = new Map(wallProps(gsRoomById(r.copyOf)).map(p => [p.from, p]));
    const ps = wallProps(r); assert.ok(ps.length >= 1, id);
    return ps.map(p => { const b = base.get(p.from); assert.equal(p.kind, b.kind); assert.equal(p.side, b.side); return Math.abs(p.at - b.at - o.dz) + Math.abs(p.tilt); }); };
  const m = a => Math.max(...a);
  assert.ok(m(off('xMess')) > 0); assert.ok(m(off('xMess')) < m(off('xHold'))); assert.ok(m(off('xHold')) < m(off('xQuartersDeep')));
});

test('船の飾り: 吊り灯は揃って揺れ、写しの船では逆に揺れる灯が混じる。点呼の跡は二十人', () => {
  assert.ok(hangingLamps(gsRoomById('gsMess')).every(l => l.lit && !l.against));
  assert.ok(hangingLamps(gsRoomById('xHold')).some(l => l.against)); assert.ok(hangingLamps(gsRoomById('xHold')).some(l => !l.lit));
  for (let t = 0; t < 30; t += 0.3) assert.ok(Math.abs(lampSwing(t, 2, true)) < 0.15);
  const s = rollcallStands(), r = gsRoomById('xRollcall');
  assert.equal(s.length, 20); s.forEach(p => assert.ok(p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1));
});
