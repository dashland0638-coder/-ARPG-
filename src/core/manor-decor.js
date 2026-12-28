/* GXR-005-1: 森の洋館の飾りの配置(見た目だけ。THREE・state に依存しない純関数)。

   ■ 何を語るか
   館の奥へ行くほど「整いすぎていく」。order(0 = 荒れている、1 = 乱れが無い)を部屋ごとに持ち、
   額の傾き・敷物の歪みと擦り切れ・蜘蛛の巣・燭台の欠けを order から決める。
     玄関・食堂・厨房 = 暮らしの途中で止まった乱れ → 二階 → 地下 → 主の間 = 額も燭台も一分の狂いも無い

   ■ 守ること
   ・当たり判定は足さない・変えない。床に立つ物は置かず、壁の面から MAX_OUT 以内の飾りと、床に敷く平たい物だけ
   ・開口(gaps)の前には何も掛けない
   ・窓に灯りは点けない(前庭の「窓はどれも暗い」)。入るのは月の光だけ
   ・戦う部屋(arena)は床の中央を明るく、縁を暗くして「開けた所」と分かるようにする。歩く部屋は縁を深く落とす */
import { pilasterStations, manorRoomHeight, MANOR_WALL_T } from './manor-architecture.js';

export const MANOR_DECOR_MAX_OUT = 0.32;      // 壁の面から部屋の側へ出てよい量(高さ 2m より下)
export const MANOR_FLOOR_Y = 0.08;            // 床の高さ(03 mansionFloor)
export const MANOR_OVERLAY_Y = 0.112;         // 床の明暗。敵の攻撃の印(0.12 以上)より必ず下

/* walls: 辺ごとに、柱の間へ順に掛ける物の並び(繰り返す)。'-' は空ける。
   rug: 床の敷物 [{x0,x1,z0,z1,kind}]。arena: 戦う部屋。order: 整い方 */
