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
 *   CHAPTER-1-FINALIZATION-002: ボス撃破の後、結果画面の前に 1.2 秒の顔の寄り(喜び)。D だけ、通常プレイは待たずに結果画面へ。
 *   ・寄りのカメラは壁の手前に置く(左右へ振るか縮める)。会話の間は通常の表情(台詞の指定が優先)
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';
import { REVIEW_FACES, REVIEW_JOBS, REVIEW_TEXFACES, REVIEW_NEXT } from '../src/core/character-costume.js';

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

async function expose(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { get player(){ return player; }, get state(){ return state; }, get camera(){ return camera; }, get scene(){ return scene; },
      get walls(){ return walls; }, get parts(){ return playerMixerParts; }, setAlt(on){ state.usingAltWeapon = on; swapPlayerWeaponVisual(); },
      promote(j){ state.job = null; rebuildPlayerBody(); state.pendingJobPromotionKey = j; applyPendingJobPromotion(); }, guestFigure(k){ return buildGuestFigure(k); }, sync(){ syncCostumes(scene, camera); }, victory(){ window.__vdone = 0; state.dialogueActive = true; withVictoryFace(() => { window.__vdone = performance.now(); }); return performance.now(); },
      talk(lines){ state.dialogueActive = true; state.dialogueBoss = null; state.dialogueKind = 'shadowGuide'; state.dialogueIndex = 0;
        state.dialogueLines = lines; renderDialogueLine(lines[0]); document.getElementById('dialogue-overlay').classList.add('active'); } };` });
  });
}

async function start(page, query, seed = SEED) {
  await expose(page);
  await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), seed);
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#cc-continue-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
}

/* テストモード(旧成長のルール)で、剣士の上位職 = 戦騎士から始める。上位職は第一章の通常プレイには無い */
async function startKnight(page, query, key = 'warrior') {
  await expose(page);
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${key}"]`);
  await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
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
    await expect(page.locator('#review-model-switch [data-review-model]')).toHaveCount(5);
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
    // 開始直後はカメラがまだ追いつく途中(800ms で約 0.1m 手前)。止まってから元の位置を取る
    let cam0 = await camPos();
    await page.waitForTimeout(400);
    await expect.poll(async () => { const c = await camPos(), d = Math.hypot(c.x - cam0.x, c.y - cam0.y, c.z - cam0.z); cam0 = c; return d < 0.001; }, { timeout: 15_000, intervals: [400] }).toBe(true);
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


