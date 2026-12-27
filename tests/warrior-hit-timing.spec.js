// @ts-check
/* GXR-002-1: 剣士の通常攻撃は、入力の瞬間ではなく剣が届く瞬間に当たる。
 *   ・3 段とも、入力の瞬間は HP が減らず、表の時刻(core/swing-timing.js)に 1 振り 1 回だけ減る
 *   ・刃が届く前に回避したら、その振りは当たらない
 *   ・盗賊(表に無い職)は、今までどおり入力と同時
 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__ht = {
  ready(){ return !!state.started && !state.dialogueActive; },
  cast(k){ switchProtagonist({classKey:k, gender:'male', personality:'calm'}, true); if(player && !player.parent) scene.add(player); },
  // 同じ 1 コマの中で、時間を 5ms ずつ進めて測る(実時間の揺れを受けない)
  swing(stage, dodgeAt){
    enemies.forEach(e=>{ e.dormant = true; if(e.group) e.group.visible = false; });
    const en = buildEnemy(new THREE.Vector3(state.pos.x, state.pos.y, state.pos.z + 2.2), Object.assign({}, ROAD2_FOES.roadEater, {hp:5000, atk:0}));
    en.speed = 0; enemies.push(en);
    armWeaponNow(state.weapon);
    state.facing = 0; state.grounded = true; state.dodging = false; state.dodgeAttackWindowT = 0; state.pendingSwing = null; state.attackCD = 0;
    state.comboStage = stage - 1; state.comboWindowT = stage > 1 ? 1 : 0;
    const hits = []; let hp = en.hp;
    const see = t => { if(en.hp < hp){ hits.push(+t.toFixed(3)); hp = en.hp; } };
    tryAttack(); see(0);
    const want = impactFrac(state.job || rigKeyOf(state.classDef), state.moveClip) * state.swingDur, clip = state.moveClip;
    for(let i = 1; i <= 120; i++){
      if(dodgeAt && i * 0.005 >= dodgeAt) state.dodging = true;
      updatePendingSwing(0.005); see(i * 0.005);
    }
    state.dodging = false; en.dead = true; en.group.visible = false; enemies.splice(enemies.indexOf(en), 1); scene.remove(en.group);
    return {clip, hits, want};
  },
};`;

test('剣士: 剣が届く瞬間に 1 回だけ当たり、届く前の回避で消える。盗賊は入力と同時のまま', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__ht.ready());
  }, { timeout: 60_000 }).toBe(true);
  const swing = (...a) => page.evaluate(a => /** @type {any} */ (window).__ht.swing(...a), a);

  for (const [stage, clip] of [[1, 'basic'], [2, 'basic2'], [3, 'basic4']]) {
    const r = await swing(stage);
    expect(r.clip).toBe(clip);
    expect(r.want).toBeGreaterThan(0.1);
    expect(r.hits, `${clip}: 1 振りに 1 回`).toHaveLength(1);
    expect(Math.abs(r.hits[0] - r.want), `${clip}: 表の時刻`).toBeLessThanOrEqual(0.006);
  }
  expect((await swing(1, 0.05)).hits, '届く前に回避').toEqual([]);
  expect((await swing(1, 0.2)).hits, '届いた後の回避').toHaveLength(1);

  await page.evaluate(() => /** @type {any} */ (window).__ht.cast('rogue'));
  expect((await swing(1)).hits).toEqual([0]);
  expect(errors).toEqual([]);
});
