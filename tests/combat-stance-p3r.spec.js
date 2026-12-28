// @ts-check
/* CHARACTER-POSE-001 P3R(DEC-045 で実装を承認): 剣士 W-A3・盗賊 R-A4 の戦闘待機の構えと、構えにつながる区間。
   ・剣士: 両手が大剣の柄の上(刃の軸に沿った位置が柄の範囲、軸からの距離 < 手の半径)
   ・盗賊: 左右の短剣が別々の向き(右 = 構えの wep、左 = 構えの wepL)。左手が右手より高く、両手を中心に集めない
   ・肘・前腕・手・刃が体(衣装を含む)に入らない(P2 と同じ光線の判定)。盗賊の短剣は攻撃の途中でも入らない
   ・構え ↔ 攻撃: 振りの後に構えへ戻る。構えにつながる区間の腕の回転の速さは、クリップの振りの速さの範囲(≤ 70 rad/s)
   ・抜刀・収納: 左の短剣の向きが 1 フレームで飛ばない
   ・上位職(戦騎士・バーサーカー): 構え・攻撃のクリップは P3R の前のまま(時間も同じ)
   時間はゲームの時間(updatePlayer に渡る dt の和)。テストのためにその和だけを足す。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, installVisibleBody } from './helpers.js';

// P3R の前の腕・武器(上位職が保つ値。05-rendering-rig.js の STANCE_UPPER_ARMS と同じ)
const LEGACY = {
  warrior: { shL:[-0.34, 0.12, 0.56], elL:-1.82, shR:[ 0.22,-0.06,-0.14], elR:-2.16, wep:[0.340,0.740,-0.580,-0.479,0.667,0.570] },
  rogue:   { shL:[-0.78, 0.10, 0.46], elL:-1.35, shR:[-0.52,-0.08,-0.34], elR:-1.00, wep:[0.120,0.281,0.952,-0.035,0.960,-0.278] },
};
// 大剣の柄(武器のローカル y、06-player-enemy.js の大剣): 柄 +0.08〜−0.28
const HILT = { top: 0.08, bottom: -0.28 };

async function boot(page, key, upper) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 }); let body = await r.text();
    const a = '      updatePlayer(dt);\n';
    if (!body.includes(a)) throw new Error('updatePlayer の呼び出しが見つからない');
    body = body.replace(a, a + '      window.__simT = (window.__simT || 0) + dt;\n');
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, THREE, armWeaponNow, STANCE, STANCE_UPPER, CLIPS, CLIPS_UPPER, activeStance, applyPendingJobPromotion, swapPlayerWeaponVisual, get parts(){ return playerMixerParts; }, get player(){ return player; }, get camera(){ return camera; } };` });
  });
  await installVisibleBody(page);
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
    const isGear = x => (cls === 'rogue' && x.parent === P.waist && (x.geometry.type === 'ConeGeometry' || x.geometry.type === 'BoxGeometry') && x.position.y < 0);
    w.__body = () => {
      const root = P.waist.parent; g.player.updateMatrixWorld(true);
      const excl = new Set(); [P.armL, P.armR, P.headLookPivot, P.weapon, P.offhandWeapon].forEach(o => o && o.traverse(x => excl.add(x)));
      // 見えている体(GLB の衣装は今の姿勢で焼き、腕・頭の骨の三角形を除く。helpers.js の installVisibleBody)
      return w.__visibleBody(T, root, excl, g.camera, isGear);
    };
    const ray = new T.Raycaster();
    w.__inside = (pt, body) => { let k = 0; for (const dir of [new T.Vector3(1,0,0), new T.Vector3(-1,0,0), new T.Vector3(0,0,1)]) { ray.set(pt, dir); const by = {}; ray.intersectObjects(body, false).forEach(h => by[h.object.id] = (by[h.object.id] || 0) + 1); if (Object.values(by).some(v => v % 2 === 1)) k++; } return k >= 2; };
    // 刃の点(武器のローカル +y)。剣士は原点→切っ先、盗賊の短剣は y 0.12 / 0.25 / 0.38
    w.__blade = (wpn, ys) => ys.map(y => wpn.localToWorld(new T.Vector3(0, y, 0)));
    w.__dirInWaist = (wpn) => { const q = wpn.getWorldQuaternion(new T.Quaternion()); const qw = P.waist.getWorldQuaternion(new T.Quaternion()).invert(); return new T.Vector3(0, 1, 0).applyQuaternion(q).applyQuaternion(qw).toArray(); };
    w.__rec = null;
    w.__startRec = () => {
      const rec = w.__rec = { f: [] }; let last = null;
      const tick = () => {
        if (w.__rec !== rec) return;
        const body = w.__body();
        const fr = { t: w.__simT || 0, sw: !!g.state.swinging, clip: g.state.moveClip, st: g.state.swingT,
          qL: P.armL.quaternion.clone(), qR: P.armR.quaternion.clone(), eL: P.elbowL.rotation.x, eR: P.elbowR.rotation.x,
          offQ: P.offhandWeapon ? P.offhandWeapon.getWorldQuaternion(new T.Quaternion()) : null, blend: g.state.weapon.blend };
        if (cls === 'rogue' && fr.sw) {
          const pts = [...w.__blade(P.weapon, [0.12, 0.25, 0.38]), ...(P.offhandWeapon ? w.__blade(P.offhandWeapon, [0.12, 0.25, 0.38]) : [])];
          fr.daggerIn = pts.some(p => w.__inside(p, body));
        }
        if (last && fr.t > last.t) {
          const dt = fr.t - last.t;
          rec.f.push({ dt, sw: fr.sw, clip: fr.clip, st: fr.st, last: last.sw, daggerIn: fr.daggerIn || false, blend: fr.blend,
            rate: Math.max(fr.qL.angleTo(last.qL), fr.qR.angleTo(last.qR), Math.abs(fr.eL - last.eL), Math.abs(fr.eR - last.eR)) / dt,
            offRate: fr.offQ && last.offQ ? fr.offQ.angleTo(last.offQ) / dt : 0 });
        }
        last = fr; requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    w.__stopRec = () => { const r = w.__rec; w.__rec = null; return r; };
  }, [key]);
  await page.evaluate(() => { const g = /** @type {any} */ (window).__game; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
  await page.waitForTimeout(3000);
}

