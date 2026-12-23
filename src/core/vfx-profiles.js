/* 戦闘・環境エフェクトの表(EFFECT-REBUILD-001、設計 .ai/design/EFFECT-REBUILD-001-design.md)。

   ■ 何のための表か
   これまでのヒット演出は全職業・全攻撃で同じ火花 1 種類、属性は色違いだけ、予兆の輪は満ち方が一様だった。
   ここでは「何で・どう当たったか」「どの属性か」「どれだけ危険か」を、形・動き・時間変化で描き分けるための値を持つ。

     VFX_QUALITY      … 画質(軽量 / 標準 / 高)ごとの密度の予算。重要な情報(閃光・衝撃の輪・予兆)は画質で消さない
     CLASS_VFX        … 8 職(+ 影の旅人)の軌跡(剣筋)と命中の表現。武器の重さ・速さ・戦い方に合わせる
     ELEMENT_VFX      … 既存のスキルに在る属性 8 種の、粒の動き・衝撃の形・色の層。色違いで済ませない
     SKILL_ELEMENT    … 既存のスキルのキー → 属性(新しい属性・スキルは足さない)
     TELEGRAPH_TIERS  … 予兆の段階(通常 / 強敵 / ボス / ボスの大技)。満ちる最後の一拍の「確定」の合図と、着弾の強さ

   ■ 守ること
   ・見た目だけ。判定・範囲・時間・ダメージ・AI・スキルの効果には一切関わらない(ここから返す値はどれも描画の値)
   ・予兆の見た目は輪の半径の内側だけ(telegraphLook の倍率は 1 を超えない)。満ちる時刻は呼び出し側の進み具合のまま
   ・点光源を使わない(光の値は無い)

   state・THREE・scene に依存しない(ARCHITECTURE.md の core/ の作法)。 */

/* ---------------- 画質の予算 ----------------
   描画の数(InstancedMesh・Points・プールのメッシュ)は画質によらず一定。画質で変わるのは「同時に動く粒の数」だけ。
   floor は軽量でも必ず残す最低数(命中・属性の読みに要る分)。 */
export const VFX_QUALITY = Object.freeze([
  Object.freeze({ label: '軽量', particleMul: 0.5, streakCap: 40, shardCap: 20, moteCap: 48, atmosphereMul: 0.5, projectileTrailStep: 3, edgeLine: true }),
  Object.freeze({ label: '標準', particleMul: 0.8, streakCap: 72, shardCap: 40, moteCap: 96, atmosphereMul: 0.8, projectileTrailStep: 2, edgeLine: true }),
  Object.freeze({ label: '高',   particleMul: 1.0, streakCap: 96, shardCap: 64, moteCap: 160, atmosphereMul: 1.0, projectileTrailStep: 1, edgeLine: true }),
]);
/* 描画側が起動時に確保する数(= 高の上限)。画質を上げ下げしても作り直さない */
export const VFX_CAPACITY = Object.freeze({ streaks: 96, shards: 64, motes: 160, rings: 14, flashes: 10, crescents: 10 });

export function vfxQuality(idx){
  const i = Number.isInteger(idx) ? Math.max(0, Math.min(VFX_QUALITY.length - 1, idx)) : 1;
  return VFX_QUALITY[i];
}

/* 粒の数を画質に合わせる。floor は軽量でも下回らない最低数(0 なら消えてよい装飾) */
export function scaledCount(base, qualityIdx, floor){
  const q = vfxQuality(qualityIdx);
  const f = Math.max(0, floor | 0);
  const n = Math.round(Math.max(0, base) * q.particleMul);
  return Math.max(Math.min(f, Math.round(Math.max(0, base))), n);
}

