// 衣装パターン(CHARACTER-VISUAL-REBUILD-002、DEC-055)。
//
// player-palette.js と同じ位置づけの「真のESモジュール」: 共有可変変数にも three にも依存しない
// 純粋なデータと純粋関数だけ。legacy/parts/*.js からは concat-plugin.js の HEADER 経由で import される。
//
//   main   … 新メイン衣装(第二世代)。8 職の既定
//   legacy … 旧衣装(第一世代)= CHARACTER-REBUILD-001 までの見た目。player-palette.js の表と
//            06-player-enemy.js の従来の組み立てをそのまま使う(この表は legacy を持たない)
//
// 衣装は見た目だけ。ステータス・判定・武器・モーションは衣装を読まない。

export const OUTFIT_KEYS = ['main', 'legacy'];
export const DEFAULT_OUTFIT = 'main';
export const OUTFIT_LABEL = { main: '新衣装', legacy: '旧衣装' };

/* セーブ・URL・メニューから来た値を、使える値へ。無い・不正な値は既定(main)へ戻す(旧セーブの互換) */
export function normalizeOutfit(v){
  return OUTFIT_KEYS.includes(v) ? v : DEFAULT_OUTFIT;
}
/* 開発用(?dev=1&outfit=legacy|main): テストが衣装を選んで始めるための入口。dev が無い URL では読まない */
export function outfitFromSearch(search){
  const q = new URLSearchParams(search || '');
  if(q.get('dev') !== '1') return null;
  const v = q.get('outfit');
  return OUTFIT_KEYS.includes(v) ? v : null;
}
export function nextOutfit(v){
  const i = OUTFIT_KEYS.indexOf(normalizeOutfit(v));
  return OUTFIT_KEYS[(i + 1) % OUTFIT_KEYS.length];
}
/* 8 職の行(上位職を含む)。影の旅人は対象外(常に legacy) */
export const MAIN_KEYS = ['warrior', 'battleKnight', 'rogue', 'berserker', 'mage', 'archmage', 'archer', 'hawkEye'];
export function outfitFor(outfit, charKey){
  return charKey === 'wanderer' ? 'legacy' : normalizeOutfit(outfit);
}

/* 役割。legacy の 7 役割(PLAYER_ROLES)に、新衣装で独立させる 5 役割を足す:
   leather 革(ベルト・ポーチ・手袋・ブーツの折り返し) / metal 金属(金具・防具) / cape 外套(マント・ケープ・頭巾)
   fur 毛皮 / orn 装飾(宝石・飾りの金具) / hair 髪(legacy は CLASSES の hairColor) */
export const MAIN_ROLES = ['main', 'sub', 'accent', 'layer', 'hat', 'trim', 'boot', 'leather', 'metal', 'cape', 'fur', 'orn', 'hair'];

/* 配色(本作独自の値。参考資料の配色は写さない)。割合の目安: ベース 60%(main / sub)・サブ 25%・アクセント 10%(accent)・
   装飾 5%(metal / orn)。上位職は inherit で基礎職を引き継ぎ、差分だけ書く。バーサーカーは盗賊を引き継がない
   (legacy の HDR-T5-8 と同じ考え)。
   main = オーバーサイズの上着 / sub = ボトム(カーゴ)/ layer = インナー・切り替えのパネル / accent = マフラー・フード
   cape = 外套(コート・ケープ・ポンチョ)/ hat = 帽子 / glow(orn)= 発光の魔術素子・飾り */
