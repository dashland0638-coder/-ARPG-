# MUSIC-AUDIO-REBUILD-001-B — ボス撃破後の BGM 停止不具合の修正

Status: DONE（PR #169 を更新。CONTENT READY = HUMAN DEVICE CHECK REQUIRED。merge は Human）
優先度: 高（PR #169 の不具合）

## Approval

- [x] Approved（Human 2026-12-09 の依頼「MUSIC-AUDIO-REBUILD-001-B」。Agent Protocol 2.0 で PR 更新まで自律的に進める指示）
- Approval type: Human Goal + Agent Approval
- Escalation Check: 該当なし

## Goal

PR #169 の BGM で、宵待ちの村のボスを倒した後もボス曲が鳴り続ける不具合を、戦闘終了の判定・ボス曲の管理・フェード・探索曲の復帰のライフサイクルから根本的に直す。

## 調査（Analyzer）

| 観点 | 結果 |
| --- | --- |
| 撃破で戦闘の状態が終わるか | `finishEnemyDeath` が `en.dead = true` にし、`onBossDefeated` を呼ぶ。ボスは「生きていて 18m 以内」の条件から外れる（正しい） |
| 通常敵の全滅とボス撃破の分岐 | 通常敵の撃破は会話に入らないので、遊べる間の `updateCombatMusic` が静けさを数えて探索へ戻る。**ボスの撃破だけ** `onBossDefeated` が直ちに `state.dialogueActive = true` にする |
| 撃破の演出中に終了判定を取りこぼすか | **取りこぼす（根本原因 1）**。音楽の状態を進める `updateCombatMusic` は遊べる間の分岐でしか呼ばれない。撃破の後は (a) 演出の分岐（`cutscene`。宵待ちの村の後日談 `playDuskEpilogue` → `playCutscene`、幽霊船の解放、洋館の再会。台詞ごとにタップを待つので長さはプレイヤーしだい）と (b) 会話の分岐（`state.dialogueActive`。演出の無いボスの結果画面）を通る。どちらでも撃破の瞬間の「ボス」のまま止まる。宵待ちの村では後日談が終わった後の結果画面は遊べる間の分岐を通るので、そこで初めて 4 秒の静けさが数えられる（実機で「撃破の後も鳴り続ける」と聞こえた区間は後日談の全体） |
| イベント中の判定 | **保持し続ける（根本原因 2）**。`nextMusicState` は `inEvent` の間は無条件に今の曲を保っていた（PR #169 の仕様）。毎フレーム呼んでも、演出が終わるまで静けさを数えない |
| フェードがボス曲に効くか | 効く。`setMusicCue('explore')` → `returnToWorld` は今の曲を 2.5 秒、下がっていく途中の曲（フェーズの p1）を 0.08 秒で下げる。原因は audio.js ではなく、`setMusicCue('explore')` が呼ばれないこと |
| フェーズ 2 の変奏の保持 | 状態は `{cue:'boss', variant:'p2'}`。探索へ戻れば p1 / p2 とも消える（unit で確認） |
| 古い再生・コールバック | 読み込み中のボス曲は `cueToken` で捨てる。後始末のタイマーは `killVoice` の台帳から消すだけ（unit で確認） |
| 宵待ちの村固有か共通か | **共通の BGM 管理（ゲームの状態 → 音楽）側**。`onBossDefeated` はどのボスでも会話の状態（演出 or 結果画面）に入るので、ボス戦のある全ての場所で起きる（演出の長い宵待ちの村・森の洋館・幽霊船で目立つ）。宵待ちの村の音源・audio.js の再生処理ではない |

## 計画（Planner）

