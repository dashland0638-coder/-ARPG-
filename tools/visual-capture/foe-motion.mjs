/* ENEMY-REBUILD-001: 作り直した敵の動きを、AI の状態を順に置いて連続で撮り、足の滑りを測る道具。
   node tools/visual-capture/foe-motion.mjs 出力フォルダ [servant,maid,…] [old]      開発サーバーを先に起動。old = 以前の姿 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], ONLY = (process.argv[3] || 'servant,maid,hound,warden,butler').split(','), OLD = process.argv[4] === 'old';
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
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__fs = { state, THREE, buildEnemy, mansionEnemyVariant, wearFoeFigure, updateMobAnim, meleeAttackPlan, foeSetState, foeFigureSet,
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
    const at = new T.Vector3(g.state.pos.x + 6, g.state.pos.y, g.state.pos.z + 6);
    const en = g.buildEnemy(at.clone(), g.mansionEnemyVariant(kind, { hp: 100, atk: 1, xp: 0 }));
    if (!OLD) for (let i = 0; i < 200 && !en.figure; i++) { g.wearFoeFigure(en); if (!en.figure) { en.figure = undefined; await new Promise(r => setTimeout(r, 50)); } }
    g.applyFoeVisual(en.group);
    g.player.visible = false;
    const F = en.figure, dt = 1 / 60, H = kind === 'hound' ? 1.1 : 2.2 * en.group.scale.y;
    const R = g.renderer, W = 200, HH = 240;
    const shot = (yaw) => {
      const cam = new T.PerspectiveCamera(28, W / HH, 0.05, 300), d = Math.max(H, kind === 'hound' ? 1.9 : 0) * 0.66 / Math.tan(14 * Math.PI / 180);
      const p = en.group.position, y = H * 0.48;
      cam.position.set(p.x + Math.sin(yaw) * d, y + H * 0.22, p.z + Math.cos(yaw) * d); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld();
      const s = R.getSize(new T.Vector2()); R.setSize(W, HH, false); R.render(g.scene, cam); const u = R.domElement.toDataURL('image/png'); R.setSize(s.x, s.y, false); return u;
    };
    const feet = F ? F.legs.map(l => F.rig.at(l.ankle).b) : [];
    const rows = {}, slip = {};
    const run = (name, sec, frames, f, yaw) => {
      const n = Math.round(sec / dt), pick = new Set(Array.from({ length: frames }, (_, i) => Math.round((i + 0.5) * n / frames)));
      rows[name] = []; let sum = 0, cnt = 0, max = 0; let prev = null; const v = new T.Vector3();
      for (let i = 0; i < n; i++) {
        f(i / n, i * dt); g.updateMobAnim(en, dt); en.group.updateMatrixWorld(true);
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
    run('walk', 1.6, 6, go(1.4), 1.2);
    run('run', 1.4, 6, go(kind === 'hound' ? 6 : 3.4), 1.2);
    run('stop', 0.6, 2, () => {}, 0.6);
    if (kind === 'maid') {
      en.shotWindupSec = 0.9; en.fireCharging = true;
      run('cast', 0.9, 4, (k) => { en.fireChargeT = 0.9 * (1 - k); }, 0.6);
      en.fireCharging = false; en.shotRootSec = 0.6;
      run('after', 0.6, 3, (k) => { en.shotRootT = 0.6 * (1 - k); }, 0.6);
    } else if (kind === 'hound') {
      en.chargeState = 'telegraph'; en.chargeTelegraphDur = 0.65;
      run('crouch', 0.65, 4, (k) => { en.chargeT = 0.65 * (1 - k); }, 1.0);
      en.chargeState = 'dash';
      run('dash', 0.5, 5, go(11), 1.2);
      en.chargeState = 'idle';
    } else for (const [atk, yaw] of kind === 'butler' ? [['candle', 0.8], ['lash', -0.6]] : [[kind === 'warden' ? 'slam' : 'strike', 0.8], ['sweep', -0.6]]) {
      let plan = null; for (const a of [atk]) { try { const p = g.meleeAttackPlan(kind, a, 1); if (p && p.active) { plan = p; en.servantAttack = a; break; } } catch (e) {} }
      if (!plan) continue;
      en.servantState = 'windup'; const wu = plan.telegraph;
      run(atk + '-windup', wu, 3, (k) => { en.servantT = wu * (1 - k); }, yaw);
      en.servantState = 'strike';
      run(atk + '-strike', plan.active, 4, (k) => { en.servantT = plan.active * (1 - k); }, yaw);
      en.servantState = 'recover';
      run(atk + '-recover', 0.6, 2, (k) => { en.servantT = 0.6 * (1 - k); }, yaw);
      en.servantState = 'idle';
    }
    en.group.parent.remove(en.group);
    return { rows, slip };
  }, { kind, OLD });
  const p2 = await browser.newPage({ viewport: { width: 1200, height: 100 } });
  await p2.setContent('<body style="margin:0;background:#fff;font:12px sans-serif;width:1200px">' + Object.entries(res.rows).map(([n, a]) => `<div style="display:inline-block;margin:0 6px 4px 0"><div>${n}</div>${a.map(u => `<img src="${u}" width="130">`).join('')}</div>`).join(''));
  await p2.screenshot({ path: `${OUT}/${kind}.jpg`, type: 'jpeg', quality: 90, fullPage: true });
  await p2.close();
  console.log(kind, JSON.stringify(res.slip));
}
await browser.close();
