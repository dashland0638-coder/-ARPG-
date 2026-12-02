/* =========================================================
   戦闘待機の肘の向き(CHARACTER-POSE-001 P3、段階的な試作。DEC-042 / DEC-043)

   構え(STANCE)の値は変えない。全ての攻撃クリップの最初と最後のフレームが STANCE
   そのものなので、ここを変えると攻撃の見た目が変わってしまう(P3 design R1)。
   代わりに「静止中の戦闘待機」の間だけ、肩から手への線を軸にして腕全体を回す
   (肘のスイベル)。2 関節の腕なので、この回転では手の位置が変わらない ――
   武器の位置は握る手の位置から、向きはポーズの wep から決まる(updateGrip /
   aimWeapon)ので、手が動かなければ武器も、弓の弦(引き手から張る)も動かない。

     ・量は「同じ時刻の現状から、肘が外へ動く距離(m)」で職ごとに持つ(P-1)
     ・どの腕を回すかは職ごとの表。杖の右手・弓の引き手(右)は回さない(D2 / H-2)
     ・魔法使いの左手だけは例外(D2): 回す前に肩・肘へ小さな差分を足し、手を
       胸の前から斜め前へ運ぶ
     ・静止 ↔ 歩行・戦闘態勢の出入りは、P2 と同じ臨界減衰のばね(約 0.2 秒、P-2)。
       攻撃・溜め・必殺技の照準が始まったら、速いばねで 0 へ戻す(1 フレームで
       飛ばさない。攻撃の始まりは歩行とは別の速さ)

   角度の約束(リグ): 肩は Euler 'XYZ'、肘は x の蝶番。体のローカルで +x が右、+z が前。
   ここは純粋な計算だけを持ち、three.js を import しない(unit で検査するため)。
   ========================================================= */

/* 職ごとの量。L / R = その腕の肘を外へ動かす距離(m)。0 の腕は回さない。
   pre = 回す前に足す肩 [x,y,z]・肘 x の差分(魔法使いの左手の例外だけ)。
   値は試作の初期値(基本職 4 職。上位職は基本職の rigKey の値をそのまま使う) */
export const STANCE_ELBOW = Object.freeze({
  /* 剣士: 両手持ち。両手の位置(= 大剣の位置)を保ったまま、左右の肘を外へ。
     左は胸の前を横切る腕なので少し多め */
  // P3R(DEC-045): 構えを W-A3 へ変え、肘は体へめり込まなくなった(計測)。肘の上乗せは 0
  //   (P3 試作の 5 / 4 cm は DEC-044 の旧構えの値。新しい構えへは当てない)
  warrior: { L: 0, R: 0 },
  /* 盗賊: コンパクトさを優先(H-3)。左右の短剣の位置は手で決まるので回すだけ */
  // P3R(DEC-045): 構えを R-A4 へ変え、肘は体へめり込まなくなった(計測)。肘の上乗せは 0
  rogue: { L: 0, R: 0 },
  /* 魔法使い: 杖の右手は 0(D2)。左手は胸の前から斜め前へ(pre: 手が外へ約 2cm・前へ約 2cm)、
     そこから肘を外へ回す(pre と合わせて肘は約 4cm 外) */
  mage: { L: 0.02, R: 0, pre: { shL: [-0.06, 0.03, -0.05], elL: 0.06 } },
  /* 弓師: 押し手(左)だけ。引き手(右)は弦の位置を決めるので対象外(H-2) */
  archer: { L: 0.04, R: 0 },
});

/* ばねの速さ(1/s)。follow = 静止 ↔ 歩行・戦闘態勢の出入り(約 0.2 秒で 9 割、P-2 の初期値)、
   attack = 攻撃・溜め・照準が始まった時に 0 へ戻す速さ */
export const STANCE_ELBOW_RATE = Object.freeze({ follow: 20, attack: 40 });

/* 回す角度そのものの上限(rad。フレームあたりではない)。手を固定したまま肘を大きく張る「鶏の羽」を作らない */
export const STANCE_ELBOW_MAX_TURN = 0.9;

/* 臨界減衰のばね(厳密解。P2 の stepJumpArmOffset と同じ式)。o = { x, v } を進める */
export function stepStanceElbow(o, target, dt, rate){
  const d = dt > 0 ? dt : 0;
  if(d === 0) return o;
  const w = rate;
  const e = o.x - target, ex = Math.exp(-w*d), tmp = (o.v + w*e) * d;
  o.x = target + (e + tmp) * ex;
  o.v = (o.v - w*tmp) * ex;
  if(Math.abs(o.x - target) < 1e-5 && Math.abs(o.v) < 1e-4){ o.x = target; o.v = 0; }
  return o;
}

