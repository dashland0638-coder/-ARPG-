/* 振り向き攻撃(GXR-004-10、DEC-096)。見切った後の最初の攻撃は、通り過ぎた敵へ振り向いて出る。
   state・THREE・scene に依存しない。角度は fwd = (sin(yaw), cos(yaw))。 */
export const TURN_STRIKE = Object.freeze({
  sec: 1.4,        // 受付。見切りの反撃(perfectDodgeWindowT)と同じ
  same: 0.9,       // スティックがこの幅(rad)以内なら「避けた方向へ倒したまま」
  step: 1.2,       // 近接が振り向きながら詰めてよい距離(m)
  keep: 1.0,       // 敵の体の手前で止まる間
  range: 24,       // 遠隔の届く所
  spin: 0.14,      // 体が回り切るまで(秒)
  at: 0.10,        // 振り向きの回避攻撃が当たる瞬間(秒)
  holdMax: 1.2,    // 攻撃を押し続けている間、敵を向いたままでいる上限(秒)
});
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const DEAD = 0.2;

/* 避けた時のスティック from と、今のスティック now。どちらも {x, y}。
   離している・同じ方へ倒したまま = true(振り向く)。別の方へ倒し直した = false(その方向を優先) */
export function stickUnchanged(from, now, def = TURN_STRIKE){
  if(Math.hypot(now.x, now.y) < DEAD) return true;
  if(Math.hypot(from.x, from.y) < DEAD) return false;
  return Math.abs(wrap(Math.atan2(now.x, now.y) - Math.atan2(from.x, from.y))) <= def.same;
}
/* 敵へ向く角度と、詰める距離。届かなければ null。melee = 近接の間合い(遠隔は 0)、body = 敵の当たり半径 */
export function turnStrikeAim(dx, dz, body, melee, def = TURN_STRIKE){
  const d = Math.hypot(dx, dz), gap = d - (body || 0);
  if(d < 0.01 || gap > (melee > 0 ? melee + def.step : def.range)) return null;
  return { yaw: Math.atan2(dx, dz), step: melee > 0 ? Math.max(0, Math.min(def.step, gap - def.keep)) : 0 };
}
/* 振り始めの体の向きのずれ。from = 前の向き − 新しい向き。t 秒で 0 になる */
export function spinOffset(from, t, def = TURN_STRIKE){
  const k = Math.max(0, Math.min(1, t / def.spin));
  return wrap(from) * (1 - k) * (1 - k);
}
