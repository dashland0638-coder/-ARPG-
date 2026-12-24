/* ROAD-ENEMY-DESIGN-001 性能: 章1 の本編の戦闘の場面を、同じ手順で測る(予備計測・最適化の前後の比較)。
   ゲームのコードは変えない(連結スクリプトの末尾で、同じ範囲の関数の束縛を計測つきの関数へ置き換えるだけ)。
   変更前 / 後を同じ手順で測れる(VC_BASE で別の worktree の開発サーバーを指す)。

   使い方: node tools/visual-capture/perf-ch1.mjs <出力.json> [場面の id,...]
     VC_QUALITY=0 軽量(既定) / 2 高(描画解像度 2 倍)、VC_SECS=戦闘の秒数(既定 40)、VC_RUNS=回数(既定 1)

   区間(1 回の計測を 4 つに分けて記録する):
     entry  … 世界を作った直後の初期表示(操作しない 6 秒)
     start  … 戦闘を始めてから 3 秒(敵の出現・初回の描画・最初の攻撃)
     steady … それ以降の戦闘の定常(change を除く)
     change … 増援・ボスの登場・分身などで敵が作られたフレーム、新しいシェーダが作られたフレーム、2 体以上が 1 秒以内に倒れた時の、前後 0.6 秒
   halve: 戦闘の 12 秒目にボス等の HP を 45% にして、HP の割合で起きる増援・分身・号笛の区間(change)を必ず含める
   frame の時間 = 1 フレームの JavaScript の時間(更新 + 描画の命令)。ヘッドレスの SwiftShader(CPU で描く)では GPU の時間が実機と
   比べられないため、フレームの間隔(gap)は参考に留める。描く回数・三角形・シェーダの数・メモリの確保は実機と同じ数え方 */
import { SWITCH, become, card } from './wanderer.mjs';
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'perf-ch1.json';
const FILTER = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = process.env.VC_BASE || 'http://localhost:5173/';
const QUALITY = +(process.env.VC_QUALITY ?? 0);
const SECS = +(process.env.VC_SECS || 40);
const RUNS = +(process.env.VC_RUNS || 1);
const W = 844, H = 390;

/* 候補(章1 の 5 シナリオ。core/test-scenario-select.js TEST_CHAPTERS ch1 の並び)。
   how: fight = 道の戦闘の帯(core/road-map.js ROAD2_FIGHTS)を本編と同じ road2StartFight で始める
        guardian / bighorn = 道の中ボス・最終戦を本編と同じ関数で始める
        cluster = 最初から置かれている敵の、いちばん密な群れ(10m 以内)の真ん中へ運ぶ(label / room で絞る)
        gsroom = 幽霊船の部屋の乗員を、本編の出来事と同じ gsSpawnRoom で起き上がらせ、その群れの真ん中へ運ぶ
        bossnear = ボスの 6m 手前へ運ぶ(扉の前の開始地点 boss-pre から)
        boss = ボスの間の開始地点(boss-start)から、ボスへ歩いて寄る */
