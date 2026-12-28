// @ts-check
/* ENEMY-REBUILD-001: 森の洋館の敵の作り直した姿(core/foe-figures.js)。見た目だけで、当たり・AI・数値は変えない。
 *   ・通常プレイで 5 種が新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・当たりの半径・数値・攻撃の状態は今までと同じ。GLB が読めない時は今までの姿のまま遊べる */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__ff = {
  put(){ window.__ff.list = ['servant', 'maid', 'hound', 'warden', 'butler'].map((k, i)=>{
      const p = state.pos.clone(); p.x += (i - 2) * 1.4; p.z -= 3;
      const e = buildEnemy(p, mansionEnemyVariant(k, {hp:100, atk:1, xp:0})); e.stunT = 1e6; enemies.push(e); return e; });
    return window.__ff.list.map(e=> [e.mob.mansionKind, +e.hitRadius.toFixed(3), e.hpMax, e.atk, +e.speed.toFixed(3), e.postureMax, e.group.scale.y]); },
  worn(){ return window.__ff.list.map(e=> !!e.figure); },
  look(){ return window.__ff.list.map(e=>{ let n = 0, skin = 0; e.group.traverse(o=>{ if(o.isMesh && o.material.visible) n++; if(o.isSkinnedMesh) skin++; });
      return {n, skin, body: e.body.material.visible, xray: e.xrayShells.length, proxy: e.figure && e.figure.proxy.visible}; }); },
  feet(i, v){ const e = window.__ff.list[i], F = e.figure, p = new THREE.Vector3(), at = ()=> F.legs.map(l=> F.rig.at(l.ankle).b.getWorldPosition(p).clone());
    e.group.rotation.set(0, 0, 0); let sum = 0, n = 0, prev = null; const each = [];
    for(let s = 0; s < 8; s++){ F.phase = s / 8; prev = null; const s0 = sum, n0 = n;   // 歩き出しの位相は 1 体ごとに違うので、8 通りを必ず通して平均を見る
    for(let f = 0; f < 150; f++){ e.group.position.z += v / 60; updateMobAnim(e, 1/60); e.group.updateMatrixWorld(true); const now = at();
      if(prev && f > 30) now.forEach((q, j)=>{ if(F.legs[j].up < 0.004){ sum += Math.hypot(q.x - prev[j].x, q.z - prev[j].z) * 60; n++; } }); prev = now; }
    each.push((sum - s0) / (n - n0)); }
    return {each, slip: sum / n, low: Math.min(...prev.map(q=> q.y))}; },
  flash(i){ const e = window.__ff.list[i], m = e.figure.fig.material; e.body.material.color.set(0xffffff); updateMobAnim(e, 1/60); const on = m.emissiveIntensity;
    e.body.material.color.set(e.baseColor); e.hlOn = false; updateMobAnim(e, 1/60); return [on, m.emissiveIntensity]; },
  stale(){ const e = window.__ff.list[0], m = e.figure.fig.material; e.hlOn = false; e.body.material.color.set(0xffffff); for(let i = 0; i < 24; i++) updateMobAnim(e, 1/60);
    const lit = m.emissiveIntensity; e.body.material.color.set(e.baseColor); updateMobAnim(e, 1/60); return lit; },
  fade(){ const e = window.__ff.list[3], m = e.figure.fig.material, out = []; for(const a of [0.4, 1]){ setEnemyOpacity(e, a); updateMobAnim(e, 1/60); out.push([m.transparent, +m.opacity.toFixed(2)]); } return out; },
  reach(){ const e = window.__ff.list[0], F = e.figure, h = F.rig.at('handL').b, p = new THREE.Vector3(); e.group.rotation.set(0, 0, 0); let far = 0;
    const run = (st, sec)=>{ e.servantState = st; e.servantAttack = 'sweep'; for(let t = sec; t > 0; t -= 1/60){ e.servantT = t; updateMobAnim(e, 1/60); e.group.updateMatrixWorld(true); h.getWorldPosition(p); far = Math.max(far, p.z - e.group.position.z); } };
    run('windup', 0.84); const back = far; run('strike', 0.22); e.servantState = 'idle'; return [back, far]; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (r.url().includes('manor_foes')) asked.push(r.url()); });
  if (block) await page.route('**/manor_foes.glb*', r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(() => window.__ff.put()), asked };
}

test('通常プレイ: 5 種が新しい姿になり、当たり・数値は今までと同じ。足は滑らず、被弾の白と影腕の振りが出る', async ({ page, browser }) => {
  test.setTimeout(120_000);   // ゲームを 2 回起動して比べる
  const neu = await enter(page, '');
  await expect.poll(() => page.evaluate(() => window.__ff.worn()), { timeout: 30000 }).toEqual([true, true, true, true, true]);
  for (const l of await page.evaluate(() => window.__ff.look())) { expect(l.skin).toBeGreaterThanOrEqual(3); expect(l.body).toBe(false); expect(l.xray).toBe(1); expect(l.proxy).toBe(false); }
  for (const [i, v] of [[0, 1.6], [2, 5], [3, 1.2]]) { const f = await page.evaluate(([i, v]) => window.__ff.feet(i, v), [i, v]); expect(f.slip, String(i)).toBeLessThan(0.45); expect(f.low).toBeGreaterThan(-0.05); }
  const fl = await page.evaluate(() => window.__ff.flash(0));
  expect(fl[0]).toBeGreaterThan(0.4); expect(fl[1]).toBe(0);
  expect(await page.evaluate(() => window.__ff.stale()), '倒された時の白が残っても光り続けない').toBe(0);
  expect(await page.evaluate(() => window.__ff.fade()), '影移りで透け、戻れば不透明の描き方に戻る').toEqual([[true, 0.4], [false, 1]]);
  const r = await page.evaluate(() => window.__ff.reach());
  expect(r[1]).toBeGreaterThan(1.0); expect(r[1]).toBeGreaterThan(r[0] + 0.3);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  expect(old.asked).toEqual([]);
  await p2.context().close();
});

test('?dev=1&foe=old は以前の姿: GLB を読まない', async ({ page }) => {
  const r = await enter(page, '&foe=old');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__ff.worn())).toEqual([false, false, false, false, false]);
  expect(r.asked).toEqual([]);
  expect((await page.evaluate(() => window.__ff.look()))[0].body).toBe(true);
});

test('GLB が読めない時は今までの姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => page.evaluate(() => window.__ff.list.every(e => e.figure === null)), { timeout: 20000 }).toBe(true);
  expect((await page.evaluate(() => window.__ff.look()))[0].body).toBe(true);
});
