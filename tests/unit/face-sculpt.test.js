// CHARACTER-FACE-REBUILD-001: 立体に作り直した顔。採用した顔は通常の姿、作り直す前の顔は ?dev=1&face=old
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REVIEW_SCULPTS, REVIEW_NEXT, REVIEW_JOBS, REVIEW_CHARS, reviewCostumeDef, sculptFaceDef } from '../../src/core/character-costume.js';
import { ATLAS_FACE_EXPRESSIONS } from '../../src/core/atlas-face-spec.js';
import { blinkAmount, BLINK_SHAPE_MS, createAtlasFace } from '../../src/render/atlas-face.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const glb = f => { const b = fs.readFileSync(path.join(root, f)); return { b, js: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) }; };

test('比較用の顔は ?dev=1&face=… の、その職だけに出る', () => {
  const at = (q, k = 'warrior', job = null) => reviewCostumeDef(q, k, job);
  assert.equal(at('?dev=1&face=old'), REVIEW_SCULPTS.warrior.old);
  assert.equal(at('?dev=1&face=old', 'archer'), REVIEW_SCULPTS.archer.old);
  assert.equal(at('?dev=1&face=old', 'archer', 'hawkEye'), REVIEW_SCULPTS.hawkEye.old);
  assert.equal(at('?dev=1&face=old', 'warrior', 'battleKnight'), REVIEW_SCULPTS.battleKnight.old);
  assert.equal(at('?dev=1&face=new'), REVIEW_NEXT.warrior);   // 採用済み
  assert.equal(at('?dev=1&face=new', 'archer'), REVIEW_NEXT.archer);
  for (const q of ['', '?face=old', '?dev=1', '?dev=1&face=A', '?dev=1&face=constructor', '?dev=0&face=old']) assert.equal(at(q), REVIEW_NEXT.warrior, q);
  assert.equal(at('?dev=1&face=new', 'warrior', 'battleKnight'), REVIEW_JOBS.battleKnight);   // 採用済み
  assert.equal(at('?dev=1&face=new', 'archer', 'hawkEye'), REVIEW_JOBS.hawkEye);
  assert.equal(at('?dev=1&face=old', 'rogue', 'berserker'), REVIEW_SCULPTS.berserker.old);
  assert.equal(at('?dev=1&face=new', 'rogue', 'berserker'), REVIEW_JOBS.berserker);   // 採用済み
  assert.equal(at('?dev=1&face=old', 'mage'), REVIEW_SCULPTS.mage.old);
  assert.equal(at('?dev=1&face=new', 'mage'), REVIEW_NEXT.mage);   // 採用済み
  assert.equal(at('?dev=1&face=old', 'mage', 'archmage'), REVIEW_SCULPTS.archmage.old);
  for (const q of ['', '?face=old', '?dev=1', '?dev=1&face=new']) assert.equal(at(q, 'mage', 'archmage'), REVIEW_JOBS.archmage, q);   // 採用済み
  assert.equal(sculptFaceDef('?dev=1&face=old', 'warrior', 'wanderer'), REVIEW_SCULPTS.wanderer.old);
  for (const q of ['', '?face=old', '?dev=1', '?dev=1&face=new']) assert.equal(sculptFaceDef(q, 'warrior', 'wanderer'), null, q);
  assert.equal(at('?dev=1&face=new', 'rogue'), REVIEW_NEXT.rogue);   // 採用済み
  assert.equal(at('?dev=1&face=old', 'rogue'), REVIEW_SCULPTS.rogue.old);
  for (const q of ['', '?face=old', '?dev=1']) assert.equal(at(q, 'rogue'), REVIEW_NEXT.rogue, q);
  assert.equal(at('', 'archer', 'hawkEye'), REVIEW_JOBS.hawkEye);
  assert.equal(at('?dev=1&face=new', 'archer', 'battleKnight'), REVIEW_NEXT.archer);
  assert.equal(at('?dev=1&costume=old&face=old'), null);
  // CHARACTER-HAIR-REBUILD-001: 9 キャラの作り直す前の髪は ?dev=1&face=prev の時だけ(新しい髪は採用済み)
  for (const [k, job, who] of [['warrior'], ['archer'], ['mage'], ['rogue'], ['warrior', 'battleKnight'], ['archer', 'hawkEye'], ['mage', 'archmage'], ['rogue', 'berserker']].map(([a, b]) => [a, b || null, b || a])) {
    assert.equal(at('?dev=1&face=prev', k, job), REVIEW_SCULPTS[who].prev, who);
    assert.equal(at('?face=prev', k, job), job ? REVIEW_JOBS[job] : REVIEW_NEXT[k], who);
  }
  assert.equal(sculptFaceDef('?dev=1&face=prev', 'warrior', 'wanderer'), REVIEW_SCULPTS.wanderer.prev);
});

