/* GXR-005-2: 宵待ちの村の飾りの「どこに・何を」。形は render/village-decor.js、当たり判定はここには無い。

   景色で伝えること: この村は水を避けるようになった。
     ・窓: 村の入口では開いている → 水門に近づくほど、閉じる → 板で塞ぐ、が増える
     ・轍: 広場まで来た荷車は、閂の門の手前で引き返している
     ・広場: 市の屋台が立っていた跡だけが残る
     ・網: 干したまま。岸の柵の外に立つので、歩ける床には何も増えない
   state・three.js に依存しない(ARCHITECTURE.md の core/ の作法)。 */
import { DUSK_ROOMS } from './dusk-village-map.js';
import { DUSK_NIGHT_LAMP_PLAN } from './dusk-night-lights.js';

/* ---- 岸の柵 ----
   当たり判定の壁(ROOMS の表の辺から開口を引いたもの)と同じ線の上に描く。
   隣り合う部屋は同じ線を 2 度持つので、重なりを 1 本にまとめる(面の重なりのちらつきと無駄な描画を無くす) */
export function railSegments(rooms = DUSK_ROOMS){
  const out = [];
  for(const r of rooms){
    const sides = [['N', r.z1, r.x0, r.x1, false], ['S', r.z0, r.x0, r.x1, false], ['W', r.x0, r.z0, r.z1, true], ['E', r.x1, r.z0, r.z1, true]];
    for(const [side, at, lo, hi, vertical] of sides){
      const g = r.gaps && r.gaps[side];
      if(g === 'full') continue;
      for(const [a, b] of g ? [[lo, g[0]], [g[1], hi]] : [[lo, hi]]) if(b - a > 0.01) out.push({ room: r.id, side, at, a, b, vertical });
    }
  }
  return out;
}
export function visibleRails(rooms = DUSK_ROOMS){
  const seen = new Map(), out = [];
  for(const s of railSegments(rooms)){
    const k = (s.vertical ? 'v' : 'h') + s.at, done = seen.get(k) || [];
    let parts = [[s.a, s.b]];
    for(const [a, b] of done) parts = parts.flatMap(([p, q]) => (b <= p || a >= q) ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 0.01));
    parts.forEach(([a, b]) => out.push({ ...s, a, b }));
    done.push([s.a, s.b]); seen.set(k, done);
  }
  return out;
}
/* その柵の外側が水か(隣の部屋の床に面していないか)。t は柵に沿った位置 */
export function facesWater(seg, t, rooms = DUSK_ROOMS){
  const d = seg.side === 'N' || seg.side === 'E' ? 1.2 : -1.2;
  const x = seg.vertical ? seg.at + d : t, z = seg.vertical ? t : seg.at + d;
  return !rooms.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}

/* ---- 窓 ---- */
export const WINDOW_FROM_Z = 316, WINDOW_TO_Z = 420;
/* 0 = 村の入口、1 = 水門の手前。水門の側(北)を向いた窓は、同じ場所でも先に閉ざされる */
export function dreadAt(z, nz = 0){
  const k = Math.max(0, Math.min(1, (z - WINDOW_FROM_Z) / (WINDOW_TO_Z - WINDOW_FROM_Z)));
  return Math.max(0, Math.min(1, k + (nz > 0 ? 0.14 : nz < 0 ? -0.04 : 0)));
}
/* open: 開いた鎧戸と硝子 / shut: 閉じた鎧戸 / boarded: 鎧戸の上から板を打ちつけた */
export function windowState(z, nz, i = 0){
  const d = dreadAt(z, nz) + ((i * 7) % 5 - 2) * 0.03;
  return d < 0.30 ? 'open' : d < 0.62 ? 'shut' : 'boarded';
}
/* 建物 1 棟の壁の飾り。b = {x, z, w, d, h, door}(door は入れる建物の戸口の向き)
   返り値の u は壁の中央からのずれ(外から見て右が +)。灯具のある所と戸口は空ける */
