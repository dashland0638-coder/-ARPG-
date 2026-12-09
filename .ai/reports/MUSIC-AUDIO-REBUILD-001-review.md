# MUSIC-AUDIO-REBUILD-001 Review

## Round 1/3

### Review Target
| 項目 | 値 |
| --- | --- |
| Task ID | MUSIC-AUDIO-REBUILD-001 |
| Branch | `claude/music-audio-rebuild-001-dd26xn` |
| Reviewed SHA | `6b65ae8`（レビュー中に Orchestrator がコミット。作業ツリーの差分と同じ内容） |
| Diff range | `2ded7da..6b65ae8` |
| Handoff Verification | Task / DEC-053 / 調査報告 / diff を確認。Test Report は別ファイルが無いため、unit と build を Reviewer が再実行 |
| Analysis Source | `.ai/reports/MUSIC-AUDIO-REBUILD-001-analysis.md` |
| Plan Source | Task の「計画（Planner）」節 |

### Result
**CHANGES_REQUIRED**

### Independence
別 Agent・別コンテキスト（読み取り専用の Reviewer サブエージェント）。

### Checklist
| # | 項目 | 結果 | 根拠 |
| --- | --- | --- | --- |
| 1 | Specification compliance | NG | AC3（「読めない曲は場所の曲のまま」「瞬断しない」）を破るケースを再現（R-1 / R-2）。DEC-015 の同時発音 2 つまでを超えるケースあり（R-4） |
| 2 | Scope compliance | OK | Files To Change の範囲内。v5.x の作曲アプリ・`sample-engine.js`・`samples/` は変更なし |
| 3 | Regression | NG | 影の旅人の通常攻撃 SE が大剣の音に変わる（R-3） |
| 4 | Build | OK | `npm run build` 成功（チャンクサイズの警告は既存） |
| 5 | Unit tests | OK | music-state / weapon-sfx / studio-core / studio-bgm / music-cue-playback / tavern-bgm で 45/45 pass |
| 6 | E2E tests | 未実行 | `tests/studio.spec.js` は Reviewer の環境で実行していない |
| 7 | Save/Load integrity | OK | セーブに関わる変更なし |
| 8 | Existing behavior | 一部 NG | R-3 / R-4。酒場 BGM・タイトルの無音・サンプル音源の既定オフ（Studio の既定は `synth`）は維持 |
| 9 | Code duplication | OK | — |
| 10 | Unnecessary architecture changes | OK | — |

### 確認して問題なしとした項目
- 連結スコープ: `musicState`・`heldWeaponKey`・`classMoveSfx`・`moveSfxCue` と新しい import 名は、どのパートとも宣言が重複しない。`buildWorld` での `musicState = …` は、起動時の `buildWorld('tavern')`（14-hud-boot、13 より後で評価される）が `let musicState` の初期化より後に走るので TDZ にならない（既存の `combatIntensity` と同じパターン）
- `scheduledSwingSfxDelay`: `!(impactDelay > 0)` で NaN / 負 / undefined は 0。未知のキューの前置きは 0。`Math.max(0, …)` で負にならない
- `heldWeaponKey`: 4 つの基本職はすべて `WEAPON_TYPES` にあり、影の旅人は `recomputeStats` で `key` が kit（`warrior`）になるため例外は出ない（ただし R-3 を参照）
- 手続き生成 BGM の `stop(fade)`: `stopped = true` でイベントのタイマーを止め、遅延の `this.stop()` は同じオブジェクトに対して呼ばれ（メソッド呼び出し）、引数なしで実際に停止する。プレイヤーが同じエンジンを再開することはないので、古いタイマーが新しいエンジンに影響することはない
- Studio のスケジューラ: ループの折り返しで `anchorTime` を次の周回の頭へ進め、`currentBeat` は負の値を `+ total()` で補正する。再生開始から 0.08 秒は押した位置を返す。ループしない場合は `endAt + 0.5` で停止。不具合は見つからなかった
- 電子的な音色: Studio の合成音は弦（ローパスをかけたデチューンの sawtooth）・sine・triangle・ノイズのみ。曲の楽器は Viola / Cello / Bass / Harp / Guitar / Flute / Bell / Drums のみ
- `boss-p1.mp3` と `boss-p2.mp3` は別内容（md5 が異なる。CBR なのでサイズは同じ）
- `tavern-bgm.test.js` の変更は DEC-053 の Supersedes で説明があり、主張を弱めていない（例外は 1 か所。記録の無い音源を置かないという主張は残る）
- SE の割り当て: `perfectDodge` はジャストドッジにだけ残る。`bigHit` はプレイヤーへの大打撃と必殺技にだけ残る

