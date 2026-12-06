# ENEMY-VISUAL-UNIFY-001 報告（NEXT-DEVELOPMENT-001）

Base: `main` @ `ab577d8`（PR #161 の merge commit）。Task: `.ai/tasks/ENEMY-VISUAL-UNIFY-001.md`。素材: `ENEMY-VISUAL-UNIFY-001-assets/`

## 1. PR #161 の main 統合後の確認
- `origin/main` = `ab577d856b223ad484157fc7fc5ea279f7cf6993`（PR #161 merged 2026-12-06T02:00:40Z、merge commit が一致）
- main の木は PR #161 の最終の HEAD `b536381` と同一（`git diff b536381 ab577d8` が空）。その HEAD の PR CI は Build・Unit 2422 pass・E2E 486 passed（PR 上の結果）
- main への push で走るのは Deploy（成功: run 47595977905）。Test は `pull_request` と `workflow_dispatch` だけで走る（test.yml の設計、main への push では実行しない）。main の HEAD で Test を `workflow_dispatch` で起動した（run 47596202726、結果は §8）

## 2. 未完了タスクの監査（`main` @ `ab577d8`）
- open の PR は #72（MUSIC-AUDIO-004、2026-10 から止まっている）だけ。`.ai/tasks/` で `PR_OPEN` / `PR（…）` のままの Task（CH1-EXP-X*・CH1-FU-*・CH1-COMP*・WALK-TALK-CH1・UI-002-J・MUSIC-BGM-* 等）は、該当の PR がすべて merge / close 済み（Task の Status の書き換えが残っているだけ）。多くは「Human の実機確認待ち（HUMAN DEVICE CHECK REQUIRED）」で、Agent が進められる作業は残っていない
- 未着手で Human の承認を要する Task（実装しない）: ROAD-ENEMY-DESIGN-001・ROAD-MAP-DESIGN-001・MUSIC-AUDIO-003（「着手は Human の指示を待つ」）、MAGE-001（Unknowns の決定が必要）、UI-002-D（Human Approval の各 Work Item）、VISUAL-REBUILD-001 VR-2 以降（PR #160・#161 で実質的に置き換わった）
- 古い計画と main の食い違い: ROAD-VISUAL-004（PLANNED のまま。T1〜T7 は road-daylight.js 等で実装済み）、CHARACTER-VIS-001 / CHARACTER-MOTION-RENEWAL（PLANNED のまま。CHARACTER-REBUILD-001 / CHARACTER-MOTION-REBUILD-001 で実施済み）、GAME-VISUAL-REBUILD-001（IN_REVIEW のまま → DONE に更新した）
- 第一章: 全シナリオ（洋館・宵待ちの村・幽霊船・時計塔・道）と章外（神殿・水路・温室）は遊べる状態。残りは docs/CHAPTER1_PLAYTEST.md の実機の通し確認（Human）
- 画面の品質: PR #160（キャラクター）・#161（背景・光・UI）の後、**敵・ボスだけが箱と一色の素材・粗い分割のまま**で、画面の中で一番品質の差が残っていた（撮影で確認、§5）

## 3. 次期案件を選んだ理由
1. 完成度・プレイ体験: 戦闘の画面の主役の片方（敵）の見た目の差が一番大きい。暗い場所でのシルエットの読みやすさにも効く
2. 第一章: 全シナリオの敵・ボスに効く
3. 既存の仕組みの活用: キャラクターの素材の差し込み（VR-1）をそのまま使い、新しい描画の仕組みを作らない。敵を作る関数を変えない
4. 承認: DEC-047（VISUAL-DIRECTION-002）の「統一」の段に沿い、Escalation のトリガーに当たらない（Agent Approval）。形・バトル設計を変える ROAD-ENEMY-DESIGN-001（Human の承認待ち）には入らない
5. 複数の問題の統合: 箱の硬い角・丸い部品の面の見え・一色の素材・暗所での沈みを 1 つの仕組みで直す

## 4. Goal / Scope / Out of Scope
Task ファイルのとおり。形・デザイン・色・大きさ・輪郭線の付け方・当たり・AI・攻撃・数値・セーブは変えない。

