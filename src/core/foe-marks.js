/* 敵の攻撃の床の印(GXR-004-1)。state・three.js に依存しない。
   約束は 1 つ: 外の枠 = 当たる範囲、塗りが枠へ届いた瞬間 = 当たる時刻。
     fan   円・扇。塗りは中心(inner があればそこ)から外の縁へ広がる
     lane  直線。塗りは根元から先へ閉じる。round = 先が丸い(体ごと突っ込む攻撃。体の当たる半径のぶん)
   飛んでくる弾を撃つ攻撃には出さない(弾そのものが見える)。例外は砲台・石像(動かずに撃つ)だけ
   範囲と時刻は、敵の AI が判定に使っている値と残り時間から作る。ここから AI・判定へは何も書かない */
import { echoMark } from './echo-rhythm.js';
import { wardenMarks } from './tower-warden.js';
import { meleeAttackPlan } from './enemy-profiles.js';
import { chargeHitRadius, GUARD_BREAK_TELEGRAPH_SEC } from './guardian-break.js';
import { lordAttackPlan, LORD_ECHO, LORD_ECHO_DELAY_SEC } from './mansion-enemies.js';
import { captainAttackPlan } from './ghostship-captain.js';
import { TIME_ECHO } from './sea-clock-foes.js';
import { bossMeleeHitRadius } from './dusk-enemies.js';

export const MARK_COLOR = 0xff3a1c;       // 当たると痛い
export const MARK_HOLD_COLOR = 0xb98aff;  // 痛くないが動けなくなる(止刻)
export const MARK_WAIT_COLOR = 0x7fe6ff;  // 痛くない。先回りして待つ所(止刻の残響の巻き戻る先)

/* 判定側(07-ai-combat.js)と同じ値。変える時は両方(tests/unit/foe-marks.test.js が突き合わせる) */
export const CHARGE_DASH = Object.freeze({ speed: 11, sec: 0.4, hitR: 1.15 });
export const JUMP_HIT_R = 2.2;
export const GHOST_LUNGE = Object.freeze({ tell: 0.35, speed: 9, sec: 0.3, hitR: 1.1 });
export const LEAP = Object.freeze({ sec: 0.75, r: 5.0 });
export const GUARD_BURST = Object.freeze({ sec: 2.6, r: 7.0 });
export const ERUPT_REST_SEC = 0.55, ERUPT_PAD = 0.4, ARC_REST_SEC = 0.4;
export const STOP_TIME = Object.freeze({ sec: 1.1, r: 3.2 });
export const TOWER_ECHO = Object.freeze({ sec: 1.0, r: 3.0 });
export const GRAB = Object.freeze({ sec: 0.6, reach: 15 });
const SHOT_LANE = Object.freeze({ len: 9, halfW: 0.28 });

const at01 = k => (Number.isFinite(k) ? Math.max(0, Math.min(1, k)) : 1);
const left = (t, sec) => at01(1 - Math.max(0, t || 0) / Math.max(0.001, sec));
const yawOf = d => Math.atan2(d.x, d.z);
const disc = (x, z, reach, k, extra) => Object.assign({ kind: 'fan', x, z, yaw: 0, reach, inner: 0, half: Math.PI, k, color: MARK_COLOR }, extra);
const lane = (x, z, yaw, reach, halfW, k, extra) => Object.assign({ kind: 'lane', x, z, yaw, reach, halfW, round: false, k, color: MARK_COLOR }, extra);

