// CI-PERFORMANCE-001: E2E の shard の計画と結果の突き合わせ、workflow の構造
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  mergeDurations, blendDurations, estimateDurations, verifyReport, isRuntimeSkip, chooseShardCount, planShards, checkPartition, collectTests, durationsFromListLog,
} from '../../scripts/ci/shard-plan-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function listing(files) {
  // files: { 'a.spec.js': [['describe', 'title'], ...] }
  return {
    suites: Object.entries(files).map(([file, tests]) => ({
      title: file, file, specs: [],
      suites: [{ title: 'D', file, specs: tests.map((t, i) => ({ title: t, file, line: i + 1, tests: [{ status: 'expected', projectName: '', results: [{ duration: 1000 }] }] })), suites: [] }],
    })),
  };
}

test('collectTests: ID は --test-list の書式(file › describe › title)', () => {
  const ids = collectTests(listing({ 'a.spec.js': ['t1', 't2'] })).map(t => t.id);
  assert.deepEqual(ids, ['a.spec.js › D › t1', 'a.spec.js › D › t2']);
});

test('planShards: 全テストがちょうど 1 回ずつ、どれかの shard に入る(数・重複・漏れ)', () => {
  const ids = Array.from({ length: 487 }, (_, i) => `f${i % 37}.spec.js › D › t${i}`);
  const est = Object.fromEntries(ids.map((id, i) => [id, 1 + ((i * 7919) % 600)]));
  for (const n of [1, 2, 4, 6, 8, 12, 14, 500]) {
    const shards = planShards(ids, est, n);
    assert.equal(shards.length, n);
    const chk = checkPartition(ids, shards);
    assert.ok(chk.ok, JSON.stringify(chk).slice(0, 300));
    assert.equal(shards.reduce((a, s) => a + s.tests.length, 0), ids.length);
  }
});

test('planShards: 決定的(同じ入力なら同じ割り当て)で、釣り合う', () => {
  const ids = Array.from({ length: 200 }, (_, i) => `f${i % 9}.spec.js › D › t${i}`);
  const est = Object.fromEntries(ids.map((id, i) => [id, 5 + ((i * 31) % 120)]));
  const a = planShards(ids, est, 6), b = planShards([...ids], { ...est }, 6);
  assert.deepEqual(a, b);
  const loads = a.map(s => s.estSec);
  const maxTest = Math.max(...Object.values(est));
  assert.ok(Math.max(...loads) - Math.min(...loads) <= maxTest, `loads ${loads}`);
});

test('planShards: 一番長いテストより短い shard は作れない(LPT の下限)ことを守る', () => {
  const ids = ['a › 1', 'a › 2', 'a › 3', 'a › 4'];
  const est = { 'a › 1': 600, 'a › 2': 10, 'a › 3': 10, 'a › 4': 10 };
  const s = planShards(ids, est, 2);
  assert.deepEqual(s.map(x => x.estSec).sort((x, y) => x - y), [30, 600]);
});

test('planShards: 一覧に同じ ID が 2 つあれば失敗する(取り違えを防ぐ)', () => {
  assert.throws(() => planShards(['a › 1', 'a › 1'], { 'a › 1': 1 }, 2), /duplicate/);
});

test('checkPartition: 漏れ・重複・余分を見つける', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(checkPartition(ids, [{ tests: ['a', 'a'] }, { tests: ['x'] }]),
    { ok: false, missing: ['b', 'c'], duplicated: ['a'], extra: ['x'] });
});

test('estimateDurations: 実測の無いテストは同じファイルの中央値、無ければ全体の中央値', () => {
  const known = { 'a.spec.js › D › 1': 10, 'a.spec.js › D › 2': 30, 'b.spec.js › D › 1': 100 };
  const { est, unknown } = estimateDurations(['a.spec.js › D › 1', 'a.spec.js › D › new', 'c.spec.js › D › new'], known);
  assert.equal(unknown, 2);
  assert.equal(est['a.spec.js › D › new'], 20);
  assert.equal(est['c.spec.js › D › new'], 30);
});

test('mergeDurations: 後の表が勝ち、不正な値は捨てる', () => {
  assert.deepEqual(mergeDurations({ a: 1, b: 2 }, { b: 5, c: NaN, d: -1 }, null), { a: 1, b: 5 });
});

test('blendDurations: 前回と今回をならし(既定 0.5)、片方にしか無いテストはその値', () => {
  assert.deepEqual(blendDurations({ a: 100, b: 10 }, { a: 300, c: 40, d: 0 }), { a: 200, b: 10, c: 40 });
  assert.deepEqual(blendDurations(null, { a: 5 }), { a: 5 });
});

test('verify-e2e-report: 次の計画への表は、計画が使った実測と今回の実測をならし、今のテストだけを残す', () => {
  const ids = ['a.spec.js › D › 1', 'a.spec.js › D › 2'];
  const plan = { ...planOf(ids), est: { 'a.spec.js › D › 1': 10.5, 'gone.spec.js › D › x': 99 } };
  const r = runVerify(plan, reportOf([['1', 'expected'], ['2', 'expected']]));
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.d, { 'a.spec.js › D › 1': 6.5, 'a.spec.js › D › 2': 2.5 });
});

