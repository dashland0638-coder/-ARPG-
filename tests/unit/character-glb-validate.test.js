// CHARACTER-REBUILD-004-B: 読み込み時の検査が、別の衣装の GLB・id の無い GLB を拒むこと(黙って取り違えない)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCostumeGltf, costumeIdOf, recordCostumeProblem, costumeAssetProblems } from '../../src/render/character-glb.js';

const stub = ids => ({ scene: { traverse(fn) { for (const id of ids) fn({ userData: id ? { sf_costume: id } : {} }); } } });

test('costumeIdOf: 最初の sf_costume、無ければ null', () => {
  assert.equal(costumeIdOf(stub([null, 'warrior_main'])), 'warrior_main');
  assert.equal(costumeIdOf(stub([null])), null);
});

test('validateCostumeGltf: 別の衣装 id・id 無しは問題として返す。expectId が無ければ id は見ない', () => {
  assert.ok(validateCostumeGltf(stub(['other']), 'warrior_main').includes('costume id other (expected warrior_main)'));
  assert.ok(validateCostumeGltf(stub([null]), 'warrior_main').includes('costume id none (expected warrior_main)'));
  assert.ok(!validateCostumeGltf(stub(['warrior_main']), 'warrior_main').some(b => b.startsWith('costume id')));
  assert.ok(!validateCostumeGltf(stub(['other'])).some(b => b.startsWith('costume id')));
});

test('recordCostumeProblem: 記録に残る(log=false は console に出さない)', () => {
  const n = costumeAssetProblems().length;
  recordCostumeProblem('/x.glb', 'attach failed: test', { log: false });
  const p = costumeAssetProblems();
  assert.equal(p.length, n + 1);
  assert.equal(p[n].url, '/x.glb');
  assert.equal(p[n].error, 'attach failed: test');
});
