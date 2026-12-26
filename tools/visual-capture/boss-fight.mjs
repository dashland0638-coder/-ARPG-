/* OUT-OF-CHAPTER-ENEMY-REBUILD-001: 章外のボス戦をゲームのカメラ(iPhone 横 844×390)で撮り、フレームの時間を測る道具。
   ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__bf を足すだけ)。
   テストモードでシナリオのボスの扉の前へ入り、プレイヤーをボスの正面(距離 D)へ置いて交戦させる(AI・攻撃・予兆はゲームのまま。
   プレイヤーは HP を毎回満たすだけ)。撮るもの: 最初の画 / 技の溜め(en.special が立った瞬間)/ 0.3 秒おきの連続 /
   フェーズ 2・3(HP を 64% → 29% に下げ、ゲームのフェーズ移行の処理に任せる)。
   測るもの: 交戦中のフレームの時間(p50 / p95 / p99 / 最大 / 33ms 超え)、フェーズ移行の前後 1 秒の最大、描画の回数・三角形・プログラム数。
   変更前 / 後を同じ地点・同じ待ち時間で撮れる(VC_BASE で main の worktree の開発サーバーを指す)。

   使い方: node tools/visual-capture/boss-fight.mjs <出力フォルダ> [絞り込み: waterway,conservatory,temple]
   出力: <名前>-open.png / -tell.png / -seq<0..3>.png / -p2.png / -p3.png / boss-fight.json */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'boss-fight-out';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const W = 844, H = 390, DSF = +(process.env.VC_DSF || 1);
fs.mkdirSync(OUT, { recursive: true });

// [名前, シナリオ, 地点, ボスの key, プレイヤーを置く距離]
const SCENES = [
  ['waterway-boss', 'waterway', 'bossdoor', 'waterwayTurtle', 10],
  ['conservatory-boss', 'conservatory', 'bossdoor', 'conservatoryBloom', 11],
  ['temple-boss', 'temple', 'bossante', 'templeGuardian', 10],
  ['mansion-boss', 'mansion', 'bosshall', 'mansionBoss', 6, 'ch1'],   // 森の洋館の主。VC_QUERY="&foe=new" で作り直した姿
];

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'],
});
const out = {};
async function closeDlg(page) {
  for (let i = 0; i < 16; i++) {
    const open = await page.evaluate(() => { const d = document.getElementById('dialogue-overlay'); if (!d) return false; const cs = getComputedStyle(d); const r = d.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0; });
    if (!open) return;
    await page.mouse.click(W / 2, H - 40); await page.waitForTimeout(300);
  }
}
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => +(s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0).toFixed(1); return { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +(s[s.length - 1] || 0).toFixed(1), over33: s.filter(x => x > 33.4).length }; };

