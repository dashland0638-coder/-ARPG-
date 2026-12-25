/* CHARACTER-REBUILD-010: 旧(A〜D)と新世代(E)の剣士を、同じ場面・同じカメラ・同じ光で撮る。
   使い方(開発サーバーを先に起動: npx vite --port 5173 --strictPort):
     node tools/visual-capture/next-compare.mjs <出力フォルダ> <A|B|C|D|E>
   出力: <モデル>-<絵>.png(front / q45 / side / back / face / faceq45 / faceside / idle / stance / run / attack1〜3 /
   jump / game / game-stance)と <モデル>-metrics.json(描画回数・三角形・読み込みの時間・JS のメモリ) */
import { SWITCH, become, card } from './wanderer.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
import { REVIEW_MODELS } from '../../src/core/character-costume.js';
const [OUT, KEY] = process.argv.slice(2);
const CHAR = process.env.CHAR || 'warrior';   // 職(warrior | rogue | archer | mage)
const model = REVIEW_MODELS.find(m => m.key === KEY);
if (!OUT || !model) throw new Error('usage: next-compare.mjs OUT A|B|C|D|E');
fs.mkdirSync(OUT, { recursive: true });
const W = 720, H = 900;
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + SWITCH + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get P(){return playerMixerParts;}, get enemies(){return typeof enemies === 'undefined' ? null : enemies;}, get guest(){return guestCompanion;}, syncCostumes, armWeaponNow, attackInputDown, attackInputUp };` });
});
await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + model.query);
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click('.class-card[data-key="' + card(CHAR) + '"]');
if (process.env.JOB) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');   // JOB=1: その上位職
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
await become(page, CHAR);
if (KEY === 'E' || (KEY === 'B' && CHAR === 'warrior')) await page.waitForFunction(() => window.__costume.info().active === 'main', null, { timeout: 40000 })
  .catch(async e => { console.error(JSON.stringify(await page.evaluate(() => ({ i: window.__costume.info(), p: window.__costume.problems() }))), errors); throw e; });
await page.evaluate(() => { document.documentElement.dataset.faceBlink = 'off'; });
await page.waitForTimeout(+process.env.VC_SETTLE || 3500);   // 鷹の目は VC_SETTLE=9000(鷹が腕に止まるまで)

/* 主人公だけを写す(支援の姿・敵・UI・壁越しの殻は隠す)。cam: 向き(度)・注視の高さ・距離(m) */
const shot = (name, yaw, y, d, up = .06, fov = 26) => page.evaluate(([yaw, y, d, up, fov, W, H]) => {
  const g = window.__vc, T = g.THREE, hid = [];
  g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
  if (g.guest && g.guest.group && g.guest.group.visible) { g.guest.group.visible = false; hid.push(g.guest.group); }
  const p = g.player.position, a = g.player.rotation.y + yaw * Math.PI / 180;
  const cam = new T.PerspectiveCamera(fov, W / H, .05, 200);
  cam.position.set(p.x + Math.sin(a) * d, p.y + y + d * up, p.z + Math.cos(a) * d);
  cam.lookAt(p.x, p.y + y, p.z);
  cam.updateMatrixWorld(true);
  g.syncCostumes(g.scene, cam);
  g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
  const fog = g.scene.fog; g.scene.fog = null;
  g.renderer.render(g.scene, cam);
  const u = g.renderer.domElement.toDataURL('image/png');
  g.scene.fog = fog; hid.forEach(o => { o.visible = true; });
  return u;
}, [yaw, y, d, up, fov, W, H]).then(u => fs.writeFileSync(`${OUT}/${KEY}-${name}.png`, Buffer.from(u.split(',')[1], 'base64')));

for (const [n, a] of [['front', 0], ['q45', 45], ['side', 90], ['back', 180]]) await shot(n, a, CHAR === 'mage' ? 1.46 : 1.34, CHAR === 'mage' ? 7.3 : 6.6);   // 帽子の先まで
for (const [n, a] of [['face', 0], ['faceq45', CHAR === 'mage' ? -45 : 45], ['faceside', CHAR === 'archer' || CHAR === 'mage' ? -90 : 90]]) await shot(n, a, CHAR === 'mage' && KEY === 'A' ? 2.02 : CHAR === 'rogue' ? 2.3 : 2.36, 2.2, .02);
await page.screenshot({ path: `${OUT}/${KEY}-game.png` });
const metrics = await page.evaluate(() => {
  const g = window.__vc, R = g.renderer; R.info.autoReset = false;
  const frame = () => { R.info.reset(); R.render(g.scene, g.camera); return { calls: R.info.render.calls, tris: R.info.render.triangles }; };
  const all = frame(); g.player.visible = false; const without = frame(); g.player.visible = true; R.info.autoReset = true;
  const c = window.__costume.info();
  return { scene: all, figure: { calls: all.calls - without.calls, tris: all.tris - without.tris }, textures: R.info.memory.textures,
    geometries: R.info.memory.geometries, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null, asset: c.asset, stats: c.stats, lod: c.lod };
});
await page.evaluate(() => { const g = window.__vc; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
await page.waitForTimeout(1600);
await shot('stance', 0, 1.3, 6.6); await shot('stance45', 45, 1.3, 6.6); await shot('stanceback', 160, 1.3, 6.6);
await page.screenshot({ path: `${OUT}/${KEY}-game-stance.png` });
await page.evaluate(() => window.__vc.attackInputDown()); await page.waitForTimeout(90);
for (const i of [1, 2, 3]) { await shot('attack' + i, 40, 1.3, 7.4); await page.waitForTimeout(60); }
await page.evaluate(() => window.__vc.attackInputUp());
await page.waitForTimeout(1500);
await page.evaluate(() => { window.__vc.state.combatStanceT = 0; });
await page.keyboard.down('w'); await page.waitForTimeout(900);
await shot('run', 45, 1.3, 6.6); await page.waitForTimeout(170); await shot('run2', 90, 1.3, 6.6);
await page.waitForTimeout(150); await shot('run3', 160, 1.3, 6.6);
await page.keyboard.press(' '); await page.waitForTimeout(120); await shot('jump', 60, 1.1, 6.6);
await page.keyboard.up('w');
fs.writeFileSync(`${OUT}/${KEY}-metrics.json`, JSON.stringify({ model: KEY, ...metrics, errors }, null, 1));
console.log(KEY, JSON.stringify(metrics), errors.length ? errors : 'no page errors');
await b.close();
