/* ROAD-ENEMY-DESIGN-001: 敵・ボスの造形を種類ごとに並べて撮る道具(ゲームのコードは変えない。連結スクリプトの末尾に参照用の window.__fs を足すだけ)。
   テストモードの訓練場(明るく平らな床・ゲームの光のまま)で、敵を作る関数(buildEnemy / buildBoss と道の見た目の関数)を
   そのまま呼んで 1 体ずつ置き、正面・斜め前・側面・背面の 4 方向と、白地に黒のシルエット(斜め前・側面)を撮る。
   シナリオに入らずに作るので、視界の仕組み(見えない敵を薄くする・別の階を隠す)に左右されない。変更前 / 後を同じ条件で撮れる
   (VC_BASE で別の開発サーバー = main の worktree を指せる)。

   使い方(開発サーバーを先に起動: npx vite --port 5173 --strictPort):
     node tools/visual-capture/foe-studio.mjs <出力フォルダ> [絞り込み: 名前,...]
   出力:
     <名前>-views.png      4 方向(2×2、各 422×195。844×390 の 1 枚)
     <名前>-sil.png        シルエット(斜め前・側面)
     foes.json             名前・部品の数・三角形の数(輪郭線・透視の殻を含む)・描画の数・素材の数・当たりの半径 */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'foe-studio-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });

// 敵の一覧。variant は配置の表(07-ai-combat.js / 14-dungeon-road2.js)の見た目に関わる値だけを写す(数値は撮影に関係しない)
const T = (color, atkType, extra) => Object.assign({ color, atkType, hp: 100, atk: 1, speed: 0, xp: 0 }, extra || {});
const SPECS = [
  // 道(第一章)
  { name: 'road-roadEater', road: 'roadEater' },
  { name: 'road-moorBeast', road: 'moorBeast' },
  { name: 'road-rockFang', road: 'rockFang' },
  { name: 'road-spitBeast', road: 'spitBeast' },
  { name: 'road-beast', road: 'beast' },
  { name: 'road-bigBeast', road: 'bigBeast' },
  { name: 'road-spitter', road: 'spitter' },
  { name: 'road-waterMob', road: 'waterMob' },
  { name: 'road-creeper', road: 'creeper' },
  { name: 'road-greatEel', road: 'greatEel' },
  { name: 'road-warden', road: 'warden' },
  { name: 'road-mossStone', road: 'mossStone' },
  { name: 'road-guardian', road: 'guardian' },
  { name: 'road-bigHorn', road: 'bigHorn' },
  // 神殿(章外)
  { name: 'temple-charge', v: T(0xc9a44a, 'charge', { theme: 'stone' }) },
  { name: 'temple-fire', v: T(0xb08a3a, 'fire', { theme: 'stone', projColor: 0xffd24a }) },
  { name: 'temple-jumper', v: T(0xd0a850, 'jumper', { theme: 'stone' }) },
  { name: 'temple-strong', v: T(0xd0a850, 'charge', { theme: 'stone', strongMob: true }) },
  { name: 'temple-guard', v: T(0xc9a44a, 'charge', { theme: 'stone', strongMob: true, guardian: true }) },
  // 水路(章外)
  { name: 'waterway-charge', v: T(0x8a5ad0, 'charge', { theme: 'eel', isElectric: true }) },
  { name: 'waterway-fire', v: T(0x4ac8b8, 'fire', { theme: 'eel', isElectric: true, projColor: 0x9a6ae0 }) },
  { name: 'waterway-kite', v: T(0x4ac8b8, 'kite', { theme: 'eel', isElectric: true, projColor: 0x9a6ae0 }) },
  { name: 'waterway-guard', v: T(0x6a5ad0, 'charge', { theme: 'eel', isElectric: true, strongMob: true, guardian: true }) },
  // 温室(章外)
  { name: 'conservatory-charge', v: T(0x4f7a3a, 'charge', { theme: 'plant' }) },
  { name: 'conservatory-fire', v: T(0x6f9c4a, 'fire', { theme: 'plant', projColor: 0xa8ff5a }) },
  { name: 'conservatory-turret', v: T(0x7a8a72, 'turret', { theme: 'plant', projColor: 0xa8c88a }) },
  { name: 'conservatory-midboss', v: T(0x8a9c3a, 'charge', { theme: 'plant', strongMob: true, guardian: true, midbossName: '実験体' }) },
  // 森の洋館(第一章①)
  { name: 'mansion-servant', mansion: 'servant' },
  { name: 'mansion-maid', mansion: 'maid' },
  { name: 'mansion-hound', mansion: 'hound' },
  { name: 'mansion-warden', mansion: 'warden' },
  { name: 'mansion-butler', mansion: 'butler' },
  // 訓練場・Arena の既定の獣
  { name: 'arena-charge', v: T(0x8a3a3a, 'charge') },
  // ボス
  { name: 'boss-templeGuardian', boss: { key: 'templeGuardian', bodyColor: 0xc9a44a, emissive: 0x8a6a1a, eyeColor: 0xfff0a0, auraColor: 0xffd24a } },
  { name: 'boss-waterwayTurtle', boss: { key: 'waterwayTurtle', solidR: 3.2, bodyColor: 0x1a4a3a, emissive: 0x2a6a8a, eyeColor: 0xf0e050, auraColor: 0x9a6ae0 } },
  { name: 'boss-conservatoryBloom', boss: { key: 'conservatoryBloom', solidR: 3.6, bodyColor: 0x7a2f4a, emissive: 0xa8ff5a, eyeColor: 0xd8ff6a, auraColor: 0x9ad86a } },
  { name: 'boss-towerWarden', boss: { key: 'towerWarden', bodyColor: 0x6a5a3a, emissive: 0x3a2a10, eyeColor: 0xffd27a, auraColor: 0xffb84a } },
  { name: 'boss-mansionBoss', boss: {} },
];

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  const body = await r.text();
  await route.fulfill({ response: r, body: body + `\n;window.__fs = { state, THREE, buildEnemy, buildBoss,
    road2DressFoe, road2DressBigHorn, ROAD2_FOES, ROAD2_GUARDIAN_FOE, ROAD2_BIGHORN, mansionEnemyVariant,
    applyFoeVisual: (g)=> applyFoeVisual(g, (x,y,z)=> new THREE.Vector3(x,y,z)),
    get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;} };` });
});
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__fs && window.__fs.player, null, { timeout: 90000 });
await page.waitForTimeout(3000);

