/* CHARACTER-MOTION-REBUILD-002: 全 8 職の重心・基本姿勢・戦闘姿勢を同じ条件(訓練場・固定の 60fps の時計・同じ入力)で計測し、
   4 方向の静止画と、横・ゲームのカメラの連続した画を記録する道具。ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__vc を足すだけ)。

   使い方(開発サーバーを先に起動): node tools/visual-capture/posture-measure.mjs <出力フォルダ> [職,...] [--frames]
     VC_BASE で別の開発サーバー(main の worktree)を指せる
   出力:
     posture.json             職ごと・状態ごとの計測(下)と、状態の切り替えの時系列(transition)
     <職>/<状態>-<向き>.jpg   4 方向(front / three / side / back)の静止画(待機・戦闘待機)と game(ゲームのカメラ)
     <職>/side/f0001.jpg ...  横からの連続した画(--frames の時、2 フレームごと)。<職>/game/... はゲームのカメラ

   場面(全職で同じ):
     relaxIdle   探索の待機(戦闘態勢を毎フレーム解く) 90 フレーム
     relaxWalk   ゆっくり歩き(スティック 0.45) 100      relaxRun   全速 100      relaxStop  停止 60
     combatIdle  戦闘待機(戦闘態勢を毎フレーム保つ) 120  combatRun  全速 100      combatStop 停止 60
     attack      その場で通常攻撃 3 回                   toRelax    戦闘態勢が切れて探索の待機へ戻る 220
     dodge       前進 → 回避 → 復帰(戦闘態勢)

   計測(各状態の後半の平均。歩き・走りは周期をまたぐ平均):
     pelvisRatio  股の付け根の地面からの高さ ÷ 脚の長さ(太腿 + すね + 足首の下)= 重心の高さ(1 に近いほど脚が伸びて立つ)
     knee         両膝の曲がりの平均(度、0 = 伸び切り)     kneeMin  最小(歩き・走りでは立脚の伸び)
     hip          両股の前への曲がりの平均(度、+ = 太腿が前)
     trunk        骨盤 → 頭の線の前への傾き(度、+ = 前傾)。体の向きの面で測る
     chest        胸の高さ ÷ 立った時の胸の高さ(探索の待機 = 1)は json の後処理で出す(chestY を保存)
     stanceW / stanceL  両足の左右・前後の間隔(m)
     headY        頭の地面からの高さ(m) */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'posture-out';
const ALL = ['warrior', 'battleKnight', 'rogue', 'berserker', 'mage', 'archmage', 'archer', 'hawkEye'];
const BASE_OF = { battleKnight: 'warrior', berserker: 'rogue', archmage: 'mage', hawkEye: 'archer' };
const LIST = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3].split(',') : ALL);
const FRAMES = process.argv.includes('--frames') ? +(process.env.VC_EVERY || 3) : 0;   // 連続した画を何フレームごとに保存するか
const URL = process.env.VC_BASE || 'http://localhost:5173/';
fs.mkdirSync(OUT, { recursive: true });
const W = 844, H = 390;

