/* GXR-010-0: 戦闘の自動プレイ計測(第一章の5か所 × 通常戦・ボス × 戦い方4種 × 乱数の種)。
   戦闘を変える PR の前後で同じ条件を走らせ、数値で比べるための道具。面白さの合否は人が決める。

   ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__ap を足すだけ)。
   開始後に時計(performance.now / Date.now)・rAF・タイマー・乱数を仮想のものへ差し替え、1 歩 1/60 秒で
   進める。描画はしない(行列の更新だけ)。描画の速さや機械の混み具合は結果に影響しない。

   戦い方
     hold  … 一番近い敵へ寄り、攻撃を押し続ける。回避しない
     read  … hold に加え、間合いにいる敵の予兆を見たら 0.2 秒後に横へ回避する
     mix   … read に加え、通常攻撃を 1 発出したら一拍置いて崩しの一撃(core/break-attack.js)につなぎ、ダウン中は押し続ける。
             崩しが出せる時に目の前の敵が構えたら、回避せず崩しを当てる
     skill … 床の印を読み、塗りが枠へ届く直前に印の外へ避ける。隙と予兆には攻撃を続ける(上手な人の目安)
     evade … 攻撃せず、敵から離れるように動き続ける(支援だけが戦う)

   使い方: node tools/baseline/autoplay.mjs <出力.json> [場所の絞り込み,...] [戦い方,...] [種の数=3]
     AP_VIEW=844x390(画面の大きさ。390x844 なら縦画面)
     出力の cam: tells/tellsSeen 予兆の数と画面内だった数、fit 相手の頭と足元が HUD を除いた枠に収まっていた割合(10m 以内)、
       self 自分の背の高さが画面に占める割合の最小、edge 自分が中央 60% から外れた割合、yaw 1 秒あたりの向きの変化の最大(度)
     AP_BASE=http://localhost:5173/  AP_WORKERS=3  AP_HP=1(敵の体力の倍率。戦い方どうしの差を細かく見る時に上げる)
   テストモード(第一章ルール・決まった顔ぶれ)で測る。戦闘不能の代わりに「倒れた回数」を数えて全回復する。 */
import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = process.argv[2] || 'autoplay.json';
const only = s => (s || '').split(',').filter(Boolean);
const FILTER = only(process.argv[3]), BOTS = only(process.argv[4]).length ? only(process.argv[4]) : ['hold', 'read', 'mix', 'evade'];
const SEEDS = +(process.argv[5] || 3), WORKERS = +(process.env.AP_WORKERS || 3);
const HPK = +(process.env.AP_HP || 1);
const [VW, VH] = (process.env.AP_VIEW || '844x390').split('x').map(Number);   // 縦長なら縦画面(操作パネルつき)で測る
const BASE = process.env.AP_BASE || 'http://localhost:5173/';

// [名前, シナリオ, 地点, ボス戦か, 上限(ゲーム内の秒)]
const SCENES = [
  ['mansion-mob', 'mansion', '', false, 60], ['mansion-boss', 'mansion', 'bosshall', true, 120],
  ['village-mob', 'duskvillage', 'plaza', false, 60], ['village-boss', 'duskvillage', 'boss', true, 120],
  ['ship-mob', 'ghostship', 'rollcall', false, 60], ['ship-boss', 'ghostship', 'bosshold', true, 120],
  ['clock-mob', 'clocktower', '', false, 60], ['clock-boss', 'clocktower', 'bossante', true, 120],
  ['road-mob', 'road', 'moor', false, 60], ['road-boss', 'road', 'end', true, 120],
];

