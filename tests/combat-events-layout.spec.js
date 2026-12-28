// @ts-check
/* UI-002-D WI-D6 ―― 戦闘中の状態表示(処刑・インタラクト・コンボ・ボスバー・制限時間)と、
 * WI-D4 / WI-D5 から引き継いだ重なり(ボスバー×Character Zone、左下ログ×スティック)。
 *
 *   処刑        処刑の対象の敵の上(ダメージ数値と同じ水平位置)に出て、画面中央 60%×60% の中に
 *               収まり、タップを受け取れる。周りのゾーン(Character / Mini-map / Action)を覆わない
 *   インタラクト タッチでは攻撃ボタンのそばの決まった位置(DEC-070)。PC では対象の上
 *   コンボ      画面下中央ではなく Action Zone の近く。処刑・Action ボタン・PC の能力表示と重ならない
 *   ボスバー / 制限時間  互いに、また Character Zone・Mini-map Zone と重ならない
 *   左下ログ    844×390 でスティックの領域に重ならず、最新 3 行だけ見える
 *
 * UI-002-D WI-D7(D1〜D6 の統合監査):
 *   入力領域    処刑・インタラクトはスティックの領域・Action ボタンに重ならない(カメラが回って対象が
 *               画面の外・左下に来ても)
 *   押している間 プロンプトを押したままカメラが動いても位置が変わらず、離すと実行される
 *   階層表示    844×390 で Character パネルが洋館の階層表示で広がっても、ボスバー・制限時間と重ならない
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, dismissIntroDialogue, startTestMode, disableCameraAutoFollow, attackDownUnlessExecutable, attackUp } from './helpers.js';

const INSET = { top: 0, left: 47, bottom: 21, right: 47 };
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const rectOf = (page, sel) => page.locator(sel).first().evaluate(el => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
});
async function setInset(page, inset) {
  if (!inset) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: inset });
}
/* 2 つの矩形の中心の距離(親指の移動) */
const reach = (a, b) => Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2);
const zoneOf = vp => ({ left: vp.width * 0.2, top: vp.height * 0.2, right: vp.width * 0.8, bottom: vp.height * 0.8 });
const inZone = (r, z) => r.left >= z.left - 0.5 && r.top >= z.top - 0.5 && r.right <= z.right + 0.5 && r.bottom <= z.bottom + 0.5;

/* 見えている要素の矩形(周りのゾーンの要素。表示されていないものは除く) */
const visibleRects = (page, sels) => page.evaluate(ss => ss.map(s => {
  const el = document.querySelector(s);
  if (!el) return null;
  let n = el;
  while (n && n !== document.body) {
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    n = n.parentElement;
  }
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { sel: s, left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
}).filter(Boolean), sels);
/* TF-03: CI でだけまれに起きる重なり(844×390 でインタラクトが #joy-zone に 0.1px 重なる)の手がかり。
   プロンプトの位置・表示が書き換わるたびに、そのときのページの状態(画面の大きさ・スティックの矩形・
   プロンプトの幅)を控えておき、失敗したときだけメッセージに添える。判定の条件は変えない */
async function recordPromptWrites(page, sel) {
  await page.evaluate(s => {
    const el = document.querySelector(s), joy = document.getElementById('joy-zone');
    const log = window.__promptWrites = [];
    const r4 = r => [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * 1000) / 1000);
    new MutationObserver(() => {
      log.push({ t: Math.round(performance.now()), show: el.classList.contains('show'), style: [el.style.left, el.style.top],
        rect: r4(el.getBoundingClientRect()), ow: el.offsetWidth, vw: innerWidth, vh: innerHeight,
        vv: window.visualViewport ? [visualViewport.width, visualViewport.height, visualViewport.scale] : null,
        joy: joy ? r4(joy.getBoundingClientRect()) : null });
      if (log.length > 10) log.shift();
    }).observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
  }, sel);
}
const promptWrites = page => page.evaluate(() => JSON.stringify(window.__promptWrites || []));

