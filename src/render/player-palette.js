// プレイヤー専用の配色表と質感表(CHARACTER-VIS-001 T-5)。
//
// lowpoly-primitives.js と同じ位置づけの「真のESモジュール」- 共有可変変数にも
// three にも依存しない純粋なデータと純粋関数だけ。legacy/parts/*.js からは
// concat-plugin.js の HEADER 経由で import され、06-player-enemy.js の
// buildPlayer() / applyPlayerPalette() が Material へ値を書き込む。
//
// なぜ CLASSES(01-character-creation.js)の color / trim を使わないか:
//   CLASSES の color / trim は支援AI(08)・街道の NPC(14)・攻撃 VFX(11)・
//   足元リング(13)も読む。プレイヤーの服の色だけを変えるため、プレイヤーは
//   この表から色を取り、CLASSES の値は変えない(HDR-T5-2)。
//
// 役割(role)は職によらず固定(P-D3):
//   main   主な上着・素体(clothMat / clothMatFlat)
//   sub    メインと分けたい層 = パンツ・袖(subMat / subMatFlat)
//   accent 布のアクセント = ゲイター・マフラー・盗賊のパーカー・矢羽(clothAcc)
//   layer  白系の中のレイヤー = シャツ・タートルネック(layerMat)
//   hat    帽子(キャップ・キャスケット・盗賊の帽子)
//   trim   膝球・脛当て・籠手・肩当て・ベルト・武器装飾(trimMat 系)
//   boot   ブーツ
// その職で使わない role にも値を入れておく(applyPlayerPalette は全 role を
// 毎回上書きするので、前の職の色が残らない)。
//
// 色の値は Human 承認済みの方向の候補値。最終値は V-1 で Human が決める。

export const PLAYER_ROLES = ['main', 'sub', 'accent', 'layer', 'hat', 'trim', 'boot'];

/* 質感(HDR-T5-9 の初期候補。現在値 → 候補は Planner report §9)。
   肌・髪・目・魔導士の結晶・魔法陣・魔法エフェクトはこの表の対象外 */
export const PLAYER_FINISH = {
  cloth:  { roughness: 0.85, metalness: 0 },    // main / sub(leather の map と bump は維持)
  accent: { roughness: 0.85, metalness: 0 },
  layer:  { roughness: 0.85, metalness: 0 },
  hat:    { roughness: 0.80, metalness: 0 },
  trim:   { roughness: 0.60, metalness: 0.25, emissiveIntensity: 0.04 },
  boot:   { roughness: 0.75, metalness: 0.08 },
  knife:  { roughness: 0.75, metalness: 0.45 }, // 盗賊の投げナイフ(P-D9)
  // 上位職の装飾(applyJobPromotionVisual)。現在値 → 候補は Planner report §9
  upperTrim:   { roughness: 0.55, metalness: 0.30, emissiveIntensity: 0.08 },
  knightSteel: { roughness: 0.50, metalness: 0.35 },
  knightGold:  { roughness: 0.50, metalness: 0.35, emissiveIntensity: 0.05 },
  knightDark:  { roughness: 0.70, metalness: 0.20 },
};

/* 武器の質感(CHARACTER-VIS-001 T-7、P-D3)。衣服の PLAYER_FINISH とは別の表 ――
   服と武器の Material の責務を混ぜない。buildWeaponMesh()(06)が武器ごとに
   新しい Material を作るときに読む。装飾(trim)の色は配色表の各職の trim(P-D1)。
   値は Human 承認の初期候補(steel 0.45〜0.55、darkSteel 0.55 / 0.45、
   trim 0.55 / 0.35、ジェムの発光 0.2〜0.4)。最終は V-1 で Human が確認する。
   wood は T-7 以前と同じ(MeshStandardMaterial の既定値)で、表へ集約するだけ */
export const WEAPON_FINISH = {
  steel:     { roughness: 0.50, metalness: 0.50 },   // 旧 0.3 / 0.7
  darkSteel: { roughness: 0.55, metalness: 0.45 },   // 旧 0.4 / 0.6
  trim:      { roughness: 0.55, metalness: 0.35 },   // 旧 goldTrim 0.35 / 0.55(色は固定 0xc9a227)
  wood:      { roughness: 1.00, metalness: 0 },
  gem:       { roughness: 0.20, metalness: 0.10, emissiveIntensity: 0.30 },   // 旧 発光 0.4
};

const DEFAULT_BOOT = 0x2a2018;

/* inherit: 上位職は基礎職の行を引き継ぎ、差分だけ書く。バーサーカーは
   盗賊を引き継がない独立配色(HDR-T5-8) */
