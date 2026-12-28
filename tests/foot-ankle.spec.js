// @ts-check
/* CHARACTER-BODY-001 足首(A): 4 職の主要なクリップの全キーフレームで、接地している足の
     ・かかとの上がり(足の裏の最も低い点からの高さ)≤ 10cm
     ・前足のつま先の上がり ≤ 3cm
     ・足首の角度が上限の中(背屈 ≤ 40°・底屈 ≤ 46°)
   を、本物の組み立て(顔確認モードの姿)と本物の applyPose・updateFootPose で確かめる。
   手書きのクリップの股・膝の角度は変えない(足首は後処理)ことも確かめる。
   ゲームの中(テストモード)で歩くと足首が動き、影の旅人には足首が無いことも見る */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function expose(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 }); const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__g = { state, CLIPS, STANCE, applyPose, updateFootPose, sampleClip, legSoleLowest, rigKeyOf, CLASSES, _poseShift, get parts(){ return playerMixerParts; }, set parts(v){ playerMixerParts = v; }, get player(){ return player; },
      cast(k){ const g = {warrior:'male', mage:'female', rogue:'male', archer:'female', wanderer:'male'}[k]; switchProtagonist({classKey:k, gender:g, personality:'calm'}, true); if(player && !player.parent) scene.add(player); return state.classDef.charKey || state.classDef.key; } };` });
  });
}

test.describe('足首(CHARACTER-BODY-001 A)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('4 職の主要なクリップの全キーフレーム: かかと ≤ 10cm・前足のつま先 ≤ 3cm・足首の角度の上限', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-face-preview-btn');
    for (const job of ['warrior', 'mage', 'archer', 'rogue']) {
      await page.locator(`#face-preview [data-fp-job="${job}"]`).click();
      const res = await page.evaluate(() => {
        const g = /** @type {any} */ (window).__g, fp = /** @type {any} */ (window).__facePreview, P = fp.fig.parts, V = fp.camera.position.constructor;
        const rk = g.rigKeyOf(g.CLASSES[fp.entry.classKey]), clips = g.CLIPS[rk], st = g.STANCE[rk];
        const saved = g.parts, shift = g._poseShift.clone(), bad = [];
        let frames = 0, maxHeel = 0, maxToe = 0, maxDorsi = 0, maxPlantar = 0, kept = true;
        const sides = [[P.legL, P.kneeL, P.ankleL], [P.legR, P.kneeR, P.ankleR]];
        for (const name of Object.keys(clips)) {
          if (/^alt|^ult/i.test(name) || !Array.isArray(clips[name])) continue;
          clips[name].forEach(/** @param {any} f @param {number} i */ (f, i) => {
            const pose = Object.assign({}, st, f), airborne = (pose.lift || 0) > 0;
            g.parts = P; g.applyPose(pose);
            const before = sides.map(([l, k]) => [l.rotation.x, k.rotation.x]);
            g.updateFootPose(P, airborne ? 0 : 1);
            g.parts = saved;
            // 足首は股・膝の角度を変えない(手書きのクリップのまま)
            sides.forEach(([l, k], j) => { if (l.rotation.x !== before[j][0] || k.rotation.x !== before[j][1]) kept = false; });
            if (airborne) return;   // 空中は足首を曲げない(今までどおり)。接地の検査はしない
            frames++;
            fp.fig.group.position.set(0, 0, 0); fp.fig.group.rotation.set(0, 0, 0); fp.fig.group.updateMatrixWorld(true);
            const inv = fp.fig.group.matrixWorld.clone().invert();
            sides.forEach(([, , ankle], j) => {
              const pts = []; const v = new V();
              ankle.children.forEach(/** @param {any} m */ m => {
                if (!m.isMesh || m.geometry.type !== 'BoxGeometry') return;
                const h = m.geometry.parameters.height; if (Math.abs(h - 0.15) > 1e-6 && Math.abs(h - 0.09) > 1e-6) return;   // ブーツとつま先の箱
                const pos = m.geometry.attributes.position;
                for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); if (Math.abs(v.y + h / 2) > 1e-6) continue;
                  const w = v.clone().applyMatrix4(m.matrixWorld); pts.push({ y: w.y, z: w.clone().applyMatrix4(inv).z }); }
              });
              pts.sort((a, b) => a.z - b.z);
              const low = Math.min(...pts.map(p => p.y)), heel = pts[0].y - low, toe = pts[pts.length - 1].y - low;
              maxHeel = Math.max(maxHeel, heel); maxToe = Math.max(maxToe, toe);
              maxDorsi = Math.max(maxDorsi, -ankle.rotation.x); maxPlantar = Math.max(maxPlantar, ankle.rotation.x);
              if (heel > 0.1005 || toe > 0.03) bad.push(`${name}[${i}] ${j ? 'R' : 'L'} heel ${heel.toFixed(3)} toe ${toe.toFixed(3)}`);
            });
          });
        }
        g._poseShift.copy(shift);
        return { frames, maxHeel, maxToe, maxDorsi: maxDorsi * 180 / Math.PI, maxPlantar: maxPlantar * 180 / Math.PI, kept, bad, hasAnkle: !!(P.ankleL && P.ankleR) };
      });
      expect(res.hasAnkle, `${job} 足首のピボット`).toBe(true);
      expect(res.frames, `${job} 検査したフレーム`).toBeGreaterThan(20);
      expect(res.kept, `${job} 股・膝の角度はクリップのまま`).toBe(true);
      expect(res.bad, `${job}`).toEqual([]);
      expect(res.maxDorsi, `${job} 背屈`).toBeLessThanOrEqual(40.01);
      expect(res.maxPlantar, `${job} 底屈`).toBeLessThanOrEqual(46.01);
    }
    expect(errors).toEqual([]);
  });

  test('ゲームの中: 歩くと足首が動く(4 職の足首のピボットが毎フレームの姿勢で更新される)', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-testmode-btn');
    await page.click('.class-card[data-key="rogue"]');
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), null, { timeout: 20_000 });
    await page.waitForTimeout(800);
    const hasAnkle = await page.evaluate(() => { const P = /** @type {any} */ (window).__g.parts; return !!(P.ankleL && P.ankleR); });
    expect(hasAnkle).toBe(true);
    await page.keyboard.down('KeyW');
    let maxAbs = 0;
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(120);
      maxAbs = Math.max(maxAbs, await page.evaluate(() => { const P = /** @type {any} */ (window).__g.parts; return Math.max(Math.abs(P.ankleL.rotation.x), Math.abs(P.ankleR.rotation.x)); }));
    }
    await page.keyboard.up('KeyW');
    expect(maxAbs, '歩きで足首が動く').toBeGreaterThan(0.05);
    expect(errors).toEqual([]);
  });

  test('ゲームの中: 影の旅人には足首が無く(ブーツは膝の子のまま)、4 職にはある', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-testmode-btn');
    await page.click('.class-card[data-key="warrior"]');
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), null, { timeout: 20_000 });
    await page.waitForTimeout(800);
    const probe = () => page.evaluate(() => { const P = /** @type {any} */ (window).__g.parts;
      // ブーツ(足の裏の箱、高さ 0.15)の親が膝か足首か
      let bootParent = null; P.kneeL.traverse(/** @param {any} n */ n => { if (n.isMesh && n.geometry && n.geometry.type === 'BoxGeometry' && Math.abs(n.geometry.parameters.height - 0.15) < 1e-6 && !bootParent) bootParent = n.parent === P.kneeL ? 'knee' : (n.parent === P.ankleL ? 'ankle' : 'other'); });
      return { ankle: !!P.ankleL, bootParent }; });
    for (const k of ['wanderer', 'warrior', 'mage', 'archer', 'rogue']) {
      expect(await page.evaluate((k) => /** @type {any} */ (window).__g.cast(k), k)).toBe(k);
      await page.waitForTimeout(200);
      const r = await probe();
      if (k === 'wanderer') expect(r, '影の旅人').toEqual({ ankle: false, bootParent: 'knee' });
      else expect(r, k).toEqual({ ankle: true, bootParent: 'ankle' });
    }
    expect(errors).toEqual([]);
  });

  test('接地の補正(B): 4 職の主要なクリップを細かく刻んで、沈んだ足だけ直し(地面より下にならない)、地面の上の足・体の下降は変えない', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-face-preview-btn');
    for (const job of ['warrior', 'mage', 'archer', 'rogue']) {
      await page.locator(`#face-preview [data-fp-job="${job}"]`).click();
      const res = await page.evaluate(() => {
        const g = /** @type {any} */ (window).__g, fp = /** @type {any} */ (window).__facePreview, P = fp.fig.parts, dims = P.legDims;
        const rk = g.rigKeyOf(g.CLASSES[fp.entry.classKey]), clips = g.CLIPS[rk], st = g.STANCE[rk];
        const saved = g.parts, shift = g._poseShift.clone(), bad = [];
        let frames = 0, corrected = 0, sinkBefore = 0, sinkAfter = 0, maxDk = 0;
        for (const name of Object.keys(clips)) {
          if (/^alt|^ult/i.test(name) || !Array.isArray(clips[name])) continue;
          const steps = 60;
          for (let i = 0; i <= steps; i++) {
            const pose = Object.assign({}, st, g.sampleClip(clips[name], i / steps));
            const ground = -((pose.lift || 0) - (pose.drop || 0));
            g.parts = P; g.applyPose(pose);
            const shiftY = g._poseShift.y;
            const orig = { L: [P.legL.rotation.x, P.kneeL.rotation.x], R: [P.legR.rotation.x, P.kneeR.rotation.x] };
            // 補正なし(足首 A だけ)の足の裏の高さ
            const lowNo = {};
            g.updateFootPose(P, 1, null);
            lowNo.L = g.legSoleLowest(dims, P.legL.rotation.x, P.kneeL.rotation.x, P.ankleL.rotation.x).lowest - ground;
            lowNo.R = g.legSoleLowest(dims, P.legR.rotation.x, P.kneeR.rotation.x, P.ankleR.rotation.x).lowest - ground;
            g.updateFootPose(P, 1, ground);
            if (g._poseShift.y !== shiftY) bad.push(`${name}@${i} 体の下降が変わった`);
            g.parts = saved;
            frames++;
            for (const [s, leg, knee, ankle] of [['L', P.legL, P.kneeL, P.ankleL], ['R', P.legR, P.kneeR, P.ankleR]]) {
              const low = g.legSoleLowest(dims, leg.rotation.x, knee.rotation.x, ankle.rotation.x).lowest - ground;
              sinkBefore = Math.min(sinkBefore, lowNo[s]); sinkAfter = Math.min(sinkAfter, low);
              const moved = leg.rotation.x !== orig[s][0] || knee.rotation.x !== orig[s][1];
              if (moved) corrected++;
              maxDk = Math.max(maxDk, knee.rotation.x - orig[s][1]);
              if (low < -0.002) bad.push(`${name}@${i} ${s} 沈み ${low.toFixed(3)}`);
              if (lowNo[s] >= 0 && moved) bad.push(`${name}@${i} ${s} 地面の上の足を動かした`);
              if (knee.rotation.x < orig[s][1] - 1e-9) bad.push(`${name}@${i} ${s} 膝を伸ばした`);
              if (moved && Math.abs(low) > 0.002) bad.push(`${name}@${i} ${s} 補正の後に接地していない ${low.toFixed(3)}`);
              // 足首(A)との整合: 背屈は 40° まで(超える時はかかとの上がり ≤ 10cm を守る)
              const phi = leg.rotation.x + knee.rotation.x + ankle.rotation.x;
              if (-ankle.rotation.x > 40 * Math.PI / 180 + 1e-6 && Math.sin(Math.max(0, phi)) * P.footHeelToToe > 0.1005) bad.push(`${name}@${i} ${s} 足首の上限`);
            }
          }
        }
        g._poseShift.copy(shift);
        return { frames, corrected, sinkBefore, sinkAfter, maxDkDeg: maxDk * 180 / Math.PI, bad: bad.slice(0, 10) };
      });
      expect(res.bad, job).toEqual([]);
      expect(res.sinkAfter, `${job} 補正の後の最大の沈み`).toBeGreaterThan(-0.002);
      if (job === 'warrior') {
        expect(res.sinkBefore, '剣士は補正なしで沈む(drop)').toBeLessThan(-0.2);
        expect(res.corrected).toBeGreaterThan(10);
      }
    }
    expect(errors).toEqual([]);
  });

  test('ゲームの中: 待機(呼吸の上下の 1 周期以上)・上位職の低い構えでは補正しない、空中では補正しない', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
    await page.click('.class-card[data-key="rogue"]');
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();   // バーサーカー(構えで体が 0.045 沈む)
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), null, { timeout: 20_000 });
    // 呼吸の上下(周期 約 4.5 秒、テスト環境ではシム時間が遅い)の 1 周期以上を、補正の判定が動いていることと一緒に見る
    let samples = 0, corrected = 0;
    for (let i = 0; i < 60; i++) {
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => { const P = /** @type {any} */ (window).__g.parts, L = P.legIKLast;
        if (!L || !L.L || !L.R) return null;
        return { c: L.L.corrected || L.R.corrected }; });
      if (!r) continue;
      samples++; if (r.c) corrected++;
    }
    expect(samples, '接地中は補正の判定が動いている').toBeGreaterThan(40);
    expect(corrected, '待機・構えでは補正しない(膝を屈伸させない)').toBe(0);
    // ジャンプ(空中)では地面を渡さない
    await page.keyboard.press('Space');
    let airNull = false;
    for (let i = 0; i < 20 && !airNull; i++) {
      await page.waitForTimeout(40);
      airNull = await page.evaluate(() => { const g = /** @type {any} */ (window).__g; return !g.state.grounded && g.parts.legIKLast.L === null; });
    }
    expect(airNull, '空中では補正しない').toBe(true);
    expect(errors).toEqual([]);
  });

});
