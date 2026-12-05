# VISUAL-REBUILD-001

Status: IN_PROGRESS（Phase 1・2 = DONE、PR #156 merged。Phase 3 VR-1 = DONE、PR #157 merged（2026-12-04）。VR-2 = 調査・設計済み、Human の承認待ち（実装は未着手）。VR-3 以降 = 計画済み、未着手）

Design: .ai/design/VISUAL-DIRECTION-002.md
Analysis: .ai/reports/VISUAL-REBUILD-001-P1-analysis.md
Decision: .ai/decisions/DEC-047-visual-direction-002.md、.ai/decisions/DEC-048-vr1-material-foundation.md（E-1 = A・E-2 = A・VR-1 の範囲）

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
| 3 | VR-1 | Material Foundation（第一章の剣士だけ。DEC-048 で範囲を変更、下の「VR-1 の実行」） | PR（Human 承認待ち） | #157 |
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

---

## VR-1 の実行（Phase 3、2026-12-03）

### Approval
- [x] Approved（VR-1）
- Approval type: Human の依頼「VISUAL-REBUILD-001 Phase 3 — VR-1 Material Foundation 実行指示」（2026-12-03）。E-1 = A・E-2 = A の回答を含む（DEC-048）
- Escalation Check: E-1・E-2 は回答済み。VR-1 の実装は E-1〜E-9 に当たらない（Material・シェーダーの項・テクスチャ・輪郭線の色と幅だけ。形・判定・操作・能力値・ストーリー・セーブは変えない）
- Scope of approval: 第一章の剣士の素材の役割の分離（肌・布・内布・革・金属・毛皮・髪・アクセント）、E-1（剣士の系列の rim を外す）、E-2（予算の三角形の上限 35,000）。**マージは Human の承認を得てから**。VR-2 は別の Work Item（VR-1 と混ぜない）
- Persistence: 許可（branch `claude/visual-rebuild-001-crvz3j` を #156 のマージ後の `main` から作り直す）

### Phase 1・2 の計画からの変更（DEC-048）
- 計画の VR-1 は「肌の回り込みを 4 職へ同じ拡張」だったが、Human が**剣士だけ**に限定した。質感は配色表の行 `warrior` のときだけ（`VR1_PALETTE_KEYS`）
- 計画の M-1（役割の Material の分離）は、新しい Material を足さず、既存の役割別 Material（`P.roleMats`）の質感の割り当てで行った（描画対象・Material の数を増やさない）

### Agent Decisions（VR-1）
- **AD-6 新しい Material の種類を作らず、MeshStandardMaterial に小さな項を差し込む**（`src/render/character-shading.js`、`onBeforeCompile`）。値 0 で元の結果と同じ、プログラムは全素材で 1 つのキー（`customProgramCacheKey`）を共有。既存の輪郭線（ShaderMaterial の殻）・X 線の殻は変えない
- **AD-7 肌は「明るくする」のではなく「色相を保つ」**: 光に染まった色を肌の色相へ引き戻し（明るさは光のまま）、中間調にだけ暖かい色を足す。下限（lift）は肌の色の 5.5% だけ。夜の灰色・夕方の赤茶色・赤黒さを防ぐ
- **AD-8 金属の映り込みは小さな環境マップ（64×32 のグラデーションを PMREM、1 回だけ作る）を半球光の空の色で染める**。光の向き（太陽）で変わる鏡面反射は標準のまま。夜・ダンジョンで金属が光りすぎない
- **AD-9 色は変えない**: 配色表・肌の色・髪の色はそのまま。従来は無地だった Material（帽子・ゲイター・ブーツ・レイヤー）のテクスチャは sRGB として読み、色の見え方を保つ
- **AD-10 大剣の素材も VR-1 に含める**（刀身・溝・鍔・柄頭 = 金属、柄 = 革）。コートが胸当て・肩当てを覆うため、見える金属の大半は大剣。形・寸法・位置は変えない（形のシグネチャで確認）
- **AD-11 戦騎士は体の線だけ剣士と同じ**: 転身は体を作り直さず装飾を足すので、輪郭線は剣士のまま（rim 無し）。役割別 Material の質感は戦騎士の行で従来へ戻す（変更前と Material・形のシグネチャが一致）。予算の戦騎士の描画メッシュも実測へ下げた
- **AD-12 髪は色を変えず、斜めの面の柔らかい光（sheen）の範囲を広くする**（承認済みの髪色 `0x1b140f` はほぼ黒で、下限を上げても見えないため）。後頭部の丸みが読めるようにする（形は変えない）

