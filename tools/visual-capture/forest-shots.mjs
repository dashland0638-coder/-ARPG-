/* ENVIRONMENT-FIX-001 森の洋館の森: 道の各地点を 844×390 で撮る(見た目の確認用)。
   使い方: PTS='[["名前",x,z,camYaw,"sight"?],...]' OUT=出力先 VC_BASE=開発サーバー VC_QUALITY=0|2 node tools/visual-capture/forest-shots.mjs
   "sight" を付けた地点では洋館の初見の演出を起こしてから撮る */
import { chromium } from 'playwright';
const BASE = process.env.VC_BASE || 'http://localhost:5181/';
const Q = +(process.env.VC_QUALITY ?? 0);
const OUT = process.env.OUT || '/tmp/claude-0/s/842689450127/scratchpad/shots';
const PTS = JSON.parse(process.env.PTS || '[]');
const INJECT = `
;(function(){ window.__fs = { get world(){ return currentWorldKey; }, setQuality(i){ qualityIdx = i; applyQualitySetting(); },
  go(x,z,yaw){ state.pos.set(x,0,z); state.camYaw = yaw; }, mood(){ return {fog: scene.fog.density, hemi: hemiLight.intensity, sun: sunLight.intensity}; },
  sight(){ playForestSighting(); }, }; })();`;
const browser = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--headless','--no-sandbox'] });
const page = await browser.newPage({ viewport:{width:844,height:390}, deviceScaleFactor: Q===2?2:1 });
const errors=[]; page.on('pageerror', e=>errors.push(e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + INJECT }); });
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 60000 }).catch(e=>{ console.log('ERR', errors); throw e; });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]');
await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
await page.evaluate(q => window.__fs.setQuality(q), Q);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__fs && window.__fs.world === 'mansion', null, { timeout: 90000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 10; i++) { await page.mouse.click(422, 350); await page.waitForTimeout(200); }
for (const [name,x,z,yaw,extra] of PTS){
  await page.evaluate(({x,z,yaw})=> window.__fs.go(x,z,yaw), {x,z,yaw});
  await page.waitForTimeout(2500);
  if(extra==='sight'){ await page.evaluate(()=> window.__fs.sight()); await page.waitForTimeout(1600); }
  const mood = await page.evaluate(()=> window.__fs.mood());
  await page.screenshot({ path: `${OUT}/${name}-q${Q}.png` });
  console.log(name, JSON.stringify(mood));
}
console.log('errors', errors);
await browser.close();