export const MAIN_PALETTE = {
  // 剣士: 生成りの上着 / 紺のカーゴ・インナー / 赤いマフラーとフード / 真鍮の金具 / 栗色の髪
  warrior: { main: 0xe4dccb, sub: 0x2b3145, accent: 0xb3342c, layer: 0x2f3c5e, hat: 0xb3342c, trim: 0xb48e4c, boot: 0x5a3c26,
    leather: 0x5e4029, metal: 0xb48e4c, cape: 0xb3342c, fur: 0xd8ccb2, orn: 0xc9a050, hair: 0x7a4a28 },
  // 戦騎士: 紺と白のロングコート / 明るい鋼の肩当て・脛当て / 金の縁
  battleKnight: { inherit: 'warrior', main: 0xe9e6de, cape: 0x2a3768, layer: 0x2a3768, metal: 0xc6ccd4, trim: 0xc8a14a, orn: 0xc8a14a },
  // 盗賊: 苔色のジャケット / 炭色のカーゴ / 黄土のフードとマフラー / 灰金の髪
  rogue: { main: 0x4f5a34, sub: 0x34343c, accent: 0xb89a3e, layer: 0x2e3328, hat: 0xb89a3e, trim: 0x8e9399, boot: 0x6a4a2c,
    leather: 0x6c4a2e, metal: 0x9da3ab, cape: 0xb89a3e, fur: 0xcdbf9f, orn: 0xb08a40, hair: 0xb98a52 },
  // バーサーカー: 焦げ茶の革のベスト / 炭色のカーゴ / 赤い腰布 / 生成りの毛皮 / 赤い髪
  berserker: { main: 0x4a3426, sub: 0x3a3634, accent: 0xa3322a, layer: 0x5c2a26, hat: 0xa3322a, trim: 0x77736c, boot: 0x48301f,
    leather: 0x3e2a1e, metal: 0x8e8b84, cape: 0xa3322a, fur: 0xe6dcc6, orn: 0xa8823c, hair: 0xc8442a },
  // 魔法使い: 紫のジャケット / 生成りの切り替え / 黄土のアクセント / 紺のスカート / 水色に光る素子 / 藤色の銀髪
  mage: { main: 0x5a4796, sub: 0x2d2f4e, accent: 0xd7b25a, layer: 0xece4d2, hat: 0x4b3c86, trim: 0xd2a94b, boot: 0x5a3c2a,
    leather: 0x5e4232, metal: 0xd2a94b, cape: 0xece4d2, fur: 0xe6dccb, orn: 0x8fe0ff, hair: 0xbcc0dc },
  // 魔導士: 白いロングコート / 紺の切り替え・ベレー / 金の装具 / 紫に光る徽章 / 銀髪
  archmage: { inherit: 'mage', main: 0xebe8e0, sub: 0x2e3354, layer: 0x2e3354, hat: 0x2e3354, cape: 0x3a3f68, accent: 0xd8b252,
    metal: 0xd8b252, trim: 0xd8b252, orn: 0xc4a0ff, hair: 0xd6d9e6 },
  // 弓師: 緑の短いジャケット(迷彩風の切り替え)/ 黄土のボトム / 茶のつば帽と赤い羽根 / 金茶の三つ編み
  archer: { main: 0x55703c, sub: 0x6b5a3c, accent: 0xc0543a, layer: 0x8a8a52, hat: 0x7a6234, trim: 0xa38355, boot: 0x5a3a22,
    leather: 0x6e4a2c, metal: 0xa2a6ac, cape: 0x3e5531, fur: 0xcfbf9c, orn: 0xc9a24b, hair: 0xd4a157 },
  // 鷹の目: 枯草色のポンチョ外套 / こげ茶の帽子 / 真鍮のゴーグル / 水色のレンズ
  hawkEye: { inherit: 'archer', main: 0x4e5a38, cape: 0xb59a58, hat: 0x5a4430, metal: 0xc2a160, trim: 0xc2a160, orn: 0x8ec8e0 },
};

export function resolveMainPalette(key){
  const row = MAIN_PALETTE[key];
  if(!row) return null;
  const base = row.inherit ? resolveMainPalette(row.inherit) : {};
  const out = Object.assign({}, base, row);
  delete out.inherit;
  return out;
}

/* 役割 → 素材(PLAYER_FINISH_VR1 のキー)。legacy と違い、ベルト = 革(色も革の行)・金具 = 金属を分ける */
const MAIN_FINISH_BASE = { main: 'cloth', sub: 'inner', accent: 'cloth', layer: 'inner', hat: 'hat', trim: 'metal', belt: 'leather',
  boot: 'leather', leather: 'leather', metal: 'metal', cape: 'cloth', fur: 'fur', orn: 'metal' };
export const MAIN_ROLE_FINISH = {
  warrior:      { ...MAIN_FINISH_BASE },
  battleKnight: { ...MAIN_FINISH_BASE },
  rogue:        { ...MAIN_FINISH_BASE, main: 'canvas' },
  berserker:    { ...MAIN_FINISH_BASE, main: 'canvas', sub: 'canvas' },
  mage:         { ...MAIN_FINISH_BASE, accent: 'knit', cape: 'inner' },
  archmage:     { ...MAIN_FINISH_BASE, accent: 'knit' },
  archer:       { ...MAIN_FINISH_BASE },
  hawkEye:      { ...MAIN_FINISH_BASE, cape: 'canvas' },
};
export function mainRoleFinish(key){ return MAIN_ROLE_FINISH[key] || null; }

/* 顔(PS1 の大きく印象的な目 + 少ない形の表情)。legacy の目の大きさは 0.72(T-4 の Human の確定値)。
   size: 目の大きさ / aspect: 白目の縦横比(legacy 1.28) / spacing: 間隔の倍率 / roll: 目尻の上げ下げ(rad、+ = 吊り目)
   pupil: 黒目の大きさの倍率 / brow: 眉 { tilt(rad、+ = 眉尻が上), lift(目の上の高さ × headR), len(× headR), thick(× headR) }
   上位職は基礎職の顔(同じ人物) */
