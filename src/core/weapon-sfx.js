// 武器別の攻撃SE(MUSIC-AUDIO-REBUILD-001)
//
// 攻撃の音は「職業」ではなく「手に持っている武器」で決める。以前は MOVE_SFX
// (05-rendering-rig.js)が職業 × クリップで引いていたため、同じ剣士でも大剣と槍の
// 区別は altBasic という別クリップ名に頼っていた。ここで武器の種類(WEAPON_TYPES の
// key: greatsword / spear / dualblades / katana / staff / spellblade / bow …)× 攻撃段階
// から音を引く表を持ち、表に無い組み合わせは null を返して従来の MOVE_SFX へ戻す
// (既存の音の割り当ては fallback としてそのまま残る)。
//
// 初期対象は大剣(剣士の通常攻撃 3 段)。段階は Stage 1 / Stage 2 / Finish:
//   Stage 1 = 'basic'  : 重い武器が動き出す。短く低い。金属感はほとんど無い
//   Stage 2 = 'basic2' : 速度が乗る。掃引を広く、少し明るく鋭い
//   Finish  = 'basic4' : 振り抜く。前置き(加速)→ 長く落としきる掃引 → 太い胴と余韻
// (剣士のコンボは COMBO_CLIP_BY_STAGE.warrior = {1:'basic', 2:'basic2', 3:'basic4'})
//
// 純粋なデータと関数だけ(tests/unit/weapon-sfx.test.js)。

export const WEAPON_SWING_SFX = {
  greatsword: {
    stage1: 'gsSwing1',
    stage2: 'gsSwing2',
    finish: 'gsSwing3',
    break: 'gsBreak',
  },
};

// クリップ名 → 攻撃段階。通常攻撃のコンボだけ(スキル・必殺技・回避攻撃は従来の MOVE_SFX)
export const COMBO_STAGE_BY_CLIP = {
  basic: 'stage1',
  basic2: 'stage2',
  basic4: 'finish',
};

// 崩しの一撃は決めと同じ型なので、クリップ名の代わりにこの名前で引く
export const BREAK_SWING = 'breakSwing';

/* この武器・このクリップで鳴らす SE の名前。表に無ければ null(呼び出し側が従来の割り当てへ戻す) */
export function weaponSwingCue(weaponKey, clip) {
  const table = WEAPON_SWING_SFX[weaponKey];
  const stage = clip === BREAK_SWING ? 'break' : COMBO_STAGE_BY_CLIP[clip];
  if (!table || !stage) return null;
  return table[stage] || null;
}

/* SE の頭から「刃が届く瞬間(音の芯)」までの秒。
   SE を判定の瞬間へ遅らせる職(戦騎士。core/swing-timing.js の swingSfxDelay)では、
   その分だけ早めに鳴らし始めて、音の芯を判定の瞬間に合わせる。
   3 段と崩しは、この長さだけ風が膨らんでから芯が来る(audio/greatsword.js)。剣士の刃が届くのは
   0.12 / 0.11 / 0.21 / 0.29 秒なので、どれもその内側。gsChargeRelease は 0.10 秒、gsOverhead は 0.27 秒 */
export const SWING_SFX_LEAD = {
  gsSwing1: 0.10,
  gsSwing2: 0.09,
  gsSwing3: 0.18,
  gsBreak: 0.27,
  gsChargeRelease: 0.10,
  gsOverhead: 0.27,
};

export function swingSfxLead(cue) {
  return SWING_SFX_LEAD[cue] || 0;
}

/* 遅らせた SE を予約する時間: 判定までの遅れ − 音の頭から芯までの秒(0 未満にはしない) */
export function scheduledSwingSfxDelay(impactDelay, cue) {
  if (!(impactDelay > 0)) return 0;
  return Math.max(0, impactDelay - swingSfxLead(cue));
}
