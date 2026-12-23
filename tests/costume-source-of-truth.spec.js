// @ts-check
/* CHARACTER-REBUILD-004-B(DESIGN-SOURCE-OF-TRUTH-001): 表示される剣士の衣装が「承認された最新の GLB」であることの検証。
 *
 * ・<html data-costume> に表示中の衣装の印(main:<id>:<design>:<version>)が出る。version は出荷 GLB の sha256 の先頭
 *   (tests/unit/character-glb-asset.test.js が GLB と version の一致を確かめる)
 * ・GLB の URL は ?v=<version> つき(GLB を更新したら URL が変わり、ブラウザの HTTP キャッシュが古い GLB を返さない)
 * ・新メインを出すのは ?dev=1&costume=main だけ。通常プレイと ?dev=1 だけの時は今の姿で、GLB を読まない(DEC-067 N-42)
 * ・キャッシュ無効でも同じ印
 * ・GLB の読み込みに失敗したら黙ってレガシーにしない: console.error で失敗した URL を出し、開発時は画面上部に赤い帯を出す
 */
import { createHash } from 'node:crypto';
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
  // 実際に届いた GLB のバイトの sha256(コードの定数ではなく、配信されたファイルが承認された版か)
  glbRequests.hashes = [];
  page.on('response', async r => {
    if (!r.url().includes('/warrior_main.glb') || r.status() !== 200) return;
    try { glbRequests.hashes.push(createHash('sha256').update(await r.body()).digest('hex')); } catch { /* aborted */ }
  });
  await openGame(page, { dev, query: '&costume=main' });
  await page.click('#cc-continue-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
  return glbRequests;
}
const marker = page => page.evaluate(() => document.documentElement.dataset.costume);

test.describe('CHARACTER-REBUILD-004-B 表示される衣装 = 承認された最新の GLB', () => {
  for (const [name, url] of [['通常プレイ', '/'], ['?dev=1 だけ', '/?dev=1'], ['?costume=main だけ(dev 無し)', '/?costume=main']]) {
    test(`${name}: 今の姿のまま(新メインの GLB を読まず、設定に「衣装」を出さない)`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page), glb = [];
      page.on('request', r => { if (/\/warrior_[a-z0-9_]+\.glb/.test(r.url()) && !r.url().includes('warrior_texface_head')) glb.push(r.url()); });
      await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), { ...SEED, costumes: { warrior: 'main' } });
      await openGame(page, { dev: false, base: url });
      await page.click('#cc-continue-btn');
      await expect(page.locator('#hud')).toHaveClass(/active/);
      await dismissIntroDialogue(page);
      await page.waitForFunction(() => document.documentElement.dataset.costume === 'legacy', null, { timeout: 20_000 });
      await page.waitForTimeout(1500);
      expect(await marker(page)).toBe('legacy');
      expect(glb).toEqual([]);
      await expect(page.locator('#set-costume-row')).toHaveCSS('display', 'none');
      expect(errors).toEqual([]);
    });
  }

  {
    const dev = true;
    test(`テストモード(?dev=1&costume=main): 版つき URL の GLB を読み、印が ${MARK}`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      const reqs = await continueAsWarrior(page, { dev });
      await page.waitForFunction(m => document.documentElement.dataset.costume === m, MARK, { timeout: 20_000 });
      expect(reqs.length, 'GLB を読んだ').toBeGreaterThan(0);
      for (const u of reqs) expect(u, '版の無い URL で読んでいない').toContain(costumeAssetPath(DEF));
      await expect.poll(() => reqs.hashes.length).toBeGreaterThan(0);
      for (const h of reqs.hashes) expect(h.slice(0, 12), '配信された GLB の sha256 = 承認された版').toBe(DEF.version);
      expect(await page.locator('#costume-error').count()).toBe(0);
      expect(errors).toEqual([]);
    });
  }

  // 各テストは空のキャッシュの文脈で始まるので、これは「キャッシュを無効にしても印と配信の版が同じ」ことの確認。
  // GLB の更新が反映されることは、単体テスト(version = 出荷 GLB の sha256)と URL の ?v= が保証する
  test('キャッシュ無効で読み直しても同じ印(古い GLB がキャッシュから出ない)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const fromCache = [];
    page.on('response', r => { if (r.url().includes('/warrior_main.glb') && r.status() === 304) fromCache.push(r.url()); });
    const reqs = await continueAsWarrior(page, { dev: true });
    await page.waitForFunction(m => document.documentElement.dataset.costume === m, MARK, { timeout: 20_000 });
    expect(reqs.length).toBeGreaterThan(0);
    expect(fromCache, 'キャッシュ無効なので 304 は無い').toEqual([]);
    await expect.poll(() => reqs.hashes.length).toBeGreaterThan(0);
    for (const h of reqs.hashes) expect(h.slice(0, 12)).toBe(DEF.version);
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

  test('取り付けの失敗も黙らない: 記録・console.error・開発時の赤い帯', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const NEEDLE = 'ad.driver = createPivotDriver(ad.inst, pivots, ad.group, ad.group === player ? motionNextLayer() : null, ad.def.follow);';
    await page.route('**/__legacy-core-concatenated.js*', async route => {
      const res = await route.fetch();
      const body = await res.text();
      if (!body.includes(NEEDLE)) throw new Error('attach code not found');
      await route.fulfill({ response: res, body: body.replace(NEEDLE, "throw new Error('forced attach failure');") });
    });
    await continueAsWarrior(page, { dev: true });
    await expect(page.locator('#costume-error')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#costume-error')).toContainText('costume attach failed');
    expect(await marker(page)).toBe('legacy');
    const problems = await page.evaluate(() => window.__costume.problems());
    expect(problems.some(p => p.error.includes('forced attach failure')), JSON.stringify(problems)).toBe(true);
    expect(errors.some(e => e.includes('[costume]') && e.includes('could not attach')), errors.join('\n')).toBe(true);
  });

  test('K0: GLB の骨格と体の行が合わないと付けない(裂けた姿を出さない): 記録・console.error・開発時の帯', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    // 体の行だけ脚を 0.1 m 長くした場合(GLB は古いまま)を、照合に渡す行で再現する
    const NEEDLE = 'rigRestMismatch(ad.driver.restPos, ad.P.build)';
    await page.route('**/__legacy-core-concatenated.js*', async route => {
      const res = await route.fetch();
      const body = await res.text();
      if (!body.includes(NEEDLE)) throw new Error('rest check not found');
      await route.fulfill({ response: res, body: body.replace(NEEDLE,
        'rigRestMismatch(ad.driver.restPos, Object.assign({}, ad.P.build, { thighLen: ad.P.build.thighLen - 0.1, calfLen: ad.P.build.calfLen + 0.1 }))') });
    });
    await continueAsWarrior(page, { dev: true });
    await expect(page.locator('#costume-error')).toBeVisible({ timeout: 20_000 });
    expect(await marker(page)).toBe('legacy');
    const problems = await page.evaluate(() => window.__costume.problems());
    expect(problems.some(p => p.error.includes('rest pose does not match the body') && p.error.includes('kneeL')),
      JSON.stringify(problems)).toBe(true);
    expect(errors.some(e => e.includes('[costume]') && e.includes('could not attach')), errors.join('\n')).toBe(true);
  });
});