const ZONE_ITEMS = ['.hud-topleft', '#hud-loot', '#minimap-wrap', '#btn-attack', '#btn-jump', '#btn-dodge', '#btn-ult',
  '#btn-charge', '#btn-skill2', '#btn-skill3', '#loot-potion-btn', '#arena-toggle-btn', '#joy-zone'];

/* 処刑の窓が開くまで前進と攻撃を繰り返す(execution-break.spec.js と同じ手順) */
/* 窓が開かなかった時の切り分け用の読み取り(何も書き換えない。CHARACTER-REBUILD-009: 8180d19 の CI shard 11 で
   PC の試験だけ 26 回振っても窓が出ず、ローカルの負荷試験では再現しなかった)。連結コードの末尾に足して、
   最寄りの敵の崩しの段階・体幹・距離・角度、処刑の入力の可否、フレームの進みを返す。判定には使わない */
const EXEC_DIAG = `
;window.__exDiag = function(){
  try {
    let en = null, best = Infinity;
    enemies.forEach(e=>{ if(e.dead || e.dormant) return; const d = state.pos.distanceTo(e.group.position); if(d < best){ best = d; en = e; } });
    return {
      enemies: enemies.filter(e=>!e.dead && !e.dormant).length,
      dist: en ? +best.toFixed(2) : null,
      state: en ? breakState(en) : null,
      knocked: !!(en && en.knockedDown), breakId: en ? (en.execBreakId || 0) : null,
      posture: en && en.posture != null ? +(+en.posture).toFixed(1) : null,
      postureMax: en && en.postureMax != null ? en.postureMax : null,
      grace: en ? +((en.postureGraceT || 0).toFixed(2)) : null,
      exec: motionExecSnapshot(),
      swinging: !!state.swinging, dodging: !!state.dodging, grounded: !!state.grounded,
      paused: !!state.paused, dialogue: !!state.dialogueActive, overlay: state.activeOverlay || null,
      hidden: document.hidden,
    };
  } catch (e) { return { error: String(e) }; }
};
`;
async function installExecDiag(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + EXEC_DIAG });
  });
}
const execDiag = page => page.evaluate(() => (window.__exDiag ? window.__exDiag() : null)).catch(e => ({ evalError: String(e) }));

let execTrail = [];   // 直近の attackUntilExecute の各回の読み取り(失敗時のメッセージ用)
/* 振る回数の上限。訓練場の Dummy(体幹 66)は、ローカルでも崩れるまでに 19〜23 回かかっていた
   (上の読み取りで確認: 21 回目で 63.7 / 66)。以前の 26 回では余裕が 3〜7 回しかなく、CI の重い runner で
   1 回あたりの当たりが減ると届かずに落ちた(8180d19 の shard 11)。崩れた時点で抜けるので、上限を上げても
   普段の所要時間は変わらない。確かめる内容(崩すと処刑が出る)は同じ */
const EXEC_ROUNDS = 45;
async function attackUntilExecute(page) {
  execTrail = [];
  for (let i = 0; i < EXEC_ROUNDS; i++) {
    await page.keyboard.down('KeyW'); await page.waitForTimeout(240); await page.keyboard.up('KeyW');
    // 窓が開いている間は攻撃の入力が処刑になる(CH1 中央メッセージ削減)。開いていたら押さない(helpers.js)
    if (!(await attackDownUnlessExecutable(page))) return true;
    await page.waitForTimeout(700); await attackUp(page);
    await page.waitForTimeout(160);
    if (await page.locator('#execute-prompt.show').isVisible().catch(() => false)) return true;
    execTrail.push({ i, t: Date.now(), ...(await execDiag(page)) });
  }
  return false;
}
const execFailMessage = attempt => `体幹を削り切ると処刑が出る(試行 ${attempt + 1}/3)。直近の読み取り: ` +
  JSON.stringify(execTrail.slice(-5));

