# CHARACTER-BODY-001 Analysis — Phase 0: 現行構造の調査（骨格・体型・モーション）

- Date: 2026-11-29
- Work Item: CHARACTER-BODY-001（`.ai/tasks/CHARACTER-BODY-001.md`）
- Branch: `claude/character-body-001`（`claude/character-vis-002-t2` @ `1b5ec68` から分岐。理由は §11）
- 表記: **[事実]** = コード・テスト・実測で確かめた / **[推測]** = コードからの推論で、確かめていない

---

## 1. モデル構造

- **[事実]** プレイヤーの姿は `buildPlayer(classDef, gender)`（`src/legacy/parts/06-player-enemy.js`）が毎回 `THREE.Group` の階層として作る。外部モデル（glTF 等）は使っていない。部位は Loft（`makeLoft`）・Lathe・基本形状（Box / Sphere / Cylinder / Capsule）。
- **[事実]** 体格は職の系列ごとの固定表 `BUILD`（`05-rendering-rig.js`、`const BUILD = {`）の絶対値（m）。行は `warrior / mage / archer / rogue / wanderer`。上位職は `classDef.key`（基礎職）の行を引く。影の旅人は `classDef.charKey === 'wanderer'` で独立の行 `BUILD.wanderer`（`tests/unit/wanderer-visual-freeze.test.js` が値を固定）。
- **[事実]** 整合の式（`checkBuild`、06）: `hipY = thighLen + calfLen`、`stature = hipY + height + headGap + headR`、`headGap > headR`（首が見える）、`stanceW + thigh <= hipR × 1.10`（脚の付け根が骨盤の内側）。外れると `console.error`（E2E の `watchErrors` が拾う）。
- **[事実]** 剣士の行: stature 2.54・headR 0.2674（**4.75 頭身**）・headGap 0.3034・height（胴）0.7853・hipY（ベルト）1.184・thighLen 0.6068・calfLen 0.5772・upperLen 0.42・foreLen 0.40・chest 0.24・shoulderOut 0.06・hipR 0.20・pelvisH 0.30・pelvisDrop 0.27。弓師・魔法使い 2.40 / headR 0.2526（4.75）、盗賊 2.42 / 0.2547（4.75）。**影の旅人は 2.54 / 0.254 = 5.0 頭身**。
- **[事実]** 部位の座標（world、足元 = 0）:
  - 股関節のピボット `legL/legR` = `(±stanceW, hipY + 0.03, 0)`（**ベルトの線の 3cm 上**）→ 膝 `kneeL/R` は `-thighLen`。太腿・脛は Loft（`makeCharacterThigh / Calf`）、ブーツは「足の裏が床」になるよう膝からの逆算で置く。
  - 骨盤 `pelvis`（Loft、`makeCharacterPelvis`）は root の子で中心 `hipY - pelvisDrop`、高さ `pelvisH` → 剣士は **1.184-0.27±0.15 = 0.764〜1.064**。
  - 胴 `torso`（Loft、`makeCharacterTorso`）は `hipY` から `hipY + height`。断面は waist 0.62 / abdomen 0.80 / chest 1.00 / shoulder 1.15（×chest）。**胴の幅と奥行きは同じ値（chest）**で、奥行きを別に決める値は無い。
  - 肩のピボット `armL/armR` = `(±(chest + shoulderOut), hipY + height × 0.90)` → 肘 `-upperLen` → 手（球 + 指）`-(foreLen + 0.02)`。
  - 首 = 胴の上端付近から頭の中へ。頭のピボット `headLookPivot`（頭・髪・帽子）と `eyePivot`（目）。
  - **ベルトより上（胴・腕・首・頭・衣装の大半・武器）は `waist`（y = hipY）の子**へ付け替える。脚と骨盤だけが root に残る。
- **[事実]** 職の違い: 行の値（頭身・肩幅・脚の長さ・細さ）と衣装（剣士のパーカー / パンツ / ブーツの胴、魔法使いのコート、弓師、盗賊のフード等）。上位職は `applyJobPromotionVisual()` が衣装・装飾を足し替える（同じ BUILD の行）。
- **[事実]** 共有: 肌（`skinMat`）は首・手・頭で共有。布・金具の Material は職の色。Loft の断面比（`*_SECTION_RATIOS`）は全職共通の定数。
- **[事実]** 当たり判定とモデル: 近接の判定は距離と角度だけ（`meleeHitTest`、`src/core/melee-hit.js`）、敵の弾・範囲も `state.pos` からの距離。**プレイヤーのメッシュは判定に使っていない**。

