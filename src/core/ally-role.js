/* 支援(同行する仲間)の役割(GXR-002-8、計画 H-7・DEC-007 HD-1)。

   ■ 勝敗は主人公が決める
   主人公の攻撃が当たっている間は今までどおりの強さ。しばらく当たっていなければ約 1/3。
   ■ 援護を選ぶ
   主人公が崩した相手 → 主人公が斬っている相手 → 近い相手。とどめは主人公に譲る(ほかに相手がいる時だけ)。
   ■ 介護をさせない
   受けるのは床の印の攻撃だけ。続けては受けない。膝をついても自分で起き上がる。戦いが終われば元気になる。

   state・THREE・scene に依存しない(core/ の作法)。 */

export const JOINED_SEC = 4;        // 主人公の攻撃が当たってから、この秒数は「一緒に戦っている」
export const IDLE_DAMAGE = 1 / 3;   // 主人公が戦っていない間の与ダメージ
export function allyJoined(sinceHit){ return sinceHit < JOINED_SEC; }
export function allyDamageMul(sinceHit){ return allyJoined(sinceHit) ? 1 : IDLE_DAMAGE; }

/* 狙い。list = [{en, dist, down, sinceHit(主人公がその敵に当ててからの秒数), hpK, boss}]。keep = いま狙っている敵 */
export const FINISH_HP = 0.12;
export function pickAllyTarget(list, keep, joined){
  let best = null, bestScore = Infinity;
  const spare = list.some(o => o.boss || !(o.hpK < FINISH_HP));   // 譲った後にも相手がいるか
  for(const o of list){
    if(joined && spare && !o.boss && o.hpK < FINISH_HP) continue;
    const rank = o.down ? 0 : allyJoined(o.sinceHit) ? 1 : 2;
    const score = rank * 100 + o.dist - (o.en === keep ? 1.5 : 0);
    if(score < bestScore){ bestScore = score; best = o.en; }
  }
  return best;
}

/* 弓師・魔法使いの間合い。'in' 寄る / 'out' 下がる / 'hold' その場で撃つ */
export const SHOT_NEAR = 4.5, SHOT_FAR = 8, SHOT_KEEP = 6.5;
export function allyShotMove(dist, sees, backing){
  if(!sees || dist > SHOT_FAR) return 'in';
  return dist < (backing ? SHOT_KEEP : SHOT_NEAR) ? 'out' : 'hold';
}

/* 床の印から出る向き(単位ベクトル)。扇・円は中心から外へ、直線は近い側の横へ */
export function markExit(m, x, z){
  const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
  if(m.kind === 'lane'){ const side = dx * c - dz * s >= 0 ? 1 : -1; return {x: c * side, z: -s * side}; }
  const r = Math.hypot(dx, dz);
  return r > 0.05 ? {x: dx / r, z: dz / r} : {x: s, z: c};
}
/* 印がどこまで満ちたら逃げ始めるか。主人公が戦っている間は早く気づく */
export function allyDodgeAt(joined){ return joined ? 0.3 : 0.65; }

/* 体力と、膝をつく・起き上がる */
export const HIT_GAP_SEC = 2.5;      // 一度受けたら、この間は受けない
export const KNEEL_SEC = 8;          // 膝をつく長さの上限
export const KNEEL_NEAR = 3, KNEEL_NEAR_RATE = 2;   // 主人公がそばにいると、2 倍の速さで起き上がる
export const RISE_HP = 0.6, RISE_SAFE_SEC = 3;
export const REST_HEAL_SEC = 3;      // 戦いの外で、空から満タンまで
export const JOINED_HURT = 0.5;      // 主人公が戦っている間に受ける量

export function createAllyLife(){ return {hp: 1, safeT: 0, kneelT: 0}; }   // hp は 0〜1 の割合
export function allyKneeling(L){ return L.kneelT > 0; }
/* 受けたら 'hit'、膝をついたら 'kneel'、受けなければ null */
export function hurtAlly(L, k, joined){
  if(L.kneelT > 0 || L.safeT > 0 || !(k > 0)) return null;
  L.hp = Math.max(0, L.hp - k * (joined ? JOINED_HURT : 1));
  L.safeT = HIT_GAP_SEC;
  if(L.hp > 0) return 'hit';
  L.kneelT = KNEEL_SEC;
  return 'kneel';
}
/* 毎フレーム。起き上がった瞬間だけ 'rise' */
export function stepAllyLife(L, dt, {near = false, fighting = false} = {}){
  const d = dt > 0 ? dt : 0;
  if(L.safeT > 0) L.safeT = Math.max(0, L.safeT - d);
  if(L.kneelT > 0){
    L.kneelT = fighting ? Math.max(0, L.kneelT - d * (near ? KNEEL_NEAR_RATE : 1)) : 0;
    if(L.kneelT > 0) return null;
    L.hp = RISE_HP; L.safeT = RISE_SAFE_SEC;
    return 'rise';
  }
  if(!fighting) L.hp = Math.min(1, L.hp + d / REST_HEAL_SEC);
  return null;
}