for (const vp of [
  { name: '1280×800・PC', width: 1280, height: 800, touch: false, inset: null },
  { name: '844×390・タッチ', width: 844, height: 390, touch: true, inset: null },
  { name: '844×390・タッチ・safe-area', width: 844, height: 390, touch: true, inset: INSET },
]) {
  test.describe(`UI-002-D WI-D6: 処刑とコンボ(${vp.name})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });

    test('処刑は敵の上・中央の領域の中に出てタップでき、コンボは Action Zone の近くで、互いと周りのゾーンに重ならない', async ({ page }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      await installExecDiag(page);
      await openGame(page);
      await setInset(page, vp.inset);
      await startTestMode(page, { classKey: 'warrior' });
      await expect(page.locator('#hud')).toHaveClass(/active/);
      await disableCameraAutoFollow(page);
      await page.click('#arena-toggle-btn');
      await page.locator('#arena-roster button', { hasText: 'Dummy' }).click();
      await page.click('#arena-toggle-btn');
      await page.waitForTimeout(600);

      /* 処刑の窓(1.6 秒)が開いているのを確かめるのと、位置・HP バー・タップ先を測るのを同じ JS の実行の中で
         行う。以前は窓を見つけた後に別々の evaluate で測っていて、CI の重い shard では測るまでに窓が閉じ、
         処刑の矩形が 0 になって落ちた(CHAPTER-1-FINALIZATION-002。fdb531d の shard 13)。
         窓が閉じた後に測った場合は null が返り、もう一度窓を開けて測り直す。要件(位置・対象の上・タップ)は同じ */
      let snap = null;
      for (let attempt = 0; attempt < 3 && !snap; attempt++) {
        expect(await attackUntilExecute(page), execFailMessage(attempt)).toBe(true);
        snap = await page.evaluate(() => {
          const el = document.getElementById('execute-prompt');
          if (!el.classList.contains('show')) return null;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return null;
          const bars = [...document.querySelectorAll('.mob-hp')].filter(b => b.style.opacity !== '0')
            .map(b => { const q = b.getBoundingClientRect(); return (q.left + q.right) / 2; });
          const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            exec: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
            same: { execX: (r.left + r.right) / 2, w: r.width, bars },
            hit: !!t && (t === el || el.contains(t)),
          };
        });
      }
      expect(snap, '処刑が出ている間に測れた').not.toBeNull();
      const { exec, same, hit } = snap;
      const zone = zoneOf(vp);
      expect(inZone(exec, zone), `処刑は中央 60%×60% の中: ${JSON.stringify(exec)}`).toBe(true);
      /* 対象との関係: 処刑の水平位置は、同じフレームで測った HP バー(敵の頭上 2.1、.mob-hp。毎フレーム
         敵の位置へ書き直される)のどれかの水平位置に近い。剣士の薙ぎ払いは訓練場の藁人形にも当たるので、
         HP バーが出ている敵は 1 体とは限らない。以前は最後のダメージ数値の位置と比べていたが、それが
         別の敵の数値だったり、当たった後の前進でカメラが動いていたりすると外れた(CI-001) */
      expect(same.bars.length, '攻撃した敵の HP バーが出ている').toBeGreaterThan(0);
      const nearest = Math.min(...same.bars.map(x => Math.abs(same.execX - Math.max(zone.left, Math.min(zone.right, x)))));
      expect(nearest, `処刑は対象の敵の上: 処刑 x ${same.execX} / HP バー x ${same.bars.join(', ')}`).toBeLessThan(same.w / 2 + 40);
      // タップを受け取れる
      expect(hit, '処刑がタップを受け取れる').toBe(true);
      // 周りのゾーンを覆わない
      for (const z of await visibleRects(page, ZONE_ITEMS)) {
        expect(overlaps(exec, z), `処刑と ${z.sel}`).toBe(false);
      }
      // コンボ: 連撃の直後に出ている位置(出ていなくても配置は測れる)。画面下中央ではない
      const combo = await rectOf(page, '#combo-indicator');
      expect((combo.left + combo.right) / 2, 'コンボは画面下中央ではなく右寄り').toBeGreaterThan(vp.width * 0.6);
      expect(overlaps(combo, exec), 'コンボと処刑').toBe(false);
      for (const z of await visibleRects(page, ZONE_ITEMS)) {
        expect(overlaps(combo, z), `コンボと ${z.sel}`).toBe(false);
      }
      expect(combo.right, 'コンボは右 inset の内側').toBeLessThanOrEqual(vp.width - (vp.inset ? vp.inset.right : 0) + 0.5);
      // PC: 能力表示の列(キー表記を含む)とも重ならない
      if (!vp.touch) {
        await expect(page.locator('#touch-controls')).toHaveClass(/in-combat/);
        const labelsTop = await page.evaluate(() => {
          const el = document.getElementById('btn-ult');
          return el.getBoundingClientRect().top + parseFloat(getComputedStyle(el, '::after').top || '0');
        });
        expect(combo.bottom, 'コンボは PC 能力表示のキー表記より上').toBeLessThanOrEqual(labelsTop);
      }
      expect(errors).toEqual([]);
    });
  });
}

test.describe('UI-002-D WI-D6: インタラクト(844×390・タッチ)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test('インタラクトは攻撃ボタンのそば(親指の届く所)に 44px 以上で出て、タップを受け取れる', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await openGame(page);
    await page.click('#cc-start-btn');
    await expect(page.locator('#hud')).toHaveClass(/active/);
    await dismissIntroDialogue(page);
    await disableCameraAutoFollow(page);
    // 酒場の店主へ歩き、止まった位置でインタラクトが出ている(walkToBartender)
    expect(await walkToBartender(page), 'インタラクトが出る').toBe(true);
    await expect(page.locator('#interact-btn')).toContainText('店主');
    const it = await rectOf(page, '#interact-btn');
    expect(Math.min(it.width, it.height), '指で押せる大きさ').toBeGreaterThanOrEqual(44);
    expect(reach(it, await rectOf(page, '#btn-attack')), `攻撃ボタンから近い: ${JSON.stringify(it)}`).toBeLessThan(190);
    for (const z of await visibleRects(page, ZONE_ITEMS)) expect(overlaps(it, z), `インタラクトと ${z.sel}`).toBe(false);
    const hit = await page.evaluate(() => {
      const el = document.getElementById('interact-btn');
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!t && (t === el || el.contains(t));
    });
    expect(hit, 'インタラクトがタップを受け取れる').toBe(true);
    expect(errors).toEqual([]);
  });
});

for (const vp of [
  { name: '1280×800・PC', width: 1280, height: 800, touch: false, inset: null },
  { name: '844×390・タッチ', width: 844, height: 390, touch: true, inset: null },
  { name: '844×390・タッチ・safe-area', width: 844, height: 390, touch: true, inset: INSET },
]) {
  test.describe(`UI-002-D WI-D6: ボスバー・制限時間・ログ(${vp.name})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });

    test('ボスバーと制限時間は互いに、また Character Zone・Mini-map Zone と重ならない。ログはスティックに重ならない', async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await openGame(page);
      await setInset(page, vp.inset);
      await startTestMode(page, { classKey: 'warrior' });
      await expect(page.locator('#hud')).toHaveClass(/active/);
      // 844×390: ログに 4 行以上(Arena の出現)。最新 3 行だけ見える(行は 6.5 秒で消えるので続けて出す)
      if (vp.touch) {
        await page.click('#arena-toggle-btn');
        await expect(page.locator('#arena-roster button', { hasText: 'Dummy' })).toBeVisible();
        // 5 回をページの中で続けて押す(1 回ずつ往復すると、遅い CI では最初の行が消えてから最後の行が出る)
        await page.evaluate(() => {
          const b = [...document.querySelectorAll('#arena-roster button')].find(x => x.textContent.includes('Dummy'));
          for (let i = 0; i < 5; i++) /** @type {HTMLElement} */ (b).click();
          document.getElementById('arena-toggle-btn').click();
        });
        await expect.poll(() => page.locator('#msg-log .msg-log-line').count(), { timeout: 5_000 }).toBeGreaterThanOrEqual(4);
      }

      // ボスバー・制限時間は条件表示(ボス戦・周回)。フレームごとに書き戻されるため、出す・測る・戻すを
      // 1 回の evaluate で行う。ボスの名前は長めの文言で幅を確かめる
      const m = await page.evaluate(() => {
        const bar = document.getElementById('boss-bar-wrap');
        const timer = document.getElementById('scenario-timer');
        const name = document.getElementById('boss-bar-name');
        const prev = { show: bar.classList.contains('show'), disp: timer.style.display, t: timer.textContent, n: name.textContent };
        bar.classList.add('show'); timer.style.display = 'block'; timer.textContent = '⏱ 12:34'; name.textContent = '屋敷の主の残響';
        const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
        const out = { bar: box(bar), timer: box(timer), panel: box(document.querySelector('.hud-topleft')),
          map: box(document.getElementById('hud-zone-tr')), minimap: box(document.getElementById('minimap-wrap')),
          loot: box(document.getElementById('hud-loot')) };
        bar.classList.toggle('show', prev.show); timer.style.display = prev.disp; timer.textContent = prev.t; name.textContent = prev.n;
        return out;
      });
      expect(overlaps(m.bar, m.timer), 'ボスバーと制限時間').toBe(false);
      for (const [k, r] of [['Character Zone', m.panel], ['所持品', m.loot], ['Mini-map Zone', m.map], ['ミニマップ', m.minimap]]) {
        expect(overlaps(m.bar, r), `ボスバーと ${k}`).toBe(false);
        expect(overlaps(m.timer, r), `制限時間と ${k}`).toBe(false);
      }
      expect(m.bar.right - m.bar.left, 'ボスバーの幅が残っている').toBeGreaterThan(180);

      if (vp.touch) {
        const joy = await rectOf(page, '#joy-zone');
        const lines = await visibleRects(page, ['#msg-log .msg-log-line:nth-last-child(1)', '#msg-log .msg-log-line:nth-last-child(2)',
          '#msg-log .msg-log-line:nth-last-child(3)', '#msg-log .msg-log-line:nth-last-child(4)']);
        expect(lines.length, '844×390 では最新 3 行だけ見える').toBe(3);
        for (const l of lines) {
          expect(overlaps(l, joy), `ログ ${l.sel} はスティックの領域に重ならない`).toBe(false);
          expect(l.left, 'ログは左 inset の内側').toBeGreaterThanOrEqual((vp.inset ? vp.inset.left : 0) + 12 - 0.5);
          for (const r of [m.panel, m.loot]) expect(overlaps(l, r), `ログ ${l.sel} と Character Zone・所持品`).toBe(false);
        }
      }
      expect(errors).toEqual([]);
    });
  });
}

