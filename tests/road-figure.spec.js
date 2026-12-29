// @ts-check
/* ENEMY-REBUILD-001: 道の敵 13 種と高原の大角の作り直した姿(render/road-figure.js)。見た目だけで、当たり・数値は変えない。
 *   ・通常プレイで新しい姿(2026-12-27 採用)。?dev=1&foe=old は以前の姿で、GLB も読まない
 *   ・足は立っている間、滑らない。溜めで姿が変わる。盾は崩れると垂れる
 *   ・眠っている古き守り手の石像と、倒した後の高原の大角も同じ姿 */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode, watchErrors } from './helpers.js';

const KINDS = ['roadEater', 'moorBeast', 'beast', 'bigBeast', 'rockFang', 'spitBeast', 'spitter', 'waterMob', 'creeper', 'greatEel', 'warden', 'mossStone', 'oldGuardian', 'bigHorn'];
const PROBE = `
;const ROADK = ['roadEater', 'moorBeast', 'beast', 'bigBeast', 'rockFang', 'spitBeast', 'spitter', 'waterMob', 'creeper', 'greatEel', 'warden', 'mossStone', 'oldGuardian'];
window.__rf = {
  put(ks){ const x = state.pos.x, z = state.pos.z - 4, V = window.__rf;
    V.list = ks.map((k, i)=>{ const e = buildEnemy(new THREE.Vector3(x + (i - 7) * 1.8, 0, z), Object.assign({}, k === 'oldGuardian' ? ROAD2_GUARDIAN_FOE : k === 'bigHorn' ? ROAD2_BIGHORN : ROAD2_FOES[k])); e.stunT = 1e6; enemies.push(e); return e; });
    return V.list.map(e=> [+e.hitRadius.toFixed(3), e.hpMax, e.atk, +(e.speed || 0).toFixed(3), e.postureMax, +e.group.scale.y.toFixed(3)]); },
  worn(){ return window.__rf.list.map(e=> e.figure ? e.figure.kind : null); },
  body(){ return window.__rf.list.map(e=> e.body.material.visible); },
  step(e, n){ for(let i = 0; i < n; i++) updateMobAnim(e, 1/60); e.group.updateMatrixWorld(true); },
  feet(e){ return e.figure.legs.map(L=> e.figure.rig.at(L.ankle).b.getWorldPosition(new THREE.Vector3())); },
  // 立っている間と、向きを変えずに溜めている間(掻く脚を除く)の足のずれ。床からの高さ
  planted(){ const V = window.__rf; return V.list.filter(e=> e.figure.legs.length).map(e=>{ V.step(e, 90); const a = V.feet(e); let far = 0, low = 9;
    for(let k = 0; k < 60; k++){ V.step(e, 1); V.feet(e).forEach((p, i)=>{ far = Math.max(far, p.distanceTo(a[i])); low = Math.min(low, p.y - a[i].y); }); } return +far.toFixed(4); }); },
  finite(){ return window.__rf.list.every(e=> e.figure.rig.order.every(r=> [...r.b.matrixWorld.elements].every(Number.isFinite))); },
  // 溜め: 頭か体が、立ち姿と違う所へ動く。射撃の獣は喉が膨らみ、灯りが強くなる
  tell(){ const V = window.__rf; return V.list.map(e=>{ V.step(e, 30); const F = e.figure, head = ()=> F.rig.at('head').b.getWorldPosition(new THREE.Vector3()), q = F.rig.at('head').W.clone(), a = head(), l0 = F.lamp ? F.lamp.emissiveIntensity : 0;
    if(e.atkType === 'fire'){ e.fireCharging = true; e.fireChargeT = 0.4; V.step(e, 40); const out = [F.lamp.emissiveIntensity / l0 > 2, F.rig.at('throat').b.scale.x > 1.3]; e.fireCharging = false; V.step(e, 60); return out.every(Boolean); }
    e.chargeState = 'telegraph'; e.chargeTelegraphDur = 0.7; e.chargeT = 0.05; V.step(e, 40); const d = head().distanceTo(a) + F.rig.at('head').W.angleTo(q); e.chargeState = 'idle'; V.step(e, 60); return d > 0.12; }); },
  // 近くで出す手(core/road-foes.js): どの手も、振りかぶりと当てた瞬間の姿が立ち姿とも互いにも違い、終われば立ち姿へ戻る
  near(){ const V = window.__rf, bones = e=> e.figure.rig.order.map(r=> r.b.getWorldPosition(new THREE.Vector3())), far = (a, b)=> Math.max(...a.map((p, i)=> p.distanceTo(b[i]))), out = {};
    V.list.slice(0, 13).forEach((e, i)=>{ const kind = ROADK[i]; e.nearMoves = true; e.meleeKind = roadNearKind(kind); e.servantFacing = new THREE.Vector3(0, 0, 1);
      meleeProfile(e.meleeKind) && Object.keys(meleeProfile(e.meleeKind).attacks).forEach(k=>{ const pl = meleeAttackPlan(e.meleeKind, k);
        V.step(e, 90); const rest = bones(e); e.servantState = 'windup'; e.servantAttack = k; e.servantT = 0.02; V.step(e, 24); const up = bones(e);
        e.servantState = 'strike'; e.servantT = 0.1; V.step(e, 7); const hit = bones(e); e.servantState = 'recover'; V.step(e, 30); e.servantState = 'idle'; V.step(e, 120);
        out[kind + '.' + k] = [far(rest, up) > 0.12, far(up, hit) > 0.15, Math.abs(e.figure.wind) + Math.abs(e.figure.hit) + Math.abs(e.figure.turn) < 0.01]; }); e.nearMoves = false; });
    return out; },
  guard(){ const V = window.__rf, e = V.list[10], F = e.figure; V.step(e, 30); const w = ()=> F.rig.at('shield').W.clone(), a = w(); e.shieldGroup.rotation.x = -1.15; e.shieldMat.emissiveIntensity = 0.8; V.step(e, 5); const d = w().angleTo(a), lit = F.slab.emissiveIntensity; e.shieldGroup.rotation.x = 0; return { droop: d > 0.4, lit: lit > 0.3 }; },
};`;
async function enter(page, query, block = false) {
  const asked = [];
  page.on('request', r => { if (/road_(foes|deep|stone)\.glb/.test(r.url())) asked.push(r.url()); });
  if (block) await page.route(/road_(foes|deep|stone)\.glb/, r => r.abort());
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  return { stats: await page.evaluate(k => /** @type {any} */ (window).__rf.put(k), KINDS), asked };
}
const rf = (page, name) => page.evaluate(n => /** @type {any} */ (window).__rf[n](), name);
const WORN = KINDS.map(k => k === 'beast' ? 'roadBeast' : k === 'warden' ? 'roadWarden' : k);

