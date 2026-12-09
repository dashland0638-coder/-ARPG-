// @ts-check
/* CHARACTER-VISUAL-REBUILD-002(DEC-055): 衣装パターン(新メイン / 旧衣装)。
 *
 * ・新しいゲームは新メイン衣装で始まる。メニューの「衣装」で旧衣装 ⇄ 新衣装を切り替えられ、位置・向き・職・
 *   ステータス・武器は変わらない
 * ・セーブ: 衣装の無い旧セーブは新衣装で始まり、「旧衣装」を保存したセーブは旧衣装で始まる(既存の値を壊さない)
 * ・上位職(テストモード)も新衣装を組み、旧衣装へ切り替えると従来の上位職の装飾になる
 * ・8 職の新衣装: エラーなく組め、描画の数(メッシュ)が旧衣装を大きく超えない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';

const PROBE = `
;window.__of = function(){
  const P = playerMixerParts;
  let meshes = 0, tris = 0;
  player.traverseVisible(o => { if(!o.isMesh) return; meshes++;
    tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; });
  return { outfit: P.outfit, state: state.outfit, mainParts: (P.mainParts || []).length,
    mainVisible: (P.mainParts || []).filter(m => m.visible).length,
    jobDecor: (P.jobDecorMeshes || []).length, job: state.job || null, cls: state.classDef && state.classDef.key,
    pos: [player.position.x, player.position.z], rotY: player.rotation.y,
    maxHp: state.maxHp, atk: state.atk, weapon: state.weapon && state.weapon.key, meshes, tris: Math.round(tris) };
};
`;
async function instrument(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
}
const probe = page => page.evaluate(() => /** @type {any} */ (window).__of());

const SAVE_KEY = 'soulforge_save_v1';
function save(extra) {
  return Object.assign({
    v: 2, selectedClass: 'warrior', selectedGender: 'male', selectedPersonality: 'cautious',
    playerName: '剣士', allocPoints: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
    level: 5, xp: 0, xpToNext: 999999, levelGrowth: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
    equipLevel: 0, inventory: { gold: 0, gem: 0, potion: 0, shard: 0, mppotion: 0 },
    equipmentInventory: [], equipped: { weapon: null, upper: null, lower: null },
    skills: {}, ranks: {}, freeRanks: 0, unlockedSphereNodes: ['root'], spherePoints: 0,
    bossClears: {}, learnedBossAbilities: [], equippedBossAbilities: [], learnedBossSkills: [],
    scenarioClears: {}, clearedScenarios: {}, routeCombosSeen: {},
  }, extra);
}

test.describe('衣装パターン(CHARACTER-VISUAL-REBUILD-002)', () => {
  test('新しいゲームは新衣装。メニューの「衣装」で旧衣装 ⇄ 新衣装を切り替えても位置・職・ステータス・武器は変わらない', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await instrument(page);
    await openGame(page);
    await page.click('#cc-start-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
    await page.waitForTimeout(800);
    const a = await probe(page);
    expect(a.outfit).toBe('main');
    expect(a.mainParts).toBeGreaterThan(10);

    await page.keyboard.press('Escape');
    await expect(page.locator('#menu-overlay')).toHaveClass(/active/);
    const btn = page.locator('#menu-outfit');
    await expect(btn).toHaveText('新衣装');
    await btn.click();
    await expect(btn).toHaveText('旧衣装');
    const b = await probe(page);
    expect(b.outfit).toBe('legacy');
    expect(b.state).toBe('legacy');
    expect(b.mainParts).toBe(0);
    for (const k of ['cls', 'maxHp', 'atk', 'weapon', 'rotY']) expect(b[k], k).toEqual(a[k]);
    expect(b.pos[0]).toBeCloseTo(a.pos[0], 5);
    expect(b.pos[1]).toBeCloseTo(a.pos[1], 5);

    await btn.click();
    await expect(btn).toHaveText('新衣装');
    const c = await probe(page);
    expect(c.outfit).toBe('main');
    expect(c.mainParts).toBe(a.mainParts);
    expect(c.meshes).toBe(a.meshes);
    expect(errors).toEqual([]);
  });

  test('セーブ: 衣装の無い旧セーブは新衣装、旧衣装を保存したセーブは旧衣装で続きから始まり、保存し直しても値を保つ', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await instrument(page);
    await page.addInitScript(([k, v]) => { if(!sessionStorage.getItem('seeded')){ localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } },
      [SAVE_KEY, JSON.stringify(save({}))]);
    await openGame(page);
    await page.click('#cc-continue-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForTimeout(800);
    expect((await probe(page)).outfit, '衣装の無い旧セーブ').toBe('main');
    // 旧衣装へ切り替えると保存される(セーブの既存の値はそのまま)
    await page.keyboard.press('Escape');
    await page.click('#menu-outfit');
    const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), SAVE_KEY);
    expect(saved.outfit).toBe('legacy');
    expect(saved.level).toBe(5);
    expect(saved.selectedClass).toBe('warrior');
    // 読み直し: 旧衣装で始まる
    await page.reload();
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex');
    await page.click('#cc-continue-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForTimeout(800);
    expect((await probe(page)).outfit, '旧衣装を保存したセーブ').toBe('legacy');
    expect(errors).toEqual([]);
  });

  test('上位職(テストモード): 新衣装の上位職を組み、旧衣装へ切り替えると従来の上位職の装飾になる', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await instrument(page);
    await openGame(page);
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
    await page.click('.class-card[data-key="warrior"]');
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
    await page.click('#testmode-start-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForTimeout(1500);
    const a = await probe(page);
    expect(a.job).toBe('battleKnight');
    expect(a.outfit).toBe('main');
    expect(a.jobDecor, '上位職の新衣装の部品').toBeGreaterThan(10);
    expect(a.mainVisible, '基礎職の新衣装の部品は隠す').toBe(0);
    await page.keyboard.press('Escape');
    await page.click('#menu-outfit');
    const b = await probe(page);
    expect(b.outfit).toBe('legacy');
    expect(b.job).toBe('battleKnight');
    expect(b.jobDecor, '旧衣装の上位職の装飾').toBeGreaterThan(0);
    expect(b.atk).toBe(a.atk);
    expect(errors).toEqual([]);
  });
});