const sculpted = Object.entries({ 剣士: REVIEW_NEXT.warrior, 弓師: REVIEW_NEXT.archer, 鷹の目: REVIEW_JOBS.hawkEye, 戦騎士: REVIEW_JOBS.battleKnight, バーサーカー: REVIEW_JOBS.berserker, 魔法使い: REVIEW_NEXT.mage, 魔導士: REVIEW_JOBS.archmage, 影の旅人: REVIEW_CHARS.wanderer, 盗賊: REVIEW_NEXT.rogue });
// vite.config.js の REVIEW_ASSETS(プレビューに出す GLB)の並びを、書いてあるとおりに評価する
const ROUTES = new Function('return ' + fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8').match(/const REVIEW_ASSETS = (\[[\s\S]*?\n\]);/)[1])().map(a => a.route);
for (const d of Object.values(REVIEW_SCULPTS).flatMap(o => Object.values(o))) test(`${d.label}: 公開版に入らず、プレビューには出る`, () => {
  assert.ok(ROUTES.includes(d.url), d.url);
  assert.equal(fs.existsSync(path.join(root, 'public', d.url)), false);
  assert.equal(crypto.createHash('sha256').update(glb(d.source).b).digest('hex').slice(0, 12), d.version);
});
sculpted.push(...Object.values(REVIEW_SCULPTS).map(o => [o.prev.label, o.prev]));
for (const [k, d] of sculpted) test(`${k}の立体の顔: 版・容量・表情の形`, () => {
  const { b, js } = glb(d.source);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex').slice(0, 12), d.version);
  assert.equal(b.length, d.bytes);
  assert.ok(b.length <= d.budget.bytes, `${b.length} bytes`);
  const m = js.meshes.find(q => /_face$/.test(q.name));
  assert.deepEqual(m.extras.targetNames, ATLAS_FACE_EXPRESSIONS.slice(1));   // 無表情 = 元の形
  assert.equal(m.primitives[0].targets.length, 8);
  const tris = js.accessors[m.primitives[0].indices].count / 3;
  assert.ok(tris < 3200, `${tris} tris`);
  const all = re => js.meshes.filter(q => re.test(q.name)).reduce((n, q) => n + q.primitives.reduce((t, r) => t + js.accessors[r.indices].count / 3, 0), 0);
  assert.ok(all(/^(?!.*_LOD)/) <= d.budget.tris && all(/_LOD1$/) <= d.budget.lod1Tris && all(/_LOD2$/) <= d.budget.lod2Tris, '体ごとの面数');
});

test('まだ採用していない顔は、通常の姿に入っていない', () => {
  for (const [who, o] of Object.entries(REVIEW_SCULPTS)) {
    const face = glb((REVIEW_NEXT[who] || REVIEW_JOBS[who] || REVIEW_CHARS[who]).source).js.meshes.find(q => /_face$/.test(q.name)).primitives[0];
    assert.equal(!!face.targets, !o.new, who);
  }
});

test('まばたき: 閉じて開き、終わりは 0', () => {
  assert.equal(blinkAmount(0), 0);
  assert.equal(blinkAmount(80), 1);
  assert.equal(blinkAmount(BLINK_SHAPE_MS), 0);
  assert.ok(blinkAmount(30) > .3 && blinkAmount(30) < .7);
});

const fakeMesh = shaped => ({
  material: { map: { clone: () => ({ repeat: { set(){} }, offset: { set(x, y){ this.x = x; this.y = y; } }, dispose(){} }) }, clone(){ return { dispose(){} }; } },
  ...(shaped ? { morphTargetDictionary: Object.fromEntries(ATLAS_FACE_EXPRESSIONS.slice(1).map((e, i) => [e, i])), morphTargetInfluences: Array(8).fill(0) } : {}),
});
test('表情を替えると形も替わる。形の無い顔は今まで通り', () => {
  const m = fakeMesh(true), f = createAtlasFace(m);
  assert.deepEqual(m.morphTargetInfluences, Array(8).fill(0));
  f.set('joy', { instant: true });
  assert.equal(m.morphTargetInfluences[0], 1);
  f.set('pain', { instant: true });
  assert.equal(m.morphTargetInfluences[0], 0);
  assert.equal(m.morphTargetInfluences[7], 1);
  f.set('neutral', { instant: true });
  assert.ok(m.morphTargetInfluences.every(v => v === 0));
  f.set('joy');
  f.set('joy', { instant: true });   // 途中の形で止まらない
  assert.equal(m.morphTargetInfluences[0], 1);
  const old = createAtlasFace(fakeMesh(false));
  assert.equal(old.set('joy', { instant: true }), true);
  assert.equal(old.cur, 'joy');
});
test('描画が遅くても、まばたきの閉じた形が 1 コマは出る', t => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Math, 'random', () => 0);
  const m = fakeMesh(true), seen = [], pics = [];
  createAtlasFace(m);
  for (let i = 0; i < 40; i++) { now += 250; m.onBeforeRender(); seen.push(m.morphTargetInfluences[m.morphTargetDictionary.closed]); const o = m.material.map.offset; pics.push(o.x + ',' + o.y); }
  assert.ok(seen.includes(1));
  assert.ok(pics.includes(6 % 3 / 3 + ',' + 2 / 3), '閉じた絵');
  assert.equal(pics.at(-1), '0,0', '終われば元の絵');
  assert.ok(seen.filter(v => v === 0).length > 30);
});
