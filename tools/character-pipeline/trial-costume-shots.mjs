/* CHARACTER-GLB-IMPORT-TEST-001: 外部 GLB の仮適用(試作)をゲームの中で確かめる。ゲームのコードは変えない。
   剣士の新メイン衣装の GLB(public/models/characters/warrior/warrior_main.glb)の要求を、ブラウザの中だけで
   試作の GLB に差し替える(page.route)。出荷の GLB とリポジトリのファイルは変わらない。

   撮るもの(844×390、iPhone 相当の横画面):
     向き … 正面・斜め 45°・側面・背面(待機中に向きだけ変える。カメラはゲームのまま)
     動き … 待機・歩行・走行・通常攻撃・回避・被弾(テストモードと同じキー。被弾はゲームの被弾処理 applyIncomingDamageMul を呼ぶ)
   測るもの: 主人公の三角形・1 フレームの描画回数と三角形・描画時間(CPU 4 倍遅く、30 フレームの平均)
            計測は開始位置の待機の 1 コマ(動きの前)。攻撃・回避・被弾の後は効果で描画回数が増えるため。
            (CHARACTER-REBUILD-003 で変更。それ以前の TEST-001/002 の描画回数は走った後の位置で測っていて、比べられない)

   使い方(開発サーバーを先に起動): node tools/character-pipeline/trial-costume-shots.mjs --label A --glb art/.../trial_A.glb --out DIR
   --glb を省くと出荷中の GLB のまま撮る(比べる基準) */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const LABEL = arg('--label', 'game');
const GLB = arg('--glb', null);
const OUT = arg('--out', 'trial-shots');
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });   // iPhone-like landscape (CSS 844x390, high-DPI)
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' || /\[costume\]/.test(m.text())) errors.push(m.text()); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
if (GLB) {
  const body = fs.readFileSync(GLB);
  await page.route('**/models/characters/warrior/warrior_main.glb*', r => r.fulfill({ status: 200, contentType: 'model/gltf-binary', body }));
}
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + `
;window.__tr = {
  // views: the camera orbits the player (state.camYaw); the player's facing and the game state are not touched
  _yaw0: null,
  view(a){ if(this._yaw0 == null) this._yaw0 = state.camYaw; state.camYaw = this._yaw0 + a; },
  resetView(){ if(this._yaw0 != null) state.camYaw = this._yaw0; },
  screen(){
    const v = new THREE.Vector3(); player.getWorldPosition(v); v.y += 1.1; v.project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  },
  frame(n){
    const R = renderer; R.info.autoReset = false;
    let calls = 0, tris = 0; const t0 = performance.now();
    const gl = R.getContext(); const px = new Uint8Array(4);
    for(let i = 0; i < n; i++){ R.info.reset(); syncCostumes(scene); R.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); calls = R.info.render.calls; tris = R.info.render.triangles; }
    R.info.autoReset = true;
    return { calls, tris, ms: +((performance.now() - t0) / n).toFixed(1) };
  },
  hurt(){ applyIncomingDamageMul(1); return state.playerHitReactT; },
  playerTris(){
    let t = 0;
    player.traverse(o => { if(!o.isMesh) return; let v = true; for(let a = o; a; a = a.parent) if(!a.visible) v = false;
      if(!v || !o.layers.isEnabled(0) || o.userData.isOutline || o.userData.isXray) return;
      const ix = o.geometry.index; t += (ix ? ix.count : o.geometry.attributes.position.count) / 3; });
    return Math.round(t);
  },
};` });
});
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__tr && window.__costume, null, { timeout: 90000 });
const status = await page.evaluate(() => window.__costume.ready());
await page.waitForTimeout(2500);
const info = await page.evaluate(() => window.__costume.info());

const shots = [];
const shot = async (name) => {
  const f = path.join(OUT, `${LABEL}-${name}.png`);
  await page.screenshot({ path: f });
  // close-up around the player (same screen pixels, no extra zoom): 200 x 240 px
  const c = await page.evaluate(() => window.__tr.screen());
  const clip = { x: Math.max(0, Math.min(844 - 200, c.x - 100)), y: Math.max(0, Math.min(390 - 240, c.y - 130)), width: 200, height: 240 };
  await page.screenshot({ path: f.replace('.png', '-close.png'), clip });
  shots.push(f);
};

// views: the game camera stands behind the player; orbit it by PI (front), 3PI/4 (45 degrees), PI/2 (side)
for (const [name, a] of [['front', Math.PI], ['q45', Math.PI * 0.75], ['side', Math.PI / 2], ['back', 0]]) {
  await page.evaluate(v => window.__tr.view(v), a);
  await page.waitForTimeout(500);
  await shot(name);
}
await page.evaluate(() => window.__tr.resetView());
await page.waitForTimeout(400);
await shot('idle');
// performance at idle, before any motion: attacks, dodges and hits leave effects (dust, damage numbers) that add
// draw calls for a while, so the sample is taken on the plain idle frame
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const perf = { playerTris: await page.evaluate(() => window.__tr.playerTris()), frame: await page.evaluate(() => window.__tr.frame(30)) };
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await page.keyboard.down('a');
await page.waitForTimeout(380);
await shot('walk');
await page.waitForTimeout(900);
await shot('run');
await page.keyboard.up('a');
await page.waitForTimeout(700);
await page.keyboard.press('j');
await page.waitForTimeout(180);
await shot('attack');
await page.waitForTimeout(900);
// dodge back the way the run came (the run heads toward a wall, which hid the dodge frame), shot mid-roll
await page.keyboard.down('d');
await page.keyboard.press('Shift');
await page.waitForTimeout(110);
await shot('dodge');
await page.keyboard.up('d');
await page.waitForTimeout(900);
await page.evaluate(() => window.__tr.hurt());
await page.waitForTimeout(120);
await shot('hit');
await page.waitForTimeout(900);


const res = { label: LABEL, glb: GLB, status, active: info.active, failed: info.failed, perf, shots, errors };
fs.writeFileSync(path.join(OUT, `${LABEL}.json`), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ label: LABEL, status, active: info.active, failed: info.failed, perf, errors: errors.length }));
await browser.close();
