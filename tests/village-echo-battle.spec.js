// @ts-check
/* 村の残響の 3 段階(GXR-002-7 の村の分、DEC-097)を、本物の水鏡の跡で通しで確かめる。
 *   1. どんなに大きい一撃でも段階を飛ばさない。1 → 2 → 3 → 撃破の順に進む
 *   2. 映る: 分身と合わせて 3 つ立ち、印は本物だけ。振る前に斬ると写しが散って大きな隙になる。灯の下では写しが立っていられない
 *   3. 流れる: 線の印の後に 2 回流れ抜け、隙を見せる
 *   4. 重なる: 3 か所を叩き、隙の間に同じ 3 か所を残響が同じ順になぞる
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__vb = {
  get en(){ return enemies.find(e => e.key === 'duskEcho'); },
  get ready(){ return currentWorldKey === 'duskvillage' && !!this.en && !!this.en.figure; },
  start(){
    stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active');
    const e = this.en, P = e.group.position; e.triggered = true; enemies.forEach(o => { if(o !== e) o.dormant = true; });
    if(!testGuestPaused) toggleTestGuestPause();
    state.pos.set(P.x, P.y, P.z - 5); state.facing = 0; state.camYaw = Math.PI; state.maxHp = state.hp = 1e6;
    const log = this.log = { steps: [], mirror: [], flow: [], y: [], echoes: [], carry: [] }; let last = '', seen = 0;
    const tick = () => {
      const m = e.echoMove; state.hp = state.maxHp;
      if(!m && e.echoWaitT > 0.3) e.echoWaitT = 0.3;   // 手と手の間(近づいて薙ぐ時間)はここでは見ない。遅い CI で待ち時間が 3 分を超えないように縮める
      if((e.phase || 1) !== this.ph && e.echoPhase === e.phase){ this.ph = e.phase; log.carry.push([e.phase, +(e.postAtkRecoveryT || 0).toFixed(2)]); }
      const k = m ? m.kind + ':' + m.step + ':' + m.n : '';
      if(k !== last){ if(k) log.steps.push(e.phase + ' ' + k); last = k; }
      if(m && m.kind === 'mirror' && m.step === 'tell') log.mirror.push({ t: m.t, y: P.y - baseYOf(e), clones: echoClones(e).length, held: echoClones(e).every(c => c.echoHeld), marks: _foeMarks.length,
        at: _foeMarks[0] ? Math.hypot(_foeMarks[0].x - P.x, _foeMarks[0].z - P.z) : 0, d: Math.hypot(P.x - state.pos.x, P.z - state.pos.z) });
      if(m && m.kind === 'flow' && m.step === 'tell') log.flow.push(_foeMarks.filter(o => o.kind === 'lane').length);
      if(keeperEchoes.length > seen) log.echoes.push(keeperEchoes.slice(seen).map(o => [+o.x.toFixed(2), +o.z.toFixed(2)]));
      if(m && m.kind === 'chain') log.spots = m.spots.map(o => [+o.x.toFixed(2), +o.z.toFixed(2)]);
      seen = keeperEchoes.length;
      requestAnimationFrame(tick);
    }; tick();
  },
  /* fps(PR #216): 点光源の届く距離の条件が入り、波紋は作り置きを使い回す(同時に出る 10 個より多くは作らない) */
  cheap(){ const seen = new Set(); for(let i = 0; i < 40; i++){ duskRipples.splice(0).forEach(r => { scene.remove(r.mesh); duskRipplePool.push(r.mesh); }); spawnDuskRipple(0, 520, 1); seen.add(duskRipples[0].mesh); }
    return { reach: THREE.ShaderChunk.lights_fragment_begin.includes('reachV'), ripples: seen.size }; },
  hit(n){ dealDamageToEnemy(this.en, n, false, {}); return this.st(); },
  lamp(){ state.observeLightT = 5; },
  door(z){ const at = state.pos.z; state.pos.z = z; return at; },
  get talk(){ return state.dialogueActive; },
  music(){ const i = bgmDebugInfo(); return i.cue + '/' + i.cueVariant; },
  st(){ const e = this.en, m = e.echoMove; return { hp: e.hp, phase: e.phase || 1, kind: m && m.kind, step: m && m.step, clones: echoClones(e).length, down: !!e.knockedDown, posture: e.posture || 0, dead: !!e.dead }; },
};
`;

test('村の残響: 段階を飛ばさず、映る・流れる・重なるの順に戦い、隙を見せて倒れる', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="duskvillage"]');
  await page.click('#testmode-waypoint-grid [data-waypoint-id="boss"]');
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__vb && window.__vb.ready), null, { timeout: 60_000 });
  await page.setViewportSize({ width: 480, height: 270 });   // 決まりの順序だけを見る。GPU の無い CI の塗りを減らす
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__vb.start());
  const until = fn => page.waitForFunction(fn, null, { timeout: 180_000, polling: 30 });
  const shot = async n => { if (process.env.VB_SHOT) await page.screenshot({ path: `${process.env.VB_SHOT}-${n}.png` }); };

  // 戦いの最中に入口まで下がっても、ボスの手前の会話は始まらない(始まると戦いが止まる)
  const back = await page.evaluate(() => window.__vb.door(500.5));
  await page.waitForTimeout(1500);
  expect(await page.evaluate(z => { const t = window.__vb.talk; window.__vb.door(z); return t; }, back)).toBe(false);
  const cheap = await page.evaluate(() => window.__vb.cheap());
  expect(cheap.reach).toBe(true); expect(cheap.ripples).toBeLessThanOrEqual(10);
  // 映る(1 回目は見送る)
  await until(() => window.__vb.music() === 'boss-echo/p1');
  await until(() => window.__vb.log.mirror.length > 6); await shot('mirror1');
  await until(() => { const l = window.__vb.log.mirror; return l.length && l[l.length - 1].t < 0.4; }); await shot('mirror2');
  await until(() => window.__vb.log.steps.includes('1 mirror:rest:1')); await shot('rest1');
  const mir = await page.evaluate(() => window.__vb.log.mirror);
  expect(mir.every(v => v.clones === 2 && v.held), '写しは 2 つ、動きをそろえる').toBe(true);
  expect(mir.filter(v => v.t > 0.95).every(v => v.marks === 0), '見分ける間は印が無い').toBe(true);
  const late = mir.filter(v => v.t < 0.6);
  expect(late.length).toBeGreaterThan(0);
  expect(late.every(v => v.marks === 1 && v.at < 0.6 && v.d < 5), JSON.stringify(late[0])).toBe(true);
  expect(Math.abs(late[late.length - 1].y)).toBeLessThan(0.3);
  // 2 回目: 振る前に斬る
  await until(() => window.__vb.st().step === 'sink');
  expect(await page.evaluate(() => { const a = window.__vb.st().hp; return a - window.__vb.hit(500).hp; }), '沈んでいる間は通らない').toBe(0);
  await until(() => window.__vb.st().step === 'tell');
  const c = await page.evaluate(() => { const b = window.__vb.st(); return { b, a: window.__vb.hit(10) }; });
  expect(c.a.clones).toBe(0);
  expect(c.a.down || c.a.step === 'rest', JSON.stringify(c)).toBe(true);
  expect(c.a.down || c.a.posture - c.b.posture >= 60, JSON.stringify(c)).toBe(true);

  // 1 → 2: 倒しきる量でも区切りで止まる。最初の手は流れる
  const p2 = await page.evaluate(() => { window.__vb.hit(1e6); return window.__vb.hit(1e6); });
  expect(p2.dead).toBe(false); expect(p2.hp / 760).toBeGreaterThan(0.6);
  await until(() => window.__vb.music() === 'boss-echo/p2');   // 第 2 段の編成(DEC-111)
  await until(() => window.__vb.log.flow.length > 3); await shot('flow');
  await until(() => window.__vb.log.steps.includes('2 flow:rest:2'));
  const s2 = await page.evaluate(() => ({ s: window.__vb.log.steps.filter(k => k.startsWith('2 ')), f: window.__vb.log.flow }));
  expect(s2.s.slice(0, 5)).toEqual(['2 flow:tell:1', '2 flow:go:1', '2 flow:tell:2', '2 flow:go:2', '2 flow:rest:2']);
  expect(s2.f.slice(2).filter(n => n !== 1).length, '線の印は 1 本').toBeLessThanOrEqual(1);
  // 灯の下では、写しは立っていられない
  await until(() => window.__vb.st().kind === 'mirror' && window.__vb.st().step === 'tell');
  await page.evaluate(() => window.__vb.lamp());
  await until(() => window.__vb.st().clones === 0);
  expect((await page.evaluate(() => window.__vb.st())).kind).toBe('mirror');

  // 2 → 3: 重なる
  await until(() => window.__vb.st().step !== 'sink');
  const p3 = await page.evaluate(() => { window.__vb.hit(1e6); return window.__vb.hit(1e6); });
  expect(p3.dead).toBe(false);
  await until(() => window.__vb.log.steps.some(k => k.startsWith('3 chain:tell:2'))); await shot('chain');
  await until(() => window.__vb.log.steps.includes('3 chain:rest:3'));
  await until(() => window.__vb.log.echoes.flat().length >= 2); await shot('replay');
  await until(() => window.__vb.log.echoes.flat().length >= 3);
  const s3 = await page.evaluate(() => ({ e: window.__vb.log.echoes.flat().slice(0, 3), s: window.__vb.log.spots }));
  expect(s3.e, '残響は叩いた 3 か所を同じ順になぞる').toEqual(s3.s);
  expect((await page.evaluate(() => window.__vb.hit(1e6))).dead).toBe(true);
  // 隙は次の段階へ持ち越さない(持ち越すと、段階 2・3 が 1 秒足らずで終わる)
  expect((await page.evaluate(() => window.__vb.log.carry)).filter(c => c[0] > 1)).toEqual([[2, 0], [3, 0]]);
  expect(errors).toEqual([]);
});
