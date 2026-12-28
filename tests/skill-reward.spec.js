// @ts-check
/* GXR-002-10 / DEC-073: 上達の見返り。見切り・隙への一撃・体幹崩しが決まると、必殺ゲージが多く溜まり、
 * 光と敵の体勢で伝わる。文字の通知は出さない。同じ隙へは 1 回、光は同時に 2 つまで。
 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode, watchNotifications } from './helpers.js';

const PROBE = `
;window.__sr = {
  ready(){ return !!state.started && !state.dialogueActive && !!combatVfx; },
  // 1 コマの中で全部測る(実時間の揺れを受けない)
  run(){
    enemies.forEach(e=>{ e.dormant = true; });
    const lights = [], sounds = [], realReward = combatVfx.reward, out = {};
    combatVfx.reward = function(p, c, s){ lights.push(s); return realReward.call(combatVfx, p, c, s); };
    const realDodge = combatVfx.perfectDodge;
    combatVfx.perfectDodge = function(p, c, d, f){ lights.push('dodge'); return realDodge.call(combatVfx, p, c, d, f); };
    const mk = ()=>{ const en = buildEnemy(new THREE.Vector3(state.pos.x, state.pos.y, state.pos.z + 2.2), Object.assign({}, ROAD2_FOES.roadEater, {hp:5000, atk:0}));
      en.speed = 0; enemies.push(en); return en; };
    const reset = ()=>{ state.ultGauge = 0; state.perfectDodgeCD = 0; state.perfectDodgeWindowT = 0; state.braceCounterT = 0; lights.length = 0; updateSkillReward(1); };
    const all = [];
    const foe = ()=>{ const en = mk(); all.push(en); return en; };
    const read = en => ({ gauge: state.ultGauge, lights: lights.length, flinch: en ? +en.flinch.toFixed(2) : 0 });

    reset(); let en = foe(); dealDamageToEnemy(en, 10, false, {}); out.plain = read(en);
    reset(); en = foe(); en.chargeState = 'telegraph'; dealDamageToEnemy(en, 10, false, {}); out.windup = read(en);
    dealDamageToEnemy(en, 10, false, {}); out.windupAgain = read(en);
    reset(); en = foe(); en.postAtkRecoveryT = 0.4; dealDamageToEnemy(en, 10, false, {}); out.recovery = read(en);

    reset(); en = foe(); state.dodging = true; tryPerfectDodge(en); state.dodging = false; out.dodge = read(en); out.dodgeOpen = state.perfectDodgeWindowT;
    updateSkillReward(1); lights.length = 0; state.ultGauge = 0;
    dealDamageToEnemy(en, 10, false, {}); out.counter = read(en); out.counterClosed = state.perfectDodgeWindowT;

    reset(); en = foe(); triggerKnockdown(en); out.broke = read(en);

    // 範囲攻撃で 5 体の隙を同時に叩く: ゲージは 5 体ぶん、光は 2 つ
    reset(); const five = [0,1,2,3,4].map(()=>{ const e = foe(); e.chargeState = 'telegraph'; return e; });
    five.forEach(e=> dealDamageToEnemy(e, 10, false, {})); out.area = read(five[4]);

    // 味方の攻撃・継続ダメージには付かない
    reset(); en = foe(); en.chargeState = 'telegraph'; dealDamageToEnemy(en, 10, true, {}); dealDamageToEnemy(en, 5, false, {isDot:true}); out.ally = read(en);

    combatVfx.reward = realReward; combatVfx.perfectDodge = realDodge; hitStopT = 0; reset();
    all.forEach(e=>{ e.dead = true; e.group.visible = false; enemies.splice(enemies.indexOf(e), 1); scene.remove(e.group); });
    return out;
  },
  show(kind){ paySkillReward(kind, new THREE.Vector3(state.pos.x, state.pos.y, state.pos.z), null); state.perfectDodgeWindowT = 1.4; for(let i = 0; i < 8; i++) updateSkillReward(0.09); },
};`;

test('見切り・隙への一撃・体幹崩しに見返りがあり、出し過ぎない。文字の通知は出ない', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await watchNotifications(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__sr.ready());
  }, { timeout: 60_000 }).toBe(true);
  const r = await page.evaluate(() => /** @type {any} */ (window).__sr.run());

  expect(r.plain).toMatchObject({ gauge: 3, lights: 0 });
  expect(r.windup).toMatchObject({ gauge: 3 + 3, lights: 1 });
  expect(r.windup.flinch, '敵の体勢が普通の一撃より崩れる').toBeGreaterThan(r.plain.flinch);
  expect(r.windupAgain, '同じ隙への 2 発目は通常の分だけ').toMatchObject({ gauge: 3 + 3 + 3, lights: 1 });
  expect(r.recovery).toMatchObject({ gauge: 3 + 2, lights: 1 });
  expect(r.dodge).toMatchObject({ gauge: 12, lights: 1 });
  expect(r.dodge.flinch, '見切られた敵が体勢を崩す').toBeGreaterThan(0);
  expect(r.dodgeOpen).toBeGreaterThan(1);
  expect(r.counter).toMatchObject({ gauge: 3 + 8, lights: 1 });
  expect(r.counterClosed, '強くなる反撃は 1 回だけ').toBe(0);
  expect(r.broke).toMatchObject({ gauge: 13, lights: 1 });
  expect(r.area).toMatchObject({ gauge: 5 * (3 + 3), lights: 2 });
  expect(r.ally).toMatchObject({ gauge: 0, lights: 0 });

  const notes = await page.evaluate(() => (/** @type {any} */ (window).__notes || []).map(n => n.text).join(' / '));
  expect(notes).not.toMatch(/ジャストドッジ|パリィ成功|受け流し成功/);
  if (process.env.SHOT) {
    await page.evaluate(() => /** @type {any} */ (window).__sr.show('dodge'));
    await page.waitForTimeout(150);
    await page.screenshot({ path: process.env.SHOT });
  }
  expect(errors).toEqual([]);
});
