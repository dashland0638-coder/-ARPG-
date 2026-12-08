// OUT-OF-CHAPTER-ENEMY-REBUILD-001: 章外のボス(水路の主・母樹)の造形(19b-boss-redesign.js)。
// 当たり・数値・AI に触れていないこと、07 が読む部品名、形のキャッシュ・材質の共有、フェーズの変質で戦闘中に形・材質を作らないこと、
// 点光源を足さないことを見張る。造形の関数は実際の three で作って確かめる
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { sweptForm, bladeForm, hornForm, weldForms } from '../../src/render/foe-forms.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const partsDir = path.join(root, 'src/legacy/parts');
const part19 = read('src/legacy/parts/19-foe-redesign.js');
const part19b = read('src/legacy/parts/19b-boss-redesign.js');
const part06 = read('src/legacy/parts/06-player-enemy.js');
const part07 = read('src/legacy/parts/07-ai-combat.js');

// 19 の共有の道具(fdGeo / fdMat / fdStd / fdGlow / fdShade / fdMix / fdPart / fdPivot / FD_BONE)と 19b を、実際の three で評価する
function loadBuilders() {
  const helpers = part19.slice(part19.indexOf('const fdCache = new Map();'), part19.indexOf('const FD_BONE') + part19.slice(part19.indexOf('const FD_BONE')).indexOf('\n'));
  const src = helpers + '\n' + part19b + '\nreturn { fdBuildTurtle, fdBuildBloom, fdPoseTurtle, fdPoseBloom, fdCache, TT_SHELL };';
  return new Function('THREE', 'sweptForm', 'bladeForm', 'hornForm', 'weldForms', src)(THREE, sweptForm, bladeForm, hornForm, weldForms);
}
const TURTLE = { key: 'waterwayTurtle', solidR: 3.2, bodyColor: 0x1a4a3a, emissive: 0x2a6a8a, eyeColor: 0xf0e050, auraColor: 0x9a6ae0 };
const BLOOM = { key: 'conservatoryBloom', solidR: 3.6, bodyColor: 0x7a2f4a, emissive: 0xa8ff5a, eyeColor: 0xd8ff6a, auraColor: 0x9ad86a };
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), eyeGeo = new THREE.SphereGeometry(0.09, 6, 6);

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

