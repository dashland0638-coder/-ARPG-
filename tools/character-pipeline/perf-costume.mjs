/* CHARACTER-PIPELINE-001: 剣士の新メイン衣装(Blender GLB)とレガシーの姿の描画の負荷を比べる。
   GAME-VISUAL-REBUILD-001 の tools/visual-capture/figure-cost.mjs と同じ作法(844×390、swiftshader、
   renderer.info の描画回数・三角形)に、iPhone 相当の条件として CPU を 4 倍遅くする(CDP の CPU throttling)。

   測るもの(衣装ごと):
     player   … 主人公の見えているメッシュ数(本体 / 輪郭線 / 壁越しの殻)・影を落とす数・三角形
     frame    … 1 フレームの描画回数・三角形(主人公あり / 主人公なし → 主人公の分)
     ms       … 描画 1 回(syncCostumes + renderer.render + gl.finish 相当の readPixels)の平均・95 パーセンタイル
     crowd    … 同じ剣士をあと 4 体(支援の姿の組み立て = buildGuestFigure)並べた時の描画回数・時間
   ほか: GLB の読み込み時間・容量・テクスチャ

   使い方(開発サーバーを先に起動): node tools/character-pipeline/perf-costume.mjs [--out file.json]
   環境変数: VC_BASE(別のサーバー)、PERF_THROTTLE(既定 4。1 で等速)、PERF_FRAMES(既定 60) */
import { chromium } from 'playwright';
import fs from 'node:fs';

const THROTTLE = +(process.env.PERF_THROTTLE || 4);
const FRAMES = +(process.env.PERF_FRAMES || 60);
const outIdx = process.argv.indexOf('--out');
const OUT = outIdx > 0 ? process.argv[outIdx + 1] : null;

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + `
;window.__pc = {
  get renderer(){ return renderer; }, get scene(){ return scene; }, get camera(){ return camera; }, get player(){ return player; },
  sync(){ syncCostumes(scene); },
  crowd: [],
  addCrowd(n){
    for(let i = 0; i < n; i++){
      const fig = buildGuestFigure('warrior');
      if(!fig) continue;
      fig.group.position.set(player.position.x + (i - (n - 1) / 2) * 1.4, player.position.y, player.position.z - 1.8);
      this.crowd.push(fig);
    }
    return this.crowd.length;
  },
  clearCrowd(){ this.crowd.forEach(f => { scene.remove(f.group); }); this.crowd.length = 0; },
};` });
});
await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__pc && window.__pc.player && window.__costume, null, { timeout: 90000 });
await page.evaluate(() => window.__costume.ready());
await page.waitForTimeout(2500);

const cdp = await page.context().newCDPSession(page);

async function measure(mode) {
  await page.evaluate(m => window.__costume.set(m), mode);
  await page.waitForTimeout(600);
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const r = await page.evaluate(({ FRAMES }) => {
    const g = window.__pc, R = g.renderer;
    const gl = R.getContext(); const px = new Uint8Array(4);
    const cnt = (root) => {
      const c = { mesh: 0, outline: 0, xray: 0, shadow: 0, tris: 0 };
      root.traverse(o => {
        if (!o.isMesh) return;
        let v = true; for (let a = o; a; a = a.parent) if (!a.visible) v = false;
        if (!v || !o.layers.isEnabled(0)) return;
        if (o.userData.isOutline) c.outline++; else if (o.userData.isXray) c.xray++; else c.mesh++;
        if (o.castShadow) c.shadow++;
        const ix = o.geometry.index; c.tris += (ix ? ix.count : o.geometry.attributes.position.count) / 3;
      });
      c.tris = Math.round(c.tris); return c;
    };
    R.info.autoReset = false;
    const frame = () => { R.info.reset(); g.sync(); R.render(g.scene, g.camera); return { calls: R.info.render.calls, tris: R.info.render.triangles }; };
    const timed = (n) => {
      const ts = [];
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        g.sync(); R.render(g.scene, g.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        ts.push(performance.now() - t0);
      }
      ts.sort((a, b) => a - b);
      return { avg: +(ts.reduce((s, v) => s + v, 0) / n).toFixed(2), p95: +ts[Math.floor(n * 0.95)].toFixed(2) };
    };
    const out = { player: cnt(g.player) };
    out.frame = frame();
    g.player.visible = false; out.noPlayer = frame(); g.player.visible = true;
    out.playerCalls = out.frame.calls - out.noPlayer.calls;
    timed(5);
    out.ms = timed(FRAMES);
    g.addCrowd(4);
    out.crowd = frame();
    timed(5);
    out.crowdMs = timed(FRAMES);
    g.clearCrowd();
    R.info.autoReset = true;
    return out;
  }, { FRAMES });
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return r;
}

const legacy = await measure('legacy');
const main = await measure('main');
await page.evaluate(() => window.__costume.set('main'));
const info = await page.evaluate(() => window.__costume.info());
const result = {
  date: new Date().toISOString(), viewport: '844x390', throttle: THROTTLE, frames: FRAMES,
  asset: info.asset, stats: info.stats, legacy, main, errors,
};
console.log(JSON.stringify(result, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
await browser.close();