test.describe('CHAPTER-1-FINALIZATION-002: 勝利の顔・壁・会話の表情', () => {
  const cur = page => page.evaluate(() => /** @type {any} */ (window).__game.player.userData.costume.plateFace.cur);

  test('D: 勝利の顔は 1.2 秒「喜び」で寄り、その後に結果画面の処理(then)を呼んで寄りを解く', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.state.dialogueActive = true; });   // 撃破で入力を止めた状態
    const t0 = await page.evaluate(() => /** @type {any} */ (window).__game.victory());
    await expect(page.locator('html')).toHaveAttribute('data-face-shot', 'victory', { timeout: 3000 });
    await expect.poll(() => cur(page), { timeout: 1000 }).toBe('joy');
    expect(await page.evaluate(() => /** @type {any} */ (window).__vdone)).toBe(0);
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__vdone), { timeout: 4000 }).toBeGreaterThan(0);
    const took = await page.evaluate(t => /** @type {any} */ (window).__vdone - t, t0);
    expect(took).toBeGreaterThan(1100);
    expect(took).toBeLessThan(2500);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.faceShot || ''), { timeout: 3000 }).toBe('');
    expect(errors).toEqual([]);
  });

  test('通常プレイ(dev 無し)と A では勝利の顔は無く、結果画面の処理はすぐ呼ばれる', async ({ page }) => {
    test.setTimeout(90_000);
    for (const q of ['', '?dev=1&costume=legacy']) {
      await start(page, q);
      await page.evaluate(() => /** @type {any} */ (window).__game.victory());
      expect(await page.evaluate(() => /** @type {any} */ (window).__vdone)).toBeGreaterThan(0);   // 同じ呼び出しの中で
      expect(await page.evaluate(() => document.documentElement.dataset.faceShot || '')).toBe('');
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });

  test('D: 顔の正面に壁があれば、寄りのカメラは壁の手前(左右へ振るか縮める)。狭すぎれば寄らない', async ({ page }) => {
    test.setTimeout(90_000);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    await page.waitForTimeout(500);
    // 顔の正面 1.6 m に、顔の向きを横切る幅 2.4 m・厚さ 0.4 m の壁(1 m 以下の細い柱はカメラの判定が無視する: CAMERA_THIN)
    const box = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, p = g.player, yaw = p.rotation.y;
      const cx = g.state.pos.x + Math.sin(yaw) * 1.6, cz = g.state.pos.z + Math.cos(yaw) * 1.6;
      const acrossX = Math.abs(Math.cos(yaw)) > 0.7, hx = acrossX ? 1.2 : 0.2, hz = acrossX ? 0.2 : 1.2;
      const w = { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, __test: true };
      g.walls.push(w);
      return w;
    });
    await page.evaluate(() => /** @type {any} */ (window).__game.victory());
    await expect(page.locator('html')).toHaveAttribute('data-face-shot', 'victory', { timeout: 3000 });
    // 寄りの間、どのフレームでもカメラは壁の箱の外(壁を横切る時は動かさずに切り替える)
    const samples = await page.evaluate(async () => {
      const g = /** @type {any} */ (window).__game, out = [];
      for (let i = 0; i < 12; i++) { await new Promise(r => requestAnimationFrame(() => r(0))); out.push([g.camera.position.x, g.camera.position.z]); }
      return out;
    });
    for (const [x, z] of samples) expect(x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ, `camera ${x},${z}`).toBe(false);
    const c = await page.evaluate(() => { const g = /** @type {any} */ (window).__game; return { x: g.camera.position.x, z: g.camera.position.z, px: g.state.pos.x, pz: g.state.pos.z }; });
    expect(Math.hypot(c.x - c.px, c.z - c.pz)).toBeGreaterThan(0.8);
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__vdone), { timeout: 4000 }).toBeGreaterThan(0);
    // 四方を壁で囲む(0.6 m): 寄らない
    await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, x = g.state.pos.x, z = g.state.pos.z;
      for (const [a, b] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) g.walls.push({ minX: x + a - (b ? 1 : 0.05), maxX: x + a + (b ? 1 : 0.05), minZ: z + b - (a ? 1 : 0.05), maxZ: z + b + (a ? 1 : 0.05), __test: true });
    });
    await page.evaluate(() => /** @type {any} */ (window).__game.victory());
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => document.documentElement.dataset.faceShot || '')).toBe('');
    await page.evaluate(() => { const g = /** @type {any} */ (window).__game; for (let i = g.walls.length - 1; i >= 0; i--) if (g.walls[i].__test) g.walls.splice(i, 1); });
  });

  test('D: 会話の間は戦闘の構えでも「通常」、台詞の指定があればそれ。会話の後は決まりどおり', async ({ page }) => {
    test.setTimeout(90_000);
    await start(page, '?dev=1&face=texture');
    await expect(page.locator('html')).toHaveAttribute('data-review-model', 'D:OK', { timeout: 30_000 });
    await page.evaluate(() => { /** @type {any} */ (window).__game.state.combatStanceT = 30; });
    await expect.poll(() => cur(page)).toBe('determination');
    await page.evaluate(() => /** @type {any} */ (window).__game.talk([{ name: '剣士', text: '……' }, { name: '剣士', text: 'よし!', expr: 'joy' }]));
    await expect.poll(() => cur(page)).toBe('neutral');
    await page.click('#dialogue-overlay');
    await expect.poll(() => cur(page)).toBe('joy');
    await page.click('#dialogue-overlay');
    await expect(page.locator('#dialogue-overlay')).not.toHaveClass(/active/);
    await expect.poll(() => cur(page)).toBe('determination');
  });
});