## 5. 実装
| ファイル | 内容 |
|---|---|
| `src/render/foe-geometry.js`（新規） | 作られたままの箱 → 同じ大きさの面取りした箱（三角形 12 → 44、稜の法線を補間、UV は面ごと = BoxGeometry と同じ向き）。輪郭線の殻は面取りの細い面を抜いた 6 面だけの箱（稜で割れる元の輪郭の見え方を保つ。線の端は角で面取りの幅だけ短い）。分割の粗い丸い部品（球 6〜11 分割で半径 0.07 以上、円柱・円錐 5〜9 分割）→ 同じ引数で分割だけ細かく（4 分割以下の角錐・小さな粒は今のまま）。どちらも大きさごとに 1 つを共有し、translate / rotate された Geometry は置き換えない |
| `src/render/foe-shading.js`（新規） | 敵の Group に 1 回だけ当てる。素材の性質から役割を選ぶ（金属 / 粗い = foeHard / それ以外 = foeSoft）。透ける・強く光る・標準以外・他の差し込みを持つ素材は触らない |
| `src/render/character-shading.js` | 敵の役割 2 つ（foeSoft・foeHard）を表に足す。色相の引き戻しは弱く（敵は場面の光に染まる方が背景と同じ世界に見えた）、縁の光は布より少し強く |
| `src/legacy/parts/02-world-atmosphere.js` | 毎フレームの見回り（`foeVisualPass`）。敵は色々な所で作られ後から足される（召喚・分身・残像）ので、作る所でなく見回りで 1 体 1 回 |
| `tools/visual-capture/enemies.mjs`（新規） | 敵・ボスの寄りの画（ゲームの光のまま、同じ所・同じ向きに置いて描く）と部品・三角形の数 |
| `tests/unit/foe-visual.test.js`（新規、13） | 面取りの大きさ・外向き・面積・面ごとの UV（0..1・BoxGeometry と同じ）、輪郭線・透視の殻、丸い部品の対象と共有・位置の守り（180° 返した物を含む）、素材の役割、役割の値の範囲 |

## 6. Before / After
- 敵の寄り: `enemies/<ロケーション>.jpg`（訓練場・洋館（ボス）・宵待ちの村・幽霊船（船長）・神殿・水路・温室。同じ入口・同じ置き方・同じ向き）。神殿の箱の敵・ボスは角が面取りされて稜に柔らかい光が乗り、温室・水路・村の丸い部品は面の折れが消えた。色・形・大きさは同じ
- 撮り直し: Reviewer Round 2 の後の最終のコード（`76206fa`）と main（`ab577d8`）を、同じ時間帯に続けて撮った。温室の植物の敵は、この撮影では変更前・後とも橙色の状態で写った（撮影の時のゲームの状態。前の撮影では両方とも緑。変更の有無で差は無い）
- 輪郭線: Round 1 では面取りの稜ごと殻を押し出したため全部の箱に閉じた線が出ていた（Reviewer の指摘）。最終では元の箱と同じく稜で割れる線（`enemies/temple.jpg` の変更前 / 後で同じ見え方）
- 戦闘（ゲームのカメラ）: `fight/<地点>-fight.jpg`（17 地点。変更前 = main `ab577d8`、変更後 = `76206fa`。同じ時間帯に続けて撮った）
- 洋館の通常の敵・時計塔・幽霊船の通常の敵は、視界の仕組み（見えない敵を薄くする・別の階を隠す）のため寄りの画に映らなかった。戦闘の画で確認した

見た目の差は「同じデザインのまま仕上げの質を上げた」範囲で、劇的な作り直しではない（形・デザインの作り直しは Human の承認を要する範囲のため）。

## 7. 計測（iPhone 844×390 相当）
敵 1 体の三角形（輪郭線・透視の殻を含む。`enemies-{before,after}.json`。Reviewer Round 2 の後の最終のコードで、変更前 / 後を同じ条件で続けて撮った）:

