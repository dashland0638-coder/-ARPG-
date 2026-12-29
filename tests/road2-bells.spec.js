// @ts-check
/* GXR-009-5: 道標の鈴(群れを退けると一度だけ鳴って揺れ、草が静まる)と、朝日の影(影の旅人の影だけ遅れて伸びる) */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const PROBE = `
;window.__rb = {
  joined(){ return road2Joined; },
  go(x, z, yaw){ const g = road2GroundAt(x, z); state.maxHp = state.hp = 99999; state.pos.set(x, g === null ? 0 : g, z); state.vel.set(0, 0, 0); camAutoOn = false; state.camYaw = yaw;
    camera.position.copy(state.pos).add(getCamOffset()); return true; },
  bells(){ return road2Bells.map(b=> ({fight:b.fight, t:b.t, swing:b.hang.rotation.x, rung:road2TalkCount['bell-' + b.fight] || 0})); },
  calm(){ return {w:road2CalmU.w.value, x:road2CalmU.pos.value.x, z:road2CalmU.pos.value.y}; },
  fight(id){ return {cleared: !!(road2Fights[id] && road2Fights[id].cleared), alive: enemies.filter(en=> en && en.road2Fight === id && !en.dead).length}; },
  kill(id){ enemies.filter(en=> en && en.road2Fight === id && !en.dead).forEach(en=> dealDamageToEnemy(en, 1e7, false)); return true; },
  dawn(){ road2StartDawnShadows(); return road2Dawn.list.map(s=> s.late); },
  dawnNow(){ return road2Dawn ? {t:road2Dawn.t, len:road2Dawn.list.map(s=> s.m.scale.y), off:road2Dawn.off.length} : null; },
  dawnEnd(){ const off = road2Dawn.off.slice(); road2EndDawnShadows(); return {left:!!road2Dawn, back:off.every(o=> o.castShadow === shadowOn)}; },
  light(){ road2DayPos = road2DayTarget = 5; return true; },
};`;

test('鈴は退けた時に一度だけ鳴り、草が静まる。朝日の影は影の旅人だけ遅れて伸び、本物の影へ戻る', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'rogue', guestKey: 'archer', scenario: 'road', waypoint: 'joined' });
  await page.waitForFunction(() => /** @type {any} */ (window).__rb);
  const R = (fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__rb[fn](...a), [fn, a]);
  const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bells-${n}.png` }); };
  await expect.poll(() => R('joined'), { timeout: 90_000 }).toBe(true);

  // 出撃した時は、どの鈴も鳴っていない
  expect((await R('bells')).every(b => b.t === null && b.swing === 0)).toBe(true);
  await R('go', 1100, 162, Math.PI);   // 原野の F2-1 の引き金
  await expect.poll(async () => (await R('fight', 'F2-1')).alive, { timeout: 30_000 }).toBeGreaterThan(0);
  expect((await R('bells')).find(b => b.fight === 'F2-1').rung).toBe(0);
  await R('go', 1100, 175.5, Math.PI);   // 鈴(1101.6, 179.2)が見える所
  // 全部の波を退けるまで鳴らない
  await expect.poll(async () => { await R('kill', 'F2-1'); return (await R('fight', 'F2-1')).cleared; }, { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => (await R('bells')).find(b => b.fight === 'F2-1').rung, { timeout: 20_000 }).toBe(1);
  await expect.poll(async () => Math.abs((await R('bells')).find(b => b.fight === 'F2-1').swing), { timeout: 10_000, intervals: [60] }).toBeGreaterThan(0.1);
  await shot('ring');
  await expect.poll(async () => (await R('calm')).w, { timeout: 20_000 }).toBeGreaterThan(0.9);
  expect((await R('calm')).z).toBe(179.2);
  const all = await R('bells');
  expect(all.filter(b => b.rung).map(b => b.fight), 'ほかの鈴は鳴らない').toEqual(['F2-1']);

  // 朝日の影: 道の果て。自分は影の旅人 → 自分の影が遅れる
  await R('go', 1100, 728, Math.PI);
  await R('light');
  await page.waitForTimeout(1500);
  expect(await R('dawn')).toContain(true);
  await expect.poll(async () => Math.max(...(await R('dawnNow')).len), { timeout: 20_000, intervals: [80] }).toBeGreaterThan(0.6);
  const mid = await R('dawnNow');
  expect(Math.min(...mid.len), '遅れる影はまだ伸びていない').toBeLessThan(0.3);
  expect(mid.off).toBeGreaterThan(0);
  await shot('dawn-mid');
  await expect.poll(async () => Math.min(...(await R('dawnNow')).len), { timeout: 30_000 }).toBe(1);
  await shot('dawn-full');
  expect(await R('dawnEnd')).toEqual({ left: false, back: true });
  expect(errors).toEqual([]);
});