const CANDIDATES = [
  { id: 'mansion-hall',    sc: 'mansion', wp: '', type: 'A 通常', how: 'cluster', room: 'manorHall' },
  { id: 'mansion-deep',    sc: 'mansion', wp: '', type: 'B 高密度', how: 'cluster', room: 'manorDeep', halve: true },
  { id: 'mansion-boss',    sc: 'mansion', wp: 'bosshall', type: 'C ボス', how: 'boss', halve: true },
  { id: 'dusk-village',    sc: 'duskvillage', wp: '', type: 'A/B 通常〜高密度', how: 'cluster' },
  { id: 'dusk-boss',       sc: 'duskvillage', wp: 'boss', type: 'C ボス(分身の増援)', how: 'boss', halve: true },
  { id: 'ghost-mess',      sc: 'ghostship', wp: 'mess', type: 'A 通常(部屋で起き上がる)', how: 'gsroom', room: 'gsMess' },
  { id: 'ghost-wrongmess', sc: 'ghostship', wp: 'wrongmess', type: 'B 高密度(部屋で起き上がる)', how: 'gsroom', room: 'xMess' },
  { id: 'ghost-rollcall',  sc: 'ghostship', wp: 'rollcall', type: 'B/E 呼び寄せの増援', how: 'gsroom', room: 'xRollcall', halve: true },
  { id: 'ghost-boss',      sc: 'ghostship', wp: 'bosshold', type: 'C ボス(乗員の呼び寄せ)', how: 'bossnear', halve: true },
  { id: 'clock-floor',     sc: 'clocktower', wp: '', type: 'A 通常', how: 'cluster' },
  { id: 'clock-gunners',   sc: 'clocktower', wp: '', type: 'B 高密度(射撃)', how: 'cluster', label: 'gearGunner', halve: true },
  { id: 'clock-boss',      sc: 'clocktower', wp: 'bossante', type: 'C ボス', how: 'bossnear', halve: true },
  { id: 'road-inn',        sc: 'road', wp: '', type: 'A 通常', how: 'fight', fights: ['F1-1', 'F1-2'] },
  { id: 'road-moor',       sc: 'road', wp: 'moor', type: 'B 高密度(二波目)', how: 'fight', fights: ['F2-1', 'F2-X'] },
  { id: 'road-vale',       sc: 'road', wp: 'vale', type: 'D 水辺・射撃', how: 'fight', fights: ['F3-1', 'F3-2'] },
  { id: 'road-mountain',   sc: 'road', wp: 'mountain', type: 'B 高密度(遺構・二波目)', how: 'fight', fights: ['F4-1', 'F4-3'] },
  { id: 'road-guardian',   sc: 'road', wp: 'mountain', type: 'C 中ボス', how: 'guardian', halve: true },
  { id: 'road-bighorn',    sc: 'road', wp: 'end', type: 'C ボス(最終戦)', how: 'bighorn', halve: true },
  // 章外(OUT-OF-CHAPTER-ENEMY-REBUILD-001): 3 シナリオの通常の群れとボス。ch: 'extra' でテストモードの「章外」から入る
  { id: 'temple-mix',        sc: 'temple', wp: '', ch: 'extra', type: 'A/B 通常(石兵)', how: 'cluster' },
  { id: 'temple-boss',       sc: 'temple', wp: 'bossante', ch: 'extra', type: 'C ボス(巨像)', how: 'bossnear', halve: true },
  { id: 'waterway-mix',      sc: 'waterway', wp: '', ch: 'extra', type: 'A/B 通常(鰻)', how: 'cluster' },
  { id: 'waterway-boss',     sc: 'waterway', wp: 'bossdoor', ch: 'extra', type: 'C ボス(水路の主)', how: 'bossnear', halve: true },
  { id: 'conservatory-mix',  sc: 'conservatory', wp: '', ch: 'extra', type: 'A/B 通常(植物)', how: 'cluster' },
  { id: 'conservatory-boss', sc: 'conservatory', wp: 'bossdoor', ch: 'extra', type: 'C ボス(母樹)', how: 'bossnear', halve: true },
];

const INJECT = `
;(function(){
  const P = window.__pf = { frames: [], spawns: [], on: false, cur: null };
  const now = () => performance.now();
  const mem = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);
  const label = v => v ? [v.theme || '', v.foeKind || v.villageKind || v.shipRole || v.look || '', v.atkType || ''].filter(Boolean).join('/') : '?';
  const _animate = animate;
  animate = function(){
    if(!P.on) return _animate();
    const f = P.cur = { t0: now(), enemies: 0, render: 0, spawn: 0, heap0: mem() };
    _animate();
    f.total = now() - f.t0; f.heap1 = mem();
    const r = renderer.info;
    f.calls = r.render.calls; f.tris = r.render.triangles; f.programs = (r.programs || []).length; f.geos = r.memory.geometries;
    let alive = 0, active = 0; for(const e of enemies){ if(e && !e.dead){ alive++; if(!e.dormant && e.group.visible) active++; } }
    f.alive = alive; f.active = active; f.dlg = !!state.dialogueActive; f.px = +state.pos.x.toFixed(1); f.pz = +state.pos.z.toFixed(1);
    let nl = 0; scene.traverseVisible(o => { if(o.isPointLight && o.layers.test(camera.layers)) nl++; }); f.lights = nl;
    P.frames.push(f); P.cur = null;
  };
  const _ue = updateEnemies; updateEnemies = function(dt){ const t = now(); _ue(dt); if(P.cur) P.cur.enemies += now() - t; };
  const _rs = renderScene; renderScene = function(){ const t = now(); _rs(); if(P.cur) P.cur.render += now() - t; };
  const _be = buildEnemy;
  buildEnemy = function(pos, v){ const t = now(); const en = _be(pos, v); const d = now() - t; en.group.userData.__lab = label(v);
    if(P.on){ P.spawns.push({ t, ms: d, kind: label(v) }); if(P.cur) P.cur.spawn += d; } return en; };
  P.api = { state, THREE, get world(){ return currentWorldKey; }, get enemies(){ return enemies; }, get renderer(){ return renderer; },
    setQuality(i){ qualityIdx = i; applyQualitySetting(); },
    fights: () => ROAD2_FIGHTS, startFight(id){ const f = ROAD2_FIGHTS.find(k => k.id === id); if(f) road2StartFight(f); return !!f; },
    groundAt: (x, z) => (currentWorldKey === 'road2' ? road2GroundAt(x, z) : null),
    near(x, z, d){ state.pos.x = x; state.pos.z = z - d; const gy = road2GroundAt(state.pos.x, state.pos.z); if(gy != null) state.pos.y = gy; state.camYaw = Math.PI; },
    wakeGuardian(){ this.near(ROAD2_GUARDIAN.x, ROAD2_GUARDIAN.z, 7); road2WakeGuardian(); },
    bighorn(){ this.near(ROAD2_FINALE.spawn.x, ROAD2_FINALE.spawn.z, 9); road2StartFinale(); },
    gsSpawnRoom(tag){ if(typeof gsSpawnRoom === 'function') gsSpawnRoom(tag); },
    get warmup(){ return typeof lastRenderWarmup !== 'undefined' ? lastRenderWarmup : null; } };
})();`;

