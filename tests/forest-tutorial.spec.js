// @ts-check
/* 森で操作を 1 つずつ使う道(GXR-005-6)。実際の入力で、
 *   1. 歩くだけでは橋を渡れず、落ちても傷つかずに手前へ戻る。跳べば渡れる(橋 1 回、石橋は橋脚を経て 2 回)
 *   2. 案内は場所ごとに 1 つ出て、使うと消える
 *   3. 敵は谷を渡らない */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__ft = (function(){
  let run = null, act = 'jump', slow = 0;
  const tick = () => { requestAnimationFrame(tick); if(slow && run && !run.done){ const e = performance.now() + slow; while(performance.now() < e); } if(!run || run.done) return;
    const x = state.pos.x; run.minY = Math.min(run.minY, state.pos.y); run.hp = Math.min(run.hp, state.hp);
    if(run.minY < -0.02 && state.grounded && state.pos.y === 0){ run.falls++; run.minY = 0; } run.last = x;
    const dir = Math.sign(run.goal - run.from);
    state.camYaw = dir < 0 ? Math.PI / 2 : -Math.PI / 2; touchMove.x = 0; touchMove.y = -1;
    const j = run.jumps[0];
    if(j !== undefined && state.grounded && (x - j) * dir >= 0){ run.jumps.shift(); if(act === 'dodge') tryDodge(); else tryJump(); }
    if((x - run.goal) * dir >= 0 || run.falls >= run.stopFalls){ run.done = true; touchMove.y = 0; }
  };
  requestAnimationFrame(tick);
  return {
    get world(){ return currentWorldKey; },
    use(v, ms){ act = v; slow = ms || 0; },
    busy(){ return !!(state.dialogueActive || cutscene || sceneShot); },
    go(x, z){ state.pos.set(x, 0, z); state.yVel = 0; touchMove.x = touchMove.y = 0; },
    walk(x, z, goal, jumps, stopFalls){ this.go(x, z); run = { from: x, goal, jumps: jumps.slice(), stopFalls, falls: 0, last: x, minY: 0, hp: state.hp, hp0: state.hp, done: false }; },
    run(){ return run && { ...run, x: state.pos.x, y: state.pos.y, grounded: state.grounded }; },
    hint(){ const e = document.getElementById('lesson-hint'); return e.classList.contains('show') ? e.textContent : ''; },
    act(n){ ({ attack: () => tryAttack(true), dodge: () => tryDodge() })[n](); },
    clear(tag){ enemies.filter(e => e.roomTag === tag).forEach(e => { e.dead = true; e.group.visible = false; }); },
    lure(){ const e = enemies.find(q => q.roomTag === 'forestFirst' && !q.dead); state.pos.set(-60, 0, -10); e.group.position.set(-50.2, 0, -10); e.aggro = true; window.__ftFoe = e; },
    foeX(){ return window.__ftFoe.group.position.x; },
  };
})();
`;

test('橋は跳ばないと渡れない。落ちても傷つかない。案内は 1 つずつ出て、使うと消える。敵は谷を渡らない', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__ft && window.__ft.world === 'mansion'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 8 && await page.evaluate(() => window.__ft.busy()); i++) { await page.mouse.click(400, 300); await page.waitForTimeout(250); }

  const hint = () => page.evaluate(() => window.__ft.hint());
  const walk = async (...a) => {
    await page.evaluate(p => window.__ft.walk(...p), a);
    await expect.poll(() => page.evaluate(() => window.__ft.run().done), { timeout: 60_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__ft.run().grounded), { timeout: 20_000 }).toBe(true);
    return page.evaluate(() => window.__ft.run());
  };

  await expect.poll(hint, { timeout: 15_000 }).toContain('歩く');

  // 落ちた橋: 歩くだけでは落ちて手前へ戻る。HP は減らない
  await page.evaluate(() => window.__ft.go(-48, -10));
  await expect.poll(hint, { timeout: 15_000 }).toContain('飛び越える');
  const fell = await walk(-49, -10, -58, [], 1);
  expect(fell.falls).toBe(1); expect(fell.x).toBeGreaterThan(-51); expect(fell.hp).toBe(fell.hp0);
  // 回避で滑り抜けても渡れない。1 コマが重くても、戻った先へ回避の勢いを持ち越さない
  await page.evaluate(() => window.__ft.use('dodge', 450));
  const slid = await walk(-49, -10, -58.5, [-52.4], 1);
  expect(slid.falls).toBe(1); expect(slid.x).toBeGreaterThan(-49.8); expect(slid.hp).toBe(slid.hp0);
  await page.evaluate(() => window.__ft.use('jump'));
  // 切れ目の手前で跳べば渡れる
  const over = await walk(-49, -10, -58.5, [-52.3], 1);
  expect(over.falls).toBe(0); expect(over.x).toBeLessThan(-57);
  await page.evaluate(() => window.__ft.go(-48, -10)); await page.waitForTimeout(800);
  expect(await hint(), '一度跳んだら、もう出さない').toBe('');

  // 崩れた石橋: 橋脚に降りて、もう一度跳ぶ。2 つ目で落ちたら橋脚から
  const back = await walk(-83, -31, -70, [-80], 1);
  expect(back.falls).toBe(1); expect(back.x).toBeGreaterThan(-77.4); expect(back.x).toBeLessThan(-74.4); expect(back.hp).toBe(back.hp0);
  const stone = await walk(-83, -31, -70, [-80, -75.2], 1);
  expect(stone.falls).toBe(0); expect(stone.x).toBeGreaterThan(-71);

  // 戦闘 1: 攻撃の案内が出て、斬ると消える
  await page.evaluate(() => window.__ft.go(-34.5, -9.5));
  await expect.poll(hint, { timeout: 15_000 }).toContain('斬る');
  await expect.poll(async () => { await page.evaluate(() => window.__ft.act('attack')); return hint(); }, { timeout: 20_000 }).toBe('');
  // 敵は谷を渡らない
  await page.evaluate(() => window.__ft.lure());
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => window.__ft.foeX())).toBeGreaterThan(-50.5);
  await page.evaluate(() => window.__ft.clear('forestFirst'));

  // 戦闘 2: 回避の案内
  await page.evaluate(() => window.__ft.go(-69, -11));
  await expect.poll(hint, { timeout: 15_000 }).toContain('抜ける');
  await expect.poll(async () => { await page.evaluate(() => window.__ft.act('dodge')); return hint(); }, { timeout: 20_000 }).toBe('');
  expect(errors).toEqual([]);
});
