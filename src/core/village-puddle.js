/* GXR-006-village §16: 水たまりに映るもの(判断だけ。描くのは render/village-puddle.js)。
   広場の水たまり: 近づくと昔の村人が水の中にだけ映り、踏むと消える。出撃ごとに一度だけ。
   当たり判定・通り道・敵・物語の進み方には関わらない。 */
export const PLAZA_PUDDLE = Object.freeze({ x: 5.6, z: 344.4, r: 2.7, squash: 0.74 });
export const PUDDLE_SEE = 11, PUDDLE_STEP = 2.1;      // 映り始める距離・踏んだと見なす距離
export const PUDDLE_IN_SEC = 1.6, PUDDLE_OUT_SEC = 1.1;

export function newPuddleState(){ return { phase: 'idle', k: 0 }; }
/* calm: 会話・演出・戦いの最中でない。戻り値 'step' = 今踏んだ(波紋を立てる) */
export function stepPuddle(st, dt, dist, calm){
  if(st.phase === 'gone') return null;
  if(st.phase === 'idle'){ if(calm && dist < PUDDLE_SEE && dist > PUDDLE_STEP) st.phase = 'in'; return null; }
  if(st.phase === 'out'){ st.k = Math.max(0, st.k - dt / PUDDLE_OUT_SEC); if(st.k === 0) st.phase = 'gone'; return null; }
  if(dist < PUDDLE_STEP){ st.phase = 'out'; return 'step'; }
  st.k = Math.min(1, st.k + dt / PUDDLE_IN_SEC);
  return null;
}
/* 夜明けの水たまり(戦いの跡)。最初の 1 つは、会話の時に立っている足元へ置く */
export const DAWN_PUDDLES = Object.freeze([
  { x: 0, z: 0, r: 2.6, squash: 0.7 },
  { x: -7, z: 509.5, r: 2.0, squash: 0.6 }, { x: 7.5, z: 512, r: 2.3, squash: 0.62 }, { x: -4.5, z: 517.5, r: 2.5, squash: 0.58 },
  { x: 5, z: 520.5, r: 2.0, squash: 0.6 }, { x: -11.5, z: 514, r: 1.7, squash: 0.66 }, { x: 0.5, z: 526, r: 2.6, squash: 0.55 },
]);
export function dawnPuddles(px, pz){ return DAWN_PUDDLES.map((p, i) => i ? p : { ...p, x: px, z: pz }); }
