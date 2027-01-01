// @ts-check
/* CHARACTER-REBUILD-009: 剣士の顔(D 方式 = 顔テクスチャ)を通常プレイで使う(22-warrior-face.js)。

   見るもの:
   - 通常プレイの新規開始(剣士)で、頭が UV 付きの頭に替わり、顔のテクスチャが当たり、板の目・口が描かれない
   - 表情の決まり: 通常 / 被弾 = 苦痛(0.55 秒の後に戻る)/ 戦闘の構え = 決意 / 会話の間 = 通常、台詞の expr ならその表情 /
     会話が終われば台詞の表情は捨てる
   - ボス撃破(洋館の当主、本編と同じ撃破の入口)の後、結果画面の前に 1.2 秒、顔の寄り + 喜び。寄りが終われば
     結果画面が出て、カメラの寄りは外れる
   - 剣士でない主人公(魔法使い)は顔を替えず、勝利の寄りも無い(結果画面はすぐ)
   - ?face=legacy で今までの顔(戻せること)
   体・髪・帽子・衣装・武器は替えない(頭のメッシュの形と顔の描き方だけ)。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode, dismissIntroDialogue } from './helpers.js';

const PROBE = `
;window.__wf = {
  shots: [],
  info(){
    const P = playerMixerParts, nx = nextFaceOf(player), f = nx ? { drv: nx.plateFace } : player && player.userData.warriorFace;
    const head = P && P.head;
    return {
      status: document.documentElement.dataset.warriorFace || null,
      next: !!nx,   // 採用した新しい姿の顔(DEC-067 N-42)
      cls: state.classDef && state.classDef.key,
      applied: !!(f && f.drv),
      expr: f && f.drv ? f.drv.cur : null,
      hasUv: !!(head && head.geometry.getAttribute('uv')),
      headTris: head ? (head.geometry.index ? head.geometry.index.count / 3 : 0) : 0,
      map: !!(head && head.material && head.material.map),
      platesVisible: !!(P && P.eyePivot && P.eyePivot.children.some(m => m.isMesh && m.visible)),
      mouthVisible: !!(P && P.faceParts && P.faceParts[0] && P.faceParts[0].visible),
      faceShot: document.documentElement.dataset.faceShot || null,
      sceneFace: !!(sceneShot && sceneShot.face),
      result: document.getElementById('clear-overlay').classList.contains('active'),
      dlg: !!state.dialogueActive,
      guest: state.guestClassKey || null,
      // 支援の剣士の姿(buildGuestFigure も buildPlayer で組む): 顔のテクスチャが付き、表情は通常のまま

      guestFaces: (_warriorFaceFigs || []).filter(x => x.group !== player && x.group.parent && x.drv).map(x => x.drv.cur),
    };
  },
  hurt(){ state.hp = Math.max(1, state.hp - 5); return state.hp; },
  stance(on){ state.combatStanceT = on ? 5 : 0; },
  talk(expr){
    state.dialogueActive = true; state.dialogueBoss = null; state.dialogueKind = 'shadowGuide'; state.dialogueIndex = 0;
    state.dialogueLines = [{ name: '剣士', text: 'テスト', expr }, { name: '店主', text: '二行目' }];
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  },
  killBoss(){ const b = enemies.find(e => e.isBoss && e.hp > 0); if(!b) return null; if(b.lordState || b.key === 'duskEcho' || b.key === 'towerWarden') b.phase = 3; /* 館の主・村の残響・止刻の残響は段階を飛ばせない(DEC-083・097・106)。最後の段階から倒す */ dealDamageToEnemy(b, 1e7, false); return b.key; },
};
window.__wf.frames = [];
requestAnimationFrame(function tick(){ window.__wf.frames.push(performance.now()); requestAnimationFrame(tick); });
new MutationObserver(()=>{ const v = document.documentElement.dataset.faceShot; if(v) window.__wf.shots.push({ v, t: performance.now() }); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-face-shot'] });
new MutationObserver(()=>{ if(document.getElementById('clear-overlay').classList.contains('active') && !window.__wf.resultAt) window.__wf.resultAt = performance.now(); })
  .observe(document.getElementById('clear-overlay'), { attributes: true, attributeFilter: ['class'] });
`;

async function probe(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
}
const W = (page, fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__wf[fn](...a), [fn, a]);
const drain = async page => {
  for (let quiet = 0; quiet < 5;) {
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
      await page.evaluate(() => document.getElementById('dialogue-overlay').click()); quiet = 0;
    } else quiet++;
    await page.waitForTimeout(300);
  }
};

test.describe('剣士の顔(D 方式、CHARACTER-REBUILD-009)', () => {
  for (const old of [false, true]) test(`${old ? '以前の姿(?dev=1&costume=old)' : '通常プレイ(新しい姿)'}: 顔のテクスチャに替わり、表情が決まりどおりに替わって戻る`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await probe(page);
    await openGame(page, { dev: old, query: '&costume=old' });
    await page.click('#cc-start-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
    await page.waitForFunction(() => /** @type {any} */ (window).__wf && window.__wf.info().applied, null, { timeout: 60_000 });
    const i0 = await W(page, 'info');
    expect(i0).toMatchObject({ cls: 'warrior', applied: true, next: !old });
    if (old) {
      expect(i0).toMatchObject({ status: 'ready', hasUv: true, map: true, platesVisible: false, mouthVisible: false });
      expect(i0.headTris, 'UV 付きの頭(4,256 三角形)').toBe(4256);
    }
    expect(i0.expr).toBe('neutral');
    // 被弾 = 苦痛、0.55 秒の後に通常へ戻る
    await W(page, 'hurt');
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('pain');
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 10_000 }).toBe('neutral');
    // 戦闘の構え = 決意、解けたら通常
    await W(page, 'stance', true);
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('determination');
    await W(page, 'stance', false);
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('neutral');
    // 会話: 台詞の expr(喜び)→ 次の台詞(expr なし)は通常 → 会話の後も通常。構えがあっても会話の間は決意にしない
    await W(page, 'stance', true);
    await W(page, 'talk', 'joy');
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('joy');
    await page.evaluate(() => document.getElementById('dialogue-overlay').click());
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('neutral');
    await drain(page);
    await W(page, 'stance', false);
    await expect.poll(async () => (await W(page, 'info')).expr, { timeout: 5_000 }).toBe('neutral');
    if (!old) expect(await page.evaluate(() => /** @type {any} */ (window).__warriorFace === undefined), '開発用の口は通常プレイに無い').toBe(true);
    expect(errors).toEqual([]);
  });

  for (const [classKey, scenario, waypoint] of [['warrior', 'mansion', 'bosshall'], ['mage', 'duskvillage', 'boss']]) test(`ボス撃破(${classKey}): 結果画面の前に 1.2 秒、顔の寄り + 喜び。その後に結果画面、寄りは外れる`, async ({ page }) => {
    test.setTimeout(480_000);
    const errors = watchErrors(page);
    await probe(page);
    await openGame(page);
    await startTestMode(page, { classKey, scenario, waypoint });
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForFunction(() => /** @type {any} */ (window).__wf && window.__wf.info().applied, null, { timeout: 60_000 });
    await drain(page);
    await expect.poll(() => W(page, 'killBoss'), { timeout: 60_000 }).not.toBeNull();
    /* 撃破の後の会話・演出を送りながら、勝利の寄りと結果画面を待つ。出た時点で抜ける。上限 300 秒: 描画が約 2fps だと
       村の撃破後の演出だけで 96 秒かかり、CI では 120 秒を超えた(2026-12-23) */
    const end = Date.now() + 300_000;
    let sawJoy = false, sawSceneFace = false;
    while (Date.now() < end) {
      const i = await W(page, 'info');
      if (i.faceShot === 'victory') { if (i.expr === 'joy') sawJoy = true; if (i.sceneFace) sawSceneFace = true; }
      if (i.result) break;
      if (!i.faceShot && await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
        await page.evaluate(() => document.getElementById('dialogue-overlay').click());
      }
      await page.waitForTimeout(100);
    }
    const t = await page.evaluate(() => ({ shots: window.__wf.shots, resultAt: window.__wf.resultAt, frames: window.__wf.frames }));
    const shot = t.shots.find(s => s.v === 'victory');
    expect(shot, '勝利の寄りが出た').toBeTruthy();
    expect(t.resultAt, '結果画面が出た').toBeTruthy();
    const gap = (t.resultAt - shot.t) / 1000;
    expect(gap, `寄りから結果画面まで約 1.2 秒: ${gap}`).toBeGreaterThan(1.0);
    /* 上限 2.5 秒。描画が 1 回 1 秒近くかかる CI では、1.2 秒のタイマーが描画に塞がれて遅れる(12d3d1b の CI で 3.25 秒)。
       その時は、期限(1.2 秒)を過ぎてから描画 3 回以内に結果画面が出たことを見る = 待ちが余分に入っていない */
    const late = t.frames.filter(x => x > shot.t + 1200 && x < t.resultAt).length;
    expect(gap < 2.5 || late <= 3, `結果画面まで ${gap} 秒、期限の後の描画 ${late} 回`).toBe(true);
    expect(sawJoy, '寄りの間は喜び').toBe(true);
    expect(sawSceneFace, 'カメラが顔へ寄った(場面カメラ)').toBe(true);
    const after = await W(page, 'info');
    expect(after).toMatchObject({ result: true, faceShot: null, sceneFace: false });
    expect(errors).toEqual([]);
  });

  test('以前の姿(?dev=1&costume=old): 剣士でない主人公(魔法使い)は顔を替えず、勝利の寄りも無い。?face=legacy で今までの顔に戻せる', async ({ page }) => {
    test.setTimeout(480_000);
    const errors = watchErrors(page);
    await probe(page);
    await openGame(page, { query: '&costume=old' });
    await startTestMode(page, { classKey: 'mage', scenario: 'duskvillage', waypoint: 'boss' });   // 村は魔法使いが主人公(第一章の顔ぶれ)
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForFunction(() => /** @type {any} */ (window).__wf);
    await page.waitForTimeout(1500);
    const m = await W(page, 'info');
    expect(m).toMatchObject({ cls: 'mage', applied: false, platesVisible: true, mouthVisible: true });
    // 村の支援は剣士: 支援の姿にも剣士の顔(表情は通常のまま)
    expect(m.guest).toBe('warrior');
    await expect.poll(async () => (await W(page, 'info')).guestFaces, { timeout: 30_000 }).toEqual(['neutral']);
    await drain(page);
    await expect.poll(() => W(page, 'killBoss'), { timeout: 60_000 }).not.toBeNull();
    const end = Date.now() + 300_000;
    while (Date.now() < end && !(await W(page, 'info')).result) {
      if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
        await page.evaluate(() => document.getElementById('dialogue-overlay').click());
      }
      await page.waitForTimeout(150);
    }
    expect((await W(page, 'info')).result).toBe(true);
    expect(await page.evaluate(() => window.__wf.shots.length), '剣士でなければ寄らない').toBe(0);

    // 戻し方: ?face=legacy(以前の姿)
    await page.goto('/?dev=1&costume=old&face=legacy');
    await page.click('#cc-start-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await page.waitForFunction(() => /** @type {any} */ (window).__wf && window.__wf.info().cls === 'warrior');
    await page.waitForTimeout(2000);
    const l = await W(page, 'info');
    expect(l).toMatchObject({ status: null, applied: false, map: false, platesVisible: true, mouthVisible: true });
    expect(errors).toEqual([]);
  });
});
