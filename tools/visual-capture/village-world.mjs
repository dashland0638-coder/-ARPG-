/* ENEMY-REBUILD-001: 宵待ちの村の中(ゲームの光のまま)に、主人公と村の敵・ボス・分身を並べて撮る。
   node tools/visual-capture/village-world.mjs 出力フォルダ [old]      開発サーバーを先に起動
   line.jpg = 主人公と 5 種、close.jpg = 上半身、boss.jpg = 主人公とボス、clones.jpg = 本体と分身 2 体、open.jpg = 段階 3 の透け */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], OLD = process.argv[3] === 'old', BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('vw ')) console.log(m.text(), Math.round(performance.now() / 1000)); });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__vw = { state, THREE, get enemies(){ return enemies; }, foeVisualPass, updateMobAnim, updateBossAnim, poseFoeFigure, castFoeFigures, spawnBossMirrorClone, duskEchoOpenCore, buildBoss,
    make: [buildDuskMirrorShade, buildDuskCopyShade, buildDuskFisher, buildDuskWardenEcho, buildDuskFoam], get player(){ return player; }, get scene(){ return scene; }, get renderer(){ return renderer; }, get camera(){ return camera; } };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-scenario-grid .testmode-job-card[data-scenario-key="duskvillage"]');
await page.click('#testmode-waypoint-grid .testmode-job-card[data-waypoint-id="boss"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vw && window.__vw.player && document.getElementById('minimap-room').textContent === '水鏡の跡', null, { timeout: 60000 });
await page.waitForTimeout(2500);
const res = await page.evaluate(async (OLD) => {
  window.requestAnimationFrame = () => 0;   /* ゲームの進行を止めて撮る */ console.log('vw start'); const g = window.__vw, T = g.THREE, R = g.renderer, S = g.scene, out = {}, dt = 1 / 60, P = g.player, at = P.position.clone();
  const yaw = P.rotation.y, f = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), s = new T.Vector3(f.z, 0, -f.x);
  const put = (x, z) => at.clone().addScaledVector(s, x).addScaledVector(f, z);
  const hide = g.enemies.map(e => { const v = e.group.parent; if (v) v.remove(e.group); return [e, v]; });
  const cam = new T.PerspectiveCamera(30, 1500 / 640, 0.05, 200);
  const shot = (name, from, to, fov = 30) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld(); const z = R.getSize(new T.Vector2()), pr = R.getPixelRatio();
    console.log('vw ' + name); R.setPixelRatio(1); R.setSize(1500, 640, false); g.castFoeFigures(); R.render(S, cam); out[name] = R.domElement.toDataURL('image/jpeg', 0.92); R.setPixelRatio(pr); R.setSize(z.x, z.y, false); };
  const wear = async (L) => { for (let i = 0; i < 150; i++) { g.foeVisualPass(); if (OLD || L.every(e => e.figure)) break; await new Promise(r => setTimeout(r, 40)); } };
  const L = g.make.map((m, i) => { const q = put(-2.6 + i * 1.7, 6), e = m(q.x, q.z); if (!e.group.parent) S.add(e.group); e.stunT = 1e6; if (!g.enemies.includes(e)) g.enemies.push(e); return e; });
  await wear(L);
  const face = Math.atan2(-f.x, -f.z);
  const pose = () => { L.forEach((e, i) => { const q = put(-2.6 + i * 1.7, 6); e.group.position.x = q.x; e.group.position.z = q.z; e.group.rotation.y = face; g.updateMobAnim(e, dt); }); };
  for (let i = 0; i < 40; i++) pose();
  const h0 = P.position.clone(), r0 = P.rotation.y; P.position.copy(put(-4.4, 6)); P.rotation.y = face;
  const y = at.y;
  shot('line', put(-0.2, 1).setY(y + 1.9), put(-0.2, 6).setY(y + 1.35), 42);
  shot('close', put(-0.9, 1.6).setY(y + 2.0), put(-0.9, 6).setY(y + 1.7), 30);
  L.forEach(e => { e.group.visible = false; });
  const bp = put(0, 8), b = g.buildBoss(bp, { key: 'duskEcho', bodyColor: 0xa39278, emissive: 0x2f3c44, eyeColor: 0xffe0a0, auraColor: 0x7fb0c4 }); b.stunT = 1e6; if (!g.enemies.includes(b)) g.enemies.push(b);
  await wear([b]);
  const tick = (n) => { for (let i = 0; i < n; i++) { b.group.position.x = bp.x; b.group.position.z = bp.z; b.group.rotation.y = face; g.updateBossAnim(b, dt); if (b.figure) g.poseFoeFigure(b, dt); (b.mirrorClones || []).forEach((c, k) => { const q = put(k ? 5.2 : -5.2, 8.6); c.group.position.x = q.x; c.group.position.z = q.z; c.group.rotation.y = face; g.updateMobAnim(c, dt); }); } };
  tick(60); P.position.copy(put(-2.6, 5.6)); P.rotation.y = face;
  shot('boss', put(0.4, 0.9).setY(y + 2.7), put(-0.3, 8).setY(y + 2.1), 42);
  b.phase = 2; g.spawnBossMirrorClone(b, 1); g.spawnBossMirrorClone(b, 4); g.foeVisualPass(); await wear(b.mirrorClones); tick(60); P.position.copy(put(-3.0, 5.0)); P.rotation.y = r0;
  shot('clones', put(0, 1.4).setY(y + 3.2), put(0, 8).setY(y + 1.9), 62);
  b.mirrorClones.forEach(c => { c.group.visible = false; }); b.phase = 3; g.duskEchoOpenCore(b); tick(4);
  shot('open', put(0.4, 1.4).setY(y + 2.7), put(0, 8).setY(y + 2.1), 42);
  P.position.copy(h0); hide.forEach(([e, v]) => { if (v) v.add(e.group); });
  return out;
}, OLD);
for (const [n, u] of Object.entries(res)) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
console.log(Object.keys(res).join(' '));
await browser.close();