test('数値・AI・湧きに触れない: 19b は HP / 攻撃 / 速さ / 状態を書かない。灯り(点光源)も置かない。群れの位置を動かさない', () => {
  for (const bad of [/\.hp\s*=[^=]/, /\.hpMax\s*=[^=]/, /\.atk\s*=[^=]/, /\.speed\s*=[^=]/, /\.special\s*=[^=]/, /\.specialT\s*=[^=]/, /\.phase\s*=[^=]/, /\.solidR\s*=[^=]/,
    /enemies\.push\(/, /new THREE\.PointLight\(/, /new THREE\.SpotLight\(/, /group\.position\.(set|copy|y\s*=|x\s*=|z\s*=)/]) {
    assert.doesNotMatch(part19b, bad, String(bad));
  }
  // 当たり(solidR)・間合い(atkReach)は 07 の配置の表のまま
  assert.match(part07, /key:'conservatoryBloom', solidR:3\.6, atkReach:4\.6,/);
  assert.match(part07, /key:'waterwayTurtle', bossDoorKey:'waterwayFinalDoor', solidR:3\.2, atkReach:4\.2,/);
});

test('06 は 19b の造形を呼ぶだけ。07 は見た目の更新を呼ぶだけ(部品名 petals / vines / pistil / stem は母樹のまま)', () => {
  assert.match(part06, /const fig = fdBuildTurtle\(g, cfg, eyeMat, eyeGeo\);\s*body = fig\.body; parts = fig\.parts;/);
  assert.match(part06, /const fig = fdBuildBloom\(g, cfg\);\s*body = fig\.body; parts = fig\.parts;/);
  assert.match(part07, /\} else if\(P\.kind === 'bloom'\)\{[^}]*fdPoseBloom\(en, P, t, dt, rage\);/);
  assert.match(part07, /\} else if\(P\.kind === 'turtle'\)\{[^}]*fdPoseTurtle\(en, P, t, dt, rage\);/);
});

test('フェーズの変質(applyBossPhaseVisual)は水路の主・母樹で形も材質も作らない(作る時に隠した部品を出すだけ)', () => {
  const fn = part06.slice(part06.indexOf('function applyBossPhaseVisual'));
  const turtle = fn.slice(fn.indexOf("} else if(en.key==='waterwayTurtle' && p){"), fn.indexOf("} else if(en.key==='templeGuardian' && p){"));
  const bloom = fn.slice(fn.indexOf("} else if(en.key==='conservatoryBloom' && p){"), fn.indexOf("} else if(en.key==='towerWarden' && p){"));
  for (const [name, body] of [['turtle', turtle], ['bloom', bloom]]) {
    assert.ok(body.length > 40, name);
    assert.doesNotMatch(body, /new THREE\./, name);
  }
  assert.match(turtle, /p\.arcList\.forEach\(\(arc, i\)=>\{ arc\.visible = i < n; \}\)/);
  assert.match(bloom, /p\.memories\.visible = true/);
});

test('形のキャッシュの鍵は 19 と 19b を合わせて一つの形にだけ使う', () => {
  const keys = [part19, part19b].flatMap(s => [...s.matchAll(/fdGeo\('([^'`]+)'/g)].map(m => m[1]));
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dup, [], `重複: ${dup.join(', ')}`);
  // 鍵を式で作る形(蔓の節)は節ごとに別の鍵
  assert.match(part19b, /fdGeo\('fd\.blVine' \+ k,/);
});

test('連結の順: 19b は 19 の後(共有の道具を使う)。起動時(14-hud-boot)に動く文を持たない(関数と定数だけ)', () => {
  const files = fs.readdirSync(partsDir).sort();
  assert.ok(files.indexOf('19b-boss-redesign.js') > files.indexOf('19-foe-redesign.js'));
  // トップレベルの文は function / const だけ(TDZ の中で呼ばれる処理を持たない)
  const top = part19b.split('\n').filter(l => /^ {2}\S/.test(l) && !/^ {2}(\/\*|\/\/|\*|function |const |\}|=+)/.test(l.trimEnd() + ' ') && !/^ {2}=+/.test(l));
  assert.deepEqual(top, []);
});

test('水路の主: 実際の three で作る。胴の色は bodyColor(被弾の白から戻す色)・個体ごとの材質。形は共有・点光源なし・弧は隠す', () => {
  const B = loadBuilders();
  const g1 = new THREE.Group(), g2 = new THREE.Group();
  const a = B.fdBuildTurtle(g1, TURTLE, eyeMat, eyeGeo), b = B.fdBuildTurtle(g2, TURTLE, eyeMat, eyeGeo);
  assert.equal(a.parts.kind, 'turtle');
  for (const k of ['neck', 'head', 'jaw', 'legs', 'tail', 'arcs', 'arcList', 'glowMat']) assert.ok(a.parts[k], k);
  assert.equal(a.parts.legs.length, 4);
  assert.equal(a.body.material.color.getHex(), TURTLE.bodyColor);
  assert.ok(a.body.material.emissive, '溜め・被弾で emissiveIntensity を上げられる');
  assert.notEqual(a.body.material, b.body.material, '胴の材質は個体ごと(一体の被弾で全員が光らない)');
  assert.notEqual(a.parts.glowMat, b.parts.glowMat);
  assert.equal(a.body.geometry, b.body.geometry, '形は共有');
  assert.ok(volume(a.body.geometry) > 0, '甲羅は外向き');
  assert.ok(a.parts.arcList.every(m => m.visible === false), 'フェーズの弧は隠して作る');
  assert.ok(a.parts.arcList.every(m => m.material === a.parts.glowMat), '弧の材質は見えている結晶と同じ(戦闘中に新しいシェーダを作らない)');
  let lights = 0; g1.traverse(o => { if (o.isLight) lights++; });
  assert.equal(lights, 0);
  // 左の脚は鏡(scale.x = -1)。外へ開く符号を持つ
  assert.deepEqual(a.parts.legs.map(l => l.userData.side), [1, -1, 1, -1]);
});

test('母樹: 実際の three で作る。07 の部品名・蝶番の子(花弁の pivot)・蔓の節。胴の色は bodyColor。記憶の灯は隠す', () => {
  const B = loadBuilders();
  const g = new THREE.Group();
  const r = B.fdBuildBloom(g, BLOOM);
  const P = r.parts;
  assert.equal(P.kind, 'bloom');
  assert.equal(P.petals.length, 7);
  assert.ok(P.petals.every(h => h.children[0] && h.children[0].isObject3D), '07 は蝶番の子(children[0])を開け閉めする');
  assert.equal(P.vines.length, 4);
  assert.ok(P.vines.every(v => v.userData.segs.length === 4));
  assert.ok(P.pistil.isMesh && P.stem.isObject3D && P.head.isObject3D);
  assert.equal(r.body.material.color.getHex(), BLOOM.bodyColor);
  assert.equal(P.memories.visible, false);
  assert.equal(P.memories.material, P.glowMat);
  let lights = 0; g.traverse(o => { if (o.isLight) lights++; });
  assert.equal(lights, 0);
});

test('毎フレームの見た目: 状態を読むだけ。群れの位置を動かさない。衝撃波の溜めで結晶が強く光り、フェーズ 3 で花弁が開く', () => {
  const B = loadBuilders();
  const g = new THREE.Group(); g.position.set(3, 0, -2);
  const t = B.fdBuildTurtle(g, TURTLE, eyeMat, eyeGeo);
  const en = { group: g, special: null, hp: 100, hpMax: 100, phase: 1 };
  B.fdPoseTurtle(en, t.parts, 1.0, 1 / 60, 1);
  const calm = t.parts.glowMat.emissiveIntensity;
  en.special = 'shock';
  B.fdPoseTurtle(en, t.parts, 1.0, 1 / 60, 1);
  assert.ok(t.parts.glowMat.emissiveIntensity > calm);
  assert.deepEqual(g.position.toArray(), [3, 0, -2]);
  assert.deepEqual([en.special, en.hp, en.phase], ['shock', 100, 1]);

  const gb = new THREE.Group();
  const bl = B.fdBuildBloom(gb, BLOOM);
  const eb = { group: gb, special: null, hp: 100, hpMax: 100, phase: 1 };
  B.fdPoseBloom(eb, bl.parts, 0, 1 / 60, 1);
  const closed = bl.parts.petals[0].children[0].rotation.x;
  Object.assign(eb, { phase: 3, hp: 25 });
  B.fdPoseBloom(eb, bl.parts, 0, 1 / 60, 1.8);
  assert.ok(bl.parts.petals[0].children[0].rotation.x > closed, 'フェーズ 3 は花弁が大きく開く(rotation.x が 0 に近い)');
  eb.special = 'erupt';
  B.fdPoseBloom(eb, bl.parts, 0, 1 / 60, 1.8);
  assert.ok(bl.parts.petals[0].children[0].rotation.x < closed, '根の噴出の間は閉じる');
  assert.deepEqual(gb.position.toArray(), [0, 0, 0]);
});
