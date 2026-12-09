/* ENVIRONMENT-FIX-001 森の洋館: 出撃地点から前庭まで、道(FOREST_PATH)を辿って描画の量・フレームの時間を測る。
   ゲームのコードは変えない(連結スクリプトの末尾で animate を計測つきに包むだけ)。変更前 / 後を同じ手順で測れる(VC_BASE)。

   使い方: node tools/visual-capture/perf-forest.mjs <出力.json>
     VC_BASE=開発サーバー(既定 http://localhost:5173/)、VC_QUALITY=0 軽量(既定)/ 2 高、VC_STEP=道の上の間隔(m、既定 6)、VC_DWELL=各地点の秒数(既定 1.2)
   記録: 世界を作る時間(buildWorld)、森のシーンの物体・メッシュ・形・材質の数、当たり判定の箱の数、
         道の各地点の描く回数・三角形・1 フレームの JavaScript の時間、道の長さ・出撃地点から玄関までの直線距離 */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'perf-forest.json';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const QUALITY = +(process.env.VC_QUALITY ?? 0);
const STEP = +(process.env.VC_STEP || 6);
const DWELL = +(process.env.VC_DWELL || 1.2);
const W = 844, H = 390;

const INJECT = `
;(function(){
  const P = window.__ff = { frames: [], on: false, build: [] };
  const now = () => performance.now();
  const _bw = buildWorld;
  buildWorld = function(){ const t = now(); const r = _bw.apply(this, arguments); P.build.push({ key: arguments[0], ms: now() - t }); return r; };
  const _animate = animate;
  animate = function(){
    if(!P.on) return _animate();
    const t0 = now(); _animate();
    const r = renderer.info;
    P.frames.push({ ms: now() - t0, calls: r.render.calls, tris: r.render.triangles, programs: (r.programs || []).length, geos: r.memory.geometries, tex: r.memory.textures,
      heap: performance.memory ? performance.memory.usedJSHeapSize : 0, x: state.pos.x, z: state.pos.z });
  };
  P.api = {
    get world(){ return currentWorldKey; },
    path(){ return FOREST_PATH.map(p => p.slice()); },
    setQuality(i){ qualityIdx = i; applyQualitySetting(); },
    census(){
      const geos = new Set(), mats = new Set(); let objs = 0, meshes = 0, inst = 0, instCount = 0, outdoorMeshes = 0;
      scene.traverse(o => { objs++; if(o.isMesh){ meshes++; geos.add(o.geometry.uuid); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); if(o.isInstancedMesh){ inst++; instCount += o.count; } } });
      (mansionOutdoor || []).forEach(o => o.traverse(c => { if(c.isMesh) outdoorMeshes++; }));
      return { objs, meshes, geos: geos.size, mats: mats.size, inst, instCount, outdoorTop: (mansionOutdoor || []).length, outdoorMeshes, walls: walls.length };
    },
    go(x, z, yaw){ state.pos.set(x, 0, z); state.camYaw = yaw; state.vel && state.vel.set(0, 0, 0); },
  };
})();`;

function stats(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), max: +s[s.length - 1].toFixed(2) };
}

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox', '--enable-precise-memory-info'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: QUALITY === 2 ? 2 : 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + INJECT }); });
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
await page.evaluate(q => window.__ff.api.setQuality(q), QUALITY);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__ff && window.__ff.api.world === 'mansion', null, { timeout: 90000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 10; i++) { await page.mouse.click(W / 2, H - 40); await page.waitForTimeout(200); }
const census = await page.evaluate(() => window.__ff.api.census());
const path = await page.evaluate(() => window.__ff.api.path());
let len = 0; for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
const pts = [];
for (let i = 1; i < path.length; i++) {
  const [ax, az] = path[i - 1], [bx, bz] = path[i]; const d = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.round(d / STEP));
  for (let k = 0; k < n; k++) { const t = k / n; pts.push([ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(-(bx - ax), -(bz - az))]); }
}
const samples = [];
await page.evaluate(() => { window.__ff.frames.length = 0; window.__ff.on = true; });
for (const [x, z, yaw] of pts) {
  await page.evaluate(({ x, z, yaw }) => { window.__ff.frames.length = 0; window.__ff.api.go(x, z, yaw); }, { x, z, yaw });
  await page.waitForTimeout(DWELL * 1000);
  const fr = await page.evaluate(() => window.__ff.frames.slice(1));
  samples.push({ x: +x.toFixed(1), z: +z.toFixed(1), calls: stats(fr.map(f => f.calls)), tris: stats(fr.map(f => f.tris)), cpu: stats(fr.map(f => f.ms)) });
}
const all = await page.evaluate(() => { window.__ff.on = false; return { build: window.__ff.build, last: window.__ff.frames.at(-1) }; });
const res = {
  base: BASE, quality: QUALITY, census, build: all.build, pathLen: +len.toFixed(1),
  startToDoor: +Math.hypot(path[0][0] - path.at(-1)[0], path[0][1] - path.at(-1)[1]).toFixed(1),
  calls: stats(samples.filter(s => s.calls).map(s => s.calls.p50)), tris: stats(samples.filter(s => s.tris).map(s => s.tris.p50)), cpuP50: stats(samples.filter(s => s.cpu).map(s => s.cpu.p50)), cpuP95: stats(samples.filter(s => s.cpu).map(s => s.cpu.p95)),
  geos: all.last && all.last.geos, textures: all.last && all.last.tex, programs: all.last && all.last.programs, heapMB: all.last ? +(all.last.heap / 1048576).toFixed(1) : null,
  samples, errors: errors.slice(0, 5),
};
fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ q: QUALITY, census, build: res.build, pathLen: res.pathLen, startToDoor: res.startToDoor, calls: res.calls, tris: res.tris, cpuP50: res.cpuP50, cpuP95: res.cpuP95, geos: res.geos, heapMB: res.heapMB, errors: res.errors }));
await browser.close();