export function buildingWindows(b, lamps = DUSK_NIGHT_LAMP_PLAN.wall){
  const out = [];
  for(const [side, nx, nz] of [['S', 0, -1], ['N', 0, 1], ['W', -1, 0], ['E', 1, 0]]){
    const along = nz ? b.w : b.d, off = (nz ? b.d : b.w) / 2 + (b.door ? 0.15 : 0);
    const cx = b.x + nx * off, cz = b.z + nz * off, n = Math.max(1, Math.floor((along - 0.8) / 2.6));
    for(let i = 0; i < n; i++){
      const u = (i - (n - 1) / 2) * ((along - 0.6) / n), x = cx + nz * u, z = cz - nx * u;
      if(b.door === side && Math.abs(u) < 2.1) continue;
      if(lamps.some(l => l.nx === nx && l.nz === nz && Math.hypot(l.x - x, l.z - z) < 1.15)) continue;
      out.push({ side, nx, nz, x, z, y: Math.min(1.95, b.h * 0.55), state: windowState(z, nz, i + Math.round(Math.abs(b.x))) });
    }
  }
  return out;
}

/* ---- 広場の市の跡(床の印だけ)。w × d は屋台の間口と奥行き ---- */
export const MARKET_TRACES = Object.freeze([
  { x: -14.5, z: 343.5, w: 4.2, d: 2.6, ry: 0.06 }, { x: 12.5, z: 345, w: 4.6, d: 2.8, ry: -0.05 }, { x: 18.5, z: 350.5, w: 3.6, d: 2.6, ry: 0.1, awning: true },
  { x: 12.5, z: 354.5, w: 4.4, d: 2.6, ry: 0.03 }, { x: -13.5, z: 357, w: 4.0, d: 2.6, ry: -0.08, awning: true }, { x: 4.5, z: 363.5, w: 4.4, d: 2.4, ry: 0.02 },
]);

/* ---- 踏み跡と轍 ---- */
export const FOOT_PATHS = Object.freeze([
  { w: 3.2, pts: [[0, 286], [0.4, 296], [0, 304]] },
  { w: 3.0, pts: [[0, 312], [-0.5, 322], [0, 332], [0.8, 341], [0, 349]] },
  { w: 2.6, pts: [[0, 349], [-6, 351.5], [-16, 348.5], [-26, 348], [-36, 348]] },
  { w: 2.8, pts: [[0, 349], [10, 349.6], [20, 348.2], [30, 348], [38, 348], [44, 357], [45, 366], [44.6, 378], [42, 387], [30, 387], [18, 387], [6, 389.5], [0, 396], [0, 402]] },
  { w: 2.4, pts: [[0, 402], [-0.6, 414], [0, 426], [0, 438], [0, 446]] },
]);
/* 荷車の輪。閂の門(z 370)の手前で輪を描いて引き返す */
export const CART_TRACK = Object.freeze([[-1.6, 287], [-1.2, 300], [-1.0, 312], [-1.4, 326], [-1.0, 336], [-0.6, 350], [0.6, 359], [3.2, 364.6], [6.8, 364.2], [7.8, 360], [5.4, 355.2], [2.4, 348], [1.8, 336], [1.2, 326], [1.0, 312], [1.4, 300], [1.6, 287]]);

/* ---- 水たまり(岸の側から滲んだ水)。水門へ近づくほど増える ---- */
export function puddles(rnd, rooms = DUSK_ROOMS){
  const out = [];
  for(const seg of visibleRails(rooms)){
    const mid = seg.vertical ? (seg.a + seg.b) / 2 : seg.at, wet = Math.max(0, Math.min(1, (mid - 300) / 160));
    for(let t = seg.a + 1.2; t < seg.b - 1.2; t += 3.4){
      if(rnd() > 0.22 + 0.5 * wet || !facesWater(seg, t, rooms)) continue;
      const inn = (seg.side === 'N' || seg.side === 'E' ? -1 : 1) * (0.9 + rnd() * 1.6), q = t + (rnd() - 0.5);
      out.push({ x: seg.vertical ? seg.at + inn : q, z: seg.vertical ? q : seg.at + inn, r: 0.7 + rnd() * (0.6 + 0.8 * wet), squash: 0.55 + rnd() * 0.35, a: rnd() * Math.PI });
    }
  }
  /* 水門前と村の奥は、床の中ほどまで水が来ている(戦うボスの区画と水門の足場には置かない) */
  for(const [id, n] of [['yard', 7], ['deep', 11]]){
    const r = rooms.find(q => q.id === id); if(!r) continue;
    for(let i = 0; i < n; i++) out.push({ x: r.x0 + 4 + rnd() * (r.x1 - r.x0 - 8), z: r.z0 + 3 + rnd() * (r.z1 - r.z0 - 6), r: 0.9 + rnd() * 1.5, squash: 0.4 + rnd() * 0.3, a: rnd() * 0.5 });
  }
  return out;
}

