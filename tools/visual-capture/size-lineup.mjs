/* ENEMY-REBUILD-001: 主人公の横に敵の種類を同じ床・同じ倍率で並べる(背丈の比べ)。node tools/visual-capture/size-lineup.mjs 出力フォルダ [追加のURL指定] */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], Q = process.argv[3] || '', BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 600, height: 300 } });
page.on('console', m => { if (m.type() === 'log') console.log(m.text().slice(0, 120)); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__sl = { state, THREE, buildEnemy, foeVariant, mansionEnemyVariant, wearFoeFigure, castFoeFigures, updateMobAnim, foeVisualPass, FOE_AI, ROAD2_FOES, road2DressFoe, buildCastFigure, buildWorld, get enemies(){return enemies;}, get folk(){return folkFigures;}, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;}, get key(){return currentWorldKey;} };` });
});
await page.goto(BASE + '?dev=1' + Q);
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__sl && window.__sl.player && window.__sl.folk.length > 3, null, { timeout: 90000 });
await page.waitForTimeout(4000);
const res = await page.evaluate(async () => {
  const g = window.__sl; const T = g.THREE, R = g.renderer, out = {}, far = new T.Vector3(500, 0, 500), st = { hp: 100, atk: 1, xp: 0 };
  const floor = new T.Mesh(new T.PlaneGeometry(60, 30), new T.MeshStandardMaterial({ color: 0x8a8a8a })); floor.rotation.x = -Math.PI / 2; floor.position.copy(far);
  const back = new T.Mesh(new T.PlaneGeometry(60, 14), new T.MeshStandardMaterial({ color: 0xb8b8b8 })); back.position.copy(far).add(new T.Vector3(0, 7, -5));
  const key = new T.DirectionalLight(0xffffff, 1.6); key.position.copy(far).add(new T.Vector3(4, 9, 9)); key.target.position.copy(far); const am = new T.AmbientLight(0xffffff, 0.8);
  // 背丈の目盛り: 主人公の頭の高さ 2.6m の線
  const line = new T.Mesh(new T.BoxGeometry(60, 0.02, 0.02), new T.MeshBasicMaterial({ color: 0xff3030 })); line.position.copy(far).add(new T.Vector3(0, 2.6, -4.9));
  const S2 = g.scene; [floor, back, key, key.target, am, line].forEach(o => S2.add(o));
  const fog = S2.fog; S2.fog = null;
  const V = (k, x) => { const e = g.buildEnemy(far.clone(), k); if (x) x(e); return e; };
  const foe = (k, x) => V(g.foeVariant(k, Object.assign({}, st, x)));
  const old = (theme, atkType, x) => V(Object.assign({ theme, atkType, color: 0x6a7a80, speed: 1 }, st, x));
  const road = (k) => { const v = g.ROAD2_FOES[k]; return V(v, e => { if (v.scale) e.group.scale.multiplyScalar(v.scale); if (v.look) g.road2DressFoe(e, v); }); };
  const man = async (k, x) => { const e = V(g.mansionEnemyVariant(k, Object.assign({}, st, x))); for (let n = 0; n < 200 && !e.figure && e.figure !== null; n++) { g.wearFoeFigure(e); if (!e.figure) await new Promise(r => setTimeout(r, 40)); } return e; };
  const rows = {
    manor: [() => man('servant'), () => man('maid'), () => man('hound'), () => man('servant', { strongMob: true }), () => man('warden'), () => man('butler')],
    ship: [() => foe('phantomSailor'), () => foe('phantomEcho'), () => foe('drownedSailor'), () => foe('anchorDrowned'), () => foe('abyssCrawler'), () => foe('abyssMutant')],
    tower: [() => foe('gearSoldier'), () => foe('gearSprinter'), () => foe('gearGunner'), () => foe('timeEcho'), () => foe('echoTwin'), () => foe('gearSoldier', { strongMob: true }), () => foe('clockGuardian', { strongMob: true })],
    old: [() => old('drowned', 'charge'), () => old('drowned', 'fire'), () => old('drowned', 'ghost'), () => old('eel', 'charge'), () => old('stone', 'charge'), () => old('stone', 'fire'), () => old('plant', 'charge')],
    road: [() => road('roadEater'), () => road('spitBeast'), () => road('moorBeast'), () => road('beast'), () => road('bigBeast'), () => road('rockFang'), () => road('warden')],
    village: ['mirror', 'copy', 'fisher', 'foam'].map(k => () => old('village', 'charge', { villageKind: k })),
  };
  const P = g.player, home = P.position.clone(), par = P.parent;
  const shot = (name) => { const w = 1500, h = 520, c = new T.OrthographicCamera(-6.6, 6.6, 4.2, -0.38, 0.1, 60); c.position.copy(far).add(new T.Vector3(0, 0, 20)); c.updateMatrixWorld(); const s = R.getSize(new T.Vector2()); R.setSize(w, h, false); g.castFoeFigures(); R.render(S2, c); out[name] = R.domElement.toDataURL('image/jpeg', 0.9); R.setSize(s.x, s.y, false); };
  for (const [name, mk] of Object.entries(rows)) {
    const list = [];
    for (const f of mk) { try { list.push(await f()); } catch (e) { out['err_' + name] = String(e); } }
    list.forEach((e, i) => { e.group.position.set(far.x - 4.0 + i * 1.7, 0, far.z); e.basePos.copy(e.group.position); e.group.rotation.y = 0.35; g.enemies.push(e); });
    g.foeVisualPass(); for (let n = 0; n < 30; n++) list.forEach(e => g.updateMobAnim(e, 1 / 60));
    P.position.set(far.x - 5.7, 0, far.z); P.rotation.y = 0.35;
    shot(name);
    list.forEach(e => { const i = g.enemies.indexOf(e); if (i >= 0) g.enemies.splice(i, 1); S2.remove(e.group); });
  }
  g.buildWorld('tavern'); for (let n = 0; n < 100 && g.folk.filter(k => k.seen || k.age === 0).length < 5; n++) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 1500)); S2.fog = null; const live = g.folk.filter(k => { let t = k.g; while (t.parent) t = t.parent; return t === S2; });
  const keep = live.map(k => ({ g: k.g, p: k.g.position.clone(), r: k.g.rotation.y }));
  keep.forEach((k, i) => { k.g.position.set(far.x - 4.0 + i * 1.7, 0, far.z); k.g.rotation.y = 0.35; k.g.updateMatrixWorld(true); });
  [floor, back, key, key.target, am, line].forEach(o => S2.add(o)); P.position.set(far.x - 5.7, 0, far.z); shot('folk');
  keep.forEach(k => { k.g.position.copy(k.p); k.g.rotation.y = k.r; });
  P.position.copy(home); S2.fog = fog; [floor, back, key, key.target, am, line].forEach(o => S2.remove(o));
  // 酒場のその場で(椅子・卓との合い)
  const spots = { bar: [0, 21, 0, 14.5], tableA: [-5, 10, -1.2, 13.5], corner: null };
  for (const k of live) if (k.g.userData.folk === 'traveler_sit') spots.corner = [k.g.position.x, k.g.position.z, k.g.position.x - 3.6, k.g.position.z - 3.6];
  for (const [n, s] of Object.entries(spots)) if (s) { const w = 900, h = 560, c = new T.PerspectiveCamera(36, w / h, 0.1, 100); c.position.set(s[2], 2.6, s[3]); c.lookAt(s[0], 1.2, s[1]); c.updateMatrixWorld(); const z = R.getSize(new T.Vector2()); R.setSize(w, h, false); R.render(S2, c); out['tav_' + n] = R.domElement.toDataURL('image/jpeg', 0.9); R.setSize(z.x, z.y, false); }
  return out;
});
for (const [n, u] of Object.entries(res)) if (n.startsWith('err')) console.log(n, u); else fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
await browser.close();
