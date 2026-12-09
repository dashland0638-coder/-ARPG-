/* CHARACTER-VISUAL-REBUILD-002: 衣装(新 / 旧)の比較用の全身 4 方向を撮る。capture.mjs と同じ起動手順(テストモード)。
   使い方: node tools/visual-capture/outfit-sheet.mjs <出力フォルダ> <職 warrior|rogue|mage|archer> <上位職 0|1> <main|legacy> [光 day|night]
   出力: <職>[-upper]-<衣装>-<光>-<front|q45|side|back>.png(全身、背景は空の色)と -metrics.json */
import { chromium } from 'playwright';
import fs from 'fs';
const [OUT = 'outfit-sheet-out', KEY = 'warrior', UP = '0', OUTFIT = 'main', LIGHT = 'day'] = process.argv.slice(2);
const UPPER = UP === '1';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 520, H = 640;
const LIGHTS = {
  day:   { sky: 0xb9cfe0, sun: 0xfff0d0, sunI: 0.95, hemi: 0.52, hemiSky: 0xcfe0ee, hemiGnd: 0x4a5a3a, rim: 0xffd9a0, rimI: 0.16, exp: 0.96 },
  night: { sky: 0x1a2030, sun: 0x8fa0d8, sunI: 0.30, hemi: 0.24, hemiSky: 0x5a6a98, hemiGnd: 0x0c0c14, rim: 0x6a7ad0, rimI: 0.20, exp: 0.76 },
};
const VIEWS = { front: 0, q45: Math.PI / 4, side: Math.PI / 2, back: Math.PI };
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch(); const body = await r.text();
  await route.fulfill({ response: r, body: body + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;}, get P(){return playerMixerParts;}, get sun(){return sunLight;}, get hemi(){return hemiLight;}, get rim(){return rimLight;} };` });
});
await page.goto(BASE + '?dev=1&outfit=' + OUTFIT);
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click(`.class-card[data-key="${KEY}"]`);
if (UPPER) {
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
}
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
await page.waitForTimeout(3000);
const tag = `${KEY}${UPPER ? '-upper' : ''}-${OUTFIT}-${LIGHT}`;
for (const [vn, yaw] of Object.entries(VIEWS)) {
  const url = await page.evaluate(([L, yaw, W, H]) => {
    const g = window.__vc, T = g.THREE;
    g.scene.background = new T.Color(L.sky);
    g.sun.color.setHex(L.sun); g.sun.intensity = L.sunI;
    g.hemi.color.setHex(L.hemiSky); g.hemi.groundColor.setHex(L.hemiGnd); g.hemi.intensity = L.hemi;
    g.rim.color.setHex(L.rim); g.rim.intensity = L.rimI; g.renderer.toneMappingExposure = L.exp;
    g.player.updateMatrixWorld(true);
    const hidden = [];
    g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hidden.push(o); } });
    const bb = new T.Box3();
    g.P.waist.parent.traverse(o => { if (o.isMesh && !o.userData.isOutline && !o.userData.isXray && o.visible) {
      let w = false; for (let p = o; p; p = p.parent) if (p === g.P.weapon || p === g.P.offhandWeapon) w = true;
      if (!w) bb.expandByObject(o); } });
    const h = bb.max.y - bb.min.y;
    const c = new T.Vector3(g.player.position.x, (bb.min.y + bb.max.y) / 2, g.player.position.z);
    const a = g.player.rotation.y + yaw, d = h * 2.15;
    const cam = new T.PerspectiveCamera(30, W / H, 0.05, 100);
    cam.position.set(c.x + Math.sin(a) * d, c.y + h * 0.12, c.z + Math.cos(a) * d);
    cam.lookAt(c);
    const prevSize = new T.Vector2(); g.renderer.getSize(prevSize);
    g.renderer.setSize(W, H, false);
    g.renderer.render(g.scene, cam);
    const png = g.renderer.domElement.toDataURL('image/png');
    g.renderer.setSize(prevSize.x, prevSize.y, false);
    hidden.forEach(o => { o.visible = true; });
    return png;
  }, [LIGHTS[LIGHT], yaw, W, H]);
  fs.writeFileSync(`${OUT}/${tag}-${vn}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
const metrics = await page.evaluate(() => {
  const g = window.__vc; let meshes = 0, body = 0, tris = 0; const mats = new Set();
  g.player.traverseVisible(o => { if (!o.isMesh) return; meshes++; const geo = o.geometry;
    tris += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    if (!o.userData.isOutline && !o.userData.isXray) { body++; mats.add(o.material.uuid); } });
  return { outfit: g.P.outfit, job: g.state.job || null, drawMeshesInclOutline: meshes, bodyMeshes: body, triangles: Math.round(tris), bodyMaterials: mats.size };
});
fs.writeFileSync(`${OUT}/${tag}-metrics.json`, JSON.stringify({ tag, ...metrics, errors }, null, 2));
console.log(tag, JSON.stringify(metrics), errors.length ? errors : 'ok');
await browser.close();
