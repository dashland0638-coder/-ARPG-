# VISUAL-REBUILD-001

Status: IN_PROGRESS（Phase 1・2 = DONE、PR #156。Phase 3 以降 = 計画済み、未着手）

Design: .ai/design/VISUAL-DIRECTION-002.md
Analysis: .ai/reports/VISUAL-REBUILD-001-P1-analysis.md
Decision: .ai/decisions/DEC-047-visual-direction-002.md

## Approval
- [x] Approved（Phase 1・2）
- Approval type: Human の依頼（「VISUAL-REBUILD-001：VISUAL-DIRECTION-002 全面ビジュアル再構築」2026-12-03）。依頼 §15 が「まず Phase 1 と Phase 2 を実行し報告する」と段階を指定しているため、Phase 1・2 の成果を 1 つの PR にして報告する（`.ai/AGENTS.md` §0 の「Human が依頼文で段階を求めた場合」）
- Escalation Check: Phase 1・2 は E-1〜E-7 / E-9 に当たらない（文書・調査・撮影の道具のみ。ゲームのコードを変えない）。Phase 3 の着手前に答えが要る事項を下の `## Escalation` にまとめた（E-1・E-2）。どちらも Phase 3 の最初の Work Item（VR-1）の着手は妨げない
- Approved by / date / where: Human（依頼文）/ 2026-12-03 / Claude Code セッション。記入: Planner（Agent）
- Scope of approval: Phase 1（調査）・Phase 2（VISUAL-DIRECTION-002 の文書化）・Phase 3 以降の計画。ゲームのコード・モデル・Material・モーション・シナリオ・UI は変えない
- Persistence: 許可（branch `claude/visual-rebuild-001-crvz3j`、`main` @ `730e0b7` から分岐）

## Goal
「かわいく個性的なキャラクターが、美しい光と影に包まれた、雰囲気のあるファンタジー世界を冒険する、完成度の高い 3D アクション RPG」へ、ゲーム全体のビジュアルを再構築する。**自キャラクターを最優先**し、代表キャラクターの完成形を基準に世界全体へ広げる。

## Constraints
- VISUAL-DIRECTION-002 §9 の「変えないもの」（戦闘・判定・操作・能力値・バランス・進行・加入・切り替え・セーブ / ロード・イベント構造・5 頭身・承認済みの衣装・T-1 の目・影の旅人）
- DEC-046: テストの削除・無効化・緩和の禁止。独立 Reviewer と画像の確認を省かない。E2E の実行中にソースを編集しない
- 見た目が変わる段階は Human の目視の承認を受けてから次へ（DEC-035 の規則、依頼 §14 Phase 4）
- `main` へ merge しない

## Phase と Work Items

| Phase | Work Item | 内容 | Status | PR |
|---|---|---|---|---|
| 1 | VR-0a | 既存資料・実装の調査、現状の撮影（Analysis） | DONE | #156 |
| 2 | VR-0b | VISUAL-DIRECTION-002 の文書化、DEC-047、撮影の道具 `tools/visual-capture/capture.mjs` | DONE | #156 |
| 3 | VR-1 | 描画と Material の土台（剣士で確認、全職に効く無害な部分のみ） | PLANNED | PR-1 |
| 3 | VR-2 | 剣士の体型の量感・関節・手 | PLANNED | PR-2 |
| 3 | VR-3 | 剣士の顔（質感）・髪の束・帽子 | PLANNED | PR-3 |
| 3 | VR-4 | 剣士の衣装の厚み・素材・大剣 | PLANNED | PR-4 |
| 3 | VR-5 | 剣士の動きの見た目（呼吸・重心・振り終わり・裾の二次動作） | PLANNED | PR-5 |
| 4 | VR-6 | 剣士の品質の確立（§7-1 の基準・5 つの光・Human の目視） | PLANNED | PR-2〜5 の Human Review |
| 5 | VR-7〜9 | 盗賊 → 魔法使い → 弓師へ展開 | PLANNED | PR-6〜8 |
| 5 | VR-10 | 上位職 4 職（戦騎士・バーサーカー・魔導士・鷹の目） | PLANNED | PR-9 |
| 6 | VR-11〜 | 背景 → 光 → UI（各マップ・各段で別の Task として起票） | PLANNED | 個別 |
| 7 | VR-final | 総合検証（ビルド・Unit・Protocol・E2E・全職・切り替え・戦闘・マップ・iPhone・性能） | PLANNED | 個別 |

