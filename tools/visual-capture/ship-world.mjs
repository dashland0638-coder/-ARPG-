/* ENEMY-REBUILD-001: 幽霊船の船倉(ゲームの光のまま)に、主人公と船の敵・船長を並べて撮る。
   node tools/visual-capture/ship-world.mjs 出力フォルダ [old]      開発サーバーを先に起動
   line = 主人公と 6 種 + 水夫の残影、close/far = 左右の上半身、act = 攻撃の一瞬、boss / cut / pull / roll / open = 船長 */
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
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__vw = { state, THREE, get enemies(){ return enemies; }, foeVisualPass, updateMobAnim, updateBossAnim, poseFoeFigure, castFoeFigures, buildEnemy, buildBoss, gsFoe, gsCrew, gsCaptainBossConfig, baseYOf, captainAttackPlan, spawnBossGeo: typeof gsShowStrike === 'function' ? gsShowStrike : null,
    get player(){ return player; }, get scene(){ return scene; }, get renderer(){ return renderer; } };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-scenario-grid .testmode-job-card[data-scenario-key="ghostship"]');
await page.click('#testmode-waypoint-grid .testmode-job-card[data-waypoint-id="bosshold"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vw && window.__vw.player && window.__vw.state.pos && window.__vw.state.pos.z > 100, null, { timeout: 60000 });
await page.waitForTimeout(2500);
const res = await page.evaluate(async (OLD) => {
  window.requestAnimationFrame = () => 0; const g = window.__vw, T = g.THREE, R = g.renderer, S = g.scene, out = {}, dt = 1 / 60, P = g.player, h0 = P.position.clone(), at = new T.Vector3(20.5, h0.y, 170);
  const put = (x, z) => new T.Vector3(at.x + z, at.y, at.z + x), face = -Math.PI / 2;   // 船倉の +x へ向かって並べる
  g.enemies.forEach(e => { e.group.visible = false; });
  const cam = new T.PerspectiveCamera(30, 1500 / 640, 0.05, 200);
  const shot = (name, from, to, fov = 30) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld(); const z = R.getSize(new T.Vector2()), pr = R.getPixelRatio();
    R.setPixelRatio(1); R.setSize(1500, 640, false); g.castFoeFigures(); R.render(S, cam); out[name] = R.domElement.toDataURL('image/jpeg', 0.92); R.setPixelRatio(pr); R.setSize(z.x, z.y, false); };
  const wear = async (L) => { for (let i = 0; i < 150; i++) { g.foeVisualPass(); if (L.every(e => e.figure !== undefined)) break; await new Promise(r => setTimeout(r, 40)); } console.log('vw ' + L.map(e => !!e.figure).join(' ')); };
  const V = [g.gsFoe('phantomSailor', 'deckhand'), g.gsFoe('phantomEcho', 'steward'), g.gsFoe('drownedSailor', 'deckhand'), g.gsFoe('anchorDrowned', 'boatswain'), g.gsFoe('abyssCrawler', 'lookout'), g.gsFoe('abyssMutant', 'lookoutB'), g.gsCrew('deckhand', 'summoned')];
  const X = [-4.2, -2.6, -0.9, 1.3, 3.7, 6.2, -5.8], L = V.map((v, i) => { const e = g.buildEnemy(put(X[i], 8), v); e.stunT = 1e6; g.enemies.push(e); return e; });
  await wear(L);
  const pose = (n) => { for (let k = 0; k < n; k++) L.forEach((e, i) => { const q = put(X[i], 8); e.group.position.x = q.x; e.group.position.z = q.z; e.group.rotation.y = face; g.updateMobAnim(e, dt); }); };
  pose(90);
  P.position.copy(put(0.2, 7.2)); P.rotation.y = face;
  const y = at.y;
  shot('line', put(0.2, -2.4).setY(y + 2.3), put(0.2, 8).setY(y + 1.2), 42);
  shot('close', put(-3.0, 2.8).setY(y + 2.0), put(-3.0, 8).setY(y + 1.35), 40);
  shot('far', put(3.6, 2.8).setY(y + 2.2), put(3.6, 8).setY(y + 1.05), 42);
  shot('q45', put(-8.0, 3.4).setY(y + 2.2), put(-1.4, 8).setY(y + 1.1), 34);
  L.forEach(e => { if (e.servantState !== undefined) { e.servantState = 'windup'; e.servantT = 0.05; } if (e.abyssState !== undefined) { e.abyssState = 'lashTell'; e.abyssT = 0.1; } if (e.atkType === 'charge') { e.chargeState = 'telegraph'; } });
  pose(24); shot('wind', put(0.2, -2.4).setY(y + 2.3), put(0.2, 8).setY(y + 1.2), 42);
  L.forEach(e => { if (e.servantState !== undefined) e.servantState = 'strike'; if (e.abyssState !== undefined) { e.abyssState = 'lashHit'; } if (e.atkType === 'charge') { e.chargeState = 'dash'; } });
  pose(6); shot('act', put(0.2, -2.4).setY(y + 2.3), put(0.2, 8).setY(y + 1.2), 42);
  L.forEach(e => { e.group.visible = false; });
  const bp = put(0, 9), b = g.buildBoss(bp, g.gsCaptainBossConfig()); b.stunT = 1e6; g.enemies.push(b); await wear([b]);
  const tick = (n) => { for (let i = 0; i < n; i++) { b.group.position.x = bp.x; b.group.position.z = bp.z; b.group.rotation.y = face; g.updateBossAnim(b, dt); if (b.figure) g.poseFoeFigure(b, dt); } };
  const act = (key, st, k) => { const p = g.captainAttackPlan(key); b.capAttack = key; b.capState = st; const d = { windup: p.telegraph, strike: Math.max(0.01, p.active), recover: p.recovery }[st]; for (let i = 0; i < 12; i++) { b.capT = d * (1 - k * (i + 1) / 12); tick(st === 'strike' ? 1 : 3); } };
  P.position.copy(put(-2.8, 6.8)); P.rotation.y = face; b.capState = 'idle'; tick(90);
  const from = put(0.6, -0.4).setY(y + 2.6), to = put(-0.3, 9).setY(y + 2.35);
  shot('boss', from, to, 40); shot('side', put(-8.6, 6.4).setY(y + 2.4), put(0, 9).setY(y + 2.3), 40);
  act('cutlass', 'windup', 0.95); shot('cut1', from, to, 40); act('cutlass', 'strike', 0.6); shot('cut2', from, to, 40);
  act('chainPull', 'windup', 0.95); shot('pull1', from, to, 40); act('chainPull', 'strike', 0.7); shot('pull2', from, to, 40);
  b.phase = 2; act('rollcall', 'windup', 0.8); tick(60); shot('roll', from, to, 40);
  b.phase = 3; b.capState = 'idle'; b.capAttack = null; b.parts.lantern.visible = false; b.parts.lanternDown.visible = true; tick(90); shot('p3', from, to, 40);
  act('chainSweep', 'windup', 0.95); shot('sweep', from, to, 40);
  P.position.copy(h0);
  return out;
}, OLD);
for (const [n, u] of Object.entries(res)) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
console.log(Object.keys(res).join(' '));
await browser.close();
