// @ts-check
/* GXR-008-1(DEC-077): 音の経路。
   1. 実際の音で測る: 普段の大きさは直結の時と変わらない / 大きな音が重なっても割れない / 右の音は右から聞こえる
   2. 時計塔 5 層(鐘楼)に立っても、真上の 6 層のボスの曲は鳴らない */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test('音の経路: 普段の大きさはそのまま、重なっても割れず、場所のある音は左右に分かれる', async ({ page }) => {
  await openGame(page);
  const r = await page.evaluate(async () => {
    const M = await import(/* @vite-ignore */ '/src/audio/mix-bus.js');
    // 440Hz を amp の大きさで 1 秒。後ろ半分のピーク(L, R)
    const run = async wire => {
      const ctx = new OfflineAudioContext(2, 44100, 44100), m = M.createMix(ctx, 1, 0.7);
      const osc = (amp, to, f = 440) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = amp; o.connect(g); g.connect(to); o.start(0); };
      wire(ctx, m, osc);
      const b = await ctx.startRendering();
      return [0, 1].map(c => { const x = b.getChannelData(c); let p = 0; for (let i = 22050; i < x.length; i++) p = Math.max(p, Math.abs(x[i])); return p; });
    };
    return {
      quiet: await run((c, m, o) => o(0.3, m.bgm)),
      loud: await run((c, m, o) => { o(0.9, m.bgm); for (let i = 0; i < 6; i++) o(0.4, m.fx, 440); }),
      centre: await run((c, m, o) => o(0.3, M.placedInput(c, m, { pan: 0, gain: 1 }).input)),
      right: await run((c, m, o) => o(0.3, M.placedInput(c, m, { pan: 0.7, gain: 1 }).input)),
    };
  });
  test.info().annotations.push({ type: 'peaks', description: JSON.stringify(r) });
  for (const p of [...r.quiet, ...r.centre]) expect(Math.abs(20 * Math.log10(p / 0.3)), JSON.stringify(r)).toBeLessThan(0.2);
  expect(Math.max(...r.loud), '直結なら 3.3 になる重なり').toBeLessThan(1);
  expect(r.right[1]).toBeGreaterThan(r.right[0] * 2);
  expect(r.right[0], '片耳だけにはしない').toBeGreaterThan(0.03);
});

test('時計塔 5 層: 真上の 6 層のボスの曲は鳴らない', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  /* 6 層のボスの真下に立たせる(開始地点の鐘楼の端はボスから 18m より遠く、不具合が起きない) */
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + `
;window.__under = ()=>{ const b = enemies.find(e=> e.isBoss); state.pos.set(b.group.position.x, 34, b.group.position.z);
  return { alive: !b.dead && !b.dormant, d: state.pos.distanceTo(b.group.position), range: BOSS_RANGE }; };` });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'rogue', guestKey: 'archer', scenario: 'clocktower', waypoint: 'f5bell', level: 99 });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  const readout = () => page.evaluate(() => { const el = document.getElementById('dev-bgm-count'); return el && el.firstChild ? el.firstChild.textContent || '' : ''; });
  await expect.poll(readout, { timeout: 60_000 }).toContain('clocktower');
  const seen = new Set(), near = [];
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) await page.click('#dialogue-overlay');
    near.push(await page.evaluate(() => /** @type {any} */ (window).__under()));
    await page.waitForTimeout(300);
    seen.add(await readout());
  }
  expect(near.every(n => n.alive && n.d < n.range), '起きたボスの、曲が変わる距離の中にいる').toBe(true);
  expect([...seen].filter(t => /cue:boss/.test(t))).toEqual([]);
  expect(errors).toEqual([]);
});