export const MAIN_FACE = {
  warrior: { size: 0.86, aspect: 1.34, spacing: 1.02, roll: 0.02,  pupil: 1.08, brow: { tilt: 0.10,  lift: 0.27, len: 0.25, thick: 0.045 } },
  rogue:   { size: 0.84, aspect: 1.24, spacing: 1.00, roll: 0.10,  pupil: 1.00, brow: { tilt: 0.24,  lift: 0.26, len: 0.24, thick: 0.040 } },
  mage:    { size: 0.92, aspect: 1.40, spacing: 1.04, roll: -0.06, pupil: 1.14, brow: { tilt: -0.10, lift: 0.30, len: 0.22, thick: 0.034 } },
  archer:  { size: 0.88, aspect: 1.36, spacing: 1.00, roll: 0.04,  pupil: 1.10, brow: { tilt: 0.04,  lift: 0.28, len: 0.23, thick: 0.038 } },
};
export function mainFaceFor(classKey){ return MAIN_FACE[classKey] || MAIN_FACE.warrior; }

/* 髪(大きな束)。房 = [th, ph, len, wid, lift, back]
     th   頭の正面からの水平の角度(rad、+ = キャラの左)。ph = 頭の中心からの仰角(rad)
     len  長さ(× headR)、wid = 根元の幅(× headR)
     lift 先端を上へ反らす量(rad、+ = 上へ跳ねる、- = 垂れる)、back = 先端を後ろへ流す量(rad)
   shell: 頭の外殻の髪の隠れ判定のキー('none' = 被り物なし。被り物のある職は legacy と同じ判定を使う)
   上位職は基礎職の髪(魔導士の長い髪・戦騎士の額当ては上位職の部品で足す) */
