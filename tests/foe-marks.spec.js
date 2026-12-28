// @ts-check
/* GXR-004-1: 敵の攻撃の床の印。本物の AI を進めて、印の枠と塗りが、実際の当たり方と合うことを確かめる。
 *   ・溜めの間だけ出て、満ちるのに合わせて動き出す。動き出したら消える
 *   ・枠の中に立つと当たり、枠のすぐ外に立つと当たらない
 *   ・溜めを潰すと消える。画面に描いてもシェーダのエラーが無い
 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__fm = {
  ready(){ return !!state.started && !state.dialogueActive; },
  shown(){ return foeMarkPool.filter(m => m.visible && m.parent); },
  // 突進する敵を 1 体だけ置き、溜めが始まったら side だけ横へよけて、突進が終わるまで進める
  charge(side, breakIt){
    enemies.forEach(e => scene.remove(e.group)); enemies = [];
    state.pos.set(0, state.pos.y, 0); state.hp = state.maxHp; state.invulnerable = false; state.paralyzeInvulnT = 0; state.debugMode = false;
    const en = buildEnemy(new THREE.Vector3(0, 0, 4), {hp:9999, atk:10, speed:3, atkType:'charge', xp:0, color:0x8a3a3a});
    enemies.push(en); en.triggered = true;
    const ks = [], log = {seen: 0, during: 0, after: 0};
    let moved = false;
    for(let i = 0; i < 400; i++){
      en.visLevel = 'visible';
      updateEnemies(1/120);
      const S = this.shown(), st = en.chargeState;
      if(st === 'telegraph'){
        if(S.length === 1){ log.seen++; ks.push(S[0].material.uniforms.uK.value); log.reach = S[0].material.uniforms.uShape.value.x; log.halfW = S[0].material.uniforms.uShape.value.z; }
        if(log.seen === 3) renderer.render(scene, camera);
        if(!moved){ moved = true; state.pos.x = side; }
        if(breakIt && ks.length > 20){ applyBigFlinchInterrupt(en); updateFoeMarks(); log.broken = this.shown().length; break; }
      } else if(st === 'dash') log.during += S.length;
      else if(st === 'cooldown'){ log.after = S.length; break; }
    }
    log.first = ks[0]; log.last = ks[ks.length - 1]; log.rising = ks.every((k, i) => !i || k >= ks[i - 1]);
    log.hurt = state.hp < state.maxHp;
    return log;
  },
};`;

test('突進の印: 枠の中だけに当たり、満ちた時に突っ込む', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__fm.ready());
  }, { timeout: 60_000 }).toBe(true);
  const run = (/** @type {number} */ side, broken = false) => page.evaluate(a => /** @type {any} */ (window).__fm.charge(...a), [side, broken]);

  const inside = await run(0);
  expect(inside.seen).toBeGreaterThan(50);
  expect(inside.first).toBeLessThan(0.05);
  expect(inside.last).toBeGreaterThan(0.95);
  expect(inside.rising).toBe(true);
  expect([inside.during, inside.after]).toEqual([0, 0]);
  expect(inside.hurt, '枠の中').toBe(true);
  expect((await run(inside.halfW - 0.1)).hurt, '枠の端の内').toBe(true);
  expect((await run(inside.halfW + 0.1)).hurt, '枠のすぐ外').toBe(false);
  expect((await run(0, true)).broken, '溜めを潰すと消える').toBe(0);
  expect(errors).toEqual([]);
});
