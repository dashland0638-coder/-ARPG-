/* CHARACTER-MOTION-REBUILD-001: 全 8 職の歩行・移動を同じ条件(訓練場・同じカメラ・固定の 60fps の時計)で動かし、
   数値と連続した画を記録する道具。ゲームのコードは変えない(連結スクリプトの末尾に参照用の window.__vc を足すだけ)。

   使い方(開発サーバーを先に起動): node tools/visual-capture/gait-measure.mjs <出力フォルダ> [職,...] [--frames]
     職: warrior rogue mage archer battleKnight berserker archmage hawkEye(既定は全部)
     --frames を付けると、横からの寄り(体の進む向きに直角、腰の高さ)とゲームのカメラの画を 2 フレームごとに保存する
   出力:
     gait.json   職ごとの計測(下の measure の説明)
     <職>/side/f0001.jpg ...、<職>/game/f0001.jpg ...(--frames の時)

   場面(全職で同じ入力・同じフレーム数):
     A 前進(全速)→ 急停止   B 右 → 左(方向転換)→ 斜め → 停止   C 後退 → 移動しながら攻撃 → 停止
     D 前進 → 回避 → 復帰   E ゆっくり歩き(スティックの半分 = 移動の入力 0.4)→ 停止

   計測(前進の定常区間 = A の 40〜110 フレーム。走りの周期が 2 周以上入る):
     speed       体の速さ(m/s)
     stepLen     1 歩の長さ(左右の足の接地点の前後の差、m)
     cadence     1 秒あたりの歩数
     cycleErr    速さ ÷(歩数 × 歩幅 ÷ 2…)と 1 の差 = 移動の速さと足の運びの整合(0 が完全に一致)
     footFwd / footBack  足の裏の骨盤の真下からの最大の前・後(m)= 脚の前後の振り幅
     hipSwing    股の前後の角度の幅(度)
     kneeMin / kneeMax  膝の曲がりの最小・最大(度、0 = 伸び切り)。kneeMinStance は立脚の中での最小(伸展の量)
     kneeBentFrac  膝が常に 20° より曲がっている割合(立脚の中。1 に近いほど「常時屈膝」)
     contact     1 回の接地の時間(秒)
     slipDist / slipSpeed  接地中の足の裏(靴の箱の中心)の水平の移動の最大(m)と最大の速さ(m/s)
     cSlipDist / cSlipSpeed / cStopSlip / cslip_<場面>  立っている足(歩行の層が地面に止めている足)の接地点
                 (足の裏の一番低い隅 = かかと・つま先の回転の支点)の動き = 本当の足滑り
     kneeMinPlanted / kneeMeanPlanted / kneeBentFracPlanted  歩行の層が地面に止めている足だけの膝(着く直前・蹴り出しの直後の遊脚を含まない)
     tdSpeed / td_<場面>  着地の直前のフレームの足の水平の速さ(地面の近くを流れて着く量)
     pelvisY     骨盤(股の付け根)の地面からの高さの平均と上下動の幅(m)
     pelvisRatio 骨盤の高さ ÷ 脚の長さ(太腿 + すね + 足首の下)= 重心の低さ
     armSwing    肩の前後の角度の幅(度)  waistYaw  胴の回旋の幅(度)
   停止(A の停止後)では stopSlip(停止中の足の最大の滑り)と settleTime(両足が止まるまでの秒)を測る */
import { chromium } from 'playwright';
import fs from 'fs';