/* 仮想の時計。freeze() までは本物を通し、以後は step(秒) でだけ進む */
function virtualClock() {
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });   // ゲーム内の時間を等倍にする(core/sim-time.js)
  const W = window, real = { now: performance.now.bind(performance), date: Date.now, raf: W.requestAnimationFrame.bind(W),
    st: W.setTimeout.bind(W), ct: W.clearTimeout.bind(W), si: W.setInterval.bind(W), ci: W.clearInterval.bind(W) };
  let on = false, t = 0, date0 = 0, t0 = 0, id = 1e6, rafs = [], timers = new Map();
  performance.now = () => on ? t : real.now();
  Date.now = () => on ? date0 + (t - t0) : real.date();
  W.requestAnimationFrame = f => { rafs.push(f); const n = ++id; f.__id = n; if (!on) real.raf(() => { if (!on) { const i = rafs.indexOf(f); if (i >= 0) { rafs.splice(i, 1); f(performance.now()); } } }); return n; };
  W.cancelAnimationFrame = n => { rafs = rafs.filter(f => f.__id !== n); };
  const add = (f, ms, args, every) => {
    const n = ++id, e = { f, args, at: performance.now() + (+ms || 0), every: every ? Math.max(1, +ms || 0) : 0 };
    timers.set(n, e);
    if (!on) e.real = every ? real.si(() => { if (!on) f(...args); }, ms) : real.st(() => { if (!on && timers.delete(n)) f(...args); }, ms);
    return n;
  };
  W.setTimeout = (f, ms, ...a) => typeof f === 'function' ? add(f, ms, a, false) : real.st(f, ms);
  W.setInterval = (f, ms, ...a) => add(f, ms, a, true);
  W.clearTimeout = W.clearInterval = n => { const e = timers.get(n); if (e) { timers.delete(n); real.ct(e.real); real.ci(e.real); } else real.ct(n); };
  W.__vt = {
    /* 主人公と敵がそろった最初の瞬間に止める(読み込みの速さで敵の歩いた距離が変わらないように) */
    freezeWhenReady(seed) {
      this.freezeSeed(seed);
      const look = () => { const g = W.__ap; if (g && g.player && g.world && g.state.started && g.enemies.length) { this.freeze(seed); W.__frozen = true; } else real.st(look, 0); };
      look();
    },
    freeze(seed) {
      t = t0 = real.now(); date0 = real.date(); on = true;
      this.freezeSeed(seed);
    },
    freezeSeed(seed) {
      let s = seed >>> 0;   // mulberry32
      Math.random = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    },
    step(sec) {
      t += sec * 1000;
      for (const [n, e] of [...timers]) if (e.at <= t && timers.has(n)) { if (e.every) e.at += e.every; else timers.delete(n); e.f(...e.args); }
      const q = rafs; rafs = [];
      for (const f of q) f(t);
    },
  };
}

/* 道(新)の最後の大角は isBoss の印を持たない(road2Kind で見分ける) */
const HOOK = `
;window.isBossFoe = e => !!e.isBoss || e.road2Kind === 'bigHorn';
window.__ap = { state, THREE, keys, attackInputDown, attackInputUp, tryDodge, breakOpen, punishWindowState, hasLineOfSight, foeMarksFor, foeMarkAt,
  get enemies(){return enemies;}, get renderer(){return renderer;}, get camera(){return camera;}, get scene(){return scene;},
  get player(){return player;}, get world(){return currentWorldKey;}, get shot(){return camPose.key;}, spawnShipRoom: gsSpawnRoom, startRoadFinale: road2StartFinale };`;

