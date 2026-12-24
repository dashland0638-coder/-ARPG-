/* 弓師系の必殺技「引き絞りの一矢」の計算(BOW-ULT-001)。three / state に依存しない。
   ボタンを押している間に弦を引き、離すと放つ。矢は直線上の敵をすべて貫き、壁で止まる。
   - すぐ離しても、aimMin 秒までは引いてから放つ(軽く押しただけの人にも、弱い一矢が出る)
   - aimMax 秒で引き切る。威力は 1 倍 → aimDmgMul 倍
   - 引いている間は歩けるが遅い。回避で中断でき、ゲージは減らない */

/** 弓師の必殺技の形。威力の元(mult)と、当たる幅の元は 01-character-creation.js / 12-progression-ui.js の段の値 */
export const BOW_ULT = Object.freeze({
  aimed: true, drawShot: true, clip: 'ultRelease',
  aimMin: 0.40, aimMax: 1.25, aimDmgMul: 2.6, aimRadiusMul: 1, aimMpPerSec: 0, aimMove: 0.35,
  length: 22, width: 1.7, shotSpeed: 70,
});

/** 引き具合(0..1)。aimMin までは 0(弱い一矢)、aimMax で 1 */
export function drawRatio(t, ult){
  const a = ult.aimMin || 0, b = ult.aimMax || 1;
  return Math.max(0, Math.min(1, (t - a) / Math.max(0.001, b - a)));
}
/** 型の進み(0..1)。押した瞬間から引き切るまで止まらずに動く(初めは速く、張り詰めるほどゆっくり) */
export function drawPose(t, ult){
  const u = Math.max(0, Math.min(1, t / Math.max(0.001, ult.aimMax || 1)));
  return 1 - (1 - u) * (1 - u);
}

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if(a < 0) a += Math.PI * 2; return a - Math.PI; };
export const ASSIST = Object.freeze({ first: 1.25, hold: 0.45, release: 0.14 });   // 狙いを寄せる角度(片側、rad): 引き始め / 引いている間 / 放す瞬間
/** 狙いを寄せる相手の向き。targets = [{x, z}](見えている敵だけ)。向きから cone 以内で、向きの差と近さの釣り合いが良い相手。無ければ null */
export function assistYaw(ox, oz, yaw, targets, length, cone){
  let best = null, score = Infinity;
  for(const t of targets){
    const dx = t.x - ox, dz = t.z - oz, d = Math.hypot(dx, dz);
    if(d < 0.05 || d > length) continue;
    const a = Math.atan2(dx, dz), off = Math.abs(wrap(a - yaw));
    if(off > cone) continue;
    const s = off / cone + d / length * 0.6;
    if(s < score){ score = s; best = a; }
  }
  return best;
}
/** 矢の線に掛かるか。戻り値 = 矢の出た所からの距離(掛からなければ null)。r = 敵の体の半径 */
export function shotReach(ox, oz, yaw, tx, tz, length, width, r = 0){
  const dx = tx - ox, dz = tz - oz, sx = Math.sin(yaw), cz = Math.cos(yaw);
  const along = dx * sx + dz * cz, side = Math.abs(dx * cz - dz * sx);
  if(along < 0 || along - r > length || side > width / 2 + r) return null;
  return along;
}

/* 型(05-rendering-rig.js の CLIPS と同じ形)。a = 弓師の構えのフレーム。
   ultHold = 引いている間(進み = drawPose)、ultRelease = 放してから(ultReleaseImpact で矢が出る) */
export const RELEASE_IMPACT = 0.04, RELEASE_DUR = 0.80;
export function buildBowUltClips(a){
  const W = [0, 1, 0, 0, 0, -1];
  const F = (t, o) => Object.assign({ t }, o);
  return {
    ultHold: [
      F(0.00, Object.assign({}, a, { e: 'smooth' })),
      F(0.30, { e: 'slow', drop: 0.05, push: 0.02, waist: [0.08, 0.34, 0.02], shL: [-0.78, -0.10, 0.40], elL: -0.42, shR: [-0.32, -0.22, -0.66], elR: -1.40, wep: W,
                hipL: 0.20, hipR: -0.22, kneeL: 0.08, kneeR: 0.26, draw: 0.30, grip: 'L' }),
      F(1.00, { drop: 0.09, push: -0.06, waist: [-0.04, 0.74, 0.02], shL: [-0.92, -0.18, 0.34], elL: -0.18, shR: [-0.06, -0.34, -1.02], elR: -1.05, wep: W,
                hipL: 0.34, hipR: -0.42, kneeL: 0.08, kneeR: 0.48, draw: 1.00, grip: 'L' }),
    ],
    ultRelease: [
      F(0.00, { e: 'snap', drop: 0.09, push: -0.06, waist: [-0.04, 0.74, 0.02], shL: [-0.92, -0.18, 0.34], elL: -0.18, shR: [-0.06, -0.34, -1.02], elR: -1.05, wep: W,
                hipL: 0.34, hipR: -0.42, kneeL: 0.08, kneeR: 0.48, draw: 1.00, grip: 'L' }),
      F(0.08, { e: 'settle', drop: 0.10, push: -0.10, waist: [-0.10, 0.62, -0.02], shL: [-1.00, -0.22, 0.26], elL: -0.12, shR: [0.10, -0.06, -1.24], elR: -0.52, wep: W,
                hipL: 0.38, hipR: -0.38, kneeL: 0.12, kneeR: 0.42, draw: 0, grip: 'L' }),
      F(0.42, { e: 'smooth', drop: 0.11, push: -0.16, waist: [-0.08, 0.50, -0.03], shL: [-1.02, -0.22, 0.24], elL: -0.14, shR: [0.12, 0.00, -1.16], elR: -0.50, wep: W,
                hipL: 0.38, hipR: -0.36, kneeL: 0.12, kneeR: 0.40, draw: 0, grip: 'L' }),
      F(0.74, { e: 'smooth', drop: 0.06, push: -0.06, waist: [0.02, 0.40, 0], shL: [-0.88, -0.16, 0.32], elL: -0.36, shR: [-0.12, -0.10, -0.92], elR: -0.86, wep: W,
                hipL: 0.20, hipR: -0.18, kneeL: 0.20, kneeR: 0.16, draw: 0, grip: 'L' }),
      Object.assign({}, a, { t: 1 }),
    ],
  };
}
