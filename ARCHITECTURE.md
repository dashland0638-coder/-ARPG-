# アーキテクチャ

このプロジェクトは `basefile.html` 1ファイルから、Vite製の通常のWebアプリ構成へ移行した。理由は将来的な拡張性(音楽/SE/テクスチャの外部ファイル化、機能単位での分割)を優先したため。

## 現在の構成

```
index.html                  Viteのエントリーポイント(旧basefile.htmlの<body>相当)
src/
  main.js                    エントリースクリプト。'virtual:legacy-core' を import するだけ
  styles/main.css             旧basefile.htmlの<style>をそのまま移した全UIのCSS
  core/state.js               ゲーム進行状況(state)。他のどのファイルからも読み書きされる
  core/damage-math.js          与/被ダメージ倍率の純粋計算(性格・装備特殊効果)。state依存なし
  core/loot-math.js            ドロップ抽選・装備ステータス乱数の純粋計算。state依存なし
  core/route-combos.js         分岐ルートの組み合わせ計算(直積・進捗・未踏破の提案)。state依存なし
  core/scenario-timer.js       周回制限時間の★シュリンク計算(基準タイム→星ごとの短縮後タイム)。state依存なし
  core/combat-stance.js        Combat Idle(構えたまま完全停止させない微細な揺れ)と
                                振り終わり直後の settle。職業ごとの重心・呼吸・武器の揺れの
                                係数と、ポーズ補間。state依存なし(ARPG_INTEGRATION.md参照)
  core/enemy-visibility.js     遮蔽物による視界制限。visible/sensed/hidden の3段階と、
                                戦闘時ハイライトの強さ、ネームドの8方位。state依存なし
  core/execution.js            処刑(瀕死の敵へのフィニッシュ)の成立条件・職業ごとの所作・
                                削り切るダメージ。state依存なし
  core/ult-clips.js            必殺技(メイン武器)のキーフレーム8職ぶんと、
                                一撃が届く瞬間の定義。CLIPS表の中で唯一 core にあるのは
                                「足→腰→肩→武器」の力の伝達と、その逆順の戻りを
                                ユニットテストで縛るため。state依存なし
  core/look-rig.js             Eye Rig / Visual Look Offset。「どこを見ているか」を
                                目(±10°)→頭(±38°)→体幹(デッドゾーン24°、超過の45%を
                                ±12.6°×職業係数まで)へ配分する。state依存なし
  core/enemy-profiles.js       敵プロファイルの汎用基盤(ダンジョン非依存)。近接の攻撃表を
                                どう引くか(meleeAttackPlan/Choice、フェーズ差分の解決)・
                                予兆の進行度(meleeWindupProgress)・buildEnemyへ渡す
                                variantの組み立て(enemyVariant)だけを持つ「器」。
                                各ダンジョンが defineMeleeProfile / defineEnemyProfiles で
                                自分の敵を登録する(登録は import されたダンジョンの分だけ。
                                ゲーム本体では legacy/concat-plugin.js の HEADER が読み込む)。
                                旧 atkType(charge/fire/kite/turret/jumper/ghost)とは並走し、
                                プロファイルは atkType を「どの既存AIに乗るか」として持つだけ。
                                既存の戦闘基盤(体幹/パニッシュ窓/Break/Execution/階層)は
                                使うだけで触らない。state依存なし
  core/mansion-enemies.js      森の洋館の敵(通常敵3種=使用人/侍女/猟犬、強モブ=鍵束の番人、
                                中ボス=黒衣の執事、ボス=館の主)の**数値**と、上の基盤への登録。
                                どの攻撃をいつ出すか・予兆と隙の長さ・射程・フェーズ閾値・
                                ボスの影の移動先(部屋からはみ出さないクランプ込み)。
                                器の側(enemy-profiles.js)に移した melee* は、Phase 5-A からの
                                呼び出し名を保つためここから再輸出している。
                                館の主の3フェーズ/影分離は洋館固有なのでこのファイルに残す。
                                既存の戦闘基盤(体幹/パニッシュ窓/Super Armor/Guardian/
                                Guard Break/Break/Execution/ボスのフェーズ管理)は
                                使うだけで触らない。
                                state依存なし(MANSION_SCENARIO.md参照)
  core/chapter1-skills.js      Chapter 1 のスキル進行(全体基本仕様 §17-19)。主人公は
                                Skill 1 だけを持って酒場を出て、ダンジョン中盤で同行者の
                                行動を見て Skill 2 を閃き、その場で自動装備する ――
                                「持っているか」「閃く」「旧セーブをどう読むか」と、
                                「今それを組み替えていいか」(探索中は可 / 戦闘体勢・
                                会話・演出・ボス戦中は不可)だけを持つ。戦闘体勢の判定は
                                新設せず state.combatStanceT(combat-stance.js)を使う。
                                既存のスキル基盤(SKILL2_BY_CLASS / castSkill2 / 鑑定所の
                                スキルタブ)は作り直していない。
                                state依存なし(MANSION_SCENARIO.md参照)
  core/crush-slash.js          崩し斬り(剣士の Skill 2、D-04)。モーションのキーフレームと
                                前方扇の判定、当たる瞬間(STRIKE_T)、そして禁止事項の
                                機械検査 ―― validateCrushSlashClip() が 360度回転・
                                先に身体を回す・円を描く・空中で捻る・構えへ戻らない・
                                踏み込みが無いに加え、実機レビューで出た
                                「足元を横薙ぎしているように見えない」も数値で弾く
                                (刃の向きが上を向いていないか blade-not-low / 片側から
                                もう片側へ抜けるか not-a-horizontal-sweep / 薙ぎ抜けで
                                腰が落ちているか not-crouched)。キーフレームを CLIPS
                                ではなくここに置いてあるのはそのため
                                (tests/unit/crush-slash.test.js が固定している)。
                                数値は正式決定まで暫定(PROVISIONAL_*)。state依存なし
  core/mansion-anomaly.js      森の洋館の空間異常(D-01)と鍛冶屋との分離(D-02)。
                                部屋idごとの異変の段階・段階に応じた照明の狂いと
                                正常化・分離/再会の成立条件・同行の追従だけを持つ。
                                部屋の座標は MANSION_ROOMS が唯一の情報源なので
                                ここには持たない。state依存なし(MANSION_SCENARIO.md参照)
  core/weapon-state.js         武器の収納・抜刀・納刀。非戦闘で武器を背中/腰へ収め、
                                戦闘で手へ戻すまでの4状態(STOWED/DRAWING/ARMED/
                                SHEATHING)と、抜刀を待っている間の入力キュー。
                                **戦闘状態機械はここに作らない** ―― combat-stance.js の
                                state.combatStanceT が既に RELAXED/COMBAT/HOLD そのもの
                                なので、軸を2つに分けて「戦闘しているか」はそちら、
                                「武器がどこにあるか」だけをここが持つ。結合規則は
                                combatStanceT > 0 → wantsArmed の1本だけで、HOLD の
                                2.6秒が「戦闘終了から納刀まで」をそのまま担う。
                                状態の実体は blend(0=手、1=収納位置)ひとつで、phase は
                                そこから導かれる表示用のラベル ―― 納刀の途中で襲われても
                                「今いる位置から手へ戻る」が場合分け無しで成立する。
                                キャラクター単位の状態として作ってあるので、Chapter 2 の
                                3人パーティ・AIコンパニオンでも companion.weapon として
                                同じ関数で回せる。武器の収納先(ソケット)は職業ごとの
                                見た目なので WEAPON_SOCKET(05-rendering-rig.js)側。
                                state依存なし
  core/battle-camera.js        戦闘/非戦闘のカメラ距離。探索時は約1m引いて俯角を2度
                                寝かせ(背中の武器と Relaxed Idle を見せる)、戦闘時は
                                現行値(camDist 6 / camHeight 8)へ戻す ―― 戦闘側を
                                動かさないことで、調整済みの手触りを変えずに
                                「戦闘は少し寄る」を成立させる。
                                扱うのは距離と高さだけで、向き(camYaw)には触れない ――
                                移動はカメラ相対なので、向きを変えると操作の対応関係まで
                                変わる。状態 enum を持たず 0..1 のスカラー1本にしてあるのは、
                                抜けの途中で敵に再遭遇したときの場合分けを作らないため。
                                戦闘中の自動距離はターゲット1体だけを見て +1.2m で頭打ち
                                (全敵の重心も外接箱も取らない ―― 敵が増えるたびに引く
                                設計にしない)。注視点のずらしは既存の
                                getCombatCameraFocusOffset()、ボスは findLockOnBoss() が
                                担当していて、どちらもここは通らない。state依存なし
  audio/audio.js               SE合成・BGM再生(WebAudio)。state.sfxVolume/bgmVolume以外への依存なし
  audio/procedural-bgm.js      ワールドごとの生成音楽(ドローン+疎らな旋律+簡易リバーブ)。実ファイル未登録時のBGM
  textures/textures.js         手続きテクスチャ/バンプマップ生成。state依存なし
  render/lowpoly-primitives.js Low Polyキャラクター用の追加ジオメトリ生成
                                (TrapezoidBox/Wedge/Plate/Prism)。three.js標準に
                                無い「回転体では作れない自由な輪郭」だけを補う
                                純粋関数。state依存なし(グラフィック刷新、#42系)
  core/character-rig.js        共通骨格 SF-Humanoid-L1(16本)。骨の休めの位置を BUILD の行から
                                buildPlayer() と同じ式で出す。Blender の骨格仕様の元(CHARACTER-PIPELINE-001)
  core/character-costume.js    衣装の登録(職ごとの新メイン GLB / レガシー)と選び方・セーブの整え(純粋関数)
  render/character-glb.js      GLB の読み込み(GLTFLoader)・複製・骨をレガシーのピボットの差分で動かす
                                ドライバー・骨に追従する輪郭線/壁越しの殻。three だけに依存
  legacy/
    concat-plugin.js           Viteプラグイン。下記parts/を1つの仮想モジュールへ結合する
    parts/01〜14-*.js           まだ独立モジュール化されていない残り(約15,900行)を
                                機能単位で14ファイルに分割したもの。詳細は次の章
public/
  manifest.webmanifest        PWA用マニフェスト(iPhoneのホーム画面に追加してフルスクリーン起動できる)
  icons/                      PWAアイコン(プレースホルダー。差し替え歓迎)
basefile.html                移行前の単一ファイル版。凍結スナップショットとして残置(下記参照)
```

