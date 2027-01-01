// @ts-check
/* CHAPTER-1-FINALIZATION-002 P1-3: 第一章 5 段の通し(本編・新規開始から最後の酒場まで、1 本)。

   既存の第一章 E2E は区間ごと(状態注入で各段の入口・出口を見る)で、段と段の「つなぎ目」
   ―― 結果画面 → 酒場 → 帰還の会話 → 交代の一幕 → 次の出撃 ―― を一続きに通す試験が無かった。
   ここではそれだけを見る:

     新規開始 → 洋館 → (鍛冶士と再会)→ 宵待ちの村 → 幽霊船(「上へ」→ 縄梯子)
       → [再読み込みして「つづきから」] → 時計塔(「先へ」→ 崩落 → 見晴台 → 島)
       → 道(出会い → 加入 → 最終戦 → 結末)→ 最後の酒場

   この環境(SwiftShader 2〜7fps)で戦闘と道中を本当に歩き切るのは現実的でないので、
   次の 3 つだけを試験の手で短くする(進行の規則・会話・演出・セーブは本編のまま通る):
     - ボスを倒す: dealDamageToEnemy(本編の撃破と同じ入口。撃破後の演出・結果画面はそのまま)
     - 歩く: 目的の場所(店主・鍛冶士・縄梯子・見晴台・道の野営地と最終戦の手前)へ運ぶ。
       そこで起きること(会話・一覧・縄梯子の「R」・見晴台の跳躍・出会い)は本編と同じ入口から
     - 会話: 出たら送る(内容は各段の個別の試験が見ている)

   出撃は毎回、店主の前で F → 一覧の「出撃」ボタン(本編と同じ)。
   各段で見るもの: 行き先が CHAPTER1_ORDER の順に 1 枚ずつ出る / クリアが 1 ずつ記録される /
   主人公と支援が第一章の顔ぶれ(CHAPTER_CAST)どおりに替わる / ページのエラーが無い。
   途中(幽霊船の後)でページを読み直し、通常のセーブから同じ所へ戻れることも見る。 */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors } from './helpers.js';

const SAVE_KEY = 'soulforge_save_v1';