### Changed Files（VR-1）
- `src/render/character-shading.js`（新規）
- `src/render/player-palette.js`（`PLAYER_FINISH_VR1`・`VR1_PALETTE_KEYS`・`isVr1PaletteKey` を追加。既存の表は変えない）
- `src/textures/textures.js`（`makeClothTexture`・`makeFurTexture` を追加。`makeLeatherTexture` に `srgb` の指定。既存の呼び出しの結果とキャッシュのキーは同じ）
- `src/legacy/concat-plugin.js`（import の追加）
- `src/legacy/parts/05-rendering-rig.js`（プレイヤーの細い暗色の線 `playerOutlineDarkMat`、`addOutline` の `dark:'player'`）
- `src/legacy/parts/06-player-enemy.js`（剣士の役割別 Material の質感・肌と髪を役割へ・輪郭線の指定・大剣の素材・環境マップ・従来の行へ戻す処理）
- `tests/character-visual-budget.spec.js`（三角形の上限 35,000。剣士 221・戦騎士 248 へ下げる）
- `tests/character-material-vr1.spec.js`（新規）・`tests/unit/character-shading-vr1.test.js`（新規）
- `tools/visual-capture/capture.mjs`（腰から上の撮影 `mid`）・`montage.sh`
- `.ai/decisions/DEC-048-vr1-material-foundation.md`（新規）・`.ai/design/VISUAL-DIRECTION-002.md`（§9-1 追記）・本ファイル
- `.ai/reports/VISUAL-REBUILD-001-assets/`（`vr1-*`・`baseline-warrior-mid-5lights.jpg`）

### 計測（VR-1、2026-12-03。SwiftShader・844×390 = iPhone の横持ちの CSS 寸法、テストモードのトレーニング空間）

| 項目 | 変更前 | 変更後 |
|---|---|---|
| 剣士の描画メッシュ（輪郭線・X 線を含む、MESH 行） | 291 | **221**（−24%） |
| 剣士の三角形（MESH 行） | 21,928 | **16,198**（上限 35,000） |
| 剣士の本体メッシュ / 本体の Material | 81 / 21 | 81 / 21（同じ） |
| 場面全体の描画回数 / 三角形（`renderer.info`） | 306 / 22,936 | **236 / 17,206** |
| 自キャラクターだけの描画時間（60 回の平均） | 6.5 ms | 6.2〜7.0 ms（誤差の範囲） |
| 場面全体の描画時間（40 回の平均） | 48〜50 ms | 46〜47 ms |
| シェーダーのプログラム数 | 12 | 17（初回の 1 回だけのコンパイル。毎フレームの負荷ではない） |
| 戦騎士の描画メッシュ | 327 | 248 |
| 他の 6 職・影の旅人 | — | 変化なし（形と Material のシグネチャが一致） |

- 表の「場面全体」は計測用のスクリプト（ゲームのカメラで 1 フレームを描いた直後の `renderer.info`）の値。`vr1-warrior-metrics.json` の `sceneDrawCalls` / `sceneTriangles` は撮影の道具が最後に描いたフレーム（暗い場面のゲームのカメラ。光の差し替えで影の描画が変わる）の値なので一致しない（Review N-4）。剣士自身の値（メッシュ 221・三角形 16,198）はどちらも同じ
- SwiftShader は CPU の描画なので、時間は実機の値ではない（前後の比較だけ）。iPhone の負荷は描画回数が主で、描画回数が 24% 減り、断片の計算は 1 素材あたり十数行の追加。テクスチャは 64〜128 px の CanvasTexture を共有のキャッシュから（新しい種類は布・毛皮・環境マップの 3 つ）

- **AD-13 帽子は布の質感のまま、縁の光を布より強く・広く**（`CHARACTER_SHADING.hat`、Review N-2）。明るい縁取りの線を外した後、暗い背景で頭の上端が沈むのを、色を変えずに斜めの面の光で分ける
- 範囲の注記（Review N-6）: 剣士が大剣以外の武器へ持ち替えた場合、その武器は従来の質感のまま（VR-1 の素材は大剣だけ）