`npm run dev` で開発サーバ、`npm run build` で `dist/` に静的ファイル一式を生成する。Three.jsは(CDNではなく)npm経由のバンドルになった。

## `basefile.html` の扱い

移行前の状態を凍結したスナップショットとして残してある。**今後の変更はすべて `src/` 側に対して行い、`basefile.html` はもう更新しない。** 何か問題が起きた際の切り戻し用参照、あるいは「サーバー無しでとにかく1ファイルで動かしたい」という場面での非常用に置いてあるだけで、いずれ削除して構わない。

## `src/legacy/parts/` はなぜ「連結」なのか(真のESモジュールではない)

`state` / オーディオ / テクスチャ生成の3つは、真のESモジュールとして切り出し済み(`import`/`export`で他ファイルと安全にやり取りできる)。残りは `src/legacy/parts/01〜14-*.js` に、機能単位のファイルへ分割してある:

| ファイル | 内容 |
|---|---|
| `01-character-creation.js` | キャラメイクUI・ダイス割り振り |
| `02-world-common.js` | Three.js初期化・ワールド共通処理(壁/扉/階段/当たり判定/カットシーン) |
| `03-dungeons-mansion-temple.js` | 酒場・森・洋館(最初のメインシナリオ。間取りは`MANSION_ROOMS`の表が唯一の情報源、詳細は`MANSION_SCENARIO.md`)・時計塔・温室・神殿 |
| `04-dungeons-ship-waterway.js` | 幽霊船・地下水路 |
| `05-rendering-rig.js` | ドット表現・体型・アウトライン・コンボ演出 |
| `06-player-enemy.js` | プレイヤー/敵のリグ構築 |
| `07-ai-combat.js` | 敵AI・ボス攻撃・被ダメ補正 |
| `08-loot-equipment.js` | ドロップ・装備・特殊効果・宝箱・コンパニオン |
| `09-save-load.js` | セーブ/ロード |
| `10-input.js` | タッチ/ゲームパッド入力・オーバーレイ管理 |
| `11-combat-actions.js` | 攻撃・必殺技・武器切替 |
| `12-progression-ui.js` | 会話・ボス撃破演出・スフィア/スキル/ショップUI・撤退 |
| `13-update-loop.js` | メインループ・移動・カメラ演出 |
| `14-hud-boot.js` | HUD・ミニマップ・起動処理 |

