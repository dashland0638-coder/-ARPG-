import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MANOR_DECOR, MANOR_DECOR_MAX_OUT, MANOR_OVERLAY_Y, manorWallDecor, wallSpans, decorProblems } from '../../src/core/manor-decor.js';
import { makeManorRoomDecor, makeManorFacade, liftManorShadows } from '../../src/render/manor-decor.js';
import { makeForestTrees, paintForestPath, forestTreeSharedAssets } from '../../src/render/forest-trees.js';
import * as THREE from 'three';

const src = fs.readFileSync(new URL('../../src/legacy/parts/03-dungeons-mansion-temple.js', import.meta.url), 'utf8');
const ai = fs.readFileSync(new URL('../../src/legacy/parts/07-ai-combat.js', import.meta.url), 'utf8');
const rooms = new Function('return ' + src.slice(src.indexOf('const MANSION_ROOMS = [') + 22, src.indexOf('\n  ];', src.indexOf('const MANSION_ROOMS = [')) + 4))();
const byId = id => rooms.find(r => r.id === id);

test('洋館の飾り: 全部の部屋に行があり、開口の前に掛からず、敷物は部屋の中に収まる', () => {
  assert.equal(rooms.length, Object.keys(MANOR_DECOR).length);
  assert.deepEqual(decorProblems(rooms), []);
});

test('洋館の飾り: 2m より下の飾りは壁の面から決めた厚みまでしか出ない(歩ける範囲に入らない)', () => {
  const T = 0.35;
  for(const r of rooms){
    const solid = makeManorRoomDecor(r, []).find(m => m.name.startsWith('manorDecor'));
    if(!solid) continue;
    const p = solid.geometry.attributes.position;
    for(let i = 0; i < p.count; i++){
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if(y > 2 || y < 0.15) continue;                                  // 頭より上・床の敷物は別
      const d = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z) - T;
      assert.ok(d <= MANOR_DECOR_MAX_OUT + 0.02, `${r.id}: 壁から ${d.toFixed(2)}m 出ている (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)})`);
    }
  }
});

test('洋館の飾り: 奥へ行くほど額が傾かなくなり、主の間では一つも傾かない', () => {
  const tilt = id => Math.max(0, ...manorWallDecor(byId(id)).filter(d => d.kind === 'portrait').map(d => Math.abs(d.tilt)));
  assert.ok(tilt('mFoyer') > 0.05);
  assert.equal(tilt('bLord'), 0); assert.equal(tilt('xFoyer'), 0);
  const O = id => MANOR_DECOR[id].order;
  assert.ok(O('mFoyer') < O('uCor') && O('uCor') < O('bCellar') && O('bCellar') < O('bDeep') && O('bDeep') < O('bLord'));
});

test('異常空間の玄関ホールは、前半と同じ並びの飾りを持つ(同じ部屋に見せる)', () => {
  assert.deepEqual(MANOR_DECOR.xFoyer.walls, MANOR_DECOR.mFoyer.walls);
});

test('床の明暗は、敵の攻撃の印より必ず下にある', () => {
  const lift = Number(/const FOE_MARK_LIFT = ([\d.]+)/.exec(ai)[1]);
  assert.ok(MANOR_OVERLAY_Y < lift - 0.02);
  for(const r of rooms) for(const m of makeManorRoomDecor(r, [])){
    const p = m.geometry.attributes.position; let top = 0;
    for(let i = 0; i < p.count; i += 3){ const y = [0, 1, 2].map(k => p.getY(i + k)), x = p.getX(i), z = p.getZ(i); if(Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z) < 0.7) continue; if(Math.max(...y) < 0.2) top = Math.max(top, ...y); }
    assert.ok(top < lift - 0.02, `${r.id}: 床の飾りの高さ ${top}`);
  }
});

test('描く回数: 1 部屋に足すメッシュは 2 つまで、影を落とさず、点光源も足さない', () => {
  for(const r of rooms){
    const list = makeManorRoomDecor(r, []);
    assert.ok(list.length <= 2);
    list.forEach(m => { assert.equal(m.castShadow, false); assert.ok(m.isMesh); });
  }
  assert.doesNotMatch(fs.readFileSync(new URL('../../src/render/manor-decor.js', import.meta.url), 'utf8'), /PointLight|SpotLight/);
});

