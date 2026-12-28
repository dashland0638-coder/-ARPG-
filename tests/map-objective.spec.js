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
    const res = await route.fetch();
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
