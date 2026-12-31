/* GXR-005-4: 時計塔の飾りの置き場所と意味(描くのは render/tower-decor.js)。

   階が語ること(色と機械を変えて、登っている実感を作る):
     0 玄関       石。街の人が毎日通った所。壁の時計はどれも七時十三分
     1 時計工房   木と真鍮。道具・歯車・作りかけの時計。長針の橋が架かると、ここの時計だけが動き出す
     2 縦穴の底   鉄。鋲を打った板と管、油の染み
     3 住まい     布と木。壁紙・額・カーテン。ここだけ人の家
     4 鐘楼       白い石と風。柱の布が風に揺れる
     5 大時計の裏 冷えた石と、壁に埋まった止まった歯車。床に目盛りの輪
     6 見晴台     白い石
   当たり判定・床・仕掛け・敵・点光源には触れない。壁の飾りは壁の面から DEPTH_MAX より内へ出さない。
   床・壁・坂の表は 03-dungeons-mansion-temple.js(TOWER_SLABS / TOWER_WALLS / TOWER_RAMPS)から受け取る */
export const DEPTH_MAX = 0.5;
export const WALL_T = 0.3;      // 壁の線から面まで
export const TIER_BY_Y = { 0: 0, 8: 1, 16: 2, 26: 3, 34: 4, 44: 5, 52: 6 };
export const STUCK = { h: 7, m: 13 };

const inside = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
/* その高さの、歩ける平らな床の上か(坂の帯は床と数えない) */
export function onFloor(slabs, y, x, z){ return slabs.some(s => s.y === y && inside(s, x, z)); }

/* 壁の、床に面した側だけを、開口を抜いて返す。[{tier, y, kind, vertical, nx, nz, line, a, b}]。a〜b は世界座標 */
export function wallFaces(walls, slabs){
  const out = [];
  for(const [x0, z0, x1, z1, y, kind, gaps] of walls){
    const tier = TIER_BY_Y[y]; if(tier === undefined) continue;
    const vertical = Math.abs(z1 - z0) > Math.abs(x1 - x0), base = vertical ? x0 : z0;
    const lo = vertical ? Math.min(z0, z1) : Math.min(x0, x1), hi = vertical ? Math.max(z0, z1) : Math.max(x0, x1);
    for(const s of [1, -1]){
      const ok = t => !(gaps || []).some(([p, q]) => t > p && t < q) && (vertical ? onFloor(slabs, y, base + s * 0.8, t) : onFloor(slabs, y, t, base + s * 0.8));
      const STEP = 0.5; let a = null;
      for(let t = lo; t <= hi + 1e-6; t += STEP){
        const on = t + STEP / 2 < hi && ok(t + STEP / 2);
        if(on && a === null) a = t;
        if(!on && a !== null){ if(t - a > 0.9) out.push({ tier, y, kind, vertical, nx: vertical ? s : 0, nz: vertical ? 0 : s, line: base + s * WALL_T, a, b: Math.min(t, hi) }); a = null; }
      }
    }
  }
  return out;
}

/* 壁の飾り。幅 */
export const ORN_W = { clock: 0.9, tools: 1.8, gear: 1.8, pipe: 1.0, gauge: 0.7, frame: 1.0, window: 1.7, plates: 1.6, biggear: 3.4, plaque: 1.1 };
const ORN = [
  ['clock', 'plaque', 'clock'], ['tools', 'clock', 'gear', 'clock'], ['pipe', 'gauge', 'gear'],
  ['window', 'frame', 'plates', 'frame'], [], ['biggear', 'clock'], [],
];
export const ORN_GAP = 3.6;
/* blockers: [{tier, x, z, r}] = 家具・手記・扉。飾りはその前に置かない */
export function wallOrnaments(faces, blockers){
  const out = [], count = [0, 0, 0, 0, 0, 0, 0];
  for(const f of faces){
    if(f.kind !== 'w' || !ORN[f.tier].length || f.b - f.a < 2.4) continue;
    const n = Math.max(1, Math.floor((f.b - f.a) / ORN_GAP));
    for(let i = 0; i < n; i++){
      const at = f.a + (f.b - f.a) * (i + 0.5) / n, kind = ORN[f.tier][count[f.tier]++ % ORN[f.tier].length], w = ORN_W[kind] / 2;
      if(at - w < f.a + 0.15 || at + w > f.b - 0.15) continue;
      const x = f.vertical ? f.line : at, z = f.vertical ? at : f.line;
      if(blockers.some(b => b.tier === f.tier && Math.hypot(b.x - x, b.z - z) < b.r + w)) continue;
      out.push({ ...f, at, kind, x, z });
    }
  }
  return out;
}

/* 動く時計の針(工房)。長針の橋が架かるまでは七時十三分。架かった後は、三つに二つだけが刻み始める(文の「いくつか」) */
export function clockTurns(i, t){ return t > 0 && i % 3 !== 2 ? Math.floor(t) : 0; }   // 一秒に一分ぶん。止まっていた分を取り戻そうとする
export function clockAngles(i, t){
  const m = STUCK.m / 60 + clockTurns(i, t) / 60;
  return { minute: m * Math.PI * 2, hour: (STUCK.h + m) / 12 * Math.PI * 2 };
}

/* 食卓の敷物(03 が描く)。床の肌はここを抜く。重ねると、手前にずらした方が人の足元を隠す */
export const RUG = { tier: 3, x0: -262.5, x1: -253.5, z0: 49.5, z1: 54.5 };
export function cutRug(s, tier){
  const R = RUG; if(tier !== R.tier || s.x1 <= R.x0 || s.x0 >= R.x1 || s.z1 <= R.z0 || s.z0 >= R.z1) return [s];
  return [{ ...s, x1: R.x0 }, { ...s, x0: R.x1 }, { ...s, x0: R.x0, x1: R.x1, z1: R.z0 }, { ...s, x0: R.x0, x1: R.x1, z0: R.z1 }].filter(q => q.x1 - q.x0 > 0.01 && q.z1 - q.z0 > 0.01);
}

/* 鐘楼の柱の布。風は北西から。強弱がゆっくり巡る */
export const PILLARS = [[-279.5, 22.5], [-244.5, 22.5], [-279.5, 57.5], [-244.5, 57.5], [-262, 22.5], [-262, 57.5], [-279.5, 40], [-244.5, 40]];
export function flagSway(t, i){ return 0.22 + 0.13 * Math.sin(t * 0.7 + i * 0.4) + 0.07 * Math.sin(t * 2.7 + i * 1.9); }