test('道の敵と高原の大角が新しい姿。当たり・数値は今までと同じで、足は滑らず、溜めが読める', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  const neu = await enter(page, '');
  await expect.poll(() => rf(page, 'worn'), { timeout: 40000 }).toEqual(WORN);
  expect(await rf(page, 'body')).toEqual(KINDS.map(() => false));
  for (const d of await rf(page, 'planted')) expect(d, '止まっている間は足が滑らない').toBeLessThan(0.02);
  expect(await rf(page, 'tell')).toEqual(KINDS.map(() => true));
  expect(await rf(page, 'guard')).toEqual({ droop: true, lit: true });
  const near = Object.entries(await rf(page, 'near'));
  expect(near.length, '13 種の全部の手').toBeGreaterThan(20);
  for (const [k, v] of near) expect(v, `${k}: 振りかぶり・当てた瞬間・戻り`).toEqual([true, true, true]);
  expect(await rf(page, 'finite')).toBe(true);
  await page.waitForTimeout(500);
  expect(errors, errors.join('\n')).toEqual([]);
  const p2 = await (await browser.newContext()).newPage();
  const old = await enter(p2, '&foe=old');
  expect(neu.stats).toEqual(old.stats);
  expect(await rf(p2, 'worn')).toEqual(KINDS.map(() => null));
  expect(old.asked, '以前の姿では読まない').toEqual([]);
  await p2.context().close();
});

test('GLB が読めない時は以前の姿のまま', async ({ page }) => {
  await enter(page, '', true);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__rf.list.every(e => e.figure === null)), { timeout: 20000 }).toBe(true);
  expect(await rf(page, 'body')).toEqual(KINDS.map(() => true));
});
