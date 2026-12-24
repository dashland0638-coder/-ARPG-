/* CHARACTER-REBUILD-NEXT: 剣士の動き(環境変数 CHAR=rogue / archer / mage で盗賊・弓師・魔法使い、JOB=1 でその上位職)を固定の 60fps の時計で動かし、連続した画(コマの並び)と数値を残す。
   開発サーバーを先に起動: npx vite --port 5173 --strictPort
     node tools/visual-capture/motion-strip.mjs <出力フォルダ> <名前> [場面,...] [--q='?dev=1&body=sheet&costume=next'] [--video]
   場面: idle walk run stop turn diag restart after stance combo dodge hit draw victory talk、攻撃の足 single(1 段)two(2 段)into(走り → 止まって攻撃)mid(振りの途中で移動)tap(1 段 → 一瞬だけ移動 → 1 段)wall(前へ進めない所で連撃)back4(4 段 → 構え → 走り)seqC(1 段 → 2 段 → 4 段 → 走り → 攻撃)、続けて見る seqA(歩き→走り→反転→横→止まる→再開)seqB(連撃→走り→攻撃)
   出力: <名前>-<場面>-<向き>.jpg(コマの並び)、--video なら <名前>-<場面>-<向き>/f0001.jpg、<名前>.json(計測)
   計測は GLB の骨と武器の、描画された位置で測る:
     gripR / gripL  剣が手にある間の、柄の線と手のひらの距離(m、最大と平均)
     chestYaw / hipYaw / lean  胴の回旋の幅・前傾(度)  jerk  胴と肩の角速度の 1 フレームの変化の最大(度/フレーム²) */