test('chooseShardCount: 合計 / 目安で決め、[min, max] に収める(テストが増えると shard が増える)', () => {
  const est = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`t${i}`, 60]));
  assert.equal(chooseShardCount(est(10), { targetSec: 1200, min: 2, max: 14 }), 2);
  assert.equal(chooseShardCount(est(200), { targetSec: 1200, min: 2, max: 14 }), 10);
  assert.equal(chooseShardCount(est(400), { targetSec: 1200, min: 2, max: 14 }), 14);
});

test('durationsFromListLog: CI の list reporter の行から ID と秒', () => {
  const log = [
    '2026-12-07T13:06:25Z   ✓    1 tests/action-zone.spec.js:138:5 › UI › 844×390: A (11.9s)',
    '2026-12-07T13:06:25Z   ✓    2 tests/road2.spec.js:221:1 › 道: 歩く (10.3m)',
    '2026-12-07T13:06:25Z   ✘    3 tests/x.spec.js:1:1 › X › y (850ms)',
    'noise',
  ].join('\n');
  assert.deepEqual(durationsFromListLog(log), { 'action-zone.spec.js › UI › 844×390: A': 11.9, 'road2.spec.js › 道: 歩く': 618, 'x.spec.js › X › y': 0.85 });
});

test('scripts/ci/e2e-durations.json: 正しい JSON で、正の秒数', () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ci/e2e-durations.json'), 'utf8'));
  assert.ok(Object.keys(d).length > 100);
  for (const [k, v] of Object.entries(d)) { assert.ok(k.includes(' › '), k); assert.ok(v > 0, k); }
});

function runVerify(plan, report) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-verify-'));
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan));
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/ci/verify-e2e-report.mjs'), '--plan', path.join(dir, 'plan.json'),
    '--report', path.join(dir, 'report.json'), '--durations-out', path.join(dir, 'd.json')], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } });
  const d = fs.existsSync(path.join(dir, 'd.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'd.json'), 'utf8')) : null;
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: r.status, out: r.stdout, d };
}
const planOf = ids => ({ tests: ids, count: 1, shards: [{ index: 1, estSec: 1, tests: ids }] });
function reportOf(entries) {
  return { suites: [{ title: 'a.spec.js', file: 'a.spec.js', specs: [], suites: [{ title: 'D', file: 'a.spec.js', suites: [],
    specs: entries.map(([t, status, results], i) => ({ title: t, file: 'a.spec.js', line: i + 1, tests: [{ status, projectName: '', results: results || [{ duration: 2500 }] }] })) }] }] };
}

test('verify-e2e-report: 全テストが通れば 0、テストごとの秒数を書き出す', () => {
  const r = runVerify(planOf(['a.spec.js › D › 1', 'a.spec.js › D › 2']), reportOf([['1', 'expected'], ['2', 'flaky', [{ duration: 9000 }, { duration: 3000 }]]]));
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.d, { 'a.spec.js › D › 1': 2.5, 'a.spec.js › D › 2': 3 });
});

test('verify-e2e-report: 失敗・timedOut・skipped・漏れ・余分・重複はすべて 1(失敗)', () => {
  const ids = ['a.spec.js › D › 1', 'a.spec.js › D › 2'];
  for (const status of ['unexpected', 'skipped']) assert.equal(runVerify(planOf(ids), reportOf([['1', 'expected'], ['2', status]])).code, 1, status);
  assert.equal(runVerify(planOf(ids), reportOf([['1', 'expected']])).code, 1, 'missing');
  assert.equal(runVerify(planOf(ids), reportOf([['1', 'expected'], ['2', 'expected'], ['3', 'expected']])).code, 1, 'unplanned');
  assert.equal(runVerify(planOf(ids), reportOf([['1', 'expected'], ['2', 'expected'], ['2', 'expected']])).code, 1, 'duplicated');
});

test('verifyReport: 実行して test.skip(条件) で自分を skip したテストは通過(従来どおり)、走らなかった skipped は失敗', () => {
  const ids = ['a.spec.js › D › 1', 'a.spec.js › D › 2'];
  const ran = st => collectTests(reportOf([['1', 'expected'], ['2', 'skipped', st]]));
  const runtime = verifyReport(planOf(ids), ran([{ status: 'skipped', duration: 4000 }]));
  assert.equal(runtime.ok, true);
  assert.deepEqual(runtime.runtimeSkipped.map(t => t.id), ['a.spec.js › D › 2']);
  assert.equal(verifyReport(planOf(ids), ran([])).ok, false, 'skipped without results = never ran');
  assert.equal(verifyReport(planOf(ids), ran([{ status: 'interrupted', duration: 10 }])).ok, false);
  assert.equal(isRuntimeSkip({ status: 'skipped', results: [] }), false);
});

