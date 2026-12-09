/* CAMERA-VISUAL-REBUILD-001: 森の洋館の壁・開口・天井の組み立て(見た目だけ)。

   背面カメラで部屋の中を見ると、従来の壁(高さ 2.3m・厚み 0.7m の一枚の箱、壁紙は箱 1 つに 1 枚で引き伸ばし)は
   低く薄い板に見えた。ここでは壁を建築の部品に分けて並べる位置だけを決める(THREE・state に依存しない純関数)。

     plinth    石の基礎(床から 0.6m、壁より左右へ 5cm 張り出す)
     wainscot  腰板(0.6〜1.2m、木)
     rail      腰板の笠木(1.2〜1.28m)
     body      壁紙の壁(1.2m〜天井)。柱の間ごとに 1 枚(壁紙の模様が引き伸ばされない)
     cornice   天井の回り縁(天井の 0.24m 下〜天井)
     pilaster  付け柱(端と 4.2m おき。石。床から回り縁まで)と柱の台座
     header    開口の上の壁(まぐさ。開口の幅が 8m 以下のとき)
     head      開口の上枠(左右の枠は壁の端の付け柱が兼ねる)

   ■ 当たり判定は変えない
   当たり判定の箱は従来どおり厚み 0.7m の壁の帯(呼ぶ側が walls へ積む)。張り出しは最大 0.15m で、床から
   0.7m までの台座だけ。キャラの足元の当たり半径(0.35m 以上)の内側なので、歩ける範囲・見た目の衝突は変わらない。
   開口の上の部品は頭より上(2.45m〜)だけ。

   ■ 部屋ごとの高さ
   広間(床面積 400m² 以上)は 4.4m、廊下は 3.2m、他は 3.6m。高い部屋から低い部屋へ抜けると、天井が下がる。 */

export const MANOR_WALL_T = 0.7;            // 当たり判定と同じ厚み
export const MANOR_PLINTH_H = 0.6;
export const MANOR_WAINSCOT_H = 1.2;
export const MANOR_RAIL_H = 0.08;
export const MANOR_CORNICE_H = 0.24;
export const MANOR_PILASTER_STEP = 4.2;
export const MANOR_PILASTER_W = 0.42;
export const MANOR_HEADER_Y = 2.45;         // 扉の高さ 2.1m の上に枠
export const MANOR_HEADER_MAX_GAP = 8.01;   // これより広い開口(部屋同士の大きな口)は梁にせず開けたまま
/* 張り出し(片側)。当たり判定の帯からの最大は台座の 0.14m */
export const MANOR_END_INSET = 0.004;
export const MANOR_OUT = Object.freeze({plinth: 0.05, wainscot: 0.03, rail: 0.06, cornice: 0.08, pilaster: 0.11, base: 0.14, jamb: 0.08});

export const MANOR_HEIGHT = Object.freeze({hall: 4.4, room: 3.6, corridor: 3.2});
export function manorRoomHeight(room){
  if(!room) return MANOR_HEIGHT.room;
  if(room.cor) return MANOR_HEIGHT.corridor;
  const area = (room.x1 - room.x0) * (room.z1 - room.z0);
  return area >= 400 ? MANOR_HEIGHT.hall : MANOR_HEIGHT.room;
}

/* 区間 [lo, hi] を付け柱の位置で切る。両端に柱、その間は step 以下の等間隔 */
export function pilasterStations(lo, hi, step = MANOR_PILASTER_STEP){
  const len = hi - lo;
  if(!(len > 0)) return [];
  const n = Math.max(1, Math.ceil(len / step));
  const out = [];
  for(let i = 0; i <= n; i++) out.push(lo + len * i / n);
  return out;
}

/* 壁の帯 1 本(fixed = 帯が乗る座標、lo..hi = 帯の範囲、vertical = 帯が z 方向に走る)の部品。
   返り値は {kind, cx, cy, cz, sx, sy, sz} の配列(箱の中心と大きさ)。h = 天井の高さ */