/* 酒場の店主へ歩く(mansion-scenario.spec.js と同じ導線)。止まった後もインタラクトが出ていれば true。
   酒場の固定 spawn(camYaw 135°)では W+A が +Z ―― spawn(0,10) から店主(0,20)へまっすぐ向かい、
   カウンターに当たって範囲(3m)の中で止まる。以前は鍛冶士の作業台(-6.5,12)へ W+D で歩いていたが、
   その道は作業台の範囲の縁(中心から約 2m)をかすめるだけで、家具に当たった時の逸れ方しだいで
   範囲に入らない・入ってすぐ出ることがあった(ゲーム内の時間の進み方で変わる。CI-001) */
async function walkToBartender(page) {
  const shown = () => page.locator('#interact-btn.show').isVisible().catch(() => false);
  for (let i = 0; i < 30; i++) {
    await page.keyboard.down('KeyW'); await page.keyboard.down('KeyA');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyW'); await page.keyboard.up('KeyA');
    await page.waitForTimeout(200);
    if (!(await shown())) continue;
    await page.waitForTimeout(1500);   // 止まるまで(ゲーム内 約0.4秒)
    if (await shown()) return true;
  }
  return false;
}
async function startTavern(page, inset) {
  await openGame(page);
  await setInset(page, inset);
  await page.click('#cc-start-btn');
  await expect(page.locator('#hud')).toHaveClass(/active/);
  await dismissIntroDialogue(page);
  await disableCameraAutoFollow(page);
}
const INPUT_ITEMS = ['#joy-zone', '#btn-attack', '#btn-jump', '#btn-dodge', '#btn-ult', '#btn-charge', '#btn-skill2', '#btn-skill3', '#loot-potion-btn'];

