// @ts-check
/* ENEMY-REBUILD-001: 館の主と、その影の作り直した姿(render/lord-figure.js)。見た目だけで、当たり・AI・数値・時間は変えない。
 *   ・通常プレイで新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・分離中は主が離れた場所に残り、影が敵の位置にいる。倒れる時・GLB が読めない時も止まらない */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode, watchErrors } from './helpers.js';

const PROBE = `
;window.__lf = {
  put(){ const p = state.pos.clone(); p.z -= 7; const e = buildBoss(p, {}); e.stunT = 1e6; e.triggered = true; enemies.push(e); window.__lf.e = e;
    return [e.hitRadius, e.solidR, e.atkReach, e.hpMax, e.atk, +e.speed.toFixed(3), e.postureMax, e.group.scale.y]; },
  worn(){ return window.__lf.e.figure === undefined ? null : !!window.__lf.e.figure; },
  seen(){ const e = window.__lf.e; let skin = 0, old = 0; e.group.traverse(o=>{ if(o.isSkinnedMesh) skin++; else if(o.isMesh && o.material.visible && !o.userData.foeFigure) old++; });
    return {skin, old, body: e.body.material.visible, gem: !!e.parts.caneGem.parent, cane: e.figure ? e.figure.cane.mesh.isMesh : null}; },
  tick(n, f){ const e = window.__lf.e; for(let i = 0; i < n; i++){ if(f) f(i / n); updateBossAnim(e, 1/60); lordPinBody(e, e.parts); if(e.figure) poseFoeFigure(e, 1/60); } e.group.updateMatrixWorld(true); },
  hand(w){ const e = window.__lf.e, p = new THREE.Vector3(); return e.figure[w === 'cane' ? 'L' : 'S'].rig.at('handR').b.getWorldPosition(p).y; },
  cane(){ const e = window.__lf.e, L = window.__lf; e.lordState = 'idle'; L.tick(60); const rest = L.hand('cane'), p = lordAttackPlan('cane'); e.lordAttack = 'cane';
    e.lordState = 'windup'; L.tick(Math.round(p.telegraph * 60), k=>{ e.lordT = p.telegraph * (1 - k); }); const up = L.hand('cane');
    e.lordState = 'strike'; L.tick(Math.round(p.active * 60), k=>{ e.lordT = p.active * (1 - k); }); const hit = L.hand('cane'); e.lordState = 'idle'; e.lordAttack = null; return {rest, up, hit}; },
  feet(){ const e = window.__lf.e, F = e.figure.L, p = new THREE.Vector3(), at = ()=> F.legs.map(l=> F.rig.at(l.ankle).b.getWorldPosition(p).clone()); let sum = 0, n = 0, prev = null;
    e.lordState = 'idle'; for(let f = 0; f < 150; f++){ e.group.position.z += 2 / 60; window.__lf.tick(1); const now = at();
      if(prev && f > 30) now.forEach((q, j)=>{ if(F.legs[j].up < 0.004){ sum += Math.hypot(q.x - prev[j].x, q.z - prev[j].z) * 60; n++; } }); prev = now; } return sum / n; },
  split(){ const e = window.__lf.e, a = new THREE.Vector3(), b = new THREE.Vector3(); e.phase = 2; e.hp = e.hpMax * 0.6; e.lordState = 'idle'; e.lordAnchor = e.group.position.clone(); e.group.position.x += 4;
    window.__lf.tick(60); e.figure.L.root.getWorldPosition(a); e.figure.S.root.getWorldPosition(b); return {lord: a.distanceTo(e.lordAnchor), shade: Math.hypot(b.x - e.group.position.x, b.z - e.group.position.z)}; },
  flash(){ const e = window.__lf.e, m = e.figure.L.fig.material; e.hlOn = false; e.body.material.color.set(e.baseColor); window.__lf.tick(1); const rest = m.emissiveIntensity; e.body.material.color.set(0xffffff); window.__lf.tick(1); const on = m.emissiveIntensity;
    window.__lf.tick(24); const late = m.emissiveIntensity; e.body.material.color.set(e.baseColor); return {rest, on, late}; },
  down(){ const e = window.__lf.e, m = e.figure.L.fig.material; e.knockedDown = true; e.body.material.color.set(0xffffff); updateMobAnim(e, 1/60); const on = m.emissiveIntensity; for(let i = 0; i < 24; i++) updateMobAnim(e, 1/60);
    const late = m.emissiveIntensity; e.body.material.color.set(e.baseColor); updateMobAnim(e, 0); poseFoeFigure(e, 0); updateMobAnim(e, 1/60); e.knockedDown = false; return {on, late, ok: Number.isFinite(e.figure.phase) && Number.isFinite(e.figure.vx)}; },
  fall(){ const e = window.__lf.e; startDeathFall(e, new THREE.Vector3(0, 0, 1)); return e.dying && e.parts.lord.position.length() === 0; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (r.url().includes('manor_lord')) asked.push(r.url()); });
  if (block) await page.route('**/manor_lord.glb*', r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(() => /** @type {any} */ (window).__lf.put()), asked };
}
const lf = (page, name) => page.evaluate(n => /** @type {any} */ (window).__lf[n](), name);

test('主と影が新しい姿。当たり・数値は今までと同じで、杖の振り・分離・被弾・転倒が動く', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const neu = await enter(page, '');
  await expect.poll(() => lf(page, 'worn'), { timeout: 30000 }).toBe(true);
  const s = await lf(page, 'seen');
  expect(s.skin).toBeGreaterThanOrEqual(4); expect(s.body).toBe(false); expect(s.gem).toBe(true); expect(s.cane).toBe(true);
  expect(s.old, '残る今までの部品は足元の影と杖の石だけ').toBeLessThanOrEqual(3);
  const c = await lf(page, 'cane');
  expect(c.up).toBeGreaterThan(c.rest + 0.9); expect(c.hit).toBeLessThan(c.up - 0.9);
  expect(await lf(page, 'feet')).toBeLessThan(0.3);
  const f = await lf(page, 'flash');
  expect(f.on).toBeGreaterThan(f.rest + 1); expect(f.late).toBeCloseTo(f.rest, 3);
  const d = await lf(page, 'down');
  expect(d.on, 'ダウン中も被弾で光る').toBeGreaterThan(f.rest + 1); expect(d.late).toBeCloseTo(f.rest, 3); expect(d.ok, '時間が 0 のコマで壊れない').toBe(true);
  const p = await lf(page, 'split');
  expect(p.lord, '主は離れた場所に留まる').toBeLessThan(0.05); expect(p.shade, '影は敵の位置').toBeLessThan(0.15);
  expect(await lf(page, 'fall')).toBe(true);
  await page.waitForTimeout(1500);
  expect(errors, errors.join('\n')).toEqual([]);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  await expect.poll(() => lf(p2, 'worn'), { timeout: 30000 }).toBe(false);   // 決まるのは次に描くコマ。裏で前のページも描いているので、遅い環境では 5 秒を超える
  expect((await lf(p2, 'seen')).body).toBe(true);
  expect(old.asked).toEqual([]);
  await p2.context().close();
});

test('GLB が読めない時は以前の姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => lf(page, 'worn'), { timeout: 20000 }).toBe(false);
  expect((await lf(page, 'seen')).body).toBe(true);
});
