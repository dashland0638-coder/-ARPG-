// @ts-check
/* CHARACTER-REBUILD-004-G: iPhone 実機確認用の作業用剣士(?dev=1&body=sheet&costume=review)。
 *   ・テスト専用 URL の時だけ dev-review/warrior_wm4_sheet.glb を読み、設定画の体に付ける(版・commit を帯に出す)
 *   ・その URL でなければ読まない(通常プレイ・body=sheet だけは今まで通り)
 *   ・読めなければ赤い帯で失敗を出し、古い姿(レガシーの体・出荷用 GLB)を代わりに出さない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';
import { REVIEW_COSTUMES } from '../src/core/character-costume.js';

const R = REVIEW_COSTUMES.warrior;
const SEED = {
  v: 2, selectedClass: 'warrior', selectedGender: 'male', selectedPersonality: 'cautious',
  playerName: '剣士', allocPoints: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
  level: 5, xp: 0, xpToNext: 999999, levelGrowth: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
  equipLevel: 0, inventory: { gold: 0, gem: 0, potion: 0, shard: 0, mppotion: 0 },
  equipmentInventory: [], equipped: { weapon: null, upper: null, lower: null },
  skills: {}, ranks: {}, freeRanks: 0, unlockedSphereNodes: ['root'], spherePoints: 0,
  bossClears: {}, learnedBossAbilities: [], equippedBossAbilities: [], learnedBossSkills: [],
  scenarioClears: {}, clearedScenarios: {}, routeCombosSeen: {},
};

async function start(page, query) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { get player(){ return player; } };` });
  });
  await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), SEED);
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#cc-continue-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
}

/* 姿の中で、ゲームのカメラ(層 0)に写るメッシュの数 */
const shownMeshes = page => page.evaluate(() => {
  let n = 0;
  /** @type {any} */ (window).__game.player.traverse(/** @param {any} o */ o => {
    if (o.isMesh && o.visible && (o.layers.mask & 1) && !o.userData.isXray) n++;
  });
  return n;
});

test.describe('CHARACTER-REBUILD-004-G: 実機確認用の作業用剣士', () => {
  test('テスト専用 URL で作業用 GLB を読み、版と commit を帯に出す。エラーなし', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const glb = [];
    page.on('request', r => { if (r.url().includes('.glb')) glb.push(new URL(r.url()).pathname); });
    await start(page, '?dev=1&body=sheet&costume=review');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 30_000 });
    const badge = page.locator('#review-costume');
    await expect(badge).toContainText(R.file);
    await expect(badge).toContainText('commit ' + R.commit);
    await expect(badge).toContainText('v ' + R.version);
    const info = await page.evaluate(() => /** @type {any} */ (window).__costume.info());
    expect(info.active).toBe('main');
    expect(info.review).toMatchObject({ file: R.file, commit: R.commit, version: R.version });
    expect(info.asset.status).toBe('ready');
    expect(info.asset.url).toContain('dev-review/warrior_wm4_sheet.glb');
    // 出荷用 GLB は読まない
    expect(glb.some(p => p.endsWith('/warrior_main.glb'))).toBe(false);
    expect(await shownMeshes(page)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('テスト専用 URL でなければ作業用 GLB を読まない(body=sheet だけ・通常プレイ)', async ({ page }) => {
    test.setTimeout(90_000);
    const glb = [];
    page.on('request', r => { if (r.url().includes('dev-review/')) glb.push(r.url()); });
    await start(page, '?dev=1&body=sheet');
    await page.waitForTimeout(1500);
    await expect(page.locator('#review-costume')).toHaveCount(0);
    expect(glb).toEqual([]);
    const info = await page.evaluate(() => /** @type {any} */ (window).__costume.info());
    expect(info.review).toBeNull();
  });

  test('読み込みに失敗したら赤い帯を出し、古い姿を代わりに出さない', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route('**/dev-review/**', route => route.fulfill({ status: 404, body: 'missing' }));
    await start(page, '?dev=1&body=sheet&costume=review');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'ERROR', { timeout: 30_000 });
    const badge = page.locator('#review-costume');
    await expect(badge).toContainText('nothing shown in its place');
    await expect(badge).toContainText(R.file);
    expect(await shownMeshes(page)).toBe(0);
    await page.waitForTimeout(800);
    expect(await shownMeshes(page)).toBe(0);
  });

  test('顔確認モード(縦向き)でも作業用 GLB の名前・commit・版・状態を情報行に出す', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 402, height: 874 });
    const errors = watchErrors(page);
    await openGame(page, { dev: false, base: '/?dev=1&body=sheet&costume=review' });
    await page.click('#open-face-preview-btn');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume-preview', 'OK', { timeout: 30_000 });
    const info = page.locator('#face-preview .fp-body-info');
    await expect(info).toContainText(`[REVIEW] ${R.file} ${R.commit} v${R.version} OK`);
    expect(errors).toEqual([]);
  });
});
