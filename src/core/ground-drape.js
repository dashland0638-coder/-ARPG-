/* 床の印・影の手を、起伏のある地面に沿わせる計算。state・three.js に依存しない。
   sample(x, z) は、その場所の地面の高さ(無い所は null) */

/* 印の板(n × n 分割)の各点の、中心の床からの高さを out(Float32Array((n+1)^2))へ書く。
   box = {cx, cz, hw, hd} は板の中の座標(x = 横、z = 先)。点の並びは PlaneGeometry(z の小さい側から、x の小さい順)と同じ。
   段差をまたぐ所は高いほうに合わせる(低いほうに合わせると、段の角に印が埋まる)。
   崖の下・床の無い所は中心の高さのまま(印が谷底へ垂れない) */
export const DRAPE_STEP = 0.2, DRAPE_SLOPE_MAX = 0.8;
export function drapeHeights(sample, x, z, yaw, box, baseY, n, out){
  const s = Math.sin(yaw), c = Math.cos(yaw), hx = box.hw / n, hz = box.hd / n;
  const at = (lx, lz) => {
    const g = sample(x + lx * c + lz * s, z - lx * s + lz * c);
    if(g == null || !Number.isFinite(g)) return 0;
    const h = g - baseY;
    return Math.abs(h) > 0.5 + DRAPE_SLOPE_MAX * Math.hypot(lx, lz) ? 0 : h;
  };
  let i = 0;
  for(let j = 0; j <= n; j++) for(let k = 0; k <= n; k++){
    const lx = box.cx + (k / n * 2 - 1) * box.hw, lz = box.cz + (j / n * 2 - 1) * box.hd;
    const h = at(lx, lz);
    let top = h;
    for(const [ox, oz] of [[hx, 0], [-hx, 0], [0, hz], [0, -hz]]){
      const q = at(lx + ox * 2, lz + oz * 2);
      if(q - h > DRAPE_STEP + DRAPE_SLOPE_MAX * Math.max(hx, hz) * 2 * 0.6) top = Math.max(top, q);
    }
    out[i++] = top;
  }
  return out;
}

/* 地面の傾き(上向きの法線)。平ら・段差・床の無い所は null */
export function groundNormal(sample, x, z, r = 0.6){
  const a = sample(x + r, z), b = sample(x - r, z), c = sample(x, z + r), d = sample(x, z - r), m = sample(x, z);
  if([a, b, c, d, m].some(v => v == null || !Number.isFinite(v))) return null;
  const gx = (a - b) / (2 * r), gz = (c - d) / (2 * r);
  if(Math.hypot(gx, gz) < 0.01) return null;
  // 段差: 両側の傾きが揃わない
  if(Math.abs((a - m) - (m - b)) > 0.25 || Math.abs((c - m) - (m - d)) > 0.25 || Math.hypot(gx, gz) > DRAPE_SLOPE_MAX) return null;
  const l = Math.hypot(gx, 1, gz);
  return { x: -gx / l, y: 1 / l, z: -gz / l };
}

/* 倒れた手の先が、登り坂へ潜らないための持ち上げ。root → 手首 → 指先の地面の高さで決める(平らなら 0) */
export function handLift(sample, root, hand, tip){
  const g = sample(root.x, root.z), h = sample(hand.x, hand.z), t = sample(tip.x, tip.z);
  if(g == null || h == null) return 0;
  return (h - g) + Math.max(0, Math.min(2.5, t == null ? 0 : t - h));
}
