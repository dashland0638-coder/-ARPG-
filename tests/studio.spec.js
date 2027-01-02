/* MUSIC-AUDIO-REBUILD-001: BGM Composer Studio(tools/music-composer/studio/)。
   ゲーム本体ではなく、Vite の dev サーバーが配る Studio の HTML を開いて、画面の操作で音が鳴り・止まり・
   釣り合いが変わることを確かめる(音質は scripts/render-studio.mjs の書き出しと試聴で確かめる)。
     ・3 曲(探索 / 通常戦闘 / ボス)が選べ、ボスだけフェーズ切り替えが出る
     ・再生 / 一時停止 / 停止は画面下に固定。再生で発音が増え、停止で全部止まる。一時停止は位置を保つ
     ・旋律・伴奏・環境音の音量を独立に動かせる。環境音は旋律の半分(-6dB)を超えない(ガード)
     ・タイムラインに旋律の音符が出て、タップで選んで試聴・編集できる(過去の「旋律が表示されない」の再発防止)
     ・音源の既定は合成音(MUSIC-AUDIO-003 の段階導入を維持)。サンプルは選んだときだけ読む */
import { test, expect } from '@playwright/test';

const URL = '/tools/music-composer/studio/index.html';

async function open(page){
  await page.addInitScript(()=>{
    try{ Object.keys(localStorage).filter(k=>k.startsWith('arpg-studio-v1')).forEach(k=>localStorage.removeItem(k)); }catch(e){}
    const rec = window.__rec = { osc:0, buf:0, sampleFetches:0 };
    const C = window.AudioContext;
    const o = C.prototype.createOscillator, b = C.prototype.createBufferSource;
    C.prototype.createOscillator = function(){ rec.osc++; return o.call(this); };
    C.prototype.createBufferSource = function(){ rec.buf++; return b.call(this); };
    const f = window.fetch;
    window.fetch = function(u, ...a){ if(/\/samples\//.test(String(u))) rec.sampleFetches++; return f.call(this, u, ...a); };
  });
  const errors = [];
  page.on('pageerror', e=>errors.push(String(e)));
  await page.goto(URL);
  await page.waitForFunction(()=>window.__studio && window.__studio.app.song);
  return errors;
}
const voices = page=>page.evaluate(()=>window.__studio.app.player ? window.__studio.app.player.activeVoices() : 0);

test('11 曲・下部固定の操作・既定は合成音', async ({ page }) => {
  const errors = await open(page);
  const songs = await page.locator('#songSeg button').evaluateAll(bs=>bs.map(b=>b.dataset.song));
  expect(songs).toEqual(['explore', 'battle', 'boss', 'manor', 'road', 'ship', 'tower', 'lord', 'mirror', 'echo', 'warden']);
  await expect(page.locator('#srcSeg button.on')).toHaveAttribute('data-src', 'synth');
  await expect(page.locator('#phaseSeg')).toBeHidden();
  await page.locator('#songSeg button[data-song="boss"]').click();
  await expect(page.locator('#phaseSeg')).toBeVisible();
  // 下部固定: スクロールしても再生ボタンは画面の下端にある
  await page.setViewportSize({ width:390, height:844 });
  await page.mouse.wheel(0, 3000);
  const box = await page.locator('#playBtn').boundingBox();
  expect(box.y + box.height).toBeGreaterThan(844 - 120);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(()=>getComputedStyle(document.getElementById('playBtn').closest('nav,footer,.transport,#transport') || document.getElementById('playBtn').parentElement).position)).toBe('fixed');
  expect(await page.evaluate(()=>window.__rec.sampleFetches)).toBe(0);
  expect(errors).toEqual([]);
});

test('再生 → 一時停止(位置を保つ) → 再生 → 停止(頭へ・全部止まる)', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#songSeg button[data-song="battle"]').click();
  await page.locator('#playBtn').click();
  await expect.poll(()=>voices(page), { timeout:5000 }).toBeGreaterThan(0);
  await expect.poll(()=>page.evaluate(()=>window.__studio.currentBeat()), { timeout:5000 }).toBeGreaterThan(2);
  await page.locator('#playBtn').click();   // 一時停止
  const paused = await page.evaluate(()=>window.__studio.currentBeat());
  expect(paused).toBeGreaterThan(2);
  expect(await page.evaluate(()=>window.__studio.app.playing)).toBe(false);
  await expect.poll(()=>voices(page), { timeout:3000 }).toBe(0);
  await page.locator('#playBtn').click();   // 続きから
  await expect.poll(()=>voices(page), { timeout:5000 }).toBeGreaterThan(0);
  expect(await page.evaluate(()=>window.__studio.currentBeat())).toBeGreaterThanOrEqual(paused - 0.01);
  await page.locator('#stopBtn').click();
  expect(await page.evaluate(()=>window.__studio.currentBeat())).toBe(0);
  await expect.poll(()=>voices(page), { timeout:3000 }).toBe(0);
  // 停止 → 再生を繰り返しても音は溜まらない
  for(let i = 0; i < 3; i++){ await page.locator('#playBtn').click(); await page.waitForTimeout(300); await page.locator('#stopBtn').click(); }
  await expect.poll(()=>voices(page), { timeout:3000 }).toBe(0);
  expect(await page.evaluate(()=>window.__rec.osc)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('旋律・伴奏・環境音の音量は独立。環境音は旋律の半分を超えない', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#playBtn').click();
  await expect.poll(()=>voices(page), { timeout:5000 }).toBeGreaterThan(0);
  const set = (layer, v)=>page.locator(`input[data-layer="${layer}"]`).evaluate((el, v)=>{ el.value = String(v); el.dispatchEvent(new Event('input', { bubbles:true })); }, v);
  const gains = ()=>page.evaluate(()=>window.__studio.app.player.busGains());
  await set('accomp', 40);
  let g = await gains();
  expect(g.accomp).toBeCloseTo(0.4, 2);
  expect(g.melody).toBeCloseTo(1.0, 2);
  await set('ambience', 150);   // 旋律 1.0 に対して 1.5 を求めても 0.5 まで
  g = await gains();
  expect(g.ambience).toBeCloseTo(0.5, 2);
  expect(g.limited.ambience).toBe(true);
  await expect(page.locator('#val-ambience .limited')).toBeVisible();
  await set('melody', 60);
  g = await gains();
  expect(g.melody).toBeCloseTo(0.6, 2);
  expect(g.ambience).toBeLessThanOrEqual(0.3 + 1e-6);
  // ガードを外せば求めた値のまま(試聴のため)
  await page.locator('#guard').evaluate(el=>{ el.checked = false; el.dispatchEvent(new Event('input', { bubbles:true })); });
  g = await gains();
  expect(g.ambience).toBeCloseTo(1.5, 2);
  await page.locator('#stopBtn').click();
  expect(errors).toEqual([]);
});

test('タイムラインに旋律の音符が出て、タップで選んで編集できる', async ({ page }) => {
  const errors = await open(page);
  const notes = await page.evaluate(()=>window.__studio.hitNotes());
  const melody = notes.filter(n=>n.role === 'melody');
  expect(melody.length).toBeGreaterThan(20);
  expect(new Set(melody.map(x=>x.track))).toEqual(new Set(['flute', 'lute']));   // 笛とリュートの旋律
  const n = melody[Math.floor(melody.length / 2)];
  const box = await page.locator('#timeline').boundingBox();
  await page.mouse.click(box.x + n.x + n.w / 2, box.y + n.y + n.h / 2);
  await expect(page.locator('#editor')).toBeVisible();
  const sel = await page.evaluate(()=>{ const s = window.__studio.app.sel; return s && { track:s.track.id, m:s.note.m, t:s.note.t }; });
  expect(sel).toEqual({ track:n.track, m:n.m, t:n.t });
  await expect.poll(()=>page.evaluate(()=>window.__rec.osc + window.__rec.buf), { timeout:3000 }).toBeGreaterThan(0);   // 試聴が鳴る
  await page.locator('[data-ed="up"]').click();
  expect(await page.evaluate(()=>window.__studio.app.sel.note.m)).toBe(n.m + 1);
  await page.locator('[data-ed="down"]').click();
  expect(await page.evaluate(()=>window.__studio.app.sel.note.m)).toBe(n.m);
  expect(errors).toEqual([]);
});

test('サンプルを選んで再生したときだけ CC0 音源を読む(読み終わるまでは合成音で鳴る)', async ({ page }) => {
  const errors = await open(page);
  await page.locator('#srcSeg button[data-src="sample"]').click();
  expect(await page.evaluate(()=>window.__rec.sampleFetches)).toBe(0);   // 読むのは再生を押してから(音声の開始はユーザー操作が要る)
  await page.locator('#playBtn').click();
  await expect.poll(()=>page.evaluate(()=>window.__rec.sampleFetches), { timeout:10000 }).toBeGreaterThan(0);
  await expect.poll(()=>voices(page), { timeout:8000 }).toBeGreaterThan(0);
  await page.locator('#stopBtn').click();
  await expect.poll(()=>voices(page), { timeout:3000 }).toBe(0);
  expect(errors).toEqual([]);
});
