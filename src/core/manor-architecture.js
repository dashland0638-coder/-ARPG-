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
  for(let i = 0; i < st.length - 1; i++){
    const a = st[i], b = st[i + 1];
    box('plinth', a, b, 0, MANOR_PLINTH_H, O.plinth);
    box('wainscot', a, b, MANOR_PLINTH_H, MANOR_WAINSCOT_H, O.wainscot);
    box('body', a, b, MANOR_WAINSCOT_H, topBody, 0);
  }
  box('rail', lo, hi, MANOR_WAINSCOT_H, MANOR_WAINSCOT_H + MANOR_RAIL_H, O.rail);
  box('cornice', lo, hi, topBody, h, O.cornice);
  const pw = MANOR_PILASTER_W;
  st.forEach((s, i)=>{
    // 端の柱は帯の内側へ寄せる(帯の外へはみ出して開口を狭めない)
    const c = i === 0 ? Math.min(s + pw / 2, hi) : (i === st.length - 1 ? Math.max(s - pw / 2, lo) : s);
    const half = Math.min(pw / 2, (hi - lo) / 2);
    box('pilaster', c - half, c + half, MANOR_PLINTH_H, topBody, O.pilaster);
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
