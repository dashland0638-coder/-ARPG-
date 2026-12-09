# CHAPTER1-EXPERIENCE-REBUILD-001 — Review（Reviewer, Round 1）

Range: `git diff b797e87..HEAD -- . ':!node_modules'`（1ee7dc5 / 07f5b16 / 877c503。736cf4f は base の merge）
Read: Task / Design / DEC-052 / Analysis、`src/core/explore-camera.js`、`13-update-loop.js`（updateInput の船尾固定、updateBattleCamera → updateCameraMode → applyCameraProfile、updateCamera の全経路）、`14-dungeon-ghostship.js`、`14-hud-boot.js`、`09-save-load.js`、`03-…temple.js`、`concat-plugin.js`、tests、docs。撮影 m2〜m7 と各地点の png を目視。

## Checks

| Check | Result |
| --- | --- |
| `npx vite build` | OK（chunk size 警告のみ、既存） |
| `npm run test:unit` | 2516 tests: pass 2515 / fail 0 / skipped 1 |
| `node --test tests/unit/ai-protocol.test.js` | 16/16 pass |
| `tests/chapter1-camera.spec.js`（pw-ch1 config, workers 1） | 3/3 pass（1.8m） |
| 大きな回帰 E2E | 実行中の別ランに任せた（本 Review では未確認。road2-* は camAutoOn=false で手置きのため影響は小さい見込み） |

## Human 制約の確認

- 戦闘の数値・攻防・スキル・敵 AI・当たり判定・範囲・発生・回避・造形・装備・セーブ形式: 差分なし。`battle-camera.js` は未変更、`cameraRigAt` は combatBlend=1 で COMBAT_CAMERA（6 / 8 / 0.75 + distBonus）に一致（unit と E2E で確認）。OK
- 移動・攻撃・回避の操作: `camYaw` の自動回転は `updateInput()` のまま。変化は幽霊船の船尾固定の解除だけ（DEC-052 に記録）。OK
- 戦闘カメラ: 既存の俯瞰のまま、切り替え条件（`combatStanceT`）も同じ。OK（例外は Minor-1）
- 特殊俯瞰は 6 区画だけ、常時ではない。OK
- 切り替え: モード重みは一定速度＋smoothstep（0.9 / 1.1 秒）、E2E で 1 フレーム < 1m。揺れ（shake）の追加なし。OK（戦闘出入りは Minor-2）
- 場面カメラ: 新規追加なし、優先順位も従来どおり。OK
- PR #163 点光源の固定・Shader Warmup: `05b-render-warmup.js`・光源・材質に触れていない。OK
- 毎フレームの割り当て: `_camRig` 使い回し、`cameraRayFraction` / `liftCameraAboveGround` は割り当てなし。`getCamOffset()` / `state.pos.clone()` の割り当ては既存のもの。OK
- テストの削除・条件の緩和: なし。`ghostship-story.test.js` は正規表現が `&& !cameraWantsFollow\(\)` を含む形に**厳しく**なり、`gsStepCameraYaw` への assert が 1 本増えた。既存の主張（幽霊船の中だけ・ボスロック中・camAutoOn OFF は戻さない）は残る。DEC-052「Supersedes」に仕様変更として記録済み。OK
- 古い設定・セーブ: `camFollowOn` は `typeof === 'boolean'` の時だけ読む（無ければ既定 true）。セーブデータの形式は不変。`camFollowOn` は 13 のトップレベル `let` で、読み込み（14-hud-boot.js 2609 の boot 内）より前に初期化されるので TDZ なし。トグルは `refreshSettingLabels()` 経由で `saveSettings()` される（E2E で確認）。OK
- マップ端: 道の端は `walls`（14-dungeon-road2.js:229）で詰めて上げる、時計塔・酒場は見下ろしのまま。洋館・幽霊船の室内は Minor-4 を参照

## Findings

### Major
なし

### Minor

