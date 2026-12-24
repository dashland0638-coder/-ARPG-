/* GAME-VISUAL-REBUILD-001: 全ロケーションを実際のゲーム画面(ゲームのカメラ、iPhone 横 844×390)で撮る道具。
   ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__vc を足すだけ。capture.mjs と同じ作法)。
   テストモードの「チャプター → シナリオ → 開始地点」を選んで本編と同じ launchScenario() で入り、
   着いてから数秒待ってゲームのカメラのまま撮る。カメラの向きを 4 方向に回した画も撮る(見え方の欠落の確認)。

   使い方(開発サーバーを先に起動: npx vite --port 5173 --strictPort):
     node tools/visual-capture/locations.mjs <出力フォルダ> [絞り込み: シナリオkey[:地点id],...]
   出力:
     <シナリオ>-<地点>-cam<0..3>.png   ゲームのカメラ(cam0 = 着いた時の向き、以降 90° ずつ)
     <シナリオ>-<地点>-fight.png       敵の近くでの戦闘(攻撃の途中)。敵がいない地点は撮らない
     metrics.json                       地点ごとの描画回数・三角形・ジオメトリ・テクスチャ・点光源の数・FPS の目安 */
import { SWITCH, become, card } from './wanderer.mjs';
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'visual-locations-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390;
const DSF = +(process.env.VC_DSF || 1), NEAR = !!process.env.VC_NEAR;   // VC_NEAR=1: 主人公へ寄った絵(前・後ろ)も撮る。VC_QUERY='?dev=1&body=sheet&costume=next' で比較用の姿
const WAIT = +(process.env.VC_WAIT || 5000);
fs.mkdirSync(OUT, { recursive: true });

