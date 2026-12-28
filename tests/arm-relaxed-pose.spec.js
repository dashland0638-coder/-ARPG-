// @ts-check
/* CHARACTER-POSE-001 P1(Human 承認 2026-11-30): 腕の休め姿勢。
   ゲームの中で、非戦闘で止まって武器を収納しきった待機(STANCE_RELAXED + JOB_RELAXED_STANCE、呼吸の揺れ込み)の腕を測る。
   ・衣装を着た正面の輪郭から、肘が 2cm 以上外・手が 1cm 以上外(魔法使い・魔導士の杖を持つ右手は例外で、位置を変えない)
   ・手は横へ広げすぎない(手の輪郭からの距離 ≤ 9cm)・前腕は太腿の横へ戻る(手が肘より 4cm 以上外へ出ない)・手が体の前へ出ない
   ・盗賊・バーサーカー: 手と腰の短剣の位置関係を保つ(手から短剣までの距離が旧より 3cm 以上離れない)
   輪郭: 腕・頭・武器を除く、見えている体(衣装込み)の三角形を、肘・手の高さの水平面で切った断面の、その側の最も外側。
   肘は上腕の太さ(build.upper)・手は手の半径(build.forearm × 1.12)の分を引く。
   弓師の矢筒(背中の後ろの長い円柱)と盗賊の腰の小物(短剣の位置関係を別に見る)は輪郭に入れない。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, installVisibleBody } from './helpers.js';

const JOBS = [
  { key:'warrior', job:null,           name:'剣士' },
  { key:'warrior', job:'battleKnight', name:'戦騎士' },
  { key:'mage',    job:null,           name:'魔法使い', staffHand:[0.194, 1.044, 0.114] },
  { key:'mage',    job:'archmage',     name:'魔導士',   staffHand:[0.192, 1.045, 0.119] },
  { key:'archer',  job:null,           name:'弓師' },
  { key:'archer',  job:'hawkEye',      name:'鷹の目' },
  { key:'rogue',   job:null,           name:'盗賊',         dagger:{ L:0.293, R:0.288 } },
  { key:'rogue',   job:'berserker',    name:'バーサーカー', dagger:{ L:0.364, R:0.319 } },
];
/* staffHand: 杖を持つ右手の位置(体のローカル、m。P1 前と同じ計測)。dagger: 手から腰の短剣(収納位置)までの距離の P1 前の値(m) */

