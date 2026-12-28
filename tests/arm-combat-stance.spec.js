// @ts-check
/* CHARACTER-POSE-001 P3(段階的な試作。DEC-042 / DEC-043): 戦闘待機の肘の向き(基本職 4 職)。
   ゲームの中で、静止中の戦闘待機(武器を抜き、戦闘態勢を保つ)の腕を、同じフレームの
   「回す前(現状)」と「回した後(試作)」で比べる。回す前の肩・肘は stanceElbowPre に残る。
   ・手の位置・武器の位置と向き・もう一方の武器は変わらない(魔法使いの左手だけは例外で、外・前へ少し動く)
   ・対象の肘は外へ動く(盗賊は小さく)。対象外の腕(杖の右手・弓の引き手)は動かない
   ・肘・前腕の中点が、新しく体の中へ入らない(P2 と同じ光線の判定)
   ・攻撃の始まり・終わり、静止 ↔ 歩行で、この層が足す回転の速さは 6 rad/s 以下(ゲームの時間)
   ・上位職(試作の範囲外)では何も足さない
   時間はゲームの時間(updatePlayer に渡る dt の和)で測る。テストのために、その和だけを足す。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

/* out = 同じ時刻の現状から肘が外へ動く量の範囲(m)。目標 3〜5 cm(盗賊は小さく)。上限の 0.002 は計測の丸めの余裕 */
const JOBS = [
  /* 剣士・盗賊: DEC-045(P3R)で構えを W-A3 / R-A4 へ変え、肘の上乗せは 0 になった(仕様の変更。
     新しい構えでは肘が体へめり込まないことを tests/combat-stance-p3r.spec.js で確かめる) */
  { key: 'warrior', name: '剣士',     out: { L: [0, 0], R: [0, 0] } },
  { key: 'rogue',   name: '盗賊',     out: { L: [0, 0], R: [0, 0] } },
  { key: 'mage',    name: '魔法使い', out: { L: [0.03, 0.052], R: [0, 0] }, movesHandL: true },
  { key: 'archer',  name: '弓師',     out: { L: [0.03, 0.052], R: [0, 0] } },
];