/* ---------------- 8 職の表現 ----------------
   trail   … 刃の軌跡。band = 刃の上の帯(柄 0 → 刃先 1)、segs = 残す長さ(最大 16)、alpha = 帯の濃さ、
             edge = 刃先の剣筋の線の濃さ、color / edgeColor = 帯と剣筋の色、echo = 残像(素早い職)
   impact  … 命中の形。kind は描画側の形の組み合わせ:
               cut      三日月 1 本(剣筋)+ 筋状の火花
               heavy    幅広の三日月 + 床の衝撃の輪 + 破片(重い一撃)
               quick    細い三日月 2 本の交差(X)+ 速い筋
               cleave   大きな三日月 + 大きな衝撃の輪 + 破片 + 火の粉(斧)
               arcane   魔力の弾け(閃光 + 床の符の輪 + 立ち昇る粒)
               rune     回る六芒の符の輪 + 渦を巻いて昇る粒(高度な魔法)
               arrow    射線の向きへ散る筋 + 小さな穿ちの輪
               pierce   的を貫く長い一筋 + 鋭い閃光(精密)
               shadow   影の筋が沈む(影の旅人)
             crescent = 三日月の大きさ(m)、ring = 衝撃の輪の半径(m、0 = 無し)、streaks / shards / motes = 粒の数(高画質の時)、
             flash = 閃光の大きさ(m)、color = 主の色、hot = 芯の色(白に近い)、life = 演出の長さ(秒)
   weight は「重さ」の目安(描画の時間と大きさの係数。ヒットストップ・揺れ・判定には使わない) */
export const CLASS_VFX = Object.freeze({
  warrior: Object.freeze({
    label: '剣士', weight: 1.0,
    trail: Object.freeze({ band: [0.30, 1.0], segs: 14, alpha: 0.30, edge: 0.85, color: 0xc9d4e6, edgeColor: 0xffffff, echo: false }),
    impact: Object.freeze({ kind: 'cut', crescent: 1.25, ring: 0.0, streaks: 7, shards: 0, motes: 0, flash: 0.9, color: 0xffd7a0, hot: 0xfff6e4, life: 0.26 }),
  }),
  battleKnight: Object.freeze({
    label: '戦騎士', weight: 1.35,
    trail: Object.freeze({ band: [0.18, 1.0], segs: 16, alpha: 0.34, edge: 0.75, color: 0xe8c878, edgeColor: 0xfff2c8, echo: false }),
    impact: Object.freeze({ kind: 'heavy', crescent: 1.55, ring: 1.35, streaks: 8, shards: 5, motes: 0, flash: 1.15, color: 0xffcf6a, hot: 0xfff4d0, life: 0.38 }),
  }),
  rogue: Object.freeze({
    label: '盗賊', weight: 0.7,
    trail: Object.freeze({ band: [0.45, 1.0], segs: 8, alpha: 0.26, edge: 0.95, color: 0x9be0b4, edgeColor: 0xf0fff6, echo: true }),
    impact: Object.freeze({ kind: 'quick', crescent: 0.85, ring: 0.0, streaks: 6, shards: 0, motes: 0, flash: 0.6, color: 0xb8f0cc, hot: 0xffffff, life: 0.18 }),
  }),
  berserker: Object.freeze({
    label: 'バーサーカー', weight: 1.6,
    trail: Object.freeze({ band: [0.10, 1.0], segs: 16, alpha: 0.38, edge: 0.65, color: 0xd8583c, edgeColor: 0xffc8a8, echo: true }),
    impact: Object.freeze({ kind: 'cleave', crescent: 1.8, ring: 1.6, streaks: 9, shards: 6, motes: 4, flash: 1.25, color: 0xff7a4a, hot: 0xffe0c8, life: 0.42 }),
  }),
  mage: Object.freeze({
    label: '魔法使い', weight: 0.9,
    trail: Object.freeze({ band: [0.6, 1.0], segs: 10, alpha: 0.22, edge: 0.0, color: 0x9fd8ff, edgeColor: 0xe8f6ff, echo: false }),
    impact: Object.freeze({ kind: 'arcane', crescent: 0, ring: 0.9, streaks: 4, shards: 0, motes: 8, flash: 1.0, color: 0x8fd0ff, hot: 0xeaf8ff, life: 0.42 }),
  }),
  archmage: Object.freeze({
    label: '魔導士', weight: 1.0,
    trail: Object.freeze({ band: [0.6, 1.0], segs: 10, alpha: 0.22, edge: 0.0, color: 0x9ae6f0, edgeColor: 0xeaffff, echo: false }),
    impact: Object.freeze({ kind: 'rune', crescent: 0, ring: 1.1, streaks: 3, shards: 0, motes: 12, flash: 1.05, color: 0x9ae6f0, hot: 0xf2ffff, life: 0.55 }),
  }),
  archer: Object.freeze({
    label: '弓師', weight: 0.8,
    trail: Object.freeze({ band: [0.5, 1.0], segs: 8, alpha: 0.18, edge: 0.0, color: 0xf0dc9a, edgeColor: 0xffffff, echo: false }),
    impact: Object.freeze({ kind: 'arrow', crescent: 0, ring: 0.55, streaks: 6, shards: 2, motes: 0, flash: 0.7, color: 0xf4e2a4, hot: 0xffffff, life: 0.24 }),
  }),
  hawkEye: Object.freeze({
    label: '鷹の目', weight: 0.9,
    trail: Object.freeze({ band: [0.5, 1.0], segs: 8, alpha: 0.18, edge: 0.0, color: 0x8ff0d8, edgeColor: 0xffffff, echo: false }),
    impact: Object.freeze({ kind: 'pierce', crescent: 0, ring: 0.5, streaks: 5, shards: 0, motes: 0, flash: 0.8, color: 0x8ff0d8, hot: 0xffffff, life: 0.3, pierceLen: 2.6 }),
  }),
  wanderer: Object.freeze({
    label: '影の旅人', weight: 1.0,
    trail: Object.freeze({ band: [0.35, 1.0], segs: 12, alpha: 0.26, edge: 0.6, color: 0x8a5ad6, edgeColor: 0xd8c4ff, echo: true }),
    impact: Object.freeze({ kind: 'shadow', crescent: 1.1, ring: 0.0, streaks: 5, shards: 0, motes: 6, flash: 0.7, color: 0x8a5ad6, hot: 0xe6d8ff, life: 0.34 }),
  }),
});

