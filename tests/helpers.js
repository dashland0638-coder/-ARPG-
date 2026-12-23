// @ts-check

/**
 * Attaches a listener that collects console.error messages and uncaught
 * page errors into the array it returns. Call this before openGame() and
 * assert the array is empty at the end of the test.
 *
 * This matters more than it looks: buildWorld() and continueGame() catch
 * their own exceptions and fall back rather than crash the page (see
 * ARCHITECTURE.md), so a broken module boundary shows up as a
 * console.error, not a pageerror or a failed assertion elsewhere. A test
 * that only checked pageerror would pass right through a real bug - which
 * is exactly how the src/textures/textures.js `renderer`/`qualityIdx`
 * split bug shipped undetected for a commit.
 */
function watchErrors(page) {
  const messages = [];
  page.on('pageerror', err => messages.push(`[pageerror] ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') messages.push(`[console.error] ${msg.text()}`);
  });
  return messages;
}

/**
 * Navigates to the app (baseURL from playwright.config.js) and waits for
 * the title screen to appear. Three.js is bundled by Vite now, so the only
 * external request left is Google Fonts - non-critical (the page has
 * fallback fonts). Fulfilled here with an empty (but successful) stylesheet
 * rather than aborted, so a network-restricted runner doesn't also get a
 * "failed to load resource" console.error alongside every test's real
 * assertions on watchErrors().
 *
 * 開発用 UI(テストモード入口・デバッグモード)は URL に ?dev=1 がある時だけ
 * 有効(UI-002-B)。既存の spec はすべて開発用 URL で開く前提なので、既定は
 * /?dev=1。通常 URL(本番扱い)を確かめる時だけ { dev: false } を渡す。
 */
/* base: 開く URL の土台。既定は開発サーバー(baseURL)。公開用のビルド(vite preview)を開く時は
   PROD_BASE を渡す(tests/production-build.spec.js) */
async function openGame(page, { dev = true, base = '/', query = '' } = {}) {
  await page.route('**://fonts.googleapis.com/**', route =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' })
  );
  await page.goto(base + (dev ? '?dev=1' + query : ''));   // query: '&costume=main' など
  await page.waitForFunction(
    () => document.getElementById('title-screen').style.display === 'flex',
    { timeout: 15_000 }
  );
}

/**
 * Historically drove the character-creation screen (class/gender/
 * personality/name cards + the dice roll). That screen was removed when
 * character creation was abolished (#41, 2部制) - every new game now starts
 * as the fixed Chapter 1 cast (剣士) the moment "はじめる" is clicked, with
 * no prior steps and no player-chosen name. This is now a no-op left in
 * place (accepting, and ignoring, the same options object) purely so every
 * existing call site - `await createCharacter(page, {...}); await
 * page.click('#cc-start-btn');` - keeps reading the same two-step shape
 * without touching every spec file. New tests don't need to call this at
 * all; `page.click('#cc-start-btn')` alone is enough to start a game.
 */
async function createCharacter(page, _opts = {}) {
  await page.waitForSelector('#cc-start-btn');
}

/**
 * Patches window.AudioContext/webkitAudioContext (before any app script
 * runs) to stash the real AudioContext instance on window.__testAudioCtx,
 * so a test can read its .state directly instead of needing a debug hook
 * wired into the app itself. Call before openGame().
 */
async function exposeAudioContext(page) {
  await page.addInitScript(() => {
    window.__testAudioCtx = null;
    const OrigAC = window.AudioContext || window.webkitAudioContext;
    function Patched(...args) {
      const ctx = new OrigAC(...args);
      window.__testAudioCtx = ctx;
      return ctx;
    }
    window.AudioContext = Patched;
    window.webkitAudioContext = Patched;
  });
}

/** Clicks past the town-arrival dialogue lines (2, but bounded generously). */
async function dismissIntroDialogue(page) {
  for (let i = 0; i < 5; i++) {
    const active = await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'));
    if (!active) return;
    await page.click('#dialogue-overlay');
    await page.waitForTimeout(300);
  }
}

/**
 * Turns off the "カメラ自動追従" setting via the pause menu. Several tests
 * walk to the bartender with a fixed W+A/W hold that assumes the tavern's
 * spawn camYaw never changes for the duration of the walk (camera-relative
 * movement - see inputToWorldDir()). The camera auto-follow feature rotates
 * the camera to face the player's own movement direction while walking,
 * which invalidates that fixed-heading assumption and can walk the
 * character off course. Call this after dismissIntroDialogue() (the pause
 * menu won't open while dialogueActive) and before any such fixed-key walk.
 */
async function disableCameraAutoFollow(page) {
  /* 演出・会話の最中はメニューが開かない(Escape が効かない)。遅い環境では直前の演出の終わりが
     読めないので、一度押して待ち続けるのではなく、開くまで押し直す(会話が出ていれば送る)。
     押し直しは 60 回(約 1.5 分)まで ―― それでも開かなければ下の待ちで失敗する */
  const menuOpen = () => page.evaluate(() => document.getElementById('menu-overlay').classList.contains('active'));
  for (let i = 0; i < 60 && !(await menuOpen()); i++) {
    if (await page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'))) {
      await page.evaluate(() => document.getElementById('dialogue-overlay').click());
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
  }
  await page.waitForFunction(() => document.getElementById('menu-overlay').classList.contains('active'));
  // 設定はメニューの「設定」タブにある(UI-002-F)
  await page.click('#menu-overlay [data-menu-tab="settings"]');
  const label = await page.$eval('#set-camauto', el => el.textContent.trim());
  if (label !== 'なし') await page.click('#set-camauto');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('menu-overlay').classList.contains('active'));
}

/**
 * Enters the game through Test Mode (title -> 🛠テストモード), optionally
 * sortieing straight into a scenario (Scenario Test Mode).
 *
 * This is the short way into any dungeon: the alternative is seeding a fake
 * save past the scenario's minLevel, continuing from it, walking to the
 * bartender and clicking through the tavern dialogue, which is slow and
 * flaky under the software renderer (see duskvillage.spec.js).
 *
 * Nothing here touches the real save - Test Mode sets state.testMode, and
 * saveGame() is a no-op while it is set.
 *
 * @param {object} opts
 *   classKey  - CLASSES key ('warrior' | 'rogue' | 'mage' | 'archer'). Required.
 *   guestKey  - CLASSES key for the guest companion, or null/undefined for solo.
 *   scenario  - SCENARIO_DEFS key to sortie into, or null/undefined for the
 *               training ground.
 *   level     - level slider value. Levels only exist under the old-growth
 *               rules, so passing a level also selects rules:'legacy'
 *               (what these tests got before TEST-MODE-CURRENT-001).
 *   rules     - 'current' (default: same rules as Chapter 1 in normal play) or
 *               'legacy' (old growth systems: level, job change, sphere board,
 *               drops). TEST-MODE-CURRENT-001.
 *   waypoint  - scenario-waypoints.js id to start from instead of the
 *               scenario's entrance (WORK 4), or null/undefined for the
 *               entrance. Only offered for scenarios that register any.
 */
async function startTestMode(page, opts) {
  const { classKey, guestKey, scenario, level, waypoint } = opts;
  const rules = opts.rules || (level != null ? 'legacy' : 'current');
  await page.click('#open-testmode-btn');
  await page.click(`#testmode-rules-grid [data-test-rules="${rules}"]`);
  await page.waitForSelector(`.class-card[data-key="${classKey}"]`);
  await page.click(`.class-card[data-key="${classKey}"]`);
  await page.waitForFunction(() => document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  if (guestKey) await page.click(`#testmode-guest-grid .testmode-job-card[data-guest-key="${guestKey}"]`);
  if (scenario) {
    /* シナリオはチャプターごとに出る(TEST-CHAPTER-SELECT-001)。既定のチャプター(第一章)に
       無ければ、そのシナリオが出るチャプターを順に選ぶ */
    const card = `#testmode-scenario-grid .testmode-job-card[data-scenario-key="${scenario}"]`;
    if (!(await page.locator(card).count())) {
      const chapters = await page.$$eval('#testmode-chapter-grid .testmode-job-card', els => els.map(e => e.dataset.chapterId));
      for (const id of chapters) {
        await page.click(`#testmode-chapter-grid .testmode-job-card[data-chapter-id="${id}"]`);
        if (await page.locator(card).count()) break;
      }
    }
    await page.click(card);
  }
  // 開始地点は選択中シナリオに依存して描き直されるので、シナリオの後で押す
  if (waypoint) {
    await page.waitForSelector(`#testmode-waypoint-grid .testmode-job-card[data-waypoint-id="${waypoint}"]`);
    await page.click(`#testmode-waypoint-grid .testmode-job-card[data-waypoint-id="${waypoint}"]`);
  }
  if (level != null) {
    await page.$eval('#testmode-level', (el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, level);
  }
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => {
    const wrap = document.getElementById('canvas-wrap');
    return !!(wrap && wrap.querySelector('canvas'));
  }, { timeout: 20_000 });
}

/**
 * Measures how much each element's bounding box enters the central 60%×60%
 * of the viewport (UI-002-D HD-D02 / HD-D30). Returns, per selector,
 * { x, y, w, h, visible, center } where center is the overlap area in px²
 * (0 when the element is hidden or absent). Used by the HUD layout specs of
 * WI-D2 and later (D3 / D4) so they all judge "the centre" the same way.
 */
async function centralIntrusion(page, selectors) {
  return page.evaluate(sels => {
    const W = innerWidth, H = innerHeight;
    const cx0 = W * 0.2, cx1 = W * 0.8, cy0 = H * 0.2, cy1 = H * 0.8;
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) { out[sel] = null; continue; }
      let n = el, visible = true;
      while (n && n !== document.body) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') { visible = false; break; }
        n = n.parentElement;
      }
      const r = el.getBoundingClientRect();
      const ix = Math.max(0, Math.min(r.right, cx1) - Math.max(r.left, cx0));
      const iy = Math.max(0, Math.min(r.bottom, cy1) - Math.max(r.top, cy0));
      out[sel] = { x: r.left, y: r.top, w: r.width, h: r.height, visible,
        center: visible && r.width > 0 && r.height > 0 ? Math.round(ix * iy) : 0 };
    }
    return out;
  }, selectors);
}

