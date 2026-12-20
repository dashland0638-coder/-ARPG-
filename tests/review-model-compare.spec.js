// @ts-check
/* CHARACTER-REBUILD-006: 旧・新・ハイブリッドの比較(テストモードだけ)。
 *   A = 本番の剣士(?dev=1&costume=legacy)、C = A の姿で頭のメッシュだけ顔を作り直した版(?dev=1&face=hybrid)
 *   ・C は dev-review/warrior_hybrid_head.glb を読み、帯に名前・版・状態を出す。出荷用 GLB は読まない
 *   ・C の頭が読めなければ赤い帯、剣士の姿を出さない(A の頭を黙って代わりに出さない)
 *   CHARACTER-REBUILD-007: D = A の姿で、頭を UV 付きの頭に替え、目・眉・口を顔の面のテクスチャで描く(?dev=1&face=texture)
 *   ・板の目・口は隠したまま、表情はテクスチャの描き替え(9 表情)。読めなければ赤い帯で姿を出さない
 *   ・A / C とも板の顔の表情(6 表情 + 苦痛)を顔確認モードで切り替えられ、?fp=expressions で表情一覧が出る
 *   CHARACTER-REBUILD-008: D のまばたきは描画に合わせて回る(写っていなければ止まり、捨てれば消える)。
 *   ・会話(台詞の expr)で表情が替わり、カメラが顔と上半身へ寄って、会話の後は元の視点へ戻る(D だけ)
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';
import { REVIEW_FACES, REVIEW_TEXFACES } from '../src/core/character-costume.js';

const F = REVIEW_FACES.warrior;
const D = REVIEW_TEXFACES.warrior;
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
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { get player(){ return player; }, get state(){ return state; }, get camera(){ return camera; },
      talk(lines){ state.dialogueActive = true; state.dialogueBoss = null; state.dialogueKind = 'shadowGuide'; state.dialogueIndex = 0;
        state.dialogueLines = lines; renderDialogueLine(lines[0]); document.getElementById('dialogue-overlay').classList.add('active'); } };` });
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


test.describe('CHARACTER-REBUILD-006: A / B / C の比較', () => {
  test('C: ハイブリッドの頭を読み、帯に名前・版・OK。頭の三角形が替わり、出荷用 GLB は読まない', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const glb = [];
    page.on('request', r => { if (r.url().includes('.glb')) glb.push(new URL(r.url()).pathname); });
    await start(page, '?dev=1&face=hybrid');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'C:OK', { timeout: 30_000 });
    const badge = page.locator('#review-model');
    await expect(badge).toContainText(`[REVIEW C] ${F.file} · v ${F.version} · OK`);
    expect(glb.some(p => p.endsWith('/' + F.url))).toBe(true);
    expect(glb.some(p => p.endsWith('/warrior_main.glb'))).toBe(false);
    const info = await page.evaluate(() => /** @type {any} */ (window).__costume.info());
    expect(info.active).toBe('legacy');
    expect(info.plateFace).toEqual({ expression: 'neutral' });
    expect(await shownMeshes(page)).toBeGreaterThan(0);
    await expect(page.locator('#review-model-switch [data-review-model]')).toHaveCount(4);
    await expect(page.locator('#review-model-switch span[data-review-model="C"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('A: 本番の剣士(コードで組む姿)、dev-review/ も出荷用 GLB も読まない', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const glb = [];
    page.on('request', r => { if (r.url().includes('.glb')) glb.push(new URL(r.url()).pathname); });
    await start(page, '?dev=1&costume=legacy');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'A:OK', { timeout: 30_000 });
    await expect(page.locator('#review-model')).toContainText('[REVIEW A]');
    expect(glb.filter(p => p.includes('/characters/warrior/') || p.includes('dev-review/'))).toEqual([]);
    const info = await page.evaluate(() => /** @type {any} */ (window).__costume.info());
    expect(info.active).toBe('legacy');
    expect(await shownMeshes(page)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('C の頭が読めなければ赤い帯を出し、剣士の姿を出さない', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route('**/dev-review/**', route => route.fulfill({ status: 404, body: 'missing' }));
    await start(page, '?dev=1&face=hybrid');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'C:ERROR', { timeout: 30_000 });
    await expect(page.locator('#review-model')).toContainText('nothing shown in its place');
    expect(await shownMeshes(page)).toBe(0);
    await page.waitForTimeout(800);
    expect(await shownMeshes(page)).toBe(0);
  });

  test('dev=1 が無ければ比較は出ない(通常プレイと同じ)', async ({ page }) => {
    test.setTimeout(90_000);
    const req = [];
    page.on('request', r => { if (r.url().includes('dev-review/')) req.push(r.url()); });
    await start(page, '?face=hybrid');
    await page.waitForTimeout(1500);
    await expect(page.locator('#review-model')).toHaveCount(0);
    await expect(page.locator('#review-model-switch')).toHaveCount(0);
    expect(req).toEqual([]);
  });

  test('D: 顔テクスチャの頭を読み、板の目・口は写らず、頭のマテリアルに顔のテクスチャ。出荷用 GLB は読まない', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const glb = [];
    page.on('request', r => { if (r.url().includes('.glb')) glb.push(new URL(r.url()).pathname); });
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    await expect(page.locator('#review-model')).toContainText(`[REVIEW D] ${D.file} · v ${D.version} · OK`);
    expect(glb.some(p => p.endsWith('/' + D.url))).toBe(true);
    expect(glb.some(p => p.endsWith('/warrior_main.glb') || p.endsWith('/' + F.url))).toBe(false);
    const face = await page.evaluate(() => {
      /** @type {any} */ const pl = /** @type {any} */ (window).__game.player;
      const ad = pl.userData.costume;
      let head = null;
      pl.traverse(/** @param {any} o */ o => { if (o.isMesh && o.geometry && o.geometry.getAttribute('uv') && o.material && o.material.map && o.material.map.isCanvasTexture) head = o; });
      return { kind: ad && ad.plateFace && ad.plateFace.kind, cur: ad && ad.plateFace && ad.plateFace.cur, head: !!head,
        hasHook: !!(head && /** @type {any} */ (head).material.onBeforeCompile) };
    });
    expect(face).toEqual({ kind: 'texture', cur: 'neutral', head: true, hasHook: true });
    // 表情の切り替えはテクスチャの描き替え
    const changed = await page.evaluate(() => /** @type {any} */ (window).__costume.expression('anger'));
    expect(changed).toBeTruthy();
    expect(await page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur)).toBe('anger');
    expect(await shownMeshes(page)).toBeGreaterThan(0);
    await expect(page.locator('#review-model-switch span[data-review-model="D"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('D の頭が読めなければ赤い帯を出し、剣士の姿を出さない', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route('**/dev-review/**', route => route.fulfill({ status: 404, body: 'missing' }));
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:ERROR', { timeout: 30_000 });
    await expect(page.locator('#review-model')).toContainText('nothing shown in its place');
    expect(await shownMeshes(page)).toBe(0);
    await page.waitForTimeout(800);
    expect(await shownMeshes(page)).toBe(0);
  });

  test('D: ?fp=expressions で 9 表情(目閉じ・ダメージ・苦痛を含む)の一覧が出て、追加の表情ボタンで切り替えられる', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 402, height: 874 });
    const errors = watchErrors(page);
    await openGame(page, { dev: false, base: '/?dev=1&face=texture&fp=expressions' });
    await expect(page.locator('html')).toHaveAttribute('data-expression-sheet', 'ready', { timeout: 60_000 });
    const rows = await page.evaluate(() => document.documentElement.dataset.expressionSheetRows);
    expect(rows).toBe('9');
    await page.click('#face-preview [data-fp-expr-sheet]');
    await expect(page.locator('html')).not.toHaveAttribute('data-expression-sheet', 'ready');
    await expect(page.locator('#face-preview [data-fp-expr-extra]:visible')).toHaveCount(2);
    await page.click('#face-preview [data-fp-expr="damage"]');
    await expect.poll(() => page.evaluate(() => { const pf = /** @type {any} */ (window).__facePreview.fig.group.userData.costume.plateFace; return { kind: pf.kind, cur: pf.cur }; }))
      .toEqual({ kind: 'texture', cur: 'damage' });
    expect(errors).toEqual([]);
  });

  for (const [key, query] of [['A', '?dev=1&costume=legacy'], ['C', '?dev=1&face=hybrid']]) {
    test(`${key}: ?fp=expressions で板の顔の表情一覧が出て、表情ボタンで切り替えられる`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 402, height: 874 });
      const errors = watchErrors(page);
      await openGame(page, { dev: false, base: '/' + query + '&fp=expressions' });
      await expect(page.locator('html')).toHaveAttribute('data-expression-sheet', 'ready', { timeout: 60_000 });
      await page.click('#face-preview [data-fp-expr-sheet]');
      await expect(page.locator('html')).not.toHaveAttribute('data-expression-sheet', 'ready');
      await expect(page.locator('#face-preview [data-fp-expr]:not([data-fp-expr-extra])')).toHaveCount(7);
      await expect(page.locator('#face-preview [data-fp-expr-extra]:visible')).toHaveCount(0);   // D だけの表情は隠れている
      await page.click('#face-preview [data-fp-expr="anger"]');
      // 表情は描画のループで次のフレームに当たる
      await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__facePreview.fig.group.userData.costume.plateFace.cur)).toBe('anger');
      expect(errors).toEqual([]);
    });
  }
});


