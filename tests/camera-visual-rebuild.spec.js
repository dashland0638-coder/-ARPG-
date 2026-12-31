// @ts-check
/* CAMERA-VISUAL-REBUILD-001(DEC-054): 背面カメラ・壁の透過・狭い所の見下ろし・洋館の建築を実際の世界で確かめる。
 *   1. 狭い所(左右に壁)が続くと背面 → 見下ろしへ滑らかに移り、広くなって続けば戻る。一瞬の狭さでは切り替わらない
 *   2. 洋館の屋内の壁際: カメラは 4.4m より寄らず、壁の箱に入らず、天井の下に留まり、間の壁を透かす
 *   3. 洋館の建築: 天井・部品があり、当たり判定(壁の帯)は従来の厚み 0.7m のまま。戦闘カメラは天井の上から見る
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__cv = (function(){
  let extra = [];
  return {
    get world(){ return currentWorldKey; },
    go(x, z, yaw){ state.pos.set(x, 0, z); state.yVel = 0; touchMove.x = 0; touchMove.y = 0; if(yaw !== undefined){ state.camYaw = yaw; state.facing = yaw + Math.PI; } },
    calm(){ stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active'); state.combatStanceT = 0; },
    cam(){ return { dist: state.camDist, fw: camFollowW, ow: camOverviewW, blend: combatCamBlend, cramp: camCramp.cramped, swing: camSwing, st: camSwingTarget, cd: camCollideDist,
      x: camera.position.x, y: camera.position.y, z: camera.position.z, see: manorSeeUniforms.stAmount.value, near: manorSeeUniforms.stNear.value, ceil: cameraIndoorCeiling() }; },
    /* 左右に壁を立てて狭い通路を作る(当たり判定の箱だけ。見た目は無い)。half = 中心から壁の内側まで */
    narrow(half){ this.clear(); const x = state.pos.x, z = state.pos.z;
      extra = [{minX:x-half-0.7, maxX:x-half, minZ:z-12, maxZ:z+12}, {minX:x+half, maxX:x+half+0.7, minZ:z-12, maxZ:z+12}];
      extra.forEach(w => walls.push(w)); },
    clear(){ extra.forEach(w => { const i = walls.indexOf(w); if(i >= 0) walls.splice(i, 1); }); extra = []; },
    inWall(){ const x = camera.position.x, z = camera.position.z;
      return walls.some(w => !w.noCamera && x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ); },
    arch(){ let ceil = 0; scene.traverse(o => { if(o.userData && o.userData.manorCeiling) ceil++; });
      const foyerE = walls.filter(w => !doors.some(d => d.entry === w) && Math.abs((w.minX + w.maxX) / 2 - 17) < 0.01 && w.minZ >= -66 - 0.01 && w.maxZ <= -48 + 0.01);
      return { ceil, foyerE: foyerE.map(w => +(w.maxX - w.minX).toFixed(3)) }; },
    behind(){ camBehindOn = true; },
    stance(t){ state.combatStanceT = t; },
    /* 一定時間、毎フレームの camFollowW の向きの変化(増 → 減 → 増)の回数を数える(往復の検出) */
    flips(ms){ return new Promise(res => { let last = camFollowW, dir = 0, n = 0; const t0 = performance.now();
      const f = () => { const d = Math.sign(camFollowW - last); if(d !== 0 && dir !== 0 && d !== dir) n++; if(d !== 0) dir = d; last = camFollowW;
        if(performance.now() - t0 < ms) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }); },
  };
})();
`;

async function enterMansion(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__cv && window.__cv.world === 'mansion'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__cv.behind(); window.__cv.calm(); });   // 設定「探索カメラ: 背後」の確認(既定は俯瞰。DEC-081)
}
const waitCam = (page, pred, timeout = 90_000) => page.waitForFunction(p => new Function('c', 'return ' + p)(window.__cv.cam()), pred, { timeout });

test.describe('背面カメラと洋館の建築(CAMERA-VISUAL-REBUILD-001)', () => {
  test('狭い所: 続けば見下ろしへ、広くなって続けば背面へ戻る。一瞬の狭さでは切り替わらない', async ({ page }) => {
    test.setTimeout(400_000);
    const errors = watchErrors(page);
    await enterMansion(page);
    // 森の道(分かれ道から離れた所)。背面の追従に落ち着かせる
    await page.evaluate(() => window.__cv.go(-12, -10, -1.4));
    await waitCam(page, 'c.fw > 0.99 && !c.cramp && c.blend < 0.02');
    // 一瞬だけ狭くする(入る継続時間 0.6 秒より短い)→ 切り替わらない
    await page.evaluate(() => window.__cv.narrow(0.9));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__cv.clear());
    await page.waitForTimeout(2500);
    let c = await page.evaluate(() => window.__cv.cam());
    expect(c.cramp).toBe(false);
    expect(c.fw).toBeGreaterThan(0.99);
    // 狭いまま続く → 見下ろしへ(滑らかに)
    await page.evaluate(() => window.__cv.narrow(0.9));
    await waitCam(page, 'c.cramp && c.fw < 0.01');
    c = await page.evaluate(() => window.__cv.cam());
    expect(c.y).toBeGreaterThan(6);   // 従来の見下ろし(高さ 8.6)
    // 狭いままの間は往復しない
    expect(await page.evaluate(() => window.__cv.flips(4000))).toBe(0);
    // 広くなって続けば背面へ戻る
    await page.evaluate(() => window.__cv.clear());
    await waitCam(page, '!c.cramp && c.fw > 0.99');
    c = await page.evaluate(() => window.__cv.cam());
    expect(c.y).toBeLessThan(4.5);
    expect(errors).toEqual([]);
  });

  test('洋館の屋内の壁際: 4.4m より寄らず、壁に埋まらず、天井の下で、間の壁を透かす。戦闘は天井の上から', async ({ page }) => {
    test.setTimeout(400_000);
    const errors = watchErrors(page);
    await enterMansion(page);
    const a = await page.evaluate(() => window.__cv.arch());
    expect(a.ceil).toBeGreaterThan(20);           // 部屋ごとの天井
    expect(a.foyerE.length).toBeGreaterThan(0);
    a.foyerE.forEach(w => expect(w).toBeCloseTo(0.7, 3));   // 当たり判定の帯は従来の厚み
    // 玄関ホールの東の壁際で壁を背にする(従来は 0.8m まで寄って頭の真上から見ていた)
    for (const [x, z, yaw] of [[15.6, -51, Math.PI / 2], [-15.6, -63, -Math.PI / 2]]) {
      await page.evaluate(([x, z, yaw]) => { window.__cv.calm(); window.__cv.go(x, z, yaw); }, [x, z, yaw]);
      await page.waitForTimeout(2500);
      await page.evaluate(() => window.__cv.calm());
      await waitCam(page, 'c.fw > 0.99 && c.blend < 0.02 && c.see > 0.99');
      // 回り込み(隣の部屋の家具を避けて回る)が落ち着くまで待つ(固定の待ちではなく、回り込みの角度で判定する。自動ブラウザは時間の進みが遅い)
      await waitCam(page, 'Math.abs(c.swing - c.st) < 0.01', 60_000);
      await page.waitForTimeout(1500);
      const c = await page.evaluate(() => window.__cv.cam());
      expect(c.dist).toBeGreaterThan(4.4);
      expect(await page.evaluate(() => window.__cv.inWall())).toBe(false);
      expect(c.ceil).not.toBeNull();
      expect(c.y).toBeLessThanOrEqual(c.ceil - 0.3);   // 天井の下
      expect(c.near).toBeGreaterThan(0);              // 壁の向こう: 手前の壁を抜いている
    }
    // 戦闘に入ると既存の戦闘カメラ(高さ 8)。天井(下向きの片面)の上から見る
    await page.evaluate(() => window.__cv.stance(9));
    await waitCam(page, 'c.blend > 0.98');
    const cb = await page.evaluate(() => window.__cv.cam());
    expect(cb.y).toBeGreaterThan(cb.ceil);
    expect(cb.near).toBe(0);   // 上からは手前の壁を全部抜かない(円錐の分だけ)
    expect(errors).toEqual([]);
  });
});
