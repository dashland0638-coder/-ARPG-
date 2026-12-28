// @ts-check
/* CHARACTER-REBUILD-004-B(DESIGN-SOURCE-OF-TRUTH-001): 表示される剣士の衣装が「承認された最新の GLB」であることの検証。
 *
 * ・<html data-costume> に表示中の衣装の印(main:<id>:<design>:<version>)が出る。version は出荷 GLB の sha256 の先頭
 *   (tests/unit/character-glb-asset.test.js が GLB と version の一致を確かめる)
 * ・GLB の URL は ?v=<version> つき(GLB を更新したら URL が変わり、ブラウザの HTTP キャッシュが古い GLB を返さない)
 * ・新メインを出すのは ?dev=1&costume=main だけ。通常プレイと ?dev=1 だけの時は採用した新しい姿(REVIEW_NEXT、DEC-067 N-42)
 * ・キャッシュ無効でも同じ印
 * ・GLB の読み込みに失敗したら黙ってレガシーにしない: console.error で失敗した URL を出し、開発時は画面上部に赤い帯を出す
 */
import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue, startTestMode } from './helpers.js';
import { MAIN_COSTUMES, REVIEW_JOBS, REVIEW_NEXT, COSTUME_MAIN, costumeMarker, costumeAssetPath } from '../src/core/character-costume.js';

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
  /* 通常プレイの姿 = 採用した新しい姿(REVIEW_NEXT、DEC-067 N-42)。主人公は章で決まる(CHAPTER_CAST) */
  const NEXT_SEED = { warrior: {}, mage: { mansion: 1 }, archer: { mansion: 1, duskvillage: 1 }, rogue: { mansion: 1, duskvillage: 1, ghostship: 1 } };
  const PROBE = '\n;window.__sot = { talk(k){ startJobPromotionDialogue(upperJobFor(k)); }, promote(k){ state.pendingJobPromotionKey = k; applyPendingJobPromotion(); }, body(){ return playerMixerParts.bodySource; }, inScene(){ return scene.children.filter(o => o.userData && o.userData.costume && o === player).length; } };';
  async function continueNormal(page, key, url) {
    await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch({ maxRetries: 3 }); await route.fulfill({ response: r, body: (await r.text()) + PROBE }); });
    await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), { ...SEED, selectedClass: key, scenarioClears: NEXT_SEED[key], costumes: { warrior: 'legacy' } });
    await openGame(page, { dev: false, base: url });
    await page.click('#cc-continue-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
  }
  for (const [key, up] of [['warrior', 'battleKnight'], ['mage', 'archmage'], ['archer', 'hawkEye'], ['rogue', 'berserker']]) {
    test(`通常プレイ: ${key} は採用した新しい姿。転身すると上位職の体(採用した新しい姿)に替わる`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page), glb = [], d = REVIEW_NEXT[key];
      page.on('request', r => { if (r.url().includes('/' + d.file)) glb.push(r.url()); });
      await continueNormal(page, key, key === 'warrior' ? '/?dev=1' : '/');
      await expect.poll(() => marker(page), { timeout: 30_000 }).toBe(costumeMarker(COSTUME_MAIN, d));
      expect(await page.evaluate(() => window.__sot.body())).toBe('sheet');
      expect(new Set(glb).size).toBe(1);
      expect(glb[0]).toContain(costumeAssetPath(d));
      await expect(page.locator('#set-costume-row')).toHaveCSS('display', 'none');
      for (const id of ['#review-costume', '#review-model-switch', '#costume-error']) await expect(page.locator(id)).toHaveCount(0);
      // 転身の掛け合いの間に、上位職の姿を先に読む(組み替えの瞬間に主人公が消えない)
      const J = REVIEW_JOBS[up]?.status === 'ready' ? REVIEW_JOBS[up] : null, early = [];   // 採用前(review)の姿は、通常プレイに出ない
      page.on('request', r => { if (/_next\.glb/.test(r.url()) && !r.url().includes('/' + d.file)) early.push(r.url()); });
      await page.evaluate(k => window.__sot.talk(k), key);
      if (J) await expect.poll(() => early.some(u => u.includes(costumeAssetPath(J))), { timeout: 10_000 }).toBe(true);
      await page.evaluate(k => window.__sot.promote(k), up);
      await expect.poll(() => marker(page), { timeout: J ? 30_000 : 10_000 }).toBe(J ? costumeMarker(COSTUME_MAIN, J) : 'legacy');
      expect(await page.evaluate(() => [window.__sot.body(), window.__sot.inScene()])).toEqual([J ? 'sheet' : 'build', J ? expect.any(Number) : 0]);
      if (J) await expect(page.locator('#costume-error')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
  test('通常プレイ: 新しい姿を読めなければ、今までの体で遊べる(console.error に URL)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.route('**/warrior_next.glb*', route => route.abort());
    await continueNormal(page, 'warrior', '/');
    await expect.poll(() => page.evaluate(() => window.__sot.body()), { timeout: 20_000 }).toBe('build');
    await expect.poll(() => marker(page)).toBe('legacy');
    await expect(page.locator('#costume-error')).toHaveCount(0);
    expect(errors.some(e => e.includes('[costume]') && e.includes('warrior_next.glb')), errors.join('\n')).toBe(true);
  });

  for (const [key, up, name, file] of [['warrior', 'battleKnight', '戦騎士', 'warknight_next.glb'], ['archer', 'hawkEye', '鷹の目', 'hawkeye_next.glb'], ['mage', 'archmage', '魔導士', 'archmage_next.glb'], ['rogue', 'berserker', 'バーサーカー', 'berserker_next.glb']]) test(`通常プレイ: 転身した${name}の新しい姿を読めなければ、${name}の今までの体で遊べる`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.route(`**/${file}*`, route => route.abort());
    await continueNormal(page, key, '/');
    await expect.poll(() => page.evaluate(() => window.__sot.body()), { timeout: 30_000 }).toBe('sheet');
    await page.evaluate(k => window.__sot.promote(k), up);
    await expect.poll(() => page.evaluate(() => window.__sot.body()), { timeout: 20_000 }).toBe('build');
    await expect.poll(() => marker(page)).toBe('legacy');
    await expect(page.locator('#costume-error')).toHaveCount(0);
    expect(errors.some(e => e.includes('[costume]') && e.includes(file)), errors.join('\n')).toBe(true);
  });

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
      const res = await route.fetch({ maxRetries: 3 });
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
      const res = await route.fetch({ maxRetries: 3 });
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

test('剣士の姿の読み込みが遅くても、待つ間にデバッグ表示がエラーを出さない', async ({ page }) => {
  const errors = watchErrors(page);
  let release = () => {}, held = 0; const gate = new Promise(r => { release = () => r(null); });
  await page.route('**/warrior_next.glb*', async route => { held++; await gate; await route.continue(); });
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + '\n;window.__panel = ()=>{ state.debugMode = true; const ad = player.userData.costume; motionPanelSnapshot(); return !!ad && !ad.inst; };' });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  const waiting = await page.evaluate(() => /** @type {any} */ (window).__panel());
  release();
  expect(held).toBeGreaterThan(0); expect(waiting, 'まだ姿が無い間に測った').toBe(true);
  expect(errors).toEqual([]);
});