const SPIKY = [
  // 前髪(額にかかる 3 本と目尻の 2 本)
  [0.00, 0.55, 0.62, 0.30, -0.55, -0.15], [0.34, 0.50, 0.60, 0.28, -0.45, -0.10], [-0.34, 0.50, 0.60, 0.28, -0.45, -0.10],
  [0.78, 0.30, 0.55, 0.26, -0.75, 0.05], [-0.78, 0.30, 0.55, 0.26, -0.75, 0.05],
  // 頭頂から後ろへ跳ねる房
  [0.20, 1.05, 0.78, 0.34, 0.55, 0.65], [-0.30, 1.00, 0.80, 0.34, 0.45, 0.70], [1.25, 0.80, 0.70, 0.32, 0.35, 0.55],
  [-1.25, 0.80, 0.70, 0.32, 0.35, 0.55],
  // 後ろ(外へ跳ねる)
  [2.30, 0.55, 0.72, 0.34, 0.25, 0.30], [-2.30, 0.55, 0.72, 0.34, 0.25, 0.30], [3.14, 0.70, 0.74, 0.36, 0.30, 0.25],
  [2.75, 0.15, 0.62, 0.30, -0.10, 0.10], [-2.75, 0.15, 0.62, 0.30, -0.10, 0.10],
];
export const MAIN_HAIR = {
  warrior: { shell: 'none', locks: SPIKY },
  // 盗賊: 頭巾の下から頬にかかる長めの前髪(片目寄り、非対称)
  rogue: { shell: 'rogue', locks: [
    [0.15, 0.42, 0.70, 0.30, -0.95, -0.05], [-0.30, 0.40, 0.62, 0.26, -0.85, -0.05], [0.62, 0.25, 0.72, 0.28, -1.05, 0.05],
    [-0.75, 0.22, 0.58, 0.26, -1.00, 0.05],
  ] },
  // 魔法使い: 帽子の下の柔らかいボブ(内巻き)
  mage: { shell: 'mage', locks: [
    [0.00, 0.42, 0.55, 0.32, -0.90, -0.10], [0.42, 0.38, 0.55, 0.30, -0.90, -0.05], [-0.42, 0.38, 0.55, 0.30, -0.90, -0.05],
    [1.10, 0.10, 0.70, 0.34, -1.20, 0.10], [-1.10, 0.10, 0.70, 0.34, -1.20, 0.10], [1.80, 0.05, 0.70, 0.36, -1.15, 0.15],
    [-1.80, 0.05, 0.70, 0.36, -1.15, 0.15], [2.50, 0.05, 0.68, 0.38, -1.10, 0.10], [-2.50, 0.05, 0.68, 0.38, -1.10, 0.10],
    [3.14, 0.05, 0.66, 0.40, -1.10, 0.05],
  ] },
  // 弓師: つば帽の下の前髪 + 後ろで結んだ尻尾(尻尾は弓師の部品で足す)
  archer: { shell: 'archer', locks: [
    [0.10, 0.45, 0.58, 0.28, -0.80, -0.10], [-0.30, 0.42, 0.56, 0.26, -0.75, -0.10], [0.70, 0.25, 0.58, 0.26, -0.95, 0.05],
    [-0.70, 0.25, 0.58, 0.26, -0.95, 0.05], [1.50, 0.15, 0.50, 0.30, -1.00, 0.10], [-1.50, 0.15, 0.50, 0.30, -1.00, 0.10],
  ] },
  // 上位職(同じ人物。基礎職の房に、上位職の髪型の差分を足す)
  battleKnight: { shell: 'none', locks: SPIKY },
  // バーサーカー: 上へ逆立つ太い房(額の布の上)
  berserker: { shell: 'rogue', locks: [
    [0.00, 0.80, 0.80, 0.36, 1.05, 0.25], [0.45, 0.75, 0.78, 0.34, 0.95, 0.30], [-0.45, 0.75, 0.78, 0.34, 0.95, 0.30],
    [1.10, 0.65, 0.74, 0.34, 0.80, 0.40], [-1.10, 0.65, 0.74, 0.34, 0.80, 0.40], [1.90, 0.65, 0.78, 0.36, 0.70, 0.55],
    [-1.90, 0.65, 0.78, 0.36, 0.70, 0.55], [2.60, 0.50, 0.80, 0.38, 0.55, 0.65], [-2.60, 0.50, 0.80, 0.38, 0.55, 0.65],
    [3.14, 0.45, 0.82, 0.40, 0.45, 0.70], [0.25, 0.40, 0.50, 0.26, -0.70, -0.05], [-0.70, 0.30, 0.48, 0.24, -0.80, 0.0],
  ] },
  // 魔導士: 魔法使いの前髪 + 背中へ届く長い後ろ髪
  archmage: { shell: 'mage', locks: [
    [0.00, 0.42, 0.55, 0.32, -0.90, -0.10], [0.42, 0.38, 0.55, 0.30, -0.90, -0.05], [-0.42, 0.38, 0.55, 0.30, -0.90, -0.05],
    [1.10, 0.10, 0.95, 0.34, -1.30, 0.10], [-1.10, 0.10, 0.95, 0.34, -1.30, 0.10], [1.80, 0.10, 1.40, 0.38, -1.35, 0.15],
    [-1.80, 0.10, 1.40, 0.38, -1.35, 0.15], [2.50, 0.15, 1.60, 0.40, -1.40, 0.10], [-2.50, 0.15, 1.60, 0.40, -1.40, 0.10],
    [3.14, 0.15, 1.70, 0.44, -1.42, 0.05],
  ] },
  // 鷹の目: 弓師の前髪 + ゴーグルの上で跳ねる房
  hawkEye: { shell: 'archer', locks: [
    [0.10, 0.45, 0.58, 0.28, -0.80, -0.10], [-0.30, 0.42, 0.56, 0.26, -0.75, -0.10], [0.70, 0.25, 0.58, 0.26, -0.95, 0.05],
    [-0.70, 0.25, 0.58, 0.26, -0.95, 0.05], [1.50, 0.15, 0.50, 0.30, -1.00, 0.10], [-1.50, 0.15, 0.50, 0.30, -1.00, 0.10],
    [0.30, 1.00, 0.62, 0.32, 0.45, 0.60], [-0.40, 0.95, 0.62, 0.32, 0.40, 0.65], [2.40, 0.60, 0.60, 0.32, 0.20, 0.35],
    [-2.40, 0.60, 0.60, 0.32, 0.20, 0.35],
  ] },
};
export function mainHairFor(classKey){ return MAIN_HAIR[classKey] || MAIN_HAIR.warrior; }

/* 職のデザインの要点(設計書 §5 の表と同じ。報告の見出しに使う) */
export const MAIN_CONCEPT = {
  warrior: 'バランス / 実用性: 跳ねる髪、生成りのオーバーサイズの上着、赤いマフラーとフード、ハーネス、紺のカーゴ',
  battleKnight: '防御 / 重厚感: 紺と白のロングコート、金属の肩当てと胸板、額当て、金の縁',
  rogue: '軽快 / 機動性: 被ったフード、大きく巻いたマフラー、短いカーゴと太腿のポーチ、X のハーネス',
  berserker: 'ワイルド / タフ: 逆立つ赤い髪、毛皮の襟の革ベスト、赤い腰布、大きな手袋',
  mage: '軽やか / 個性: 折れた三角帽、フード付きのオーバーサイズのジャケット、光る留め具、巻きスカート',
  archmage: '知的 / 複合装備: ベレー帽、白いロングコート、肩のケープ、光る徽章、本のホルスター',
  archer: 'フィールド / 機能性: 羽根付きのつば帽、三つ編み、短いジャケットと胸当て、ストラップ付きの矢筒',
  hawkEye: '観察 / 追跡: 額に上げたゴーグル、右が長いポンチョ外套、望遠鏡の筒、肩の鷹',
};