function stats(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b), q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +s[s.length - 1].toFixed(2) };
}
function seg(frames) {
  if (!frames.length) return null;
  let alloc = 0, gc = 0;
  for (let i = 1; i < frames.length; i++) { const inF = frames[i].heap1 - frames[i].heap0; if (inF > 0) alloc += inF; if (frames[i].heap0 - frames[i - 1].heap1 < -256 * 1024 || inF < -256 * 1024) gc++; }
  const secs = (frames.at(-1).t0 - frames[0].t0) / 1000;
  const gaps = frames.slice(1).map((f, i) => f.t0 - frames[i].t0);
  return {
    frames: frames.length, secs: +secs.toFixed(1),
    cpu: stats(frames.map(f => f.total)), long16: frames.filter(f => f.total > 16.7).length, long33: frames.filter(f => f.total > 33.4).length, long100: frames.filter(f => f.total > 100).length,
    enemiesMs: stats(frames.map(f => f.enemies)), renderMs: stats(frames.map(f => f.render)),
    gap: stats(gaps),
    calls: stats(frames.map(f => f.calls)), tris: stats(frames.map(f => f.tris)),
    alive: Math.max(...frames.map(f => f.alive)), active: Math.max(...frames.map(f => f.active)),
    programs: [frames[0].programs, frames.at(-1).programs], geos: [frames[0].geos, frames.at(-1).geos],
    lights: [Math.min(...frames.map(f => f.lights)), Math.max(...frames.map(f => f.lights))],
    progUps: frames.filter((f, i) => i > 0 && f.programs > frames[i - 1].programs).map(f => ({ ms: Math.round(f.total), at: Math.round(f.t0 - (globalThis.__tE || 0)), lights: f.lights, dp: f.programs })),
    lightChanges: frames.filter((f, i) => i > 0 && f.lights !== frames[i - 1].lights).length,
    allocMBs: +(alloc / 1048576 / Math.max(0.5, secs)).toFixed(2), gc,
    worst: [...frames].sort((a, b) => b.total - a.total).slice(0, 3).map(f => ({ ms: +f.total.toFixed(1), at: Math.round(f.t0 - (globalThis.__tE || 0)), spawn: +f.spawn.toFixed(1), render: +f.render.toFixed(1), prog: f.programs, lights: f.lights, dlg: f.dlg, pos: [f.px, f.pz] })),
  };
}
function split(frames, spawns, tEngage) {
  globalThis.__tE = tEngage;
  const tEnd = tEngage + 3000;
  const marks = spawns.filter(s => s.t >= tEnd).map(s => s.t);
  for (let i = 1; i < frames.length; i++) if (frames[i].programs > frames[i - 1].programs && frames[i].t0 >= tEnd) marks.push(frames[i].t0);
  for (let i = 1; i < frames.length; i++) {   // 2 体以上が 1 秒以内に倒れた
    if (frames[i - 1].alive - frames[i].alive <= 0 || frames[i].t0 < tEnd) continue;
    const j = frames.findIndex(f => f.t0 >= frames[i].t0 - 1000);
    if (frames[j] && frames[j].alive - frames[i].alive >= 2) marks.push(frames[i].t0);
  }
  const inChange = f => marks.some(m => f.t0 >= m - 600 && f.t0 <= m + 600);
  return {
    entry: seg(frames.filter(f => f.t0 < tEngage)),
    start: seg(frames.filter(f => f.t0 >= tEngage && f.t0 < tEnd)),
    steady: seg(frames.filter(f => f.t0 >= tEnd && !inChange(f))),
    change: seg(frames.filter(f => f.t0 >= tEnd && inChange(f))),
    changeMarks: marks.length,
  };
}

