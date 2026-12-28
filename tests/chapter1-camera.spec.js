// @ts-check
/* 第一章の探索カメラ(core/explore-camera.js)を、実際の世界で確かめる。既定は広い俯瞰(GXR-003-2、DEC-081)。
 * 1〜4 は設定「探索カメラ: 背後」を選んだ時の3モードカメラ(CHAPTER1-EXPERIENCE-REBUILD-001)
 *   1. 森の洋館の森: 探索は背後の追従(低い・近い)。分かれ道では特殊俯瞰へ滑らかに移り、抜ければ追従へ戻る
 *   2. 戦闘に入ると既存の俯瞰戦闘カメラ(距離 6・高さ 8)と同じ画。終われば探索へ戻る
 *   3. 切り替えの間、カメラが 1 フレームで大きく跳ばない(瞬間移動に見えない)
 *   4. 追従カメラは壁に埋まらない。洋館の部屋の壁際では寄りすぎず(CAMERA-VISUAL-REBUILD-001: 壁の向こうへ下がり、
 *      間の壁を透かす。DEC-054)、カメラが壁の箱の中に入らない
 *   5. 既定は広い俯瞰(距離 8.2・高さ 8.9)。以前の設定 camFollowOn が残っていても俯瞰。「背後」を選べば設定に残る
 *   6. 走ると進む先へ寄り、見せ場(洋館の正面)だけ低く引く。酒場も同じ俯瞰
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__cc = (function(){
  return {
    get world(){ return currentWorldKey; },
    go(x, z, yaw){ state.pos.set(x, 0, z); state.yVel = 0; touchMove.x = 0; touchMove.y = 0; if(yaw !== undefined) state.camYaw = yaw; },
    busy(){ return { dialogue: !!state.dialogueActive, cutscene: !!cutscene, shot: !!sceneShot }; },
    calm(){ stopCutscene(); state.dialogueActive = false; clearSceneShot(); document.getElementById('dialogue-overlay').classList.remove('active'); },
    cam(){ return { dist: state.camDist, height: state.camHeight, fw: camFollowW, ow: camOverviewW, look: camLookY, blend: combatCamBlend,
      x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
    stance(t){ state.combatStanceT = t; },
    /* 探索の画だけを見るため、敵を眠らせる(気づいた敵が 14m 以内で攻撃を始めると戦闘の画になる。DEC-080) */
    sleepFoes(){ enemies.forEach(e => { e.dormant = true; }); },
    behind(on){ camBehindOn = on; }, ahead(){ return Math.hypot(camAhead.x, camAhead.z); },
    rebuild(k){ buildWorld(k); },
    yaw(){ return state.camYaw; },
    turn(y){ state.camYaw = y; },
    walk(on){ touchMove.x = 0; touchMove.y = on ? 1 : 0; },
    /* 一定時間、毎フレームのカメラの移動量の最大を測る(プレイヤーは止まっている前提)。
       描画が 5fps を切る CI では 1 フレームが上限の 50ms ぶん進み、同じ速さでも 1 フレームの移動が大きく出る
       (2026-12-23 に 1.08m)。40ms を超えて進んだフレームは 40ms ぶんに直して比べる(それ以下はそのまま) */
    jumpMax(ms){ return new Promise(res=>{ let max = 0, last = camera.position.clone(), mt = mechTime; const t0 = performance.now();
      const f = ()=>{ const d = camera.position.distanceTo(last) * 0.04 / Math.max(0.04, mechTime - mt); mt = mechTime; if(d > max) max = d; last.copy(camera.position);
        if(performance.now() - t0 < ms) requestAnimationFrame(f); else res(max); }; requestAnimationFrame(f); }); },
    /* カメラが止まったか(前に呼ばれた時から、ゲームの時間 0.02 秒以上で 1cm も動いていない) */
    settled(){ const p = this._sp, t = this._st; if(p && mechTime - t < 0.02) return false;
      this._sp = camera.position.clone(); this._st = mechTime; return !!p && p.distanceTo(this._sp) < 0.01; },
    /* カメラが壁の箱(当たり判定)の中にいるか(めり込み) */
    inWall(){ const x = camera.position.x, z = camera.position.z;
      return walls.some(w => !w.noCamera && x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ); },
    see(){ return { amount: manorSeeUniforms.stAmount.value, near: manorSeeUniforms.stNear.value }; },
    saved(){ try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}').camBehindOn; } catch(e){ return 'err'; } },
  };
})();
`;

async function enterScenario(page, key) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
  await page.click(`#testmode-scenario-grid [data-scenario-key="${key}"]`);
  if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__cc && window.__cc.world && window.__cc.world !== 'tavern' && window.__cc.world !== 'training'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__cc.calm(); window.__cc.stance(0); });
}

const waitCam = (page, pred, arg, timeout = 30_000) => page.waitForFunction(([p, a]) => new Function('c', 'a', 'return ' + p)(window.__cc.cam(), a), [pred, arg], { timeout });

