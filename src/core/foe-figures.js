/* 敵の作り直した姿の登録と、動きの計算(ENEMY-REBUILD-001)。GLB は tools/blender/nextgen/build_foes.py が作り、render/foe-figure.js が出す。
   見た目だけ: AI・当たり・間合い・数値は今までの物のまま(当たりの半径は今までの胴の形から測る)。
   status 'review' の間は ?dev=1&foe=new の時だけ出す。'ready' は通常プレイの姿で、?dev=1&foe=old で以前の姿(洋館・宵待ちの村・幽霊船・時計塔・道の敵・ボスは 2026-12-27 に Human が採用、DEC-068 E-6 / E-7 / E-11 / E-16 / E-19)。読めない時も以前の姿 */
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
  // 宵待ちの村。keeper = 水門守(今までの種類の名前 warden は洋館の番人と重なる)。fade: 足元へ向かって透ける [床側の高さ, 透け終わる高さ, 床側の濃さ]
  village: Object.freeze({
    status: 'ready', url: 'models/characters/foes/village_foes.glb', source: 'public/models/characters/foes/village_foes.glb', bytes: 1970472, version: '5f7e67af3502',
    foes: Object.freeze({
      mirror: Object.freeze({ k: 0.75 }), copy: Object.freeze({ k: 0.83 }), foam: Object.freeze({ k: 1, soft: true }),
      fisher: Object.freeze({ k: 0.72, fade: Object.freeze([0.10, 0.95, 0.22]) }), keeper: Object.freeze({ k: 0.79, fade: Object.freeze([0.10, 0.95, 0.22]) }),
    }),
  }),
  // 幽霊船。型の寸法と静止の姿勢は今までの組み立てのまま(骨 = 今までの軸)
  ship: Object.freeze({
    status: 'ready', url: 'models/characters/foes/ship_foes.glb', source: 'public/models/characters/foes/ship_foes.glb', bytes: 2541900, version: '8f26888699ba',
    foes: Object.freeze({
      phantomSailor: Object.freeze({ k: 1, soft: true, fade: Object.freeze([-0.20, 0.80, 0.12]), pieces: Object.freeze(['phantomSailor_blade', 'phantomSailor_glow']) }),
      phantomEcho: Object.freeze({ k: 1, soft: true, fade: Object.freeze([-0.20, 0.80, 0.12]), pieces: Object.freeze(['phantomEcho_blade', 'phantomEcho_glow']) }),
      drownedSailor: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['drownedSailor_glow']) }), anchorDrowned: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['anchorDrowned_glow']) }),
      abyssCrawler: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['abyssCrawler_glow']) }), abyssMutant: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['abyssMutant_glow']) }),
    }),
  }),
  // 帰港を望む船長(ボス)と、点呼で呼ばれる水夫の残影
  captain: Object.freeze({
    status: 'ready', url: 'models/characters/foes/ship_captain.glb', source: 'public/models/characters/foes/ship_captain.glb', bytes: 1667480, version: '107887b192e5',
    foes: Object.freeze({
      captain: Object.freeze({ k: 1, soft: true, fade: Object.freeze([0.0, 0.95, 0.10]), pieces: Object.freeze(['captain_sail', 'captain_glow', 'captain_lantern', 'captain_cutlass', 'captain_chain']) }),
      deckhand: Object.freeze({ k: 1, soft: true, node: 'crew', fade: Object.freeze([0.0, 0.80, 0.10]), pieces: Object.freeze(['crew_glow']) }),
    }),
  }),
  // 時計塔。型の寸法は今までの組み立てのまま(骨 = 今までの軸 + 肘・足首・残響の体の切れ目)
  clock: Object.freeze({
    status: 'ready', url: 'models/characters/foes/clock_foes.glb', source: 'public/models/characters/foes/clock_foes.glb', bytes: 2161576, version: 'ab47828f2bcd',
    foes: Object.freeze({
      gearSoldier: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['gearSoldier_blade', 'gearSoldier_glow']) }),
      gearSprinter: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['gearSprinter_blade', 'gearSprinter_glow']) }),
      gearGunner: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['gearGunner_bolt', 'gearGunner_glow']) }),
      timeEcho: Object.freeze({ k: 1, soft: true, fade: Object.freeze([0.0, 0.70, 0.10]), pieces: Object.freeze(['timeEcho_glow']) }),
      echoTwin: Object.freeze({ k: 1, soft: true, fade: Object.freeze([0.0, 0.70, 0.10]), pieces: Object.freeze(['echoTwin_glow']) }),
      clockGuardian: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['clockGuardian_blade', 'clockGuardian_glow']) }),
    }),
  }),
  // 止刻の残響(ボス)と、脇に座り込む管理人の影
  clockWarden: Object.freeze({
    status: 'ready', url: 'models/characters/foes/clock_warden.glb', source: 'public/models/characters/foes/clock_warden.glb', bytes: 1620288, version: '5224ba8762dc',
    foes: Object.freeze({ clockWarden: Object.freeze({ k: 1, soft: true, pieces: Object.freeze(['clockWarden_shade', 'clockWarden_seam', 'clockWarden_eye', 'clockWarden_glow']) }) }),
  }),
  // 道。型の寸法(獣の肩の高さ 1 前後)→ 今までの敵の組み立ての寸法。獣は脚を床に着けて解く(render/road-figure.js)
  road: Object.freeze({
    status: 'ready', url: 'models/characters/foes/road_foes.glb', source: 'public/models/characters/foes/road_foes.glb', bytes: 2108076, version: '558009fd7ee8',
    foes: Object.freeze({
      roadEater: Object.freeze({ k: 0.57, beast: true, road: 'beast' }), moorBeast: Object.freeze({ k: 0.56, beast: true, road: 'beast' }), roadBeast: Object.freeze({ k: 0.59, beast: true, road: 'beast' }),
      bigBeast: Object.freeze({ k: 0.70, beast: true, road: 'beast' }), rockFang: Object.freeze({ k: 0.64, beast: true, road: 'beast' }),
    }),
  }),
  // 道の射撃の獣(喉と尾の先の灯りは別の 1 枚 = lamp)と、谷の水辺の魔物
  roadDeep: Object.freeze({
    status: 'ready', url: 'models/characters/foes/road_deep.glb', source: 'public/models/characters/foes/road_deep.glb', bytes: 1856512, version: '30cc81ef99c2',
    foes: Object.freeze({
      spitBeast: Object.freeze({ k: 0.62, beast: true, road: 'crawl', pieces: Object.freeze(['spitBeast_lamp']) }), spitter: Object.freeze({ k: 0.62, beast: true, road: 'crawl', pieces: Object.freeze(['spitter_lamp']) }),
      waterMob: Object.freeze({ k: 0.60, soft: true, road: 'eel' }), creeper: Object.freeze({ k: 0.60, soft: true, road: 'eel' }), greatEel: Object.freeze({ k: 0.64, soft: true, road: 'eel' }),
    }),
  }),
  // 道の石の守衛(盾 = shield は今までの盾の軸に付いて動く)と、高原の大角(最終戦)
  roadStone: Object.freeze({
    status: 'ready', url: 'models/characters/foes/road_stone.glb', source: 'public/models/characters/foes/road_stone.glb', bytes: 2289540, version: '93f6dc1239dc',
    foes: Object.freeze({
      roadWarden: Object.freeze({ k: 0.52, beast: true, road: 'stone', pieces: Object.freeze(['roadWarden_shield', 'roadWarden_glow']) }), mossStone: Object.freeze({ k: 0.52, beast: true, road: 'stone', pieces: Object.freeze(['mossStone_shield', 'mossStone_glow']) }),
      oldGuardian: Object.freeze({ k: 0.52, beast: true, road: 'stone', pieces: Object.freeze(['oldGuardian_shield', 'oldGuardian_glow']) }), bigHorn: Object.freeze({ k: 0.54, beast: true, road: 'beast' }),
    }),
  }),
  // 村の残響(ボス)と、重なる人影
  echo: Object.freeze({
    status: 'ready', url: 'models/characters/foes/village_echo.glb', source: 'public/models/characters/foes/village_echo.glb', bytes: 1214456, version: '08c70b827379',
    foes: Object.freeze({
      echo: Object.freeze({ k: 1.55, soft: true, fade: Object.freeze([0.0, 0.75, 0.30]) }), ghost: Object.freeze({ k: 1.55, soft: true, fade: Object.freeze([1.00, 1.70, 0]) }),
    }),
  }),
});
/* 1 体の三角形・影の三角形と、1 組の容量・テクスチャの上限 */
export const FOE_FIGURE_BUDGET = Object.freeze({ tris: 11000, bossTris: 13500, echoTris: 15500, captainTris: 17000, guardianTris: 12500, hornTris: 15000, wardenTris: 19000, sailTris: 3600, shadowTris: 1150, pieceTris: 1900, bytes: 2_800_000, textureMax: 2048 });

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