/* 8 職(依頼の 8 職。影の旅人は職業ではないので数えない) */
export const EIGHT_JOBS = Object.freeze(['warrior', 'battleKnight', 'rogue', 'berserker', 'mage', 'archmage', 'archer', 'hawkEye']);

/* 職業の鍵。classKey = state.classDef.key(基礎職)、job = state.job(上位職 or null)、charKey = 影の旅人など */
export function classVfxKey(classKey, job, charKey){
  if(charKey === 'wanderer') return 'wanderer';
  if(job && CLASS_VFX[job]) return job;
  if(CLASS_VFX[classKey]) return classKey;
  return 'warrior';
}
export function classVfx(classKey, job, charKey){ return CLASS_VFX[classVfxKey(classKey, job, charKey)]; }

/* ---------------- 属性 ----------------
   既存のスキル・敵の攻撃に在る属性だけ(analysis §2)。新しい属性は足さない。
   motion  … 粒の動き(描画側の運動の型):
               spray   重力で落ちる(物理の火花)
               rise    浮いて昇り、揺らぎながら冷える(炎の火の粉)
               jag     重力なし、極短命で何度も瞬く折れ線(雷)
               spiral  中心の周りを回りながら昇る(魔力)
               billow  低く広がって漂う大きな煙(毒)
               ascend  まっすぐ柔らかく昇る(光)
               sink    横に引きずられながら沈む暗い筋(影)
               splash  高い放物線の滴と床の波紋(水)
   ring    … 衝撃の輪の型: plain / ragged(焦げた縁) / rune(六芒の符) / ripple(重なる波紋) / none
   additive… 加算で光るか(影・毒は光らせない ―― 暗さで読ませる)
   gravity … 粒の重力(m/s²、負は浮く)、drag = 減速(1/秒)、life = 粒の寿命(秒)
   layers  … 芯 → 中 → 外の色(時間で芯から外へ移る。色の層で質感を出す) */
