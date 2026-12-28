// @ts-check
/* ENEMY-REBUILD-001: 宵待ちの村の敵 5 種と、ボス「村の残響」・その分身の作り直した姿(render/village-figure.js・echo-figure.js)。見た目だけで、当たり・数値は変えない。
 *   ・通常プレイで新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・分身は本体の材質を使う(姿で本体が分からない)。GLB が読めない時は以前の姿のまま */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode, watchErrors } from './helpers.js';

const PROBE = `
;window.__vf = {
  put(){ const x = state.pos.x, z = state.pos.z - 4, V = window.__vf;
    V.list = [buildDuskMirrorShade, buildDuskCopyShade, buildDuskFisher, buildDuskFoam, buildDuskWardenEcho].map((f, i)=>{ const e = f(x + (i - 2) * 1.6, z); if(!e.group.parent) scene.add(e.group); e.stunT = 1e6; if(!enemies.includes(e)) enemies.push(e); return e; });
    const b = buildBoss(new THREE.Vector3(x, 0, z - 4), {key:'duskEcho', bodyColor:0xa39278, emissive:0x2f3c44, eyeColor:0xffe0a0, auraColor:0x7fb0c4}); b.stunT = 1e6; if(!enemies.includes(b)) enemies.push(b); V.boss = b;
    return V.list.concat(b).map(e=> [+e.hitRadius.toFixed(3), e.hpMax, e.atk, +e.speed.toFixed(3), e.postureMax, e.group.scale.y]); },
  worn(){ return window.__vf.list.concat(window.__vf.boss).map(e=> !!e.figure); },
  body(){ return window.__vf.boss.body.material.visible; },
  clone(){ const V = window.__vf, b = V.boss; spawnBossMirrorClone(b, 1); const c = V.c = (b.mirrorClones || []).slice(-1)[0]; if(!c) return null; foeVisualPass(); for(let i = 0; i < 30; i++){ updateBossAnim(b, 1/60); updateMobAnim(c, 1/60); }
    const F = c.figure; if(!F) return {figure: false}; const at = (G, n)=> G.rig.at(n).b.getWorldPosition(new THREE.Vector3()).sub(G.root.getWorldPosition(new THREE.Vector3()));
    let skin = 0; c.group.traverse(o=>{ if(o.isSkinnedMesh) skin++; });
    let cast = 0, bossCast = 0; c.group.traverse(o=>{ if(o.isMesh && o.castShadow) cast++; }); b.group.traverse(o=>{ if(o.userData.shadowProxy && o.castShadow) bossCast++; });
    return {figure: true, skin, cast, bossCast, same: F.fig.material === b.figure.fig.material, xray: !!F.B.xray.parent && F.B.xray.visible === b.figure.B.xray.visible, own: F.fig.skeleton !== b.figure.fig.skeleton, head: Math.abs(at(F.B, 'head').y - at(b.figure.B, 'head').y), ok: Number.isFinite(at(F.B, 'handR').y)}; },
  open(){ const V = window.__vf, g = V.boss.figure.fig.geometry, b = V.boss.figure.fig.skeleton.bones.map(x=> x.name), at = n=>{ const c = g.attributes.color, s = g.attributes.skinIndex, w = g.attributes.skinWeight; let best = 1; for(let i = 0; i < c.count; i++) if(b[s.getX(i)] === n && w.getX(i) > 0.95) best = Math.min(best, c.getW(i)); return best; };
    duskEchoOpenCore(V.boss); updateBossAnim(V.boss, 1/60); poseFoeFigure(V.boss, 1/60); const torso = at('spine'), head = at('head'); duskEchoCloseCore(V.boss); poseFoeFigure(V.boss, 1/60); return {torso, head, shut: at('spine')}; },
  flash(){ const e = window.__vf.boss, m = e.figure.fig.material; e.hlOn = false; e.body.material.color.set(e.baseColor); poseFoeFigure(e, 1/60); const rest = m.emissiveIntensity; e.body.material.color.set(0xffffff); poseFoeFigure(e, 1/60); const on = m.emissiveIntensity;
    for(let i = 0; i < 24; i++) poseFoeFigure(e, 1/60); const late = m.emissiveIntensity; e.body.material.color.set(e.baseColor); return {rest, on, late}; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (/village_(foes|echo)/.test(r.url())) asked.push(r.url()); });
  if (block) await page.route(/village_(foes|echo)\.glb/, r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(() => /** @type {any} */ (window).__vf.put()), asked };
}
const vf = (page, name) => page.evaluate(n => /** @type {any} */ (window).__vf[n](), name);
const all = v => Array(6).fill(v);

test('5 種とボスが新しい姿。当たり・数値は今までと同じで、分身・透け・被弾が動く', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const neu = await enter(page, '');
  await expect.poll(() => vf(page, 'worn'), { timeout: 30000 }).toEqual(all(true));
  expect(await vf(page, 'body')).toBe(false);
  const f = await vf(page, 'flash');
  expect(f.on).toBeGreaterThan(f.rest + 1); expect(f.late).toBeCloseTo(f.rest, 2);
  const o = await vf(page, 'open');
  expect(o.torso, '段階 3 は胴が透ける').toBeLessThan(0.5); expect(o.head, '頭は濃いまま').toBeGreaterThan(0.9); expect(o.shut).toBe(1);
  const c = await vf(page, 'clone');
  expect(c).toMatchObject({ figure: true, cast: 0, bossCast: 1, same: true, xray: true, own: true, ok: true }); expect(c.head, '分身も同じ背').toBeLessThan(0.25);
  await page.waitForTimeout(800);
  expect(errors, errors.join('\n')).toEqual([]);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  expect(await vf(p2, 'worn')).toEqual(all(false));
  expect(old.asked, '以前の姿では読まない').toEqual([]);
  await p2.context().close();
});

test('GLB が読めない時は以前の姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__vf.list.every(e => e.figure === null)), { timeout: 20000 }).toBe(true);
  expect(await vf(page, 'body')).toBe(true);
});
