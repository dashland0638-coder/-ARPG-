/* CHARACTER-PIPELINE-001: 衣装(コスチューム)の登録と選び方。

   各職に「新メイン衣装(Blender 製の GLB)」と「レガシー衣装(今までのコードで組む姿)」を並べて持つ。
   旧モデルは消さない・上書きしない(レガシー衣装として残る)。GLB を読めない時・上位職の転身中・
   まだ GLB の無い職は、いつでもレガシーへ戻る(見た目だけの切り替えで、判定・モーション・セーブの意味は変わらない)。

   セーブ互換: セーブには state.costumes = { <職のキー>: 'main' | 'legacy' } を純追加で入れる。
   キーの無い旧セーブ・値の壊れたセーブは「その職の既定」(DEFAULT_COSTUME)として読む。
   読み書きは sanitizeCostumes() を通す(知らない職・知らない値は捨てる)。

   純粋関数だけ(three / state に依存しない)。 */

export const COSTUME_MAIN = 'main';
export const COSTUME_LEGACY = 'legacy';
export const COSTUME_IDS = Object.freeze([COSTUME_MAIN, COSTUME_LEGACY]);

/* 8 職の系列(基礎職 4 + 上位職 4)。上位職は基礎職の行を使う(転身の装飾がレガシーの体に載るため、
   新メイン衣装は基礎職の姿の時だけ使う: activeCostume の job 判定) */
export const COSTUME_CLASS_KEYS = Object.freeze(['warrior', 'mage', 'archer', 'rogue']);

/* 新メイン衣装の資産。url は public/ からの相対(実行時に BASE_URL を前へ付ける)。
   status: 'ready' = GLB があり、ゲームで使う / 'planned' = 横展開の予定(GLB はまだ無い → レガシーのまま)。
   budget はモバイルの上限(tests/unit/character-glb-asset.test.js が GLB の実測と照合する) */
export const MAIN_COSTUMES = Object.freeze({
  warrior: Object.freeze({
    id: 'warrior_main', status: 'ready', label: '剣士・新メイン(リメイク)',
    url: 'models/characters/warrior/warrior_main.glb',
    // DESIGN-SOURCE-OF-TRUTH-001(CHARACTER-REBUILD-004-B): 出荷中の GLB の版。version = GLB の sha256 の先頭 12 桁
    // (tests/unit/character-glb-asset.test.js が実物と照合する: GLB を替えて版を替え忘れると失敗する)。
    // 実行時の URL に ?v=<version> を付け、ブラウザの古い控えを使わない。design = 見た目の世代(新デザインで替える)
    version: 'bf5e2df89d6a', design: 'v4-olive-jacket',
    weaponKey: 'greatsword', weaponNode: 'weapon_greatsword',
    budget: Object.freeze({ tris: 30000, lod1Tris: 16000, lod2Tris: 4500, materials: 1, meshes: 4, textureMax: 1024, bytes: 2_800_000 }),
  }),
  mage:   Object.freeze({ id: 'mage_main',   status: 'planned', label: '魔法使い・新メイン', url: null }),
  archer: Object.freeze({ id: 'archer_main', status: 'planned', label: '弓師・新メイン',     url: null }),
  rogue:  Object.freeze({ id: 'rogue_main',  status: 'planned', label: '盗賊・新メイン',     url: null }),
});

/* 新メインが用意できている職だけ既定を 'main' にする(新メイン衣装を既定パターンとして追加する。
   まだの職は 'legacy') */
export function defaultCostume(classKey){
  const m = MAIN_COSTUMES[classKey];
  return m && m.status === 'ready' ? COSTUME_MAIN : COSTUME_LEGACY;
}

/* 実行時に読む URL(public/ からの相対 + 版の印)。版の無い資産は url のまま */
export function costumeAssetPath(def){
  if(!def || !def.url) return null;
  return def.version ? `${def.url}?v=${def.version}` : def.url;
}

/* 表示中の衣装を DOM に書く値(通常プレイ・テストモードの両方で同じ書式。E2E が両方で読んで比べる) */
export function costumeMarker(mode, def){
  if(mode !== COSTUME_MAIN || !def) return COSTUME_LEGACY;
  return `${COSTUME_MAIN}:${def.id}:${def.design || '-'}:${def.version || '-'}`;
}

