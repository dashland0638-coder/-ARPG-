// @ts-check
/* GXR-004-1: 近接攻撃の斬撃の光(三日月)は、実際に当たる範囲と同じ所まで届く。
 *   ・全ての近接の職 × 段で、出た光の頂点を、当たり判定(meleeHitCheck。体の大きさ 0 の的)と突き合わせる
 *   ・光の厚い所は必ず当たる範囲の中。届く距離と左右の開きは、判定の値と 5% 以内(槍の突きは正面だけ)
 *   ・1 振りに光は 1 つ。時間がたつと全部片付く。シェーダのエラーが無い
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
    const fwd = new THREE.Vector3(Math.sin(state.facing), 0, Math.cos(state.facing)), {range, angle} = judged;
    const pos = s.mesh.geometry.attributes.position, uv = s.mesh.geometry.attributes.uv, v = new THREE.Vector3(), out = new THREE.Vector3();
    const en = {group: {position: new THREE.Vector3()}, hitRadius: 0};
    let bad = 0, far = 0, wide = [9, -9], low = 9;
    for(let i = 0; i < pos.count; i++){
      v.fromBufferAttribute(pos, i).applyMatrix4(s.mesh.matrixWorld);
      const dx = v.x - state.pos.x, dz = v.z - state.pos.z, r = Math.hypot(dx, dz);
      let a = Math.atan2(dx, dz) - state.facing; a = Math.atan2(Math.sin(a), Math.cos(a));
      far = Math.max(far, r); low = Math.min(low, v.y - state.pos.y);
      if(r > range * 0.9){ wide[0] = Math.min(wide[0], a); wide[1] = Math.max(wide[1], a); }
      // 光の厚い所(内側の縁が外の縁から離れている所)の内側の縁。境目(5%)の内へ寄せて、判定の中か。針のように細い尾は数えない
      if(uv.getY(i) !== 0 || s.path.kind !== 'sweep') continue;
      const o = out.fromBufferAttribute(pos, i + 2).applyMatrix4(s.mesh.matrixWorld);
      if(Math.hypot(o.x - state.pos.x, o.z - state.pos.z) - r < range * 0.06) continue;
      const k = 0.95; en.group.position.set(state.pos.x + Math.sin(state.facing + a * k) * r * k, state.pos.y, state.pos.z + Math.cos(state.facing + a * k) * r * k);
      if(meleeHitCheck(en, range, angle, fwd) === null) bad++;
    }
    const color = s.mat.uniforms.uColor.value.getHex();
    renderer.render(scene, camera);
    for(let i = 0; i < 100; i++) updateSwingVFX(0.01);
    return {clip: state.moveClip, count, bad, range, angle, far, wide, low, kind: s.path.kind, color, left: activeSwings.length, onScene: !!s.mesh.parent, pool: swingPool.length};
  },
};
// 判定に実際に渡った間合いと角度を控える(光の側の値は使わない)
let judged = null;
const _arc = findMeleeTargetsInArc, _one = findMeleeTarget;
findMeleeTargetsInArc = function(range, angle){ judged = {range, angle}; return _arc(range, angle); };
findMeleeTarget = function(range, angle){ judged = {range, angle}; return _one(range, angle); };
`;

test('斬撃の光は、全ての近接の職と段で、当たる範囲まで届く', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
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
      expect(r.count, `${name}: 1 振りに 1 つ`).toBe(1);
      expect(r.bad, `${name}: 光の厚い所が、当たる範囲の外に出ている`).toBe(0);
      expect(r.far / r.range, `${name}: 届く距離`).toBeGreaterThan(0.95);
      expect(r.far / r.range, `${name}: 届く距離`).toBeLessThan(1.02);
      expect(r.low, `${name}: 床に潜らない`).toBeGreaterThan(0.12);
      if (r.angle > 0.5) {   // 左右の開き(横振りの、武器の来る側の細い尾は除く)
        expect(r.wide[0], name).toBeLessThan(-r.angle * 0.95); expect(r.wide[1], name).toBeGreaterThan(r.angle * 0.95);
        expect(Math.min(-r.wide[0], r.wide[1]), name).toBeLessThan(r.angle * 1.05);
      }
      expect(r.left, `${name}: 片付く`).toBe(0);
      expect(r.onScene).toBe(false);
      expect(r.pool).toBeLessThanOrEqual(8);
      colors.add(r.color);
    }
  }
  expect(colors.size, '職ごとの色').toBe(5);
  expect(errors).toEqual([]);
});
