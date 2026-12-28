// @ts-check
/* CHARACTER-BODY-001 Phase 2-D: 5.0 頭身で胴が短くなっても、背中に収納した武器が頭・髪の殻に入らない。
   背中の収納(WEAPON_SOCKET の torso)は胴の中心からの相対値なので、胴が短くなると肩・頭へ近づく。
   旧 4.75 頭身での間隔(戦騎士 0.007 m・剣士 0.057 m)を下回らないことを、髪の殻のメッシュとの距離で確かめる
   (柄・刃の各頂点について、頭の中心から同じ方向の髪の殻の頂点までの距離を引く) */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

const JOBS = [
  { key:'warrior', job:null,           name:'剣士',   min:0.05 },
  { key:'warrior', job:'battleKnight', name:'戦騎士', min:0.007 },
  { key:'archer',  job:null,           name:'弓師',   min:0.05 },
  { key:'archer',  job:'hawkEye',      name:'鷹の目', min:0.05 },
];

for (const j of JOBS) {
  test(`${j.name}: 背中の武器は髪の殻の外(5.0 頭身)`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await page.route('**/__legacy-core-concatenated.js*', async route => {
      const r = await route.fetch({ maxRetries: 3 }); const body = await r.text();
      await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, get parts(){ return playerMixerParts; }, get player(){ return player; }, get camera(){ return camera; } };` });
    });
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
    await page.click(`.class-card[data-key="${j.key}"]`);
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    if (j.job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), { timeout: 20_000 });
    // 非戦闘で収納しきるまで待つ(weapon-stow.spec と同じ: 実時間で 10 秒前後)
    await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon && g.state.weapon.blend > 0.98; }, null, { timeout: 40_000 });
    const r = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, P = g.parts, V = g.camera.position.constructor;
      g.player.updateMatrixWorld(true);
      const head = P.headGroupParts[0].getWorldPosition(new V());
      const hair = P.headGroupParts[1], hp = hair.geometry.attributes.position, dirs = [];
      const v = new V();
      for (let i = 0; i < hp.count; i++) { const e = v.fromBufferAttribute(hp, i).applyMatrix4(hair.matrixWorld).clone().sub(head); const l = e.length(); dirs.push([e.divideScalar(l), l]); }
      let min = Infinity;
      P.weapon.traverse(/** @param {any} n */ n => { if (!n.isMesh || !n.visible) return; const pos = n.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const d = v.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld).clone().sub(head); const len = d.length(); d.divideScalar(len);
          let best = -2, rr = 0; for (const [e, l] of dirs) { const c = e.dot(d); if (c > best) { best = c; rr = l; } }
          min = Math.min(min, len - rr);
        } });
      return { clearance: min, heads: P.build.stature / (2 * P.build.headR) };
    });
    expect(r.heads).toBeCloseTo(5.0, 2);
    expect(r.clearance, `${j.name}: 背中の武器と髪の殻の間隔 ${r.clearance.toFixed(3)} m`).toBeGreaterThanOrEqual(j.min);
    expect(errors).toEqual([]);
  });
}