const browser = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium',
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--headless', '--no-sandbox'] });
const result = {};
for (const job of LIST) {
  const base = BASE_OF[job] || job;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get P(){return playerMixerParts;}, attackInputDown, attackInputUp, setTouch(x, y){ touchMove.x = x; touchMove.y = y; }, get enemies(){ return enemies; } };` }); });
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
  await page.goto(URL + '?dev=1');
  await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${base}"]`);
  if (BASE_OF[job]) await page.locator('#testmode-job-grid .testmode-job-card', { hasText: '転身' }).click();
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate((FR) => {
    let t = performance.now(); const q = [];
    performance.now = () => t;
    window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
    const g = window.__vc, T = g.THREE;
    const D = g.P.legDims || { thigh: 0.4, shin: 0.4, soleBelow: 0.08 };
    const legLen = D.thigh + D.shin + D.soleBelow;
    const cam = new T.PerspectiveCamera(30, 844 / 390, 0.05, 200);
    const v = new T.Vector3(), hL = new T.Vector3(), hR = new T.Vector3(), aL = new T.Vector3(), aR = new T.Vector3(), hd = new T.Vector3(), ch = new T.Vector3();
    window.__mode = 'relax'; window.__log = []; window.__frames = []; window.__n = 0;
    const deg = r => r * 180 / Math.PI;
    window.__sample = (tag) => {
      const P = g.P, gy = g.state.pos.y, f = g.state.facing;
      g.player.updateMatrixWorld(true);
      P.legL.getWorldPosition(hL); P.legR.getWorldPosition(hR);
      P.ankleL.getWorldPosition(aL); P.ankleR.getWorldPosition(aR);
      (P.headLookPivot || P.waist).getWorldPosition(hd);
      (P.waist || P.legL).getWorldPosition(ch);
      const fx = Math.sin(f), fz = Math.cos(f), sx = Math.cos(f), sz = -Math.sin(f);
      const px = (hL.x + hR.x) / 2, py = (hL.y + hR.y) / 2, pz = (hL.z + hR.z) / 2;
      const tx = hd.x - px, ty = hd.y - py, tz = hd.z - pz;
      const fwd = tx * fx + tz * fz;
      const dx = aL.x - aR.x, dz = aL.z - aR.z;
      return { tag, pelvisRatio: (py - gy) / legLen, kL: deg(Math.abs(P.kneeL.rotation.x)), kR: deg(Math.abs(P.kneeR.rotation.x)),
        hipL: deg(-P.legL.rotation.x), hipR: deg(-P.legR.rotation.x), trunk: deg(Math.atan2(fwd, ty)),
        stanceW: Math.abs(dx * sx + dz * sz), stanceL: Math.abs(dx * fx + dz * fz), headY: hd.y - gy, chestY: ch.y - gy, rootY: g.player.position.y - gy,
        speed: 0, cst: g.state.combatStanceT || 0, swing: !!g.state.swinging, dodge: !!g.state.dodging };
    };
    window.__shot = (views) => {
      const out = {}; const p = g.player.position, f = g.state.facing, gy = g.state.pos.y;
      out.game = g.renderer.domElement.toDataURL('image/jpeg', 0.86);
      const ang = { front: 0, three: Math.PI * 0.25, side: Math.PI * 0.5, back: Math.PI };
      for (const k of views) {
        const a = f + ang[k];
        cam.position.set(p.x + Math.sin(a) * 5.0, gy + 1.25, p.z + Math.cos(a) * 5.0); cam.lookAt(p.x, gy + 1.05, p.z);
        g.renderer.render(g.scene, cam); out[k] = g.renderer.domElement.toDataURL('image/jpeg', 0.86);
      }
      return out;
    };
    window.__step = (n, tag) => {
      for (let i = 0; i < n; i++) {
        t += 1000 / 60;
        if (window.__mode === 'relax') { g.state.combatStanceT = 0; }
        else if (window.__mode === 'combat') { g.state.combatStanceT = Math.max(g.state.combatStanceT || 0, 2.0); }
        (g.enemies || []).forEach(e => { if (e) e.dormant = true; });
        const p0x = g.state.pos.x, p0z = g.state.pos.z;
        q.splice(0).forEach(cb => cb(t));
        const s = window.__sample(tag); s.speed = Math.hypot(g.state.pos.x - p0x, g.state.pos.z - p0z) * 60;
        window.__log.push(s);
        if (FR && (window.__n++ % FR === 0)) {
          const a = g.renderer.domElement.toDataURL('image/jpeg', 0.8);
          const p = g.player.position, f = g.state.facing, gy = g.state.pos.y;
          cam.position.set(p.x + Math.cos(f) * 7.2, gy + 1.35, p.z - Math.sin(f) * 7.2); cam.lookAt(p.x, gy + 1.12, p.z);
          g.renderer.render(g.scene, cam);
          window.__frames.push([tag, a, g.renderer.domElement.toDataURL('image/jpeg', 0.8)]);
        }
      }
    };
  }, FRAMES);
  const key = (k, d) => d ? page.keyboard.down(k) : page.keyboard.up(k);
  const step = (n, tag) => page.evaluate(([n, tag]) => window.__step(n, tag), [n, tag]);
  const mode = m => page.evaluate(m => { window.__mode = m; }, m);
  const shot = async (tag, views) => {
    const s = await page.evaluate(v => window.__shot(v), views);
    fs.mkdirSync(`${OUT}/${job}`, { recursive: true });
    for (const [k, img] of Object.entries(s)) fs.writeFileSync(`${OUT}/${job}/${tag}-${k}.jpg`, Buffer.from(img.split(',')[1], 'base64'));
  };
  const flush = async () => {
    if (!FRAMES) return;
    const fr = await page.evaluate(() => window.__frames.splice(0));
    for (const [, a, b] of fr) for (const [kind, img] of [['game', a], ['side', b]]) {
      const dir = `${OUT}/${job}/${kind}`; fs.mkdirSync(dir, { recursive: true });
      const n = (flush.n[kind] = (flush.n[kind] || 0) + 1);
      fs.writeFileSync(`${dir}/f${String(n).padStart(4, '0')}.jpg`, Buffer.from(img.split(',')[1], 'base64'));
    }
  };
  flush.n = {};
  await mode('relax'); await step(90, 'relaxIdle'); await shot('relaxIdle', ['front', 'three', 'side', 'back']); await flush();
  await page.evaluate(() => window.__vc.setTouch(0, -0.45)); await step(100, 'relaxWalk');
  await page.evaluate(() => window.__vc.setTouch(0, 0));
  await key('KeyW', true); await step(100, 'relaxRun'); await shot('relaxRun', ['side']); await key('KeyW', false); await step(60, 'relaxStop'); await flush();
  await mode('combat'); await step(120, 'combatIdle'); await shot('combatIdle', ['front', 'three', 'side', 'back']); await flush();
  await key('KeyW', true); await step(100, 'combatRun'); await shot('combatRun', ['side']); await key('KeyW', false); await step(60, 'combatStop'); await flush();
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__vc.attackInputDown()); await step(6, 'attack'); await page.evaluate(() => window.__vc.attackInputUp()); await step(30, 'attack'); }
  await flush();
  await key('KeyW', true); await step(30, 'dodgeRun'); await key('ShiftLeft', true); await step(2, 'dodge'); await key('ShiftLeft', false);
  await step(40, 'dodge'); await key('KeyW', false); await step(40, 'dodgeStop'); await flush();
  await mode('free'); await page.evaluate(() => { window.__vc.state.combatStanceT = 2.0; }); await step(220, 'toRelax'); await flush();
  await mode('combat'); await step(40, 'reCombat'); await key('KeyW', true); await step(50, 'combatToRun'); await key('KeyW', false); await step(50, 'runToStop'); await flush();
  const log = await page.evaluate(() => window.__log);
  const by = {};
  for (const s of log) (by[s.tag] = by[s.tag] || []).push(s);
  const avg = (a, k) => a.reduce((x, s) => x + s[k], 0) / a.length;
  const out = {};
  for (const [tag, arr0] of Object.entries(by)) {
    const arr = /Idle|Run|Walk/.test(tag) ? arr0.slice(Math.floor(arr0.length * 0.4)) : arr0;
    const knees = arr.flatMap(s => [s.kL, s.kR]);
    out[tag] = { n: arr.length, pelvisRatio: +avg(arr, 'pelvisRatio').toFixed(3), knee: +(knees.reduce((a, b) => a + b, 0) / knees.length).toFixed(1),
      kneeMin: +Math.min(...knees).toFixed(1), kneeL: +avg(arr, 'kL').toFixed(1), kneeR: +avg(arr, 'kR').toFixed(1), rootY: +avg(arr, 'rootY').toFixed(3), hip: +((avg(arr, 'hipL') + avg(arr, 'hipR')) / 2).toFixed(1), trunk: +avg(arr, 'trunk').toFixed(1),
      stanceW: +avg(arr, 'stanceW').toFixed(3), stanceL: +avg(arr, 'stanceL').toFixed(3), headY: +avg(arr, 'headY').toFixed(3), chestY: +avg(arr, 'chestY').toFixed(3),
      speed: +avg(arr, 'speed').toFixed(2) };
  }
  // 状態の切り替えの時系列(骨盤の高さ・膝・上体・戦闘態勢の残り・足幅): 戦闘態勢が切れて戻る / 戦闘待機 → 走り → 停止
  const series = tag => (by[tag] || []).map(s => [+s.pelvisRatio.toFixed(3), +((s.kL + s.kR) / 2).toFixed(1), +s.trunk.toFixed(1), +s.cst.toFixed(2), +s.stanceW.toFixed(3)]);
  out.transition = { attack: series('attack'), toRelax: series('toRelax'), combatToRun: series('combatToRun'), runToStop: series('runToStop'), dodge: series('dodge').concat(series('dodgeStop')) };
  result[job] = Object.assign(out, { errors: errors.slice(0, 5) });
  console.log(job, JSON.stringify({ relaxIdle: out.relaxIdle, combatIdle: out.combatIdle, relaxRun: out.relaxRun, combatRun: out.combatRun }));
  await page.close();
}
fs.writeFileSync(`${OUT}/posture.json`, JSON.stringify(result, null, 1));
await browser.close();