for (const j of JOBS) {
  test(`${j.name}: 休め姿勢の肘・手が衣装の輪郭の外`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await page.route('**/__legacy-core-concatenated.js*', async route => {
      const r = await route.fetch({ maxRetries: 3 }); const body = await r.text();
      await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, THREE, get parts(){ return playerMixerParts; }, get player(){ return player; }, get camera(){ return camera; } };` });
    });
    await installVisibleBody(page);
    await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
    await page.click(`.class-card[data-key="${j.key}"]`);
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    if (j.job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), { timeout: 20_000 });
    await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon && g.state.weapon.blend > 0.98; }, null, { timeout: 40_000 });
    await page.waitForTimeout(1500);
    // 呼吸の揺れの 1 周期ぶん、数回測って最も悪い値を見る
    const samples = [];
    for (let i = 0; i < 6; i++) {
      samples.push(await page.evaluate(([cls]) => {
        const g = /** @type {any} */ (window).__game, P = g.parts, V = g.camera.position.constructor, root = P.waist.parent;   // 体の組み(player の中の、足元の影・輪・軌跡を含まない)
        root.updateMatrixWorld(true);
        const inv = root.matrixWorld.clone().invert();
        const excl = new Set(); [P.armL, P.armR, P.headLookPivot, P.weapon, P.offhandWeapon].forEach(o => o && o.traverse(n => excl.add(n)));
        const isGear = n => (cls === 'rogue' && n.parent === P.waist && (n.geometry.type === 'ConeGeometry' || n.geometry.type === 'BoxGeometry') && n.position.y < 0)
          || (cls === 'archer' && n.parent === P.waist && n.geometry.type === 'CylinderGeometry' && (n.geometry.computeBoundingBox(), n.geometry.boundingBox.max.y - n.geometry.boundingBox.min.y > 0.4));
        const tris = [], a = new V(), b = new V(), c = new V();
        // 見えている体 = カメラが描く層の上のメッシュ。GLB の衣装(SkinnedMesh)は今の姿勢で焼き、腕・頭の骨が動かす三角形を除く(helpers.js)
        /** @type {any} */ (window).__visibleBody(g.THREE, root, excl, g.camera, isGear).forEach(n => {
          const pos = n.geometry.attributes.position, idx = n.geometry.index, M = n.matrixWorld.clone().premultiply(inv), cnt = idx ? idx.count : pos.count;
          for (let i = 0; i < cnt; i += 3) { const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i+1) : i+1, i2 = idx ? idx.getX(i+2) : i+2;
            a.fromBufferAttribute(pos, i0).applyMatrix4(M); b.fromBufferAttribute(pos, i1).applyMatrix4(M); c.fromBufferAttribute(pos, i2).applyMatrix4(M);
            tris.push([a.x,a.y,b.x,b.y,c.x,c.y]); } });
        const halfW = (y, side) => { let m = 0;
          for (const t of tris) for (let e = 0; e < 3; e++) { const x1 = t[e*2], y1 = t[e*2+1], x2 = t[(e*2+2)%6], y2 = t[(e*2+3)%6];
            if ((y1 - y) * (y2 - y) > 0 || y1 === y2) continue;
            const x = x1 + (x2 - x1) * (y - y1) / (y2 - y1); if (x * side > m) m = x * side; }
          return m; };
        const B = P.build, local = o => o.getWorldPosition(new V()).applyMatrix4(inv);
        const arm = side => { const sg = side === 'L' ? -1 : 1;   // 体のローカルで左が −x
          const el = local(side === 'L' ? P.elbowL : P.elbowR), hd = local(side === 'L' ? P.handL : P.handR);
          const dag = [P.weapon, P.offhandWeapon].filter(Boolean).map(w => local(w)).reduce((m, w) => Math.min(m, w.distanceTo(hd)), 9);
          return { eGap: el.x * sg - B.upper - halfW(el.y, sg), hGap: hd.x * sg - B.forearm * 1.12 - halfW(hd.y, sg),
            fore: (hd.x - el.x) * sg, hZ: hd.z, hand: [hd.x, hd.y, hd.z], dagger: dag }; };
        return { L: arm('L'), R: arm('R') };
      }, [j.key]));
      await page.waitForTimeout(400);
    }
    const worst = side => ({
      eGap: Math.min(...samples.map(s => s[side].eGap)), hGap: Math.min(...samples.map(s => s[side].hGap)),
      hGapMax: Math.max(...samples.map(s => s[side].hGap)), fore: Math.max(...samples.map(s => s[side].fore)),
      hZ: Math.max(...samples.map(s => s[side].hZ)), dagger: Math.max(...samples.map(s => s[side].dagger)),
      hand: samples[0][side].hand });
    const L = worst('L'), R = worst('R');
    console.log(`[arm-relaxed] ${j.job || j.key} L ${JSON.stringify(L)} R ${JSON.stringify(R)}`);
    const sides = j.staffHand ? [['L', L]] : [['L', L], ['R', R]];
    for (const [s, m] of sides) {
      expect(m.eGap, `${s} 肘が輪郭の 2cm 外`).toBeGreaterThanOrEqual(0.02);
      expect(m.hGap, `${s} 手が輪郭の 1cm 外`).toBeGreaterThanOrEqual(0.01);
      expect(m.hGapMax, `${s} 手を横へ広げすぎない`).toBeLessThanOrEqual(0.09);
      expect(m.fore, `${s} 前腕は太腿の横へ戻る`).toBeLessThanOrEqual(0.04);
      expect(m.hZ, `${s} 手が体の前へ出ない`).toBeLessThanOrEqual(0.16);
    }
    if (j.staffHand) {   // 杖の右手は今の位置と握りのまま(P1 の例外)。呼吸の揺れの分だけ許す
      const d = Math.hypot(...R.hand.map((v, i) => v - j.staffHand[i]));
      expect(d, '杖の右手の位置').toBeLessThanOrEqual(0.015);
    }
    if (j.dagger) for (const [s, m] of [['L', L], ['R', R]])
      expect(m.dagger, `${s} 手と腰の短剣の位置関係(旧より 3cm 以上離れない)`).toBeLessThanOrEqual(j.dagger[s] + 0.03);
    expect(errors).toEqual([]);
  });
}
