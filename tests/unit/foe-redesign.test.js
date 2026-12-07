// ROAD-ENEMY-DESIGN-001: 敵・ボスの造形の作り直し。形の道具(外向き・閉じた体積)と、当たり・数値・AI に触れていないことの見張り
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { sweptForm, bladeForm, hornForm, weldForms, triCount } from '../../src/render/foe-forms.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const part19 = read('src/legacy/parts/19-foe-redesign.js');
const part06 = read('src/legacy/parts/06-player-enemy.js');
const part07 = read('src/legacy/parts/07-ai-combat.js');
const road2 = read('src/legacy/parts/14-dungeon-road2.js');
const loot = read('src/legacy/parts/08-loot-equipment.js');

// 閉じた形の符号付き体積(外向きなら正)
function volume(geo) {
  const P = geo.attributes.position.array, I = geo.index ? geo.index.array : null;
  const n = I ? I.length : P.length / 3;
  let v = 0;
  for (let t = 0; t < n; t += 3) {
    const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}

test('掃いた形(胴・首・尾): 外向き(体積が正)・端の閉じ方を変えても正・三角形の数は駅×周で決まる', () => {
  const pts = [[0, 0, -0.4, 0.2, 0.18], [0, 0.05, 0, 0.26, 0.22], [0, 0.02, 0.4, 0.16, 0.15]];
  for (const [start, end] of [['round', 'round'], ['point', 'point'], ['flat', 'flat'], ['round', 'point']]) {
    const g = sweptForm({ pts, radial: 10, stations: 8, start, end });
    const v = volume(g);
    assert.ok(v > 0, `${start}/${end} 体積 ${v}`);
    // 楕円柱の体積の目安(半径 ~0.2、長さ 0.8)の桁に収まる
    assert.ok(v > 0.02 && v < 0.2, `${start}/${end} 体積の桁 ${v}`);
    assert.ok(triCount(g) > 0 && triCount(g) < 400);
  }
});

test('角(らせん・反り)と刃(鬣・ひれ・花弁): 外向き、法線がある', () => {
  for (const g of [hornForm({ len: 0.3, r0: 0.04, curl: [0.1, -0.05] }), hornForm({ len: 0.3, r0: 0.05, spiral: 4.8 }), bladeForm({ len: 0.3, width: 0.08, thick: 0.02, bend: 0.1 })]) {
    assert.ok(volume(g) > 0, '外向き');
    assert.ok(g.attributes.normal && g.attributes.normal.count === g.attributes.position.count);
  }
});

test('溶接(weldForms): 部品を一つの形にまとめる(描く回数を増やさない)。回転の順を渡せる', () => {
  const a = new THREE.BoxGeometry(0.2, 0.2, 0.2), b = new THREE.BoxGeometry(0.1, 0.4, 0.1);
  const w = weldForms([[a, 0, 0, 0], [b, 0.3, 0, 0, 0, 0, Math.PI / 4]]);
  assert.equal(triCount(w), triCount(a) + triCount(b));
  const xyz = weldForms([[b, 0, 0, 0, 0.9, 0, 1.2]]), zxy = weldForms([[b, 0, 0, 0, 0.9, 0, 1.2, 1, 1, 1, 'ZXY']]);
  const p1 = xyz.attributes.position.array, p2 = zxy.attributes.position.array;
  assert.ok(p1.some((x, i) => Math.abs(x - p2[i]) > 1e-4), '順を変えると向きが変わる');
});

test('当たりの半径は作り直す前と同じ(旧い胴の外接球 × 横の伸ばし)。式は旧い buildEnemy と照合', () => {
  assert.match(part19, /beast: 0\.36 \* 1\.2,/);
  assert.match(part19, /eel:\s+0\.36 \* 1\.1,/);
  assert.match(part19, /plant: 0\.36 \* 0\.95,/);
  assert.match(part19, /stone: Math\.hypot\(0\.33, 0\.25, 0\.41\),/);
  // 旧い胴: 球 0.36 / 石の箱 0.66×0.5×0.82 と scale(06 の dressEnemy に残る旧い値)
  const box = new THREE.BoxGeometry(0.66, 0.5, 0.82); box.computeBoundingSphere();
  assert.ok(Math.abs(box.boundingSphere.radius - Math.hypot(0.33, 0.25, 0.41)) < 1e-6);
  // 旧い胴の値がそのまま残っていること(この値から FD_LEGACY_HIT を出している)
  const sphere = new THREE.SphereGeometry(0.36, 12, 10); sphere.computeBoundingSphere();
  const R = sphere.boundingSphere.radius;
  assert.match(part06, /new THREE\.SphereGeometry\(0\.36,12,10\), bodyMat\);\s*body\.scale\.set\(1,0\.78,1\.2\);/);
  assert.match(part06, /body\.scale\.set\(0\.85, 0\.8, 1\.1\);/);
  assert.match(part06, /body\.scale\.set\(0\.95, 1\.1, 0\.95\);/);
  assert.match(part06, /body\.geometry = new THREE\.BoxGeometry\(0\.66, 0\.5, 0\.82\);/);
  for (const [v, s] of [[0.36 * 1.2, 1.2], [0.36 * 1.1, 1.1], [0.36 * 0.95, 0.95]]) assert.ok(Math.abs(R * s - v) < 1e-6, `球の外接 ${R} × ${s}`);
  assert.match(part06, /hitRadius:M\.hitRadius != null \? M\.hitRadius : measureHitRadius\(body\)/);
  // ボスの当たりは設定(solidR)のまま
  assert.match(part06, /hitRadius: cfg\.solidR \|\| 2\.0,/);
});

