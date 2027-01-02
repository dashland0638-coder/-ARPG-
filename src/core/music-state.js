// ゲームの状態 → 鳴らす音楽の種類(MUSIC-AUDIO-REBUILD-001)
//
//   explore : その場所の曲(登録曲。無ければ手続き生成の BGM)
//   battle  : 通常戦闘(Studio の試作「三つ足の剣」)。斬り合いの熱が上がると変奏 'p2'(刻みと裏拍)、離れて冷めると 'p1' へ戻る(DEC-109)
//   boss    : ボス戦(Studio の試作「黒鐘の主」)。ボスのフェーズ 2 以降は変奏 'p2'(同じテンポ・同じ長さで、
//             同じ位置からクロスフェード)。専用の曲を持つボスは BOSS_CUES の曲(館の主・村の残響・船長・止刻の残響。DEC-110・111・113・114)
//
// 判定は毎フレーム(13-update-loop.js の updateCombatMusic)。純粋関数で、時間の積み上げ(calm)だけを
// 呼び出し側の状態として持ち回る(tests/unit/music-state.test.js)。
//
//   - 戦闘の開始: 戦っている敵(死んでいない・眠っていない)が近い(combatIntensity の目標値が ENTER 以上)
//   - ボス戦: 生きているボスが BOSS_RANGE 以内にいる間。通常戦闘より優先
//   - 戦闘の終了: 目標値が EXIT 未満の状態が CALM_HOLD 秒続いたら探索へ戻る(柱の陰に入っただけで戻らない)
//   - 会話・演出の間(イベント): 戦闘・ボスの曲へ入らない・替えない。戦いが続いていれば今の曲を保つ。
//     戦いが終わっていれば(ボスの撃破の演出など)静けさを数えて探索へ戻る(MUSIC-AUDIO-REBUILD-001-B)
//   - 戦闘曲を鳴らさない場所: 酒場・訓練場(訓練場は試験用の場所で、敵の出入りが頻繁なため)

export const MUSIC_ENTER = 0.35;      // 目標値(0〜1)。通常の敵は 8 の距離で 0、約 5.2 で 0.35
export const MUSIC_EXIT = 0.05;
export const CALM_HOLD = 4.0;         // 秒
export const BOSS_RANGE = 18;
/* 斬り合いの熱: 当てた・受けた 1 回で 1 上がり、毎秒 HEAT_COOL 冷める。入りと戻りの値を離して、行き来を細かくしない */
export const HEAT_MAX = 4, HEAT_COOL = 0.5, HEAT_ON = 2, HEAT_OFF = 0.3;
/* ボスの key → 専用の曲(asset-manifest.js の BGM_CUES)。無いボスは共通の 'boss' */
export const BOSS_CUES = { mansionBoss: 'boss-lord', duskEcho: 'boss-echo', ghostCaptain: 'boss-captain', towerWarden: 'boss-warden' };
export const bossCue = key => (Object.hasOwn(BOSS_CUES, key) ? BOSS_CUES[key] : 'boss');
export const NO_COMBAT_MUSIC = new Set(['tavern', 'training']);

export function initialMusicState() {
  return { cue: 'explore', variant: null, calm: 0 };
}

/* input:
     worldKey, dt
     target       : combatIntensity の目標値(0〜1。13-update-loop.js と同じ計算)
     boss         : 戦っているボス { phase, key } か null(生きていて BOSS_RANGE 以内)
     bossAlive    : この場所に倒していないボスがいるか(距離・眠りを問わない。イベントの間の終わりの判定に使う)
     clashes      : 前のフレームから、当てた・受けた回数
     inEvent      : 会話・演出の最中(state.dialogueActive)
   戻り値: 新しい状態 { cue, variant, calm }(通常戦闘の間は heat も。元の状態は変えない) */
export function nextMusicState(prev, input) {
  const s = prev || initialMusicState();
  const dt = Math.max(0, Number(input && input.dt) || 0);
  if (!input || NO_COMBAT_MUSIC.has(input.worldKey)) return { cue: 'explore', variant: null, calm: 0 };
  const target = Math.max(0, Math.min(1, Number(input.target) || 0));
  if (input.inEvent) {
    /* 会話・演出の間: 戦闘・ボスの曲へは入らない・替えない。ただし戦いが終わっている(ボスがいない・
       敵が近くにいない)なら、演出の外と同じく静けさを数えて CALM_HOLD 秒で探索へ戻す。
       ボスの撃破は直ちに演出(後日談・結果画面)へ入るので、数えないとボス曲が鳴り続ける
       (MUSIC-AUDIO-REBUILD-001-B) */
    // 戦いが続いている: 18m 以内のボス、この場所に倒していないボス(遠い・眠っている。段階の演出でボスから
    // 離れても数えない)、近くの敵
    if (s.cue === 'explore' || input.boss || input.bossAlive || target >= MUSIC_EXIT) return { ...s, calm: s.cue === 'explore' ? 0 : s.calm };
    const calm = s.calm + dt;
    if (calm >= CALM_HOLD) return { cue: 'explore', variant: null, calm: 0 };
    return { ...s, calm };
  }
  if (input.boss) {
    return { cue: bossCue(input.boss.key), variant: bossVariant(input.boss.phase), calm: 0 };
  }
  if (s.cue === 'explore') {
    if (target >= MUSIC_ENTER) return battleState(s, input, dt, 0);
    return { cue: 'explore', variant: null, calm: 0 };
  }
  // 戦闘中(battle、または倒したボスの後): 静かな時間を数える
  if (target >= MUSIC_ENTER) return battleState(s, input, dt, 0);
  const calm = target < MUSIC_EXIT ? s.calm + dt : 0;
  if (calm >= CALM_HOLD) return { cue: 'explore', variant: null, calm: 0 };
  // ボスを倒した直後でまだ近くに雑魚がいる場合も、ボス曲のまま静まるのを待つ(戦闘曲へ一度落とさない)
  return s.cue === 'battle' ? battleState(s, input, dt, calm) : { cue: s.cue, variant: s.variant, calm };
}

function battleState(s, input, dt, calm) {
  const was = s.cue === 'battle' ? s : { variant: 'p1', heat: 0 };
  const heat = Math.max(0, Math.min(HEAT_MAX, (was.heat || 0) + Math.max(0, Number(input.clashes) || 0)) - HEAT_COOL * dt);
  const hot = was.variant === 'p2' ? heat > HEAT_OFF : heat >= HEAT_ON;
  return { cue: 'battle', variant: hot ? 'p2' : 'p1', calm, heat };
}

export function bossVariant(phase) {
  return (Number(phase) || 1) >= 2 ? 'p2' : 'p1';
}
