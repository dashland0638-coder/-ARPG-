// @ts-check
/* CHARACTER-FACE-REBUILD-001: 立体に作り直した顔と、顔だけの比較ページ(face-studio.html)。
 *   ・剣士・弓師・鷹の目・戦騎士・バーサーカー・魔法使い・魔導士・影の旅人・盗賊は採用済み。作り直す前の顔は ?dev=1&face=old の時だけ dev-review/ の GLB を読む
 *   ・9 表情で絵と形(まぶた・口)が一緒に替わり、まばたきはまぶたの形で閉じる
 *   ・GLB が読めなければ、今までの体で遊べる */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';
import { REVIEW_NEXT, REVIEW_JOBS, REVIEW_CHARS, REVIEW_SCULPTS } from '../src/core/character-costume.js';

async function start(page, query, who = 'warrior') {
  const job = { hawkeye: 'archer', warknight: 'warrior', berserker: 'rogue', archmage: 'mage' }[who];   // 上位職: 旧成長ルールで、元の職の 2 枚目のカード
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__game = { get player(){ return player; } }; window.__become = switchProtagonist;` });
  });
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#open-testmode-btn');
  if (job) await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click('.class-card[data-key="' + (job || (who === 'wanderer' ? 'warrior' : who)) + '"]');
  if (job) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  // 影の旅人は職の一覧に無い。ゲームの交代の処理で替わる
  if (who === 'wanderer') await page.evaluate(() => /** @type {any} */ (window).__become({ classKey: 'wanderer', gender: 'male', personality: 'cool', name: '影の旅人' }, true));
}
const mark = d => `main:${d.id}:${d.design}:${d.version}`;

for (const [who, D, query] of /** @type {const} */ ([['warrior', REVIEW_NEXT.warrior, '?dev=1'], ['archer', REVIEW_NEXT.archer, '?dev=1'], ['hawkeye', REVIEW_JOBS.hawkEye, '?dev=1'], ['warknight', REVIEW_JOBS.battleKnight, '?dev=1'], ['berserker', REVIEW_JOBS.berserker, '?dev=1'], ['mage', REVIEW_NEXT.mage, '?dev=1'], ['archmage', REVIEW_JOBS.archmage, '?dev=1'], ['wanderer', REVIEW_CHARS.wanderer, '?dev=1'], ['rogue', REVIEW_NEXT.rogue, '?dev=1']]))
test(`${who}: 立体の顔が出て、表情とまばたきで形が替わる`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page), glb = [];
  page.on('request', r => { if (new RegExp(`/${who}_[^/]*\\.glb`).test(r.url())) glb.push(new URL(r.url()).pathname); });
  await start(page, query, who);
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(D), { timeout: 40_000 });
  // 今までの体(読めない時の控え)の顔 warrior_texface_head は、通常プレイと同じく読む。姿の GLB は D だけ
  expect([...new Set(glb)].filter(u => !u.endsWith('/warrior_texface_head.glb'))).toEqual(['/' + D.url]);
  const r = await page.evaluate(() => {
    const w = /** @type {any} */ (window), f = w.__game.player.userData.costume.inst.faceMesh, out = {};
    for (const e of ['joy', 'closed', 'pain', 'neutral']) {
      w.__costume.expression(e, { instant: true });
      out[e] = Object.entries(f.morphTargetDictionary).filter(([, i]) => f.morphTargetInfluences[i] > .99).map(([n]) => n);
    }
    w.__costume.expression(null);
    return out;
  });
  expect(r).toEqual({ joy: ['joy'], closed: ['closed'], pain: ['pain'], neutral: [] });
  if (who === 'warrior') await expect.poll(() => page.evaluate(() => {
    const f = /** @type {any} */ (window).__game.player.userData.costume.inst.faceMesh;
    return f.morphTargetInfluences[f.morphTargetDictionary.closed];
  }), { timeout: 30_000, intervals: [30] }).toBeGreaterThan(.1);
  expect(errors).toEqual([]);
});

// CHARACTER-HAIR-REBUILD-001: 新しい髪は採用済み。作り直す前の髪は ?dev=1&face=prev の時だけ。束ね髪・帽子・上位職・影の旅人を 1 体ずつ
for (const [who, key] of [['mage', 'mage'], ['hawkeye', 'hawkEye'], ['wanderer', 'wanderer']]) test(`${who}: 作り直す前の髪は比較用の URL で出る`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await start(page, '?dev=1&face=prev', who);
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_SCULPTS[key].prev), { timeout: 40_000 });
  expect(errors).toEqual([]);
});

test('指定が無ければ採用した顔。比較用の前の顔が読めない時も採用した顔(公開版には比較用の顔が無い)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.route('**/warknight_face_old.glb*', route => route.fulfill({ status: 404, body: 'missing' }));
  for (const q of ['?dev=1&face=old', '?dev=1&face=old&body=sheet&costume=next']) {
    await start(page, q, 'warknight');
    await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_JOBS.battleKnight), { timeout: 40_000 });
    await page.goto('about:blank');
  }
  await page.route('**/warknight_next.glb*', route => route.fulfill({ status: 404, body: 'missing' }));   // 通常の姿も読めない時は、以前の体で遊べる
  await start(page, '?dev=1&face=old', 'warknight');
  await expect(page.locator('html')).toHaveAttribute('data-costume', 'legacy', { timeout: 40_000 });
  await expect.poll(() => page.evaluate(() => {
    let n = 0;
    /** @type {any} */ (window).__game.player.traverse(/** @param {any} o */ o => { if (o.isMesh && o.visible && (o.layers.mask & 1)) n++; });
    return n;
  }), { timeout: 30_000 }).toBeGreaterThan(5);
  await page.unroute('**/warknight_next.glb*');
  await page.goto('about:blank');
  await page.route('**/archer_face_old.glb*', route => route.fulfill({ status: 404, body: 'missing' }));   // 基本職も同じ
  await start(page, '?dev=1&face=old', 'archer');
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_NEXT.archer), { timeout: 40_000 });
  await page.goto('about:blank');
  await start(page, '?dev=1', 'warknight');
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_JOBS.battleKnight), { timeout: 40_000 });
});

test('影の旅人: 比較用の顔が読めない時は、通常の姿で遊べる', async ({ page }) => {
  test.setTimeout(90_000);
  let asked = 0;
  await page.route('**/wanderer_face_old.glb*', route => { asked++; return route.fulfill({ status: 404, body: 'missing' }); });
  await start(page, '?dev=1&face=old', 'wanderer');
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_CHARS.wanderer), { timeout: 40_000 });
  expect(asked).toBeGreaterThan(0);
});

test('顔だけの比較ページ: 職・顔・向き・髪・表情を切り替えられる', async ({ page }) => {
  const errors = watchErrors(page), html = page.locator('html');
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto('/face-studio.html');
  await expect(html).toHaveAttribute('data-ready', 'rogue:new:front:neutral', { timeout: 20_000 });
  await page.getByRole('button', { name: '剣士' }).click();
  await page.getByRole('button', { name: '作り直す前' }).click();
  await page.getByRole('button', { name: '横90°' }).click();
  await page.getByRole('button', { name: '喜び' }).click();
  await expect(html).toHaveAttribute('data-ready', 'warrior:old:side:joy', { timeout: 20_000 });
  const hair = page.getByRole('button', { name: '髪' });
  await expect(hair).toHaveAttribute('aria-pressed', 'true');
  await hair.click();
  await expect(hair).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
