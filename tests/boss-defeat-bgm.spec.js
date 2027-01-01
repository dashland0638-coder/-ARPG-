// @ts-check
/* MUSIC-AUDIO-REBUILD-001-B: 宵待ちの村のボスを倒した後、ボス曲が鳴り続けない。

   実機での不具合: 撃破(onBossDefeated)は直ちに会話の状態(後日談 → 結果画面)へ入り、遊べる間だけ
   音楽の状態を進めていたため、撃破の瞬間の「ボス」のまま止まってボス曲が鳴り続けた。

   確かめること(?dev=1 の左下の BGM 表示 #dev-bgm-count と、AudioBufferSourceNode の記録だけを読む):
     1. ボス戦の間はボス曲(cue:boss)
     2. 撃破の直後(静けさ 4 秒のゲーム内時間の前)はボス曲のまま ―― 撃破の演出で早く途切れない
        (撃破の印は表示の calm:。生きたボスが 18m 以内にいる間は数えず、撃破の後だけ数える)
     3. 撃破から静けさ 4 秒(ゲーム内)の後に探索へ戻る(表示から cue が消える)。後日談の間に戻る
     4. 戻った場所の曲(黄昏の小径、1 周 60 秒)は頭からではなく、戦闘前からの時計の位置から鳴る
     5. 同時に鳴りうる BGM は 2 つまで、戻った後に cue:boss が復活しない
   時間: 自動テストのゲーム内時間は実時間の 1/4(core/sim-time.js)。ゲーム内の時刻は rAF の間隔から推定する */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode, disableCameraAutoFollow } from './helpers.js';

