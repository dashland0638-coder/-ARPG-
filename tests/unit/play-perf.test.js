// CHAPTER-1-FINALIZATION-002 §9: 通常プレイの性能の記録(?perf=1)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  playPerfEnabled, createPlayPerf, playPerfFrame, playPerfLine, playPerfSummary, formatDuration, PLAY_PERF_WINDOW_MS,
} from '../../src/core/play-perf.js';

test('?perf=1 の時だけ有効。?dev=1 だけでは出ない', () => {
  assert.equal(playPerfEnabled('?perf=1'), true);
  assert.equal(playPerfEnabled('?perf=on'), true);
  assert.equal(playPerfEnabled('?a=2&perf=1'), true);
  assert.equal(playPerfEnabled(''), false);
  assert.equal(playPerfEnabled('?dev=1'), false);
  assert.equal(playPerfEnabled('?perf=0'), false);
  assert.equal(playPerfEnabled(undefined), false);
});

test('ワールドごとに平均・最低(2 秒の区切り)・最長フレーム・滞在を積む。入って 3 秒は読み込みとして別', () => {
  const pp = createPlayPerf();
  // 酒場: 60fps で約 7 秒(最初の 3 秒は読み込みの扱い)
  for (let i = 0; i < 420; i++) playPerfFrame(pp, 1000 / 60, 'tavern');
  // 村: 入った最初のフレームが 1500ms(組み立て)→ 33ms で 3 秒 → 30fps で 2 秒 → 20fps で 2 秒、途中に 120ms の 1 フレーム
  playPerfFrame(pp, 1500, 'duskvillage');
  for (let i = 0; i < 46; i++) playPerfFrame(pp, 1000 / 30, 'duskvillage');
  for (let i = 0; i < 60; i++) playPerfFrame(pp, 1000 / 30, 'duskvillage');
  playPerfFrame(pp, 120, 'duskvillage');
  for (let i = 0; i < 40; i++) playPerfFrame(pp, 50, 'duskvillage');
  const rows = playPerfSummary(pp).split('\n');
  assert.match(rows[0], /^酒場: fps 平均\/最低 60\/60 {2}最長フレーム 17ms {2}読み込み最長 17ms {2}滞在 0:0[67]$/);
  const m = rows[1].match(/^村: fps 平均\/最低 (\d+)\/(\d+) {2}最長フレーム (\d+)ms {2}読み込み最長 (\d+)ms/);
  assert.ok(m, rows[1]);
  assert.equal(Number(m[4]), 1500, '組み立ての長いフレームは読み込み最長へ');
  assert.equal(Number(m[3]), 120, '最長フレームは遊んでいる間の値(読み込みを含まない)');
  assert.ok(Number(m[2]) >= 19 && Number(m[2]) <= 21, '最低は遅い区切り(20fps)で、読み込みに引きずられない');
  assert.ok(Number(m[1]) >= 23 && Number(m[1]) <= 27);
  assert.equal(pp.order.join(','), 'tavern,duskvillage');
});

test('ワールドを出る時の 1 秒未満の区切りは最低 fps に数えない(フェードの端)', () => {
  const pp = createPlayPerf();
  for (let i = 0; i < 330; i++) playPerfFrame(pp, 1000 / 60, 'mansion');   // 5.5 秒(うち 2.5 秒が遊び。2 秒の区切りが 1 つ閉じ、残りは 0.5 秒)
  playPerfFrame(pp, 250, 'mansion');                                    // 出る直前の重いフレーム(残りの区切りは 1 秒未満)
  playPerfFrame(pp, 16, 'tavern');
  const row = playPerfSummary(pp).split('\n')[0];
  assert.match(row, /^洋館: fps 平均\/最低 \d+\/60 /, row);
  assert.match(row, /最長フレーム 250ms/);
});

test('0 以下・10 秒超のフレームは捨てる(タブを離れた後の差分)', () => {
  const pp = createPlayPerf();
  playPerfFrame(pp, 0, 'mansion');
  playPerfFrame(pp, -3, 'mansion');
  playPerfFrame(pp, 20000, 'mansion');
  assert.equal(pp.totalMs, 0);
  assert.deepEqual(pp.order, []);
  playPerfFrame(pp, 3000, 'mansion');                  // 読み込み
  playPerfFrame(pp, PLAY_PERF_WINDOW_MS, 'mansion');   // 区切りが 1 つ閉じる
  assert.equal(pp.worlds.mansion.windows, 1);
  assert.match(playPerfSummary(pp), /^洋館: fps 平均\/最低 1\/1 /);
  // 入った直後の 1 フレームが 3 秒を超えても、読み込みとして数える(遊んでいる間の値を汚さない)
  const slow = createPlayPerf();
  playPerfFrame(slow, 4000, 'duskvillage');
  for (let i = 0; i < 60; i++) playPerfFrame(slow, 1000 / 30, 'duskvillage');
  assert.match(playPerfSummary(slow), /^村: fps 平均\/最低 30\/30 {2}最長フレーム 33ms {2}読み込み最長 4000ms/);
  const short = createPlayPerf();
  playPerfFrame(short, 500, 'road2');
  assert.match(playPerfSummary(short), /^道: \(3 秒未満\) {2}読み込み最長 500ms/);
});

test('画面の 1 行: メモリが取れない(Safari)時は —', () => {
  assert.equal(playPerfLine({ fps: 59.6, max: 31.2 }, { calls: 142, triangles: 210400 }, null, 754000),
    'fps 60  worst 31ms  draw 142  tri 210k  mem —  t 12:34');
  assert.equal(playPerfLine({ fps: 0, max: 0 }, null, 87.4, 0), 'fps 0  worst 0ms  draw -  tri -  mem 87MB  t 0:00');
  assert.equal(formatDuration(3723000), '1:02:03');
});

test('通常プレイへの組み込み: ?perf=1 の時だけ要素を作り、読むだけ(進行・セーブ・デバッグに触れない)', () => {
  const src = fs.readFileSync(new URL('../../src/legacy/parts/14-hud-boot.js', import.meta.url), 'utf8');
  const i = src.indexOf('PLAY PERF');
  assert.ok(i > 0, 'PLAY PERF の節がある');
  const block = src.slice(i, src.indexOf('/* ====', i + 10));
  assert.match(block, /const playPerfOn = playPerfEnabled\(location\.search\)/);
  assert.match(block, /if\(!playPerfOn\) return;/);
  assert.doesNotMatch(block, /state\.(debugMode|testMode|scenarioClears|sortied)\s*=/);
  assert.doesNotMatch(block, /saveGame\(/);
  // 毎フレームの記録は既存の perfTick の後(実時間の間隔を共有する)
  assert.match(src, /perfTick\(performance\.now\(\)\);\s*\n\s*playPerfTick\(performance\.now\(\)\);/);
});