## 2. リグ構造

- **[事実]** スキニング・ボーン・`SkinnedMesh` は無い。**Group のピボットの入れ子だけ**（剛体の部位を回す）。IK も無い（弓の弦は手の位置から張る、武器は握り手の位置へ毎フレーム置く: `updateGrip`）。
- **[事実]** 関節: 腰 `waist`（pitch / yaw / roll）、肩 `armL/R`（3 軸）、肘 `elbowL/R`（x のみ）、股 `legL/R`（x のみ。旋回の横開きは無い）、膝 `kneeL/R`（x のみ）、頭 `headLookPivot`、目 `eyePivot`。**胸・骨盤・手首・足首の独立した関節は無い**（胸は胴と一体で腰が回す、手首は手が肘の子で固定、足首はブーツが膝の子で固定）。
- **[事実]** 姿勢の当て方: `applyPose(p)`（05）がチャンネル `waist[3] / shL[3] / shR[3] / elL / elR / hipL / hipR / kneeL / kneeR / wep[6] / grip / draw` をピボットの回転へそのまま書く。`push / drop / lift`（m）は `_poseShift` として体全体の位置へ（`applyPoseShift`）。
- **[事実]** 部位への参照は `playerMixerParts`（グローバル）。`build`（使った BUILD の行）・`torsoBaseScale`・`weaponSockets` 等も持つ。

## 3. モーション構造

- **[事実]** 攻撃・スキルは手で書いたキーフレーム `CLIPS[rigKey]`（05、`F(t, {...})`）。剣士: basic / basic2 / altBasic / altBasic2（槍）/ skill2 / dash / retreat / spin / barrier / hold、ほか `crushSlash` 等を後から足す。補間は `sampleClip`（EASE: slow / snap / settle / smooth）。構え `STANCE`、休めの構え `STANCE_RELAXED / deriveRelaxedStance`、奥義 `buildUltClips`、影の旅人は `buildWandererClips`（17-wanderer-style.js / core/wanderer-style.js）。
- **[事実]** 歩き・走り・旋回・待機: `updateLocomotion(dt, moveSpeed)`（13-update-loop.js）が手続き的に脚・膝・腕の振り・腰の捻り・上下動・前傾を作る（BUILD の strideAmp / armSwing / hipSway / shoulderRoll / bobAmp / kneeLift / idleShift で職ごとに倍率）。旋回は `visualFacing` の補間。Combat Idle / Relaxed Idle は `combat-stance.js / relaxed-idle.js` の揺れ。
- **[事実]** 回避: `DODGE_MOTION[rigKey]` で腰を前屈・膝を抱える（0.2 秒、`torsoSquash` は胴の scale）。被弾: `playerHitReactT` で腰を 0.18rad 仰け反らせる。ジャンプ・着地: 膝のたたみ・`player.scale` の伸縮。
- **[事実]** 攻撃の後の戻り: 各クリップの最後のフレームが `S(rigKey)`（構え）で、`settle` の緩急で戻る。
- **[推測]** 角度のチャンネルは体の寸法に依存しないので、体型を変えてもクリップは動く。ただし **手の到達位置・武器の軌道・両手持ちの手の重なり・踏み込みの見た目の歩幅** は腕・脚の長さで変わる（`wep` は向きだけで、武器の位置は手から決まる）。

## 4. 胴長に見える原因

- **[事実・実測]** 剣士: 股関節のピボットがベルトの線の 3cm 上（1.214 m）にあり、骨盤のメッシュが 0.764〜1.064 m を覆う。**見える股下は 0.764 m = 身長の 30.1%**、顎（2.005 m）から股下までの「胴に見える区間」は **身長の 48.9%**（`bodyMetrics`、`tests/unit/body-proportion.test.js`）。素体（衣装を隠した姿、Phase 1 のプレビュー）で、骨盤の箱が太腿の上を覆う形を目で確かめた。
- **[事実]** 太腿の上端（股関節）はベルトの位置で回るので、**脚が腰の上から生えている**構造。骨盤が深く垂れているのはその付け根を隠すため（`hips, so the thighs meet something`）。
- **[推測]** 剣士は長いパーカー（コート）と膝上までのパンツで股の位置がさらに読めず、胴長の印象が強まる。衣装の再設計は範囲外なので、Phase 1 は「素体」で体型を比べる。
- **[推測]** 4.75 頭身の頭（headR 0.2674）自体は原因ではない（頭を小さくしても股下 30% は変わらない）。

