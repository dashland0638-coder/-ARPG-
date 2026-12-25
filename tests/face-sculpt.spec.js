// @ts-check
/* CHARACTER-FACE-REBUILD-001: 立体に作り直した顔の剣士(比較用、?dev=1&face=A / B)と、顔だけの比較ページ(face-studio.html)。
 *   ・A / B の時だけ dev-review/ の GLB を読む。通常プレイは今までの剣士のまま(tests/costume-source-of-truth.spec.js も見る)
 *   ・9 表情で絵と形(まぶた・口)が一緒に替わり、まばたきはまぶたの形で閉じる
 *   ・GLB が読めなければ、今までの体で遊べる */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';
import { REVIEW_SCULPTS, REVIEW_NEXT } from '../src/core/character-costume.js';

async function start(page, query) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: `${await r.text()}\n;window.__game = { get player(){ return player; } };` });
  });
  await openGame(page, { dev: false, base: '/' + query });
  await page.click('#open-testmode-btn');
  await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
}
const mark = d => `main:${d.id}:${d.design}:${d.version}`;

for (const k of ['A', 'B']) test(`face=${k}: 新しい顔の剣士が出て、表情とまばたきで形が替わる`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page), glb = [], D = REVIEW_SCULPTS[k];
  page.on('request', r => { if (/warrior[^/]*\.glb/.test(r.url())) glb.push(new URL(r.url()).pathname); });
  await start(page, `?dev=1&face=${k}`);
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
  if (k === 'A') await expect.poll(() => page.evaluate(() => {
    const f = /** @type {any} */ (window).__game.player.userData.costume.inst.faceMesh;
    return f.morphTargetInfluences[f.morphTargetDictionary.closed];
  }), { timeout: 30_000, intervals: [30] }).toBeGreaterThan(.1);
  expect(errors).toEqual([]);
});

test('指定が無ければ今までの剣士。新しい顔が読めない時は今までの体で遊べる', async ({ page }) => {
  test.setTimeout(120_000);
  await page.route('**/warrior_face_a.glb*', route => route.fulfill({ status: 404, body: 'missing' }));
  await start(page, '?dev=1&face=A');
  await expect(page.locator('html')).toHaveAttribute('data-costume', 'legacy', { timeout: 40_000 });
  await expect.poll(() => page.evaluate(() => {
    let n = 0;
    /** @type {any} */ (window).__game.player.traverse(/** @param {any} o */ o => { if (o.isMesh && o.visible && (o.layers.mask & 1)) n++; });
    return n;
  }), { timeout: 30_000 }).toBeGreaterThan(5);
  await page.goto('about:blank');
  await start(page, '?dev=1');
  await expect(page.locator('html')).toHaveAttribute('data-costume', mark(REVIEW_NEXT.warrior), { timeout: 40_000 });
});

test('顔だけの比較ページ: 顔・向き・髪・表情を切り替えられる', async ({ page }) => {
  const errors = watchErrors(page), html = page.locator('html');
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto('/face-studio.html');
  await expect(html).toHaveAttribute('data-ready', 'A:front:neutral', { timeout: 20_000 });
  await page.getByRole('button', { name: '前の版(#184)' }).click();
  await page.getByRole('button', { name: '横90°' }).click();
  await page.getByRole('button', { name: '喜び' }).click();
  await expect(html).toHaveAttribute('data-ready', 'old:side:joy', { timeout: 20_000 });
  const hair = page.getByRole('button', { name: '髪' });
  await expect(hair).toHaveAttribute('aria-pressed', 'true');
  await hair.click();
  await expect(hair).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