for (const [name, sc, wp, key, D, ch = 'extra'] of SCENES) {
  if (FILTER.length && !FILTER.some(f => name.includes(f))) continue;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const r = await route.fetch();
    const body = await r.text();
    await route.fulfill({ response: r, body: body + `\n;window.__bf = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get enemies(){return enemies;}, get world(){return currentWorldKey;}, get player(){return player;} };` });
  });
  try {
    await page.goto(BASE + '?dev=1' + (process.env.VC_QUERY || ''));
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="current"]');
    await page.click('#testmode-chapter-grid [data-chapter-id="' + ch + '"]').catch(async () => {
      await page.locator('#testmode-chapter-grid .testmode-job-card', { hasText: ch === 'ch1' ? '第一章' : '章外' }).click();
    });
    await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
    await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
    if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__bf && window.__bf.player && window.__bf.world, null, { timeout: 90000 });
    await page.waitForTimeout(3000);
    await closeDlg(page);
    // ボスの正面へ。カメラはボスの方を向く(state.camYaw は「前 = (-sin, -cos)」)
    const placed = await page.evaluate(([key, D]) => {
      const g = window.__bf;
      const boss = g.enemies.find(e => e && e.key === key);
      if (!boss) return null;
      const b = boss.group.position;
      const yaw = boss.group.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      g.state.pos.set(b.x + fx * D, b.y, b.z + fz * D);
      g.state.camYaw = Math.atan2(fx, fz);
      boss.triggered = true;
      g.state.hp = g.state.maxHp || g.state.hp;
      // フレームの時間の記録(rAF の間隔)
      g.ft = []; g.mark = {}; let last = performance.now();
      const f = () => { const n = performance.now(); g.ft.push(n - last); last = n; requestAnimationFrame(f); };
      requestAnimationFrame(f);
      return { boss: [b.x, b.y, b.z], hp: boss.hp };
    }, [key, D]);
    if (!placed) throw new Error('boss not found: ' + key);
    await page.waitForTimeout(1500);
    await closeDlg(page);
    await page.waitForTimeout(600);
    await page.evaluate(() => { window.__bf.ft.length = 0; });
    await page.screenshot({ path: `${OUT}/${name}-open.png` });
    // 技の溜め(special が立った瞬間)
    let tell = null;
    for (let i = 0; i < 120 && !tell; i++) {
      tell = await page.evaluate((key) => { const g = window.__bf; g.state.hp = g.state.maxHp || g.state.hp; const b = g.enemies.find(e => e && e.key === key); return b && b.lordState === 'windup' ? { kind: b.lordAttack } : b && b.special ? b.special : null; }, key);
      if (tell) { await page.waitForTimeout(160); await page.screenshot({ path: `${OUT}/${name}-tell.png` }); }
      else await page.waitForTimeout(100);
      await closeDlg(page);
    }
    for (let i = 0; i < (key === 'mansionBoss' ? 8 : 4); i++) {
      await page.evaluate(() => { const s = window.__bf.state; s.hp = s.maxHp || s.hp; });
      await page.screenshot({ path: `${OUT}/${name}-seq${i}.png` });
      await page.waitForTimeout(300);
    }
    const steady = await page.evaluate(() => window.__bf.ft.slice());
    // フェーズ 2・3: HP を下げ、ゲームのフェーズ移行に任せる。前後 1 秒のフレームの最大
    const phase = {};
    for (const [tag, ratio] of [['p2', 0.64], ['p3', 0.29]]) {
      await page.evaluate(([key, ratio]) => { const g = window.__bf; g.ft.length = 0; const b = g.enemies.find(e => e && e.key === key); b.hp = Math.floor(b.hpMax * ratio); g.state.hp = g.state.maxHp || g.state.hp; }, [key, ratio]);
      await page.waitForTimeout(1000);
      await closeDlg(page);
      const r = await page.evaluate((key) => { const g = window.__bf; const b = g.enemies.find(e => e && e.key === key); return { phase: b.phase || 1, ft: g.ft.slice() }; }, key);
      phase[tag] = { phase: r.phase, ...stats(r.ft) };
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${name}-${tag}.png` });
      if (key === 'mansionBoss') for (let i = 0; i < 6; i++) {   // 分離・融合と、その後の攻撃
        await page.evaluate(() => { const s = window.__bf.state; s.hp = s.maxHp || s.hp; });
        await page.waitForTimeout(650); await page.screenshot({ path: `${OUT}/${name}-${tag}-${i}.png` });
      }
    }
    const m = await page.evaluate(() => {
      const r = window.__bf.renderer;
      return { calls: r.info.render.calls, tris: r.info.render.triangles, programs: (r.info.programs || []).length, geos: r.info.memory.geometries };
    });
    out[name] = { tell, steady: stats(steady), phase, ...m, errors: errors.slice(0, 5) };
    console.log(name, JSON.stringify(out[name]));
  } catch (e) {
    out[name] = { failed: String(e).slice(0, 300), errors: errors.slice(0, 5) };
    console.log(name, 'FAILED', String(e).slice(0, 200));
  }
  await page.close();
}
fs.writeFileSync(`${OUT}/boss-fight.json`, JSON.stringify(out, null, 1));
await browser.close();
