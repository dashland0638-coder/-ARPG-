/* GXR-005-3: 幽霊船の飾りの置き場所と意味(描くのは render/ship-decor.js)。

   船が語ること:
     舷窓   深部へ下りるほど、窓の外の水面が上がる(霧の海 → 窓の下 → 半分 → 水の中)
     家具   写しの部屋では、壁の棚・外套掛け・桶が、元の部屋と同じ並びのまま少しずつずれて傾く
     床     点呼の廊下には二十人が立っていた跡。錨の間には鎖を引きずった輪
   当たり判定・通路・敵・点光源には触れない。壁の飾りは壁から DEPTH_MAX より内へ出さない */
import { GS_ROOMS, GS_PASSAGES, GS_DOORS, GS_GATES, GS_CREW, gsRoomById, gsCopyOffset } from './ghostship-map.js';

export const DEPTH_MAX = 0.62;
export const RIB_STEP = 4;
const T = 0.25;   // 壁の線から内側の面まで
const INNER = ['gsCorridor', 'gsNav', 'xCorridor', 'xNav', 'xRollcall', 'xAnte', 'xAnchor'];   // 外の海に面さない部屋

export const decorRooms = () => GS_ROOMS.filter(r => !r.sharesWalls);
export const seaStage = r => r.stage;

/* 壁の、通り抜ける所と使う所(開口・扉・通路・船腹の穴・塞いだ板) */
function busy(r, side){
  const out = [], vertical = side === 'W' || side === 'E', line = { S: r.z0, N: r.z1, W: r.x0, E: r.x1 }[side];
  const add = (x, z, w) => { const [t, n] = vertical ? [z, x] : [x, z]; if(Math.abs(n - line) < 2.2) out.push([t - w, t + w]); };
  const g = (r.gaps || {})[side]; if(g) out.push([g[0], g[1]]);
  const inside = (x, z) => x > r.x0 - 1 && x < r.x1 + 1 && z > r.z0 - 1 && z < r.z1 + 1;
  GS_PASSAGES.forEach(p => { if(p.room === r.id && p.wall === side) add(p.x, p.z, 1.3); });
  GS_DOORS.forEach(d => { if(!vertical && inside(d.x, d.z)) add(d.x, d.z, d.width / 2 + 0.3); });
  GS_GATES.forEach(q => { const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; if(inside(x, z)) add(x, z, (vertical ? q.z1 - q.z0 : q.x1 - q.x0) / 2 + 0.2); });
  if(r.id === 'gsBilge' && side === 'W') out.push([160.0, 163.0]);
  if(r.id === 'xBilge' && side === 'W') out.push([52.2, 54.8]);
  return out;
}
export const wallFree = (r, side, a, b) => busy(r, side).every(([p, q]) => b <= p || a >= q);

/* 壁の面。u は壁に沿った位置(世界座標の x か z)、面は部屋の内側を向く */
export function wallFace(r, side){
  const v = side === 'W' || side === 'E', n = { S: [0, 1], N: [0, -1], W: [1, 0], E: [-1, 0] }[side];
  return { side, vertical: v, nx: n[0], nz: n[1], line: { S: r.z0 + T, N: r.z1 - T, W: r.x0 + T, E: r.x1 - T }[side], a: v ? r.z0 : r.x0, b: v ? r.z1 : r.x1 };
}
/* 開口を抜いた、壁の実際に立っている区間 */
export function wallRuns(r, side){
  const f = wallFace(r, side), cut = [];
  const g = (r.gaps || {})[side]; if(g) cut.push(g);
  GS_DOORS.forEach(d => { if(!f.vertical && Math.abs(d.z - (side === 'S' ? r.z0 : r.z1)) < 0.4 && d.x > r.x0 && d.x < r.x1) cut.push([d.x - d.width / 2, d.x + d.width / 2]); });
  if(r.id === 'gsBilge' && side === 'W') cut.push([160.3, 162.7]);
  if(r.id === 'xBilge' && side === 'W') cut.push([52.4, 54.6]);
  if(r.id === 'xBilge' && side === 'E') cut.push([45.5, 50.5]);
  let runs = [[f.a + T, f.b - T]];
  cut.forEach(([p, q]) => { runs = runs.flatMap(([a, b]) => [[a, Math.min(b, p)], [Math.max(a, q), b]].filter(([c, d]) => d - c > 0.15)); });
  return runs;
}

