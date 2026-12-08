/* 場所の空気の表(GAME-VISUAL-REBUILD-001、設計 .ai/design/GAME-VISUAL-REBUILD-001-design.md §2-1・§3)。

   ■ 何のための表か
   これまで場所の違いは WORLD_MOOD(02-world-common.js)の空・霧・光の色だけだった。
   ここでは、その上に重ねる「空気」を場所ごとに 1 行で持つ:
     surface  … 地面・壁の大きな濃淡(world-surface.js)。tintA / tintB は色に掛ける 2 色(1 に近いほど弱い)、
                scale は濃淡の大きさ(ワールドの 1 単位あたりの周波数。[大きな斑, 中くらいの斑])、
                strength は濃淡の強さ、wet は床の濡れ(低い所の光沢。0 = 乾いている)、
                floorBoost は床(上向きの面)の濃淡の倍率(壁は 1)
     particles … 漂う粒(ambient-particles.js)。kind は動き方、count は数、color は色、size は大きさ、
                box は注視点の周りの箱の大きさ [横, 高さ]、opacity、additive(加算で光る粒)
     mist     … 地表の霧(床から少し上の 1 枚の面)。outdoorOnly の場所は屋外にいる時だけ
     contact  … 接地の影の濃さ(0〜1)と半径の倍率
     sunDir   … 太陽の方向(プレイヤーからの足し算。影の長さと向き)。null は既定 (30, 45, 20) のまま
                (道は時間帯の表 road-daylight.js が毎フレーム決めるので null)
     timeOfDay … 記録用(朝 / 昼 / 夕暮れ / 夜 / ダンジョン / 中立)

   ■ 守ること
   ・光の数(点光源)を増やさない。ここには点光源の値は無い
   ・霧・粒子は敵の予兆・攻撃範囲を隠さない濃さ(opacity の上限を下の LIMITS で確かめる)
   ・訓練場は色の判断の基準なので、濃淡も粒子も弱く・無し

   state・THREE・scene に依存しない(ARCHITECTURE.md の core/ の作法)。 */

/* leaf / mote / gust は EFFECT-REBUILD-001 で足した見た目の動き方(新しい仕組みではなく、同じ Points・同じシェーダーの分岐) */
export const PARTICLE_KINDS = Object.freeze(['dust', 'firefly', 'spore', 'mist', 'drip', 'pollen', 'ember', 'snow', 'leaf', 'mote', 'gust']);

export const ATMOSPHERE_LIMITS = Object.freeze({
  particleOpacity: 0.9,   // 粒 1 つの不透明度の上限
  particleCount: 700,     // 1 つの Points の上限(iPhone の頂点の処理)
  mistOpacity: 0.3,       // 地表の霧の上限(予兆の輪は不透明度 0.35 以上で描かれる)
  contact: 0.7,           // 接地の影の上限
});

const P = (kind, count, color, size, box, opacity, additive, extra) =>
  Object.freeze(Object.assign({ kind, count, color, size, box: Object.freeze(box), opacity, additive: !!additive }, extra || {}));