### Required Changes

| # | ファイル / 箇所 | 問題（根拠） | 期待する状態 | 確認方法 |
| --- | --- | --- | --- | --- |
| R-1 (important) | `src/audio/audio.js:1065-1073`（`setMusicCue`）, `:1111-1133`（`returnToWorld`） | 戦闘の曲が読めなかった（404・デコード失敗・オフライン）、または読み込み中に探索へ戻ると、`worldResume` が null のまま `returnToWorld` が走る。このとき `bgmCurrent`（**場所の曲そのもの**）を `BGM_CUE_OUT` で消し、`bgmClock = null` にして return する。結果、宵待ちの村の曲がその場所を出るまで無音になる。AC3 の「読めない曲は場所の曲のまま」に反する。既存のテスト cue4 は `setMusicCue('battle')` までしか見ておらず、探索へ戻る処理を確かめていない。**再現**: 音楽テストのハーネスで battle.mp3 を失敗させ、`playBgm('duskvillage')` → `setMusicCue('battle')` → `setMusicCue('explore')` とすると、音の出る場所の曲は 0 本になる | `worldResume` が無い（一度も下げていない）ときの探索への戻りでは、場所の曲に触れない。保留中の戦闘の曲の読み込みは `cueToken` で捨てるだけにする（例: `if(next === 'explore'){ if(worldResume) returnToWorld(ctx); else /* 戦闘の曲の音源だけ消す */; return; }`、または returnToWorld の中で `!w` のとき `bgmCurrent` を消さない） | cue4 に、失敗の後の `setMusicCue('explore')` で場所の曲が鳴り続ける（下げていない・止めていない）ことの検証を足す |
| R-2 (important) | `src/audio/audio.js:1091`（`duckWorld`）, `:890-893`（`startBufferBgm`） | 場所の曲がデコードされる前に戦闘の曲が始まると（先読みした battle.mp3 は 0.5 MB、explore-dusk は 1 MB なので、battle が先に終わりやすい）、`duckWorld` は `worldResume = {url:null, procedural:false}` を記録する。その後に場所の曲の読み込みが終わると、`startBufferBgm` が `fadeEnd == null` の音源をすべて 0.08 秒で消す。**戦闘の曲が瞬断し**、場所の曲が戦闘中にフル音量で鳴る（`musicCue` は 'battle' のまま）。探索へ戻ると `w.url` が null なので、場所の曲を 2.5 秒で消して何も始めない → **無音**。**再現**: explore-dusk の fetch を 30 ms 遅らせ、`playBgm('duskvillage'); setMusicCue('battle')` とすると、戦闘の曲は `['ramp',0,0.08]`、場所の曲は gain 0.1236（フル）。続けて `setMusicCue('explore')` で鳴っている音源は 0 本 | 場所の曲がまだ読み込み中に戦闘の曲が来たときの扱いを決める。例: `worldResume` に場所の URL / opts を記録する（`bgmUrl(bgmKey, bgmVariant)` から解決する）。`playBgm` のコールバックでは `musicCue !== 'explore'` なら戦闘の曲を消さず、場所の曲を始めずに `worldResume.clock` だけを用意する。戻るときは R-1 と同じ流れで場所の曲を始める | 上の再現を unit テストにする。戦闘の曲は消えない・場所の曲は戦闘中に鳴らない・探索へ戻ると場所の曲が上がってくる |
| R-3 (important) | `src/legacy/parts/05-rendering-rig.js:4424`（`heldWeaponKey`） | 影の旅人は `recomputeStats` で `classDef.key = 'warrior'`（kit）、`charKey = 'wanderer'` になる（12-progression-ui.js:1842）。そのため `heldWeaponKey()` は `'greatsword'` を返し、影の旅人のコンボ（`WANDERER_COMBO_CLIPS = {1:'basic', 2:'basic2', 3:'basic3'}`）の basic / basic2 が `MOVE_SFX.wanderer`（slashDraw / slashLight）ではなく **gsSwing1 / gsSwing2（大剣）** で鳴る。武器を持たないキャラクター（DEC-034）の既存の SE の割り当てが変わる回帰で、Task の Files Not To Change の趣旨にも反する | 影の旅人（`rigKeyOf(state.classDef) === 'wanderer'`、または `isWandererStyle()`）では `heldWeaponKey()` が null を返し、従来の `MOVE_SFX.wanderer` へ戻る | weapon-sfx.test.js に、影の旅人では武器の表を引かないことの静的検証を足す（例: `heldWeaponKey` が wanderer で null を返す分岐を持つ） |
| R-4 (important) | `src/audio/audio.js:933-934`（`playBgm`）, `:890-892`（`startBufferBgm`） | 場所の移動のフェードを 0.6 秒にしたことで、移動の時点で既にフェード中だった音源（戦闘の始めに下げている場所の曲・戦闘の曲・酒場の変奏のクロスフェード 2 秒の途中）が、新しい曲と同時に 0.6〜1 秒残る。`startBufferBgm` も、フェード中の音源をもう短く切らなくなった。さらに古い手続き生成のエンジンも 0.6 秒フェードしつつ鳴る（台帳にも `bgmDebugInfo` にも数えられない）。**再現**: duskvillage で戦闘が始まって 0.3 秒後に mansion へ移ると、バッファの音源 2 本（下げている場所の曲 + 戦闘の曲）と新しい手続き生成 1 本で、3 本が同時に鳴る（`bgmDebugInfo().total` = 4）。DEC-053 の「同時に鳴る BGM の数（フェード中の 2 つまで）は守る」と、Human が挙げた「同時発音は最大 2」に反する | 場所の移動では、今聞こえている 1 本（`bgmCurrent`、または手続き生成のエンジン）だけを 0.6 秒で消す。既にフェード中の音源は `BGM_STOP_FADE` で消す。または新しい曲を鳴らし始める時点で、0.6 秒の 1 本以外を切る。DEC-053 の主張を守る | music-cue-playback に「戦闘を始めた直後・クロスフェード中に場所を移る」ケースを足し、新しい曲を始めた時点で減衰中でない / フェード中の音源が合計 2 本以下であることを確かめる |
| R-5 (nit) | `src/legacy/parts/02-world-common.js:489-493`, `src/audio/audio.js:1060` | 場所を移るたびに `releaseMusicCues()` が battle（全ての場所で共通）を捨て、すぐに `preloadMusicCue('battle')` で fetch とデコードをやり直す（30 秒の MP3。iPhone で毎回の移動に CPU と GC の負荷がかかる） | 次の場所でも使う URL は残し、それ以外だけを捨てる | — |
| R-6 (nit) | `.ai/decisions/DEC-053-music-audio-rebuild.md` Consequences | 最大メモリを「場所 + p1 + p2 ≈ 57 MB」としているが、`keepOnlyBgmBuffer` は `cuePreloaded`（battle）も残すので、ボスのフェーズの切り替え中は battle（約 11 MB）も加わり約 68 MB になる | 見積もりを直す（または、ボス戦の間は battle を手放す） | — |
| R-7 (nit) | `src/audio/audio.js:1013-1023`（`stopBgm`） | (a) `cuePreloaded.clear()` するが、デコード済みの戦闘 / ボスの曲を `bgmBufferCache` から消さないので、タイトルの間も 11〜29 MB を抱えたままになる。(b) 場所を移った直後 0.6 秒以内にタイトルへ戻ると、フェード中の古い手続き生成エンジンにはもう参照が無く、0.08 秒ではなく 0.6 秒鳴り続ける（DEC-015 のタイトルの無音とわずかに食い違う） | (a) `releaseMusicCues()` 相当でキャッシュも消す。(b) フェード中のエンジンを覚えておき、stopBgm で即停止する | — |
| R-8 (nit) | `src/legacy/parts/13-update-loop.js:2530` | DEC-053 の 6 は「イベント（会話・**場面カメラ**）の間は今の曲を保つ」だが、`inEvent` は `state.dialogueActive` だけを見ている。会話の無いカットシーン（`cutscene`）の間は、ボスの接近などで曲が切り替わりうる | `inEvent` に `!!cutscene` を含める（またはカットシーンが必ず dialogueActive を立てることを確かめて DEC に書く） | — |