async function installProbe(page) {
  await page.addInitScript(() => {
    const W = /** @type {any} */ (window);
    const P = W.__bb = { sim: 0, starts: [], log: [] };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, ...rest) {
      // mark = 曲の見分け。通常戦闘の曲も 1 周 60 秒なので、長さだけでは場所の曲と区別できない
      const d = this.buffer && this.buffer.duration > 10 ? this.buffer.getChannelData(0) : null;
      if (d) P.starts.push({ mark: [7, 19, 31, 43].map(k => d[Math.floor(d.length * k / 60)].toFixed(6)).join(), sim: +P.sim.toFixed(3), period: +this.buffer.duration.toFixed(3), offset: offset || 0, when: when || this.context.currentTime });
      return start.call(this, when, offset, ...rest);
    };
    let last = 0;
    const tick = now => {
      if (last) P.sim += Math.min(0.05, (now - last) / 1000 * 0.25);
      last = now;
      const el = document.getElementById('dev-bgm-count');
      const text = el ? (el.firstChild && el.firstChild.textContent) || '' : '';
      if (!P.log.length || P.log[P.log.length - 1].text !== text) P.log.push({ sim: +P.sim.toFixed(3), text });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const sim = page => page.evaluate(() => /** @type {any} */ (window).__bb.sim);
const readout = page => page.evaluate(() => { const el = document.getElementById('dev-bgm-count'); return el && el.firstChild ? el.firstChild.textContent || '' : ''; });

test('宵待ちの村: ボスを倒すと、4 秒の静けさの後にボス曲が下がり、黄昏の小径が戦闘前の位置から戻る', async ({ page }) => {
  test.setTimeout(900_000);
  const errors = watchErrors(page);
  await installProbe(page);
  await openGame(page);
  await startTestMode(page, { classKey: 'mage', guestKey: 'warrior', scenario: 'duskvillage', waypoint: 'boss', level: 99 });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await expect(page.locator('#minimap-room')).toHaveText('水鏡の跡', { timeout: 60_000 });
  await expect.poll(() => readout(page), { timeout: 60_000 }).toContain('duskvillage');

  // ボスの口上を送る
  await expect(page.locator('#dialogue-overlay')).toHaveClass(/active/, { timeout: 120_000 });
  for (let quiet = 0; quiet < 8;) {
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
      await page.click('#dialogue-overlay'); quiet = 0;
    } else quiet++;
    await page.waitForTimeout(400);
  }
  await disableCameraAutoFollow(page);

  /* 倒すまで攻撃し続ける。撃破の印は表示の「calm:」(探索へ戻るまでの静けさの秒数)が出始めたこと:
     生きているボスが 18m 以内にいる間は 0 のままで、撃破の後だけ数え始める(撃破の後の演出の最中)。
     修正前は撃破の瞬間に音楽の状態が止まるので、calm も出ず、cue:boss のまま */
  await page.keyboard.down('KeyJ');
  let sawBoss = false, defeated = false;
  const deadline = Date.now() + 780_000;
  while (Date.now() < deadline) {
    const text = await readout(page);
    if (/cue:boss/.test(text)) sawBoss = true;
    if (sawBoss && /calm:/.test(text)) { defeated = true; break; }
    const epilogue = await page.evaluate(() => /ありがとう/.test(document.body.innerText));
    if (epilogue) break;   // 撃破の後の演出に入った(calm が出ない = 修正前の不具合)
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
      await page.click('#dialogue-overlay');   // 戦闘中の会話は送る
    }
    await page.waitForTimeout(250);
  }
  await page.keyboard.up('KeyJ');
  expect(sawBoss, 'ボス戦の間はボス曲').toBe(true);

  // 後日談は送らずに待つ(撃破の後の演出の間にも音楽は進む)。探索へ戻るまで
  await expect.poll(async () => /cue:/.test(await readout(page)), { timeout: 120_000, intervals: [500] }).toBe(false);
  const backSim = await sim(page);
  const P = await page.evaluate(() => /** @type {any} */ (window).__bb);
  const summary = P.log.map(e => `${e.sim} ${e.text}`).join('\n') + '\n' + P.starts.map(s => `${s.sim} start period=${s.period} offset=${s.offset} when=${s.when}`).join('\n');
  test.info().annotations.push({ type: 'bgm', description: summary });
  console.log(summary);
  expect(defeated, `撃破の後に静けさを数え始める\n${summary}`).toBe(true);
  const calmLog = P.log.filter(e => /calm:/.test(e.text));
  const defeatSim = calmLog[0].sim;
  const calm = e => Number((e.text.match(/calm:([0-9.]+)/) || [])[1]);

  // 2. 撃破の直後はボス曲のまま(静けさが 4 秒に届くまで cue:boss)。3. 4 秒で探索へ戻る(推定の幅を見る)
  expect(calmLog.every(e => /cue:boss/.test(e.text)), summary).toBe(true);
  expect(Math.max(...calmLog.map(calm)), `4 秒の手前までボス曲のまま\n${summary}`).toBeGreaterThanOrEqual(3.5);
  expect(backSim - defeatSim, summary).toBeGreaterThanOrEqual(4 - 1);
  expect(backSim - defeatSim, summary).toBeLessThanOrEqual(4 + 1.5);
  // 4. 場所の曲(1 周 60 秒)が戻る。頭からではない
  const worldStarts = P.starts.filter(s => Math.abs(s.period - 60) < 0.01);
  const resumed = worldStarts.filter(s => s.sim >= defeatSim);
  expect(resumed.length, summary).toBe(1);
  /* 戦闘前の時計の位置から鳴る(頭からではない)。位置は AudioContext の時計で決まる:
     戦闘前に鳴っていた場所の曲の開始(when, offset)から、戻った時刻まで進んだぶん(1 周 60 秒で折り返す)。
     以前は offset > 0.5 だけを見ていたが、遅い環境では戦闘前の開始から戻るまでの実時間が
     ちょうど 60 秒の倍数を少し過ぎることがあり(CI で 60.2 秒 → offset 0.2)、正しい動きで落ちていた
     (CHAPTER-1-FINALIZATION-002 の不安定なテストの調査)。期待する位置と ±0.25 秒で一致することを見る */
  const before = worldStarts.filter(s => s.sim < defeatSim && s.mark === resumed[0].mark).pop();
  expect(before, `戦闘前に場所の曲が鳴っていた\n${summary}`).toBeTruthy();
  const period = resumed[0].period;
  const expected = (((resumed[0].when - before.when + before.offset) % period) + period) % period;
  const gap = Math.abs(resumed[0].offset - expected);
  expect(Math.min(gap, period - gap), `戦闘前からの位置(期待 ${expected.toFixed(3)} / 実際 ${resumed[0].offset.toFixed(3)})\n${summary}`).toBeLessThan(0.25);
  expect(resumed[0].when - before.when, `戦闘前の開始から時間が進んでいる(頭から鳴らし直していないことの前提)\n${summary}`).toBeGreaterThan(0.5);

  // 5. 同時に鳴りうる BGM は 2 つまで(表示の数)。戻った後にボス曲が復活しない
  const counts = P.log.filter(e => e.sim >= defeatSim).map(e => Number(e.text.split(' ')[1]));
  expect(Math.max(...counts), summary).toBeLessThanOrEqual(2);
  await page.waitForTimeout(8_000);   // 2 秒(ゲーム内)。ボス曲の後始末のタイマーが走った後
  expect(await readout(page)).not.toMatch(/cue:/);
  expect(await readout(page)).toContain('duskvillage');
  expect(errors).toEqual([]);
});
