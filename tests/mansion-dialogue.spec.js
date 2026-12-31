// @ts-check
/* 森の洋館の台詞と、見ていない間に変わる物(GXR-006-2)。実際に組み上がった洋館で確かめる。
 *   1. 作業室・瓦礫・館の主の会話が、対照表の話者と順番で出る(最初の行が話者つきでも読める)
 *   2. 落ちた皿は、食堂を出て画から外れたら元どおり。廊下の椅子は、通り過ぎて画から外れたら向き直る。見ている間は変わらない
 *   3. 封印の装置の一言は、一度だけ
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame, startTestMode } from './helpers.js';

const PROBE = `
;window.__md = {
  world(){ return currentWorldKey; },
  me(){ return state.name; },
  story(on){ state.testMode = !on; },   // 瓦礫の初回の会話は、二つめの技を持つテストモードでは出ない
  go(x, z){ state.pos.set(x, 0, z); state.yVel = 0; },
  busy(){ return !!state.dialogueActive || !!cutscene; },
  talk(){ return state.dialogueActive && document.getElementById('dialogue-overlay').classList.contains('active')
    ? document.getElementById('dialogue-name').textContent + '|' + document.getElementById('dialogue-text').textContent : ''; },
  next(){ advanceDialogue(); },
  plate(){ const p = manorOddities.plate; return { state: p.state, plate: p.mesh.visible, shards: p.shards.visible, seen: manorSeen(p.shards, 1.4) }; },
  chair(){ const c = manorOddities.chair; return { turned: c.turned, seen: manorSeen(c.group, 1.4) }; },
  boss(){ startBossDialogue(enemies.find(e => e.key === 'mansionBoss')); },
  logs: [],
};
{ const orig = spawnLog; spawnLog = function(t){ window.__md.logs.push(String(t)); return orig.apply(this, arguments); }; }
`;

async function enter(page) {
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'mansion' });
  await page.waitForFunction(() => /** @type {any} */ (window).__md && /** @type {any} */ (window).__md.world() === 'mansion', null, { timeout: 60_000 });
}
const md = (page, f, ...a) => page.evaluate(([n, args]) => /** @type {any} */ (window).__md[n](...args), [f, a]);
/* 開いた会話を最後まで送り、「話者|文」を順に集める */
async function readTalk(page) {
  // 瓦礫を外す演出はゲームの時計で進む。手元で 14 秒、遅い CI では 40 秒を超える(1 本の長さが 44〜96 秒で揺れる)
  await expect.poll(() => md(page, 'talk'), { timeout: 120_000 }).not.toBe('');
  const out = [];
  for (let i = 0; i < 12; i++) {
    const t = await md(page, 'talk'); if (!t) break;
    out.push(t); await md(page, 'next'); await page.waitForTimeout(60);
  }
  return out;
}

test('会話: 作業室・瓦礫・館の主が、承認された話者と順番で出る', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  await enter(page);
  const me = await md(page, 'me');
  await md(page, 'go', 70, -36);
  expect(await readTalk(page)).toEqual([
    '鍛冶士|「足音が二本。なら、人だな」',
    `${me}|「酒場の親父が、あんたの飯を残してる」`,
    '鍛冶士|「二日前のをか。……まあ、食うが」',
    '鍛冶士|「帰る気はあるんだ。階段を降りるたびに、違う所へ出る。三度で数えるのをやめた」',
    '鍛冶士|「工具と鋼は俺が担ぐ。剣はあんたが振れ。手が塞がってるんでな」',
  ]);
  await expect.poll(() => md(page, 'busy'), { timeout: 30_000 }).toBe(false);
  await md(page, 'story', true);
  await md(page, 'go', 74, 58.5);
  const rubble = await readTalk(page);
  expect(rubble[0], '最初の行から話者つき').toBe(`${me}|押せば動く。そう思って、肩を入れた。`);
  expect(rubble.slice(1)).toEqual(['鍛冶士|「そこは押すな。下のを噛んでる」', '鍛冶士|「この一つだ。下がってろ」']);
  const insight = await readTalk(page);   // 瓦礫が外れた後の閃き
  expect(insight[0]).toBe(`${me}|あの男は、ほとんど力を入れなかった。`);
  expect(insight.at(-1)).toBe(`${me}|構えが、少しだけ変わった。`);
  await expect.poll(() => md(page, 'busy'), { timeout: 30_000 }).toBe(false);
  await md(page, 'story', false);
  await md(page, 'boss');
  expect(await readTalk(page)).toEqual([
    '屋敷の主|椅子に、上着を着た誰かが座っている。',
    '屋敷の主|夕食なら、下げてくれ。',
    `${me}|給仕じゃない。`,
    '屋敷の主|ああ、剣か。……すまない。人の見分けが、つかなくなっていてね。',
    '屋敷の主|帰してやりたいが、そうもいかないらしい。私の影が、もう立っている。',
  ]);
  expect(errors).toEqual([]);
});

test('見ていない間だけ: 皿が戻り、椅子が向き直る。装置の一言は一度だけ', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await enter(page);
  await md(page, 'go', -20, -60);
  await expect.poll(async () => (await md(page, 'plate')).state, { timeout: 40_000 }).toBe('broken');
  expect(await md(page, 'plate')).toMatchObject({ plate: false, shards: true });
  await expect.poll(() => md(page, 'busy'), { timeout: 30_000 }).toBe(false);
  await page.waitForTimeout(500);
  expect((await md(page, 'plate')).state, '部屋にいる間は戻らない').toBe('broken');
  await md(page, 'go', 77, -78);   // 二階の廊下。食堂は画の外
  await expect.poll(async () => (await md(page, 'plate')).state, { timeout: 20_000 }).toBe('returned');
  expect(await md(page, 'plate')).toMatchObject({ plate: true, shards: false });
  await expect.poll(() => md(page, 'busy'), { timeout: 30_000 }).toBe(false);
  expect((await md(page, 'chair')).turned, '通り過ぎる前は壁を向いたまま').toBe(false);
  await md(page, 'go', 77, -61);
  await expect.poll(async () => (await md(page, 'chair')).seen, { timeout: 20_000 }).toBe(true);
  expect((await md(page, 'chair')).turned, '見えている間は動かない').toBe(false);
  await md(page, 'go', 77, -45);   // 廊下の突き当たり
  await expect.poll(async () => (await md(page, 'chair')).turned, { timeout: 30_000 }).toBe(true);
  // 封印の装置: 大広間で一度だけ
  const note = '🕯️ 扉の上に、火の消えた皿が四つある';
  const count = () => page.evaluate(n => /** @type {any} */ (window).__md.logs.filter(t => t === n).length, note);
  await expect.poll(() => md(page, 'busy'), { timeout: 30_000 }).toBe(false);
  await md(page, 'go', 0, -78);
  await expect.poll(count, { timeout: 40_000 }).toBe(1);
  await md(page, 'go', 0, -56); await page.waitForTimeout(600); await md(page, 'go', 0, -78); await page.waitForTimeout(7000);
  expect(await count()).toBe(1);
  expect(errors).toEqual([]);
});