/* 通知(UI-002-D WI-D5)を表示された瞬間に記録する。中央トースト(.item-pop、1.7 秒で消える)と
   左下ログ(.msg-log-line)を channel 'toast' / 'log'、テストモードの Arena の記録(.arena-feedback-line)を
   'arena' として window.__notes に積む。
   ページを開く前(openGame の前)に呼ぶ。拾得ポップも .item-pop なので 'toast' に入る */
async function watchNotifications(page) {
  await page.addInitScript(() => {
    window.__notes = [];
    new MutationObserver(muts => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.classList.contains('item-pop')) window.__notes.push({ channel: 'toast', text: n.textContent || '' });
          else if (n.classList.contains('msg-log-line')) window.__notes.push({ channel: 'log', text: n.textContent || '' });
          // テストモードの Arena の記録(#arena-feedback-log、通常プレイには出ない)。技名の確認に使う
          else if (n.classList.contains('arena-feedback-line')) window.__notes.push({ channel: 'arena', text: n.textContent || '' });
        }
      }
    }).observe(document, { childList: true, subtree: true });   // documentElement はまだ無いことがある
  });
}

/* 処刑の窓が開いている間は、攻撃の入力が処刑になる(CH1 中央メッセージ削減)。体幹を削るために攻撃キーを
   押し続けるテストが、窓に気付く前に攻撃キーで処刑してしまわないよう、窓を確かめるのと押すのを同じ JS の
   実行の中で行う(page.keyboard では確かめてから押すまでの間にゲームのフレームが進むことがある) */
