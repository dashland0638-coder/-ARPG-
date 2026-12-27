/* ENEMY-REBUILD-001: 道(ゲームの光のまま)に、主人公と道の敵・ボスを並べて撮る。
   node tools/visual-capture/road-world.mjs 出力フォルダ [old]      開発サーバーを先に起動
   beasts / crawl / deep / stone = 主人公と種類ごとの列、wind = 溜め、horn = 高原の大角 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], OLD = process.argv[3] === 'old', BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('vw ')) console.log(m.text()); });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__vw = { state, THREE, ROAD2_FOES, ROAD2_GUARDIAN_FOE, ROAD2_BIGHORN, get enemies(){ return enemies; }, foeVisualPass, updateMobAnim, castFoeFigures, buildEnemy, road2GroundAt, updateMidbossScale: null,
    get player(){ return player; }, get scene(){ return scene; }, get renderer(){ return renderer; } };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-scenario-grid .testmode-job-card[data-scenario-key="road"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vw && window.__vw.player && window.__vw.state.started && window.__vw.road2GroundAt(1100, 20) != null, null, { timeout: 60000 });
await page.waitForTimeout(2500);
const res = await page.evaluate(async () => {
  window.requestAnimationFrame = () => 0; const g = window.__vw, T = g.THREE, R = g.renderer, S = g.scene, out = {}, dt = 1 / 60, P = g.player, h0 = P.position.clone();
  const at = g.state.pos.clone(); console.log('vw at ' + at.toArray().map(v => v.toFixed(1)));
  g.state.pos.y = 400;   // 影は自分の近くの敵だけが落とす
  const y0 = 400, put = (x, z) => new T.Vector3(at.x - x, y0, at.z + z), face = Math.PI;   // 地形の起伏を避け、同じ光の中の平らな板の上で撮る
  g.enemies.forEach(e => { e.group.visible = false; });
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: 0x6d6248, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.copy(put(0, 8)); floor.receiveShadow = true; S.add(floor);
  const lights = []; S.traverse(o => { if (o.isDirectionalLight) lights.push([o, o.position.clone(), o.target.position.clone()]); });
  lights.forEach(([o]) => { const d = o.position.clone().sub(o.target.position); o.target.position.copy(put(0, 7)); o.position.copy(o.target.position).add(d); o.updateMatrixWorld(); o.target.updateMatrixWorld(); });
  const cam = new T.PerspectiveCamera(30, 1500 / 640, 0.05, 300);
  const shot = (name, from, to, fov = 30) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld(); const z = R.getSize(new T.Vector2()), pr = R.getPixelRatio();
    R.setPixelRatio(1); R.setSize(1500, 640, false); g.castFoeFigures(); R.shadowMap.needsUpdate = true; R.render(S, cam); out[name] = R.domElement.toDataURL('image/jpeg', 0.92); R.setPixelRatio(pr); R.setSize(z.x, z.y, false); };
  const wear = async (L) => { for (let i = 0; i < 150; i++) { g.foeVisualPass(); if (L.every(e => e.figure !== undefined)) break; await new Promise(r => setTimeout(r, 40)); } console.log('vw ' + L.map(e => !!e.figure).join(' ')); };
  const D = 7, sets = { beasts: ['roadEater', 'moorBeast', 'beast', 'bigBeast', 'rockFang'], crawl: ['spitBeast', 'spitter'], deep: ['waterMob', 'creeper', 'greatEel'], stone: ['warden', 'mossStone', 'oldGuardian'], horn: ['bigHorn'] };
  for (const [name, ks] of Object.entries(sets)) {
    const w = name === 'beasts' ? 2.0 : 3.0, X = ks.map((_, i) => (i - (ks.length - 1) / 2) * w + 1.2);
    const L = ks.map((k, i) => { const e = g.buildEnemy(put(X[i], D), { ...(k === 'oldGuardian' ? g.ROAD2_GUARDIAN_FOE : k === 'bigHorn' ? g.ROAD2_BIGHORN : g.ROAD2_FOES[k]) }); e.stunT = 1e6; e.kind0 = k; if (k === 'bigHorn') e.group.scale.setScalar(2.1); g.enemies.push(e); return e; });
    await wear(L);
    const pose = (n, a) => { for (let k = 0; k < n; k++) L.forEach((e, i) => { const q = put(X[i], D); e.group.position.set(q.x, y0 + 0.11, q.z); e.basePos.y = y0; e.group.rotation.y = face + a; g.updateMobAnim(e, dt); }); L.forEach(e => e.group.updateMatrixWorld(true)); };
    P.position.copy(put(X[0] - w * 0.95, D)); P.rotation.y = face; P.updateMatrixWorld(true);
    const c = put(0.3, D).setY(y0 + (name === 'horn' ? 1.3 : 0.95)), fov = name === 'horn' ? 34 : 30;
    pose(90, 0.75); for (let k = 0; k < 2; k++) shot(name + '_q', put(0.3, -3.2).setY(y0 + 2.4), c, fov);
    pose(30, Math.PI / 2); shot(name + '_side', put(0.3, -3.2).setY(y0 + 1.7), c, fov);
    pose(30, 0); shot(name + '_front', put(0.3, -3.2).setY(y0 + 1.7), c, fov);
    L.forEach(e => { e.chargeState = 'telegraph'; e.chargeT = 0.4; e.fireCharging = e.atkType === 'fire'; e.fireChargeT = 0.6; });
    pose(30, 0.75); shot(name + '_wind', put(0.3, -3.2).setY(y0 + 2.4), c, fov);
    L.forEach(e => { e.group.visible = false; });
  }
  S.remove(floor); P.position.copy(h0); g.state.pos.copy(at);
  return out;
});
for (const [n, u] of Object.entries(res)) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
console.log(Object.keys(res).join(' '));
await browser.close();
