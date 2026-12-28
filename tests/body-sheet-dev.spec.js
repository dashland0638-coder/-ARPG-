// @ts-check
/* CHARACTER-REBUILD-004-C K2: ?dev=1&body=sheet で剣士を設定画の体(makeSwordsmanSheetRow、DEC-058 / DEC-059)で組み立てる。
 *   ・姿の体の行が設定画の行。ピボット(股・膝・腰・肩・肘・頭)が設定画の関節の高さ。足の裏は床
 *   ・今の新メイン衣装の GLB は今の体の骨格なので付けない(レガシーの姿、赤い帯・console.error は出さない)
 *   ・?dev=1 が無ければ body=sheet は効かない(通常プレイは今の BUILD.warrior と GLB)
 *   ・K4: 剣士の全クリップを刻んで、接地の補正の後に足が沈まない・膝が伸び切らない・大剣が床に刺さらない・
 *     両手持ちの手の間隔が今の体より広がらない
 *   ・K5: 歩幅は脚の長さの比で伸びる(股〜足首)。K7: 攻撃の届く距離・移動の速さは体で変わらない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue } from './helpers.js';
import { SWORDSMAN_SHEET_BODY as D, makeSwordsmanSheetRow } from '../src/core/body-proportion.js';

const SEED = {
  v: 2, selectedClass: 'warrior', selectedGender: 'male', selectedPersonality: 'cautious',
  playerName: '剣士', allocPoints: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
  level: 5, xp: 0, xpToNext: 999999, levelGrowth: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
  equipLevel: 0, inventory: { gold: 0, gem: 0, potion: 0, shard: 0, mppotion: 0 },
  equipmentInventory: [], equipped: { weapon: null, upper: null, lower: null },
  skills: {}, ranks: {}, freeRanks: 0, unlockedSphereNodes: ['root'], spherePoints: 0,
  bossClears: {}, learnedBossAbilities: [], equippedBossAbilities: [], learnedBossSkills: [],
  scenarioClears: {}, clearedScenarios: {}, routeCombosSeen: {},
};

async function start(page, query) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, CLIPS, CLIPS_UPPER, STANCE, activeStance, applyPose, updateFootPose, sampleClip, legSoleLowest, rigKeyOf, vr2GaitProfile, gaitProfileFor, attackRangeMul, BUILD, get parts(){ return playerMixerParts; }, get player(){ return player; } };` });
  });
  await page.addInitScript(save => localStorage.setItem('soulforge_save_v1', JSON.stringify(save)), SEED);
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#cc-continue-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
}

const pivots = page => page.evaluate(() => {
  const g = /** @type {any} */ (window).__game, P = g.parts, root = g.player;
  root.updateMatrixWorld(true);
  const y = o => { const v = o.getWorldPosition(new o.position.constructor()); return v.y - root.position.y; };
  let foot = Infinity;
  root.traverse(n => {
    if (!n.isMesh || !n.visible || !n.userData.bodyCore || !n.geometry) return;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    foot = Math.min(foot, n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld).min.y - root.position.y);
  });
  return {
    build: P.build, source: P.bodySource,
    hip: y(P.legL), knee: y(P.kneeL), waist: y(P.waist), shoulder: y(P.armL), elbow: y(P.elbowL), head: y(P.headLookPivot),
    foot, marker: document.documentElement.dataset.costume,
  };
});