### Risks
- 実機（iPhone）でのメモリと CPU は未測定（DEC-053 / MUSIC-AUDIO-005 の残課題のまま）。手続き生成の場所では、戦闘の曲の間も発振器が音量 0 で動き続ける
- R-1 / R-2 は宵待ちの村（登録曲のある唯一の探索の場所）でだけ起きる。手続き生成の場所は `worldResume.procedural` の経路を通るため影響しない

## Round 2/3

### Review Target
| 項目 | 値 |
| --- | --- |
| Reviewed SHA | `db092da` |
| Diff range | `6b65ae8..db092da`（Round 1 の指摘への修正） |
| Independence | 別 Agent・別コンテキスト（読み取り専用。Round 1 と同じ Reviewer） |

### Result
**CHANGES_REQUIRED**（新しい important が 1 件。R-1〜R-8 はすべて解消）

### 検証
- `npm run build` 成功
- `node --test` music-cue-playback / weapon-sfx / tavern-bgm / music-state: 34/34 pass（Implementer の報告では unit 全体が 2575 pass / 0 fail / 1 skip）
- Round 1 の再現（R-1 / R-2 / R-4）を、テストのハーネスを写した作業用スクリプトで再実行し、修正後は起きないことを確認した

### Round 1 の指摘の確認
| # | 結果 | 根拠 |
| --- | --- | --- |
| R-1 | 解消 | `returnToWorld` は `worldResume` が無ければ何もしない。保留中の戦闘の曲の読み込みは `cueToken` で捨てられる。回帰テストあり |
| R-2 | 解消（ただし N-1 を参照） | `worldTrack` が読み込み中の URL を持つ。`duckWorld` は戻る先をそこから取る。遅れて読めた場所の曲は、`worldResume` がある間は鳴らさず `worldResume.clock` だけを用意する。場所の曲が失敗した場合は、手続き生成を音量 0 で始めて `worldResume.procedural = true`。戦闘の間に場所の曲が読めてから戻るケースは、正しい位置から 1 本だけ上がることを確認した |
| R-3 | 解消 | `heldWeaponKey()` は `rigKeyOf(...) === 'wanderer'` で null を返す。静的テストあり |
| R-4 | 解消 | `playBgm` は聞こえている曲（`bgmCurrent`）だけを 0.6 秒で消し、他は 0.08 秒で切る。`startBufferBgm` はフェード中の音源を 1 本（`fadeEnd` が最も遅いもの）だけ残す。フェード中の手続き生成は `fadingProcedural` で追跡し、次の `playBgm` と `stopBgm` で止める |
| R-5 | 解消 | `releaseMusicCues` は集合を空にし、microtask で消す。同じ同期処理（`buildWorld`）の `preloadMusicCue` が登録し直した URL と、今の曲 / 場所の曲は残す。消すのは `BGM_CUES` の URL だけ（場所の曲のキャッシュには触れない） |
| R-6 | 解消 | DEC-053 の見積もりを約 68 MB に訂正 |
| R-7 | 解消 | `stopBgm` で先読みしたバッファを消し、`stopProceduralFading()` で即停止する |
| R-8 | 解消 | `inEvent: !!state.dialogueActive \|\| !!cutscene`（`cutscene` は 02-world-common.js:1404 の連結スコープの `let`）。DEC-053 の 6 も合わせて更新 |