**Minor-1 ボス戦で構えが切れると追従（低い画）に落ちる** — `src/legacy/parts/13-update-loop.js:2814-2823`（`updateCameraMode`）
- 原因: 戦闘カメラは `combatStanceT > 0` の時だけ。構えは「8m 以内の敵 / 攻撃 / 被弾」でしか更新されない一方、ボスのロックオン（`findLockOnBoss`、40m）は 8〜40m でも続く。遠距離職（魔法使い・弓師）がボスと距離を取って 3.35 秒（HOLD 2.6 + FADE 0.75）攻撃しないと、ボス戦の最中に高さ 8m → 2.7m へ下り、近づかれると再び 8m へ上がる。従来は EXPLORE(8.6) ↔ COMBAT(8) で差が小さかったので目立たなかった。「戦闘カメラは既存の俯瞰」の制約に対する穴。
- 修正案: `updateCameraMode` で `findLockOnBoss()` がある間は `wantF = false`（従来の見下ろしに戻す）か、follow の重みを下げる。`battle-camera.js` は触らずに済む。unit/E2E に「ロックオン中は追従にならない」を1本。

**Minor-2 戦闘の出入り（追従 ↔ 戦闘）の跳びが E2E で測られていない** — `tests/chapter1-camera.spec.js:93-104`
- 原因: 追従 → 戦闘は高さ 5.3m・俯角 約 40° の変化を `combatCamBlend` の指数追従（rate 10、動き出しが最速）で行う。モード切替について Design が避けた形そのもの。手元のシミュレーション（camera lerp 込み）では 60fps で最大 0.27m/フレーム・俯角 2.5°/フレーム（俯瞰への切替は 0.26m・1.7°）、30fps でその倍。瞬間移動には見えない範囲だが、俯角の速さは俯瞰の 1.4 倍で、遭遇のたび（構えの出入りのたび）に上下する。
- 修正案: 少なくとも E2E の手順 4 に `jumpMax` を入れて上限を固定する。体感が強ければ、13 側で follow の時だけ戦闘の寄りに `easeWeight` 相当をかける（`battle-camera.js` の値・条件は変えない）。

**Minor-3 支援キャラが追従カメラの手前に入り、主人公を隠す** — 撮影 `road-end-f-q0.png`、m7 全コマ、m5 の幽霊船の小舟
- 原因: 支援 AI はプレイヤーの後ろを付いて歩くので、後方 5.4m の追従カメラと主人公の間に入りやすい。見下ろしでは問題にならなかった配置。
- 修正案: カメラ → 注視点の線分に近い支援キャラを半透明にする、または支援の追従位置を斜め後ろへずらす（AI の戦闘挙動は変えずに待機位置だけ）。今回の範囲外とするなら残件として docs に記録。

**Minor-4 洋館・幽霊船の室内で、壁の上の黒い空（天井の無い部屋の外）が画面の上半分に入る** — 撮影 `mansion-p-foyer-f-q0.png` / `mansion-guest-f-q0.png` / m5 幽霊船
- 原因: 部屋は天井なし・部屋ごとに描く見下ろし前提の作り（Analysis §1-① 3・11「部屋の中は見下ろしで十分読める」）。追従では壁の上端と、その上の星の出た黒い空間が常に見える。「未到達の部屋を見せない」は守られている（黒い）ので描画方針の違反ではないが、Analysis 自身の結論と Design の「館の中も追従」がずれている。
- 修正案: 意図として残すなら DEC-052 に「室内は壁の上が黒く見えるのを許容する」と一行記録。そうでなければ洋館・幽霊船の室内（`mansionRoomAt` / `GS_ROOMS` の中）を classic にする方針を `worldCameraMode` に足す。

