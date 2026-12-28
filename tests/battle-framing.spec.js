// @ts-check
/* 戦闘の構図(GXR-003-3 / 003-4、core/battle-framing.js)を、実際の画面で確かめる。
 *   館の主と向き合った時、横画面でも縦画面でも、ボスの頭と足元・自分の全身が、体力の線より下・操作パネルより上に映る */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__bf = (function(){
  const V = (x, y, z)=>{ const v = new THREE.Vector3(x, y, z).project(camera), g = gameView(); return {x:(v.x*0.5+0.5)*g.w, y:(-v.y*0.5+0.5)*g.h, z:v.z}; };
  const boss = ()=> enemies.find(e => e.isBoss && !e.dead);
  return {
    get ready(){ return !!(state.started && currentWorldKey === 'mansion' && boss()); },
    /* ボスの正面 d m に立ち、お互いに動かない。会話は終わったことにする */
    face(d){ const b = boss(); b.speed = 0; b.atkCD = 999; b.triggered = true; state.dialogueActive = false; state.dialogueBoss = null; stopCutscene();
      document.getElementById('dialogue-overlay').classList.remove('active');
      const p = b.group.position; state.pos.set(p.x, p.y, p.z + d); state.hp = state.maxHp; },
    look(){ const b = boss(), p = b.group.position, P = state.pos; const bar = document.getElementById('boss-bar-wrap').getBoundingClientRect();
      return { shot:camPose.key, tall:foeTall(b), w:gameView().w, h:gameView().h, bar:bar.bottom, zoom:camZoom.zoom, blend:frameW,
        bossHead:V(p.x, p.y + foeTall(b), p.z), bossFoot:V(p.x, p.y, p.z), meHead:V(P.x, P.y + 2.6, P.z), meFoot:V(P.x, P.y, P.z) }; },
  };
})();
`;

for (const [name, viewport] of /** @type {const} */ ([['横画面', { width: 844, height: 390 }], ['縦画面', { width: 390, height: 844 }]])) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('館の主の頭と足元、自分の全身が、HUD を除いた枠に収まる', async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await page.route('**/__legacy-core-concatenated.js*', async route => {
        const res = await route.fetch({ maxRetries: 3 });
        await route.fulfill({ response: res, body: (await res.text()) + PROBE });
      });
      await openGame(page);
      await page.click('#open-testmode-btn');
      await page.click('#testmode-rules-grid [data-test-rules="current"]');
      await page.click('#testmode-scenario-grid [data-scenario-key="mansion"]');
      await page.click('#testmode-waypoint-grid [data-waypoint-id="bosshall"]');
      await page.click('#testmode-start-btn');
      await page.waitForFunction(() => window.__bf && window.__bf.ready, null, { timeout: 60_000 });
      for (const d of [3, 6]) {
        await page.evaluate(m => window.__bf.face(m), d);
        const inside = async () => {
          await page.evaluate(m => window.__bf.face(m), d);
          const l = await page.evaluate(() => window.__bf.look());
          const ys = [l.bossHead, l.bossFoot, l.meHead, l.meFoot];
          return l.shot === 'lockOn' && l.blend > 0.99 && ys.every(p => p.z < 1 && p.y > l.bar - 2 && p.y < l.h && p.x > 0 && p.x < l.w);
        };
        await expect.poll(inside, { timeout: 40_000, message: `${name} ${d}m` }).toBe(true);
        await page.waitForTimeout(1500);
        expect(await inside(), `${name} ${d}m: 落ち着いた後も収まっている`).toBe(true);
        const l = await page.evaluate(() => window.__bf.look());
        expect((l.meFoot.y - l.meHead.y) / l.h, '自分が小さくなりすぎない').toBeGreaterThan(0.12);
        if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/bf-${viewport.width}-${d}.png` });
      }
      expect(errors).toEqual([]);
    });
  });
}
