// @ts-check
/* CHARACTER-REBUILD-004-G: iPhone 実機確認用の作業用剣士(?dev=1&body=sheet&costume=review)。
 *   ・テスト専用 URL の時だけ dev-review/warrior_wm4_sheet.glb を読み、設定画の体に付ける(版・commit を帯に出す)
 *   ・その URL でなければ読まない(通常プレイ・body=sheet だけは今まで通り)
 *   ・読めなければ赤い帯で失敗を出し、古い姿(レガシーの体・出荷用 GLB)を代わりに出さない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue, startTestMode } from './helpers.js';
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
    const r = await route.fetch({ maxRetries: 3 });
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

  test('CHARACTER-REBUILD-005 Phase C: 顔の骨のある作業用 GLB では表情の 7 ボタン(基本 6 + 苦痛)が出て、画面に収まり、切り替えられる', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 402, height: 874 });
    const errors = watchErrors(page);
    await openGame(page, { dev: false, base: '/?dev=1&body=sheet&costume=review' });
    await page.click('#open-face-preview-btn');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume-preview', 'OK', { timeout: 30_000 });
    const row = page.locator('#face-preview .fp-exprs');
    await expect(row).toBeVisible({ timeout: 10_000 });
    const btns = row.locator('[data-fp-expr]:not([data-fp-expr-extra])');
    await expect(btns).toHaveCount(7);
    // 顔テクスチャ(D、CHARACTER-REBUILD-007)だけの表情(目閉じ・ダメージ)は、顔の骨の姿では隠れている
    await expect(row.locator('[data-fp-expr-extra]')).toHaveCount(2);
    await expect(row.locator('[data-fp-expr-extra]:visible')).toHaveCount(0);
    for (const b of await btns.all()) {
      const r = await b.boundingBox();
      expect(r && r.x >= 0 && r.x + r.width <= 402 && r.y + r.height <= 874).toBe(true);
    }
    for (const e of ['joy', 'anger', 'sadness', 'determination', 'pain', 'neutral']) {
      await row.locator(`[data-fp-expr="${e}"]`).click();
      await expect(row.locator(`[data-fp-expr="${e}"]`)).toHaveClass(/selected/);
    }
    const stage = await page.locator('#face-preview .fp-stage').boundingBox();
    expect(stage && stage.height).toBeGreaterThan(874 * 0.4);
    expect(errors).toEqual([]);
  });

  test('CHARACTER-REBUILD-005 Phase C: ?fp=expressions で表情一覧(6 表情 × 正面・45°・横)が出て、閉じると元の表示へ戻る', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 402, height: 874 });
    const errors = watchErrors(page);
    await page.goto('/?dev=1&body=sheet&costume=review&fp=expressions');
    await expect(page.locator('html')).toHaveAttribute('data-expression-sheet', 'ready', { timeout: 90_000 });
    const cv = page.locator('#face-preview .fp-sheet canvas');
    await expect(cv).toBeVisible();
    // 18 枚の絵が描かれている(各行の正面の枠の中心が背景の色でない)
    const filled = await cv.evaluate(c => {
      const g = c.getContext('2d'), rows = 6, rowH = c.height / rows, tile = c.width / 3;
      let n = 0;
      for (let r = 0; r < rows; r++) for (let k = 0; k < 3; k++) {
        const d = g.getImageData(Math.floor(k * tile + tile / 2), Math.floor(r * rowH + rowH * 0.6), 1, 1).data;
        if (Math.abs(d[0] - 0x30) + Math.abs(d[1] - 0x35) + Math.abs(d[2] - 0x3f) > 20) n++;
      }
      return n;
    });
    expect(filled).toBe(18);
    // 18 枚とも近景の LOD0 で描いている(枠ごとに描き方が変わると、表情の差と描き方の差が混ざる)
    expect(await page.evaluate(() => window.__facePreview.sheetLods)).toEqual(Array(18).fill(0));
    // 表情で絵が変わる: 正面の枠の顔(枠の中央 60%)で、通常と喜び・驚きの差が出る(行の順は設定画: 通常・喜び・驚き・怒り・悲しみ・決意)。2 枚の通常(正面と 45°の差ではなく、
    // 同じ表情の行の中)は比べない。表情が効かなければ差は描き方の揺れ(ほぼ 0)だけになる
    const diff = await cv.evaluate(c => {
      const g = c.getContext('2d'), rowH = c.height / 6, tile = c.width / 3;
      const label = rowH - tile;
      const grab = r => g.getImageData(Math.floor(tile * 0.2), Math.floor(r * rowH + label + tile * 0.2), Math.floor(tile * 0.6), Math.floor(tile * 0.6)).data;
      const md = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
      const n = grab(0);
      return { joy: md(n, grab(1)), surprise: md(n, grab(2)) };
    });
    expect(diff.joy).toBeGreaterThan(0.5);
    expect(diff.surprise).toBeGreaterThan(0.5);
    const before = await page.evaluate(() => { const f = window.__facePreview; return { view: f.view, zoom: f.zoom, yaw: f.yawOffset, expr: f.expr || 'neutral' }; });
    const btn = page.locator('#face-preview [data-fp-expr-sheet]');
    await expect(btn).toHaveClass(/selected/);
    await btn.click();
    await expect(page.locator('#face-preview .fp-sheet')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-expression-sheet', 'ready');
    // 閉じた後: 向き・寄り・表情・描画の大きさが一覧を出す前のまま
    const after = await page.evaluate(() => { const f = window.__facePreview; const c = f.renderer.domElement;
      return { view: f.view, zoom: f.zoom, yaw: f.yawOffset, expr: f.expr || 'neutral', w: c.width, want: Math.floor(f.stage.clientWidth * f.renderer.getPixelRatio()) }; });
    expect({ view: after.view, zoom: after.zoom, yaw: after.yaw, expr: after.expr }).toEqual(before);
    expect(after.w).toBe(after.want);
    // 一覧を出したまま他のボタン(向き)を押すと、一覧を閉じてから効く
    await btn.click();
    await expect(page.locator('html')).toHaveAttribute('data-expression-sheet', 'ready', { timeout: 30_000 });
    await page.click('#face-preview [data-fp-view="side"]');
    await expect(page.locator('#face-preview .fp-sheet')).toHaveCount(0);
    expect(await page.evaluate(() => window.__facePreview.view)).toBe('side');
    // 一覧を出したまま顔確認モードを閉じると、一覧の印も消える
    await btn.click();
    await expect(page.locator('html')).toHaveAttribute('data-expression-sheet', 'ready', { timeout: 30_000 });
    await page.click('#face-preview [data-fp-close]');
    await expect(page.locator('#face-preview')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-expression-sheet', 'ready');
    expect(errors).toEqual([]);
  });

  test('CHARACTER-REBUILD-005 Phase C: ゲームの中の作業用剣士は顔の骨 7 本を持ち、表情を切り替えられる', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await openGame(page, { dev: false, base: '/?dev=1&body=sheet&costume=review' });
    await startTestMode(page, { classKey: 'warrior', level: 30 });
    await page.waitForFunction(() => window.__costume && window.__costume.info().active === 'main', null, { timeout: 60_000 });
    const face = await page.evaluate(() => window.__costume.info().face);
    expect(face.bones).toEqual(['browL', 'browR', 'lidL', 'lidR', 'mouthL', 'mouthR', 'jaw']);
    expect(face.unit).toBeGreaterThan(0.05);
    expect(await page.evaluate(() => window.__costume.expression('surprise'))).toBe(true);
    await page.waitForFunction(() => window.__costume.info().face.expression === 'surprise', null, { timeout: 5_000 });
    expect(await page.evaluate(() => window.__costume.expression(null))).toBe(true);
    expect(errors).toEqual([]);
  });
});
