/* 通常プレイの性能の記録(CHAPTER-1-FINALIZATION-002 §9)。

   iPhone 17 の実機で「各ステージの fps・最長フレーム・長時間の安定性」を記録するための、
   ごく小さな計測。URL に ?perf=1 を付けた時だけ動く。

   - デバッグモード(?dev=1)とは別物。デバッグの UI もテストモードの入口も出さない。
     ゲームの中身・セーブ・進行には一切触れない(読むだけ)。
   - 計測そのものは既存の perfTick(14-hud-boot.js)と同じ「実時間のフレーム間隔」。
     ここはそれをワールドごとに積み上げて、Human が記録用紙(docs/CHAPTER1_PLAYTEST.md §11)へ
     そのまま貼れる文字列にするだけ。three.js にも DOM にも依存しない(unit で同じ関数を見る)。 */

/* ?perf=1(または perf=on / true)の時だけ有効 */
export function playPerfEnabled(search){
  if(typeof search !== 'string' || !search) return false;
  let v = null;
  try{ v = new URLSearchParams(search).get('perf'); }catch(_){ return false; }
  return v === '1' || v === 'on' || v === 'true';
}

/* 表示名(記録用紙と同じ呼び方)。表に無いワールドはキーのまま */
export const PLAY_PERF_WORLD_NAMES = {
  title: 'タイトル', tavern: '酒場', mansion: '洋館', duskvillage: '村', ghostship: '幽霊船',
  clocktower: '時計塔', road2: '道', road: '道',
};

/* 2 秒ごとの区切りで fps を見る(最低 fps は区切りの平均の最小。1 フレームの外れ値で決めない) */
export const PLAY_PERF_WINDOW_MS = 2000;
/* 区切りがこれより短いまま閉じた(ワールドを出た)ら、最低 fps に数えない(フェードの端の数フレームで決めない) */
export const PLAY_PERF_MIN_WINDOW_MS = 1000;
/* ワールドに入ってからこの間は「読み込み」として別に数える(組み立て・シェーダのコンパイルの長いフレームが、
   そのステージの最低 fps・最長フレームを決めてしまわないように。Reviewer M-1) */
export const PLAY_PERF_SETTLE_MS = 3000;

export function createPlayPerf(){
  return {
    worlds: {},          // world -> {ms, frames, worst, minFps, windows, loadMs, loadWorst}
    order: [],           // 最初に入った順
    win: null,           // {world, ms, frames}
    cur: null,           // いまのワールド
    sinceEnter: 0,       // いまのワールドに入ってからの実時間(ms)
    totalMs: 0,
  };
}

function worldEntry(pp, world){
  let w = pp.worlds[world];
  if(!w){
    w = pp.worlds[world] = {ms: 0, frames: 0, worst: 0, minFps: Infinity, windows: 0, loadMs: 0, loadWorst: 0};
    pp.order.push(world);
  }
  return w;
}

function closeWindow(pp){
  const c = pp.win;
  pp.win = null;
  if(!c || c.frames <= 0 || c.ms < PLAY_PERF_MIN_WINDOW_MS) return;
  const w = worldEntry(pp, c.world);
  const fps = c.frames * 1000 / c.ms;
  if(fps < w.minFps) w.minFps = fps;
  w.windows++;
}

/* 1 フレームぶん。frameMs は実時間の間隔(perfTick と同じく 0 以下・10 秒超は捨てる)。
   ワールドが替わったら区切りを閉じ、入ってから PLAY_PERF_SETTLE_MS の間は読み込みとして別に数える
   (読み込みの長いフレームは、ワールドが替わった後の最初のフレームに来る) */
export function playPerfFrame(pp, frameMs, world){
  if(!(frameMs > 0) || frameMs > 10000) return;
  const key = world || '?';
  if(pp.cur !== key){ closeWindow(pp); pp.cur = key; pp.sinceEnter = 0; }
  const w = worldEntry(pp, key);
  pp.totalMs += frameMs;
  // 判定は足す前に(入った直後の 1 フレームが 3 秒を超える重い読み込みも、読み込みとして数える)
  const settling = pp.sinceEnter < PLAY_PERF_SETTLE_MS;
  pp.sinceEnter += frameMs;
  if(settling){
    w.loadMs += frameMs;
    if(frameMs > w.loadWorst) w.loadWorst = frameMs;
    return;
  }
  w.ms += frameMs; w.frames++;
  if(frameMs > w.worst) w.worst = frameMs;
  if(!pp.win) pp.win = {world: key, ms: 0, frames: 0};
  pp.win.ms += frameMs; pp.win.frames++;
  if(pp.win.ms >= PLAY_PERF_WINDOW_MS) closeWindow(pp);
}

export function formatDuration(ms){
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = n => (n < 10 ? '0' : '') + n;
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/* 画面の 1 行。recent = 直近 2 秒の {fps, max}(perfStats)、info = renderer.info.render、memMB は取れなければ null */
export function playPerfLine(recent, info, memMB, totalMs){
  const fps = recent && recent.fps > 0 ? Math.round(recent.fps) : 0;
  const worst = recent && recent.max > 0 ? Math.round(recent.max) : 0;
  const tri = info && info.triangles != null
    ? (info.triangles >= 1000 ? (info.triangles / 1000).toFixed(0) + 'k' : String(info.triangles)) : '-';
  const draw = info && info.calls != null ? String(info.calls) : '-';
  const mem = memMB != null && isFinite(memMB) ? Math.round(memMB) + 'MB' : '—';
  return `fps ${fps}  worst ${worst}ms  draw ${draw}  tri ${tri}  mem ${mem}  t ${formatDuration(totalMs)}`;
}

/* 記録用紙へ貼る、ステージごとのまとめ(複数行)。入ってから 3 秒(読み込み)は fps に入れず、
   「読み込み最長」として別に出す */
export function playPerfSummary(pp, extra){
  const lines = [];
  if(extra) lines.push(extra);
  for(const key of pp.order){
    const w = pp.worlds[key];
    if(!w || (!w.frames && !w.loadMs)) continue;
    const name = PLAY_PERF_WORLD_NAMES[key] || key;
    const load = `読み込み最長 ${Math.round(w.loadWorst)}ms`;
    if(!w.frames){ lines.push(`${name}: (3 秒未満)  ${load}`); continue; }
    const avg = w.ms > 0 ? w.frames * 1000 / w.ms : 0;
    // 閉じていない区切りも 1 秒以上あれば最低に入れる
    let minFps = w.minFps;
    if(pp.win && pp.win.world === key && pp.win.frames > 0 && pp.win.ms >= PLAY_PERF_MIN_WINDOW_MS){
      minFps = Math.min(minFps, pp.win.frames * 1000 / pp.win.ms);
    }
    const min = isFinite(minFps) ? minFps.toFixed(0) : '-';
    lines.push(`${name}: fps 平均/最低 ${avg.toFixed(0)}/${min}  最長フレーム ${Math.round(w.worst)}ms  ${load}  滞在 ${formatDuration(w.ms + w.loadMs)}`);
  }
  lines.push(`合計: ${formatDuration(pp.totalMs)}`);
  return lines.join('\n');
}