/* K4: 全クリップの姿勢を本物の applyPose / updateFootPose で刻む(フレームの間に何も起きないよう 1 回の evaluate で) */
const motion = page => page.evaluate(() => {
  const g = /** @type {any} */ (window).__game, P = g.parts, root = g.player, dims = P.legDims;
  const rk = g.rigKeyOf(g.state.classDef);
  // 上位職(戦騎士)は上位職の構えとクリップ(ゲームの updateCombatAnim と同じ選び方: 05-rendering-rig.js)
  const clips = (g.state.job && g.CLIPS_UPPER[rk]) || g.CLIPS[rk], st = g.activeStance(rk, false, g.state.job);
  const V = root.position.constructor, r = { frames: 0, sink: 0, minKnee: 9, minTip: 9, minTipAt: '', byClip: {}, gap: 0, gapN: 0 };
  for (const name of Object.keys(clips)) {
    if (!Array.isArray(clips[name])) continue;
    for (let i = 0; i <= 40; i++) {
      const pose = Object.assign({}, st, g.sampleClip(clips[name], i / 40));
      const air = (pose.lift || 0) > 0, ground = -((pose.lift || 0) - (pose.drop || 0));
      g.applyPose(pose);
      g.updateFootPose(P, air ? 0 : 1, air ? null : ground);
      for (const [l, k, a] of [[P.legL, P.kneeL, P.ankleL], [P.legR, P.kneeR, P.ankleR]]) {
        if (!air) r.sink = Math.min(r.sink, g.legSoleLowest(dims, l.rotation.x, k.rotation.x, a.rotation.x).lowest - ground);
        r.minKnee = Math.min(r.minKnee, k.rotation.x);
      }
      root.updateMatrixWorld(true);
      let lo = Infinity; const v = new V();
      P.weapon.traverse(/** @param {any} m */ m => { if (!m.isMesh) return; const pos = m.geometry.attributes.position;
        for (let j = 0; j < pos.count; j++) { v.fromBufferAttribute(pos, j).applyMatrix4(m.matrixWorld); lo = Math.min(lo, v.y); } });
      { const t = lo - root.position.y - ground; if (t < r.minTip) { r.minTip = t; r.minTipAt = name + '@' + i; } r.byClip[name] = Math.min(r.byClip[name] ?? 9, t); }
      if (pose.grip === 'BOTH') { r.gap += P.handL.getWorldPosition(new V()).distanceTo(P.handR.getWorldPosition(new V())); r.gapN++; }
      r.frames++;
    }
  }
  r.gap /= Math.max(1, r.gapN);
  return r;
});


