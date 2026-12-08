/* CHAPTER1-EXPERIENCE-REBUILD-001: 第一章の各地点を探索カメラで 844×390 に撮る(マップ端・裏側の露出の確認用)。
   使い方: SCEN=mansion|duskvillage|ghostship|clocktower|road PTS='[["名前",x,z,camYaw,y?],...]' OUT=出力先
           VC_BASE=開発サーバー VC_QUALITY=0|2 node tools/visual-capture/ch1-camera-shots.mjs
   PTS を省くと、出撃地点で4方向を撮る。各地点のカメラ距離・高さ・モードの重みも出す */
import { chromium } from 'playwright';
const BASE = process.env.VC_BASE || 'http://localhost:5182/';
const Q = +(process.env.VC_QUALITY ?? 0);
const SCEN = process.env.SCEN || 'mansion';
const OUT = process.env.OUT || '/tmp/claude-0/s/842689450127/scratchpad/ch1shots';
const FOLLOW = process.env.FOLLOW !== '0';
let PTS = JSON.parse(process.env.PTS || 'null');
const INJECT = `
;(function(){ window.__cs = { get world(){ return currentWorldKey; }, setQuality(i){ qualityIdx = i; applyQualitySetting(); },
  setFollow(on){ camFollowOn = on; },
  pos(){ return {x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.camYaw}; },
  go(x,z,yaw,y){ state.pos.set(x, y || 0, z); state.camYaw = yaw; },
  cam(){ return {dist: state.camDist, height: state.camHeight, fw: camFollowW, ow: camOverviewW, look: camLookY,
    cx: camera.position.x, cy: camera.position.y, cz: camera.position.z}; },
  calls(){ return renderer.info.render.calls; } }; })();`;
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
await page.click(`#testmode-scenario-grid [data-scenario-key="${SCEN}"]`);
if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
await page.evaluate(q => window.__cs.setQuality(q), Q);
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__cs && window.__cs.world && window.__cs.world !== 'tavern' && window.__cs.world !== 'training', null, { timeout: 90000 });
await page.evaluate(f => window.__cs.setFollow(f), FOLLOW);
await page.waitForTimeout(3000);
for (let i = 0; i < 10; i++) { await page.mouse.click(422, 350); await page.waitForTimeout(200); }
const world = await page.evaluate(() => window.__cs.world);
if (!PTS) {
  const p = await page.evaluate(() => window.__cs.pos());
  PTS = [0, 1, 2, 3].map(k => [`spawn${k}`, p.x, p.z, p.yaw + k * Math.PI / 2, p.y]);
}
for (const [name,x,z,yaw,y] of PTS){
  await page.evaluate(({x,z,yaw,y})=> window.__cs.go(x,z,yaw,y), {x,z,yaw,y});
  await page.waitForTimeout(2500);
  const cam = await page.evaluate(()=> window.__cs.cam());
  const calls = await page.evaluate(()=> window.__cs.calls());
  await page.screenshot({ path: `${OUT}/${SCEN}-${name}-${FOLLOW?'f':'c'}-q${Q}.png` });
  console.log(world, name, 'calls', calls, JSON.stringify(Object.fromEntries(Object.entries(cam).map(([k,v])=>[k, Math.round(v*100)/100]))));
}
console.log('errors', errors);
await browser.close();
