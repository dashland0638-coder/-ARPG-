/* GAME-VISUAL-REBUILD-001: UI / HUD を iPhone 横(844×390、タッチ)で撮る道具。
   使い方: node tools/visual-capture/ui.mjs <出力フォルダ>(VC_BASE で別のサーバー)
   出力: ui-title / ui-hud-field / ui-hud-combat / ui-menu / ui-dialogue / ui-testmode の png(deviceScaleFactor 2) */
import { chromium, devices } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2] || 'ui-out';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: devices['iPhone 13'].userAgent });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); const body = await r.text();
  await route.fulfill({ response: r, body: body + `\n;window.__vc = { state, get world(){return currentWorldKey;}, get enemies(){return enemies;} };` }); });
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/ui-title.png` });
await page.click('#open-testmode-btn');
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/ui-testmode.png` });
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click(`#testmode-scenario-grid [data-scenario-key="duskvillage"]`);
await page.click(`#testmode-waypoint-grid [data-waypoint-id="market"]`);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vc && window.__vc.world === 'duskvillage', null, { timeout: 90000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${OUT}/ui-dialogue.png` });
for (let i = 0; i < 40; i++) {
  if (!(await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active')))) break;
  await page.evaluate(() => document.getElementById('dialogue-overlay').click()); await page.waitForTimeout(300);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/ui-hud-field.png` });
await page.evaluate(() => { const s = window.__vc.state; s.hp = Math.round(s.maxHp * 0.42); });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${OUT}/ui-hud-combat.png` });
await page.locator('#loot-menu-btn').tap();
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/ui-menu.png` });
await browser.close();
