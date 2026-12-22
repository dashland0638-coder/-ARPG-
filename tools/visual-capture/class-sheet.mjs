/* CHARACTER-REBUILD-NEXT: 今のゲームの 8 体(剣士以外の 7 職 + 影の旅人)を、同じカメラ・同じ光で正面 / 45° / 左の側面 / 背面から撮る。
   使い方(開発サーバーを先に起動): node tools/visual-capture/class-sheet.mjs <出力フォルダ> [名前,名前...] */
import { chromium } from 'playwright';
import fs from 'fs';
const [OUT, ONLY] = process.argv.slice(2);
if (!OUT) throw new Error('usage: class-sheet.mjs OUT [names]');
fs.mkdirSync(OUT, { recursive: true });
const JOBS = { warknight: ['warrior', 1], thief: ['rogue', 0], berserker: ['rogue', 1], mage: ['mage', 0], sorcerer: ['mage', 1], archer: ['archer', 0], hawkeye: ['archer', 1], wanderer: null };
const W = 440, H = 640;
const save = { v: 2, selectedClass: 'rogue', selectedGender: 'male', selectedPersonality: 'cautious', playerName: '—', allocPoints: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 },
  level: 5, xp: 0, xpToNext: 999999, levelGrowth: { vit: 0, str: 0, mag: 0, mnd: 0, agi: 0, foc: 0 }, equipLevel: 0, inventory: { gold: 500, gem: 0, potion: 3, shard: 0, mppotion: 1 },
  equipmentInventory: [], equipped: { weapon: null, upper: null, lower: null }, skills: {}, ranks: {}, freeRanks: 0, unlockedSphereNodes: ['root'], spherePoints: 0, bossClears: {}, learnedBossAbilities: [],
  equippedBossAbilities: [], learnedBossSkills: [], scenarioClears: { mansion: 1, duskvillage: 1, ghostship: 1, clocktower: 1, road: 1 }, clearedScenarios: {}, routeCombosSeen: {}, smithJoined: true, smithGreeted: true };
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
async function one(name) {
  const page = await b.newPage({ viewport: { width: W, height: H } });
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + '\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;} };' }); });
  if (!JOBS[name]) await page.addInitScript(p => localStorage.setItem('soulforge_save_v1', p), JSON.stringify(save));
  await page.goto(process.env.VC_BASE || 'http://localhost:5173/');
  await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
  const click = async s => { await page.waitForSelector(s, { state: 'attached' }); await page.evaluate(s => document.querySelector(s).click(), s); };
  if (JOBS[name]) {
    await click('#open-testmode-btn'); await click('#testmode-rules-grid [data-test-rules="legacy"]'); await click(`.class-card[data-key="${JOBS[name][0]}"]`);
    await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
    await page.evaluate(i => document.querySelectorAll('#testmode-job-grid .testmode-job-card')[i].click(), JOBS[name][1]);
    await click('#testmode-start-btn');
  } else await click('#cc-continue-btn');
  await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  for (const yaw of [0, 45, 90, 180]) {
    const u = await page.evaluate(([yaw, W, H]) => {
      const g = window.__vc, T = g.THREE, p = g.player.position, a = g.player.rotation.y + yaw * Math.PI / 180, hid = [];
      g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
      const cam = new T.PerspectiveCamera(26, W / H, .05, 200), S = new T.Scene(), par = g.player.parent;
      cam.position.set(p.x + Math.sin(a) * 7.6, p.y + 1.8, p.z + Math.cos(a) * 7.6); cam.lookAt(p.x, p.y + 1.45, p.z);
      const fog = g.scene.fog; g.scene.fog = null;
      const kids = g.scene.children.filter(o => o.visible && o !== g.player && !o.isLight); kids.forEach(o => { o.visible = false; });
      const bg = g.scene.background; g.scene.background = new T.Color(0x3a3f4a);
      g.renderer.render(g.scene, cam); const u = g.renderer.domElement.toDataURL('image/png');
      g.scene.background = bg; g.scene.fog = fog; kids.concat(hid).forEach(o => { o.visible = true; }); return u;
    }, [yaw, W, H]);
    fs.writeFileSync(`${OUT}/${name}-${yaw}.png`, Buffer.from(u.split(',')[1], 'base64'));
  }
  await page.close(); console.log(name);
}
const names = ONLY ? ONLY.split(',') : Object.keys(JOBS);
await Promise.all([0, 1].map(async () => { while (names.length) await one(names.shift()); }));
await b.close();
