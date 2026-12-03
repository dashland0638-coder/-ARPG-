// @ts-check
/* VISUAL-REBUILD-001 VR-1 Material Foundation(DEC-048)。
 *
 * ・剣士: 役割別 Material(肌・髪・布・内布・毛皮・革・金属)に VR-1 の質感と役割の項(character-shading.js)が
 *   入る。大剣の鋼・金具は金属、柄は革。明るい縁取りの線(rim)が無く、細い暗色の線だけ(E-1 = A)
 * ・戦騎士(剣士の転身): 体の線は剣士のまま(rim 無し)、役割別 Material の質感は従来へ戻る(VR-1 は剣士だけ)
 * ・盗賊(他の職の代表): 従来どおり rim がある。役割の項も付かない
 * ・影の旅人は character-visual-budget.spec.js の形のシグネチャ(Material の値を含む)で固定済み
 * 見た目の良し悪しはここでは決めない(5 つの光 × 4 方向のスクリーンショットで判断する)。
 */
import { test, expect } from '@playwright/test';
import { watchErrors, openGame } from './helpers.js';

const PROBE = `
;window.__vr1 = function(){
  const P = playerMixerParts, R = P.roleMats || {};
  const roles = {};
  Object.keys(R).forEach(k => { const m = R[k]; roles[k] = { role: m.userData.csRole || null,
    rough: m.roughness, metal: m.metalness, env: !!m.envMap, finish: m.userData.vr1Finish || null }; });
  let rim = 0, dark = 0, playerDark = 0;
  player.traverse(o => { if(!o.isMesh || !o.userData.isOutline) return;
    if(o.material === _outlineRim) rim++; else if(o.material === _outlineDark) dark++; else playerDark++; });
  const weapon = [];
  if(P.weapon) P.weapon.traverse(o => { if(o.isMesh && !o.userData.isOutline && !o.userData.isXray)
    weapon.push(o.material.userData.csRole || null); });
  return { roles, rim, dark, playerDark, weapon, outlineOpts: P.outlineOpts || null };
};
`;

async function startTestMode(page, key, job){
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page);
  await page.click('#open-testmode-btn');
  await page.click('#testmode-rules-grid [data-test-rules="legacy"]');
  await page.click(`.class-card[data-key="${key}"]`);
  await page.waitForFunction(() =>
    document.querySelectorAll('#testmode-job-grid .testmode-job-card').length >= 2);
  if (job) await page.locator('#testmode-job-grid .testmode-job-card').nth(1).click();
  await page.click('#testmode-start-btn');
  await page.waitForFunction(() => {
    const wrap = document.getElementById('canvas-wrap');
    return !!(wrap && wrap.querySelector('canvas'));
  }, { timeout: 20_000 });
  await page.waitForFunction(() => typeof (/** @type {any} */ (window)).__vr1 === 'function');
  await page.waitForTimeout(500);
  return page.evaluate(() => /** @type {any} */ (window).__vr1());
}

test.describe('VR-1 Material Foundation(剣士だけ)', () => {
  test('剣士: 役割別の質感・大剣の素材・細い暗色の線だけ', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const r = await startTestMode(page, 'warrior', false);
    const expectRole = { main:'cloth', mainFlat:'cloth', sub:'inner', subFlat:'inner', layer:'inner', accent:'fur',
      hat:'cloth', trim:'metal', trimFlat:'metal', belt:'leather', boot:'leather', skin:'skin', hair:'hair' };
    for (const [k, role] of Object.entries(expectRole)) {
      expect(r.roles[k], `${k} がある`).toBeTruthy();
      expect(r.roles[k].role, `${k} の役割`).toBe(role);
    }
    expect(r.roles.main.rough).toBeGreaterThanOrEqual(0.9);
    expect(r.roles.main.metal).toBe(0);
    expect(r.roles.boot.rough).toBeLessThan(r.roles.main.rough - 0.3);
    expect(r.roles.trim.metal).toBeGreaterThanOrEqual(0.8);
    expect(r.roles.trim.env, '金属だけ映り込み').toBe(true);
    expect(r.roles.main.env).toBe(false);
    expect(r.roles.skin.env).toBe(false);
    expect(r.weapon, '大剣の鋼・金具は金属').toContain('metal');
    expect(r.weapon, '大剣の柄は革').toContain('leather');
    expect(r.rim, '明るい縁取りの線は無い').toBe(0);
    expect(r.dark, '共有の暗色の線(他の職と同じ太さ)も使わない').toBe(0);
    expect(r.playerDark, '細い暗色の線はある(全部は消さない)').toBeGreaterThan(50);
    expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
  });

  test('戦騎士: 体の線は剣士のまま、役割別の質感は従来へ戻る', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const r = await startTestMode(page, 'warrior', true);
    for (const k of ['main', 'sub', 'accent', 'hat', 'trim', 'belt', 'boot', 'skin', 'hair'])
      expect(r.roles[k].role, `${k} は役割の項なし`).toBe('none');
    expect(r.roles.main.finish).toBeNull();
    expect(r.roles.trim.env).toBe(false);
    expect(r.weapon, '戦騎士の武器は従来').not.toContain('metal');
    expect(r.rim).toBe(0);
    expect(r.playerDark).toBeGreaterThan(50);
    expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
  });

  test('盗賊: 従来どおり(明るい縁取りの線あり・役割の項なし)', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const r = await startTestMode(page, 'rogue', false);
    expect(r.rim, '明るい縁取りの線がある').toBeGreaterThan(50);
    expect(r.dark).toBeGreaterThan(50);
    expect(r.playerDark).toBe(0);
    for (const k of Object.keys(r.roles)) expect(r.roles[k].role, `${k}`).toBeNull();
    expect(r.roles.skin, '肌・髪は役割別に入らない').toBeUndefined();
    expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
  });
});