/* 目標(0〜1)と、使うばねの速さ。active = 静止中の戦闘待機に入っている度合い
   (戦闘態勢の重み × 止まっている)。busy = 攻撃・溜め・照準・回避・空中 */
export function stanceElbowTarget(combatW, moving, busy){
  if(busy) return { target: 0, rate: STANCE_ELBOW_RATE.attack };
  const w = moving ? 0 : Math.max(0, Math.min(1, combatW || 0));
  return { target: w, rate: STANCE_ELBOW_RATE.follow };
}

/* ---- 小さなベクトル・四元数の計算(three.js と同じ約束) ---- */
function qFromEulerXYZ(e){
  const c1 = Math.cos(e[0]/2), c2 = Math.cos(e[1]/2), c3 = Math.cos(e[2]/2);
  const s1 = Math.sin(e[0]/2), s2 = Math.sin(e[1]/2), s3 = Math.sin(e[2]/2);
  return [
    s1*c2*c3 + c1*s2*s3,
    c1*s2*c3 - s1*c2*s3,
    c1*c2*s3 + s1*s2*c3,
    c1*c2*c3 - s1*s2*s3,
  ];
}
function qMul(a, b){
  return [
    a[3]*b[0] + a[0]*b[3] + a[1]*b[2] - a[2]*b[1],
    a[3]*b[1] - a[0]*b[2] + a[1]*b[3] + a[2]*b[0],
    a[3]*b[2] + a[0]*b[1] - a[1]*b[0] + a[2]*b[3],
    a[3]*b[3] - a[0]*b[0] - a[1]*b[1] - a[2]*b[2],
  ];
}
function qRot(q, v){
  const [x, y, z, w] = q;
  const ix = w*v[0] + y*v[2] - z*v[1], iy = w*v[1] + z*v[0] - x*v[2];
  const iz = w*v[2] + x*v[1] - y*v[0], iw = -x*v[0] - y*v[1] - z*v[2];
  return [
    ix*w + iw*-x + iy*-z - iz*-y,
    iy*w + iw*-y + iz*-x - ix*-z,
    iz*w + iw*-z + ix*-y - iy*-x,
  ];
}
function qAxis(n, a){ const s = Math.sin(a/2); return [n[0]*s, n[1]*s, n[2]*s, Math.cos(a/2)]; }
function eulerXYZFromQ(q){
  const [x, y, z, w] = q;
  const m11 = 1 - 2*(y*y + z*z), m12 = 2*(x*y - z*w), m13 = 2*(x*z + y*w);
  const m22 = 1 - 2*(x*x + z*z), m23 = 2*(y*z - x*w);
  const m32 = 2*(y*z + x*w), m33 = 1 - 2*(x*x + y*y);
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
  if(Math.abs(m13) < 0.9999999){
    return [Math.atan2(-m23, m33), ey, Math.atan2(-m12, m11)];
  }
  return [Math.atan2(m32, m22), ey, 0];
}
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const len = a => Math.sqrt(dot(a, a));
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];

/* 肩の親の座標系での、肘と手の位置(肩のピボットからの差)。
   elbowPos = 肘の肩ローカルの位置、handPos = 手の肘ローカルの位置(リグの node.position) */
export function armPoints(shoulderEuler, elbowPos, elbowX, handPos){
  const qs = qFromEulerXYZ(shoulderEuler);
  const qe = qFromEulerXYZ([elbowX, 0, 0]);
  const elbowLocal = elbowPos;
  const handLocal = add(elbowPos, qRot(qe, handPos));
  return { elbow: qRot(qs, elbowLocal), hand: qRot(qs, handLocal) };
}

/* 手の位置を保ったまま、肘を outDir(肩の親の座標系の単位ベクトル。体の外向き)の
   方向へ dist(m)動かす肩の回転を返す。届かない時は、その向きで出せる最大
   (ただし回す角度は maxTurn まで)。
   戻り値: { euler, turn(回した角度 rad), gain(outDir 方向に動いた距離 m) } */
