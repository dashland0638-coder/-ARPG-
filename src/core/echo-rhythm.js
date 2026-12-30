/* 村の残響の戦いのリズム(GXR-002-7 の村の分、DEC-097)。state・three.js に依存しない。
   場に出る分身・泡沫・写し身の数は core/village-echo.js。ここはボス自身の手と、段階・隙の決まり。
     段階 1「映る」   … 沈んで、分身と同時に 3 つ立つ。足元の水が波立つのが本物。振る前に斬ると大きく崩れる
     段階 2「流れる」 … 映る手と、床の線を流れ抜ける手(2 回続く)が交互に来る
     段階 3「重なる」 … 3 か所を続けて叩き、長い隙を見せる。その間、同じ 3 か所を同じ順に残響がなぞる
   灯(魔法使いの観測の灯)があると、分身は立っていられず、本物だけが残る。 */

export const ECHO_MIRROR = Object.freeze({ sink: 0.55, tell: 1.7, mark: 0.8, reach: 5.0, damage: 1.1, rest: 1.4,
  lamp: 0.35, counterPosture: 70, counterRest: 1.8, depth: 4.4, room: 13 });
export const ECHO_FLOW = Object.freeze({ tell: 0.9, again: 0.6, sec: 0.34, halfW: 1.5, past: 4, min: 7, max: 13, damage: 1, times: 2, rest: 1.7 });
export const ECHO_CHAIN = Object.freeze({ tell: 0.95, again: 0.7, slide: 0.35, radius: 3.0, damage: 1, times: 3, rest: 3.4, echoFirst: 0.35, echoGap: 0.75 });
/* 最初の手まで / 次の手まで(秒)。間は近づいて薙ぐ */
export const ECHO_WAIT = Object.freeze({ 1: [1.6, 4.2], 2: [1.4, 3.0], 3: [1.4, 2.4] });
const MOVES = Object.freeze({ 1: ['mirror'], 2: ['flow', 'mirror'], 3: ['chain', 'chain', 'mirror'] });
export const echoNextMove = (phase, n) => { const m = MOVES[phase] || MOVES[1]; return m[n % m.length]; };

export const ECHO_HOME = Object.freeze({ x: 0, z: 517 });
const ROOM = Object.freeze({ x: 14, z0: 504, z1: 531 });
/* 水鏡の跡の中へ収める。村の外(訓練場)では使わない */
export const echoInRoom = (p) => ({ x: Math.max(-ROOM.x, Math.min(ROOM.x, p.x)), z: Math.max(ROOM.z0, Math.min(ROOM.z1, p.z)) });

/* 隙: 手の後・薙いだ後・崩れている間 */
export const echoOpen = (en) => !!(en.knockedDown || en.stunT > 0 || en.postAtkRecoveryT > 0 || (en.echoMove && en.echoMove.step === 'rest'));
/* 沈んでいる間は通らない */
export const echoHideMul = (en) => en.echoMove && en.echoMove.step === 'sink' ? 0 : echoOpen(en) ? 1.3 : 0.35;
export const echoPostureMul = (en, { breaker = false, counter = false } = {}) => breaker || counter || echoOpen(en) ? 1 : 0.4;
/* 段階を飛ばさない: 区切り(ratios = [2 へ, 3 へ])を 1 だけ下回って止まる */
export function echoHoldDamage(en, amount, ratios){
  const r = ratios[(en.phase || 1) - 1];
  return r ? Math.max(0, Math.min(amount, en.hp - (Math.ceil(en.hpMax * r) - 1))) : amount;
}

/* 流れ抜ける線: ボスからプレイヤーの先まで。部屋の外へは出ない */
export function echoFlowLine(from, to, inRoom){
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, L = Math.max(ECHO_FLOW.min, Math.min(ECHO_FLOW.max, d + ECHO_FLOW.past));
  const raw = { x: from.x + dx / d * L, z: from.z + dz / d * L }, end = inRoom ? echoInRoom(raw) : raw;
  return { x: from.x, z: from.z, ex: end.x, ez: end.z, yaw: Math.atan2(end.x - from.x, end.z - from.z), len: Math.hypot(end.x - from.x, end.z - from.z) };
}
export function echoOnLine(l, p){
  const s = Math.sin(l.yaw), c = Math.cos(l.yaw), dx = p.x - l.x, dz = p.z - l.z, along = dx * s + dz * c;
  return along > -0.5 && along < l.len && Math.abs(dx * c - dz * s) <= ECHO_FLOW.halfW;
}

/* 床の印。mirror は振る直前だけ(それまでは水の波で見分ける) */
export function echoMark(m){
  if(!m || m.step !== 'tell') return null;
  if(m.kind === 'mirror') return m.t > ECHO_MIRROR.mark ? null : { kind: 'fan', x: m.x, z: m.z, reach: ECHO_MIRROR.reach, k: 1 - m.t / ECHO_MIRROR.mark };
  if(m.kind === 'flow') return { kind: 'lane', x: m.line.x, z: m.line.z, yaw: m.line.yaw, reach: m.line.len, halfW: ECHO_FLOW.halfW, k: 1 - m.t / m.dur };
  return { kind: 'fan', x: m.x, z: m.z, reach: ECHO_CHAIN.radius, k: 1 - m.t / m.dur };
}