`tests/production-build.spec.js` の変更（公開物の `dist/audio/bgm/` の一覧に Studio の書き出しを加え、200 で読めることを足した）は、DEC-053 の Supersedes に理由がある。記録の無い音源を公開物に入れない、という主張は残っている。

### 新しい指摘

| # | ファイル / 箇所 | 問題（根拠） | 期待する状態 | 確認方法 |
| --- | --- | --- | --- | --- |
| N-1 (important) | `src/audio/audio.js:956`（`playBgm` の読み込み完了）, `:1159-1161`（`returnToWorld` の読み込み完了） | 場所の曲がまだ読み込み中に**戦闘が始まり、さらに探索へ戻る**と、両方の完了処理が同じ読み込み（同じ Promise）を待つ。`playBgm` の `.then` が先に登録されているので先に走り、その時点で `worldResume` は null なので `startBufferBgm` で場所の曲を始める。続いて `returnToWorld` の `.then` も（`token === cueToken`、`musicCue === 'explore'` なので）**もう 1 本**場所の曲を始め、`bgmCurrent` を上書きする。最初の 1 本は `bgmCurrent` から外れたまま全音量で鳴り続け（2 本が重なり約 +6 dB）、次の場所の移動か `setBgmVolume` まで残る。同時に鳴る数の上限（2）にも数えられない。**再現**: explore-dusk の fetch を 60 ms 遅らせ、`playBgm('duskvillage'); setMusicCue('battle')` → 戦闘の曲を始める → `setMusicCue('explore')` → 読み込みが終わると、減衰中でない場所の曲が 2 本になる（`bgmDebugInfo().voices` = 3）。条件は、場所の曲の読み込みが「戦闘 + 静かな 4 秒」より長くかかること。遅い回線で初めて入ったときに起こりうる | 場所の曲を始めるのは、どちらか 1 つの完了処理だけにする。例: `returnToWorld` の `.then` で `if(bgmCurrent && bgmCurrent.url === w.url) return;` とする。または `playBgm` の完了時に「戻りの処理が既に引き受けた」ことを示す印（例: `worldResume` を破棄する代わりに `worldTrack.pendingReturn` を立てる）を見て、`startBufferBgm` を飛ばす | music-cue-playback に上の再現を足す。読み込みの後、減衰中でない場所の曲が 1 本だけであること |
| N-2 (nit) | `src/audio/audio.js:937`（`playBgm` の `stopProceduralFading()`） | 0.6 秒以内に場所を 2 回移ると、1 回目でフェード中だった手続き生成のエンジンは `stop()` で即座に（ランプなしで）止まる。音量が残っていれば小さなクリックになりうる。上限 2 を守るためには妥当な選択 | 任意: 即停止の代わりに `BGM_STOP_FADE` のランプをかけてから止める | — |

