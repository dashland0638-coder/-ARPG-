// @ts-check
/* GXR-008-2(DEC-109): 通常戦闘の曲は、近づいただけなら p1、斬り合うと p2、離れて冷めると p1 へ戻る。鳴る音は重ならない */
import { test, expect } from '@playwright/test';
import { openGame, watchErrors, startTestMode } from './helpers.js';

test('通常戦闘の曲: 近づくと p1 → 当てると p2 → 冷めると p1', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page), loaded = [];
  page.on('response', r => { const m = /battle-p[12]\.mp3/.exec(r.url()); if (m) loaded.push([m[0], r.status()]); });
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + `
;window.__bm = { foe:null,
  near(){ this.foe = enemies.find(e=> !e.isBoss && !e.dead); if(!this.foe) return false;
    enemies.forEach(e=>{ if(e !== this.foe) e.dormant = true; }); this.foe.dormant = false; this.foe.hp = this.foe.hpMax = 1e6;
    const f = this.foe, keep = ()=>{ f.stunT = 5; f.group.position.set(state.pos.x + 3, f.group.position.y, state.pos.z); requestAnimationFrame(keep); }; keep(); return true; },
  hit(){ dealDamageToEnemy(this.foe, 1, false, {}); },
  st(){ const i = bgmDebugInfo(); return { cue:i.cue, v:i.cueVariant, total:i.total, heat:musicState.heat || 0 }; } };` });
  });
  await openGame(page);
  await startTestMode(page, { classKey: 'warrior', scenario: 'duskvillage', level: 30 });
  await expect(page.locator('#hud')).toHaveClass(/active/);
  const bm = (/** @type {string} */ f) => page.evaluate(k => /** @type {any} */ (window).__bm[k](), f);
  await expect.poll(() => bm('near'), { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => { const s = await bm('st'); return `${s.cue}/${s.v}`; }, { timeout: 30_000 }).toBe('battle/p1');
  await page.waitForTimeout(1500);
  expect((await bm('st')).v, '近くに立っているだけでは変わらない').toBe('p1');
  for (let i = 0; i < 4; i++) { await bm('hit'); await page.waitForTimeout(250); }
  await expect.poll(async () => (await bm('st')).v, { timeout: 15_000 }).toBe('p2');
  await expect.poll(() => loaded.some(x => x[0] === 'battle-p2.mp3' && x[1] < 400), { timeout: 15_000 }).toBe(true);
  await expect.poll(async () => { const s = await bm('st'); return `${s.cue}/${s.v}`; }, { timeout: 90_000 }).toBe('battle/p1');
  await expect.poll(async () => (await bm('st')).total, { timeout: 15_000, message: '入れ替わった後は 1 曲だけ' }).toBe(1);
  expect(errors).toEqual([]);
});
