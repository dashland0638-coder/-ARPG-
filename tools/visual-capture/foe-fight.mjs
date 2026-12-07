/* ROAD-ENEMY-DESIGN-001: 戦闘の画面(ゲームのカメラ・iPhone 横 844×390)で、複数の敵が同時にいる時の読みやすさと予兆を撮る道具。
   ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__ff を足すだけ)。
   テストモードでシナリオの地点へ入り、配置の表と同じ作り方(buildEnemy と道の見た目の関数)で敵を数体、プレイヤーの前に出して
   交戦させる(AI・攻撃・予兆はゲームのまま)。最初の画(全体)・突進 / 射撃の溜めの瞬間・0.25 秒おきの連続 6 枚を撮る。
   変更前 / 後を同じ地点・同じ並び・同じ待ち時間で撮れる(VC_BASE で main の worktree の開発サーバーを指す)。

   使い方: node tools/visual-capture/foe-fight.mjs <出力フォルダ> [絞り込み: 名前,...]
   出力: <名前>-open.png / <名前>-tell.png / <名前>-seq<0..5>.png / fight.json(描画回数・三角形・FPS の目安) */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'foe-fight-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390, DSF = +(process.env.VC_DSF || 1);   // VC_DSF=2: 画質「高」(描画解像度 2 倍)の見え方
fs.mkdirSync(OUT, { recursive: true });

