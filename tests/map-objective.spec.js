// @ts-check
/* MCI-1: 洋館の封鎖扉と階段は、進行条件の台帳(core/map-objective.js)で開く。
 * 以前の判定(部屋の敵が全滅したか)を横で計算し、1体倒すごとに一致することを確かめる。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__mo = {
  ready(){ return !!state.started && !state.dialogueActive && enemies.some(e=> e.roomTag === 'manorHall'); },
  foes(tag){ return enemies.filter(e=> e.roomTag === tag); },
  look(tag){
    updateSealedRooms();
    const p = mapObjectives.progress(tag), old = this.foes(tag);
    return {done:p.done, need:p.need, complete:p.complete, oldDone:old.filter(e=> e.dead).length, oldComplete:isRoomCleared(tag),
            sealed:doors.filter(d=> d.clearTag === tag).map(d=> !!d.sealed), gate:isGateEnemyDead(tag)};
  },
  enter(x, z){ state.debugMode = true; state.pos.set(x, 0, z); },
  kill(tag){ const e = this.foes(tag).find(f=> !f.dead); finishEnemyDeath(e, false, state.pos); finishEnemyDeath(e, true, state.pos); },
  drop(tag){ const e = this.foes(tag).find(f=> !f.dead); scene.remove(e.group); enemies.splice(enemies.indexOf(e), 1); return enemies.length; },
  count(){ return enemies.length; },
  reset(){ resetDungeon(); },
};`;

test('洋館: 台帳の数が以前の判定と毎回一致し、全滅で扉と階段が開き、やり直すと 0 に戻る', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  await page.waitForFunction(() => /** @type {any} */ (window).__mo?.ready(), null, { timeout: 60_000 });
  // 1 回の evaluate で最後まで進める(ゲームの更新と混ざらない)
  const r = await page.evaluate(() => {
    const m = /** @type {any} */ (window).__mo, out = {};
    for(const [tag, x, z] of [['manorHall', 0, -80], ['manorDeep', 140, 100]]){
      m.enter(x, z);
      const steps = [m.look(tag)];
      const before = m.count(); m.drop(tag); const missing = m.look(tag); const after = m.count();   // 倒されずに消えた敵は戻る
      for(let i = 0; i < 4; i++){ m.kill(tag); steps.push(m.look(tag)); }
      out[tag] = { steps, missing, back: after === before };
    }
    m.enter(0, -60); m.reset();
    out.again = ['manorHall', 'manorDeep'].map(t => m.look(t));
    return out;
  });
  for(const tag of ['manorHall', 'manorDeep']){
    const { steps, missing, back } = r[tag];
    expect(steps.map(s => s.done), tag).toEqual([0, 1, 2, 3, 4]);
    for(const s of steps){
      expect(s.done).toBe(s.oldDone); expect(s.complete).toBe(s.oldComplete); expect(s.gate).toBe(s.complete);
      expect(s.sealed.every(v => v === !s.complete), `${tag} ${s.done}/${s.need}`).toBe(true);
    }
    expect(missing.done).toBe(0); expect(back).toBe(true);
  }
  for(const s of r.again) expect(s).toMatchObject({ done: 0, complete: false, gate: false, oldDone: 0 });
  expect(errors).toEqual([]);
});

/* MCI-2: 灯った火・HUD の数・台帳が同じ数を指し、扉は最後の光が届いてから開く */
const LOOK = `
;window.__sd = {
  run(tag, x, z){
    state.debugMode = true; state.pos.set(x, 0, z); updateDoors(1/60);
    const d = sealDevices.find(q=> q.id === tag), chip = document.getElementById('objective-chip');
    const snap = ()=> ({lit:d.dev.lit(), done:mapObjectives.progress(tag).done, chip:chip.classList.contains('show') ? chip.textContent : '', sealed:doors.filter(q=> q.clearTag === tag).some(q=> q.sealed)});
    const out = [snap()];
    for(let i = 0; i < 4; i++){
      const e = enemies.find(q=> q.roomTag === tag && !q.dead); finishEnemyDeath(e, false, state.pos);
      updateDoors(1/60); const early = snap();
      for(let k = 0; k < 60; k++){ state.pos.set(x, 0, z); updateDoors(1/60); }
      out.push({...snap(), early});
    }
    return out;
  },
};`;
test('洋館の装置: 火の数・HUD・台帳が一致し、最後の光が届いてから扉が開く', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE + LOOK });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  await page.waitForFunction(() => /** @type {any} */ (window).__mo?.ready(), null, { timeout: 60_000 });
  for(const [tag, x, z] of [['manorHall', 0, -80], ['manorDeep', 140, 100]]){
    const r = await page.evaluate(a => /** @type {any} */ (window).__sd.run(...a), [tag, x, z]);
    expect(r[0]).toMatchObject({ lit: 0, done: 0, chip: '◇◇◇◇ 0 / 4', sealed: true });
    for(let i = 1; i <= 4; i++){
      expect(r[i].early).toMatchObject({ lit: i - 1, done: i, sealed: true });   // 光はまだ飛んでいる
      expect(r[i]).toMatchObject({ lit: i, done: i, sealed: i < 4, chip: '◆'.repeat(i) + '◇'.repeat(4 - i) + ` ${i} / 4` });
    }
  }
  expect(errors).toEqual([]);
});
