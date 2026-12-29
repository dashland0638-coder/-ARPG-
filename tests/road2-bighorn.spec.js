// @ts-check
/* GXR-002-7(道の分、DEC-089): 高原の大角の戦い方。段階 1 柱へ誘うとふらつく → 2 跳びかかり → 3 三連の突進 → 撃破。
   どんな一撃でも段階は飛ばない。物語の流れ(会話・去る姿・太陽)は road2-finale.spec */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const PROBE = `
;window.__bh = {
  start(){ state.maxHp = state.hp = 99999; road2StartFinale(); return !!road2Finale.en; },
  put(x, z){ state.pos.set(x, road2GroundAt(x, z) ?? 8, z); state.vel.set(0, 0, 0); return true; },
  foe(x, z){ const en = road2Finale.en; en.group.position.x = x; en.group.position.z = z; en.chargeState = 'idle'; en.moveHist = hornOpening('gore'); en.servantAtkCD = 0; en.allyFocusT = 0; en.allyFocusCD = 99; if(en.servantState) servantEnterIdle(en); return true; },
  // 突進 1 回を最後まで見る。記録は毎フレーム
  watch(){ const W = window.__bh.rec = {tells: 0, leapMark: false, air: 0, landed: null, crash: 0, chain: 0, daze: 0, marks: []}; let was = null;
    const tick = ()=>{ const en = road2Finale && road2Finale.en; if(!en || window.__bh.rec !== W) return;
      if(en.chargeState === 'telegraph' && was !== 'telegraph') W.tells++;
      if(en.chargeState === 'telegraph' && en.hornLeap && road2Finale.mark.visible) W.leapMark = true;
      if(was === 'dash' && en.chargeState === 'cooldown' && W.air > 1 && !W.landed) W.landed = [en.group.position.x, en.group.position.z, en.hornAir];
      W.air = Math.max(W.air, en.hornAir || 0); W.chain = Math.max(W.chain, en.hornChain || 0); W.crash = en.hornCrashes || 0; W.daze = Math.max(W.daze, en.hornDazeT || 0);
      was = en.chargeState; requestAnimationFrame(tick); }; tick(); return true; },
  log(){ return window.__bh.rec; },
  hit(n){ const en = road2Finale.en, h = en.hp; dealDamageToEnemy(en, n, false); return h - en.hp; },
  st(){ const F = road2Finale, en = F.en; return {state: F.state, phase: F.phase, hp: en.hp / en.hpMax, charge: en.chargeState, kind: en.meleeKind, posture: en.posture, knocked: !!en.knockedDown, x: en.group.position.x, z: en.group.position.z}; },
};`;

test('柱へ誘うとふらつく → 段階は飛ばない → 跳びかかり → 三連の突進 → 撃破', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'road', waypoint: 'end' });
  await expect(page.locator('#minimap-area')).toHaveText('道 — その先へ', { timeout: 180_000 });
  await page.waitForFunction(() => /** @type {any} */ (window).__bh);
  const B = (fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__bh[fn](...a), [fn, a]);
  const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bighorn-${n}.png` }); };
  await B('put', 1100, 715);
  expect(await B('start')).toBe(true);
  // 段階 1: 石環の東の柱(中心から 12 m)を背にして立つ → 突進が柱に当たり、ふらつく
  const t = 0.5 / 12 * Math.PI * 2, px = 1100 + Math.cos(t) * 9.6, pz = 715 + Math.sin(t) * 9.6;
  const fx = 1100 + Math.cos(t) * 3.6, fz = 715 + Math.sin(t) * 3.6;
  await B('put', px, pz); await B('foe', fx, fz); await B('watch');
  await expect.poll(async () => (await B('st')).charge, { timeout: 60_000, intervals: [100] }).toBe('telegraph');
  await page.waitForTimeout(1500); await shot('charge');
  await expect.poll(async () => { await B('put', px, pz); return (await B('log')).crash; }, { timeout: 60_000 }).toBeGreaterThan(0);
  await shot('crash');
  expect((await B('log')).daze, 'ふらつく時間').toBeGreaterThan(2);
  // 段階は飛ばない
  await B('hit', 1e7);
  await expect.poll(async () => (await B('st')).phase, { timeout: 20_000 }).toBe(2);
  let s = await B('st');
  expect(s.state).toBe('active'); expect(s.hp).toBeGreaterThan(0.6); expect(s.kind).toBe('road_bigHorn');
  // 段階 2: 最初の手は跳びかかり。影が先に落ち、跳んで、影の所へ降りる
  await B('put', 1100, 715); await B('foe', 1100, 721); await B('watch');
  await expect.poll(async () => (await B('log')).leapMark, { timeout: 60_000, intervals: [100] }).toBe(true);
  await page.waitForTimeout(1500); await shot('leap');
  await expect.poll(async () => (await B('log')).landed, { timeout: 60_000 }).not.toBe(null);
  const L = await B('log');
  expect(L.air).toBeGreaterThan(1);
  expect(L.landed[2], '降りた後は床に立つ').toBe(0);
  // 段階 3: 突進が三つ続く
  await B('hit', 1e7);
  await expect.poll(async () => (await B('st')).phase, { timeout: 20_000 }).toBe(3);
  await B('put', 1100, 712); await B('foe', 1100, 718); await B('watch');
  await expect.poll(async () => { const l = await B('log'); if (l.chain === 2) await shot('chain'); await B('put', 1100, 715); return l.chain; }, { timeout: 90_000 }).toBe(3);
  // 撃破
  await B('hit', 1e7);
  await expect.poll(async () => (await B('st')).state, { timeout: 20_000 }).toBe('defeated');
  expect(errors).toEqual([]);
});
