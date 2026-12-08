// CI の E2E のログ(list reporter)から scripts/ci/e2e-durations.json を作り直す(CI-PERFORMANCE-001)。
//   node scripts/ci/seed-durations.mjs run1.log run2.log ... > scripts/ci/e2e-durations.json
// 複数のログはテストごとに中央値を取る。普段の更新は CI の artifact `e2e-durations` が自動で使われる。
import fs from 'node:fs';
import { durationsFromListLog } from './shard-plan-lib.mjs';

const runs = process.argv.slice(2).map(f => durationsFromListLog(fs.readFileSync(f, 'utf8')));
const ids = [...new Set(runs.flatMap(r => Object.keys(r)))].sort();
const out = {};
for (const id of ids) {
  const v = runs.map(r => r[id]).filter(x => x != null).sort((a, b) => a - b);
  const m = v.length >> 1;
  out[id] = Math.round((v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) * 10) / 10;
}
process.stdout.write(JSON.stringify(out, null, 0).replace(/,"/g, ',\n"') + '\n');
