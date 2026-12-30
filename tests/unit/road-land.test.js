/* 道の景色の部品(GXR-005-5): 形の寸法・法線の向き・道の帯の濃さと高さ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TUFTS, tuftGeometry, crownGeometry, craggyGeometry, gableGeometry, roadRibbonGeometry } from '../../src/render/road-land.js';
import { ROAD2_ROUTES, road2GroundAt } from '../../src/core/road-map.js';

const box = g => { g.computeBoundingBox(); return g.boundingBox; };
const finite = g => Object.values(g.attributes).every(a => a.array.every(Number.isFinite));

test('草は根元が y=0、丈は以前の板(0.9)と同じくらい。法線は上向き(裏が黒く沈まない)', () => {
  for (const k of Object.keys(TUFTS)) {
    const g = tuftGeometry(k), b = box(g);
    assert.ok(finite(g)); assert.equal(b.min.y, 0, k); assert.ok(b.max.y > 0.7 && b.max.y <= 0.96, `${k} ${b.max.y}`);
    for (let i = 0; i < g.attributes.normal.count; i++) assert.equal(g.attributes.normal.getY(i), 1);
    assert.ok(g.attributes.position.count / 3 <= 40, `${k}: 1 株の三角形`);
  }
});

test('岩は当たりの箱(1×1×1)からはみ出さず、箱の縁から 1 割より内へ引かない', () => {
  const b = box(craggyGeometry([1, 1, 1]));
  for (const a of ['x', 'y', 'z']) { assert.ok(b.max[a] <= 0.5001 && b.max[a] > 0.4, a); assert.ok(b.min[a] >= -0.5001 && b.min[a] < -0.4, a); }
});

test('樹冠は半径 1 の球の代わり、屋根は 1×1 の床から高さ 1', () => {
  const c = box(crownGeometry()); assert.ok(c.max.x < 1.15 && c.min.x > -1.15 && c.max.y < 1.1);
  const r = box(gableGeometry()); assert.ok(r.min.y >= -0.07 && r.max.y <= 1.04 && r.max.x <= 0.51);
});

test('道の帯: 芯は濃く縁は 0、地面のすぐ上、掛けない所には面が無い', () => {
  const list = ROAD2_ROUTES.filter(r => r.kind !== 'hidden').map(r => ({ pts: r.pts, width: r.width, wf: 1, pave: 1, color: 0xffffff }));
  const onBridge = (x, z) => x > 1095 && x < 1105 && z > 372 && z < 380;
  const g = roadRibbonGeometry(list, road2GroundAt, onBridge), P = g.attributes.position, E = g.attributes.aEdge;
  assert.ok(finite(g)); let max = 0, min = 1;
  for (const i of g.index.array) {
    const x = P.getX(i), z = P.getZ(i), y = road2GroundAt(x, z);
    assert.ok(!onBridge(x, z)); assert.ok(P.getY(i) - y > 0.02 && P.getY(i) - y < 0.05, `${x},${z}`);
    max = Math.max(max, E.getX(i)); min = Math.min(min, E.getX(i));
  }
  assert.ok(max > 0.95 && min < 0.1, `${max} ${min}`);
});
