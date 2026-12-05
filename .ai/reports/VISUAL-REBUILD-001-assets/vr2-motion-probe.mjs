/* VR-2 調査: 実際のゲームの連続動作を、固定の 60fps の時計で進めて撮影し、足の接地と滑りを測る(ゲームのコードは変えない)。
   node vr2motion.mjs <出力> [職]   出力: <場面>/f0000.png ...(ゲームのカメラ)・<場面>-side/...(横からの寄り)・foot.json */
// 環境変数: PORT(既定 5173)・NOSHOT=1(撮影せず計測だけ)・SIDED=<m>(横のカメラの距離、既定 7.5)。CHARACTER-REBUILD-001: 滑り = 地面に近い頂点ごとの移動の最小・場面 s6(止まって連続攻撃)を追加
import { chromium } from '/home/user/-ARPG-/node_modules/playwright/index.mjs';
import fs from 'fs';
const OUT = process.argv[2]; const KEY = process.argv[3] || 'warrior';
fs.mkdirSync(OUT, { recursive: true });
const W = 844, H = 390;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get P(){return playerMixerParts;}, armWeaponNow, attackInputDown, attackInputUp, tryDodge, get g2(){ return typeof vr2G !== 'undefined' ? vr2G : null; } };` }); });
// 実時間の倍率 1(自動テストのブラウザでは sim-time.js が 0.25 倍にするため、通常のプレイと同じ時間にする)
await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
await page.goto(`http://localhost:${process.env.PORT||5173}/?dev=1&sided=${process.env.SIDED||''}`);
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click(`.class-card[data-key="${KEY}"]`);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
await page.waitForTimeout(3000);
// 固定の時計: performance.now と requestAnimationFrame を差し替え、__step(n) で 1/60 秒ずつ進める
await page.evaluate(() => {
  let t = performance.now(); const q = [];
  performance.now = () => t;
  window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  window.__step = (n, shoot) => {
    const shots = [];
    for (let i = 0; i < n; i++) {
      t += 1000 / 60;
      const cbs = q.splice(0); cbs.forEach(cb => cb(t));
      window.__measure && window.__measure();
      if (shoot && (window.__frame++ % 2 === 0)) shots.push(window.__shoot());
    }
    return shots;
  };
  window.__frame = 0; window.__sideD = +(new URLSearchParams(location.search).get('sided') || 0) || null;
  const g = window.__vc, T = g.THREE;
  // 足の裏(ブーツの本体)のワールド位置と、地面(state.pos.y)からの高さ
  // 足の接地点: ブーツ・つま先の箱の頂点のうち最も低い点から 1 cm 以内の点の中心(かかとを上げてつま先で立つ時はつま先)
  const sole = (ankle) => { const ms = []; ankle.traverse(o => { if (o.isMesh && o.userData.bodyCore && o.geometry.type === 'BoxGeometry') ms.push(o); });
    const pts = []; const v = new T.Vector3();
    for (const m of ms) { m.updateMatrixWorld(true); const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); pts.push([v.x, v.y, v.z]); } }
    const my = Math.min(...pts.map(p => p[1])); const lo = pts.filter(p => p[1] < my + 0.01);
    // 滑り: 地面に近い頂点(最も低い点から 1 cm 以内)ごとの、前のフレームからの水平の移動の最小(つま先・かかとを支点に転がる時は 0)
    const prev = ankle.userData.__pts; let sl = 0;
    if (prev && prev.length === pts.length) { sl = Infinity; pts.forEach((p, i) => { if (p[1] < my + 0.01) sl = Math.min(sl, Math.hypot(p[0] - prev[i][0], p[2] - prev[i][2])); }); }
    ankle.userData.__pts = pts;
    return { x: lo.reduce((a, p) => a + p[0], 0) / lo.length, z: lo.reduce((a, p) => a + p[2], 0) / lo.length, y: my, sl }; };
  window.__log = [];
  window.__measure = () => { const P = g.P; g.player.updateMatrixWorld(true);
    const L = sole(P.ankleL), R = sole(P.ankleR), gy = g.state.pos.y;
    window.__log.push({ t, px: g.state.pos.x, pz: g.state.pos.z, L: [L.x, L.z, L.y - gy, L.sl], R: [R.x, R.z, R.y - gy, R.sl],
      g2: g.g2 ? { w: g.g2.w, phi: g.g2.phi, mv: g.g2.moving, sp: g.g2.speed, pl: g.g2.feet.L.planted, pr: g.g2.feet.R.planted, tl: g.g2.feet.L.t, tr: g.g2.feet.R.t, fl: g.g2.feet.L.free, fr: g.g2.feet.R.free, wl: g.g2.wl, st: g.g2.stopping, al: [g.g2.feet.L.anchor.x, g.g2.feet.L.anchor.z], ar: [g.g2.feet.R.anchor.x, g.g2.feet.R.anchor.z] } : null, swing: !!g.state.swinging, dodge: !!g.state.dodging, grounded: !!g.state.grounded, facing: g.state.facing }); };
  // 横からの寄りのカメラ(体の進む向きに対して直角、腰の高さ)
  const side = new T.PerspectiveCamera(30, 844 / 390, 0.05, 200);
  // 一時的なデバッグ表示(この調査の道具だけ。ゲームのコードは変えない): 足の裏の点(接地 = 赤 / 浮き = 青)と、
  // 接地し始めた位置の杭(黄)。杭から足が離れていくのが「接地中の滑り」
  const mk = (c, r) => { const m = new T.Mesh(new T.SphereGeometry(r, 10, 8), new T.MeshBasicMaterial({ color: c, depthTest: false })); m.renderOrder = 999; g.scene.add(m); return m; };
  const dot = { L: mk(0xff3030, 0.05), R: mk(0xff3030, 0.05) }, pin = { L: mk(0xffd000, 0.035), R: mk(0xffd000, 0.035) }, was = { L: false, R: false };
  window.__debugFeet = () => { const gy = g.state.pos.y;
    for (const s of ['L', 'R']) { const f = sole(g.P['ankle' + s]); const c = f.y - gy < 0.03;
      dot[s].position.set(f.x, f.y + 0.02, f.z); dot[s].material.color.setHex(c ? 0xff3030 : 0x3070ff);
      if (c && !was[s]) pin[s].position.set(f.x, gy + 0.02, f.z); pin[s].visible = c; was[s] = c; } };
  window.__shoot = () => { window.__debugFeet();
    const a = g.renderer.domElement.toDataURL('image/jpeg', 0.8);
    const p = g.player.position, f = g.state.facing;
    const SD = window.__sideD || 7.5; side.position.set(p.x + Math.cos(f) * SD, p.y + 1.2, p.z - Math.sin(f) * SD); side.lookAt(p.x, p.y + 1.1, p.z);
    g.renderer.render(g.scene, side);
    const b = g.renderer.domElement.toDataURL('image/jpeg', 0.8);
    return [a, b];
  };
});
const save = (name, shots) => { fs.mkdirSync(`${OUT}/${name}`, { recursive: true }); fs.mkdirSync(`${OUT}/${name}-side`, { recursive: true });
  shots.forEach(([a, b], i) => { const n = String(save.n[name] = (save.n[name] || 0) + 1).padStart(4, '0');
    fs.writeFileSync(`${OUT}/${name}/f${n}.jpg`, Buffer.from(a.split(',')[1], 'base64'));
    fs.writeFileSync(`${OUT}/${name}-side/f${n}.jpg`, Buffer.from(b.split(',')[1], 'base64')); }); };
