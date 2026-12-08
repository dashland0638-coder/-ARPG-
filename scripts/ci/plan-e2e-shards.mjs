// E2E の shard の割り当てを作る(CI-PERFORMANCE-001)。
//   node scripts/ci/plan-e2e-shards.mjs --list list.json --out e2e-plan [--shards auto|N]
//        [--target-sec 1200] [--min 1] [--max 12] [--durations a.json b.json ...]
// list.json は `npx playwright test --list --reporter=json` の出力。
// 出力: <out>/plan.json(全テスト・各 shard のテストと見積もり)、<out>/shard-<i>.txt(--test-list 用)。
// GITHUB_OUTPUT があれば count と matrix(JSON)を書く。全テストが 1 回ずつ入らなければ失敗する。
import fs from 'node:fs';
import path from 'node:path';
import { collectTests, mergeDurations, estimateDurations, chooseShardCount, planShards, checkPartition } from './shard-plan-lib.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i < 0 ? def : args[i + 1]; };
const listFile = opt('list');
const outDir = opt('out', 'e2e-plan');
const di = args.indexOf('--durations');
const durationFiles = [];
if (di >= 0) for (const a of args.slice(di + 1)) { if (a.startsWith('--')) break; durationFiles.push(a); }

const listing = JSON.parse(fs.readFileSync(listFile, 'utf8'));
if (listing.errors && listing.errors.length) { console.error('playwright --list errors:', JSON.stringify(listing.errors, null, 2)); process.exit(1); }
const ids = collectTests(listing).map(t => t.id);
if (!ids.length) { console.error('no tests listed'); process.exit(1); }

const tables = durationFiles.filter(f => fs.existsSync(f)).map(f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { console.warn(`skip unreadable durations: ${f}`); return null; } });
const known = mergeDurations(...tables);
const { est, unknown } = estimateDurations(ids, known);
const want = opt('shards', 'auto');
const lim = { targetSec: Number(opt('target-sec', 1200)), min: Number(opt('min', 1)), max: Number(opt('max', 12)) };
let count;
if (want === 'auto') {
  count = chooseShardCount(est, lim);
  // 直近の実測が壊れていても(全テストが即座に落ちた run 等)、基準の表(最初の --durations)だけの見積もりより少なくしない
  const base = tables[0] ? estimateDurations(ids, mergeDurations(tables[0])).est : null;
  if (base) count = Math.max(count, chooseShardCount(base, lim));
} else {
  count = parseInt(want, 10);
  if (!(count >= 1)) { console.error(`invalid --shards: ${want}`); process.exit(1); }
  count = Math.min(count, lim.max);
}
count = Math.max(1, Math.min(count, ids.length));
const shards = planShards(ids, est, count);
const chk = checkPartition(ids, shards);
if (!chk.ok) { console.error('partition check failed', JSON.stringify(chk, null, 2)); process.exit(1); }

fs.mkdirSync(outDir, { recursive: true });
const totalSec = Math.round(Object.values(est).reduce((a, b) => a + b, 0));
const plan = { tests: ids, est: Object.fromEntries(ids.filter(id => known[id] != null).map(id => [id, known[id]])), count, totalEstSec: totalSec, unknownTests: unknown, durationSources: durationFiles.filter(f => fs.existsSync(f)),
  shards: shards.map(s => ({ index: s.index, estSec: s.estSec, tests: s.tests })) };
fs.writeFileSync(path.join(outDir, 'plan.json'), JSON.stringify(plan, null, 1));
for (const s of shards) fs.writeFileSync(path.join(outDir, `shard-${s.index}.txt`), s.tests.join('\n') + '\n');

const lines = [`E2E: ${ids.length} tests, estimate ${Math.round(totalSec / 60)} min, ${unknown} without history -> ${count} shards`,
  ...shards.map(s => `  shard ${s.index}: ${s.tests.length} tests, ~${Math.round(s.estSec / 60)} min`)];
console.log(lines.join('\n'));
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `count=${count}\nmatrix=${JSON.stringify({ shard: shards.map(s => s.index) })}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### E2E shard plan\n\n| shard | tests | estimate |\n|---|---|---|\n${shards.map(s => `| ${s.index} | ${s.tests.length} | ${Math.round(s.estSec / 60)} min |`).join('\n')}\n\n${ids.length} tests, ${unknown} without history\n`);
}