async function boot(page, key, upper) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 }); let body = await r.text();
    const a = '      updatePlayer(dt);\n';
    if (!body.includes(a)) throw new Error('updatePlayer の呼び出しが見つからない');
    body = body.replace(a, a + '      window.__simT = (window.__simT || 0) + dt;\n');
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, THREE, armWeaponNow, updateGrip, stanceElbowPre, stanceElbowK, get parts(){ return playerMixerParts; }, get player(){ return player; } };` });
  });
  await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${key}"]`);
  if (upper) {
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  }
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon && g.state.weapon.blend > 0.98; }, null, { timeout: 40_000 });
  await page.evaluate(([cls]) => {
    const w = /** @type {any} */ (window), g = w.__game, P = g.parts, T = g.THREE;
    // 体のローカル(左 −x・前 +z)の肘・手・武器と、体の中への侵入(腕・頭・武器を除く見えている体の三角形への光線の交差の偶奇)
    w.__m = () => {
      const root = P.waist.parent; g.player.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
      const excl = new Set(); [P.armL, P.armR, P.headLookPivot, P.weapon, P.offhandWeapon].forEach(o => o && o.traverse(x => excl.add(x)));
      const body = [];
      root.traverse(x => { if (!x.isMesh || excl.has(x) || x.userData.isOutline || x.userData.isXray || !x.geometry) return; for (let p = x; p; p = p.parent) if (p.visible === false) return; body.push(x); });
      const ray = new T.Raycaster();
      const inside = pt => { let k = 0; for (const dir of [new T.Vector3(1,0,0), new T.Vector3(-1,0,0), new T.Vector3(0,0,1)]) { ray.set(pt, dir); const by = {}; ray.intersectObjects(body, false).forEach(h => by[h.object.id] = (by[h.object.id] || 0) + 1); if (Object.values(by).some(v => v % 2 === 1)) k++; } return k >= 2; };
      const wp = o => o.getWorldPosition(new T.Vector3()), local = o => wp(o).applyMatrix4(inv).toArray();
      const out = {};
      for (const sd of ['L', 'R']) {
        const mid = wp(P['elbow' + sd]).add(wp(P['hand' + sd])).multiplyScalar(0.5);
        out[sd] = { elbow: local(P['elbow' + sd]), hand: local(P['hand' + sd]), elbowIn: inside(wp(P['elbow' + sd])), midIn: inside(mid) };
      }
      g.updateGrip(P, g.state.weapon);
      out.weapon = P.weapon ? local(P.weapon) : null;
      out.weaponQ = P.weapon ? P.weapon.getWorldQuaternion(new T.Quaternion()).toArray() : null;
      out.offhand = P.offhandWeapon ? local(P.offhandWeapon) : null;
      return out;
    };
    // 同じフレームの現状(回す前)と試作を測る
    w.__pair = () => {
      g.state.paused = true;
      const nw = w.__m();
      const cur = { shL: P.armL.rotation.toArray().slice(0, 3), shR: P.armR.rotation.toArray().slice(0, 3), elL: P.elbowL.rotation.x, elR: P.elbowR.rotation.x };
      const pre = g.stanceElbowPre;
      P.armL.rotation.set(pre.shL[0], pre.shL[1], pre.shL[2]); P.armR.rotation.set(pre.shR[0], pre.shR[1], pre.shR[2]);
      P.elbowL.rotation.x = pre.elL; P.elbowR.rotation.x = pre.elR;
      const od = w.__m();
      P.armL.rotation.set(cur.shL[0], cur.shL[1], cur.shL[2]); P.armR.rotation.set(cur.shR[0], cur.shR[1], cur.shR[2]);
      P.elbowL.rotation.x = cur.elL; P.elbowR.rotation.x = cur.elR;
      g.player.updateMatrixWorld(true); g.updateGrip(P, g.state.weapon);
      g.state.paused = false;
      return { nw, od, k: g.stanceElbowK.x };
    };
    // この層が足した回転(回す前との差)の、フレームごとの変化の速さ(ゲームの時間)
    w.__rec = null;
    w.__startRec = () => {
      const rec = w.__rec = { f: [] }; let last = null;
      const qp = e => new T.Quaternion().setFromEuler(new T.Euler(e[0], e[1], e[2]));
      const tick = () => {
        if (w.__rec !== rec) return;
        const pre = g.stanceElbowPre;
        const c = { L: P.armL.quaternion.angleTo(qp(pre.shL)) + Math.abs(P.elbowL.rotation.x - pre.elL),
                    R: P.armR.quaternion.angleTo(qp(pre.shR)) + Math.abs(P.elbowR.rotation.x - pre.elR), t: w.__simT || 0, sw: !!g.state.swinging, k: g.stanceElbowK.x };
        if (last && c.t > last.t) rec.f.push({ rate: Math.max(Math.abs(c.L - last.L), Math.abs(c.R - last.R)) / (c.t - last.t), sw: c.sw, k: c.k });
        last = c; requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    w.__stopRec = () => { const r = w.__rec; w.__rec = null; return r; };
  }, [key]);
  await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
  await page.waitForTimeout(3000);
}

for (const j of JOBS) {
  test(`${j.name}: 静止中の戦闘待機で肘が外へ・手と武器は同じ・攻撃と歩行の切り替えが滑らか`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await boot(page, j.key, false);
    const pairs = [];
    for (let i = 0; i < 5; i++) { pairs.push(await page.evaluate(() => /** @type {any} */ (window).__pair())); await page.waitForTimeout(200); }
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const p of pairs) {
      expect(p.k, '静止中の戦闘待機で量が入りきる').toBeGreaterThan(0.97);
      for (const sd of ['L', 'R']) {
        const sg = sd === 'L' ? -1 : 1, [lo, hi] = j.out[sd];
        const out = (p.nw[sd].elbow[0] - p.od[sd].elbow[0]) * sg;
        if (hi === 0) {
          expect(d(p.nw[sd].elbow, p.od[sd].elbow), `${sd}: 対象外の腕は動かない`).toBeLessThan(1e-4);
        } else {
          expect(out, `${sd}: 肘が外へ動く量`).toBeGreaterThanOrEqual(lo);
          expect(out, `${sd}: 肘が外へ動く量`).toBeLessThanOrEqual(hi);
        }
        // 新しく体の中へ入らない(現状で入っている肘は、入ったままでも可。剣士の左肘は衣装の中 = 残課題)
        if (p.nw[sd].elbowIn) expect(p.od[sd].elbowIn, `${sd}: 肘が新しく体の中へ入った`).toBe(true);
        if (p.nw[sd].midIn) expect(p.od[sd].midIn, `${sd}: 前腕が新しく体の中へ入った`).toBe(true);
        if (j.movesHandL && sd === 'L') {
          const dh = p.nw.L.hand.map((v, i) => v - p.od.L.hand[i]);
          expect(dh[0], '魔法使いの左手: 外へ').toBeLessThan(-0.005);
          expect(dh[2], '魔法使いの左手: 前へ').toBeGreaterThan(0.005);
          expect(d(p.nw.L.hand, p.od.L.hand), '魔法使いの左手: 動かしすぎない').toBeLessThan(0.04);
        } else {
          expect(d(p.nw[sd].hand, p.od[sd].hand), `${sd}: 手の位置`).toBeLessThan(0.002);
        }
      }
      if (p.nw.weapon) {
        expect(d(p.nw.weapon, p.od.weapon), '武器の位置').toBeLessThan(0.002);
        expect(Math.max(...p.nw.weaponQ.map((v, i) => Math.abs(v - p.od.weaponQ[i]))), '武器の向き').toBeLessThan(0.002);
      }
      if (p.nw.offhand) expect(d(p.nw.offhand, p.od.offhand), 'もう一方の武器の位置').toBeLessThan(0.002);
    }
    // 攻撃の始まり・終わり
    await page.evaluate(() => /** @type {any} */ (window).__startRec());
    // 記録が攻撃の前のフレームを含むよう、数フレーム記録してから押す
    await page.waitForFunction(() => (/** @type {any} */ (window).__rec.f.length >= 3), null, { timeout: 10_000 });
    await page.keyboard.press('KeyJ'); await page.waitForTimeout(1500);
    await page.keyboard.press('KeyJ'); await page.waitForTimeout(1500);
    const atk = await page.evaluate(() => /** @type {any} */ (window).__stopRec());
    expect(atk.f.length).toBeGreaterThan(10);
    expect(atk.f.some(f => f.sw), '攻撃が実際に出た').toBe(true);
    const firstSw = atk.f.findIndex(f => f.sw);
    // 攻撃の出だし(振りの前のスキルの動きを含む)で量は下がり始めるので、振りより前の最大を見る
    expect(Math.max(...atk.f.slice(0, Math.max(1, firstSw)).map(f => f.k)), '攻撃の前は量が入っていた').toBeGreaterThan(0.5);
    expect(Math.max(...atk.f.map(f => f.rate)), '攻撃の始まり・終わりでこの層が足す回転の速さ(rad/s)').toBeLessThanOrEqual(6);
    // 静止 → 歩行 → 静止(構えたまま)
    await page.waitForTimeout(800);
    await page.evaluate(() => /** @type {any} */ (window).__startRec());
    // 歩く・止まる時間はゲームの時間で数える(負荷で描画が遅いとゲームの時間は実時間より遅れる)
    const simNow = () => page.evaluate(() => /** @type {any} */ (window).__simT || 0);
    let t0 = await simNow();
    await page.keyboard.down('KeyW');
    await page.waitForFunction(t => (/** @type {any} */ (window).__simT || 0) >= t + 0.8, t0, { timeout: 20_000 });
    await page.keyboard.up('KeyW');
    t0 = await simNow();
    await page.waitForFunction(t => (/** @type {any} */ (window).__simT || 0) >= t + 1.0, t0, { timeout: 20_000 });
    const walk = await page.evaluate(() => /** @type {any} */ (window).__stopRec());
    const ks = walk.f.map(f => f.k);
    expect(Math.min(...ks), '歩いている間は外れる').toBeLessThan(0.05);
    expect(ks[ks.length - 1], '止まると戻る').toBeGreaterThan(0.9);
    expect(Math.max(...walk.f.map(f => f.rate)), '静止 ↔ 歩行でこの層が足す回転の速さ(rad/s)').toBeLessThanOrEqual(6);
    expect(errors).toEqual([]);
  });
}

test('上位職(試作の範囲外・戦騎士): 何も足さない', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await boot(page, 'warrior', true);
  const p = await page.evaluate(() => /** @type {any} */ (window).__pair());
  expect(p.k).toBe(0);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const sd of ['L', 'R']) expect(d(p.nw[sd].elbow, p.od[sd].elbow)).toBeLessThan(1e-6);
  expect(errors).toEqual([]);
});
