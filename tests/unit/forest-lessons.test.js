import test from 'node:test';
import assert from 'node:assert/strict';
import { createLessons, stepLessons, lessonText, FOREST_LESSONS } from '../../src/core/forest-lessons.js';

const base = { enabled: true, walked: 0, near: {}, fights: {}, hpK: 1, potions: 3, skillReady: true, used: {} };
const id = (L, o) => (stepLessons(L, { ...base, walked: 9, ...o }) || {}).id;

test('森の案内: 場所ごとに 1 つだけ出し、使ったら消えて戻らない', () => {
  const L = createLessons();
  assert.equal(stepLessons(L, base).id, 'move');
  assert.equal(id(L, {}), undefined);
  assert.equal(id(L, { fights: { first: true } }), 'attack');
  assert.equal(id(L, { fights: { first: true }, used: { attack: true } }), undefined);
  assert.equal(id(L, { near: { bridge: true } }), 'jump');
  assert.equal(id(L, { near: { bridge: true }, used: { jump: true } }), undefined);
  assert.equal(id(L, { fights: { second: true } }), 'dodge');
  assert.equal(id(L, { fights: { second: true }, used: { dodge: true } }), undefined);
  assert.equal(id(L, { fights: { third: true } }), 'skill');
  assert.equal(id(L, { fights: { third: true }, skillReady: false }), undefined);
  assert.equal(id(L, { fights: { third: true }, used: { skill: true } }), undefined);
  assert.equal(id(L, { near: { stone: true } }), undefined, '一度跳べば、二度目は出さない');
});

test('森の案内: 要る場面で先に使った操作は出さない。何もない所で押しただけなら、必要な所で出す。傷ついたら薬草が先。再訪では何も出さない', () => {
  const L = createLessons();
  id(L, { used: { dodge: true, jump: true } });
  assert.equal(id(L, { near: { bridge: true } }), 'jump');
  id(L, { fights: { first: true }, used: { dodge: true } });
  assert.equal(id(L, { fights: { second: true }, used: { attack: true } }), undefined);
  assert.equal(id(L, { hpK: 0.3 }), 'potion');
  assert.equal(id(L, { hpK: 0.3, potions: 0 }), undefined);
  assert.equal(stepLessons(createLessons(), { ...base, enabled: false }), null);
});

test('森の案内: どの機器にも短い文がある', () => {
  for (const l of FOREST_LESSONS) for (const d of ['touch', 'key', 'pad']) { const s = lessonText(l, d); assert.ok(s && s.length <= 24, `${l.id} ${d}`); }
  assert.equal(lessonText(null, 'key'), '');
});
