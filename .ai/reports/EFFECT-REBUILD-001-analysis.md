# EFFECT-REBUILD-001 — Analyzer report（既存エフェクトの全体調査）

- Task: `.ai/tasks/EFFECT-REBUILD-001.md`
- Base: `main` @ `d5092a5`（PR #164 = OUT-OF-CHAPTER-ENEMY-REBUILD-001 の merge 済み。着手条件を満たす）
- Branch: `claude/effect-rebuild-001-ohg72k`
- Role: Analyzer（READ ONLY。コードは変えていない）
- 区分: FACT = コード・計測で確かめた事実 / INFERENCE = 事実からの推測（AGENTS.md §8）

## 1. 着手条件（FACT）

- PR #164: `state=closed, merged=true, merged_at=2026-12-08T13:13:42Z`。`origin/main` の先端 `d5092a5` が PR #164 の merge
- 作業ブランチは `main` の先端と同じ位置から開始。未コミットの変更なし・他のブランチは触らない

## 2. 調査の範囲と検索語（Rule 0 / §3）

| 対象 | 検索語 | 範囲 | 結果（FACT） |
| --- | --- | --- | --- |
| ヒット演出 | `spawnHitSpark` | `src/legacy/parts/*.js` | 定義 1（13-update-loop.js）・呼び出し 4（07 の通常ヒット・処刑・踏みつけ、12 のレベルアップ）。**全職業・全攻撃で同じ 1 種類**（色と power だけ違う） |
| 武器の軌跡 | `BLADE TRAIL` / `updateBladeTrail` | 13-update-loop.js | 刃と柄を結ぶリボン 1 本（16 区間・事前確保のバッファ）。色 = `atkColorHex`、不透明度 0.17 固定。**職業差なし・尾の先細り以外の時間変化なし** |
| 斬撃の弧 | `spawnMeleeSwingVFX` / `SWING_VFX_STYLE` | 10-input.js | 判定と同じ扇（射程・角度）を床に置く。段数で明るさ・大きさが変わる（プール済み） |
| 魔法陣 | `spawnMagicCircleVFX` | 10-input.js | 魔導士だけ。2 重の輪＋符 6 枚（プール済み）。魔法使いには詠唱の表現が無い |
| 飛翔体 | `spawnProjectileSingle` / `projGeometry` | 11-combat-actions.js | 形は共有、**マテリアルを毎発 `new`、外す時に dispose しない**（漏れ）。尾・軌跡なし |
| スキル | `CHARGE_VARIANTS_BY_CLASS` / `SKILL2_*` / `spawnSweepVFX` / `spawnPiercingLineVFX` / `spawnUltimateVFX` / `spawnRadialArrowsVFX` | 11・12・13 | 色 `vfxColor` の輪・扇・線。**多くが発動ごとにジオメトリ＋マテリアルを `new`**、`requestAnimationFrame` の独自ループ（ヒットストップ・ポーズで止まらない）。`spawnUltimateVFX` の輪と `spawnRadialArrowsVFX` の矢は **dispose されない**（漏れ） |
| 属性 | `element` / `fire` / `thunder` 等 | parts・core | **属性のシステムは無い**。属性はスキルの色と名前だけ（炎: 業火の環・燃焼 DoT、雷: 連鎖雷撃・感電、魔力: 魔弾・魔導旋風・天の焦土・メテオ、毒: 毒霧、光: 観測の灯、影: 影の旅人、水: 水路・漁師の水の攻撃）。氷・風・自然の属性攻撃は無い（「旋風」は物理の回転斬り） |
| 敵の予兆 | `makeGroundTelegraph` / `placeGroundTelegraph` / `foeShowRing` / `beginPhaseBurstTelegraph` / `updateMansionMeleeTelegraph` / `gsMakeTelegraph` | 07・14-ghostship・16 | 判定と同じ半径の輪＋進み具合で満ちる円（表示は判定と一致。unit / E2E で見張られている）。**満ち方は線形で、当たる直前の「確定」の合図が無い**。ボスの予兆も通常の敵と同じ部品・同じ見え方（段階 3 の号笛だけ明滅あり） |
| 被弾 | `bossHitPlayer` / `foeHitPlayer` / `spawnDamagePopup(..., isIncoming)` | 07・11・16 | 画面のフラッシュと赤い数字だけ。**体のどこに・どちら向きに当たったかの表現が無い** |
| 撃破 | `finishEnemyDeath` / `startDeathFall` | 07 | 倒れて消える。**消える瞬間の散り際の表現が無い**。ボスは専用の演出・会話へ |
| 回避・着地 | `spawnLandingDust` / `DODGE_MOTION` | 13 | 着地・足音の砂埃あり。回避の始まりの表現なし |
| 環境 | `LOCATION_ATMOSPHERE` / `makeParticleField` / `makeGroundMist` / `makeLightShafts` | core/location-atmosphere.js・render/atmosphere-fx.js・02-world-atmosphere.js | 場所ごとに粒子 1〜2 層・地表の霧・光の筋（GAME-VISUAL-REBUILD-001）。**粒子の数が画質で変わらない**（軽量でも高と同じ頂点数）。森（道・洋館の外）に葉が無い、神殿に魔力の残滓が無い、塔に風が無い |
| 品質設定 | `QUALITY_STEPS` / `qualityIdx` | 14-hud-boot.js | 軽量 / 標準 / 高 = 描画解像度と影の解像度だけ。**エフェクトの密度は画質に連動していない** |
| 点光源 | `LIGHT_POOL_SIZE` / `takeLight` / `tryTakeLight` / `foeLightPad` | 13・05b | プール 6 を起動時に固定（PR #163）。ヒットスパークは `tryTakeLight`（空なら光なし） |
| シェーダの事前準備 | `runRenderWarmup` | 05b-render-warmup.js | 世界を作った直後に `renderer.compile(scene, camera)`。**scene に常駐する物の材質だけ**が事前に作られる |
| オブジェクトの再利用 | `takeMesh` / `giveMesh` / `sparkPool` / `swingPool` / `magicCirclePool` | 13・10 | 火花・斬撃の弧・魔法陣はプール済み。スキル・必殺技・号笛の輪は未プール |