import { SWITCH, become, card } from './wanderer.mjs';
import { chromium } from 'playwright';
import fs from 'fs';
const args = process.argv.slice(2), pos = args.filter(a => !a.startsWith('--'));
const [OUT, NAME, LIST] = pos;
const Q = (args.find(a => a.startsWith('--q=')) || '--q=?dev=1&body=sheet&costume=next').slice(4);
const VIDEO = args.includes('--video'), NUMS = args.includes('--nums');   // --nums: 数値だけ(絵を撮らない)。DUMP=1 でコマごとの足も json へ
const SC = {   // [フレーム数, 何フレームごとに撮るか, 向き(度)]
  idle: [120, 20, [30]], walk: [72, 6, [90, 20]], run: [44, 4, [90, 20]], stop: [48, 6, [90]], turn: [48, +(process.env.EV || 6), [30]],
  stance: [90, 18, [30, 90]], combo: [+(process.env.FR || 132), +(process.env.EV || 6), [35, 120]], dodge: [48, 4, [90]], jump: [64, 5, [30, 90]], dodge1: [48, 4, [90]], dodge2: [48, 4, [90]], dodge3: [48, 4, [90]], dodge4: [48, 4, [90]], dodge5: [48, 4, [90]], turn1: [48, 6, [30]], turn2: [48, 6, [30]], turn3: [48, 6, [30]], turn4: [48, 6, [30]], hit: [36, 4, [40]],
  draw: [44, 3, [35, 150]], restart: [40, 4, [90]], after: [70, 5, [35]], diag: [48, 6, [30]], mash: [120, 6, [35]], cut: [80, 5, [90]], cut2: [80, 5, [90]], cut3: [80, 5, [90]], script: [70, 5, [90]], single: [70, 5, [90]], two: [100, 5, [90]], into: [70, 5, [90]], mid: [70, 5, [90]], tap: [90, 5, [90]], wall: [130, 6, [90]], back4: [150, 6, [90]], aside: [50, 4, [90]], seqC: [330, 15, [0, 45, 90]],
  skill: [44, 3, [35, 90]], charge: [100, 6, [35, 90]],
  seqA: [300, +(process.env.EV || 15), [0, 45, 90]], seqB: [240, +(process.env.EV || 15), [0, 45, 90]], victory: [50, 10, [20]], talk: [150, 15, [25]], sheathe: [54, 3, [35]], alt: [30, 15, [35, 150]],
};
for (const k of (LIST || '').split(',')) if (k.startsWith('clip-')) SC[k] = [34, 2, [35]];   // clip-<型の名前>
const want = LIST ? LIST.split(',') : Object.keys(SC).filter(k => !k.startsWith('seq'));
fs.mkdirSync(OUT, { recursive: true });
const W = 260, H = 330;
const b = await chromium.launch({ executablePath: process.env.VC_CHROME || '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const res = {};
const T0 = Date.now(), WK = 4;
await Promise.all([0, 1, 2, 3].map(async w => { for (let i = w; i < want.length; i += WK) res[want[i]] = await scene(want[i]); }));
await b.close();
fs.writeFileSync(`${OUT}/${NAME}.json`, JSON.stringify(res, null, 1));
for (const k of want) console.log(k, JSON.stringify(res[k]));

async function scene(kind){
  const page = await b.newPage({ viewport: { width: W, height: H } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/__legacy-core-concatenated.js*', async route => { const r = await route.fetch();
    await route.fulfill({ response: r, body: (await r.text()) + SWITCH + `\n;window.__vc = { state, THREE, get scene(){return scene;}, get renderer(){return renderer;}, get player(){return player;}, get G(){return vr2G;}, get P(){return playerMixerParts;}, attackInputDown, attackInputUp, skillInputDown, skillInputUp, beginMove, syncCostumes, armWeaponNow, requestFaceShot, setTouch(x, y){ touchMove.x = x; touchMove.y = y; }, get enemies(){ return enemies; }, get guest(){return guestCompanion;} };` }); });
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
  await page.goto((process.env.VC_BASE || 'http://localhost:5173/') + Q);
  await page.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 30000 });
  for (const sel of ['#open-testmode-btn', '#testmode-rules-grid [data-test-rules="legacy"]', `.class-card[data-key="${card(process.env.CHAR || 'warrior')}"]`, ...(process.env.JOB ? ['#testmode-job-grid .testmode-job-card:nth-child(2)'] : []), '#testmode-start-btn']) {
    await page.waitForSelector(sel, { state: 'attached', timeout: 15000 });
    await page.evaluate(s => document.querySelector(s).click(), sel);   // 小さい画面では比較の帯がボタンに重なるので、直接押す
  }
  await page.waitForFunction(() => window.__vc && window.__vc.player && window.__vc.state.weapon, null, { timeout: 60000 });
  await become(page, process.env.CHAR);
  if (Q.includes('costume=next')) await page.waitForFunction(() => window.__costume.info().active === 'main', null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async ([kind, sc, W, H, VIDEO, NUMS]) => {
    const g0 = window.__vc, IV = g0.state.classDef.charKey ? 28 : g0.state.classDef.key !== 'warrior' ? 24 : 33;   // 連撃の入力の間隔(コマ)。攻撃の間隔に合わせる
    const g = g0, T = g.THREE, S = g.state, [N, EV, AZ] = sc;
    let t = performance.now(); const q = [];
    performance.now = () => t;
    window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
    await new Promise(r => setTimeout(r, 120));
    const calm = kind === 'idle' || kind === 'walk' || kind === 'run' || kind === 'stop' || /^turn/.test(kind) || kind === 'talk' || kind === 'draw' || kind === 'restart' || kind === 'diag' || kind === 'script' || kind === 'seqA';
    const down = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k.replace('Key', '').toLowerCase(), bubbles: true }));
    const cam = new T.PerspectiveCamera(24, W / H, .05, 200), imgs = AZ.map(() => []), log = [];
    let calmOff = false, hold = true;
    const tick = () => { t += 1000 / 60; if (calm && !calmOff) { S.combatStanceT = 0; (g.enemies || []).forEach(e => { if (e) e.dormant = true; }); } else if (hold) S.combatStanceT = Math.max(S.combatStanceT || 0, 3);
      g.renderer.render = () => {}; q.splice(0).forEach(cb => cb(t)); g.renderer.render = R0; };   // 途中のゲームの描画は省く(ソフトウェア描画では 1 枚 0.3 秒かかる)
    const R0 = g.renderer.render;
    const v = new T.Vector3(), eu = new T.Euler(), qq = new T.Quaternion(), inv = new T.Matrix4();
    const measure = () => {
      const ad = g.player.userData.costume, B = ad && ad.inst && ad.inst.bones; if (!B) return;
      g.player.updateMatrixWorld(true); inv.copy(g.player.matrixWorld).invert();
      const r = { };
      eu.setFromRotationMatrix(new T.Matrix4().multiplyMatrices(inv, g.P.waist.matrixWorld), 'YXZ'); r.yaw = eu.y; r.lean = eu.x;
      const sw = g.P.weapon; r.held = 0;
      if (sw && ad.swordClone) {
        for (const s of ['R', 'L']) { const sh = g.P.shield, M = (sh ? (s === 'R' ? sh : sw) : s === 'L' && ad.offhandClone ? g.P.offhandWeapon : sw).matrixWorld, o = new T.Vector3().setFromMatrixPosition(M), y = new T.Vector3().setFromMatrixColumn(M, sh && s === 'R' ? 0 : 1).normalize(); const h = ad.inst.bones['hand' + s]; if (!h) continue; h.getWorldPosition(v); const d = v.sub(o), a = d.dot(y); const u = Math.max(-.30, Math.min(.16, a)); r['g' + s] = d.addScaledVector(y, -u).length(); r['a' + s] = +a.toFixed(3); }
        r.held = calm ? 0 : 1; r.tip = g.P.shield ? new T.Vector3(0, 1.66, 0).applyMatrix4(ad.swordClone.matrixWorld).y - S.pos.y : ad.offhandClone ? Math.min(new T.Vector3(.042, .362, 0).applyMatrix4(ad.swordClone.matrixWorld).y, new T.Vector3(0, .575, 0).applyMatrix4(ad.offhandClone.matrixWorld).y) - S.pos.y : new T.Vector3(0, 1.09, 0).applyMatrix4(ad.swordClone.matrixWorld).y - S.pos.y; }   // 刃先の床からの高さ
      r.f = ['L', 'R'].map(s => { const p = new T.Vector3(); B['ankle' + s].getWorldPosition(p); return [p.x, p.y - S.pos.y, p.z]; });
      // 足の裏: かかとの端・つま先の端・つま先の付け根のうち、床にある点の水平の動き(world)。pos / head / face = 体の位置・頭の高さ・向き
      const D = g.P.legDims; r.s = ['L', 'R'].map(s => [D.toeZ, D.toeZ * .6, D.heelZ].map(z => { const p = new T.Vector3(0, -D.soleBelow, z).applyMatrix4(g.P['ankle' + s].matrixWorld); return [p.x, p.y - S.pos.y, p.z]; }));
      { const w = new T.Vector3(); g.P.waist.getWorldPosition(w); const s = Math.sin(S.facing), c = Math.cos(S.facing), al = (x, z) => x * s + z * c; r.w = al(w.x, w.z); r.o = al(r.s[0][1][0], r.s[0][1][2]) - al(r.s[1][1][0], r.s[1][1][2]); }
      r.p = [S.pos.x, S.pos.z]; r.h = (B.head ? B.head.getWorldPosition(v).y : 0) - S.pos.y; r.face = g.player.rotation.y; r.cd = S.swinging ? 1 : 0;
      if (g.G) { const G = g.G, F = G.feet; r.g = [+(G.wl || 0).toFixed(2), +!!G.eligible, +!!G.moving, +!!G.stopping, +(G.speed || 0).toFixed(1), ...['L', 'R'].flatMap(s => [+!!F[s].reachOut, +(F[s].peel || 0).toFixed(3), +(F[s].yaw || 0).toFixed(2), +(F[s].pitch || 0).toFixed(2)]), +S.dodging, +!!S.dodgeSlide, +(g.player ? g.player.rotation.y : 0).toFixed(2)]; }   // 足の層の状態(--nums の調べ用)
      r.pl = ['L', 'R'].map(s => g.G && g.G.wl > .5 ? (g.G.feet[s].planted ? 1 : 0) : 1);
      r.b = [g.player.position.y - S.pos.y, g.P.waist.rotation.x, g.player.rotation.x, g.P.waist.position.y, g.player.scale.y].map(x => +x.toFixed(3));
      log.push(r);
    };
    const shoot = () => {
      const hid = []; g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
      if (g.guest && g.guest.group && g.guest.group.visible) { g.guest.group.visible = false; hid.push(g.guest.group); }
      (g.enemies || []).forEach(e => { const m = e && (e.mesh || e.group); if (m && m.visible) { m.visible = false; hid.push(m); } });
      const p = g.player.position, y0 = S.pos.y;
      AZ.forEach((az, i) => {
        const a = S.facing + az * Math.PI / 180, d = 7.4;
        cam.position.set(p.x + Math.sin(a) * d, y0 + 1.75, p.z + Math.cos(a) * d); cam.lookAt(p.x, y0 + 1.28, p.z); cam.updateMatrixWorld(true);
        const R = g.renderer, fog = g.scene.fog; g.scene.fog = null;
        g.syncCostumes(g.scene, cam); g.scene.traverse(o => { if (o.userData && o.userData.isXray && o.visible) { o.visible = false; hid.push(o); } });
        R.render(g.scene, cam); g.scene.fog = fog;
        imgs[i].push(R.domElement.toDataURL('image/jpeg', .85));
      });
      hid.forEach(o => { o.visible = true; });
    };
    const run = (n, rec) => { for (let i = 0; i < n; i++) { tick(); if (rec) { measure(); if (!NUMS && (rec.n = (rec.n || 0) + 1) % (VIDEO ? 2 : EV) === 1 || (VIDEO ? 2 : EV) === 1) shoot(); } } };
    const rec = {};
    if (!calm) { g.armWeaponNow(S.weapon); run(70); (g.enemies || []).forEach(e => { if (e) e.dormant = true; }); }
    else run(kind === 'seqA' || kind === 'talk' ? 360 : 40);   // 鷹の目: 鷹が腕に止まるまで待つ
    if (kind === 'idle' || kind === 'stance') run(N, rec);
    if (kind === 'walk') { g.setTouch(0, -.45); run(50); run(N, rec); g.setTouch(0, 0); }
    if (kind === 'run') { down('KeyW', 1); run(60); run(N, rec); down('KeyW', 0); }
    if (kind === 'stop') { down('KeyW', 1); run(60); run(4, rec); down('KeyW', 0); run(N - 4, rec); }
    if (/^turn\d?$/.test(kind)) { down('KeyD', 1); run(50 + 5 * (+kind.slice(4) || 0));   // 数字 = 足の位相をずらす
      run(4, rec); down('KeyD', 0); down('KeyA', 1); run(N - 4, rec); down('KeyA', 0); }
    if (kind === 'diag') { down('KeyW', 1); run(50); run(4, rec); down('KeyD', 1); down('KeyW', 0); run(N - 4, rec); down('KeyD', 0); }
    if (kind === 'restart') { down('KeyW', 1); run(60); down('KeyW', 0); run(50); run(2, rec); down('KeyW', 1); run(N - 2, rec); down('KeyW', 0); }
    if (kind === 'after') { g.attackInputDown(); run(4, rec); g.attackInputUp(); run(18, rec); down('KeyW', 1); run(N - 22, rec); down('KeyW', 0); }   // 1 段振って、すぐ走り出す
    if (kind === 'seqA') { g.setTouch(0, -.45); run(70, rec); g.setTouch(0, 0); down('KeyW', 1); run(70, rec); down('KeyW', 0); down('KeyS', 1); run(50, rec); down('KeyS', 0); down('KeyD', 1); run(40, rec); down('KeyD', 0); run(30, rec); down('KeyW', 1); run(40, rec); down('KeyW', 0); }
    if (kind === 'seqB') { for (let i = 0; i < IV * 4; i++) { if (i % IV === 1) g.attackInputDown(); if (i % IV === 5) g.attackInputUp(); run(1, rec); } run(24, rec); down('KeyD', 1); run(30, rec); g.attackInputDown(); run(4, rec); g.attackInputUp(); run(24, rec); down('KeyD', 0); run(N - 82 - IV * 4, rec); }
    if (kind.startsWith('cut')) { down('KeyW', 1); run(12 + 5 * (+kind.slice(3) || 0), rec); g.attackInputDown(); run(4, rec); g.attackInputUp(); run(9, rec); down('KeyW', 0); run(N - 25 - 5 * (+kind.slice(3) || 0), rec); }   // 振りの途中で移動の入力を離す
    if (kind === 'script') { S.walkTo = { vx: 0, vz: -1.9 }; for (let i = 0; i < 40; i++) { S.pos.z -= 1.9 / 60; run(1, rec); } S.walkTo = null; run(N - 40, rec); }   // 演出の歩き(入力なしで体が進む)
    if (kind === 'single' || kind === 'two' || kind === 'back4') { const n = { single: 1, two: 2, back4: 4 }[kind]; for (let i = 0; i < N; i++) { if (i < n * IV) { if (i % IV === 1) g.attackInputDown(); if (i % IV === 5) g.attackInputUp(); } if (kind === 'back4' && i === N - 1) break; run(1, rec); } }
    if (kind === 'into') { down('KeyW', 1); run(40); run(4, rec); down('KeyW', 0); run(2, rec); g.attackInputDown(); run(4, rec); g.attackInputUp(); run(N - 10, rec); }   // 走りから、止まりながら 1 段
    if (kind === 'mid') { g.attackInputDown(); run(4, rec); g.attackInputUp(); run(1, rec); down('KeyW', 1); run(N - 5, rec); down('KeyW', 0); }
    if (kind === 'aside') { down('KeyD', 1); run(2, rec); g.attackInputDown(); run(2, rec); g.attackInputUp(); if (S.skillAnim) S.swingLockFacing = Math.atan2(S.skillAnim.fwd.x, S.skillAnim.fwd.z) + Math.PI / 2; run(2, rec); down('KeyD', 0); run(N - 6, rec); }   // バーサーカー: 相手を向いたまま横へ滑り、途中で入力を離す
    if (kind === 'tap') { g.attackInputDown(); run(4, rec); g.attackInputUp(); run(22, rec); down('KeyD', 1); run(6, rec); down('KeyD', 0); g.attackInputDown(); run(4, rec); g.attackInputUp(); run(N - 36, rec); }
    if (kind === 'wall') { const x = S.pos.x, z = S.pos.z, hold = n => { for (let i = 0; i < n; i++) { S.pos.x = x; S.pos.z = z; run(1, rec); } }; for (let k = 0; k < 4; k++) { g.attackInputDown(); hold(4); g.attackInputUp(); hold(28); } }   // 体を毎コマ同じ所へ戻す
    if (kind === 'seqC') { const tap = [1, 60, 93, 150, 183, 216, 249]; for (let i = 0; i < 300; i++) { if (tap.includes(i)) g.attackInputDown(); if (tap.includes(i - 4)) g.attackInputUp(); if (i === 290) down('KeyD', 1); run(1, rec); } run(14, rec); down('KeyD', 0); g.attackInputDown(); run(4, rec); g.attackInputUp(); run(12, rec); }
    if (kind === 'mash') { for (let i = 0; i < N; i++) { if (i % 4 === 1) g.attackInputDown(); if (i % 4 === 3) g.attackInputUp(); run(1, rec); } }   // 連打: 次の段が出るまでの間
    if (kind === 'combo') { for (let i = 0; i < N; i++) { if (i % IV === 1) g.attackInputDown(); if (i % IV === 5) g.attackInputUp(); run(1, rec); } }
    if (kind.startsWith('dodge')) { down('KeyW', 1); run(24 + 5 * (+kind.slice(5) || 0)); down('ShiftLeft', 1); run(2, rec); down('ShiftLeft', 0); run(26, rec); down('KeyW', 0); run(N - 28, rec); }
    if (kind === 'jump') { down('Space', 1); run(2, rec); down('Space', 0); run(N - 2, rec); }   // 跳躍と着地
    if (kind === 'draw') { S.combatStanceT = 3; calmOff = true; g.armWeaponNow ? 0 : 0; for (let i = 0; i < N; i++) { S.combatStanceT = 3; if (i === 1) g.attackInputDown(); if (i === 4) g.attackInputUp(); run(1, rec); } }
    if (kind === 'sheathe') { run(60); hold = false; S.combatStanceT = 0.05; run(N, rec); }   // 構え → 納刀(calm でないので剣を持って始まる)
    if (kind === 'victory') { S.dialogueActive = true; g.requestFaceShot('victory', 9); run(30); run(N, rec); }
    if (kind === 'talk') { S.dialogueActive = true; ['neutral', 'joy', 'surprise', 'anger', 'sadness', 'determination', 'closed', 'pain', 'joy', 'neutral'].forEach(e => { S.dialogueExpr = e; const n = rec.n || 0; run(34); S.dialogueExpr = e; rec.n = 0; run(1, rec); }); S.dialogueActive = false; }
    if (kind === 'skill' || kind === 'charge') { const n = kind === 'charge' ? 60 : 4; S.mp = 999; run(4, rec); g.skillInputDown(); run(n, rec); g.skillInputUp(); run(N - n - 4, rec); }   // スキル 1 を短く押す / 溜めてから放す
    if (kind.startsWith('clip-')) { const n = kind.slice(5); run(10); run(2, rec); S.swinging = true; S.swingLockFacing = S.facing; g.beginMove(n); run(N - 2, rec); }   // 1 つの型だけ(スキルの判定は出ない)
    if (kind === 'hit') { S.playerHitReactT = .20; run(N, rec); }
    const deg = 180 / Math.PI, rg = a => a.length ? Math.max(...a) - Math.min(...a) : 0, m = {};
    const Y = log.map(r => r.yaw), L = log.map(r => r.lean);
    { const t = log.filter(r => r.cd && r.tip != null).map(r => r.tip); if (t.length) m.tipMin = +Math.min(...t).toFixed(3); }
    m.chestYaw = +(rg(Y) * deg).toFixed(1); m.lean = [+(Math.min(...L) * deg).toFixed(1), +(Math.max(...L) * deg).toFixed(1)];
    let j = 0; for (let i = 2; i < Y.length; i++) j = Math.max(j, Math.abs(Y[i] - 2 * Y[i - 1] + Y[i - 2]) * deg); m.jerk = +j.toFixed(1);
    for (const s of ['R', 'L']) { const a = log.filter(r => r.held && r['g' + s] != null).map(r => r['g' + s]); if (a.length) m['grip' + s] = [+Math.max(...a).toFixed(3), +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3)]; }
    { const a = log.map(r => Math.max(r.gR || 0, r.gL || 0)); m.gripBad = a.map((x, i) => [i, +x.toFixed(2)]).filter(x => x[1] > .05).slice(0, 24).join(' '); } m.clips = S.moveClip; m.idleOff = g.G.idleOff || null;   // 立っている時の足の位置(体から見た x・z。0 = 休め、1 = 構え)
    { let sum = 0, n = 0, mx = 0; const lo = Math.min(...log.flatMap(r => r.f.map(q => q[1])));   // 足が床にある間(両フレームとも足首が低い)の水平の動き
      for (let i = 1; i < log.length; i++) for (const s of [0, 1]) { const A = log[i - 1].f[s], C = log[i].f[s]; if (A[1] > lo + .025 || C[1] > lo + .025) continue; const v = Math.hypot(C[0] - A[0], C[2] - A[2]); sum += v; n++; mx = Math.max(mx, v); }
      m.slip = [+(sum / Math.max(1, n) * 60).toFixed(3), +mx.toFixed(3)]; }
    // 足の裏の滑り(m/s: 平均・最大)、床にいる割合、歩幅(両足 1 周期 m)、周期(秒)、頭の上下(m)、速さ
    { let sum = 0, n = 0, mx = 0, over = 0; const st = [0, 0], td = [[], []];
      for (let i = 1; i < log.length; i++) for (const s of [0, 1]) { let bst = 1e9;
        for (const k of [0, 1, 2]) { const A = log[i - 1].s[s][k], C = log[i].s[s][k]; if (A[1] < .02 && C[1] < .02) bst = Math.min(bst, Math.hypot(C[0] - A[0], C[2] - A[2]) * 60); }
        if (bst < 1e8) { sum += bst; n++; st[s]++; mx = Math.max(mx, bst); if (bst > .5) { over++; (m.slips = m.slips || []).push(i + 'LR'[s] + bst.toFixed(1)); } }
        if (log[i].pl[s] && !log[i - 1].pl[s]) td[s].push(i); }
      m.sole = { avg: +(sum / Math.max(1, n)).toFixed(3), max: +mx.toFixed(2), over05: +(over / Math.max(1, n)).toFixed(3) };
      // 攻撃の足: 足のどちらかが動いているコマの割合(振り始め〜振り終わりの 0.25 秒後)、前後の足が入れ替わった回数、腰が後ろへ戻った距離の合計(m)
      { let on = 0, mv = 0, cr = 0, bk = 0, tail = 0, sg = 0; for (let i = 1; i < log.length; i++) { tail = log[i].cd ? 15 : tail - 1; if (tail <= 0) continue; on++; if ([0, 1].some(s => Math.min(...[0, 1, 2].map(k => Math.hypot(log[i].s[s][k][0] - log[i - 1].s[s][k][0], log[i].s[s][k][2] - log[i - 1].s[s][k][2]))) > .004)) mv++; const o = log[i].o; if (Math.abs(o) > .08) { const g2 = Math.sign(o); if (sg && g2 !== sg) cr++; sg = g2; } bk += Math.max(0, log[i - 1].w - log[i].w); }
        { let q = 0, at = 0; for (let i = 1; i < log.length; i++) for (const s of [0, 1]) { const A = Math.min(...log[i - 1].s[s].map(p => p[1])), B2 = Math.min(...log[i].s[s].map(p => p[1])); if (A - B2 > q) { q = A - B2; at = i; } } m.drop = [+q.toFixed(3), at]; }   // 足が 1 コマで落ちる高さの最大(m)
        if (on) m.atk = { feetMove: +(mv / on).toFixed(2), cross: cr, back: +bk.toFixed(3) }; }
      const f = log.length - 1; m.contact = +((st[0] + st[1]) / 2 / f).toFixed(3); m.planted = +(log.reduce((a, r) => a + r.pl[0] + r.pl[1], 0) / 2 / log.length).toFixed(3);
      const dist = (i, j) => { let d = 0; for (let k = i + 1; k <= j; k++) d += Math.hypot(log[k].p[0] - log[k - 1].p[0], log[k].p[1] - log[k - 1].p[1]); return d; };
      m.speed = +(dist(0, f) / f * 60).toFixed(2); m.bob = +rg(log.map(r => r.h)).toFixed(3); m.dist = +dist(0, f).toFixed(2);
      m.hop = [0, 0]; for (let i = 1; i <= f; i++) { const q = Math.abs(log[i].h - log[i - 1].h); if (q > m.hop[0]) m.hop = [+q.toFixed(3), i]; }   // 頭の高さの 1 コマの変化の最大
      const c = td.filter(a => a.length > 1).map(a => [(a[a.length - 1] - a[0]) / (a.length - 1), dist(a[0], a[a.length - 1]) / (a.length - 1)]);
      if (c.length) { m.period = +(c.reduce((x, y) => x + y[0], 0) / c.length / 60).toFixed(3); m.stride = +(c.reduce((x, y) => x + y[1], 0) / c.length).toFixed(2); m.contactSec = +(m.period * m.planted).toFixed(3); }
      m.firstStep = td.flat().length ? Math.min(...td.flat()) : -1; const last = td.flat().length ? Math.max(...td.flat()) : -1; m.lastStep = last; m.steps = td.flat().sort((x, y) => x - y);   // 着地したコマ
      const fin = log[f].face, wr = x => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))); let a = f; while (a > 0 && wr(log[a - 1].face - fin) < .087) a--; m.turned = a;
      const LL = log.map(r => r.lean); let q = f; while (q > 0 && Math.abs(LL[q - 1] - LL[f]) < .035) q--; m.leanStill = q;
      const tr = []; for (let i = 1; i < log.length; i++) if (log[i].cd && !log[i - 1].cd) tr.push(i); m.swings = tr; }
    return { imgs, m, az: AZ, log: log.map(r => [...r.s.flat().map(q => +q[1].toFixed(3)), ...r.s.flatMap(q => [+q[0][0].toFixed(3), +q[0][2].toFixed(3)]), r.pl[0], r.pl[1], r.cd, +r.h.toFixed(3), +r.p[0].toFixed(3), +r.p[1].toFixed(3), r.b, r.g]) };
  }, [kind, SC[kind], W, H, VIDEO, NUMS]);
  out.az.forEach((a, i) => {
    const d = `${OUT}/${NAME}-${kind}-${a}`; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d);
    out.imgs[i].forEach((u, k) => fs.writeFileSync(`${d}/f${String(k + 1).padStart(4, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  });
  if (process.env.DUMP) fs.writeFileSync(`${OUT}/${NAME}-${kind}.log.json`, JSON.stringify(out.log));
  await page.close(); console.log(kind, ((Date.now() - T0) / 1000).toFixed(0) + 's');
  if (errors.length) out.m.errors = errors.slice(0, 2);
  return out.m;
}