/* ---- 干した網。岸の柵の外(水の上)だけ ---- */
export const NET_RACKS = Object.freeze([
  { room: 'plaza', side: 'W', t: 337.5 }, { room: 'plaza', side: 'W', t: 359 }, { room: 'plaza', side: 'E', t: 339 }, { room: 'plaza', side: 'E', t: 366 },
  { room: 'gate', side: 'W', t: 326.5 }, { room: 'gate', side: 'E', t: 317.5 },
  { room: 'fish', side: 'N', t: -50 }, { room: 'fish', side: 'N', t: -39 }, { room: 'fish', side: 'S', t: -45 },
  { room: 'boat', side: 'S', t: -46 }, { room: 'boat', side: 'E', t: 315 }, { room: 'yard', side: 'E', t: 421 }, { room: 'yard', side: 'N', t: -20 },
]);
export const NET_OUT = 0.9;   // 柵の線から水の側へ
export function netPlace(n, rooms = DUSK_ROOMS){
  const r = rooms.find(q => q.id === n.room), v = n.side === 'E' || n.side === 'W', s = n.side === 'N' || n.side === 'E' ? 1 : -1;
  const at = n.side === 'N' ? r.z1 : n.side === 'S' ? r.z0 : n.side === 'E' ? r.x1 : r.x0;
  return { x: v ? at + s * NET_OUT : n.t, z: v ? n.t : at + s * NET_OUT, vertical: v };
}

/* 森の道の下草。柵ぎわほど濃く、道(中央)には生えない。形は render/forest-trees.js の makeForestTufts */
export function shoreTufts(rnd){
  const out = [], r = DUSK_ROOMS.find(q => q.id === 'forest');
  for(let i = 0; i < 520; i++){
    const x = r.x0 + 0.5 + rnd() * (r.x1 - r.x0 - 1), z = r.z0 + 0.5 + rnd() * (r.z1 - r.z0 - 1), k = Math.abs(x) / r.x1;
    if(Math.abs(x) < 3.2 || rnd() > k * k + 0.08) continue;
    out.push({ x, z, jx: 0, jz: 0, a: rnd() * 6, h: 0.22 + rnd() * 0.3 * k, w: 0.5 + rnd() * 0.4 });
  }
  return out;
}
/* ---- 森(村の手前)の木。歩ける床と、出撃時にカメラが入る南の真ん中には置かない ---- */
export function shoreTrees(rnd){
  const out = [];
  for(let z = 276; z <= 311; z += 2.7) for(const s of [-1, 1]) for(let k = 0; k < 4; k++){
    const x = s * (17 + k * 4.4 + rnd() * 2.6);
    if(Math.abs(x) > (z > 296 ? 26 : 36) || rnd() < 0.16) continue;   // 船着き場(x -28 より西)の前は空ける
    const near = k === 0;
    out.push({ x, z: z + (rnd() - 0.5) * 2, h: 2.2 + rnd() * 0.9, ch: (near ? 2.6 : 3.6) + rnd() * 1.6, r: 1.25 + rnd() * 0.5, rot: rnd() * 6, tone: Math.floor(rnd() * 4), kind: rnd() < 0.2 ? 'dead' : 'pine' });
  }
  return out;
}
