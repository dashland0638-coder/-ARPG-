/* ENEMY-REBUILD-001 館の主: 作り直した姿の動きを、AI の状態(lordState / lordAttack / phase)を順に置いて連続で撮り、足の滑りを測る道具。
   node tools/visual-capture/lord-motion.mjs 出力フォルダ [絞り込み,…] [old]      開発サーバーを先に起動。old = 以前の姿 */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], ONLY = (process.argv[3] || '').split(',').filter(Boolean), OLD = process.argv[4] === 'old';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
page.on('pageerror', e => console.log('pageerror', e.message));
let logs = 0;
page.on('console', m => { if (m.type() === 'error' && logs++ < 4) console.log('console', m.text().slice(0, 400)); });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__fs = { state, THREE, buildBoss, wearFoeFigure, updateBossAnim, poseFoeFigure, lordPinBody, lordAttackPlan, LORD_SPLIT_SEC, LORD_MERGE_SEC,
    applyFoeVisual: (g)=> applyFoeVisual(g, (x,y,z)=> new THREE.Vector3(x,y,z)), get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;} };` });
});
await page.goto(BASE + '?dev=1' + (OLD ? '&foe=old' : '&foe=new'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__fs && window.__fs.player, null, { timeout: 90000 });
await page.waitForTimeout(1200);
const res = await page.evaluate(async ({ OLD, ONLY }) => {
  const g = window.__fs, T = g.THREE, dt = 1 / 60;
  const at = new T.Vector3(g.state.pos.x + 7, g.state.pos.y, g.state.pos.z + 7);
  const en = g.buildBoss(at.clone(), {});
  if (!OLD) for (let i = 0; i < 200 && !en.figure; i++) { en.figure = undefined; g.wearFoeFigure(en); if (!en.figure) await new Promise(r => setTimeout(r, 50)); }
  g.applyFoeVisual(en.group);
  en.lordState = 'idle'; en.phase = 1; en.triggered = true;
  const F = en.figure, R = g.renderer;
  const big = {};
  const shot = (yaw, o = {}, W = 230, HH = 240) => {
    const cam = new T.PerspectiveCamera(28, W / HH, 0.05, 300), H = o.h || 4.3, d = H * 0.62 / Math.tan(14 * Math.PI / 180);
    const p = o.at || en.group.position, y = o.y || H * 0.46;
    cam.position.set(p.x + Math.sin(yaw) * d, y + H * 0.2, p.z + Math.cos(yaw) * d); cam.lookAt(p.x, y, p.z); cam.updateMatrixWorld();
    const s = R.getSize(new T.Vector2()), pv = g.player.visible; g.player.visible = !!o.player; R.setSize(W, HH, false); R.render(g.scene, cam); const u = R.domElement.toDataURL('image/png'); R.setSize(s.x, s.y, false); g.player.visible = pv; return u;
  };
  const legs = F ? F.L.legs : [], feet = legs.map(l => F.L.rig.at(l.ankle).b);
  const rows = {}, slip = {}, cane = {};
  const run = (name, sec, frames, f, yaw, o) => {
    const n = Math.round(sec / dt), pick = new Set(Array.from({ length: frames }, (_, i) => Math.round((i + 0.5) * n / frames)));
    const skip = ONLY.length && !ONLY.some(q => name.includes(q));
    rows[name] = []; let sum = 0, cnt = 0, max = 0, prev = null, low = 9; const v = new T.Vector3();
    for (let i = 0; i < n; i++) {
      f(i / n, i * dt); g.updateBossAnim(en, dt); g.lordPinBody(en, en.parts); if (F) g.poseFoeFigure(en, dt); en.group.updateMatrixWorld(true);
      if (F) {
        const now = feet.map(b => b.getWorldPosition(v).clone());
        if (prev && i > 20) now.forEach((q, j) => { if (legs[j].up < 0.004) { const s = Math.hypot(q.x - prev[j].x, q.z - prev[j].z) / dt; sum += s; cnt++; max = Math.max(max, s); } });
        prev = now;
        low = Math.min(low, F.cane.mesh.localToWorld(v.set(0, -1.43, 0)).y - at.y);
      }
      if (pick.has(i) && !skip) rows[name].push(shot(yaw, o));
    }
    if (skip) delete rows[name];
    slip[name] = cnt ? [+(sum / cnt).toFixed(3), +max.toFixed(3)] : null; cane[name] = +low.toFixed(2);
  };
  const go = (v) => () => { en.group.position.z += v * dt; };
  const atk = (key, yaw, o) => {
    const p = g.lordAttackPlan(key); en.lordAttack = key;
    en.lordState = 'windup'; run(key + '-windup' + (en.phase > 1 ? en.phase : ''), p.telegraph, 3, k => { en.lordT = p.telegraph * (1 - k); }, yaw, o);
    en.lordState = 'strike'; run(key + '-strike' + (en.phase > 1 ? en.phase : ''), p.active, 3, k => { en.lordT = p.active * (1 - k); if (p.dash) en.group.position.z += p.dashSpeed * dt; }, yaw, o);
    en.lordState = 'recover'; run(key + '-recover' + (en.phase > 1 ? en.phase : ''), p.recovery, 2, k => { en.lordT = p.recovery * (1 - k); }, yaw, o);
    en.lordState = 'idle'; en.lordAttack = null; run(key + '-back' + (en.phase > 1 ? en.phase : ''), 0.6, 1, () => {}, yaw, o);
  };
  g.player.position.set(at.x - 2.2, at.y, at.z);
  run('front', 1.2, 2, () => {}, 0.0, { player: 0 });
  run('idle', 1.6, 2, () => {}, 0.6);
  run('side', 0.5, 1, () => {}, 1.57); run('back', 0.5, 1, () => {}, 2.7);
  [['front', 0, {}], ['quarter', 0.7, {}], ['side', 1.57, {}], ['back', 3.0, {}], ['face', 0.35, { h: 1.0, y: 3.02 }]].forEach(([n, yaw, o]) => { big[n] = shot(yaw, o, 520, 560); });
  run('walk', 2.0, 6, go(2.0), 1.1);
  run('stop', 0.6, 1, () => {}, 0.6);
  atk('cane', 0.7); atk('lash', -0.5); atk('bolt', 0.5);
  en.hp = en.hpMax * 0.7; run('creep', 1.2, 2, () => {}, 0.5);
  en.hp = en.hpMax * 0.6; en.phase = 2; en.lordState = 'split';
  run('split', g.LORD_SPLIT_SEC, 4, k => { en.lordT = g.LORD_SPLIT_SEC * (1 - k); }, 0.5, { h: 5.6 });
  en.lordState = 'idle'; en.lordAnchor = en.group.position.clone();
  // 分離の終わり: 群れの位置が影の側へ移る(AI と同じ)
  { const w = new T.Vector3(); en.parts.shade.getWorldPosition(w); en.group.position.set(w.x, en.group.position.y, w.z); en.parts.shade.position.set(0, en.parts.shade.position.y, 0); }
  run('alone', 1.0, 2, () => {}, 0.5, { h: 5.6 });
  big.shadow = shot(-0.5, { h: 4.9 }, 520, 560);
  run('glide', 1.2, 3, () => { en.group.position.x -= 2.6 * dt; }, 0.5, { h: 5.0 });
  run('leftbehind', 0.8, 2, () => {}, 0.4, { at: en.lordAnchor });
  atk('sweep', 0.5, { h: 5.0 }); atk('rush', 0.9, { h: 5.0 }); atk('bolt', 0.5, { h: 5.0 });
  en.group.position.copy(en.lordAnchor); en.lordAnchor = null; en.lordState = 'merge';
  run('merge', g.LORD_MERGE_SEC, 3, k => { en.lordT = g.LORD_MERGE_SEC * (1 - k); }, 0.5, { h: 5.6 });
  en.phase = 3; en.hp = en.hpMax * 0.25; en.lordState = 'idle';
  g.updateBossAnim(en, dt);
  run('phase3', 1.2, 2, () => {}, 0.5, { h: 5.0 });
  big.phase3 = shot(0.35, { h: 4.9 }, 520, 560);
  run('down', 0.9, 4, () => { en.group.rotation.x += (-Math.PI * 0.42 - en.group.rotation.x) * Math.min(1, 8 / 60); }, 0.9, { h: 5.2 }); en.group.rotation.x = 0;
  atk('cane', 0.6, { h: 5.0 });
  en.lordEchoFlash = 1; run('echo', 0.25, 2, () => {}, 0.6, { h: 5.0 }); en.lordEchoFlash = 0;
  atk('sweep', 0.5, { h: 5.0 });
  en.group.parent.remove(en.group);
  return { rows, slip, cane, big };
}, { OLD, ONLY });
const p2 = await browser.newPage({ viewport: { width: 1420, height: 100 } });
const E = Object.entries(res.rows), half = Math.ceil(E.length / 2);
for (const [i, part] of [E.slice(0, half), E.slice(half)].entries()) {
  if (!part.length) continue;
  await p2.setContent('<body style="margin:0;background:#fff;font:12px sans-serif;width:1420px">' + part.map(([n, a]) => `<div style="display:inline-block;margin:0 6px 4px 0"><div>${n}</div>${a.map(u => `<img src="${u}" width="172">`).join('')}</div>`).join('') + '</body>');
  await p2.screenshot({ path: `${OUT}/lord${i + 1}.jpg`, type: 'jpeg', quality: 88, fullPage: true });
}
for (const [n, u] of Object.entries(res.big)) fs.writeFileSync(`${OUT}/big-${n}.png`, Buffer.from(u.split(',')[1], 'base64'));
console.log('slip', JSON.stringify(res.slip)); console.log('caneLow', JSON.stringify(res.cane));
await browser.close();