/** 処刑の窓が開いていなければ攻撃キー(J)を押し下げて true。開いていれば押さずに false */
const attackDownUnlessExecutable = page => page.evaluate(() => {
  if (document.querySelector('#execute-prompt.show')) return false;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j' }));
  return true;
});
/** 攻撃キー(J)を離す(attackDownUnlessExecutable と組で使う) */
const attackUp = page => page.evaluate(() => {
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', key: 'j' }));
});

/** 記録した通知の数(この時点より後の通知だけを見るための目印) */
const noteMark = page => page.evaluate(() => (window.__notes || []).length);

/** 目印 since より後の通知の文言。channel を省くと両方 */
const notesSince = (page, since = 0, channel = null) => page.evaluate(([s, c]) =>
  (window.__notes || []).slice(s).filter(n => !c || n.channel === c).map(n => n.text), [since, channel]);

/**
 * Arena の敵情報パネル(#arena-enemy-info、テストモード専用のデバッグ表示)は毎フレーム書き直される
 * (14-training-ground.js updateArenaEnemyInfo)。予兆(WINDUP)・分離(SPLIT)のような短い相は、テストから
 * 間隔を空けて 1 回ずつ読むと取りこぼす ―― 読む間隔は実時間で、相の長さはゲーム内時間なので、機械の
 * 速さしだいで観測できたりできなかったりした(CI-001)。recordArenaInfo() でページの中に書き直しのたびの
 * 内容を記録し、drainArenaInfo() で前に読んでから今までの内容(と今の内容)をまとめて受け取る。
 */
