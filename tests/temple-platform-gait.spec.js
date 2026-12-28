// @ts-check
/* 神殿の移動床: 乗っているだけで足が勝手に動かない(ENVIRONMENT-FIX-001)。
 *
 * 原因: 足の運び(13-update-loop.js vr2GaitAdvance)は、1 フレームの位置の変化(世界の座標)から自分の速さを決めていた。
 *   移動床(02-world-common.js updatePlatforms)は乗っている者の座標を直接動かすので、入力が無くても
 *   最大 3 m/s ほどの「歩き」と数えられ、着いている足の杭は世界に置き去りのまま ―― 足踏み・歩きの周期が出ていた。
 * 修正: 床に運ばれた分(externalCarry)を位置の変化から引き、着いている足の杭も同じだけ運ぶ。
 *
 * ここでは本物の神殿(テストモードの章外)で、8 つの場面を確かめる:
 *   1. 止まっている床の上で静止 / 2. 動く床に乗って操作しない / 3. 床の上で歩く / 4. 床の上で走る
 *   5. 床から降りる / 6. 床の上で向きを変える / 7. 床の停止・再始動(折り返し) / 8. 床の上で攻撃・回避
 * 状態は route で連結スクリプトの末尾に足す probe で読む(character-visual-budget.spec.js と同じ作法)。
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__pg = (function(){
  const moving = () => platforms.filter(p => p.move);
  const still = () => platforms.filter(p => !p.move);
  function put(p){ state.pos.set((p.minX + p.maxX) / 2, p.y, (p.minZ + p.maxZ) / 2); state.grounded = true; state.yVel = 0; touchMove.x = 0; touchMove.y = 0; }
  return {
    counts(){ return { moving: moving().length, still: still().length }; },
    rideMoving(i, t){ const p = moving()[i]; if(t != null) p.t = t; put(p); return { axis: p.move.axis, speed: p.move.speed }; },
    rideStill(i){ put(still()[i]); },
    input(x, y){ touchMove.x = x; touchMove.y = y; },
    camTurn(d){ state.camYaw += d; },
    platT(i){ return moving()[i].t; },
    onPlatform(){ return platforms.some(p => state.pos.x >= p.minX && state.pos.x <= p.maxX && state.pos.z >= p.minZ && state.pos.z <= p.maxZ && Math.abs(state.pos.y - p.y) < 0.3); },
    sample(){ const F = vr2G.feet;
      if(state.swinging) window.__pgSwung = true; return { m: !!vr2G.moving, v: vr2G.speed, x: state.pos.x, z: state.pos.z, g: !!state.grounded,
      t: mechTime, lift: (F.L.planted ? 0 : 1) + (F.R.planted ? 0 : 1), dodging: !!state.dodging, swinging: !!(state.swinging || window.__pgSwung), gait: !!(playerMixerParts && playerMixerParts.vr2Gait) }; },
    carryLeft(){ const o = { x: 0, z: 0 }; takeExternalCarry(o); return Math.hypot(o.x, o.z); },
    simT(){ return mechTime; },
    simScale(){ return SIM_TIME_SCALE; },
  };
})();
`;

async function enterTemple(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="current"]');
  await page.click('#testmode-chapter-grid [data-chapter-id="extra"]');
  await page.click('#testmode-scenario-grid [data-scenario-key="temple"]');
  await page.click('.class-card[data-key="warrior"]');
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => !!(window.__pg && window.__pg.counts().moving > 0), null, { timeout: 30_000 });
  await page.waitForTimeout(600);
}
/* ms の間、間隔 every で状態を読む。実時間 ms が過ぎ、かつシミュレーションの時間も ms 分(自動操作の倍率をかけた量)進むまで読む。
   ゲームの動き(床・歩き・攻撃)はシミュレーションの時間で進み、重い CI では実時間あたりの進みが 1/16 ほどまで落ちる
   (PR #167 CI: 実時間 7 秒の窓で床がほとんど動かず「床に運ばれている」が落ちた)。窓は元の実時間より短くはならない */
async function watch(page, ms, every = 120) {
  const out = [];
  const t0 = Date.now();
  const sim0 = await page.evaluate(() => window.__pg.simT());
  const simNeed = ms / 1000 * await page.evaluate(() => window.__pg.simScale());
  for (;;) {
    out.push(await page.evaluate(() => window.__pg.sample()));
    if (Date.now() - t0 >= ms && out.at(-1).t - sim0 >= simNeed) break;
    if (Date.now() - t0 > 60_000) break;   // 打ち切り(この後の期待値で落ちる)
    await page.waitForTimeout(every);
  }
  return out;
}
/* 待つ: 実時間 ms が過ぎ、かつシミュレーションの時間も ms 分(自動操作の倍率をかけた量)進むまで。元の待ちより短くはならない。
   床の位相や足の置き直しはシミュレーションの時間で進むので、重い環境でも測り始めの状態をそろえる */