export const ELEMENT_VFX = Object.freeze({
  physical:  Object.freeze({ label: '物理', motion: 'spray',  ring: 'plain',  additive: true,  gravity: 22,   drag: 1.5, life: 0.30, layers: Object.freeze([0xfff6e4, 0xffd7a0, 0x9a7a5a]), scorch: false }),
  fire:      Object.freeze({ label: '炎',   motion: 'rise',   ring: 'ragged', additive: true,  gravity: -2.8, drag: 2.2, life: 0.75, layers: Object.freeze([0xfff2b0, 0xff8a3a, 0x6a1e10]), scorch: true }),
  lightning: Object.freeze({ label: '雷',   motion: 'jag',    ring: 'plain',  additive: true,  gravity: 0,    drag: 0,   life: 0.12, layers: Object.freeze([0xffffff, 0xa8d8ff, 0x4a6aff]), scorch: false }),
  arcane:    Object.freeze({ label: '魔力', motion: 'spiral', ring: 'rune',   additive: true,  gravity: -1.2, drag: 1.0, life: 0.65, layers: Object.freeze([0xf2eaff, 0xb08aff, 0x3a2a7a]), scorch: false }),
  poison:    Object.freeze({ label: '毒',   motion: 'billow', ring: 'none',   additive: false, gravity: -0.3, drag: 2.6, life: 1.1,  layers: Object.freeze([0xd4ff9a, 0x5ac95a, 0x1e3a14]), scorch: false }),
  light:     Object.freeze({ label: '光',   motion: 'ascend', ring: 'plain',  additive: true,  gravity: -1.8, drag: 0.6, life: 0.9,  layers: Object.freeze([0xffffff, 0xffe8b0, 0xc8a050]), scorch: false }),
  shadow:    Object.freeze({ label: '影',   motion: 'sink',   ring: 'none',   additive: false, gravity: 1.6,  drag: 2.0, life: 0.7,  layers: Object.freeze([0xd8c4ff, 0x5a3a8a, 0x120a1e]), scorch: false }),
  water:     Object.freeze({ label: '水',   motion: 'splash', ring: 'ripple', additive: true,  gravity: 18,   drag: 0.8, life: 0.55, layers: Object.freeze([0xeaffff, 0x8ad8f0, 0x2a5a7a]), scorch: false }),
});
export const ELEMENTS = Object.freeze(Object.keys(ELEMENT_VFX));

/* 既存のスキル → 属性。鍵は CHARGE_VARIANTS_BY_CLASS / SKILL2_ALT_BY_CLASS / ult の識別子(12-progression-ui.js・01)。
   ここに無いスキルは物理(職業の命中の表現のまま) */
export const SKILL_ELEMENT = Object.freeze({
  'mage:chain': 'lightning',        // 連鎖雷撃
  'mage:skill2alt': 'fire',         // 業火の環(燃焼)
  'mage:dash': 'arcane',            // 巨大魔弾
  'mage:spin': 'arcane',            // 魔導旋風
  'mage:nova': 'arcane',            // 天の焦土(魔導士)
  'mage:retreat': 'arcane',         // 退避の魔陣
  'mage:ult': 'arcane',             // メテオフォール(青い魔力の星)
  'mage:observe': 'light',          // 観測の灯
  'rogue:poison': 'poison',         // 毒霧
  'wanderer:any': 'shadow',         // 影の旅人の影の刃・影の追撃
  'enemy:electric': 'lightning',    // 感電させる敵の攻撃(en.isElectric / opts.electric)
  'enemy:water': 'water',           // 水路・漁師の水の攻撃
});

export function skillElement(classKey, skillKey){
  if(classKey === 'wanderer') return SKILL_ELEMENT['wanderer:any'];
  return SKILL_ELEMENT[classKey + ':' + skillKey] || 'physical';
}

/* ---------------- 命中の解決 ----------------
   ctx: {classKey, job, charKey, element, weight(0.55..2.2 ダメージ由来の既存値), isFinish, isCrit, executing, guard, isAlly, isBoss, qualityIdx}
   戻り値は描画側がそのまま使う値(粒の数は画質で調整済み)。新しいオブジェクトを返す(呼ぶのはヒットの瞬間だけ) */