### Phase 3 の各 Work Item の詳細（すぐ着手できる単位）

改修案の番号（B-1・H-1 など）は Analysis §7。

**VR-1 描画と Material の土台**（剣士で確認、見た目が変わるのは M-2 の肌と M-4 の布の織りだけ）
- M-1: 役割の Material の分離（leather・metal・inner・bodyBase を足す）。色は今の配色表の値のまま。`applyPlayerPalette`・`P.roleMats`（M-5）
- M-2: 肌の回り込み（`onBeforeCompile`）。値は剣士で決め、4 職の肌に同じ拡張（影の旅人は対象外）
- M-4: 布の織りのテクスチャ（`textures.js` に関数を 1 つ追加）
- 変更予定ファイル: `06-player-enemy.js`（`buildPlayer` の Material）・`src/render/player-palette.js`・`src/textures/textures.js`・unit（`player-palette.test.js`）・E2E（`character-palette.spec.js` の役割の追加）
- 検証: Build・Unit・`character-palette`・`character-visual-budget`（期待値は変えない。新しいシェーダーで描画回数が増えないこと）・`wanderer-visual-freeze`・撮影（前後）

**VR-2 体型**（B-1〜B-4、R-3 の部品のまとめ）
- 断面 12〜16 点の Loft（オプション、既定は今のまま）・肩の流れ・関節の重ね・手
- 同じ骨・同じ Material の部品のまとめ（描画回数を減らす）
- 変更予定: `05-rendering-rig.js`（断面の表・`makeBodyProfile` のオプション）・`06-player-enemy.js`・関連 E2E の目印
- 検証: `character-motion`（5.0 頭身・肩幅）・`combat-stance-p3r`・`arm-combat-stance`・`arm-relaxed-pose`・`character-clothing`・`body-standard-stow`・予算（E-2 の回答に従う）・撮影

**VR-3 顔・髪・帽子**（F-1〜F-3、H-1〜H-4、M-3）
- 顔の折れの段・黒目の階調と光の点・まぶたの影（形は T-1 のまま）
- 髪の束（`makeHairClump`）・背面の穴・光沢の帯・帽子の丸み
- 検証: `head-hair-penetration`・`face-preview`・撮影（背面を必ず含む）・顔確認モード

**VR-4 衣装・武器**（C-1〜C-4、W-1）
- 縁の厚み・内側の暗い面・ズボンのたるみと裾・大剣の面取りと柄の巻き
- 検証: `character-clothing`・`character-weapon-visual`・`body-standard-stow`・`combat-stance-p3r`（手と柄）・撮影

**VR-5 動きの見た目**（P-1・P-2）
- 呼吸・重心・振り終わり（姿勢の曲線のみ）・裾の二次動作
- 検証: `character-motion`・`combat-stance-p3r`（≤ 70 rad/s）・`auto-combo`・`air-actions`・`combat-*`（時間・判定が同じ）・攻撃の連続撮影

**各 PR の共通の手順**（DEC-046）: 最小限の設計 → 実装 → Build・Unit・Protocol・関連 E2E → `capture.mjs` で前後の比較画像（全身 × 5 つの光 × 4 方向、顔の寄り、ゲームのカメラの通常・戦闘待機・攻撃）→ 修正 → 独立 Reviewer → PR（前後の画像を本文に）→ Human Review

