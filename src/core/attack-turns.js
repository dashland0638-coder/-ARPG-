/* 敵の攻撃の順番と、群れの気づき(GXR-002-5 / DEC-078)。

   ■ 順番
   以前は敵が各自で攻撃を始めていたので、同時に来て避けようが無いか、離れて一体ずつになるかだった。
   攻撃を始める直前に askTurn を通し、同じ枠の中で一体ずつにする:
     melee  … 近接。同時に 1 体
     strong … 強敵の近接。別枠で 1 体(だから近接は強敵込みで 2 体まで)
     ranged … 遠隔。別枠で 1 体
   待っている間に頼んだ者のうち、最後に攻撃してから一番長く経った者が先。頼むのをやめた者
   (倒れた・崩れた・離れた)は ASK_KEEP_SEC で列から外れるので、列が詰まることは無い。
   攻撃を始めた後のこと(予兆・威力・隙)には触れない。敵が 1 体なら、必ずすぐ通る。

   ■ 気づき
   一体が気づくと、同じ部屋(roomTag)か近く(SQUAD_RADIUS)の仲間も、一拍おいて気づく。

   ここは純粋関数だけ。敵の状態は各 AI が既に持つ印をそのまま読む。 */

export const ASK_KEEP_SEC = 0.25;     // 頼みが有効な長さ
export const TURN_GAP_SEC = 0.3;      // 前の一体の攻撃が終わってから、別の一体が始めるまで
export const SQUAD_RADIUS = 10;       // roomTag の無い敵どうしが「仲間」になる距離
export const SQUAD_ALERT_SEC = 0.35;  // 仲間が気づくまでの一拍
export const TURN_RANGE = 30;         // これより遠い敵は、別の戦いとして数えない

export function createTurns(){ return { t:0 }; }

export function turnLane(en){
  if(en.atkType === 'fire' || en.atkType === 'kite' || en.atkType === 'turret' || en.atkType === 'abyss') return 'ranged';
  return en.strongMob ? 'strong' : 'melee';
}

/* 攻撃の最中か(予兆〜振り抜き)。隙・待ち時間は含めない ―― そこで次の一体が動き出せる */
export function isAttacking(en){
  if(!en || en.dead || en.knockedDown) return false;
  return en.chargeState === 'telegraph' || en.chargeState === 'dash'
    || !!en.fireCharging
    || en.jumpState === 'air'
    || en.ghostState === 'phaseOut' || en.ghostState === 'phaseIn' || en.ghostState === 'lunge'
    || en.servantState === 'windup' || en.servantState === 'strike' || en.servantState === 'fade' || en.servantState === 'emerge'
    || en.abyssState === 'spikeTell' || en.abyssState === 'spikeHit' || en.abyssState === 'lashTell' || en.abyssState === 'lashHit'
    || en.echoState === 'fade' || en.echoState === 'appear' || en.echoState === 'slashTell' || en.echoState === 'slashHit';
}

function flatDist(a, b){
  const p = a.group.position, q = b.group.position;
  return Math.abs((p.y || 0) - (q.y || 0)) > 4 ? Infinity : Math.hypot(p.x - q.x, p.z - q.z);
}
// 順番を分け合う相手。ボス・的・眠っている敵は数えない
const shares = (en, o, lane)=> o !== en && !o.dead && !o.isBoss && !o.dummy && !o.dormant
  && turnLane(o) === lane && flatDist(en, o) <= TURN_RANGE;

/* 毎フレーム一度。時計を進め、攻撃が終わった時刻を個体に残す */
export function stepTurns(turns, list, dt){
  turns.t += Math.max(0, dt || 0);
  for(const en of list){
    const now = isAttacking(en);
    if(en.turnBusy && !now) en.turnEndT = turns.t;
    en.turnBusy = now;
  }
}

/* 今、枠が空いているか(順番は取らない) */
export function turnOpen(turns, en, list){
  const lane = turnLane(en);
  const last = en.turnGrantT ?? -1;
  for(const o of list){
    if(!shares(en, o, lane)) continue;
    if(isAttacking(o)) return false;
    if(o.turnEndT !== undefined && turns.t - o.turnEndT < TURN_GAP_SEC) return false;
    // 列にいる者の中に、もっと長く待っている者がいれば譲る
    if(o.turnAskT !== undefined && turns.t - o.turnAskT <= ASK_KEEP_SEC && (o.turnGrantT ?? -1) < last) return false;
  }
  return true;
}