/* 出撃先に着き(テストモードは訓練場を経由する)、戦う相手が出るまで進める。道(新)の敵は北へ歩くと出る */
function arrive(boss) {
  const g = window.__ap, S = g.state;
  window.__prep = window.__prep || { n: 0, talk: 0, there: 0 };
  const p = window.__prep;
  if (!p.n) g.renderer.render = (s, c) => { s.updateMatrixWorld(); if (!c.parent) c.updateMatrixWorld(); };   // 描かずに行列だけ進める
  for (let i = 0; i < 60; i++) {
    p.n++;
    if (S.dialogueActive) { if (p.talk++ % 12 === 0) document.getElementById('dialogue-overlay').click(); }
    else if (g.world !== 'training' && ++p.there > 60) {
      const ok = g.enemies.some(e => e && !e.dead && e.group && isBossFoe(e) === boss && (boss || !e.dormant));
      if (ok) { g.keys.KeyW = false; return 'ready'; }
      // 船の部屋の敵と道の最後の大角は、物語の手順(扉・会話)の先で出る。ゲームの同じ関数で直に出す
      if (g.world === 'ghostship' && !boss && !p.sent) { p.sent = true; g.spawnShipRoom('xRollcall'); }
      if (g.world === 'road2' && boss) { if (!p.sent) { p.sent = true; g.startRoadFinale(); } }
      else if (g.world === 'road2') { S.camYaw = Math.PI; g.keys.KeyW = true; if (S.hp < S.maxHp) S.hp = S.maxHp; }
    }
    window.__vt.step(1 / 60);
  }
  return p.n > 60 * 90 ? 'timeout' : null;
}

