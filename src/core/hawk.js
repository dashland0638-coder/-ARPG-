/* HAWKEYE-HAWK-001 鷹の目の鷹: 飛び方・狙う相手・印の決まり。three / state に依存しない(組み立ては src/legacy/parts/24-hawk.js)。
   - 武器を納めて立つ・歩く・話す間は左腕に止まる。武器を抜く・走る・跳ぶと飛び立ち、主人公の頭の上を回る
   - スキル 2「鷹襲」: 鷹が敵へ急降下し、当てた敵に印を付ける。印の付いた敵には、鷹の目の矢の威力が上がる
   - 必殺技: 引いている間に射線の近くの敵へ順に印を付け、矢が貫いた後に、印の敵を順に襲う */

export const HAWK_SKILL = Object.freeze({
  key: 'hawkDive', name: '鷹襲', icon: '🦅', desc: '鷹が敵へ急降下してひるませ、8 秒の印を付ける。印の付いた敵には矢の威力が 1.25 倍になる',
  cd: 9, mult: 1.7, range: 18, cone: 1.2, ahead: 8, area: 2.2, staggerMul: 3.0,
});
export const HAWK_MARK = Object.freeze({ time: 8, mul: 1.25 });
/* 必殺技。first / every = 引き始めてから最初の印まで / 次の印までの秒、side = 印を付ける幅(射線の片側、m)、
   strike = 矢に対する一襲の威力、gap = 襲う間隔(秒)、just = 引き切ってから、この秒の内に放つと威力が justMul 倍 */
export const HAWK_ULT = Object.freeze({ first: 0.30, every: 0.21, max: 5, side: 3.0, strike: 0.40, gap: 0.20, just: 0.35, justMul: 1.25 });

export const ORBIT = Object.freeze({ r: 1.75, h: 3.15, w: 1.9, bob: 0.16 });
/** 輪を描いて飛ぶ時の行き先 [x, y, z](主人公の足元から)。scout = 射線の先の上空(必殺技) */
export function orbitPoint(ang, t, scout = null){
  if(scout) return [Math.sin(scout.yaw) * scout.d + Math.sin(ang) * 1.4, 4.3, Math.cos(scout.yaw) * scout.d + Math.cos(ang) * 1.4];
  return [Math.sin(ang) * ORBIT.r, ORBIT.h + ORBIT.bob * Math.sin(t * 1.3), Math.cos(ang) * ORBIT.r];
}
/** 急降下の長さ(秒)。距離 d(m) */
export function diveTime(d){ return Math.max(0.26, Math.min(0.62, d / 24)); }
/** 急降下の道(2 次の曲線)。a = 初め、b = 敵、u = 0..1。高く浮いてから、まっすぐ落ちる */
export function divePoint(a, b, u){
  const s = Math.pow(Math.max(0, Math.min(1, u)), 1.7), k = 1 - s;
  const cx = a[0] + (b[0] - a[0]) * 0.35, cz = a[2] + (b[2] - a[2]) * 0.35, cy = Math.max(a[1], b[1]) + 0.9;
  return [k * k * a[0] + 2 * k * s * cx + s * s * b[0], k * k * a[1] + 2 * k * s * cy + s * s * b[1], k * k * a[2] + 2 * k * s * cz + s * s * b[2]];
}

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if(a < 0) a += Math.PI * 2; return a - Math.PI; };
/** 鷹襲の相手。list = [{x, z, marked, ref}](見えている敵だけ)。向きから cone 以内・range 以内で、向きと近さの釣り合いが良い敵。印の無い敵を先に。無ければ null */
export function pickPrey(ox, oz, yaw, list, def = HAWK_SKILL){
  let best = null, score = Infinity;
  for(const t of list){
    const dx = t.x - ox, dz = t.z - oz, d = Math.hypot(dx, dz);
    if(d > def.range) continue;
    const off = d < 0.05 ? 0 : Math.abs(wrap(Math.atan2(dx, dz) - yaw));
    if(off > def.cone) continue;
    const s = off / def.cone + d / def.range * 0.6 + (t.marked ? 0.5 : 0);
    if(s < score){ score = s; best = t; }
  }
  return best;
}
/** 引き始めて t 秒までに付いている印の数 */
export function ultMarks(t, H = HAWK_ULT){ return t < H.first ? 0 : Math.min(H.max, 1 + Math.floor((t - H.first) / H.every + 1e-6)); }
/** 引き切った瞬間に放したか */
export function justRelease(t, aimMax, H = HAWK_ULT){ return t >= aimMax && t - aimMax <= H.just; }
/** 飛ぶか、腕に止まるか。x: { stow 0..1(1 = 納めている), run 0..1, air, busy, talk } */
export function hawkAloft(x){ return x.busy || x.stow < 0.98 || (!x.talk && (x.air || x.run > 0.45)); }