export const LOCATION_ATMOSPHERE = Object.freeze({
  tavern: Object.freeze({
    timeOfDay: 'night-interior',
    surface: { tintA: [0.86, 0.80, 0.74], tintB: [1.08, 1.04, 0.98], scale: [0.16, 0.60], strength: 0.55, wet: 0, floorBoost: 1.2 },
    particles: [P('dust', 160, 0xffd9a0, 0.14, [26, 6], 0.42, true)],
    mist: null,
    contact: { strength: 0.5, radius: 1 },
    sunDir: null,
  }),
  mansion: Object.freeze({
    timeOfDay: 'night',
    surface: { tintA: [0.66, 0.74, 0.70], tintB: [1.10, 1.06, 0.96], scale: [0.13, 0.50], strength: 0.75, wet: 0.35, floorBoost: 1.25 },
    particles: [
      P('firefly', 70, 0xd8ff8a, 0.31, [44, 5], 0.85, true, { outdoor: true }),
      P('dust', 140, 0xffe2b0, 0.12, [16, 4], 0.32, true, { indoor: true }),
      P('leaf', 28, 0x7a8a52, 0.2, [36, 6], 0.6, false, { outdoor: true }),   // 庭の枯れ葉(森の続き)
    ],
    mist: { color: 0x8aa6b8, opacity: 0.2, height: 0.3, scale: 0.05, speed: [0.35, 0.12], outdoorOnly: true },
    contact: { strength: 0.6, radius: 1 },
    sunDir: [-22, 52, 14],     // 月(高め・西寄り)
  }),
  duskvillage: Object.freeze({
    timeOfDay: 'dusk',
    surface: { tintA: [0.74, 0.80, 0.86], tintB: [1.10, 1.02, 0.92], scale: [0.11, 0.46], strength: 0.7, wet: 0.12, floorBoost: 1.2 },
    particles: [P('firefly', 90, 0xffd27a, 0.29, [46, 5], 0.8, true), P('dust', 80, 0xffc890, 0.12, [30, 5], 0.28, true)],   // 西日に浮く土埃
    mist: { color: 0x9a8aa8, opacity: 0.16, height: 0.28, scale: 0.04, speed: [0.25, 0.08], outdoorOnly: false },
    contact: { strength: 0.5, radius: 1 },
    sunDir: [-44, 22, 18],     // 低い西日(長い影。影が床を覆い尽くさない高さ)
  }),
  ghostship: Object.freeze({
    timeOfDay: 'night',
    surface: { tintA: [0.70, 0.76, 0.80], tintB: [1.06, 1.04, 1.00], scale: [0.17, 0.60], strength: 0.7, wet: 0.55, floorBoost: 1.2 },
    particles: [P('mist', 120, 0xbcd6e8, 0.55, [40, 6], 0.16, false)],
    mist: { color: 0x9ab4c8, opacity: 0.22, height: 0.35, scale: 0.035, speed: [0.5, 0.2], outdoorOnly: true },
    contact: { strength: 0.6, radius: 1 },
    sunDir: [18, 50, -24],
  }),
  waterway: Object.freeze({
    timeOfDay: 'dungeon',
    surface: { tintA: [0.66, 0.74, 0.76], tintB: [1.06, 1.08, 1.04], scale: [0.20, 0.72], strength: 0.75, wet: 0.7, floorBoost: 1.1 },
    particles: [P('drip', 110, 0x9ad8e8, 0.17, [26, 7], 0.55, true), P('mist', 50, 0xa8c4cc, 0.6, [30, 3], 0.12, false)],   // 水面の湿った靄(低く)
    mist: null,
    contact: { strength: 0.62, radius: 1 },
    sunDir: null,
  }),
  temple: Object.freeze({
    timeOfDay: 'noon-ruin',
    surface: { tintA: [0.70, 0.62, 0.50], tintB: [1.08, 1.02, 0.90], scale: [0.11, 0.41], strength: 0.85, wet: 0, floorBoost: 1.25 },
    particles: [P('dust', 220, 0xffe6b0, 0.14, [30, 8], 0.4, true), P('mote', 50, 0xfff0c0, 0.16, [22, 9], 0.7, true)],   // 天井の穴の光に昇る粒
    mist: null,
    contact: { strength: 0.5, radius: 1 },
    sunDir: [14, 56, 22],      // 天井の穴から真上に近い光
  }),
  conservatory: Object.freeze({
    timeOfDay: 'dungeon-green',
    surface: { tintA: [0.62, 0.70, 0.56], tintB: [1.06, 1.10, 0.92], scale: [0.14, 0.53], strength: 0.85, wet: 0.3, floorBoost: 1.25 },
    particles: [P('spore', 200, 0xc8ff8a, 0.19, [32, 7], 0.6, true)],
    mist: { color: 0x7ab48a, opacity: 0.18, height: 0.32, scale: 0.05, speed: [0.2, 0.15], outdoorOnly: false },
    contact: { strength: 0.6, radius: 1 },
    sunDir: [-16, 50, 20],
  }),
  clocktower: Object.freeze({
    timeOfDay: 'dusk-tower',
    surface: { tintA: [0.72, 0.70, 0.70], tintB: [1.08, 1.04, 0.98], scale: [0.17, 0.62], strength: 0.7, wet: 0, floorBoost: 1.2 },
    particles: [P('dust', 200, 0xffd8a0, 0.13, [24, 8], 0.36, true), P('ember', 30, 0xff9a4a, 0.17, [20, 6], 0.75, true), P('gust', 40, 0xe8dcc8, 0.11, [28, 8], 0.32, true)],   // 窓から吹き込む風
    mist: null,
    contact: { strength: 0.58, radius: 1 },
    sunDir: [-40, 20, 16],     // 七時十三分の低い夕日
  }),
  road2: Object.freeze({
    timeOfDay: 'day-cycle',
    /* 濃淡の平均を 1 に近く保つ(暗い側だけに振ると道全体が約 15% 暗くなり、夜・深夜の見える明るさ(road2-daylight T7)を削っていた) */
    surface: { tintA: [0.76, 0.82, 0.66], tintB: [1.14, 1.12, 1.02], scale: [0.08, 0.34], strength: 1.0, wet: 0, floorBoost: 1.35 },
    particles: [P('pollen', 120, 0xfff2c0, 0.17, [50, 6], 0.55, true), P('leaf', 40, 0xa8a050, 0.2, [44, 7], 0.65, false)],   // 森の木の葉
    mist: null,
    contact: { strength: 0.45, radius: 1 },
    sunDir: null,              // 時間帯の表(road-daylight.js)が決める
  }),
  training: Object.freeze({
    timeOfDay: 'neutral',
    surface: { tintA: [0.94, 0.94, 0.94], tintB: [1.03, 1.03, 1.03], scale: [0.14, 0.48], strength: 0.25, wet: 0, floorBoost: 1 },
    particles: [],
    mist: null,
    contact: { strength: 0.45, radius: 1 },
    sunDir: null,
  }),
});

