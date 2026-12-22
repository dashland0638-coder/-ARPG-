/* CHARACTER-REBUILD-NEXT: 剣士の動きを固定の 60fps の時計で動かし、連続した画(コマの並び)と数値を残す。
   開発サーバーを先に起動: npx vite --port 5173 --strictPort
     node tools/visual-capture/motion-strip.mjs <出力フォルダ> <名前> [場面,...] [--q='?dev=1&body=sheet&costume=next'] [--video]
   場面: idle walk run stop turn stance combo dodge hit(既定は全部)
   出力: <名前>-<場面>-<向き>.jpg(コマの並び)、--video なら <名前>-<場面>-<向き>/f0001.jpg、<名前>.json(計測)
   計測は GLB の骨と武器の、描画された位置で測る:
     gripR / gripL  剣が手にある間の、柄の線と手のひらの距離(m、最大と平均)
     chestYaw / hipYaw / lean  胴の回旋の幅・前傾(度)  jerk  胴と肩の角速度の 1 フレームの変化の最大(度/フレーム²) */
import { chromium } from 'playwright';
import fs from 'fs';
const args = process.argv.slice(2), pos = args.filter(a => !a.startsWith('--'));
const [OUT, NAME, LIST] = pos;
const Q = (args.find(a => a.startsWith('--q=')) || '--q=?dev=1&body=sheet&costume=next').slice(4);
const VIDEO = args.includes('--video');
const SC = {   // [フレーム数, 何フレームごとに撮るか, 向き(度)]
  idle: [120, 20, [30]], walk: [72, 6, [90, 20]], run: [44, 4, [90, 20]], stop: [48, 6, [90]], turn: [48, 6, [30]],
  stance: [90, 18, [30, 90]], combo: [132, 6, [35, 120]], dodge: [48, 4, [90]], hit: [36, 4, [40]],
  draw: [44, 3, [35, 150]], victory: [50, 10, [20]], talk: [150, 15, [25]],
};
const want = LIST ? LIST.split(',') : Object.keys(SC);
fs.mkdirSync(OUT, { recursive: true });
const W = 260, H = 330;
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const res = {};
const T0 = Date.now(), WK = 4;
await Promise.all([0, 1, 2, 3].map(async w => { for (let i = w; i < want.length; i += WK) res[want[i]] = await scene(want[i]); }));
await b.close();
fs.writeFileSync(`${OUT}/${NAME}.json`, JSON.stringify(res, null, 1));
for (const k of want) console.log(k, JSON.stringify(res[k]));