## 5. 影響範囲

| 領域 | 依存 | 体型を変えた時 |
|---|---|---|
| 攻撃判定 | `meleeHitTest`（距離・角度）、弾の発射位置（手・武器先の world 位置: 弓・杖） | 近接は **[事実]** 影響なし。弓・魔法の発射点は手の高さで数 cm 動く **[推測]** |
| 攻撃の移動 | `attack-lunge.js`・`push`（m）・skillAnim.dist | 移動量は不変。見た目の歩幅は脚の長さで変わる |
| 武器の収納 | `WEAPON_SOCKET`（torso / waist ローカルの絶対値 m） | **胴の高さ・幅が変わるとずれる**（背中の大剣・腰の短剣） |
| 武器の握り | `gripOff`・`STANCE.tip`・両手持ちの手の中点 | 腕の長さで握りの位置が変わる |
| カメラ | 戦闘カメラ（`battle-camera.js`、距離・高さ）、会話のカメラ `+2.2`、視線の高さ `1.5` の直値 | 身長を変えなければほぼ不変（Phase 1 は身長を固定） |
| 衣装 | 剣士のパーカー / パンツ / ブーツの胴、魔法使いのコート、弓師・盗賊の裾は `hipY + 0.03 - thighLen`（膝の高さ）や `bodyH` の比で置く | 股関節を下げると **膝基準の裾は追従、胴の比の衣装は胴と一緒に縮む** |
| 輪郭線・X 線 | メッシュごとの殻 | 追従（メッシュから作る） |
| UI・演出 | ダメージ表示・名前・着地の土煙・足元の輪は `state.pos` からの直値の高さが多い **[推測]** | 身長固定なら影響小 |
| セーブ | BUILD・姿の寸法は保存しない **[事実]**（`09-save-load.js` は職・装備・進行） | 影響なし |
| 影の旅人 | `BUILD.wanderer`・`buildRoadTravelerFigure`（14-dungeon-road.js）・17-wanderer-style.js | **触らない**（凍結テスト） |

## 6. 再利用できるもの

- ピボットの階層（waist / arm / elbow / leg / knee / headLookPivot / eyePivot）と `applyPose` のチャンネル（角度）。全クリップ・STANCE・歩きの式。
- 部位の Loft（胴・骨盤・太腿・脛・上腕・前腕）と断面比。寸法は BUILD から渡すだけなので頭身の変更に追従する。
- 頭（案2 / V4B）・目（T-1）・髪の殻・帽子は headR / hairR に比例して大きさだけ変わる（形は変えない）。
- `checkBuild`・`motionBodySnapshot`・`character-visual-budget` 等の検査。

## 7. 再設計が必要なもの

1. **股関節の位置**: ベルトの上 → 骨盤の中（ベルトの下）。Phase 1 は `hipJointDrop`（既定 0）で試作。
2. **骨盤の形**: 深く垂れて太腿を隠す箱 → 股関節を包む高さに（下端 = 股下）。
3. **胴の奥行き**: 幅と別の値（Phase 1 は `torsoDepthMul`、既定 1）。腹・胸の高さの配分（断面比）は全職共通の定数なので、変えるなら Phase 2 で職ごとの比へ。
4. **衣装の基準**: 膝・ベルト・胴の比のどれに付くかが部位でまちまち。体型を正式に変える時は衣装の基準を揃える（Phase 2 以降、衣装のデザインは変えない）。
5. **武器の収納位置**（WEAPON_SOCKET）と握り（両手持ちの手の重なり）: 体型に合わせて値を見直す。
6. **関節の不足**（胸・手首・足首・股の横開き）: 大きな踏み込み・捻りの自然さに効く。Phase 2 で必要性を判断（今は無い）。

## 8. リスク

