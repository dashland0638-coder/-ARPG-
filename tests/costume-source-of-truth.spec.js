// @ts-check
/* CHARACTER-REBUILD-004-B(DESIGN-SOURCE-OF-TRUTH-001): 表示される剣士の衣装が「承認された最新の GLB」であることの検証。
 *
 * ・<html data-costume> に表示中の衣装の印(main:<id>:<design>:<version>)が出る。version は出荷 GLB の sha256 の先頭
 *   (tests/unit/character-glb-asset.test.js が GLB と version の一致を確かめる)
 * ・GLB の URL は ?v=<version> つき(GLB を更新したら URL が変わり、ブラウザの HTTP キャッシュが古い GLB を返さない)
 * ・通常プレイ(?dev=1 無し)とテストモード(?dev=1)で同じ印
 * ・キャッシュ無効でも同じ印
 * ・GLB の読み込みに失敗したら黙ってレガシーにしない: console.error で失敗した URL を出し、開発時は画面上部に赤い帯を出す
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';
import { MAIN_COSTUMES, COSTUME_MAIN, costumeMarker, costumeAssetPath } from '../src/core/character-costume.js';

const DEF = MAIN_COSTUMES.warrior;
const MARK = costumeMarker(COSTUME_MAIN, DEF);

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

async function continueAsWarrior(page, { dev }) {
  await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), SEED);
  const glbRequests = [];
  page.on('request', r => { if (r.url().includes('/warrior_main.glb')) glbRequests.push(r.url()); });
  await openGame(page, { dev });
  await page.click('#cc-continue-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
  return glbRequests;
}
const marker = page => page.evaluate(() => document.documentElement.dataset.costume);

test.describe('CHARACTER-REBUILD-004-B 表示される衣装 = 承認された最新の GLB', () => {
  for (const dev of [false, true]) {
    test(`${dev ? 'テストモード(?dev=1)' : '通常プレイ'}: 版つき URL の GLB を読み、印が ${MARK}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      const reqs = await continueAsWarrior(page, { dev });
      await page.waitForFunction(m => document.documentElement.dataset.costume === m, MARK, { timeout: 20_000 });
      expect(reqs.length, 'GLB を読んだ').toBeGreaterThan(0);
      for (const u of reqs) expect(u, '版の無い URL で読んでいない').toContain(costumeAssetPath(DEF));
      expect(await page.locator('#costume-error').count()).toBe(0);
      expect(errors).toEqual([]);
    });
  }

  test('キャッシュ無効で読み直しても同じ印(古い GLB がキャッシュから出ない)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const fromCache = [];
    page.on('response', r => { if (r.url().includes('/warrior_main.glb') && r.status() === 304) fromCache.push(r.url()); });
    const reqs = await continueAsWarrior(page, { dev: false });
    await page.waitForFunction(m => document.documentElement.dataset.costume === m, MARK, { timeout: 20_000 });
    expect(reqs.length).toBeGreaterThan(0);
    expect(fromCache, 'キャッシュ無効なので 304 は無い').toEqual([]);
    expect(errors).toEqual([]);
  });

  test('GLB の読み込み失敗: 黙ってレガシーにしない(console.error に URL、開発時は赤い帯)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.route('**/warrior_main.glb*', route => route.abort());
    await continueAsWarrior(page, { dev: true });
    await expect(page.locator('#costume-error')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#costume-error')).toContainText('costume load failed');
    await expect(page.locator('#costume-error')).toContainText(costumeAssetPath(DEF));
    expect(await marker(page), '表示はレガシー(印で分かる)').toBe('legacy');
    expect(errors.some(e => e.includes('[costume]') && e.includes('warrior_main.glb')), errors.join('\n')).toBe(true);
    expect(await page.evaluate(() => window.__costume.problems().length)).toBeGreaterThan(0);
  });

  test('通常プレイで失敗しても赤い帯は出ない(印と console.error だけ)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.route('**/warrior_main.glb*', route => route.abort());
    await continueAsWarrior(page, { dev: false });
    await page.waitForFunction(() => document.documentElement.dataset.costume === 'legacy', null, { timeout: 20_000 });
    await page.waitForTimeout(1500);
    expect(await page.locator('#costume-error').count()).toBe(0);
    expect(errors.some(e => e.includes('[costume]') && e.includes('warrior_main.glb')), errors.join('\n')).toBe(true);
  });
});