for (const inset of [null, INSET]) {
  test.describe(`UI-002-D WI-D7: プロンプトと入力領域(844×390・タッチ${inset ? '・safe-area' : ''})`, () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

    test('カメラを 1 周回す間、インタラクトはスティックの領域・Action ボタンに重ならず、攻撃ボタンのそばから動かない', async ({ page }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      await startTavern(page, inset);
      expect(await walkToBartender(page), 'インタラクトが出る').toBe(true);
      const first = await rectOf(page, '#interact-btn');
      // 対象が画面の外(カメラの後ろ)・左下に来る向きを含めて回す。カメラの回転は 1.9 rad/秒(低速描画では
      // 1 フレームの dt が抑えられて遅くなる)なので、測る回数で 1 周以上を見る
      let samples = 0;
      await recordPromptWrites(page, '#interact-btn');
      await page.keyboard.down('KeyQ');
      try {
        for (let i = 0; i < 70; i++) {
          await page.waitForTimeout(250);
          if (!(await page.locator('#interact-btn.show').isVisible().catch(() => false))) continue;
          const it = await rectOf(page, '#interact-btn');
          samples++;
          const hits = (await visibleRects(page, INPUT_ITEMS)).filter(z => overlaps(it, z));
          const moved = Math.abs(it.right - first.right) + Math.abs(it.bottom - first.bottom);
          const why = moved < 1 && !hits.length ? '' : ` 位置の書き換え: ${await promptWrites(page)}`;
          expect(moved, `インタラクトは動かない: ${JSON.stringify(it)}${why}`).toBeLessThan(1);
          for (const z of hits) {
            expect(overlaps(it, z), `インタラクトと ${z.sel}(${i}): ${JSON.stringify(it)} / ${JSON.stringify(z)}${why}`).toBe(false);
          }
        }
      } finally {
        await page.keyboard.up('KeyQ');
      }
      expect(samples, 'カメラを回している間もインタラクトが出ている').toBeGreaterThan(20);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('UI-002-D WI-D7: プロンプトを押している間(844×390・タッチ)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test('インタラクトを押したままカメラが動いても位置は変わらず、離すと実行される', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await startTavern(page, null);
    expect(await walkToBartender(page), 'インタラクトが出る').toBe(true);
    await expect(page.locator('#interact-btn')).toContainText('店主');
    await recordPromptWrites(page, '#interact-btn');
    const target = await rectOf(page, '#interact-btn');
    await page.mouse.move((target.left + target.right) / 2, (target.top + target.bottom) / 2);
    await page.mouse.down();
    // 押した瞬間の位置から測る。押すまでは対象に追従していて、押す直前の 1 フレームで丸めが 1px 変わる
    // ことがある(TF-03: CI で押す前 254 → 押してからはカメラが回ってもずっと 253)
    const before = await rectOf(page, '#interact-btn');
    // 押している間にカメラを回す(対象の画面上の位置が動く)
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyQ');
    await page.waitForTimeout(300);
    const held = await rectOf(page, '#interact-btn');
    const heldMoved = Math.abs(held.left - before.left) + Math.abs(held.top - before.top);
    expect(heldMoved, `押している間は動かない: ${JSON.stringify(before)} → ${JSON.stringify(held)}${heldMoved < 1 ? '' : ` 位置の書き換え: ${await promptWrites(page)}`}`).toBeLessThan(1);
    await page.mouse.up();
    await expect(page.locator('#scenario-overlay'), '離すとインタラクト(店主と話す = 出撃先の選択)が実行される').toHaveClass(/active/, { timeout: 5_000 });
    // 閉じた後も同じ場所に出る(指の位置を覚えられる)
    await page.click('#scenario-close-btn');
    await expect.poll(async () => {
      const r = await rectOf(page, '#interact-btn');
      return r.width ? Math.abs(r.left - held.left) + Math.abs(r.top - held.top) : 99;
    }, { timeout: 10_000 }).toBeLessThan(1);
    expect(errors).toEqual([]);
  });
});

for (const inset of [null, INSET]) {
  test.describe(`UI-002-D WI-D7: 階層表示とボスバー(844×390・タッチ${inset ? '・safe-area' : ''})`, () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

    test('洋館の階層表示で Character パネルが広がっても、ボスバー・制限時間と重ならない', async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await openGame(page);
      await setInset(page, inset);
      // 洋館の階層表示(4 列目)でパネルが既定の幅より広がる。「5F 主の間」は本編のボス戦(館の主)の部屋。
      // 名前の長さでは広がらない(バーの列 3 つ分に収まる)。階層表示は洋館の中だけで出るので、
      // character-zone.spec.js(WI-D4)と同じく表示を強制して文言を入れる
      await startTestMode(page, { classKey: 'warrior' });
      await expect(page.locator('#hud')).toHaveClass(/active/);
      await page.addStyleTag({ content: '.hud-floor{ display:block !important; }' });
      await page.evaluate(() => { document.getElementById('hud-floor').textContent = '5F 主の間'; });
      // パネルの右端は ResizeObserver が次の描画の前に CSS 変数へ書く
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const m = await page.evaluate(() => {
        const bar = document.getElementById('boss-bar-wrap');
        const timer = document.getElementById('scenario-timer');
        const name = document.getElementById('boss-bar-name');
        const prev = { show: bar.classList.contains('show'), disp: timer.style.display, t: timer.textContent, n: name.textContent };
        bar.classList.add('show'); timer.style.display = 'block'; timer.textContent = '⏱ 12:34'; name.textContent = '帰港を望む船長';
        const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
        const out = { bar: box(bar), timer: box(timer), name: box(name), panel: box(document.querySelector('.hud-topleft')),
          map: box(document.getElementById('hud-zone-tr')) };
        bar.classList.toggle('show', prev.show); timer.style.display = prev.disp; timer.textContent = prev.t; name.textContent = prev.n;
        return out;
      });
      const left0 = 16 + 348 + 8 + (inset ? inset.left : 0);
      expect(m.panel.right + 8, `前提: パネルが既定の名前の幅(右端 ${left0 - 8})より広い`).toBeGreaterThan(left0);
      for (const [k, r] of [['ボスバー', m.bar], ['制限時間', m.timer]]) {
        expect(overlaps(r, m.panel), `${k}と Character パネル: ${JSON.stringify(r)} / ${JSON.stringify(m.panel)}`).toBe(false);
        expect(overlaps(r, m.map), `${k}と Mini-map Zone`).toBe(false);
      }
      expect(overlaps(m.bar, m.timer), 'ボスバーと制限時間').toBe(false);
      expect(m.name.bottom - m.name.top, 'ボス名(最長の 7 文字)は 1 行').toBeLessThan(24);
      expect(errors).toEqual([]);
    });
  });
}