## Agent Decisions
- **AD-1 代表キャラクター = 剣士**。第一章の固定の主人公で露出が最大、布・革・金属・毛皮と帽子・髪・長いコート・両手の大剣を全部含むので、ここで作る共通関数が他の 3 職にそのまま使える。P3R の W-A が確定済み。影の旅人は `charKey` の分岐と凍結のテストで分ける（Analysis §8）
- **AD-2 撮影の道具を `tools/visual-capture/capture.mjs` に置く**。前後の比較を同じ条件（同じ光・同じ向き・同じ画角）で撮るため。ゲームのコードは変えず、テストと同じ作法（連結スクリプトの末尾に参照を足す）で撮る。光の 5 条件は撮影の中だけの一時的な差し替え（マップの光は第 3 段まで変えない。VISUAL-DIRECTION-002 §5）
- **AD-3 第 1 段ではマップの光を変えない**。キャラクターの魅力は Material（肌の回り込み・髪の光沢・素材の差）で 5 つの光の条件に耐えるようにする。全体の補助光・露出（W3-3 は未承認）は第 3 段
- **AD-4（取り下げ）**: 最初の撮影の背面の黄色い斑点は、後ろのトレーニング人形の X 線の殻（仕様どおり）だった（独立 Reviewer の指摘、Analysis §4 R-1 の訂正）。直す対象から外し、`capture.mjs` が寄りの描画の間だけプレイヤー以外の X 線の殻を隠すようにした
- **AD-5 Phase 1・2 の成果を 1 つの PR（PR-0）にする**。依頼 §15 が報告の区切りをここに置いているため。Phase 3 以降は Work Item ごとに PR を分ける（同じ PR に混ぜない）

## Escalation

## Escalation E-1: 再構築したキャラクターの輪郭線（常時の暗い線 + 明るい縁取りの線）をどうするか
- Trigger: E-2（既存の Human の指示「常時アウトライン」2026-08-31、`addOutline` の `always`）
- Facts: 1 メッシュにつき殻 2 枚（暗い線 0.022〜0.032・明るい線 `0xdcd0b0` 0.014）を法線方向へ押し出して描く（`05-rendering-rig.js:2575-2623`）。明るい線が「金色の縁取り」に見え、硬い・プラスチックの印象の一因（撮影 `baseline-warrior-head-5lights.jpg`）。剣士の見えるメッシュ 291 のうち輪郭線の殻が 140（約 48%。Analysis §4 R-2）。`flatShading` の部品では線が切れる
- Why Agent cannot decide: 常時の輪郭線は Human の指示で入ったもので、002 の文面からは残すか外すかが一意に決まらない
- Options:
  - A（推奨）: 暗い線は残し、細く（0.012〜0.016）・色を服の暗い色に寄せる。明るい縁取りの線はプレイヤーから外し、輪郭の分離は Material と縁取りの光で作る — 影響: セミリアルの質感に合う／明るい線の殻（約 70）が減り、描画対象が約 24% 減る／見下ろしの輪郭の読みやすさは暗い線で保つ／値の表だけで戻せる
  - B: 今のまま（2 枚とも残す） — 影響: 今の見た目に近い／描画回数は減らない
  - C: 輪郭線を全部外す — 影響: 最もリアル寄り／暗い場所で背景に沈みやすい（001 §9 の「シルエットは必ず見える」に反する恐れ）
- Recommendation: A。002 の「セミリアル・人形のような立体感」と「iPhone の性能」の両方に効き、001 §9 の読みやすさも保てるため
- Minimal answer: 「A で OK」/「B」/「C」

## Escalation E-2: 予算テストの三角形の上限を、再構築に合わせて変えてよいか
- Trigger: E-2（DEC-035「ポリゴン数を増やすことを解決策にしない」と T-0 の記録値。DEC-046「テストの緩和の禁止」）
- Facts: `tests/character-visual-budget.spec.js` は、9 キャラクターの描画回数・三角形・Material の数が T-0 の記録値（剣士 全 292・三角形 21,928）を超えないことを確かめる。002 は「無条件に増やさない／必要ならメッシュを直す」（DEC-047 の読み替え）。体の断面（12〜16 点）・髪の束・縁の厚みで三角形は増える見込み（INFERENCE: 剣士で +30〜50%）。同時に、部品のまとめと輪郭線（E-1）で描画回数は減らせる
- Why Agent cannot decide: テストの期待値を上げるのは「緩和」に当たり、DEC-046 で Human の承認が要る
- Options:
  - A（推奨）: 描画回数の上限は今の値のまま（減らした分だけ下げる）。三角形の上限だけ 1 体 35,000 に上げる。影の旅人のハッシュは変えない — 影響: 形の改善の余地ができる／描画回数の監視は今より厳しくなる／iPhone の負荷は描画回数が主なので実質の負担は増えにくい
  - B: 三角形の上限も今のまま — 影響: 体・髪・衣装の改善が頂点を配り直す範囲に限られ、002 の品質に届きにくい
