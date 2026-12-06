/* GAME-VISUAL-REBUILD-001: 支援 AI の姿と主人公の描画の負荷(メッシュ・輪郭線・壁越しの殻・影を落とす数・三角形)と、
   1 フレームの描画回数(支援を出す / 隠す / 主人公を隠す)を測る。場面は第一章の道(支援がいる)。
   使い方(開発サーバーを先に起動): node tools/visual-capture/figure-cost.mjs   (VC_BASE で別のサーバー、VC_RADII=1 で部品の大きさの一覧) */
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--headless','--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get gc(){return guestCompanion;}, get world(){return currentWorldKey;} };` }); });
await page.goto((process.env.VC_BASE||'http://localhost:5173/') + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn'); await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]'); await page.click('#testmode-scenario-grid [data-scenario-key="road"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.world, null, { timeout: 90000 });
await page.waitForTimeout(5000);
const r = await page.evaluate((RADII) => {
  const g = window.__vc; const out = {};
  const cnt = (root) => { const c = { mesh: 0, outline: 0, xray: 0, shadow: 0, tris: 0 }; root.traverse(o => { if (!o.isMesh) return; let v = true, a = o; while (a) { if (!a.visible) v = false; a = a.parent; } if (!v) return; if (o.userData.isOutline) c.outline++; else if (o.userData.isXray) c.xray++; else c.mesh++; if (o.castShadow) c.shadow++; const ix = o.geometry.index; c.tris += (ix ? ix.count : o.geometry.attributes.position.count) / 3; }); c.tris = Math.round(c.tris); return c; };
  out.guest = g.gc ? cnt(g.gc.group) : null;
  if (RADII && g.gc) { const rs = []; g.gc.group.traverse(o => { if (!o.isMesh || o.userData.isOutline || o.userData.isXray) return; o.geometry.computeBoundingSphere(); rs.push([+o.geometry.boundingSphere.radius.toFixed(3), o.children.some(c => c.userData.isOutline) ? 'o' : '', o.children.some(c => c.userData.isXray) ? 'x' : '', o.castShadow ? 's' : '', o.visible ? '' : 'H'].join('')); }); out.radii = rs.sort(); } out.player = cnt(g.player);
  const R = g.renderer; R.info.autoReset = false;
  const frame = () => { R.info.reset(); R.render(g.scene, g.camera); return { calls: R.info.render.calls, tris: R.info.render.triangles }; };
  out.with = frame(); if (g.gc) { g.gc.group.visible = false; out.without = frame(); g.gc.group.visible = true; }
  g.player.visible = false; out.noPlayer = frame(); g.player.visible = true;
  out.shadowAuto = R.shadowMap.autoUpdate;
  return out;
}, !!process.env.VC_RADII);
console.log(JSON.stringify(r));
await browser.close();
