/* GAME-VISUAL-REBUILD-001: 各ロケーションの実プレイ動画(iPhone 横 844×390、ゲームのカメラ)。
   本編と同じテストモードの入口から入り、キー入力で歩く・向きを変える・一番近い敵へ寄って攻撃・回避する。
   ゲームのコードは変えない(locations.mjs と同じく、連結スクリプトの末尾に参照用の window.__vc を足すだけ)。

   使い方(開発サーバーを先に起動): node tools/visual-capture/playvideo.mjs <出力フォルダ> [シナリオkey,...]
   出力: <シナリオ>.webm(Playwright の録画。ヘッドレスのソフトウェア描画なので fps は実機より低い) */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'visual-video-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390;
fs.mkdirSync(OUT, { recursive: true });

const RUNS = [
  ['tavern', ''], ['training', ''],
  ['mansion', ''], ['duskvillage', 'plaza'], ['ghostship', 'mess'], ['clocktower', 'f2shop'],
  ['road', 'moor'], ['temple', ''], ['waterway', ''], ['conservatory', ''],
];
const CHAPTER = { mansion: 'ch1', duskvillage: 'ch1', ghostship: 'ch1', clocktower: 'ch1', road: 'ch1', temple: 'extra', waterway: 'extra', conservatory: 'extra' };

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const closeDialogues = async (page, n = 30) => {
  for (let i = 0; i < n; i++) {
    if (!(await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active')))) return;
    await page.evaluate(() => document.getElementById('dialogue-overlay').click()); await page.waitForTimeout(250);
  }
};
const hold = async (page, keys, ms) => {
  for (const k of keys) await page.keyboard.down(k);
  const end = Date.now() + ms;
  while (Date.now() < end) { await closeDialogues(page, 2); await page.waitForTimeout(200); }
  for (const k of keys) await page.keyboard.up(k);
};
for (const [sc, wp] of RUNS) {
  if (FILTER.length && !FILTER.includes(sc)) continue;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: OUT, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch(); const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;window.__vc = { state, get player(){return player;}, get enemies(){return enemies;}, returnToTownNow, get world(){return currentWorldKey;} };` });
  });
  try {
    await page.goto(BASE + '?dev=1');
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="current"]');
    if (sc !== 'training' && sc !== 'tavern') {
      await page.click(`#testmode-chapter-grid [data-chapter-id="${CHAPTER[sc]}"]`);
      await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
      if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
      if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    } else {
      await page.click('.class-card[data-key="warrior"]');
    }
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.world, null, { timeout: 90000 });
    if (sc === 'tavern') { await page.waitForTimeout(1500); await page.evaluate(() => window.__vc.returnToTownNow(false)); }
    await page.waitForTimeout(3000);
    await closeDialogues(page);
    // 探索: 前へ歩く → 斜めに曲がる → 戻る(カメラが追う)
    await hold(page, ['KeyW'], 2600);
    await hold(page, ['KeyW', 'KeyD'], 1800);
    await hold(page, ['KeyS', 'KeyA'], 1800);
    // 戦闘: 一番近い敵へ寄って攻撃・回避
    const near = await page.evaluate(() => {
      const g = window.__vc; const es = (g.enemies || []).filter(e => e && e.hp > 0 && e.group && e.group.visible !== false);
      let best = null, bd = 1e9;
      for (const e of es) { const p = e.group.position; const d = p.distanceTo(g.state.pos); if (d < bd && Math.abs(p.y - g.state.pos.y) < 2) { bd = d; best = e; } }
      if (!best || bd > 40) return false;
      const p = best.group.position; const dx = g.state.pos.x - p.x, dz = g.state.pos.z - p.z; const l = Math.hypot(dx, dz) || 1;
      g.state.pos.set(p.x + dx / l * 3.2, g.state.pos.y, p.z + dz / l * 3.2);
      g.state.facing = Math.atan2(-dx, -dz);
      return true;
    });
    if (near) {
      await page.waitForTimeout(800);
      for (let i = 0; i < 8; i++) {
        await page.keyboard.down('KeyJ'); await page.waitForTimeout(90); await page.keyboard.up('KeyJ');
        await page.waitForTimeout(260);
        if (i === 3) { await page.keyboard.down('KeyA'); await page.keyboard.press('ShiftLeft'); await page.waitForTimeout(400); await page.keyboard.up('KeyA'); }
        await closeDialogues(page, 2);
      }
      await page.waitForTimeout(1200);
    } else {
      await hold(page, ['KeyD'], 1500);
    }
    console.log(sc, near ? 'fought' : 'explore-only', errors.length ? 'ERR ' + errors[0] : 'ok');
  } catch (e) {
    console.log(sc, 'FAILED', String(e).slice(0, 200));
  }
  const v = page.video();
  await ctx.close();
  if (v) { const p = await v.path(); fs.renameSync(p, `${OUT}/${sc}.webm`); }
}
await browser.close();