const simWait = async (page, secs) => {
  const t0 = await page.evaluate(() => /** @type {any} */ (window).__simT || 0);
  await page.waitForFunction(t => (/** @type {any} */ (window).__simT || 0) >= t, t0 + secs, { timeout: 30_000 });
};

test('剣士 W-A3: 両手が柄の上・体に入らない・攻撃から構えへ戻る', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await boot(page, 'warrior', false);
  const m = await page.evaluate(() => {
    const w = /** @type {any} */ (window), g = w.__game, P = g.parts, T = g.THREE;
    g.state.paused = true; const body = w.__body();
    const O = P.weapon.getWorldPosition(new T.Vector3()), tip = P.weaponTip.getWorldPosition(new T.Vector3());
    const b = tip.clone().sub(O).normalize();
    const r = P.build.forearm * 1.12;
    const hands = ['L', 'R'].map(sd => { const h = P['hand' + sd].getWorldPosition(new T.Vector3()).sub(O); const a = h.dot(b); return { axis: a, perp: h.clone().sub(b.clone().multiplyScalar(a)).length() }; });
    const pts = ['L', 'R'].flatMap(sd => { const el = P['elbow' + sd].getWorldPosition(new T.Vector3()), hd = P['hand' + sd].getWorldPosition(new T.Vector3()); return [el, el.clone().add(hd).multiplyScalar(0.5), hd]; });
    const blade = [0.25, 0.5, 0.75].map(t => O.clone().lerp(tip, t));
    const out = { hands, r, armIn: pts.map(p => w.__inside(p, body)), bladeIn: blade.map(p => w.__inside(p, body)),
      handsLocal: ['L', 'R'].map(sd => P['hand' + sd].getWorldPosition(new T.Vector3()).applyMatrix4(P.waist.parent.matrixWorld.clone().invert()).toArray()) };
    g.state.paused = false; return out;
  });
  for (const h of m.hands) {
    expect(h.axis, '手が柄の範囲(刃の軸に沿った位置)').toBeGreaterThanOrEqual(-0.28);
    expect(h.axis, '手が柄の範囲(刃の軸に沿った位置)').toBeLessThanOrEqual(0.08);
    expect(h.perp, '柄が手の中を通る(軸からの距離 < 手の半径)').toBeLessThan(m.r);
  }
  expect(m.armIn.some(Boolean), '肘・前腕・手が体に入らない').toBe(false);
  expect(m.bladeIn.some(Boolean), '刃が体に入らない').toBe(false);
  /* 戦闘待機の揺れの間(約 3 秒・20 回): 両手は柄の上のまま、間隔はほぼ一定(案 d で左右の肩へ同じ揺れ。
     肘の揺れは左右で量が違うまま ―― 承認の範囲は肩だけ ―― なので、その分の 2 cm 未満の変化は残る) */
  const sway = [];
  for (let i = 0; i < 20; i++) {
    sway.push(await page.evaluate(() => {
      const P = /** @type {any} */ (window).__game.parts, T = /** @type {any} */ (window).__game.THREE;
      const O = P.weapon.getWorldPosition(new T.Vector3()), b = P.weaponTip.getWorldPosition(new T.Vector3()).sub(O).normalize();
      const hs = ['L', 'R'].map(sd => P['hand' + sd].getWorldPosition(new T.Vector3()));
      // 前腕に沿った点(肘〜手を 8 等分)が体・衣装に入らない(案 f: 揺れの全位相で確かめる)
      const w = /** @type {any} */ (window), body = w.__body();
      const armIn = ['L', 'R'].some(sd => { const el = P['elbow' + sd].getWorldPosition(new T.Vector3()), hd = P['hand' + sd].getWorldPosition(new T.Vector3());
        for (let t = 0; t <= 1.0001; t += 0.125) if (w.__inside(el.clone().lerp(hd, t), body)) return true; return false; });
      return { armIn, gap: hs[0].distanceTo(hs[1]), on: hs.map(h => { const v = h.clone().sub(O), a = v.dot(b); return { axis: a, perp: v.sub(b.clone().multiplyScalar(a)).length() }; }) };
    }));
    await page.waitForTimeout(150);
  }
  expect(sway.filter(x => x.armIn).length, '揺れの間、前腕が体・衣装に入るフレーム数').toBe(0);
  const gaps = sway.map(x => x.gap);
  expect(Math.max(...gaps) - Math.min(...gaps), '揺れの間の両手の間隔の変化(m)').toBeLessThan(0.02);
  for (const x of sway) for (const h of x.on) {
    expect(h.axis, '揺れの間も手が柄の範囲').toBeGreaterThanOrEqual(-0.28);
    expect(h.axis, '揺れの間も手が柄の範囲').toBeLessThanOrEqual(0.08);
    expect(h.perp, '揺れの間も柄が手の中を通る').toBeLessThan(m.r);
  }
  // 攻撃 2 段 → 構えへ
  await page.evaluate(() => /** @type {any} */ (window).__startRec());
  await page.waitForFunction(() => (/** @type {any} */ (window).__rec.f.length >= 3));
  await page.keyboard.press('KeyJ'); await simWait(page, 0.45); await page.keyboard.press('KeyJ'); await simWait(page, 1.4);
  const atk = await page.evaluate(() => /** @type {any} */ (window).__stopRec());
  expect(atk.f.some(f => f.sw), '攻撃が出た').toBe(true);
  const stanceSeg = atk.f.filter(f => f.sw && (f.st < 0.22 || f.st > 0.7));
  expect(Math.max(...stanceSeg.map(f => f.rate)), '構えにつながる区間の腕の回転(rad/s)').toBeLessThanOrEqual(70);
  const back = await page.evaluate(() => { const P = /** @type {any} */ (window).__game.parts, T = /** @type {any} */ (window).__game.THREE; return ['L', 'R'].map(sd => P['hand' + sd].getWorldPosition(new T.Vector3()).applyMatrix4(P.waist.parent.matrixWorld.clone().invert()).toArray()); });
  for (let i = 0; i < 2; i++) expect(Math.hypot(...back[i].map((v, j) => v - m.handsLocal[i][j])), '攻撃の後に構えの手の位置へ戻る').toBeLessThan(0.05);
  expect(errors).toEqual([]);
});