save.n = {};
const SHOT = !process.env.NOSHOT;
const step = async (name, n) => { const r = await page.evaluate(([n, sh]) => window.__step(n, sh), [n, SHOT]); if (SHOT) save(name, r); };
const mark = async (name) => page.evaluate((nm) => { window.__log.push({ mark: nm }); }, name);
const key = async (k, down) => down ? page.keyboard.down(k) : page.keyboard.up(k);

// 0) 戦闘待機へ(武器を構える)
await page.evaluate(() => { const g = window.__vc; g.state.combatStanceT = 1e6; g.armWeaponNow(g.state.weapon); });
await page.evaluate(() => window.__step(90, false));
// 1) 前進 → 急停止
await mark('forward'); await key('KeyW', true); await step('s1-forward-stop', 90); await key('KeyW', false); await mark('stop'); await step('s1-forward-stop', 45);
// 2) 横(右)→ 反転(左)→ 斜め → 停止(方向転換)
await mark('turn'); await key('KeyD', true); await step('s2-turn', 45); await key('KeyD', false); await key('KeyA', true); await step('s2-turn', 45);
await key('KeyW', true); await step('s2-turn', 40); await key('KeyA', false); await key('KeyW', false); await mark('stop2'); await step('s2-turn', 35);
// 3) 後退(下)→ 移動から攻撃 → 連続攻撃 → 攻撃から移動
await mark('back'); await key('KeyS', true); await step('s3-move-attack', 40);
await mark('attack');
for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__vc.attackInputDown()); await step('s3-move-attack', 6); await page.evaluate(() => window.__vc.attackInputUp()); await step('s3-move-attack', 18); }
await step('s3-move-attack', 30); await key('KeyS', false); await mark('stop3'); await step('s3-move-attack', 40);
// 4) 回避 → 復帰
await mark('dodge'); await key('KeyW', true); await step('s4-dodge', 20); await key('ShiftLeft', true); await step('s4-dodge', 2); await key('ShiftLeft', false);
await step('s4-dodge', 30); await key('KeyW', false); await step('s4-dodge', 40);
// 5) 戦闘待機(静止)
await mark('idle'); await step('s5-idle', 60);
// 6) 静止からの連続攻撃
await mark('attack0');
for (let i = 0; i < 4; i++) { await page.evaluate(() => window.__vc.attackInputDown()); await step('s6-attack-still', 6); await page.evaluate(() => window.__vc.attackInputUp()); await step('s6-attack-still', 20); }
await step('s6-attack-still', 50);
const log = await page.evaluate(() => window.__log);
fs.writeFileSync(`${OUT}/foot.json`, JSON.stringify(log));
console.log(errors.length ? errors : 'no errors', log.length);
await browser.close();
