/* 戦闘の構図(GXR-003-3 通常戦 / 003-4 大型・ボス、DEC-080)。
   「自分と、いま危ない相手の、頭と足元の両方」を、HUD を除いた見える枠に収める。
   state・three.js・シーンに依存しない純関数だけを置く(tests/unit/battle-framing.test.js)。

   ■ 収め方の順番
     1. 見る高さ(カメラの上下の向き)と、横への平行移動だけを変える。引かないので、人物が小さくならない。
        横は回さずにずらす ―― 移動はカメラの向きが基準なので、操作の対応が変わらない
     2. それで足りない分だけ引く(zoom。上限あり)
     3. 上限まで引いても入らない時は、自分を優先する(自分は画面の中央 60% から出さない)
   カメラの左右の向き(camYaw)はここでは決めない。turnCamToward が「回してよい速さ」だけを決める。

   ■ 座標
   相手はカメラの正面の向きに沿った前後 f と、カメラから見た高さ v で表す。画面の縦の位置は
   tan(atan2(v, f) - 上下の向き) / tan(縦の画角 / 2) で、左右の位置に関係なく正確に決まる。 */

export const HERO_H = 2.6;             // 主人公の背丈(core/foe-size.js の PLAYER_HEIGHT)
export const HERO_BAND = 0.6;          // 自分(体の中心)を留める範囲。画面の中央 60%
export const FIELD_ZOOM_MAX = 1.2;     // 通常戦で引く上限(倍)
export const BOSS_ZOOM_MAX = 1.3;
export const THREAT_RANGE = 14;        // 攻撃の最中の敵をここまで収める(m)
export const NEAR_RANGE = 8;           // 攻撃していない敵はここまで
export const FRAME_MAX = 4;            // 収める相手の数の上限。増えるたびに引かない

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 見える枠(画面の縦 -1..1、横 ±x)。topPx: 上の HUD が占める高さ(px) */
export function safeFrame(viewH, topPx, out){
  const r = out || {top: 0, bottom: 0, x: 0};
  const h = Math.max(1, viewH);
  r.top = clamp(1 - 2 * (Math.max(0, topPx) + 6) / h, 0.3, 0.96);
  r.bottom = -0.92; r.x = 0.92;
  return r;
}

/* ボスの画の置き場所。背の高い相手ほど低く・遠くから見る(見上げる向きに近づき、大きさが伝わる) */
export function bossRig(tall, out){
  const r = out || {dist: 0, height: 0}, k = clamp((tall || 0) - 2, 0, 5);
  r.dist = 6 + 0.28 * k; r.height = 8 - 0.22 * k;
  return r;
}

/* 点の並び pts = [{f, v0, v1, l}](f: 前後、v0/v1: 足元と頭の高さ、l: 左右。カメラから測る)を枠に収める上下の向きの範囲。
   先頭は必ず自分。返り値 {lo, hi}(rad、上が正)。lo > hi なら収まらない */
export function pitchRange(pts, tanHalf, frame, out, n = pts.length){
  const r = out || {lo: 0, hi: 0};
  const up = Math.atan(frame.top * tanHalf), down = Math.atan(frame.bottom * tanHalf);
  let lo = -Infinity, hi = Infinity;
  for(let i=0;i<n;i++){
    const p = pts[i], f = Math.max(0.5, p.f);
    lo = Math.max(lo, Math.atan2(p.v1, f) - up);
    hi = Math.min(hi, Math.atan2(p.v0, f) - down);
  }
  r.lo = lo; r.hi = hi;
  return r;
}

/* 上下の向きを選ぶ。base に一番近い、全部が収まる向き。収まらなければ真ん中で分け、自分の位置だけは守る */
const _range = {lo: 0, hi: 0};
export function choosePitch(pts, tanHalf, frame, base, n = pts.length){
  const r = pitchRange(pts, tanHalf, frame, _range, n);
  const want = r.lo <= r.hi ? clamp(base, r.lo, r.hi) : (r.lo + r.hi) / 2;
  const me = pts[0], mid = Math.atan2((me.v0 + me.v1) / 2, Math.max(0.5, me.f)), band = Math.atan(HERO_BAND * tanHalf);
  return clamp(want, mid - band, mid + band);
}

/* 点 p の高さ v の所で、画面の横 1.0 が何 m にあたるか(カメラの正面の深さに比例する) */
function halfWidth(p, v, tanHalf, aspect, pitch){
  const f = Math.max(0.5, p.f);
  return Math.max(0.2, Math.hypot(f, v) * Math.cos(Math.atan2(v, f) - pitch)) * tanHalf * aspect;
}
/* 横へ何 m ずらせば全部が入るか。0 に一番近い値。自分は中央 60% から出さない */
export function chooseSlide(pts, tanHalf, aspect, frame, pitch, n = pts.length){
  let lo = -Infinity, hi = Infinity;
  for(let i=1;i<n;i++){
    const p = pts[i], w = Math.min(halfWidth(p, p.v0, tanHalf, aspect, pitch), halfWidth(p, p.v1, tanHalf, aspect, pitch)) * frame.x;
    lo = Math.max(lo, p.l - w); hi = Math.min(hi, p.l + w);
  }
  const me = pts[0], band = HERO_BAND * Math.min(halfWidth(me, me.v0, tanHalf, aspect, pitch), halfWidth(me, me.v1, tanHalf, aspect, pitch));
  const want = lo <= hi ? clamp(0, lo, hi) : (lo + hi) / 2;
  return clamp(want, me.l - band, me.l + band);
}