/* 道の敵の種類。今までの造形の型の名前(19-foe-redesign.js の M.fdLook)から引く。神殿・水路・温室の型は対象外。
   既定の型 beast は突進の獣だけ(射撃の獣は掲げた尾の灯り、受け身の獣は角なしが今までの印) */
const ROAD_KINDS = Object.freeze({ roadEater: 'roadEater', moorBeast: 'moorBeast', beast: 'roadBeast', bigBeast: 'bigBeast', rockFang: 'rockFang', spitBeast: 'spitBeast', spitter: 'spitter',
  waterMob: 'waterMob', creeper: 'creeper', greatEel: 'greatEel', warden: 'roadWarden', mossStone: 'mossStone', oldGuardian: 'oldGuardian', bigHorn: 'bigHorn' });
export function roadFoeKind(look, atkType, guarded){
  const k = Object.hasOwn(ROAD_KINDS, look || '') ? ROAD_KINDS[look] : null;
  if(!k) return null;
  const stone = k === 'roadWarden' || k === 'mossStone' || k === 'oldGuardian';
  if(stone !== !!guarded) return null;   // 盾を構えるのは石の守衛だけ
  return (atkType === 'fire') === (k === 'spitBeast' || k === 'spitter') && (atkType === 'charge' || atkType === 'fire') ? k : null;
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
