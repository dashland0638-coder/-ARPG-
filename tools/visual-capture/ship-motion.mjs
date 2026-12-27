/* ENEMY-REBUILD-001: 幽霊船の敵を近くで撮る道具(4 方向と、AI の状態を順に置いた連続の動き・足の滑り)。
   node tools/visual-capture/ship-motion.mjs 出力フォルダ [phantomSailor,phantomEcho,drownedSailor,anchorDrowned,abyssCrawler,abyssMutant,deckhand,captain] [old]      開発サーバーを先に起動。old = 以前の姿 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], ONLY = (process.argv[3] || 'phantomSailor,drownedSailor,abyssCrawler').split(','), OLD = process.argv[4] === 'old';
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
    make: (k, x, z)=> { const p = new THREE.Vector3(x, 0, z); if(k === 'captain') return buildBoss(p, gsCaptainBossConfig()); const st = { phantomSailor:'deckhand', phantomEcho:'steward', drownedSailor:'deckhand', anchorDrowned:'boatswain', abyssCrawler:'lookout', abyssMutant:'lookoutB' }[k]; return buildEnemy(p, st ? gsFoe(k, st) : gsCrew('deckhand', 'summoned')); }, captainAttackPlan, meleeAttackPlan,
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
    const F = en.figure, dt = 1 / 60, H = { captain: 6.4, abyssCrawler: 2.5, abyssMutant: 2.7, anchorDrowned: 3.2 }[kind] || 2.9;
    const R = g.renderer;
    const shot = (yaw, W = 200, HH = 240, up = 0.22) => {
      const cam = new T.PerspectiveCamera(28, W / HH, 0.05, 300), d = Math.max(H, 1.3) * 0.62 / Math.tan(14 * Math.PI / 180);
      const p = en.group.position, y = H * 0.48;
      cam.position.set(p.x + Math.sin(yaw) * d, y + H * up, p.z + Math.cos(yaw) * d); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld();
      const s = R.getSize(new T.Vector2()), pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(W, HH, false); g.castFoeFigures(); R.render(g.scene, cam);
      const u = R.domElement.toDataURL('image/png'); R.setPixelRatio(pr); R.setSize(s.x, s.y, false); return u;
    };
    const tick = () => { if (kind === 'captain') { g.updateBossAnim(en, dt); if (en.figure) g.poseFoeFigure(en, dt); } else g.updateMobAnim(en, dt); en.group.updateMatrixWorld(true); };
    for (let i = 0; i < 40; i++) tick();
    const views = [0, 0.7, Math.PI / 2, Math.PI].map(a => shot(a, 420, 560, 0.10));
    const feet = F && F.limbs || [];
    const rows = {}, slip = {};
    const run = (name, sec, frames, f, yaw) => {
      const n = Math.round(sec / dt), pick = new Set(Array.from({ length: frames }, (_, i) => Math.round((i + 0.5) * n / frames)));
      rows[name] = []; let low = 9, sum = 0, cnt = 0, max = 0, prev = null; const v = new T.Vector3();
      for (let i = 0; i < n; i++) {
        f(i / n, i * dt); tick();
        if (feet.length) {
          const now = feet.map(l => Object.assign(l.p.clone(), { air: l.t >= 0 }));
          if (prev && i > 20) now.forEach((q, j) => { if (feet[j].t < 0 && !prev[j].air && feet[j].w < 0.02) { const s = Math.hypot(q.x - prev[j].x, q.z - prev[j].z) / dt; sum += s; cnt++; max = Math.max(max, s); } });
          prev = now;
        }
        if (F && F.blade) low = Math.min(low, new T.Box3().setFromObject(F.blade.mesh, true).min.y - F.floor - 0.03);
        if (pick.has(i)) rows[name].push(shot(yaw));
      }
      slip[name] = cnt ? [+(sum / cnt).toFixed(3), +max.toFixed(3)] : low < 9 ? 'blade ' + low.toFixed(2) : null;
    };
    const go = (v) => () => { en.group.position.z += v * dt; };
    run('idle', 1.6, 3, () => {}, 0.6);
    run('walk', 1.6, 6, go(kind === 'captain' ? 1.6 : en.speed || 2), 1.2);
    run('stop', 0.6, 2, () => {}, 0.6);
    en.triggered = true;
    if (kind === 'captain') {
      const act = (key) => { const p = g.captainAttackPlan(key); en.capAttack = key; for (const [st, d, n] of [['windup', p.telegraph, 4], ['strike', p.active, 4], ['recover', p.recovery, 3]]) if (d > 0) { en.capState = st; run(key + ' ' + st, d, n, k => { en.capT = d * (1 - k); en.parts.sweep.visible = key === 'chainSweep' && st === 'strike'; en.parts.sweep.rotation.y = -p.halfAngle + k * p.halfAngle * 2; }, 0.5); } en.capState = 'idle'; en.capAttack = null; en.parts.sweep.visible = false; };
      act('cutlass'); act('chainPull'); en.phase = 2; act('rollcall'); en.phase = 3; en.parts.lantern.visible = false; en.parts.lanternDown.visible = true; act('chainSweep'); run('after', 1, 3, () => {}, 0.5);
    } else if (kind.startsWith('abyss')) {
      for (const [a, tell, hit] of [['spike', 1.0, 0.18], ['lash', 0.62, 0.16]]) { en.abyssState = a + 'Tell'; en.abyssDur = tell; run(a + 'Tell', tell, 5, k => { en.abyssT = tell * (1 - k); }, 0.7); en.abyssState = a + 'Hit'; run(a + 'Hit', hit, 4, k => { en.abyssT = hit * (1 - k); }, 0.7); en.abyssState = 'rest'; run(a + ' rest', 0.8, 4, () => {}, 0.7); }
    } else if (kind === 'deckhand') {
      en.chargeState = 'telegraph'; run('telegraph', 0.6, 4, () => {}, 0.7); en.chargeState = 'dash'; run('dash', 0.5, 5, go(7), 1.0); en.chargeState = 'approach'; run('after', 0.6, 3, () => {}, 0.7);
    } else for (const atk of kind.startsWith('phantom') ? ['slash', 'lunge'] : kind === 'drownedSailor' ? ['smash', 'haul'] : ['swing', 'throw']) {
      const p = g.meleeAttackPlan(en.meleeKind, atk); en.servantAttack = atk;
      for (const [st, d, n] of [['windup', p.telegraph, 4], ['strike', p.active, 4], ['recover', p.recovery, 4]]) { en.servantState = st; const fwd = st === 'strike' && p.lunge ? go(p.lunge / d) : () => {}; run(atk + ' ' + st, d, n, k => { en.servantT = d * (1 - k); fwd(); }, 0.7); }
      en.servantState = 'idle'; run(atk + ' after', 0.6, 2, () => {}, 0.7);
    }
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
