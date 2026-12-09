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