再利用の判断（Rule 0 §3-5）: 既存のプール（`takeMesh`）は 1 メッシュ = 1 描画で、火花 12 個なら 12 描画になる。
衝撃波・破片・筋状の火花を職業・属性ごとに増やすと描画回数が線形に増えるので、**同じ考え方（起動時に確保して使い回す）を
InstancedMesh（種類ごとに 1 描画）へ広げる**。既存の `spawnHitSpark`（光の借用を含む）は残して重ねる。

## 3. 問題の分類と優先順位

| # | 問題（依頼の観点） | FACT | 優先 |
| --- | --- | --- | --- |
| P-1 | 攻撃が当たった感覚が弱い | ヒットは同じ火花 1 種類（5〜12 個の小片が 0.34 秒）。衝撃の輪・閃光・破片が無い | **最優先** |
| P-2 | 武器の動きとエフェクトが一致していない | 軌跡は不透明度 0.17 の一色の帯。剣筋（刃先の線）が見えない。命中点の演出は振りの方向を持たない（`dir` は火花の向きだけ） | **最優先** |
| P-3 | 職業ごとの個性が足りない | 8 職で違うのは色だけ（上位職は基礎職と同じ色・同じ火花） | 高 |
| P-4 | 属性・攻撃の種類が判別しにくい | 属性のシステムが無く、全スキルが同じ火花＋色違いの輪 | 高 |
| P-5 | 敵の攻撃予兆が分かりにくい | 予兆の輪は判定と一致しているが、満ち方が一様で「いつ来るか」の最後の一拍が読めない | 高 |
| P-6 | ボスの大技に迫力が足りない | ボスの予兆・着弾は通常の敵と同じ部品・同じ強さ | 高 |
| P-7 | 単調・平面的・安っぽい | 床に置いた平らな輪と扇が主。発生・拡散・消滅の時間変化が少ない。縦の要素（舞い上がる・立ち昇る）が無い | 中 |
| P-8 | 画面が光や粒子で見づらくなる | 現状は控えめ（加算は火花・粒子の一部）。増やす側で上限を設ける必要 | 中（設計の制約） |
| P-9 | iPhone で処理落ち | スキル・必殺技で毎回 `new`（ジオメトリ・マテリアル）。飛翔体のマテリアルの漏れ。必殺技の輪・矢の漏れ。粒子が画質に連動しない | 高 |

## 4. 制約（FACT。変えてはいけないもの）

- 判定・範囲・時間・ダメージ・AI・スキルの効果・移動・回避・ヒットストップ・カメラの揺れ（設定あり）・シナリオ進行（依頼 §6）
- 予兆の輪の半径・中心・満ちる時刻は判定と一致（`tests/dusk-*-telegraph.spec.js`、`dusk-ring-floor.test.js` 等）。**見た目を足しても輪の外へはみ出さない**こと
- 点光源の数を変えない（`LIGHT_POOL_SIZE`、`foeLightPad`）。新しい演出は光を使わない
- 新しい材質は起動時に scene へ常駐させ、`runRenderWarmup` の `renderer.compile` に含める（初回のヒットでシェーダを作らない）
- Bloom・画面全体のポストエフェクトを使わない（DEC-051）
- キャラクターの造形・モーションに触れない

## 5. 実装方針（Planner への引き継ぎ）

1. **純粋な表** `src/core/vfx-profiles.js`（THREE 非依存・unit）: 品質の予算、8 職の軌跡と命中の表現、属性 8 種の形と動き、予兆の段階（通常 / 強敵 / ボス / ボスの大技）、スキル → 属性の対応
2. **描画** `src/render/combat-vfx.js`: 起動時に確保する InstancedMesh（筋状の火花・破片・漂う粒）と、衝撃の輪・閃光・三日月のプール。毎フレームの確保なし・光なし・ゲーム時間で進む（ヒットストップ・ポーズに従う）
3. 繋ぎ込み: 通常ヒット・処刑・踏みつけ・飛翔体の尾・刃の軌跡（剣筋）・魔法使いの詠唱・魔導士の魔法陣・スキルの属性・被弾・撃破・回避・宝箱・予兆の確定の合図と着弾
4. 漏れの修正: 飛翔体のマテリアル、必殺技の輪・矢、号笛の輪のジオメトリ
5. 環境: 粒子の種類を 3 つ足す（葉・魔力の残滓・風の筋）。場所ごとの層を足し、画質で数を変える
6. 検証: unit（表・プール・予算）、E2E（表示・消滅・再利用・シェーダ数が増えない・画質）、perf-ch1（844×390、軽量 / 高、変更前後）
