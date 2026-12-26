/* 顔だけを、通常の姿・同じカメラ・同じ光で撮る(顔の調整の前後比較)。開発サーバーを先に起動: npx vite --port 5173 --strictPort
     node tools/visual-capture/faces.mjs <出力フォルダ> <職>   出力: <職>-face / faceq45 / faceside / mid.png(VC_QUERY='&face=new' で比較用の顔)。弓を持つ職は構えで顔が横を向くので、顔の正面から撮る facefront も出す */
import { SWITCH, become, card } from './wanderer.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
const [OUT, CHAR] = process.argv.slice(2);
const JOB = ['warknight', 'hawkeye', 'archmage', 'berserker'].includes(CHAR), CARD = { warknight: 'warrior', hawkeye: 'archer', archmage: 'mage', berserker: 'rogue' }[CHAR] || CHAR, KEY = CHAR;
if (!CHAR) throw new Error('usage: faces.mjs OUT warrior|rogue|archer|mage|warknight|hawkeye|archmage|berserker|wanderer');
fs.mkdirSync(OUT, { recursive: true });
const W = 640, H = 640;
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + SWITCH + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get P(){return playerMixerParts;}, get enemies(){return typeof enemies === 'undefined' ? null : enemies;}, get guest(){return guestCompanion;}, syncCostumes, armWeaponNow, attackInputDown, attackInputUp };` });
});
// VC_GLB: 取り込む前の GLB で撮る(ファイルのパス)
if (process.env.VC_GLB) await page.route(new RegExp(`/${CHAR}_next\\.glb`), r => r.fulfill({ status: 200, contentType: 'model/gltf-binary', body: fs.readFileSync(process.env.VC_GLB) }));
await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + '?dev=1' + (process.env.VC_QUERY || ''));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click('.class-card[data-key="' + card(CARD) + '"]');
if (JOB) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
await become(page, CARD);
await page.waitForFunction(() => window.__costume.info().active === 'main', null, { timeout: 40000 })
  .catch(async e => { console.error(JSON.stringify(await page.evaluate(() => ({ i: window.__costume.info(), p: window.__costume.problems() }))), errors); throw e; });
await page.evaluate(() => { document.documentElement.dataset.faceBlink = 'off'; });
await page.waitForTimeout(1500)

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

// 鷹は顔にかぶるので隠す
await page.evaluate(() => window.__vc.scene.traverse(o => { if (/hawk_/.test(o.name)) o.visible = false; }));
const side = CARD === 'archer' || CARD === 'mage' ? -1 : 1, y = CARD === 'rogue' && !JOB ? 2.33 : 2.38;
for (const [n, a] of [['face', 0], ['faceq45', 40 * side], ['faceside', 90 * side], ...(CARD === 'archer' ? [['facefront', 22]] : [])]) await shot(n, a, y, 1.9, .02);
await shot('mid', 20 * side, 2.0, 5.2, .1);
// VC_HAIR=1: 髪の全体(正面・斜め・横・斜め後ろ・後ろ)
if (process.env.VC_HAIR) for (const [n, a] of [['h0', CARD === 'archer' ? 22 : 0], ['h45', 45 * side], ['h90', 90 * side], ['h135', 140 * side], ['h180', 180]]) await shot(n, a, y + .06, 2.7, .06);
// VC_EXPR=1: 9 表情と、まばたきの途中(形のある顔だけ)
if (process.env.VC_EXPR) {
  for (const e of ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'damage', 'pain']) {
    await page.evaluate(e => { window.__costume.expression(e, { instant: true }); }, e);
    await shot('ex-' + e, 0, y, 1.6, .02);
  }
  await page.evaluate(() => { window.__costume.expression('neutral', { instant: true }); });
}
if (errors.length) console.error(errors);
await b.close();
