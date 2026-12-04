# Decision

## ID

DEC-048（VISUAL-REBUILD-001 E-1 = A・E-2 = A と VR-1 Material Foundation の範囲）

## Date

2026-12-03

## Decision

Human が依頼「VISUAL-REBUILD-001 Phase 3 — VR-1 Material Foundation 実行指示」で、Phase 1・2 の Escalation E-1・E-2 に答え、VR-1 の範囲を決めた（依頼文そのものが Human の判断。本記録はその要約。DEC-047 は上書きしない）。

### E-1 = A（自キャラクターの輪郭線）

- 自キャラクターの**明るい縁取りの線（rim、`0xdcd0b0`）を外す**。**細い暗い輪郭線は残す**
- 背景にシルエットが沈まないこと（暗い線を全部は消さない）
- **敵・影の旅人には影響させない**

### E-2 = A（予算の上限）

- 三角形の上限を **1 キャラクター 35,000** にする（`tests/character-visual-budget.spec.js`）
- **描画回数（draw call）の上限は今のまま**（減らした分は下げる）
- ポリゴンを増やすためだけに増やさない。iPhone を前提に、実際の描画の負荷を計測する

### VR-1 の範囲

- 対象は**第一章の剣士だけ**。素材の役割を分ける: 肌・布・内布・革・金属・毛皮・髪・アクセント
- 肌が最優先: 赤黒く・夜に灰色・夕方に赤茶色にならない。暗所でも血色と形・顔が読める。**肌を単純に明るくしない**
- 布: 柔らかく、革に見えない。不自然な艶を出さない。平板にしない
- 革: 布とはっきり違う。艶は中程度で、プラスチックにしない
- 金属: 光の向きで変わる金属らしい反射。鏡面にしすぎない
- 髪・毛皮: 素材だけ（形は変えない）
- 共有 Material・`CLASSES.color` への依存を調べ、他のキャラクターに影響させない
- VR-1 で変えないもの: 体型・比率・骨・ウェイト・顔の形・目鼻口・髪 / 帽子の形・衣装の形・武器の形・モーション・当たり判定・バランス・ストーリー / セーブ・影の旅人・敵の見た目
- 比較: 5 つの光（朝・昼・夕方・夜・ダンジョン）× 4 方向（正面・45°・側面・背面）の前後
- **VR-1 のマージは Human の承認を得てから**。VR-2（体型）は VR-1 の直後に続けず、別の Work Item

## Agent の読み方（記録）

- 「剣士」= `classDef.key === 'warrior'` かつ `charKey !== 'wanderer'` の体（影の旅人は `warrior` の体を使うので `charKey` で外す）。質感は配色表の行のキー `warrior` のときだけ（`VR1_PALETTE_KEYS`）
- 戦騎士は剣士の体に転身の装飾を足す（体は作り直さない）。輪郭線は体を作る時に付くので、**戦騎士も剣士と同じ細い暗色の線だけ**になる。役割別 Material の質感は戦騎士の行で**従来へ戻す**（VR-1 の質感は剣士だけ。戦騎士の Material の値は変更前と一致: 形と Material のシグネチャで確認）
- 計 8 役割のうち「アクセント」は剣士ではネックゲイター（毛皮）と金具。配色の `accent` は毛皮、`trim` は金属として扱う。ベルトの色は従来の `trim` の色のまま、素材だけ金属から革へ
- 大剣（剣士の形のまま）の刀身・鍔・柄頭は金属、柄は巻き革（素材だけ。形・寸法・位置は変えない）
- 色（配色表・肌の色・髪の色）は変えない。色の見え方を保つため、従来は無地だった Material のテクスチャは sRGB として読む

## Reason

Human の判断（依頼文 2026-12-03）。E-1・E-2 の推奨案（A）を採用。

## Alternatives Considered

- E-1 = B（今のまま）/ C（全部外す） → 不採用（Human が A を選択）
- E-2 = B（三角形の上限も今のまま） → 不採用（Human が A を選択）
- 肌の回り込みを 4 職へ同時に入れる（Phase 1・2 の計画の VR-1 M-2） → 不採用（Human が VR-1 を剣士だけに限定）

## Consequences

- 実装: `src/render/character-shading.js`（新規）・`src/render/player-palette.js`（`PLAYER_FINISH_VR1`）・`src/textures/textures.js`（布・毛皮のテクスチャ）・`05-rendering-rig.js`（プレイヤーの細い暗色の線）・`06-player-enemy.js`（剣士の役割別 Material と大剣の素材）
- テスト: `tests/character-visual-budget.spec.js`（三角形 35,000、剣士の系列の描画メッシュを実測へ下げる）・`tests/character-material-vr1.spec.js`（新規）・`tests/unit/character-shading-vr1.test.js`（新規）
- 記録: `.ai/tasks/VISUAL-REBUILD-001.md`（VR-1）・`.ai/design/VISUAL-DIRECTION-002.md`（追記）

## Related Tasks

- VISUAL-REBUILD-001（`.ai/tasks/VISUAL-REBUILD-001.md`）VR-1
- 前提: DEC-047、DEC-035、DEC-046
