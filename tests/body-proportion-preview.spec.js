// @ts-check
/* 体型(頭身)の比較(CHARACTER-BODY-001。?dev=1 の顔確認モードだけ)。Phase 2 で 5.0 頭身を採用(ゲームの BUILD)。
     ・旧 4.75 / 4.5 / 5.0(採用 = ゲームの BUILD)/ 5.5 頭身を切り替えられ、組み立てた姿の BUILD がその行になる(身長は同じ・頭の大きさで頭身)
     ・股関節のピボットが骨盤の中(ベルトより下)へ下がり、足の裏は床のまま
     ・ゲームの BUILD(剣士・弓師・影の旅人)は開く前と同じ値・同じオブジェクトのまま
     ・姿勢: A ポーズ / 待機 / 踏み込み / ひねり / 跳躍(ゲームのクリップから選ぶ)。A ポーズは武器を出さない
     ・並べる(4 体)・素体(衣装を隠す)・全身ワイヤー
     ・ゲームのシーン・プレイヤーを変えない。console.error(checkBuild の不整合を含む)を出さない
   iPhone の縦画面(390×844)で操作する。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

async function expose(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, BUILD, get parts(){ return playerMixerParts; }, get player(){ return player; }, get scene(){ return scene; } };` });
  });
}
const gameSnapshot = page => page.evaluate(() => {
  const g = /** @type {any} */ (window).__game;
  return { sceneN: g.scene.children.length, job: g.state.job, classKey: g.state.classDef && g.state.classDef.key, partsKeys: Object.keys(g.parts).length };
});
const buildSnapshot = page => page.evaluate(() => {
  const B = /** @type {any} */ (window).__game.BUILD;
  const w = /** @type {any} */ (window); if (!w.__buildRefs) w.__buildRefs = { warrior: B.warrior, archer: B.archer, wanderer: B.wanderer };
  return JSON.stringify({ warrior: B.warrior, archer: B.archer, wanderer: B.wanderer });
});
/* 組み立てた姿の読み取り */
const figInfo = page => page.evaluate(() => {
  const fp = /** @type {any} */ (window).__facePreview, f = fp.fig, P = f.parts, B = P.build;
  const V = fp.camera.position.constructor;
  f.group.updateMatrixWorld(true);
  // 足の裏: ブーツ(素体の印つき)の最下点
  let footMin = Infinity;
  f.group.traverse(n => {
    if (!n.isMesh || !n.userData.bodyCore || !n.geometry) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    const bb = n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld);
    footMin = Math.min(footMin, bb.min.y);
  });
  const hip = P.legL.getWorldPosition(new V());
  return {
    headR: B.headR, stature: B.stature, hipY: B.hipY, drop: B.hipJointDrop || 0, heads: B.stature / (2 * B.headR),
    hipJointY: hip.y - f.group.position.y, footMin: footMin - f.group.position.y,
    armLz: P.armL.rotation.z, legSplit: Math.abs(P.legL.rotation.x - P.legR.rotation.x), waistYaw: Math.abs(P.waist.rotation.y),
    lift: f.group.position.y, weaponVisible: !!(P.weapon && P.weapon.visible),
    info: fp.bodyInfo.textContent, figs: fp.figs.length, bodyKeys: fp.figs.map(x => x.bodyKey),
  };
});

