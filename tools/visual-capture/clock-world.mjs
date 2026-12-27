/* ENEMY-REBUILD-001: 時計塔(ゲームの光のまま)に、主人公と時計塔の敵・ボスを並べて撮る。
   node tools/visual-capture/clock-world.mjs 出力フォルダ [old]      開発サーバーを先に起動
   line = 主人公と 6 種、wind / act = 溜めと攻撃の一瞬、boss / side / p2 / p3 = 止刻の残響 */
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
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__vw = { foeVariant, applyBossPhaseVisual, state, THREE, get enemies(){ return enemies; }, foeVisualPass, updateMobAnim, updateBossAnim, poseFoeFigure, castFoeFigures, buildEnemy, buildBoss, baseYOf, spawnBossGeo: typeof gsShowStrike === 'function' ? gsShowStrike : null,
    get player(){ return player; }, get scene(){ return scene; }, get renderer(){ return renderer; } };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-scenario-grid .testmode-job-card[data-scenario-key="clocktower"]');
await page.click('#testmode-waypoint-grid .testmode-job-card[data-waypoint-id="bossante"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vw && window.__vw.player && window.__vw.state.pos && window.__vw.state.pos.y > 40, null, { timeout: 60000 });
await page.waitForTimeout(2500);
const res = await page.evaluate(async (OLD) => {
  window.requestAnimationFrame = () => 0; const g = window.__vw, T = g.THREE, R = g.renderer, S = g.scene, out = {}, dt = 1 / 60, P = g.player, h0 = P.position.clone(), at = new T.Vector3(-264, 44, 33);
  const put = (x, z) => new T.Vector3(at.x - x, at.y, at.z + z), face = Math.PI;   // 大時計の間の +z へ向かって並べる
  g.enemies.forEach(e => { e.group.visible = false; });
  const cam = new T.PerspectiveCamera(30, 1500 / 640, 0.05, 200);
  const shot = (name, from, to, fov = 30) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld(); const z = R.getSize(new T.Vector2()), pr = R.getPixelRatio();
    R.setPixelRatio(1); R.setSize(1500, 640, false); g.castFoeFigures(); R.render(S, cam); out[name] = R.domElement.toDataURL('image/jpeg', 0.92); R.setPixelRatio(pr); R.setSize(z.x, z.y, false); };
  const wear = async (L) => { for (let i = 0; i < 150; i++) { g.foeVisualPass(); if (L.every(e => e.figure !== undefined)) break; await new Promise(r => setTimeout(r, 40)); } console.log('vw ' + L.map(e => !!e.figure).join(' ')); };
  const V = ['gearSoldier', 'gearSprinter', 'gearGunner', 'timeEcho', 'echoTwin', 'clockGuardian'].map(k => g.foeVariant(k, { hp: 100, atk: 10, strongMob: k === 'clockGuardian' }));
  const X = [-4.6, -3.0, -1.4, 1.8, 3.6, 5.8], D = 7.5, L = V.map((v, i) => { const e = g.buildEnemy(put(X[i], D), v); e.stunT = 1e6; g.enemies.push(e); return e; });
  await wear(L);
  const pose = (n) => { for (let k = 0; k < n; k++) L.forEach((e, i) => { const q = put(X[i], D); e.group.position.x = q.x; e.group.position.z = q.z; e.basePos.y = at.y + 0.11; e.group.position.y = at.y + 0.11; e.group.rotation.y = face; g.updateMobAnim(e, dt); }); L.forEach(e => e.group.updateMatrixWorld(true)); };
  pose(90);
  P.position.copy(put(0.2, D - 0.6)); P.rotation.y = face;
  const y = at.y;
  shot('line', put(0.6, -2.4).setY(y + 2.3), put(0.6, D).setY(y + 1.3), 42);
  shot('gears', put(-3.0, 2.2).setY(y + 2.0), put(-3.0, D).setY(y + 1.35), 40);
  shot('echoes', put(3.8, 2.2).setY(y + 2.2), put(3.8, D).setY(y + 1.35), 40);
  shot('q45', put(-8.6, 3.4).setY(y + 2.2), put(-1.4, D).setY(y + 1.2), 34);
  shot('back', put(0.6, D + 7).setY(y + 2.3), put(0.6, D).setY(y + 1.3), 42);
  L.forEach(e => { if (e.servantState !== undefined) { e.servantState = 'windup'; e.servantT = 0.05; e.servantAttack = { gearSoldier: 'wind', gearSprinter: 'spin', clockGuardian: 'thrust' }[e.mob.foeKind]; } if (e.atkType === 'echo') { e.echoState = 'slashTell'; e.echoT = 0.05; } if (e.atkType === 'fire') e.fireCharging = true; });
  pose(24); shot('wind', put(0.6, -2.4).setY(y + 2.3), put(0.6, D).setY(y + 1.3), 42);
  L.forEach(e => { if (e.servantState !== undefined) { e.servantState = 'strike'; e.servantT = 0.08; } if (e.atkType === 'echo') e.echoState = 'slashHit'; });
  pose(6); shot('act', put(0.6, -2.4).setY(y + 2.3), put(0.6, D).setY(y + 1.3), 42);
  L.forEach(e => { e.group.visible = false; });
  const b = g.enemies.find(e => e.key === 'towerWarden'), bp = put(0, 11); b.stunT = 1e6; b.group.visible = true; b.visLevel = 'full'; await wear([b]);
  const tick = (n) => { for (let i = 0; i < n; i++) { b.group.position.x = bp.x; b.group.position.z = bp.z; b.group.rotation.y = face; g.updateBossAnim(b, dt); if (b.figure) g.poseFoeFigure(b, dt); } b.group.updateMatrixWorld(true); };
  P.position.copy(put(-3.4, 8.6)); P.rotation.y = face; tick(90);
  const from = put(0.8, -2.0).setY(y + 3.4), to = put(-0.3, 11).setY(y + 3.0);
  shot('boss', from, to, 40); shot('side', put(-11.5, 8).setY(y + 3.2), put(0, 11).setY(y + 2.9), 40);
  b.phase = 2; g.applyBossPhaseVisual(b, 2); tick(120); shot('p2', from, to, 40);
  b.hp = b.hpMax * 0.2; b.phase = 3; g.applyBossPhaseVisual(b, 3); tick(120); shot('p3', from, to, 40);
  P.position.copy(h0);
  return out;
}, OLD);
for (const [n, u] of Object.entries(res)) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
console.log(Object.keys(res).join(' '));
await browser.close();
