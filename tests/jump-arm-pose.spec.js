// @ts-check
/* CHARACTER-POSE-001 P2(Human 承認 2026-12-01): 跳躍・着地の腕(src/core/jump-arms.js)。
   ゲームの中で、武器を収納した休めから 1 回跳び、踏み切り → 上昇 → 頂点 → 下降 → 接地 → 復帰 の腕を毎フレーム記録する。
   ・腕が突然回らない: 肩・肘の角速度が 6 rad/s 以内(シミュレーションの時間で測る。旧は踏み切りの 1 フレームで肩の前後を
     0.2〜0.47 rad 書き、1 フレーム 0.05 秒でも 4〜9 rad/s、60fps では 13〜28 rad/s)
   ・職ごとの形: 剣士は両手が外・前へ / 盗賊は両手が後ろへ / 魔法使いは左手が外へ・杖の右手はそのまま / 弓師は左手が前・右手が後ろ
   ・肘・前腕の中点・手が体(衣装込み、腕・頭・武器を除く)の中へ入らない(頂点・下降・接地)
   ・着地後 1 秒(シミュレーションの時間)で、手が跳ぶ前の休め姿勢(P1)へ戻る
   構え(抜刀中)の跳躍は、武器の手の握り(剣士の両手の間隔・弓師の弓の手と弓)が跳ぶ前と同じ。
   体のローカル(P.waist.parent)で測る。前が +z、体の左が −x。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, installVisibleBody } from './helpers.js';

const CLASSES = [
  { key:'warrior', name:'剣士' },
  { key:'rogue',   name:'盗賊' },
  { key:'mage',    name:'魔法使い' },
  { key:'archer',  name:'弓師' },
];

async function startAndJump(page, key, { combat = false, job = false } = {}) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 }); const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, armWeaponNow, THREE, Raycaster: THREE.Raycaster, get parts(){ return playerMixerParts; }, get player(){ return player; }, get camera(){ return camera; }, get landT(){ return jumpLandT; } };` });
  });
  await installVisibleBody(page);
  await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${key}"]`);
  if (job) {
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  }
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), { timeout: 20_000 });
  await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon && g.state.weapon.blend > 0.98; }, null, { timeout: 40_000 });
  if (combat) await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), g = w.__game, P = g.parts, st = g.state, root = P.waist.parent, V = g.camera.position.constructor;
    const rec = w.__rec = { frames: [], inside: {}, done: false };
    const loc = o => o.getWorldPosition(new V()).applyMatrix4(root.matrixWorld.clone().invert()).toArray();
    const excl = new Set(); [P.armL, P.armR, P.headLookPivot, P.weapon, P.offhandWeapon].forEach(o => o && o.traverse(n => excl.add(n)));
    /* 点が体の中か: 3 方向の光線で、同じメッシュとの交差が奇数になる方向が 2 つ以上 */
    const insideBody = pt => {
      const body = w.__visibleBody(g.THREE, root, excl, g.camera);   // GLB の衣装は今の姿勢で焼き、腕・頭の骨の三角形を除く(helpers.js)
      const RC = g.Raycaster; let k = 0;
      for (const d of [[1,0,0],[-1,0,0],[0,0,1]]) {
        const rc = new RC(pt, new V(...d)); const cnt = {};
        rc.intersectObjects(body, false).forEach(h => { cnt[h.object.id] = (cnt[h.object.id] || 0) + 1; });
        if (Object.values(cnt).some(n => n % 2 === 1)) k++;
      }
      return k >= 2;
    };
    let tAir = false, tLand = false;
    const tick = () => {
      root.updateMatrixWorld(true);
      rec.frames.push({ g: st.grounded, yVel: st.yVel, lt: tLand ? g.landT : null,
        sh: [...P.armL.rotation.toArray().slice(0, 3), ...P.armR.rotation.toArray().slice(0, 3), P.elbowL.rotation.x, P.elbowR.rotation.x],
        hL: loc(P.handL), hR: loc(P.handR), wep: P.weapon ? loc(P.weapon) : null });
      if (!st.grounded) tAir = true;
      if (tAir && st.grounded) tLand = true;
      const ph = !tAir ? null : !tLand ? ((st.yVel <= 0 && !rec.inside.apex) ? 'apex' : (st.yVel <= -5 && !rec.inside.descent) ? 'descent' : null)
        : ((g.landT >= 0.09 && !rec.inside.landing) ? 'landing' : null);
      if (ph) {
        const wp = o => o.getWorldPosition(new V());
        rec.inside[ph] = [];
        for (const s of ['L', 'R']) { const el = wp(P['elbow' + s]), hd = wp(P['hand' + s]);
          for (const [nm, pt] of [['elbow', el], ['mid', el.clone().add(hd).multiplyScalar(0.5)], ['hand', hd]]) if (insideBody(pt)) rec.inside[ph].push(s + nm); }
      }
      if (tLand && g.landT > 1.1) { rec.done = true; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => /** @type {any} */ (window).__rec.done, null, { timeout: 30_000 });
  return page.evaluate(() => /** @type {any} */ (window).__rec);
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function phases(rec) {
  const fr = rec.frames, idle = fr[0], air = fr.filter(f => !f.g && f !== idle);
  const apex = air.reduce((m, f) => Math.abs(f.yVel) < Math.abs(m.yVel) ? f : m, air[0]);
  const rise = air.find(f => f.yVel <= 4), descent = air.find(f => f.yVel <= -5);
  const recovery = fr.filter(f => f.lt !== null && f.lt >= 1.0);
  /* 角速度(rad/s)。フレームの時間はシミュレーションの時間で出す(負荷でフレームが長くなっても同じ尺度):
     空中は上下の速さの変化 / 重力 22(踏み切りのフレームは初速 8 から)、接地後は着地からの時間の差。
     跳ぶ前(待機)のフレームは見ない */
  let maxRate = 0;
  for (let i = 1; i < fr.length; i++) {
    const a = fr[i - 1], b = fr[i];
    let dt = null;
    if (!b.g) dt = ((a.g ? 8 : a.yVel) - b.yVel) / 22;
    else if (b.lt !== null) dt = a.lt !== null ? b.lt - a.lt : b.lt;
    if (!(dt > 1e-4)) continue;
    maxRate = Math.max(maxRate, Math.max(...b.sh.map((v, k) => Math.abs(v - a.sh[k]))) / dt);
  }
  return { fr, idle, air, apex, rise, descent, recovery, maxRate };
}

for (const c of CLASSES) {
  test(`${c.name}: 跳躍・着地の腕(踏み切り → 頂点 → 着地 → 休めへ復帰)`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const rec = await startAndJump(page, c.key);
    const p = phases(rec);
    const d = (f, h, i) => f[h][i] - p.idle[h][i];
    console.log(`[jump-arm] ${c.key} maxRate ${p.maxRate.toFixed(2)} apex dL [${d(p.apex,'hL',0).toFixed(3)}, ${d(p.apex,'hL',2).toFixed(3)}] dR [${d(p.apex,'hR',0).toFixed(3)}, ${d(p.apex,'hR',2).toFixed(3)}] inside ${JSON.stringify(rec.inside)}`);
    expect(p.air.length, '空中のフレームがある').toBeGreaterThan(4);
    expect(p.maxRate, '肩・肘の角速度(突然回らない)').toBeLessThanOrEqual(6);
    if (c.key === 'warrior') for (const f of [p.apex, p.descent]) {
      expect(-d(f, 'hL', 0), '剣士: 左手が外へ').toBeGreaterThanOrEqual(0.05);
      expect(d(f, 'hR', 0), '剣士: 右手が外へ').toBeGreaterThanOrEqual(0.05);
      expect(Math.min(d(f, 'hL', 2), d(f, 'hR', 2)), '剣士: 両手が前へ').toBeGreaterThanOrEqual(0.05);
    }
    if (c.key === 'rogue') for (const f of [p.rise, p.apex]) {
      expect(Math.max(d(f, 'hL', 2), d(f, 'hR', 2)), '盗賊: 両手が後ろへ流れる').toBeLessThanOrEqual(-0.10);
    }
    if (c.key === 'mage') {
      expect(-d(p.apex, 'hL', 0), '魔法使い: 左手が外へ').toBeGreaterThanOrEqual(0.04);
      for (const f of p.fr) expect(dist(f.hR, p.idle.hR), '魔法使い: 杖の右手の位置(呼吸・体の伸縮の分だけ許す)').toBeLessThanOrEqual(0.03);
      const grip = p.fr.map(f => dist(f.wep, f.hR));
      expect(Math.max(...grip) - Math.min(...grip), '魔法使い: 杖と右手の位置関係').toBeLessThanOrEqual(0.002);
    }
    if (c.key === 'archer') for (const f of [p.apex, p.descent]) {
      expect(d(f, 'hL', 2), '弓師: 弓の手(左)が前へ').toBeGreaterThanOrEqual(0.10);
      expect(d(f, 'hR', 2), '弓師: 引き手(右)が後ろへ').toBeLessThanOrEqual(-0.08);
    }
    for (const ph of ['apex', 'descent', 'landing']) expect(rec.inside[ph], `${ph}: 肘・前腕・手が体の中へ入らない`).toEqual([]);
    expect(p.recovery.length, '着地後 1 秒のフレームがある').toBeGreaterThan(0);
    for (const f of p.recovery) for (const h of ['hL', 'hR'])
      expect(dist(f[h], p.idle[h]), `着地後 1 秒で ${h} が休め姿勢へ戻る`).toBeLessThanOrEqual(0.035);
    expect(errors).toEqual([]);
  });
}

