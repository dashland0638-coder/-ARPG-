// @ts-check
/* 敵の反応と踏み込み(GXR-004-3 / 004-4、core/hit-reaction.js・attack-lunge.js)を、本物の一撃で確かめる。
 *   1. 剣士の 1・2 段目で、敵の上体が反対へねじれる。決めは膝が沈む。足は床に残る
 *   2. 踏み込んでも敵の体にめり込まない。何も無い所では段ごとに深く進む
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__hr = {
  get world(){ return currentWorldKey; },
  // 敵の新しい姿(GLB)は後から届く。遅い CI で届く前に始めていた
  get ready(){ return currentWorldKey === 'mansion' && enemies.some(e => e.figure && e.mob && e.mob.mansionKind === 'servant' && !e.dead); },
  calm(){ stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active'); },
  /* 使用人を正面 dist m に置き、押したままで 1 連撃。敵ごとの反応の最大と、敵との距離の最小を記録する */
  combo(dist, withFoe){
    this.calm();
    const foe = enemies.find(e => e.figure && e.mob && e.mob.mansionKind === 'servant' && !e.dead);
    enemies.forEach(e => { e.dormant = true; if(e !== foe) e.group.position.x += 300; });
    state.pos.set(0, 0, -60); state.vel.set(0, 0, 0); state.facing = 0; state.camYaw = Math.PI; state.hp = state.maxHp; state.attackLunge = null;
    state.comboStage = 0; state.comboWindowT = 0; state.attackCD = 0; state.swinging = false;
    foe.hp = foe.hpMax = 1e6; foe.react = null; foe.flinch = 0; foe.posture = 0; foe.postureMax = 1e9;
    const hold = () => { foe.group.position.set(withFoe ? 0 : 300, foe.group.position.y, -60 + dist); foe.group.rotation.y = Math.PI; foe.knockbackT = 0; foe.stunT = 1; foe.servantState = 'chase'; };
    foe.dormant = false;
    hold();
    const seen = {}, z0 = state.pos.z; let gap = 99, prev = null, lastZ = z0, wasZ = z0;   // wasZ = 1 コマ前の位置。描画が遅いと、振り始めの 1 コマで踏み込みの大半が済む
    return new Promise(res => { const t0 = performance.now(), f = () => {
      hold(); state.facing = 0;
      const clip = state.swinging ? state.moveClip : null;
      if(clip !== prev){ if(prev) (seen[prev] = seen[prev] || {}).step = wasZ - lastZ; if(clip) lastZ = wasZ; prev = clip; }
      wasZ = state.pos.z;
      if(clip === 'basic' && seen.basic4) return res({ seen, gap });
      if(performance.now() - t0 > 40000) return res({ seen, gap, timeout: true });
      if(clip && foe.react){ const F = foe.figure.re, o = seen[clip] = seen[clip] || {};
        if(!foe.react.from) foe.react.from = clip;   // 新しい反応 = いま振っている段の一撃
        if(foe.react.from === clip && F.w > (o.w || 0)){ o.w = F.w; o.yaw = F.yaw; o.drop = F.drop;
          const leg = foe.figure.legs.map(l => foe.figure.rig.at(l.ankle).b.getWorldPosition(new THREE.Vector3()).y - baseYOf(foe)); o.foot = Math.min(...leg); } }
      gap = Math.min(gap, foe.group.position.z - state.pos.z - foe.hitRadius);
      tryAttack(false); requestAnimationFrame(f);
    }; requestAnimationFrame(f); });
  },
};
`;

test('一撃ごとに、武器の向きと重さどおりに敵が仰け反る。踏み込みは敵の手前で止まる', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__hr && window.__hr.ready), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);

  const hit = await page.evaluate(() => window.__hr.combo(2.4, true));
  expect(hit.timeout, JSON.stringify(hit)).toBeUndefined();
  const { basic, basic2, basic4 } = hit.seen;
  expect(basic.yaw * basic2.yaw, '1 段目と 2 段目で反対へねじれる').toBeLessThan(0);
  expect(Math.abs(basic.yaw)).toBeGreaterThan(0.3);
  expect(basic4.drop, '決めの振り下ろしは深く沈む').toBeGreaterThan(basic.drop * 1.5);
  expect(basic4.w).toBeGreaterThan(basic.w);
  for (const o of [basic, basic2, basic4]) { expect(o.foot, '足が床から浮かない').toBeLessThan(0.45); expect(o.foot).toBeGreaterThan(-0.1); }
  expect(hit.gap, '敵の体の手前で止まる').toBeGreaterThan(0.8);

  const air = await page.evaluate(() => window.__hr.combo(2.4, false));
  expect(air.timeout, JSON.stringify(air)).toBeUndefined();
  expect(air.seen.basic.step).toBeGreaterThan(0.3);
  expect(air.seen.basic4.step, '決めほど深く踏み込む').toBeGreaterThan(air.seen.basic.step + 0.15);
  expect(errors).toEqual([]);
});
