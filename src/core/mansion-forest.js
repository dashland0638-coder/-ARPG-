/* 森の洋館: 町の門から洋館の玄関までの森(ENVIRONMENT-FIX-001、設計 .ai/design/ENVIRONMENT-FIX-001-design.md)。

   ■ 何を持つか
   ・道(FOREST_PATH)と脇道(FOREST_SIDE_PATHS)と空き地 ―― 通れる所はこの折れ線の内側だけ
   ・出来事の位置(FOREST_BEATS)―― 道の進みの順に並ぶ(入口 → 荷車 → 墓標 → 森の奥 → 洋館の初見 → 人影 → 戦闘① → 前庭)
   ・森の深さ(forestDepthAt)と、それで変わる空気(forestMood: 霧の濃さ・空の光・月の光の倍率)
   ・木の配置(planForestTrees): 道の縁の当たり判定つきの木立と、道から見える帯の中だけの背景の木。
     決まった並びの乱数で作るので、毎回同じ森になる(撮影・計測・テストで比べられる)

   ■ 守ること
   ・出撃地点(門)と玄関の位置は変えない(玄関 (0,-40) は屋敷の間取り、門 (0,2) は酒場からの出撃)
   ・最初の出来事「森へ入った」は門のすぐ先 (0,-6)(出撃して北へ歩けば必ず通る。tests/mansion-scenario.spec.js)
   ・洋館の各階・ほかの世界の離れ島(isBlockedZone)に木を立てない
   ・見えない所に木を置かない: 探索のカメラは俯角約 51°・縦の画角 50° で、プレイヤーの前 15m ほどしか映らない。
     背景の木は道から BACKGROUND_BAND の帯の中だけ(以前は半径 74m の円の中へ無作為に撒いていた)

   state・THREE・scene に依存しない(ARCHITECTURE.md の core/ の作法)。 */

/* ---------------- 道 ----------------
   門 (0,2) から西の森へ入り、森の奥で北へ折り返して、洋館の南を東へ進み前庭 (0,-39) へ出る。
   以前は門から北へ短く折り返すだけ(道の長さ 86.5m)で、森を見る間も無く前庭に着いていた */
export const FOREST_PATH = Object.freeze([
  [  0,   2], [  1,  -6],     // 町の門 → 森の入口(「森へ入った」)
  [-12, -10],                 // 穏やかな森(明るい木立)
  [-27,  -9],                 // 荷車の分かれ道(北へ墓標の空き地の脇道)
  [-43, -12],
  [-56, -20],                 // 森の奥(暗い木立・枯れた木。西へ割れた角灯の窪地の脇道)
  [-55, -30],                 // 折り返し: 木々の切れ間から洋館の塔が見える
  [-40, -31],                 // 人影が立つ
  [-25, -31],                 // 戦闘①
  [-12, -32],
  [ -2, -35], [  0, -39],     // 前庭 → 玄関
].map(p => Object.freeze(p)));
export const FOREST_HALF_WIDTH = 4.2;

/* 脇道。行き止まりの空き地があり、そこに森の出来事がある(報酬は足さない ―― 既存のシナリオの報酬のまま) */
export const FOREST_SIDE_PATHS = Object.freeze([
  Object.freeze({ id: 'graves', half: 2.6, pts: Object.freeze([[-27, -9], [-29, -14], [-30, -17.5]].map(p => Object.freeze(p))),
                  clearing: Object.freeze({ x: -30, z: -19.5, r: 3.2 }) }),
  Object.freeze({ id: 'hollow', half: 2.6, pts: Object.freeze([[-56, -20], [-62, -16]].map(p => Object.freeze(p))),
                  clearing: Object.freeze({ x: -64, z: -14.5, r: 3.4 }) }),
]);

export const FOREST_START = FOREST_PATH[0];
export const MANSION_DOOR = Object.freeze([0, -40]);

/* 洋館の初見の塔(外観の一部。03-dungeons-mansion-temple.js buildMansionExterior)。初見の場所から木々の切れ間に見える */
export const MANSION_TOWER = Object.freeze({ x: -22, z: -48, w: 5, d: 5, h: 15 });

