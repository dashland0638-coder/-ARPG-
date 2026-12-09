# EFFECT-REBUILD-001 — ゲーム全体のエフェクト再設計・強化

Status: DONE
Base: `main` @ `d5092a5`（PR #164 merged 2026-12-08T13:13:42Z を確認してから着手）
Branch: `claude/effect-rebuild-001-ohg72k`
Request: Human の依頼 2026-12-08「EFFECT-REBUILD-001：ゲーム全体のエフェクト再設計・強化」
Analysis: `.ai/reports/EFFECT-REBUILD-001-analysis.md` / Design: `.ai/design/EFFECT-REBUILD-001-design.md`

## Approval
- [x] Approved
- Approval type: Agent Approval（`../AGENTS.md` §6.1）
- Escalation Check: None（E-1: 判定・範囲・時間・ダメージ・AI・スキルの効果を変えない / E-2: PR #163 の点光源の数の固定・Shader Warmup を保つ / E-3: 新しい属性・ゲームシステムを足さない / E-4: 造形・モーションを変えない）
- Scope of approval: 下の Files To Change

Implementation: ALLOWED

## Goal
エフェクトで「当てた手応え・武器の重さ・魔法の属性・敵の危険度・場所の空気」を伝える。数・派手さを足すのではなく、
読める画面のまま、職業・属性・敵の段階・場所ごとに形と動きを分ける。Bloom・ポストプロセスに頼らない。

## Work Items
| WI | 内容 |
| --- | --- |
| WI-1 | 既存エフェクトの全数調査・問題の分類（analysis） |
| WI-2 | 表（core/vfx-profiles.js）: 8 職の命中・軌跡、8 属性の動き、予兆の段階、画質の予算 |
| WI-3 | 描画（render/combat-vfx.js）: 起動時に作る固定数のプール（InstancedMesh・Points・Sprite・Mesh）。点光源なし |
| WI-4 | 通常攻撃: 3 層の軌跡（帯・刃の縁・残像）と職業ごとの命中、飛翔体の尾 |
| WI-5 | スキル・属性: 既存スキル → 既存属性の見た目（業火・雷・魔力・毒・灯り・影） |
| WI-6 | 敵・ボス: 予兆の段階（通常 / 強敵 / ボス / ボスの大技）、確定の合図、着弾、近接の扇の斬撃、撃破、被弾 |
| WI-7 | 環境: 森・村・水路・館・神殿・塔の粒、画質で数を減らす |
| WI-8 | 漏れの修正（飛翔体の材質・船長の予兆・フェイズバースト・必殺技の輪・放射の矢・灯り） |
| WI-9 | テスト（unit・E2E）、iPhone 視点の計測、Reviewer、PR |

## Files To Change
- `src/core/vfx-profiles.js`・`src/render/combat-vfx.js`（新規）
- `src/core/location-atmosphere.js`・`src/render/atmosphere-fx.js`
- `src/legacy/concat-plugin.js`、`src/legacy/parts/` の 02 / 07 / 08 / 10 / 11 / 12 / 13 / 14-dungeon-ghostship / 14-dungeon-road2 / 14-hud-boot / 16
- `tests/unit/effect-rebuild.test.js`・`tests/effect-rebuild.spec.js`（新規）、`tests/unit/ghostship-runtime.test.js`（スタブの追加のみ）
- `.ai/` の記録

## Files Not To Change
- 数値・判定・範囲・時間（`core/` の戦闘の表、`meleeAttackPlan`、敵 AI の分岐の条件）
- キャラクターの造形・モーション、シナリオ・イベント条件
- 既存テストの assertion・閾値（削除・緩和なし）

## Acceptance
- Build / Unit / Protocol / E2E が通る
- 8 職の命中・軌跡が形で区別でき、属性は動きで区別できる。予兆は輪の内側だけで、満ちる時刻は既存のまま
- 画質「軽量」でも命中・予兆の情報が残り、粒は画質で減る。点光源・シェーダープログラムが戦闘中に増えない
- 繰り返し使ってもシーンの物体の数が増えない

## Status History
- 2026-12-08 ANALYZING → IMPLEMENTING → TESTING → REVIEWING（Review Handoff は下）
- 2026-12-08 REVIEWING → CHANGES_REQUIRED（Round 1: Critical-1 / Major-1 / Minor-1・2 / Nit-1、`.ai/reports/EFFECT-REBUILD-001-review.md`）
- 2026-12-08 CHANGES_REQUIRED → IMPLEMENTING → TESTING → REVIEWING（Round 1 の修正 `51a2a71`、Round 2 の Review Handoff は下）
- 2026-12-08 REVIEWING → DONE（Round 2 PASS、PR #166）

## Implementation Result