/* ページの中で 1 戦を進める(chunk 歩ずつ)。戻り値 done まで繰り返し呼ぶ */
function setup({ bot, boss, hpK }) {
  const g = window.__ap, S = g.state, V = g.THREE.Vector3;
  const alive = e => e && !e.dead && !e.dormant && e.hp > 0 && e.group && !e.mirrorCloneOf;
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const level = (e, p) => Math.abs(e.group.position.y - p.y) < 2.5;   // 同じ階にいる
  const pick = g.enemies.filter(e => alive(e) || (boss && e && isBossFoe(e))).filter(e => isBossFoe(e) === boss)
    // 通常戦は、まわりに仲間が一番多い敵から(同数なら近い方)。1 体だけの戦いでは差が出ない
    .map(e => ({ e, n: boss ? 0 : g.enemies.filter(o => alive(o) && !isBossFoe(o) && level(o, e.group.position) && flat(o.group.position, e.group.position) < 14).length }))
    .sort((a, b) => b.n - a.n || flat(a.e.group.position, S.pos) - flat(b.e.group.position, S.pos))[0]?.e;
  if (!pick) return null;
  const b = pick.group.position, D = boss ? 7 : 3.5;
  // 敵の正面から始める。壁の裏になる時は、見通せる向きまで 45 度ずつ回す
  let yaw = pick.group.rotation.y;
  for (let i = 0; i < 8; i++) {
    const y = pick.group.rotation.y + i * Math.PI / 4;
    if (g.hasLineOfSight(b, new V(b.x + Math.sin(y) * D, b.y, b.z + Math.cos(y) * D))) { yaw = y; break; }
  }
  S.pos.set(b.x + Math.sin(yaw) * D, b.y, b.z + Math.cos(yaw) * D);
  S.camYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); S.facing = yaw + Math.PI;
  pick.triggered = true;
  const group = boss ? [pick] : g.enemies.filter(e => alive(e) && !isBossFoe(e) && flat(e.group.position, b) < 14 && level(e, b));
  if (hpK !== 1) for (const e of group) { e.hp *= hpK; e.hpMax *= hpK; }
  const m = window.__m = { foes: group.length, hp0: group.reduce((n, e) => n + e.hpMax, 0), t: 0, hits: 0, dmg: 0, downs: 0, dodges: 0,
    offHits: 0, tells: 0, tellsSeen: 0, breaks: 0, knocked: 0, clips: {}, gauge: 0, killed: false, curve: [] };
  const told = new WeakMap(), down = new Set(); let wasBrk = false, last = S.hp, clip = null, dodgeAt = -1, skillCD = 0, prevSwing = 0, talk = 0, side = 1, sideT = -1, probe = { t: 0, p: S.pos.clone() };
  const onScreen = e => { const v = new V().copy(e.group.position); v.y += 1; v.project(g.camera); return v.z <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; };
  /* 相手の背の高さ。光・影・板(平たい物)を除いた、体のメッシュの箱から */
  const tall = e => { if (e.__tall) return e.__tall; const bx = new g.THREE.Box3(), one = new g.THREE.Box3(); e.group.updateMatrixWorld(true);
    e.group.traverse(o => { if (!o.isMesh || !o.visible || (o.material && (o.material.transparent || o.material.blending === 2))) return; one.setFromObject(o); bx.union(one); });
    return e.__tall = Math.max(1, Math.min(8, bx.max.y - e.group.position.y)); };
  const cv = { n: 0, fit: 0, self: 1, edge: 0, yaw: 0, last: S.camYaw, act: 0, fr: 0 };
  const portrait = document.body.classList.contains('portrait-play'), TOP = portrait ? 0.46 : 0.68;
  const at = (p, up) => new V(p.x, p.y + up, p.z).project(g.camera);
  const inFrame = p => p.z <= 1 && Math.abs(p.x) <= 0.96 && p.y <= TOP && p.y >= -0.94;
  const look = () => {
    const q = S.camYaw, dy = Math.abs(Math.atan2(Math.sin(q - cv.last), Math.cos(q - cv.last))) * 60 * 57.3; cv.last = q; if (dy < 900 && m.t > 0.5) cv.yaw = Math.max(cv.yaw, dy);
    if (m.t < 1 || (g.shot !== 'lockOn' && g.shot !== 'field')) return;   // 場面カメラの間は数えない
    const a = at(S.pos, 0), b2 = at(S.pos, 2.6); cv.fr++; cv.self = Math.min(cv.self, Math.abs(b2.y - a.y) / 2); if (Math.abs(a.x) > 0.6 || Math.abs((a.y + b2.y) / 2) > 0.6) cv.edge++;
    if (alive(pick) && flat(pick.group.position, S.pos) < 10) { cv.n++; const p = pick.group.position; if (inFrame(at(p, 0)) && inFrame(at(p, tall(pick)))) cv.fit++; }
  };
  const go = (dx, dz) => {   // 世界の向き → 移動キー(8 方向)
    const f = -(dx * -Math.sin(S.camYaw) + dz * -Math.cos(S.camYaw)), r = dx * Math.cos(S.camYaw) - dz * Math.sin(S.camYaw), l = Math.hypot(f, r) || 1;
    g.keys.KeyW = f / l < -0.38; g.keys.KeyS = f / l > 0.38; g.keys.KeyA = r / l < -0.38; g.keys.KeyD = r / l > 0.38;
  };
  const stop = () => { g.keys.KeyW = g.keys.KeyS = g.keys.KeyA = g.keys.KeyD = false; };
  window.__tick = (limit, chunk) => {
    for (let i = 0; i < chunk; i++) {
      if (S.dialogueActive) {   // 会話は送る(戦闘の時間に数えない)
        g.attackInputUp(); stop();
        if (talk++ % 12 === 0) document.getElementById('dialogue-overlay').click();
        window.__vt.step(1 / 60); last = S.hp;
        if (talk > 7200) { m.stuck = 'dialogue'; return m; }
        continue;
      }
      const foes = g.enemies.filter(e => alive(e) && flat(e.group.position, S.pos) < 30 && level(e, S.pos));
      const near = (boss && alive(pick) ? [pick] : foes.some(e => group.includes(e)) ? foes.filter(e => group.includes(e)) : foes).sort((a, c) => flat(a.group.position, S.pos) - flat(c.group.position, S.pos))[0];
      let threat = null;
      for (const e of foes) {
        const w = !!g.punishWindowState(e).midWindup;
        if (w && !told.get(e)) { m.tells++; if (onScreen(e)) m.tellsSeen++; if (flat(e.group.position, S.pos) < 9) threat = e; }
        told.set(e, w);
      }
      if (near) {
        const p = near.group.position, dx = p.x - S.pos.x, dz = p.z - S.pos.z, d = Math.hypot(dx, dz) || 1;
        if (bot === 'evade') {   // 敵から離れつつ回り込む(壁際で止まらないよう 4 秒ごとに向きを替える)
          const k = Math.floor(m.t / 4) % 2 ? 1 : -1, out = d < 4.5 ? 1 : d > 6 ? -0.6 : 0;   // 4.5〜6 の間合いを保つ
          go(-dx / d * out + -dz / d * k, -dz / d * out + dx / d * k);
        } else {
          const reach0 = 3.1;
          if (threat && (bot === 'read' || (bot === 'mix' && !(threat === near && d < reach0 && S.breakT > 0 && !S.swinging))) && dodgeAt < 0) dodgeAt = m.t + 0.2;
          if (bot === 'skill' && !S.dodging && m.t > skillCD) for (const e of foes) for (const k of g.foeMarksFor(e, S.pos, [])) {
            if (k.k < 0.74 || k.k >= 1 || g.foeMarkAt(k, S.pos.x, S.pos.z) < 0) continue;
            dodgeAt = m.t; skillCD = m.t + 0.35;
          }
          if (dodgeAt >= 0 && m.t >= dodgeAt) {
            g.attackInputUp(); go(-dz / d, dx / d); window.__vt.step(1 / 60); m.t += 1 / 60;
            g.tryDodge(); if (S.dodging) m.dodges++;
            dodgeAt = -1;
          } else if (!S.dodging) {
            const reach = S.classKey === 'archer' || /mage|archer/i.test(S.job || '') ? 6 : 1.9;
            // 1 秒で 0.5 も進めなければ(壁・小物)、0.6 秒だけ横へ抜ける
            if (m.t - probe.t > 1) { if (d > reach && flat(S.pos, probe.p) < 0.5) { side = -side; sideT = m.t + 0.6; } probe = { t: m.t, p: S.pos.clone() }; }
            if (d > reach && m.t < sideT) go(-dz * side + dx * 0.3, dx * side + dz * 0.3); else if (d > reach) go(dx, dz); else stop();
            if (d >= reach + 1.2 || (bot === 'mix' && !near.knockedDown && S.breakT > 0 && !g.breakOpen(S.breakT))) g.attackInputUp(); else g.attackInputDown();
          }
        }
      } else stop();
      window.__vt.step(1 / 60); m.t += 1 / 60; look();
      m.cam = { tall: +tall(pick).toFixed(1), fit: cv.n ? +(cv.fit / cv.n).toFixed(2) : null, self: +cv.self.toFixed(3), edge: +(cv.edge / Math.max(1, cv.fr)).toFixed(2), yaw: Math.round(cv.yaw) };
      m.gauge += S.ultGauge; S.ultGauge = 0;   // 必殺ゲージの稼ぎ(この自動プレイは必殺技を使わない)
      if (S.swinging && (S.moveClip !== clip || S.swingT < prevSwing)) { clip = S.moveClip; m.clips[clip] = (m.clips[clip] || 0) + 1; }
      const pb = !!(S.pendingSwing && S.pendingSwing.brk); if (pb && !wasBrk) m.breaks++; wasBrk = pb;
      for (const e of group) { if (e.knockedDown && !down.has(e)) { down.add(e); m.knocked++; } else if (!e.knockedDown) down.delete(e); }
      prevSwing = S.swingT; if (!S.swinging) clip = null;
      if (S.hp < last) {
        m.hits++; m.dmg += last - S.hp; if (pick.lordState) { const key = `${pick.phase}:${pick.lordEchoFlash > 0 ? 'echo' : pick.lordAttack || '?'}`; (m.by = m.by || {})[key] = (m.by[key] || 0) + 1; }
        const by = foes.filter(alive).sort((a, c) => flat(a.group.position, S.pos) - flat(c.group.position, S.pos))[0];
        if (by && !onScreen(by)) m.offHits++;
      }
      if (boss && pick.phase) { m.phase = m.phase || {}; m.phase[pick.phase] = +((m.phase[pick.phase] || 0) + 1 / 60).toFixed(3); }
      if (S.hp <= 1) { m.downs++; S.hp = S.maxHp; }
      last = S.hp;
      if (Math.floor(m.t / 5) > m.curve.length) m.curve.push(+(group.reduce((n, e) => n + Math.max(0, e.dead ? 0 : e.hp), 0) / m.hp0).toFixed(3));
      if (group.every(e => e.dead || e.hp <= 0)) { m.killed = true; return m; }
      if (m.t >= limit) return m;
    }
    return null;
  };
  return { foes: group.length };
}