/* 肋材の位置(既にある柱と同じ、4 で割って 2 余る z)。梁の端はここから出る */
export function ribs(r){
  const out = []; if(r.outside) return out;
  for(let z = Math.ceil((r.z0 + 0.8 - 2) / RIB_STEP) * RIB_STEP + 2; z < r.z1 - 0.6; z += RIB_STEP) for(const side of ['W', 'E']) if(wallFree(r, side, z - 0.3, z + 0.3)) out.push({ side, z });
  return out;
}
/* 舷窓。肋材の間。sea = 窓の中で水面が占める割合 */
export const SEA_IN_PORT = [0, 0.28, 0.6, 1];
export function portholes(r){
  if(r.outside || INNER.includes(r.id) || r.deck === 'bilge' && r.stage === 0) return [];
  const out = [];
  for(let z = Math.ceil((r.z0 + 1) / RIB_STEP) * RIB_STEP; z < r.z1 - 0.8; z += RIB_STEP) for(const side of ['W', 'E']){
    if(wallFree(r, side, z - 0.7, z + 0.7) && !wallProps(r).some(p => p.side === side && Math.abs(p.at - z) < PROP_W[p.kind] / 2 + 0.6)) out.push({ side, z, sea: SEA_IN_PORT[seaStage(r)] });
  }
  return out;
}

/* 壁の飾り(元の部屋)。写しの部屋は、ここから同じ並びを作り、段階ぶんだけ狂わせる */
export const PROP_W = { shelf: 1.7, hooks: 1.7, bucket: 0.5, chest: 1.1, coil: 0.8, mop: 0.5 };
const PROPS = {
  gsBilge: [['E', 154.0, 'coil'], ['E', 166.0, 'bucket'], ['W', 155.6, 'mop'], ['E', 170.0, 'shelf']],
  gsHold: [['W', 112.2, 'coil'], ['E', 110.0, 'shelf'], ['E', 113.0, 'bucket'], ['W', 103.0, 'hooks']],
  gsQuarters: [['W', 50.0, 'hooks'], ['E', 48.0, 'chest'], ['E', 53.0, 'hooks'], ['W', 55.2, 'chest']],
  gsMess: [['W', 65.6, 'shelf'], ['E', 63.4, 'hooks'], ['W', 68.4, 'bucket'], ['E', 69.4, 'shelf']],
  gsCorridor: [['W', 78.0, 'hooks']],
  gsNav: [['E', 80.4, 'shelf']],
  gsCabin: [['W', 92.0, 'shelf'], ['E', 87.6, 'hooks'], ['E', 91.4, 'chest']],
};
export function drift(stage, i){
  const s = i % 2 ? -1 : 1;
  return { shift: s * [0, 0.12, 0.45, 0.8][stage], tilt: s * [0, 0.02, 0.09, 0.2][stage], drop: [0, 0, 0.08, 0.2][stage] };
}
export function wallProps(r){
  const src = PROPS[r.copyOf || r.id]; if(!src || r.sharesWalls) return [];
  const o = gsCopyOffset(r), base = gsRoomById(r.copyOf || r.id), out = [];
  src.forEach(([side, at, kind], i) => {
    const d = r.copyOf ? drift(r.stage, i) : drift(0, i), t = at + (side === 'W' || side === 'E' ? o.dz : o.dx) + d.shift, w = PROP_W[kind] / 2;
    const f = wallFace(r, side);
    if(t - w < f.a + 0.4 || t + w > f.b - 0.4 || !wallFree(r, side, t - w, t + w)) return;
    out.push({ side, at: t, kind, tilt: d.tilt, drop: d.drop, from: base.id + ':' + i });
  });
  return out;
}

/* 吊り灯。梁の端から下がる。深部は消えた灯が混じり、色が冷える。against = 船の揺れと逆に揺れる灯 */
export function hangingLamps(r){
  if(r.outside) return [];
  const every = r.cor || r.id === 'xNav' || r.id === 'gsNav' ? 1 : 2, out = [];
  ribs(r).forEach(b => { const k = Math.floor((b.z - r.z0) / RIB_STEP); if((k + (b.side === 'E' ? 1 : 0)) % every === 0 && !(r.cor && b.side === 'E')) out.push(b); });
  return out.map((b, i) => ({ x: b.side === 'W' ? r.x0 + 1.35 : r.x1 - 1.35, z: b.z, lit: r.stage < 2 || i % 3 !== 1, cold: r.stage >= 2, against: r.stage >= 1 && i % 3 === 2 }));
}
export const lampSwing = (t, i, against) => (against ? -1 : 1) * (0.11 * Math.sin(t * 0.85) + 0.025 * Math.sin(t * 2.1 + i));

/* 点呼の廊下: 二十人が並んで立っていた跡。両側に 10 人ずつ */
export function rollcallStands(){
  const r = gsRoomById('xRollcall'), out = [];
  for(let i = 0; i < GS_CREW; i++) out.push({ x: i % 2 ? r.x1 - 1.35 : r.x0 + 1.35, z: r.z0 + 3 + Math.floor(i / 2) * 2.9, ry: i % 2 ? -Math.PI / 2 : Math.PI / 2 });
  return out;
}