test('盗賊 R-A4: 左右の短剣が別々の向き・左が高く右が低い・攻撃中も短剣が体に入らない・収納で向きが飛ばない', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await boot(page, 'rogue', false);
  const m = await page.evaluate(() => {
    const w = /** @type {any} */ (window), g = w.__game, P = g.parts, T = g.THREE;
    g.state.paused = true; const body = w.__body();
    const st = g.STANCE.rogue, n = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; };
    const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    const inv = P.waist.parent.matrixWorld.clone().invert();
    const loc = o => o.getWorldPosition(new T.Vector3()).applyMatrix4(inv).toArray();
    const pts = ['L', 'R'].flatMap(sd => { const el = P['elbow' + sd].getWorldPosition(new T.Vector3()), hd = P['hand' + sd].getWorldPosition(new T.Vector3()); return [el, el.clone().add(hd).multiplyScalar(0.5), hd]; });
    const dag = [...w.__blade(P.weapon, [0.12, 0.25, 0.38]), ...w.__blade(P.offhandWeapon, [0.12, 0.25, 0.38])];
    const out = { mainDot: dot(n(w.__dirInWaist(P.weapon)), n(st.wep)), offDot: dot(n(w.__dirInWaist(P.offhandWeapon)), n(st.wepL)),
      sameDot: dot(n(w.__dirInWaist(P.weapon)), n(w.__dirInWaist(P.offhandWeapon))),
      hL: loc(P.handL), hR: loc(P.handR), armIn: pts.map(p => w.__inside(p, body)), dagIn: dag.map(p => w.__inside(p, body)) };
    g.state.paused = false; return out;
  });
  expect(m.mainDot, '右の短剣 = 構えの wep の向き').toBeGreaterThan(0.99);
  expect(m.offDot, '左の短剣 = 構えの wepL の向き').toBeGreaterThan(0.99);
  expect(m.sameDot, '左右の短剣の向きが別々').toBeLessThan(0.95);
  expect(m.hL[1] - m.hR[1], '左手(受け)が右手(攻撃)より高い').toBeGreaterThan(0.2);
  expect(Math.hypot(m.hL[0] - m.hR[0], m.hL[1] - m.hR[1], m.hL[2] - m.hR[2]), '両手を中心に集めない').toBeGreaterThan(0.35);
  expect(m.armIn.some(Boolean), '肘・前腕・手が体に入らない').toBe(false);
  expect(m.dagIn.some(Boolean), '短剣が体に入らない').toBe(false);
  // 連撃(3 段) → 構え
  await page.evaluate(() => /** @type {any} */ (window).__startRec());
  await page.waitForFunction(() => (/** @type {any} */ (window).__rec.f.length >= 3));
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyJ'); await simWait(page, 0.3); }
  await simWait(page, 1.2);
  const atk = await page.evaluate(() => /** @type {any} */ (window).__stopRec());
  expect(atk.f.some(f => f.sw), '攻撃が出た').toBe(true);
  expect(atk.f.filter(f => f.sw).some(f => f.daggerIn), '攻撃中に短剣が体・衣装に入らない').toBe(false);
  const stanceSeg = atk.f.filter(f => f.sw && (f.st < 0.22 || f.st > 0.7));
  expect(Math.max(...stanceSeg.map(f => f.rate)), '構えにつながる区間の腕の回転(rad/s)').toBeLessThanOrEqual(70);
  expect(Math.max(...atk.f.map(f => f.offRate)), '左の短剣の向きの回転(rad/s)').toBeLessThanOrEqual(70);
  // 収納(戦闘態勢を解く) → 抜刀(攻撃の入力で、ゲームの通常の抜刀の補間を通す。armWeaponNow は即時なので使わない)
  await page.evaluate(() => /** @type {any} */ (window).__startRec());
  await page.evaluate(() => { /** @type {any} */ (window).__game.state.combatStanceT = 0; });
  await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon.blend > 0.98; }, null, { timeout: 30_000 });
  await simWait(page, 0.5);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon.blend < 0.02; }, null, { timeout: 30_000 });
  await simWait(page, 1.0);
  const sheath = await page.evaluate(() => /** @type {any} */ (window).__stopRec());
  // 抜刀の入力の後の振り(攻撃)の間は、体が大きく回る分だけ世界の向きも回るので除く(攻撃中は上で確かめた)
  const sh = sheath.f.filter(f => !f.sw);
  expect(sh.some(f => f.blend > 0.5) && sh.some(f => f.blend < 0.05), '収納と抜刀を通った').toBe(true);
  expect(Math.max(...sh.map(f => f.offRate)), '抜刀・収納で左の短剣の向きが飛ばない(rad/s)').toBeLessThanOrEqual(30);
  expect(errors).toEqual([]);
});

