// @ts-check
/* MAGE-CAST-001: 魔法使い・魔導士の通常攻撃「詠唱弾」。
 * 押すと詠唱し(弾はまだ出ない)、満ちると大きな弾がゆっくり飛んで敵を追う。回避・会話で中断すると弾は出ない。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function start(page, job, q = '/?dev=1') {
  test.setTimeout(150_000);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__g = { state, get enemies(){ return enemies; }, get shots(){ return projectiles; }, armWeaponNow, tryAttack, doDodge: typeof tryDodge === 'function' ? tryDodge : null, perfect: en => tryPerfectDodge(en), foeHp: i => 1e6 - window.__g.E[i].hp, orb: () => MCAST.orb && MCAST.orb.parent ? MCAST.orb.scale.x : 0 };` });
  });
  await openGame(page, { dev: false, base: q });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="mage"]');
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => window.__g && window.__g.state.weapon && window.__g.enemies.length >= 3);
  /* 敵を毎コマ決めた所へ置く: 0 = 斜め前 5 m(まっすぐ撃つと当たらない)、ほかは眠らせる */
  await page.evaluate(() => {
    const g = window.__g, S = g.state; S.facing = Math.PI; g.armWeaponNow(S.weapon);
    const x = S.pos.x, z = S.pos.z, E = g.enemies.filter(e => e && e.hp > 0); g.E = E; g.at = [3.2, 4];
    E.forEach((e, i) => { e.dormant = i > 0; e.hp = e.hpMax = 1e6; });
    g.log = [];
    (function loop() {
      const e = E[0]; e.stunT = 99; e.speed = 0; e.group.position.x = x + g.at[0]; e.group.position.z = z - g.at[1]; S.hp = S.hpMax || S.hp; if (S.comboStage > 0) S.comboWindowT = 1;   // 弾が消えるまで待っても連撃が続くように
      const p = g.shots.find(q => q.seek);
      g.log.push({ cast: !!(S.pendingSwing && S.pendingSwing.cast), orb: g.orb(), n: g.shots.length, p: p ? { v: p.speed, r: p.mesh.scale.x, pierce: !!p.pierce, x: p.mesh.position.x, z: p.mesh.position.z } : null, dmg: 1e6 - e.hp });
      requestAnimationFrame(loop);
    })();
  });
}
const attack = page => page.evaluate(() => { const g = window.__g; g.log.length = 0; g.state.attackCD = 0; g.state.dodgeAttackWindowT = 0; g.tryAttack(); return { clip: g.state.moveClip, shots: g.shots.length, cd: g.state.attackCD, base: g.state.classDef.atkCooldown }; });

for (const [job, name] of [[null, '魔法使い'], ['archmage', '魔導士']]) {
  test(`${name}: 詠唱して弾が育ち、大きな弾がゆっくり追って斜めの敵に当たる。2 段目はさらに大きい貫通弾`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, job);
    for (const [clip, pierce, r] of [['basicCast', false, 0.30], ['basicCastFin', true, 0.42]]) {
      const a = await attack(page);
      expect(a.clip).toBe(clip); expect(a.shots).toBe(0);            // 押した瞬間には出ない
      expect(a.cd).toBeGreaterThan(a.base * 1.5);
      const d0 = await page.evaluate(() => 1e6 - window.__g.E[0].hp);
      await expect.poll(() => page.evaluate(() => 1e6 - window.__g.E[0].hp), { timeout: 30_000 }).toBeGreaterThan(d0);
      const log = await page.evaluate(() => window.__g.log);
      const orbs = log.filter(f => f.cast).map(f => f.orb), fly = log.filter(f => f.p).map(f => f.p);
      expect(orbs.length).toBeGreaterThan(3); expect(orbs.at(-1)).toBeGreaterThan(orbs[1]);   // 手元で育つ
      expect(fly.length).toBeGreaterThan(3); expect(fly[0].v).toBeLessThanOrEqual(8);
      expect(fly[1].r).toBeGreaterThan(r); expect(fly[0].pierce).toBe(pierce);
      const yaw = (p, q) => Math.atan2(q.x - p.x, -(q.z - p.z));
      expect(yaw(fly.at(-2), fly.at(-1)) - yaw(fly[0], fly[1])).toBeGreaterThan(0.15);        // 途中で敵の方へ曲がる
      await page.waitForFunction(() => window.__g.shots.length === 0, null, { timeout: 30_000 });
    }
    expect(errors).toEqual([]);
  });
}