- **R-1（高）**: 衣装が胴・膝・ベルトの別々の基準で付いているので、体型を変えると衣装の破綻（裾の浮き・貫通）が起きやすい。Phase 1 は素体と通常の両方で確認できるようにした。
- **R-2（中）**: 手書きのクリップは現行の腕・脚の長さで調整されている（両手持ちの手の重なり、`tip`、弓の引き）。頭身を上げると腕が長くなり、手の位置がずれる。
- **R-3（中）**: `WEAPON_SOCKET` の絶対値。背中の大剣の位置が胴の高さに合わなくなる。
- **R-4（中）**: 頭を小さくすると（5.0 / 5.5）、T-1 の目・案2 の顔は形が同じでも画面上で小さくなり、可愛さ・表情の読みやすさが下がる可能性。
- **R-5（低）**: 頭身の変更で全高が同じでも、会話のカメラ・視線の高さ（直値）との関係が少し変わる。
- **R-6（管理）**: PR #149（顔の作業、未 merge）の上に積むブランチ。#149 が変わると rebase が要る（§11）。

## 9. 推奨する新しい骨格

- ピボットの階層・チャンネルは今のまま（クリップ・歩きの式を再利用）。
- **股関節のピボットを骨盤の中へ**: ベルト（腰のピボット）から約 0.17〜0.20 m 下（身長 2.54 のとき）。骨盤のメッシュは股関節を包み、下端 = 股下。
- 腰のピボット（waist、ベルト）は今のまま上半身の親。骨盤は root（脚と同じ側）のまま。
- 胴の奥行きを幅と別の値に。
- 体型の値は「頭身・股下の割合・首の見える長さ・股関節の下げ幅・腕の到達位置（手首の高さ）」から BUILD の行を作る（Phase 1 の `makeBodyProtoRow` の考え方）。身長は職の行のまま。
- 推奨の頭身は Phase 1 の比較の後に Human が決める（4.75 の基準は解除済み）。**[推測]** 案2 の顔の魅力と可愛さを保つなら 5.0 前後が釣り合う。

## 10. Phase 1 の計画（実施済み、§12）

- 独立の比較プロトタイプ。ゲームの BUILD の行・衣装・クリップは変えない。
- `src/core/body-proportion.js`: 頭身の案（4.5 / 5.0 / 5.5）と、基礎職の行から BUILD 互換の行を作る `makeBodyProtoRow`、読み取り `bodyMetrics`、比較の姿勢をクリップから選ぶ `pickProtoPoseFrames`。
- ゲーム側の接続は既定値で今と同じ値になるものだけ: `hipJointY(B)`（`hipY + 0.03 - (hipJointDrop || 0)`）、`torsoDepthMul`（既定 1）、素体の印 `markBodyCore`（userData だけ）。
- 顔確認モード（`?dev=1`）に体型の比較: 現行 / 4.5 / 5.0 / 5.5、正面 / 45° / 横（既存）、姿勢（組み立てたまま / A ポーズ / 待機 / 踏み込み / ひねり / 跳躍）、並べる、素体、全身ワイヤー。職は 8 職（剣士・弓師ほか）。同じ照明・カメラ。iPhone 縦画面。
- テスト: unit（行の整合・頭身・既存の行は不変・差し替えは戻る）、E2E（体型・姿勢・並べる・素体・ワイヤー・BUILD 不変・シーン不変・console.error なし）。

## 11. Git の判断

- PR #149（`claude/character-vis-002-t2` → `claude/character-vis-002-t1`）は open・未 merge。顔（案2）は Human の選択待ち。
- 体型の比較は案2 の頭で見る必要がある（「候補2の頭部形状は今後の顔設計の基礎候補」）。main には案2 が無いので、`claude/character-vis-002-t2` @ `1b5ec68` から新しいブランチ `claude/character-body-001` を作り、**新しい PR（base = `claude/character-vis-002-t2`）** にした。PR #149 のブランチ・コミットは変えていない。

## 12. 確認していないこと

- iPhone 実機での表示（自動の確認は 390×844 の Playwright）。
- 体型を変えた時の全クリップの見た目（比較は代表の 1 フレームずつ）。
- 衣装を着た状態の破綻の網羅（剣士・弓師は目視、他職は組み立てが通ることだけ）。
