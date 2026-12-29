/* 道の最後の相手「高原の大角」の戦い方(GXR-002-7 の道の分、DEC-089)。state・three.js に依存しない。
   倒し方は 1 つに決めない。正面から斬り続けても、避けて斬っても勝てる。一番深く入るのは、突進を石環の柱へ誘った時。
     段階 1「風」  … 長い突進を覚える。溜めの間、草が突進の向きへなびく。柱へ当たると大きな隙
     段階 2「雲」  … 突進と跳びかかりが交互に来る。跳びかかりは着地点に影が先に落ちる。踏み鳴らしが加わる
     段階 3「朝日」… 突進が三つ続く。三つ目の後が長い隙。朝日で毛皮が弱り、普段の一撃も深く入る */

export const HORN_CHARGE = Object.freeze({ speed: 15, sec: 0.66, hitR: 1.5, body: 1.1, stopShort: 0.2 });
export const HORN_LEAP = Object.freeze({ tell: 1.05, sec: 0.55, radius: 3.0, max: 8, min: 3, height: 2.6, damageMul: 1.1, rest: 1.7 });
export const HORN_TELL = Object.freeze({ first: 0.9, chain: 0.55 });
export const HORN_REST = Object.freeze({ charge: 1.6, chainEnd: 2.4, shift: 1.2 });
/* 柱へぶつかった時 */
export const HORN_CRASH = Object.freeze({ daze: 2.8, posture: 70 });
export const HORN_CHAIN = 3;
export const HORN_RANGE = 11;                       // この距離までなら突進を始める(離れても届く)
const HIDE = Object.freeze({ 1: 0.35, 2: 0.35, 3: 0.5 }), OPEN = 1.3;
export const HORN_EXECUTE_CAP = 0.18;               // 処刑で減る上限(最大体力の割合)。ほかのボスと同じ

/* 隙: 突進・跳びかかりの後、近くの手の後、ふらついている間、崩れている間 */
export function hornOpen(en){
  return !!(en.knockedDown || en.stunT > 0 || en.hornDazeT > 0 || en.servantState === 'recover' || (en.chargeState === 'cooldown' && !en.hornShift));
}
export const hornHideMul = (en) => hornOpen(en) ? OPEN : HIDE[en.hornPhase || 1];
/* 体勢: ただ斬っても崩れにくい。隙・崩しの一撃・見切りの反撃はそのまま通る */
export const hornPostureMul = (en, { breaker = false, counter = false } = {}) => breaker || counter || hornOpen(en) ? 1 : 0.4;

/* 段階を飛ばさない: 区切り(ratios = [2 へ, 3 へ])を 1 だけ下回って止まる。戻り値は実際に減らす量 */
export function hornHoldDamage(en, amount, ratios){
  const r = ratios[(en.hornPhase || 1) - 1];
  if(!r) return amount;
  return Math.max(0, Math.min(amount, en.hp - (Math.ceil(en.hpMax * r) - 1)));
}
export const hornPhaseFor = (ratio, ratios) => ratio > ratios[0] ? 1 : ratio > ratios[1] ? 2 : 3;

/* 次の大きい手。n = この段階で出した大きい手の数 */
export const hornNext = (phase, n) => phase === 2 && n % 2 === 1 ? 'leap' : 'charge';

/* 段階の始まりに入れる手の履歴。近くの手を使い切った形にして、必ずその段階の大きい手(突進・跳びかかり・三連)から始める */
export const hornOpening = (light) => [light, light, light];
/* 跳びかかりの着地点: 今のプレイヤーの所。近すぎ・遠すぎは収める */
export function hornLanding(from, to){
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, L = Math.max(HORN_LEAP.min, Math.min(HORN_LEAP.max, d));
  return { x: from.x + dx / d * L, z: from.z + dz / d * L };
}
/* 突進の途中で柱に当たったか。当たった柱を返す */
export function hornHitsPillar(p, dir, pillars){
  const R = HORN_CHARGE.body;
  for(const o of pillars){
    const x = Math.max(o.x0, Math.min(o.x1, p.x)), z = Math.max(o.z0, Math.min(o.z1, p.z));
    if(Math.hypot(p.x - x, p.z - z) < R && (x - p.x) * dir.x + (z - p.z) * dir.z > 0) return o;   // 前にある柱だけ(離れていく時は当たらない)
  }
  return null;
}