test.describe('CHARACTER-REBUILD-008: D の まばたき・会話の表情・顔の寄り', () => {
  const blinkState = page => page.evaluate(() => {
    const pf = /** @type {any} */ (window).__game.player.userData.costume.plateFace;
    return { redraws: pf.redraws, blinking: pf.blinking };
  });

  test('まばたきは写っている間だけ。姿を隠すと止まり、戻すと再開。捨てると描き替えも描画の hook も残らない', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    // 写っている: 2.5〜5 秒おきに 1 回まばたき(描き替え 2 回)
    const r0 = (await blinkState(page)).redraws;
    await expect.poll(async () => (await blinkState(page)).redraws, { timeout: 12_000 }).toBeGreaterThan(r0);
    // 隠す: 描画が無いので描き替えも無い(タイマーが裏で回り続けない)
    await page.evaluate(() => { /** @type {any} */ (window).__game.player.visible = false; });
    await page.waitForTimeout(400);   // 途中のまばたきが閉じる分
    const r1 = (await blinkState(page)).redraws;
    await page.waitForTimeout(7000);
    expect((await blinkState(page)).redraws).toBe(r1);
    // 戻す: また回る(1 本だけ。まばたき 1 回 = 描き替え 2 回なので、短い間に 3 回以上増えない)
    await page.evaluate(() => { /** @type {any} */ (window).__game.player.visible = true; });
    await expect.poll(async () => (await blinkState(page)).redraws, { timeout: 12_000 }).toBeGreaterThan(r1);
    const r2 = (await blinkState(page)).redraws;
    await page.waitForTimeout(1000);
    expect((await blinkState(page)).redraws - r2).toBeLessThanOrEqual(2);
    // 捨てる: hook を外し、マテリアルを戻し、二度呼んでも壊れない
    const after = await page.evaluate(async () => {
      const pl = /** @type {any} */ (window).__game.player, pf = pl.userData.costume.plateFace;
      let head = null;
      pl.traverse(/** @param {any} o */ o => { if (o.isMesh && o.material && o.material.map === pf.texture) head = o; });
      const hooked = !!(head && head.onBeforeRender && head.onBeforeRender.toString().includes('onBeforeRender()'));
      pf.dispose(); pf.dispose();
      const r = pf.redraws;
      await new Promise(res => setTimeout(res, 6000));
      return { hooked, same: pf.redraws === r, stillMapped: !!(head && head.material && head.material.map === pf.texture) };
    });
    expect(after).toEqual({ hooked: true, same: true, stillMapped: false });
    expect(errors).toEqual([]);
  });

  test('会話: 台詞の表情に替わり、カメラが顔へ寄る。会話の後は元の視点と自動の表情に戻る', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    await page.waitForTimeout(800);
    const camPos = () => page.evaluate(() => { const g = /** @type {any} */ (window).__game; return { yaw: g.state.camYaw, x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z }; });
    const cam0 = await camPos();
    await page.evaluate(() => /** @type {any} */ (window).__game.talk([
      { name: '剣士', text: '行こう。', expr: 'determination' }, { name: '剣士', text: 'よし!', expr: 'joy' }]));
    await expect(page.locator('html')).toHaveAttribute('data-face-shot', 'dialogue', { timeout: 5000 });
    await expect.poll(async () => { const c = await camPos(); return Math.hypot(c.x - cam0.x, c.y - cam0.y, c.z - cam0.z) > 0.5; }, { timeout: 5000 }).toBe(true);   // 寄っている
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur)).toBe('determination');
    await page.click('#dialogue-overlay');
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur)).toBe('joy');
    await page.click('#dialogue-overlay');
    await expect(page.locator('#dialogue-overlay')).not.toHaveClass(/active/);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.faceShot || ''), { timeout: 5000 }).toBe('');
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur)).toBe('neutral');
    expect(await page.evaluate(() => /** @type {any} */ (window).__game.state.camYaw)).toBeCloseTo(cam0.yaw, 5);
    // 元の追従の位置へ戻る(主人公は動いていない)
    await expect.poll(async () => { const c = await camPos(); return Math.hypot(c.x - cam0.x, c.y - cam0.y, c.z - cam0.z) < 0.05; }, { timeout: 8000 }).toBe(true);
    expect(errors).toEqual([]);
  });

  test('被弾で苦痛(0.55 秒)、戦闘の構えで決意(既存の決まり: docs/CHARACTER_EXPRESSION_SPEC.md §3)', async ({ page }) => {
    test.setTimeout(90_000);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    const cur = () => page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur);
    await page.evaluate(() => { /** @type {any} */ (window).__game.state.hp -= 1; });
    await expect.poll(cur, { timeout: 2000, intervals: [50] }).toBe('pain');
    await expect.poll(cur, { timeout: 3000 }).toBe('neutral');
    await page.evaluate(() => { /** @type {any} */ (window).__game.state.combatStanceT = 5; });
    await expect.poll(cur, { timeout: 2000 }).toBe('determination');
  });

  test('通常プレイ(dev 無し)とテクスチャの顔ではない A では、会話でカメラは寄らない', async ({ page }) => {
    test.setTimeout(90_000);
    for (const q of ['', '?dev=1&costume=legacy']) {
      await start(page, q);
      await page.evaluate(() => /** @type {any} */ (window).__game.talk([{ name: '剣士', text: '行こう。', expr: 'joy' }]));
      await page.waitForTimeout(1200);
      expect(await page.evaluate(() => document.documentElement.dataset.faceShot || '')).toBe('');
      expect(await page.evaluate(() => /** @type {any} */ (window).__costume ? 'dev' : 'none')).toBe(q ? 'dev' : 'none');
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });
});
