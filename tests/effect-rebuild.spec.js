// @ts-check
/* 戦闘・環境エフェクト(EFFECT-REBUILD-001、設計 .ai/design/EFFECT-REBUILD-001-design.md)。
 *
 * 実際のゲーム(テストモードの訓練場)で確かめる:
 *   ・8 職それぞれで、命中・属性・予兆の着弾・撃破・被弾・回避の土煙を出しても
 *       - シーンの物体の数が増えない(プールの使い回し)
 *       - 点光源の数・シェーダープログラムの数が増えない(PR #163 の固定数・Warmup を壊さない)
 *       - 時間が経つと全部畳まれる(active = 0、表示も消える)
 *   ・画質を軽量に下げると、同時に動く粒が上限まで減る(命中の閃光・輪は残る)
 *   ・844×390(iPhone の横画面)で高・軽量の画を撮る(目視の比較用の添付)
 * 状態は route で連結スクリプトの末尾に足す probe で読む(character-visual-budget.spec.js と同じ作法)。
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__fx = (function(){
  const V = (x, y, z)=> new THREE.Vector3(x, y, z);
  function lights(){ let n = 0; scene.traverse(o=>{ if(o.isLight) n++; }); return n; }
  function objs(){ let n = 0; scene.traverse(()=>{ n++; }); return n; }
  function fxObjs(){ let n = 0; if(combatVfx) combatVfx.root.traverse(()=>{ n++; }); return n; }
  return {
    info(){ return { objects: objs(), fxObjects: fxObjs(), lights: lights(), programs: renderer.info.programs ? renderer.info.programs.length : -1,
      fx: combatVfx ? combatVfx.stats() : null, quality: qualityIdx, visible: combatVfx ? combatVfx.objects.filter(o=>o.visible).length : -1,
      job: state.job, cls: state.classDef && state.classDef.key }; },
    burst(){
      const p = state.pos, f = V(Math.sin(state.facing), 0, Math.cos(state.facing));
      for(let i = 0; i < 24; i++){
        const c = V(p.x + f.x * 1.5, p.y + 1.1, p.z + f.z * 1.5);
        spawnImpactVfx(c, f, { weight: 1 + (i % 3) * 0.4, isFinish: i % 5 === 0, isCrit: i % 7 === 0, guard: i % 11 === 0 });
      }
      ['physical','fire','lightning','arcane','poison','light','shadow','water'].forEach((el, i)=>{
        combatVfx.elementBurst(V(p.x + i - 4, p.y + 0.5, p.z + 3), el, 1.5, 1);
      });
      combatVfx.boltLine(V(p.x, p.y + 1, p.z), V(p.x + 4, p.y + 1, p.z + 2), 0xa8d8ff);
      ['normal','elite','boss','bossUlt'].forEach((t, i)=> combatVfx.telegraphRelease(p.x + i * 2, p.y, p.z - 3, 2.5, 0xff6a3a, t));
      combatVfx.groundSlash(p.x, p.y, p.z, state.facing, 3, 0.8, 0xff8a5a, 1);
      combatVfx.death(V(p.x, p.y + 1, p.z + 2), 0x8a6a5a, false);
      combatVfx.death(V(p.x, p.y + 1, p.z - 2), 0xa04a3a, true);
      spawnIncomingVfx(30);
      combatVfx.dust(p, 0.8, f);
      combatVfx.sparkle(V(p.x, p.y + 0.6, p.z), 0xffe2a0, 16);
      spawnCastVfx('melee');
      spawnSkillAreaVfx(p, 3, 'fire');
    },
    clear(){ combatVfx.clear(); },
    pause(on){ state.paused = !!on; },
    setQuality(i){ qualityIdx = i; applyQualitySetting(); },
    frame(){ renderer.render(scene, camera); return renderer.info.programs ? renderer.info.programs.length : -1; },
  };
})();
`;

const JOBS = [
  { name: '剣士', key: 'warrior', job: false },
  { name: '戦騎士', key: 'warrior', job: true },
  { name: '盗賊', key: 'rogue', job: false },
  { name: 'バーサーカー', key: 'rogue', job: true },
  { name: '魔法使い', key: 'mage', job: false },
  { name: '魔導士', key: 'mage', job: true },
  { name: '弓師', key: 'archer', job: false },
  { name: '鷹の目', key: 'archer', job: true },
];

async function startTraining(page, j){
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${j.key}"]`);
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  if (j.job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__fx && document.querySelector('#canvas-wrap canvas')), null, { timeout: 20_000 });
  await page.waitForTimeout(800);
}

for (const j of JOBS) {
  test(`${j.name}: 命中・属性・予兆・撃破を出しても物体・光・プログラムが増えず、時間で全部畳まれる`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await startTraining(page, j);
    // 通常攻撃(軌跡・命中の実経路)を少し振ってから基準を取る
    for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(250); }
    await page.waitForFunction(() => window.__fx.info().fx.active === 0, null, { timeout: 30_000 });
    // 計測の間はゲームを止める(既存の演出・訓練の人形の物体の出入りを混ぜない。エフェクトの減衰は後で再開して確かめる)
    await page.evaluate(() => { window.__fx.pause(true); window.__fx.frame(); });
    const before = await page.evaluate(() => window.__fx.info());
    expect(before.fx, 'エフェクトの系が起動時に作られている').not.toBeNull();
    expect(before.job ? 1 : 0).toBe(j.job ? 1 : 0);
    for (let k = 0; k < 3; k++) {
      await page.evaluate(() => window.__fx.burst());
      const mid = await page.evaluate(() => { const p = window.__fx.frame(); return Object.assign(window.__fx.info(), { p }); });
      expect(mid.fx.active, '出した直後は動いている').toBeGreaterThan(0);
      expect(mid.fxObjects, 'エフェクトの物体の数は一定(プールの使い回し)').toBe(before.fxObjects);
      expect(mid.objects, 'シーンの物体の数が増えない').toBe(before.objects);
      expect(mid.lights, '点光源の数が増えない(PR #163)').toBe(before.lights);
      expect(mid.p, 'シェーダープログラムが増えない(起動時の Warmup で揃っている)').toBe(before.programs);
    }
    await page.evaluate(() => window.__fx.pause(false));
    await page.waitForFunction(() => { const i = window.__fx.info(); return i.fx.active === 0 && i.visible === 0; }, null, { timeout: 40_000 });
    const after = await page.evaluate(() => window.__fx.info());
    expect(after.fxObjects).toBe(before.fxObjects);
    // 再開後のシーン全体は既存の演出(足元の土煙の球・振りの扇など、旧来の一時的な物体)が出入りするので、
    // 全体の一致は止めた区間(上)で確かめる。ここではエフェクトの物体・光・プログラムが戻らず増えていないことを見る
    expect(await page.evaluate(() => window.__fx.frame()), '減衰の後もプログラムが増えない').toBe(before.programs);
    expect(after.lights).toBe(before.lights);
    expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
  });
}

test('画質: 軽量では同時に動く粒が上限まで減り、閃光・輪は残る。844×390 で高・軽量を撮る', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 844, height: 390 });
  const errors = watchErrors(page);
  await startTraining(page, { key: 'warrior', job: true });
  await page.evaluate(() => window.__fx.setQuality(2));
  await page.evaluate(() => window.__fx.burst());
  await page.evaluate(() => window.__fx.frame());
  const hi = await page.evaluate(() => window.__fx.info());
  await info.attach('effects-high-844x390', { body: await page.screenshot({ path: info.outputPath('effects-' + (await page.evaluate(() => window.__fx.info().quality)) + '.png') }), contentType: 'image/png' });
  await page.evaluate(() => window.__fx.clear());
  await page.evaluate(() => window.__fx.setQuality(0));
  await page.evaluate(() => window.__fx.burst());
  await page.evaluate(() => window.__fx.frame());
  const lo = await page.evaluate(() => window.__fx.info());
  await info.attach('effects-low-844x390', { body: await page.screenshot({ path: info.outputPath('effects-' + (await page.evaluate(() => window.__fx.info().quality)) + '.png') }), contentType: 'image/png' });
  expect(hi.fx.quality).toBe(2);
  expect(lo.fx.quality).toBe(0);
  expect(lo.fx.streaks).toBeLessThanOrEqual(40);
  expect(lo.fx.shards).toBeLessThanOrEqual(20);
  expect(lo.fx.motesAdd + lo.fx.motesNormal).toBeLessThanOrEqual(48 * 2);
  expect(lo.fx.streaks + lo.fx.shards + lo.fx.motesAdd + lo.fx.motesNormal,
    '軽量は高より粒が少ない').toBeLessThan(hi.fx.streaks + hi.fx.shards + hi.fx.motesAdd + hi.fx.motesNormal);
  expect(lo.fx.flashes, '軽量でも閃光は残る').toBeGreaterThan(0);
  expect(lo.fx.rings, '軽量でも輪は残る').toBeGreaterThan(0);
  expect(lo.fxObjects).toBe(hi.fxObjects);
  expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
});