test.describe('CHARACTER-REBUILD-004-C K2: 設定画の体(?dev=1&body=sheet)', () => {
  test('剣士が設定画の体で組み立てられ、関節が設定画の高さ。GLB は付けずレガシー、エラーなし', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&body=sheet');
    await page.waitForFunction(() => !!document.documentElement.dataset.costume, null, { timeout: 20_000 });
    await page.waitForTimeout(1500);   // 待機の姿勢に落ち着く
    const r = await pivots(page);
    expect(r.source).toBe('sheet');
    expect(r.build).toEqual(JSON.parse(JSON.stringify(makeSwordsmanSheetRow())));
    // 待機の姿勢でもピボットの高さは休めの位置から数 cm しか動かない(腰の上下動・膝の曲げ)
    const near = (a, b, e, what) => expect(Math.abs(a - b), `${what}: ${a.toFixed(3)} ≈ ${b}`).toBeLessThan(e);
    near(r.waist, D.belt_hipY, 0.06, '腰(ベルト)');
    near(r.hip, D.hip_joint, 0.06, '股関節');
    near(r.knee, D.knee, 0.08, '膝');
    near(r.shoulder, D.shoulder_joint, 0.06, '肩');
    near(r.elbow, D.elbow, 0.10, '肘');
    near(r.head, D.stature_skull_top - D.headR, 0.015, '頭の中心(待機の上下は数 mm)');
    expect(Math.abs(r.foot), `足の裏が床: ${r.foot}`).toBeLessThan(0.06);
    expect(r.marker).toBe('legacy');
    expect(await page.locator('#costume-error').count()).toBe(0);
    expect(errors).toEqual([]);
  });

  test('?dev=1 が無ければ body=sheet は効かない(通常プレイの新しい姿のまま。DEC-067 N-42)。?dev=1&costume=old は以前の体', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await start(page, '?body=sheet');
    await page.waitForFunction(m => document.documentElement.dataset.costume.startsWith(m), 'main:warrior_next', { timeout: 30_000 });
    await start(page, '?dev=1&costume=old');
    await page.waitForFunction(m => document.documentElement.dataset.costume === m, 'legacy', { timeout: 20_000 });
    const r = await pivots(page);
    expect(r.source).toBe('build');
    expect(r.build.stature).toBe(2.54);
    expect(errors).toEqual([]);
  });

  test('K4: 全クリップで足が沈まず・膝が伸び切らず・大剣が床に刺さらず、両手の間隔は今の体と同じ程度', async ({ page, browser }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&body=sheet');
    const s = await motion(page);
    const other = await browser.newPage(), otherErrors = watchErrors(other);
    await start(other, '?dev=1&costume=old');
    const c = await motion(other);
    await other.close();
    expect(otherErrors, '比べる側(今の体)').toEqual([]);
    expect(s.frames).toBeGreaterThan(300);
    expect(s.sink, '接地の補正の後の沈み').toBeGreaterThan(-0.002);
    expect(s.minKnee, '膝が伸び切らない(今の体と同じ下限)').toBeGreaterThan(c.minKnee - 0.01);
    expect(s.minTip, '大剣の最も低い点が床の上').toBeGreaterThan(0);
    expect(s.gap, `両手の間隔 ${s.gap.toFixed(3)} / 今 ${c.gap.toFixed(3)}`).toBeLessThan(c.gap + 0.03);
    expect(errors).toEqual([]);
  });

  test('K5 / K7: 歩幅は脚の長さの比。攻撃の届く距離・移動の速さ・歩行の他の値は同じ', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&body=sheet');
    const r = await page.evaluate(() => {
      const g = /** @type {any} */ (window).__game, B = g.parts.build, W = g.BUILD.warrior;
      const base = g.gaitProfileFor('warrior', g.state.job), now = g.vr2GaitProfile();
      return { k: (B.thighLen + B.calfLen) / (W.thighLen + W.calfLen), base, now,
        range: g.state.classDef.meleeRange * g.attackRangeMul(), spd: g.state.classDef.spd };
    });
    expect(r.now.stride).toBeCloseTo(r.base.stride * r.k, 6);
    expect(r.k).toBeGreaterThan(1.05);
    for (const key of Object.keys(r.base)) if (key !== 'stride') expect(r.now[key], key).toBe(r.base[key]);
    const other = await page.context().browser().newPage(), otherErrors = watchErrors(other);
    await start(other, '?dev=1&costume=old');
    const c = await other.evaluate(() => { const g = /** @type {any} */ (window).__game;
      return { stride: g.vr2GaitProfile().stride, base: g.gaitProfileFor('warrior', g.state.job).stride,
        range: g.state.classDef.meleeRange * g.attackRangeMul(), spd: g.state.classDef.spd }; });
    await other.close();
    expect(otherErrors, '比べる側(今の体)').toEqual([]);
    expect(c.stride, '今の体は今の歩幅').toBe(c.base);
    expect(r.range, '攻撃の届く距離').toBe(c.range);
    expect(r.spd, '移動の速さ').toBe(c.spd);
    expect(errors).toEqual([]);
  });
});

/* K4(続き、Reviewer Round 2): 剣士と戦騎士(テストモード)で、背中に収めた大剣と髪の殻の間隔・全クリップ・
   歩く間の着いた足の滑りを、設定画の体と今の体で比べる。頭の向きを変える時: 首は姿(group)の子で、上端は頭の中心から
   headR − NECK_INTO_HEAD の所(頭の球の中)にあり、頭は頭の中心(headLookPivot)の周りに回るので、首が長くても
   首の上端と頭の中心の距離は変わらない(頭と首の間に隙間ができない)。ここでは頭のピボットの位置を確かめる */
