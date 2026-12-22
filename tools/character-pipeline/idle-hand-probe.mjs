/* CHARACTER-REBUILD-003 stage 2 (G3/G6): where the hands are in the game's idle pose, relative to the player.
   The costume GLB's rest pose hangs the arms straight down (rig: hand x = ±0.30 m), which puts the hands against
   the hips; the game's idle animation moves them. This reads the skinned costume's hand bones in the game, over
   2 s of idle, in the player's local frame (metres, three-style: x side, y up, z forward).

   Usage (dev server started by the caller, or VC_BASE): node tools/character-pipeline/idle-hand-probe.mjs [--glb GLB] */
import { chromium } from 'playwright';
import fs from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const GLB = arg('--glb', null);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
if (GLB) {
  const body = fs.readFileSync(GLB);
  await page.route('**/models/characters/warrior/warrior_main.glb*', r => r.fulfill({ status: 200, contentType: 'model/gltf-binary', body }));
}
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: (await r.text()) + `
;window.__probe = () => {
  const out = {}; const inv = new THREE.Matrix4().copy(player.matrixWorld).invert(); const v = new THREE.Vector3();
  player.updateMatrixWorld(true);
  player.traverse(o => { if (!o.isSkinnedMesh || !o.visible) return;
    for (const b of o.skeleton.bones) if (/^(hand|hip|elbow|shoulder)[LR]$/.test(b.name) && !out[b.name]) {
      b.getWorldPosition(v); v.applyMatrix4(inv); out[b.name] = [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]; } });
  // the player group may be scaled: report the scale so the numbers can be read in model metres
  const s = new THREE.Vector3(); player.getWorldScale(s); out.scale = +s.x.toFixed(3);
  return out;
};` });
});
await page.goto(BASE + '?dev=1');
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__probe && window.__costume, null, { timeout: 90000 });
await page.evaluate(() => window.__costume.ready());
await page.waitForTimeout(2500);
const samples = [];
for (let i = 0; i < 20; i++) { samples.push(await page.evaluate(() => window.__probe())); await page.waitForTimeout(100); }
const range = (k, j) => { const a = samples.map(s => s[k] && s[k][j]).filter(x => x != null); return [Math.min(...a), Math.max(...a)]; };
const res = {};
for (const k of Object.keys(samples[0]).filter(k => k !== 'scale')) res[k] = { x: range(k, 0), y: range(k, 1), z: range(k, 2) };
res.scale = samples[0].scale;
console.log(JSON.stringify(res));
await browser.close();