const OUT = process.argv[2] || 'gait-out';
const ALL = ['warrior', 'rogue', 'mage', 'archer', 'battleKnight', 'berserker', 'archmage', 'hawkEye'];
const BASE_OF = { battleKnight: 'warrior', berserker: 'rogue', archmage: 'mage', hawkEye: 'archer' };
const LIST = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3].split(',') : ALL);
const FRAMES = process.argv.includes('--frames');
const RELAXED = process.argv.includes('--relaxed');   // 探索(戦闘態勢を毎フレーム解く。訓練場の的で構えない)
const DUMP = process.argv.includes('--log');         // フレームごとの記録も保存する(<職>-log.json)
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
    await route.fulfill({ response: r, body: (await r.text()) + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get camera(){return camera;}, get player(){return player;}, get P(){return playerMixerParts;}, attackInputDown, attackInputUp, setTouch(x, y){ touchMove.x = x; touchMove.y = y; }, get enemies(){ return enemies; }, get rcb(){ return relaxCombatBlend; }, get ps(){ return _poseShift; }, get gait(){ return vr2G; } };` }); });
  // 自動テストのブラウザで時間を遅くする仕組み(sim-time.js)を外し、通常のプレイと同じ時間にする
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
  await page.evaluate(([FR, RX]) => {
    let t = performance.now(); const q = [];
    performance.now = () => t;
    window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
    const g = window.__vc, T = g.THREE;
    const sole = (ankle) => { let boot = null; ankle.traverse(o => { if (!boot && o.isMesh && o.userData.bodyCore && o.geometry.type === 'BoxGeometry') boot = o; });
      const bb = new T.Box3().setFromObject(boot || ankle); const c = bb.getCenter(new T.Vector3());
      // 足の裏の 4 隅(靴の箱の底の角、ワールド)。接地点の滑り = 一番低い隅の、同じ隅の前のフレームからの動き(かかと・つま先の回転の支点は動かない)
      const cn = [];
      if (boot) { boot.geometry.computeBoundingBox(); const gb = boot.geometry.boundingBox;
        for (let k = 0; k < 4; k++) { const q = new T.Vector3(k & 1 ? gb.max.x : gb.min.x, gb.min.y, k & 2 ? gb.max.z : gb.min.z).applyMatrix4(boot.matrixWorld); cn.push(+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4)); } }
      return { x: c.x, z: c.z, y: bb.min.y, cn }; };
    const side = new T.PerspectiveCamera(30, 844 / 390, 0.05, 200);
    const hip = new T.Vector3();
    window.__log = []; window.__frames = []; window.__n = 0;
    window.__step = (n, tag) => {
      for (let i = 0; i < n; i++) {
        t += 1000 / 60;
        if (RX) { g.state.combatStanceT = 0; (g.enemies || []).forEach(e => { if (e) e.dormant = true; }); }
        q.splice(0).forEach(cb => cb(t));
        const P = g.P; g.player.updateMatrixWorld(true);
        const L = sole(P.ankleL), R = sole(P.ankleR), gy = g.state.pos.y;
        P.legL.getWorldPosition(hip); const hy = hip.y - gy;
        window.__log.push({ tag, t, px: g.state.pos.x, pz: g.state.pos.z, f: g.state.facing,
          L: [L.x, L.z, L.y - gy, L.cn], R: [R.x, R.z, R.y - gy, R.cn], hy,
          hipL: P.legL.rotation.x, hipR: P.legR.rotation.x, kL: P.kneeL.rotation.x, kR: P.kneeR.rotation.x,
          shL: P.armL ? P.armL.rotation.x : 0, shR: P.armR ? P.armR.rotation.x : 0, wy: P.waist ? P.waist.rotation.y : 0,
          cst: g.state.combatStanceT || 0, rcb: g.rcb, psy: g.ps.y, rootY: g.player.position.y - gy,
          gf: g.gait ? ['L','R'].map(sd => { const F = g.gait.feet[sd]; return [F.planted ? 1 : 0, F.free ? 1 : 0, +(F.t || 0).toFixed(3), +(F.h0 || 0).toFixed(3)]; }).concat([[g.gait.moving ? 1 : 0, g.gait.stopping ? 1 : 0, +(g.gait.wl || 0).toFixed(2), +(g.gait.speed || 0).toFixed(2)]]) : null,
          swing: !!g.state.swinging, dodge: !!g.state.dodging, grounded: !!g.state.grounded });
        if (FR && (window.__n++ % 2 === 0)) {
          const a = g.renderer.domElement.toDataURL('image/jpeg', 0.82);
          const p = g.player.position, f = g.state.facing;
          side.position.set(p.x + Math.cos(f) * 6.2, gy + 1.0, p.z - Math.sin(f) * 6.2); side.lookAt(p.x, gy + 0.75, p.z);
          g.renderer.render(g.scene, side);
          window.__frames.push([tag, a, g.renderer.domElement.toDataURL('image/jpeg', 0.82)]);
        }
      }
    };
    const D = g.P.legDims || { thigh: 0.4, shin: 0.4, soleBelow: 0.08 };
    window.__legLen = D.thigh + D.shin + D.soleBelow; window.__legDims = { a: D.thigh, b: D.shin, sole: D.soleBelow, toeZ: D.toeZ, heelZ: D.heelZ };
  }, [FRAMES, RELAXED]);
  const key = (k, d) => d ? page.keyboard.down(k) : page.keyboard.up(k);
  const step = (n, tag) => page.evaluate(([n, tag]) => window.__step(n, tag), [n, tag]);
  const flush = async () => {
    if (!FRAMES) return;
    const fr = await page.evaluate(() => window.__frames.splice(0));
    for (const [tag, a, b] of fr) {
      for (const [kind, img] of [['game', a], ['side', b]]) {
        const dir = `${OUT}/${job}/${kind}`; fs.mkdirSync(dir, { recursive: true });
        const n = (flush.n[kind + job] = (flush.n[kind + job] || 0) + 1);
        fs.writeFileSync(`${dir}/f${String(n).padStart(4, '0')}.jpg`, Buffer.from(img.split(',')[1], 'base64'));
      }
    }
  };
  flush.n = {};
  await step(60, 'idle');
  // A 前進 → 急停止
  await key('KeyW', true); await step(120, 'A-fwd'); await key('KeyW', false); await step(60, 'A-stop'); await flush();
  // B 右 → 左 → 斜め → 停止
  await key('KeyD', true); await step(45, 'B-right'); await key('KeyD', false); await key('KeyA', true); await step(45, 'B-left');
  await key('KeyW', true); await step(40, 'B-diag'); await key('KeyA', false); await key('KeyW', false); await step(40, 'B-stop'); await flush();
  // C 後退 → 攻撃しながら → 停止
  await key('KeyS', true); await step(50, 'C-back');
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__vc.attackInputDown()); await step(6, 'C-attack'); await page.evaluate(() => window.__vc.attackInputUp()); await step(18, 'C-attack'); }
  await key('KeyS', false); await step(45, 'C-stop'); await flush();
  // D 前進 → 回避 → 復帰
  await key('KeyW', true); await step(30, 'D-run'); await key('ShiftLeft', true); await step(2, 'D-dodge'); await key('ShiftLeft', false);
  await step(36, 'D-dodge'); await key('KeyW', false); await step(45, 'D-stop'); await flush();
  // E ゆっくり歩き(移動の入力を 0.4 に。スティックを少しだけ倒した時)
  await page.evaluate(() => window.__vc.setTouch(0, -0.45)); await step(100, 'E-walk');
  await page.evaluate(() => window.__vc.setTouch(0, 0)); await step(45, 'E-stop'); await flush();
  const log = await page.evaluate(() => window.__log);
  const legLen = await page.evaluate(() => window.__legLen);
  if (DUMP) fs.writeFileSync(`${OUT}/${job}-log.json`, JSON.stringify(log));
  result[job] = { job: await page.evaluate(() => window.__vc.state.job || null), dims: await page.evaluate(() => window.__legDims), ...measure(log, legLen), errors: errors.slice(0, 3) };
  console.log(job, JSON.stringify(result[job]));
  await page.close();
}
fs.writeFileSync(`${OUT}/gait.json`, JSON.stringify(result, null, 1));
await browser.close();

function measure(log, legLen){
  const deg = r => +(r * 180 / Math.PI).toFixed(1);
  const r3 = v => +v.toFixed(3);
  const seg = (tag, a = 0, b = 1e9) => log.filter(e => e.tag === tag).slice(a, b);
  const steady = seg('A-fwd', 40, 110);
  const dt = 1 / 60;
  const out = { legLen: r3(legLen) };
  const idle = seg('idle', 30);
  out.idlePelvisY = r3(idle.reduce((a, e) => a + e.hy, 0) / idle.length);
  out.idleKnee = deg(idle.reduce((a, e) => a + (e.kL + e.kR) / 2, 0) / idle.length);
  const sp = steady.slice(1).map((e, i) => Math.hypot(e.px - steady[i].px, e.pz - steady[i].pz) / dt);
  out.speed = r3(sp.reduce((a, b) => a + b, 0) / sp.length);
  const C = 0.025;   // 接地とみなす足の裏の高さ(m)
  const contacts = { L: [], R: [] };
  for (const s of ['L', 'R']) {
    let cur = null;
    steady.forEach((e, i) => {
      const on = e[s][2] < C;
      if (on && !cur) cur = { i0: i, x0: e[s][0], z0: e[s][1], slip: 0, vmax: 0, px: e[s][0], pz: e[s][1] };
      if (on && cur) {
        cur.slip = Math.max(cur.slip, Math.hypot(e[s][0] - cur.x0, e[s][1] - cur.z0));
        cur.vmax = Math.max(cur.vmax, Math.hypot(e[s][0] - cur.px, e[s][1] - cur.pz) / dt); cur.px = e[s][0]; cur.pz = e[s][1];
      }
      if (!on && cur) { cur.i1 = i; contacts[s].push(cur); cur = null; }
    });
  }
  const all = [...contacts.L, ...contacts.R].filter(c => c.i0 > 0);
  out.contact = all.length ? r3(all.reduce((a, c) => a + (c.i1 - c.i0) * dt, 0) / all.length) : null;
  out.slipDist = all.length ? r3(Math.max(...all.map(c => c.slip))) : null;
  out.slipSpeed = all.length ? r3(Math.max(...all.map(c => c.vmax))) : null;
  // 歩幅: 接地の始まりの点を時間順に並べ、隣の(反対の足の)接地点との前後の差
  const f = steady[0] ? steady[0].f : 0, fx = Math.sin(f), fz = Math.cos(f);
  const starts = all.map(c => ({ i: c.i0, d: c.x0 * fx + c.z0 * fz })).sort((a, b) => a.i - b.i);
  const steps = starts.slice(1).map((s, i) => Math.abs(s.d - starts[i].d));
  out.stepLen = steps.length ? r3(steps.reduce((a, b) => a + b, 0) / steps.length) : null;
  out.cadence = starts.length > 1 ? r3((starts.length - 1) / ((starts[starts.length - 1].i - starts[0].i) * dt)) : null;
  out.cycleErr = out.stepLen && out.cadence ? r3(out.speed / (out.stepLen * out.cadence) - 1) : null;
  // 足の骨盤の真下からの前後
  const rel = steady.flatMap(e => ['L', 'R'].map(s => (e[s][0] - e.px) * fx + (e[s][1] - e.pz) * fz));
  out.footFwd = r3(Math.max(...rel)); out.footBack = r3(-Math.min(...rel));
  const hips = steady.flatMap(e => [e.hipL, e.hipR]);
  out.hipSwing = deg(Math.max(...hips) - Math.min(...hips));
  const knees = steady.flatMap(e => [e.kL, e.kR]);
  out.kneeMin = deg(Math.min(...knees)); out.kneeMax = deg(Math.max(...knees));
  const stanceK = steady.flatMap(e => ['L', 'R'].filter(s => e[s][2] < C).map(s => s === 'L' ? e.kL : e.kR));
  out.kneeMinStance = stanceK.length ? deg(Math.min(...stanceK)) : null;
  out.kneeBentFrac = stanceK.length ? r3(stanceK.filter(k => k > 20 * Math.PI / 180).length / stanceK.length) : null;
  const hy = steady.map(e => e.hy);
  out.pelvisY = r3(hy.reduce((a, b) => a + b, 0) / hy.length); out.pelvisBob = r3(Math.max(...hy) - Math.min(...hy));
  out.pelvisRatio = r3(out.pelvisY / legLen);
  out.combatW = r3(steady.reduce((a, e) => a + (e.rcb || 0), 0) / steady.length);
  out.poseDrop = r3(steady.reduce((a, e) => a + (e.psy || 0), 0) / steady.length);
  out.rootY = r3(steady.reduce((a, e) => a + e.rootY, 0) / steady.length);
  const sh = steady.flatMap(e => [e.shL]); out.armSwing = deg(Math.max(...sh) - Math.min(...sh));
  const wy = steady.map(e => e.wy); out.waistYaw = deg(Math.max(...wy) - Math.min(...wy));
  // 停止: A-stop で、足の裏が接地している間の最大の滑りと、両足が止まるまでの時間
  const st = seg('A-stop');
  let stopSlip = 0, settle = null;
  for (let i = 1; i < st.length; i++) {
    for (const s of ['L', 'R']) if (st[i][s][2] < C && st[i - 1][s][2] < C) stopSlip = Math.max(stopSlip, Math.hypot(st[i][s][0] - st[i - 1][s][0], st[i][s][1] - st[i - 1][s][1]) / dt);
    const still = ['L', 'R'].every(s => st[i][s][2] < C && Math.hypot(st[i][s][0] - st[i - 1][s][0], st[i][s][1] - st[i - 1][s][1]) < 0.001);
    if (still && settle === null) settle = i * dt; if (!still) settle = null;
  }
  out.stopSlip = r3(stopSlip); out.settleTime = settle === null ? null : r3(settle);
  // 後退・方向転換・攻撃・回避の間の接地中の滑りの最大の速さ(m/s)
  for (const tag of ['B-right', 'B-left', 'B-diag', 'C-back', 'C-attack', 'D-dodge', 'E-walk']) {
    const a = seg(tag); let v = 0;
    for (let i = 1; i < a.length; i++) for (const s of ['L', 'R']) if (a[i][s][2] < C && a[i - 1][s][2] < C) v = Math.max(v, Math.hypot(a[i][s][0] - a[i - 1][s][0], a[i][s][1] - a[i - 1][s][1]) / dt);
    out['slip_' + tag] = r3(v);
  }
  { const a = seg('E-walk', 40); let v = 0;
    for (let i = 1; i < a.length; i++) for (const s of ['L', 'R']) if (a[i][s][2] < C && a[i - 1][s][2] < C) v = Math.max(v, Math.hypot(a[i][s][0] - a[i - 1][s][0], a[i][s][1] - a[i - 1][s][1]) / dt);
    out['slip_E-steady'] = r3(v); }
  // 接地点(足の裏の支点)での滑り。上の slip* は靴の箱の中心(かかと・つま先の回転でも動く)。c* は回転の支点 = 本当に地面を擦る量
  const low = (e, s) => { const c = e[s][3]; let k = 0; for (let j = 1; j < 4; j++) if (c[j * 3 + 1] < c[k * 3 + 1]) k = j; return k; };
  const cd = (a, i, s) => { const k = low(a[i], s), c1 = a[i][s][3], c0 = a[i - 1][s][3]; return Math.hypot(c1[k * 3] - c0[k * 3], c1[k * 3 + 2] - c0[k * 3 + 2]); };
  const has = (e, s) => e[s][3] && e[s][3].length === 12;
  // 立っている足(歩行の層が地面に止めている足 = planted、両フレーム)だけを数える。遊脚の着く直前の動きは tdSpeed へ分ける
  const si = s => (s === 'L' ? 0 : 1);
  const planted = (e, s) => (e.gf ? e.gf[si(s)][0] === 1 : e[s][2] < C);
  const cmax = (a) => { let v = 0; for (let i = 1; i < a.length; i++) for (const s of ['L', 'R']) if (a[i][s][2] < C && a[i - 1][s][2] < C && planted(a[i], s) && planted(a[i - 1], s) && has(a[i], s)) v = Math.max(v, cd(a, i, s) / dt); return r3(v); };
  // 着地の直前(遊脚 → 立脚の切り替わりの前のフレーム)の足の水平の速さの最大(m/s)。地面の近くで足が流れて着くと大きい
  const tdmax = (a) => { let v = 0; for (let i = 2; i < a.length; i++) for (const s of ['L', 'R']) if (a[i].gf && planted(a[i], s) && !planted(a[i - 1], s)) v = Math.max(v, Math.hypot(a[i - 1][s][0] - a[i - 2][s][0], a[i - 1][s][1] - a[i - 2][s][1]) / dt); return r3(v); };
  { let d = 0; for (const s of ['L', 'R']) { let acc = 0;   // 1 回の接地の間の、接地点の動きの合計の最大
      for (let i = 1; i < steady.length; i++) { if (steady[i][s][2] < C && steady[i - 1][s][2] < C && planted(steady[i], s) && planted(steady[i - 1], s) && has(steady[i], s)) { acc += cd(steady, i, s); d = Math.max(d, acc); } else acc = 0; } }
    out.cSlipDist = r3(d); }
  out.cSlipSpeed = cmax(steady); out.cStopSlip = cmax(st);
  for (const tag of ['B-left', 'C-back', 'C-attack', 'D-dodge', 'E-walk']) out['cslip_' + tag] = cmax(seg(tag));
  out['cslip_E-steady'] = cmax(seg('E-walk', 40));
  { const pk = steady.flatMap(e => ['L', 'R'].filter(s => e.gf && planted(e, s)).map(s => s === 'L' ? e.kL : e.kR));   // 地面に止めている足だけの膝
    out.kneeMinPlanted = pk.length ? deg(Math.min(...pk)) : null; out.kneeMeanPlanted = pk.length ? deg(pk.reduce((a, b) => a + b, 0) / pk.length) : null;
    out.kneeBentFracPlanted = pk.length ? r3(pk.filter(k => k > 20 * Math.PI / 180).length / pk.length) : null; }
  out.tdSpeed = tdmax(steady); out['td_C-attack'] = tdmax(seg('C-attack')); out['td_E-walk'] = tdmax(seg('E-walk', 40));
  const ew = seg('E-walk', 30);
  if (ew.length > 2) { const s2 = ew.slice(1).map((e, i) => Math.hypot(e.px - ew[i].px, e.pz - ew[i].pz) / dt); out.walkSpeed = r3(s2.reduce((a, b) => a + b, 0) / s2.length); }
  return out;
}
