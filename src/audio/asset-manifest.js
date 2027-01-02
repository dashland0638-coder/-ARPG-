// Single place to register real audio files. Every entry is optional -
// leave a value null/absent and that cue keeps using what it already has
// (WebAudio synthesis for SFX, procedural-bgm.js for BGM). A missing or
// failing file falls back the same way, so it's always safe to add an entry
// before the file actually exists at that path.
//
// Where to put the files: public/audio/bgm/ and public/audio/sfx/ - Vite
// copies public/ verbatim, so a file at public/audio/bgm/tavern-6-complete.mp3 is
// served at /audio/bgm/tavern-6-complete.mp3. Write every entry below as that
// site-root-relative path, starting with '/' - audio.js's
// resolveAssetUrl() prepends GitHub Pages' /<repo>/ base itself before
// fetching, the same way the manifest.webmanifest icons/start_url do.
// Getting this wrong is a silent 404 in production only (dev serves from
// '/', so it looks fine locally) - see ARCHITECTURE.md.

// world/scenario key (matches buildWorld()'s `key` and SCENARIO_DEFS) -> track URL
export const BGM_TRACKS = {
  // 酒場 BGM(作曲アプリ v5.70.0・サンプル音源。MUSIC-BGM-TAVERN-001/002)。既定は完成版。
  // 第一章の間は BGM_VARIANTS.tavern の加入段階の版を鳴らす(core/tavern-bgm.js が段階を決める)。
  // 書き出し: tools/music-composer/scripts/render-bgm.mjs、元データとループ点: tools/music-composer/exports/tavern-stages.json
  tavern: '/audio/bgm/tavern-6-complete.mp3',
  /* 森の洋館(森・洋館・地下)の探索曲。Studio の「一拍足りない円舞曲」(G 短調、80 BPM、11 拍 × 8、66 秒。
     DEC-087、2026-12-28 に試聴で承認)。書き出しの手順は duskvillage と同じ */
  mansion: '/audio/bgm/explore-manor.mp3',
  /* 狂いの時計塔(どの階も)の探索曲。Studio の「言いかけの螺旋」(D 短調、96 BPM、24 小節、60 秒。DEC-108) */
  clocktower: '/audio/bgm/explore-tower.mp3',
  conservatory: null,
  temple: null,
  /* 幽霊船(甲板・船内のどこも)の探索曲。Studio の「数の合わない舟歌」(A 短調、8 分の 6、24 小節、60 秒。DEC-101) */
  ghostship: '/audio/bgm/explore-ship.mp3',
  waterway: null,
  /* 宵待ちの村(第一章 ②)の探索曲。BGM Composer Studio の試作「黄昏の小径」(D ドリア、64 BPM、60 秒)。
     環境音(風・木の葉・遠くの鳥)と低いドローンが主体で、旋律は時々だけ(MUSIC-AUDIO-REBUILD-001)。
     書き出し: tools/music-composer/scripts/render-studio.mjs、元データ: tools/music-composer/studio/songs.js、
     ループ点・音量: tools/music-composer/exports/studio-bgm.json。他の場所は手続き生成の BGM のまま */
  duskvillage: '/audio/bgm/explore-dusk.mp3',
  /* 道(どのエリアも)の探索曲。Studio の「半拍遅れの足音」(D ミクソリディア、90 BPM、24 小節、64 秒。DEC-090、2026-12-29 に試聴で承認) */
  road2: '/audio/bgm/explore-road.mp3',
};

/* Per-track playback options (optional; a track without an entry loops the
   whole file). A registered track is decoded and looped on the WebAudio graph
   (audio.js), so the loop can skip the file's lead-in/tail exactly:
     loopStart / loopEnd  seconds within the file. render-bgm.mjs writes one
                          period of the loop plus 1 s of the same music before
                          and after. audio.js copies exactly one period out of
                          the decoded file into its own buffer (blending the
                          first 30 ms with the music that follows loopEnd, so
                          the wrap-around is continuous) and loops that whole
                          buffer - no loopStart/loopEnd on the node. An MP3
                          encoder delay a decoder leaves in only shifts which
                          period is copied. Copy them from the export's .json.
                          Every variant of a track shares the same loop points.
     gain                 playback trim (linear, applied under the BGM volume
                          setting). The export is peak-normalised for MP3
                          quality; this sets how loud it sits in the game. */
export const BGM_TRACK_OPTIONS = {
  // tools/music-composer/exports/tavern-stages.json の loop.start / loop.end(6 段階で共通)。
  // gain 0.5(-6 dB): 完成版の書き出しは -14 LUFS。音量「中」(0.4)で約 -28 LUFS。全段階に同じ倍率なので、
  // 楽器が増えるほど大きくなるアプリの聞こえ方はそのまま
  tavern: { loopStart: 1, loopEnd: 48.766667, gain: 0.5 },
  // exports/studio-bgm.json の loop / gameGain(探索は環境音が主役なので、酒場より一段小さく: 目安 -24 LUFS)
  duskvillage: { loopStart: 1, loopEnd: 61, gain: 0.309 },
  mansion: { loopStart: 1, loopEnd: 67, gain: 0.363 },
  road2: { loopStart: 1, loopEnd: 65, gain: 0.309 },
  ghostship: { loopStart: 1, loopEnd: 61, gain: 0.398 },
  clocktower: { loopStart: 1, loopEnd: 61, gain: 0.457 },
};