test('verifyReport: 秒数は通ったテスト(expected・flaky)だけ。失敗・中断の短い時間で見積もりを崩さない', () => {
  const ids = ['a.spec.js › D › 1', 'a.spec.js › D › 2', 'a.spec.js › D › 3'];
  const r = verifyReport(planOf(ids), collectTests(reportOf([['1', 'expected'], ['2', 'unexpected', [{ duration: 100 }]], ['3', 'flaky', [{ duration: 500 }, { duration: 7000 }]]])));
  assert.equal(r.ok, false);
  assert.deepEqual(r.durations, { 'a.spec.js › D › 1': 2.5, 'a.spec.js › D › 3': 7 });
  assert.deepEqual(r.flaky.map(t => t.id), ['a.spec.js › D › 3']);
});

test('plan-e2e-shards: shard の数はテストの数と --max を超えず、直近の実測が壊れても基準の表の見積もりより減らない', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-plan-'));
  const list = listing({ 'a.spec.js': ['1', '2', '3', '4'] });
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(list));
  const ids = collectTests(list).map(t => t.id);
  fs.writeFileSync(path.join(dir, 'base.json'), JSON.stringify(Object.fromEntries(ids.map(id => [id, 600]))));
  fs.writeFileSync(path.join(dir, 'bad.json'), JSON.stringify(Object.fromEntries(ids.map(id => [id, 1]))));
  const run = (...a) => execFileSync(process.execPath, [path.join(ROOT, 'scripts/ci/plan-e2e-shards.mjs'), '--list', path.join(dir, 'list.json'), '--out', path.join(dir, 'p'), ...a],
    { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' } });
  assert.match(run('--shards', 'auto', '--target-sec', '600', '--min', '1', '--max', '14', '--durations', path.join(dir, 'base.json'), path.join(dir, 'bad.json')), /-> 4 shards/);
  assert.match(run('--shards', '50', '--max', '14', '--durations', path.join(dir, 'base.json')), /-> 4 shards/);
  assert.match(run('--shards', '3', '--max', '2', '--durations', path.join(dir, 'base.json')), /-> 2 shards/);
  assert.throws(() => run('--shards', 'x', '--durations', path.join(dir, 'base.json')));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('plan-e2e-shards: 一覧から shard のファイルを作り、全テストが 1 回ずつ入る', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-plan-'));
  const list = listing({ 'a.spec.js': ['1', '2', '3'], 'b.spec.js': ['1', '2'] });
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(list));
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/ci/plan-e2e-shards.mjs'), '--list', path.join(dir, 'list.json'),
    '--out', path.join(dir, 'plan'), '--shards', '3', '--durations', path.join(dir, 'none.json')], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' } });
  assert.match(out, /3 shards/);
  const lines = [1, 2, 3].flatMap(i => fs.readFileSync(path.join(dir, 'plan', `shard-${i}.txt`), 'utf8').split('\n').filter(Boolean));
  assert.deepEqual(lines.sort(), collectTests(list).map(t => t.id).sort());
  fs.rmSync(dir, { recursive: true, force: true });
});

test('test.yml: 失敗を隠さない(continue-on-error・retry の上書き・skip 無し)、全 shard を最後まで走らせ、必須の check(test)は全 job の成功だけで通る', () => {
  const y = fs.readFileSync(path.join(ROOT, '.github/workflows/test.yml'), 'utf8');
  assert.doesNotMatch(y, /continue-on-error/);
  assert.doesNotMatch(y, /--retries|--grep-invert|--pass-with-no-tests|--last-failed|--only-changed/);
  assert.match(y, /fail-fast: false/);
  assert.match(y, /--test-list "e2e-plan\/shard-\$\{\{ matrix\.shard \}\}\.txt" --forbid-only/);
  assert.match(y, /Upload E2E durations\n        if: success\(\)/);
  assert.match(y, /verify-e2e-report\.mjs/);
  const gate = y.slice(y.indexOf('\n  test:\n'));
  assert.match(gate, /name: test\n/);
  assert.match(gate, /needs: \[unit, plan, e2e, report\]/);
  for (const j of ['unit', 'plan', 'e2e', 'report']) assert.match(gate, new RegExp(`test "\\$\\{\\{ needs\\.${j}\\.result \\}\\}" = success`));
  assert.match(y, /npm run test:unit/);
  assert.match(y, /npm run build/);
});

test('playwright.config.js: CI-001 の前提(1 worker・解像度 0.35・SwiftShader・timeout 45s・retry なし)を保つ', () => {
  const c = fs.readFileSync(path.join(ROOT, 'playwright.config.js'), 'utf8');
  assert.match(c, /workers: 1,/);
  assert.match(c, /fullyParallel: false/);
  assert.match(c, /deviceScaleFactor: 0\.35,/);   // AD-004(2026-12-23 に 0.5 から)
  assert.match(c, /--use-gl=swiftshader/);
  assert.match(c, /timeout: 45_000/);
  assert.doesNotMatch(c, /retries:/);
});
