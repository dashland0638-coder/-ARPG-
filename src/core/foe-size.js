/* 敵の見た目の大きさ(ENEMY-REBUILD-001 E-6、2026-12-27 のご指示「通常敵や人物はサイズ感を自キャラに合わせる。強モブは大きくてよい」)。
   h = 組み立てた形の背丈(m。tools/visual-capture/size-audit.mjs の実測)、n / strong / mid = 画面での背丈(通常 / 強敵 / 名前つきの中ボス)。
   主人公は 2.6m(髪を入れて 2.75m)。人の形の通常敵はそれに揃え、強敵は頭ひとつ、中ボスはさらに上。
   見た目だけ: 当たりの半径・間合い・速さ・数値はここを読まない(今までの 1.5 倍 / 1.7 倍も当たりに効いていなかった) */
export const PLAYER_HEIGHT = 2.6;
const F = Object.freeze;
export const FOE_SIZE = F({
  // 洋館
  servant: F({ h: 1.88, n: 2.60, strong: 3.20 }), maid: F({ h: 1.86, n: 2.50, strong: 3.10 }),
  hound: F({ h: 1.17, n: 1.40, strong: 1.75 }), warden: F({ h: 2.05, n: 2.60, strong: 3.20, mid: 3.45 }), butler: F({ h: 1.95, n: 2.60, strong: 3.20, mid: 3.32 }),
  // 幽霊船
  phantomSailor: F({ h: 2.32, n: 2.60, strong: 3.45 }), phantomEcho: F({ h: 2.32, n: 2.60, strong: 3.45 }),
  drownedSailor: F({ h: 1.41, n: 1.75, strong: 2.20 }), anchorDrowned: F({ h: 1.41, n: 1.80, strong: 2.30 }),   // 前かがみで腕が床につく姿
  abyssCrawler: F({ h: 1.24, n: 1.24, strong: 1.86 }), abyssMutant: F({ h: 1.24, n: 1.43, strong: 1.86 }),       // 幅 2.7m の多脚。もう十分に大きい
  shipCrew: F({ h: 1.66, n: 2.50, strong: 3.10 }),   // 船長が呼ぶ水夫の残影
  // 時計塔
  gearSoldier: F({ h: 1.81, n: 2.60, strong: 3.20 }), gearSprinter: F({ h: 1.81, n: 2.50, strong: 3.10 }), gearGunner: F({ h: 1.81, n: 2.60, strong: 3.20 }),
  timeEcho: F({ h: 1.80, n: 2.50, strong: 3.10 }), echoTwin: F({ h: 1.80, n: 2.50, strong: 3.10 }),
  clockGuardian: F({ h: 1.95, n: 2.92, strong: 2.92, mid: 3.31 }),
  // 宵待ちの村(つばのある帽子を入れた背丈)
  mirror: F({ h: 1.95, n: 2.50 }), copy: F({ h: 2.35, n: 2.75 }), fisher: F({ h: 1.92, n: 2.65 }), foam: F({ h: 0.89, n: 0.89 }), keeper: F({ h: 2.30, n: 2.75 }),
  // 獣・水棲・石・植物の型(theme ごと)。人の腰から胸の高さ
  creature: F({ h: 1.00, n: 1.25, strong: 1.75, mid: 2.00 }),
  dummy: F({ h: 1.36, n: 2.40 }),   // 訓練場のかかし
});
export function foeSizeKind(variant){
  const v = variant || {};
  if(v.dummy) return 'dummy';
  const k = v.foeKind || (v.villageKind === 'warden' ? 'keeper' : v.villageKind) || v.theme;   // 洋館の敵は theme が種類の名前
  return Object.hasOwn(FOE_SIZE, k) ? k : 'creature';
}
/* 組み立てた形に掛ける倍率 */
export function foeSizeScale(variant){
  const s = FOE_SIZE[foeSizeKind(variant)];
  const want = variant && variant.midbossName ? s.mid || s.strong || s.n : variant && variant.strongMob ? s.strong || s.n : s.n;
  return Math.round(want / s.h * 1000) / 1000;
}
/* 頭の上の体力の線の高さ(足元から)。今までの高さより下げない */
export function foeBarHeight(h, scaleY, strong){
  return Math.max(strong ? 3.0 : 2.1, (h || 0) * scaleY + 0.25);
}
