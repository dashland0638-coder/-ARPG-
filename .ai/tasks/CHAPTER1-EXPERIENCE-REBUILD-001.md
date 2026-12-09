# CHAPTER1-EXPERIENCE-REBUILD-001 — 第一章シナリオ・探索体験・カメラシステム全面再設計

Status: DONE
Base: `claude/environment-fix-001-ohg72k`（PR #167。PR #164 merged を確認。EFFECT-REBUILD-001 は PR #166 で別に提出済み）
Branch: `claude/chapter1-experience-rebuild-001-ohg72k`
Request: Human の依頼 2026-12-08「CHAPTER1-EXPERIENCE-REBUILD-001」
Analysis: `.ai/reports/CHAPTER1-EXPERIENCE-REBUILD-001-analysis.md` / Design: `.ai/design/CHAPTER1-EXPERIENCE-REBUILD-001-design.md` / Decision: `.ai/decisions/DEC-052-chapter1-camera-modes.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1。カメラの方針は依頼 §2 が Human の方針）
- Escalation Check: None
  - E-1（ゲーム仕様）: 戦闘の数値・攻防・スキル・敵 AI・当たり判定・範囲・発生・回避・造形・装備方針・セーブの互換は変えない
  - E-2（決定記録）: DEC-026 HD-2（道の既定のカメラ）は守る（道は見下ろし）。GHOSTSHIP-REBUILD-003 の船尾固定は、今回の Human の依頼（第一章全体のカメラ再設計）が上書きする範囲。DEC-052 に記録し、設定「見下ろし」で従来の画に戻せる
  - E-4（新しい仕組み）: 依頼が求めた共通カメラ。装備・収集・強化の新しい仕組みは足さない
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
第一章の探索を、場所ごとに合ったカメラ（探索の追従 / 既存の戦闘 / 特殊俯瞰）で体験できるようにする。森の洋館を先行実装し、宵待ちの村・幽霊船へ展開する（道は景色の描画回数の上限のため見下ろしのまま）。シナリオの骨格・進行・酒場は実装済みで仕様と一致しているので作り直さない。

## Work Items
1. 調査（12 項目 × 各段）→ analysis
2. 設計 → design・DEC-052
3. カメラの中核（`core/explore-camera.js`、`13-update-loop.js` への組み込み、設定とセーブの互換）
4. 森の洋館（追従・分かれ道と岩棚の特殊俯瞰・戦闘・館の中の壁）
5. 展開（宵待ちの村・幽霊船。道・時計塔・酒場は見下ろしのまま）、マップ端の確認
6. 出来事・酒場の回帰
7. 性能（844×390、軽量 / 高）
8. 回帰・Reviewer・PR

## Files To Change
- `src/core/explore-camera.js`（新規）・`src/legacy/concat-plugin.js`
- `src/legacy/parts/13-update-loop.js`（カメラのモード・壁・地面・幽霊船の固定の条件）
- `src/legacy/parts/14-dungeon-ghostship.js`（船尾向きの固定の条件）
- `src/legacy/parts/03-dungeons-mansion-temple.js`（荷車の箱に `noCamera`）
- `src/legacy/parts/14-hud-boot.js`・`09-save-load.js`・`index.html`（設定「探索カメラ」）
- tests: `tests/unit/explore-camera.test.js`（新規）・`tests/chapter1-camera.spec.js`（新規）・`tests/unit/ghostship-story.test.js`（DEC-052 に合わせた更新）・`tests/ghostship-chapter1.spec.js`（決まったキーの向きで歩く前に設定「見下ろし」を選ぶ。シナリオの主張は不変）
- tools: `tools/visual-capture/ch1-camera-shots.mjs`（新規）
- docs: `docs/DUNGEON_RENDERING.md`・`docs/SCENARIOS.md`・`.ai/*`

## Files Not To Change
- `src/core/battle-camera.js`（戦闘カメラの値）・敵・戦闘・スキル・装備・セーブの形式

## Status History
- 2026-12-08 ANALYZING → PLANNING → IMPLEMENTING → TESTING → REVIEWING
- 2026-12-08 Review R1 PASS（Minor 5・Nit 4 → 修正）→ 回帰の失敗 2 を修正 → R2 PASS（Minor 2 → 修正）→ 遠くの描画を切る → R3 PASS（Minor 1 → 記録）→ PR → DONE

## Implementation Result

### Agent Decisions
- 探索の追従は森の洋館・宵待ちの村・幽霊船。道は追従を試したが景色の描画回数の上限（`road2.spec.js` の 60）を超えた（宿場 94）ので見下ろしに戻した（DEC-026 HD-2 を守る）
- 時計塔・酒場・訓練場・第一章の外は見下ろしのまま（上の階を描かない作り・部屋の形を読ませる作り）
- 特殊俯瞰は 6 区画（森の分かれ道 2・岩棚・村の中央広場・水門・幽霊船の食堂）
- ボスのロックオン中は追従へ落とさない（Review R1）
- 追従の間だけ camera.far を霧で見えなくなる距離（2.0/霧の濃さ）にする（村の商店街の描く回数）
- 幽霊船の船尾向きの固定は見下ろし設定の時だけ
- シナリオ・進行・酒場・交代は実装済みで仕様と一致（analysis §0）。作り直さない

### Test Report
| 区分 | 結果 |
| --- | --- |
| Build | PASS |
| Unit | 2516 / 2516 PASS（skip 1 既存）。新規 `explore-camera.test.js` 13 件 |
| Protocol | 16 / 16 |
| E2E 第一章の回帰（48 spec・199 件） | 197 PASS / 2 FAIL → 修正（道を見下ろしへ・幽霊船の歩行テストの設定）→ 失敗した 2 spec を含む 33 件 PASS |
| E2E 最後の変更後 | chapter1-camera（4）・duskvillage・dusk-village-route・mansion-scenario・mansion-forest-route 19 / 19 PASS |

### 性能（844×390、SwiftShader、他の処理なし。`tools/visual-capture/ch1-camera-shots.mjs` の PERF=1、各地点 120 フレーム）
描く回数 p50（追従 / 見下ろし）。画質「軽量」「高」で描く回数は同じ（画質は解像度と影だけ）:
| 地点 | 追従 | 見下ろし |
| --- | --- | --- |
| 洋館 出撃地点 | 294 | 249 |
| 洋館 森の奥 | 323（far で 346 から） | 251 |
| 洋館 前庭 | 219 | 234 |
| 洋館 墓所の分かれ道（俯瞰） | 255 | 267 |
| 洋館 玄関ホール | 210 | 217 |
| 村 中央広場（俯瞰） | 296 | 312 |
| 村 商店街 | 442（far で 550 から） | 252 |
| 村 奥 | 280 | 196 |
| 幽霊船 船底 | 288 | 294 |
| 幽霊船 食堂（俯瞰） | 218 | 219 |
| 幽霊船 船長室 | 300 | 222 |

1 フレームの時間 p50（SwiftShader はソフトウェア描画なので絶対値は実機と無関係。比だけ）: 軽量 洋館の出撃地点 152 / 120 ms・村の商店街 145 / 128 ms・幽霊船の船長室 78 / 75 ms、高 洋館の出撃地点 447 / 375 ms・村の商店街 470 / 438 ms。
JS ヒープ 58〜66 MB（変わらない）。シェーダーのプログラム数 48（洋館・幽霊船）/ 52（村）で追従・見下ろしとも同じ（カメラは材質・光源を作らない。点光源の数と Shader Warmup は不変）。カメラの切り替えは割り当てなし（`_camRig` の使い回し）。

### 未解決
- 支援キャラが後ろを歩くので、追従カメラとプレイヤーの間に入ることがある（支援の AI の位置取りを変えると AI の挙動の変更になるため触らない。Review M3）
- 村の商店街の描く回数は追従で 442（見下ろし 252）。実機で重ければ村にも部屋ごとの描画（洋館の roomCells）を入れる
- 天井の無い部屋（洋館・幽霊船）は追従で壁の上の暗い空が見える（DEC-052 §7 で受け入れ）

## Completion
- Reviewer: Round 1 PASS（Minor 5・Nit 4）→ Round 2 PASS（Minor 2）→ Round 3 PASS（Minor 1）。指摘は M3（支援の位置取り）以外すべて反映。`.ai/reports/CHAPTER1-EXPERIENCE-REBUILD-001-review.md`
- PR: https://github.com/dashland0638-coder/-ARPG-/pull/168（main への merge は Human）
- #167 の squash merge（b83b94c）の後に main を取り込んだ（ae8349b）。
  - #167 から受け継いだ 6 ファイルの add/add の衝突は main の版を取った。そのうえで #168 自身の 1 行（荷車の壁の `noCamera:true`）を戻した。
  - 差分がカメラの作業だけであることは、Reviewer（独立）が確かめた（PASS）。
- 取り込み後の CI（run 48195820900）で `menu-character-layout.spec.js` が 2 件落ちた（1280×800 と 844×390 タッチ）。
  - FACT: 設定の数が「期待 11 / 実際 12」だった。12 項目目は DEC-052 で足した本番の設定「探索カメラ」。
  - 修正: 期待値を 12 にした。仕様変更に合わせた更新で、数はちょうどで数え続ける。`#set-camfollow` が見えることの検査も足した。

## Autonomy Metrics
| 項目 | 値 |
| --- | --- |
| Auto-fix count | 7（設定の数の期待値（CI）・Review R1 の 1 式・道の描画回数・幽霊船の歩行テスト・R2 の 1 式・村の描く回数・R3 の記録） |
| Human Escalation count | 0 |
| Review Rounds | 3 |
| Human Decision | None |
