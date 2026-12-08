/* ENVIRONMENT-FIX-001 神殿の移動床: 乗っているだけ(入力なし)の間に、歩きの層(vr2G.moving)が立つか・足が置き直されるかを測る。
   ゲームのコードは変えない。使い方: node tools/visual-capture/platform-gait.mjs [クラス] (VC_BASE) */
import { chromium } from 'playwright';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const CLS = process.argv[2] || 'warrior';
const INJECT = `
;window.__pg = {
  plats(){ return platforms.filter(p => p.move).map(p => ({ x: (p.minX + p.maxX) / 2, z: (p.minZ + p.maxZ) / 2, y: p.y, axis: p.move.axis })); },
  ride(i){ const p = platforms.filter(q => q.move)[i]; state.pos.set((p.minX + p.maxX) / 2, p.y, (p.minZ + p.maxZ) / 2); state.grounded = true; state.yVel = 0; state.moveInput.x = 0; state.moveInput.y = 0; },
  sample(){ const F = vr2G.feet || {}; return { moving: !!vr2G.moving, speed: +(vr2G.speed || 0).toFixed(2), x: +state.pos.x.toFixed(2), z: +state.pos.z.toFixed(2), grounded: state.grounded,
    planted: ['L','R'].map(s => F[s] ? (F[s].planted ? 1 : 0) : -1).join(''), stride: +strideT.toFixed(2) }; },
};`;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + INJECT }); });
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="extra"]');
await page.click('#testmode-scenario-grid [data-scenario-key="temple"]');
await page.click(`.class-card[data-key="${CLS}"]`);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__pg && typeof platforms !== 'undefined' && platforms.some(p => p.move), null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(2500);
for (let i = 0; i < 8; i++) { await page.mouse.click(422, 350); await page.waitForTimeout(150); }
const plats = await page.evaluate(() => window.__pg.plats());
await page.evaluate(() => window.__pg.ride(0));
const rows = [];
for (let i = 0; i < 40; i++) { await page.waitForTimeout(150); rows.push(await page.evaluate(() => window.__pg.sample())); }
const moving = rows.filter(r => r.moving).length, unplant = rows.filter(r => r.planted !== '11').length;
const dist = Math.hypot(rows.at(-1).x - rows[0].x, rows.at(-1).z - rows[0].z);
console.log(JSON.stringify({ cls: CLS, plats: plats.length, samples: rows.length, gaitMoving: moving, feetLifted: unplant, maxSpeed: Math.max(...rows.map(r => r.speed)), carried: +dist.toFixed(2), onGround: rows.filter(r => r.grounded).length, errors }));
console.log(rows.slice(0, 12).map(r => `${r.moving ? 'M' : '.'}${r.planted} v${r.speed}`).join(' '));
await browser.close();
