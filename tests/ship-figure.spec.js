// @ts-check
/* ENEMY-REBUILD-001: 幽霊船の敵 6 種・水夫の残影・帰港を望む船長の作り直した姿(render/ship-figure.js)。見た目だけで、当たり・数値は変えない。
 *   ・通常プレイで新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・今までの軸を骨へ写すので、刃・拳・錨の先は以前の組み立てと同じ所に来る。異形の脚と溺死船員の拳は床に残る */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode, watchErrors } from './helpers.js';

const PROBE = `
;window.__sf = {
  put(){ const x = state.pos.x, z = state.pos.z - 4, V = window.__sf;
    V.list = [gsFoe('phantomSailor', 'deckhand'), gsFoe('phantomEcho', 'steward'), gsFoe('drownedSailor', 'deckhand'), gsFoe('anchorDrowned', 'boatswain'), gsFoe('abyssCrawler', 'lookout'), gsFoe('abyssMutant', 'lookoutB'), gsCrew('deckhand', 'summoned')]
      .map((v, i)=>{ const e = buildEnemy(new THREE.Vector3(x + (i - 3) * 1.6, 0, z), v); e.stunT = 1e6; enemies.push(e); return e; });
    const b = buildBoss(new THREE.Vector3(x, 0, z - 4), gsCaptainBossConfig()); b.stunT = 1e6; if(!enemies.includes(b)) enemies.push(b); V.boss = b;
    return V.list.concat(b).map(e=> [+e.hitRadius.toFixed(3), e.hpMax, e.atk, +(e.speed || 0).toFixed(3), e.postureMax, +e.group.scale.y.toFixed(3)]); },
  worn(){ return window.__sf.list.concat(window.__sf.boss).map(e=> !!e.figure); },
  body(){ return window.__sf.list.concat(window.__sf.boss).map(e=> e.body.material.visible); },
  // 今までの軸の原点と、写した骨の原点の差(体ごとの動きを除く)
  axes(){ return window.__sf.list.slice(0, 6).map(e=>{ const F = e.figure, st = e.mob.foeKind.startsWith('abyss') ? null : 'strike'; if(st) e.servantState = st; else e.abyssState = 'spikeHit';
    for(let i = 0; i < 60; i++) updateMobAnim(e, 1/60); e.group.updateMatrixWorld(true);
    const want = e.mob.foeBlade || e.mob.foeAnchor || e.mob.foeElbowR || e.mob.foeArms[0].el, n = e.mob.foeBlade ? 'blade' : e.mob.foeAnchor ? 'anchor' : e.mob.foeElbowR ? 'elbowR' : 'knee0';
    const at = F.rig.at(n).b.getWorldPosition(new THREE.Vector3()), old = want.getWorldPosition(new THREE.Vector3()), y0 = enemyFloorY(e);
    // 亡霊: 以前の刃は床に潜っていたので、前への届きと床からの高さで見る。異形: 突き立てた前脚の先が、体の前の床にある
    if(n === 'blade'){ const low = new THREE.Box3().setFromObject(F.blade.mesh, true).min.y - y0; e.group.worldToLocal(at); e.group.worldToLocal(old); return [+at.z.toFixed(3), +low.toFixed(3), +old.z.toFixed(3)]; }
    if(n === 'knee0'){ const l = F.limbs[0], t = l.tip.clone().applyMatrix4(l.B.inv.clone().invert()).applyMatrix4(l.B.S).applyMatrix4(e.group.matrixWorld); return [+Math.abs(t.y - y0).toFixed(3), +e.group.worldToLocal(t).z.toFixed(3)]; }
    return [+at.distanceTo(old).toFixed(3)]; }); },
  // 立ち止まっている間、床に突いた足の動いた量
  planted(){ return window.__sf.list.slice(2, 6).map(e=>{ e.servantState = e.servantState ? 'idle' : e.servantState; if(e.abyssState) e.abyssState = 'crawl'; for(let i = 0; i < 90; i++) updateMobAnim(e, 1/60);
    const F = e.figure, a = F.limbs.map(l=> l.p.clone()); let far = 0; for(let i = 0; i < 90; i++){ updateMobAnim(e, 1/60); F.limbs.forEach((l, k)=>{ far = Math.max(far, l.p.distanceTo(a[k])); }); } return +far.toFixed(3); }); },
  captain(){ const b = window.__sf.boss, F = b.figure, out = {}; const hand = ()=> F.rig.at('handR').b.getWorldPosition(new THREE.Vector3()).sub(b.group.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -b.group.rotation.y);
    const act = (key, st)=>{ const p = captainAttackPlan(key); b.capAttack = key; b.capState = st; const d = {windup: p.telegraph, strike: Math.max(0.01, p.active), recover: p.recovery}[st]; for(let i = 0; i < 30; i++){ b.capT = d * (1 - (i + 1) / 30) + 0.001; poseFoeFigure(b, 1/60); } b.group.updateMatrixWorld(true); const h = hand(); return [h.x, h.y, h.z].map(v=> +v.toFixed(2)); };
    out.wind = act('cutlass', 'windup'); out.armed = F.sword.mesh.visible && !F.hip.mesh.visible; out.hit = act('cutlass', 'strike'); b.capState = 'idle'; b.capAttack = null; for(let i = 0; i < 90; i++) poseFoeFigure(b, 1/60); out.sheathed = !F.sword.mesh.visible && F.hip.mesh.visible;
    out.finite = [...F.rig.order].every(r=> [...r.b.matrixWorld.elements].every(Number.isFinite)); return out; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (/ship_(foes|captain)/.test(r.url())) asked.push(r.url()); });
  if (block) await page.route(/ship_(foes|captain)\.glb/, r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(() => /** @type {any} */ (window).__sf.put()), asked };
}
const sf = (page, name) => page.evaluate(n => /** @type {any} */ (window).__sf[n](), name);
const all = v => Array(8).fill(v);

test('幽霊船の敵と船長が新しい姿。当たり・数値は今までと同じで、刃と足の位置が合う', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const neu = await enter(page, '');
  await expect.poll(() => sf(page, 'worn'), { timeout: 30000 }).toEqual(all(true));
  expect(await sf(page, 'body')).toEqual(all(false));
  const axes = await sf(page, 'axes');
  for (const [reach, low, was] of axes.slice(0, 2)) { expect(reach, `刃は以前と同じだけ前へ届く ${axes}`).toBeGreaterThan(was - 0.1); expect(reach).toBeLessThan(was + 0.5); expect(low, '刃は床に入らない').toBeGreaterThan(0); }
  for (const [d] of axes.slice(2, 4)) expect(d, `錨・拳は以前の軸のそば ${axes}`).toBeLessThan(0.5);
  for (const [y, z] of axes.slice(4)) { expect(y, `突き立てた前脚は床に着く ${axes}`).toBeLessThan(0.12); expect(z, '体の前').toBeGreaterThan(1.0); }
  for (const d of await sf(page, 'planted')) expect(d, '止まっている間は足が滑らない').toBeLessThan(0.02);
  const c = await sf(page, 'captain');
  expect(c).toMatchObject({ armed: true, sheathed: true, finite: true });
  expect(c.wind[0], '舶刀は右から').toBeGreaterThan(c.hit[0] + 1); expect(c.hit[2], '前へ').toBeGreaterThan(0.3);
  await page.waitForTimeout(800);
  expect(errors, errors.join('\n')).toEqual([]);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  expect(await sf(p2, 'worn')).toEqual(all(false));
  expect(old.asked, '以前の姿では読まない').toEqual([]);
  await p2.context().close();
});

test('GLB が読めない時は以前の姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__sf.list.every(e => e.figure === null)), { timeout: 20000 }).toBe(true);
  expect(await sf(page, 'body')).toEqual(all(true));
});
