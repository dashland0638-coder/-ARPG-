/* perf-ch1.mjs の結果を表にする(Markdown)。 node tools/visual-capture/perf-table.mjs <結果.json> [比較の結果.json]
   比較を渡すと「前 → 後」で並べる。数値は区間ごとの 1 フレームの JS 時間(ms)の p50 / p95 / p99 / 最大、33ms 超えの数 */
import fs from 'fs';
const [A, B] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const agg = (runs, k, f) => { const v = runs.filter(r => r[k]).map(r => f(r[k])); if (!v.length) return null; v.sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };   // 回の中央値
const cell = (runs, k) => {
  if (!runs || !runs.some(r => r[k])) return '—';
  const g = f => agg(runs, k, f);
  return `${g(s => s.cpu.p50)} / ${g(s => s.cpu.p95)} / ${g(s => s.cpu.p99)} / ${g(s => s.cpu.max)} (${g(s => s.long33)})`;
};
const num = (runs, k, f) => (runs && runs.some(r => r[k])) ? agg(runs, k, f) : '—';
console.log('| 場面 | 種別 | 敵(最大の同時) | entry | start | steady | change | 描く回数 steady | 三角形 steady | 確保 MB/s | 出現の最大 ms |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const id of Object.keys(A.scenes)) {
  const a = A.scenes[id], ra = a.runs.filter(r => !r.failed), rb = B && B.scenes[id] ? B.scenes[id].runs.filter(r => !r.failed) : null;
  const two = (fa, fb) => rb ? `${fa} → ${fb}` : `${fa}`;
  const alive = ra.length ? Math.max(...ra.map(r => Math.max(r.start?.alive || 0, r.steady?.alive || 0, r.change?.alive || 0))) : '—';
  const sp = ra.length ? Math.max(...ra.map(r => r.spawnMs?.max || 0)).toFixed(1) : '—';
  const spb = rb && rb.length ? Math.max(...rb.map(r => r.spawnMs?.max || 0)).toFixed(1) : '';
  console.log(`| ${id} | ${a.type} | ${alive} | ${two(cell(ra, 'entry'), cell(rb, 'entry'))} | ${two(cell(ra, 'start'), cell(rb, 'start'))} | ${two(cell(ra, 'steady'), cell(rb, 'steady'))} | ${two(cell(ra, 'change'), cell(rb, 'change'))} | ${two(num(ra, 'steady', s => s.calls.p50), num(rb, 'steady', s => s.calls.p50))} | ${two(num(ra, 'steady', s => s.tris.p50), num(rb, 'steady', s => s.tris.p50))} | ${two(num(ra, 'steady', s => s.allocMBs), num(rb, 'steady', s => s.allocMBs))} | ${rb ? sp + ' → ' + spb : sp} |`);
  if (a.runs.some(r => r.failed)) console.log(`|  | 失敗: ${a.runs.filter(r => r.failed).length} 回 | ${a.runs.find(r => r.failed).failed.slice(0, 80)} |`);
}