/* 出来事の位置。order は道を進む順 */
export const FOREST_BEATS = Object.freeze({
  entry:    Object.freeze({ x: 0,   z: -6,    r: 3.5, order: 0 }),   // 森へ入った(既存の位置のまま)
  cart:     Object.freeze({ x: -20, z: -10.6, r: 5.2, order: 1 }),   // 放置された荷車
  graves:   Object.freeze({ x: -30, z: -19.5, r: 3.0, order: 2 }),   // 名の削られた墓標(脇道)
  deep:     Object.freeze({ x: -49, z: -15.5, r: 4.0, order: 3 }),   // 森の奥へ(光が届かなくなる)
  hollow:   Object.freeze({ x: -64, z: -14.5, r: 3.2, order: 4 }),   // 割れた角灯の窪地(脇道)
  sighting: Object.freeze({ x: -55.5, z: -26.5, r: 4.2, order: 5 }), // 木々の切れ間に洋館の塔
  omenTrig: Object.freeze({ x: -50, z: -30.6, r: 5.0, order: 6 }),   // 人影に気づく
  fight:    Object.freeze({ x: -27, z: -31,   r: 5.6, order: 7 }),   // 戦闘①
  yard:     Object.freeze({ x: 0,   z: -36,   r: 4.6, order: 8 }),   // 前庭
});
export const FOREST_OMEN_POS = Object.freeze({ x: -38.5, z: -31 });   // 道の先に立つ人影
/* 戦闘①の敵の位置(07-ai-combat.js spawnForestAmbush)。道の先(東)に使用人 2、少し奥に侍女 1 ―― 以前と同じ並び */
export const FOREST_AMBUSH = Object.freeze([
  Object.freeze({ x: -22.5, z: -32.2 }), Object.freeze({ x: -21, z: -29.8 }), Object.freeze({ x: -16.5, z: -32.4 }),
]);

