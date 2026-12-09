# MUSIC-AUDIO-REBUILD-001 — BGM Composer 先行整備 + ゲーム内 BGM / SE 刷新

Status: DONE（PR #169。CONTENT READY = HUMAN DEVICE CHECK REQUIRED。merge は Human）
優先度: 通常

## Approval

- [x] Approved（Human 2026-12-09 の依頼「MUSIC-AUDIO-REBUILD-001」。Agent Protocol 2.0 で PR 作成まで自律的に進める指示）
- Approval type: Human Goal + Agent Approval（実装の詳細）
- Escalation Check: 該当なし（既存仕様の変更は DEC-053 に理由と影響を記録。MUSIC-AUDIO-004〜007 は変えない）

## Goal

控えめな中世ファンタジーの音で、映像・シナリオ・戦闘・探索と一体の体験を作る基盤を整える。先に BGM Composer を整えて試作曲で方向性を確かめ、その後にゲームの BGM と攻撃 SE へ入れる。

## 調査（Analyzer）

[`../reports/MUSIC-AUDIO-REBUILD-001-analysis.md`](../reports/MUSIC-AUDIO-REBUILD-001-analysis.md)

## 計画（Planner）

1. **Studio**（`tools/music-composer/studio/`）: 曲データ（`songs.js`）・コア（`studio-core.js`: 記譜・層・ガード・検証・編集・書き出し）・再生（`studio-player.js`: 合成音 / サンプル、層のバス、環境音）・画面（`index.html` + `studio-app.js`: パステル、下部固定の操作、タイムライン、ミキサー、編集）
2. **試作 3 曲**: 探索「黄昏の小径」/ 通常戦闘「剣戟の律動」/ ボス「黒鐘の主」(2 フェーズ)
3. **書き出し**（`scripts/render-studio.mjs`）: サンプル音源で書き出し、層・楽器別のステムで釣り合いを測る → `public/audio/bgm/` と `exports/studio-bgm.json`
4. **ゲームの BGM**: 宵待ちの村の探索曲、戦闘 / ボスの場面の曲（`core/music-state.js` + `audio.js` の `setMusicCue`）、場所の移動の 0.6 秒のフェード
5. **攻撃 SE**: 武器別の表（`core/weapon-sfx.js`）、大剣 3 段階、`slashHeavy` の作り直し、戦騎士の打撃と音の山を揃える、使い回しの整理、追加候補の採否

## Files To Change

- **新規**: `tools/music-composer/studio/*`、`tools/music-composer/scripts/render-studio.mjs`、`tools/music-composer/exports/studio-bgm.json`、`public/audio/bgm/{explore-dusk,battle,boss-p1,boss-p2}.mp3`、`src/core/music-state.js`、`src/core/weapon-sfx.js`、テスト（unit 6・E2E 1）、DEC-053、本ファイル、調査報告
- **変更**: `src/audio/audio.js`、`src/audio/procedural-bgm.js`、`src/audio/asset-manifest.js`、`src/legacy/concat-plugin.js`、`src/legacy/parts/{02-world-common,05-rendering-rig,07-ai-combat,13-update-loop}.js`、`tests/unit/tavern-bgm.test.js`（DEC-053 の Supersedes）、`tools/music-composer/README.md`

## Files Not To Change

- v5.x の作曲アプリ・`sample-engine.js`・`samples/`・酒場 BGM の音源と書き出し
- 戦闘の数値・判定・攻撃の発生時刻・敵の AI・描画・カメラ・セーブ

## 受け入れ条件

1. Studio で 3 曲が再生 / 一時停止 / 停止でき、旋律・伴奏・環境音・楽器ごとの音量を動かせる。旋律がタイムラインに出る
2. 書き出した 3 曲で、旋律が伴奏より +3 dB・環境音より +6 dB 以上。継ぎ目・欠落なし
3. 戦闘・ボス・フェーズ・探索への戻り・場所の移動で瞬断しない。読めない曲は場所の曲のまま
4. `slashHeavy` が鳥の声に聞こえない（構造のテスト）。大剣の 3 段階が区別される。既存の SE の fallback が残る
5. サンプル音源の既定オフと MUSIC-AUDIO-004〜007 を変えない
6. build・unit・protocol・関連 E2E・独立 Reviewer PASS

## Agent Decisions

DEC-053 の 1〜11 を参照（Task を越えて効くため DEC に記録）。Task の中だけの判断:

- 合成音の音量（`SYNTH_GAIN`）はサンプル音源との楽器別ステムの差の平均で決めた（合成音で聴いても釣り合いが変わらない）
- 書き出しは固定シード（20261209）で再現できる。Studio で編集した曲は JSON で書き出し、`songs.js` に取り込んで書き出す
- 追加 SE の採否: Punish Hit・Perfect Brace・Predictive Hit・Posture Break・Enemy Step は採用（既存の汎用音の流用を置き換える役割がある）。Posture Critical は不採用（ゲームに状態が無い）

## Status History

| Date | Target | From → To | By | Note |
| --- | --- | --- | --- | --- |
| 2026-12-09 | Task | — → IN_PROGRESS | Agent | Human の依頼で起票・着手 |
| 2026-12-09 | Task | IN_PROGRESS → REVIEWING | Agent | 実装・テスト完了、独立 Reviewer へ |
| 2026-12-09 | Review | Round 1 CHANGES_REQUIRED | Reviewer | R-1〜R-4(重要)・R-5〜R-8(nit)。全て修正(db092da) |
| 2026-12-09 | Review | Round 2 CHANGES_REQUIRED | Reviewer | N-1(重要)・N-2(nit)。修正(dac2cbc) |
| 2026-12-09 | Review | Round 3 PASS | Reviewer | |
| 2026-12-09 | Task | REVIEWING → DONE | Agent | PR #169 作成(merge は Human) |

## Implementation Result

- Studio・試作 3 曲・書き出し・ゲームの場面の曲・攻撃 SE を実装（受け入れ条件 1〜6）
- 書き出し（サンプル音源）: 探索 旋律/伴奏 +5.4 dB・旋律/環境音 +9.9 dB、戦闘 +3.7 dB（環境音なし）、ボス +3.2 dB / +15.8 dB。継ぎ目 0・欠落 0・合成音への置き換わり 0
- 合成音（Studio の既定）でも楽器ごとの鳴りをサンプルに揃えた（探索 +7.1 / +11.0 dB）
- Review: [`../reports/MUSIC-AUDIO-REBUILD-001-review.md`](../reports/MUSIC-AUDIO-REBUILD-001-review.md)（Round 3 で PASS）
- 残課題: iPhone 実機のメモリ（見積もり最大約 68 MB）・CPU・フレームレートの測定（MUSIC-AUDIO-005 と同じ）。音の印象（世界観に合うか）は Human の試聴

### Autonomy Metrics

| 項目 | 値 |
| --- | --- |
| Human Escalation Count | 0 |
| Human Decision Count | 0 |
| Auto Fix Count | 2（Review Fix Loop: Round 1・Round 2） |
| Reviewer Round Count | 3 |
| Test Retry Count | 2（`bgm-regression.spec.js:200`: 修正の途中・並行実行の負荷で 3 分のタイムアウト、最終コードの単独の再実行で PASS。`music-sample-engine.spec.js:174`。書き出しと並行の負荷でタイミングが 0.013 秒超過、単独の再実行で PASS。本変更は v5 アプリに触れていない） |
| PR Created | Yes（#169） |
