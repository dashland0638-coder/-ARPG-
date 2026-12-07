/* ROAD-ENEMY-DESIGN-001 性能: 章1 の本編の各シナリオ・地点で、実際に作られた敵(種類・役割・部屋・ボス)と描画の要素を数える。
   ゲームのコードは変えない(連結スクリプトの末尾で buildEnemy / buildBoss の束縛に「何として作ったか」の印を付けるだけ)。
   使い方: node tools/visual-capture/ch1-inventory.mjs <出力.json>   (VC_BASE で別のサーバー) */
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2] || 'ch1-inventory.json';
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const POINTS = [
  ['mansion', ''], ['mansion', 'bosshall'],
  ['duskvillage', ''], ['duskvillage', 'boss'],
  ['ghostship', ''], ['ghostship', 'bosshold'],
  ['clocktower', ''], ['clocktower', 'bossante'],
  ['road', ''], ['road', 'moor'], ['road', 'vale'], ['road', 'mountain'], ['road', 'end'],
];
const INJECT = `
;(function(){
  const label = v => v ? [v.theme || '', v.foeKind || v.villageKind || v.shipRole || v.look || v.mansionKind || '', v.atkType || '', v.strongMob ? 'strong' : '', v.guardian ? 'guard' : '', v.midbossName ? 'midboss' : ''].filter(Boolean).join('/') : '?';
  const _be = buildEnemy; buildEnemy = function(p, v){ const en = _be(p, v); en.group.userData.__inv = label(v); return en; };
  const _bb = typeof buildBoss === 'function' ? buildBoss : null;
  if(_bb) buildBoss = function(){ const en = _bb.apply(this, arguments); if(en && en.group) en.group.userData.__inv = 'BOSS:' + ((arguments[1] && (arguments[1].kind || arguments[1].name)) || ''); return en; };
  window.__iv = { state, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get enemies(){return enemies;}, get world(){return currentWorldKey;} };
})();`;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--headless','--no-sandbox'] });
const out = {};
for (const [sc, wp] of POINTS) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + INJECT }); });
  try {
    await page.goto(BASE + '?dev=1');
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex');
    await page.click('#open-testmode-btn'); await page.click('#testmode-rules-grid [data-test-rules="current"]');
    await page.click('#testmode-chapter-grid [data-chapter-id="ch1"]'); await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
    if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
    if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__iv && window.__iv.world, null, { timeout: 90000 });
    await page.waitForTimeout(6000);
    const r = await page.evaluate(() => {
      const q = window.__iv, R = q.renderer;
      const ens = q.enemies.filter(e => e && !e.dead);
      const byKind = {}, byRoom = {};
      let bossTris = 0;
      const tris = root => { let t = 0; root.traverse(o => { if (o.isMesh && o.geometry) { const ix = o.geometry.index; t += (ix ? ix.count : o.geometry.attributes.position.count) / 3; } }); return Math.round(t); };
      ens.forEach(e => { const k = e.isBoss ? 'BOSS' + (e.group.userData.__inv ? ':' + e.group.userData.__inv : '') : (e.group.userData.__inv || '?'); byKind[k] = (byKind[k] || 0) + 1; const room = e.roomTag || e.gateTag || '(none)'; byRoom[room] = (byRoom[room] || 0) + 1; if (e.isBoss) bossTris = Math.max(bossTris, tris(e.group)); });
      const foeTris = ens.filter(e => !e.isBoss).map(e => tris(e.group));
      let meshes = 0, transparent = 0, castShadow = 0, lights = 0, points = 0, instanced = 0;
      q.scene.traverse(o => { if (o.isLight) { lights++; if (o.isPointLight && o.intensity > 0) points++; } if (o.isMesh) { meshes++; if (o.isInstancedMesh) instanced++; const m = o.material; if (m && (Array.isArray(m) ? m.some(x => x.transparent) : m.transparent)) transparent++; if (o.castShadow) castShadow++; } });
      return { world: q.world, enemies: ens.length, dormant: ens.filter(e => e.dormant).length, byKind, byRoom, foeTrisMax: Math.max(0, ...foeTris), bossTris,
        scene: { meshes, transparent, castShadow, lights, pointLightsOn: points, instanced, shadowMap: R.shadowMap.enabled }, frame: { calls: R.info.render.calls, tris: R.info.render.triangles, programs: R.info.programs.length } };
    });
    out[sc + (wp ? ':' + wp : '')] = r; console.log(sc, wp, JSON.stringify(r));
  } catch (e) { out[sc + ':' + wp] = { failed: String(e).slice(0, 200) }; console.log(sc, wp, 'FAILED', String(e).slice(0, 150)); }
  await page.close();
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
await browser.close();
