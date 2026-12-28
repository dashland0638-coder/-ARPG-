/* 敵の仰け反りの向きと深さ(GXR-004-4)。見た目だけ: 硬直・押し出す距離・体幹・攻撃の中断には触れない。state・three.js に依存しない。
   武器の通り道(core/slash-arc.js)と当たった側から、体が 押される向き・ねじれ・沈み を決める。
     横なぎ  … 刃の進む向きへ上体がねじれて流れる
     振り下ろし … 頭と肩が沈み、膝が折れる
     突き    … みぞおちから折れて、腰が後ろへ引ける */

/* 重さ(core/hit-weight.js の LIGHT / MEDIUM / HEAVY)→ 深さと長さ(秒) */
const DEPTH = Object.freeze([0.45, 0.75, 1.1]), SECONDS = Object.freeze([0.26, 0.36, 0.52]);
export const STAGGER_DEPTH = 1.3, STAGGER_SECONDS = 0.75;
/* 体格。強い敵は、当たっても構えが読めるように浅い */
export const BODY = Object.freeze({ normal: 1, elite: 0.55, named: 0.5, boss: 0 });
/* 溜め・振りの最中は、攻撃の形が崩れて見えないように浅くする(攻撃は続いている) */
export const BUSY = 0.4;

/** 当たった瞬間に 1 回呼ぶ。toward = 敵から攻撃者への向き {x,z}(世界、単位)、facing = 攻撃者の向き、yaw = 敵の向き、
    path = slashPath() の値(無ければ真っすぐ押す)、stagger = 体勢が大きく崩れた → 敵の座標系での値 */
export function hitReaction({ level = 0, tier = 'normal', busy = false, stagger = false, toward, facing = 0, yaw = 0, path }) {
  const depth = (stagger ? STAGGER_DEPTH : DEPTH[level] || DEPTH[0]) * (BODY[tier] ?? 1) * (busy ? BUSY : 1);
  const kind = path ? path.kind : 'push';
  const side = kind === 'sweep' ? path.dir : 0;
  // 力の向き(世界): 攻撃者から離れる向き + 刃の進む向き
  const back = kind === 'down' ? 0.35 : kind === 'sweep' ? 0.6 : 1;
  const wx = -toward.x * back + Math.cos(facing) * side * 0.8, wz = -toward.z * back - Math.sin(facing) * side * 0.8;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const px = wx * c - wz * s, pz = wx * s + wz * c;
  const tx = toward.x * c - toward.z * s, tz = toward.x * s + toward.z * c;
  return {
    t: 0, dur: stagger ? STAGGER_SECONDS : SECONDS[level] || SECONDS[0], depth, stagger: !!stagger,
    px, pz,                                                    // 上体が流れる向き(敵の座標系。+z = 敵の正面)
    twist: kind === 'thrust' ? 0 : tz * px - tx * pz,          // 当たった側が押されて回る向き
    fold: kind === 'down' ? 0.8 : kind === 'thrust' ? 0.55 : 0, // 前へ折れる量
    drop: (kind === 'down' ? 0.8 : 0.35) + (stagger ? 0.6 : 0), // 膝の沈み
  };
}

/** 深さの時間変化(0..1)。0.05 秒で一番深くなり、重いほど長く留まってから、ゆっくり戻る */
export function reactionAt(r) {
  if (!r || r.t >= r.dur) return 0;
  const IN = 0.05, hold = r.dur * (r.stagger ? 0.45 : 0.2);
  if (r.t < IN) return r.t / IN;
  if (r.t < IN + hold) return 1;
  const k = (r.t - IN - hold) / (r.dur - IN - hold);
  return (1 - k) * (1 - k) * (1 + 2 * k);
}
/** 新しい一撃を、いまの反応と入れ替えてよいか。崩れている途中に軽い一撃で立ち直って見えないように */
export function replacesReaction(cur, next) {
  return next.depth > 0 && (!cur || cur.t >= cur.dur || next.depth >= cur.depth * reactionAt(cur) * 0.8);
}