export function swivelElbowOut(shoulderEuler, elbowPos, elbowX, handPos, outDir, dist, maxTurn = STANCE_ELBOW_MAX_TURN){
  const none = { euler: shoulderEuler.slice(), turn: 0, gain: 0 };
  if(!(dist > 0)) return none;
  const { elbow, hand } = armPoints(shoulderEuler, elbowPos, elbowX, handPos);
  const L = len(hand);
  if(L < 1e-6) return none;
  const n = [hand[0]/L, hand[1]/L, hand[2]/L];
  const along = dot(elbow, n);
  const r0 = [elbow[0] - n[0]*along, elbow[1] - n[1]*along, elbow[2] - n[2]*along];
  if(len(r0) < 1e-6) return none;   // 腕が伸びきっている(回しても肘は動かない)
  const r1 = cross(n, r0);
  // 外向きの移動量: g(θ) = A(cosθ − 1) + B sinθ
  const A = dot(r0, outDir), B = dot(r1, outDir);
  const g = t => A*(Math.cos(t) - 1) + B*Math.sin(t);
  const sgn = B >= 0 ? 1 : -1;
  // g が最大になる角度(外へ出せる限界)。そこまでで dist に届く角度を二分法で探す
  let hi = Math.atan2(B, A);
  if(sgn > 0 ? hi < 0 : hi > 0) hi = 0;
  hi = sgn > 0 ? Math.min(hi, maxTurn) : Math.max(hi, -maxTurn);
  let t = hi;
  if(g(hi) > dist){
    let lo = 0;
    for(let i = 0; i < 40; i++){
      const mid = (lo + hi) / 2;
      if(g(mid) < dist) lo = mid; else hi = mid;
    }
    t = (lo + hi) / 2;
  }
  if(Math.abs(t) < 1e-7) return none;
  const qs = qFromEulerXYZ(shoulderEuler);
  const q = qMul(qAxis(n, t), qs);
  return { euler: eulerXYZFromQ(q), turn: t, gain: g(t) };
}

/* 決まった角度 turn(rad)だけ、肩から手への線を軸に回す(手の位置は変わらない)。
   攻撃・溜め・照準が始まった後は、距離ではなくこの角度を 0 へ縮める ―― クリップの
   形では肩から手への線が大きく変わり、同じ距離を出す角度が急に大きくなる(肘が飛ぶ)ため */
export function swivelByTurn(shoulderEuler, elbowPos, elbowX, handPos, turn){
  if(!turn) return shoulderEuler.slice();
  const { hand } = armPoints(shoulderEuler, elbowPos, elbowX, handPos);
  const L = len(hand);
  if(L < 1e-6) return shoulderEuler.slice();
  const n = [hand[0]/L, hand[1]/L, hand[2]/L];
  return eulerXYZFromQ(qMul(qAxis(n, turn), qFromEulerXYZ(shoulderEuler)));
}

/* Euler 'XYZ' の 2 つの表し方(x, y, z)と(x+π, π−y, z+π)のうち、ref(成分ごとの補間の値など)に
   近い方を選び、各成分を ref から ±π の範囲へ寄せる(CHARACTER-POSE-001 P3R)。
   同じ回転のまま、後で成分ごとに混ぜる処理(Combat Idle の blendPose 等)が大回りしないようにする */
export function closestEulerXYZ(e, ref){
  const wrap = a => { const t = (a + Math.PI) % (2*Math.PI); return (t < 0 ? t + 2*Math.PI : t) - Math.PI; };
  const alt = [e[0] + Math.PI, Math.PI - e[1], e[2] + Math.PI];
  const d = v => Math.abs(wrap(v[0]-ref[0])) + Math.abs(wrap(v[1]-ref[1])) + Math.abs(wrap(v[2]-ref[2]));
  const best = d(e) <= d(alt) ? e : alt;
  return [ref[0] + wrap(best[0]-ref[0]), ref[1] + wrap(best[1]-ref[1]), ref[2] + wrap(best[2]-ref[2])];
}

/* 魔法使いの左手の例外(D2)などの「回す前の差分」を、量 k(0〜1)で足す */
export function preOffset(stanceEntry, side, k){
  const pre = stanceEntry && stanceEntry.pre;
  if(!pre || !(k > 0)) return null;
  const sh = pre['sh' + side], el = pre['el' + side];
  if(!sh && el == null) return null;
  return { sh: sh ? [sh[0]*k, sh[1]*k, sh[2]*k] : [0, 0, 0], el: (el || 0) * k };
}
