// @ts-check
/* GXR-004-9: 盗賊・バーサーカーは見切ると敵の背後を取り、影の旅人は見切った場所に影の手が残る。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function start(page, cls, job, q = '/?dev=1') {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get shots(){ return projectiles; }, armWeaponNow, tryAttack, doDodge: tryDodge, perfect: (en, by) => tryPerfectDodge(en, by), cast: k => { switchProtagonist({classKey:k, gender:'male', personality:'calm'}, true); if(player && !player.parent) scene.add(player); }, slip: () => SLIP, hands: () => wandererEchoes.filter(e => e.kind === 'dodge').length, back: e => isBackAttack(e.group.rotation.y, e.group.position, state.pos) };` });
  });
  await openGame(page, { dev: false, base: q });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${cls === 'wanderer' ? 'warrior' : cls}"]`);
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => window.__g && window.__g.state.weapon && window.__g.enemies.length >= 3);
  if (cls === 'wanderer') await page.evaluate(() => window.__g.cast('wanderer'));   // 職の選択には出ない
  await page.evaluate(() => {
    const g = window.__g, S = g.state; g.armWeaponNow(S.weapon);
    const E = g.E = g.enemies.filter(e => e && e.hp > 0); g.hits = []; g.stun = 0;
    E.forEach((e, i) => { e.dormant = i > 0; e.hp = e.hpMax = 1e6; });
    const x = S.pos.x, z = S.pos.z - 2.2; let last = 1e6;
    (function loop() {   // 敵は 2.2 m 先でこちらを向いて立つ
      const e = E[0]; e.speed = 0; e.group.position.x = x; e.group.position.z = z; e.group.rotation.y = 0; S.hp = S.maxHp;
      if (e.hp !== last) { g.hits.push(last - e.hp); last = e.hp; } g.stun = Math.max(g.stun, e.stunT || 0);
      requestAnimationFrame(loop);
    })();
  });
}
const dodge = (page, by) => page.evaluate(by => { const g = window.__g, S = g.state; S.dodgeCD = 0; S.perfectDodgeCD = 0; S.stamina = S.maxStamina || S.stamina; g.doDodge(); g.perfect(by ? null : g.E[0], by ? g.E[0] : null); return { d: S.dodging, path: !!g.slip().path, hands: g.hands() }; }, by);

for (const [job, name] of [[null, '盗賊'], ['berserker', 'バーサーカー']]) {
  test(`${name}: 近い敵を見切ると背後へ抜けて敵を向き、背後からの最初の一撃で使い切る。弾の見切りでは飛ばない`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, 'rogue', job);
    const s = await dodge(page, false);
    expect(s.d).toBe(true); expect(s.path).toBe(true);
    await page.waitForFunction(() => !window.__g.state.dodging);
    const r = await page.evaluate(() => { const g = window.__g, S = g.state, e = g.E[0].group.position; return { back: g.back(g.E[0]), d: Math.hypot(S.pos.x - e.x, S.pos.z - e.z), look: Math.cos(S.facing - Math.atan2(e.x - S.pos.x, e.z - S.pos.z)), on: g.slip().en === g.E[0] }; });
    expect(r.back).toBe(true); expect(r.d).toBeLessThan(2.6); expect(r.look).toBeGreaterThan(0.95); expect(r.on).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/slip-${job || 'rogue'}.png` });
    await page.evaluate(() => { const g = window.__g; g.state.attackCD = 0; g.tryAttack(); });
    await page.waitForFunction(() => window.__g.hits.length > 0, null, { timeout: 20_000 });
    expect(await page.evaluate(() => window.__g.slip().en)).toBeNull();
    await page.waitForTimeout(1500);
    expect((await dodge(page, true)).path).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('影の旅人: 見切った場所に影の手が残り、少し遅れて敵を握って止める。本人の次の一撃の強化は残る', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, 'wanderer', null);
  expect((await dodge(page, false)).hands).toBe(1);
  if (process.env.SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS}/snare.png` }); }
  await page.waitForFunction(() => window.__g.hits.length > 0, null, { timeout: 20_000 });
  const r = await page.evaluate(() => ({ w: window.__g.state.perfectDodgeWindowT, h: window.__g.hands() }));
  expect(r.w).toBeGreaterThan(0.3); expect(r.h).toBe(0);
  await page.waitForFunction(() => window.__g.stun > 0.5);
  expect(errors).toEqual([]);
});
