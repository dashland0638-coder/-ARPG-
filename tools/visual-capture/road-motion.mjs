/* ENEMY-REBUILD-001: 道の敵を近くで撮る道具(4 方向と、AI の状態を順に置いた連続の動き・足の滑り)。
   node tools/visual-capture/road-motion.mjs 出力フォルダ [roadEater,…,bigHorn] [old]      開発サーバーを先に起動。old = 以前の姿 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], ONLY = (process.argv[3] || 'roadEater,spitBeast,waterMob,warden,bigHorn').split(','), OLD = process.argv[4] === 'old';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('pageerror', e => console.log('pageerror', e.message));
let logs = 0;
page.on('console', m => { if (m.type() === 'error' && logs++ < 3) console.log('console', m.text().slice(0, 300)); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__fs = { state, THREE, enemies, wearFoeFigure, updateMobAnim, updateBossAnim, poseFoeFigure, castFoeFigures,
make: (k, x, z)=> { const e = buildEnemy(new THREE.Vector3(x, 0, z), Object.assign({}, k === 'oldGuardian' ? ROAD2_GUARDIAN_FOE : k === 'bigHorn' ? ROAD2_BIGHORN : ROAD2_FOES[k])); if(k === 'bigHorn') e.group.scale.setScalar(ROAD2_BIGHORN_SCALE); return e; },
    applyFoeVisual: (g)=> applyFoeVisual(g, (x,y,z)=> new THREE.Vector3(x,y,z)), get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;} };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__fs && window.__fs.player, null, { timeout: 90000 });
await page.waitForTimeout(1500);
for (const kind of ONLY) {
  const res = await page.evaluate(async ({ kind, OLD }) => {
    const g = window.__fs, T = g.THREE;
    const en = g.make(kind, g.state.pos.x + 6, g.state.pos.z + 6);
    if (!en.group.parent) g.scene.add(en.group);
    if (!OLD) for (let i = 0; i < 200 && !en.figure; i++) { g.wearFoeFigure(en); if (!en.figure) { en.figure = undefined; await new Promise(r => setTimeout(r, 50)); } }
    g.applyFoeVisual(en.group);
    g.player.visible = false; en.stunT = 1e6;
    const F = en.figure, dt = 1 / 60, H = { bigHorn: 3.6, greatEel: 2.9, oldGuardian: 2.9, creeper: 2.6, warden: 2.4, mossStone: 2.4, rockFang: 2.1, bigBeast: 2.3 }[kind] || 1.9;
    const R = g.renderer;
    const shot = (yaw, W = 200, HH = 240, up = 0.22) => {
      const cam = new T.PerspectiveCamera(28, W / HH, 0.05, 300), d = Math.max(H, 1.3) * 0.62 / Math.tan(14 * Math.PI / 180);
      const p = en.group.position, y = H * 0.48;
      cam.position.set(p.x + Math.sin(yaw) * d, y + H * up, p.z + Math.cos(yaw) * d); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld();
      const s = R.getSize(new T.Vector2()), pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(W, HH, false); g.castFoeFigures(); R.render(g.scene, cam);
      const u = R.domElement.toDataURL('image/png'); R.setPixelRatio(pr); R.setSize(s.x, s.y, false); return u;
    };
    const tick = () => { g.updateMobAnim(en, dt); en.group.updateMatrixWorld(true); };
    for (let i = 0; i < 40; i++) tick();
    const views = [0, 0.7, Math.PI / 2, Math.PI].map(a => shot(a, 420, 560, 0.10));
    const names = F && F.legs || [];
    const rows = {}, slip = {};
    const run = (name, sec, frames, f, yaw) => {
      const n = Math.round(sec / dt), pick = new Set(Array.from({ length: frames }, (_, i) => Math.round((i + 0.5) * n / frames)));
      rows[name] = []; let sum = 0, cnt = 0, max = 0, low = 9, prev = null;
      for (let i = 0; i < n; i++) {
        f(i / n, i * dt); tick();
        const now = names.map(L => { const p = F.rig.at(L.ankle).b.getWorldPosition(new T.Vector3()); p.air = L.up > 0.004 || F.lift > 0.004 && L === names[1] || L.roll > 0; p.rest = L.foot.y * F.spec.k * en.group.scale.y; low = Math.min(low, p.y - p.rest); return p; });
        if (prev && i > 14) now.forEach((q, j) => { if (!q.air && !prev[j].air) { const s = Math.hypot(q.x - prev[j].x, q.z - prev[j].z) / dt; sum += s; cnt++; max = Math.max(max, s); } });
        prev = now;
        if (pick.has(i)) rows[name].push(shot(yaw));
      }
      slip[name] = cnt ? [+(sum / cnt).toFixed(3), +max.toFixed(3), +low.toFixed(3)] : null;
    };
    const go = (v) => () => { en.group.position.z += v * dt; };
    run('idle', 1.6, 2, () => {}, 0.7);
    run('walk', 1.6, 6, go((en.speed || 2) * 0.55), 1.3);
    run('turn', 1.0, 4, () => { en.group.rotation.y += 2 * dt; }, 0.6); en.group.rotation.y = 0;
    en.triggered = true;
    if (en.atkType === 'fire') { en.fireCharging = true; run('charge', 0.7, 5, k => { en.fireChargeT = 0.7 * (1 - k); }, 0.9); en.fireCharging = false; run('loose', 0.6, 5, () => {}, 0.9); }
    else {
      const d = en.chargeTelegraphOverride || 0.8;
      en.chargeState = 'telegraph'; en.chargeTelegraphDur = d; run('telegraph', d, 6, k => { en.chargeT = d * (1 - k); }, 1.0);
      en.chargeState = 'dash'; en.chargeT = 0.4; run('dash', 0.4, 6, go(11), 1.3);
      en.chargeState = 'cooldown'; en.chargeT = 1.2; run('cooldown', 1.0, 5, () => {}, 0.8); en.chargeState = 'idle';
      if (en.shieldGroup) { en.shieldMat.emissive.setHex(0xff6a3a); en.shieldMat.emissiveIntensity = 0.8; run('guard', 0.3, 1, () => {}, 0.4); }
      if (F && kind === 'bigHorn') { run('kneel', 1.0, 3, k => { F.kneel = Math.min(1, k * 1.6); }, 0.9); run('rise', 1.0, 3, k => { F.kneel = 1 - k; }, 0.9); F.kneel = 0; }
    }
    en.flinch = 1; en.hitDir = new T.Vector3(1, 0, 0); run('flinch', 0.3, 3, () => {}, 0.4);
    let meshes = 0, tris = 0; en.group.traverse(o => { if (o.isMesh && o.visible && o.material.visible !== false) { meshes++; const G = o.geometry; tris += (G.index ? G.index.count : G.attributes.position.count) / 3; } });
    en.group.parent.remove(en.group);
    return { rows, slip, views, info: { meshes, tris: Math.round(tris), r: en.hitRadius } };
  }, { kind, OLD });
  const p2 = await browser.newPage({ viewport: { width: 1680, height: 100 } });
  const im = (u, w) => `<img src="${u}" style="width:${w}px;display:inline-block">`;
  await p2.setContent('<body style="margin:0">' + res.views.map(u => im(u, 420)).join(''));
  await p2.screenshot({ path: `${OUT}/${kind}-v.jpg`, type: 'jpeg', quality: 92, fullPage: true });
  await p2.setContent('<body style="margin:0;background:#fff;font:12px sans-serif">' + Object.entries(res.rows).map(([n, a]) => `<div style="display:inline-block;margin:0 6px 4px 0"><div>${n}</div>${a.map(u => im(u, 200)).join('')}</div>`).join(''));
  await p2.screenshot({ path: `${OUT}/${kind}.jpg`, type: 'jpeg', quality: 90, fullPage: true });
  await p2.close();
  console.log(kind, JSON.stringify(res.slip), JSON.stringify(res.info));
}
await browser.close();