1. `nextMusicState`: 会話・演出の間も、戦いが終わっている（ボスがいない・敵の目標値が EXIT 未満）なら静けさを数え、`CALM_HOLD`（4 秒）で探索へ戻す。演出中に戦闘・ボスの曲へ入らない・変奏を替えない、戦いが続く会話では今の曲を保つ、は維持
2. 音楽の状態の更新を `updateMusicCue(dt)` に分け、遊べる間（`updateCombatMusic`）・演出の分岐・会話の分岐のすべてから毎フレーム呼ぶ
3. イベントの間の「戦いが終わった」は、18m 以内のボスがいないだけでなく、**この場所に倒していないボスがいない**（`bossAlive`。遠い・眠っているボスも含む）こと。段階の演出でボスから離れてもボス曲を下げない（Reviewer Round 1 の指摘 2）
4. audio.js のフェード（2.5 秒）・戻る位置・同時 2 つまでは変えない
5. `?dev=1` の BGM 表示に戦闘・ボスの曲（`cue:boss/p2`）と探索へ戻るまでの静けさの秒数（`calm:`）を出す（E2E が読む。通常の URL では出ない）

## Files To Change

- `src/core/music-state.js`、`src/legacy/parts/13-update-loop.js`、`src/legacy/parts/14-hud-boot.js`
- テスト: `tests/unit/music-state.test.js`、`tests/unit/music-cue-playback.test.js`、`tests/boss-defeat-bgm.spec.js`（新規）
- 記録: DEC-053 の追記、本ファイル

## Files Not To Change

- `src/audio/*`（再生・フェード・台帳）、音源、作曲ツール・Studio・v5、SE、戦闘・撃破の処理・演出

## 受け入れ条件

依頼 §4 の 1〜10（テストとの対応は Implementation Result）

## Status History

| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-09 | Task | — → IN_PROGRESS | Agent | Human の依頼で起票・着手 |
| 2026-12-09 | Test | 再現 | Agent | 修正前のコードで E2E: 後日談の「……ありがとう。」の間も cue:boss/p2(不具合を再現)。unit 3 件が修正前に失敗 |
| 2026-12-09 | Review | Round 1 CHANGES_REQUIRED | Reviewer | 後日談は演出の分岐を通る(会話の分岐だけでは直らない)・遠い/眠るボス・テストの経路 |
| 2026-12-09 | Review | Round 2 PASS | Reviewer | |
| 2026-12-09 | Task | IN_PROGRESS → DONE | Agent | PR #169 を更新 |

## Implementation Result

- 撃破後の BGM(E2E の実測、ゲーム内時間): 撃破 6.0 秒 → 静けさを数える間はボス曲(p2)のまま → 10.0 秒(撃破から 4.0 秒)に探索へ → ボス曲は 2.5 秒で下がる。黄昏の小径は頭からではなく、戦闘前からの時計の位置(37.3 秒)から 2.5 秒で上がる。同時に鳴る BGM は 2 つまで
- 依頼 §4 とテストの対応:
  1 通常戦闘の終了 = music-state「B-1」・cue「探索 → 戦闘 → 探索」/ 2 ボス撃破 = E2E・「B-2/B-3」/ 3 フェーズ 2 の変奏中の撃破 = E2E(p2)・cue「B-2〜B-5…」/ 4・5 探索の復帰と位置 = E2E・cue「B-2〜B-5…」/ 6 撃破の演出で早く止めない = E2E(calm < 4 の間 cue:boss)・「B-2/B-3」/ 7 フェードの重複 = cue「…フェードは 1 回」/ 8 古いコールバック = cue「B-8」2 件 / 9 同時 2 つまで = E2E・cue / 10 副作用 = 「B-10」・「B-6」・既存の酒場・BGM の E2E
- 残課題: ボスに負けた戦闘不能の画面ではボス曲のまま(ボスは生きている。戻る・再挑戦で止まる。PR #169 と同じ)。iPhone 実機での確認

### Autonomy Metrics

| 項目 | 値 |
| --- | --- |
| Human Escalation Count | 0 |
| Human Decision Count | 0 |
| Auto Fix Count | 1(Review Fix Loop: Round 1) |
| Reviewer Round Count | 2 |
| Test Retry Count | 0 |
| PR Created | No(既存の #169 を更新。§21: 同じブランチは既存の PR を更新) |
