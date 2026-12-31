/* 時計塔の欠けた歯車(core/tower-train.js、MCI-5) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAP_OBJECTIVES, createObjectiveLedger } from '../../src/core/map-objective.js';
import { GEAR_DROP_SEC, TRAIN_ID, TRAIN_NAMES, TRAIN_STATIONS, gearDrop, trainDone, trainMinute, trainStation } from '../../src/core/tower-train.js';
import { makeTowerTrain } from '../../src/render/tower-train.js';

test('台帳の数・歯車の数・掛ける所が同じ。何度動かしても 1 つ', () => {
  assert.equal(MAP_OBJECTIVES[TRAIN_ID].need, TRAIN_NAMES.length);
  assert.deepEqual(TRAIN_STATIONS.map(s => s.name), [...TRAIN_NAMES]);
  const L = createObjectiveLedger(); L.begin(TRAIN_ID, [...TRAIN_NAMES]);
  assert.equal(L.mark(TRAIN_ID, 'bell'), true); assert.equal(L.mark(TRAIN_ID, 'bell'), false); assert.equal(L.progress(TRAIN_ID).done, 1);
});
test('済んだ機構: 動かした物と、もう通り過ぎた階の物', () => {
  const off = { hand: false, wheel: false, bell: false };
  assert.deepEqual(trainDone({ ...off, top: 1 }), []);
  assert.deepEqual(trainDone({ ...off, hand: true, top: 1 }), ['hand']);
  assert.deepEqual(trainDone({ ...off, top: 4 }), ['hand', 'wheel']);
  assert.deepEqual(trainDone({ ...off, top: 5 }), ['hand', 'wheel', 'bell']);
  assert.equal(trainStation(3), null);
});
test('歯車は上から落ちて軸で止まり、針は七時十三分から一分ずつ進む', () => {
  assert.equal(gearDrop(0), 1.6); assert.ok(Math.abs(gearDrop(GEAR_DROP_SEC)) < 1e-9); assert.ok(Math.abs(gearDrop(9)) < 1e-9);
  assert.deepEqual([0, 1, 2, 3, 9].map(trainMinute), [13, 14, 15, 16, 16]);
});
test('装置: 空きは軸だけ。点光源を持たず、描画は 7 回まで', () => {
  const T = makeTowerTrain(); T.update(0.1, [null, null, null]);
  assert.deepEqual(T.gears.map(g => g.visible), [false, false, false]);
  T.update(0.1, [2, 0, null]); assert.deepEqual(T.gears.map(g => g.visible), [true, true, false]); assert.ok(T.gears[1].position.z > 1);
  let n = 0; T.group.traverse(o => { assert.ok(!o.isLight); if(o.isMesh) n++; }); assert.ok(n <= 7);
});
test('装置は機構の条件を読むだけで、書き換えない', () => {
  const s = fs.readFileSync(new URL('../../src/legacy/parts/03-dungeons-mansion-temple.js', import.meta.url), 'utf8');
  const f = s.slice(s.indexOf('function updateTowerTrain('), s.indexOf('function towerToggleWall('));
  assert.doesNotMatch(f, /M\.(hand|wheel|lift|rings)(\.\w+)?\s*=[^=]/);
});
