// @ts-check
/* ENEMY-REBUILD-001: 時計塔の敵 6 種と止刻の残響の作り直した姿(render/clock-figure.js)。見た目だけで、当たり・数値は変えない。
 *   ・通常プレイで新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・歯車の兵の刃は以前と同じ所を通る。番人の長針は前へ突く。足は立っている間、滑らない */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode, watchErrors } from './helpers.js';

const PROBE = `
;window.__cf = {
  put(){ const x = state.pos.x, z = state.pos.z - 4, V = window.__cf;
    V.list = ['gearSoldier', 'gearSprinter', 'gearGunner', 'timeEcho', 'echoTwin', 'clockGuardian'].map((k, i)=>{ const e = buildEnemy(new THREE.Vector3(x + (i - 3) * 1.8, 0, z), foeVariant(k, {hp:100, atk:10, strongMob: k === 'clockGuardian'})); e.stunT = 1e6; enemies.push(e); return e; });
    const b = buildBoss(new THREE.Vector3(x, 0, z - 6), {key:'towerWarden', bodyColor:0x6a5a3a, emissive:0xffb347, eyeColor:0xffe6a0, auraColor:0xd0a8ff, atkReach:2.8, hpMax:1180, atk:48, speed:2.3}); b.stunT = 1e6; if(!enemies.includes(b)) enemies.push(b); V.boss = b;
    return V.list.concat(b).map(e=> [+e.hitRadius.toFixed(3), e.hpMax, e.atk, +(e.speed || 0).toFixed(3), e.postureMax, +e.group.scale.y.toFixed(3)]); },
  worn(){ return window.__cf.list.concat(window.__cf.boss).map(e=> !!e.figure); },
  body(){ return window.__cf.list.concat(window.__cf.boss).map(e=> e.body.material.visible); },
  step(e, n){ for(let i = 0; i < n; i++) updateMobAnim(e, 1/60); e.group.updateMatrixWorld(true); },
  // 溜めと当たりの瞬間の、刃の付け根のずれ(以前の軸と)。番人は穂先の前への届き
  axes(){ const V = window.__cf, out = {}; for(const [i, a] of [[0, 'jab'], [0, 'wind'], [1, 'jab'], [1, 'spin'], [5, 'thrust']]){ const e = V.list[i], M = e.mob, F = e.figure, p = meleeAttackPlan(e.meleeKind, a); e.servantAttack = a;
    e.servantState = 'windup'; e.servantT = 0.01; V.step(e, 60); const w = V.tip(e); const d1 = M.foeBlade.getWorldPosition(new THREE.Vector3()).distanceTo(F.rig.at('blade').b.getWorldPosition(new THREE.Vector3()));
    e.servantState = 'strike'; e.servantT = 0.001; V.step(e, 40); const d2 = M.foeBlade.getWorldPosition(new THREE.Vector3()).distanceTo(F.rig.at('blade').b.getWorldPosition(new THREE.Vector3()));
    out[a + i] = { wind: +d1.toFixed(2), hit: +d2.toFixed(2), from: w, to: V.tip(e) }; e.servantState = 'idle'; } return out; },
  tip(e){ const F = e.figure, v = new THREE.Vector3(); let far = -9, low = 9; const n = F.by.get('blade'); for(const q of F.edge){ v.copy(q).applyMatrix4(n.S).applyMatrix4(e.group.matrixWorld); low = Math.min(low, v.y - enemyFloorY(e)); e.group.worldToLocal(v); far = Math.max(far, v.z * e.group.scale.z); } return [+far.toFixed(2), +low.toFixed(3)]; },
  planted(){ const V = window.__cf; return [0, 1, 2, 5].map(i=>{ const e = V.list[i]; e.servantState = 'idle'; V.step(e, 90); const a = e.figure.limbs.map(l=> l.p.clone()); let far = 0; for(let k = 0; k < 90; k++){ V.step(e, 1); e.figure.limbs.forEach((l, j)=>{ far = Math.max(far, l.p.distanceTo(a[j])); }); } return +far.toFixed(3); }); },
  echo(){ const V = window.__cf, e = V.list[4], F = e.figure, m = F.fig.material; e.echoState = 'drift'; foeSetOpacity(e, 1); V.step(e, 30); const full = m.opacity; e.echoState = 'fade'; foeSetOpacity(e, 0.1); V.step(e, 5); const faint = m.opacity; const lit = F.eyes.visible;
    e.echoState = 'drift'; foeSetOpacity(e, 1); V.step(e, 5); return { full, faint, lit, back: m.opacity, twin: F.shade.group.parent === e.group || !!F.shade.group.parent }; },
  // 後から着る場面: 別の階にいる敵は描かない層のまま。番人の振り子は着た直後も暴れない。分身を倒すと、もう一人も消える
  late(){ const V = window.__cf, out = {};
    const q = buildEnemy(new THREE.Vector3(state.pos.x + 3, 0, 40), foeVariant('clockGuardian', {hp:100, atk:10, strongMob:true})); q.stunT = 1e6; q.offFloor = true; wearFoeFigure(q);
    let on = 0; q.group.traverse(o=>{ if(o.isMesh && o.layers.isEnabled(0)) on++; }); out.drawn = on; q.offFloor = false; let far = 0; for(let i = 0; i < 40; i++){ updateMobAnim(q, 1/60); far = Math.max(far, Math.abs(q.figure.swing)); } out.swing = far < 0.4;
    q.group.parent && q.group.parent.remove(q.group); const at = enemies.indexOf(q); if(at >= 0) enemies.splice(at, 1);
    const e = V.list[4], s0 = e.group.scale.clone(); e.echoState = 'drift'; V.step(e, 5); const seen = e.mob.foeTwinShade.visible; e.dieBaseY = e.group.position.y; foeDeathPose(e, 0.5); out.twin = [seen, e.mob.foeTwinShade.visible]; e.group.scale.copy(s0); return out; },
  warden(){ const b = window.__cf.boss, F = b.figure, run = n=>{ for(let i = 0; i < n; i++){ updateBossAnim(b, 1/60); poseFoeFigure(b, 1/60); } b.group.updateMatrixWorld(true); }, out = {};
    run(30); out.eye1 = F.eye.g.visible; b.phase = 2; applyBossPhaseVisual(b, 2); run(90); out.eye2 = F.eye.g.visible; out.balls = b.group.children.filter(o=> o.isMesh && o.visible && o.geometry.type === 'SphereGeometry' && Math.abs(o.position.y - 4.2) < 0.01).length;
    b.phase = 3; applyBossPhaseVisual(b, 3); run(5); b.atkWindup = true; b.atkWindupDur = 0.4; b.atkWindupT = 0.05; b.atkFacing = new THREE.Vector3(0, 0, 1); run(30); b.atkWindup = false; b.postAtkRecoveryT = 0.4; run(20); b.postAtkRecoveryT = 0; run(30);
    out.finite = F.rig.order.every(r=> [...r.b.matrixWorld.elements].every(Number.isFinite)); return out; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (/clock_(foes|warden)/.test(r.url())) asked.push(r.url()); });
  if (block) await page.route(/clock_(foes|warden)\.glb/, r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(() => /** @type {any} */ (window).__cf.put()), asked };
}
const cf = (page, name) => page.evaluate(n => /** @type {any} */ (window).__cf[n](), name);
const all = v => Array(7).fill(v);

test('時計塔の敵と止刻の残響が新しい姿。当たり・数値は今までと同じで、刃と足の位置が合う', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const neu = await enter(page, '');
  await expect.poll(() => cf(page, 'worn'), { timeout: 30000 }).toEqual(all(true));
  expect(await cf(page, 'body')).toEqual(all(false));
  const axes = await cf(page, 'axes'), seen = JSON.stringify(axes);
  for (const k of ['jab0', 'wind0', 'jab1']) { expect(axes[k].wind, `溜めの刃は以前の軸のそば ${seen}`).toBeLessThan(0.75); expect(axes[k].hit, `当たりの刃 ${seen}`).toBeLessThan(0.75); }
  for (const k in axes) expect(axes[k].to[1], `刃は床に入らない ${seen}`).toBeGreaterThan(-0.06);
  expect(axes.thrust5.to[0], `長針は突きの間合いまで届く ${seen}`).toBeGreaterThan(3.0); expect(axes.thrust5.to[0]).toBeLessThan(4.6);
  expect(axes.thrust5.to[0] - axes.thrust5.from[0], '引いてから突き出す').toBeGreaterThan(0.8);
  for (const d of await cf(page, 'planted')) expect(d, '止まっている間は足が滑らない').toBeLessThan(0.02);
  const e = await cf(page, 'echo');
  expect(e.full).toBeGreaterThan(0.7); expect(e.faint).toBeLessThan(0.2); expect(e.lit).toBe(false); expect(e.back).toBeCloseTo(e.full, 2); expect(e.twin).toBe(true);
  expect(await cf(page, 'warden')).toEqual({ eye1: false, eye2: true, balls: 0, finite: true });
  expect(await cf(page, 'late')).toEqual({ drawn: 0, swing: true, twin: [true, false] });
  await page.waitForTimeout(800);
  expect(errors, errors.join('\n')).toEqual([]);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  expect(await cf(p2, 'worn')).toEqual(all(false));
  expect(old.asked, '以前の姿では読まない').toEqual([]);
  await p2.context().close();
});

test('GLB が読めない時は以前の姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__cf.list.concat(/** @type {any} */ (window).__cf.boss).every(e => e.figure === null)), { timeout: 20000 }).toBe(true);
  expect(await cf(page, 'body')).toEqual(all(true));
});
