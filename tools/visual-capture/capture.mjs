/* VISUAL-REBUILD-001: 自キャラクターの見た目を、実際のゲーム画面から同じ条件で撮る道具。
   ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__vc を足すだけ。tests/*.spec.js と同じ作法)。
   光の条件(day / morning / dusk / night / dungeon)はこのスクリプトの中だけで一時的に差し替える。

   使い方(開発サーバーを先に起動: npx vite --port 5173 --strictPort):
     node tools/visual-capture/capture.mjs <出力フォルダ> [職 warrior|mage|archer|rogue] [上位職 0|1]
   出力:
     <職>-field-gamecam.png / -combat-stance-gamecam.png / -combat-attack-gamecam.png   ゲームのカメラ(844×390)
     <職>-body-<光>-<向き>.png   全身(正面 front / 45° q45 / 側面 side / 背面 back)
     <職>-mid-<光>-<向き>.png    腰から上(素材の見分け)
     <職>-low-<光>-<向き>.png    腰から下(布・革の見分け)
     <職>-night-gamecam.png / -dungeon-gamecam.png   暗い場面のゲームのカメラ
     <職>-head-<光>-<向き>.png   顔の寄り
     <職>-metrics.json            描画回数・三角形・メッシュ数
   一覧画像(レポートの jpg)は tools/visual-capture/montage.sh で作る(ImageMagick)。
   ブラウザ: このコンテナは /opt/pw-browsers/chromium(VC_CHROME で変えられる)。 */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'visual-capture-out';
const KEY = process.argv[3] || 'warrior';
const UPPER = process.argv[4] === '1';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390;
fs.mkdirSync(OUT, { recursive: true });

const LIGHTS = {
  day:     { sky: 0x9ab8d0, sun: 0xfff0d0, sunI: 0.95, hemi: 0.52, hemiSky: 0xcfe0ee, hemiGnd: 0x4a5a3a, rim: 0xffd9a0, rimI: 0.16, exp: 0.96 }, // WORLD_MOOD.road2
  morning: { sky: 0xd8a8a0, sun: 0xffb98a, sunI: 0.80, hemi: 0.40, hemiSky: 0xe0b8c8, hemiGnd: 0x3a2e30, rim: 0xffc890, rimI: 0.30, exp: 0.90 }, // 撮影用の仮の朝焼け
  dusk:    { sky: 0x2a1a28, sun: 0xff9a5a, sunI: 0.50, hemi: 0.30, hemiSky: 0x8a5a6a, hemiGnd: 0x1a1018, rim: 0xff8a4a, rimI: 0.22, exp: 0.78 }, // WORLD_MOOD.duskvillage
  night:   { sky: 0x0b0e14, sun: 0x8fa0d8, sunI: 0.30, hemi: 0.24, hemiSky: 0x5a6a98, hemiGnd: 0x0c0c14, rim: 0x6a7ad0, rimI: 0.20, exp: 0.76 }, // mansion の空と縁取り + 月光
  dungeon: { sky: 0x050b10, sun: 0x9fd4e0, sunI: 0.34, hemi: 0.22, hemiSky: 0x4f7a92, hemiGnd: 0x081014, rim: 0x9a6ae0, rimI: 0.30, exp: 0.72 }, // WORLD_MOOD.waterway
};
const VIEWS = { front: 0, q45: Math.PI / 4, side: Math.PI / 2, back: Math.PI };

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  const body = await r.text();
  await route.fulfill({ response: r, body: body + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;}, get P(){return playerMixerParts;}, get sun(){return sunLight;}, get hemi(){return hemiLight;}, get rim(){return rimLight;}, armWeaponNow, attackInputDown, attackInputUp };` });
});
await page.goto(BASE + '?dev=1' + (process.env.VC_QUERY || ''));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click(`.class-card[data-key="${KEY}"]`);
if (UPPER) {
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
}
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
await page.waitForTimeout(4000);
const tag = KEY + (UPPER ? '-upper' : '');

// ゲームのカメラ: 通常 → 戦闘待機 → 攻撃の途中
await page.screenshot({ path: `${OUT}/${tag}-field-gamecam.png` });
await page.evaluate(() => { const g = window.__vc; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/${tag}-combat-stance-gamecam.png` });
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => window.__vc.attackInputDown());
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__vc.attackInputUp());
  await page.waitForTimeout(i === 1 ? 60 : 200);
  if (i === 1) await page.screenshot({ path: `${OUT}/${tag}-combat-attack-gamecam.png` });
}
await page.waitForTimeout(1500);