for (const [key, name] of [['warrior', '戦騎士'], ['rogue', 'バーサーカー']]) {
  test(`上位職(${name}): 構えと攻撃のクリップは P3R の前のまま`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await boot(page, key, true);
    const r = await page.evaluate(([cls, legacy]) => {
      const g = /** @type {any} */ (window).__game, P = g.parts;
      const st = g.activeStance(cls, false, g.state.job);
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const stanceOk = ['shL', 'shR', 'elL', 'elR', 'wep'].every(k => same(st[k], legacy[k])) && st.wepL === undefined;
      // 上位職のクリップ: 新しい構え(STANCE)の腕を写したフレームが無く、時間(t・dur)は基本職と同じ
      const base = g.CLIPS[cls], up = g.CLIPS_UPPER[cls], NEW = g.STANCE[cls];
      let leak = 0, timeDiff = 0, frames = 0;
      for (const name of Object.keys(base)) {
        if (!Array.isArray(base[name])) continue;
        const u = up[name]; if (!u || u.length !== base[name].length) { timeDiff++; continue; }
        u.forEach((f, i) => { frames++; if (f.t !== base[name][i].t) timeDiff++; if (f.shL === NEW.shL || f.shR === NEW.shR || f.wep === NEW.wep || f.wepL) leak++; });
      }
      // 構えの基準(組み立ての時の腕)・上の手の向き
      const baseOk = Math.abs(P.armLBase.x - legacy.shL[0]) < 1e-6 && Math.abs(P.armRBase.z - legacy.shR[2]) < 1e-6;
      return { stanceOk, leak, timeDiff, frames, durSame: up.dur === base.dur, baseOk, job: g.state.job };
    }, [key, LEGACY[key]]);
    expect(r.job).toBeTruthy();
    expect(r.stanceOk, '上位職の構え = P3R の前の腕・武器').toBe(true);
    expect(r.frames).toBeGreaterThan(20);
    expect(r.leak, '上位職のクリップに新しい構えが入っていない').toBe(0);
    expect(r.timeDiff, 'キーフレームの時間が同じ').toBe(0);
    expect(r.durSame, 'クリップの長さ(dur)が同じ').toBe(true);
    expect(r.baseOk, '組み立ての時の腕の基準(JOB_SWING_AMPLIFY の基準)が P3R の前のまま').toBe(true);
    expect(errors).toEqual([]);
  });
}