const PROBE = `
;window.__c1 = {
  snap(){
    const ov = id => { const el = document.getElementById(id); return !!el && el.classList.contains('active'); };
    const cont = document.getElementById('clear-continue-btn');
    return {world: currentWorldKey, sc: state.scenarioKey, clears: Object.assign({}, state.scenarioClears),
      cls: selectedClass, guest: state.guestClassKey || null, dlg: !!state.dialogueActive, cut: !!cutscene,
      result: ov('clear-overlay'), cont: !!cont && getComputedStyle(cont).display !== 'none',
      held: chapter1SortieHeld(), joined: typeof road2Joined !== 'undefined' && road2Joined,
      finale: typeof road2Finale !== 'undefined' && road2Finale ? road2Finale.state : null,
      testMode: !!state.testMode};
  },
  /* 立ち位置へ運ぶ(高さは今のまま。ワールドを跨がない) */
  place(x, z, y){
    state.pos.set(x, y == null ? state.pos.y : y, z);
    state.vel.set(0, 0, 0); state.yVel = 0; state.grounded = true;
    lastSolid = state.pos.clone(); voidT = 0;
    camera.position.copy(state.pos).add(getCamOffset());
    return true;
  },
  smith(){ return this.place(SMITH_POS.x + 1.2, SMITH_POS.z + 1.2); },
  bartender(){ return this.place(BARTENDER_POS.x + 1.2, BARTENDER_POS.z + 1.2); },
  killBoss(){ const b = enemies.find(e => e.isBoss && e.hp > 0); if(!b) return null; if(b.lordState || b.key === 'duskEcho' || b.key === 'towerWarden') b.phase = 3; /* 館の主・村の残響・止刻の残響は段階を飛ばせない(DEC-083・097・106)。最後の段階から倒す */ dealDamageToEnemy(b, 1e7, false); return b.key; },
  prompt(){ const el = document.getElementById('interact-btn'); return el && el.classList.contains('show') ? el.textContent : null; },
  /* 道(road2): 地面の高さに合わせて運ぶ / 北へ歩かせる(road2-ending.spec.js と同じ) */
  roadGo(x, z){
    const g = road2GroundAt(x, z);
    state.pos.set(x, g === null ? 0 : g, z); state.yVel = 0; state.grounded = true; lastSolid = state.pos.clone(); voidT = 0;
    state.vel.set(0, 0, 0); camAutoOn = false; state.camYaw = Math.PI;
    camera.position.copy(state.pos).add(getCamOffset());
    return true;
  },
  roadWalk(pts, maxRealSec){
    return new Promise(res=>{
      let i = 0, total = 0, last = performance.now();
      camAutoOn = false;
      window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyW'}));
      const done = r => { window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyW'})); res(r); };
      const tick = ()=>{
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; total += dt;
        if(state.dialogueActive){ if(total > maxRealSec) return done({ok:false, dialogue:true}); requestAnimationFrame(tick); return; }
        const [tx, tz] = pts[i], dx = tx - state.pos.x, dz = tz - state.pos.z;
        if(Math.hypot(dx, dz) < 1.0){ i++; if(i >= pts.length) return done({ok:true}); }
        else state.camYaw = Math.atan2(-dx, -dz);
        if(total > maxRealSec) return done({ok:false});
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  },
  killFinale(){ const en = road2Finale && road2Finale.en; if(!en) return false; en.hornPhase = 3; dealDamageToEnemy(en, 1e7, false); return true; },
  // 勝利の顔の寄り(CHARACTER-REBUILD-009): 出た段を記録する
  shots: [],
};
new MutationObserver(()=>{ const v = document.documentElement.dataset.faceShot; if(v) window.__c1.shots.push({ v, sc: state.scenarioKey, cls: selectedClass }); })
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-face-shot'] });`;

/* 第一章の顔ぶれ(01-character-creation.js の CHAPTER_CAST): 段 n に入る時の主人公 / 支援 */
const CAST = {
  mansion: { cls: 'warrior', guest: null },
  duskvillage: { cls: 'mage', guest: 'warrior' },
  ghostship: { cls: 'archer', guest: 'mage' },
  clocktower: { cls: 'rogue', guest: 'archer' },
  road: { cls: 'rogue', guest: 'archer' },   // 道は盗賊で出て、出会いで影の旅人が主人公になる
};
const ORDER = ['mansion', 'duskvillage', 'ghostship', 'clocktower', 'road'];

