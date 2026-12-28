// @ts-check
/* GXR-002-5 / DEC-078: 敵はまとまって出て、一体が気づけば仲間も気づき、攻撃は順番に来る。
 * 本物の updateEnemies を固定の刻みで進めて測る(実時間の揺れを受けない)。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__fg = {
  ready(){ return !!state.started && !state.dialogueActive && enemies.length > 0; },
  // 敵の出る場所: 壁に埋まっていないか、仲間との距離
  spots(tags){
    return tags.map(tag=>{
      const g = enemies.filter(e=> e.roomTag === tag && !e.isBoss);
      return {tag, n:g.length, foes:g.map(e=>{
        const b = e.basePos.clone(), a = b.clone(); resolveWallCollisions(a);
        return {push:+Math.hypot(a.x-b.x, a.z-b.z).toFixed(3),
                near:+Math.min(...g.filter(o=> o!==e).map(o=> Math.hypot(o.basePos.x-b.x, o.basePos.z-b.z))).toFixed(1)};
      })};
    });
  },
  spawnShip(){ ['gsHold','gsQuarters','gsMess','xMess','xHold','xAnte'].forEach(t=> gsSpawnRoom(t)); },
  // その部屋の敵だけで戦う。プレイヤーは立ち止まったまま
  fight(tag, x, z, sec, extra){
    const all = enemies, keep = state.pos.clone();
    enemies = all.filter(e=> e.roomTag === tag);
    if(extra) enemies = enemies.concat(extra.map(d=>{ const e = buildEnemy(new THREE.Vector3(x + d[0], 0, z + d[1]), mansionEnemyVariant(d[2], {hp:5000, atk:0})); e.testExtra = true; return e; }));
    state.pos.set(x, 0, z); state.debugMode = true; state.invulnerable = false;
    const lane = e=> ['fire','kite','turret','abyss'].includes(e.atkType) ? 'ranged' : e.strongMob ? 'strong' : 'melee';
    const busy = e=> ['telegraph','dash'].includes(e.chargeState) || ['windup','strike'].includes(e.servantState) || !!e.fireCharging || ['phaseOut','phaseIn','lunge'].includes(e.ghostState);
    const max = {melee:0, strong:0, ranged:0}, starts = enemies.map(()=> 0), was = enemies.map(()=> false);
    let first = -1, allAt = -1, gap = 0, last = 0;
    for(let i = 0; i < sec*60; i++){
      state.pos.set(x, 0, z); state.hp = state.hpMax; state.paralyzed = false;
      updateEnemies(1/60);
      const n = {melee:0, strong:0, ranged:0};
      enemies.forEach((e, k)=>{ const b = busy(e); if(b) n[lane(e)]++; if(b && !was[k]){ starts[k]++; if(last) gap = Math.max(gap, (i-last)/60); last = i; } was[k] = b; });
      for(const l in max) max[l] = Math.max(max[l], n[l]);
      const on = enemies.filter(e=> e.triggered).length;
      if(on && first < 0) first = i/60;
      if(on === enemies.length && allAt < 0) allAt = i/60;
    }
    const out = {kinds:enemies.map(e=> e.meleeKind || e.atkType), max, starts, first, allAt, gap:+gap.toFixed(2),
      dist:enemies.map(e=> +Math.hypot(e.group.position.x-x, e.group.position.z-z).toFixed(1))};
    enemies.filter(e=> e.testExtra).forEach(e=> scene.remove(e.group));
    enemies = all; state.pos.copy(keep);
    return out;
  },
};`;

async function boot(page, scenario, classKey, guestKey){
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey, guestKey, scenario });
  await page.waitForFunction(() => /** @type {any} */ (window).__fg, null, { timeout: 60_000 });
}

test('洋館: 大広間の敵はまとまって出て、一体が気づくと全員が寄り、近接は一体ずつ攻撃する', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await boot(page, 'mansion', 'warrior', undefined);
  await page.waitForFunction(() => document.getElementById('canvas-wrap')?.querySelector('canvas'), null, { timeout: 60_000 });
  const spots = await page.evaluate(() => /** @type {any} */ (window).__fg.spots(['manorHall', 'manorDeep']));
  console.log(JSON.stringify(spots));
  for (const g of spots) {
    expect(g.n).toBe(4);
    for (const f of g.foes) { expect(f.push).toBe(0); expect(f.near).toBeLessThanOrEqual(8); }
  }
  const r = await page.evaluate(() => /** @type {any} */ (window).__fg.fight('manorHall', 0, -78, 30));
  console.log(JSON.stringify(r));
  expect(r.max.melee).toBe(1);
  expect(r.max.ranged).toBeLessThanOrEqual(1);
  expect(r.allAt - r.first).toBeLessThan(1);          // 仲間もすぐ気づく
  for (const s of r.starts) expect(s).toBeGreaterThanOrEqual(2);   // 全員に順番が回る
  expect(r.gap).toBeLessThan(3);                       // 棒立ちの時間を作らない

  // 近接三体 + 強敵一体: 同時の近接は強敵込みで二体まで
  const m = await page.evaluate(() => /** @type {any} */ (window).__fg.fight('none', 0, -80, 30, [[-3, -3, 'servant'], [0, -4, 'servant'], [3, -3, 'servant'], [0, 3, 'warden']]));
  console.log(JSON.stringify(m));
  expect(m.max.melee).toBe(1);
  expect(m.max.strong).toBe(1);
  for (const s of m.starts) expect(s).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('幽霊船: 部屋の敵は、壁や家具に埋まらず、まとまって出る', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await boot(page, 'ghostship', 'archer', 'mage');
  const spots = await page.evaluate(() => { const g = /** @type {any} */ (window).__fg; g.spawnShip(); return g.spots(['gsHold', 'gsQuarters', 'gsMess', 'xMess', 'xHold', 'xAnte']); });
  console.log(JSON.stringify(spots));
  for (const g of spots) for (const f of g.foes) { expect(f.push, g.tag).toBe(0); expect(f.near, g.tag).toBeLessThanOrEqual(g.tag.endsWith('Mess') ? 13 : 8); }
  expect(errors).toEqual([]);
});
