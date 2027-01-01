// @ts-check
/* 受けたダメージの数字は、描画が 1 コマ詰まっても消えない。
   数字の要素は使い回す。片づけの時計が「出した時」から進むと、表示を始める前に 0.82 秒を超えたコマで片づけられ、
   次の数字に使い回されて、受けた数字が一度も出ないことがあった(PR #228 の CI、村のボスの爆発の 30) */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test('ダメージの数字: 1 コマが 0.9 秒かかっても、受けた数字が別の数字に置き換わらない', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + `
;window.__pop = { pop(n, incoming){ spawnDamagePopup(state.pos.clone(), n, false, false, incoming); } };` });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'duskvillage', level: 30 });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  const shown = await page.evaluate(async () => {
    const W = /** @type {any} */ (window), out = [];
    const frame = () => new Promise(r => requestAnimationFrame(r));
    for (let k = 0; k < 6; k++) {
      await new Promise(done => requestAnimationFrame(() => {
        // ゲームの更新と同じ順: 次のコマの処理(攻撃が当たって数字が出る)を先に予約し、その後で受けた数字を出す
        requestAnimationFrame(() => { W.__pop.pop(7, false); done(0); });
        W.__pop.pop(900 + k, true);
        const t = performance.now(); while (performance.now() - t < 900);
      }));
      await frame();
      out.push([...document.querySelectorAll('.dmg-pop.incoming.dmg-pop-run')].some(e => e.textContent === '-' + (900 + k)));
      await new Promise(r => setTimeout(r, 300));
    }
    return out;
  });
  expect(shown).toEqual(Array(6).fill(true));
  expect(errors).toEqual([]);
});