test('壁の什器の前には掛けない / 開口を抜いた区間だけに掛ける', () => {
  const r = byId('uStudy'), all = manorWallDecor(r), wall = [{ minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z0 + 1 }];
  assert.ok(all.some(d => d.side === 'S'));
  assert.ok(!manorWallDecor(r, wall).some(d => d.side === 'S'));
  assert.deepEqual(wallSpans({ x0: 0, x1: 10, z0: 0, z1: 5, gaps: { N: [4, 6], S: 'full' } }, 'N'), [[0, 4], [6, 10]]);
  assert.deepEqual(wallSpans({ x0: 0, x1: 10, z0: 0, z1: 5, gaps: { S: 'full' } }, 'S'), []);
});

test('正面の窓はどれも暗い(前庭の「窓はどれも暗い」と食い違わない)', () => {
  const c = makeManorFacade(-31, 31, -40.15, 7).geometry.attributes.color;
  for(let i = 0; i < c.count; i++) assert.ok(c.getX(i) + c.getY(i) + c.getZ(i) < 1.3);
});

test('影の下限: 地図の無い材質・有る材質に 1 回だけ効き、光る物・キャラには効かない', () => {
  const g = new THREE.Group(), add = m => { g.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); return m; };
  const a = add(new THREE.MeshStandardMaterial({ color: 0x3a2818 })), b = add(new THREE.MeshStandardMaterial({ emissive: 0xffaa00 })), c = add(new THREE.MeshStandardMaterial()); c.userData.csUniforms = {};
  assert.equal(liftManorShadows([g], 0.085), 1); assert.equal(liftManorShadows([g], 0.085), 0);
  assert.ok(a.emissive.r > 0 && a.emissive.r < 0.05); assert.equal(b.emissive.getHex(), 0xffaa00); assert.equal(c.emissive.getHex(), 0);
});

test('森の木: 1 区画 1 メッシュ(枯れ木があれば 2)、根元は地面に届き、先端の高さは以前のまま', () => {
  const trees = [{ x: 1, z: 1, h: 2.6, r: 1.1, ch: 3.6, kind: 'pine', tone: 0 }, { x: 3, z: 1, h: 4.8, r: 1.6, ch: 2.4, kind: 'dark', tone: 1 }, { x: 5, z: 1, h: 4, r: 1, ch: 2.6, kind: 'dead', tone: 2 }];
  const out = makeForestTrees(trees, {});
  assert.equal(out.objects.length, 2);
  const A = forestTreeSharedAssets(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  [[out.objects[0], A.leaf, trees.slice(0, 2)], [out.objects[1], A.bare, trees.slice(2)]].forEach(([im, geo, list]) => list.forEach((t, i) => {
    im.getMatrixAt(i, m); let lo = 9, hi = -9; const p = geo.attributes.position;
    for(let k = 0; k < p.count; k++){ v.fromBufferAttribute(p, k).applyMatrix4(m); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
    assert.ok(lo <= 0.001, '根元が浮いている ' + lo); assert.ok(Math.abs(hi - (t.h + t.ch * 0.96)) < 0.01);
  }));
});

test('森の道: 芯は濃く、縁は 0(草へ溶ける)', () => {
  const g = new THREE.PlaneGeometry(6, 20).toNonIndexed(); g.rotateX(-Math.PI / 2);
  paintForestPath(g, [{ pts: [[0, -10], [0, 10]], w: 2.4 }], []);
  const p = g.attributes.position, e = g.attributes.aEdge;
  for(let i = 0; i < p.count; i++) if(Math.abs(p.getX(i)) > 2.99) assert.ok(e.getX(i) < 0.01); else if(Math.abs(p.getX(i)) < 0.01 && Math.abs(p.getZ(i)) < 9) assert.ok(e.getX(i) > 0.99);
});
