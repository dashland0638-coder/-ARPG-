// @ts-check
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, startTestMode } from './helpers.js';

/* 支援の役割(GXR-002-8): 弓師は離れて射る・床の印の攻撃を受ける・膝をついても自分で起き上がる・主人公が戦わない間は弱い */
const PROBE = `
;window.__al = {
  go(){ state.maxHp = state.hp = 99999; const en = enemies.filter(e=> !e.dead && !e.dormant).sort((a, b)=> a.group.position.distanceTo(state.pos) - b.group.position.distanceTo(state.pos))[0];
    const p = en.group.position; state.pos.set(p.x, p.y, p.z - 5); placeGuestNearPlayer(); guestCompanion.pos.set(p.x + 1.5, p.y, p.z - 1.5); en.triggered = true; this.en = en; return true; },
  s(){ const g = guestCompanion, L = g.life; return {hp:L ? L.hp : 1, kneel:!!L && allyKneeling(L), ring:!!(guestRing && guestRing.visible), d:Math.hypot(g.pos.x - this.en.group.position.x, g.pos.z - this.en.group.position.z), alive:state.hp > 0}; },
  mark(){ const P = guestCompanion.pos, en = this.en; const m = {kind:'fan', x:P.x, z:P.z, yaw:0, reach:30, inner:0, half:Math.PI, k:0.95, color:1, en}; en.atk = 40; state.maxHp = 100;
    guestCompanion.life.hp = 1; guestCompanion.life.safeT = 0; _foeMarks.length = 0; _foeMarks.push(m); guestUnderFire(guestCompanion.life, false); const before = guestCompanion.life.hp;
    _foeMarks.length = 0; guestUnderFire(guestCompanion.life, false); return [before, guestCompanion.life.hp]; },
  kneel(){ const L = guestCompanion.life; L.safeT = 0; return hurtAlly(L, 9, false); },
};`;

test('弓師の支援は離れて射る。床の印で傷つき、膝をついても自分で起き上がる', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', guestKey: 'archer' });
  const R = f => page.evaluate(f => /** @type {any} */ (window).__al[f](), f);
  await R('go');
  await expect.poll(async () => (await R('s')).d, { timeout: 45_000 }).toBeGreaterThan(6);
  await expect(page.locator('.dmg-pop').first()).toBeVisible({ timeout: 45_000 });   // 離れたまま矢が当たる
  expect((await R('s')).d).toBeGreaterThan(4.4);
  const [before, after] = await R('mark');
  expect(before).toBe(1);
  expect(after).toBeCloseTo(0.6, 2);
  expect(await R('kneel')).toBe('kneel');
  await expect.poll(async () => { const s = await R('s'); return s.kneel && s.ring; }, { timeout: 10_000 }).toBe(true);
  await expect.poll(async () => { const s = await R('s'); return s.kneel || s.ring; }, { timeout: 60_000 }).toBe(false);
  const s = await R('s');
  expect(s.hp).toBeGreaterThan(0.5);
  expect(s.alive).toBe(true);   // 支援が膝をついても、主人公は倒れない
  expect(errors).toEqual([]);
});