- Recommendation: A
- Minimal answer: 「A で OK」/「B」/ 上限の数値

## Status History
- 2026-12-03 Phase 1・2: 調査・撮影・VISUAL-DIRECTION-002・DEC-047・撮影の道具・計画（Orchestrator / Analyzer / Planner）。REVIEWING
- 2026-12-03 Review Round 1: CHANGES_REQUIRED（B-1: 背面の黄色い斑点の原因の誤り。非 blocking 4 件）→ 修正（`2cd063f`）
- 2026-12-03 Review Round 2: PASS（独立 Reviewer = 別のサブエージェント。Unit を再実行、撮り直した画像を目視で確認）
- 2026-12-03 CI（Test）: 2 回とも `tests/testmode-current.spec.js` の 2 件だけ失敗（476 件成功）。宵待ちの村のボス戦の前準備で Arena のボタンが 20 回とも押せない。PR #156 はゲームのコード・テストを変えておらず、同じコードは `c2d16ee` の CI で成功、手元でも成功（9/9）。CI の環境でだけ起きる前準備の失敗として、押せなかった時は上にある要素を記録してから同じ click の処理を直接呼ぶようにした（確かめる内容 = 経験値・レベルは変えない）

## Review
- Reviewer: 独立のサブエージェント（実装者と別のコンテキスト。読み取りのみ）
- Round 1: CHANGES_REQUIRED — B-1: 斑点はトレーニング人形の X 線の殻（仕様どおり）で、プレイヤー自身の透けではない（プレイヤーの殻を隠しても消えず、プレイヤー以外を隠すと消えることで確認）。非 blocking: 輪郭線の割合（約 48%）、全体光 3 灯 + 点光源、一覧画像の再現の手順、後頭部の記述
- Round 2: PASS — 指摘はすべて反映済み。新しい指摘なし

## Implementation Result（Phase 1・2）

### Changed Files
- `.ai/design/VISUAL-DIRECTION-002.md`（新規）
- `.ai/reports/VISUAL-REBUILD-001-P1-analysis.md`（新規）
- `.ai/reports/VISUAL-REBUILD-001-assets/`（新規: 現状の撮影 5 枚 + 計測 4 件）
- `.ai/decisions/DEC-047-visual-direction-002.md`（新規）
- `.ai/tasks/VISUAL-REBUILD-001.md`（本ファイル、新規）
- `tools/visual-capture/capture.mjs`（新規。開発用の撮影の道具。ゲームのコード・テストの設定は変えない）
- `tools/visual-capture/montage.sh`（新規。撮影からレポートの一覧画像を作る）

### Test Report
- ゲームのコードの変更なし。撮影の道具で 4 職を撮影し、ページのエラー 0 件（`*-metrics.json` の `errors`）
- Build: 成功（`npm run build`）
- Unit / Protocol: `npm run test:unit` 2385 件（pass 2384・fail 0・skip 1。`ai-protocol.test.js` を含む）
- E2E: 対象外（ゲームのコード・テストの設定の変更なし）

### Autonomy Metrics
- Human Escalation Count: 1（E-1・E-2 を 1 回にまとめて報告）
- Human Decision Count: 0
- Auto Fix Count: 1（Review Fix Loop Round 1）
- Reviewer Round Count: 2
- Test Retry Count: 0
- PR Created: Yes（#156）