export const MANOR_DECOR = Object.freeze({
  mEntry:  { order: 0.10, walls: { W: ['sconce'], E: ['sconce'] }, rug: [{ x0: -2, x1: 2, z0: -48, z1: -40.6, kind: 'runner' }] },
  mFoyer:  { order: 0.12, walls: { S: ['portrait', 'sconce', 'portrait'], N: ['sconce', 'tapestry'], W: ['portrait', 'sconce'], E: ['portrait', 'sconce'] },
             rug: [{ x0: -2, x1: 2, z0: -66, z1: -48, kind: 'runner' }, { x0: -8, x1: 8, z0: -61, z1: -52, kind: 'carpet' }] },
  mDining: { order: 0.15, walls: { W: ['window', 'sconce'], N: ['portrait', 'sconce'], S: ['shelfware', 'portrait'] },
             rug: [{ x0: -28, x1: -19, z0: -60, z1: -54, kind: 'carpet' }] },
  mKitchen:{ order: 0.10, walls: { E: ['window', 'shelfware'], N: ['shelfware', 'hooks'], S: ['shelfware'] }, rug: [] },
  mCor1:   { order: 0.20, walls: { W: ['portrait'], E: ['portrait'] }, rug: [{ x0: -1.4, x1: 1.4, z0: -74, z1: -66, kind: 'runner' }] },
  mHall:   { order: 0.30, arena: true, walls: { W: ['window', 'sconce'], E: ['window', 'sconce'], N: ['tapestry', 'sconce'], S: ['sconce', 'tapestry'] },
             rug: [{ x0: -10, x1: 10, z0: -89, z1: -77, kind: 'carpet' }] },
  mStair:  { order: 0.30, walls: { E: ['sconce'], W: ['sconce'] }, rug: [{ x0: 10, x1: 14, z0: -96, z1: -92, kind: 'runner' }] },
  uLand:   { order: 0.40, walls: { E: ['sconce'], W: ['portrait'], S: ['window'] }, rug: [{ x0: 73, x1: 81, z0: -94, z1: -88, kind: 'carpet' }] },
  uCor:    { order: 0.45, walls: { W: ['portrait', 'sconce'], E: ['sconce', 'portrait'] }, rug: [{ x0: 75.4, x1: 78.6, z0: -86, z1: -41, kind: 'runner' }] },
  uGuest:  { order: 0.40, walls: { E: ['window'], N: ['portrait', 'sconce'], S: ['sconce', 'portrait'] }, rug: [{ x0: 89, x1: 97, z0: -78, z1: -72, kind: 'carpet' }] },
  uStudy:  { order: 0.40, walls: { S: ['portrait', 'window'], N: ['sconce'] }, rug: [{ x0: 55, x1: 66, z0: -66, z1: -58, kind: 'carpet' }] },
  uArch:   { order: 0.40, walls: { N: ['sconce'], E: ['shelfware'] }, rug: [] },
  uWork:   { order: 0.20, walls: { E: ['hooks'], N: ['window', 'hooks'], W: ['shelfware'] }, rug: [] },
  sLand:   { order: 0.35, walls: { W: ['sconce'], E: ['hooks'], S: ['window'] }, rug: [] },
  sCor:    { order: 0.35, walls: { W: ['sconce'], E: ['sconce'] }, rug: [] },
  sQuart:  { order: 0.40, arena: true, walls: { W: ['window', 'hooks'], E: ['sconce', 'hooks'], N: ['shelfware', 'sconce'], S: ['hooks', 'shelfware'] }, rug: [] },
  sDown:   { order: 0.45, walls: { W: ['sconce'], E: ['sconce'] }, rug: [] },
  bCellar: { order: 0.60, walls: { E: ['bracket', '-'], S: ['bracket', 'chain'], N: ['chain'] }, rug: [] },
  bWine:   { order: 0.60, walls: { W: ['bracket'] }, rug: [] },
  bCor:    { order: 0.65, walls: { W: ['bracket'], E: ['bracket'] }, rug: [] },
  bStore:  { order: 0.75, walls: { W: ['rack'], N: ['rack', 'bracket'], S: ['bracket', 'rack'], E: ['rack'] }, rug: [] },
  bChapel: { order: 0.80, walls: { N: ['bracket'], S: ['bracket'], E: ['tapestry'] }, rug: [{ x0: 156.6, x1: 165, z0: 82, z1: 84, kind: 'runner' }] },
  bDeep:   { order: 0.85, arena: true, walls: { W: ['chain', 'bracket'], E: ['chain', 'bracket'], N: ['bracket', 'tapestry'], S: ['bracket', 'chain'] }, rug: [] },
  bAnte:   { order: 1.00, walls: { W: ['banner', 'candles'], E: ['banner', 'candles'], S: ['candles'], N: ['banner'] },
             rug: [{ x0: 77.5, x1: 82.5, z0: 134, z1: 146, kind: 'royal' }] },
  bLord:   { order: 1.00, arena: true, walls: { W: ['candles', 'banner'], E: ['candles', 'banner'], N: ['banner', 'candles'], S: ['candles', 'portrait'] },
             rug: [{ x0: 77.5, x1: 82.5, z0: 146, z1: 174, kind: 'royal' }] },
  /* 異常空間は前半の部屋の写し。並びを同じにして「知っている部屋」に見せ、整い方だけを変える(額が一つも傾いていない) */
  xFoyer:  { order: 1.00, walls: { S: ['portrait', 'sconce', 'portrait'], N: ['sconce', 'tapestry'], W: ['portrait', 'sconce'], E: ['portrait', 'sconce'] },
             rug: [{ x0: 133, x1: 137, z0: -14, z1: 4, kind: 'runner' }, { x0: 127, x1: 143, z0: -9, z1: 0, kind: 'carpet' }] },
  xCor:    { order: 1.00, walls: { W: ['portrait'], E: ['portrait'] }, rug: [{ x0: 133.4, x1: 136.6, z0: 4, z1: 16, kind: 'runner' }] },
  xHall:   { order: 1.00, arena: true, walls: { W: ['tapestry', 'sconce'], E: ['tapestry', 'sconce'], N: ['tapestry', 'sconce'], S: ['sconce', 'tapestry'] },
             rug: [{ x0: 126, x1: 146, z0: 19, z1: 31, kind: 'carpet' }] },
});