const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });

async function run([name, sc, wp, boss, limit], bot, seed) {
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, hasTouch: VH > VW, isMobile: VH > VW });
  const errors = [], real0 = Date.now();
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.addInitScript(virtualClock);
    await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.route('**/__legacy-core-concatenated.js*', async r => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()) + HOOK }); });
    await page.goto(BASE + '?dev=1');
    await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 60000 });
    await page.click('#open-testmode-btn');
    await page.click('#testmode-rules-grid [data-test-rules="current"]');
    await page.click(`#testmode-scenario-grid [data-scenario-key="${sc}"]`);
    if (wp) await page.click(`#testmode-waypoint-grid [data-waypoint-id="${wp}"]`);
    await page.evaluate(s => window.__vt.freezeWhenReady(s), seed * 7919);
    await page.click('#testmode-start-btn');
    await page.waitForFunction(() => window.__frozen, null, { timeout: 90000, polling: 100 });
    await page.waitForLoadState('networkidle');
    let st = null;
    while (!st) { st = await page.evaluate(arrive, boss); await new Promise(k => setTimeout(k, 5)); }
    await page.waitForLoadState('networkidle');
    const placed = await page.evaluate(setup, { bot, boss, hpK: HPK });
    if (!placed) throw new Error('敵が見つからない: ' + st);
    let m = null;
    while (!m) m = await page.evaluate(([l]) => window.__tick(l, 300), [limit]);
    const swings = Object.values(m.clips).reduce((a, b) => a + b, 0);
    return { name, bot, seed, killed: m.killed, sec: +m.t.toFixed(1), foes: m.foes, hits: m.hits, dmg: Math.round(m.dmg), downs: m.downs, dodges: m.dodges, breaks: m.breaks, knocked: m.knocked, gauge: Math.round(m.gauge),
      offscreenHits: m.offHits, tells: m.tells, tellsSeen: m.tellsSeen, cam: m.cam, clips: m.clips, moves: Object.keys(m.clips).length,
      topShare: swings ? +(Math.max(...Object.values(m.clips)) / swings).toFixed(2) : null, curve: m.curve, phase: m.phase, by: m.by, stuck: m.stuck, errors, realSec: Math.round((Date.now() - real0) / 1000) };
  } catch (e) { return { name, bot, seed, failed: String(e).slice(0, 300), errors }; } finally { await page.close(); }
}

const jobs = SCENES.filter(s => !FILTER.length || FILTER.some(f => s[0].includes(f))).flatMap(s => BOTS.flatMap(b => Array.from({ length: SEEDS }, (_, i) => [s, b, i + 1])));
const rows = [];
await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, async () => {
  while (jobs.length) { const r = await run(...jobs.shift()); rows.push(r); const { clips, curve, ...s } = r; void clips; void curve; console.log(JSON.stringify(s)); }
}));
rows.sort((a, b) => (a.name + a.bot).localeCompare(b.name + b.bot) || a.seed - b.seed);
fs.writeFileSync(OUT, JSON.stringify(rows, null, 1) + '\n');
await browser.close();
