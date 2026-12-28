// @ts-check
/* CHARACTER-REBUILD-NEXT: 酒場の人物・加入前の影の旅人・立っている仲間の新しい姿(core/tavern-folk.js)。
 *   ・通常プレイの姿(DEC-067 N-56)。?dev=1&costume=old では以前の姿のまま、GLB も読まない
 *   ・位置・向き・影だまりは今までの人物のまま。歩いた時だけ脚が動く
 *   ・GLB が読めない時は今までの姿のまま遊べる */
import { test, expect } from '@playwright/test';
import { openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__tf = {
  town(road){ state.smithJoined = true; if(road) state.scenarioClears = Object.assign({}, state.scenarioClears, {clocktower:1, road:1}); returnToTownNow(false); return true; },
  now(){ return folkFigures.filter(k=> k.seen).map(k=>{ const v = []; k.g.children.forEach(o=>{ if(o.visible && o !== k.g.userData.pool && !o.isLight) v.push(o.name); });
    return {who:k.g.userData.folk, x:+k.g.position.x.toFixed(2), z:+k.g.position.z.toFixed(2), shown:v}; }).sort((a, b)=> a.who < b.who ? -1 : 1); },
  places(){ return {keep:[BARTENDER_POS.x, BARTENDER_POS.z], smith:[SMITH_POS.x, SMITH_POS.z], guide:[SHADOW_GUIDE_POS.x, SHADOW_GUIDE_POS.z]}; },
  guide(){ let g = null; scene.traverse(o=>{ if(o.userData.wandererPreJoin) g = o; }); return {pool: +g.userData.pool.material.opacity.toFixed(2), lights: g.children.filter(o=> o.isLight).length}; },
  shadows(){ const ms = folkFigures.filter(k=> k.seen).map(k=> k.f.root.children[1]), hit = new Set();   // 影の描画の間だけ代役が出るか
    ms.forEach(m=>{ let v = false; Object.defineProperty(m, 'visible', {configurable:true, get: ()=> v, set: x=>{ v = x; if(x) hit.add(m); }}); });
    renderer.shadowMap.needsUpdate = true; renderScene();
    const left = ms.filter(m=> m.visible).length; ms.forEach(m=>{ delete m.visible; m.visible = false; });
    return {all: ms.length, cast: hit.size, left}; },
  walk(){ const g = buildCastFigure('rogue'); scene.add(g); let max = 0;
    for(let i = 0; i < 40; i++){ g.position.z += 2.4/60; updateFolkFigures(1/60); const k = folkFigures.find(f=> f.g === g); max = Math.max(max, k.f.stride()); }
    for(let i = 0; i < 60; i++) updateFolkFigures(1/60);
    const rest = folkFigures.find(f=> f.g === g).f.stride(); scene.remove(g); updateFolkFigures(1/60);
    return {max, rest, left: folkFigures.some(f=> f.g === g)}; },
};`;

async function toTown(page, query, road = false) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query });
  await startTestMode(page, { classKey: 'warrior' });
  await expect.poll(() => page.evaluate(r => window.__tf.town(r), road)).toBe(true);
}
const NEXT = '';   // 通常プレイの姿(DEC-067 N-56)

test('通常プレイの姿: 酒場の 6 人が新しい姿で、今までと同じ場所に居る。隅の人物に紫の灯りは無い', async ({ page }) => {
  await toTown(page, NEXT);
  await expect.poll(() => page.evaluate(() => window.__tf.now().map(k => k.who)), { timeout: 30000 })
    .toEqual(['barkeep_stand', 'carter_sit', 'hunter_sit', 'scholar_sit', 'smith_stand', 'traveler_sit']);
  const r = await page.evaluate(() => ({ now: window.__tf.now(), at: window.__tf.places(), guide: window.__tf.guide() }));
  const pos = Object.fromEntries(r.now.map(k => [k.who, [k.x, k.z]]));
  expect(pos.barkeep_stand).toEqual(r.at.keep);
  expect(pos.smith_stand).toEqual(r.at.smith);
  expect(pos.traveler_sit).toEqual(r.at.guide);
  for (const k of r.now) expect(k.shown, k.who).toEqual(['tavern-folk']);
  expect(r.guide).toEqual({ pool: 0.2, lights: 0 });
  expect(await page.evaluate(() => window.__tf.shadows())).toEqual({ all: 6, cast: 6, left: 0 });
});

test('道の後の酒場: 仲間 3 人が新しい姿で隅の卓に立つ。歩く間だけ脚が動き、居なくなれば忘れる', async ({ page }) => {
  await toTown(page, NEXT, true);
  await expect.poll(() => page.evaluate(() => window.__tf.now().map(k => k.who)), { timeout: 30000 })
    .toEqual(expect.arrayContaining(['archer_stand', 'mage_stand', 'warrior_stand']));
  // 部屋(壁は x ±8.7・z 6.3〜23.7)の中に、離れて立つ
  const party = (await page.evaluate(() => window.__tf.now())).filter(k => /^(warrior|mage|archer)_stand$/.test(k.who));
  for (const k of party) { expect(Math.abs(k.x), k.who).toBeLessThan(8.2); expect(k.z, k.who).toBeGreaterThan(6.8); }
  for (const a of party) for (const b of party) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1);
  const w = await page.evaluate(() => window.__tf.walk());
  expect(w.max).toBeGreaterThan(0.2);
  expect(w.rest).toBe(0);
  expect(w.left).toBe(false);
});

test('以前の姿(costume=old): 新しい人物を読まず、以前の姿のまま', async ({ page }) => {
  const asked = [];
  page.on('request', q => { if (q.url().includes('tavern_')) asked.push(q.url()); });
  await toTown(page, '&costume=old');
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => window.__tf.now())).toEqual([]);
  expect((await page.evaluate(() => window.__tf.guide())).lights).toBe(1);
});

test('GLB が読めない時: 今までの姿のまま遊べる', async ({ page }) => {
  await page.route('**/tavern_*.glb*', r => r.fulfill({ status: 404, body: '' }));
  await toTown(page, NEXT);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__tf.now())).toEqual([]);
  expect(await page.evaluate(() => window.__tf.guide())).toEqual({ pool: 0.55, lights: 1 });
});
