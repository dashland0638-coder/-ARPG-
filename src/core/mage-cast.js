/* MAGE-CAST-001: 魔法使い・魔導士の通常攻撃「詠唱弾」。押すと詠唱し、大きな魔弾がゆっくり敵を追う。three / state に依存しない。
   以前の魔弾(押した瞬間・0.6 秒ごと・まっすぐ)と、時間あたりの威力・体幹・必殺技ゲージは同じ: 間隔を k 倍にした分だけ 1 発を k 倍にする。
   k = 間隔の倍率、release = 振りの長さに対する、弾を放つ割合、r = 弾の半径(m)、hitR = 当たりの半径(m)、
   speed = 飛ぶ速さ(m/s)、turn = 向きを変える速さ(rad/s)、life = 飛ぶ時間(秒) */
export const MAGE_CAST = Object.freeze({
  1: Object.freeze({ clip: 'basicCast', k: 2.0, release: 0.52, r: 0.34, hitR: 0.90, speed: 8.0, turn: 4.4, life: 3.0 }),
  2: Object.freeze({ clip: 'basicCastFin', k: 2.4, release: 0.56, r: 0.46, hitR: 1.10, speed: 7.2, turn: 4.2, life: 3.4 }),
});
export const CAST_CYCLE_K = (MAGE_CAST[1].k + MAGE_CAST[2].k) / 2;   // フィニッシュが来る周期の倍率
export const CAST_SWING = 0.90;                 // 振りの長さ = 間隔のこの割合(次の詠唱の前に構えへ戻る)
export const CAST_SEEK = Object.freeze({ range: 20, cone: 1.95, aimY: 1.10, sink: 3.2 });   // 狙う距離(m)・正面からの角(rad)・狙う高さ(m)・高さを合わせる速さ(m/s)
export const CAST_CHAIN = 0.50;                // 次の詠唱が打てるようになってから、連撃が続く時間(秒)。間隔が長いので、押し直しでも 2 段目へつながる
export const CAST_CANCEL_CD = 0.25;             // 詠唱を回避で中断した時の、次の攻撃までの残り(上限、秒)

export function isCastClip(n){ return /^basicCast/.test(n || ''); }
/* 見切った後の詠唱(GXR-004-7)。ジャストドッジをすると、次の詠唱は半分の時間で満ちる。詠唱の途中で見切ったなら、転がった先でそのまま続ける */
export const CAST_HASTE = 0.5, CAST_HASTE_SEC = 1.4;
/** 段と、今の攻撃の間隔(秒。スフィア・性格の倍率を含む)→ この詠唱の値。quick = 見切った後 */
export function castPlan(stage, cd, quick = false){
  const C = MAGE_CAST[stage] || MAGE_CAST[1], gap = cd * C.k * (quick ? CAST_HASTE : 1), dur = gap * CAST_SWING;
  return Object.assign({}, C, { cd: gap, dur, at: dur * C.release, quick });
}
/** 詠唱の溜まり具合(0..1)。初めは速く育ち、終わりは静かに満ちる */
export function castGrow(t, at){ const u = Math.max(0, Math.min(1, at > 0 ? t / at : 1)); return 1 - (1 - u) * (1 - u); }

/* 敵が集まった所ほど強い(GXR-004-7)。others = 一緒に巻き込んだ・先に貫いた数。1 体だけなら今までと同じ */
export const CAST_CROWD = Object.freeze({ radius: 1.7, each: 0.2, max: 0.6 });
export function castCrowdMul(others){ return 1 + Math.min(CAST_CROWD.max, Math.max(0, others | 0) * CAST_CROWD.each); }

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** 追う相手を選ぶ。list = [{x, z}]、yaw = 放つ向き(null = 向きを問わない)→ 添字か -1。近さが先、正面に近いほど少し得 */
export function castTarget(list, from, yaw = null, range = CAST_SEEK.range){
  let best = -1, bs = Infinity;
  list.forEach((p, i) => {
    const dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz);
    if(d > range) return;
    const a = yaw === null || d < 0.6 ? 0 : Math.abs(wrap(Math.atan2(dx, dz) - yaw));
    if(a > CAST_SEEK.cone) return;
    const s = d * (1 + a * 0.9);
    if(s < bs){ bs = s; best = i; }
  });
  return best;
}
/** 弾の向き(rad)を、1 コマに turn * dt までだけ相手へ回す。相手の近くでは速く回る(遅い弾が周りを回り続けない) */
export function castSteer(yaw, dx, dz, turn, dt){
  if(Math.hypot(dx, dz) < 1e-4) return yaw;
  const d = wrap(Math.atan2(dx, dz) - yaw), m = turn * Math.max(1, 3.4 / Math.hypot(dx, dz)) * dt;
  return wrap(yaw + Math.max(-m, Math.min(m, d)));
}
export function castSink(y, want, dt){ const m = CAST_SEEK.sink * dt; return y + Math.max(-m, Math.min(m, want - y)); }