| 敵（地点・種類） | 部品 | 三角形 変更前 → 後 | 面取りした箱 / 細かくした丸い部品 / 素材 |
|---|---|---|---|
| training-start beast_d9b968 | 40 | 2,457 → 3,750 (+1,293) | 0 / 9 / 4 |
| mansion-start boss_201c2c | 109 | 6,906 → 10,866 (+3,960) | 4 / 20 / 5 |
| mansion-start servant_servant_3d3a4c | 55 | 2,101 → 3,790 (+1,689) | 7 / 18 / 6 |
| mansion-start maid_maid_2f3340 | 51 | 2,105 → 3,770 (+1,665) | 5 / 15 / 5 |
| mansion-start hound_hound_4a3f3a | 52 | 2,851 → 4,874 (+2,023) | 4 / 17 / 3 |
| mansion-bossante butler_butler_1b1a24 | 69 | 2,497 → 4,484 (+1,987) | 11 / 19 / 7 |
| duskvillage-plaza boss_a39278 | 58 | 6,862 → 7,134 (+272) | 1 / 2 / 6 |
| duskvillage-plaza village_857590 | 56 | 2,311 → 3,922 (+1,611) | 3 / 9 / 6 |
| duskvillage-plaza village_b8c9a8 | 44 | 2,215 → 4,318 (+2,103) | 0 / 13 / 4 |
| duskvillage-plaza village_7b7568 | 56 | 2,401 → 3,732 (+1,331) | 3 / 10 / 6 |
| duskvillage-sluice village_7f7a48 | 61 | 2,259 → 3,468 (+1,209) | 6 / 7 / 6 |
| ghostship-mess boss_3a5568 | 117 | 4,754 → 7,046 (+2,292) | 19 / 10 / 7 |
| clocktower-start boss_6a5a3a | 156 | 7,228 → 9,536 (+2,308) | 16 / 5 / 4 |
| clocktower-start foe_6a7898 | 41 | 1,795 → 2,884 (+1,089) | 0 / 10 / 1 |
| clocktower-start foe_2e3442 | 63 | 3,303 → 4,964 (+1,661) | 9 / 8 / 6 |
| clocktower-start foe_3a3630 | 60 | 2,743 → 4,404 (+1,661) | 9 / 8 / 6 |
| clocktower-f3shaft foe_2e2a2a | 60 | 2,671 → 5,022 (+2,351) | 8 / 10 / 8 |
| temple-start boss_c9a44a | 88 | 1,088 → 2,432 (+1,344) | 21 / 0 / 2 |
| temple-start stone_b08a3a | 42 | 1,944 → 3,580 (+1,636) | 4 / 10 / 4 |
| temple-start stone_c9a44a | 43 | 1,707 → 2,872 (+1,165) | 4 / 8 / 4 |
| temple-start stone_d0a850 | 38 | 1,635 → 2,764 (+1,129) | 4 / 6 / 3 |
| temple-bossante stone_e0b860 | 42 | 1,944 → 3,580 (+1,636) | 4 / 10 / 4 |
| waterway-start boss_1a4a3a | 112 | 5,512 → 7,984 (+2,472) | 0 / 21 / 4 |
| waterway-start eel_8a5ad0 | 45 | 2,547 → 4,014 (+1,467) | 0 / 11 / 5 |
| waterway-start eel_4ac8b8 | 40 | 2,475 → 3,906 (+1,431) | 0 / 9 / 4 |
| waterway-start eel_6a5ad0 | 47 | 2,659 → 4,296 (+1,637) | 0 / 13 / 6 |
| conservatory-start boss_7a2f4a | 200 | 5,228 → 9,376 (+4,148) | 0 / 38 / 4 |
| conservatory-start plant_4f7a3a | 46 | 2,361 → 3,384 (+1,023) | 0 / 9 / 5 |
| conservatory-start plant_6f9c4a | 45 | 2,598 → 4,092 (+1,494) | 0 / 11 / 5 |
| conservatory-start plant_7a8a72 | 41 | 2,289 → 3,276 (+987) | 0 / 7 / 4 |
| conservatory-bossdoor plant_a8b04a | 46 | 2,361 → 3,384 (+1,023) | 0 / 9 / 5 |
| conservatory-bossdoor plant_c9d05a | 45 | 2,598 → 4,092 (+1,494) | 0 / 11 / 5 |

場面全体（`locations.mjs`、全 29 地点、main → 変更後。Reviewer Round 2 の後の最終のコードで撮り直し）:
- 描画回数: 平均 282.5 → 280.9（増えない。メッシュの数は同じで、素材の差し込みはキャラクターと同じ 1 プログラムを共有）
- シェーダーのプログラム数: 同じ（地点により ±1 の揺れ）
- 三角形（画面全体）: −1,708〜+3,405（平均 +99。最初の画面に敵が少ない地点が多い）。敵 1 体あたり +270〜+4,150（+4〜124%。多くは +50〜80%）、主人公 1 体（約 24,600）と比べて小さい
- エラー: 0