**Minor-5 道の「峠」の撮影で足元に地面が無い（灰色の空間）** — `/tmp/.../ch1shots/road-pass-f-q0.png`
- 原因: 未確定。撮影ツールの `go()` が床の外へ置いた可能性が高い（m6 の他の失敗コマは「足を踏み外した」で巻き戻っている）。最終の撮影（m7）には無い。
- 修正案: 峠の歩ける地点で撮り直して確認し、撮影ツールのコメントに既知の失敗を残す。

### Nit

- `13-update-loop.js:2806` コメント「設定『カメラ視点』(追従 / 見下ろし)」→ UI の名前は「探索カメラ: 背後 / 見下ろし」。
- 俯角の記述が `explore-camera.js:21`（約 20°）と Design 表（約 15°）で食い違う（注視点基準なら 14.5°、足元基準なら 26.6°）。
- カメラの位置はデカルト空間の `lerp` なので、自動回転で大きく向きが変わると弧ではなく弦を通り、短時間だけ壁の外を通り得る（既存の仕組みだが、低いカメラでは目立ちやすい）。
- `concat-plugin.js:250-253` の `FOLLOW_CAMERA, OVERVIEW_CAMERA, WORLD_CAMERA_POLICY, OVERVIEW_ZONES` は legacy 側で未使用。

## Summary

制約（戦闘・操作・セーブ・光源・割り当て・テスト）はすべて守られ、build / unit / protocol / 対象 E2E は通る。Major なし。Minor は体感と方針の記録の問題で、Minor-1（ボス戦で構えが切れると低い画に落ちる）は小さい修正で塞げるので対応を勧める。大きな回帰 E2E の結果は別ランで確認すること。

Verdict: PASS

---

## Round 2（706782c / 0251ce5）

### Checks

| Check | Result |
| --- | --- |
| `npx vite build` | OK |
| `npm run test:unit` | 2516 tests: pass 2515 / fail 0 / skipped 1 |
| `node --test tests/unit/ai-protocol.test.js` | 16/16 pass |
| `tests/chapter1-camera.spec.js`（workers 1） | 3/3 pass（1.3m）。戦闘の出入りの `jumpMax < 1.0` を含む |
| 回帰 E2E | 再実行しなかった（性能測定が 5182 番で動いているため）。Implementer の報告は 199 件中 197 passed、修正後の 8 spec の再実行で 33/33 |

### Round 1 の指摘の確認

- **Minor-1（ボスのロックオン中に低い画へ落ちる）: 解消。** `13-update-loop.js` `updateCameraMode` を `wantF = cameraWantsFollow() && !findLockOnBoss()` にした。ロックオンが始まった時・解けた時の切り替えは `stepWeight` を通るので滑らか。`findLockOnBoss` はボスの数だけ回るループで割り当ては無く、1 フレームの負担は無視できる。unit に assert があり、DEC-052 §8 に記録した。
- **Minor-2（戦闘の出入りの跳び）: 解消。** E2E の手順 4 で、戦闘へ入る時と抜ける時の両方に `jumpMax < 1.0` を足した。
- **Minor-3（支援キャラがカメラの手前に入る）: 残件として受け入れる。** 支援の位置を動かすと AI の挙動が変わり、Human の制約に触れる。残件として記録しておくこと（下の R2-Minor-2）。
- **Minor-4（天井の無い部屋）: 解消。** DEC-052 §7 で受け入れると記録し、Analysis も直した。
- **Minor-5（道の撮影）: 対象外になった。** 道を classic に戻したので、追従カメラの画として確かめる必要がなくなった。
- **Nit: 解消。** 設定名のコメント・角度の記述・使わない import を直した。

### 回帰で見つかった2件の判断