/* 上位職(基礎職の形を使う。バーサーカーだけ右腕の開きの補正): 連続・体の中へ入らない・休めへ戻る */
for (const c of [{ key:'warrior', name:'戦騎士' }, { key:'rogue', name:'バーサーカー' }, { key:'mage', name:'魔導士' }, { key:'archer', name:'鷹の目' }]) {
  test(`${c.name}: 跳躍・着地の腕(上位職)`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const rec = await startAndJump(page, c.key, { job: true });
    const p = phases(rec);
    expect(p.maxRate, '肩・肘の角速度').toBeLessThanOrEqual(6);
    for (const ph of ['apex', 'descent', 'landing']) expect(rec.inside[ph], `${ph}: 肘・前腕・手が体の中へ入らない`).toEqual([]);
    expect(p.recovery.length).toBeGreaterThan(0);
    for (const f of p.recovery) for (const h of ['hL', 'hR'])
      expect(dist(f[h], p.idle[h]), `着地後 1 秒で ${h} が休め姿勢へ戻る`).toBeLessThanOrEqual(0.035);
    if (c.key === 'mage') for (const f of p.fr) expect(dist(f.hR, p.idle.hR), '魔導士: 杖の右手の位置').toBeLessThanOrEqual(0.03);
    expect(errors).toEqual([]);
  });
}

/* 構え(抜刀中)の跳躍: 武器の手は従来の肩の前後の抱え込みだけで、握りの関係は変わらない */
for (const c of [{ key:'warrior', name:'剣士(大剣の両手持ち)' }, { key:'archer', name:'弓師(弓と弓の手)' }]) {
  test(`${c.name}: 構えたままの跳躍で握りが保たれる`, async ({ page }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const rec = await startAndJump(page, c.key, { combat: true });
    const p = phases(rec);
    expect(p.maxRate, '肩・肘の角速度').toBeLessThanOrEqual(6);
    if (c.key === 'warrior') {
      const gap0 = dist(p.idle.hL, p.idle.hR);
      for (const f of p.fr) expect(Math.abs(dist(f.hL, f.hR) - gap0), '両手の間隔(大剣の握り)').toBeLessThanOrEqual(0.03);
    } else {
      const grip = p.fr.map(f => dist(f.wep, f.hL));
      expect(Math.max(...grip) - Math.min(...grip), '弓と弓の手の位置関係').toBeLessThanOrEqual(0.002);
    }
    expect(errors).toEqual([]);
  });
}
