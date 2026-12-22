/* CHARACTER-GLB-IMPORT-TEST-002: 試作 GLB がゲームで斑点に見える原因を、描画の要素を 1 つずつ外して確かめる。
   ゲームのコードは変えない: 剣士の新メイン衣装の GLB の要求をブラウザの中だけで試作の GLB に差し替え(page.route)、
   ゲームの JS の末尾に調べる関数(window.__tr)を足す(配信される内容をメモリ上で変えるだけ)。

   撮るもの(844×390、DPR 2、ゲームのカメラの距離のまま正面へ回す。主人公の周り 200×240 CSS px を切り出す):
     base      … そのまま
     nooutline … 輪郭線の殻を外す(共有の殻の Material を非表示。syncCostume が毎フレーム戻すのは殻の Object の
                 visible だけなので、Material 側で外す)
     nosheen   … 独自シェーディング(sheen・hueKeep など)を外す(setCharacterShading 'none')
     plain     … 輪郭線と独自シェーディングの両方を外す
     flat      … 平らな陰影(flatShading)
     normal    … 法線の色(MeshNormalMaterial)
   結果: OUT/<label>-diag-<mode>.png と OUT/<label>-diag.json(表示中の LOD の名前、輪郭線の Material の状態)

   使い方(開発サーバーを先に起動): node tools/character-pipeline/trial-surface-diag.mjs --label A --glb art/.../trial_A.glb --out DIR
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
  diag(mode){
    const meshes = [], shells = [];
    player.traverse(o => { if(o.userData.isOutline && o.isSkinnedMesh) shells.push(o); else if(o.isSkinnedMesh && !o.userData.isXray) meshes.push(o); });
    if(!this._orig){ this._orig = new Map(); meshes.forEach(m => this._orig.set(m, m.material)); }
    const mat0 = meshes.length ? this._orig.get(meshes[0]) : null;
    meshes.forEach(m => { m.material = this._orig.get(m); });
    if(mat0){ setCharacterShading(mat0, 'atlas'); mat0.flatShading = false; mat0.needsUpdate = true; }
    const noOutline = mode === 'nooutline' || mode === 'plain';
    const noSheen = mode === 'nosheen' || mode === 'plain';
    if(noSheen && mat0) setCharacterShading(mat0, 'none');
    if(mode === 'flat' && mat0){ mat0.flatShading = true; mat0.needsUpdate = true; }
    if(mode === 'normal'){ const nm = new THREE.MeshNormalMaterial(); meshes.forEach(m => { m.material = nm; }); }
    const om = skinnedOutlineMaterial(); om.visible = !noOutline;
    const shown = meshes.filter(m => { for(let a = m; a; a = a.parent) if(!a.visible) return false; return m.layers.isEnabled(0); }).map(m => m.name);
    return { meshes: meshes.length, shells: shells.length, shown, outlineMaterialVisible: om.visible,
      shellsVisible: shells.filter(x => x.visible).map(x => x.name) };
  },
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


const MODES = ['base', 'nooutline', 'nosheen', 'plain', 'flat', 'normal'];
await page.evaluate(() => window.__tr.view(Math.PI));
await page.waitForTimeout(500);
const files = [];
const diag = {};
for (const m of MODES) {
  const r = await page.evaluate(mm => window.__tr.diag(mm), m);
  await page.waitForTimeout(500);
  const c = await page.evaluate(() => window.__tr.screen());
  const clip = { x: Math.max(0, Math.min(844 - 200, c.x - 100)), y: Math.max(0, Math.min(390 - 240, c.y - 130)), width: 200, height: 240 };
  const f = path.join(OUT, `${LABEL}-diag-${m}.png`);
  await page.screenshot({ path: f, clip });
  files.push(f);
  diag[m] = r;
}
fs.writeFileSync(path.join(OUT, `${LABEL}-diag.json`), JSON.stringify({ label: LABEL, glb: GLB, status, info: { active: info.active, failed: info.failed }, modes: MODES, diag, files, errors }, null, 1));
console.log(JSON.stringify({ label: LABEL, status, active: info.active, errors: errors.length }));
await browser.close();