/* 攻撃を始めてよいか。よければ true(呼んだ側はその場で攻撃を始める) */
export function askTurn(turns, en, list){
  en.turnAskT = turns.t;
  if(!turnOpen(turns, en, list)) return false;
  en.turnGrantT = turns.t;
  en.turnAskT = undefined;
  return true;
}

/* 間合いの外で待つ間、列に残り続ける。枠が空いたら false(= 詰めに行ってよい) */
export function keepWaiting(turns, en, list){
  if(!isWaitingTurn(turns, en) || turnOpen(turns, en, list)) return false;
  en.turnAskT = turns.t;
  return true;
}

/* 順番を待っているか(直前に頼んで、まだ通っていない) */
export function isWaitingTurn(turns, en){
  return en.turnAskT !== undefined && turns.t - en.turnAskT <= ASK_KEEP_SEC && !isAttacking(en);
}

/* 待つ間の動き。輪(ring)の距離を保ちながら、仲間から離れる向きへ横に回る。
   返り値はプレイヤーを中心にした動きの向き {x, z}(長さ 0〜1) */
export const WAIT_RING = 3.6;
export function waitMove(en, target, list, ring = WAIT_RING){
  const p = en.group.position;
  const dx = p.x - target.x, dz = p.z - target.z, d = Math.hypot(dx, dz) || 0.001;
  const ox = dx / d, oz = dz / d;                       // 外向き
  let side = 0, nearest = Infinity;
  for(const o of list){
    if(o === en || o.dead || o.dummy) continue;
    const gap = flatDist(en, o);
    if(gap >= nearest || gap > 12) continue;
    nearest = gap;
    const q = o.group.position;
    // 仲間が自分の右回り側にいれば、左へ回る(挟む形になる)
    const cross = ox * (q.z - target.z) - oz * (q.x - target.x);
    side = cross > 0 ? 1 : -1;
  }
  if(!side) side = en.turnSide || 1;
  // 二体の差が小さい時に向きが毎フレーム入れ替わらないよう、近い間だけ変える
  if(en.turnSide === undefined || nearest < 3) en.turnSide = side;
  side = en.turnSide;
  const radial = Math.max(-1, Math.min(1, ring - d));   // 近すぎれば下がり、遠ければ寄る
  let x = ox * radial + oz * side * 0.7, z = oz * radial - ox * side * 0.7;
  const len = Math.hypot(x, z);
  if(len > 1){ x /= len; z /= len; }
  return { x, z };
}

/* 仲間か。守護型と名のある中ボスは、自分で気づくまで起きない(場所を守る役) */
export function isSquadmate(a, b){
  if(a === b || !a || !b || b.dead || b.dormant || b.dummy || b.isBoss || a.isBoss || a.dummy) return false;
  if(b.guardian || b.midbossName) return false;
  if(a.roomTag || b.roomTag) return a.roomTag === b.roomTag && flatDist(a, b) <= TURN_RANGE;
  return flatDist(a, b) <= SQUAD_RADIUS;
}

/* 気づきを広げる。canSee(a, b) は roomTag の無い仲間に壁越しで伝えないための視線の判定。
   仲間から気づいた敵(squadCalled)は、さらに先へは伝えない ―― 数珠つなぎで部屋の外まで起こさないため */
export function stepSquadAlert(list, dt, canSee){
  for(const en of list){
    if(en.dead || !en.triggered){ if(en.squadT) en.squadT = 0; en.squadDone = false; en.squadCalled = false; continue; }
    if(en.squadDone || en.squadCalled) continue;
    en.squadT = (en.squadT || 0) + dt;
    if(en.squadT < SQUAD_ALERT_SEC) continue;
    en.squadDone = true;
    for(const o of list){
      if(o.triggered || !isSquadmate(en, o)) continue;
      if(!en.roomTag && canSee && !canSee(en, o)) continue;
      o.triggered = true; o.squadCalled = true;
    }
  }
}
