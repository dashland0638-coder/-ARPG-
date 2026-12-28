/* 決めの演出のカメラ(GXR-003-5、DEC-083)。state・three.js に依存しない。
   遊んでいる間の画(lockOn / field)へ「寄り・回り込み・見る点の移動」を足すだけで、別の画へは切り替えない。
   約束
     - カメラの基準の向き(state.camYaw)・ゲームの時間・当たり判定には書かない(移動の操作が狂わない)
     - 敵の床の印が出ている間は、回り込まず、寄りもごく浅い(予兆を隠さない)。演出の途中で印が出たら、すぐ戻す
     - 同じ演出は 2 回目から短い。設定「控えめ」では寄りだけ */
export const FINISH_SHOTS = Object.freeze({
  // push: 見る点へ寄る割合、swing: 回り込み(rad)、focus: 見る点を相手へ寄せる割合、sec: 長さ
  finish:   Object.freeze({ rank: 1, sec: 0.30, push: 0.07, swing: 0,    focus: 0 }),      // コンボの決め
  break:    Object.freeze({ rank: 2, sec: 0.55, push: 0.14, swing: 0,    focus: 0.15 }),   // 崩した
  phase:    Object.freeze({ rank: 3, sec: 1.60, push: 0.16, swing: 0,    focus: 0.45 }),   // ボスの段階が変わる
  ult:      Object.freeze({ rank: 4, sec: 0.80, push: 0.22, swing: 0.24, focus: 0.20 }),   // 必殺技
  execute:  Object.freeze({ rank: 5, sec: 0.80, push: 0.28, swing: 0.32, focus: 0.35 }),   // 処刑
  bossDown: Object.freeze({ rank: 6, sec: 1.50, push: 0.30, swing: 0.36, focus: 0.40 }),   // ボスを倒した
});
/* 足してよい画(遊んでいる間の画だけ。会話・場面を見せる画には足さない) */
export const FINISH_VIEWS = new Set(['lockOn', 'field']);
export const FINISH_IN = 0.25, FINISH_OUT = 0.35;      // 入りの秒数(短い演出は長さの 35%)と、終わりへ向けて戻す割合の秒数
export const FINISH_REPEAT = 0.7;                      // 2 回目からの長さ
export const FINISH_DANGER_PUSH = 0.05, FINISH_RELEASE = 0.2;   // 印が出たら、この秒数で戻しきる
export const FINISH_QUIET = 0.4;                       // 「控えめ」の寄りの強さ

export function makeFinish(){ return { kind: null, t: 0, sec: 0, side: 1, w: 0, calm: 0, x: 0, y: 0, z: 0, seen: {} }; }

/* 始める。いま出ている演出より軽いものは割り込まない。at: 見せる相手の位置、side: 回り込む向き(±1) */
export function startFinish(s, kind, at, side){
  const shot = FINISH_SHOTS[kind];
  if(!shot || (s.kind && FINISH_SHOTS[s.kind].rank > shot.rank)) return false;
  s.sec = shot.sec * (s.seen[kind] && kind !== 'bossDown' ? FINISH_REPEAT : 1);
  s.seen[kind] = true;
  s.kind = kind; s.t = 0; s.side = side < 0 ? -1 : 1;
  s.x = at.x; s.y = at.y; s.z = at.z;
  return true;
}
const ease = k => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/* 進める。danger: 床の印が出ているか。s.w = 今の強さ 0..1、s.calm = 控える割合 0..1 */
export function stepFinish(s, dt, danger){
  s.calm = Math.max(0, Math.min(1, s.calm + (danger ? dt : -dt) / FINISH_RELEASE));
  if(!s.kind) return s;
  s.t += dt;
  if(s.t >= s.sec){ s.kind = null; s.w = 0; return s; }
  const out = Math.min(FINISH_OUT, s.sec * 0.6);
  s.w = Math.min(ease(s.t / Math.min(FINISH_IN, s.sec * 0.35)), ease((s.sec - s.t) / out));
  return s;
}

/* 画に足す。pose は camera-director.js の入れ物。quiet: 設定「控えめ」 */
export function finishPose(pose, s, quiet){
  if(!s.kind || !FINISH_VIEWS.has(pose.key)) return pose;
  const shot = FINISH_SHOTS[s.kind], w = s.w;
  let push = shot.push * w * (quiet ? FINISH_QUIET : 1);
  push += (Math.min(push, FINISH_DANGER_PUSH) - push) * s.calm;
  const free = quiet ? 0 : 1 - s.calm, f = shot.focus * w * free, sw = shot.swing * w * s.side * free;
  // 見る点を相手の胸の高さへ寄せ、そのぶんカメラも平行に動かす
  const mx = (s.x - pose.lookX) * f, mz = (s.z - pose.lookZ) * f;
  pose.lookX += mx; pose.lookZ += mz; pose.x += mx; pose.z += mz;
  const dx = pose.x - pose.lookX, dy = pose.y - pose.lookY, dz = pose.z - pose.lookZ, c = Math.cos(sw), n = Math.sin(sw), k = 1 - push;
  pose.x = pose.lookX + (dx * c + dz * n) * k;
  pose.y = pose.lookY + dy * k * (1 - Math.abs(sw) * 0.45);   // 回り込む時は少し低く
  pose.z = pose.lookZ + (dz * c - dx * n) * k;
  return pose;
}