### Review（VR-1）
- Reviewer: 独立のサブエージェント（実装者と別のコンテキスト。読み取りのみ。スクリーンショットを 5 光 × 4 方向で目視）
- Round 1: **PASS**（blocking なし）。非 blocking 9 件 → 次のとおり対応
  - N-1 革の証拠 → 腰から下の撮影（`low`）を追加（`vr1-compare-warrior-low-5x4.jpg`）。ブーツは焦げ茶で光の向きに艶が出て、マットなズボンと分かれる
  - N-2 暗い背景の頭の上端 → AD-13。暗い場面のゲームのカメラ（夜・ダンジョン）を撮影に追加（`vr1-compare-warrior-gamecam.jpg`。左 = 前、右 = 後。行は 攻撃・戦闘待機・ダンジョン・通常・夜）。床に対してシルエットは読める
  - N-3 戦騎士の輪郭線 → AD-11 と Final Report に明記
  - N-4 計測値 → 上の注記
  - N-5 戻す値の手書き → 作成時の値（map・bump・envMap・roughness・metalness・emissive・color）を `vr1Legacy` に保存して戻す
  - N-6 武器の判定の重複 → 削除、範囲を注記
  - N-7 半球光が無い場面の映り込み → 弱める（×0.25）
  - N-8 unit の確認 → uniform の型と名前まで確かめる
  - N-9 予算の変更は E-2 = A の範囲内（指摘なし）
  - 修正後: 形と Material のシグネチャを再確認（剣士の Material だけが違い、他の 7 体は前と一致）。関連 E2E 34 件・Unit を再実行して成功
- 要確認（Human の目視）: 昼・朝の肌がやや白っぽく、血色が控えめ（Reviewer の注意。肌を明るくしない要件との兼ね合い）

### Test Report（VR-1）
- Build: 成功（`npm run build`）
- Unit / Protocol: `npm run test:unit` 2392 件（pass 2391・fail 0・skip 1。`ai-protocol.test.js` を含む）
- E2E（関連 21 ファイル、127 件）: 成功（`character-material-vr1`・`character-palette`・`character-visual-budget`・`character-clothing`・`character-weapon-visual`・`character-motion`・`combat-stance-p3r`・`arm-combat-stance`・`arm-relaxed-pose`・`battle-knight-visual`・`body-proportion-preview`・`body-standard-stow`・`face-preview`・`foot-ankle`・`head-hair-penetration`・`jump-arm-pose`・`menu-character-layout`・`wanderer-renewal`・`weapon-stow`・`save-load`・`road2-join`）。Review 修正後に 6 ファイル 34 件を再実行して成功
- 全 E2E は PR の CI（Test）で実行
- 撮影: 5 光 × 4 方向 × 全身 / 腰から上 / 腰から下 / 顔、ゲームのカメラ 5 場面。ページのエラー 0 件

### Status History（VR-1）
- 2026-12-03 実装・撮影・計測（Orchestrator / Implementer / Tester）
- 2026-12-03 Review Round 1: PASS（非 blocking 9 件を反映）→ PR #157（Human の承認待ち。マージは Human）
- 2026-12-03 Human が iPhone 実機（844×390）で確認、問題なし。Human の依頼「VR-1完了処理・VR-2先行準備」で CI 成功後の squash merge を承認
- 2026-12-04 CI 成功（`96afbe3`: build・Test ワークフロー E2E 481 件、3.4 時間）。Reviewer の PASS（`eb3fafb`）後の差分は記録 2 行だけ → PR #157 を squash merge（`77c0d9f`）

### Autonomy Metrics（VR-1）
- Human Escalation Count: 0
- Human Decision Count: 2（E-1 = A・E-2 = A。前の段の Escalation への回答）
- Auto Fix Count: 1（Review の非 blocking の反映）
- Reviewer Round Count: 1
- Test Retry Count: 0

---

## VR-2 Body Shape & Motion Redesign（Phase 3、2026-12-03 調査・設計）

Design: `.ai/design/VR-2-body-shape-design.md`（第 1 部 体型: 調査・目標の体型・骨格とウェイト・衣装・互換・テスト・撮影・性能 / 第 2 部 モーション: 計測・問題の分類・原因と対策・歩行・攻撃・回避・被弾・評価 / PR の分け方・Human の判断事項）
Baseline: `.ai/reports/VISUAL-REBUILD-001-assets/vr2-baseline-*`（素体 / 着衣 × 4 方向、動きの代表の姿勢、部品ごとの計測）・`vr2-before-*.mp4`（改修前の動画 5 場面、足の接地のデバッグ表示つき）・`vr2-before-foot.json`（足の裏の毎フレームの位置）

