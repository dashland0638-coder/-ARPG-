/* 山道の野営地で、加入前の人物(座る・立って歩く)と、加入後に焚き火のそばへ立つ仲間を撮る。
   node tools/visual-capture/tavern-world.mjs <出力フォルダ> [VC_QUERY] */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'tavern-world-out', BASE = process.env.VC_BASE || 'http://localhost:5173/', DSF = +(process.env.VC_DSF || 2);
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: DSF });
page.on('pageerror', e => console.log('ERR', e.message));
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `
;window.__vw = {
  go(x, z){ state.pos.set(x, road2GroundAt(x, z) ?? 0, z); state.vel.set(0,0,0); state.yVel = 0; state.grounded = true; lastSolid = state.pos.clone(); },
  busy(){ road2MeetingActive = true; road2TalkCount['R4-00'] = 1; }, stands(){ road2StrangerStands(); }, join(){ road2Join(); },
  at(){ return road2Stranger ? road2Stranger.position.toArray() : null; },
  party(){ return road2CompanionFigs.map(f=> f.position.toArray()); },
  shot(p, t, fov){ const c = new THREE.PerspectiveCamera(fov, 844/390, .1, 300); c.layers.mask = camera.layers.mask; c.position.fromArray(p); c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true; renderer.render(scene, c); return renderer.domElement.toDataURL('image/jpeg', .92); },
};` });
});
await page.goto(BASE + (process.env.VC_QUERY || '?dev=1'));
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 60000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-scenario-grid [data-scenario-key="road"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__vw && window.__vw.at(), null, { timeout: 60000 });
const save = (n, u) => fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
const near = async (n, p, dx, dy, dz, h, fov = 36) => save(n, await page.evaluate(a => window.__vw.shot(...a), [[p[0] + dx, p[1] + dy, p[2] + dz], [p[0], p[1] + h, p[2]], fov]));
await page.evaluate(() => { window.__vw.busy(); window.__vw.go(1091.5, 470); });
await page.waitForTimeout(3500);
let p = await page.evaluate(() => window.__vw.at());
await near('camp-sit', p, -1.6, 1.5, -3.2, .8);
await near('camp-sit-back', p, 2.4, 1.6, 2.6, .8);
await page.evaluate(() => window.__vw.stands());
for (let i = 0; i < 4; i++) { p = await page.evaluate(() => window.__vw.at()); await near('camp-walk' + i, p, 2.8, 1.5, -2.2, 1.2, 40); await page.waitForTimeout(120); }
await page.waitForTimeout(2500);
p = await page.evaluate(() => window.__vw.at());
await near('camp-stand', p, 2.4, 1.5, 2.2, 1.2, 40);
await page.evaluate(() => window.__vw.join());
await page.waitForTimeout(3500);
const party = await page.evaluate(() => window.__vw.party());
for (const [i, q] of party.entries()) { const dx = 1094 - q[0], dz = 458 - q[2], d = Math.hypot(dx, dz); await near('camp-party' + i, q, dx / d * 3.2 - dz / d * 1.8, 1.7, dz / d * 3.2 + dx / d * 1.8, 1.25, 42); }
console.log(JSON.stringify({ stranger: p, party }));
await browser.close();