async function recordArenaInfo(page) {
  await page.evaluate(() => {
    const el = document.getElementById('arena-enemy-info');
    window.__arenaInfoLog = [];
    new MutationObserver(() => { window.__arenaInfoLog.push(el.innerHTML); })
      .observe(el, { childList: true, characterData: true, subtree: true });
  });
}
async function drainArenaInfo(page) {
  return page.evaluate(() => {
    const log = window.__arenaInfoLog || [];
    window.__arenaInfoLog = [];
    log.push(document.getElementById('arena-enemy-info').innerHTML);
    return log;
  });
}
/** 敵情報パネルの HTML から 1 行の値を取る(例: 'AI State', 'Punish', 'Tier', 'Guard') */
function arenaInfoValue(html, key) {
  const m = new RegExp(key + ':\\s*([^<]*)').exec(html || '');
  return m ? m[1].trim() : null;
}

/**
 * 本編の酒場で、鍛冶士(加入後)まで歩いて鑑定所を開く。鍛冶士の加入前は施設が無い
 * (PROGRESSION-004)ので、加入済みのセーブで使う。カメラ追従を切った酒場の固定 camYaw では
 * W+D が鍛冶士の方向。この道は鍛冶士の炉の当たり判定に突き当たり、止まる位置が鍛冶士の
 * 範囲(3m)のちょうど縁になる(押し続けている間は当たり判定の押し戻しで範囲の内外を
 * 毎フレーム行き来する。インタラクトの表示もそれに合わせて点滅する。実測)。手を離した
 * 位置が内か外かは run ごとに違う。そこで、W+D を押し続けたまま短い間隔で I キーを押す
 * (プレイヤーが鍛冶士へ寄りながら I を押すのと同じ)。範囲に入ったフレームで開く。
 * 開けたら true。
 *
 * W+D だけで歩くと、鍛冶屋の手前の障害物(x ≈ -3.9)に正面から当たり、沿ってほとんど進まない
 * まま歩数を使い切る run があった(遅い CI。歩く距離はゲーム内の時間、歩数は実時間で数える)。
 * 一歩おきに W だけで歩き、障害物に沿って鍛冶屋の側(+z)へ滑らせる。
 */