async function settle(page, ms) {
  const t0 = Date.now();
  const sim0 = await page.evaluate(() => window.__pg.simT());
  const simNeed = ms / 1000 * await page.evaluate(() => window.__pg.simScale());
  await page.waitForTimeout(ms);
  while (await page.evaluate(() => window.__pg.simT()) - sim0 < simNeed && Date.now() - t0 < 60_000) await page.waitForTimeout(50);
}
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
/* シミュレーションの時間で simSec 秒分、状態を読む(PR #167 CI)。歩いた距離はシミュレーションの時間で決まり、
   実時間あたりの進みは自動操作の速さ(1/4 倍)と 1 フレーム 50ms の頭打ち・描画の重さで変わる。実時間の窓で距離を測ると、
   重い CI では窓の中のシミュレーションの時間が足りず、正しく歩けていても距離が足りなくなる */
async function watchSim(page, skipSec, simSec, every = 60) {
  const sample = () => page.evaluate(() => window.__pg.sample());
  const w0 = Date.now();
  const first = await sample();
  let s = first;
  while (s.t - first.t < skipSec && Date.now() - w0 < 60_000) { await page.waitForTimeout(every); s = await sample(); }
  const out = [s];   // 歩き出しを除いた最初の読み取りから simSec 秒分
  while (out.at(-1).t - out[0].t < simSec && Date.now() - w0 < 60_000) { await page.waitForTimeout(every); out.push(await sample()); }
  return out;
}

test('移動床: 乗っているだけ・止まっている床では足踏みも歩きもしない(場面 1・2・7)', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await enterTemple(page);
  expect((await page.evaluate(() => window.__pg.sample())).gait, '8 職の足の運び(vr2Gait)が働いている').toBe(true);

  // 1. 止まっている床の上で静止
  await page.evaluate(() => window.__pg.rideStill(0));
  await settle(page, 1500);   // 置いた直後の足の置き直し(瞬間移動)を待つ
  const s1 = await watch(page, 2500);
  expect(s1.filter(r => r.m).length, '静止: 歩きの層が立たない').toBe(0);
  expect(s1.filter(r => r.lift > 0).length, '静止: 足が浮かない').toBe(0);

  // 2 + 7. 動く床に乗って操作しない。折り返し(止まって逆へ動き出す)の手前から乗り、停止・再始動を含める
  await page.evaluate(() => window.__pg.rideMoving(0, Math.PI / 2 - 0.35));
  await settle(page, 1500);
  const t0 = await page.evaluate(() => window.__pg.platT(0));
  const s2 = await watch(page, 7000);
  const t1 = await page.evaluate(() => window.__pg.platT(0));
  expect(t0 < Math.PI / 2 && t1 > Math.PI / 2, '床の折り返し(停止・再始動)を跨いだ').toBe(true);
  expect(s2.every(r => r.g), '乗ったまま(接地)').toBe(true);
  const carried = Math.max(...s2.map(r => dist(s2[0], r)));
  expect(carried, '床に運ばれている').toBeGreaterThan(0.5);
  expect(s2.filter(r => r.m).length, '運ばれている間、歩きの層が立たない').toBe(0);
  expect(s2.filter(r => r.lift > 0).length, '運ばれている間、足が浮かない(足踏みしない)').toBe(0);
  expect(Math.max(...s2.map(r => r.v)), '床に対する速さはほぼ 0').toBeLessThan(0.3);
  expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
});