export function resolveImpact(ctx){
  ctx = ctx || {};
  const cv = classVfx(ctx.classKey, ctx.job, ctx.charKey);
  const im = cv.impact;
  const elKey = ELEMENT_VFX[ctx.element] ? ctx.element : 'physical';
  const el = ELEMENT_VFX[elKey];
  const q = ctx.qualityIdx;
  const w = Math.max(0.55, Math.min(2.2, Number.isFinite(ctx.weight) ? ctx.weight : 1));
  // 大きさ: ダメージの重み(既存の weight)とフィニッシュ・会心・処刑で一段ずつ。上限は 1.9 倍(画面を覆わない)
  let size = 0.75 + 0.25 * w;
  if(ctx.isFinish) size += 0.18;
  if(ctx.isCrit) size += 0.12;
  if(ctx.executing) size += 0.3;
  size = Math.min(1.9, size);
  const ally = !!ctx.isAlly;
  const guard = !!ctx.guard;
  // ガードで弾かれた一撃は、職業の表現より「弾かれた」を優先する(金属の火花・輪は出すが三日月・破片は出さない)
  const kind = guard ? 'guard' : (ally ? 'ally' : im.kind);
  const color = guard ? 0xdfe8ff : (ally ? 0x8fd9ff : (elKey === 'physical' ? im.color : el.layers[1]));
  const hot = guard ? 0xffffff : (elKey === 'physical' ? im.hot : el.layers[0]);
  const base = (n)=> Math.round(n * (ally ? 0.5 : 1) * Math.min(1.5, 0.8 + 0.25 * w));
  return {
    classKey: classVfxKey(ctx.classKey, ctx.job, ctx.charKey),
    kind,
    element: elKey,
    motion: el.motion,
    ringStyle: guard ? 'plain' : (elKey === 'physical' ? (im.kind === 'rune' || im.kind === 'arcane' ? 'rune' : 'plain') : el.ring),
    additive: el.additive,
    gravity: el.gravity, drag: el.drag, particleLife: el.life,
    layers: el.layers,
    color, hot,
    size,
    crescent: (guard || ally) ? 0 : im.crescent * size,
    ring: guard ? 0.7 : (im.ring > 0 ? im.ring * size : (elKey !== 'physical' && el.ring !== 'none' ? 0.8 * size : 0)),
    flash: Math.max(0.45, im.flash * size * (ally ? 0.7 : 1)),
    // 閃光と(あれば)衝撃の輪は画質で消さない: 「当たった」の最低限の情報
    streaks: scaledCount(base(im.streaks + (elKey === 'physical' ? 0 : 2)), q, 3),
    shards: guard || ally ? 0 : scaledCount(base(im.shards), q, 0),
    motes: scaledCount(base(im.motes + (elKey === 'physical' ? 0 : 6)), q, elKey === 'physical' ? 0 : 3),
    pierceLen: im.pierceLen || 0,
    life: im.life * (0.85 + 0.15 * size) * (ctx.executing ? 1.3 : 1),
    scorch: !!el.scorch && !ally,
  };
}

/* ---------------- 予兆の段階 ----------------
   commitAt   … 進み具合がここを越えたら「確定」(もう止まらない)の合図を始める(0..1)
   rim        … 輪の明滅の強さ、innerRim = 内側の二重の縁(ボス。半径の 0.9 倍 ―― 外へは出ない)
   sparks     … 確定の間、縁から昇る粒の数(毎秒)。release = 着弾の強さ(衝撃の輪・粒の係数) */
export const TELEGRAPH_TIERS = Object.freeze({
  normal:   Object.freeze({ commitAt: 0.72, rim: 0.30, innerRim: false, sparks: 0,  release: 0.8 }),
  elite:    Object.freeze({ commitAt: 0.70, rim: 0.40, innerRim: false, sparks: 6,  release: 1.0 }),
  boss:     Object.freeze({ commitAt: 0.66, rim: 0.50, innerRim: true,  sparks: 12, release: 1.35 }),
  bossUlt:  Object.freeze({ commitAt: 0.60, rim: 0.60, innerRim: true,  sparks: 22, release: 1.8 }),
});

/* 予兆の見た目の倍率。progress は呼び出し側の進み具合(判定と同じ時計)。t は見た目の時刻(秒、明滅の位相だけ)。
   返すのは描画の倍率だけで、輪の大きさは 1 を超えない(判定の半径の外へ出さない) */
