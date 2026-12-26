/* ENEMY-REBUILD-001: 洋館の中(ゲームの光のまま)に敵を並べて撮る。node foe-world.mjs 出力フォルダ [old]
   lineup.png = 5 体の並び(正面)、lineup2 = 斜め、close-<種類>.png = 上半身、game.png = ゲームのカメラ */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], OLD = process.argv[3] === 'old', BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__fs = { state, THREE, buildEnemy, mansionEnemyVariant, wearFoeFigure, updateMobAnim, castFoeFigures, enemies,
    applyFoeVisual: (g)=> applyFoeVisual(g, (x,y,z)=> new THREE.Vector3(x,y,z)), get scene(){return scene;}, get camera(){return camera;}, get renderer(){return renderer;}, get player(){return player;} };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
await page.click('#testmode-scenario-grid .testmode-job-card[data-scenario-key="mansion"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__fs && window.__fs.player, null, { timeout: 90000 });
await page.waitForTimeout(5000);
const res = await page.evaluate(async (OLD) => {
  const g = window.__fs, T = g.THREE, P = g.state.pos, f = g.state.facing;
  const fw = new T.Vector3(Math.sin(f), 0, Math.cos(f)), rt = new T.Vector3(fw.z, 0, -fw.x);
  const kinds = ['servant', 'maid', 'warden', 'butler', 'hound'], list = [];
  for (let i = 0; i < kinds.length; i++) {
    const at = P.clone().addScaledVector(fw, 3.2).addScaledVector(rt, (i - 2) * 1.5);
    const en = g.buildEnemy(at, g.mansionEnemyVariant(kinds[i], { hp: 100, atk: 1, xp: 0 }));
    en.group.rotation.y = f + Math.PI;
    if (!OLD) for (let n = 0; n < 200 && !en.figure; n++) { g.wearFoeFigure(en); if (!en.figure) { en.figure = undefined; await new Promise(r => setTimeout(r, 50)); } }
    g.applyFoeVisual(en.group);
    for (let n = 0; n < 30; n++) g.updateMobAnim(en, 1 / 60);
    g.enemies.push(en); en.stunT = 1e6; list.push(en);
  }
  const R = g.renderer, out = {};
  const shot = (name, w, h, cam) => { const s = R.getSize(new T.Vector2()); R.setSize(w, h, false); g.castFoeFigures(); R.render(g.scene, cam); out[name] = R.domElement.toDataURL('image/png'); R.setSize(s.x, s.y, false); };
  const cam = (w, h, fov, pos, at) => { const c = new T.PerspectiveCamera(fov, w / h, 0.05, 300); c.position.copy(pos); c.lookAt(at); c.updateMatrixWorld(); return c; };
  const mid = P.clone().addScaledVector(fw, 3.2); mid.y = 1.15;
  shot('game', 1200, 556, (() => { const c = g.camera.clone(); c.aspect = 1200 / 556; c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; })());
  { // 負荷: 同じカメラで、敵 5 体あり・なしの描画の数と、動きの計算の時間
    const c = g.camera.clone(), n = (on) => { list.forEach(e => { e.group.visible = on; }); R.info.autoReset = false; R.info.reset(); g.castFoeFigures(); R.shadowMap.needsUpdate = true; R.render(g.scene, c); const i = { calls: R.info.render.calls, tris: R.info.render.triangles }; R.info.autoReset = true; return i; };
    const on = n(true), off = n(false); list.forEach(e => { e.group.visible = true; });
    const t0 = performance.now(); for (let i = 0; i < 600; i++) for (const e of list) g.updateMobAnim(e, 1 / 60); const ms = (performance.now() - t0) / 600;
    out.perf = { calls: on.calls - off.calls, tris: on.tris - off.tris, animMs5: +ms.toFixed(3) };
  }
  g.player.visible = false;
  shot('lineup', 1400, 620, cam(1400, 620, 30, mid.clone().addScaledVector(fw, -9.4).setY(2.3), mid.clone().setY(1.55)));
  shot('lineup2', 1400, 620, cam(1400, 620, 30, mid.clone().addScaledVector(fw, -7.4).addScaledVector(rt, 5.4).setY(2.6), mid.clone().setY(1.5)));
  list.forEach((e, i) => { const y = kinds[i] === 'hound' ? 0.78 : 1.42 * e.group.scale.y, p = e.group.position.clone().setY(y); shot('close-' + kinds[i], 520, 520, cam(520, 520, 24, p.clone().addScaledVector(fw, -3.0 * Math.sqrt(e.group.scale.y)).addScaledVector(rt, 0.9).setY(y + 0.25), p)); });
  return out;
}, OLD);
console.log('5 体ぶん', JSON.stringify(res.perf)); delete res.perf;
for (const [n, u] of Object.entries(res)) fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(u.split(',')[1], 'base64'));
await browser.close();
