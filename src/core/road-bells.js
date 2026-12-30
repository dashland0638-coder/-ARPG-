/* 道標の鈴と、朝日の影(GXR-009-5 / GXR-006-road-dialogue.md §11)。state・three.js に依存しない。

   ■ 道標の鈴
   本道の必ず通る戦い(road-map.js ROAD2_FIGHTS の must)ごとに、道端へ細い柱と鈴を一つ置く。
   群れを退けると鈴がひとつ鳴って揺れ、まわりの草が静まる。扉ではない ―― 通れなくなる所は作らない。
   数は road2Fights の cleared をそのまま読む(別に数えない)。保存しない(出撃し直すと、戦いと一緒に元へ戻る)。

   ■ 朝日の影
   大角が去った後、一行の影が長く伸びる。影の旅人の影だけが、少し後から伸びる。 */

export const ROAD2_BELLS = Object.freeze([
  { fight: 'F1-1', x: 1104.2, z: 38.2 },
  { fight: 'F2-1', x: 1101.6, z: 179.2 },
  { fight: 'F3-1', x: 1110.6, z: 360 },
  { fight: 'F3-2', x: 1092.6, z: 407 },
  { fight: 'F4-1', x: 1095, z: 515.1 },
  { fight: 'F4-2', x: 1072.6, z: 562.4 },
  { fight: 'F4-3', x: 1090, z: 583.9 },
  { fight: 'F4-S', x: 1140, z: 623.4 },
].map(Object.freeze));

export const BELL_DELAY = 0.45;      // 最後の一体が倒れてから鳴るまで(倒した音と重ねない)
export const BELL_CALM_R = 18;       // 静まる草の半径
const CALM_IN = 1.2, CALM_HOLD = 7, CALM_OUT = 4;

/* 鳴ってからの秒数 → 鈴の傾き(rad)。大きく一度振れて、2.5 秒ほどで止まる */
export function bellSwing(t){
  return t > 0 && t < 3.2 ? Math.sin(t * 7) * 0.55 * Math.exp(-t * 1.5) : 0;
}
/* 鳴ってからの秒数 → 草の静まり(0 = いつもの風、1 = 止まる) */
export function bellCalm(t){
  if(!(t > 0)) return 0;
  const k = t < CALM_IN ? t / CALM_IN : 1 - Math.max(0, Math.min(1, (t - CALM_IN - CALM_HOLD) / CALM_OUT));
  return k * k * (3 - 2 * k);
}

export const DAWN_LATE = 1.1;        // 影の旅人の影が遅れる秒数
export const DAWN_GROW = 1.2;        // 伸びきるまで
export const DAWN_LEN = 5.2;         // 伸びた影の長さ(m)
/* 朝日が差してからの秒数 → 影の長さの割合 */
export function dawnStretch(t, late){
  const k = Math.max(0, Math.min(1, (t - (late ? DAWN_LATE : 0)) / DAWN_GROW));
  return 1 - (1 - k) * (1 - k) * (1 - k);
}