test('移動床: 床の上で歩く・走る・向きを変える・降りる(場面 3・4・5・6)', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await enterTemple(page);
  // 3. 歩く(浅い入力)。床の動きに沿う向き(床の軸)へ進むと縁から落ちるので、短く
  await page.evaluate(() => window.__pg.rideMoving(1, 0));
  await settle(page, 1500);
  await page.evaluate(() => window.__pg.input(0, -0.45));
  const walk = await watch(page, 1600);
  await page.evaluate(() => window.__pg.input(0, 0));
  const walkOn = walk.slice(3);
  expect(walkOn.filter(r => r.m).length / walkOn.length, '歩くと歩きの層が立つ').toBeGreaterThan(0.6);
  const vWalk = walkOn.reduce((a, r) => a + r.v, 0) / walkOn.length;

  // 4. 走る(倒し切った入力)
  await page.evaluate(() => window.__pg.rideMoving(1, 0));
  await settle(page, 1500);
  await page.evaluate(() => window.__pg.input(0, -1));
  const run = await watch(page, 1600);
  await page.evaluate(() => window.__pg.input(0, 0));
  const runOn = run.slice(3);
  expect(runOn.filter(r => r.m).length / runOn.length, '走ると歩きの層が立つ').toBeGreaterThan(0.6);
  const vRun = runOn.reduce((a, r) => a + r.v, 0) / runOn.length;
  expect(vRun, '走りは歩きより速い(床に対する速さ)').toBeGreaterThan(vWalk * 1.3);

  // 入力を離すと止まる(床の上のまま)
  await page.evaluate(() => window.__pg.rideMoving(1, 0));
  await settle(page, 1800);
  const idle = await watch(page, 1500);
  expect(idle.filter(r => r.m).length, '入力を離して床の上: 歩きの層が消える').toBe(0);

  // 6. 向きを変える(カメラを回すだけ・入力なし)では歩かない。入力すれば新しい向きへ歩く
  await page.evaluate(() => window.__pg.camTurn(1.4));
  const turn = await watch(page, 1200);
  expect(turn.filter(r => r.m).length, '向きを変えるだけでは歩かない').toBe(0);
  await page.evaluate(() => window.__pg.input(-0.6, 0));
  const turnWalk = (await watch(page, 1200)).slice(3);
  await page.evaluate(() => window.__pg.input(0, 0));
  expect(turnWalk.filter(r => r.m).length, '新しい向きへ歩ける').toBeGreaterThan(0);

  // 5. 降りる: 床から止まっている床へ移って歩き、離して止まる。運ばれた分は残らない
  await page.evaluate(() => window.__pg.rideStill(1));
  await settle(page, 1500);
  expect(await page.evaluate(() => window.__pg.carryLeft()), '降りた後に運ばれた分が残らない').toBeLessThan(1e-6);
  await page.evaluate(() => window.__pg.input(0, -0.8));
  // 歩き出し(加速)の分を除き、シミュレーションの時間 0.16 秒(この spec を作った環境で実時間 1.2 秒の窓に入っていた量)で測る
  const off = await watchSim(page, 0.06, 0.16);
  await page.evaluate(() => window.__pg.input(0, 0));
  expect(off.length, '降りた後の読み取りが 2 回以上ある').toBeGreaterThanOrEqual(2);
  expect(off.filter(r => r.m).length, '降りた後も歩ける').toBeGreaterThan(0);
  expect(dist(off[0], off.at(-1)), '降りた後も進む').toBeGreaterThan(0.3);
  // 降りた後の速さは床の外の歩きと同じ(運ばれた分の残りで遅くも速くもならない。入力 0.8 の歩きは 約 3.9 m/s)
  const vOff = dist(off[0], off.at(-1)) / Math.max(1e-6, off.at(-1).t - off[0].t);
  expect(vOff, '降りた後の速さ').toBeGreaterThan(3.0);
  expect(vOff, '降りた後の速さ').toBeLessThan(5.0);
  await settle(page, 1500);
  const stop = await watch(page, 1000);
  expect(stop.filter(r => r.m).length, '降りた後、離せば止まる').toBe(0);
  expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
});

test('移動床: 床の上で攻撃・回避しても副作用がなく、終われば乗っているだけの状態へ戻る(場面 8)', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await enterTemple(page);
  await page.evaluate(() => window.__pg.rideMoving(2, 0));
  await settle(page, 1500);
  // 攻撃
  await page.keyboard.down('KeyJ'); await page.waitForTimeout(180); await page.keyboard.up('KeyJ');
  const atk = await watch(page, 1200, 50);
  expect(atk.some(r => r.swinging), '床の上で攻撃が出る').toBe(true);
  await settle(page, 1500);
  const afterAtk = await watch(page, 1500);
  expect(afterAtk.filter(r => r.m).length, '攻撃の後、乗っているだけなら歩かない').toBe(0);
  // 回避(向いている方へ。床の上に収まらなくても判定は既存のまま)
  await page.evaluate(() => window.__pg.rideMoving(2, 0));
  await settle(page, 1200);
  const p0 = await page.evaluate(() => window.__pg.sample());
  await page.keyboard.press('ShiftLeft');
  const dg = await watch(page, 700, 40);
  expect(dg.some(r => r.dodging), '床の上で回避が出る').toBe(true);
  await page.evaluate(() => window.__pg.rideMoving(2, 0));
  await settle(page, 1800);
  const afterDodge = await watch(page, 1500);
  expect(afterDodge.filter(r => r.m).length, '回避の後、乗っているだけなら歩かない').toBe(0);
  /* 回避の後は、止まっている地面でも足を 1 度だけ置き直して構えへ戻る(既存の動き。止まっている床で同じ手順を測って確認)。
     見るのは「足踏み」= 足が上がる・下りるを繰り返さないこと(移動床が原因の不具合では、乗っている間ずっと足が運ばれていた) */
  const flips = afterDodge.slice(1).filter((r, i) => (r.lift > 0) !== (afterDodge[i].lift > 0)).length;
  expect(flips, '回避の後、足踏みを繰り返さない(置き直しは 1 歩まで)').toBeLessThanOrEqual(2);
  expect(p0.g).toBe(true);
  expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
});
