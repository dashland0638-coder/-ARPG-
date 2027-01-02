// @ts-check
/* 止刻の残響の 3 段階(GXR-002-7 の時計塔の分、DEC-106)を、本物の大時計の裏で通しで確かめる。
 *   1. どんなに大きい一撃でも段階を飛ばさない。1 → 2 → 3 → 撃破
 *   2. 刻む: 針を 3 度振り下ろし、刺さって隙になる。印は線 1 本
 *   3. 止まる: 巻き戻る先で待つと止められ、体力は戻らず大きく崩れる。3 度目の拍は途中で止まる
 *   4. 七時十三分: 前後二本の針が同じ向きへ 4 度回り、止まる拍の後に一番長い隙
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__tw = {
  get en(){ return enemies.find(e => e.key === 'towerWarden'); },
  get ready(){ return currentWorldKey === 'clocktower' && !!this.en && !!this.en.figure; },
  start(){
    stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active');
    const e = this.en, P = e.group.position; e.triggered = true; enemies.forEach(o => { if(o !== e) o.dormant = true; });
    if(!testGuestPaused) toggleTestGuestPause();
    state.maxHp = state.hp = 1e6; this.follow = true;
    const log = this.log = { steps: [], yaw: [], held: [], marks: {}, shown: {}, rest: [] }; let last = '';
    const tick = () => {
      const m = e.wardenMove; state.hp = state.maxHp;
      if(!m && e.wardenWaitT > 0.3) e.wardenWaitT = 0.3;
      if(!m) e.specialCD = 9;   // 歯車・投げ針はここでは見ない
      const to = m && m.kind === 'rewind' && this.wait ? m.to : null;
      if(this.stay) state.pos.set(this.stay.x, P.y, this.stay.z); else if(to) state.pos.set(to.x, P.y, to.z); else state.pos.set(P.x, P.y, P.z - (P.z > 34 ? 6 : -6));
      state.vel.set(0, 0, 0);
      const k = m ? m.kind + ':' + m.step + ':' + m.n : '';
      if(k !== last){ if(k) log.steps.push((e.phase || 1) + ' ' + k); last = k; if(m && m.step === 'tell' && m.kind === 'dial' && !m.last) log.yaw.push(m.yaw); if(m && m.step === 'rest') log.rest.push(+m.t.toFixed(1)); }
      if(m && m.step === 'tell'){ const id = m.kind + (m.last ? 'Last' : ''); log.marks[id] = _foeMarks.filter(o => Math.abs(o.x - m.from.x) < 0.1 || m.last || m.kind === 'rewind').map(o => o.kind); log.shown[id] = wardenHands ? wardenHands.hands.filter(h => h.visible).length : 0;
        if(m.kind !== 'rewind' && wardenHeld(m)){ const h = (e.phase || 1) + ' ' + m.kind + ':' + m.n; if(!log.held.includes(h)) log.held.push(h); } }
      requestAnimationFrame(tick);
    }; tick();
  },
  hit(n){ dealDamageToEnemy(this.en, n, false, {}); return this.st(); },
  music(){ const i = bgmDebugInfo(); return i.cue + '/' + i.cueVariant; },
  st(){ const e = this.en, m = e.wardenMove; return { hp: e.hp, phase: e.phase || 1, kind: m && m.kind, step: m && m.step, down: !!e.knockedDown, posture: e.posture || 0, dead: !!e.dead, hands: !!(wardenHands && wardenHands.root.parent), sp: e.special || null }; },
};
`;

test('止刻の残響: 段階を飛ばさず、刻む・止まる・七時十三分の順に戦い、隙を見せて倒れる', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'clocktower', waypoint: 'bossante' });
  await page.waitForFunction(() => !!(window.__tw && window.__tw.ready), null, { timeout: 120_000 });
  await page.setViewportSize({ width: 480, height: 270 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__tw.start());
  const until = fn => page.waitForFunction(fn, null, { timeout: 180_000, polling: 30 });
  const log = () => page.evaluate(() => window.__tw.log);
  const shot = async n => { if (process.env.TW_SHOT) { await page.setViewportSize({ width: 844, height: 390 }); await page.screenshot({ path: `${process.env.TW_SHOT}-${n}.png` }); await page.setViewportSize({ width: 480, height: 270 }); } };

  // 段階 1: 刻む
  await until(() => window.__tw.music() === 'boss-warden/p1');   // 止刻の残響の曲(DEC-114)
  await until(() => window.__tw.log.steps.includes('1 hand:tell:2')); await page.waitForTimeout(900); await shot('hand');
  await until(() => window.__tw.log.steps.includes('1 hand:rest:3')); await shot('stuck');
  const a = await log();
  expect(a.steps.slice(0, 4)).toEqual(['1 hand:tell:1', '1 hand:tell:2', '1 hand:tell:3', '1 hand:rest:3']);
  expect(a.marks.hand).toEqual(['lane']); expect(a.shown.hand).toBe(1); expect(a.held).toEqual([]);

  // 1 → 2: 倒しきる量でも区切りで止まる。最初は巻き戻り。待っていれば止められる
  await page.evaluate(() => { window.__tw.wait = true; });
  const p2 = await page.evaluate(() => { window.__tw.hit(1e6); return window.__tw.hit(1e6); });
  expect(p2.dead).toBe(false); expect(p2.hp / 1180).toBeGreaterThan(0.6);
  await until(() => window.__tw.music() === 'boss-warden/p2');
  await until(() => window.__tw.log.steps.includes('2 rewind:go:1')); await shot('rewind');
  expect((await log()).marks.rewind).toEqual(['fan']);
  await until(() => window.__tw.log.steps.includes('2 rewind:rest:1') || window.__tw.st().down);
  const caught = await page.evaluate(() => window.__tw.st());
  expect(caught.hp, '体力は戻らない').toBe(p2.hp); expect(caught.down || caught.posture >= 50, JSON.stringify(caught)).toBe(true); expect(caught.sp).toBe(null);
  await until(() => window.__tw.log.held.length); await shot('held');
  expect((await log()).held).toEqual(['2 hand:3']);

  // 2 → 3: 七時十三分
  const p3 = await page.evaluate(() => { window.__tw.hit(1e6); return window.__tw.hit(1e6); });
  expect(p3.dead).toBe(false);
  await until(() => window.__tw.log.steps.includes('3 dial:tell:3')); await page.waitForTimeout(700); await shot('dial');
  await until(() => window.__tw.log.held.includes('3 dial:5')); await shot('stop');
  await until(() => window.__tw.log.steps.includes('3 dial:rest:5'));
  const c = await log();
  expect(c.marks.dial).toEqual(['lane', 'lane']); expect(c.shown.dial).toBe(2); expect(c.marks.dialLast).toEqual(['fan']);
  const turn = c.yaw.slice(1, 4).map((y, i) => y - c.yaw[i]);
  expect(turn.every(d => Math.abs(d - turn[0]) < 1e-6 && Math.abs(Math.abs(d) - Math.PI / 6) < 1e-6), JSON.stringify(c.yaw)).toBe(true);
  expect(Math.max(...c.rest)).toBe(c.rest[c.rest.length - 1]);
  const end = await page.evaluate(() => window.__tw.hit(1e6));
  expect(end.dead).toBe(true); expect(end.hands, '針は残らない').toBe(false);
  expect(errors).toEqual([]);
});