const SHOTS = [
  ['training', ''], ['tavern', ''],
  ['mansion', ''], ['mansion', 'bossante'],
  ['duskvillage', ''], ['duskvillage', 'plaza'], ['duskvillage', 'market'], ['duskvillage', 'sluice'], ['duskvillage', 'bossgate'],
  ['ghostship', ''], ['ghostship', 'mess'], ['ghostship', 'cabin'], ['ghostship', 'bosshold'],
  ['clocktower', ''], ['clocktower', 'f2shop'], ['clocktower', 'f3shaft'], ['clocktower', 'f5bell'], ['clocktower', 'bossante'],
  ['road', ''], ['road', 'moor'], ['road', 'vale'], ['road', 'mountain'], ['road', 'end'],
  ['temple', ''], ['temple', 'bossante'],
  ['waterway', ''], ['waterway', 'bossdoor'],
  ['conservatory', ''], ['conservatory', 'bossdoor'],
];
const CHAPTER = { mansion: 'ch1', duskvillage: 'ch1', ghostship: 'ch1', clocktower: 'ch1', road: 'ch1', temple: 'extra', waterway: 'extra', conservatory: 'extra' };

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const metrics = {};
for (const [sc, wp] of SHOTS) {
  const id = sc + (wp ? ':' + wp : '');
  if (FILTER.length && !FILTER.some(f => f === sc || f === id || (f === sc + ':' && !wp))) continue;
  const tag = `${sc}-${wp || 'start'}`;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: body + SWITCH + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get enemies(){return enemies;}, armWeaponNow, attackInputDown, attackInputUp, returnToTownNow, get world(){return currentWorldKey;} };` });
  });
  try {
    await page.goto(BASE + (process.env.VC_QUERY || '?dev=1'));
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
    await page.click('#open-testmode-btn');
    await page.click(`#testmode-rules-grid [data-test-rules="${process.env.VC_JOB ? 'legacy' : 'current'}"]`);   // VC_JOB=1: VC_CLASS の上位職(旧成長のルール)
    if (sc !== 'training' && sc !== 'tavern') {
      await page.click(`#testmode-chapter-grid [data-chapter-id="${CHAPTER[sc]}"]`).catch(async () => {
        await page.locator('#testmode-chapter-grid .testmode-job-card', { hasText: CHAPTER[sc] === 'ch1' ? '第一章' : '章外' }).click();
      });
      await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
      if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
      // 第一章以外は顔ぶれの既定が無いので職を選ぶ(第一章は presetChapter1Cast が選ぶ)
      if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    } else {
      await page.click('.class-card[data-key="warrior"]');
    }
    if (process.env.VC_CLASS) await page.click(`.class-card[data-key="${card(process.env.VC_CLASS)}"]`);
    if (process.env.VC_JOB) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');   // 第一章の決まった主人公の代わりに、この職で入る
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.world, null, { timeout: 90000 });
    await become(page, process.env.VC_CLASS);
    // 酒場: テストモードから直接は入れないので、訓練場から本編と同じ帰還の処理で戻る
    if (sc === 'tavern') { await page.waitForTimeout(1500); await page.evaluate(() => window.__vc.returnToTownNow(false)); }
    await page.waitForTimeout(WAIT);
    // 会話・字幕が出ていれば閉じる(撮影の邪魔をしない範囲で)
    for (let i = 0; i < 6; i++) {
      const open = await page.evaluate(() => { const d = document.getElementById('dialogue-overlay'); return !!(d && getComputedStyle(d).display !== 'none' && d.offsetParent); });
      if (!open) break;
      await page.mouse.click(W / 2, H - 40); await page.waitForTimeout(500);
    }
    await page.waitForTimeout(800);
    const yaw0 = await page.evaluate(() => window.__vc.state.camYaw);
    for (let k = 0; k < (NEAR ? 1 : 4); k++) {
      await page.evaluate(y => { window.__vc.state.camYaw = y; }, yaw0 + k * Math.PI / 2);
      await page.waitForTimeout(k === 0 ? 300 : 1400);
      await page.screenshot({ path: `${OUT}/${tag}-cam${k}.png` });
    }
    await page.evaluate(y => { window.__vc.state.camYaw = y; }, yaw0);
    await page.waitForTimeout(1200);
    if (NEAR) for (const [n, az] of [['front', 0.6], ['back', 2.7]]) {
      const url = await page.evaluate(az => {
        const g = window.__vc, T = g.THREE, p = g.player.position, a = g.player.rotation.y + az, c = new T.PerspectiveCamera(30, 844 / 390, 0.1, 300);
        c.layers.mask = g.camera.layers.mask;
        c.position.set(p.x + Math.sin(a) * 5.6, p.y + 2.1, p.z + Math.cos(a) * 5.6); c.lookAt(p.x, p.y + 1.5, p.z); c.updateMatrixWorld(true);
        g.renderer.render(g.scene, c); return g.renderer.domElement.toDataURL('image/png');
      }, az);
      fs.writeFileSync(`${OUT}/${tag}-near-${n}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
    const m = await page.evaluate(async () => {
      const g = window.__vc, r = g.renderer;
      let frames = 0; const t0 = performance.now();
      await new Promise(res => { const f = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      let pts = 0, spots = 0, meshes = 0, vis = 0;
      g.scene.traverse(o => { if (o.isPointLight) pts++; if (o.isSpotLight) spots++; if (o.isMesh) { meshes++; if (o.visible) vis++; } });
      return { world: g.world, calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures, programs: (r.info.programs || []).length, pointLights: pts, spotLights: spots, meshes, visibleMeshes: vis, fpsHeadless: +(frames / 2).toFixed(1), pos: [g.state.pos.x, g.state.pos.y, g.state.pos.z].map(v => +v.toFixed(1)), exposure: r.toneMappingExposure, pixelRatio: r.getPixelRatio() };
    });
    // 戦闘: 一番近い敵へ寄って攻撃
    const fought = await page.evaluate(() => {
      const g = window.__vc; const es = (g.enemies || []).filter(e => e && e.hp > 0 && e.group && e.group.visible !== false);
      if (!es.length) return false;
      let best = null, bd = 1e9;
      for (const e of es) { const p = e.group.position; const d = p.distanceTo(g.state.pos); if (d < bd && Math.abs(p.y - g.state.pos.y) < 2) { bd = d; best = e; } }
      if (!best || bd > 40) return false;
      const p = best.group.position; const dx = g.state.pos.x - p.x, dz = g.state.pos.z - p.z; const l = Math.hypot(dx, dz) || 1;
      g.state.pos.set(p.x + dx / l * 3, g.state.pos.y, p.z + dz / l * 3);
      g.state.facing = Math.atan2(-dx, -dz);
      return true;
    });
    if (fought) {
      await page.waitForTimeout(1500);
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.__vc.attackInputDown()); await page.waitForTimeout(110);
        await page.evaluate(() => window.__vc.attackInputUp()); await page.waitForTimeout(i === 1 ? 70 : 220);
        if (i === 1) await page.screenshot({ path: `${OUT}/${tag}-fight.png` });
      }
    }
    metrics[tag] = { ...m, fought, errors: errors.slice(0, 5) };
    console.log(tag, JSON.stringify(metrics[tag]));
  } catch (e) {
    metrics[tag] = { failed: String(e).slice(0, 300), errors: errors.slice(0, 5) };
    console.log(tag, 'FAILED', String(e).slice(0, 200));
    await page.screenshot({ path: `${OUT}/${tag}-FAILED.png` }).catch(() => {});
  }
  await page.close();
}
fs.writeFileSync(`${OUT}/metrics.json`, JSON.stringify(metrics, null, 1));
await browser.close();