/* 戦闘・ボスの曲(MUSIC-AUDIO-REBUILD-001)。場所によらず共通で、ゲームの状態(core/music-state.js)が
   setMusicCue(cue, variant) で選ぶ。読めないときは場所の曲のまま(手続き生成なら戦闘の強弱が効く)。
     battle: 通常戦闘「三つ足の剣」(E エオリア、128 BPM、60 秒)。variants は p1 = 間合いを計る間、p2 = 斬り合う間(DEC-109)
     boss:   ボス戦「黒鐘の主」(C 短調、120 BPM、48 秒)。variants はボスのフェーズ(p2 = フェーズ 2 以降)。
             専用の曲を持つボスは 'boss-…'(どのボスがどの曲かは core/music-state.js の BOSS_CUES。DEC-110)
             boss-lord: 館の主「主の円舞」(G 短調、165 BPM、48 秒)。p2 = 影が増えてから
             boss-echo: 村の残響「だれもいない帰り道」(ヘ長調とニ短調のあいだ、96 BPM、60 秒)。p2 = 第 2 段から(DEC-111)
             boss-captain: 幽霊船の船長「水に映る歌」(D ドリア、8 分の 12、50.4 秒)。p2 = 水夫が現れてから(DEC-113)
             boss-warden: 止刻の残響「七時十三分の拍」(D 短調、144 BPM、53.3 秒)。p2 = 第 2 段から(DEC-114)
             同じテンポ・同じ長さ・同じループ点なので、フェーズが変わると同じ位置からクロスフェードする */
export const BGM_CUES = {
  battle: {
    url: '/audio/bgm/battle-p1.mp3',
    variants: { p1: '/audio/bgm/battle-p1.mp3', p2: '/audio/bgm/battle-p2.mp3' },
  },
  boss: {
    url: '/audio/bgm/boss-p1.mp3',
    variants: { p1: '/audio/bgm/boss-p1.mp3', p2: '/audio/bgm/boss-p2.mp3' },
  },
  'boss-lord': {
    url: '/audio/bgm/boss-lord-p1.mp3',
    variants: { p1: '/audio/bgm/boss-lord-p1.mp3', p2: '/audio/bgm/boss-lord-p2.mp3' },
  },
  'boss-echo': {
    url: '/audio/bgm/boss-echo-p1.mp3',
    variants: { p1: '/audio/bgm/boss-echo-p1.mp3', p2: '/audio/bgm/boss-echo-p2.mp3' },
  },
  'boss-captain': {
    url: '/audio/bgm/boss-captain-p1.mp3',
    variants: { p1: '/audio/bgm/boss-captain-p1.mp3', p2: '/audio/bgm/boss-captain-p2.mp3' },
  },
  'boss-warden': {
    url: '/audio/bgm/boss-warden-p1.mp3',
    variants: { p1: '/audio/bgm/boss-warden-p1.mp3', p2: '/audio/bgm/boss-warden-p2.mp3' },
  },
};
// exports/studio-bgm.json の loop / gameGain(全フェーズで共通)
export const BGM_CUE_OPTIONS = {
  battle: { loopStart: 1, loopEnd: 61, gain: 0.417 },
  boss: { loopStart: 1, loopEnd: 49, gain: 0.525 },
  'boss-captain': { loopStart: 1, loopEnd: 51.4, gain: 0.484 },
  'boss-echo': { loopStart: 1, loopEnd: 61, gain: 0.495 },
  'boss-warden': { loopStart: 1, loopEnd: 54.333333, gain: 0.589 },
  'boss-lord': { loopStart: 1, loopEnd: 49, gain: 0.479 },
};

/* Alternative versions of one world's track (optional). playBgm(key, variant)
   / setBgmVariant(key, variant) pick one; switching variants while the world
   is playing crossfades at the same position in the loop (the variants are
   the same piece with different instruments, sharing tempo and loop points).
   An unknown/missing variant plays BGM_TRACKS[key]. */
export const BGM_VARIANTS = {
  // 酒場 BGM の加入段階(作曲アプリの TAVERN_STAGE_POLICY と同じ名前・同じ順)
  tavern: {
    swordsman: '/audio/bgm/tavern-1-swordsman.mp3',
    mage:      '/audio/bgm/tavern-2-mage.mp3',
    archer:    '/audio/bgm/tavern-3-archer.mp3',
    thief:     '/audio/bgm/tavern-4-thief.mp3',
    shadow:    '/audio/bgm/tavern-5-shadow.mp3',
    complete:  '/audio/bgm/tavern-6-complete.mp3',
  },
};

// sfx() cue name (matches the keys of the SFX table in audio.js) -> file URL.
// Only cues you actually want to override need an entry here.
export const SFX_FILES = {
  // hit: '/audio/sfx/hit.mp3',
};