export const PLAYER_PALETTE = {
  // 剣士: Deep Navy のパーカー / Blue Gray のパンツ・キャップ / Off White のゲイター / Warm Gold
  warrior: { main: 0x263a55, sub: 0x52657a, accent: 0xe6e4dd, layer: 0xe6e4dd, hat: 0x52657a, trim: 0xc49a4a, boot: DEFAULT_BOOT },
  // 魔法使い: Light Blue のコート / Pale Blue Gray のパンツ / Off White のタートルネック / 帽子 #6F8CA3(P-D6)
  mage:    { main: 0x8fb9d6, sub: 0xb7c7d2, accent: 0xe7e8e5, layer: 0xe7e8e5, hat: 0x6f8ca3, trim: 0xc7a45a, boot: DEFAULT_BOOT },
  // 弓師(P-D5): Forest Green / Blue Gray / Muted Gold / trim Off White。帽子は main
  archer:  { main: 0x315c50, sub: 0x617a82, accent: 0xb99652, layer: 0xe6e4dd, hat: 0x315c50, trim: 0xe6e4dd, boot: DEFAULT_BOOT },
  /* 盗賊: Deep Green のオーバーオール / Dusty Blue のパーカー / Warm Yellow の帽子 / Dark Navy。
     パーカーは Human V-1 第1段階で Muted Purple #5B4B78 → Dusty Blue #526A78(緑と黄色を
     冷色でつなぐ。紫を主役にしない) */
  rogue:   { main: 0x304d45, sub: 0x304d45, accent: 0x526a78, layer: 0xe6e4dd, hat: 0xd2a83e, trim: 0x263449, boot: 0x263449 },
  /* 影の旅人: DEC-034「影の旅人・最終キャラクター設計書」(2026-11-23、Human)で、CHARACTER-VIS-001
     T-5(HDR-T5-6: Charcoal のコート・白いシャツ)から置き換えた。加入前のフード外套姿が基本デザイン:
     外套・フード #654F86 / インナー 暗い灰紫 / マフラー 外套より少し明るい紫 / パンツ 暗い灰紫 /
     ブーツ 暗い灰色。衣服の紫は影の手・影の輪郭の紫(CLASSES.wanderer.atkColorHex 0x8a5ad6)と
     別の値・別の Material(unit テストで検査)。trim(金具)は外套より暗い紫(金属の装飾は持たない) */
  wanderer: { main: 0x654f86, sub: 0x3d3846, accent: 0x8e70b8, layer: 0x46404f, hat: 0x654f86, trim: 0x4a3d62, boot: 0x3b3b41 },

  /* 上位職。role 以外のキーは上位職の装飾だけが使う色
     (steel / gold = 戦騎士の強化肩・ハーネス、cape = 鷹の目の背中のフード) */
  // 戦騎士: 剣士を継承 + 白いレイヤー Cool Gray(P-D7)+ 肩 Muted Silver + 金具 Warm Gold
  battleKnight: { inherit: 'warrior', layer: 0x9aa5b1, steel: 0xc8cdd2, gold: 0xc49a4a },
  // 魔導士: Deep Blue のコート / Indigo Purple のパンツ・帽子 / Off White のドレス / Muted Gold
  archmage:     { inherit: 'mage', main: 0x334a72, sub: 0x514b86, hat: 0x514b86, layer: 0xe4e6e3 },
  // 鷹の目: 弓師を継承 + Deep Green のフード + Off White のベスト(P-D7)
  hawkEye:      { inherit: 'archer', layer: 0xe5e1d9, cape: 0x24463e },
  // バーサーカー: 盗賊を継承しない(HDR-T5-8)。Charcoal / Deep Red / Off White / Dark Brown
  berserker:    { main: 0x45484d, sub: 0x45484d, accent: 0x8a3438, layer: 0xe5e1d9, hat: 0x59483d, trim: 0x59483d, boot: 0x59483d },
};

/* どの行を使うか。影の旅人(charKey)は剣士の kit でも独立の行。転身中は上位職の行 */
export function paletteKeyFor(classKey, jobKey, charKey){
  if(charKey === 'wanderer') return 'wanderer';
  if(jobKey && PLAYER_PALETTE[jobKey]) return jobKey;
  return PLAYER_PALETTE[classKey] ? classKey : 'warrior';
}

/* inherit を展開した、全 role が埋まった行を返す(表に無いキーは null) */
export function resolvePalette(key){
  const row = PLAYER_PALETTE[key];
  if(!row) return null;
  const base = row.inherit ? resolvePalette(row.inherit) : {};
  const out = Object.assign({}, base, row);
  delete out.inherit;
  return out;
}

/* VISUAL-REBUILD-001 VR-1(Material Foundation、DEC-048): 素材の役割と質感の表。
   色は配色表(PLAYER_PALETTE)のまま変えず、素材(布・内側の布・革・金属・毛皮・肌・髪)ごとの
   質感だけをこの表で持つ。どの部品がどの素材かは buildPlayer()(06)が決める。
   VR-1 は剣士だけだった。CHARACTER-REBUILD-001 W2(DEC-050)で 8 職(上位職を含む)へ広げた(VR1_PALETTE_KEYS)。
   影の旅人は従来の PLAYER_FINISH のまま。
   shade は character-shading.js の役割名(足す項の値) */
