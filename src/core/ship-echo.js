/* GXR-009-1: 幽霊船のループの幻影(見た目だけ)の台本。描くのは legacy/parts/30-ship-echo.js。

   船は二人を「数」に入れ、少しずつ写しを作っていく:
     兆し     足を止めても、足音がもう一、二歩だけ続く(往路から)
     反対側   船員室……? で、支援と同じ姿が向こう側に立っている。隣にも本物がいる
     ずれ     食堂……?・船底……? では、半拍遅れて同じように動く
     入れ替わり ループの直後だけ、向こうに立つのは自分の姿
     景色     同じ部屋へ戻るたびに、灯が一つ増え、椅子の向きが変わる
   ここは進行を読むだけで、書かない。幻影が居ても居なくても、敵・扉・会話・保存は同じ */
import { gsRoomById } from './ghostship-map.js';

export const ECHO_LAG = 0.5;       // 半拍(秒)
export const ECHO_SELF_SEC = 4.5;  // 自分の姿が見えている長さ(秒)
/* 立つ所。x・z は元の人から離れる幅(m)、show より離れている時だけ現れ、near より近づくと霧になる。
   横画面は横の反対側(右端のボタンに隠れない幅)。縦画面は横幅が狭いので、画面の奥側へずらす */
export const ECHO_PLACE = { wide: { x: 6.2, z: 0, show: 5.4, near: 3.8 }, tall: { x: 3.2, z: 5.5, show: 4.4, near: 3.2 } };
const INSET = 1.7;

/* いまの部屋で、向こう側に立つ物。null = 居ない。ready = その部屋の最初の会話が済んだか */
export function shipEchoScene({ phase, loopDone, roomId, ready }){
  if(phase !== 'post' || !ready) return null;
  if(roomId === 'xQuarters') return { who: 'ally', move: 'stand' };
  if(roomId === 'xMess') return { who: 'ally', move: 'lag' };
  if(roomId === 'xBilge') return loopDone ? { who: 'self', move: 'lag' } : { who: 'ally', move: 'lag' };
  return null;
}

/* 部屋の中心線をはさんだ反対側(左右)。壁からは離す */
export function echoMirror(roomId, x, z, place = ECHO_PLACE.wide){
  const r = gsRoomById(roomId); if(!r) return null;
  const c = (v, a, b) => Math.max(a + INSET, Math.min(b - INSET, v));
  const far = r.x0 + r.x1 - x - x;   // 反対側までの幅
  return { x: c(x + Math.max(-place.x, Math.min(place.x, far)), r.x0, r.x1), z: c(z + place.z, r.z0, r.z1) };
}

/* 半拍前の位置。track = [{t, x, z, yaw}](古い順)。古い物は捨てる */
export function echoTrack(track, now, p){
  track.push({ t: now, x: p.x, z: p.z, yaw: p.yaw });
  while(track.length > 2 && track[1].t <= now - ECHO_LAG) track.shift();
  return track[0];
}

/* 足音の兆し。歩いた長さを数え、止まった後に続く歩数(0〜2)を返す */
export const ECHO_STEP_GAP = 0.42;
export function trailingSteps(walkedSec){ return walkedSec < 1.1 ? 0 : walkedSec < 2.6 ? 1 : 2; }
export const OMEN_ROOMS = ['gsQuarters', 'gsMess', 'gsCorridor', 'gsNav', 'xQuarters', 'xMess', 'xCorridor', 'xBilge'];

/* 戻るたびに変わる景色。visit = その部屋に入った回数(1 から)。壁際に置く、当たりの無い小物 */
export const ECHO_LAMPS_MAX = 4;
const NOOK = { xQuarters: [-36.9, 70.6], xMess: [-14.9, 61.2], xBilge: [9.2, 44.2] };
export const echoNooks = () => Object.keys(NOOK);
export function echoScenery(roomId, visit){
  const n = NOOK[roomId]; if(!n) return null;
  const v = Math.max(1, visit | 0), lamps = [];
  for(let i = 0; i < Math.min(ECHO_LAMPS_MAX, v + 1); i++) lamps.push({ x: n[0], z: n[1] + i * 0.62 });
  return { lamps, stool: { x: n[0] + 0.15, z: n[1] - 0.95, yaw: (v - 1) * Math.PI / 2 } };   // 1 回目は壁向き
}
