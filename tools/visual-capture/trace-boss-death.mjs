// ボス撃破の 1 フレームの止まりを追う(ROAD-ENEMY-DESIGN-001 性能)。usage: VC_BASE=... node tools/visual-capture/trace-boss-death.mjs <scenario> [waypoint]
// 8 秒でボス・中ボスの HP を 1 にして攻撃し、150ms を超えたフレーム・点光源の数の変化・新しいシェーダの差(cacheKey のどの欄か)を出す
import { chromium } from 'playwright';
const BASE = process.env.VC_BASE || 'http://localhost:5175/';
const [sc, wp, mode] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--headless','--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__q={state, get renderer(){return renderer;}, get scene(){return scene;}, get enemies(){return enemies;}, get world(){return currentWorldKey;}, keys(){ return renderer.info.programs.map(p=>p.cacheKey); }};
  (function(){ window.__ev=[]; for (const n of ['finishEnemyDeath','onBossDefeated','maybeDropEquipmentAt','spawnItemDrop','startDeathFall','spawnLog','grantXP']) { try { const f = eval(n); const w = function(){ const t=performance.now(); const p0=renderer.info.programs.length; const r=f.apply(this, arguments); window.__ev.push({n, t:Math.round(t), ms:+(performance.now()-t).toFixed(1), dp: renderer.info.programs.length-p0}); return r; }; eval(n + ' = w'); } catch(e){ window.__ev.push({n, err:String(e)}); } } })();
  window.__lc=[]; window.__plv = () => { const out=[]; scene.traverseVisible(o=>{ if(o.isPointLight && o.layers.test(camera.layers)) out.push(o); }); return out; };
  (function(){ const _a = animate; window.__long=[]; animate = function(){ const t=performance.now(); const p0=renderer.info.programs.length; const L0=window.__Lp||window.__plv(); _a(); const L1=window.__plv(); window.__Lp=L1; if(L0.length!==L1.length){ const add=L1.filter(l=>!L0.includes(l)), rem=L0.filter(l=>!L1.includes(l)); const desc=l=>{ const ch=[]; let o=l; while(o&&o!==scene){ ch.push(o.name||o.type); o=o.parent; } const p=new THREE.Vector3(); l.getWorldPosition(p); return l.type+'@'+p.x.toFixed(0)+','+p.z.toFixed(0)+' '+ch.slice(0,4).join('<'); }; window.__lc.push({t:Math.round(t), n0:L0.length, n1:L1.length, add:add.slice(0,20).map(desc), rem:rem.slice(0,20).map(desc)}); } const d=performance.now()-t; if(d>150) window.__long.push({t:Math.round(t), d:Math.round(d), p0, p1:renderer.info.programs.length, dlg:!!state.dialogueActive, cut:!!(typeof cutscene!=='undefined' && cutscene), pos:[+state.pos.x.toFixed(1), +state.pos.z.toFixed(1)]}); }; })();` }); });
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex');
await page.click('#open-testmode-btn'); await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]'); await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__q && window.__q.world, null, { timeout: 90000 });
await page.waitForTimeout(6000);
const t0 = await page.evaluate(() => { window.__long.length = 0; window.__k0 = window.__q.keys(); return performance.now(); });
let halved = false;
for (let i = 0; i < 80; i++) {
  const el = await page.evaluate(t => performance.now() - t, t0);
  if (!halved && el > 8000) { halved = true; const th = await page.evaluate(() => { for (const e of window.__q.enemies) if (e && !e.dead && (e.isBoss || e.midbossName) && e.hpMax) e.hp = 1; return performance.now(); }); console.log('halve at', Math.round(th - t0)); }
  await page.keyboard.down('KeyJ'); await page.waitForTimeout(180); await page.keyboard.up('KeyJ'); await page.waitForTimeout(220);
  const st = await page.evaluate(() => { const q = window.__q, s = q.state; s.hp = s.maxHp || s.hp; const al = q.enemies.filter(e => e && !e.dead && !e.dormant); let b = null, bd = 1e9; for (const e of al) { const d = e.group.position.distanceTo(s.pos); if (d < bd) { bd = d; b = e; } } if (b) { const dx = b.group.position.x - s.pos.x, dz = b.group.position.z - s.pos.z; s.facing = Math.atan2(dx, dz); if (bd > 2.2) s.camYaw = Math.atan2(-dx, -dz); } return { near: bd, dlg: !!s.dialogueActive }; });
  if (st.dlg) { await page.mouse.click(422, 350); }
  else if (st.near > 2.2 && st.near < 40) { await page.keyboard.down('KeyW'); await page.waitForTimeout(260); await page.keyboard.up('KeyW'); }
  if (el > 22000) break;
}
const r = await page.evaluate(t0 => ({ long: window.__long.map(l => ({ ...l, t: l.t - Math.round(t0) })), lc: window.__lc.map(e=>({...e,t:e.t-Math.round(t0)})), ev: window.__ev.map(e => ({...e, t: e.t - Math.round(t0)})), names: window.__q.renderer.info.programs.filter(p=>!window.__k0.includes(p.cacheKey)).map(p=>p.name), nu: window.__q.keys().filter(k => !window.__k0.includes(k)), k0: window.__k0 }), t0);
console.log(JSON.stringify(r.long));
console.log(JSON.stringify(r.lc.filter(e=>e.t>-8000),null,1)); console.log('new programs', r.nu.length, JSON.stringify(r.names)); console.log(JSON.stringify(r.ev.filter(e=>e.n!=='grantXP'||e.ms>5)));
const diffs = {};
for (const k of r.nu) { const x = k.split(','); let best = null, bd = 1e9; for (const o of r.k0) { const y = o.split(','); if (y.length !== x.length) continue; const d = x.map((v, i) => v === y[i] ? -1 : i).filter(i => i >= 0); if (d.length < bd) { bd = d.length; best = { y, d }; } } const sig = best ? best.d.map(i => `${i}:${best.y[i].slice(0,30)}→${x[i].slice(0,30)}`).join(' ') : 'nomatch:' + x.slice(0, 3).join(','); diffs[sig] = (diffs[sig] || 0) + 1; }
console.log(JSON.stringify(diffs, null, 1)); { const k=r.nu[0]; const x=k.split(','); let best=null,bd=1e9; for(const o of r.k0){const y=o.split(','); if(y.length!==x.length) continue; const d=x.filter((v,i)=>v!==y[i]).length; if(d<bd){bd=d;best=y;}} console.log(x.map((v,i)=>i+'='+String(v).slice(0,25)+(best&&best[i]!==v?'  <<< '+String(best[i]).slice(0,25):'')).join('\n')); }
await browser.close();