const T = (color, atkType, extra) => Object.assign({ color, atkType, hp: 9000, atk: 1, speed: atkType === 'fire' || atkType === 'kite' ? 0.8 : 2.5, xp: 0 }, extra || {});
// [名前, シナリオ, 地点, 出す敵([道の種類 | variant, 前へ, 横へ])]
const SCENES = [
  ['road-moor', 'road', 'moor', [['moorBeast', 6, -2], ['moorBeast', 7, 1.5], ['rockFang', 9, 0], ['spitBeast', 10, 3]]],
  ['road-inn', 'road', '', [['roadEater', 6, -1.5], ['roadEater', 7, 1.5], ['spitBeast', 9.5, 0]]],
  ['road-vale', 'road', 'vale', [['waterMob', 6, -1.5], ['waterMob', 6.5, 1.5], ['creeper', 9, 0], ['spitter', 10, 3]]],
  ['road-mountain', 'road', 'mountain', [['warden', 7, -1.5], ['bigBeast', 6, 2], ['beast', 8, 3.5], ['mossStone', 10, 0]]],
  ['road-guardian', 'road', 'mountain', [['guardian', 8, 0]]],
  ['road-bighorn', 'road', 'end', [['bigHorn', 10, 0]]],
  ['temple-mix', 'temple', '', [[T(0xc9a44a, 'charge', { theme: 'stone' }), 6, -2], [T(0xc9a44a, 'charge', { theme: 'stone' }), 6.5, 2], [T(0xb08a3a, 'fire', { theme: 'stone', projColor: 0xffd24a }), 10, -1], [T(0xc9a44a, 'charge', { theme: 'stone', strongMob: true, guardian: true }), 9, 2.5]]],
  ['temple-boss', 'temple', 'bossante', []],
  ['waterway-mix', 'waterway', '', [[T(0x8a5ad0, 'charge', { theme: 'eel', isElectric: true }), 6, -2], [T(0x4ac8b8, 'fire', { theme: 'eel', isElectric: true, projColor: 0x9a6ae0 }), 10, 0], [T(0x6a5ad0, 'charge', { theme: 'eel', isElectric: true, strongMob: true, guardian: true }), 8, 2.5]]],
  ['conservatory-mix', 'conservatory', '', [[T(0x4f7a3a, 'charge', { theme: 'plant' }), 6, -2], [T(0x4f7a3a, 'charge', { theme: 'plant' }), 6.5, 2], [T(0x6f9c4a, 'fire', { theme: 'plant', projColor: 0xa8ff5a }), 10, 0]]],
];
const CHAPTER = { road: 'ch1', temple: 'extra', waterway: 'extra', conservatory: 'extra' };

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const out = {};
// 会話の窓(position:fixed なので offsetParent では判定できない)が出ていれば送って閉じる
async function closeDlg(page) {
  for (let i = 0; i < 12; i++) {
    const open = await page.evaluate(() => { const d = document.getElementById('dialogue-overlay'); if (!d) return false; const cs = getComputedStyle(d); const r = d.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0; });
    if (!open) return;
    await page.mouse.click(W / 2, H - 40); await page.waitForTimeout(350);
  }
}
for (const [name, sc, wp, foes] of SCENES) {
  if (FILTER.length && !FILTER.some(f => name.includes(f))) continue;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;window.__ff = { state, THREE, buildEnemy, road2DressFoe, road2DressBigHorn, ROAD2_FOES, ROAD2_GUARDIAN_FOE, ROAD2_BIGHORN,
      groundYAt: (x,z,y)=> (typeof road2GroundAt === 'function' && currentWorldKey === 'road2' ? road2GroundAt(x,z) : null),
      get scene(){return scene;}, get renderer(){return renderer;}, get enemies(){return enemies;}, get world(){return currentWorldKey;}, get player(){return player;} };` });
  });
  try {
    await page.goto(BASE + '?dev=1');
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="current"]');
    await page.click(`#testmode-chapter-grid [data-chapter-id="${CHAPTER[sc]}"]`).catch(async () => {
      await page.locator('#testmode-chapter-grid .testmode-job-card', { hasText: CHAPTER[sc] === 'ch1' ? '第一章' : '章外' }).click();
    });
    await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
    if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
    if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__ff && window.__ff.player && window.__ff.world, null, { timeout: 90000 });
    await page.waitForTimeout(4000);
    await closeDlg(page);
    // 敵を出す(プレイヤーの向いている前へ)。他の敵は遠くのまま
    await page.evaluate((foes) => {
      const g = window.__ff, T3 = g.THREE;
      const yaw = g.state.camYaw || 0;
      const fwd = new T3.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), side = new T3.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      foes.forEach(([k, f, s]) => {
        const at = g.state.pos.clone().addScaledVector(fwd, f * 0.6).addScaledVector(side, s * 0.8);
        const gy = g.groundYAt(at.x, at.z); if (gy != null) at.y = gy;
        let en;
        if (typeof k === 'string') {
          if (k === 'guardian') en = g.buildEnemy(at, Object.assign({}, g.ROAD2_GUARDIAN_FOE));
          else if (k === 'bigHorn') { en = g.buildEnemy(at, Object.assign({}, g.ROAD2_BIGHORN)); en.group.scale.setScalar(2.1); g.road2DressBigHorn(en); en.chargeTelegraphOverride = 0.9; }
          else { const v = g.ROAD2_FOES[k]; en = g.buildEnemy(at, Object.assign({}, v, { hp: 9000 })); if (v.scale) en.group.scale.setScalar(v.scale); if (v.telegraph) en.chargeTelegraphOverride = v.telegraph; if (v.look) g.road2DressFoe(en, v); }
          en.hp = en.hpMax = 9000; en.atk = 1;
        } else en = g.buildEnemy(at, k);
        en.group.rotation.y = Math.atan2(g.state.pos.x - at.x, g.state.pos.z - at.z);
        en.triggered = true;
        g.enemies.push(en);
      });
      g.state.hp = g.state.maxHp || g.state.hp;
    }, foes);
    await page.waitForTimeout(900);
    await closeDlg(page);
    await page.screenshot({ path: `${OUT}/${name}-open.png` });
    // 予兆(突進の溜め・射撃の溜め)の瞬間
    let tell = false;
    for (let i = 0; i < 60 && !tell; i++) {
      tell = await page.evaluate(() => (window.__ff.enemies || []).some(e => e && !e.dead && e.hp > 0 && (e.chargeState === 'telegraph' || e.fireCharging || e.bossTelegraph)));
      if (tell) { await page.waitForTimeout(180); await page.screenshot({ path: `${OUT}/${name}-tell.png` }); }
      else await page.waitForTimeout(100);
      await page.evaluate(() => { const s = window.__ff.state; s.hp = s.maxHp || s.hp; });
    }
    for (let i = 0; i < 6; i++) {
      await page.screenshot({ path: `${OUT}/${name}-seq${i}.png` });
      await page.waitForTimeout(250);
    }
    const m = await page.evaluate(async () => {
      const g = window.__ff, r = g.renderer;
      let frames = 0; const t0 = performance.now();
      await new Promise(res => { const f = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      return { world: g.world, calls: r.info.render.calls, tris: r.info.render.triangles, programs: (r.info.programs || []).length, geos: r.info.memory.geometries, fpsHeadless: +(frames / 2).toFixed(1), enemies: (g.enemies || []).filter(e => e && !e.dead).length };
    });
    out[name] = { ...m, tell, errors: errors.slice(0, 5) };
    console.log(name, JSON.stringify(out[name]));
  } catch (e) {
    out[name] = { failed: String(e).slice(0, 300), errors: errors.slice(0, 5) };
    console.log(name, 'FAILED', String(e).slice(0, 200));
  }
  await page.close();
}
fs.writeFileSync(`${OUT}/fight.json`, JSON.stringify(out, null, 1));
await browser.close();