**ただし、これらは互いに `import`/`export` を一切使わない。** `src/legacy/concat-plugin.js`(Viteプラグイン)が、ビルド/開発サーバ起動のたびにファイル名順で1つの文字列に連結し、`virtual:legacy-core` という1つの仮想モジュールとして返す。つまり実行時には、旧basefile.htmlの`<script>`の中身がそのまま1つの共有スコープとして動いている。

### なぜ真のESモジュールに分割しなかったか

このコードは `state`(ゲーム進行状況)以外にも、`scene` / `camera` / `renderer` / `player` / `companion` / `currentWorldKey` / `walls` / `doors` / `enemies` / `chests` / `projectiles` など、**約90個の共有可変変数**を素の `let` として保持し、500近い関数のあちこちから直接**再代入**している(例: `currentWorldKey = 'tavern'`)。

ESモジュールは `import` した変数への**再代入を許さない**(参照先オブジェクトのプロパティを書き換えるのは問題ないが、束縛そのものの差し替えはできない)。90個の変数それぞれについて「誰が読み書きするか」を洗い出し、全部を共有オブジェクト経由の書き換えに直す一括変換は、テストで拾いきれない取りこぼしのリスクが実装量に対して高すぎると判断した。実際、`applySurfaceDetail()` を `textures.js` へ切り出した際に `renderer`/`qualityIdx` という2つの外部変数への依存を見落とし、`buildWorld()` 自身の例外処理に静かに飲み込まれて一時的に本番相当のビルドへ入り込んだことがある(該当コミットで修正済み。詳細は該当コミットメッセージと `tests/save-load.spec.js` の `sortie` テストを参照)。この失敗を踏まえ、テストは now `console.error` も監視するようにしてある(`tests/helpers.js` の `watchErrors`)。

