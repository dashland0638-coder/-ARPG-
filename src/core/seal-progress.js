/* 封印の装置の「見せ方」の決まり(MCI-2)。three.js・state に依存しない */

export const ORB_SEC = 0.7;          // 倒した敵から装置まで光が飛ぶ時間
export const SEAL_OPEN_DELAY = 0.75; // 数がそろってから扉が開くまで(最後の光が届く時)
export const ARCH_ENTER_SEC = 1.5;

/* 装置の表。at は部屋の中の位置、face は正面の向き(z)。bowls は受け皿(master は「封の主」用) */
/* 地下奥の装置は階段の左の壁。封の主(黒衣の執事)の真後ろに置くと、アーチが短くて読めない */
export const SEAL_DEVICES = {
  manorHall: { room: 'mHall', at: [12, 2.62, -91.5], face: 1, note: '🕯️ 扉の上に、火の消えた皿が四つある',
    bowls: [{ u: -1.8, v: 0 }, { u: -0.6, v: 0 }, { u: 0.6, v: 0 }, { u: 1.8, v: 0 }] },
  manorDeep: { room: 'bDeep', at: [136, 2.45, 115.3], face: -1, note: '🩸 赤い筋が、あの執事から伸びている', noteNeedsMaster: true,
    bowls: [{ u: -1.5, v: 0 }, { u: 0, v: 0.55, master: true }, { u: 1.5, v: 0 }, { u: 0, v: -0.35 }] },
};

/* 倒した敵がどの受け皿に入るか。封の主は主の皿、ほかは左から。taken は埋まった皿の番号の集合 */
export function pickBowl(bowls, isMaster, taken){
  const free = i => !taken.has(i);
  if(isMaster){ const m = bowls.findIndex(b => b.master); if(m >= 0 && free(m)) return m; }
  let i = bowls.findIndex((b, k) => free(k) && !b.master);
  if(i < 0) i = bowls.findIndex((b, k) => free(k));
  return i;
}

/* 光の通り道。k = 0..1。上へふくらむ弧で、終わりほど速い */
export function orbPos(a, b, k){
  const q = Math.min(1, Math.max(0, k)), e = q * q * (3 - 2 * q), lift = 1.6 + Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.08;
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + Math.sin(e * Math.PI) * lift, a[2] + (b[2] - a[2]) * e];
}

/* 赤いアーチの濃さ。部屋に入った直後は強く、探索中は弱く、戦闘中はほぼ消す(頭上の印だけ残る) */
export function archAlpha({ inRoom, sinceEnter, fighting }){
  if(!inRoom) return 0;
  if(sinceEnter < ARCH_ENTER_SEC) return 0.85;
  return fighting ? 0.08 : 0.38;
}

/* HUD の進行数。増えた直後と、その部屋で終わっていない間だけ出す */
export function chipState({ inRoom, need, lit, sinceGain }){
  const show = need > 0 && ((inRoom && lit < need) || sinceGain < 2.5);
  return { show, strong: show && sinceGain < 1.2, text: `${lit} / ${need}` };
}
