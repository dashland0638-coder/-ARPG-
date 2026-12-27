/* 近接攻撃の扇の見え方(GXR-004-1)。範囲(半径・角度・原点・向き)は判定の値をそのまま使い、ここでは決めない。
   決めるのは「どちらから描くか・いつ消えるか・職ごとの色と形」だけ。state・three.js に依存しない。 */

/* 型ごとの武器の通り道。体から見た刃の角度をゲームの中で測った結果(.ai/tasks/GXR-004-1.md)。
     -1 / +1 = 横に振り抜く(扇の +X 側から始まる / -X 側から始まる)
      0      = 突き・振り下ろし(横へは動かない)。足元から先へ伸びる
   鍵は 上位職の名前、無ければ型の鍵。別の武器種は「鍵:alt」 */
const PATHS = Object.freeze({
  warrior:       { basic: -1, basic2: 1, basic4: 0, dash: -1, spin: -1, crushSlash: -1 },
  'warrior:alt': { altBasic: 0, altBasic2: 0, dash: -1, spin: -1, crushSlash: -1 },
  battleKnight:  { basic: 0, basic2: -1, basic4: 0, dash: 0, spin: -1, crushSlash: -1 },
  rogue:         { basic: -1, basic2: 1, basic3: 0, basic4: 0, dash: 0, spin: 1 },
  'rogue:alt':   { altBasic: 0, altBasic2: -1, dash: 0, spin: -1 },
  berserker:     { basic: -1, basic2: 1, basic3: -1, basic4: 0, dash: 0, spin: -1 },
  'mage:alt':    { altBasic: -1, basic4: 0, dash: 0, spin: -1 },
});
export function swingPath(kit, clip, alt){
  const row = (alt && PATHS[kit + ':alt']) || PATHS[kit];
  if(row && row[clip] != null) return row[clip];
  return clip === 'spin' ? -1 : 0;
}

/* 職ごとの色と形。color = 主の色、hot = 縁の芯、band = 縁の帯の太さ(半径に対する割合)、fill = 内側の濃さ、
   edge = 形(0 なめらか / 1 二重の細い線 / 2 荒い縁)、life = 出てから消えるまでの秒 */
const L = (color, hot, band, fill, edge, life) => Object.freeze({ color, hot, band, fill, edge, life });
export const SWING_FAN_LOOKS = Object.freeze({
  warrior:      L(0xff8420, 0xffe6a8, 0.26, 0.34, 0, 0.44),   // 橙の厚い弧
  battleKnight: L(0x5f98e8, 0xf2f8ff, 0.36, 0.36, 0, 0.50),   // 鋼の太い弧
  rogue:        L(0x22d878, 0xd8ffe8, 0.15, 0.40, 1, 0.42),   // 緑の細い二重
  berserker:    L(0xff2c14, 0xffc080, 0.32, 0.40, 2, 0.48),   // 赤い荒い縁
  mage:         L(0x2f90ff, 0xdcf2ff, 0.18, 0.34, 0, 0.42),
  archmage:     L(0x4a5cff, 0xffe08a, 0.18, 0.34, 1, 0.42),
  archer:       L(0xffc41e, 0xfff6c8, 0.10, 0.30, 0, 0.40),
  hawkEye:      L(0xffae14, 0xfff4d8, 0.10, 0.30, 1, 0.40),
  wanderer:     L(0x8644f0, 0xdcc8ff, 0.22, 0.34, 2, 0.46),
});
export function swingFanLook(kit){ return SWING_FAN_LOOKS[kit] || SWING_FAN_LOOKS.warrior; }

/* 段の強さ。途中の段は控えめ、決めの段(finish)と回避攻撃は濃く・縁が太い。大きさは変えない(= 当たる範囲) */
const POWER = Object.freeze({ 1: 0.78, 2: 0.86, 3: 0.94, finish: 1.15, dodge: 1.05 });
export function swingFanPower(styleKey){ return POWER[styleKey] || POWER[1]; }

/* 描き終わるまでの時間(秒)。武器が体の前を通り抜ける速さに合わせる */
export const FAN_SWEEP = 0.10;
export const FAN_TAIL_AT = 0.16;   // 後ろから消え始める時刻(秒)

/* 出てから t 秒の姿。head / tail = 描き始めを 0・終わりを 1 とした、先頭と後ろの位置。fade = 全体の濃さ。
   from = 出した瞬間の先頭(武器がもう体の前まで来ている職は 0.5、入力と同時に当たる職は 0) */
export function swingFanAt(t, life, from){
  const f = Math.max(0, Math.min(1, from || 0)), T = Math.max(0, t || 0), end = Math.max(FAN_TAIL_AT + 0.05, life || 0.4);
  const s = Math.min(1, T / (FAN_SWEEP * (1 - f) || 1e-6));
  const k = Math.max(0, Math.min(1, (T - FAN_TAIL_AT) / (end - FAN_TAIL_AT)));
  return { head: f + (1 - f) * s, tail: k * k, fade: 1 - k * k * k, done: T >= end };
}
