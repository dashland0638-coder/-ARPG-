/* ENEMY-REBUILD-001: 主人公・仲間・酒場の人物・全部の敵の見た目の背丈(床から頂点まで、m)を、全部の場所を建てて測る。
   node tools/visual-capture/size-audit.mjs [?への追加の指定]      開発サーバーを先に起動 */
import { chromium } from 'playwright';
const BASE = process.env.VC_BASE || 'http://localhost:5173/', Q = process.argv[2] || '';
const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 200 } });
await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await page.route('**/__legacy-core-concatenated.js*', async route => {
  const r = await route.fetch();
  await route.fulfill({ response: r, body: await r.text() + `\n;window.__sz = { state, THREE, buildWorld, WORLD_DEFS, wearFoeFigure, updateMobAnim, buildCastFigure, buildRoadTravelerFigure, baseYOf, buildEnemy, foeVariant, mansionEnemyVariant, foeVisualPass, FOE_AI, ROAD2_FOES, road2DressFoe, get folk(){return folkFigures;}, get enemies(){return enemies;}, get scene(){return scene;}, get player(){return player;} };` });
});
await page.goto(BASE + '?dev=1' + Q);
await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
await page.click('#open-testmode-btn');
await page.click('#testmode-rules-grid [data-test-rules="current"]');
await page.click('.class-card[data-key="warrior"]');
await page.click('#testmode-start-btn');
await page.waitForFunction(() => window.__sz && window.__sz.player, null, { timeout: 90000 });
await page.waitForTimeout(3000);
const rows = await page.evaluate(async () => {
  const g = window.__sz, T = g.THREE, v = new T.Vector3(), out = [];
  const shown = (o, top) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === top) return true; } return true; };
  const tall = (root, floor) => {
    root.updateMatrixWorld(true); let hi = -1e9, x0 = 1e9, x1 = -1e9;
    root.traverse(o => {
      if (!o.isMesh || !shown(o, root) || !o.geometry.attributes.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || m.colorWrite === false || o.userData.isXray || o.userData.isOutline || o.userData.shadowProxy || o.userData.outlineOf) return;
      if (m.transparent && m.opacity < 0.7) return;
      const n = o.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 3000));
      for (let i = 0; i < n; i += step) { v.fromBufferAttribute(o.geometry.attributes.position, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); hi = Math.max(hi, v.y); const lx = v.x - root.position.x; x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); }
    });
    return [+(hi - floor).toFixed(2), +(x1 - x0).toFixed(2)];
  };
  out.push(['-', '主人公(剣士)', '', ...tall(g.player, g.state.pos.y || 0)]);
  await new Promise(r => setTimeout(r, 2500));
  for (const k of g.folk) out.push(['tavern', '人物 ' + k.g.userData.folk, '', ...tall(k.g, k.g.position.y)]);
  for (const key of Object.keys(g.WORLD_DEFS)) {
    if (key === 'tavern') continue;
    try { g.buildWorld(key); } catch (e) { out.push([key, 'ERR ' + e.message]); continue; }
    await new Promise(r => setTimeout(r, 30));
    const seen = new Set();
    for (const e of g.enemies) {
      const M = e.mob || {}, kind = M.mansionKind || M.foeKind || M.duskKind || M.seaKind || (M.theme || '') + ':' + (e.atkType || '');
      const tag = e.isBoss ? 'BOSS' : e.midbossName ? 'MID ' + e.midbossName : e.strongMob ? 'STRONG' : '';
      const id = [kind, e.key || '', tag, e.name || '', e.baseColor, e.group.scale.y].join('|');
      if (seen.has(id)) continue; seen.add(id);
      if (e.mob && e.mob.mansionKind) for (let n = 0; n < 60 && !e.figure; n++) { g.wearFoeFigure(e); if (e.figure === null) break; if (!e.figure) await new Promise(r => setTimeout(r, 40)); }
      if (e.figure) g.updateMobAnim(e, 1 / 60);
      out.push([key, kind + (e.key ? ' ' + e.key : ''), tag, ...tall(e.group, g.baseYOf(e)), 'x' + e.group.scale.y, 'r' + (+e.hitRadius).toFixed(2)]);
    }
  }
  // 配置に頼らず、決まった種類を 1 体ずつ建てて測る(後から出る敵・道の敵)
  const one = (key, name, mk) => { const e = mk(); g.enemies.push(e); g.foeVisualPass(); for (let i = 0; i < 10; i++) g.updateMobAnim(e, 1 / 60); out.push([key, name, e.midbossName ? 'MID' : e.strongMob ? 'STRONG' : '', ...tall(e.group, g.baseYOf(e)), 'x' + e.group.scale.y.toFixed(2), 'r' + (+e.hitRadius).toFixed(2)]); g.enemies.pop(); e.group.parent.remove(e.group); };
  const at = () => g.state.pos.clone(), st = { hp: 100, atk: 1, xp: 0 };
  for (const k of Object.keys(g.FOE_AI)) for (const x of [{}, { strongMob: true }]) one('種類', k, () => g.buildEnemy(at(), g.foeVariant(k, Object.assign({}, st, x))));
  one('種類', 'warden', () => g.buildEnemy(at(), g.mansionEnemyVariant('warden', st)));
  for (const k of Object.keys(g.ROAD2_FOES)) one('道', k, () => { const v = g.ROAD2_FOES[k], e = g.buildEnemy(at(), v); if (v.scale) e.group.scale.multiplyScalar(v.scale); if (v.look) g.road2DressFoe(e, v); return e; });
  return out;
});
for (const r of rows) console.log(r.join('\t'));
await browser.close();