async function scene(kind){
  const page = await b.newPage({ viewport: { width: W, height: H } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;}, get P(){return playerMixerParts;}, attackInputDown, attackInputUp, syncCostumes, armWeaponNow, requestFaceShot, setTouch(x, y){ touchMove.x = x; touchMove.y = y; }, get enemies(){ return enemies; }, get guest(){return guestCompanion;} };` }); });
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
  await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + Q);
  await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
  for (const sel of ['#open-testmode-btn', '#testmode-rules-grid [data-test-rules="legacy"]', '.class-card[data-key="warrior"]', '#testmode-start-btn']) {
    await page.waitForSelector(sel, { state: 'attached', timeout: 15000 });
    await page.evaluate(s => document.querySelector(s).click(), sel);   // 小さい画面では比較の帯がボタンに重なるので、直接押す
  }
  await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
  if (Q.includes('costume=next')) await page.waitForFunction(() => window.__costume.info().active === 'main', null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async ([kind, sc, W, H, VIDEO]) => {
    const g = window.__vc, T = g.THREE, S = g.state, [N, EV, AZ] = sc;
    let t = performance.now(); const q = [];
    performance.now = () => t;
    window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
    await new Promise(r => setTimeout(r, 120));
    const calm = kind === 'idle' || kind === 'walk' || kind === 'run' || kind === 'stop' || kind === 'turn' || kind === 'talk' || kind === 'draw';
    const down = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k.replace('Key', '').toLowerCase(), bubbles: true }));
    const cam = new T.PerspectiveCamera(24, W / H, .05, 200), imgs = AZ.map(() => []), log = [];
    let calmOff = false;
    const tick = () => { t += 1000 / 60; if (calm && !calmOff) { S.combatStanceT = 0; (g.enemies || []).forEach(e => { if (e) e.dormant = true; }); } else S.combatStanceT = Math.max(S.combatStanceT || 0, 3);
      g.renderer.render = () => {}; q.splice(0).forEach(cb => cb(t)); g.renderer.render = R0; };   // 途中のゲームの描画は省く(ソフトウェア描画では 1 枚 0.3 秒かかる)
    const R0 = g.renderer.render;
    const v = new T.Vector3(), eu = new T.Euler(), qq = new T.Quaternion(), inv = new T.Matrix4();
    const measure = () => {
      const ad = g.player.userData.costume, B = ad && ad.inst && ad.inst.bones; if (!B) return;
      g.player.updateMatrixWorld(true); inv.copy(g.player.matrixWorld).invert();
      const r = { };
      eu.setFromRotationMatrix(new T.Matrix4().multiplyMatrices(inv, g.P.waist.matrixWorld), 'YXZ'); r.yaw = eu.y; r.lean = eu.x;
      const sw = g.P.weapon; r.held = 0;
      if (sw && ad.swordClone) { const M = sw.matrixWorld, o = new T.Vector3().setFromMatrixPosition(M), y = new T.Vector3().setFromMatrixColumn(M, 1).normalize();
        for (const s of ['R', 'L']) { const h = ad.inst.bones['hand' + s]; if (!h) continue; h.getWorldPosition(v); const d = v.sub(o), a = d.dot(y); const u = Math.max(-.30, Math.min(.16, a)); r['g' + s] = d.addScaledVector(y, -u).length(); r['a' + s] = +a.toFixed(3); }
        r.held = calm ? 0 : 1; }
      r.f = ['L', 'R'].map(s => { const p = new T.Vector3(); B['ankle' + s].getWorldPosition(p); return [p.x, p.y - S.pos.y, p.z]; });
      log.push(r);
    };
    const shoot = () => {
      const hid = []; g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
      if (g.guest && g.guest.group && g.guest.group.visible) { g.guest.group.visible = false; hid.push(g.guest.group); }
      (g.enemies || []).forEach(e => { const m = e && (e.mesh || e.group); if (m && m.visible) { m.visible = false; hid.push(m); } });
      const p = g.player.position, y0 = S.pos.y;
      AZ.forEach((az, i) => {
        const a = S.facing + az * Math.PI / 180, d = 7.4;
        cam.position.set(p.x + Math.sin(a) * d, y0 + 1.75, p.z + Math.cos(a) * d); cam.lookAt(p.x, y0 + 1.28, p.z); cam.updateMatrixWorld(true);
        const R = g.renderer, fog = g.scene.fog; g.scene.fog = null;
        g.syncCostumes(g.scene, cam); g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
        R.render(g.scene, cam); g.scene.fog = fog;
        imgs[i].push(R.domElement.toDataURL('image/jpeg', .85));
      });
      hid.forEach(o => { o.visible = true; });
    };
    const run = (n, rec) => { for (let i = 0; i < n; i++) { tick(); if (rec) { measure(); if ((rec.n = (rec.n || 0) + 1) % (VIDEO ? 2 : EV) === 1 || (VIDEO ? 2 : EV) === 1) shoot(); } } };
    const rec = {};
    if (!calm) { g.armWeaponNow(S.weapon); run(70); (g.enemies || []).forEach(e => { if (e) e.dormant = true; }); }
    else run(40);
    if (kind === 'idle' || kind === 'stance') run(N, rec);
    if (kind === 'walk') { g.setTouch(0, -.45); run(50); run(N, rec); g.setTouch(0, 0); }
    if (kind === 'run') { down('KeyW', 1); run(60); run(N, rec); down('KeyW', 0); }
    if (kind === 'stop') { down('KeyW', 1); run(60); run(4, rec); down('KeyW', 0); run(N - 4, rec); }
    if (kind === 'turn') { down('KeyD', 1); run(50); run(4, rec); down('KeyD', 0); down('KeyA', 1); run(N - 4, rec); down('KeyA', 0); }
    if (kind === 'combo') { for (let i = 0; i < N; i++) { if (i % 33 === 1) g.attackInputDown(); if (i % 33 === 5) g.attackInputUp(); run(1, rec); } }
    if (kind === 'dodge') { down('KeyW', 1); run(24); down('ShiftLeft', 1); run(2, rec); down('ShiftLeft', 0); run(26, rec); down('KeyW', 0); run(N - 28, rec); }
    if (kind === 'draw') { S.combatStanceT = 3; calmOff = true; g.armWeaponNow ? 0 : 0; for (let i = 0; i < N; i++) { S.combatStanceT = 3; if (i === 1) g.attackInputDown(); if (i === 4) g.attackInputUp(); run(1, rec); } }
    if (kind === 'victory') { S.dialogueActive = true; g.requestFaceShot('victory', 9); run(30); run(N, rec); }
    if (kind === 'talk') { S.dialogueActive = true; ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'pain', 'joy', 'neutral'].forEach(e => { S.dialogueExpr = e; const n = rec.n || 0; run(34); S.dialogueExpr = e; rec.n = 0; run(1, rec); }); S.dialogueActive = false; }
    if (kind === 'hit') { S.playerHitReactT = .20; run(N, rec); }
    const deg = 180 / Math.PI, rg = a => a.length ? Math.max(...a) - Math.min(...a) : 0, m = {};
    const Y = log.map(r => r.yaw), L = log.map(r => r.lean);
    m.chestYaw = +(rg(Y) * deg).toFixed(1); m.lean = [+(Math.min(...L) * deg).toFixed(1), +(Math.max(...L) * deg).toFixed(1)];
    let j = 0; for (let i = 2; i < Y.length; i++) j = Math.max(j, Math.abs(Y[i] - 2 * Y[i - 1] + Y[i - 2]) * deg); m.jerk = +j.toFixed(1);
    for (const s of ['R', 'L']) { const a = log.filter(r => r.held && r['g' + s] != null).map(r => r['g' + s]); if (a.length) m['grip' + s] = [+Math.max(...a).toFixed(3), +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3)]; }
    { const a = log.map(r => Math.max(r.gR || 0, r.gL || 0)); m.gripBad = a.map((x, i) => [i, +x.toFixed(2)]).filter(x => x[1] > .05).slice(0, 24).join(' '); } m.clips = S.moveClip;
    { let sum = 0, n = 0, mx = 0; const lo = Math.min(...log.flatMap(r => r.f.map(q => q[1])));   // 足が床にある間(両フレームとも足首が低い)の水平の動き
      for (let i = 1; i < log.length; i++) for (const s of [0, 1]) { const A = log[i - 1].f[s], C = log[i].f[s]; if (A[1] > lo + .025 || C[1] > lo + .025) continue; const v = Math.hypot(C[0] - A[0], C[2] - A[2]); sum += v; n++; mx = Math.max(mx, v); }
      m.slip = [+(sum / Math.max(1, n) * 60).toFixed(3), +mx.toFixed(3)]; }
    return { imgs, m, az: AZ };
  }, [kind, SC[kind], W, H, VIDEO]);
  out.az.forEach((a, i) => {
    const d = `${OUT}/${NAME}-${kind}-${a}`; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d);
    out.imgs[i].forEach((u, k) => fs.writeFileSync(`${d}/f${String(k + 1).padStart(4, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  });
  await page.close(); console.log(kind, ((Date.now() - T0) / 1000).toFixed(0) + 's');
  if (errors.length) out.m.errors = errors.slice(0, 2);
  return out.m;
}
