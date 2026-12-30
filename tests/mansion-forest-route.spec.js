// @ts-check
/* 森の洋館の森(ENVIRONMENT-FIX-001、.ai/design/ENVIRONMENT-FIX-001-design.md)を、実際に組み上がった世界で確かめる。
 *   1. 出撃地点から玄関・脇道の空き地・荷車の脇の宝箱へ、実際の当たり判定(walls)の間を歩いて届く。道の外(以前の道の跡・道の輪の内側)へは出られない
 *   2. 出来事が新しい道の順に起きる(入口 → 荷車 → 墓標 → 森の奥 → 角灯 → 塔の初見 → 人影 → 戦闘① → 前庭)。初見の演出の後は操作が戻る
 *   3. 森の深さで霧が濃くなり、光が減る(光源の数は変わらない)
 *   4. 酒場と洋館を往復しても、描画の形の数が増え続けない(木・岩の InstancedMesh と共有の形の後始末)
 * 状態は route で連結スクリプトの末尾に足す probe で読む(temple-platform-gait.spec.js と同じ作法)。
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__fr = (function(){
  return {
    get world(){ return currentWorldKey; },
    go(x, z){ state.pos.set(x, 0, z); state.yVel = 0; touchMove.x = 0; touchMove.y = 0; },
    input(x, y){ touchMove.x = x; touchMove.y = y; },
    pos(){ return { x: state.pos.x, z: state.pos.z, t: mechTime }; },
    log(){ return Array.from(document.querySelectorAll('#msg-log .msg-log-line, .item-pop')).map(e => e.textContent || '').join('\\n'); },
    busy(){ return { dialogue: !!state.dialogueActive, cutscene: !!cutscene, shot: !!sceneShot }; },
    closeDialogue(){ document.getElementById('dialogue-overlay').classList.remove('active'); state.dialogueActive = false; },
    enemies(){ return enemies.filter(e => !e.dead).length; },
    lights(){ let n = 0; scene.traverse(o => { if(o.isLight) n++; }); return n; },
    mood(){ return { fog: scene.fog.density, hemi: hemiLight.intensity, sun: sunLight.intensity }; },
    geos(){ return renderer.info.memory.geometries; },
    rebuild(k){ buildWorld(k); },
    paths(){ return { start: FOREST_PATH[0], door: FOREST_PATH[FOREST_PATH.length - 1], beats: FOREST_BEATS, sides: FOREST_SIDE_PATHS }; },
    /* 0.5 刻みの格子で、当たり判定の箱(walls、半径 0.35 だけ膨らませる)を避けて出撃地点から歩ける所を塗る */
    reach(){
      const R = 0.35, X0 = -122, X1 = 40, Z0 = -44, Z1 = 4, S = 0.5;
      const nx = Math.round((X1 - X0) / S) + 1, nz = Math.round((Z1 - Z0) / S) + 1;
      const block = new Uint8Array(nx * nz);
      for(const w of walls){
        const i0 = Math.max(0, Math.ceil((w.minX - R - X0) / S)), i1 = Math.min(nx - 1, Math.floor((w.maxX + R - X0) / S));
        const k0 = Math.max(0, Math.ceil((w.minZ - R - Z0) / S)), k1 = Math.min(nz - 1, Math.floor((w.maxZ + R - Z0) / S));
        for(let i = i0; i <= i1; i++) for(let k = k0; k <= k1; k++) block[k * nx + i] = 1;
      }
      const seen = new Uint8Array(nx * nz), par = new Int32Array(nx * nz).fill(-1);
      const s = Math.round((0 - X0) / S) + Math.round((-1 - Z0) / S) * nx;
      const q = [s]; seen[s] = 1;
      while(q.length){
        const c = q.pop(), i = c % nx, k = (c - i) / nx;
        for(const [di, dk] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const a = i + di, b = k + dk; if(a < 0 || b < 0 || a >= nx || b >= nz) continue;
          const n = b * nx + a; if(seen[n] || block[n]) continue;
          const x = X0 + a * S, z = Z0 + b * S;
          if(z > 1.0 && Math.abs(x) > 3.6) continue;   // 門の外(町の側)へは数えない
          if(z < -38.5 && Math.abs(x) < 3) continue;     // 玄関の戸口で止める(屋敷の中は数えない)
          seen[n] = 1; par[n] = c; q.push(n);
        }
      }
      window.__frSeen = { seen, par, nx, X0, Z0, S };
      return true;
    },
    /* 道の外の点へ届くなら、出撃地点からの道筋のうち道の外へ出た最初の点を返す(どこから漏れたかの手がかり) */
    leak(x, z){
      const g = window.__frSeen; let c = Math.round((z - g.Z0) / g.S) * g.nx + Math.round((x - g.X0) / g.S);
      if(!g.seen[c]) return null;
      const chain = []; while(c >= 0){ chain.push(c); c = g.par[c]; }
      chain.reverse();
      for(const n of chain){ const i = n % g.nx, k = (n - i) / g.nx, px = g.X0 + i * g.S, pz = g.Z0 + k * g.S;
        if(forestClearance(px, pz) > 1.2 && !isBlockedZone(px, pz)){ window.__frChain = chain.slice(chain.indexOf(n) - 12).filter((_, j) => j % 3 === 0).map(m => { const a = m % g.nx; return [g.X0 + a * g.S, g.Z0 + (m - a) / g.nx * g.S]; }); return [px, pz]; } }
      return 'inside';
    },
    at(x, z){ const g = window.__frSeen; const i = Math.round((x - g.X0) / g.S), k = Math.round((z - g.Z0) / g.S); return !!g.seen[k * g.nx + i]; },
    near(x, z, r){ const g = window.__frSeen; for(let dx = -r; dx <= r; dx += g.S) for(let dz = -r; dz <= r; dz += g.S){ if(Math.hypot(dx, dz) <= r && this.at(x + dx, z + dz)) return true; } return false; },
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
  await page.waitForFunction(() => !!(window.__fr && window.__fr.world === 'mansion'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  // 導入の会話が開いていれば閉じる
  for (let i = 0; i < 8 && await page.evaluate(() => window.__fr.busy().dialogue); i++) { await page.mouse.click(400, 300); await page.waitForTimeout(250); }
}

test.describe('森の洋館の森(ENVIRONMENT-FIX-001)', () => {
  test('出撃地点から玄関・空き地・宝箱へ歩いて届き、道の外へは出られない', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await enterMansion(page);
    await expect(page.locator('#minimap-room')).toHaveText('古い森道');
    await page.evaluate(() => window.__fr.reach());
    const P = await page.evaluate(() => window.__fr.paths());
    expect(await page.evaluate(() => window.__fr.near(0, -38, 1.0))).toBe(true);                    // 玄関の前
    for (const s of P.sides) expect(await page.evaluate(c => window.__fr.near(c.x, c.z, 1.0), s.clearing), s.id).toBe(true);
    for (const k of Object.keys(P.beats)) expect(await page.evaluate(b => window.__fr.near(b.x, b.z, 2.0), P.beats[k]), k).toBe(true);
    expect(await page.evaluate(() => window.__fr.near(-23, -6.5, 1.5))).toBe(true);                  // 荷車の脇の宝箱
    expect(await page.evaluate(() => window.__fr.near(24, -4, 7.5))).toBe(true);                     // 岩棚の寄り道(以前のまま)
    // 道の外: 以前の道の跡(門の北東)・道の輪の内側(墓標の空き地の西、谷の間の木立)
    const lk = await page.evaluate(() => window.__fr.leak(10, -22)); if(lk) console.log('CHAIN', JSON.stringify(await page.evaluate(() => window.__frChain)));
    expect(lk).toBe(null);
    expect(await page.evaluate(() => window.__fr.leak(-42, -20))).toBe(null);
    expect(await page.evaluate(() => window.__fr.leak(-90, -22))).toBe(null);
    expect(errors).toEqual([]);
  });

  test('出来事が道の順に起き、塔の初見の演出の後は操作が戻る。戦闘①は 3 体', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await enterMansion(page);
    const P = await page.evaluate(() => window.__fr.paths());
    const lightsBefore = await page.evaluate(() => window.__fr.lights());
    const visit = async (b, wait = 1500) => { await page.evaluate(p => window.__fr.go(p.x, p.z), b); await page.waitForTimeout(wait); };
    const expectLog = async (text, timeout = 15_000) => expect.poll(() => page.evaluate(() => window.__fr.log()), { timeout }).toContain(text);

    await visit(P.beats.entry); await expectLog('森へ入った');
    await visit(P.beats.cart); await expectLog('荷車が一台');
    await visit(P.beats.graves); await expectLog('小さな墓が三つ');
    // 戦闘 1・2(GXR-005-6): 2 体ずつ
    const calm = await page.evaluate(() => window.__fr.enemies());
    await visit(P.beats.first); await expect.poll(() => page.evaluate(() => window.__fr.enemies()), { timeout: 15_000 }).toBe(calm + 2);
    await visit(P.beats.second); await expect.poll(() => page.evaluate(() => window.__fr.enemies()), { timeout: 15_000 }).toBe(calm + 4);
    await visit(P.beats.deep); await expectLog('鳥の声が、やんだ');
    const deepMood = await page.evaluate(() => window.__fr.mood());
    await visit(P.beats.hollow); await expectLog('割れた角灯');

    await page.evaluate(p => window.__fr.go(p.x, p.z), P.beats.sighting);
    await expect.poll(() => page.evaluate(() => window.__fr.busy().shot), { timeout: 15_000 }).toBe(true);
    // 一文は演出の 0.95 秒目(ゲームの時間)。1 フレームは 50ms までしか進まないので、描画に 0.8 秒かかる CI では 15 秒を超える
    await expectLog('洋館の影が見えた', 60_000);
    await expect.poll(() => page.evaluate(() => { const b = window.__fr.busy(); return b.cutscene || b.dialogue || b.shot; }), { timeout: 40_000 }).toBe(false);
    // 演出の後: 入力しなければ動かない(演出中の入力・移動が後から出ない)。入力すれば動く(操作が戻っている)。
    // 距離はシミュレーションの時間で数える(自動操作の速さ・描画の重さで実時間あたりの進みが変わるため)
    const rest0 = await page.evaluate(() => window.__fr.pos());
    await expect.poll(() => page.evaluate(t => window.__fr.pos().t - t, rest0.t), { timeout: 30_000 }).toBeGreaterThan(0.3);
    const rest1 = await page.evaluate(() => window.__fr.pos());
    expect(Math.hypot(rest1.x - rest0.x, rest1.z - rest0.z), '演出の後、入力が無ければ動かない').toBeLessThan(0.02);
    await page.evaluate(() => window.__fr.input(0, -0.8));
    // 歩くのはシミュレーションの時間 0.3 秒だけ(先の出来事の場所へ踏み込まないよう、細かく見て止める)
    await expect.poll(() => page.evaluate(t => window.__fr.pos().t - t, rest1.t), { timeout: 30_000, intervals: [30] }).toBeGreaterThan(0.3);
    await page.evaluate(() => window.__fr.input(0, 0));
    const moved = await page.evaluate(() => window.__fr.pos());
    expect(Math.hypot(moved.x - rest1.x, moved.z - rest1.z), '演出の後、入力すれば動く').toBeGreaterThan(0.3);

    const before = await page.evaluate(() => window.__fr.enemies());
    await visit(P.beats.omenTrig, 2000);
    await visit(P.beats.fight, 2000);
    await expect.poll(() => page.evaluate(() => window.__fr.enemies()), { timeout: 15_000 }).toBe(before + 3);

    await visit(P.beats.yard, 2000);
    await expect.poll(() => page.evaluate(() => window.__fr.busy().dialogue), { timeout: 15_000 }).toBe(true);
    await expect(page.locator('#dialogue-text')).toContainText('玄関まで、草が踏まれている');
    await page.evaluate(() => window.__fr.closeDialogue());

    // 森の深さの空気: 入口は奥より霧が薄く明るい。光源の数は変わらない
    await visit(P.beats.entry, 6000);
    const entryMood = await page.evaluate(() => window.__fr.mood());
    expect(entryMood.fog).toBeLessThan(deepMood.fog - 0.004);
    expect(entryMood.hemi).toBeGreaterThan(deepMood.hemi);
    expect(entryMood.sun).toBeGreaterThan(deepMood.sun);
    expect(deepMood.fog).toBeLessThanOrEqual(0.024);
    expect(await page.evaluate(() => window.__fr.lights())).toBe(lightsBefore);
    expect(errors).toEqual([]);
  });

  test('酒場と洋館を往復しても、描画の形の数が増え続けない', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await enterMansion(page);
    const counts = [];
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.__fr.rebuild('tavern'));
      await page.waitForTimeout(600);
      await page.evaluate(() => window.__fr.rebuild('mansion'));
      await page.waitForTimeout(1200);
      counts.push(await page.evaluate(() => window.__fr.geos()));
    }
    expect(counts[2]).toBeLessThanOrEqual(counts[0] + 8);
    expect(errors).toEqual([]);
  });
});
