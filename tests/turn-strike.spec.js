// @ts-check
/* GXR-004-10: 見切って敵を通り過ぎた後、避けた方向へ倒したまま攻撃を押すと、敵へ振り向いて当たる。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function start(page, cls, job, q = '/?dev=1') {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get shots(){ return projectiles; }, armWeaponNow, tryAttack, doDodge: tryDodge, perfect: (en, by) => tryPerfectDodge(en, by), cast: k => { switchProtagonist({classKey:k, gender:'male', personality:'calm'}, true); if(player && !player.parent) scene.add(player); }, turn: () => TURN, world: (x, y) => inputToWorldDir(x, y), body: () => player.rotation.y, hands: () => wandererEchoes.filter(e => e.kind === 'dodge').length, back: e => isBackAttack(e.group.rotation.y, e.group.position, state.pos) };` });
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
    const E = g.E = g.enemies.filter(e => e && e.hp > 0); g.hits = 0;
    E.forEach((e, i) => { e.dormant = i > 0; e.hp = e.hpMax = 1e6; if (i) e.group.visible = false; });
    let last = 1e6;
    (function loop() {
      const e = E[0]; e.speed = 0; S.hp = S.maxHp; S.mp = S.maxMp;
      if (g.pin) { e.group.position.x = g.pin.x; e.group.position.z = g.pin.z; }
      if (e.hp !== last) { g.hits++; last = e.hp; }
      requestAnimationFrame(loop);
    })();
  });
}
/* 上へ倒しながら、1.3 m 先の敵を回避で通り過ぎる */
async function dodgePast(page) {
  await page.keyboard.down('w');
  await page.waitForFunction(() => Math.abs(window.__g.state.moveInput.y) > 0.5);
  const ok = await page.evaluate(() => {
    const g = window.__g, S = g.state, d = g.world(S.moveInput.x, S.moveInput.y).normalize();
    g.pin = { x: S.pos.x + d.x * 1.3, z: S.pos.z + d.z * 1.3 }; g.E[0].group.position.x = g.pin.x; g.E[0].group.position.z = g.pin.z;
    S.dodgeCD = 0; S.perfectDodgeCD = 0; S.stamina = S.maxStamina || S.stamina; S.attackCD = 0; g.doDodge(); g.perfect(g.E[0], null); return S.dodging;
  });
  expect(ok).toBe(true);
  await page.waitForFunction(() => !window.__g.state.dodging);
}
const look = page => page.evaluate(() => { const g = window.__g, S = g.state, p = g.E[0].group.position, a = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); return { face: Math.cos(S.facing - a), body: Math.cos(g.body() - a), swing: S.swinging }; });

for (const [cls, job, name] of [['warrior', null, '剣士'], ['warrior', 'battleKnight', '戦騎士'], ['archer', null, '弓師'], ['mage', null, '魔法使い'], ['wanderer', null, '影の旅人']]) {
  test(`${name}: 通り過ぎた後、倒したまま攻撃すると後ろの敵に当たる`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, cls, job);
    if (process.env.SHOTS) await page.waitForTimeout(5000);
    await dodgePast(page);
    expect((await look(page)).face).toBeLessThan(-0.7);   // 背を向けている
    expect(await page.evaluate(() => { const g = window.__g; const h = g.hits; g.tryAttack(true); return h; })).toBe(0);
    if (process.env.SHOTS) for (let i = 0; i < 4; i++) { await page.screenshot({ path: `${process.env.SHOTS}/turn-${job || cls}-${i}.png` }); await page.waitForTimeout(120); }
    else {
      await page.waitForTimeout(700);
      const l = await look(page);
      if (cls === 'wanderer') expect(l.body).toBeLessThan(-0.7);   // 本人は背を向けたまま
      else if (l.swing) expect(l.body).toBeGreaterThan(0.9);
    }
    await page.waitForFunction(() => window.__g.hits > 0, null, { timeout: 20_000 });
    await page.keyboard.up('w');
    expect(errors).toEqual([]);
  });
}

test('別の方向へ倒し直したら、振り向かずにその方向へ攻撃する', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, 'warrior', null);
  await dodgePast(page);
  await page.keyboard.up('w'); await page.keyboard.down('d');
  await page.waitForFunction(() => window.__g.state.moveInput.x > 0.5 && Math.abs(window.__g.state.moveInput.y) < 0.2);
  const r = await page.evaluate(() => { const g = window.__g; g.tryAttack(true); return { hold: g.turn().hold, swing: g.state.swinging }; });
  expect(r).toEqual({ hold: false, swing: true });
  expect((await look(page)).face).toBeLessThan(0.5);
  await page.keyboard.up('d');
  expect(errors).toEqual([]);
});
