/* 敵の作り直した姿の登録と、動きの計算(ENEMY-REBUILD-001)。GLB は tools/blender/nextgen/build_foes.py が作り、render/foe-figure.js が出す。
   見た目だけ: AI・当たり・間合い・数値は今までの物のまま(当たりの半径は今までの胴の形から測る)。
   status 'review' の間は ?dev=1&foe=new の時だけ出す。'ready' は通常プレイの姿で、?dev=1&foe=old で以前の姿(洋館の 5 種と館の主は 2026-12-27 に Human が採用、DEC-068 E-6 / E-7)。読めない時も以前の姿 */
export const FOE_FIGURES = Object.freeze({
  manor: Object.freeze({
    status: 'ready', url: 'models/characters/foes/manor_foes.glb', source: 'public/models/characters/foes/manor_foes.glb', bytes: 1717552, version: '8bce1f091c21',
    // k: 型の寸法(身長 2.60)→ 今までの敵の組み立ての寸法。画面での背丈は core/foe-size.js が全体に掛ける
    foes: Object.freeze({
      servant: Object.freeze({ k: 1.87 / 2.60 }), maid: Object.freeze({ k: 1.85 / 2.60 }), hound: Object.freeze({ k: 0.80, beast: true }),
      warden: Object.freeze({ k: 2.05 / 2.60 }), butler: Object.freeze({ k: 1.95 / 2.60 }),
    }),
  }),
  // 館の主と、その影。k: 主は身の丈 3.9 m、影は主の後ろから覆いかぶさる大きさ(今までの拡大 1.12〜1.40 倍はそのまま掛かる)
  lord: Object.freeze({
    status: 'ready', url: 'models/characters/foes/manor_lord.glb', source: 'public/models/characters/foes/manor_lord.glb', bytes: 1023992, version: '262df6e82e04',
    foes: Object.freeze({ lord: Object.freeze({ k: 1.25, pieces: Object.freeze(['lord_cane']) }), shade: Object.freeze({ k: 1.15 }) }),
  }),
});
/* 1 体の三角形・影の三角形と、1 組の容量・テクスチャの上限 */
export const FOE_FIGURE_BUDGET = Object.freeze({ tris: 11000, bossTris: 13500, shadowTris: 1150, pieceTris: 1800, bytes: 2_800_000, textureMax: 2048 });

export function foeFigureSet(search, kind){
  let q = null;
  try { q = new URLSearchParams(search || ''); } catch(e){ return null; }
  const want = q.get('dev') === '1' ? q.get('foe') : null;
  for(const d of Object.values(FOE_FIGURES)){
    if(!d.foes[kind]) continue;
    return (d.status === 'ready' ? want !== 'old' : want === 'new') ? d : null;
  }
  return null;
}

/* 2 本の骨の脚(横から見た面)。a, b = 太もも・すねの静止の向き [y, z]、t = 腰から足首への目標 [y, z]、
   bend = 膝の向き(+1 前へ / -1 後ろへ)。返すのは x 軸まわりの、それぞれの世界での回転 */
export function solveLeg(a, b, t, bend){
  const la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
  const d = Math.max(Math.abs(la - lb) + 1e-3, Math.min((la + lb) * 0.9995, Math.hypot(t[0], t[1])));
  const at = Math.atan2(t[1], t[0]);
  const c = Math.acos(Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d))));
  const a1 = at - bend * c;
  const ky = la * Math.cos(a1), kz = la * Math.sin(a1);
  const a2 = Math.atan2(d * Math.sin(at) - kz, d * Math.cos(at) - ky);
  return [wrap(a1 - Math.atan2(a[1], a[0])), wrap(a2 - Math.atan2(b[1], b[0]))];
}
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

/* 歩幅(m、2 歩ぶん)。速いほど大きい。1 秒に進む周期 = 速さ / 歩幅 なので、足は床に対して滑らない */
export function foeStride(speed, legLen, beast = false){
  const v = Math.max(0, speed);
  return legLen * Math.min(beast ? 2.15 : 2.1, (beast ? 0.9 : 0.75) + v * (beast ? 0.24 : 0.34) / Math.sqrt(legLen));
}
export const DUTY = 0.58;   // 1 周期のうち足が床に着いている割合
/* 位相 p(0〜1)の足の位置。f = 進む向きの位置(歩幅に対する割合)、up = 上がり(0〜1) */
export function footAt(p){
  p = ((p % 1) + 1) % 1;
  if(p < DUTY) return { f: DUTY * (0.5 - p / DUTY), up: 0 };
  const q = (p - DUTY) / (1 - DUTY), s = q * q * (3 - 2 * q);
  return { f: DUTY * (s - 0.5), up: Math.sin(Math.PI * q) };
}