## 8. Build / Unit / Protocol / E2E / CI
最終コード（CHARACTER-MOTION-REBUILD-002 の Round 4 PASS 時点、ENEMY-VISUAL-UNIFY-001 を含む同じブランチ）で実行。
| 項目 | 結果 |
|---|---|
| Build（`npm run build`） | OK |
| Unit（`npm run test:unit`） | 2441 件中 2440 pass / 0 fail / 1 skip |
| Protocol（`tests/unit/ai-protocol.test.js`） | 16 pass |
| E2E（Playwright 全 spec、2 時間の実行上限のため 4 分割） | 110 + 131 + 126 + 119 = **486 passed / 0 failed / 0 flaky** |
| CI（GitHub Actions Test・PR Preview） | PR #162 の最終 HEAD で確認（PR 本文に記載） |
テストの期待値は弱めていない（股関節の開きのテストは新しい寄せ方の仕様に合わせて書き直し、項目を増やした）。

## 9. 独立 Reviewer
実装者と別の Agent が、変更の全体（`git diff ab577d8`）・撮影・unit を確かめた。
- Round 1: **CHANGES_REQUIRED**
  1. [Medium] 面取りの箱の UV が平らな投影で、4 面が 1 本の線を引き伸ばす（神殿のゴーレム・時計塔・船長のテクスチャ / 凹凸の地図が縞になる）→ 面ごとの UV に。unit で各面 0..1・面取りの幅 0 で BoxGeometry と一致
  2. [Medium] 輪郭線の殻（本体と同じ Geometry を法線方向に押し出す）が、面取りの稜で繋がって全部の箱に閉じた線になる（輪郭の付け方は Out of Scope）→ 殻は面取りの細い面を抜いた 6 面だけ（元の箱と同じ割れ方）
  3. [Low] 偶数の分割の円錐・先細りの円柱を 180° 返した物を外接の箱で見分けられない → 頂点の並びも比べる
  4. [Low] 敵の配列に入る前に描かれた Group の元の Geometry が GPU に残り得る → 現状は該当なし（残存課題）
  - Nit: §7 の割合の記述・置き場の文字・コメントの位置 → 直した
- Round 2: **PASS**。Low（透視の殻は殻の大きさで選ぶ）・Low（輪郭の記述: 線の端は角で面取りの幅だけ短い）・Nit（±z の UV の向きを BoxGeometry に合わせる）→ 反映

## 10. PR
- PR #162: https://github.com/dashland0638-coder/-ARPG-/pull/162 （merge は Human）
- テスト版: https://dashland0638-coder.github.io/-ARPG-/pr/162/ （テストモード: `?dev=1`）

## 11. 残存課題
| # | 課題 | 理由・扱い |
|---|---|---|
| R-1 | 敵の形・デザインそのもの（箱を組んだ造形・一色の素材の配色） | デザインの作り直しは ROAD-ENEMY-DESIGN-001 と同じく Human の承認を要する（docs/ENEMIES.md・各 Work Item で決まった形）。今回は同じデザインの仕上げだけ |
| R-2 | 敵の常時の輪郭線は大きな部品だけ | 2026-08-31 の指示。変えていない |
| R-3 | 実行中に胴の Geometry を差し替える敵（段で形が変わる等）は、差し替えた後の形に面取りが付かない | 見回りは 1 体 1 回。現在の敵で該当は無いことを撮影で確認したが、今後足す時の注意として残す |
| R-4 | 洋館・時計塔・幽霊船の通常の敵の寄りの画 | 視界の仕組みで寄りの画に映らない（戦闘の画で確認） |
| R-5 | iPhone 実機での三角形の負荷 | 一部屋に敵 30 体（神殿）が全部画面に入ると最大 +40k 三角形。描画回数は増えないため影響は小さい見込みだが、実機での確認は Human |

## 12. 次の開発候補
1. ROAD-ENEMY-DESIGN-001（道の敵のデザイン完成）と、他のダンジョンの敵の形の作り直し（Human の承認が必要）
2. MUSIC-AUDIO-003（BGM・SE の制作。Human の承認が必要）
3. Task の Status の棚卸し（PR が merge 済みの Task を DONE / 実機確認待ちへ。Agent で進められる）
4. 第一章の実機の通し確認（docs/CHAPTER1_PLAYTEST.md、Human）