test.describe('体型の比較プロトタイプ(CHARACTER-BODY-001 Phase 1)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('4.5 / 5.0 / 5.5 頭身・姿勢・並べる・素体・ワイヤーが効き、ゲームの BUILD とシーンは変わらない', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await expose(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体で確かめる(新しい姿の確認は review-*.spec.js)
    const before = await gameSnapshot(page);
    const build0 = await buildSnapshot(page);
    await page.click('#open-face-preview-btn');
    await expect(page.locator('#face-preview')).toBeVisible();
    // 縦画面: 体型・姿勢のボタンが画面に収まり、表示の領域は縦の半分以上
    const stage = await page.locator('#face-preview .fp-stage').boundingBox();
    expect(stage && stage.height).toBeGreaterThan(844 * 0.5);
    for (const b of await page.locator('#face-preview [data-fp-body], #face-preview [data-fp-pose], #face-preview [data-fp-toggle], #face-preview [data-fp-feet]').all()) {
      const r = await b.boundingBox();
      expect(r && r.x >= 0 && r.x + r.width <= 390 && r.y + r.height <= 844).toBe(true);
    }
    await expect(page.locator('#face-preview [data-fp-body]')).toHaveText(['旧4.75', '4.5', '5.0採用', '5.5']);
    // 足の比較(足首 A・接地の補正 B)は 1 つのボタンで「A+B → A → off」を切り替える
    const feet = page.locator('#face-preview [data-fp-feet]');
    await expect(feet).toHaveText('足 A+B');
    await feet.click(); await expect(feet).toHaveText('足 A');
    expect(await page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview; return [fp.noIK, fp.noAnkle]; })).toEqual([true, false]);
    await feet.click(); await expect(feet).toHaveText('足 off');
    expect(await page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview; return [fp.noIK, fp.noAnkle]; })).toEqual([true, true]);
    await feet.click(); await expect(feet).toHaveText('足 A+B');

    // 旧 4.75: Phase 2 の前の剣士の行(股関節はベルトの 0.03 上)
    await page.click('#face-preview [data-fp-body="legacy"]');
    let f = await figInfo(page);
    expect(f.headR).toBe(0.2674);
    expect(f.drop).toBe(0);
    expect(f.hipJointY).toBeCloseTo(f.hipY + 0.03, 4);
    expect(f.info).toContain('4.75頭身');
    // 5.0 採用: ゲームの剣士の行そのもの(Phase 2)
    await page.click('#face-preview [data-fp-body="current"]');
    f = await figInfo(page);
    expect(f.headR).toBe(0.254);
    expect(f.drop).toBe(0.2);
    expect(await page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview; return fp.fig.parts.build === /** @type {any} */ (window).__game.BUILD.warrior; })).toBe(true);

    for (const [key, heads] of [['4.5', 4.5], ['current', 5.0], ['5.5', 5.5]]) {
      await page.click(`#face-preview [data-fp-body="${key}"]`);
      f = await figInfo(page);
      expect(f.heads, `${key} の頭身`).toBeCloseTo(/** @type {number} */ (heads), 2);
      expect(f.stature, '身長は同じ').toBe(2.54);
      expect(f.drop, '股関節を骨盤の中へ').toBeGreaterThan(0.1);
      expect(f.hipJointY, '股関節 = ベルト + 0.03 - 下げ幅').toBeCloseTo(f.hipY + 0.03 - f.drop, 4);
      expect(f.hipJointY).toBeLessThan(f.hipY);
      expect(Math.abs(f.footMin), `${key} の足の裏は床`).toBeLessThan(0.02);
      expect(f.info).toContain(`${(/** @type {number} */ (heads)).toFixed(2)}頭身`);
    }
    expect(await buildSnapshot(page), '組み立ての後もゲームの BUILD は同じ値').toBe(build0);

    // 姿勢(5.5 のまま)
    await page.click('#face-preview [data-fp-weapon]');   // 武器を出す設定でも A ポーズでは出さない
    await page.click('#face-preview [data-fp-pose="apose"]');
    f = await figInfo(page);
    expect(f.armLz).toBeCloseTo(-0.62, 3);
    expect(f.weaponVisible).toBe(false);
    await page.click('#face-preview [data-fp-pose="idle"]');
    f = await figInfo(page);
    expect(f.weaponVisible).toBe(true);
    await page.click('#face-preview [data-fp-pose="lunge"]');
    f = await figInfo(page);
    expect(f.legSplit, '踏み込み: 脚が前後に開く').toBeGreaterThan(0.4);
    expect(f.info).toMatch(/踏み込み\(warrior\.\w+\[\d+\]\)/);
    await page.click('#face-preview [data-fp-pose="twist"]');
    f = await figInfo(page);
    expect(f.waistYaw, 'ひねり: 腰が回る').toBeGreaterThan(0.6);
    await page.click('#face-preview [data-fp-pose="jump"]');
    f = await figInfo(page);
    expect(f.lift, '跳躍: 体が浮く').toBeGreaterThan(0.1);
    await page.click('#face-preview [data-fp-weapon]');

    // 並べる: 4 体(現行・4.5・5.0・5.5)。横から見る時は 4 体を回す(カメラは正面のまま)
    await page.click('#face-preview [data-fp-pose="apose"]');
    await page.click('#face-preview [data-fp-toggle="lineup"]');
    f = await figInfo(page);
    expect(f.figs).toBe(4);
    expect(f.bodyKeys).toEqual(['legacy', '4.5', 'current', '5.5']);
    const lineup = () => page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview;
      return { heads: fp.figs.map(x => +(x.parts.build.stature / (2 * x.parts.build.headR)).toFixed(2)), rot: fp.figs.map(x => +x.group.rotation.y.toFixed(3)), xs: fp.figs.map(x => +x.group.position.x.toFixed(2)) }; });
    let L = await lineup();
    expect(L.heads).toEqual([4.75, 4.5, 5, 5.5]);
    expect(f.info, '並べる時は 4 体それぞれの値').toContain('4.75 / 4.50 / 5.00 / 5.50頭身');
    expect(new Set(L.xs).size).toBe(4);
    await page.click('#face-preview [data-fp-view="side"]');
    L = await lineup();
    L.rot.forEach(r => expect(r).toBeCloseTo(-Math.PI / 2, 2));
    await page.click('#face-preview [data-fp-view="front"]');

    // 素体: 衣装を隠し、体のメッシュは見える。戻すと元の表示
    const bare = () => page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview; let decor = 0, core = 0;
      fp.figs.forEach(x => { const inP = new Set(); x.parts.headLookPivot.traverse(n => inP.add(n));
        x.group.traverse(n => { if (!n.isMesh || inP.has(n) || n.userData.isOutline || n.userData.isXray || !n.visible) return; if (n.userData.bodyCore) core++; else decor++; }); });
      return { decor, core }; });
    const shown = await bare();
    expect(shown.decor, '剣士はコート等の衣装がある').toBeGreaterThan(0);
    await page.click('#face-preview [data-fp-toggle="bare"]');
    const b1 = await bare();
    expect(b1.decor).toBe(0);
    expect(b1.core).toBe(shown.core);
    await page.click('#face-preview [data-fp-toggle="bare"]');
    expect(await bare()).toEqual(shown);

    // 全身ワイヤー: 胴が線になり、戻すと元の Material
    const torsoWire = () => page.evaluate(() => !!(/** @type {any} */ (window).__facePreview.fig.parts.torso.material.wireframe));
    await page.click('#face-preview [data-fp-toggle="bodyWire"]');
    expect(await torsoWire()).toBe(true);
    await page.click('#face-preview [data-fp-toggle="bodyWire"]');
    expect(await torsoWire()).toBe(false);
    // 上位職(魔導士): シーン直下の装飾(オーラ等)も姿と一緒に並び、素体では隠れる(Review Minor-2)
    await page.locator('#face-preview [data-fp-job]').nth(3).click();
    const extras = () => page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview;
      return fp.figs.map(f => ({ n: f.extras.length, dx: f.extras.map(e => +(e.position.x - e.userData.fpBaseX - f.group.position.x).toFixed(4)),
        shown: f.extras.filter(e => e.visible).length })); });
    let E = await extras();
    expect(E.length).toBe(4);
    expect(E[0].n, '魔導士はシーン直下の装飾を持つ').toBeGreaterThan(0);
    E.forEach(e => e.dx.forEach(d => expect(d).toBe(0)));
    await page.click('#face-preview [data-fp-toggle="bare"]');
    (await extras()).forEach(e => expect(e.shown).toBe(0));
    await page.click('#face-preview [data-fp-toggle="bare"]');
    expect((await extras()).map(e => e.shown)).toEqual(E.map(e => e.shown));
    await page.click('#face-preview [data-fp-toggle="lineup"]');

    // 弓師でも同じ案で組み立てられる(身長は弓師の行のまま)
    await page.locator('#face-preview [data-fp-job="archer"]').click();
    await page.click('#face-preview [data-fp-body="current"]');
    f = await figInfo(page);
    expect(f.stature).toBe(2.40);
    expect(f.heads).toBeCloseTo(5.0, 2);
    expect(Math.abs(f.footMin)).toBeLessThan(0.02);
    // Phase 2: 4 職(と上位職)のゲームの姿が 5.0 頭身・股関節は骨盤の中・足の裏は床
    for (const job of ['warrior', 'battleKnight', 'mage', 'archmage', 'archer', 'hawkEye', 'rogue', 'berserker']) {
      await page.locator(`#face-preview [data-fp-job="${job}"]`).click();
      f = await figInfo(page);
      expect(f.heads, `${job} 5.0 頭身`).toBeCloseTo(5.0, 2);
      expect(f.drop, `${job} 股関節を骨盤の中へ`).toBeGreaterThan(0.15);
      expect(Math.abs(f.footMin), `${job} 足の裏は床`).toBeLessThan(0.02);
    }
    // 盗賊の腰のナイフ・ポーチ(Phase 2-C): ベルトと股下の間(太腿の中ほどに浮かない)
    await page.locator('#face-preview [data-fp-job="rogue"]').click();
    const belt = await page.evaluate(() => { const fp = /** @type {any} */ (window).__facePreview, P = fp.fig.parts, A = P.anchors;
      const V = fp.camera.position.constructor, out = [];
      fp.fig.group.traverse(n => { if (n.isMesh && n.geometry && n.geometry.type === 'BoxGeometry' && n.parent === P.waist
        && (n.geometry.parameters.height === 0.22 || n.geometry.parameters.height === 0.16)) out.push(n.getWorldPosition(new V()).y); });
      return { ys: out, belt: A.belt, crotch: A.crotch, knee: A.knee }; });
    expect(belt.ys.length).toBe(2);
    belt.ys.forEach(y => { expect(y).toBeLessThan(belt.belt); expect(y).toBeGreaterThan(belt.crotch - 0.05); });
    await page.screenshot({ path: test.info().outputPath('body-proportion-390x844.png') });

    // 閉じる → ゲームのシーン・プレイヤー・BUILD は開く前のまま(同じオブジェクト)
    await page.click('#face-preview [data-fp-close]');
    await expect(page.locator('#face-preview')).toHaveCount(0);
    expect(await gameSnapshot(page)).toEqual(before);
    expect(await page.evaluate(() => { const B = /** @type {any} */ (window).__game.BUILD, R = /** @type {any} */ (window).__buildRefs;
      return B.warrior === R.warrior && B.archer === R.archer && B.wanderer === R.wanderer; })).toBe(true);
    expect(await page.evaluate(() => { const B = /** @type {any} */ (window).__game.BUILD; return JSON.stringify({ warrior: B.warrior, archer: B.archer, wanderer: B.wanderer }); })).toBe(build0);
    expect(errors).toEqual([]);
  });

  test.describe('横画面', () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    test('体型の情報の行は表示の領域を削らない(Review Minor-3)', async ({ page }) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await openGame(page, { query: '&costume=old' });   // 以前の体で確かめる(新しい姿の確認は review-*.spec.js)
      await page.click('#open-face-preview-btn');
      const w0 = (await page.locator('#face-preview .fp-stage').boundingBox())?.width || 0;
      await page.click('#face-preview [data-fp-body="current"]');
      await expect(page.locator('#face-preview .fp-body-info')).toContainText('5.00頭身');
      const w1 = (await page.locator('#face-preview .fp-stage').boundingBox())?.width || 0;
      expect(w0).toBeGreaterThan(844 * 0.5);
      expect(Math.abs(w1 - w0)).toBeLessThan(1);
      expect(errors).toEqual([]);
    });
  });
});