### Risks
- Round 1 と同じ: iPhone 実機のメモリと CPU は未測定（MUSIC-AUDIO-005 の残課題）
- N-1 は宵待ちの村（登録曲のある探索の場所）と遅い読み込みが重なったときだけ起きる。修正は 1〜2 行

## Round 3/3

### Review Target
| 項目 | 値 |
| --- | --- |
| Reviewed SHA | `dac2cbc` |
| Diff range | `db092da..dac2cbc`（Round 2 の N-1 / N-2 の修正） |
| Independence | 別 Agent・別コンテキスト（読み取り専用） |

### Result
**PASS**

### 確認
| # | 結果 | 根拠 |
| --- | --- | --- |
| N-1 | 解消 | `returnToWorld` の `.then` は、`bgmCurrent.url === w.url`（`playBgm` の完了処理が先に場所の曲を始めていた）なら何もしない。Round 2 の再現（fetch を 60 ms 遅らせ、戦闘 → 探索 → 読み込み完了）を再実行すると、減衰中でない場所の曲は 1 本、`bgmDebugInfo().total` = 2（場所の曲 + 下がっていく戦闘の曲）。戦闘中に読めてから戻るケース（D2）は 1 本で、位置も正しい。このガードは、`returnToWorld` が全音源を消して `bgmCurrent = null` にした後、場所の曲を始められるのが `startBufferBgm` だけであるため、誤って飛ばすことはない。回帰テストあり |
| N-2 | 解消 | `stopProceduralFading` は `fade(0, 0.08)` の後、0.1 秒後に `stop()` する。エンジンの `stop()` は二重に呼ばれても安全（どの停止も try で包まれていて、`stopped` は既に true）。タイトルの無音（0.08 秒）は保たれる |

- `npm run build` 成功。`node --test` music-cue-playback / weapon-sfx / tavern-bgm / music-state: 35/35 pass（Implementer の報告では unit 全体が 2576 pass / 0 fail）
- 新しい問題は無い。R-1〜R-8 と N-1 / N-2 はすべて解消

### 推奨事項（Required ではない）
- `tests/studio.spec.js`（E2E）と、BGM を通るほかの E2E は、PR の前に Orchestrator / Tester が実行する（Reviewer の環境では未実行）
- iPhone 実機のメモリ（ピーク約 68 MB の見積もり）と CPU の測定は MUSIC-AUDIO-005 の残課題のまま
