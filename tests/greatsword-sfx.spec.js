// @ts-check
/* GXR-008-4(DEC-085): 大剣の音。
   1. 本物の音の経路で書き出して測る: iPhone 本体で聞こえる帯域、芯の時刻、大勢に当たった時の大きさ
   2. 本物の入力で、振り・命中・崩しの音がこの順と間で鳴る */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test('大剣の音: 小さいスピーカーの帯域で命中が聞こえ、大勢に当たっても割れない', async ({ page }) => {
  await openGame(page);
  const r = await page.evaluate(async () => {
    const st = (await import(/* @vite-ignore */ '/src/core/state.js')).state, vol = st.sfxVolume, Real = window.AudioContext;
    let id = 0;
    const run = async (name, arg, n = 1) => {
      const off = new OfflineAudioContext(1, 66150, 44100); window.AudioContext = /** @type {any} */ (function () { return off; });
      st.sfxVolume = 1;
      const m = await import(/* @vite-ignore */ '/src/audio/audio.js?gs=' + (id++)); m.initAudio();
      for (let i = 0; i < n; i++) m.sfx(name, arg);
      const b = await off.startRendering();
      // 350Hz より下を切った音 = 本体のスピーカーで聞こえる分
      const hp = new OfflineAudioContext(1, 66150, 44100), s = hp.createBufferSource(), f = hp.createBiquadFilter();
      s.buffer = b; f.type = 'highpass'; f.frequency.value = 350; s.connect(f); f.connect(hp.destination); s.start();
      const small = (await hp.startRendering()).getChannelData(0), x = b.getChannelData(0);
      let peak = 0, at = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak) { peak = Math.abs(x[i]); at = i / 44100; }
      let best = 0; for (let i = 0; i + 2205 < small.length; i += 441) { let e = 0; for (let k = 0; k < 2205; k++) e += small[i + k] ** 2; best = Math.max(best, e / 2205); }
      return { peak, at, small: 10 * Math.log10(best) };
    };
    const hit = (blow, touch = 'cleave') => ({ weight: 1, material: 'flesh', touch, blow });
    try {
      return { s1: await run('gsSwing1'), s3: await run('gsSwing3'), brk: await run('gsBreak'), hit: await run('hit', hit(null)), slash: await run('hit', hit(null, 'slash')),
        fin: await run('bigHit', hit('finish')), hb: await run('bigHit', hit('break')), ten: await run('bigHit', hit('finish'), 10), rel: await run('sealRelease'), flame: await run('sealFlame', 1) };
    } finally { window.AudioContext = Real; st.sfxVolume = vol; }
  });
  test.info().annotations.push({ type: 'sfx', description: JSON.stringify(r) });
  const why = JSON.stringify(r);
  expect(r.hit.small, why).toBeGreaterThan(r.slash.small + 8);
  expect(r.fin.small, why).toBeGreaterThan(r.hit.small + 1.5); expect(r.hb.small, why).toBeGreaterThan(r.hit.small + 1.5);
  expect(Math.abs(r.s3.at - 0.19), why).toBeLessThan(0.05); expect(Math.abs(r.brk.at - 0.29), why).toBeLessThan(0.05);
  for (const v of Object.values(r)) { expect(v.peak, why).toBeGreaterThan(0.05); expect(v.peak, why).toBeLessThan(0.95); }
});

test('剣士: 振りの音 → 命中の音。崩しは専用の振りと命中', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/src/audio/audio.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 }), src = await res.text(), head = 'function sfx(name, arg, at = sfxHere){';
    if (!src.includes(head)) throw new Error('sfx の形が変わった');
    await route.fulfill({ response: res, body: src.replace(head, head + ' (window.__sfx = window.__sfx || []).push({name, blow: arg && arg.blow, touch: arg && arg.touch, t: window.__clock || 0});') });
  });
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + `
;window.__gs = {
  ready(){ return !!state.started && !state.dialogueActive && !!combatVfx; },
  run(){
    const D = 1/120; enemies.forEach(e=>{ e.dormant = true; });
    const step = s => { for(let t = 0; t < s; t += D){ window.__clock += D; updateHoldInputs(D); updatePlayer(D); } };
    window.__clock = 0; attackInputUp(); step(2); state.facing = 0; armWeaponNow(state.weapon);
    const en = buildEnemy(new THREE.Vector3(state.pos.x, state.pos.y, state.pos.z + 2), Object.assign({}, ROAD2_FOES.roadEater, {hp:90000, atk:0})); en.speed = 0; enemies.push(en);
    const take = f => { window.__sfx = []; const t0 = window.__clock; f(); return window.__sfx.filter(s=> /^gs|^hit$|^bigHit$/.test(s.name)).map(s=> ({...s, t: s.t - t0})); };
    const press = () => { attackInputDown(); attackInputUp(); };
    const one = take(()=>{ press(); step(0.35); });
    while(!breakOpen(state.breakT) && state.breakT > 0) step(D);
    const brk = take(()=>{ press(); step(0.6); });
    en.dead = true; enemies.splice(enemies.indexOf(en), 1); scene.remove(en.group);
    return {one, brk};
  },
};` });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__gs.ready());
  }, { timeout: 60_000 }).toBe(true);
  const r = await page.evaluate(() => /** @type {any} */ (window).__gs.run()), why = JSON.stringify(r);
  test.info().annotations.push({ type: 'cues', description: why });
  expect(r.one.map(s => s.name), why).toEqual(['gsSwing1', 'hit']);
  expect(r.one[1], why).toMatchObject({ touch: 'cleave', blow: null });
  expect(Math.abs(r.one[1].t - r.one[0].t - 0.10), why).toBeLessThan(0.03);   // 振りの芯(0.10 秒後)と命中がそろう
  expect(r.brk.map(s => s.name.replace('bigHit', 'hit')), why).toEqual(['gsBreak', 'hit']);
  expect(r.brk[1].blow, why).toBe('break');
  expect(Math.abs(r.brk[1].t - r.brk[0].t - 0.27), why).toBeLessThan(0.03);
  expect(errors).toEqual([]);
});