export function telegraphLook(progress, tierKey, t, out){
  const tier = TELEGRAPH_TIERS[tierKey] || TELEGRAPH_TIERS.normal;
  const k = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const time = Number.isFinite(t) ? t : 0;
  const c = k <= tier.commitAt ? 0 : (k - tier.commitAt) / Math.max(0.001, 1 - tier.commitAt);
  // 溜めの間はゆっくり濃くなる。確定に入ると明滅が速まり(4 → 14 Hz 相当)、縁が明るくなる
  const freq = 4 + 10 * c;
  const pulse = c > 0 ? 0.5 + 0.5 * Math.sin(time * freq * Math.PI * 2) : 0;
  const ring = Math.min(1.25, 0.72 + 0.28 * Math.min(1, k / Math.max(0.001, tier.commitAt)) + tier.rim * c * pulse);
  const fill = Math.min(1.9, 0.85 + 0.15 * k + 0.75 * c);
  // out を渡すと、それへ書いて返す(毎フレームの予兆ごとに新しい物を作らない。Review R1 Minor-2)
  const o = out || {};
  o.commit = c;
  o.ringOpacityMul = ring;
  o.fillOpacityMul = fill;
  o.innerRim = tier.innerRim;
  o.innerRimScale = 0.9;                 // 外周の 0.9 倍の位置(外へは出ない)
  o.innerRimOpacity = tier.innerRim ? (0.25 + 0.6 * c) * (0.6 + 0.4 * pulse) : 0;
  o.sparksPerSec = tier.sparks * c;
  o.scale = 1;                           // 輪の大きさは変えない(判定と一致)
  return o;
}

/* 床の扇の斬撃(groundSlash)の三日月の横の縮め。三日月の形(render/combat-vfx.js crescentGeometry)は半角 CRESCENT_HALF_ARC の弧で、
   横(x)を kx 倍すると、頂点の角度は atan(kx · tan a) になる。扇の半角 h の内側に収めるには kx = tan h / tan(半弧)(h が半弧以上なら 1)。
   (Review R1 Major-1: 以前の sin の比では、半角 0.2 の投擲で 0.45 rad まで扇の外へ出ていた) */
export const CRESCENT_HALF_ARC = 1.15;
export function slashSpanScale(halfAngle){
  const h = Math.max(0.02, Math.min(Math.PI, Number.isFinite(halfAngle) ? halfAngle : 1));
  return h >= CRESCENT_HALF_ARC ? 1 : Math.tan(h) / Math.tan(CRESCENT_HALF_ARC);
}

/* 振りの扇の色・濃さ(倍)・長さ(秒)を職で替える。無い職は今までどおり(衣装の縁の色・0.46 秒)。
   盗賊: 衣装の縁の暗い紫は暗い床に溶けて見えないので、刃の軌跡と同じ淡い緑にし、少し長く残す(転身後は今までどおり) */
const SWING_FAN_LOOK = Object.freeze({
  rogue: Object.freeze({ color: CLASS_VFX.rogue.trail.color, peakMul: 1.4, hold: 0.22, life: 0.54 }),
});
export function swingFanLook(classKey, job){ return (!job && SWING_FAN_LOOK[classKey]) || null; }

/* 近接の振りの扇(攻撃範囲の表示)を床へ置く。扇はプレイヤーの子なので、攻撃の沈み・踏み込みで体が下がると
   一緒に床の下へ隠れていた。床の高さと坂の傾きから、毎フレーム置き直す(見た目だけ。判定には使わない)。
   y0 = 足元の床、ahead(s) = 足元から前へ reach・横へ s·reach/2 の床の高さ(null = 床が無い・段差で分からない)
   返り値: { y = 扇の原点の床の高さ, pitch = 前の上り(rad), roll = +X 側の上り(rad) } */
const SWING_FAN_MAX_SLOPE = 0.7;   // これより急な差は坂ではなく段差・壁。傾けない
export function swingFanPlane(y0, reach, ahead){
  const flat = { y: y0, pitch: 0, roll: 0 };
  if(!(reach > 0)) return flat;
  const c = ahead(0), l = ahead(-1), r = ahead(1);
  if(![c, l, r].every(h => Number.isFinite(h) && Math.abs(h - y0) <= reach * SWING_FAN_MAX_SLOPE)) return flat;
  return { y: y0, pitch: Math.atan((c - y0) / reach), roll: Math.atan((r - l) / reach) };
}

