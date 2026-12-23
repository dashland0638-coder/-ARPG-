// CHARACTER-PIPELINE-001(DEC-055)の単体テスト: 衣装の登録と選び方(src/core/character-costume.js)と、
// セーブへの純追加(09-save-load.js)。旧セーブ・壊れたセーブ・上位職・影の旅人でいつもレガシーへ戻れること。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COSTUME_MAIN, COSTUME_LEGACY, COSTUME_CLASS_KEYS, MAIN_COSTUMES, defaultCostume, hasMainCostume,
  sanitizeCostumes, selectedCostume, activeCostume, toggledCostumes, costumeLabel,
  costumeAssetPath, costumeMarker, mainCostumeRequested,
} from '../../src/core/character-costume.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('登録: 4 系列(8 職)すべてに新メインの行があり、剣士だけが ready(GLB が public/ にある)', () => {
  assert.deepEqual(COSTUME_CLASS_KEYS.slice().sort(), ['archer', 'mage', 'rogue', 'warrior']);
  for (const k of COSTUME_CLASS_KEYS) assert.ok(MAIN_COSTUMES[k], k);
  assert.equal(MAIN_COSTUMES.warrior.status, 'ready');
  assert.ok(fs.existsSync(path.join(root, 'public', MAIN_COSTUMES.warrior.url)), 'GLB が配置されている');
  for (const k of ['mage', 'archer', 'rogue']) {
    assert.equal(MAIN_COSTUMES[k].status, 'planned');
    assert.equal(hasMainCostume(k), false);
    assert.equal(defaultCostume(k), COSTUME_LEGACY, `${k}: GLB が無い間はレガシーが既定`);
  }
  assert.equal(hasMainCostume('warrior'), true);
  assert.equal(defaultCostume('warrior'), COSTUME_MAIN, '剣士は新メインが既定パターン');
  assert.equal(hasMainCostume('battleKnight'), false, '上位職のキーは系列の行を使う(独自の行は持たない)');
});

test('sanitizeCostumes: 旧セーブ(キー無し)・壊れた値・知らない職を捨てる', () => {
  assert.deepEqual(sanitizeCostumes(undefined), {});
  assert.deepEqual(sanitizeCostumes(null), {});
  assert.deepEqual(sanitizeCostumes('main'), {});
  assert.deepEqual(sanitizeCostumes(['main']), {});
  assert.deepEqual(sanitizeCostumes({ warrior: 'legacy', mage: 'main', ninja: 'main', rogue: 42 }), { warrior: 'legacy', mage: 'main' });
});

test('selectedCostume / activeCostume: 新メインは「選択・基礎職・影の旅人でない・GLB 読込済」が揃った時だけ', () => {
  assert.equal(selectedCostume({}, 'warrior'), COSTUME_MAIN);
  assert.equal(selectedCostume({ warrior: 'legacy' }, 'warrior'), COSTUME_LEGACY);
  const base = { costumes: {}, classKey: 'warrior', job: null, charKey: null, assetReady: true };
  assert.equal(activeCostume(base), COSTUME_MAIN);
  assert.equal(activeCostume({ ...base, assetReady: false }), COSTUME_LEGACY, '読み込み前・失敗はレガシー');
  assert.equal(activeCostume({ ...base, job: 'battleKnight' }), COSTUME_LEGACY, '上位職の転身中はレガシー(転身の装飾を壊さない)');
  assert.equal(activeCostume({ ...base, charKey: 'wanderer' }), COSTUME_LEGACY, '影の旅人はレガシー');
  assert.equal(activeCostume({ ...base, costumes: { warrior: 'legacy' } }), COSTUME_LEGACY);
  assert.equal(activeCostume({ ...base, classKey: 'mage', costumes: { mage: 'main' } }), COSTUME_LEGACY, 'GLB の無い職は選んでもレガシー');
});

test('toggledCostumes: 新メイン ↔ レガシー。元の値は変えない。新メインの無い職はレガシーのまま', () => {
  const c0 = {};
  const c1 = toggledCostumes(c0, 'warrior');
  assert.deepEqual(c0, {}, '元の値は変えない');
  assert.deepEqual(c1, { warrior: 'legacy' });
  assert.deepEqual(toggledCostumes(c1, 'warrior'), { warrior: 'main' });
  assert.deepEqual(toggledCostumes({ warrior: 'legacy' }, 'mage'), { warrior: 'legacy', mage: 'legacy' });
  assert.equal(costumeLabel(COSTUME_MAIN), '新メイン');
  assert.equal(costumeLabel(COSTUME_LEGACY), 'レガシー');
});

test('セーブ: costumes は純追加の項目(書く時も読む時も sanitizeCostumes を通す。SAVE_VERSION は変えない)', () => {
  const s09 = fs.readFileSync(path.join(root, 'src/legacy/parts/09-save-load.js'), 'utf8');
  assert.match(s09, /costumes:sanitizeCostumes\(state\.costumes\)/);
  assert.match(s09, /state\.costumes = sanitizeCostumes\(data\.costumes\)/);
  const st = fs.readFileSync(path.join(root, 'src/core/state.js'), 'utf8');
  assert.match(st, /costumes:\{\}/);
});

test('予算: 新メインの行はモバイルの上限を持つ(GLB の実測は character-glb-asset.test.js)', () => {
  const b = MAIN_COSTUMES.warrior.budget;
  assert.ok(b.tris <= 30000 && b.lod1Tris <= 16000 && b.materials === 1 && b.textureMax <= 1024 && b.bytes <= 2_800_000);
  assert.equal(MAIN_COSTUMES.warrior.weaponKey, 'greatsword', '剣士の既定の武器(weaponDefFor の主武器)');
});

test('costumeAssetPath / costumeMarker: 版つき URL と、表示中の衣装を示す印', () => {
  const def = MAIN_COSTUMES.warrior;
  assert.equal(costumeAssetPath(def), `${def.url}?v=${def.version}`);
  assert.equal(costumeAssetPath({ url: '/a.glb' }), '/a.glb');
  assert.equal(costumeAssetPath(null), null);
  assert.equal(costumeMarker(COSTUME_MAIN, def), `main:${def.id}:${def.design}:${def.version}`);
  assert.equal(costumeMarker(COSTUME_LEGACY, def), COSTUME_LEGACY);
  assert.equal(costumeMarker(COSTUME_MAIN, null), COSTUME_LEGACY);
});

test('mainCostumeRequested: 新メインは ?dev=1&costume=main だけ(通常プレイ・?dev=1 だけは今の姿。DEC-067 N-42)', () => {
  assert.equal(mainCostumeRequested('?dev=1&costume=main'), true);
  for (const q of ['', '?dev=1', '?costume=main', '?dev=0&costume=main', '?dev=1&body=sheet&costume=next', '?dev=1&costume=legacy', null]) assert.equal(mainCostumeRequested(q), false, String(q));
});
