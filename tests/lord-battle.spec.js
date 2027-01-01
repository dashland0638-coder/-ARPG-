// @ts-check
/* 館の主の 3 段階と決めの演出(GXR-002-7 / GXR-003-5、DEC-083)を、本物の主の間で通しで確かめる。
 *   1. どんなに大きい一撃でも段階を飛ばさない。1 → 2 → 3 → 撃破の順に進む
 *   2. 段階 2: 影が 3 つ立ち、床の印は本物の 1 つだけ。振る前に斬ると大きく崩れる
 *   3. 段階 3: 杖 → 杖 → 影の追撃 → 長い隙
 *   4. 撃破の寄りは本当に画に出て、カメラの基準の向き(操作の向き)を変えない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__lb = {
  get ready(){ return currentWorldKey === 'mansion' && !!this.en && !!this.en.figure; },
  get en(){ return enemies.find(e => e.key === 'mansionBoss'); },
  start(){
    stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active');
    const e = this.en, P = e.group.position; e.triggered = true; enemies.forEach(o => { if(o !== e) o.dormant = true; });
    state.pos.set(P.x, P.y, P.z - 3); state.facing = 0; state.camYaw = Math.PI; state.maxHp = state.hp = 1e6;
    const log = this.log = { hp: {}, veil: [], p3: [], down: null }; let last = '';
    const tick = () => {
      const V = e.lordVeil;
      state.hp = state.maxHp;
      if(V && V.up && e.lordState === 'windup' && log.veil.length < 40){
        const A = e.lordAnchor;
        log.veil.push({ fakes: V.fakes.length, marks: _foeMarks.length, at: _foeMarks[0] ? Math.hypot(_foeMarks[0].x - P.x, _foeMarks[0].z - P.z) : 99,
          body: Math.hypot(A.x - state.pos.x, A.z - state.pos.z), zoom: camZoom.zoom });
      }
      const k = e.phase === 3 && !e.dead ? (e.lordEchoT > 0 ? 'echo' : e.lordState === 'windup' ? e.lordAttack + (e.lordChained ? '2' : '') : e.lordState === 'recover' && e.lordSpent ? 'spent' : '') : '';
      if(k && k !== last) log.p3.push(k); last = k || last;
      if(camFinish.kind === 'bossDown' && camFinish.w > 0.9 && !log.down) log.down = { key: camPose.key, dead: e.dead };
      requestAnimationFrame(tick);
    }; tick();
  },
  hit(n){ dealDamageToEnemy(this.en, n, false, {}); return { hp: this.en.hp, phase: this.en.phase || 1, dead: !!this.en.dead }; },
  music(){ const i = bgmDebugInfo(); return i.cue + '/' + i.cueVariant; },
  st(){ const e = this.en; return { phase: e.phase || 1, state: e.lordState, up: !!(e.lordVeil && e.lordVeil.up), posture: e.posture, stun: e.stunT || 0, down: !!e.knockedDown }; },
  yaw(){ return state.camYaw; },
};
`;

test('館の主: 段階を飛ばさず、影を見分け、2 連と追撃の後に隙を見せて倒れる', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
  await page.click('#testmode-waypoint-grid [data-waypoint-id="bosshall"]');
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__lb && window.__lb.ready), null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__lb.start());
  // 待つのは上限だけ。遅い機械では、影の次の回が来るまで実時間で 50 秒を超える(CI の不合格)
  const until = fn => page.waitForFunction(fn, null, { timeout: 180_000, polling: 30 });

  // 主の曲(DEC-110)。影が増えると、笛が追う編成へ
  await until(() => window.__lb.music() === 'boss-lord/p1');

  // 1 → 2: 倒しきる量を当てても、区切りで止まって影が離れる
  const a = await page.evaluate(() => { window.__lb.hit(1e6); return window.__lb.hit(1e6); });
  expect(a.dead).toBe(false);
  expect(a.hp / 620).toBeGreaterThan(0.6);
  await until(() => window.__lb.st().phase === 2 && window.__lb.st().state !== 'split');

  await until(() => window.__lb.music() === 'boss-lord/p2');

  // 影が 3 つ。印は本物だけ
  await until(() => window.__lb.log.veil.length >= 25 || (window.__lb.log.veil.length > 4 && !window.__lb.st().up));
  const veil = await page.evaluate(() => window.__lb.log.veil);
  for (const v of veil.slice(2)) {
    expect(v.fakes).toBe(2);
    expect(v.marks, '床の印は 1 つだけ').toBe(1);
    expect(v.at, '印は本物の足元').toBeLessThan(0.6);
    expect(v.body, '主も近くに立つ').toBeLessThan(6.2);
  }
  // 次の回で、振る前に本物を斬る
  await until(() => !window.__lb.st().up);
  await until(() => window.__lb.st().up && window.__lb.st().state === 'windup');
  const counter = await page.evaluate(() => { const b = window.__lb.st(); window.__lb.hit(10); const c = window.__lb.st(); return { b, c }; });
  expect(counter.c.up, '見破ると影は消える').toBe(false);
  expect(counter.c.state, '長い隙になる').toBe('recover');
  expect(counter.c.down || counter.c.posture - counter.b.posture >= 60, JSON.stringify(counter)).toBe(true);

  // 2 → 3
  const b = await page.evaluate(() => { window.__lb.hit(1e6); return window.__lb.hit(1e6); });
  expect(b.dead).toBe(false);
  await until(() => window.__lb.st().phase === 3 && window.__lb.st().state !== 'merge');
  await until(() => window.__lb.log.p3.includes('spent'));
  const p3 = await page.evaluate(() => window.__lb.log.p3);
  expect(p3.slice(0, 4), p3.join(' → ')).toEqual(['cane', 'cane2', 'echo', 'spent']);

  // 撃破
  const yaw = await page.evaluate(() => { window.__lb.hit(1e6); return window.__lb.yaw(); });
  await until(() => !!window.__lb.log.down);
  const down = await page.evaluate(() => ({ ...window.__lb.log.down, yaw: window.__lb.yaw() }));
  expect(down.dead).toBe(true);
  expect(['field', 'lockOn'], `撃破の寄りが画に出ていない: ${down.key}`).toContain(down.key);
  expect(Math.abs(down.yaw - yaw), '操作の基準の向きは変えない').toBeLessThan(0.02);
  expect(errors).toEqual([]);
});