**1. road2 を classic に戻した件: 妥当。**
- 描画回数の上限 60（iPhone 向け）は緩めず、カメラの方針の方を戻した。性能を優先するという依頼の方針にも合う。
- DEC-026 HD-2 は上書きをやめて「そのまま守る」に書き直した。DEC-052・Design・Analysis・Task・`docs/DUNGEON_RENDERING.md`・`docs/SCENARIOS.md` の記述は互いに矛盾しない。
- `liftCameraAboveGround` から道の分岐を消したのは、道で追従が使われなくなったので正しい。`road2GroundAt` を使う場所は 13 に残っていない。積み重ねの床を持つのは時計塔だけで、時計塔は classic なので、関数は今は実際には何もしない。ただし将来の保険として害はない。
- unit の `worldCameraMode` は、道を classic として確かめる形に移した。主張は1つも削っていない。

**2. `tests/ghostship-chapter1.spec.js` の `walkUntil` が設定で見下ろしを選ぶ件: 緩めたテストではなく、仕様変更に合わせた正当な変更と判断する。**
- テストの目的はシナリオの進行（部屋・会話・帰還の決断・酒場）を確かめること。シナリオの assert は1つも変えていない。
- 決まったキー（船首 = s など）は「船尾向きに据えたカメラ」を前提にした操作手順で、DEC-052 でもその据え方は設定「見下ろし」の時の仕様として残る。テストは、まだある仕様の経路（設定の button を押す、利用者と同じ操作）で同じ前提を作り直しているだけ。
- 押すのは表示が「背後」の時だけなので、何度呼ばれても結果は同じ。設定は localStorage に残るが、Playwright は test ごとに新しい context なので、他の spec へは漏れない。
- 結果として、船尾固定の設定の経路を E2E で通る spec になった（むしろ見下ろし設定の回帰を守る）。

### 新しい指摘

**R2-Minor-1 `ghostship-chapter1.spec.js` の変更が Task と DEC-052 に書かれていない**
- 場所: `.ai/tasks/CHAPTER1-EXPERIENCE-REBUILD-001.md:39`、`.ai/decisions/DEC-052-chapter1-camera-modes.md` の「Supersedes」
- 原因: Files To Change の tests 欄と DEC-052 の「GHOSTSHIP-REBUILD-003 の船尾向きの固定」の項には `ghostship-story.test.js` しか挙がっていない。決定の範囲で E2E を変えた記録が残っていない。
- 修正: tests 欄と DEC-052 のその項に「`tests/ghostship-chapter1.spec.js` は決まった向きで歩くため、歩く前に設定で見下ろしを選ぶ（シナリオの主張は不変）」を一行ずつ足す。

**R2-Minor-2 既定の「背後」で幽霊船を歩き通す E2E が無い**
- 場所: `tests/chapter1-camera.spec.js`
- 原因: 幽霊船の歩行の E2E は、上の変更で見下ろし設定だけを通るようになった。既定の背後では、幽霊船を確かめる E2E が一つも無い（`chapter1-camera.spec.js` は洋館と酒場だけ）。移動はカメラ相対で共通のコードなので危険は小さい。
- 修正（任意。残件でもよい）: `chapter1-camera.spec.js` に幽霊船の追従を1件足す。中身は、既定設定で `camFollowW > 0.99`・船尾へ戻されない（`camYaw` が π へ引かれない）・食堂で `camOverviewW > 0.99`。Minor-3 の残件と一緒に Final Report の未解決事項へ載せてもよい。

### Summary（Round 2）

Round 1 の指摘は、残件として受け入れた Minor-3 を除いてすべて解消した。回帰の2件の扱いも妥当で、#2 は緩めたテストではなく、仕様変更に合わせた正当な変更と判断する。新しい指摘は記録漏れと網羅の Minor だけで、ブロックしない。

Verdict: PASS

---

## Round 3（54dfb0f）

### Checks

| Check | Result |
| --- | --- |
| `npx vite build` | OK |
| `npm run test:unit` | pass 2516 / fail 0 |
| `node --test tests/unit/ai-protocol.test.js` | 16/16 pass |
| `tests/chapter1-camera.spec.js` と `tests/dusk-village-route.spec.js`（workers 1） | 8/8 pass（4.5m）。幽霊船の追従の新しい E2E を含む |
| 撮影 `/tmp/claude-0/s/842689450127/scratchpad/ch1shots/m8.png` | 商店街・村の入口・森の2地点。遠くを切った所の境目も空の欠けも見えない |

