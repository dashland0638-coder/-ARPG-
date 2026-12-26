/* 酒場の人物を、実際のゲームの酒場で寄って撮る。node tools/visual-capture/tavern.mjs <出力フォルダ> [VC_QUERY] (開発サーバーを先に起動)
   VC_ROAD=1: 道の後(仲間が隅の卓に立つ)の酒場を撮る。鍛冶士が居る状態 */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'tavern-out', BASE = process.env.VC_BASE || 'http://localhost:5173/', DSF = +(process.env.VC_DSF || 1);
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: DSF });
page.on('pageerror', e => console.log('ERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 200)); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `
;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get world(){return currentScenarioKey;}, returnToTownNow, buildWorld, folk(){ return folkFigures; }, spots:{ keep:BARTENDER_POS, smith:SMITH_POS, guide:SHADOW_GUIDE_POS } };` });
});
await page.goto(BASE + (process.env.VC_QUERY || '?dev=1'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 60000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player, null, { timeout: 60000 });
await page.waitForTimeout(800);
const shot = async (name, x, y, z, tx, ty, tz, fov = 34) => {
  const url = await page.evaluate(([x, y, z, tx, ty, tz, fov]) => {
    const g = window.__vc, c = new g.THREE.PerspectiveCamera(fov, 844 / 390, 0.1, 200);
    c.layers.mask = g.camera.layers.mask; c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.updateMatrixWorld(true);
    g.renderer.render(g.scene, c); return g.renderer.domElement.toDataURL('image/jpeg', 0.92);
  }, [x, y, z, tx, ty, tz, fov]);
  fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
};
for (const road of [process.env.VC_ROAD ? 1 : 0]) {
  await page.evaluate(road => {
    const s = window.__vc.state; s.smithJoined = true;
    if (road) s.scenarioClears = Object.assign({}, s.scenarioClears, { road: 1, mansion: 1, duskvillage: 1, ghostship: 1, clocktower: 1 });
    window.__vc.returnToTownNow(false);
  }, road);
  await page.waitForTimeout(3500);
  const S = await page.evaluate(() => { const o = {}; for (const [k, p] of Object.entries(window.__vc.spots)) o[k] = [p.x, p.y, p.z]; o.calls = window.__vc.renderer.info.render.calls; o.tris = window.__vc.renderer.info.render.triangles; o.folk = window.__vc.folk().map(k => k.g.userData.folk); return o; });
  console.log(JSON.stringify(S));
  const t = road ? 'road-' : '';
  await page.screenshot({ path: `${OUT}/${t}cam.png` });
  const [gx, , gz] = S.guide;
  await shot(t + 'guide', gx - 3.2, 1.8, gz + 1.0, gx, .95, gz);
  await shot(t + 'guide-b', gx - 1.0, 1.8, gz + 3.2, gx, .95, gz);
  if (road) {
    await shot('road-table', gx - 5.0, 2.6, gz + 3.6, gx, 1.1, gz, 44);
    // 酒場に立つ仲間の顔(正面から寄る)
    const cast = await page.evaluate(() => { const T = window.__vc.THREE; return window.__vc.folk().map(k => { const p = k.g.getWorldPosition(new T.Vector3()), q = k.g.getWorldQuaternion(new T.Quaternion()), f = new T.Vector3(0, 0, 1).applyQuaternion(q), h = new T.Box3().setFromObject(k.g).max.y; return [k.g.userData.folk, p.x, p.y, p.z, f.x, f.z, h]; }).filter(k => /^(archer|mage|rogue|warrior)_/.test(k[0] || '')); });
    for (const [n, x, y, z, fx, fz] of cast) await shot('face-' + n, x + fx * 2 + fz * .5, y + 2.3, z + fz * 2 - fx * .5, x, y + 2.2, z, 26);
    continue;
  }
  await shot('keep', S.keep[0] + .9, 1.9, S.keep[2] - 3.6, S.keep[0], 1.35, S.keep[2]);
  await shot('smith', S.smith[0] + 4, 1.8, S.smith[2] - .8, S.smith[0], 1.15, S.smith[2]);
  await shot('tableA', -5 + 3.2, 2.0, 10 - 3.0, -5, .85, 10, 44);
  await shot('tableA2', -5 - 3.2, 2.0, 10 + 3.0, -5, .85, 10, 44);
  await shot('tableB', 5 - 3.0, 2.0, 15 - 3.0, 5, .85, 15, 40);
  await shot('tableB2', 5 + 3.2, 1.7, 15 + 1.0, 5, .85, 15, 40);
}
await browser.close();
