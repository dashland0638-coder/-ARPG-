/* CHARACTER-VISUAL-REBUILD-002(DEC-055): 衣装パターン(新メイン / 旧衣装)。
     ・既定は main。セーブ・URL の無い値・不正な値は main へ戻す(旧セーブの互換)
     ・影の旅人は常に legacy(DEC-034 の完成形)
     ・8 職すべてに新衣装の配色・質感・髪・組み立てがある(色だけの違いにしない: 職ごとの組み立て関数)
     ・旧衣装の組み立て(06)はそのまま残り、新衣装は MAIN のときだけ通る
     ・衣装はステータス・判定・武器・モーションを読まない */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  OUTFIT_KEYS, DEFAULT_OUTFIT, OUTFIT_LABEL, normalizeOutfit, outfitFromSearch, nextOutfit, outfitFor,
  MAIN_KEYS, MAIN_PALETTE, resolveMainPalette, mainRoleFinish, mainFaceFor, mainHairFor, MAIN_HAIR, MAIN_CONCEPT,
} from '../../src/render/outfit-pattern.js';

const read = f => fs.readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
const src06 = read('06-player-enemy.js'), src06c = read('06c-outfit-main.js');

test('既定は新メイン衣装。キーは main / legacy の 2 つ', () => {
  assert.deepEqual(OUTFIT_KEYS, ['main', 'legacy']);
  assert.equal(DEFAULT_OUTFIT, 'main');
  assert.equal(OUTFIT_LABEL.main, '新衣装');
  assert.equal(OUTFIT_LABEL.legacy, '旧衣装');
});

test('normalizeOutfit: 無い値・不正な値は main(旧セーブの互換)、正しい値はそのまま', () => {
  for(const v of [undefined, null, '', 'x', 0, {}, 'MAIN']) assert.equal(normalizeOutfit(v), 'main');
  assert.equal(normalizeOutfit('legacy'), 'legacy');
  assert.equal(normalizeOutfit('main'), 'main');
});

test('nextOutfit: main ⇄ legacy を交互に切り替える', () => {
  assert.equal(nextOutfit('main'), 'legacy');
  assert.equal(nextOutfit('legacy'), 'main');
  assert.equal(nextOutfit(undefined), 'legacy');
});

test('outfitFromSearch: dev=1 のときだけ読む(本番の URL では衣装を変えない)', () => {
  assert.equal(outfitFromSearch('?outfit=legacy'), null);
  assert.equal(outfitFromSearch('?dev=1&outfit=legacy'), 'legacy');
  assert.equal(outfitFromSearch('?dev=1&outfit=main'), 'main');
  assert.equal(outfitFromSearch('?dev=1&outfit=bad'), null);
  assert.equal(outfitFromSearch('?dev=1'), null);
});

test('outfitFor: 影の旅人は常に legacy、他は選んだ衣装', () => {
  assert.equal(outfitFor('main', 'wanderer'), 'legacy');
  assert.equal(outfitFor('main', undefined), 'main');
  assert.equal(outfitFor('legacy', undefined), 'legacy');
  assert.equal(outfitFor(undefined, undefined), 'main');
});

test('8 職すべてに新衣装の配色・質感・髪・意匠・組み立てがある', () => {
  assert.deepEqual([...MAIN_KEYS].sort(), ['archer', 'archmage', 'battleKnight', 'berserker', 'hawkEye', 'mage', 'rogue', 'warrior']);
  const roles = ['main', 'sub', 'accent', 'layer', 'hat', 'trim', 'boot', 'leather', 'metal', 'cape', 'fur', 'orn', 'hair'];
  for(const k of MAIN_KEYS){
    const pal = resolveMainPalette(k);
    assert.ok(pal, k);
    for(const r of roles) assert.equal(typeof pal[r], 'number', `${k}.${r}`);
    assert.ok(mainRoleFinish(k), k);
    assert.ok(MAIN_HAIR[k], `髪 ${k}`);
    assert.ok(MAIN_CONCEPT[k], `意匠 ${k}`);
    assert.match(src06c, new RegExp(`MAIN_BUILDERS\\.${k} = function`), `組み立て ${k}`);
  }
});

test('8 職の配色は互いに別(色違いの複製にしない: 上着の色が全職で異なる)', () => {
  const mains = MAIN_KEYS.map(k => resolveMainPalette(k).main);
  assert.equal(new Set(mains).size, MAIN_KEYS.length);
});

test('上位職は基礎職の顔(同じ人物)、髪は職の行', () => {
  assert.deepEqual(mainFaceFor('warrior'), mainFaceFor('nope'));
  assert.notDeepEqual(mainHairFor('berserker').locks, mainHairFor('rogue').locks);
  assert.notDeepEqual(mainHairFor('archmage').locks, mainHairFor('mage').locks);
});

test('素材の描き分け: 革・金属・布が別の質感', () => {
  for(const k of MAIN_KEYS){
    const f = mainRoleFinish(k);
    assert.equal(f.leather, 'leather');
    assert.equal(f.metal, 'metal');
    assert.notEqual(f.main, f.metal);
  }
});

test('06: 旧衣装の組み立ては残し、新衣装は MAIN のときだけ通る', () => {
  assert.match(src06, /const MAIN = OUTFIT === 'main';/);
  assert.match(src06, /if\(MAIN\) mainStripLegacyDecor\(/);
  assert.match(src06, /if\(MAIN\) buildMainOutfit\(\{/);
  assert.match(src06, /if\(P\.outfit === 'main'\)\{ applyMainJobVisual\(uj\.key\); return; \}/);
  // 旧衣装の職の装飾(剣士の兜の系統など)は消していない: 上位職の旧衣装の分岐はそのまま
  for(const k of ['battleKnight', 'berserker', 'archmage', 'hawkEye']) assert.match(src06, new RegExp(`uj\\.key === '${k}'`));
});

test('衣装は見た目だけ: 新衣装のコードはステータス・判定・速度を書かない', () => {
  for(const w of ['state.stats', 'state.hp', 'hitRadius', 'moveSpeed', 'recomputeStats', 'state.atk', 'state.def']){
    assert.ok(!src06c.includes(w), w);
  }
});

test('セーブ: 衣装を保存し、読むときは正規化する(無い旧セーブは main)', () => {
  const save = read('09-save-load.js');
  assert.match(save, /outfit:normalizeOutfit\(state\.outfit\)/);
  assert.match(save, /state\.outfit = outfitFromSearch\(location\.search\) \|\| normalizeOutfit\(data\.outfit\);/);
  const boot = read('14-hud-boot.js');
  assert.match(boot, /state\.outfit = outfitFromSearch\(location\.search\) \|\| DEFAULT_OUTFIT;/);
});

test('メニュー: 衣装の切り替えボタンが既存のメニューにある', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="menu-outfit"/);
  const input = read('10-input.js');
  assert.match(input, /setPlayerOutfit\(nextOutfit\(state\.outfit\)\)/);
});

test('描画の数: 部品は親 × Material ごとに 1 メッシュへ結合する', () => {
  assert.match(src06c, /mergeGeometries\(b\.geos, false\)/);
  assert.match(src06c, /const key = idOf\(parent\) \+ ':' \+ mat\.uuid/);
});
