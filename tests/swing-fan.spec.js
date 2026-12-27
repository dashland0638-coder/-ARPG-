// @ts-check
/* GXR-004-1: 近接攻撃の扇の光は、実際に当たる範囲と同じ。
 *   ・全ての近接の職 × 段で、床に出た板の形と、当たり判定(meleeHitCheck。体の大きさ 0 の的)を細かい格子で突き合わせる
 *   ・差は、半径・両脇の線とも 5% 以内
 *   ・1 振りに板は 1 枚。時間がたつと全部片付く。シェーダのエラーが無い
 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__sf = {
  ready(){ return !!state.started && !state.dialogueActive; },
  cast(k, job, alt){
    switchProtagonist({classKey:k, gender:'male', personality:'calm'}, true); if(player && !player.parent) scene.add(player);
    state.job = job || null; state.usingAltWeapon = false; recomputeStats();
    if(alt){ state.usingAltWeapon = true; recomputeStats(); swapPlayerWeaponVisual(); }
    armWeaponNow(state.weapon);
    enemies.forEach(e=>{ e.dormant = true; if(e.group) e.group.visible = false; });
  },
  swing(stage, yaw){
    clearSwingVFX(); state.swingLockFacing = yaw; state.facing = yaw;
    state.grounded = true; state.dodging = false; state.dodgeAttackWindowT = 0; state.pendingSwing = null; state.attackCD = 0;
    state.comboStage = stage - 1; state.comboWindowT = stage > 1 ? 1 : 0;
    judged = null; armWeaponNow(state.weapon);
    tryAttack();
    for(let i = 0; i < 160 && !activeSwings.length; i++) updatePendingSwing(0.005);
    if(!activeSwings.length) return {clip: state.moveClip, count: 0};
    const s = activeSwings[0], count = activeSwings.length;
    s.mesh.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), fwd = new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing));
    const {range, angle} = judged;
    let bad = 0, inside = 0, n = 0;
    const en = {group: {position: new THREE.Vector3()}, hitRadius: 0};
    for(let r = 0.2; r < range * 1.4; r += 0.17) for(let a = -3.1; a < 3.1; a += 0.09){
      const x = state.pos.x + Math.sin(state.facing + a) * r, z = state.pos.z + Math.cos(state.facing + a) * r;
      en.group.position.set(x, state.pos.y, z);
      const hit = meleeHitCheck(en, range, angle, fwd) !== null;
      ray.set(new THREE.Vector3(x, state.pos.y + 6, z), down);
      const seen = ray.intersectObject(s.mesh).length > 0;
      n++; if(hit) inside++;
      // 境目から 5% (半径は間合いの 5%、角度は半扇角の 5%)より離れた所で食い違えば不合格
      const nearEdge = Math.abs(r - range) <= range * 0.05 || Math.abs(Math.abs(a) - angle) <= angle * 0.05;
      if(hit !== seen && !nearEdge) bad++;
    }
    const color = s.mat.uniforms.uColor.value.getHex();
    renderer.render(scene, camera);
    for(let i = 0; i < 100; i++) updateSwingVFX(0.01);
    return {clip: state.moveClip, count, bad, inside, n, color, left: activeSwings.length, onScene: !!s.mesh.parent, pool: swingPool.length};
  },
};
// 判定に実際に渡った間合いと角度を控える(扇の側の値は使わない)
let judged = null;
const _arc = findMeleeTargetsInArc, _one = findMeleeTarget;
findMeleeTargetsInArc = function(range, angle){ judged = {range, angle}; return _arc(range, angle); };
findMeleeTarget = function(range, angle){ judged = {range, angle}; return _one(range, angle); };
`;

test('扇の光は、全ての近接の職と段で、当たる範囲と同じ形に出る', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(async () => {
    await page.click('#dialogue-overlay', { timeout: 300 }).catch(() => {});
    return page.evaluate(() => /** @type {any} */ (window).__sf.ready());
  }, { timeout: 60_000 }).toBe(true);

  const colors = new Set();
  for (const [k, job, alt, stages] of /** @type {[string, string|null, boolean, number][]} */ ([
    ['warrior', null, false, 3], ['warrior', null, true, 2], ['warrior', 'battleKnight', false, 3],
    ['rogue', null, false, 4], ['rogue', null, true, 2], ['rogue', 'berserker', false, 4], ['mage', null, true, 2],
  ])) {
    await page.evaluate(a => /** @type {any} */ (window).__sf.cast(...a), [k, job, alt]);
    for (let st = 1; st <= stages; st++) {
      const r = await page.evaluate(a => /** @type {any} */ (window).__sf.swing(...a), [st, st * 0.8]);
      const name = `${job || k}${alt ? '(別の武器)' : ''} ${r.clip}`;
      expect(r.count, `${name}: 1 振りに 1 枚`).toBe(1);
      expect(r.inside, `${name}: 当たる点がある`).toBeGreaterThan(20);
      expect(r.bad, `${name}: 光と判定の食い違い(全 ${r.n} 点)`).toBe(0);
      expect(r.left, `${name}: 片付く`).toBe(0);
      expect(r.onScene).toBe(false);
      expect(r.pool).toBeLessThanOrEqual(8);
      colors.add(r.color);
    }
  }
  expect(colors.size, '職ごとの色').toBe(5);
  expect(errors).toEqual([]);
});
