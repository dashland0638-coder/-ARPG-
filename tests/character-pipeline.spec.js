// @ts-check
/* CHARACTER-PIPELINE-001(DEC-055): Blender で造形した剣士の新メイン衣装(GLB)のゲーム内の検証。
 *
 * ・GLB を GLTFLoader で読み、剣士(テストモード・本編)に新メインとして表示する。レガシーの体は層 31 へ移して
 *   見えなくなり(消えない)、武器の枠には GLB の大剣が入る
 * ・骨はレガシーのピボット(既存のモーションのコードが回す Group)の位置にいつも一致する ―― 待機・歩行・走行・
 *   回避・通常攻撃・スキル・被弾・必殺技(終了系)とその後の戻りで確かめる(判定・速度・タイミングのコードは
 *   変えていないので、ここでは「同じピボットで動く」ことを見る)
 * ・設定メニュー「衣装」で 新メイン ↔ レガシー を切り替えられ、セーブ(純追加の costumes)に残る。costumes の
 *   無い旧セーブは新メイン、レガシーを選んだセーブはレガシーで始まる
 * ・上位職の転身中はレガシー(転身の装飾を壊さない)
 * ・描画回数: 新メインの方がレガシーより少ない(1 枚のアトラス)
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';

const PROBE = `
;window.__cp = {
  calls(){
    renderer.info.autoReset = false; renderer.info.reset();
    renderScene();
    const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    renderer.info.autoReset = true;
    return r;
  },
  legacyOnLayer0(){
    const ad = player.userData.costume; if(!ad) return -1;
    let n = 0; ad.hidden.forEach(h=>{ if(h.o.layers.isEnabled(0)) n++; });
    return n;
  },
  legacyVisibleMeshes(){
    let n = 0;
    player.traverseVisible(o=>{ if(o.isMesh && o.layers.isEnabled(0) && !o.userData.isOutline && !o.userData.isXray) n++; });
    return n;
  },
  hurt(){ applyIncomingDamageMul(1); return state.playerHitReactT; },
  fillUlt(){ state.ultGauge = ULT_GAUGE_MAX; },
  job(){ return state.job; },
  save(){ return buildSaveData().costumes; },
};`;

async function withProbe(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
}

async function startWarriorTestMode(page, { upperJob = false } = {}) {
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="warrior"]');
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  if (upperJob) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), { timeout: 20_000 });
  expect(await page.evaluate(() => window.__costume.ready())).toBe('ready');
}

const info = page => page.evaluate(() => window.__costume.info());

/* 骨 = ピボット(root 基準の位置、1 mm 以内)。ずれていれば衣装が体から外れて見える */
async function expectBonesOnPivots(page, label) {
  const r = await info(page);
  expect(r.active, label).toBe('main');
  const keys = Object.keys(r.pivots);
  expect(keys.length, label).toBe(13);
  for (const k of keys) {
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(r.bones[k][i] - r.pivots[k][i]), `${label}: ${k}[${i}]`).toBeLessThan(1e-3);
    }
  }
  return r;
}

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
async function seedSave(page, extra) {
  await page.addInitScript(save => {
    if (!sessionStorage.getItem('cp-seeded')) {
      localStorage.setItem('soulforge_save_v1', JSON.stringify(save));
      sessionStorage.setItem('cp-seeded', '1');
    }
  }, Object.assign({}, SEED, extra));
}

async function openSettings(page) {
  const menuOpen = () => page.evaluate(() => document.getElementById('menu-overlay').classList.contains('active'));
  for (let i = 0; i < 40 && !(await menuOpen()); i++) {
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
      await page.evaluate(() => document.getElementById('dialogue-overlay').click());
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1200);
  }
  await page.waitForFunction(() => document.getElementById('menu-overlay').classList.contains('active'));
  await page.click('#menu-overlay [data-menu-tab="settings"]');
}