/* ゲーム中の転身(酒場の転身の経路。buildPlayer をやり直さない): 腕の基準も上位職の構え(P3R の前)になる */
for (const [key, job, name, viaAlt] of [['warrior', 'battleKnight', '戦騎士', false], ['rogue', 'berserker', 'バーサーカー', false], ['warrior', 'battleKnight', '戦騎士(サブ武器を持ったまま転身 → 主武器)', true], ['rogue', 'berserker', 'バーサーカー(サブ武器を持ったまま転身 → 主武器)', true]]) {
  test(`基本職からゲーム中に${name}へ転身: 腕の基準・構えが P3R の前の値`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await boot(page, key, false);
    const r = await page.evaluate(([cls, job, legacy, viaAlt]) => {
      const g = /** @type {any} */ (window).__game, P = g.parts;
      const before = [P.armLBase.x, P.armLBase.y, P.armLBase.z];
      // viaAlt: サブ武器を持ったまま転身し、後で主武器に戻す(酒場の装備の持ち替えと同じく swapPlayerWeaponVisual だけ)
      if (viaAlt) { g.state.usingAltWeapon = true; g.swapPlayerWeaponVisual(); }
      g.state.pendingJobPromotionKey = job;
      g.applyPendingJobPromotion();
      if (viaAlt) { g.state.usingAltWeapon = false; g.swapPlayerWeaponVisual(); }
      const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
      return { job: g.state.job, before,
        baseL: near([P.armLBase.x, P.armLBase.y, P.armLBase.z], legacy.shL), baseR: near([P.armRBase.x, P.armRBase.y, P.armRBase.z], legacy.shR),
        elbow: Math.abs(P.elbowLBase.x - legacy.elL) < 1e-6 && Math.abs(P.elbowRBase.x - legacy.elR) < 1e-6,
        stance: near(g.activeStance(cls, false, g.state.job).shL, legacy.shL) };
    }, [key, job, LEGACY[key], viaAlt]);
    expect(r.job, '転身した').toBe(job);
    expect(r.before.some((v, i) => Math.abs(v - LEGACY[key].shL[i]) > 1e-3), '転身の前は新しい構えの基準').toBe(true);
    expect(r.baseL && r.baseR && r.elbow, '転身の後、腕の基準 = P3R の前の構え').toBe(true);
    expect(r.stance, '転身の後の構え = P3R の前の構え').toBe(true);
    expect(errors).toEqual([]);
  });
}