ファイルを分けつつ実行時は1つの共有スコープのままにする「連結」は、この作り直しをせずに済ませるための現実的な妥協。**`parts/` 内の各ファイルは、独立したモジュールとして動くことを前提に書かないこと** - 変数は他のpartファイルで宣言されているかもしれない。

### 真のESモジュールへ格上げする場合

ある部分(例: ダンジョン構築)を本当に独立させたくなったら:

1. その部分が触る共有可変変数を洗い出す
2. `state` と同じパターンで、1つの共有オブジェクト(例: `export const world = { currentWorldKey: null, walls: [], doors: [], enemies: [], player: null, ... }`)にまとめる
3. `parts/` 内の全ファイルで、該当する素の `let x` への読み書きを `world.x` に置き換える
4. 対象部分を実際に別ファイル・別importへ切り出す

オーディオとテクスチャ生成は、`state` 以外の共有可変変数への依存がほぼ無かったため、この作業をしなくても安全に真のESモジュールとして切り出せた。

`core/damage-math.js`・`core/loot-math.js`・`core/route-combos.js` は同じ考え方をさらに絞ったケース: 関数全体を切り出すのではなく、`state`・敵オブジェクト・3D座標などへの依存を一切持たない「計算の核」だけを抜き出し、`state`の読み書きは元の関数(`parts/`側)に薄いラッパーとして残してある。たとえば`applyOutgoingDamageMods(amount, en)`は`state.hp`や`en.group.position`を読んでから`core/damage-math.js`の`applyOutgoingDamage()`へ純粋な数値だけを渡す、という形。これにより該当ロジックは`tests/unit/`で(ゲームを起動せず)単体テストできる一方、90個の共有変数問題には一切触れずに済んでいる。

