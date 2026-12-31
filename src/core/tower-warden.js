/* 止刻の残響の戦いのリズム(GXR-002-7 の時計塔の分、DEC-106)。state・three.js に依存しない。
   「針の拍を読む」:
     段階 1「刻む」 … 長い針を同じ拍で 3 度振り下ろす。3 度目の針は床に刺さって抜けない(隙)
     段階 2「止まる」… 3 度目の拍だけ途中で止まり、遅れて落ちる。歯車が逆へ回ると、少し前に居た場所へ戻る。
                        先回りして待つと巻き戻りを止められ、大きく崩れる
     段階 3「七時十三分」… 前後二本の針が、拍ごとに同じ向きへ回る。最後の拍で時が止まり、遅れて落ちた後が一番長い隙
   印の約束(塗りが枠へ届いた瞬間 = 当たる)は、止まる拍でも同じ。塗りも一緒に止まる。 */

export const WARDEN_HAND = Object.freeze({ tell: 1.15, beat: 0.8, hold: 0.7, times: 3, reach: 11, halfW: 1.1, damage: 0.8, rest: 2.3 });
export const WARDEN_DIAL = Object.freeze({ tell: 1.2, beat: 0.75, times: 4, step: Math.PI / 6, reach: 11, halfW: 1.1, damage: 0.8,
  lastTell: 0.9, hold: 0.9, radius: 3.6, lastDamage: 1.1, rest: 3.4 });
export const WARDEN_REWIND = Object.freeze({ tell: 1.2, go: 0.8, radius: 3.6, min: 5, heal: 0.04, posture: 70, caught: 2.6, rest: 1.2 });
/* 最初の手まで / 次の手まで(秒)。間は近づいて薙ぐ・歯車・投げ針・止刻 */
export const WARDEN_WAIT = Object.freeze({ 1: [1.6, 3.6], 2: [1.5, 2.8], 3: [1.5, 2.2] });
export const WARDEN_PHASE_HP = Object.freeze([0.65, 0.3]);
const MOVES = Object.freeze({ 1: ['hand'], 2: ['rewind', 'hand'], 3: ['dial', 'dial', 'rewind'] });
export const wardenNextMove = (phase, n) => { const m = MOVES[phase] || MOVES[1]; return m[n % m.length]; };

/* 隙: 手の後・薙いだ後・崩れている間 */
export const wardenOpen = (en) => !!(en.knockedDown || en.stunT > 0 || en.postAtkRecoveryT > 0 || (en.wardenMove && en.wardenMove.step === 'rest'));
export const wardenGuardMul = (en) => wardenOpen(en) ? 1.3 : 0.35;
export const wardenPostureMul = (en, { breaker = false, counter = false } = {}) => breaker || counter || wardenOpen(en) ? 1 : 0.4;
/* 段階を飛ばさない: 区切りを 1 だけ下回って止まる */
export function wardenHoldDamage(en, amount){
  const r = WARDEN_PHASE_HP[(en.phase || 1) - 1];
  return r ? Math.max(0, Math.min(amount, en.hp - (Math.ceil(en.hpMax * r) - 1))) : amount;
}

/* n 度目(1 から)の針の拍: 当たるまでの秒と、そのうち止まっている秒 */
export function wardenBeat(kind, n, phase){
  if(kind === 'dial') return n > WARDEN_DIAL.times ? { sec: WARDEN_DIAL.lastTell + WARDEN_DIAL.hold, hold: WARDEN_DIAL.hold } : { sec: n === 1 ? WARDEN_DIAL.tell : WARDEN_DIAL.beat, hold: 0 };
  const hold = phase >= 2 && n === WARDEN_HAND.times ? WARDEN_HAND.hold : 0;
  return { sec: (n === 1 ? WARDEN_HAND.tell : WARDEN_HAND.beat) + hold, hold };
}
/* 塗り・針の進み(0〜1)。止まる拍は、半分で hold 秒だけ止まる */
export function wardenFill(m){
  const run = m.dur - (m.hold || 0), e = m.dur - Math.max(0, m.t);
  return Math.max(0, Math.min(1, (e < run / 2 ? e : Math.max(run / 2, e - (m.hold || 0))) / run));
}
export const wardenHeld = (m) => !!m.hold && Math.abs(wardenFill(m) - 0.5) < 1e-9;
export const wardenDialYaw = (base, n, spin) => base + spin * WARDEN_DIAL.step * (n - 1);

/* 針(1 本 = 前だけ、2 本 = 前後)の下にいるか */
export function wardenHandHit(o, yaw, two, p){
  const s = Math.sin(yaw), c = Math.cos(yaw), dx = p.x - o.x, dz = p.z - o.z, along = dx * s + dz * c;
  return Math.abs(dx * c - dz * s) <= WARDEN_HAND.halfW && (two ? Math.abs(along) : along) <= WARDEN_HAND.reach && (two || along >= 0);
}

const ROOM = Object.freeze({ x0: -276, x1: -252, z0: 26, z1: 55 });
export const wardenInRoom = (p) => ({ x: Math.max(ROOM.x0, Math.min(ROOM.x1, p.x)), z: Math.max(ROOM.z0, Math.min(ROOM.z1, p.z)) });
/* 巻き戻る先: 覚えている足取りのうち一番遠い所。近すぎれば、相手から離れる向きへ延ばす(部屋の中) */
export function wardenRewindTo(at, trail, foe, fit = (p) => p){
  const d = (p) => Math.hypot(p.x - at.x, p.z - at.z);
  const far = (trail || []).reduce((a, b) => !a || d(b) > d(a) ? b : a, null);
  if(far && d(far) >= WARDEN_REWIND.min) return fit(far);
  const yaw = Math.atan2(at.x - foe.x, at.z - foe.z);
  let best = null;
  for(const a of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI]){
    const p = fit({ x: at.x + Math.sin(yaw + a) * 7, z: at.z + Math.cos(yaw + a) * 7 });
    if(d(p) >= WARDEN_REWIND.min) return p;
    if(!best || d(p) > d(best)) best = p;
  }
  return best;
}

/* 床の印 */
export function wardenMarks(m){
  if(!m || (m.step !== 'tell' && m.step !== 'go')) return [];
  if(m.kind === 'rewind'){
    const all = WARDEN_REWIND.tell + WARDEN_REWIND.go;
    return [{ kind: 'fan', x: m.to.x, z: m.to.z, reach: WARDEN_REWIND.radius, k: 1 - (m.step === 'tell' ? m.t + WARDEN_REWIND.go : m.t) / all, safe: true }];
  }
  if(m.step !== 'tell') return [];
  const k = wardenFill(m);
  if(m.last) return [{ kind: 'fan', x: m.at.x, z: m.at.z, reach: WARDEN_DIAL.radius, k }];
  return (m.kind === 'dial' ? [m.yaw, m.yaw + Math.PI] : [m.yaw]).map((yaw) => ({ kind: 'lane', x: m.from.x, z: m.from.z, yaw, reach: WARDEN_HAND.reach, halfW: WARDEN_HAND.halfW, k }));
}
