// @ts-check
/* 道の坂(ユーザーの指摘 2026-12-29): 敵の床の印が半分埋まって扇に見える・影の旅人の手が地面に埋まる。
   坂の上で、印の全体と手の指先が地面より上に出ていることを、本物の配置の計算で確かめる */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const PROBE = `
;window.__sl = {
  put(x, z, yaw){
    enemies.forEach(e=>{ if(!e.__keep){ e.dormant = true; e.group.visible = false; } });
    state.maxHp = state.hp = 99999; state.pos.set(x, road2GroundAt(x, z), z); state.vel.set(0, 0, 0); state.facing = yaw; return true; },
  // 印: 円を 1 つ、本物の経路(foeMarksFor → 置く)で出す
  mark(x, z, freeze){
    const en = buildEnemy(new THREE.Vector3(x, road2GroundAt(x, z), z), Object.assign({}, ROAD2_FOES.roadEater, {hp:5000, atk:0}));
    en.__keep = true; en.speed = 0; en.triggered = false; enemies.push(en);
    const m = {kind:'fan', x, z, yaw:0, reach:3.2, inner:0, half:Math.PI, k:.6, color:0xff3a1c};
    const mesh = createFoeMark(); scene.add(mesh); window.__sl.mesh = mesh;
    window.__sl.hold = ()=> placeFoeMark(mesh, m, foeMarkFloorY(x, z, en.group.position.y), FOE_MARK_LIFT, road2SurfaceAt, 0);
    en.dead = true; window.__sl.hold(); mesh.updateMatrixWorld(true);
    const p = mesh.geometry.attributes.position, h = mesh.geometry.attributes.aH; let low = 9, high = -9;
    for(let i=0;i<p.count;i++){ const lx = p.getX(i)*3.2, lz = p.getZ(i)*3.2; if(Math.hypot(lx, lz) > 3.2) continue;
      const g = road2SurfaceAt(x + lx, z + lz); if(g == null) continue; const d = mesh.position.y + h.getX(i) - g; low = Math.min(low, d); high = Math.max(high, d); }
    en.group.visible = false;
    return {low, high};
  },
  cast(kind){ armWeaponNow(state.weapon); state.attackCD = 0; state.skillCD = 0; state.skill2CD = 0; state.mp = state.maxMp; state.comboWindowT = 0;
    if(kind === 'a'){ tryAttack(); } else if(kind === 'ult') spawnWandererUltHands(state.pos.clone().add(new THREE.Vector3(0, 0, 4)), 3.6); else castSkill2(); return true; },
  // 出ている手の、出きった時の指先の地面からの高さを記録し続ける
  rec(){ const W = window.__sl.r = {n:0, best:-9, root:9}; const v = new THREE.Vector3();
    const tick = ()=>{ if(window.__sl.r !== W) return; shadowHands.forEach(h=>{ if(!h.active) return; h.root.updateMatrixWorld(true);
      h.fingers[1].j[2].getWorldPosition(v); const g = road2GroundAt(v.x, v.z); if(g != null){ W.n++; W.best = Math.max(W.best, v.y - g); }
      const R = h.root.position, rg = road2GroundAt(R.x, R.z); if(rg != null) W.root = Math.min(W.root, R.y - rg); }); requestAnimationFrame(tick); }; tick(); return true; },
  got(){ const r = window.__sl.r; return {n:r.n, best:r.best, root:r.root}; },
  char(){ return state.classDef.charKey || state.classDef.key; },
};`;

test('坂の上: 敵の印は全体が見え、影の手は地面から出る', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'rogue', guestKey: 'archer', scenario: 'road', waypoint: 'joined' });
  await page.waitForFunction(() => /** @type {any} */ (window).__sl);
  const R = (fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__sl[fn](...a), [fn, a]);
  const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/slope-${n}.png` }); };
  await expect.poll(() => R('char'), { timeout: 90_000 }).toBe('wanderer');
  await page.waitForTimeout(1500);
  // 山道の石段(z 530〜555 を 4 m 登る)。登る向き = z の正
  for (const [name, yaw] of [['up', 0], ['down', Math.PI]]) {
    await R('put', 1070, 541, yaw);
    if (name === 'up') {
      const m = await R('mark', 1070, 543);
      expect(m.low, '印の一番低い所(地面から)').toBeGreaterThan(0.05);
      expect(m.high).toBeLessThan(0.6);
      await page.evaluate(() => { const w = /** @type {any} */ (window).__sl; const t = () => { if (w.hold) { w.hold(); requestAnimationFrame(t); } }; t(); });
      await page.waitForTimeout(700); await shot('mark');
      await page.evaluate(() => { /** @type {any} */ (window).__sl.mesh.visible = false; /** @type {any} */ (window).__sl.hold = null; });
    }
    for (const kind of ['a', 'a', 'a', 's2', 'ult']) {
      await R('rec'); await R('cast', kind);
      await page.waitForTimeout(kind === 'a' ? 900 : 1400); await shot(`${name}-${kind}`);
      const g = await R('got');
      expect(g.n, kind).toBeGreaterThan(0);
      expect(g.best, `${name} ${kind}: 指先の高さ`).toBeGreaterThan(0.4);
      expect(Math.abs(g.root), `${name} ${kind}: 手の根元と地面`).toBeLessThan(0.35);
      await page.waitForTimeout(1200);
    }
  }
  expect(errors).toEqual([]);
});