## 外部アセット(音楽・SE・グラフィック)の追加方針

画像・音声ファイルは `public/` 配下に置けば `/foo.png` のような絶対パスでそのまま参照できる(Viteがそのままコピーする)。ただしGitHub Pagesはリポジトリ名のサブパス(`/-ARPG-/`)配信なので、コード内で直接そのパスをfetchすると本番だけ404になる(`manifest.webmanifest`で一度踏んだ問題と同じ)。`audio.js`/`textures.js`双方の`resolveAssetUrl()`が`import.meta.env.BASE_URL`でこれを吸収している。

- **音楽/SE**: `src/audio/asset-manifest.js` にBGM/SFXのファイルパスを登録する。全項目が任意で、未登録またはファイル読み込み失敗時は既存の手続き合成/無音へ自動フォールバックするので、ファイル本体を用意する前に安全にエントリだけ足せる。BGMはワールド突入時(`buildWorld()`)に自動再生、SFXは`sfx()`呼び出し時にプリロード済みのバッファがあればそちらを優先する。
- **テクスチャ画像**: `src/textures/texture-manifest.js` に登録名→画像パスを書き、対応する呼び出し側(`make*Texture()`の`opts`)に`{name: '登録名'}`を足すと、画像が読み込まれ次第そのサーフェスに差し替わる(対応しているのは`makePlankTexture`/`makeMasonryTexture`/`makeCobbleTexture`/`makeWallpaperTexture`/`makeStoneTileTexture`の5つ)。読み込みは非同期なので、画像が届くまでは今まで通り手続き生成された見た目のまま表示される。実写画像を当てる場合、バンプマップ(手続き生成の高さ場)は写真の陰影と噛み合わないため自動的に無効化される。

- **キャラクターの 3D モデル(GLB)**: Blender で造形し `tools/blender/build_character.py` で書き出す(`public/models/characters/<class>/<id>.glb`、マスターの `.blend` は `art/`)。登録は `src/core/character-costume.js` の `MAIN_COSTUMES`。読み込み前・失敗時はレガシー(コードで組む姿)のまま。手順は `docs/CHARACTER_PIPELINE.md` と `tools/blender/README.md`(CHARACTER-PIPELINE-001 / DEC-055)。

## デプロイ(GitHub Pages)

`main` への push で `.github/workflows/deploy.yml` が `npm run build` を実行し、`dist/` を GitHub Pages に公開する。`vite.config.js` の `base` はリポジトリ名(`-ARPG-`)に合わせて `/-ARPG-/` を使っている。カスタムドメインを使う場合はここを `/` に変更すること。

ローカルのVite開発サーバは `host:true` にしてあるので、同じWi-Fi内であれば `http://<このマシンのLAN IP>:5173` をiPhoneのSafariで開いて実機確認できる。

## `src/legacy/parts/*.js` を編集する際の注意

- ファイルを編集すると `concat-plugin.js` が変更を検知して開発サーバに反映する(`this.addWatchFile`)。ただし完全なHMR(状態を保ったままの差し替え)ではなく、ページ全体の再読み込みが必要になることがある
- 新しい関数・変数をどのpartファイルに置くかは、上の表の分類に従う。既存の分割点(各ファイル冒頭のコメント)をまたいで関数を分割しないこと
- 個々のpartファイルを単体で `node --check` するとエラーになる(import文もexport文も無い断片のため)。構文チェックは連結後の内容に対して行う必要がある(`npm run build` や `npm run dev` を実際に起動して確認するのが確実)