### Changed Files
| ファイル | 変更 |
| --- | --- |
| `src/core/vfx-profiles.js`（新規） | 画質の予算・8 職の命中と軌跡・8 属性の動き・スキル → 属性・予兆の段階・`telegraphLook`・`telegraphReleased`・表の整合（純粋関数） |
| `src/render/combat-vfx.js`（新規） | 起動時に作る固定数のプール（筋・破片・粒 ×2・輪 ×14・閃光 ×10・三日月 ×10）。点光源なし・確保なし |
| `src/legacy/concat-plugin.js` | 上の 2 つの import |
| `02-world-common.js` / `14-hud-boot.js` | 起動時の生成（ライトプールの準備の直後 = Warmup の前）、毎フレームの更新（会話中も） |
| `13-update-loop.js` | 繋ぎ込みの関数群、軌跡の 3 層化（帯・剣筋・残像）、飛翔体の尾、スキルの属性の範囲・連鎖雷の線 |
| `07-ai-combat.js` | 命中・撃破・Enemy Step の見た目、予兆の段階（内側の縁・確定・縁の火花・着弾）、館の扇の斬撃、フェイズバーストの形の共有 |
| `16-foes-sea-clock.js` / `14-dungeon-ghostship.js` | 予兆の段階の適用、船長の予兆の形・材質のキャッシュ（漏れの修正）、船長の斬撃 |
| `11-combat-actions.js` | 詠唱の見た目、飛翔体の材質のキャッシュ（漏れ）、被弾の見た目、必殺技の属性、必殺技の輪・放射の矢・灯りの漏れの修正、灯りの光の粒 |
| `12-progression-ui.js` | ボス撃破の散り際（演出の片付けの後） |
| `10-input.js` / `08-loot-equipment.js` / `14-dungeon-road2.js` | 回避の土煙・宝箱の輝き（見た目の 1 行） |
| `src/core/location-atmosphere.js` / `src/render/atmosphere-fx.js` / `02-world-atmosphere.js` | 粒の種類 leaf・mote・gust（同じシェーダーの分岐）、6 場所の層の追加、画質で数を減らす（drawRange） |
| `tests/unit/effect-rebuild.test.js`（新規）/ `tests/effect-rebuild.spec.js`（新規） | 下の Test Report |
| `tests/unit/ghostship-runtime.test.js` | 船長の実行環境のスタブに `combatVfx:null`・`telegraphLook`・`telegraphClock` を足しただけ（assertion は変えていない） |

### Agent Decisions
- 鏡の影（偽物）の予兆は本物と同じ `normal` に固定（見た目で本物が分かる情報漏れを作らない）
- 扇（arc）の予兆には円の着弾・縁の火花を出さない（扇の外へ出るため）
- 予兆の「確定」は commitAt 以降の明滅停止と内側の縁で見せ、輪の大きさ・満ちる時刻は変えない
- 雷・魔力などは既存のスキルに在る属性だけ（新しい属性なし）。水は敵の既存表現のみ

### Round 1 の修正（`51a2a71`）
| 指摘 | 修正 |
| --- | --- |
| Critical-1 村のボスの近接の輪の段階が本物と分身で違う | `villageRingTier(ringKind, en)`（core）。`mirror` と `bossMelee` は同じ段階（`VILLAGE_RING_SAME_AS_MIRROR`）。`placeVillageRing` の呼び出しに輪の種類を渡す |
| Major-1 扇の斬撃の三日月が扇の半角の外へ出る | `CRESCENT_HALF_ARC = 1.15`・`slashSpanScale(h)`。半角が狭い扇では横幅を tan で縮め、頂点がすべて半角の内側（unit で 0.2〜3.1 の 7 通りを検査） |
| Minor-1 複製した予兆の材質を解放していない | `removeTelegraphMesh(obj)`（輪・面・内側の縁の材質を dispose）。`scene.remove(X.meleeTelegraphMesh)` をすべて置き換え（02・07・14-ghostship・残響） |
| Minor-2 `telegraphLook` が毎フレーム新しい物を作る | 書き込み先 `out` を受ける。呼び出し側は使い回しの `_telegraphLookOut` |
| Nit-1 段階移行の爆発の材質の共有 | 受け入れ（同時に 1 つしか出ない。理由は review report） |

### Test Report
| 区分 | 結果 |
| --- | --- |
| Build（`npm run build`） | PASS |
| Unit（`npm run test:unit`） | 2506 / 2506 PASS（skip 1 は既存）。新規 `effect-rebuild.test.js` 18 件（R1 の回帰 3 件を含む） |
| Protocol（`tests/unit/ai-protocol.test.js`） | 16 / 16 PASS |
| E2E 新規（`tests/effect-rebuild.spec.js`） | 9 / 9 PASS（8 職 × 物体・光・プログラム・減衰、画質と 844×390 の撮影） |
| E2E 対象（R1 修正後: effect-rebuild・分身・漁師・番人の予兆・段階移行の爆発・執事） | 21 / 21 PASS |
| E2E 全体 | PR の CI（test.yml、shard）で実行。ローカルの対象 39 件は修正前に 38 / 39（失敗 1 は main でも起きる幽霊船の既存の揺れ、再実行 2 / 2 PASS） |

## Review Handoff
- Branch: `claude/effect-rebuild-001-ohg72k`
- Base: `d5092a5`
- Implementation SHA: この Task file を更新した commit（push 済み。`git log -1 -- .ai/tasks/EFFECT-REBUILD-001.md`）
- Diff range: `d5092a5..<Implementation SHA>`
- Artifacts: Analysis `.ai/reports/EFFECT-REBUILD-001-analysis.md` / Design `.ai/design/EFFECT-REBUILD-001-design.md`

## Completion
- PR: #166 https://github.com/dashland0638-coder/-ARPG-/pull/166（main への merge は Human）
- Reviewer: Round 2 PASS（別 Agent・別セッション）
- 性能（844×390、他の処理なし）: 戦闘中の 1 フレームの JS 時間 p50 +0.3〜1.5ms、33ms 超えのフレームは増えない。点光源 21 のまま。プログラム 47 → 74（世界に入る時の Warmup で作る）。描く回数 +1〜9%

## Autonomy Metrics
- Auto-fix count: 4（Review R1）
- Human Escalation count: 0
- Review Rounds: 2
- Human Decision: None