test.describe('第一章 5 段の通し(本編)', () => {
  test('新規開始 → 洋館 → 村 → 幽霊船 → (読み直し)→ 時計塔 → 道 → 最後の酒場', async ({ page }) => {
    test.setTimeout(1_500_000);   // ローカルで約 6.5 分。CI(SwiftShader)の遅さを見込んで 25 分
    const errors = watchErrors(page);
    await page.route('**/__legacy-core-concatenated.js*', async route => {
      const res = await route.fetch({ maxRetries: 3 });
      await route.fulfill({ response: res, body: (await res.text()) + PROBE });
    });
    const C = (fn, ...a) => page.evaluate(([fn, a]) => /** @type {any} */ (window).__c1[fn](...a), [fn, a]);
    const snap = () => C('snap');
    const dlgOpen = () => page.evaluate(() => document.getElementById('dialogue-overlay').classList.contains('active'));
    /* 会話・演出の行を送る。quietMs のあいだ何も出なければ終わり */
    async function drain(maxMs, quietMs = 1800) {
      const end = Date.now() + maxMs;
      let quietSince = Date.now();
      while (Date.now() < end && Date.now() - quietSince < quietMs) {
        if (await dlgOpen()) { await page.evaluate(() => document.getElementById('dialogue-overlay').click()); quietSince = Date.now(); }
        await page.waitForTimeout(300);
      }
    }
    const t0 = Date.now();
    const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
    async function until(cond, maxMs, label) {
      const end = Date.now() + maxMs;
      for (;;) {
        await drain(4000);
        const s = await snap();
        if (cond(s)) { log('ok', label, JSON.stringify({ world: s.world, cls: s.cls, guest: s.guest, clears: s.clears })); return s; }
        if (Date.now() > end) throw new Error(`${label}: 待ち切れなかった ${JSON.stringify(s)}`);
      }
    }
    async function boot(cont) {
      await openGame(page, { dev: false });   // 通常プレイ(デバッグ UI なし)
      await page.click(cont ? '#cc-continue-btn' : '#cc-start-btn');
      await page.waitForFunction(() => document.getElementById('hud').classList.contains('active'), null, { timeout: 120_000 });
      await page.waitForFunction(() => /** @type {any} */ (window).__c1);
      expect((await snap()).testMode, '通常プレイ(テストモードではない)').toBe(false);
    }

    /* 酒場: (洋館の後は鍛冶士に会ってから)店主の前で F → 一覧の唯一の行き先へ出撃 */
    async function sortie(key) {
      /* 帰ってきた後の交代(交代の一幕)は、酒場が数フレーム描かれてから始まる。一覧を開く前に、
         顔ぶれが次の段のものに替わるまで待つ(洋館の後は、鍛冶士に会うまで交代そのものが待つ) */
      await until(s => s.world === 'tavern' && !s.dlg && !s.cut && (s.held || s.cls === CAST[key].cls), 240_000, `${key}: 酒場で操作できる`);
      for (let i = 0; i < 20 && (await snap()).held; i++) { await C('smith'); await drain(8000); }
      expect((await snap()).held, `${key}: 鍛冶士との再会の後は出撃できる`).toBe(false);
      await until(s => !s.dlg && !s.cut && s.cls === CAST[key].cls, 240_000, `${key}: 交代が済む`);
      let open = false;
      for (let i = 0; i < 20 && !open; i++) {
        await C('bartender');
        await page.waitForTimeout(400);
        await drain(3000);
        await page.keyboard.press('KeyF');
        await page.waitForTimeout(400);
        open = await page.evaluate(() => document.getElementById('scenario-overlay').classList.contains('active'));
      }
      expect(open, `${key}: 店主の前で一覧が開く`).toBe(true);
      const cards = await page.locator('.scenario-sortie-btn').evaluateAll(els => els.map(e => e.getAttribute('data-scenario')));
      expect(cards, `${key}: 出せる行き先は次の段の 1 つだけ`).toEqual([key]);
      const before = await snap();
      expect({ cls: before.cls, guest: before.guest }, `${key}: 出撃する顔ぶれ`).toEqual(CAST[key]);
      await page.click(`.scenario-sortie-btn[data-scenario="${key}"]`);
      await until(s => s.sc === key && s.world !== 'tavern' && !s.dlg && !s.cut, 300_000, `${key}: 出撃先に着く`);
    }

    /* ボスを倒して結果画面まで(撃破後の演出はそのまま流れる) */
    async function defeatBoss(key, clearsBefore) {
      const boss = await C('killBoss');
      expect(boss, `${key}: ボスがいる`).toBeTruthy();
      const s = await until(x => x.result, 300_000, `${key}: 結果画面`);
      expect(s.clears[key], `${key}: クリアが記録される`).toBe((clearsBefore[key] || 0) + 1);
      /* 勝利の顔(CHARACTER-REBUILD-009): 主人公が新しい姿の 4 職(DEC-067 N-42)の段で、結果画面の前に寄る。道の結末は影の旅人なので寄らない */
      const shots = await page.evaluate(k => /** @type {any} */ (window).__c1.shots.filter(x => x.sc === k), key);
      expect(shots.map(x => x.v), `${key}: 勝利の顔の寄り`).toEqual(key !== 'road' ? ['victory'] : []);
      return s;
    }

    await boot(false);
    let clears = {};
    for (const key of ORDER) {
      await sortie(key);

      if (key === 'road') {
        // 谷 → 山道。野営地を過ぎて北へ歩くと「？？？」と出会い、影の旅人が加入する
        await C('roadGo', 1100, 440);
        const w = C('roadWalk', [[1100, 456], [1092, 466]], 240).catch(() => null);   // 歩き終わりは下の until で見る
        const joined = await until(s => s.joined && !s.dlg && !s.cut, 600_000, 'road: 加入');
        await w;
        expect({ cls: joined.cls, guest: joined.guest }, 'road: 加入後は影の旅人が主人公・盗賊が支援').toEqual({ cls: 'wanderer', guest: 'rogue' });
        // 最終戦の手前へ。R5-02 を聞いて最終戦が始まる
        await C('roadGo', 1100, 700);
        const w2 = C('roadWalk', [[1100, 707]], 120).catch(() => null);
        await until(s => s.finale === 'active', 300_000, 'road: 最終戦');
        await w2;
        expect(await C('killFinale')).toBe(true);
        const s = await until(x => x.result, 600_000, 'road: 結末 → 結果画面');
        expect(s.clears.road, 'road: クリアが記録される').toBe((clears.road || 0) + 1);
        await page.click('#clear-return-btn');
        const end = await until(x => x.world === 'tavern' && !x.dlg && !x.cut, 300_000, 'road: 最後の酒場');
        clears = end.clears;
        break;
      }

      const res = await defeatBoss(key, clears);
      if (key === 'ghostship' || key === 'clocktower') {
        expect(res.cont, `${key}: 結果画面は「先へ」(本編はこの後の脱出で終わる)`).toBe(true);
        await page.click('#clear-continue-btn');
        if (key === 'ghostship') {
          // 昇降口から甲板へ。縄梯子で小舟へ降りる(R で調べる)
          await drain(15_000);
          for (let i = 0; i < 10 && (await snap()).world === 'ghostship'; i++) {
            await C('place', -35.9, 222.2);
            await page.waitForTimeout(600);
            if (i === 0) expect(await C('prompt')).toBe('縄梯子で小舟へ降りる');
            await page.keyboard.press('KeyR');
            await drain(20_000);
          }
        } else {
          // 崩落の会話 → 見晴台に上がると跳躍 → 島 → 酒場
          await until(s => !s.dlg, 120_000, 'clocktower: 崩落の会話');
          for (let i = 0; i < 10 && (await snap()).world === 'clocktower'; i++) {
            await C('place', -262, 40, 52);
            await drain(30_000);
          }
        }
      } else {
        expect(res.cont, `${key}: 結果画面は「酒場へ戻る」`).toBe(false);
        await page.click('#clear-return-btn');
      }
      const back = await until(s => s.world === 'tavern' && !s.dlg && !s.cut, 300_000, `${key}: 酒場へ戻る`);
      clears = back.clears;
      expect(Object.keys(clears).filter(k => clears[k] > 0).sort(), `${key}: ここまでのクリア`).toEqual(ORDER.slice(0, ORDER.indexOf(key) + 1).sort());

      if (key === 'ghostship') {
        // 読み直し: 通常のセーブから、時計塔の前の酒場へ戻れる
        const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), SAVE_KEY);
        expect(saved && saved.scenarioClears, 'セーブにクリアが書かれている').toMatchObject({ mansion: 1, duskvillage: 1, ghostship: 1 });
        await boot(true);
        const s = await until(x => x.world === 'tavern' && !x.dlg && !x.cut, 300_000, '読み直し後の酒場');
        expect(s.clears).toMatchObject({ mansion: 1, duskvillage: 1, ghostship: 1 });
        expect(s.testMode).toBe(false);
      }
    }

    expect(clears, '5 段すべてクリア').toMatchObject({ mansion: 1, duskvillage: 1, ghostship: 1, clocktower: 1, road: 1 });
    const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), SAVE_KEY);
    expect(saved.scenarioClears).toMatchObject({ mansion: 1, duskvillage: 1, ghostship: 1, clocktower: 1, road: 1 });
    expect(errors).toEqual([]);
  });
});
