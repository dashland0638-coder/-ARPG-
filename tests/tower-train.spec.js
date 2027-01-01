// @ts-check
/* 時計塔の欠けた歯車(MCI-5): 長針・歯車の輪・大鐘を動かすたびに歯車がはまり、装置・台帳・HUD の数が一致する。
   通れる条件は変わらない(長針は二分進めて橋、輪はクラッチ、昇降台は鐘) */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__tt = {
  get ready(){ return currentWorldKey === 'clocktower' && !!towerMech && !!towerMech.train; },
  calm(){ stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active'); enemies.forEach(e => { e.dormant = true; e.triggered = false; }); state.hp = state.maxHp; },
  go(x, y, z, yaw){ this.calm(); state.pos.set(x, y, z); state.yVel = 0; state.vel.set(0, 0, 0); lastSolid = state.pos.clone(); player.position.copy(state.pos); state.camYaw = yaw; },
  pull(at){ const e = stairs.find(s => s.resolve && !s.hidden && Math.hypot(s.pos.x - at.x, s.pos.z - at.z) < 0.1 && Math.abs(s.pos.y - at.y) < 1); if(!e) return false; const r = e.resolve(); if(r && r.run) r.run(); return true; },
  crank(){ return this.pull(TOWER_CRANK); }, clutch(){ return this.pull(TOWER_CLUTCH); }, rope(){ return this.pull(TOWER_ROPE); },
  st(){ const T = towerMech.train, el = document.getElementById('objective-chip');
    return { done: mapObjectives.progress('towerTrain').done, gears: towerTrain ? towerTrain.gears.filter(g => g.visible).length : 0, shown: !!towerTrain && towerTrain.group.visible, fit: T.fit(),
      chip: el.classList.contains('show') ? el.textContent : '', hand: towerMech.hand.min, wheel: !!towerMech.wheel.running, lift: towerMech.lift.state, inFrame: (() => { const v = towerTrain.group.position.clone().project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1; })() }; },
};
`;

test('欠けた歯車: 三つの機構を動かすたびに一つはまり、装置・台帳・HUD の数が合う', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: (await r.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'rogue', guestKey: 'archer', scenario: 'clocktower', waypoint: 'f2shop' });
  await page.waitForFunction(() => !!(window.__tt && window.__tt.ready), null, { timeout: 120_000 });
  await page.setViewportSize({ width: 480, height: 270 });
  const st = () => page.evaluate(() => window.__tt.st());
  const go = async (...a) => { for (let i = 0; i < 3; i++) { await page.evaluate(a => window.__tt.go(...a), a); await page.waitForTimeout(500); } };
  // 会話・演出の間は歯車を待たせるので、閉じながら待つ
  const fit = n => expect.poll(() => page.evaluate(() => { window.__tt.calm(); return window.__tt.st().fit; }), { timeout: 60_000 }).toBe(n);
  const shot = async n => { if (process.env.TT_SHOT) { await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(700); await page.evaluate(() => window.__tt.calm()); await page.screenshot({ path: `${process.env.TT_SHOT}-${n}.png` }); await page.setViewportSize({ width: 480, height: 270 }); } };

  await go(-274, 8, 40, -Math.PI / 2);
  let s = await st();
  expect(s).toMatchObject({ done: 0, gears: 0, shown: true, chip: '◇◇◇ 0 / 3', hand: 13 }); await shot('0');
  await page.evaluate(() => window.__tt.crank()); await page.waitForTimeout(500);
  expect((await st()).done, '一分だけでは橋は架からない').toBe(0);
  await page.evaluate(() => window.__tt.crank()); await fit(1);
  s = await st(); expect(s).toMatchObject({ done: 1, gears: 1, hand: 15 }); expect(s.chip).toBe('◆◇◇ 1 / 3'); await shot('1');

  await go(-268.5, 16, 53, 0);
  s = await st(); expect(s).toMatchObject({ done: 1, gears: 1, shown: true, chip: '◆◇◇ 1 / 3', wheel: false });
  await page.evaluate(() => window.__tt.clutch()); await fit(2);
  s = await st(); expect(s).toMatchObject({ done: 2, gears: 2, wheel: true }); await shot('2');

  // 仕掛けの無い階では、装置も数も出ない
  await go(-262, 26, 50, Math.PI);
  await expect.poll(async () => (await st()).chip, { timeout: 60_000 }).toBe('');   // 増えた直後の表示は、ゲーム内 2.5 秒で消える
  s = await st(); expect(s).toMatchObject({ done: 2, shown: false });

  await go(-254, 34, 27, -Math.PI / 2);
  s = await st(); expect(s).toMatchObject({ done: 2, chip: '◆◆◇ 2 / 3', lift: 'low' });
  await page.evaluate(() => window.__tt.rope()); await fit(3);
  s = await st(); expect(s).toMatchObject({ done: 3, gears: 3 }); expect(s.lift).not.toBe('low'); await shot('3');
  await page.evaluate(() => window.__tt.rope()); await page.waitForTimeout(500);
  expect((await st()).done).toBe(3);
  expect(errors).toEqual([]);
});