/* 全部が枠に収まっているか(pitch は choosePitch、slide は chooseSlide の値) */
export function allInFrame(pts, tanHalf, aspect, frame, pitch, n = pts.length, slide = 0){
  for(let i=0;i<n;i++){
    const p = pts[i], f = Math.max(0.5, p.f);
    for(const v of [p.v0, p.v1]){
      const a = Math.atan2(v, f) - pitch, y = Math.tan(a) / tanHalf;
      if(Math.cos(a) <= 0 || y > frame.top + 1e-6 || y < frame.bottom - 1e-6) return false;
      if(Math.abs(p.l - slide) / (Math.hypot(f, v) * Math.cos(a) * tanHalf * aspect) > frame.x) return false;
    }
  }
  return true;
}

/* 何倍引けば収まるか(1..max)。foes = [{x, z, y, h}] は自分から見た位置(m)、
   yaw はカメラの向き、rig は {dist, height, lookY}。収まらなければ max(ただし、引いても入る相手が増えないなら引かない) */
const _pts = [];
const slot = i => _pts[i] || (_pts[i] = {f: 0, l: 0, v0: 0, v1: 0});
function layout(foes, n, yaw, dist, height){
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const me = slot(0); me.f = dist; me.l = 0; me.v0 = -height; me.v1 = HERO_H - height;
  for(let i=0;i<n;i++){
    const e = foes[i], p = slot(i + 1);
    p.f = dist + e.x * fx + e.z * fz; p.l = e.x * -fz + e.z * fx;
    p.v0 = (e.y || 0) - height; p.v1 = p.v0 + e.h;
  }
  return n + 1;
}
export function neededZoom(foes, n, yaw, rig, tanHalf, aspect, frame, max){
  if(!n) return 1;
  const STEPS = 6;
  for(let i=0;i<=STEPS;i++){
    const k = 1 + (max - 1) * i / STEPS, m = layout(foes, n, yaw, rig.dist * k, rig.height * k);
    const base = Math.atan2(rig.lookY - rig.height * k, rig.dist * k);
    const pitch = choosePitch(_pts, tanHalf, frame, base, m);
    if(allInFrame(_pts, tanHalf, aspect, frame, pitch, m, chooseSlide(_pts, tanHalf, aspect, frame, pitch, m))) return k;
  }
  return max;
}

/* 引く・戻すの追い付き方。危ない相手を入れるために素早く引き、一拍おいてからゆっくり戻す(寄ったり引いたりを繰り返さない)。
   s = {zoom, hold} を書き換えて返す */
export const ZOOM_OUT_RATE = 4.0, ZOOM_IN_RATE = 0.9, ZOOM_HOLD = 0.9, ZOOM_DEADBAND = 0.03;
export function stepZoom(s, want, dt){
  if(!(dt > 0)) return s;
  if(want > s.zoom + ZOOM_DEADBAND){ s.hold = ZOOM_HOLD; s.zoom += (want - s.zoom) * (1 - Math.exp(-ZOOM_OUT_RATE * dt)); }
  else if(want >= s.zoom - ZOOM_DEADBAND) s.hold = Math.max(s.hold, ZOOM_HOLD * 0.5);
  else if((s.hold -= dt) <= 0) s.zoom += (want - s.zoom) * (1 - Math.exp(-ZOOM_IN_RATE * dt));
  return s;
}

/* 上下の向きの追い付き方(rad)。速さに上限があるので、画が急に縦へ流れない */
export const PITCH_RATE = 5.0, PITCH_MAX_SPEED = 0.7;
export function stepPitch(cur, want, dt){
  if(!(dt > 0)) return cur;
  return cur + clamp((want - cur) * (1 - Math.exp(-PITCH_RATE * dt)), -PITCH_MAX_SPEED * dt, PITCH_MAX_SPEED * dt);
}

/* 横のずれの追い付き方(m) */
export const SLIDE_RATE = 4.0, SLIDE_MAX_SPEED = 5;
export function stepSlide(cur, want, dt){
  if(!(dt > 0)) return cur;
  return cur + clamp((want - cur) * (1 - Math.exp(-SLIDE_RATE * dt)), -SLIDE_MAX_SPEED * dt, SLIDE_MAX_SPEED * dt);
}

/* 横へずらしても入らない、攻撃の最中の敵がいる側(+1 = 画面の右、-1 = 左、0 = 全部入っている)。
   縦画面は横が狭いので、真横の遠くから来る攻撃はずらすだけでは入らない。その時だけ、向きをゆっくり回して入れる */
export function sideToTurn(pts, tanHalf, aspect, frame, pitch, slide, hot, n = pts.length){
  let side = 0, worst = frame.x;
  for(let i=1;i<n;i++){
    if(!hot[i-1]) continue;
    const p = pts[i], x = (p.l - slide) / Math.min(halfWidth(p, p.v0, tanHalf, aspect, pitch), halfWidth(p, p.v1, tanHalf, aspect, pitch));
    if(Math.abs(x) > worst){ worst = Math.abs(x); side = Math.sign(x); }
  }
  return side;
}

/* 左右の向きを自動で回す時の上限(rad/秒)。通常戦は毎秒 60 度、ボスの追尾は 100 度。
   dead: 目標とのずれがこれより小さい間は回さない(相手が小さく動くたびに画が揺れない) */
export const TURN_MAX_FIELD = Math.PI / 3, TURN_MAX_BOSS = Math.PI * 100 / 180, TURN_DEAD_BOSS = 0.14;
export function turnCamToward(cur, want, alpha, maxSpeed, dt, dead = 0){
  let d = ((want - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if(Math.abs(d) <= dead) return cur;
  d -= Math.sign(d) * dead;
  return cur + clamp(d * alpha, -maxSpeed * dt, maxSpeed * dt);
}
