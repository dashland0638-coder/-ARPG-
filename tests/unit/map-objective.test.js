import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAP_OBJECTIVES, OBJECTIVE_KINDS, createObjectiveLedger, syncObjectiveFoes } from '../../src/core/map-objective.js';

const read = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
const names = ['manorHall-1', 'manorHall-2', 'manorHall-3', 'manorHall-4'];

test('台帳の表: 種類は決めた8種、必要な数は洋館に置く敵の数と同じ', () => {
  const ai = read('07-ai-combat.js');
  for(const [id, o] of Object.entries(MAP_OBJECTIVES)){
    assert.ok(OBJECTIVE_KINDS.includes(o.kind));
    if(o.kind === 'switch') continue;   // 敵ではなく機構を数える(tests/unit/tower-train.test.js)
    assert.equal(ai.match(new RegExp(`\\{(?:hp|roomTag)[^\\n]*roomTag:'${id}'|\\{roomTag:'${id}'`, 'g')).length, o.need, id);
  }
});

test('同じ敵を何度知らせても1つ。知らない名前は数えない', () => {
  const L = createObjectiveLedger(), log = []; L.onProgress(e => log.push(e));
  L.begin('manorHall', names);
  assert.equal(L.mark('manorHall', 'manorHall-1'), true);
  assert.equal(L.mark('manorHall', 'manorHall-1'), false);
  assert.equal(L.mark('manorHall', 'よその敵'), false);
  assert.deepEqual(L.progress('manorHall'), { id: 'manorHall', started: true, done: 1, need: 4, complete: false });
  names.forEach(n => L.mark('manorHall', n));
  assert.equal(L.progress('manorHall').complete, true);
  assert.deepEqual(log.map(e => e.finished), [false, false, false, true]);
});

test('敵が出る前は「未開始」で、達成ではない', () => {
  const L = createObjectiveLedger();
  assert.deepEqual(L.progress('manorDeep'), { id: 'manorDeep', started: false, done: 0, need: 4, complete: false });
  assert.equal(L.begin('manorDeep', []), false);
});

test('一度達成したら、敵が復活しても戻らない。やり直す時だけ 0 に戻る', () => {
  const L = createObjectiveLedger(), foes = names.map(() => ({ dead: true })), opt = { present: () => true, restore(){} };
  const list = names.map((name, i) => ({ id: 'manorHall', name, foe: foes[i] }));
  L.begin('manorHall', names); syncObjectiveFoes(L, list, opt); assert.equal(L.progress('manorHall').complete, true);
  foes.forEach(f => { f.dead = false; }); syncObjectiveFoes(L, list, opt); assert.equal(L.progress('manorHall').complete, true);
  L.reset(); syncObjectiveFoes(L, list, opt); assert.equal(L.progress('manorHall').done, 0);
});

test('倒されずに消えた敵は1度だけ持ち場へ戻し、2度目は数えて進める', () => {
  const L = createObjectiveLedger(), calls = [], foe = { dead: false };
  L.begin('manorHall', names);
  const list = [{ id: 'manorHall', name: names[0], foe, retried: false }], opt = { present: () => false, restore: () => calls.push('restore'), giveUp: () => calls.push('giveUp') };
  syncObjectiveFoes(L, list, opt); assert.equal(L.progress('manorHall').done, 0);
  syncObjectiveFoes(L, list, opt); assert.equal(L.progress('manorHall').done, 1);
  syncObjectiveFoes(L, list, opt); assert.deepEqual(calls, ['restore', 'giveUp']);
});

test('つなぎ込み: 世界の破棄・敵の配置・やり直しで台帳も揃って動く', () => {
  assert.match(read('02-world-common.js'), /enemies = \[\];\n    clearMapObjectives\(\);/);
  assert.match(read('07-ai-combat.js'), /beginMapObjectives\(\);/);
  assert.match(read('12-progression-ui.js'), /resetMapObjectives\(\);\n    closeAllDoors\(\);/);
});