/* 村の足元の輪の段階。水鏡の影・分身と、それと同じ色で描くボスの近接(dusk-enemies.js RING_COLORS: bossMelee = mirror)は
   同じ「通常」に揃える ―― 段階の見た目(内側の縁・縁の火花・確定の明滅・着弾)で本体を教えない(Review R1 Critical-1)。
   それ以外(泡沫など)は敵の段階のまま */
export const VILLAGE_RING_SAME_AS_MIRROR = Object.freeze(['mirror', 'bossMelee']);
export function villageRingTier(ringKind, en){
  if(VILLAGE_RING_SAME_AS_MIRROR.includes(ringKind)) return 'normal';
  return telegraphTierFor(en);
}

/* 進み具合が「着弾」を越えたか(前の値 → 今の値)。0.97 を跨いだ瞬間を 1 回だけ返す */
export const TELEGRAPH_RELEASE_AT = 0.97;
export function telegraphReleased(prev, next){
  return Number.isFinite(prev) && Number.isFinite(next) && prev < TELEGRAPH_RELEASE_AT && next >= TELEGRAPH_RELEASE_AT;
}

/* 敵の段階 → 予兆の段階。en: {isBoss, midbossName, strongMob, guardian} を読むだけ。big = ボスの大技(号笛など) */
export function telegraphTierFor(en, big){
  if(!en) return 'normal';
  if(en.isBoss) return big ? 'bossUlt' : 'boss';
  if(en.midbossName || en.strongMob || en.guardian) return 'elite';
  return 'normal';
}

/* ---------------- 被弾・撃破 ----------------
   被弾(プレイヤーが受けた一撃)は自分の攻撃と混ざらないよう、暖色ではなく赤と黒の層・内向きの衝撃にする */
export const INCOMING_VFX = Object.freeze({ color: 0xff4a3a, hot: 0xffd0c8, dark: 0x3a0a0a, ring: 0.9, streaks: 6, flash: 0.8, life: 0.3 });
export const DEATH_VFX = Object.freeze({
  mob:  Object.freeze({ motes: 14, ring: 1.4, rise: 1.6, life: 0.9 }),
  boss: Object.freeze({ motes: 40, ring: 4.5, rise: 3.2, life: 1.8 }),
});

/* ---------------- 表の整合(unit) ---------------- */
export function validateVfxProfiles(){
  const bad = [];
  for(const k of EIGHT_JOBS){
    const c = CLASS_VFX[k];
    if(!c) { bad.push(`class ${k}: missing`); continue; }
    if(!(c.trail.segs >= 2 && c.trail.segs <= 16)) bad.push(`class ${k}: trail segs`);
    if(!(c.trail.alpha > 0 && c.trail.alpha <= 0.45)) bad.push(`class ${k}: trail alpha`);
    if(!(c.trail.band[0] >= 0 && c.trail.band[1] <= 1 && c.trail.band[0] < c.trail.band[1])) bad.push(`class ${k}: trail band`);
    if(!(c.impact.flash > 0 && c.impact.flash <= 1.4)) bad.push(`class ${k}: flash`);
    if(!(c.impact.ring >= 0 && c.impact.ring <= 2)) bad.push(`class ${k}: ring`);
  }
  for(const [k, e] of Object.entries(ELEMENT_VFX)){
    if(!Array.isArray(e.layers) || e.layers.length !== 3) bad.push(`element ${k}: layers`);
    if(!(e.life > 0 && e.life <= 1.5)) bad.push(`element ${k}: life`);
  }
  for(const [k, v] of Object.entries(SKILL_ELEMENT)) if(!ELEMENT_VFX[v]) bad.push(`skill ${k}: element ${v}`);
  for(let i = 0; i < VFX_QUALITY.length; i++){
    const q = VFX_QUALITY[i];
    if(q.streakCap > VFX_CAPACITY.streaks || q.shardCap > VFX_CAPACITY.shards || q.moteCap > VFX_CAPACITY.motes) bad.push(`quality ${i}: over capacity`);
  }
  return bad;
}