/* CHARACTER-REBUILD-010 / NEXT: E = 新世代の剣士・盗賊・弓師・魔法使い(?dev=1&body=sheet&costume=next)。通常プレイにも同じ GLB を使う(costume-source-of-truth.spec.js) */
test.describe('CHARACTER-REBUILD-010: E(新世代)', () => {
  const E = REVIEW_NEXT.warrior;
  const Q = '?dev=1&body=sheet&costume=next';

  test('E: 新世代の GLB だけを読み、帯に名前・版・OK。骨は今の動きに付いて回り、9 表情が絵の切り替えで替わる', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    const glb = [];
    page.on('request', r => { if (r.url().includes('.glb')) glb.push(new URL(r.url()).pathname); });
    await start(page, Q);
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText(E.file);
    await expect(page.locator('#review-costume')).toContainText('v ' + E.version);
    await expect(page.locator('#review-model-switch span[data-review-model="E"]')).toHaveCount(1);
    expect(glb.filter(p => p.includes('warrior'))).toEqual(['/' + E.url]);
    const info = await page.evaluate(() => /** @type {any} */ (window).__costume.info());
    expect(info.active).toBe('main');
    expect(info.plateFace).toEqual({ expression: 'neutral' });
    // 骨の位置 = ピボットの位置(今のモーションがそのまま動かす)
    for (const k of Object.keys(info.pivots)) {
      const d = Math.hypot(...info.pivots[k].map((v, i) => v - info.bones[k][i]));
      expect(d, k).toBeLessThan(0.02);
    }
    const seen = await page.evaluate(() => {
      const w = /** @type {any} */ (window), ad = w.__game.player.userData.costume, m = ad.inst.faceMesh.material.map, out = [];
      for (const e of ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'damage', 'pain']) {
        const ok = w.__costume.expression(e, { instant: true });
        out.push([ok, ad.plateFace.cur === e, Math.round(m.offset.x * 3) + Math.round(m.offset.y * 3) * 3]);
      }
      const bad = w.__costume.expression('no-such');
      w.__costume.expression(null);
      return { out, bad };
    });
    expect(seen.out).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [true, true, i]));
    expect(seen.bad).toBe(false);
    expect(errors).toEqual([]);
  });

  test('E: 会話で顔へ寄り、台詞の表情になり、終われば戻る。被弾は苦痛', async ({ page }) => {
    test.setTimeout(120_000);
    await start(page, Q);
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await page.evaluate(() => /** @type {any} */ (window).__game.talk([{ speaker: '剣士', text: 'やった。', expr: 'joy' }]));
    await expect(page.locator('html')).toHaveAttribute('data-face-shot', 'dialogue', { timeout: 10_000 });
    const cur = () => page.evaluate(() => /** @type {any} */ (window).__costume.info().plateFace.expression);
    await expect.poll(cur, { timeout: 10_000 }).toBe('joy');
    await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.state.dialogueActive = false;
      document.getElementById('dialogue-overlay')?.classList.remove('active'); });
    await expect(page.locator('html')).not.toHaveAttribute('data-face-shot', 'dialogue', { timeout: 10_000 });
    await expect.poll(cur, { timeout: 10_000 }).toBe('neutral');
    await page.evaluate(() => { /** @type {any} */ (window).__game.state.hp -= 1; });
    await expect.poll(cur, { timeout: 5_000, intervals: [50] }).toBe('pain');
    await expect.poll(cur, { timeout: 10_000 }).toBe('neutral');
  });

  test('E: GLB が読めなければ赤い帯。旧い姿を代わりに出さない', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route('**/warrior_next.glb*', route => route.fulfill({ status: 404, body: 'missing' }));
    await start(page, Q);
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'ERROR', { timeout: 30_000 });
    await expect(page.locator('#review-costume')).toContainText('nothing shown in its place');
    expect(await shownMeshes(page)).toBe(0);
  });

  // CHARACTER-REBUILD-NEXT: 盗賊。武器は左右の手に 1 本ずつ
  test('E 盗賊: 新世代の GLB を読み、2 本の刃が替わり、今の体は写らない。支援の姿でも同じ', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_NEXT.rogue;
    await start(page, Q, { ...SEED, selectedClass: 'rogue', playerName: '盗賊', scenarioClears: { mansion: 1, duskvillage: 1, ghostship: 1 } });   // 主人公は章で決まる(盗賊 = 3 章の後)
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    const shown = g => {   // 今の体(ピボットの中の、ゲームが作った部品)で、カメラに写る物の数。足元の輪・武器は数えない
      let n = 0; const ad = g.userData.costume;
      ad.body.forEach(o => { let a = o, inTree = false; while (a) { if (a === g) inTree = true; a = a.parent; } if (inTree && (o.layers.mask & 1) && o.visible) n++; });
      g.traverse(o => { if (o.userData.guestWelded && (o.layers.mask & 1)) n++; });
      return { n, id: ad.def.id, mode: ad.mode };
    };
    const me = await page.evaluate(src => {
      const w = /** @type {any} */ (window), f = eval('(' + src + ')'), ad = w.__game.player.userData.costume;
      return { ...f(w.__game.player), a: !!ad.swordClone, b: !!ad.offhandClone, src: w.__game.parts.bodySource };
    }, shown.toString());
    expect(me).toEqual({ n: 0, id: R.id, mode: 'main', a: true, b: true, src: 'sheet' });
    await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.fig = g.guestFigure('rogue'); });
    await expect.poll(() => page.evaluate(src => { const g = /** @type {any} */ (window).__game; g.sync(); return eval('(' + src + ')')(g.fig.group); }, shown.toString()), { timeout: 20_000 })
      .toEqual({ n: 0, id: R.id, mode: 'main' });
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: 弓師。弓は絵の左手、番える矢は弓の枠の中。弦は今のゲームの線を張り直す
  test('E 弓師: 新世代の GLB を読み、弓と矢が替わり、弦 2 本は新しい弓の先まで届いて写る', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_NEXT.archer;
    await start(page, Q, { ...SEED, selectedClass: 'archer', playerName: '弓師', scenarioClears: { mansion: 1, duskvillage: 1 } });   // 弓師 = 2 章の後
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    const me = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, ad = g.player.userData.costume, P = g.parts;
      return { id: ad.def.id, mode: ad.mode, bow: !!ad.swordClone, arrow: !!ad.arrowClone, src: P.bodySource, tip: P.bowTipUp.y,
        strings: P.bowSegs.filter(/** @param {any} o */ o => o.visible && (o.layers.mask & 1)).length };
    });
    expect(me).toEqual({ id: R.id, mode: 'main', bow: true, arrow: true, src: 'sheet', tip: 0.765, strings: 2 });
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: 魔法使い。杖は絵の左手。立っている間は石突が床に着く
  test('E 魔法使い: 新世代の GLB を読み、杖が替わり、石突が床に着いている', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_NEXT.mage;
    await start(page, Q, { ...SEED, selectedClass: 'mage', playerName: '魔法使い', scenarioClears: { mansion: 1 } });   // 魔法使い = 1 章の後
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    await page.waitForTimeout(800);
    const me = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, ad = g.player.userData.costume, P = g.parts;
      g.player.updateMatrixWorld(true);
      const m = P.weapon.matrixWorld.elements;
      return { id: ad.def.id, mode: ad.mode, staff: !!ad.swordClone, src: P.bodySource, foot: m[13] - 1.83 * m[5] - g.state.pos.y };
    });
    expect(me).toMatchObject({ id: R.id, mode: 'main', staff: true, src: 'sheet' });
    expect(Math.abs(me.foot)).toBeLessThan(0.02);
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: 戦騎士(剣士の上位職)。比較の帯はこの URL の時だけ(通常プレイは costume-source-of-truth.spec.js)
  test('E 戦騎士: 新世代の GLB を読み、戦っていない間は背中の特大剣、盾は左の前腕。通常プレイの体は写らない', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_JOBS.battleKnight;
    await startKnight(page, Q);
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    await page.waitForTimeout(800);
    const look = () => page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, ad = g.player.userData.costume, P = g.parts;
      g.player.updateMatrixWorld(true);
      const at = /** @param {any} o */ o => { const m = o.matrixWorld.elements; return g.player.worldToLocal(o.position.clone().set(m[12], m[13], m[14])); };
      const s = P.shield && at(P.shield), h = ad.inst.bones.handR ? at(ad.inst.bones.handR) : at(P.elbowR);
      let shown = false; if (P.shield) P.shield.traverse(/** @param {any} o */ o => { if (o.isMesh && o.visible && (o.layers.mask & 1)) shown = true; });
      return { id: ad.def.id, mode: ad.mode, job: g.state.job, src: P.bodySource, shown, left: s ? s.x : 0, hand: s ? s.distanceTo(h) : 9 };
    });
    const me = await look();
    expect(me).toMatchObject({ id: R.id, mode: 'main', job: 'battleKnight', src: 'sheet', shown: true });
    expect(me.left).toBeGreaterThan(0.25);
    expect(me.hand).toBeLessThan(0.2);
    // 特大剣は背中(右肩の上に柄)。刃の軌跡の長さ(1.73 m)と、見える刃の長さがほぼ合う
    const sword = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, w = g.parts.weapon, V = g.player.position.constructor, y = new V(0, 1, 0).transformDirection(w.matrixWorld), p = g.player.worldToLocal(w.getWorldPosition(new V()));
      let tip = 0; w.traverse(/** @param {any} o */ o => { if (o.isMesh && o.visible && o.geometry) { o.geometry.computeBoundingBox(); tip = Math.max(tip, o.geometry.boundingBox.max.y); } });
      return { x: p.x, y: p.y, z: p.z, down: y.y, tip };
    });
    expect(sword.x).toBeLessThan(-0.2); expect(sword.y).toBeGreaterThan(1.9); expect(sword.z).toBeLessThan(-0.15); expect(sword.down).toBeLessThan(-0.6);
    // 転身した時・別の武器から戻した時も、剣は等倍(以前の上位職の武器の 1.32 倍を掛けない)、軌跡の長さは同じ。盾は持ったまま
    const size = () => page.evaluate(() => { const P = /** @type {any} */ (window).__game.parts; return [P.weapon.scale.x, P.weaponTip.position.y, !!P.shield]; });
    const first = await size();
    expect(first[0]).toBe(1);
    await page.evaluate(() => /** @type {any} */ (window).__game.setAlt(true));
    await page.waitForTimeout(300);
    expect((await size())[2]).toBe(true);
    await page.evaluate(() => /** @type {any} */ (window).__game.setAlt(false));
    await page.waitForTimeout(300);
    expect(await size()).toEqual(first);
    await page.evaluate(() => /** @type {any} */ (window).__game.promote('battleKnight'));
    await expect.poll(async () => (await look()).id, { timeout: 20_000 }).toBe(R.id);
    await page.waitForTimeout(500);
    expect(await size()).toEqual(first);
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: 鷹の目(弓師の上位職)。比較の帯はこの URL の時だけ(通常プレイは costume-source-of-truth.spec.js)
  test('E 鷹の目: 新世代の GLB を読み、大弓は背中、鷹は左の前腕。戻すと鷹も今までの姿に戻る', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_JOBS.hawkEye;
    await startKnight(page, Q, 'archer');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    await expect.poll(() => page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, w = g.parts.weapon, V = g.player.position.constructor; g.player.updateMatrixWorld(true);
      const p = g.player.worldToLocal(w.getWorldPosition(new V())), h = g.scene.getObjectByName('hawk'), q = h && g.player.worldToLocal(h.position.clone()), ad = g.player.userData.costume;
      return { id: ad.def.id, job: g.state.job, back: p.z < -0.15 && p.y > 1.3, hawk: !!q && q.x > 0.15 && q.y > 1.3 && q.y < 2.3 && h.getObjectByName('hawk_perched')?.visible, hawks: g.scene.children.filter(/** @param {any} o */ o => o.name === 'hawk').length };
    }), { timeout: 40_000 }).toEqual({ id: R.id, job: 'hawkEye', back: true, hawk: true, hawks: 1 });
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: 魔導士(魔法使いの上位職)。比較の帯はこの URL の時だけ(通常プレイは costume-source-of-truth.spec.js)
  test('E 魔導士: 新世代の GLB を読み、閉じた本は右の腰。構えると左手で開き、納めると閉じる', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_JOBS.archmage;
    await startKnight(page, Q, 'mage');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    const book = () => page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, w = g.parts.weapon, V = g.player.position.constructor; g.player.updateMatrixWorld(true);
      const p = g.player.worldToLocal(w.getWorldPosition(new V())), ad = g.player.userData.costume;
      return { id: ad.def.id, job: g.state.job, side: p.x < -0.15 ? 'hip' : p.x > 0.1 ? 'left' : 'mid', open: ad.book.a.rotation.y > 0.5 };
    });
    await expect.poll(book, { timeout: 40_000 }).toEqual({ id: R.id, job: 'archmage', side: 'hip', open: false });
    await page.keyboard.press('KeyJ');
    await expect.poll(book, { timeout: 10_000 }).toEqual({ id: R.id, job: 'archmage', side: 'left', open: true });
    await expect.poll(book, { timeout: 30_000 }).toEqual({ id: R.id, job: 'archmage', side: 'hip', open: false });
    expect(errors).toEqual([]);
  });

  // CHARACTER-REBUILD-NEXT: バーサーカー(盗賊の上位職)。比較の帯はこの URL の時だけ(通常プレイは costume-source-of-truth.spec.js)
  test('E バーサーカー: 新世代の GLB を読み、斧は背・幅広の刃は右の腰。構えると左右の手で持ち、納めると戻る', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page), R = REVIEW_JOBS.berserker;
    await startKnight(page, Q, 'rogue');
    await expect(page.locator('html')).toHaveAttribute('data-review-costume', 'OK', { timeout: 40_000 });
    await expect(page.locator('#review-costume')).toContainText('v ' + R.version);
    const pair = () => page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, V = g.player.position.constructor; g.player.updateMatrixWorld(true);
      const at = o => g.player.worldToLocal(o.getWorldPosition(new V())), a = at(g.parts.weapon), b = at(g.parts.offhandWeapon);
      return { id: g.player.userData.costume.def.id, job: g.state.job, axe: a.z < -0.15 ? 'back' : a.x > 0.25 ? 'left' : 'mid', blade: b.x < -0.25 ? (b.z > 0.1 ? 'right' : 'hip') : 'mid' };
    });
    await expect.poll(pair, { timeout: 40_000 }).toEqual({ id: R.id, job: 'berserker', axe: 'back', blade: 'hip' });
    await page.keyboard.press('KeyJ');
    await expect.poll(pair, { timeout: 10_000 }).toEqual({ id: R.id, job: 'berserker', axe: 'left', blade: 'right' });
    await expect.poll(pair, { timeout: 30_000 }).toEqual({ id: R.id, job: 'berserker', axe: 'back', blade: 'hip' });
    expect(errors).toEqual([]);
  });

  test('戦騎士: costume=old なら今までの姿のまま。新しい GLB は読まない', async ({ page }) => {
    test.setTimeout(90_000);
    const req = [], errors = watchErrors(page);
    page.on('request', r => { if (r.url().includes('warknight_next')) req.push(r.url()); });
    await startKnight(page, '?dev=1&costume=old');
    await page.waitForTimeout(2500);
    const me = await page.evaluate(() => { const g = /** @type {any} */ (window).__game; return { job: g.state.job, shield: !!g.parts.shield, src: g.parts.bodySource, next: !!(g.player.userData.costume && /_next$/.test(g.player.userData.costume.def.id)) }; });
    expect(me).toMatchObject({ job: 'battleKnight', shield: false, next: false });
    expect(me.src).not.toBe('sheet');
    expect(req).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('dev=1 の無い costume=next は何も変えない(比較の帯・切り替えは出ない)', async ({ page }) => {
    test.setTimeout(90_000);
    const req = [];
    page.on('request', r => { if (r.url().includes('dev-review/')) req.push(r.url()); });
    await start(page, '?body=sheet&costume=next');
    await page.waitForTimeout(1500);
    await expect(page.locator('#review-costume')).toHaveCount(0);
    await expect(page.locator('#review-model-switch')).toHaveCount(0);
    expect(req).toEqual([]);
  });
});