export function manorWallPieces(fixed, lo, hi, vertical, h){
  const T = MANOR_WALL_T, O = MANOR_OUT, out = [];
  if(!(hi - lo > 0.01)) return out;
  const box = (kind, a0, a1, y0, y1, extra)=>{
    const along = a1 - a0, thick = T + extra * 2, mid = (a0 + a1) / 2;
    if(along <= 0.001 || y1 - y0 <= 0.001) return;
    if(vertical) out.push({kind, cx: fixed, cy: (y0 + y1) / 2, cz: mid, sx: thick, sy: y1 - y0, sz: along});
    else         out.push({kind, cx: mid, cy: (y0 + y1) / 2, cz: fixed, sx: along, sy: y1 - y0, sz: thick});
  };
  const st = pilasterStations(lo, hi);
  const topBody = h - MANOR_CORNICE_H;
  /* 端の付け柱・台座の端の面と、帯の部品の端の面を同じ平面に置かない(戸口を通る時の z-fighting。Review R2 Major-2)。
     帯の部品は端から END_INSET だけ短くする(端は付け柱・台座の中に隠れる) */
  const L = st.length ? lo + MANOR_END_INSET : lo, H = st.length ? hi - MANOR_END_INSET : hi;
  for(let i = 0; i < st.length - 1; i++){
    const a = i === 0 ? L : st[i], b = i === st.length - 2 ? H : st[i + 1];
    box('plinth', a, b, 0, MANOR_PLINTH_H, O.plinth);
    box('wainscot', a, b, MANOR_PLINTH_H, MANOR_WAINSCOT_H, O.wainscot);
    box('body', a, b, MANOR_WAINSCOT_H, topBody, 0);
  }
  box('rail', L + MANOR_END_INSET, H - MANOR_END_INSET, MANOR_WAINSCOT_H, MANOR_WAINSCOT_H + MANOR_RAIL_H, O.rail);
  box('cornice', lo, hi, topBody, h, O.cornice);
  const pw = MANOR_PILASTER_W;
  st.forEach((s, i)=>{
    // 端の柱は帯の内側へ寄せる(帯の外へはみ出して開口を狭めない)
    const c = i === 0 ? Math.min(s + pw / 2, hi) : (i === st.length - 1 ? Math.max(s - pw / 2, lo) : s);
    const half = Math.min(pw / 2, (hi - lo) / 2);
    box('pilaster', c - half, c + half, MANOR_PLINTH_H + 0.1, topBody, O.pilaster);
    box('base', Math.max(lo, c - half - 0.06), Math.min(hi, c + half + 0.06), 0, MANOR_PLINTH_H + 0.1, O.base);
  });
  return out;
}

/* 開口 gap(区間 [g0, g1])の上の壁と枠。開口が広すぎる(8m 超)ときは上枠だけ置かない(開けた口) */
export function manorOpeningPieces(fixed, g0, g1, vertical, h){
  const T = MANOR_WALL_T, O = MANOR_OUT, out = [];
  const w = g1 - g0;
  if(!(w > 0.01)) return out;
  const box = (kind, a0, a1, y0, y1, extra)=>{
    const along = a1 - a0, thick = T + extra * 2, mid = (a0 + a1) / 2;
    if(vertical) out.push({kind, cx: fixed, cy: (y0 + y1) / 2, cz: mid, sx: thick, sy: y1 - y0, sz: along});
    else         out.push({kind, cx: mid, cy: (y0 + y1) / 2, cz: fixed, sx: along, sy: y1 - y0, sz: thick});
  };
  if(w > MANOR_HEADER_MAX_GAP) return out;
  // 左右の枠は壁の端の付け柱が兼ねる(manorWallPieces は端の柱を帯の内側に立てる)。開口の幅(歩ける幅)は変えない
  box('head', g0, g1, MANOR_HEADER_Y, MANOR_HEADER_Y + 0.18, O.jamb);
  box('header', g0, g1, MANOR_HEADER_Y + 0.18, h - MANOR_CORNICE_H, 0);
  box('cornice', g0, g1, h - MANOR_CORNICE_H, h, O.cornice);
  return out;
}

