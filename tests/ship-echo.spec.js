// @ts-check
/* GXR-009-1: 幽霊船のループの幻影。居る・消える・本物に触れない・酒場へ戻ると残らない */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

const PROBE = `
;window.__se = {
  st(){ const e = shipEcho, f = e && e.on ? e.figs[e.who] : null, r = gsRoomAt(state.pos.x, state.pos.z, gsFlags.phase);
    return {world: currentWorldKey, phase: gsFlags.phase, loop: gsFlags.loopDone, room: r && r.id, on: !!f, who: e && e.who, spent: !!(e && e.spent),
      echo: f ? [f.group.position.x, f.group.position.z] : null, ally: guestCompanion ? [guestCompanion.pos.x, guestCompanion.pos.z] : null, me: [state.pos.x, state.pos.z],
      inList: !!f && (enemies.some(x=> x.group === f.group) || guestCompanion === f), lamps: e && e.nooks[e.room] ? e.nooks[e.room].lamps.filter(l=> l.visible).length : 0}; },
  open(k){ stopCutscene(); state.dialogueActive = false; document.getElementById('dialogue-overlay').classList.remove('active'); (Array.isArray(k) ? k : [k]).forEach(i=>{ gsEvents[i].fired = true; }); return true; },
  quiet(){ state.invuln = 1e9; enemies.forEach(e=>{ if(!e.dead){ e.dead = true; e.triggered = false; e.respawnT = 1e9; if(e.group) e.group.visible = false; } }); return true; },
  go(x, z){ state.pos.set(x, state.pos.y, z); state.vel.set(0, 0, 0); lastSolid = state.pos.clone(); if(guestCompanion) guestCompanion.pos.set(x + 1.4, state.pos.y, z + 1); return true; },
  loop(){ gsRoomEntered.xBilge = 1; gsOnLoop(); gsOnArriveRoom('xBilge'); return true; },
  town(){ buildWorld('tavern'); return !shipEcho; },
};`;

test('食堂……? で支援と同じ姿が反対側に立ち、近づくと消える。ループの後は自分の姿。酒場へ戻ると残らない', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'archer', guestKey: 'mage', scenario: 'ghostship', waypoint: 'wrongmess' });
  await page.waitForFunction(() => /** @type {any} */ (window).__se);
  const R = (fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__se[fn](...a), [fn, a]);
  await expect.poll(async () => { const s = await R('st'); return s.world + s.phase; }, { timeout: 120_000 }).toBe('ghostshippost');
  await R('open', ['wrongB', 'wrongC']); await R('quiet');
  await R('go', -1.5, 66);
  await expect.poll(async () => { await R('quiet'); return (await R('st')).on; }, { timeout: 60_000 }).toBe(true);
  const a = await R('st');
  expect(a.who).toBe('ally');
  expect(a.inList).toBe(false);
  expect(a.echo[0]).toBeLessThan(a.ally[0] - 4);   // 部屋の反対側(中心 x = -7 の向こう)へ離れて立つ
  // 近づくと消えて、その部屋では戻らない。本物は隣に居る
  await R('go', a.echo[0] + 2, a.echo[1]);
  await expect.poll(async () => (await R('st')).spent, { timeout: 30_000 }).toBe(true);
  const b = await R('st');
  expect(b.on).toBe(false);
  expect(Math.hypot(b.ally[0] - b.me[0], b.ally[1] - b.me[1])).toBeLessThan(6);
  expect(b.phase).toBe('post');
  // 船底……?: ループの後は、自分の姿。灯が一つ増える
  await R('open', ['wrongD', 'afterCarpenter']);
  await R('go', 22, 44);
  await expect.poll(async () => (await R('st')).lamps, { timeout: 30_000 }).toBe(2);
  await R('loop');
  await expect.poll(async () => { if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) await page.evaluate(() => document.getElementById('dialogue-overlay').click());
    await R('quiet'); const s = await R('st'); return s.on ? s.who : null; }, { timeout: 120_000, intervals: [300] }).toBe('self');
  expect((await R('st')).lamps).toBe(3);
  await expect.poll(async () => (await R('st')).spent, { timeout: 60_000 }).toBe(true);
  expect(await R('town')).toBe(true);
  expect(errors).toEqual([]);
});
