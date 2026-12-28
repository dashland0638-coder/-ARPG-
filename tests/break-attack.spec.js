// @ts-check
/* GXR-002-3・002-4: 崩しの一撃・決めの直後の回避待ち・剣士の押し勝ち。本物の入力の関数と時計で確かめる */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__bk = {
  ready(){ return !!state.started && !state.dialogueActive && !!combatVfx; },
  run(){
    const D = 1/60, out = {}, all = [];
    enemies.forEach(e=>{ e.dormant = true; });
    const step = s => { for(let t = 0; t < s; t += D){ updateHoldInputs(D); updatePlayer(D); } };
    const foe = o => { const en = buildEnemy(new THREE.Vector3(state.pos.x, state.pos.y, state.pos.z + 2), Object.assign({}, ROAD2_FOES.roadEater, {hp:9000, atk:0}, o));
      en.speed = 0; enemies.push(en); all.push(en); return en; };
    const drop = en => { en.dead = true; en.group.visible = false; enemies.splice(enemies.indexOf(en), 1); scene.remove(en.group); };
    const home = state.pos.clone();
    const reset = ()=>{ attackInputUp(); step(2); state.pos.copy(home); state.facing = 0; state.stamina = state.maxStamina; armWeaponNow(state.weapon); state.combatStanceT = 9; };
    const isBrk = ()=> !!(state.pendingSwing && state.pendingSwing.brk);

    // 1. 押し続けると、崩しは一度も出ない
    reset(); let brk = 0, swings = 0, was = null;
    attackInputDown();
    for(let i = 0; i < 240; i++){ step(D); if(state.pendingSwing && state.pendingSwing !== was){ was = state.pendingSwing; swings++; if(isBrk()) brk++; } }
    out.hold = {swings, brk};

    // 2. 一発 → 一拍 → 押す = 崩し。遅れて当たり、体幹が大きく減る
    reset(); let en = foe();
    attackInputDown(); attackInputUp(); step(0.3); out.normal = en.posture; 
    while(!breakOpen(state.breakT) && state.breakT > 0) step(D);
    updateComboIndicator(); out.cue = document.getElementById('combo-indicator').className;
    const p0 = en.posture; attackInputDown(); attackInputUp(); out.brk = isBrk();
    step(0.2); out.early = en.posture > p0; step(0.15); out.gain = en.posture - p0;
    // 3. 直後の回避は、0.15 秒待ってから出る(入力は捨てない)
    out.commit = state.commitT > 0; tryDodge(); out.dodgeNow = state.dodging; step(0.12); out.dodgeLater = state.dodging || state.dodgeCD > 0;
    drop(en);

    // 4. 予兆中の強敵へ当てると、攻撃が潰れる。通常の一撃では潰れない
    const windup = (o, press) => {
      reset(); const e = foe(o);
      if(press){ state.breakT = 0.5; attackInputDown(); out.pushBrk = isBrk(); } else attackInputDown();
      attackInputUp(); e.chargeState = 'telegraph'; e.chargeT = 5; e.posture = 0;
      step(0.4); const r = {state: e.chargeState, stun: e.stunT || 0, posture: e.posture, down: !!e.knockedDown}; drop(e); return r;
    };
    out.strongNormal = windup({strongMob:true}, false);
    out.strongBreak = windup({strongMob:true}, true);
    out.namedBreak = windup({strongMob:true, midbossName:'試し'}, true);
    out.mobBreak = windup({}, true);
    reset(); hitStopT = 0;
    return out;
  },
};`;

for (const classKey of ['warrior', 'archer']) test(`${classKey}: 一拍置くと崩しの一撃。長押しでは出ない`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__bk.ready());
  }, { timeout: 60_000 }).toBe(true);
  const r = await page.evaluate(() => /** @type {any} */ (window).__bk.run());
  console.log(classKey, JSON.stringify(r));
  expect(r.hold.brk).toBe(0);
  expect(r.brk).toBe(true);
  expect(r.cue).toContain('break');
  expect(r.commit).toBe(true);
  expect(r.dodgeNow).toBe(false);
  expect(r.dodgeLater).toBe(true);
  if (classKey === 'warrior') {
    expect(r.hold.swings).toBeGreaterThan(4);
    expect(r.early, '振りかぶりの間は当たらない').toBe(false);
    expect(r.gain).toBeGreaterThan(r.normal * 2.5);
    expect(r.strongNormal.state).toBe('telegraph');
    expect(r.strongBreak.state).toBe('cooldown');
    expect(r.strongBreak.stun).toBeGreaterThan(0);
    expect(r.namedBreak.state, '名のある敵の攻撃は潰れない').toBe('telegraph');
    expect(r.namedBreak.posture).toBeGreaterThan(r.strongBreak.posture * 1.25);
    expect(r.mobBreak.down).toBe(true);
  }
  expect(errors).toEqual([]);
});
