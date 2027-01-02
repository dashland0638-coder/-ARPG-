// @ts-check
/* GXR-008-5: 敵の予兆の音。本物の敵を固定の刻みで進めて、予兆の始まりに音が鳴るか(画面の外 = 大きく、中 = 控えめ)を見る。
 * 鳴った音は、WebAudio に作られた発音源の数で確かめる(名前の表だけでなく、実際に音が作られていること)。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

const PROBE = `
;window.__tc = {
  // 突進する敵を一体、画面の中か外に置いて sec 秒進める。返すのは予兆の回数と、鳴った回数
  run(where, sec, atkType){
    const keepE = enemies, keepP = state.pos.clone();
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const v = new THREE.Vector3(), at = (a, r)=> new THREE.Vector3(keepP.x + Math.sin(a) * r, keepP.y, keepP.z + Math.cos(a) * r);
    const seen = p=> { v.set(p.x, p.y + 0.9, p.z).project(camera); return onScreen(v); };
    let spot = null;
    for(let r = 5.5; r > 3 && !spot; r -= 0.5) for(let k = 0; k < 32 && !spot; k++){ const p = at(k * Math.PI / 16, r); if(seen(p) === (where === 'in')) spot = p; }
    if(!spot) return {spot:false};
    const en = buildEnemy(spot.clone(), {atkType, hp:5000, atk:0, speed:0.001});
    en.triggered = true;
    enemies = [en]; state.debugMode = true;
    threatLast.on = threatLast.off = -9;   // 前の回の最後の音と、間隔の制限が重ならないように
    const out = {spot:true, tells:0, cues:0, sources:0, first:null, wrong:0}; let was = false;
    const P = BaseAudioContext.prototype, mk = P.createBufferSource;
    for(let i = 0; i < sec * 60; i++){
      state.pos.copy(keepP); state.hp = state.hpMax;
      updateEnemies(1/60);
      const t = en.chargeState === 'telegraph' || !!en.fireCharging || (en.aimT || 0) > 0;
      if(t && !was) out.tells++; was = t;
      const on0 = threatLast.on, off0 = threatLast.off, side = seen(en.group.position) ? 'on' : 'off'; let n = 0;
      P.createBufferSource = function(){ n++; return mk.call(this); };
      updateThreatCues(1/60);
      P.createBufferSource = mk;
      const rang = threatLast.on !== on0 ? 'on' : threatLast.off !== off0 ? 'off' : null;
      if(rang){ out.cues++; out.sources += n; out.first = out.first || rang; if(rang !== side) out.wrong++; }
    }
    scene.remove(en.group); enemies = keepE; state.pos.copy(keepP);
    return out;
  },
};`;

test('予兆の音: 突進は画面の外でも中でも一度ずつ鳴る。弾を撃つ敵は鳴らない', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await page.waitForFunction(() => /** @type {any} */ (window).__tc, null, { timeout: 60_000 });
  const run = (...a) => page.evaluate(a => /** @type {any} */ (window).__tc.run(...a), a);
  for (const [where, gain] of [['out', 'off'], ['in', 'on']]) {
    const r = await run(where, 8, 'charge');
    console.log(where, JSON.stringify(r));
    expect(r.tells, `${where}: 突進の予兆が起きている`).toBeGreaterThan(0);
    expect(r.cues, `${where}: 予兆ごとに一度だけ`).toBe(r.tells);
    expect(r.first, '一度目(置いた場所)').toBe(gain);
    expect(r.wrong, '鳴った瞬間の画面の内外と、大きさが合う').toBe(0);
    expect(r.sources, '音が実際に作られている').toBeGreaterThanOrEqual(r.cues);
  }
  const fire = await run('out', 8, 'fire');
  console.log('fire', JSON.stringify(fire));
  expect(fire.tells, '弾の構えが起きている').toBeGreaterThan(0);
  expect(fire.cues, '弾を撃つ敵では鳴らさない').toBe(0);
  expect(errors).toEqual([]);
});