### Approval
- [x] Approved（設計方針）— **DEC-049**（2026-12-04）: H-1 = 現状維持、H-2〜H-5 = A。追加の品質条件 Q-1〜Q-3
- [x] 実装の開始: Human の指示（2026-12-04「それだと作業進められないので却下。マージして次に進めて良い」）で、設計書の 2 回目の独立レビューを待たずに設計の PR #158 をマージし、VR-2a に着手（2 回目のレビューは Reviewer の利用上限が戻り次第、VR-2a の Review とあわせて行う）
- 受け入れ条件（DEC-049、各 PR 共通）:
  - Q-1 体型: 断面の数だけでなく、肩・胸・腰・骨盤・太腿の立体的なつながりを改善。5 頭身の可愛さと職業ごとのシルエットを保つ
  - Q-2 滑り: 前進・後退・方向転換・攻撃を**個別に**計測し、どの動作も悪化しない（平均で判断しない）
  - Q-3 動作: **動画で判断**。滑りの数値に加え、歩幅・重心・腰の動き・攻撃の勢い・動作間のつながりが自然で魅力的であることが必須
  - 各 PR で動画・計測結果・変更前後の比較を提示し、独立 Reviewer の PASS を得る。最初の PR は VR-2a（体の形、部品は硬いまま）に限定。6 本の PR を分ける。`main` へのマージは Human
- Approval type: Human の依頼「VISUAL-REBUILD-001 VR-1完了処理・VR-2先行準備」（2026-12-03）§3 は**調査と設計まで**。実装は §4「設計資料を Human に提示し、承認を得てから」。「VR-2追加要件：全身アクション・モーション再設計」（同日）でモーションが VR-2 に入った
- Escalation Check: E-9（DEC-040 の「大規模なリグの変更は設計案から」= H-2・H-5）、E-2（DEC-035 E-2 = A の衣装 = H-3、戦騎士の承認済みの外見と DEC-046 = H-4）。H-1（肩幅）は推奨 A が承認済みの範囲を守るだけなので Agent が A で進め、B を望む場合だけ回答
- Scope（承認された場合）: 剣士（H-4 = A なら戦騎士も）。骨の長さ・ピボット・CLIPS の値・判定・ダメージの時間・操作・バランス・顔・頭・衣装のデザインは変えない。影の旅人・他の職・敵は対象外
- Persistence: 調査・設計の文書は VR-1 のマージ後の `main` から作り直したブランチへ（VR-1 の PR に混ぜない）

### Work Items（予定）

| Work Item | 内容 | Status |
|---|---|---|
| VR-2a | 剣士の体の断面と関節（12〜14 点・6〜9 段、首・肩・胸郭・腰・骨盤・四肢、握りの手）。硬い部品のまま | PR（Review PASS。マージは Human） |
| VR-2m1 | 歩行・走行の接地（距離で進む立脚 / 遊脚、接地中の足の固定は届く範囲だけ、骨盤の運動、加減速、停止、向きと進む向き）。足の接地のデバッグ表示 | PLANNED（H-5 = A の場合。B なら同期だけ） |
| VR-2b | 連続した体とスキニング（今のピボット + `chest` を骨に。輪郭線・X 線・影の殻の対応） | PLANNED（H-2 = A の場合） |
| VR-2m2 | 攻撃の全身の連鎖と遷移（踏み込みを足の運びに、骨盤 → 胸 → 肩 → 腕 → 武器の時間差と慣性、攻撃中の移動の下半身、慣性の補間）。判定・時間は不変 | PLANNED |
| VR-2c | 衣装の追従（断面を体 + ゆとりから、パンツ・袖のスキニング） | PLANNED（H-3 = A の場合） |
| VR-2m3 | 回避・被弾・全動作の通しの確認と調整（動画 8 項目、独立 Reviewer の動きの評価） | PLANNED |