const browser = await chromium.launch({
  executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox', '--enable-precise-memory-info'],
});
const result = { base: BASE, quality: QUALITY, secs: SECS, runs: RUNS, scenes: {} };
for (const C of CANDIDATES) {
  if (FILTER.length && !FILTER.some(f => C.id === f || C.id.startsWith(f))) continue;
  result.scenes[C.id] = { type: C.type, runs: [] };
  for (let run = 0; run < RUNS; run++) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: QUALITY === 2 ? 2 : 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()) + SWITCH + INJECT }); });
    try {
      await page.goto(BASE + (process.env.VC_QUERY || '?dev=1'));
      await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
      await page.click('#open-testmode-btn');
      await page.click(`#testmode-rules-grid [data-test-rules="${process.env.VC_JOB ? 'legacy' : 'current'}"]`);   // VC_JOB=1: VC_CLASS の上位職(旧成長のルール)
      await page.click(`#testmode-chapter-grid [data-chapter-id="${C.ch || 'ch1'}"]`);
      await page.click(`#testmode-scenario-grid [data-scenario-key="${C.sc}"]`);
      if (C.wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${C.wp}"]`);
      if (process.env.VC_CLASS) await page.click('.class-card[data-key="' + card(process.env.VC_CLASS) + '"]');
      if (process.env.VC_JOB) await page.click('#testmode-job-grid .testmode-job-card:nth-child(2)');
      if (await page.evaluate(() => document.getElementById('testmode-start-btn').disabled)) await page.click('.class-card[data-key="warrior"]');
      // 画質は開始の前に決める(世界を作る・最初の描画から同じ画質で entry に入れる)
      await page.evaluate(q => { window.__pf.api.setQuality(q); window.__pf.frames.length = 0; window.__pf.spawns.length = 0; window.__pf.on = true; }, QUALITY);
      await page.click('#testmode-start-btn');
      await page.waitForFunction(() => window.__pf && window.__pf.api.world, null, { timeout: 90000 });
      await become(page, process.env.VC_CLASS);
      const closeDlg = async () => {
        for (let i = 0; i < 12; i++) {
          const open = await page.evaluate(() => { const d = document.getElementById('dialogue-overlay'); if (!d) return false; const cs = getComputedStyle(d); return cs.display !== 'none' && d.getBoundingClientRect().height > 0; });
          if (!open) return;
          await page.mouse.click(W / 2, H - 40); await page.waitForTimeout(300);
        }
      };
      await page.waitForTimeout(6000);   // entry(初期表示)
      await closeDlg();
      const tEngage = await page.evaluate(() => performance.now());
      let fi = 0;
      const startNext = async () => {
        if (C.how === 'fight') {
          if (fi >= C.fights.length) return false;
          const id = C.fights[fi++];
          await page.evaluate((id) => {
            const a = window.__pf.api, s = a.state;
            const f = a.fights().find(k => k.id === id); if (!f) return;
            const w = f.waves[0]; const cx = w.reduce((p, e) => p + e.x, 0) / w.length, cz = w.reduce((p, e) => p + e.z, 0) / w.length;
            const t = f.trigger; const px = (t.x0 + t.x1) / 2, pz = (t.z0 + t.z1) / 2;
            s.pos.x = px; s.pos.z = pz; const gy = a.groundAt(px, pz); if (gy != null) s.pos.y = gy;
            s.camYaw = Math.atan2(-(cx - px), -(cz - pz));
            a.startFight(id);
          }, id);
          return true;
        }
        if (fi++ > 0) return false;
        if (C.how === 'guardian') await page.evaluate(() => window.__pf.api.wakeGuardian());
        else if (C.how === 'bighorn') await page.evaluate(() => window.__pf.api.bighorn());
        else if (C.how === 'bossnear') await page.evaluate(() => {
          const a = window.__pf.api, s = a.state; const b = a.enemies.find(e => e && e.isBoss && !e.dead); if (!b) return;
          const bp = b.group.position; const dx = s.pos.x - bp.x, dz = s.pos.z - bp.z, d = Math.hypot(dx, dz) || 1;
          s.pos.x = bp.x + dx / d * 6; s.pos.z = bp.z + dz / d * 6; s.pos.y = bp.y;
        });
        if (C.how === 'gsroom') { await page.evaluate(room => window.__pf.api.gsSpawnRoom(room), C.room); await page.waitForTimeout(300); }
        if (C.how === 'cluster' || C.how === 'gsroom') await page.evaluate(({ room, label }) => {
          const a = window.__pf.api, s = a.state;
          let ens = a.enemies.filter(e => e && !e.dead && !e.isBoss);
          if (room) ens = ens.filter(e => e.roomTag === room || e.gateTag === room);
          if (label) ens = ens.filter(e => (e.group.userData.__lab || '').includes(label));
          let best = null, bn = -1;
          for (const e of ens) { const n = ens.filter(o => o.group.position.distanceTo(e.group.position) < 10).length; if (n > bn) { bn = n; best = e; } }
          if (!best) return;
          const grp = ens.filter(o => o.group.position.distanceTo(best.group.position) < 10);
          const c = grp.reduce((p, o) => p.add(o.group.position), new a.THREE.Vector3()).multiplyScalar(1 / grp.length);
          s.pos.x = c.x; s.pos.z = c.z; s.pos.y = best.group.position.y;
        }, { room: C.room, label: C.label });
        return true;
      };
      await startNext();
      let halved = false;
      while (true) {
        const el = await page.evaluate(t => performance.now() - t, tEngage);
        if (el > SECS * 1000) break;
        /* 増援の区間: 戦闘の 12 秒目に、ボス・甲板長・名前付きの中ボスの HP を半分の手前(45%)にする。増援・分身・号笛は
           本編と同じ AI の経路(HP の割合で出す)で起きる。ゲームのコードは変えない(計測の手順として HP だけを置く) */
        if (!halved && el > 12000 && C.halve) {
          halved = true;
          await page.evaluate(() => { for (const e of window.__pf.api.enemies) if (e && !e.dead && (e.isBoss || e.gsBoatswain || e.midbossName) && e.hpMax) e.hp = Math.min(e.hp, Math.ceil(e.hpMax * 0.45)); });
        }
        await page.keyboard.down('KeyJ'); await page.waitForTimeout(180); await page.keyboard.up('KeyJ');
        await page.waitForTimeout(220);
        const st = await page.evaluate(() => {
          const a = window.__pf.api, s = a.state; s.hp = s.maxHp || s.hp;
          const alive = (a.enemies || []).filter(e => e && !e.dead && !e.dormant);
          let best = null, bd = 1e9; for (const e of alive) { const d = e.group.position.distanceTo(s.pos); if (d < bd) { bd = d; best = e; } }
          if (best) { const dx = best.group.position.x - s.pos.x, dz = best.group.position.z - s.pos.z; s.facing = Math.atan2(dx, dz); if (bd > 2.2) s.camYaw = Math.atan2(-dx, -dz); }
          return { alive: alive.length, near: bd, dlg: !!s.dialogueActive };
        });
        if (st.dlg) await closeDlg();
        if (C.how === 'fight') { if (st.alive === 0) await startNext(); }
        else if (st.near > 2.2 && st.near < 40) { await page.keyboard.down('KeyW'); await page.waitForTimeout(260); await page.keyboard.up('KeyW'); }
        else if (st.alive === 0 || st.near >= 40) { await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW'); }
      }
      const data = await page.evaluate(() => { window.__pf.on = false; return { frames: window.__pf.frames, spawns: window.__pf.spawns, warm: window.__pf.api.warmup }; });
      const r = { ...split(data.frames, data.spawns, tEngage), spawns: data.spawns.length, spawnMs: stats(data.spawns.map(s => s.ms)), spawnWorst: [...data.spawns].sort((a, b) => b.ms - a.ms).slice(0, 4).map(s => `${s.kind}:${s.ms.toFixed(1)}`), warmup: data.warm, errors: errors.slice(0, 5) };
      result.scenes[C.id].runs.push(r);
      const brief = k => r[k] ? `${k}: cpu p50 ${r[k].cpu.p50} p95 ${r[k].cpu.p95} p99 ${r[k].cpu.p99} max ${r[k].cpu.max} long33 ${r[k].long33} calls ${r[k].calls.p50} tris ${r[k].tris.p50} alive ${r[k].alive} prog ${r[k].programs}` : `${k}: -`;
      console.log(C.id, run, '|', ['entry', 'start', 'steady', 'change'].map(brief).join(' | '), '| spawns', r.spawns, JSON.stringify(r.spawnWorst));
    } catch (e) {
      result.scenes[C.id].runs.push({ failed: String(e).slice(0, 300), errors: errors.slice(0, 5) });
      console.log(C.id, run, 'FAILED', String(e).slice(0, 200));
    }
    await page.close();
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
await browser.close();
