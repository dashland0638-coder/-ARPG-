// E2E を時間で釣り合う shard に分ける純粋な関数(CI-PERFORMANCE-001)。
// 入出力は「テスト ID」= Playwright の --test-list の 1 行(`file › describe › title`)。
// 実行の順序・内容は変えず、どの runner で走らせるかだけを決める。

/** 実測の秒数の表(ID → 秒)を、新しいものが勝つように重ねる */
export function mergeDurations(...tables) {
  const out = {};
  for (const t of tables) if (t) for (const [k, v] of Object.entries(t)) if (Number.isFinite(v) && v > 0) out[k] = v;
  return out;
}

/** 前回までの見積もり(prev)と今回の実測(now)をならす(指数移動平均)。1 回の揺れで割り当てが振れないように。
 *  prev に無いテストは今回の実測そのまま、now に無いテストは prev のまま */
export function blendDurations(prev, now, alpha = 0.5) {
  const out = { ...(prev || {}) };
  for (const [k, v] of Object.entries(now || {})) {
    if (!(Number.isFinite(v) && v > 0)) continue;
    const p = out[k];
    out[k] = Math.round((Number.isFinite(p) && p > 0 ? p * (1 - alpha) + v * alpha : v) * 10) / 10;
  }
  return out;
}

/** 実測の無いテストの見積もり: 同じファイルの実測の中央値、無ければ全体の中央値 */
export function estimateDurations(ids, known, fallbackSec = 30) {
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const byFile = new Map();
  for (const [id, v] of Object.entries(known)) {
    const f = fileOf(id);
    if (!byFile.has(f)) byFile.set(f, []);
    byFile.get(f).push(v);
  }
  const all = median(Object.values(known)) ?? fallbackSec;
  const est = {}; let unknown = 0;
  for (const id of ids) {
    if (known[id] != null) { est[id] = known[id]; continue; }
    unknown++;
    est[id] = median(byFile.get(fileOf(id)) || []) ?? all;
  }
  return { est, unknown };
}

export function fileOf(id) { return id.split(' › ')[0]; }

/** 見積もりの合計から shard の数を決める。1 shard あたり targetSec を目安に [min, max] へ収める */
export function chooseShardCount(est, { targetSec = 1200, min = 1, max = 12 } = {}) {
  const total = Object.values(est).reduce((a, b) => a + b, 0);
  return Math.max(min, Math.min(max, Math.ceil(total / targetSec)));
}

/** LPT(長いテストから、いちばん空いている shard へ)。決定的: 同じ入力なら同じ結果 */
export function planShards(ids, est, count) {
  if (!(count >= 1)) throw new Error('shard count must be >= 1');
  const uniq = [...new Set(ids)];
  if (uniq.length !== ids.length) throw new Error('duplicate test ids in the listing');
  const order = [...uniq].sort((a, b) => (est[b] - est[a]) || (a < b ? -1 : a > b ? 1 : 0));
  const shards = Array.from({ length: count }, (_, i) => ({ index: i + 1, tests: [], estSec: 0 }));
  for (const id of order) {
    let best = shards[0];
    for (const s of shards) if (s.estSec < best.estSec) best = s;
    best.tests.push(id);
    best.estSec += est[id];
  }
  const pos = new Map(ids.map((id, i) => [id, i]));
  for (const s of shards) { s.tests.sort((a, b) => pos.get(a) - pos.get(b)); s.estSec = Math.round(s.estSec); }
  return shards;
}

/** 全テストがちょうど 1 回ずつ、どこかの shard に入っているか */
export function checkPartition(ids, shards) {
  const seen = new Map();
  for (const s of shards) for (const id of s.tests) seen.set(id, (seen.get(id) || 0) + 1);
  const missing = ids.filter(id => !seen.has(id));
  const duplicated = [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  const extra = [...seen.keys()].filter(id => !ids.includes(id));
  return { ok: !missing.length && !duplicated.length && !extra.length, missing, duplicated, extra };
}

/** Playwright の JSON(--list / json reporter)からテスト ID と結果を取り出す */
export function collectTests(report) {
  const out = [];
  const walk = (suite, path) => {
    for (const sp of suite.specs || []) for (const t of sp.tests || []) {
      out.push({ id: [sp.file, ...path, sp.title].join(' › '), file: sp.file, line: sp.line, status: t.status, results: t.results || [], projectName: t.projectName });
    }
    for (const c of suite.suites || []) walk(c, [...path, c.title]);
  };
  for (const s of report.suites || []) walk(s, []);
  return out;
}

/** CI の list reporter のログ(`✓ 12 tests/a.spec.js:3:5 › d › t (1.2s)`)から ID → 秒 */
export function durationsFromListLog(text) {
  const out = {};
  const re = /[✓✘-]\s+\d+ (?:\[[^\]]+\] › )?tests\/([^:\s]+\.spec\.[cm]?[jt]s):\d+:\d+ › (.*) \(([\d.]+)(ms|s|m)\)\s*$/;
  for (const line of text.split('\n')) {
    const m = re.exec(line);
    if (!m) continue;
    const v = Number(m[3]) * (m[4] === 'ms' ? 0.001 : m[4] === 'm' ? 60 : 1);
    out[`${m[1]} › ${m[2]}`] = v;
  }
  return out;
}

/** 実行時に自分で skip したテスト(test.skip(条件) が走って skipped で終わった)。
 *  `npm test` でも通過扱いで、従来の CI と同じ。results が空の skipped は「走らなかった」で失敗 */
export function isRuntimeSkip(t) {
  const last = t.results && t.results[t.results.length - 1];
  return t.status === 'skipped' && !!last && last.status === 'skipped';
}

/** 計画と統合した結果を突き合わせる。ok でなければ CI は失敗 */
export function verifyReport(plan, ran) {
  const planned = new Set(plan.tests);
  const counts = new Map();
  for (const t of ran) counts.set(t.id, (counts.get(t.id) || 0) + 1);
  const missing = plan.tests.filter(id => !counts.has(id));
  const unplanned = [...counts.keys()].filter(id => !planned.has(id));
  const duplicated = [...counts].filter(([, n]) => n > 1).map(([id]) => id);
  const passed = t => t.status === 'expected' || t.status === 'flaky';
  const runtimeSkipped = ran.filter(isRuntimeSkip);
  const notOk = ran.filter(t => !passed(t) && !isRuntimeSkip(t));
  const flaky = ran.filter(t => t.status === 'flaky');
  // 秒数: 通ったテストの最後の試行(retry があれば通った回)だけ。失敗・中断の短い時間で見積もりを崩さない
  const durations = {};
  for (const t of ran) {
    if (!passed(t)) continue;
    const last = t.results[t.results.length - 1];
    if (last && Number.isFinite(last.duration) && last.duration > 0) durations[t.id] = Math.round(last.duration / 100) / 10;
  }
  const ok = !missing.length && !unplanned.length && !duplicated.length && !notOk.length && ran.length === plan.tests.length;
  return { ok, missing, unplanned, duplicated, notOk, flaky, runtimeSkipped, durations };
}
