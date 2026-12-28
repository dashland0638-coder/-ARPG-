// @ts-check
/* BOW-ULT-001: 弓師・鷹の目の必殺技「引き絞りの一矢」。
 * 押している間に引き絞り、離すと直線上の敵をすべて貫く。壁の向こう・横の敵には当たらない。
 * 回避で中断した時はゲージが減らない。引いている間は歩ける(遅い)。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function start(page, job) {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get walls(){ return walls; }, armWeaponNow, tryUltimate, releaseUltimate };` });
  });
  await openGame(page, { dev: false, base: '/?dev=1' });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="archer"]');
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => window.__g && window.__g.state.weapon && window.__g.enemies.length >= 3);
  /* 敵を毎コマ決めた所へ置く: 0・1 = 射線の上(4 m / 7 m)、2 = 横へ 4 m(g.hide にすると、射線の上 11 m だが壁の向こう) */
  await page.evaluate(() => {
    const g = window.__g, S = g.state; S.facing = Math.PI; g.armWeaponNow(S.weapon);
    const x = S.pos.x, z = S.pos.z, E = g.enemies.filter(e => e && e.hp > 0); g.E = E;
    g.walls.push({ minX: x - 4, maxX: x + 4, minZ: z - 9.5, maxZ: z - 9 });
    E.forEach((e, i) => { if (i > 2) e.dormant = true; e.hp = e.hpMax = 1e6; });
    g.put = () => E.slice(0, 3).forEach((e, i) => { e.dormant = false; e.stunT = 99; e.speed = 0; e.group.position.x = x + [0, 0.4, g.hide ? 0 : 4][i]; e.group.position.z = z - [4, 7, g.hide ? 11 : 4][i]; });
    (function loop() { g.put(); S.hp = S.hpMax || S.hp; requestAnimationFrame(loop); })();
    g.dmg = () => E.slice(0, 3).map(e => 1e6 - e.hp);
    S.ultGauge = 1e6;
  });
}
const st = page => page.evaluate(() => { const S = window.__g.state; return { aim: S.ultAiming, t: S.ultAimT, gauge: S.ultGauge, shot: !!S.ultShot, clip: S.moveClip, x: S.pos.x, atk: S.classDef.atk, ult: { ...S.classDef.ult } }; });

for (const [job, name] of [[null, '弓師'], ['hawkEye', '鷹の目']]) {
  test(`${name}: 引き切って放つと、射線の上の 2 体だけを貫く(横・壁の向こうは無傷)。弱く放つと威力が落ちる`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, job);
    await page.evaluate(() => window.__g.tryUltimate());
    await expect.poll(async () => (await st(page)).t, { timeout: 60_000 }).toBeGreaterThan(1.3);
    const before = await st(page);
    expect(before.aim).toBe(true); expect(before.gauge).toBe(1e6); expect(before.shot).toBe(false);
    expect(await page.evaluate(() => window.__g.dmg())).toEqual([0, 0, 0]);
    await page.evaluate(() => window.__g.releaseUltimate());
    expect((await st(page)).gauge).toBe(0);
    await expect.poll(() => page.evaluate(() => window.__g.dmg()[1]), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await st(page)).shot, { timeout: 30_000 }).toBe(false);
    const full = await page.evaluate(() => window.__g.dmg()), u = before.ult;
    expect(full[2]).toBe(0);
    expect(full[0]).toBeGreaterThan(before.atk * u.mult * u.aimDmgMul * 0.95);

    // 軽く押しただけ: 0.4 秒引いてから、1 倍の一矢が出る。壁の向こうには届かない
    await expect.poll(async () => (await page.evaluate(() => window.__g.state.ultLockT)), { timeout: 30_000 }).toBeLessThanOrEqual(0);
    await page.evaluate(() => { const g = window.__g; g.hide = true; g.E.forEach(e => { e.hp = 1e6; }); g.state.ultGauge = 1e6; g.tryUltimate(); g.releaseUltimate(); });
    expect((await st(page)).aim).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__g.dmg()[1]), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await st(page)).shot, { timeout: 30_000 }).toBe(false);
    const weak = await page.evaluate(() => window.__g.dmg());
    expect(weak[0]).toBeLessThan(full[0] * 0.65); expect(weak[2]).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('武器を納めたまま軽く押すと、抜いてから弱い一矢が出る(引いたままにならない)。会話中に離すと、放たずゲージも減らない', async ({ page }) => {
  await start(page, null);
  const queued = await page.evaluate(() => { const g = window.__g, S = g.state; S.combatStanceT = 0; Object.assign(S.weapon, { phase: 'stowed', blend: 1, queued: null }); g.tryUltimate(); g.releaseUltimate(); return [S.ultAiming, !!S.weapon.queued]; });
  expect(queued).toEqual([false, true]);
  await expect.poll(async () => (await st(page)).gauge, { timeout: 30_000 }).toBeLessThan(1e5);
  expect((await st(page)).aim).toBe(false);
  await expect.poll(async () => (await page.evaluate(() => window.__g.state.ultLockT)), { timeout: 30_000 }).toBeLessThanOrEqual(0);
  await page.evaluate(() => { const g = window.__g; g.state.ultGauge = 1e6; g.tryUltimate(); });
  await expect.poll(async () => (await st(page)).t, { timeout: 30_000 }).toBeGreaterThan(0.6);
  const r = await page.evaluate(() => { const g = window.__g, S = g.state; S.dialogueActive = true; g.releaseUltimate(); S.dialogueActive = false; return [S.ultAiming, S.ultGauge]; });
  expect(r).toEqual([false, 1e6]);
});

test('引いている間は遅く歩け、回避で中断するとゲージは減らず、矢も出ない', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, null);
  await page.evaluate(() => window.__g.tryUltimate());
  const a = await st(page);
  await page.keyboard.down('KeyD');
  await expect.poll(async () => Math.abs((await st(page)).x - a.x), { timeout: 30_000 }).toBeGreaterThan(0.2);
  expect((await st(page)).aim).toBe(true);
  await page.keyboard.press('ShiftLeft');
  await expect.poll(async () => (await st(page)).aim, { timeout: 30_000 }).toBe(false);
  await page.keyboard.up('KeyD');
  await page.evaluate(() => window.__g.releaseUltimate());
  const b = await st(page);
  expect(b.gauge).toBe(1e6); expect(b.shot).toBe(false);
  expect(await page.evaluate(() => window.__g.dmg())).toEqual([0, 0, 0]);
  expect(errors).toEqual([]);
});
