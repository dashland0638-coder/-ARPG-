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
import { MAIN_COSTUMES, COSTUME_MAIN, costumeMarker } from '../src/core/character-costume.js';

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
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.__game = { state, CLIPS, STANCE, applyPose, updateFootPose, sampleClip, legSoleLowest, rigKeyOf, vr2GaitProfile, gaitProfileFor, attackRangeMul, BUILD, get parts(){ return playerMixerParts; }, get player(){ return player; } };` });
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
    near(r.head, D.stature_skull_top - D.headR, 0.06, '頭の中心');
    expect(Math.abs(r.foot), `足の裏が床: ${r.foot}`).toBeLessThan(0.06);
    expect(r.marker).toBe('legacy');
    expect(await page.locator('#costume-error').count()).toBe(0);
    expect(errors).toEqual([]);
  });

  test('?dev=1 が無ければ body=sheet は効かない(今の BUILD.warrior と新メイン衣装)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await start(page, '?body=sheet');
    await page.waitForFunction(m => document.documentElement.dataset.costume === m, costumeMarker(COSTUME_MAIN, MAIN_COSTUMES.warrior), { timeout: 20_000 });
    const r = await pivots(page);
    expect(r.source).toBe('build');
    expect(r.build.stature).toBe(2.54);
    expect(errors).toEqual([]);
  });

  /* K4: 全クリップの姿勢を本物の applyPose / updateFootPose で刻む(フレームの間に何も起きないよう 1 回の evaluate で) */
  const motion = page => page.evaluate(() => {
    const g = /** @type {any} */ (window).__game, P = g.parts, root = g.player, dims = P.legDims;
    const rk = g.rigKeyOf(g.state.classDef), clips = g.CLIPS[rk], st = g.STANCE[rk];
    const V = root.position.constructor, r = { frames: 0, sink: 0, minKnee: 9, minTip: 9, gap: 0, gapN: 0 };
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
        r.minTip = Math.min(r.minTip, lo - root.position.y - ground);
        if (pose.grip === 'BOTH') { r.gap += P.handL.getWorldPosition(new V()).distanceTo(P.handR.getWorldPosition(new V())); r.gapN++; }
        r.frames++;
      }
    }
    r.gap /= Math.max(1, r.gapN);
    return r;
  });

  test('K4: 全クリップで足が沈まず・膝が伸び切らず・大剣が床に刺さらず、両手の間隔は今の体と同じ程度', async ({ page, browser }) => {
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await start(page, '?dev=1&body=sheet');
    const s = await motion(page);
    const other = await browser.newPage();
    await start(other, '?dev=1');
    const c = await motion(other);
    await other.close();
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
    const other = await page.context().browser().newPage();
    await start(other, '?dev=1');
    const c = await other.evaluate(() => { const g = /** @type {any} */ (window).__game;
      return { stride: g.vr2GaitProfile().stride, base: g.gaitProfileFor('warrior', g.state.job).stride,
        range: g.state.classDef.meleeRange * g.attackRangeMul(), spd: g.state.classDef.spd }; });
    await other.close();
    expect(c.stride, '今の体は今の歩幅').toBe(c.base);
    expect(r.range, '攻撃の届く距離').toBe(c.range);
    expect(r.spd, '移動の速さ').toBe(c.spd);
    expect(errors).toEqual([]);
  });
});