export const DEFAULT_ATMOSPHERE = LOCATION_ATMOSPHERE.training;

export function atmosphereFor(worldKey){
  return LOCATION_ATMOSPHERE[worldKey] || DEFAULT_ATMOSPHERE;
}

/* 地表の霧の濃さ。注視点(プレイヤー)の近くは薄く、戦闘中はさらに薄く(敵の予兆を隠さない)。
   combatW は 0..1(戦闘の重み)。戻り値は 0..LIMITS.mistOpacity */
export function mistOpacity(mist, combatW){
  if(!mist) return 0;
  const c = Math.max(0, Math.min(1, Number.isFinite(combatW) ? combatW : 0));
  return Math.min(ATMOSPHERE_LIMITS.mistOpacity, mist.opacity * (1 - 0.45 * c));
}

/* 粒子の濃さ。戦闘中は少し減らす(画面の情報を減らす) */
export function particleOpacity(p, combatW){
  if(!p) return 0;
  const c = Math.max(0, Math.min(1, Number.isFinite(combatW) ? combatW : 0));
  return Math.min(ATMOSPHERE_LIMITS.particleOpacity, p.opacity * (1 - 0.35 * c));
}

/* 表の整合(unit テスト・起動時の確認)。問題の一覧を返す(空なら合格) */
export function validateAtmosphere(table = LOCATION_ATMOSPHERE){
  const bad = [];
  for(const [key, a] of Object.entries(table)){
    const s = a.surface;
    if(!s || s.tintA.length !== 3 || s.tintB.length !== 3) bad.push(`${key}: surface tint`);
    if(s && !(s.strength >= 0 && s.strength <= 1)) bad.push(`${key}: surface strength`);
    if(s && !(s.wet >= 0 && s.wet <= 1)) bad.push(`${key}: wet`);
    for(const p of a.particles || []){
      if(PARTICLE_KINDS.indexOf(p.kind) < 0) bad.push(`${key}: particle kind ${p.kind}`);
      if(!(p.count > 0 && p.count <= ATMOSPHERE_LIMITS.particleCount)) bad.push(`${key}: particle count`);
      if(!(p.opacity > 0 && p.opacity <= ATMOSPHERE_LIMITS.particleOpacity)) bad.push(`${key}: particle opacity`);
    }
    if(a.mist && !(a.mist.opacity > 0 && a.mist.opacity <= ATMOSPHERE_LIMITS.mistOpacity)) bad.push(`${key}: mist opacity`);
    if(!a.contact || !(a.contact.strength >= 0 && a.contact.strength <= ATMOSPHERE_LIMITS.contact)) bad.push(`${key}: contact`);
    if(a.sunDir !== null && !(Array.isArray(a.sunDir) && a.sunDir.length === 3 && a.sunDir[1] > 0)) bad.push(`${key}: sunDir`);
  }
  return bad;
}
