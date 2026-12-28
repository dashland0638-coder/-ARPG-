// @ts-check
/* VISUAL-REBUILD-001 VR-1 Material Foundation(DEC-048)。
 *
 * ・剣士: 役割別 Material(肌・髪・布・内布・毛皮・革・金属)に VR-1 の質感と役割の項(character-shading.js)が
 *   入る。大剣の鋼・金具は金属、柄は革。明るい縁取りの線(rim)が無く、細い暗色の線だけ(E-1 = A)
 * ・CHARACTER-REBUILD-001 W2(DEC-050): 同じことを 8 職すべてで確かめる(役割の素材は職ごとの VR1_ROLE_FINISH)。
 *   上位職の装飾(光るもの・半透明以外)も役割の項を持つ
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
  const decor = { total: 0, shaded: 0 }, seen = new Set();
  (P.jobDecorMeshes || []).forEach(root => root.traverse(o => {
    if(!o.isMesh || o.userData.noOutline || o.userData.isOutline || o.userData.isXray) return;
    const m = o.material; if(!m || !m.isMeshStandardMaterial || seen.has(m)) return; seen.add(m);
    if(m.transparent || (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05 && m.emissiveIntensity > 0)) return;
    decor.total++; if(m.userData.csRole && m.userData.csRole !== 'none') decor.shaded++; }));
  return { roles, rim, dark, playerDark, weapon, decor, outlineOpts: P.outlineOpts || null };
};
`;

async function startTestMode(page, key, job){
  await page.route('**/__legacy-core-concatenated.js*', async route => {
    const res = await route.fetch({ maxRetries: 3 });
    await route.fulfill({ response: res, body: (await res.text()) + PROBE });
  });
  await openGame(page, { query: '&costume=old' });   // 以前の体の部品を測る(通常プレイの新しい姿は DEC-067 N-42)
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

test.describe('VR-1 Material Foundation(8 職。DEC-048 → DEC-050)', () => {
  test('剣士: 役割別の質感・大剣の素材・細い暗色の線だけ', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const r = await startTestMode(page, 'warrior', false);
    const expectRole = { main:'cloth', mainFlat:'cloth', sub:'inner', subFlat:'inner', layer:'inner', accent:'fur',
      hat:'hat', trim:'metal', trimFlat:'metal', belt:'leather', boot:'leather', skin:'skin', hair:'hair' };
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

  /* CHARACTER-REBUILD-001 W2(DEC-050): VR-1 の質感・役割の項・細い暗色の線だけ(E-1 = A)を 8 職へ広げた。
     旧の「戦騎士は従来へ戻る」「盗賊は従来どおり rim」は DEC-048 の範囲(剣士だけ)の確認で、DEC-050 で範囲が
     変わったため、同じ強さの確認を 8 職について行う(役割ごとの値は player-palette.js の VR1_ROLE_FINISH) */
  const SHADE = { cloth:'cloth', canvas:'cloth', inner:'inner', knit:'inner', fur:'fur', hat:'hat', metal:'metal', leather:'leather' };
  const BASE = { main:'cloth', sub:'inner', layer:'inner', accent:'cloth', hat:'hat', trim:'metal', belt:'leather', boot:'leather' };
  const OVER = {
    warrior: { accent:'fur' }, rogue: { main:'canvas', sub:'canvas' }, mage: { accent:'knit' }, archer: { accent:'fur', trim:'leather' },
  };
  const JOBS = [
    { name:'戦騎士', key:'warrior', job:true }, { name:'盗賊', key:'rogue', job:false }, { name:'バーサーカー', key:'rogue', job:true },
    { name:'魔法使い', key:'mage', job:false }, { name:'魔導士', key:'mage', job:true },
    { name:'弓師', key:'archer', job:false }, { name:'鷹の目', key:'archer', job:true },
  ];
  for (const J of JOBS) {
    test(`${J.name}: 役割別の質感・役割の項・細い暗色の線だけ(DEC-050)`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      const r = await startTestMode(page, J.key, J.job);
      const fin = Object.assign({}, BASE, OVER[J.key]);
      for (const [k, f] of Object.entries(fin)) {
        expect(r.roles[k], `${k} がある`).toBeTruthy();
        expect(r.roles[k].role, `${k} の役割`).toBe(SHADE[f]);
        expect(r.roles[k].finish, `${k} の質感`).not.toBeNull();
      }
      expect(r.roles.skin.role).toBe('skin');
      expect(r.roles.hair.role).toBe('hair');
      expect(r.roles.main.metal).toBe(0);
      expect(r.roles.main.env, '布は映り込まない').toBe(false);
      expect(r.roles.trim.env, '金具が金属の職だけ映り込み').toBe(fin.trim === 'metal');
      expect(r.weapon.filter(x => x), '武器にも素材の項').not.toHaveLength(0);
      expect(r.rim, '明るい縁取りの線は無い').toBe(0);
      expect(r.dark, '共有の暗色の線も使わない').toBe(0);
      expect(r.playerDark, '細い暗色の線はある').toBeGreaterThan(50);
      if (J.job) {
        expect(r.decor.total, '上位職の装飾がある').toBeGreaterThan(0);
        expect(r.decor.shaded, '上位職の装飾(光るもの・半透明以外)は全部、役割の項を持つ').toBe(r.decor.total);
      }
      expect(errors, `コンソールエラーが無いこと:\n${errors.join('\n')}`).toEqual([]);
    });
  }
});