test.describe('第一章のカメラ(CHAPTER1-EXPERIENCE-REBUILD-001)', () => {
  test('森: 追従 → 分かれ道で特殊俯瞰 → 追従。戦闘は既存の戦闘カメラ。切り替えで跳ばない', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await enterScenario(page, 'mansion');
    await page.evaluate(() => window.__cc.behind(true));
    // 1. 森の道の上(分かれ道から離れた所)では追従
    await page.evaluate(() => window.__cc.go(-12, -10, -1.4));
    await waitCam(page, 'c.fw > 0.99 && c.ow < 0.01 && c.blend < 0.02');
    let c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeLessThan(3.6);
    expect(c.dist).toBeGreaterThan(1.5);
    expect(c.dist).toBeLessThan(5.5);
    expect(c.look).toBeGreaterThan(1.2);
    // カメラは目線に近い高さ(足元からおよそ 2〜4m)
    expect(c.y).toBeGreaterThan(1.5);
    expect(c.y).toBeLessThan(4.5);

    // 2. 墓所への分かれ道 → 特殊俯瞰。移る間に 1 フレームで 1m 以上跳ばない
    //    (区画のすぐ手前で追従に落ち着かせてから、1.5m だけ区画の中へ入る ―― 移動の分ではなく切り替えの分を測る)
    await page.evaluate(() => window.__cc.go(-21.8, -10, -1.4));
    await page.waitForTimeout(2500);
    await waitCam(page, 'c.fw > 0.99 && c.ow < 0.01');
    await page.evaluate(() => window.__cc.go(-23.3, -10, -1.4));
    const jump1 = await page.evaluate(() => window.__cc.jumpMax(3000));
    await waitCam(page, 'c.ow > 0.99');
    c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeGreaterThan(12);
    expect(jump1).toBeLessThan(1.0);

    // 3. 分かれ道を抜ける → 追従へ戻る(区画の縁から 1.5m だけ外へ)
    await page.evaluate(() => window.__cc.go(-21.8, -10, -1.4));
    const jump2 = await page.evaluate(() => window.__cc.jumpMax(3000));
    await waitCam(page, 'c.ow < 0.01');
    expect(jump2).toBeLessThan(1.0);

    // 4. 戦闘に入る → 既存の戦闘カメラ(距離 6 + 敵との距離による追加・高さ 8)。抜ければ探索へ戻る
    await page.evaluate(() => window.__cc.stance(30));
    const jump3 = await page.evaluate(() => window.__cc.jumpMax(2000));   // 戦闘への切り替え(高さ 2.7 → 8)も跳ばない
    expect(jump3).toBeLessThan(1.0);
    await waitCam(page, 'c.blend > 0.999');
    c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeCloseTo(8.0, 1);
    expect(c.dist).toBeGreaterThan(5.95);   // weapon-stow.spec.js と同じ幅(戦闘 5.9〜7.3)
    expect(c.dist).toBeLessThanOrEqual(7.3);
    expect(c.look).toBeCloseTo(0.75, 2);
    await page.evaluate(() => window.__cc.stance(0));
    const jump4 = await page.evaluate(() => window.__cc.jumpMax(3000));
    expect(jump4).toBeLessThan(1.0);
    await waitCam(page, 'c.blend < 0.02');
    c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeLessThan(3.6);
    expect(errors).toEqual([]);
  });

  test('洋館の中: 追従カメラは壁際で寄りすぎず、壁に埋まらない。間の壁は透かす', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await enterScenario(page, 'mansion');
    await page.evaluate(() => window.__cc.behind(true));
    // 書斎(x 50..74, z -72..-52)の南の壁際で、壁の方を背にして立つ(カメラは壁の外へ出ようとする)
    for (const [x, z, yaw] of [[62, -53.2, 0], [50.8, -60, -Math.PI / 2], [73.2, -64, Math.PI / 2]]) {
      await page.evaluate(([x, z, yaw]) => { window.__cc.calm(); window.__cc.stance(0); window.__cc.go(x, z, yaw); }, [x, z, yaw]);
      await page.waitForTimeout(2500);
      await page.evaluate(() => { window.__cc.calm(); window.__cc.stance(0); });
      await waitCam(page, 'c.blend < 0.02 && c.fw > 0.99');
      await page.waitForTimeout(1500);
      // 従来は部屋の内側に留めて 0.8m まで寄った。今は壁の向こうへ下がり(4.4m 以上)、間の壁を透かす(DEC-054)
      expect(await page.evaluate(() => window.__cc.inWall())).toBe(false);
      const c = await page.evaluate(() => window.__cc.cam());
      expect(c.dist).toBeLessThanOrEqual(5.4);
      expect(c.dist).toBeGreaterThan(4.4);
      const see = await page.evaluate(() => window.__cc.see());
      expect(see.amount).toBeGreaterThan(0.99);
      expect(see.near).toBeGreaterThan(0);   // カメラは壁の向こう: 手前の壁を全部抜いている
    }
    expect(errors).toEqual([]);
  });

  test('既定は広い俯瞰。走ると先を見せ、洋館の正面だけ低く引く。「背後」は設定に残る', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    // 以前の版の設定が残っている人(camFollowOn: true は、選んでいない人にも書かれていた)でも俯瞰で始まる
    await page.addInitScript(() => { localStorage.setItem('soulforge_settings_v1', JSON.stringify({ camFollowOn: true })); });
    await enterScenario(page, 'mansion');
    await page.evaluate(() => { window.__cc.sleepFoes(); window.__cc.go(-12, -10, -1.4); });
    await waitCam(page, 'c.fw < 0.01 && c.ow < 0.01 && c.blend < 0.02 && c.dist > 8.1');
    let c = await page.evaluate(() => window.__cc.cam());
    expect(c.dist).toBeCloseTo(8.2, 1);
    expect(c.height).toBeCloseTo(8.9, 1);
    // 森の分かれ道でも真上からの画へは変わらない(仕掛けの区画だけ)
    await page.evaluate(() => window.__cc.go(-24, -10, -1.4));
    await page.waitForTimeout(1500);
    expect((await page.evaluate(() => window.__cc.cam())).ow).toBeLessThan(0.01);
    // 走る → 進む先へ寄る。止まれば戻る
    await page.evaluate(() => { window.__cc.go(-12, -10, -1.4); window.__cc.walk(true); });
    await page.waitForFunction(() => window.__cc.ahead() > 0.8, null, { timeout: 30_000 });
    await page.evaluate(() => window.__cc.walk(false));
    await page.waitForFunction(() => window.__cc.ahead() < 0.1, null, { timeout: 30_000 });
    // 洋館の正面: 低く引く。境目で跳ばない
    await page.evaluate(() => { window.__cc.calm(); window.__cc.go(-17.5, -32, -1.6); });
    /* 22m 離れた所から移した分をカメラが追い終えてから測る。決まった秒数で待つと、1 フレームに 0.5 秒かかる CI では
       数フレームしか進まず、追いつく途中の動きを「跳び」と数えた(PR #203 で 1.29) */
    await page.waitForFunction(() => window.__cc.settled(), null, { timeout: 60_000, polling: 'raf' });
    await page.evaluate(() => { window.__cc.calm(); window.__cc.go(-15.5, -32, -1.6); });
    expect(await page.evaluate(() => window.__cc.jumpMax(3000))).toBeLessThan(1.0);
    await waitCam(page, 'c.fw > 0.99');
    c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeLessThan(5);
    // 設定の button を押す(画面の操作と同じ経路)
    const label = () => page.evaluate(() => document.getElementById('set-camfollow').textContent);
    await page.evaluate(() => document.getElementById('set-camfollow').click());
    expect(await label()).toBe('背後');
    expect(await page.evaluate(() => window.__cc.saved())).toBe(true);
    await page.evaluate(() => document.getElementById('set-camfollow').click());
    expect(await label()).toBe('俯瞰');
    expect(await page.evaluate(() => window.__cc.saved())).toBe(false);
    // 酒場も同じ俯瞰
    await page.evaluate(() => window.__cc.rebuild('tavern'));
    await page.waitForFunction(() => window.__cc.world === 'tavern');
    await page.evaluate(() => window.__cc.stance(0));
    await waitCam(page, 'c.fw < 0.01 && c.blend < 0.02');
    c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeGreaterThan(8);
    expect(errors).toEqual([]);
  });

  test('幽霊船: 背後の追従。船尾向きに引き戻さない。食堂(皿を数える)だけ特殊俯瞰', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await enterScenario(page, 'ghostship');
    await page.evaluate(() => window.__cc.behind(true));
    // 船倉(船の中の広い部屋)で追従
    await page.evaluate(() => { window.__cc.calm(); window.__cc.stance(0); window.__cc.go(-29, 118, Math.PI / 2); });
    await page.waitForTimeout(2000);
    await page.evaluate(() => { window.__cc.calm(); window.__cc.sleepFoes(); window.__cc.stance(0); });
    await waitCam(page, 'c.fw > 0.99 && c.ow < 0.01 && c.blend < 0.02');
    // 向きを横(船尾 π から 90°)へ回して止まっている間、船尾へ引き戻されない
    await page.evaluate(() => window.__cc.turn(Math.PI / 2));
    await page.waitForTimeout(3000);
    const y = await page.evaluate(() => window.__cc.yaw());
    expect(Math.abs(y - Math.PI / 2)).toBeLessThan(0.2);
    // 食堂: 特殊俯瞰
    await page.evaluate(() => { window.__cc.calm(); window.__cc.stance(0); window.__cc.go(-29, 66, Math.PI); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__cc.calm(); window.__cc.sleepFoes(); window.__cc.stance(0); });
    await waitCam(page, 'c.ow > 0.99 && c.blend < 0.02');
    const c = await page.evaluate(() => window.__cc.cam());
    expect(c.height).toBeGreaterThan(12);
    expect(errors).toEqual([]);
  });
});
