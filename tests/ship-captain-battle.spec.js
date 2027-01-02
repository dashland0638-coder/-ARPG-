// @ts-check
/* 帰港を望む船長の 3 段階(GXR-002-7 の船の分、DEC-103)を、本物の錨鎖庫で通しで確かめる。
 *   1. どんなに大きい一撃でも段を飛ばさない。1 → 2 → 3 → 撃破
 *   2. 段1 引き寄せを外すと、鎖が刺さって長い隙になる
 *   3. 段2 点呼で水夫が来る。引き寄せの線の上の水夫は、鎖に薙がれて消える
 *   4. 段3 薙ぎ払い → 手繰り → 一番長い隙。床の印は、懐が空く扇 → 足元の円
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__cb = {
  get en(){ return gsBossRef; },
  get ready(){ return currentWorldKey === 'ghostship' && !!this.en && !!this.en.figure; },
  start(){
    stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active');
    const e = this.en; e.dormant = false; e.triggered = true; enemies.forEach(o => { if(o !== e) o.dormant = true; });
    if(!testGuestPaused) toggleTestGuestPause();
    this.dist = 7; state.maxHp = state.hp = 1e6;
    const log = this.log = { steps: [], marks: {}, rest: {}, whip: 0 }; let last = '';
    const tick = () => {
      state.hp = state.maxHp;
      const P = e.group.position;
      if(!e.capPull && e.capState !== 'strike'){
        const side = e.capState === 'windup' && e.capAttack === 'chainPull' ? 2.5 : 0;   // 引き寄せの線からは横へ外れる
        const f = e.capFacing || {x:0, z:-1};
        state.pos.set(P.x + (side ? f.x : 0) * this.dist + f.z * side, state.pos.y, P.z + (side ? f.z : -1) * this.dist - f.x * side); state.vel.set(0, 0, 0);
      }
      const k = e.phase + ' ' + e.capState + ':' + (e.capAttack || '');
      if(k !== last){ log.steps.push(k); last = k; if(e.capState === 'recover') log.rest[e.capAttack] = +e.capT.toFixed(2); }
      if(e.capState === 'windup' && e.capAttack) log.marks[e.capAttack] = _foeMarks.map(m => m.kind);
      if(e.capState === 'recover' && e.capAttack === 'chainPull' && e.figure.whip.visible) log.whip++;
      requestAnimationFrame(tick);
    }; tick();
  },
  hit(n){ dealDamageToEnemy(this.en, n, false, {}); return this.st(); },
  crew(){ return enemies.filter(o => o.summonedBy === this.en && !o.dead).length; },
  lure(){ const e = this.en; if(e.capState !== 'windup' || e.capAttack !== 'chainPull') return 0; const c = enemies.filter(o => o.summonedBy === e && !o.dead);
    c.forEach((o, i) => { o.dormant = true; o.group.position.set(e.group.position.x + e.capFacing.x * (3 + i * 2), o.group.position.y, e.group.position.z + e.capFacing.z * (3 + i * 2)); }); return c.length; },
  soon(k){ this.en.capCds = { chainPull: k === 'chainPull' ? 0 : 9, rollcall: 9, chainSweep: k === 'chainSweep' ? 0 : 9, cutlass: k === 'cutlass' ? 0 : 9 }; },
  music(){ const i = bgmDebugInfo(); return i.cue + '/' + i.cueVariant; },
  st(){ const e = this.en; return { hp: e.hp, phase: e.phase || 1, state: e.capState, atk: e.capAttack, dead: !!e.dead, down: !!e.knockedDown }; },
};
`;

test('船長: 段を飛ばさず、引き寄せを外せば鎖が刺さり、水夫は鎖に薙がれ、最後は薙ぎ払いと手繰りの後に倒れる', async ({ page }) => {
  test.setTimeout(500_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'archer', scenario: 'ghostship', waypoint: 'bosshold' });
  await page.waitForFunction(() => !!(window.__cb && window.__cb.ready), null, { timeout: 120_000 });
  await page.setViewportSize({ width: 480, height: 270 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__cb.start());
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120_000, polling: 30 });
  const log = () => page.evaluate(() => window.__cb.log);
  const shot = async n => { if (process.env.CB_SHOT) { await page.setViewportSize({ width: 844, height: 390 }); await page.screenshot({ path: `${process.env.CB_SHOT}-${n}.png` }); await page.setViewportSize({ width: 480, height: 270 }); } };

  // 段1: 引き寄せを外す
  await until(() => window.__cb.st().state === 'idle');
  await page.evaluate(() => window.__cb.soon('chainPull'));
  await until(() => window.__cb.music() === 'boss-captain/p1');   // 船長の曲(DEC-113)
  await until(() => window.__cb.log.rest.chainPull);
  await page.waitForTimeout(400); await shot('stuck');
  const a = await log();
  expect(a.rest.chainPull).toBeGreaterThan(2);
  expect(a.marks.chainPull).toEqual(['lane']);
  await until(() => window.__cb.log.whip > 3);

  // 1 → 2: 倒しきる量でも止まる。点呼で水夫が来る
  const p1 = await page.evaluate(() => { window.__cb.hit(1e6); return window.__cb.hit(1e6); });
  expect(p1.dead).toBe(false); expect(p1.hp / 820).toBeGreaterThan(0.6);
  await until(() => window.__cb.crew() >= 2);
  await until(() => window.__cb.music() === 'boss-captain/p2');   // 水夫が現れた後の編成
  await until(() => window.__cb.st().state === 'idle');
  await page.evaluate(() => window.__cb.soon('chainPull'));
  await until(() => window.__cb.lure() >= 2);
  await until(() => window.__cb.crew() === 0);

  // 2 → 3: 薙ぎ払い → 手繰り → 長い隙
  await until(() => window.__cb.st().state !== 'shift');
  const p2 = await page.evaluate(() => { window.__cb.hit(1e6); return window.__cb.hit(1e6); });
  expect(p2.dead).toBe(false);
  await until(() => window.__cb.st().phase === 3 && window.__cb.st().state === 'idle');
  await page.evaluate(() => { window.__cb.dist = 5; window.__cb.soon('chainSweep'); });
  await until(() => window.__cb.st().atk === 'chainSweep' && window.__cb.st().state === 'windup'); await page.waitForTimeout(500); await shot('sweep');
  await until(() => window.__cb.st().atk === 'chainHaul'); await page.waitForTimeout(500); await shot('haul');
  await until(() => window.__cb.log.rest.chainHaul);
  const c = await log();
  const i = c.steps.indexOf('3 windup:chainSweep');
  expect(c.steps.slice(i, i + 5)).toEqual(['3 windup:chainSweep', '3 strike:chainSweep', '3 windup:chainHaul', '3 strike:chainHaul', '3 recover:chainHaul']);
  expect(c.rest.chainHaul).toBeGreaterThan(2.3);
  expect(c.marks.chainHaul.length).toBe(1);
  expect((await page.evaluate(() => window.__cb.hit(1e6))).dead).toBe(true);
  expect(errors).toEqual([]);
});