export const VR1_PALETTE_KEYS = new Set(['warrior', 'battleKnight', 'rogue', 'berserker', 'mage', 'archmage', 'archer', 'hawkEye']);

/* CHARACTER-REBUILD-001 W2(DEC-050): 役割(role)ごとの素材。職ごとに、その role の部品が何でできているかで決める。
   main = 上着、sub = パンツ・袖、layer = 中に着る布、accent = 職ごとの布の差し色(剣士 = 毛皮のゲイター、
   盗賊・バーサーカー = パーカー、魔法使い・魔導士 = タートルネックの編み、弓師・鷹の目 = 毛皮の襟と矢羽)、
   hat = 帽子・フード、trim = 金具・防具、belt = ベルト・ストラップ、boot = ブーツ */
const ROLE_FINISH_BASE = { main: 'cloth', sub: 'inner', layer: 'inner', accent: 'cloth', hat: 'hat', trim: 'metal', belt: 'leather', boot: 'leather' };
export const VR1_ROLE_FINISH = {
  warrior:      { ...ROLE_FINISH_BASE, accent: 'fur' },
  battleKnight: { ...ROLE_FINISH_BASE, accent: 'fur' },
  rogue:        { ...ROLE_FINISH_BASE, main: 'canvas', sub: 'canvas' },
  berserker:    { ...ROLE_FINISH_BASE, main: 'canvas', sub: 'canvas' },
  mage:         { ...ROLE_FINISH_BASE, accent: 'knit' },
  archmage:     { ...ROLE_FINISH_BASE, accent: 'knit' },
  archer:       { ...ROLE_FINISH_BASE, accent: 'fur', trim: 'leather' },
  hawkEye:      { ...ROLE_FINISH_BASE, accent: 'fur', trim: 'leather' },
};
export function vr1RoleFinish(key){ return VR1_ROLE_FINISH[key] || null; }
export function isVr1PaletteKey(key){ return VR1_PALETTE_KEYS.has(key); }

export const PLAYER_FINISH_VR1 = {
  skin:    { roughness: 0.62, metalness: 0,    shade: 'skin' },
  // minLight(W5): 髪の色の明るさ(sRGB の HSL の L)の下限。黒に近い髪(剣士 #1b140f・バーサーカー等)は、どの光でも
  // 1 色の黒い塊(背面の「穴」)になっていた。色相は保ち、ごく暗い茶・紫の黒髪に上げる(VISUAL-DIRECTION-002 §3-3)
  hair:    { roughness: 0.46, metalness: 0,    shade: 'hair', minLight: 0.15 },
  cloth:   { roughness: 0.94, metalness: 0,    shade: 'cloth',   tex: 'cloth', rep: 3, bump: 0.018 },   // 外衣(パーカー・フード・ポケット)・素体
  inner:   { roughness: 0.96, metalness: 0,    shade: 'inner',   tex: 'cloth', rep: 4, bump: 0.014 },   // 内側・下に着る布(パンツ・インナー)
  hat:     { roughness: 0.92, metalness: 0,    shade: 'hat',   tex: 'cloth', rep: 2, bump: 0.016 },   // 布のキャップ
  fur:     { roughness: 1.00, metalness: 0,    shade: 'fur',     tex: 'fur',   rep: 2, bump: 0.05 },    // ネックゲイター(毛皮)
  canvas:  { roughness: 0.90, metalness: 0,    shade: 'cloth',   tex: 'cloth', rep: 5, bump: 0.026 },   // 厚手の綿(盗賊・バーサーカーのオーバーオール)
  knit:    { roughness: 0.98, metalness: 0,    shade: 'inner',   tex: 'cloth', rep: 6, bump: 0.03 },    // 編み(タートルネック)
  leather: { roughness: 0.48, metalness: 0,    shade: 'leather', tex: 'leather', rep: 2, bump: 0.06 },  // ベルト・ストラップ・ブーツ
  metal:   { roughness: 0.34, metalness: 0.85, shade: 'metal',   tex: 'metal', rep: 3, bump: 0.03, envMapIntensity: 1.0 },  // 膝・脛当て・胸当て・籠手・肩当て
  // 大剣(VR-1 は素材だけ。形は変えない)。色は WEAPON_FINISH の時と同じ Material の色のまま
  weaponSteel:     { roughness: 0.28, metalness: 0.90, shade: 'metal', envMapIntensity: 1.0 },
  weaponDarkSteel: { roughness: 0.40, metalness: 0.85, shade: 'metal', envMapIntensity: 0.8 },
  weaponTrim:      { roughness: 0.32, metalness: 0.85, shade: 'metal', envMapIntensity: 1.0 },
  weaponWood:      { roughness: 0.72, metalness: 0,    shade: 'leather' },   // 弓・杖・槍の柄の木
};