test.describe('CHARACTER-PIPELINE-001 剣士の新メイン衣装(Blender GLB)', () => {
  test('GLB を読み込んで表示し、骨がレガシーのピボットに一致する / 描画回数が減る', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await withProbe(page);
    await openGame(page, { query: '&costume=main' });   // 新メインはこの URL だけ(DEC-067 N-42)
    await startWarriorTestMode(page);
    await page.waitForTimeout(800);
    const r = await expectBonesOnPivots(page, '待機');
    expect(r.asset.status).toBe('ready');
    expect(r.stats.materials).toBe(1);
    expect(r.stats.meshes, '本体 / LOD1 / LOD2 / 大剣').toBe(4);
    expect(r.lod, 'ゲームのカメラの距離は LOD1(三角形の上限 35,000 の内)').toBe(1);
    expect(r.stats.tris).toBeLessThanOrEqual(30000);
    expect(r.hidden, 'レガシーの体は消さずに隠す').toBeGreaterThan(50);
    expect(r.sword, '大剣は GLB の形').toBe(true);
    expect(await page.evaluate(() => window.__cp.legacyOnLayer0())).toBe(0);
    // 見えている本体メッシュ: GLB の本体 + GLB の大剣(+ 足元の輪・特別な武器の効果)だけ
    expect(await page.evaluate(() => window.__cp.legacyVisibleMeshes())).toBeLessThanOrEqual(4);
    const main = await page.evaluate(() => window.__cp.calls());
    await page.evaluate(() => window.__costume.set('legacy'));
    await page.waitForTimeout(300);
    expect((await info(page)).active).toBe('legacy');
    expect(await page.evaluate(() => window.__cp.legacyVisibleMeshes()), 'レガシーへ戻すと元の体が出る').toBeGreaterThan(50);
    const legacy = await page.evaluate(() => window.__cp.calls());
    test.info().annotations.push({ type: 'draw-calls', description: `main ${main.calls} (${main.tris} tris) / legacy ${legacy.calls} (${legacy.tris} tris)` });
    expect(main.calls, `描画回数 main ${main.calls} < legacy ${legacy.calls}`).toBeLessThan(legacy.calls);
    await page.evaluate(() => window.__costume.set('main'));
    await page.waitForTimeout(300);
    expect((await info(page)).active).toBe('main');
    expect(errors).toEqual([]);
  });

  test('既存のモーション(待機・歩行・走行・回避・攻撃・スキル・被弾・必殺技・戻り)で骨がピボットに付いていく', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await withProbe(page);
    await openGame(page, { query: '&costume=main' });   // 新メインはこの URL だけ(DEC-067 N-42)
    await startWarriorTestMode(page);
    await page.waitForTimeout(800);
    const rest = await expectBonesOnPivots(page, '待機');

    await page.keyboard.down('w');
    await page.waitForTimeout(450);
    await expectBonesOnPivots(page, '歩行');
    await page.waitForTimeout(900);
    const run = await expectBonesOnPivots(page, '走行');
    await page.keyboard.up('w');
    // 歩き・走りで脚の骨が実際に動いている(レガシーのピボットと同じだけ)
    const moved = Math.abs(run.bones.kneeL[2] - rest.bones.kneeL[2]) + Math.abs(run.bones.kneeR[2] - rest.bones.kneeR[2])
      + Math.abs(run.bones.ankleL[1] - rest.bones.ankleL[1]) + Math.abs(run.bones.ankleR[1] - rest.bones.ankleR[1]);
    expect(moved, '脚が動く').toBeGreaterThan(0.01);
    await page.waitForTimeout(600);

    await page.keyboard.press('Shift');
    await page.waitForTimeout(150);
    await expectBonesOnPivots(page, '回避');
    await page.waitForTimeout(900);

    await page.keyboard.press('j');
    /* 最初の一振りは出だしの動きが小さく、決めた時間に 1 回だけ測ると、機械の速さしだいで
       振る前を測ってしまう。腕が振られるまで測り直す(どの瞬間も骨はピボットに付いていること) */
    await expect.poll(async () => {
      const atk = await expectBonesOnPivots(page, '通常攻撃');
      return Math.abs(atk.bones.elbowR[1] - rest.bones.elbowR[1]) + Math.abs(atk.bones.elbowL[1] - rest.bones.elbowL[1]);
    }, { message: '腕が振られる', timeout: 4000, intervals: [50] }).toBeGreaterThan(0.02);
    await page.waitForTimeout(900);

    await page.keyboard.press('l');
    await page.waitForTimeout(250);
    await expectBonesOnPivots(page, 'スキル');
    await page.waitForTimeout(1300);

    expect(await page.evaluate(() => window.__cp.hurt())).toBeGreaterThan(0);
    await page.waitForTimeout(80);
    await expectBonesOnPivots(page, '被弾');
    await page.waitForTimeout(900);

    await page.evaluate(() => window.__cp.fillUlt());
    await page.keyboard.press('k');
    await page.waitForTimeout(350);
    await expectBonesOnPivots(page, '必殺技');
    await page.waitForTimeout(3000);
    const back = await expectBonesOnPivots(page, '戻り');
    // 戻りの姿勢: 腰の高さが待機と同じ(数 cm 以内。待機の呼吸・足の置き直しの揺れは許す)
    expect(Math.abs(back.bones.waist[1] - rest.bones.waist[1])).toBeLessThan(0.06);
    expect(errors).toEqual([]);
  });

  test('設定メニューの「衣装」で切り替えられ、セーブに残る(旧セーブは新メイン)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await withProbe(page);
    await seedSave(page, {});   // costumes の無い旧セーブ
    await openGame(page, { query: '&costume=main' });   // 新メインはこの URL だけ(DEC-067 N-42)
    await page.click('#cc-continue-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
    expect(await page.evaluate(() => window.__costume.ready())).toBe('ready');
    await page.waitForTimeout(600);
    expect((await info(page)).active, '旧セーブ(costumes 無し)は新メイン').toBe('main');

    await openSettings(page);
    await expect(page.locator('#set-costume')).toHaveText('新メイン');
    await page.click('#set-costume');
    await expect(page.locator('#set-costume')).toHaveText('レガシー');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('soulforge_save_v1') || '{}'));
    expect(saved.costumes).toEqual({ warrior: 'legacy' });
    expect(saved.v, 'SAVE_VERSION は変えない(純追加)').toBe(2);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    expect((await info(page)).active).toBe('legacy');

    // 読み直し(同じタブ: sessionStorage の印で種のセーブは入れ直さない)→ レガシーのまま
    await page.reload();
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', { timeout: 15_000 });
    await page.click('#cc-continue-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
    await page.evaluate(() => window.__costume.ready());
    await page.waitForTimeout(600);
    expect((await info(page)).active, 'セーブのレガシーが残る').toBe('legacy');
    expect(await page.evaluate(() => window.__cp.save())).toEqual({ warrior: 'legacy' });
    expect(errors).toEqual([]);
  });

  test('上位職(戦騎士)の転身中はレガシー衣装のまま', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await withProbe(page);
    await openGame(page, { query: '&costume=main' });   // 新メインはこの URL だけ(DEC-067 N-42)
    await startWarriorTestMode(page, { upperJob: true });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.__cp.job())).toBe('battleKnight');
    const r = await info(page);
    expect(r.active).toBe('legacy');
    expect(r.selected, '選択は新メインのまま(転身を解けば新メインへ戻る)').toBe('main');
    expect(errors).toEqual([]);
  });
});