test('数値・AI・湧きに触れない: 作り直しの部品(19)は HP / 攻撃 / 速さ / 突進の時間を書かない。灯り(点光源)も置かない', () => {
  for (const bad of [/\.hp\s*=/, /\.atk\s*=/, /\.speed\s*=/, /chargeTelegraphOverride\s*=/, /chargeCooldownOverride\s*=/, /enemies\.push\(/, /new THREE\.PointLight\(/, /new THREE\.SpotLight\(/]) {
    assert.doesNotMatch(part19, bad, String(bad));
  }
  // 07 は見た目の更新を呼ぶ一行だけ
  assert.match(part07, /if\(M\.fdKind\) fdUpdateMob\(en, M, t, sw, moving, dt\);/);
});

test('道の敵の表: look は見た目だけの欄。数値(hp / atk / speed / scale / telegraph)は変えていない', () => {
  for (const [k, look] of [['bigBeast', 'bigBeast'], ['spitter', 'spitter'], ['warden', 'warden'], ['mossStone', 'mossStone']]) {
    assert.ok(new RegExp(`${k}\\s*:\\s*\\{[^}]*look:'${look}'`).test(road2), k);
  }
  assert.match(road2, /look:'oldGuardian'/);
  assert.match(road2, /look:'bigHorn'/);
  // 旧い道の飾り付けは作り直した敵に二重に付けない
  assert.match(road2, /if\(M && M\.fdKind\) return;/);
  assert.match(road2, /if\(M && M\.fdLook === 'bigHorn'\) return;/);
});

test('神殿の巨像: 動きが読む部品名(腕・肩・光輪・破片・目)を返す', () => {
  const body = part19.slice(part19.indexOf('function fdBuildColossus'));
  assert.match(body, /kind:\s*'colossus'/);
  for (const k of ['armL', 'armR', 'halo', 'shards', 'shoulderL', 'shoulderR', 'eye']) assert.ok(body.includes(k), k);
  assert.match(part06, /fdBuildColossus\(g, cfg, stoneMat\)/);
});

test('宝箱の擬態: 作り直した部品(首・脚・尾)も胴と一緒に隠す', () => {
  assert.match(loot, /fdHideForMimic\(en\);/);
  assert.match(part19, /M\.fdNodes = g\.children\.filter/);
});

test('形のキャッシュの鍵は一つの形にだけ使う(別の形が同じ鍵を取り合うと、先に作られた方が両方に出る)', () => {
  const keys = [...part19.matchAll(/fdGeo\('([^'`]+)'/g)].map(m => m[1]);
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dup, [], `重複: ${dup.join(', ')}`);
  // 世界の破棄で共有の形を捨てない
  assert.match(read('src/legacy/parts/02-world-common.js'), /fdCache\.forEach\(g=>\{ if\(g && g\.isBufferGeometry\) keep\.add\(g\); \}\);/);
});

test('訓練用のカカシ(dummy)は作り直さない', () => {
  assert.match(part19, /variant\.dummy/);
});