async function openAppraisalAtSmith(page, maxSteps = 80) {
  await disableCameraAutoFollow(page);
  const isOpen = () => page.evaluate(() => document.getElementById('appraisal-overlay').classList.contains('active'));
  for (let i = 0; i < maxSteps; i++) {
    const keys = i % 2 ? ['KeyW'] : ['KeyW', 'KeyD'];
    for (const key of keys) await page.keyboard.down(key);
    for (let k = 0; k < 3; k++) {
      await page.keyboard.press('KeyI');
      await page.waitForTimeout(60);
      if (await isOpen()) break;
    }
    for (const key of keys) await page.keyboard.up(key);
    if (await isOpen()) return true;
    await page.waitForTimeout(100);
  }
  return isOpen();
}


/**
 * CHARACTER-PIPELINE-001: the body the camera actually draws, for the arm-vs-body pose tests.
 * Installs window.__visibleBody(T, root, excl, camera, skip?) in the page. It returns meshes whose
 * geometry is in world space as rendered:
 *  - plain meshes: visible, on a layer the game camera renders (the legacy body is moved to layer 31
 *    while the Blender GLB costume is shown), not outline / X-ray / shadow-only shells, not in `excl`
 *  - SkinnedMesh (the GLB costume): the current pose is baked (skinning applied, as drawn), and
 *    triangles whose vertices are driven mainly by the arm / head bones are dropped -- the same split the
 *    legacy tests make by excluding the arm and head pivots (sleeves and gloves move with the arm)
 * Baked meshes are double-sided so a ray from inside counts its exit.
 */
const VISIBLE_BODY_SCRIPT = `
window.__visibleBody = function (T, root, excl, camera, skip) {
  const SKIP_BONE = /^(shoulder|elbow|hand)[LR]$|^(head|eyes)$/;
  const out = [];
  const dbl = window.__visibleBodyMat || (window.__visibleBodyMat = new T.MeshBasicMaterial({ side: T.DoubleSide }));
  root.updateMatrixWorld(true);
  root.traverse(m => {
    if (!m.isMesh || excl.has(m) || !m.geometry) return;
    if (m.userData.isOutline || m.userData.isXray || m.userData.shadowProxy) return;
    if (skip && skip(m)) return;
    for (let p = m; p; p = p.parent) if (p.visible === false) return;
    if (camera && !m.layers.test(camera.layers)) return;
    if (!m.isSkinnedMesh) { out.push(m); return; }
    m.skeleton.update();
    const g = m.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index;
    const n = pos.count, P = new Float32Array(n * 3), drop = new Uint8Array(n), v = new T.Vector3();
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
      P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      const ws = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)], js = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)];
      let best = 0; for (let k = 1; k < 4; k++) if (ws[k] > ws[best]) best = k;
      const bone = m.skeleton.bones[js[best]];
      drop[i] = bone && SKIP_BONE.test(bone.name) ? 1 : 0;
    }
    const keep = [], cnt = idx ? idx.count : n;
    for (let i = 0; i < cnt; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      if (!(drop[a] || drop[b] || drop[c])) keep.push(a, b, c);
    }
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(P, 3));
    bg.setIndex(keep);
    const bm = new T.Mesh(bg, dbl);
    bm.userData.bakedFrom = m.name;
    bm.updateMatrixWorld(true);
    out.push(bm);
  });
  return out;
};`;
function installVisibleBody(page) { return page.addInitScript(VISIBLE_BODY_SCRIPT); }

export { watchErrors, installVisibleBody, openGame, exposeAudioContext, createCharacter, dismissIntroDialogue, disableCameraAutoFollow, startTestMode, centralIntrusion,
  watchNotifications, noteMark, notesSince, attackDownUnlessExecutable, attackUp,
  recordArenaInfo, drainArenaInfo, arenaInfoValue, openAppraisalAtSmith };