test('魔法使い: 詠唱を回避で中断すると弾は出ず、長い間隔を待たされない', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, null);
  await attack(page);
  await page.waitForFunction(() => window.__g.orb() > 0.05);
  await page.evaluate(() => { const g = window.__g; g.state.dodgeCD = 0; g.doDodge(); });
  const s = await page.evaluate(() => ({ p: window.__g.state.pendingSwing, cd: window.__g.state.attackCD, d: window.__g.state.dodging }));
  expect(s.d).toBe(true); expect(s.p).toBeNull(); expect(s.cd).toBeLessThanOrEqual(0.25);
  await page.waitForTimeout(1200);
  const log = await page.evaluate(() => window.__g.log);
  expect(log.some(f => f.p)).toBe(false); expect(log.at(-1).orb).toBe(0); expect(log.at(-1).dmg).toBe(0);
  expect(errors).toEqual([]);
});

for (const [job, name] of [[null, '魔法使い'], ['archmage', '魔導士']]) {
  test(`${name}: 詠唱中に見切ると、転がった先で同じ段の詠唱が続き、半分の時間で放たれる(GXR-004-7)`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, job);
    const a = await attack(page);
    await page.waitForFunction(() => window.__g.orb() > 0.05);
    const s = await page.evaluate(() => { const g = window.__g, at = g.state.pendingSwing.cast.at; g.state.dodgeCD = 0; g.doDodge(); g.perfect(g.E[0]); return { at, p: g.state.pendingSwing, d: g.state.dodging }; });
    expect(s.d).toBe(true); expect(s.p).toBeNull();
    // 押し直していないのに、詠唱が戻る
    await page.waitForFunction(() => { const q = window.__g.state.pendingSwing; if (q && q.cast) window.__q = { at: q.cast.at, quick: q.cast.quick, clip: q.cast.clip }; return !!window.__q; }, null, { timeout: 20_000 });
    const q = await page.evaluate(() => window.__q);
    expect(q.quick).toBe(true); expect(q.clip).toBe(a.clip); expect(q.at).toBeLessThan(s.at * 0.6);
    await expect.poll(() => page.evaluate(() => window.__g.foeHp(0)), { timeout: 30_000 }).toBeGreaterThan(0);
    // 次の詠唱は、いつもの長さ
    const n = await page.evaluate(() => { const g = window.__g; g.state.attackCD = 0; g.state.dodgeAttackWindowT = 0; g.tryAttack(); return g.state.pendingSwing.cast.quick; });
    expect(n).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('魔法使い: 敵が集まった所へ当てると強く、周りも巻き込む', async ({ page }) => {
  const errors = watchErrors(page);
  await start(page, null);
  const shot = async crowd => {
    await page.evaluate(crowd => { const g = window.__g, S = g.state; S.comboWindowT = 0; S.comboStage = 0; S.perfectDodgeWindowT = 0; Math.random = () => 0.5; g.at = [0, 4];
      g.E.forEach((e, i) => { e.hp = 1e6; if (i === 1 || i === 2) { e.dormant = !crowd; e.stunT = 99; e.speed = 0; e.group.position.set(S.pos.x + (i === 1 ? 1.1 : -1.1), 0, S.pos.z - 4.3); } }); }, crowd);
    await page.waitForTimeout(300); await attack(page);
    await expect.poll(() => page.evaluate(() => window.__g.foeHp(0)), { timeout: 30_000 }).toBeGreaterThan(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/burst${crowd}.png` });
    await page.waitForTimeout(600);
    return page.evaluate(() => [0, 1, 2].map(i => window.__g.foeHp(i)));
  };
  const one = await shot(0), many = await shot(1);
  console.log('crowd', one, many);
  expect(one[1]).toBe(0); expect(many[1]).toBeGreaterThan(0); expect(many[2]).toBeGreaterThan(0);
  expect(many[0]).toBeGreaterThan(one[0] * 1.1);
  expect(errors).toEqual([]);
});
