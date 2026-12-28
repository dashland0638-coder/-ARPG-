// @ts-check
/* HAWKEYE-HAWK-001: 鷹の目の鷹。納めている間は腕、抜くと上を飛ぶ。スキル 2「鷹襲」の印、必殺技の印と追撃、片付け。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

const NEXT = '/?dev=1&body=sheet&costume=next', OLD = '/?dev=1&costume=old';
async function start(page, base) {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get walls(){ return walls; }, get HK(){ return HK; }, get P(){ return playerMixerParts; }, get player(){ return player; }, armWeaponNow, tryUltimate, releaseUltimate, castSkill2, dealDamageToEnemy, endCombatPresentation, THREE };` });
  });
  await openGame(page, { dev: false, base });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="archer"]');
  await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => window.__g && window.__g.HK && window.__g.state.weapon && window.__g.enemies.length >= 3);
}
/* 敵: 0・1 = 射線の上(5 m・8 m)、2 = 後ろ 6 m。どれも動かない */
const field = page => page.evaluate(() => {
  const g = window.__g, S = g.state; S.facing = Math.PI; g.armWeaponNow(S.weapon);
  const x = S.pos.x, z = S.pos.z, E = g.enemies.filter(e => e && e.hp > 0); g.E = E;
  E.forEach((e, i) => { if (i > 2) e.dormant = true; e.hp = e.hpMax = 1e6; });
  g.put = () => E.slice(0, 3).forEach((e, i) => { e.dormant = false; e.stunT = 99; e.speed = 0; e.group.position.x = x + [0, 0.4, 0][i]; e.group.position.z = z + [-5, -8, 6][i]; });
  (function loop() { g.put(); S.combatStanceT = 2; S.hp = S.hpMax || S.hp; requestAnimationFrame(loop); })();
  g.dmg = () => E.slice(0, 3).map(e => 1e6 - e.hp); g.mark = () => E.slice(0, 3).map(e => (e.hawkMarkT || 0) > 0);
});
const hawk = page => page.evaluate(() => { const g = window.__g, H = g.HK, p = H.p; return { sit: H.sit, up: p.y - g.state.pos.y, off: Math.hypot(p.x - g.state.pos.x, p.z - g.state.pos.z), glb: !!H.glb, shown: H.H.root.visible, marks: H.marks.size }; });

for (const [name, base] of [['新しい姿', NEXT], ['今までの姿', OLD]]) {
  test(`鷹(${name}): 納めて立つ間は体に止まり、武器を抜くと頭の上を飛ぶ`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, base);
    await page.evaluate(() => { const g = window.__g; g.enemies.forEach(e => { if (e) { e.dormant = true; e.group.position.x += 60; } }); });
    if (base === NEXT) await expect.poll(async () => (await hawk(page)).glb, { timeout: 40_000 }).toBe(true);
    // 訓練場へ移した直後、次のコマで鷹が付いてくるまでは元の場所を指す(描く前に直る)。止まって、かつ体のそばに来てから測る
    let a; await expect.poll(async () => { a = await hawk(page); return a.sit && a.off < 1.1; }, { timeout: 60_000 }).toBe(true);
    expect(a.off).toBeLessThan(1.1); expect(a.up).toBeGreaterThan(1.2); expect(a.up).toBeLessThan(2.6);
    await field(page);
    await expect.poll(async () => { const h = await hawk(page); return !h.sit && h.shown && h.up > 2.7 && h.off < 3; }, { timeout: 40_000 }).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('鷹襲: 前の敵に当たって印が付き、印の敵への矢だけ 1.25 倍。後ろの敵は無傷。片付けで印が消える', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, NEXT); await field(page);
  await page.evaluate(() => window.__g.castSkill2());
  await expect.poll(() => page.evaluate(() => window.__g.dmg()[0]), { timeout: 40_000 }).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__g.mark())).toEqual([true, false, false]);
  expect(await page.evaluate(() => window.__g.dmg()[2])).toBe(0);
  const r = await page.evaluate(() => {
    const g = window.__g, one = (e, o) => { const h = e.hp, rnd = Math.random; Math.random = () => 0.999; g.dealDamageToEnemy(e, 1000, false, o); Math.random = rnd; return h - e.hp; };
    return [one(g.E[0], {}) / one(g.E[1], {}), one(g.E[0], { hawk: true }) / one(g.E[1], { hawk: true })];
  });
  expect(r[0]).toBeGreaterThan(1.2); expect(r[0]).toBeLessThan(1.3); expect(r[1]).toBeCloseTo(1, 1);
  await page.evaluate(() => window.__g.endCombatPresentation());
  expect(await page.evaluate(() => [window.__g.HK.marks.size, ...window.__g.mark()])).toEqual([0, false, false, false]);
  expect(errors).toEqual([]);
});

test('必殺技: 引いている間に射線の 2 体へ印が付き、矢の後に鷹が 1 回ずつ襲って印が消える。やめると印だけ消える', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, NEXT); await field(page);
  await page.evaluate(() => { const g = window.__g; g.state.ultGauge = 1e6; g.tryUltimate(); });
  await expect.poll(() => page.evaluate(() => window.__g.mark()), { timeout: 60_000 }).toEqual([true, true, false]);
  await page.evaluate(() => { const S = window.__g.state; S.dialogueActive = true; });
  await expect.poll(() => page.evaluate(() => window.__g.mark()), { timeout: 20_000 }).toEqual([false, false, false]);
  expect(await page.evaluate(() => window.__g.state.ultGauge)).toBe(1e6);
  await page.evaluate(() => { const g = window.__g; g.state.dialogueActive = false; g.hits = [0, 0, 0]; let last = [1e6, 1e6, 1e6]; g.tryUltimate(); (function w() { g.E.slice(0, 3).forEach((e, i) => { if (e.hp < last[i]) g.hits[i]++; last[i] = e.hp; }); requestAnimationFrame(w); })(); });
  await expect.poll(() => page.evaluate(() => window.__g.state.ultAimT), { timeout: 60_000 }).toBeGreaterThan(1.2);
  await page.evaluate(() => window.__g.releaseUltimate());
  await expect.poll(() => page.evaluate(() => window.__g.hits), { timeout: 40_000 }).toEqual([2, 2, 0]);   // 矢と鷹で 1 回ずつ
  await expect.poll(async () => (await hawk(page)).marks, { timeout: 20_000 }).toBe(0);
  expect(errors).toEqual([]);
});
