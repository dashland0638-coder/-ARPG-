/* CHARACTER-REBUILD-010: 第一章の実際の場面(地形・敵と一緒)で、主人公の場所に剣士を立たせ、
   今の姿(A)と新世代(E)をゲームのカメラと敵の隣で撮る(場面の主人公・支援は撮影の間だけ隠す)。使い方: node tools/visual-capture/next-world.mjs <出力フォルダ> <A|E> [road|village|…] */
import { chromium } from 'playwright';
import fs from 'fs';
import { REVIEW_MODELS } from '../../src/core/character-costume.js';
const [OUT, KEY, SCN = 'road'] = process.argv.slice(2);
const model = REVIEW_MODELS.find(m => m.key === KEY);
if (!OUT || !model) throw new Error('usage: next-world.mjs OUT A|E [scenario]');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1000, height: 625 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get guest(){return guestCompanion;}, get enemies(){return enemies;}, buildGuestFigure, syncCostumes };` });
});
await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + model.query + (process.env.VC_QUERY || ''));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
await page.click(`#testmode-scenario-grid [data-scenario-key="${SCN}"]`);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.guest, null, { timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(char => { const g = window.__vc, f = g.buildGuestFigure(char); window.__fig = f; f.group.position.copy(g.player.position); f.group.rotation.y = g.player.rotation.y;
  if (!f.group.parent) g.scene.add(f.group); }, process.env.CHAR || 'warrior');
if (KEY === 'E') await page.waitForFunction(() => { const g = window.__vc, c = window.__fig.group.userData.costume; g.syncCostumes(g.scene, g.camera); return c && c.mode === 'main'; }, null, { timeout: 30000 });
const shot = (name, near) => page.evaluate(near => {
  const g = window.__vc, T = g.THREE, p = window.__fig.group, hid = [];
  const hide = o => { if (o && o.visible) { o.visible = false; hid.push(o); } };
  p.position.copy(g.player.position); p.rotation.y = g.player.rotation.y;
  hide(g.player); hide(g.guest.group);
  let cam = g.camera, moved = null;
  if (near) {
    const e = g.enemies.filter(x => (x.group || x.mesh || x.root) && !x.dead && !x.boss).map(x => x.group || x.mesh)
      .sort((a, c) => a.position.distanceTo(p.position) - c.position.distanceTo(p.position))[0];
    const a = p.rotation.y;
    if (e) { moved = [e, e.position.clone(), e.visible]; e.visible = true; e.position.set(p.position.x + Math.sin(a + 1.2) * 1.9, p.position.y, p.position.z + Math.cos(a + 1.2) * 1.9); e.updateMatrixWorld(true); }
    cam = new T.PerspectiveCamera(32, 1.6, .05, 300);
    cam.position.set(p.position.x + Math.sin(a + .35) * 6.6, p.position.y + 2.2, p.position.z + Math.cos(a + .35) * 6.6);
    cam.lookAt(p.position.x + Math.sin(a + 1.2) * .9, p.position.y + 1.15, p.position.z + Math.cos(a + 1.2) * .9);
    if (near === 'face') { cam.fov = 26; cam.updateProjectionMatrix(); cam.position.set(p.position.x + Math.sin(a + .35) * 2.6, p.position.y + 2.4, p.position.z + Math.cos(a + .35) * 2.6); cam.lookAt(p.position.x, p.position.y + 2.3, p.position.z); }
    cam.updateMatrixWorld(true);
  }
  p.updateMatrixWorld(true);
  g.syncCostumes(g.scene, cam);
  g.scene.traverse(o => { if (o.userData && o.userData.isXray) hide(o); });
  g.renderer.render(g.scene, cam);
  const u = g.renderer.domElement.toDataURL('image/png');
  hid.forEach(o => { o.visible = true; });
  if (moved) { moved[0].position.copy(moved[1]); moved[0].visible = moved[2]; }
  return u;
}, near).then(u => fs.writeFileSync(`${OUT}/${KEY}-${name}-${SCN}.png`, Buffer.from(u.split(',')[1], 'base64')));
await shot('world', false);
await shot('near', true);
await shot('face', 'face');   // 顔に寄る(昼・夕・暗い屋内での肌の明るさ)
console.log(KEY, SCN, errors.length ? errors : 'no page errors');
await b.close();
