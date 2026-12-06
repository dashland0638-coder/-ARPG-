/* ENEMY-VISUAL-UNIFY-001: 敵・ボスの寄りの画を撮る道具。ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__vc を足すだけ)。
   テストモードで各シナリオの開始地点(と指定の地点)に入り、シーンにいる敵を種類ごとに 1 体ずつ、
   ゲームの光のまま斜め前から寄りで描く(撮影用のカメラで 1 回描くだけ。ゲームのカメラ・AI は触らない)。
   敵は描く間だけプレイヤーの立つ所の少し先へ決まった向きで置く(歩き回る位置・近くの灯りで変更前 / 後がずれないように)。
   変更前 / 後を同じ入口・同じ待ち時間・同じ向きで撮る(VC_BASE で別の開発サーバー = main の worktree を指せる)。

   使い方(開発サーバーを先に起動: npx vite --port 5173 --strictPort):
     node tools/visual-capture/enemies.mjs <出力フォルダ> [絞り込み: シナリオkey[:地点id],...]
   出力:
     <シナリオ>-<地点>-<番号>-<種類>.png   敵の寄り(844×390)
     enemies.json                          撮った敵の一覧(種類・ボスか・部品の数・三角形の数(輪郭線・透視の殻を含む)・素材の数・置き換えの数)と描画の数 */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'visual-enemies-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390;
const WAIT = +(process.env.VC_WAIT || 5000);
const PER = +(process.env.VC_PER || 4);   // 1 地点で撮る種類の数
fs.mkdirSync(OUT, { recursive: true });

const SHOTS = [
  ['training', ''],
  ['mansion', ''], ['mansion', 'bossante'],
  ['duskvillage', 'plaza'], ['duskvillage', 'sluice'], ['duskvillage', 'bossgate'],
  ['ghostship', 'mess'], ['ghostship', 'bosshold'],
  ['clocktower', ''], ['clocktower', 'f3shaft'], ['clocktower', 'bossante'],
  ['road', 'moor'], ['road', 'mountain'],
  ['temple', ''], ['temple', 'bossante'],
  ['waterway', ''], ['waterway', 'bossdoor'],
  ['conservatory', ''], ['conservatory', 'bossdoor'],
];
const CHAPTER = { mansion: 'ch1', duskvillage: 'ch1', ghostship: 'ch1', clocktower: 'ch1', road: 'ch1', temple: 'extra', waterway: 'extra', conservatory: 'extra' };

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const list = {};
for (const [sc, wp] of SHOTS) {
  const id = sc + (wp ? ':' + wp : '');
  if (FILTER.length && !FILTER.some(f => f === sc || f === id)) continue;
  const tag = `${sc}-${wp || 'start'}`;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get enemies(){return enemies;}, get world(){return currentWorldKey;} };` });
  });
  try {
    await page.goto(BASE + '?dev=1');
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="current"]');
    if (sc !== 'training') {
      await page.click(`#testmode-chapter-grid [data-chapter-id="${CHAPTER[sc]}"]`).catch(async () => {
        await page.locator('#testmode-chapter-grid .testmode-job-card', { hasText: CHAPTER[sc] === 'ch1' ? '第一章' : '章外' }).click();
      });
      await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
      if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
      if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    } else {
      await page.click('.class-card[data-key="warrior"]');
    }
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.world, null, { timeout: 90000 });
    await page.waitForTimeout(WAIT);
    // 敵を種類ごとに選ぶ(近い順。ボスは必ず)
    const picks = await page.evaluate((PER) => {
      const g = window.__vc, seen = new Set(), out = [];
      const es = (g.enemies || []).map((e, i) => ({ e, i })).filter(({ e }) => e && e.group && e.group.visible !== false && e.hp > 0);
      es.sort((a, b) => (b.e.isBoss ? 1 : 0) - (a.e.isBoss ? 1 : 0) || a.e.group.position.distanceTo(g.state.pos) - b.e.group.position.distanceTo(g.state.pos));
      for (const { e, i } of es) {
        const M = e.mob || {};
        const kind = (e.isBoss ? 'boss' : String(M.theme || 'mob') + (M.mansionKind ? '_' + M.mansionKind : '')) + '_' + ((e.baseColor >>> 0) || 0).toString(16);
        if (seen.has(kind)) continue;
        seen.add(kind);
        let meshes = 0, tris = 0; const mats = new Set();
        e.group.traverse(o => { if (o.isMesh) { meshes++; const G = o.geometry; tris += (G.index ? G.index.count : G.attributes.position.count) / 3; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); } });
        out.push({ i, kind, boss: !!e.isBoss, meshes, tris: Math.round(tris), mats: mats.size, foeVisual: e.group.userData.foeVisual || null });
        if (out.length >= PER) break;
      }
      return out;
    }, PER);
    for (let n = 0; n < picks.length; n++) {
      const p = picks[n];
      const url = await page.evaluate(async (idx) => {
        const g = window.__vc, T = g.THREE, e = g.enemies[idx];
        // 変更前 / 後で同じ条件にする: プレイヤーの立つ所(床の高さ)から少し先へ、決まった向きで置いてから描く。
        // 視界の仕組み(見えない敵を薄くする・別の階を隠す)が置いた所で更新されるまで 0.6 秒、毎フレーム同じ所へ置き直す
        const keep = { p: e.group.position.clone(), r: e.group.rotation.y };
        const place = () => {
          e.group.position.set(g.state.pos.x + 2.5, e.isBoss ? keep.p.y : g.state.pos.y, g.state.pos.z + 2.5);
          e.group.rotation.y = Math.PI * 1.25;
          e.group.updateMatrixWorld(true);
        };
        const t0 = performance.now();
        await new Promise(res => { const f = () => { place(); if (performance.now() - t0 < 600) requestAnimationFrame(f); else res(); }; f(); });
        place();
        const box = new T.Box3().setFromObject(e.group);
        const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3());
        const r = Math.max(0.6, Math.max(s.x, s.y, s.z) * 0.6);
        const yaw = e.group.rotation.y + 0.6;   // 斜め前
        const cam = new T.PerspectiveCamera(35, 844 / 390, 0.05, 200);
        const d = r / Math.tan(35 * Math.PI / 360) * 1.25;
        cam.position.set(c.x + Math.sin(yaw) * d, c.y + r * 0.55, c.z + Math.cos(yaw) * d);
        cam.lookAt(c);
        cam.updateMatrixWorld();
        g.renderer.render(g.scene, cam);
        const url = g.renderer.domElement.toDataURL('image/png');
        e.group.position.copy(keep.p); e.group.rotation.y = keep.r;
        return url;
      }, p.i);
      const file = `${OUT}/${tag}-${n}-${p.kind}.png`;
      fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    }
    const calls = await page.evaluate(() => window.__vc.renderer.info.render.calls);
    list[tag] = { picks, calls, errors: errors.slice(0, 5) };
    console.log(tag, JSON.stringify(list[tag]));
  } catch (e) {
    list[tag] = { failed: String(e).slice(0, 300), errors: errors.slice(0, 5) };
    console.log(tag, 'FAILED', String(e).slice(0, 200));
  }
  await page.close();
}
fs.writeFileSync(`${OUT}/enemies.json`, JSON.stringify(list, null, 1));
await browser.close();