// 造形の確認: 光 × 向き × (全身 / 顔)
for (const mode of ['body', 'mid', 'low', 'head']) {
  for (const [ln, L] of Object.entries(LIGHTS)) {
    for (const [vn, yaw] of Object.entries(VIEWS)) {
      const url = await page.evaluate(([L, yaw, mode, W, H]) => {
        const g = window.__vc, T = g.THREE;
        g.scene.background = new T.Color(L.sky);
        g.sun.color.setHex(L.sun); g.sun.intensity = L.sunI;
        g.hemi.color.setHex(L.hemiSky); g.hemi.groundColor.setHex(L.hemiGnd); g.hemi.intensity = L.hemi;
        g.rim.color.setHex(L.rim); g.rim.intensity = L.rimI;
        g.renderer.toneMappingExposure = L.exp;
        g.player.updateMatrixWorld(true);
        // プレイヤー以外の X 線の殻(敵・人形の「壁越しの輪郭」、addXrayShell)を、この描画の間だけ隠す。
        // 寄りのカメラはプレイヤーの後ろの人形を写し、その殻がプレイヤー越しに見えて、造形の確認を汚すため
        const hidden = [];
        g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) {
          let mine = false; for (let p = o; p; p = p.parent) if (p === g.player) mine = true;
          if (!mine) { o.visible = false; hidden.push(o); } } });
        const root = g.P.waist.parent;
        const bb = new T.Box3();
        root.traverse(o => { if (o.isMesh && !o.userData.isOutline && !o.userData.isXray && o.visible) {
          let inWeapon = false; for (let p = o; p; p = p.parent) if (p === g.P.weapon || p === g.P.offhandWeapon) inWeapon = true;
          if (!inWeapon) bb.expandByObject(o); } });
        const h = bb.max.y - bb.min.y;
        const c = new T.Vector3(g.player.position.x, (bb.min.y + bb.max.y) / 2, g.player.position.z);
        if (mode === 'head') g.P.headLookPivot.getWorldPosition(c), c.y += h * 0.06;
        if (mode === 'mid') c.y = bb.min.y + h * 0.58;
        if (mode === 'low') c.y = bb.min.y + h * 0.24;
        const a = g.player.rotation.y + yaw, d = mode === 'head' ? h * 0.62 : (mode === 'mid' || mode === 'low' ? h * 1.25 : h * 2.5);
        const cam = new T.PerspectiveCamera(28, W / H, 0.05, 100);
        cam.position.set(c.x + Math.sin(a) * d, c.y + h * (mode === 'head' ? 0.03 : 0.16), c.z + Math.cos(a) * d);
        cam.lookAt(c);
        g.renderer.render(g.scene, cam);
        const png = g.renderer.domElement.toDataURL('image/png');
        hidden.forEach(o => { o.visible = true; });
        return png;
      }, [L, yaw, mode, W, H]);
      fs.writeFileSync(`${OUT}/${tag}-${mode}-${ln}-${vn}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
  }
}

// 暗い場面のゲームのカメラ(シルエットが背景に沈まないかの確認)。光だけを差し替え、ゲームの描画のまま撮る
for (const ln of ['night', 'dungeon']) {
  await page.evaluate((L) => { const g = window.__vc, T = g.THREE;
    g.scene.background = new T.Color(L.sky); g.sun.color.setHex(L.sun); g.sun.intensity = L.sunI;
    g.hemi.color.setHex(L.hemiSky); g.hemi.groundColor.setHex(L.hemiGnd); g.hemi.intensity = L.hemi;
    g.rim.color.setHex(L.rim); g.rim.intensity = L.rimI; g.renderer.toneMappingExposure = L.exp; }, LIGHTS[ln]);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-${ln}-gamecam.png` });
}

/* 計測: sceneDrawCalls / sceneTriangles は最後に描いたフレーム(上の暗い場面のゲームのカメラ)の renderer.info */
const metrics = await page.evaluate(() => {
  const g = window.__vc; let meshes = 0, body = 0, tris = 0; const mats = new Set();
  g.player.traverseVisible(o => { if (!o.isMesh) return; meshes++; const geo = o.geometry;
    tris += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    if (!o.userData.isOutline && !o.userData.isXray) { body++; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); } });
  return { visibleMeshesInclOutline: meshes, bodyMeshes: body, triangles: Math.round(tris), bodyMaterials: mats.size,
    sceneDrawCalls: g.renderer.info.render.calls, sceneTriangles: g.renderer.info.render.triangles };
});
fs.writeFileSync(`${OUT}/${tag}-metrics.json`, JSON.stringify({ key: tag, ...metrics, errors }, null, 2));
console.log(tag, JSON.stringify(metrics), errors.length ? errors : 'no page errors');
await browser.close();