async function startTestMode(page, query, job) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 }); const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, CLIPS, CLIPS_UPPER, STANCE, activeStance, applyPose, updateFootPose, sampleClip, legSoleLowest, rigKeyOf, get parts(){ return playerMixerParts; }, get player(){ return player; } };` });
  });
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="warrior"]');
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!document.querySelector('#canvas-wrap canvas'), { timeout: 20_000 });
}
/* 背中の武器と髪の殻の間隔(body-standard-stow.spec.js と同じ測り方) */
const stowClearance = async page => {
  await page.waitForFunction(() => { const g = /** @type {any} */ (window).__game; return g.state.weapon && g.state.weapon.blend > 0.98; }, null, { timeout: 40_000 });
  return page.evaluate(() => {
    const g = /** @type {any} */ (window).__game, P = g.parts, V = g.player.position.constructor;
    g.player.updateMatrixWorld(true);
    const head = P.headGroupParts[0].getWorldPosition(new V());
    const hair = P.headGroupParts[1], hp = hair.geometry.attributes.position, dirs = [], v = new V();
    for (let i = 0; i < hp.count; i++) { const e = v.fromBufferAttribute(hp, i).applyMatrix4(hair.matrixWorld).clone().sub(head); const l = e.length(); dirs.push([e.divideScalar(l), l]); }
    let min = Infinity;
    P.weapon.traverse(/** @param {any} n */ n => { if (!n.isMesh || !n.visible) return; const pos = n.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const d = v.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld).clone().sub(head); const len = d.length(); d.divideScalar(len);
        let best = -2, rr = 0; for (const [e, l] of dirs) { const c = e.dot(d); if (c > best) { best = c; rr = l; } }
        min = Math.min(min, len - rr);
      } });
    return min;
  });
};
/* 歩く間、着いている足(足首が最も低い所から 1 cm 以内)の水平の速さ / 体の速さ */
const footSlide = async page => {
  await page.evaluate(() => { const g = /** @type {any} */ (window).__game, V = g.player.position.constructor; const w = /** @type {any} */ (window);
    w.__fs = []; const tick = () => { const P = g.parts; w.__fs.push({ t: performance.now(), b: g.player.position.clone(),
      L: P.ankleL.getWorldPosition(new V()), R: P.ankleR.getWorldPosition(new V()), kL: P.kneeL.rotation.x, kR: P.kneeR.rotation.x }); if (w.__fsOn) requestAnimationFrame(tick); };
    w.__fsOn = false; w.__fsStart = () => { w.__fsOn = true; requestAnimationFrame(tick); }; });
  await page.keyboard.down('w'); await page.waitForTimeout(600);
  await page.evaluate(() => /** @type {any} */ (window).__fsStart());
  // CI のヘッドレスはフレームレートが低く、3.5 秒では着いた足のフレームの組が 1 つしか取れないことがある。
  // 3.5 秒は必ず取り、組が 3 つに満たなければ最長 9 秒まで延ばす(判定の基準は変えない)
  const pairs = () => page.evaluate(() => { const s = /** @type {any} */ (window).__fs; let n = 0;
    for (const k of ['L', 'R']) { const low = Math.min(...s.map(f => f[k].y));
      for (let i = 1; i < s.length; i++) if (s[i][k].y <= low + 0.01 && s[i - 1][k].y <= low + 0.01) n++; }
    return n; });
  await page.waitForTimeout(3500);
  for (let t = 3500; t < 9000 && await pairs() < 3; t += 500) await page.waitForTimeout(500);
  await page.evaluate(() => { /** @type {any} */ (window).__fsOn = false; });
  await page.keyboard.up('w');
  return page.evaluate(() => {
    const s = /** @type {any} */ (window).__fs; let foot = 0, body = 0, n = 0;
    for (const k of ['L', 'R']) {
      const low = Math.min(...s.map(f => f[k].y));
      for (let i = 1; i < s.length; i++) {
        if (s[i][k].y > low + 0.01 || s[i - 1][k].y > low + 0.01) continue;
        foot += Math.hypot(s[i][k].x - s[i - 1][k].x, s[i][k].z - s[i - 1][k].z);
        body += Math.hypot(s[i].b.x - s[i - 1].b.x, s[i].b.z - s[i - 1].b.z); n++;
      }
    }
    const knees = s.flatMap(f => [f.kL, f.kR]).sort((a, b) => a - b);
    return { ratio: body > 0 ? foot / body : 0, n, kneeMedDeg: knees[Math.floor(knees.length / 2)] * 180 / Math.PI };
  });
};

test.describe('CHARACTER-REBUILD-004-C K4: 剣士・戦騎士の背中の武器・全クリップ・足の滑り(設定画の体 / 今の体)', () => {
  for (const [name, job] of [['剣士', false], ['戦騎士', true]]) {
    test(`${name}`, async ({ page, browser }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      const res = {};
      const cmp = await browser.newPage(), cmpErrors = watchErrors(cmp);
      for (const [tag, q, pg] of [['sheet', '?dev=1&body=sheet', page], ['current', '?dev=1&costume=old', cmp]]) {
        await startTestMode(pg, q, job);
        const src = await pg.evaluate(() => /** @type {any} */ (window).__game.parts.bodySource);
        res[tag] = { src, stow: await stowClearance(pg), motion: await motion(pg), slide: await footSlide(pg) };
        if (pg !== page) await pg.close();
      }
      const s = res.sheet, c = res.current;
      console.log(`K4 ${name}: ${JSON.stringify(res)}`);
      expect(cmpErrors, '比べる側(今の体)').toEqual([]);
      expect(s.src).toBe('sheet');
      expect(c.src).toBe('build');
      // 背中の武器: 今の体の下限(剣士 0.05 m、戦騎士 0.007 m: body-standard-stow.spec.js)を下回らない
      expect(s.stow, `背中の武器と髪の殻の間隔 ${s.stow.toFixed(3)} / 今 ${c.stow.toFixed(3)}`).toBeGreaterThanOrEqual(job ? 0.007 : 0.05);
      expect(s.motion.sink).toBeGreaterThan(-0.002);
      expect(s.motion.minKnee).toBeGreaterThan(c.motion.minKnee - 0.01);
      // 武器の最も低い点(クリップごと): 今の体で床の上のクリップは床の上。今の体でも床より下を通るクリップ
      // (戦騎士の basic4・skill2・ult の振り下ろし。既存)は今の体より下がらない
      for (const [clip, t] of Object.entries(s.motion.byClip)) {
        const now = c.motion.byClip[clip];
        expect(t, `${clip}: 武器の最も低い点 ${t.toFixed(3)} / 今 ${now.toFixed(3)}`).toBeGreaterThan(now >= 0 ? -0.01 : now - 0.01);
      }
      if (!job) expect(s.motion.minTip, '剣士はどのクリップでも床の上').toBeGreaterThan(-0.01);
      expect(s.motion.gap).toBeLessThan(c.motion.gap + 0.03);
      expect(s.slide.n, '着いた足のフレームの組(CI の低いフレームレートでも数える)').toBeGreaterThanOrEqual(3);
      expect(c.slide.n, '比べる側(今の体)の着いた足のフレームの組').toBeGreaterThanOrEqual(3);
      expect(s.slide.ratio, `着いた足の滑り ${s.slide.ratio.toFixed(3)} / 今 ${c.slide.ratio.toFixed(3)}`).toBeLessThan(c.slide.ratio + 0.05);
      // 歩く間の膝の中央値は記録だけ(CI のヘッドレスのフレームレートで ±4° ぶれるので判定しない。立脚の膝は単体テストの K5)
      expect(errors).toEqual([]);
    });
  }
});