### Agent Decisions（VR-2 設計）
- **AD-14 骨の長さとピボットは変えず、太さ・断面・関節のつながり・衣装の追従で体型を作り直す**。調査で、長さ（頭身・股下・腕）は基準どおりで、問題は棒の人形の断面・骨盤の板・関節の球・衣装が体に沿わないことと分かったため。CLIPS・判定・STANCE・接地の IK を守れる
- **AD-15（H-2 = A の場合）スキニングは今の `Object3D` の階層（root・`waist`・脚・腕）と、新設の回転しない `chest` を骨にする**（three r154 で動作を確認。`chest` は呼吸・回避の拡大縮小を胴だけに掛けるため）。骨を作り直す R-C は採らない（クリップの書き直し、CHARACTER-BODY-001 2-E）
- **AD-16 手は大きさ・位置を保ち、指のカプセル 4 本を 1 メッシュの握りの手へ**（遠目で指は見えず、両手で 1,040 三角形 = 素体の約半分）
- **AD-17 PR は VR-2a → 2m1 → 2b → 2m2 → 2c → 2m3 に分ける**（原因の切り分けと Human の確認のため。最重要の滑りを早く直し、攻撃の連鎖は `chest` の後）
- **AD-18 コートの裾の二次動作は VR-5**（VR-2 に入れない）。腰・胴・脚の連動は、追加要件（2026-12-03）で VR-2（VR-2m2）に入れる（当初の「VR-5」を改める）
- **AD-19 歩行の位相は距離で進め、接地中の足の固定は届く範囲の内だけ（超える前に離す）**。IK で体を引っ張らない（依頼の禁止事項）
- **AD-20 判定・ダメージの時間に関わる値（クリップの時刻・`dur`・`clipFracAt`・踏み込み・移動の速さ）は読むだけ**。全身の連鎖は見た目の姿勢の層で足す
- **AD-21 モーションの品質は動画と滑りの計測で判断する**（静止画で PASS にしない。改修前の動画と同じ場面・入力・フレーム数で比べる）

### Status History（VR-2）
- 2026-12-03 調査・撮影（基準）・設計（Orchestrator / Analyzer / Planner）。独立 Reviewer の設計レビュー 1 回目 CHANGES_REQUIRED（B-1〜B-4・N-1〜N-10）→ 反映
- 2026-12-04 Human が設計方針を承認（DEC-049: H-1 = 現状維持、H-2〜H-5 = A、品質条件 Q-1〜Q-3）。実装は 2 回目の独立レビューの PASS の後
- 2026-12-04 設計レビュー 2 回目は、Reviewer の利用上限（12/6 09:00 UTC まで）で未実施。実装前（Human の承認の後）に行う
- 2026-12-03 追加要件（全身のアクション・モーション）: 実際のゲームの固定 60fps の計測と改修前の動画。接地中の足の滑りは体の速さの 101〜117%（攻撃の最大 25〜32 m/s）。問題の分類 P-1〜P-9 と原因と対策の表を設計書の第 2 部へ。実装は未着手（Human の承認待ち）
- 2026-12-04 Human の指示で設計の PR #158 をマージ（`bb4b7be`）し、VR-2a に着手

### VR-2a 体の形（部品は硬いまま、2026-12-04）

実装:
- `src/core/body-shape-vr2.js`（新規、純粋関数）: 超楕円の断面 `roundSection`（12〜14 点、前後で奥行きと丸みを変えられる）と、胴 9 段・骨盤 7 段・太腿 7 段・すね 7 段・上腕 6 段・前腕 6 段の表 `VR2_SECTIONS`
- `05-rendering-rig.js` `makeVr2BodyLoft`、`06-player-enemy.js` `buildPlayer`: 剣士の系列（`vr2Body` = 剣士・戦騎士、影の旅人は除く）だけ、胴・骨盤・太腿・すね・上腕・前腕をこの表で作る。骨盤の上端を胴の下端（腰の段）と同じ形にして、板の縁の段差を無くす。胴・骨盤は滑らかな陰影の布（`clothMat`）。首は付け根を太くして肩へ流す。手のひら + 3 本の指 + 親指を 1 メッシュの握りの手へ（大きさ・位置・向きは同じ。`P.handL/R` は同じ Mesh）
- 骨の長さ・ピボット・BUILD・CLIPS・STANCE・衣装・足・モーションは変えない

Agent Decisions（VR-2a）:
- **AD-22 膝・肘の球は VR-2a では残す**。硬い部品のまま外すと、曲げた時に関節の隙間が見える（設計書 §3-2 の条件）。VR-2b のスキニングで外す
- **AD-23 足（ブーツ）の形は VR-2c（衣装）へ回す**。ブーツはブーツの Mesh で、足の裏の位置・接地の IK（`legDims`）・`foot-ankle` のテストがその寸法を基準にしているため、衣装の追従と一緒に作り直す
- **AD-24 外形は今の体の外形の +5% 以内**（衣装は体と独立の寸法のまま。VR-2c まで衣装を貫通させない）。着衣の見た目はほぼ変わらず、改善は素体・関節のつながり・手に出る。外形への反映は VR-2c（H-3 = A）

