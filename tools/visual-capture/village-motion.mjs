/* ENEMY-REBUILD-001: 宵待ちの村の敵を近くで撮る道具(4 方向と、AI の状態を順に置いた連続の動き・足の滑り)。
   node tools/visual-capture/village-motion.mjs 出力フォルダ [mirror,copy,fisher,foam,warden,boss] [old]      開発サーバーを先に起動。old = 以前の姿 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], ONLY = (process.argv[3] || 'mirror,copy,fisher,foam,warden').split(','), OLD = process.argv[4] === 'old';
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
    make: { mirror: buildDuskMirrorShade, copy: buildDuskCopyShade, fisher: buildDuskFisher, foam: buildDuskFoam, warden: buildDuskWardenEcho,
      boss: (x, z)=> buildBoss(new THREE.Vector3(x, 0, z), {key:'duskEcho', bodyColor:0xa39278, emissive:0x2f3c44, eyeColor:0xffe0a0, auraColor:0x7fb0c4}) },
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
    const en = g.make[kind](g.state.pos.x + 6, g.state.pos.z + 6);
    if (!en.group.parent) g.scene.add(en.group);
    if (!OLD) for (let i = 0; i < 200 && !en.figure; i++) { g.wearFoeFigure(en); if (!en.figure) { en.figure = undefined; await new Promise(r => setTimeout(r, 50)); } }
    g.applyFoeVisual(en.group);
    g.player.visible = false; en.stunT = 1e6;
    const F = en.figure, dt = 1 / 60, H = { foam: 1.1, boss: 5 }[kind] || 2.9;
    const R = g.renderer;
    const shot = (yaw, W = 200, HH = 240, up = 0.22) => {
      const cam = new T.PerspectiveCamera(28, W / HH, 0.05, 300), d = Math.max(H, 1.3) * 0.62 / Math.tan(14 * Math.PI / 180);
      const p = en.group.position, y = H * 0.48;
      cam.position.set(p.x + Math.sin(yaw) * d, y + H * up, p.z + Math.cos(yaw) * d); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld();
      const s = R.getSize(new T.Vector2()), pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(W, HH, false); g.castFoeFigures(); R.render(g.scene, cam);
      const u = R.domElement.toDataURL('image/png'); R.setPixelRatio(pr); R.setSize(s.x, s.y, false); return u;
    };
    const tick = () => { if (kind === 'boss') { g.updateBossAnim(en, dt); if (en.figure) g.poseFoeFigure(en, dt); } else g.updateMobAnim(en, dt); en.group.updateMatrixWorld(true); };
    for (let i = 0; i < 40; i++) tick();
    const views = [0, 0.7, Math.PI / 2, Math.PI].map(a => shot(a, 420, 560, 0.10));
    const feet = F && F.legs ? F.legs.filter(l => !l.none).map(l => F.rig.at(l.ankle).b) : [];
    const rows = {}, slip = {};
    const run = (name, sec, frames, f, yaw) => {
      const n = Math.round(sec / dt), pick = new Set(Array.from({ length: frames }, (_, i) => Math.round((i + 0.5) * n / frames)));
      rows[name] = []; let sum = 0, cnt = 0, max = 0, prev = null; const v = new T.Vector3();
      for (let i = 0; i < n; i++) {
        f(i / n, i * dt); tick();
        if (feet.length) {
          const now = feet.map(b => b.getWorldPosition(v).clone());
          if (prev && i > 20) now.forEach((q, j) => { if (F.legs[j].up < 0.004) { const s = Math.hypot(q.x - prev[j].x, q.z - prev[j].z) / dt; sum += s; cnt++; max = Math.max(max, s); } });
          prev = now;
        }
        if (pick.has(i)) rows[name].push(shot(yaw));
      }
      slip[name] = cnt ? [+(sum / cnt).toFixed(3), +max.toFixed(3)] : null;
    };
    const go = (v) => () => { en.group.position.z += v * dt; };
    run('idle', 1.6, 3, () => {}, 0.6);
    run('walk', 1.6, 6, go(kind === 'foam' ? 2.9 : 2.2), 1.2);
    run('stop', 0.6, 2, () => {}, 0.6);
    en.triggered = true;
    if (kind === 'mirror') {
      en.mirrorWindupDur = 0.72; en.mirrorDepth = 1; en.mirrorState = 'windup'; run('windup', 0.72, 5, k => { en.mirrorT = 0.72 * (1 - k); }, 0.7);
      en.mirrorState = 'strike'; run('strike', 0.22, 4, k => { en.mirrorT = 0.22 * (1 - k); }, 0.7);
      en.mirrorState = 'recover'; run('recover', 0.6, 3, () => {}, 0.7);
    } else if (kind === 'copy') {
      en.copyDur = 1.25; const was = en.copyState; en.copyState = 'mimic'; run('mimic', 1.25, 7, k => { en.copyT = 1.25 * (1 - k); }, 0.7);
      en.copyState = was; run('after', 0.8, 4, () => {}, 0.7);
    } else if (kind === 'fisher') {
      en.netWindupDur = 0.5; run('net', 0.5, 4, k => { en.netWindupT = 0.5 * (1 - k); }, 0.9);
      en.netWindupT = 0; run('throw', 0.45, 5, () => {}, 0.9);
      const m = en.fisherMelee = Object.assign({}, en.fisherMelee || {}, { windupDur: 0.75, recoverT: 0 });
      run('melee', 0.75, 5, k => { m.windupT = 0.75 * (1 - k); }, 0.7);
      m.windupT = 0; run('sweep', 0.45, 6, k => { m.recoverT = 0.45 * (1 - k); }, 0.7); m.recoverT = 0; run('after', 0.6, 3, () => {}, 0.7);
    } else if (kind === 'warden') {
      en.keeperState = 'windup'; en.keeperDur = 0.9; run('windup', 0.9, 5, k => { en.keeperT = 0.9 * (1 - k); }, 0.7);
      en.keeperState = 'operate'; en.keeperDur = 1.0; run('operate', 1.0, 6, k => { en.keeperT = 1.0 * (1 - k); }, 0.7);
      en.keeperState = 'idle'; run('after', 0.6, 3, () => {}, 0.7);
    } else if (kind === 'boss') {
      en.atkWindup = true; en.atkWindupDur = 0.55; run('windup', 0.55, 5, k => { en.atkWindupT = 0.55 * (1 - k); }, 0.7);
      en.atkWindup = false; run('slam', 0.7, 6, () => {}, 0.7);
    } else { en.foamGrowT = 6.4; run('grow', 0.6, 3, () => {}, 0.6); en.foamAtkCD = 1.6; run('spent', 0.8, 4, k => { en.foamAtkCD = 1.6 * (1 - k); }, 0.6); }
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
