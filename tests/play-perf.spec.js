// @ts-check
/* CHAPTER-1-FINALIZATION-002 §9: 通常プレイの性能の記録(?perf=1)。
 *   ?perf=1 … 上端の中央に 1 行(fps・最長フレーム・draw・tri・メモリ・経過時間)。通常プレイのまま
 *             (デバッグの表示・テストモードは出ない)。タップでステージごとのまとめが開く
 *   付けない … 要素そのものが無い(通常プレイは何も変わらない)
 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

async function start(page, base) {
  await openGame(page, { dev: false, base });
  // 通常プレイのまま: タイトルにテストモードの入口は出ない(?dev=1 の時だけ)
  await expect(page.locator('#open-testmode-btn')).toBeHidden();
  await page.click('#cc-start-btn');
  await page.waitForFunction(() => document.getElementById('hud').classList.contains('active'), null, { timeout: 120_000 });
}

test('?perf=1: 通常プレイのまま 1 行の計測が出て、タップでステージごとのまとめが開く', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await start(page, '/?perf=1');
  const el = page.locator('#play-perf');
  await expect(el).toBeVisible({ timeout: 30_000 });
  await expect(el).toHaveText(/^fps \d+ {2}worst \d+ms {2}draw \d+ {2}tri \d+k? {2}mem (\d+MB|—) {2}t \d+:\d\d$/);
  // 通常プレイのまま: デバッグの計測パネルは出ない
  await expect(page.locator('#perf-panel')).not.toHaveClass(/show/);
  // 上端の中央、HUD の名前・ミニマップと重ならない
  const box = await el.boundingBox();
  for (const id of ['#hud-name', '#minimap']) {
    const other = await page.locator(id).boundingBox();
    if (!box || !other) continue;
    const overlap = box.x < other.x + other.width && other.x < box.x + box.width && box.y < other.y + other.height && other.y < box.y + box.height;
    expect(overlap, `${id} と重ならない`).toBe(false);
  }
  await page.waitForTimeout(3000);
  await el.tap();
  await expect(el).toHaveClass(/open/);
  await expect(el).toContainText('酒場: fps 平均/最低');
  await expect(el).toContainText('合計: ');
  await page.screenshot({ path: test.info().outputPath('play-perf-open.png') });
  await el.tap();
  await expect(el).not.toHaveClass(/open/);
  expect(errors).toEqual([]);
});

test('?perf=1 が無ければ要素を作らない', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await start(page, '/');
  await page.waitForTimeout(1500);
  await expect(page.locator('#play-perf')).toHaveCount(0);
  expect(errors).toEqual([]);
});