/* ---------------- 距離 ---------------- */
function segDist(x, z, ax, az, bx, bz){
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  let t = len2 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(x - (ax + dx * t), z - (az + dz * t)), t };
}
function polyDist(x, z, pts){
  let best = Infinity;
  for(let i = 0; i < pts.length - 1; i++) best = Math.min(best, segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]).d);
  return best;
}
/* 道(本道)の中心線までの距離 */
export function distToForestPath(x, z){ return polyDist(x, z, FOREST_PATH); }
/* 通れる所の縁までの距離(負 = 道・脇道・空き地の内側)。本道・脇道・空き地のうち、いちばん内側の値 */
export function forestClearance(x, z){
  let c = distToForestPath(x, z) - FOREST_HALF_WIDTH;
  for(const s of FOREST_SIDE_PATHS){
    c = Math.min(c, polyDist(x, z, s.pts) - s.half);
    if(s.clearing) c = Math.min(c, Math.hypot(x - s.clearing.x, z - s.clearing.z) - s.clearing.r);
  }
  return c;
}
export function forestPathLength(pts = FOREST_PATH){
  let L = 0; for(let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L;
}
/* 本道の上の進み(0 = 門、1 = 玄関)。いちばん近い点の道のりの割合 */
export function forestProgress(x, z){
  const total = forestPathLength();
  let best = Infinity, at = 0, acc = 0;
  for(let i = 0; i < FOREST_PATH.length - 1; i++){
    const [ax, az] = FOREST_PATH[i], [bx, bz] = FOREST_PATH[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const r = segDist(x, z, ax, az, bx, bz);
    if(r.d < best){ best = r.d; at = acc + r.t * len; }
    acc += len;
  }
  return total > 0 ? at / total : 0;
}

/* ---------------- 森の深さと空気 ----------------
   深さ 0..1: 門の近くは穏やか(0)、森の奥(道の 35〜62%)で最も深く(1)、洋館の前で少し戻る(0.6)。
   空気は WORLD_MOOD.mansion(霧 0.018・空の光 0.26・月の光 0.60)に掛ける倍率と、霧の濃さそのもの。
   霧の上限は予兆の輪が読める濃さ(0.024)。洋館の中(部屋)は呼び出し側が基準の値に戻す */
const DEPTH_KEYS = [ [0, 0], [0.16, 0.05], [0.36, 0.85], [0.47, 1], [0.6, 1], [0.78, 0.7], [1, 0.6] ];
/* 進みの割合。脇道・空き地の中は、その脇道の付け根の進みで数える(本道の別の区間が近くても、そこの深さにしない) */
function progressWithSides(x, z){
  const dMain = distToForestPath(x, z) - FOREST_HALF_WIDTH;
  let best = dMain, root = null;
  for(const sd of FOREST_SIDE_PATHS){
    let d = polyDist(x, z, sd.pts) - sd.half;
    if(sd.clearing) d = Math.min(d, Math.hypot(x - sd.clearing.x, z - sd.clearing.z) - sd.clearing.r);
    if(d < best){ best = d; root = sd.pts[0]; }
  }
  return root ? forestProgress(root[0], root[1]) + 0.03 : forestProgress(x, z);
}
export function forestDepthAt(x, z){
  const s = progressWithSides(x, z);
  for(let i = 1; i < DEPTH_KEYS.length; i++){
    const [s0, d0] = DEPTH_KEYS[i - 1], [s1, d1] = DEPTH_KEYS[i];
    if(s <= s1){ const k = (s - s0) / Math.max(1e-6, s1 - s0); const e = k * k * (3 - 2 * k); return d0 + (d1 - d0) * e; }
  }
  return DEPTH_KEYS[DEPTH_KEYS.length - 1][1];
}
export const FOREST_MOOD_LIMITS = Object.freeze({ fogMin: 0.014, fogMax: 0.024 });
/* out を渡すとそこへ書く(毎フレーム呼ぶ 03 の updateForestMood が割り当てないように) */
export function forestMood(depth, out){
  const d = Math.max(0, Math.min(1, Number.isFinite(depth) ? depth : 0));
  const r = out || {};
  r.fog = 0.0145 + (0.0235 - 0.0145) * d;          // 門の近くは遠くまで見え、奥は暗く閉じる
  r.hemiMul = 1.15 - 0.38 * d;                      // 空の光(木々の天蓋で減る)
  r.sunMul = 1.05 - 0.3 * d;                        // 月の光
  return r;
}

/* ---------------- 木の配置 ----------------
   blocked(x, z) = 置いてはいけない所(洋館の各階・離れ島・岩棚など。呼び出し側の isBlockedZone)。
   返す: border(当たり判定つき。道の縁の 1 列目)/ fill(道の縁の 2・3 列目、当たり判定なし)/ background(道から見える帯の背景)。
   木 1 本 = {x, z, h(幹の高さ), r(葉の半径), ch(葉の高さ), rot, tone(0..2 の葉の色), kind('pine'|'dark'|'dead'), solid} */
export const BACKGROUND_BAND = Object.freeze({ near: 8.5, far: 17 });   // 道の縁からの距離(m)。それより遠くは映らない
export function makeForestRng(seed){
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function treeAt(rnd, x, z, depth, solid){
  const kind = depth > 0.55 && rnd() < 0.22 * depth ? 'dead' : (depth > 0.35 ? 'dark' : 'pine');
  const h = (2.6 + rnd() * 2.2) * (kind === 'dead' ? 1.25 : 1);
  return { x, z, h, r: kind === 'dead' ? 0.55 + rnd() * 0.25 : 1.1 + rnd() * 0.5, ch: kind === 'dead' ? 3.2 + rnd() * 1.4 : 2.4 + rnd() * 1.2,
           rot: rnd() * Math.PI * 2, tone: Math.floor(rnd() * 3), kind, solid: !!solid };
}
export function planForestTrees(blocked, opts){
  opts = opts || {};
  const rnd = makeForestRng(opts.seed || 20261208);
  const border = [], fill = [], background = [];
  const inside = (x, z) => forestClearance(x, z) < -0.2;
  const lines = [{ pts: FOREST_PATH, half: FOREST_HALF_WIDTH }].concat(FOREST_SIDE_PATHS.map(s => ({ pts: s.pts, half: s.half })));
  for(const L of lines){
    for(let i = 0; i < L.pts.length - 1; i++){
      const [ax, az] = L.pts[i], [bx, bz] = L.pts[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      const nx = -dz / len, nz = dx / len;
      /* 1 列目の間隔 1.25・揺らぎ ±0.15: 当たり判定の箱(1.1 四方)の隙間が最大 0.45 で、プレイヤー(半径 0.35)が抜けられない */
      const steps = Math.max(2, Math.round(len / 1.25));
      for(let s = 0; s <= steps; s++){
        const t = s / steps, px = ax + dx * t, pz = az + dz * t;
        for(const side of [-1, 1]){
          for(let row = 0; row < 3; row++){
            const off = L.half + row * 1.7 + rnd() * 0.7;
            /* 揺らぎは道に沿う向きだけ(法線の向きに揺らすと 1 列目が道の内側へ入って落ち、縁に抜けられる隙間ができる) */
            const j = (rnd() - 0.5) * (row === 0 ? 0.3 : 0.8);
            const tx = px + nx * off * side + dx / len * j, tz = pz + nz * off * side + dz / len * j;
            if(blocked(tx, tz) || inside(tx, tz)) continue;
            if(row > 0 && rnd() < 0.55) continue;   // 外側は疎らでよい
            const depth = forestDepthAt(tx, tz);
            (row === 0 ? border : fill).push(treeAt(rnd, tx, tz, depth, row === 0));
          }
        }
      }
    }
    /* 折れ目の外側。折れ線の点ごとに置くと、曲がりの外側だけ木の間隔が開いて抜けられる隙間になるので、
       折れ目の点の周りに円弧で 1 列目を足す(内側に入る点は下の inside で落ちる) */
    for(let i = 1; i < L.pts.length - 1; i++){
      const [cx, cz] = L.pts[i], rr = L.half + 0.35;
      const n = Math.round(Math.PI * 2 * rr / 1.2);
      for(let k = 0; k < n; k++){
        const a = k / n * Math.PI * 2, tx = cx + Math.cos(a) * rr, tz = cz + Math.sin(a) * rr;
        if(blocked(tx, tz) || inside(tx, tz)) continue;
        if(border.some(b => (b.x - tx) * (b.x - tx) + (b.z - tz) * (b.z - tz) < 0.9 * 0.9)) continue;
        border.push(treeAt(rnd, tx, tz, forestDepthAt(tx, tz), true));
      }
    }
  }
  for(const s of FOREST_SIDE_PATHS){
    const c = s.clearing; if(!c) continue;
    const n = Math.round(Math.PI * 2 * (c.r + 0.6) / 1.2);
    for(let k = 0; k < n; k++){
      const a = k / n * Math.PI * 2, off = c.r + 0.6 + rnd() * 0.2;
      const tx = c.x + Math.cos(a) * off, tz = c.z + Math.sin(a) * off;
      if(blocked(tx, tz) || inside(tx, tz)) continue;
      border.push(treeAt(rnd, tx, tz, forestDepthAt(tx, tz), true));
    }
  }
  /* 木々の切れ間: 初見の場所から塔への視線にかかる道の縁の木は、見た目だけ低い枯れ木にする
     (当たり判定はそのまま ―― 通れる所は変わらない) */
  const S0 = FOREST_BEATS.sighting, T0 = MANSION_TOWER;
  for(const tr of border.concat(fill)){
    if(!inSightline(tr.x, tr.z, S0, T0)) continue;
    tr.kind = 'dead'; tr.h = 1.2 + (tr.h % 0.8); tr.r = 0.5; tr.ch = 1.2;
  }
  /* 背景: 道の縁から BACKGROUND_BAND の帯の中に、格子 + 揺らぎで敷く(帯の外は映らないので置かない)。
     視線の通り道(初見の場所 → 塔)は低い木だけにして、塔の上半分を隠さない */
  const G = opts.grid || 3.4;
  const S = FOREST_BEATS.sighting, T = MANSION_TOWER;
  for(let gx = -80; gx <= 40; gx += G){
    for(let gz = -46; gz <= 6; gz += G){
      const x = gx + (rnd() - 0.5) * G * 0.8, z = gz + (rnd() - 0.5) * G * 0.8;
      const c = forestClearance(x, z);
      if(c < BACKGROUND_BAND.near - 3.4 || c > BACKGROUND_BAND.far) continue;
      if(blocked(x, z)) continue;
      if(rnd() < 0.18) continue;
      const tr = treeAt(rnd, x, z, forestDepthAt(x, z), false);
      if(inSightline(x, z, S, T)){ tr.h *= 0.55; tr.ch *= 0.6; }
      background.push(tr);
    }
  }
  return { border, fill, background };
}
/* 初見の場所から塔へ向かう視線の帯(幅 ±5m)の中か */
export function inSightline(x, z, S = FOREST_BEATS.sighting, T = MANSION_TOWER){
  const r = segDist(x, z, S.x, S.z, T.x, T.z);
  return r.t > 0.03 && r.t < 0.95 && r.d < 2.5 + 5 * r.t;
}

/* 道端の岩と下草(決まった並び)。
   岩: 道の縁に寄せる(縁から内へ 1.2 まで入るものは当たり判定を持つ)。下草: 道の縁の帯(-1..+5)だけ ―― 映らない所に撒かない */
export function planForestDressing(blocked, opts){
  opts = opts || {};
  const rnd = makeForestRng((opts.seed || 20261208) ^ 0x5bd1e995);
  const rocks = [], tufts = [];
  const total = forestPathLength();
  const segs = [];
  for(let i = 0, acc = 0; i < FOREST_PATH.length - 1; i++){
    const [ax, az] = FOREST_PATH[i], [bx, bz] = FOREST_PATH[i + 1], len = Math.hypot(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, acc }); acc += len;
  }
  const at = d => {
    for(const g of segs){ if(d <= g.acc + g.len){ const t = (d - g.acc) / g.len; const nx = -(g.bz - g.az) / g.len, nz = (g.bx - g.ax) / g.len;
      return { x: g.ax + (g.bx - g.ax) * t, z: g.az + (g.bz - g.az) * t, nx, nz }; } }
    const g = segs[segs.length - 1]; return { x: g.bx, z: g.bz, nx: 0, nz: 1 };
  };
  const nRocks = opts.rocks || 20;
  for(let i = 0; i < nRocks; i++){
    const p = at((i + 0.3 + rnd() * 0.4) / nRocks * total), side = rnd() < 0.5 ? -1 : 1;
    const off = FOREST_HALF_WIDTH - 0.6 + rnd() * 2.6;
    const x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
    if(blocked(x, z)) continue;
    const s = 0.6 + rnd() * 1.1, c = forestClearance(x, z);
    const rx = rnd() * 3, ry = rnd() * 3, rz = rnd() * 3;
    /* 曲がりの内側では、隣の区間の道の深くに入ることがある。道の中に当たり判定の無い岩を置かない(素通りになる)ので
       そこには置かない。道の縁に掛かる岩(岩の半径 ≒ s*0.6)は当たり判定を持つ */
    if(c <= -1.2 - s * 0.55) continue;
    rocks.push({ x, z, s, rx, ry, rz, solid: c < s * 0.6 });
  }
  const nTufts = opts.tufts || 210;
  for(let i = 0; i < nTufts; i++){
    const p = at(rnd() * total), side = rnd() < 0.5 ? -1 : 1;
    const off = FOREST_HALF_WIDTH - 1 + rnd() * 6;
    const x = p.x + p.nx * off * side + (rnd() - 0.5) * 1.2, z = p.z + p.nz * off * side + (rnd() - 0.5) * 1.2;
    if(blocked(x, z)) continue;
    tufts.push({ x, z, h: 0.55 + rnd() * 0.75, w: 0.42 + rnd() * 0.4, a: rnd() * Math.PI, tilt: (rnd() - 0.5) * 0.3, jx: (rnd() - 0.5) * 0.35, jz: (rnd() - 0.5) * 0.35 });
  }
  return { rocks, tufts };
}

/* 表の整合(unit テスト)。問題の一覧を返す(空なら合格) */
export function validateForest(blocked){
  const bad = [];
  if(FOREST_PATH[0][0] !== 0 || FOREST_PATH[0][1] !== 2) bad.push('start moved');
  const last = FOREST_PATH[FOREST_PATH.length - 1];
  if(Math.hypot(last[0] - MANSION_DOOR[0], last[1] - MANSION_DOOR[1]) > 1.5) bad.push('path does not reach the door');
  const entries = Object.entries(FOREST_BEATS).sort((a, b) => a[1].order - b[1].order);
  for(const [k, b] of entries){ if(forestClearance(b.x, b.z) > 0.01) bad.push(`beat ${k} off the walkable area`); }
  for(const s of FOREST_SIDE_PATHS){ if(distToForestPath(s.pts[0][0], s.pts[0][1]) > FOREST_HALF_WIDTH) bad.push(`side ${s.id} detached`); }
  for(const p of FOREST_AMBUSH){ if(forestClearance(p.x, p.z) > -0.3) bad.push('ambush off path'); }
  if(blocked){
    for(let i = 0; i < FOREST_PATH.length - 1; i++){
      const [ax, az] = FOREST_PATH[i], [bx, bz] = FOREST_PATH[i + 1];
      for(let t = 0; t <= 1; t += 0.05){
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if(Math.hypot(x - MANSION_DOOR[0], z - MANSION_DOOR[1]) < 2.5) continue;   // 玄関の戸口(屋敷の中へ入る所)
        if(blocked(x, z, true)) bad.push(`path crosses a blocked zone at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
  }
  return bad;
}
