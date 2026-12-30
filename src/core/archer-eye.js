/* 弓師・鷹の目の見切り(GXR-004-8、DEC-094)。
   見切った敵の急所が見え、その間に放った次の一矢が、そこへまっすぐ飛んで深く刺さる。
   state・THREE・scene に依存しない。 */
export const ARCHER_EYE = Object.freeze({
  sec: 1.4,        // 急所が見えている長さ。ほかの職の見切りの反撃(perfectDodgeWindowT)と同じ
  turn: 1.05,      // 狙いを寄せる幅(rad、約 60 度)。背を向けて撃った矢までは曲げない
  range: 24,
  mul: 1.25,
  stagger: 2,
});

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/* 今の向き yaw から、急所の方へ寄せた向き。届かない・向きが違いすぎる時は null */
export function eyeAimYaw(yaw, dx, dz, def = ARCHER_EYE){
  const d = Math.hypot(dx, dz);
  if(d < 0.01 || d > def.range) return null;
  const want = Math.atan2(dx, dz);
  return Math.abs(wrap(want - yaw)) <= def.turn ? want : null;
}

/* 印の見え方。left = 残り秒。開いた瞬間は大きく、すぐ締まる。消える前に瞬く */
export function eyeMarkLook(left, def = ARCHER_EYE){
  if(!(left > 0)) return { scale: 0, alpha: 0 };
  const k = Math.min(1, (def.sec - left) / 0.16);
  return { scale: 1 + 1.4 * (1 - k) * (1 - k), alpha: left < 0.4 ? 0.55 + 0.45 * Math.cos(left * 30) : 1 };
}
