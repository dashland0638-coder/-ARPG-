/* 宵待ちの村の景色(GXR-005-2)。見た目だけを足し、当たり・予兆の読みやすさを変えないことを見張る */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DUSK_ROOMS, DUSK_FLOOR_Y, duskRoomAt, duskRoomById } from '../../src/core/dusk-village-map.js';
import { DUSK_NIGHT_LAMP_PLAN, DUSK_NIGHT_LIGHTS } from '../../src/core/dusk-night-lights.js';
import { decorRng } from '../../src/core/manor-decor.js';
import { railSegments, visibleRails, windowState, buildingWindows, NET_RACKS, netPlace, puddles, shoreTrees, shoreTufts, MARKET_TRACES, CART_TRACK, FOOT_PATHS } from '../../src/core/village-decor.js';
import { makeVillageDecor, roofPlace, MARK_LIFT } from '../../src/render/village-decor.js';

const len = L => L.reduce((s, q) => s + q.b - q.a, 0);
test('柵: 重なりをまとめても、当たりの線をすべて覆う', () => {
  const all = railSegments(), vis = visibleRails();
  assert.ok(len(vis) < len(all));
  for(const s of all) for(let t = s.a + 0.05; t < s.b; t += 0.5)
    assert.ok(vis.some(v => v.vertical === s.vertical && v.at === s.at && t >= v.a - 1e-6 && t <= v.b + 1e-6), `${s.room} ${s.side} ${t}`);
  vis.forEach((a, i) => vis.forEach((b, j) => { if(i < j && a.vertical === b.vertical && a.at === b.at) assert.ok(Math.min(a.b, b.b) - Math.max(a.a, b.a) < 0.01, '同じ線に 2 本描かない'); }));
});
test('窓: 水門へ近づくほど閉ざされ、後戻りしない', () => {
  const rank = { open: 0, shut: 1, boarded: 2 }, avg = z => [0, 1, 2, 3, 4].reduce((s, i) => s + rank[windowState(z, 0, i)], 0) / 5;
  let last = -1; for(let z = 316; z <= 445; z += 4){ assert.ok(avg(z) >= last, `z ${z}`); last = avg(z); }
  assert.equal(avg(320), 0); assert.equal(avg(440), 2);
  assert.ok(rank[windowState(345, 1)] >= rank[windowState(345, -1)], '水門を向いた窓が先に閉じる');
});
test('窓: 戸口と外壁の灯具を塞がない', () => {
  const w = buildingWindows({ x: 45, z: 348, w: 9, d: 9, h: 3.8, door: 'W' });
  assert.ok(w.length > 4);
  for(const q of w){
    if(q.side === 'W') assert.ok(Math.abs(q.z - 348) > 1.6);
    for(const l of DUSK_NIGHT_LAMP_PLAN.wall) if(l.nx === q.nx && l.nz === q.nz) assert.ok(Math.hypot(l.x - q.x, l.z - q.z) >= 1.15);
  }
});
test('網と木: 当たりの無い立ち物は、歩ける床に置かない', () => {
  for(const n of NET_RACKS){ const p = netPlace(n); for(const u of [-1.8, 0, 1.8]) assert.equal(duskRoomAt(p.x + (p.vertical ? 0 : u), p.z + (p.vertical ? u : 0)), null, JSON.stringify(n)); }
  for(const t of shoreTrees(decorRng(20261231))) assert.equal(duskRoomAt(t.x, t.z), null);
  for(const t of shoreTufts(decorRng(77))) assert.ok(t.h < 0.6 && duskRoomAt(t.x, t.z).id === 'forest');
});
test('轍は閂の門の手前で引き返し、市の跡は広場の中', () => {
  const plaza = duskRoomById('plaza');
  assert.ok(Math.max(...CART_TRACK.map(p => p[1])) < plaza.z1 - 2);
  assert.ok(CART_TRACK.at(-1)[1] < 300);
  MARKET_TRACES.forEach(m => assert.ok(m.x - m.w / 2 > plaza.x0 && m.x + m.w / 2 < plaza.x1 && m.z - 2 > plaza.z0 && m.z + 2 < plaza.z1));
  FOOT_PATHS.forEach(p => p.pts.forEach(([x, z]) => assert.ok(duskRoomAt(x, z), `${x},${z}`)));
});
test('描く物: 床の印は光の面と予兆の輪より下、ボスの区画に水たまりの塊を置かない、部品の数と量に上限', () => {
  const b = [{ x: -11, z: 322, w: 6.5, d: 7, h: 4.2 }, { x: 45, z: 348, w: 9, d: 9, h: 3.8, door: 'W', shell: 0 }, { x: 14, z: 393, w: 6.5, d: 6, h: 3.7 }];
  const { meshes, lit } = makeVillageDecor(b, decorRng(1231));
  let tri = 0;
  for(const m of meshes){
    tri += m.geometry.attributes.position.count / 3;
    assert.ok(!m.geometry.attributes.position.array.some(v => !Number.isFinite(v)), m.name);
    if(!m.name.startsWith('villageMark')) continue;
    m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox;
    assert.ok(bb.min.y > DUSK_FLOOR_Y && bb.max.y < DUSK_FLOOR_Y + DUSK_NIGHT_LIGHTS.poolLift, `${m.name} ${bb.max.y}`);
    assert.equal(m.material.depthWrite, false); assert.ok(m.renderOrder < -1);
    const n = m.geometry.attributes.normal; for(let i = 0; i < n.count; i++) assert.ok(n.getY(i) >= -1e-6, `${m.name}: 裏返しの面`);
  }
  assert.ok(MARK_LIFT > 0); assert.ok(lit.length > 0);
  assert.ok(meshes.length <= DUSK_ROOMS.length * 2 + 2, `${meshes.length}`);
  assert.ok(tri < 66000, `${tri}`);
  assert.ok(!puddles(decorRng(5)).some(p => duskRoomAt(p.x, p.z)?.id === 'bossArea' && Math.abs(p.x) < 14 && p.z > 504 && p.z < 530));
});
test('屋根: 以前の四角錐の頂より低い(後ろの人を隠さない)', () => {
  for(const h of [3, 3.8, 4.6]){ const p = roofPlace({ x: 0, z: 0, w: 6, d: 7, h }); assert.ok(p.y + p.sy < h * 1.47); }
});