const list = {};
for (const S of SPECS) {
  if (FILTER.length && !FILTER.some(f => S.name.includes(f))) continue;
  const res = await page.evaluate(async (S) => {
    const g = window.__fs, T3 = g.THREE;
    const at = new T3.Vector3(g.state.pos.x + 6, g.state.pos.y, g.state.pos.z + 6);
    let en;
    if (S.boss) {
      en = g.buildBoss(at.clone(), S.boss);
      if (en.group.parent !== g.scene) g.scene.add(en.group);
    } else if (S.road) {
      // 道の作り方のまま(road2SpawnWave / road2WakeGuardian / road2StartFinale と同じ順)
      if (S.road === 'guardian') en = g.buildEnemy(at.clone(), Object.assign({}, g.ROAD2_GUARDIAN_FOE));
      else if (S.road === 'bigHorn') {
        en = g.buildEnemy(at.clone(), Object.assign({}, g.ROAD2_BIGHORN));
        en.group.scale.setScalar(2.1);
        g.road2DressBigHorn(en);
      } else {
        const v = g.ROAD2_FOES[S.road];
        en = g.buildEnemy(at.clone(), Object.assign({}, v));
        if (v.scale) en.group.scale.setScalar(v.scale);
        if (v.look) g.road2DressFoe(en, v);
      }
    } else if (S.mansion) {
      en = g.buildEnemy(at.clone(), g.mansionEnemyVariant(S.mansion, { hp: 100, atk: 1, xp: 0 }));
    } else {
      en = g.buildEnemy(at.clone(), S.v);
    }
    const grp = en.group;
    g.applyFoeVisual(grp);
    // 敵の手足の待機の姿勢(歩かない)。毎フレームの動きは enemies に入れないので走らない
    grp.updateMatrixWorld(true);
    let meshes = 0, tris = 0, draws = 0; const mats = new Set();
    grp.traverse(o => { if (o.isMesh) { meshes++; const G = o.geometry; tris += (G.index ? G.index.count : G.attributes.position.count) / 3; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); if (o.visible && !o.userData.isXray) draws++; } });
    const box = new T3.Box3();
    grp.traverse(o => { if (o.isMesh && o.visible && !o.userData.isOutline && !o.userData.isXray) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const c = box.getCenter(new T3.Vector3()), s = box.getSize(new T3.Vector3());
    const r = Math.max(0.6, Math.max(s.x, s.y, s.z) * 0.62);
    if (g.player) g.player.visible = false;
    const shot = (yawOff, sil) => {
      const cam = new T3.PerspectiveCamera(32, 422 / 195, 0.05, 300);
      const d = r / Math.tan(32 * Math.PI / 360) * 1.15;
      const yaw = grp.rotation.y + yawOff;
      cam.position.set(c.x + Math.sin(yaw) * d, c.y + r * 0.42, c.z + Math.cos(yaw) * d);
      cam.lookAt(c);
      cam.updateMatrixWorld();
      const R = g.renderer;
      const size = R.getSize(new T3.Vector2());
      R.setSize(422, 195, false);
      let restore = null;
      if (sil) {
        const hidden = [];
        g.scene.children.forEach(o => { if (o !== grp && o.visible && !o.isLight) { o.visible = false; hidden.push(o); } });
        const bg = g.scene.background, fog = g.scene.fog;
        g.scene.background = new T3.Color(0xffffff); g.scene.fog = null;
        const black = new T3.MeshBasicMaterial({ color: 0x000000 });
        g.scene.overrideMaterial = black;
        const shells = []; grp.traverse(o => { if ((o.userData.isOutline || o.userData.isXray) && o.visible) { o.visible = false; shells.push(o); } });
        restore = () => { hidden.forEach(o => o.visible = true); shells.forEach(o => o.visible = true); g.scene.background = bg; g.scene.fog = fog; g.scene.overrideMaterial = null; };
      }
      R.render(g.scene, cam);
      const url = R.domElement.toDataURL('image/png');
      if (restore) restore();
      R.setSize(size.x, size.y, false);
      return url;
    };
    const views = [shot(0, false), shot(0.75, false), shot(Math.PI / 2, false), shot(Math.PI, false)];
    const sils = [shot(0.75, true), shot(Math.PI / 2, true)];
    const info = { meshes, tris: Math.round(tris), draws, mats: mats.size, hitRadius: +(en.hitRadius || 0).toFixed(3), size: [s.x, s.y, s.z].map(v => +v.toFixed(2)) };
    if (grp.parent) grp.parent.remove(grp);
    return { views, sils, info };
  }, S);
  const save = (u, f) => fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
  res.views.forEach((u, i) => save(u, `${OUT}/${S.name}-v${i}.png`));
  res.sils.forEach((u, i) => save(u, `${OUT}/${S.name}-s${i}.png`));
  list[S.name] = res.info;
  console.log(S.name, JSON.stringify(res.info));
}
list.__errors = errors.slice(0, 10);
fs.writeFileSync(`${OUT}/foes.json`, JSON.stringify(list, null, 1));
await browser.close();
