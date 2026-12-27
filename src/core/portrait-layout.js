/* 縦画面の遊び方(GXR-007-0、DEC-069): 上 = ゲームの画面、下 = 操作パネル。
   画面の分け方と画角だけを決める純粋関数。DOM・THREE・state に依存しない(ARCHITECTURE.md の core/ の作法)。

   横画面・PC・タイトル(未開始)では panelH = 0 で、ゲームの画面は今までどおり窓の全体を使う。 */

export const PANEL_RATIO = 0.38;   // 画面の高さに対する操作パネルの割合
export const PANEL_MIN = 232;      // スティック(120)＋上の段(48)＋余白が入る高さ
export const PANEL_MAX = 330;
export const BASE_FOV = 50;        // 横画面の縦の画角(今までの値)
export const MIN_HFOV = 46;        // 縦画面で確保する横の画角。左右の敵が切れないようにする
export const MAX_FOV = 62;         // 広げすぎると端が歪み、人物が小さくなる

/** 縦画面として扱うか(遊んでいるタッチ端末だけ) */
export function portraitPlay({ w, h, started, isTouchDevice } = {}){
  return !!started && !!isTouchDevice && h > w;
}

/** 窓の大きさ → { portrait, panelH, viewW, viewH }。物理コントローラー中はパネルを出さない */
export function screenLayout(input = {}){
  const w = Math.max(1, input.w || 1), h = Math.max(1, input.h || 1);
  const portrait = portraitPlay({ ...input, w, h });
  const panelH = portrait && !input.gamepadConnected
    ? Math.min(Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.round(h * PANEL_RATIO))), Math.round(h * 0.5))
    : 0;
  return { portrait, panelH, viewW: w, viewH: h - panelH };
}

/** 縦の画角。横画面は今までの 50 のまま、縦長になるほど横が MIN_HFOV を下回らないだけ広げる */
export function viewFov(aspect, portrait){
  if(!portrait || !(aspect > 0)) return BASE_FOV;
  const v = 2 * Math.atan(Math.tan(MIN_HFOV * Math.PI / 360) / aspect) * 180 / Math.PI;
  return Math.max(BASE_FOV, Math.min(MAX_FOV, v));
}
