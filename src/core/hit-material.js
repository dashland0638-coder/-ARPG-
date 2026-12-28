/* 命中の手触り(GXR-004-5): 武器の当たり方 × 相手の材質。見た目と音だけ。
   材質の名前は 07-ai-combat.js の MOB_MATERIAL / BOSS_MATERIAL と、音(audio.js の hitByMaterial)と同じ */
const M = (streak, n, colors, el, elN) => Object.freeze({ streak, chips: n, colors: colors && Object.freeze(colors), element: el || null, motes: elN || 0 });
/* streak = 火花の数の倍率、chips / colors = 飛び散る破片、element / motes = 相手から散る粒(core/vfx-profiles.js の属性) */
export const MATERIAL_HIT = Object.freeze({
  flesh: M(0.8, 4, [0x4a2f34, 0x6b3a3c, 0x2e2228]),                    // 布と毛の切れ端
  ghost: M(0.5, 0, null, 'shadow', 6),                                  // 影が引きちぎれる
  stone: M(0.7, 7, [0x9a9488, 0x6e6a62, 0xb8b0a0]),                    // 石の欠片
  metal: M(1.7, 2, [0xb08a4a, 0x7a746a]),                              // 火花
  wet:   M(0.5, 0, null, 'water', 6),
  plant: M(0.5, 6, [0x4f7a34, 0x2f5226, 0x8a9a4a]),
  shell: M(0.9, 5, [0x7a6a4a, 0x4a4436]),
});
export function materialHit(material) { return MATERIAL_HIT[material] || null; }

/* 武器の当たり方: slash 斬る / crush 叩き割る / pierce 突く / magic 魔力 / cleave 大剣で断つ。鍵は 上位職の名前、無ければ型の鍵。別の武器種は「鍵:alt」 */
const TOUCH = Object.freeze({
  warrior: 'cleave', 'warrior:alt': 'pierce', battleKnight: 'crush', rogue: 'slash', berserker: 'crush', wanderer: 'slash',
  archer: 'pierce', hawkEye: 'pierce', mage: 'magic', archmage: 'magic', 'mage:alt': 'slash',
});
export function weaponTouch(key, alt) { return (alt && TOUCH[key + ':alt']) || TOUCH[key] || 'slash'; }