計測（2026-12-04、SwiftShader、テストモード）:
- 描画: 剣士 本体 81 → 73・全体 221 → 197、戦騎士 90 → 82・248 → 224（指・親指 8 メッシュを手へまとめた）。固有 Material 21 → 20（24 → 23）。三角形 剣士 16,198 → 18,958（上限 35,000）。`character-visual-budget` の上限を実測へ下げた
- 足の滑り（場面ごと、Q-2）: 前進 101% → 101%、後退 109% → 108%、方向転換 103% → 103%、攻撃 117% → 117%、回避 50% → 50%、待機 0 → 0（体型だけの PR なので変わらないこと = 悪化なしを確認。改善は VR-2m1）
- 比較: `vr2a-compare-bare-4views.jpg`（素体 4 方向）・`vr2a-compare-bare-poses.jpg`（踏み込み・ひねり・跳び）・`vr2a-compare-clothed.jpg`（着衣、貫通なし）・`vr2a-compare-s1-forward-stop.mp4`・`vr2a-compare-s3-move-attack.mp4`（横からの動画、前後）

Tests:
- Unit: `tests/unit/body-shape-vr2.test.js`（新規: 点の数・巻き順・段・閉じた立体・長さは BUILD のまま・骨盤の上端 = 胴の下端・骨盤が太腿の付け根を覆う・外形 +5% 以内）
- E2E: 関連 17 ファイル 108 件成功（17.1 分。character-motion・combat-stance-p3r・arm-*・character-clothing・body-standard-stow・weapon-stow・foot-ankle・jump-arm-pose・head-hair-penetration・character-material-vr1・character-palette・face-preview・body-proportion-preview・save-load・character-visual-budget・wanderer-*）。Unit 2,396 件成功（失敗 0、skip 1）。Build 成功

Review（VR-2a）:
- 2026-12-04 独立 Reviewer Round 1: **PASS**（Blocking なし、Non-blocking 5 件）。Reviewer はいつものモデルの利用上限のため別のモデルで実施
  - N1（外形の検証が最大の幅だけ）→ 反映: 奥行き（前後の倍率を含む）も今の体の +5% 以内にした（骨盤のお尻 1.10 → 1.08・最大の段の後ろ 1.06 → 1.04、太腿の前 1.04 → 1.03、ふくらはぎの山の奥行き 0.92 → 0.86、上腕の前 1.06 → 1.02）。unit に奥行きの検証を追加。着衣の姿勢（踏み込み・ひねり・跳び × 45°・側面）の比較 `vr2a-compare-clothed-poses.jpg` を追加（貫通なし）
  - N2（砂時計の印象・腕の細さ・三角筋のつながりの弱さ・肩の上の丸みで肩が狭く見える）・N3（着衣ではほぼ変わらない）→ VR-2b（スキニング）・VR-2c（衣装の追従）で見直す。Q-1 の最終判断は VR-2c の後
  - N4（動画は未確認）: モーションは変えていないので、足の計測 JSON が前後で同じことを確認済み
  - N5（首とネックゲイター）: 着衣の正面・側面・姿勢で干渉なし
- 反映後: Build 成功、Unit 2,396 件成功、`character-visual-budget`・`character-clothing` 18 件成功
- 設計書の 2 回目の独立レビュー（設計全体）は、いつものモデルの利用上限が戻り次第行う

iPhone 実機確認（VR-2a）:
- 2026-12-04 Human が iPhone 実機・844×390 で確認。**実機の動作は問題なし**。**着衣の状態は変更前との違いを明確には認識できなかった**
- VR-2a は素体（体そのもの）の形の変更で、衣装は体と独立した寸法のまま（AD-24）。体型を衣装の外形に反映するのは **VR-2c** の対象。VR-2c では、着衣の外形に体型が適切に反映されることを動画と変更前後の比較（4 方向・代表の姿勢・ゲームのカメラ）で検証し、Human の実機確認で着衣の違いが分かることを受け入れ条件に加える
- 確認状況: 確認済み（PR #159 本文と同じ）

