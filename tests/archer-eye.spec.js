// @ts-check
/* GXR-004-8: 弓師・鷹の目の見切り。見切った敵の急所が見え、次の一矢がそこへ飛んで深く刺さる。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function start(page, job, q = '/?dev=1') {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get shots(){ return projectiles; }, armWeaponNow, tryAttack, doDodge: tryDodge, perfect: (en, by) => tryPerfectDodge(en, by), eye: () => EYE, mark: () => !!(EYE.mark && EYE.mark.root.parent && EYE.mark.root.visible) };` });
  });
  await openGame(page, { dev: false, base: q });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="archer"]');
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => window.__g && window.__g.state.weapon && window.__g.enemies.length >= 3);
  await page.evaluate(() => {
    const g = window.__g, S = g.state; g.armWeaponNow(S.weapon);
    const x = S.pos.x, z = S.pos.z, E = g.E = g.enemies.filter(e => e && e.hp > 0); g.hits = [];
    E.forEach((e, i) => { e.dormant = i > 0; e.hp = e.hpMax = 1e6; });
    let last = 1e6;
    (function loop() {   // 敵は斜め前(約 35 度)の 7 m。まっすぐ撃つと外れる
      const e = E[0]; e.stunT = 99; e.speed = 0; e.group.position.x = x + 4; e.group.position.z = z - 5.7; S.hp = S.maxHp;
      S.pos.x = x; S.pos.z = z; S.facing = Math.PI;
      if (e.hp !== last) { g.hits.push(last - e.hp); last = e.hp; }
      requestAnimationFrame(loop);
    })();
  });
}

for (const [job, name] of [[null, '弓師'], ['hawkEye', '鷹の目']]) {
  test(`${name}: 見切ると急所の印が出て、次の一矢がそこへ飛んで刺さる。印は 1 本で消える`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, job);
    const dodge = by => page.evaluate(by => { const g = window.__g, S = g.state; S.dodgeCD = 0; S.perfectDodgeCD = 0; g.doDodge(); g.perfect(by ? null : g.E[0], by ? g.E[0] : null); return { t: g.eye().t, on: g.eye().en === g.E[0] }; }, by);
    const s = await dodge(false);
    expect(s.on).toBe(true); expect(s.t).toBeGreaterThan(1.3);
    await page.waitForFunction(() => window.__g.mark());
    if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/eye-${job || 'archer'}.png` }); }
    await page.waitForFunction(() => { const g = window.__g, S = g.state; if (S.dodging) return false; S.attackCD = 0; g.tryAttack(); return !!g.eye().shot || g.hits.length > 0; });
    await page.waitForFunction(() => window.__g.hits.length > 0, null, { timeout: 20_000 });
    await page.waitForFunction(() => !window.__g.eye().en && !window.__g.mark());
    // 弾を見切った時は、撃った敵の急所が見える
    await page.waitForTimeout(1500);
    expect((await dodge(true)).on).toBe(true);
    // 撃たなければ、時間で消える
    await page.waitForFunction(() => !window.__g.eye().en && !window.__g.mark(), null, { timeout: 20_000 });
    expect(errors).toEqual([]);
  });
}
