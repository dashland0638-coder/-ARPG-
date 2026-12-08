// ROAD-ENEMY-DESIGN-001 性能(章1 優先): 世界を作った後の最初の描画の前に、シェーダと後から出る敵の形を用意する(05b-render-warmup.js)。
// ゲームの挙動に触れない(敵を enemies に入れない・数値を書かない)・材質を破棄しない(シェーダを消して戦闘で作り直さない)ことを見張る
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const warm = read('src/legacy/parts/05b-render-warmup.js');
const world = read('src/legacy/parts/02-world-common.js');
const rig = read('src/legacy/parts/05-rendering-rig.js');
const foe = read('src/legacy/parts/19-foe-redesign.js');

test('世界を作り終えたら事前準備を頼み、最初の描画の前(敵の見た目の差し込みの後)に一度だけ行う', () => {
  const b = world.slice(world.indexOf('function buildWorld(key)'));
  const body = b.slice(0, b.indexOf('}catch(err)'));
  assert.ok(body.includes('requestRenderWarmup();'), 'buildWorld の成功の道で頼む');
  assert.ok(body.indexOf('spawnEnemiesForWorld(key);') < body.indexOf('requestRenderWarmup();'), '最初から置く敵を作った後');
  const rs = rig.slice(rig.indexOf('function renderScene()'));
  const a = rs.indexOf('updateWorldAtmosphere('), w = rs.indexOf('if(renderWarmupPending) runRenderWarmup();'), r = rs.indexOf('renderer.render(scene, camera);');
  assert.ok(a >= 0 && w > a && r > w, '空気(敵の差し込み foeVisualPass)の後・描画の前');
  assert.match(warm, /function runRenderWarmup\(\)\{\s*renderWarmupPending = false;/, '一度だけ');
});

test('試作の敵: enemies に入れない・描かない・外す。数値や AI に触れない', () => {
  const fn = warm.slice(warm.indexOf('function runRenderWarmup'));
  assert.doesNotMatch(fn, /enemies\.push\(/);
  assert.match(fn, /en\.group\.visible = false;/);
  assert.match(fn, /protos\.forEach\(gp => \{ if\(gp\.parent\) gp\.parent\.remove\(gp\); \}\);/);
  for (const bad of [/\.hp\s*=/, /\.atk\s*=/, /\.speed\s*=/, /triggered\s*=/, /Override\s*=/]) assert.doesNotMatch(warm, bad, String(bad));
  assert.match(fn, /Object\.assign\(\{\}, v\)/, '表の型を書き換えない(写しで作る)');
});

test('材質・共有の形を破棄しない(使う物の無いシェーダが消され、戦闘で作り直すのを防ぐ)', () => {
  assert.doesNotMatch(warm, /\.dispose\(\)/);
  assert.match(warm, /renderer\.compile\(scene, camera\)/);
});

test('道(章1)で後から出る敵の型: 道の表の全種・古き守り手・高原の大角', () => {
  const fn = warm.slice(warm.indexOf('function warmupFoeVariants'), warm.indexOf('function requestRenderWarmup'));
  assert.match(fn, /key === 'road2'/);
  assert.match(fn, /Object\.keys\(ROAD2_FOES\)/);
  assert.match(fn, /ROAD2_GUARDIAN_FOE, ROAD2_BIGHORN/);
});

test('作り直した敵の毎フレームの見た目の更新は関数を作らない(forEach の矢印関数を使わない)', () => {
  const start = foe.indexOf('function fdUpdateMob(');
  const end = foe.indexOf('function fdDress(');
  const upd = foe.slice(start, end);
  for (const name of ['fdUpdateStone', 'fdUpdateEel', 'fdUpdatePlant']) {
    const i = foe.indexOf(`function ${name}(`);
    const j = foe.indexOf('\n  }\n', i);
    assert.doesNotMatch(foe.slice(i, j), /\.forEach\(/, name);
  }
  assert.doesNotMatch(upd, /\.forEach\(/, 'fdUpdateMob〜fdUpdateBeast・fdGlowPulse');
});

// 敵の点光源の数を据え置く: 撃破(group.visible=false)・召喚の取り除き・湧き直しで、描画に数える点光源の数が変わらないこと
test('敵の点光源の数: 撃破・取り除き・湧き直しで描画に数える数が変わらない(予備は強さ 0)', async () => {
  const THREE = await import('three');
  const src = warm.slice(warm.indexOf('const foeLightPad')).replace(/\/\* =+\s*$/, '');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const enemies = [];
  const make = n => { const g = new THREE.Group(); for (let i = 0; i < n; i++) g.add(new THREE.PointLight(0xff0000, 1, 4)); scene.add(g); return { group: g }; };
  const api = new Function('THREE', 'scene', 'camera', 'enemies', "const WARMUP_MAX_LATE_FOES = 4, GUARDIAN_MAX_FOES = 4;\n" + src + '\nreturn { updateFoeLightPad, resetFoeLightPad, foeLightPad };')(THREE, scene, camera, enemies);
  const counted = () => { let n = 0; scene.traverseVisible(o => { if (o.isPointLight && o.layers.test(camera.layers)) n++; }); return n; };
  enemies.push(make(1), make(2), make(1));   // ボスのオーラ・射撃役の尾の火 2・燭台
  api.updateFoeLightPad(); const n0 = counted();
  assert.equal(n0, 4);
  enemies[1].group.visible = false; api.updateFoeLightPad(); assert.equal(counted(), n0, '撃破で隠れても数は同じ');
  scene.remove(enemies[2].group); enemies.splice(2, 1); api.updateFoeLightPad(); assert.equal(counted(), n0, '取り除かれても数は同じ');
  enemies[1].group.visible = true; api.updateFoeLightPad(); assert.equal(counted(), n0, '湧き直しでも数は同じ');
  assert.ok(api.foeLightPad.spares.every(l => l.intensity === 0), '予備は強さ 0(見た目に何も足さない)');
  api.resetFoeLightPad(); assert.equal(api.foeLightPad.spares.length, 0); assert.ok(scene.children.every(o => !api.foeLightPad.spares.includes(o)));
});

test('敵の点光源の据え置き: 描画の前に毎フレーム、世界を作り直したら数え直す', () => {
  const rs = rig.slice(rig.indexOf('function renderScene()'));
  assert.ok(rs.indexOf('updateFoeLightPad();') >= 0 && rs.indexOf('updateFoeLightPad();') < rs.indexOf('renderer.render(scene, camera);'));
  assert.match(warm, /function requestRenderWarmup\(\)\{ renderWarmupPending = true; resetFoeLightPad\(\); \}/);
  const fn = warm.slice(warm.indexOf('function updateFoeLightPad'));
  assert.doesNotMatch(fn, /\.intensity\s*=/, '敵の光そのものは動かさない');
});

test('起動の順: 事前準備と点光源の据え置きの状態は、起動(14-hud-boot.js の initThree → buildWorld)より前の部品で宣言する', () => {
  const parts = fs.readdirSync(path.join(root, 'src/legacy/parts')).filter(f => f.endsWith('.js')).sort();
  assert.ok(parts.indexOf('05b-render-warmup.js') >= 0 && parts.indexOf('05b-render-warmup.js') < parts.indexOf('14-hud-boot.js'), '連結の順で起動より前');
  assert.ok(!parts.includes('20-render-warmup.js'));
  // 部品の境: どの部品も次の部品の頭の見出しへ続く開きの /* で終わる(間に挟む部品も同じ作法で終える)
  assert.match(warm, /\/\* =+\s*$/, '開きの見出しで終わる');
});

test('取り除かれた敵の光は手放す(持ち主が enemies に残っている間は手放さない)', async () => {
  const THREE = await import('three');
  const src = warm.slice(warm.indexOf('const foeLightPad')).replace(/\/\* =+\s*$/, '');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const enemies = [];
  const api = new Function('THREE', 'scene', 'camera', 'enemies', "const WARMUP_MAX_LATE_FOES = 4, GUARDIAN_MAX_FOES = 4;\n" + src + '\nreturn { updateFoeLightPad, foeLightPad };')(THREE, scene, camera, enemies);
  const g = new THREE.Group(); g.add(new THREE.PointLight()); scene.add(g); enemies.push({ group: g });
  api.updateFoeLightPad(); assert.equal(api.foeLightPad.seen.size, 1);
  scene.remove(g); api.updateFoeLightPad(); assert.equal(api.foeLightPad.seen.size, 1, 'まだ enemies に居る');
  enemies.length = 0; api.updateFoeLightPad(); assert.equal(api.foeLightPad.seen.size, 0);
  assert.equal(api.foeLightPad.high, 1);
});