export function hasMainCostume(classKey){
  const m = MAIN_COSTUMES[classKey];
  return !!(m && m.status === 'ready' && m.url);
}

/* セーブ・設定から読んだ値を整える。知らない職・知らない値は落とす(壊れたセーブで落ちない) */
export function sanitizeCostumes(raw){
  const out = {};
  if(!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for(const k of COSTUME_CLASS_KEYS){
    if(COSTUME_IDS.includes(raw[k])) out[k] = raw[k];
  }
  return out;
}

/* その職で選ばれている衣装(セーブに無ければ既定) */
export function selectedCostume(costumes, classKey){
  const v = costumes && costumes[classKey];
  return COSTUME_IDS.includes(v) ? v : defaultCostume(classKey);
}

/* 実際に表示する衣装。新メインは「選ばれている」「基礎職の姿(上位職の転身中でない)」「影の旅人でない」
   「GLB が読めた」の全部が揃った時だけ。どれかが欠ければレガシー */
export function activeCostume({ costumes, classKey, job = null, charKey = null, assetReady = false }){
  if(charKey) return COSTUME_LEGACY;
  if(job) return COSTUME_LEGACY;
  if(!hasMainCostume(classKey)) return COSTUME_LEGACY;
  if(selectedCostume(costumes, classKey) !== COSTUME_MAIN) return COSTUME_LEGACY;
  return assetReady ? COSTUME_MAIN : COSTUME_LEGACY;
}

/* メニューの切り替え: main ↔ legacy。新メインの無い職は legacy のまま */
export function toggledCostumes(costumes, classKey){
  const next = Object.assign({}, sanitizeCostumes(costumes));
  if(!hasMainCostume(classKey)){ next[classKey] = COSTUME_LEGACY; return next; }
  next[classKey] = selectedCostume(costumes, classKey) === COSTUME_MAIN ? COSTUME_LEGACY : COSTUME_MAIN;
  return next;
}

/* 新メインを使う URL か(?dev=1&costume=main)。剣士の新メイン(CHARACTER-PIPELINE-001)は顔が未承認なので、
   通常プレイには出さない(通常プレイの姿は REVIEW_NEXT)。設定の「衣装」の行もこの URL だけ(DEC-067 N-42) */
export function mainCostumeRequested(search){
  try {
    const q = new URLSearchParams(search || '');
    return q.get('dev') === '1' && q.get('costume') === 'main';
  } catch(e){ return false; }
}

export function costumeLabel(id){
  return id === COSTUME_MAIN ? '新メイン' : 'レガシー';
}

/* CHARACTER-REBUILD-004-G: 作業用モデルの実機確認(iPhone)。通常プレイ・出荷済み GLB・セーブには関わらない。
   ・?dev=1&body=sheet&costume=review の時だけ、剣士(基礎職)の姿に作業用の GLB を載せる(設定画の体の骨格で作った GLB)
   ・GLB は art/characters/warrior/review/ に置き、PR のプレビューのビルドと開発サーバーだけが dev-review/ に出す
     (vite.config.js devReviewAssets。main の公開版の dist には入らない)
   ・読み込み・取り付けに失敗したら、古い姿を出さずに体を隠し、画面に赤い帯で知らせる(20-character-costume.js)
   version = GLB の sha256 の先頭 12 桁(tests/unit/character-review-costume.test.js が実物と照合する) */
export const REVIEW_COSTUMES = Object.freeze({
  warrior: Object.freeze({
    id: 'warrior_wm4_sheet', status: 'review', label: '剣士・作業用(実機確認)',
    url: 'dev-review/warrior_wm4_sheet.glb', source: 'art/characters/warrior/review/warrior_wm4_sheet.glb',
    file: 'warrior_wm4_sheet.glb', commit: 'afe69df', bytes: 2792664,
    version: '0fdb7c51caad', design: 'review-wm4-sheet-005a2',
    weaponKey: 'greatsword', weaponNode: 'weapon_greatsword',
  }),
});

/* CHARACTER-REBUILD-010: 新世代の剣士(設定画から造形し直した体・髪・衣装 + 顔のテクスチャ)。比較の E。
   作り方は tools/blender/nextgen/。Human が 4 職とも採用し(2026-12-23、DEC-067 N-42)、通常プレイの姿になった
   (nextLookOn)。基礎職だけ: 上位職・影の旅人は今までの姿。名前の REVIEW_ は比較の時からのまま。
   atlasFace: 顔は 3×3 の表情の絵(1 枚)を持つ別メッシュ(render/atlas-face.js)
   meshopt: 頂点を詰めた GLB(tools/blender/nextgen/pack.py)
   outline: 輪郭線の太さの倍率(形の陰影が細かいので、線はレガシーより細く) */
export const REVIEW_NEXT = Object.freeze({
  warrior: Object.freeze({
    id: 'warrior_next', status: 'ready', label: '剣士・新世代',
    url: 'models/characters/warrior/warrior_next.glb', source: 'public/models/characters/warrior/warrior_next.glb',
    file: 'warrior_next.glb', commit: 'REBUILD-NEXT', bytes: 2051576,
    version: 'dd13ae875849', design: 'next-warrior-hair-01', atlasFace: true, meshopt: true, outline: 0.3, shading: 'atlasNext',
    // 見た目は左腰の剣(抜いて使う)。weaponKey は差し替える先のゲームの武器の種類のまま(判定・性能は大剣)
    weaponKey: 'greatsword', weaponNode: 'weapon_sword', hipSword: true,
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 5, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // 盗賊: 左右の手に短い刃を 1 本ずつ(offhandNode = もう一方の手)。武器が 2 本なのでメッシュは 6
  rogue: Object.freeze({
    id: 'rogue_next', status: 'ready', label: '盗賊・新世代',
    url: 'models/characters/rogue/rogue_next.glb', source: 'public/models/characters/rogue/rogue_next.glb',
    file: 'rogue_next.glb', commit: 'REBUILD-NEXT', bytes: 2028344,
    version: 'd55404b3c281', design: 'next-rogue-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'dualblades', weaponNode: 'weapon_knife', offhandNode: 'weapon_dagger',
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 6, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // 弓師: 弓(weaponNode)と、番える矢(arrowNode)。弦は今のゲームの 2 本の線を使う
  archer: Object.freeze({
    id: 'archer_next', status: 'ready', label: '弓師・新世代',
    url: 'models/characters/archer/archer_next.glb', source: 'public/models/characters/archer/archer_next.glb',
    file: 'archer_next.glb', commit: 'REBUILD-NEXT', bytes: 2354436,
    version: '2018580e1f23', design: 'next-archer-hair-01', atlasFace: true, meshopt: true, outline: 0.3, shading: 'atlasNext',
    weaponKey: 'shortbow', weaponNode: 'weapon_bow', arrowNode: 'weapon_arrow',
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 6, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // 魔法使い: 背より長い杖(片手)。武器は 1 本
  mage: Object.freeze({
    id: 'mage_next', status: 'ready', label: '魔法使い・新世代',
    url: 'models/characters/mage/mage_next.glb', source: 'public/models/characters/mage/mage_next.glb',
    file: 'mage_next.glb', commit: 'REBUILD-NEXT', bytes: 2177608,
    version: '0a784a220d99', design: 'next-mage-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'staff', weaponNode: 'weapon_staff',
    lining: Object.freeze([0.085, 0.040, 0.175]),   // 外套と袖の裏の紫(線形)
    follow: Object.freeze({ capeR: 'elbowR' }),   // 杖を持つ手の深い袖の袋
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 5, textureMax: 2048, bytes: 2_800_000 }),
  }),
});

/* 上位職の新しい姿。キー = state.job。classKey = 元の基礎職、look = 体・動きの表の名前(core/body-proportion.js makeSheetRowFor /
   20-character-costume.js NEXT_CLASS)。status 'review' = まだ採用していない: ?dev=1&body=sheet&costume=next の時だけ出し、
   GLB は PR のプレビューと開発サーバーだけが dev-review/ に出す。採用したら 'ready' にして public/models/ へ移す */
export const REVIEW_JOBS = Object.freeze({
  // 戦騎士(Human が採用、2026-12-24、DEC-067 N-49): 背中の特大剣(片手)と、左の前腕の盾(offhandNode。見た目だけで、防御の性能は無い。offhandOut = 袖が面を突き抜けない分だけ前へ、m)
  battleKnight: Object.freeze({
    id: 'warknight_next', status: 'ready', label: '戦騎士・新世代', job: 'battleKnight', classKey: 'warrior', look: 'warknight',
    url: 'models/characters/warknight/warknight_next.glb', source: 'public/models/characters/warknight/warknight_next.glb',
    file: 'warknight_next.glb', commit: 'REBUILD-NEXT', bytes: 2369884,
    version: '8a863eedcf45', design: 'next-warknight-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'greatsword', weaponNode: 'weapon_sword', offhandNode: 'weapon_shield', offhandOut: 0.074, shield: true, hipSword: true, follow: Object.freeze({ sheath: 'waist' }),
    lining: Object.freeze([0.035, 0.050, 0.150]),   // 外套とフードの裏の紺(線形)
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 6, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // 鷹の目: 大弓(背中に納める)と、別に動く鷹(extraNodes。render/hawk.js が組む)。Human が採用(2026-12-24、DEC-067 N-52)
  hawkEye: Object.freeze({
    id: 'hawkeye_next', status: 'ready', label: '鷹の目・新世代', job: 'hawkEye', classKey: 'archer', look: 'hawkeye',
    url: 'models/characters/hawkeye/hawkeye_next.glb', source: 'public/models/characters/hawkeye/hawkeye_next.glb',
    file: 'hawkeye_next.glb', commit: 'REBUILD-NEXT', bytes: 2654644,
    version: '97420630d7eb', design: 'next-hawkeye-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'shortbow', weaponNode: 'weapon_bow', arrowNode: 'weapon_arrow', extraNodes: Object.freeze(['hawk_perched', 'hawk_body', 'hawk_wing', 'hawk_tip']),
    lining: Object.freeze([0.420, 0.150, 0.030]),   // 外套とフードの裏の橙(線形)。outlinePush: 重なる布と深いひだで、粗い輪郭線の殻が表へ出るので、奥へ下げる量を大きくする
    budget: Object.freeze({ tris: 50400, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 10, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // 魔導士: 本と素手(杖は持たない)。本は背(weaponNode)と、2 度使う片側・めくれる頁(extraNodes。20-character-costume.js dressCostumeBook)。Human が採用(2026-12-24、DEC-067 N-54)
  archmage: Object.freeze({
    id: 'archmage_next', status: 'ready', label: '魔導士・新世代', job: 'archmage', classKey: 'mage', look: 'archmage',
    url: 'models/characters/archmage/archmage_next.glb', source: 'public/models/characters/archmage/archmage_next.glb',
    file: 'archmage_next.glb', commit: 'REBUILD-NEXT', bytes: 1811184,
    version: '2200d7f4e201', design: 'next-archmage-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'staff', weaponNode: 'weapon_book', extraNodes: Object.freeze(['book_half', 'book_page']), book: true,
    lining: Object.freeze([0.135, 0.070, 0.290]),   // 外套とフードの裏の紫(線形)
    follow: Object.freeze({ hairB: 'waist', ahoge: 'waist' }),   // 三つ編みは頭ではなく胸に付いて行く
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 7, textureMax: 2048, bytes: 2_800_000 }),
  }),
  // バーサーカー: 背中の斧(R の手)と、右の腰の幅広の刃(offhandNode、L の手)。Human が採用(2026-12-24、DEC-067 N-55)
  berserker: Object.freeze({
    id: 'berserker_next', status: 'ready', label: 'バーサーカー・新世代', job: 'berserker', classKey: 'rogue', look: 'berserker',
    url: 'models/characters/berserker/berserker_next.glb', source: 'public/models/characters/berserker/berserker_next.glb',
    file: 'berserker_next.glb', commit: 'REBUILD-NEXT', bytes: 2674392,
    version: 'fc69b4c781f3', design: 'next-berserker-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: 'dualblades', weaponNode: 'weapon_axe', offhandNode: 'weapon_blade', offhandTrue: true,
    lining: Object.freeze([0.048, 0.040, 0.050]), liningRed: true,   // 赤い上着と袖の裏の黒(線形)
    follow: Object.freeze({ sheath: 'waist' }),
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 6, textureMax: 2048, bytes: 2_800_000 }),
  }),
});
/* 職の表に無い主人公(charKey を持つ影の旅人)の新しい姿。形は REVIEW_JOBS と同じ。武器は無い(DEC-034) */
export const REVIEW_CHARS = Object.freeze({
  // 影の旅人: Human が採用(2026-12-25、DEC-067 N-56)
  wanderer: Object.freeze({
    id: 'wanderer_next', status: 'ready', label: '影の旅人・新世代', char: 'wanderer', classKey: 'warrior', look: 'wanderer',
    url: 'models/characters/wanderer/wanderer_next.glb', source: 'public/models/characters/wanderer/wanderer_next.glb',
    file: 'wanderer_next.glb', commit: 'REBUILD-NEXT', bytes: 2489792,
    version: '14d912313ec5', design: 'next-wanderer-hair-01', atlasFace: true, meshopt: true, outline: 0.3, outlinePush: 0.16, shading: 'atlasNext',
    weaponKey: null,
    budget: Object.freeze({ tris: 46500, lod1Tris: 18500, lod2Tris: 4600, materials: 2, meshes: 4, textureMax: 2048, bytes: 2_800_000 }),
  }),
});
/* CHARACTER-FACE-REBUILD-001: 顔を立体から作り直した姿(tools/blender/nextgen/facesculpt.py)の見比べ用。キー = 職(上位職は job、影の旅人は charKey)。
   new = まだ採用していない新しい顔(?dev=1&face=new。今は無い)、old = 採用した職の、作り直す前の顔(?dev=1&face=old)。
   old・prev の GLB は手元の開発サーバーだけにある。PR のプレビューでは読めないので、今の姿のままになる(容量の上限のため)。
   prev = 顔は今と同じで、作り直す前の髪(CHARACTER-HAIR-REBUILD-001、?dev=1&face=prev)。新しい髪は Human が採用(2026-12-26、DEC-067 N-70)。
   どれも REVIEW_NEXT(上位職は REVIEW_JOBS、影の旅人は REVIEW_CHARS)の代わりに出し、体・衣装・動きは同じ(old は顔と髪、prev は髪だけが違う)。GLB は PR のプレビューと開発サーバーだけに出る
   (vite.config.js REVIEW_ASSETS)。version = sha256 の先頭 12 桁。剣士・弓師・鷹の目・戦騎士・バーサーカー・魔法使い・魔導士・影の旅人・盗賊の新しい顔は Human が採用(2026-12-26、DEC-067 N-58〜68) */
const sculptFace = (who, k, label, bytes, version, base = REVIEW_NEXT[who], more = {}) => Object.freeze({
  ...base, ...more, sculpt: k, label, bytes, version, design: 'face-' + k,
  url: `dev-review/${who}_face_${k}.glb`, source: `art/characters/${who}/review/${who}_face_${k}.glb`, file: `${who}_face_${k}.glb`,
});
export const REVIEW_SCULPTS = Object.freeze({
  warrior: Object.freeze({ old: sculptFace('warrior', 'old', '剣士・作り直す前の顔', 2166480, 'e3c1954021b1'),
    prev: sculptFace('warrior', 'prev', '剣士・作り直す前の髪', 2274120, 'a74dbc14fa39') }),
  archer: Object.freeze({ old: sculptFace('archer', 'old', '弓師・作り直す前の顔', 2543828, '846d8beb65a4'),
    prev: sculptFace('archer', 'prev', '弓師・作り直す前の髪', 2552992, 'e6be49eb580c') }),
  hawkEye: Object.freeze({ old: sculptFace('hawkeye', 'old', '鷹の目・作り直す前の顔', 2782524, '6dc8127ae6ed', REVIEW_JOBS.hawkEye),
    prev: sculptFace('hawkeye', 'prev', '鷹の目・作り直す前の髪', 2762384, 'ca21740ee9f1', REVIEW_JOBS.hawkEye) }),
  // outlinePush: 新しい顔は耳の前の継ぎ目に輪郭線が点線で出たので奥へ下げた。前の顔は元の量のまま
  battleKnight: Object.freeze({ old: sculptFace('warknight', 'old', '戦騎士・作り直す前の顔', 2312748, '93ac27c9e09b', REVIEW_JOBS.battleKnight, { outlinePush: undefined }),
    prev: sculptFace('warknight', 'prev', '戦騎士・作り直す前の髪', 2466088, '55fe8ad92a14', REVIEW_JOBS.battleKnight) }),
  berserker: Object.freeze({ old: sculptFace('berserker', 'old', 'バーサーカー・作り直す前の顔', 2615216, '2d54d07431cd', REVIEW_JOBS.berserker),
    prev: sculptFace('berserker', 'prev', 'バーサーカー・作り直す前の髪', 2711088, '07b1f14b4948', REVIEW_JOBS.berserker) }),
  mage: Object.freeze({ old: sculptFace('mage', 'old', '魔法使い・作り直す前の顔', 2284540, 'bc4dcac1cab6', undefined, { outlinePush: undefined }),
    prev: sculptFace('mage', 'prev', '魔法使い・作り直す前の髪', 2323100, '82df839f6dcf') }),
  archmage: Object.freeze({ old: sculptFace('archmage', 'old', '魔導士・作り直す前の顔', 1774492, '390bcec4854b', REVIEW_JOBS.archmage),
    prev: sculptFace('archmage', 'prev', '魔導士・作り直す前の髪', 1826588, '6930d98886a2', REVIEW_JOBS.archmage) }),
  wanderer: Object.freeze({ old: sculptFace('wanderer', 'old', '影の旅人・作り直す前の顔', 2776524, '88ec5d167bc7', REVIEW_CHARS.wanderer),
    prev: sculptFace('wanderer', 'prev', '影の旅人・作り直す前の髪', 2755160, '9064d6ec7143', REVIEW_CHARS.wanderer) }),
  rogue: Object.freeze({ old: sculptFace('rogue', 'old', '盗賊・作り直す前の顔', 2102492, 'ee534861e7d6', undefined, { outlinePush: undefined }),
    prev: sculptFace('rogue', 'prev', '盗賊・作り直す前の髪', 2119168, '2b4235e1a00d') }),
});
export function sculptFaceDef(search, classKey, job = null){
  try {
    const q = new URLSearchParams(search || ''), who = job || classKey || '', of = Object.hasOwn(REVIEW_SCULPTS, who) ? REVIEW_SCULPTS[who] : null;
    const k = q.get('face') || '';
    return q.get('dev') === '1' && of && Object.hasOwn(of, k) && (!job || of[k].classKey === classKey) ? of[k] : null;
  } catch(e){ return null; }
}

/** 影の旅人の新しい姿の登録。出さない時・ほかの職は null */
export function charLookDef(search, charKey){
  const d = charKey && Object.prototype.hasOwnProperty.call(REVIEW_CHARS, charKey) ? REVIEW_CHARS[charKey] : null;
  return d && (d.status === 'ready' ? nextLookOn(search) : reviewNextRequested(search)) ? d : null;
}
/** その上位職の新しい姿を出すか。採用前(status 'review')は比較の URL だけ */
export function jobLookOn(search, job){
  const d = job ? REVIEW_JOBS[job] : null;
  return !!d && (d.status === 'ready' ? nextLookOn(search) : reviewNextRequested(search));
}

/* ?dev=1&body=sheet&costume=next */
export function reviewNextRequested(search){
  try {
    const q = new URLSearchParams(search || '');
    return q.get('dev') === '1' && q.get('body') === 'sheet' && q.get('costume') === 'next';
  } catch(e){ return false; }
}
/* 採用した新しい姿(REVIEW_NEXT)を出すか。通常プレイはいつも true。?dev=1 の時だけ、ほかの姿を選ぶ URL で外せる:
   costume=old(今までの姿)/ legacy・review・main、face=hybrid・texture(比較の A〜D)、body=sheet だけ(体の確認) */
export function nextLookOn(search){
  try {
    const q = new URLSearchParams(search || '');
    if(q.get('dev') !== '1') return true;
    const c = q.get('costume');
    if(c && c !== 'next') return false;
    if(q.get('face') === 'hybrid' || q.get('face') === 'texture') return false;
    return !(q.get('body') === 'sheet' && c !== 'next');
  } catch(e){ return true; }
}
/* 作業用の GLB をその職へ付ける URL なら、その登録(B = REVIEW_COSTUMES / E = REVIEW_NEXT)。どちらでもなければ null */
export function reviewCostumeDef(search, classKey = 'warrior', job = null){
  if(nextLookOn(search) && job && REVIEW_JOBS[job] && REVIEW_JOBS[job].classKey === classKey) return jobLookOn(search, job) ? sculptFaceDef(search, classKey, job) || REVIEW_JOBS[job] : null;
  if(nextLookOn(search)) return sculptFaceDef(search, classKey, job) || REVIEW_NEXT[classKey] || null;
  return reviewCostumeRequested(search) ? REVIEW_COSTUMES[classKey] || null : null;
}

/* ?dev=1&body=sheet&costume=review(この 3 つが揃った時だけ)。search: location.search */
export function reviewCostumeRequested(search){
  try {
    const q = new URLSearchParams(search || '');
    return q.get('dev') === '1' && q.get('body') === 'sheet' && q.get('costume') === 'review';
  } catch(e){ return false; }
}

/* CHARACTER-REBUILD-006: 旧・新・ハイブリッドの比較(テストモードだけ。出荷の資産・登録は変えない)
   A = 本番の剣士(main の公開版と同じ、コードで組むレガシーの姿)    ?dev=1&costume=legacy
   B = 作業用の再構築モデル(warrior_wm4_sheet.glb、設定画の体)      ?dev=1&body=sheet&costume=review
   C = ハイブリッド(A の姿のまま、頭のメッシュだけ顔を作り直した版) ?dev=1&face=hybrid
   C の頭は public/ に置かない(vite.config.js REVIEW_ASSETS: PR のプレビューと手元の開発サーバーだけ) */
export const REVIEW_FACES = Object.freeze({
  warrior: Object.freeze({
    id: 'warrior_hybrid_head', label: '剣士・ハイブリッドの頭(比較用)',
    url: 'dev-review/warrior_hybrid_head.glb', source: 'art/characters/warrior/hybrid/warrior_hybrid_head.glb',
    file: 'warrior_hybrid_head.glb', version: 'e93cae16c4db', bytes: 78032, design: 'hybrid-face-006a',
  }),
});

/* CHARACTER-REBUILD-007: D = A の姿で、顔のメッシュ(UV 付き)に目・眉・口をテクスチャで描く版   ?dev=1&face=texture */
export const REVIEW_TEXFACES = Object.freeze({
  warrior: Object.freeze({
    id: 'warrior_texface_head', label: '剣士・顔テクスチャの頭(比較用)', mesh: 'HeadTexFace',
    url: 'dev-review/warrior_texface_head.glb', source: 'art/characters/warrior/texface/warrior_texface_head.glb',
    file: 'warrior_texface_head.glb', version: '36fb2eb801de', bytes: 100532, design: 'texface-008a',
  }),
});

export const REVIEW_MODELS = Object.freeze([
  Object.freeze({ key: 'A', label: 'A 本番(旧)', query: '?dev=1&costume=legacy' }),
  Object.freeze({ key: 'B', label: 'B 再構築(新)', query: '?dev=1&body=sheet&costume=review' }),
  Object.freeze({ key: 'C', label: 'C ハイブリッド', query: '?dev=1&face=hybrid' }),
  Object.freeze({ key: 'D', label: 'D 顔テクスチャ', query: '?dev=1&face=texture' }),
  Object.freeze({ key: 'E', label: 'E 新世代', query: '?dev=1&body=sheet&costume=next' }),
]);

/* 比較のどのモデルか(A / B / C / D / E)。どれでもなければ null。B は reviewCostumeRequested と同じ条件 */
export function reviewModelRequested(search){
  try {
    const q = new URLSearchParams(search || '');
    if(q.get('dev') !== '1') return null;
    if(reviewCostumeRequested(search)) return 'B';
    if(reviewNextRequested(search)) return 'E';
    if(q.get('face') === 'hybrid') return 'C';
    if(q.get('face') === 'texture') return 'D';
    if(q.get('costume') === 'legacy') return 'A';
    return null;
  } catch(e){ return null; }
}
