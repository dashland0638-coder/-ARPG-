// shard ごとの結果を統合した Playwright の JSON を、計画と突き合わせる(CI-PERFORMANCE-001)。
//   node scripts/ci/verify-e2e-report.mjs --plan e2e-plan/plan.json --report merged.json
//        --durations-out e2e-durations.json [--shard-times dir]
// 失敗にする: 計画のテストが結果に無い / 計画に無いテストが走った / 同じテストが 2 回以上走った /
//             結果が expected・flaky 以外(failed・timedOut・interrupted・skipped 等)。
// 書き出す: テストごとの秒数(次の計画の入力)、遅いテストの表と shard ごとの時間(Step Summary)。
import fs from 'node:fs';
import path from 'node:path';
import { collectTests, fileOf, blendDurations } from './shard-plan-lib.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i < 0 ? def : args[i + 1]; };
const plan = JSON.parse(fs.readFileSync(opt('plan'), 'utf8'));
const report = JSON.parse(fs.readFileSync(opt('report'), 'utf8'));
const ran = collectTests(report);

const planned = new Set(plan.tests);
const counts = new Map();
for (const t of ran) counts.set(t.id, (counts.get(t.id) || 0) + 1);
const missing = plan.tests.filter(id => !counts.has(id));
const unplanned = [...counts.keys()].filter(id => !planned.has(id));
const duplicated = [...counts].filter(([, n]) => n > 1).map(([id]) => id);
const notOk = ran.filter(t => !(t.status === 'expected' || t.status === 'flaky'));
const flaky = ran.filter(t => t.status === 'flaky');

// 秒数: 最後の試行(retry があれば通った回)の時間
const durations = {};
for (const t of ran) {
  const last = t.results[t.results.length - 1];
  if (last && Number.isFinite(last.duration)) durations[t.id] = Math.round(last.duration / 100) / 10;
}
// 次の計画へ残す表: 計画が使った実測(plan.est)に今回の実測をならして重ねる。今のテストだけを残す
const out = opt('durations-out');
const blended = blendDurations(plan.est || {}, durations);
const nextTable = Object.fromEntries(plan.tests.filter(id => blended[id] != null).map(id => [id, blended[id]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
if (out) fs.writeFileSync(out, JSON.stringify(nextTable, null, 0).replace(/,"/g, ',\n"') + '\n');

const shardOf = new Map();
for (const s of plan.shards) for (const id of s.tests) shardOf.set(id, s.index);
const shardSum = new Map();
for (const [id, sec] of Object.entries(durations)) shardSum.set(shardOf.get(id), (shardSum.get(shardOf.get(id)) || 0) + sec);
const shardTimesDir = opt('shard-times');
const wall = {};
if (shardTimesDir && fs.existsSync(shardTimesDir)) {
  for (const f of fs.readdirSync(shardTimesDir)) {
    const m = /^shard-(\d+)\.json$/.exec(f); if (!m) continue;
    try { wall[m[1]] = JSON.parse(fs.readFileSync(path.join(shardTimesDir, f), 'utf8')); } catch {}
  }
}
const byFile = new Map();
for (const [id, sec] of Object.entries(durations)) byFile.set(fileOf(id), (byFile.get(fileOf(id)) || 0) + sec);
const fmt = s => s >= 60 ? `${(s / 60).toFixed(1)} min` : `${s.toFixed(1)} s`;
const slow = Object.entries(durations).sort((a, b) => b[1] - a[1]).slice(0, 15);
const slowFiles = [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 10);

const ok = !missing.length && !unplanned.length && !duplicated.length && !notOk.length && ran.length === plan.tests.length;
const md = [
  `### E2E 結果の突き合わせ: ${ok ? 'OK' : 'NG'}`, '',
  `| 項目 | 値 |`, `|---|---|`,
  `| 計画したテスト | ${plan.tests.length} |`, `| 結果のあるテスト | ${ran.length} |`,
  `| 結果が無い | ${missing.length} |`, `| 計画に無い | ${unplanned.length} |`, `| 重複 | ${duplicated.length} |`,
  `| 失敗・未実行(expected/flaky 以外) | ${notOk.length} |`, `| flaky(retry で通過) | ${flaky.length} |`,
  `| shard | ${plan.count} |`, '',
  `#### shard ごとの時間`, '', `| shard | tests | 見積もり | テストの合計 | E2E の step | CPU 平均 / 最大 |`, `|---|---|---|---|---|---|`,
  ...plan.shards.map(s => `| ${s.index} | ${s.tests.length} | ${fmt(s.estSec)} | ${fmt(shardSum.get(s.index) || 0)} | ${wall[s.index]?.e2eSec != null ? fmt(wall[s.index].e2eSec) : '-'} | ${wall[s.index]?.runner?.cpuAvg != null ? `${wall[s.index].runner.cpuAvg}% / ${wall[s.index].runner.cpuPeak}%` : '-'} |`), '',
  `#### 遅いテスト`, '', `| 秒 | テスト |`, `|---|---|`, ...slow.map(([id, s]) => `| ${fmt(s)} | ${id.replace(/\|/g, '\\|')} |`), '',
  `#### 遅いファイル`, '', `| 合計 | ファイル |`, `|---|---|`, ...slowFiles.map(([f, s]) => `| ${fmt(s)} | ${f} |`), '',
];
const list = (title, a) => a.length ? [`#### ${title}`, '', ...a.slice(0, 50).map(x => `- ${x}`), a.length > 50 ? `- ...(${a.length - 50} more)` : '', ''] : [];
md.push(...list('結果が無い', missing), ...list('計画に無い', unplanned), ...list('重複', duplicated),
  ...list('失敗・未実行', notOk.map(t => `${t.status}: ${t.id}`)), ...list('flaky', flaky.map(t => t.id)));
const text = md.join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
process.exit(ok ? 0 : 1);
