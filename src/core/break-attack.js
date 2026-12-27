/* 攻撃の駆け引き(GXR-002-3・002-4、DEC-079)。state・THREE に依存しない。

   押し続ける = 今までの基本コンボ。通常攻撃の後に一拍置いて押す = 「崩しの一撃」(遅いが、体幹を大きく削る)。
   決めの一撃を出した直後だけは、回避がすぐには出ない(入力は覚えておき、明けた瞬間に出す)。
   剣士は、予兆中の敵へ崩しの一撃を当てると押し勝つ。 */
import { enemyTier, TIER } from './enemy-tier.js';

export const BREAK_OPEN = 0.18;    // 次の攻撃が出せるようになってから、崩しに変わるまで(秒)。連打では届かない長さ
export const BREAK_CLOSE = 0.95;   // 同じ起点から、崩しが出せなくなるまで
export const BREAK_DUR = 0.70;     // 振りの長さ(秒)。剣士の決めの型(刃が届くのは 0.42)で、刃と BREAK_HIT がそろう長さ
export const BREAK_HIT = 0.29;     // 当たるまで。通常の一撃(0.11〜0.21)より遅い
export const BREAK_DMG = 3.0;
export const BREAK_STAGGER = 4.5;
export const BREAK_CD_MUL = 1.25;  // 次の攻撃までの間隔(職の間隔に掛ける)
export const FINISH_COMMIT = 0.15; // 決めの一撃・崩しの直後に、回避を待たせる長さ(秒)

/** 通常攻撃を出した時に入れる残り時間。cd = その攻撃の間隔 */
export function breakTimer(cd) { return cd + BREAK_CLOSE; }
/** 今押すと崩しになるか。t = 残り時間 */
export function breakOpen(t) { return t > 0 && t <= BREAK_CLOSE - BREAK_OPEN; }
/** 受付の残り(1 → 0) */
export function breakLeft(t) { return breakOpen(t) ? t / (BREAK_CLOSE - BREAK_OPEN) : 0; }

/** 剣士の押し勝ち。cancel = 相手の攻撃を潰す、staggerMul = 体幹の追加倍率。
    名のある敵とボスの攻撃は潰れない(読んで避ける相手のまま)が、体幹が大きく削れる */
export const PUSH_BOSS_STAGGER = 1.3;
export function pushOutcome(en, { breaker, warrior, midWindup } = {}) {
  if (!breaker || !warrior || !midWindup) return null;
  const tier = enemyTier(en);
  return tier === TIER.BOSS || tier === TIER.NAMED
    ? { cancel: false, staggerMul: PUSH_BOSS_STAGGER }
    : { cancel: true, staggerMul: 1 };
}
