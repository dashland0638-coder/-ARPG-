import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenLayout, viewFov, portraitPlay, PANEL_MIN, PANEL_MAX, BASE_FOV, MAX_FOV, MIN_HFOV } from '../../src/core/portrait-layout.js';

const play = { started: true, isTouchDevice: true };

test('横画面・PC・タイトルは、窓の全体がゲームの画面で画角も今までどおり', () => {
  for (const c of [{ ...play, w: 844, h: 390 }, { w: 390, h: 844, started: true, isTouchDevice: false }, { w: 390, h: 844, started: false, isTouchDevice: true }]) {
    assert.deepEqual(screenLayout(c), { portrait: false, panelH: 0, viewW: c.w, viewH: c.h });
    assert.equal(viewFov(c.w / c.h, false), BASE_FOV);
  }
  assert.equal(portraitPlay(), false);
});

test('縦画面は、上のゲームの画面と下の操作パネルで窓をちょうど分け、画面が半分以上残る', () => {
  for (const [w, h] of [[390, 844], [390, 664], [375, 553], [430, 932], [360, 640]]) {
    const l = screenLayout({ ...play, w, h });
    assert.equal(l.portrait, true);
    assert.equal(l.panelH + l.viewH, h);
    assert.ok(l.panelH >= PANEL_MIN && l.panelH <= PANEL_MAX, `${w}x${h}: ${l.panelH}`);
    assert.ok(l.viewH >= h / 2);
  }
});

test('コントローラー接続中はパネルを出さず、縦画面の配置だけ使う', () => {
  assert.deepEqual(screenLayout({ ...play, w: 390, h: 844, gamepadConnected: true }), { portrait: true, panelH: 0, viewW: 390, viewH: 844 });
});

test('縦の画角は横の見える幅を確保し、上限を超えない', () => {
  const aspect = 390 / 523, v = viewFov(aspect, true);
  const hfov = 2 * Math.atan(Math.tan(v * Math.PI / 360) * aspect) * 180 / Math.PI;
  assert.ok(Math.abs(hfov - MIN_HFOV) < 0.01);
  assert.equal(viewFov(0.3, true), MAX_FOV);
  assert.equal(viewFov(1.2, true), BASE_FOV);
  assert.equal(viewFov(NaN, true), BASE_FOV);
});