/* 決まった並びの乱数(毎回同じ館になる) */
export function decorRng(seed){
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function seedOf(id){ let h = 2166136261; for(let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; }

/* 辺ごとの、開口を抜いた壁の区間。返り値の u は辺に沿う座標 */
export function wallSpans(room, side){
  const alongX = side === 'N' || side === 'S';
  const lo = alongX ? room.x0 : room.z0, hi = alongX ? room.x1 : room.z1, gap = room.gaps && room.gaps[side];
  if(gap === 'full') return [];
  return (gap ? [[lo, gap[0]], [gap[1], hi]] : [[lo, hi]]).filter(([a, b]) => b - a > 0.01);
}

/* 幅(柱の間に収まる大きさ)と高さ */
const ITEM_W = { portrait: 1.3, window: 1.8, sconce: 0.5, tapestry: 2.0, banner: 1.5, shelfware: 2.2, hooks: 1.8, bracket: 0.5, chain: 0.6, rack: 2.6, candles: 0.9 };

/* 1 部屋の壁の飾り。{kind, x, z, nx, nz(部屋の内側を向く), w, h(部屋の高さ), tilt, lit} の配列 */
export function manorWallDecor(room, blockers){
  const spec = MANOR_DECOR[room.id];
  if(!spec) return [];
  const rnd = decorRng(seedOf(room.id)), h = manorRoomHeight(room), out = [], T = MANOR_WALL_T / 2;
  for(const side of ['N', 'S', 'W', 'E']){
    const list = spec.walls[side];
    if(!list || !list.length) continue;
    const alongX = side === 'N' || side === 'S';
    let n = 0;
    for(const [a, b] of wallSpans(room, side)){
      const st = pilasterStations(a, b);
      for(let i = 0; i < st.length - 1; i++){
        const kind = list[n++ % list.length], u = (st[i] + st[i + 1]) / 2, bay = st[i + 1] - st[i] - 0.5;
        const r1 = rnd(), r2 = rnd();                    // 飾りの有無に関わらず同じだけ引く(並びを変えても他が動かない)
        if(kind === '-' || !ITEM_W[kind]) continue;
        const w = Math.min(ITEM_W[kind], bay);
        if(w < ITEM_W[kind] * 0.7) continue;             // 狭い所へ押し込まない
        const p = side === 'N' ? { x: u, z: room.z1 - T, nx: 0, nz: -1 } : side === 'S' ? { x: u, z: room.z0 + T, nx: 0, nz: 1 }
          : side === 'W' ? { x: room.x0 + T, z: u, nx: 1, nz: 0 } : { x: room.x1 - T, z: u, nx: -1, nz: 0 };
        /* 壁ぎわの棚・什器と重なる所には掛けない */
        if((blockers || []).some(q => p.x + (alongX ? w / 2 : 0.7) > q.minX && p.x - (alongX ? w / 2 : 0.7) < q.maxX
          && p.z + (alongX ? 0.7 : w / 2) > q.minZ && p.z - (alongX ? 0.7 : w / 2) < q.maxZ)) continue;
        out.push(Object.assign(p, { kind, side, w, h, tilt: (r1 - 0.5) * 0.34 * (1 - spec.order), lit: r2 < 0.45 + spec.order * 0.6 }));
      }
    }
  }
  return out;
}

/* 館の物(壁の飾りと敷物)が館の決まりを守っているか(テスト用) */
export function decorProblems(rooms){
  const bad = [];
  for(const r of rooms){
    const spec = MANOR_DECOR[r.id];
    if(!spec){ bad.push(r.id + ': 飾りの行が無い'); continue; }
    for(const d of manorWallDecor(r)){
      const g = r.gaps[d.side], u = d.nx === 0 ? d.x : d.z;
      if(Array.isArray(g) && u + d.w / 2 > g[0] && u - d.w / 2 < g[1]) bad.push(r.id + ': ' + d.kind + ' が開口に掛かる');
    }
    for(const q of spec.rug || [])
      if(q.x0 < r.x0 - 0.01 || q.x1 > r.x1 + 0.01 || q.z0 < r.z0 - 0.01 || q.z1 > r.z1 + 0.01) bad.push(r.id + ': 敷物が部屋の外へ出る');
  }
  return bad;
}
