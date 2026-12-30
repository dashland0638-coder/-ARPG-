/* 盗賊・バーサーカーの見切り(GXR-004-9、DEC-095)。
   避けた勢いのまま敵の脇を抜け、背後を取る。敵は少しの間、向き直るのが遅れる。
   state・THREE・scene に依存しない。角度は fwd = (sin(yaw), cos(yaw))。 */
export const ROGUE_SLIP = Object.freeze({
  reach: 4.5,        // この近さの敵にだけ(遠くの敵の所へは飛ばない)
  gap: 1.35,         // 敵の当たり半径の外、この間を空けて止まる
  pass: 0.75,        // 脇を抜ける時に空ける間
  sec: 0.2,          // 抜けるのに掛かる長さ(回避 1 回と同じ)
  hold: 0.9,         // 敵の向き直りが遅れる長さ
  bossHold: 0.45,
  turnMul: 0.15,
  stagger: Object.freeze({ rogue: 1.5, berserker: 2 }),   // 背後からの最初の一撃の体勢崩し
});

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/* 今の位置から、敵の脇を回って背後へ行く道。at(k) は k = 0〜1 の位置。遠すぎれば null */
export function slipPath(px, pz, foe, def = ROGUE_SLIP){
  const r0 = Math.hypot(px - foe.x, pz - foe.z), body = foe.r || 0;
  if(r0 > def.reach + body) return null;
  const a1 = foe.yaw + Math.PI, a0 = r0 > 0.01 ? Math.atan2(px - foe.x, pz - foe.z) : a1;
  const turn = wrap(a1 - a0), r1 = body + def.gap, side = body + def.pass;
  return {
    yaw: wrap(a1 + Math.PI),   // 着いた時の向き = 敵の方
    at(k){
      const t = Math.max(0, Math.min(1, k)), a = a0 + turn * t;
      let r = r0 + (r1 - r0) * t;
      if(r < side) r = Math.min(side, r + (side - r) * Math.min(1, t * 4));   // 敵の体を突き抜けない(重なって始まっても、滑らかに離れる)
      return { x: foe.x + Math.sin(a) * r, z: foe.z + Math.cos(a) * r };
    },
  };
}

/* 道の途中に壁・谷・段差が無いか。blocked(x, z) が true の所があれば使わない */
export function slipClear(path, blocked, n = 10){
  for(let i = 1; i <= n; i++){ const p = path.at(i / n); if(blocked(p.x, p.z)) return false; }
  return true;
}
