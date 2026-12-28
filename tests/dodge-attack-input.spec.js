// @ts-check
/* 回避で転がっている間に押した攻撃は、転がり終わった所で回避攻撃として 1 回だけ出る。
 * 固定の刻みで進めるので、端末の速さに左右されない。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__da = {
  ready(){ return !!state.started && !state.dialogueActive && !state.paused; },
  run(pressAt){
    armWeaponNow(state.weapon); state.dodging = false; state.dodgeCD = 0; state.attackCD = 0; state.stamina = 999; state.dodgeAttackWindowT = 0;
    const calls = [], real = beginMove;
    beginMove = function(name){ calls.push(name); return real.apply(this, arguments); };
    try {
      tryDodge();
      const rolled = state.dodging;
      let during = null;
      for(let i = 0; i < 40; i++){
        if(i === pressAt){ attackInputDown(); attackInputUp(); during = {dodging:state.dodging, calls:calls.length}; }
        state.dodgeT -= 1/60; if(state.dodgeT <= 0) state.dodging = false;
        state.dodgeAttackWindowT = Math.max(0, state.dodgeAttackWindowT - 1/60);
        updateHoldInputs(1/60);
      }
      return {rolled, during, calls};
    } finally { beginMove = real; }
  },
};`;

test('回避中に押した攻撃が、転がり終わりに回避攻撃として 1 回だけ出る', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await page.waitForFunction(() => /** @type {any} */ (window).__da?.ready(), null, { timeout: 60_000 });
  const run = n => page.evaluate(k => /** @type {any} */ (window).__da.run(k), n);
  const early = await run(3);
  expect(early.rolled).toBe(true);
  expect(early.during).toEqual({ dodging: true, calls: 0 });   // 転がっている間は出ない
  expect(early.calls).toEqual(['dash']);
  expect((await run(16)).calls).toEqual(['dash']);             // 転がり終わってから押した時は以前のまま
  expect((await run(-1)).calls).toEqual([]);                   // 押さなければ何も出ない
  expect(errors).toEqual([]);
});
