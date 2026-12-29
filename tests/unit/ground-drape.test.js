// 坂の床の印と影の手(道)。印は地面に埋まらず、中心から離れても浮きすぎない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drapeHeights, groundNormal, handLift } from '../../src/core/ground-drape.js';
import { road2SurfaceAt as road2GroundAt, road2GroundAt as slope, ROAD2_STAIR as T } from '../../src/core/road-map.js';
import { MARK_GRID } from '../../src/render/foe-mark.js';

const N = MARK_GRID, LIFT = 0.15;
// 板の上の点 (lx, lz) の高さ(中心の床から)。三角形ではなく四角の補間で十分近い
function patch(x, z, yaw, box){
  const y = road2GroundAt(x, z), h = drapeHeights(road2GroundAt, x, z, yaw, box, y, N, new Float32Array((N + 1) ** 2));
  return (lx, lz) => {
    const u = ((lx - box.cx) / box.hw + 1) / 2 * N, v = ((lz - box.cz) / box.hd + 1) / 2 * N;
    const i = Math.min(N - 1, Math.floor(u)), j = Math.min(N - 1, Math.floor(v)), a = u - i, b = v - j, q = (r, c) => h[r * (N + 1) + c];
    return y + (q(j, i) * (1 - a) + q(j, i + 1) * a) * (1 - b) + (q(j + 1, i) * (1 - a) + q(j + 1, i + 1) * a) * b;
  };
}
test('坂・坂の折れ目・低い段の上でも、印の全体が地面の上に出る', () => {
  // 峠の石段(4/25)・崖の坂(4/14)・丘の折れ目・石環の段
  for(const [x, z] of [[1070, 542], [1055, 323], [1060, 162], [1055, 330], [1100, 705], [1143, 623]]) for(const yaw of [0, 0.7, 2.2]){
    const f = patch(x, z, yaw, { cx: 0, cz: 0, hw: 3.4, hd: 3.4 }), s = Math.sin(yaw), c = Math.cos(yaw);
    for(let r = 0.3; r <= 3.3; r += 0.3) for(let a = 0; a < 6.28; a += 0.2){
      const lx = Math.sin(a) * r, lz = Math.cos(a) * r, g = road2GroundAt(x + lx * c + lz * s, z - lx * s + lz * c);
      if(g == null || Math.abs(g - road2GroundAt(x, z)) > 1.6) continue;
      const over = f(lx, lz) + LIFT - g;
      assert.ok(over > 0, `${x},${z} ${lx.toFixed(1)},${lz.toFixed(1)}: ${over.toFixed(2)}`);
      assert.ok(over < 0.75, `浮きすぎ ${x},${z}: ${over.toFixed(2)}`);
    }
  }
});
test('石段: 印を置く面は、どの段の角よりも低くない。石段の外は坂と同じ', () => {
  for(let z = T.z0; z < T.z1; z += T.every) for(const d of [-T.depth / 2, 0, T.depth / 2]) assert.ok(road2GroundAt(1070, z + d) + 0.01 >= slope(1070, z) + T.up + T.h / 2, String(z + d));
  assert.equal(road2GroundAt(1055, 323), slope(1055, 323));
});
test('平らな所は 0。床の無い所・崖の下へは垂れない', () => {
  const box = { cx: 0, cz: 0, hw: 3, hd: 3 }, out = new Float32Array((N + 1) ** 2);
  assert.ok(drapeHeights(() => 2, 0, 0, 1, box, 2, N, out).every(v => v === 0));
  assert.ok(drapeHeights(x => (x > 1 ? null : 0), 0, 0, 0, box, 0, N, out).every(v => v === 0));
  assert.ok(drapeHeights(x => (x > 1 ? -8 : 0), 0, 0, 0, box, 0, N, out).every(v => v === 0));
});
test('傾きは坂だけ。平ら・段差では傾けない', () => {
  assert.equal(groundNormal(() => 1, 0, 0), null);
  assert.equal(groundNormal(x => (x > 0.2 ? 0.4 : 0), 0, 0), null);
  const n = groundNormal((x, z) => z * 0.3, 0, 0);
  assert.ok(n.z < 0 && n.y > 0.9);
});
test('影の手: 登り側へ倒れる時だけ持ち上がる', () => {
  const up = (x, z) => z * 0.3, P = z => ({ x: 0, z });
  assert.equal(handLift(() => 5, P(0), P(1.8), P(4)), 0);
  assert.ok(Math.abs(handLift(up, P(0), P(0), P(3)) - 0.9) < 1e-9);
  assert.equal(handLift(up, P(0), P(0), P(-3)), 0);
  assert.ok(Math.abs(handLift(up, P(0), P(-2), P(-3)) + 0.6) < 1e-9, '下り側の手首は地面まで下りる');
});