/* 部屋 r の 4 辺(gaps の N/S/W/E)の全部品。buildMansionWalls と同じ gap の切り方 */
export function manorRoomPieces(r){
  const h = manorRoomHeight(r), out = [];
  const side = (fixed, lo, hi, gap, vertical)=>{
    if(gap === 'full') return;
    const parts = gap ? [[lo, gap[0]], [gap[1], hi]] : [[lo, hi]];
    parts.forEach(([a, b])=>{ if(b - a > 0.01) out.push(...manorWallPieces(fixed, a, b, vertical, h)); });
    if(Array.isArray(gap)) out.push(...manorOpeningPieces(fixed, gap[0], gap[1], vertical, h));
  };
  side(r.z1, r.x0, r.x1, r.gaps.N, false);
  side(r.z0, r.x0, r.x1, r.gaps.S, false);
  side(r.x0, r.z0, r.z1, r.gaps.W, true);
  side(r.x1, r.z0, r.z1, r.gaps.E, true);
  return out;
}

/* その位置の天井の高さ(部屋の外なら null)。rooms は MANSION_ROOMS */
export function manorCeilingAt(rooms, x, z){
  for(let i = 0; i < rooms.length; i++){
    const r = rooms[i];
    if(x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return manorRoomHeight(r);
  }
  return null;
}

/* =========================================================
   境の壁を 1 回だけ建てる(Review R1 Major-2)

   部屋ごとに 4 辺を建てると、隣り合う部屋の境の壁が二重になり、部屋ごとの高さが違うと高さの違う部品が
   同じ面で重なる(Z ファイティング・低い部屋の回り縁が高い部屋の壁に帯で出る)。ここでは全部屋の辺を線ごとに
   集め、区間ごとに「どの部屋の壁か」を数えて、1 回だけ建てる:
     ・高さは区間を持つ部屋の高い方。低い部屋の側には、その部屋の高さで片側だけの回り縁を足す
       (高い方の回り縁は低い部屋の天井より上に隠れる)
     ・開口の上枠は (線, 区間) ごとに 1 回
   各部品は、その区間を持つ部屋のうち表で先に出る部屋(owner)が建てる(区画のバッチ・材質はその部屋のもの)。
   当たり判定は呼ぶ側が従来どおり部屋ごとに積む(重なっても判定は変わらない)
   ========================================================= */
/* 辺の内側の向き(部屋の中へ向かう符号)。N = z1 側(内側は -z)、S = z0(+z)、W = x0(+x)、E = x1(-x) */
function roomSides(r){
  return [
    {side: 'N', fixed: r.z1, lo: r.x0, hi: r.x1, gap: r.gaps.N, vertical: false, inward: -1},
    {side: 'S', fixed: r.z0, lo: r.x0, hi: r.x1, gap: r.gaps.S, vertical: false, inward: +1},
    {side: 'W', fixed: r.x0, lo: r.z0, hi: r.z1, gap: r.gaps.W, vertical: true, inward: +1},
    {side: 'E', fixed: r.x1, lo: r.z0, hi: r.z1, gap: r.gaps.E, vertical: true, inward: -1},
  ];
}
const EPS = 1e-6;
const lineKey = (vertical, fixed)=> (vertical ? 'v' : 'h') + Math.round(fixed * 1000);

/* 全部屋の部品。返り値 Map<roomId, piece[]>。piece は manorWallPieces と同じ形 */
export function manorLayoutPieces(rooms){
  const out = new Map();
  rooms.forEach(r=> out.set(r.id, []));
  const lines = new Map();      // key → [{lo, hi, room, idx, h, inward, vertical, fixed}]
  const openings = new Map();   // key|g0|g1 → {fixed, g0, g1, vertical, h, owner}
  rooms.forEach((r, idx)=>{
    const h = manorRoomHeight(r);
    roomSides(r).forEach(sd=>{
      if(sd.gap === 'full') return;
      const parts = Array.isArray(sd.gap) ? [[sd.lo, sd.gap[0]], [sd.gap[1], sd.hi]] : [[sd.lo, sd.hi]];
      const k = lineKey(sd.vertical, sd.fixed);
      if(!lines.has(k)) lines.set(k, []);
      parts.forEach(([a, b])=>{ if(b - a > 0.01) lines.get(k).push({lo: a, hi: b, room: r, idx, h, inward: sd.inward, vertical: sd.vertical, fixed: sd.fixed}); });
      if(Array.isArray(sd.gap)){
        const ok = k + '|' + Math.round(sd.gap[0] * 1000) + '|' + Math.round(sd.gap[1] * 1000);
        const o = openings.get(ok);
        if(!o) openings.set(ok, {fixed: sd.fixed, g0: sd.gap[0], g1: sd.gap[1], vertical: sd.vertical, h, owner: r, idx});
        else { o.h = Math.max(o.h, h); if(idx < o.idx){ o.owner = r; o.idx = idx; } }
      }
    });
  });
  lines.forEach(segs=>{
    // 区間の端で細かく切り、切った区間ごとに覆う部屋を数える
    const cuts = [...new Set(segs.flatMap(s=> [s.lo, s.hi]).map(v=> Math.round(v * 1000) / 1000))].sort((a, b)=> a - b);
    const elems = [];
    for(let i = 0; i < cuts.length - 1; i++){
      const a = cuts[i], b = cuts[i + 1];
      if(b - a <= 0.01) continue;
      const cov = segs.filter(s=> s.lo <= a + EPS && s.hi >= b - EPS);
      if(!cov.length) continue;
      const owner = cov.reduce((m, s)=> s.idx < m.idx ? s : m, cov[0]);
      const h = Math.max(...cov.map(s=> s.h));
      // 低い部屋の側の回り縁(高さの違う部屋が向かい合う時だけ)
      const low = cov.filter(s=> s.h < h - EPS);
      const sig = owner.room.id + '|' + h + '|' + low.map(s=> s.room.id + ':' + s.h).sort().join(',');
      elems.push({a, b, owner, h, low, sig});
    }
    // 同じ持ち主・高さ・低い側が続く区間を 1 本にまとめて建てる(付け柱の間隔を保つ)
    for(let i = 0; i < elems.length;){
      let j = i;
      while(j + 1 < elems.length && elems[j + 1].sig === elems[i].sig && Math.abs(elems[j + 1].a - elems[j].b) < EPS) j++;
      const e = elems[i], a = e.a, b = elems[j].b, s = e.owner;
      const list = out.get(s.room.id);
      list.push(...manorWallPieces(s.fixed, a, b, s.vertical, e.h));
      e.low.forEach(l=> list.push(...manorSideCornice(l.fixed, a, b, l.vertical, l.h, l.inward)));
      i = j + 1;
    }
  });
  openings.forEach(o=> out.get(o.owner.id).push(...manorOpeningPieces(o.fixed, o.g0, o.g1, o.vertical, o.h)));
  return out;
}

/* 片側だけの回り縁(低い部屋の側。壁の面から内側へ MANOR_OUT.cornice だけ張り出す) */
export function manorSideCornice(fixed, lo, hi, vertical, h, inward){
  const t = MANOR_OUT.cornice, off = inward * (MANOR_WALL_T / 2 + t / 2);
  // 端は付け柱の端の面と同じ平面に置かない(Review R2 Major-2)
  lo += MANOR_END_INSET; hi -= MANOR_END_INSET;
  const y0 = h - MANOR_CORNICE_H, cy = (y0 + h) / 2, along = hi - lo, mid = (lo + hi) / 2;
  if(!(along > 0.01)) return [];
  return [vertical
    ? {kind: 'cornice', cx: fixed + off, cy, cz: mid, sx: t, sy: MANOR_CORNICE_H, sz: along}
    : {kind: 'cornice', cx: mid, cy, cz: fixed + off, sx: along, sy: MANOR_CORNICE_H, sz: t}];
}