### 1. 追従の時だけ far を霧の濃さで決める（`followFarPlane` / `updateCameraFar`）: 妥当

- **見た目は変わらない。**
  - 空は `scene.background` の色で、空のドーム（大きな球の mesh）は無い。霧の色も `applyWorldMood` で空と同じ色にしてある。
  - 切る距離 `2/density` では FogExp2 の透過が exp(-4) ≈ 1.8% で、物は霧の色にほぼ溶けている。そのため、切ったことが絵に出ない。
  - `fog:false` の材質は 05-rendering-rig.js の輪郭線と x-ray の3つだけ。どちらもキャラに付く物で、キャラの本体が霧で消える距離では一緒に消える。
- **当てはまる範囲は正しい。**
  - 切るのは `followW*(1-overviewW) > 0.5` の時だけ。見下ろし・特殊俯瞰・酒場・時計塔・道・設定「見下ろし」、それにボスのロックオン中（R1 の修正で wantF が false）は 500 のまま。
  - 世界に入った瞬間にも呼ばれるので、追従の世界から見下ろしの世界へ移っても far が小さいまま残らない。
- **値の幅を抑えてある。** 下限 60・上限 500 で、霧が無い時は切らない。
- **負担は小さい。** 1 フレームあたりの割り当ては無い。`updateProjectionMatrix` は値が 2m 以上変わった時だけで、森の霧の濃さが少しずつ変わる場合を考えてある。
- **他への影響は無い。**
  - `camera.far` を読む所・書く所は他に無い（grep で確認）。影のカメラは別物。
  - リサイズの `updateProjectionMatrix` は今の far をそのまま使う。
  - 場面カメラにも同じ far が効くが、霧で見えない物しか切らないので、館の塔の初見などの画は変わらない。
- **PR #163（点光源の数・Shader Warmup）には触れていない。**
- 描画回数: 商店街 550 → 442、森の奥 346 → 323（Implementer の計測）。見下ろしの 252 よりはまだ多い。性能の判断は計測の担当に任せる。

### 2. Round 2 の Minor

- **R2-Minor-1: 解消。** Task の tests 欄と DEC-052（GHOSTSHIP-REBUILD-003 の項）に `ghostship-chapter1.spec.js` を記録した。
- **R2-Minor-2: 解消。** `chapter1-camera.spec.js` に、既定の背後で幽霊船を確かめる E2E を足した（船倉で追従、船尾へ引き戻されない、食堂で特殊俯瞰）。
  - 「引き戻されない」は、止まったままでも見下ろし設定なら `gsStepCameraYaw` が π へ戻す条件で確かめている。仕様の違いを見分けられる、意味のある assert。

### 新しい指摘

**R3-Minor-1 far を切る仕組みが DEC-052・Design・`docs/DUNGEON_RENDERING.md` に書かれていない**
- 原因: 描画の方針に関わる決まり（追従では霧で見えなくなる距離より遠くは描かない）が、コードのコメントと unit にしか無い。今後 `fog:false` の材質や、霧の色と違う空・遠景を足すと、絵が切れて見える。
- 修正: DEC-052 か `docs/DUNGEON_RENDERING.md` §4-2 に一行足す。内容は「追従の間は camera.far = 2/霧の濃さ（60〜500）。霧の効かない物・空と違う色の霧を遠くに置かない」。

### Summary（Round 3）

far の変更は見た目を変えずに描画回数を減らし、当てはまる範囲・世界の移り・割り当て・他への影響の面で問題は無い。Round 2 の Minor 2件は解消した。残るのは記録の Minor 1件だけで、ブロックしない。

Verdict: PASS