/* いまこの敵が出している印(0 個以上)を out へ足す。target = プレイヤーの位置 */
export function foeMarksFor(en, target, out){
  if(!en || en.dead || en.offFloor || en.dormant || !en.group) return out;
  const P = en.group.position;
  // 残像は本体のダウン中も弾けるので、下の「止まっている」より先
  if(en.towerEcho) out.push(disc(en.towerEcho.x, en.towerEcho.z, TOWER_ECHO.r, left(en.towerEcho.t, TOWER_ECHO.sec)));
  if(en.knockedDown) return out;
  const toYou = Math.atan2(target.x - P.x, target.z - P.z);

  if(en.wardenMove){   // 止刻の残響の手(core/tower-warden.js)
    for(const w of wardenMarks(en.wardenMove)) out.push(w.kind === 'lane' ? lane(w.x, w.z, w.yaw, w.reach, w.halfW, at01(w.k)) : disc(w.x, w.z, w.reach, at01(w.k), w.safe ? { color: MARK_WAIT_COLOR } : null));
    return out;
  }
  if(en.special){
    const s = en.special, t = en.specialT;
    if(s === 'leap' && en.leapTo) out.push(disc(en.leapTo.x, en.leapTo.z, LEAP.r, left(t, LEAP.sec)));
    else if(s === 'guard') out.push(disc(P.x, P.z, GUARD_BURST.r, left(t, GUARD_BURST.sec)));
    else if(s === 'arc' && !en.arcFired) out.push(disc(P.x, P.z, en.arcR, left(t - ARC_REST_SEC, en.arcWind), { yaw: en.arcFacing, half: en.arcHalf }));
    else if(s === 'erupt' && !en.eruptFired) for(const e of en.eruptSpots || []) out.push(disc(e.x, e.z, en.eruptR + ERUPT_PAD, left(t - ERUPT_REST_SEC, en.eruptWind)));
    else if(s === 'stopTime' && en.stopAt) out.push(disc(en.stopAt.x, en.stopAt.z, STOP_TIME.r, left(t, STOP_TIME.sec), { color: MARK_HOLD_COLOR }));
    else if(s === 'grab' && en.grabPhase === 'lash') out.push(lane(P.x, P.z, toYou, Math.min(GRAB.reach, Math.hypot(target.x - P.x, target.z - P.z) + 0.6), 0.5, left(t, GRAB.sec)));
    return out;
  }
  // 館の主: 杖の後に遅れて来る影の一撃(段階 3)。杖の印と入れ替わりに出る
  if(en.lordEchoT > 0 && en.lordEchoDir) out.push(disc(P.x, P.z, LORD_ECHO.reach, left(en.lordEchoT, LORD_ECHO_DELAY_SEC), { yaw: yawOf(en.lordEchoDir), half: LORD_ECHO.halfAngle }));
  if(en.lordState === 'windup'){
    const p = lordAttackPlan(en.lordAttack), k = left(en.lordT, p.telegraph), yaw = yawOf(en.lordFacing);
    if(p.dash) out.push(lane(P.x, P.z, yaw, p.dashSpeed * p.active + p.hitRadius, p.hitRadius, k, { round: true }));
    else if(!p.projectile) out.push(disc(P.x, P.z, p.reach, k, { yaw, half: p.halfAngle }));
    return out;
  }
  if(en.capState === 'windup'){
    const p = captainAttackPlan(en.capAttack);
    if(!p) return out;
    const k = left(en.capT, p.telegraph), yaw = yawOf(en.capFacing);
    if(p.length) out.push(lane(P.x, P.z, yaw, p.length, p.halfWidth, k));
    else if(p.halfAngle) out.push(disc(P.x, P.z, p.reach || p.outerR, k, { yaw, half: p.halfAngle, inner: p.innerR || 0 }));
    return out;
  }
  // 村の残響(duskEcho)は水鏡の分身と見分けられない決まりの足元の輪を持つ(core/vfx-profiles.js villageRingTier)。別の印を足さない
  if(en.isBoss){
    const e = echoMark(en.echoMove);   // 村の残響の手(core/echo-rhythm.js)
    if(e) out.push(e.kind === 'lane' ? lane(e.x, e.z, e.yaw, e.reach, e.halfW, at01(e.k)) : disc(e.x, e.z, e.reach, at01(e.k)));
    if(en.atkWindup && en.atkWindupDur && en.key !== 'duskEcho') out.push(disc(P.x, P.z, bossMeleeHitRadius(en.atkReach), left(en.atkWindupT, en.atkWindupDur)));
    return out;
  }
  if(en.visLevel && en.visLevel !== 'visible') return out;   // 壁の向こうの敵は教えない

  if(en.chargeState === 'telegraph' && en.chargeDir){
    const C = en.dashPlan || CHARGE_DASH, r = chargeHitRadius(en, C.hitR);   // dashPlan = 高原の大角の長い突進(core/bighorn.js)
    if(en.hornLeap) out.push(disc(en.hornLeap.x, en.hornLeap.z, en.hornLeap.r, left(en.chargeT + en.hornLeap.sec, en.chargeTelegraphDur + en.hornLeap.sec)));
    else out.push(lane(P.x, P.z, yawOf(en.chargeDir), C.speed * C.sec + r, r, left(en.chargeT, en.chargeTelegraphDur || 0.65), { round: true }));
  } else if(en.chargeState === 'dash' && en.hornLeap){
    out.push(disc(en.hornLeap.x, en.hornLeap.z, en.hornLeap.r, left(en.chargeT, en.chargeTelegraphDur + en.hornLeap.sec)));
  } else if(en.servantState === 'windup' && en.servantFacing){
    const p = meleeAttackPlan(en.meleeKind || 'servant', en.servantAttack, en.butlerPhase || 1);
    out.push(disc(P.x, P.z, p.telegraphReach || p.reach, left(en.servantT, en.guardBreak ? GUARD_BREAK_TELEGRAPH_SEC : p.telegraph),
      { yaw: yawOf(en.servantFacing), half: Math.min(Math.PI, p.halfAngle) }));
  } else if(en.jumpState === 'air' && en.jumpDir){
    const go = en.jumpSpeed * Math.max(0, en.jumpT);
    out.push(disc(P.x + en.jumpDir.x * go, P.z + en.jumpDir.z * go, JUMP_HIT_R, left(en.jumpT, en.jumpDur)));
  } else if(en.ghostState === 'phaseIn'){
    const G = GHOST_LUNGE;
    out.push(lane(P.x, P.z, toYou, G.speed * G.sec + G.hitR, G.hitR, left(en.ghostT, G.tell), { round: true }));
  } else if(en.foeLash && (en.abyssState === 'lashTell' || en.echoState === 'slashTell')){   // 深海の異形の触手・時間の残響の一太刀(16 の foeShowLash)
    const L = en.foeLash;
    out.push(disc(P.x, P.z, L.reach, left(en.abyssState ? en.abyssT : en.echoT, L.telegraph || TIME_ECHO.slash.telegraph), { yaw: en.abyssState ? en.abyssFacing : en.echoFacing, half: L.halfAngle }));
  } else if(en.fireCharging && en.turret){
    if(!(en.markShotDur >= en.fireChargeT)) en.markShotDur = en.fireChargeT;   // 溜めの長さは型ごとに違う。始まりの残り時間を控える
    out.push(lane(P.x, P.z, toYou, SHOT_LANE.len, SHOT_LANE.halfW, left(en.fireChargeT, en.markShotDur)));
  } else if(en.markShotDur) en.markShotDur = 0;
  return out;
}

/* 点(x, z)が印の中か。1 = 塗りの届いた所、0 = 枠の中、-1 = 外。描画(render/foe-mark.js)と同じ形の決まり。検査用 */
export function foeMarkAt(m, x, z){
  const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw);
  const side = dx * c - dz * s, ahead = dx * s + dz * c;
  if(m.kind === 'lane'){
    const body = m.round ? m.reach - m.halfW : m.reach;
    const inside = m.round && ahead > body ? Math.hypot(side, ahead - body) < m.halfW : Math.abs(side) < m.halfW && ahead > 0 && ahead <= body;
    return !inside ? -1 : ahead <= m.reach * m.k ? 1 : 0;
  }
  const r = Math.hypot(side, ahead);
  if(r > m.reach || r < m.inner || Math.abs(Math.atan2(side, ahead)) > m.half) return -1;
  return r <= m.inner + (m.reach - m.inner) * m.k ? 1 : 0;
}
