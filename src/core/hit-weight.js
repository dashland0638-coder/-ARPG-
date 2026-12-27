/* 一撃の重さ(GXR-002-2、DEC-072)。停止・敵の仰け反り・揺れを、武器とコンボの段で 3 段階に分ける。
   state・THREE に依存しない。ダメージ・体幹・押し出す距離・射程には触れない。

   強さの順: 軽 < 中 < 決め < 体幹崩し(break-window.js)< 必殺技(ult-clips.js)< 処刑(execution.js) */

export const LIGHT = 0, MEDIUM = 1, HEAVY = 2;

/* stop = 止める長さ(秒)、flinch = 仰け反り(en.flinch に足す量。1 を超えた分は長く続く)、
   sturdy = 石像など重い敵の仰け反り、shake = 画面の揺れ */
export const HIT_WEIGHT = Object.freeze([
  Object.freeze({ stop: 0.03, flinch: 0.7, sturdy: 0.3, shake: 0.04 }),
  Object.freeze({ stop: 0.05, flinch: 1.0, sturdy: 0.45, shake: 0.07 }),
  Object.freeze({ stop: 0.08, flinch: 1.5, sturdy: 0.8, shake: 0.11 }),
]);
export const BOSS_SHAKE_MUL = 1.3;

/* 大きな武器で叩く職は、決めの前の段から「中」。載っていない職(短剣・弓・杖・手数の上位職)は「軽」 */
const HEAVY_WEAPON = new Set(['warrior', 'battleKnight', 'berserker', 'wanderer']);

/** この一撃の重さ。key = 上位職の名前、無ければ型の鍵。power = 敵の HP に対する一撃の大きさ(dealDamageToEnemy の weight) */
export function hitWeightLevel({ key, isFinish, power, guarded }) {
  if (guarded) return LIGHT;            // 盾に弾かれた
  if (isFinish) return HEAVY;
  return HEAVY_WEAPON.has(key) || power > 1.5 ? MEDIUM : LIGHT;
}

/* 止まっている間も、わずかに動かす(0 にすると、時間で割る計算が壊れる) */
export const STOP_SCALE = 0.05;
/* 次の停止を受け付けるまで(秒)。続けて当て続けても、止まりっぱなしにしない */
export const STOP_REFRACTORY = 0.25;

/** 1 コマ進める。left = 停止の残り(秒)、dt = このコマの時間 → 残りと、ゲームを進める時間。
    コマの途中で停止が終わったら残りの時間は普通に進むので、60fps でも 30fps でも失う時間は同じ */
export function stepHitStop(left, dt) {
  const frozen = Math.min(Math.max(0, left), dt);
  return { left: Math.max(0, left - dt), dt: dt - frozen * (1 - STOP_SCALE) };
}
