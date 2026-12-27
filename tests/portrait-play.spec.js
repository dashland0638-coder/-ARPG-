// @ts-check
/* 縦画面の遊び方(GXR-007-0、DEC-069): 上 = ゲームの画面、下 = 操作パネル。
   ボタンがパネルの中にあり、互いに重ならず、44px 以上で、実際に効くこと。向きを変えても遊び続けられること。 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue, startTestMode } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const BUTTONS = ['#btn-attack', '#btn-dodge', '#btn-jump', '#btn-ult', '#btn-charge', '#loot-potion-btn', '#btn-cam-left', '#btn-cam-right'];
const rect = (page, sel) => page.locator(sel).evaluate(el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

async function start(page) {
  await openGame(page);
  await page.click('#cc-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
}

async function checkLayout(page, label, w, h) {
  const canvas = await rect(page, '#canvas-wrap canvas'), panel = await rect(page, '#touch-controls');
  expect(Math.abs(canvas.b - panel.t), `${label}: 画面とパネルの境`).toBeLessThanOrEqual(1);
  expect(panel.b).toBe(h);
  expect(canvas.h, `${label}: 画面は半分以上`).toBeGreaterThanOrEqual(h / 2 - 1);
  const rs = [];
  for (const sel of [...BUTTONS, '#joy-base']) {
    const r = await rect(page, sel);
    expect(Math.min(r.w, r.h), `${label}: ${sel} は 44px 以上`).toBeGreaterThanOrEqual(44);
    expect(r.t >= panel.t && r.b <= h && r.l >= 0 && r.r <= w, `${label}: ${sel} はパネルの中 ${JSON.stringify(r)}`).toBe(true);
    for (const [s, o] of rs) expect(hit(r, o), `${label}: ${sel} と ${s} が重なる`).toBe(false);
    rs.push([sel, r]);
    if (sel !== '#joy-base') {
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.action-btn, #btn-cam-left, #btn-cam-right')?.id, [(r.l + r.r) / 2, (r.t + r.b) / 2]);
      expect('#' + top, `${label}: ${sel} が一番上でタップを受ける`).toBe(sel);
    }
  }
  const hud = [];
  for (const sel of ['.hud-topleft', '.hud-loot', '#minimap-wrap', '#boss-bar-wrap']) {
    const r = await rect(page, sel);
    expect(r.b <= panel.t && r.l >= 0 && r.r <= w, `${label}: ${sel} は画面の側 ${JSON.stringify(r)}`).toBe(true);
    for (const [s, o] of hud) expect(hit(r, o), `${label}: ${sel} と ${s} が重なる`).toBe(false);
    hud.push([sel, r]);
  }
}

test('縦画面: 会話はパネルの場所に出て、操作パネルは重ならず、3 つの画面の大きさに収まる', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page);
  const overlay = page.locator('#dialogue-overlay');
  await expect(overlay).toHaveClass(/active/, { timeout: 15_000 });
  const box = await rect(page, '#dialogue-overlay .dialogue-box'), pad = await rect(page, '#touch-controls');
  expect(box.t, '短い会話はゲームの画面を隠さない').toBeGreaterThanOrEqual(pad.t - 1);
  await dismissIntroDialogue(page);
  await page.waitForTimeout(600);
  for (const [w, h] of [[390, 844], [390, 664], [375, 553]]) {
    await page.setViewportSize({ width: w, height: h });
    await expect.poll(async () => (await rect(page, '#touch-controls')).b).toBe(h);
    await page.waitForTimeout(300);
    await checkLayout(page, `${w}×${h}`, w, h);
  }
  expect(errors).toEqual([]);
});

test('縦画面: HUD に出る数字などは、操作パネルの上に描かれない', async ({ page }) => {
  await start(page);
  await dismissIntroDialogue(page);
  const pad = await rect(page, '#touch-controls');
  const seen = await page.evaluate(([x, y]) => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;left:0;top:${y - 40}px;width:100px;height:80px;pointer-events:auto;`;
    document.getElementById('hud').appendChild(el);
    const at = yy => document.elementFromPoint(x, yy) === el;
    const out = { above: at(y - 5), below: at(y + 20) };
    el.remove();
    return out;
  }, [5, pad.t]);
  expect(seen).toEqual({ above: true, below: false });
});

test('縦画面: 画面の下へ外れた敵の HP バーは出ず、見えている敵のバーはゲームの画面の中に出る', async ({ page }) => {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + '\n;window.__bars = { get enemies(){ return enemies; }, camera, mobBars, updateMobBars };' });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  const pad = await rect(page, '#touch-controls');
  await page.waitForFunction(() => /** @type {any} */ (window).__bars.enemies.some(e => !e.isBoss && !e.dead), null, { timeout: 30_000 });
  const got = await page.evaluate(() => {
    const g = /** @type {any} */ (window).__bars;
    const en = g.enemies.find(e => !e.isBoss && !e.dead);
    en.dormant = false; en.hp = en.hpMax * 0.5; en.barT = 5;
    const at = ndcY => {   // カメラの前 10 の所の、画面の縦 ndcY の点へ置く
      g.camera.updateMatrixWorld();
      const p = en.group.position.clone().set(0, ndcY, 0.5).unproject(g.camera).sub(g.camera.position).normalize().multiplyScalar(10).add(g.camera.position);
      en.group.position.copy(p);
      g.updateMobBars();
      const el = g.mobBars.get(en);
      return { opacity: el.style.opacity, top: parseFloat(el.style.top) };
    };
    return { inside: at(-0.3), below: at(-2) };
  });
  expect(got.inside.opacity).toBe('1');
  expect(got.inside.top).toBeLessThan(pad.t);
  expect(got.below.opacity).toBe('0');
});

test('縦画面: スティックで歩け、横へ回すと今までの配置、戻すとパネルに戻る', async ({ page }) => {
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + '\n;window.__game = { state, get camera(){ return camera; } };' });
  });
  await start(page);
  await dismissIntroDialogue(page);
  await page.waitForTimeout(600);
  const pos = () => page.evaluate(() => { const p = /** @type {any} */ (window).__game.state.pos; return [p.x, p.z]; });
  const from = await pos();
  const j = await rect(page, '#joy-base');
  await page.mouse.move((j.l + j.r) / 2, (j.t + j.b) / 2);
  await page.mouse.down();
  await page.mouse.move((j.l + j.r) / 2, j.b);
  await expect.poll(async () => { const p = await pos(); return Math.hypot(p[0] - from[0], p[1] - from[1]); }, { timeout: 15_000 }).toBeGreaterThan(0.3);
  await page.mouse.up();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('body')).not.toHaveClass(/portrait-play/);
  await expect.poll(async () => (await rect(page, '#canvas-wrap canvas')).h).toBe(390);
  expect(await page.evaluate(() => /** @type {any} */ (window).__game.camera.fov)).toBe(50);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('body')).toHaveClass(/portrait-play/);
  await expect.poll(async () => (await rect(page, '#canvas-wrap canvas')).h).toBeLessThan(600);
  expect(errors).toEqual([]);
});
