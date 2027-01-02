// SFX synthesis (oscillators + a shared noise buffer) plus BGM playback.
// Real audio files are optional everywhere here: register one in
// asset-manifest.js and it's used automatically; leave it unregistered (or
// let the fetch fail) and the existing synthesis (SFX) / procedural BGM takes over with
// no code changes elsewhere. Touches game state through state.sfxVolume
// and state.bgmVolume only.
import { state } from '../core/state.js';
import { BGM_TRACKS, BGM_TRACK_OPTIONS, BGM_VARIANTS, BGM_CUES, BGM_CUE_OPTIONS, SFX_FILES } from './asset-manifest.js';
import { startProceduralBgm } from './procedural-bgm.js';
import { weaponSwingCue, swingSfxLead } from '../core/weapon-sfx.js';
import { playGreatsword, cutCue, hitStackGain, HIT_STACK_SEC } from './greatsword.js';
import { placeSound } from '../core/sound-space.js';
import { createMix, duckForTalk, duckForHit, placedInput, isHeavyCue, UI_CUES } from './mix-bus.js';

  // asset-manifest.js entries are written as site-root-relative paths
  // ('/audio/bgm/tavern-6-complete.mp3'), but GitHub Pages serves this app from a
  // /<repo>/ subpath in production - plain strings never go through Vite's
  // HTML asset rewriting the way <link>/<script> tags do, so without this
  // they'd 404 under that base exactly like the manifest.webmanifest
  // start_url bug did. import.meta.env.BASE_URL is Vite's own '/' (dev) or
  // '/<repo>/' (build) value; every asset-manifest URL is resolved through
  // this before it's fetched or handed to an <audio> element.
  function resolveAssetUrl(assetPath){
    if(!assetPath) return assetPath;
    // (import.meta.env is Vite's; plain Node - the unit tests - has none and gets '/')
    const base = ((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
    return base + assetPath;
  }

  /* =========================================================
     SOUND - synthesised by default, sampled where a file is registered.
     Every cue below is built from oscillators and a noise buffer at
     runtime, which costs a few hundred bytes and needs nothing to load -
     that's still what plays until/unless a real recording is registered
     for it in asset-manifest.js. Browsers refuse to start audio before a
     gesture, so the context is created lazily on the first input and
     simply stays silent until then.
  ========================================================= */
  let audioCtx = null, mix = null, masterGain = null, noiseBuffer = null;
  /* ?dev=1 の診断用の数(CHARACTER-VIS-002 T-2R-1 追加調査)。個人の情報は持たない */
  const audioDiag = { ctxCreated:0, playCalls:0, stopCalls:0, last:'-' };
  function noteAudio(what){ audioDiag.last = what; }

  /* 経路の全体は mix-bus.js(BGM・SE・環境・UI の 4 系統と、全体のリミッター)。
     ---- 3つのレイヤー -------------------------------------------------
       BGM     感情とエリアの雰囲気。登録曲は AudioBufferSource → 曲ごとの GainNode、
               未登録(または読めない)なら procedural-bgm.js。どちらも mix.bgm へ繋ぐ
               (masterGain は通らない)。WebAudio が無いときだけ <audio>
       環境音   場所の存在感。ambientGain を通す。SFXより一段低い
       SFX     プレイヤーの操作と戦闘。mix.fx → masterGain。UI の音だけ mix.ui を通る
     環境音を masterGain の子にしてあるので、SFX音量の設定・セーブ構造は
     一切変わらない ―― 変わるのは「戦闘音に対して環境音がどれだけ引くか」
     という比率だけで、それはこの定数1つで決まる。 */
  let ambientGain = null;
  /* 環境音がSFXに対してどれだけ引くか。これ1つが「レイヤーの関係」で、
     個々の音量はキュー側が持つ。0.7 だと風のひと吹き(ピーク0.055)が
     足音のおよそ半分 ―― 立ち止まれば聞こえ、戦闘中は埋もれる、という
     狙いの位置。ここを上げるほど環境音が前に出る。 */
  const AMBIENT_MIX = 0.7;

  /* tone()/noise() の出力先。既定は SFX レイヤーで、ambient() が鳴らして
     いる間だけ環境音レイヤーへ差し替える(同期呼び出しなので取り違えない) */
  let sfxDest = null;
  function dest(){ return sfxDest || (mix && mix.fx); }
  /* 聞き手(自キャラの位置と画面の右の向き)。13-update-loop.js が毎フレーム入れる */
  let ear = null;
  function setSfxEar(x, y, z, rx, rz){ ear = ear || {}; ear.x = x; ear.y = y; ear.z = z; ear.rx = rx; ear.rz = rz; }
  /* この間の sfx() は、場所を渡さなければここから鳴る。時計塔の敵の AI は中身を変えない決まりなので、呼ぶ側で包む */
  let sfxHere = null;
  function setSfxHere(at){ sfxHere = at || null; }
  // 会話の間だけ BGM を下げる
  function setBgmTalkDuck(on){ if(mix) duckForTalk(audioCtx, mix, on); }

  function initAudio(){
    if(audioCtx) return audioCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    audioCtx = new AC();
    audioDiag.ctxCreated++;
    mix = createMix(audioCtx, state.sfxVolume != null ? state.sfxVolume : 0.5, AMBIENT_MIX);
    masterGain = mix.sfx;
    ambientGain = mix.amb;
    // one second of white noise, reused by every percussive cue
    const len = audioCtx.sampleRate;
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for(let i=0;i<len;i++) data[i] = Math.random()*2 - 1;
    // kick off loading any registered SFX recordings now that decoding is
    // possible - each one silently keeps using synthesis if this never
    // resolves (wrong path, 404, unsupported format, ...)
    Object.keys(SFX_FILES).forEach(name=>{
      const url = SFX_FILES[name];
      if(url) loadSfxFile(name, resolveAssetUrl(url));
    });
    return audioCtx;
  }
  function resumeAudio(reason){
    const ctx = initAudio();
    if(reason) noteAudio('resume:' + reason);
    // iOS Safari: a context the OS paused (call, another app's audio, backgrounding) reports 'interrupted'
    if(ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) ctx.resume().catch(()=>{});
    // autoplay is blocked until a real user gesture - this is the first
    // one, so retry any BGM that was asked for before it was allowed.
    // (Only the <audio> fallback needs this: a WebAudio track scheduled on
    // the suspended context simply starts when the context resumes above.)
    if(pendingBgmEl) pendingBgmEl.play().catch(()=>{});
  }
  /* suspendAudio() (CHARACTER-VIS-002 T-2R-1 / DEC-038 H-3): the page went to the background
     (visibilitychange hidden / pagehide). Pauses the whole context - BGM, ambience and SFX - and the
     <audio> fallback, so a backgrounded tab or home-screen app never keeps playing under another copy
     of the game (iOS Safari keeps a hidden page's AudioContext running). Nothing is stopped or
     forgotten: resumeAudio() continues the same song at the same place. The caller decides whether to
     resume (only once the game has started: the title screen stays silent, DEC-015). */
  function suspendAudio(reason){
    noteAudio('suspend:' + (reason || '-'));
    /* 止めている間はフェードが進まない(音の時計が止まる)ので、フェード中の古い音源はここで切る。戻ったときに
       古い段が一瞬重ならないように(裏のタブでは setTimeout も間引かれる) */
    for(const v of [...bgmVoices]) if(v !== bgmCurrent) killVoice(v, 0);
    /* 'running' だけでなく、resume() の途中(state はまだ 'suspended')や iOS の 'interrupted'(OS が自動で再開する
       ことがある)でも suspend を送る。WebAudio は呼ばれた順に適用するので、resume → suspend は suspended で終わる
       (T-2R-1 Review M-1: 戻ってすぐ裏に回ると、resume の途中で suspend が飛ばされて裏で鳴り続けていた) */
    if(audioCtx && audioCtx.state !== 'closed') audioCtx.suspend().catch(()=>{});
    if(bgmEl && !bgmEl.paused){ bgmEl.pause(); pendingBgmEl = bgmEl; }   // resumeAudio() plays it again
  }
  function setSfxVolume(v){
    state.sfxVolume = v;
    if(masterGain) masterGain.gain.value = v;
  }

  // いま鳴らしている SE 全体に掛ける大きさ(命中が重なった時だけ 1 未満)
  let cueGain = 1, hitTimes = [];
  function greatsword(name, lead = swingSfxLead(name)){
    if(!audioCtx || !state.sfxVolume || !noiseBuffer) return;
    playGreatsword(audioCtx, noiseBuffer, dest(), name, {lead, gain:cueGain});
  }

  // a pitched blip: type, start hz, end hz, duration, peak gain
  function tone(type, f0, f1, dur, peak, delay){
    const ctx = audioCtx; if(!ctx || !state.sfxVolume) return;
    const t = ctx.currentTime + (delay||0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if(f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1,f1), t+dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak*cueGain, t + dur*0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(dest());
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  // a filtered noise burst: the body of every impact
  function noise(dur, peak, f0, f1, q, delay){
    const ctx = audioCtx; if(!ctx || !state.sfxVolume || !noiseBuffer) return;
    const t = ctx.currentTime + (delay||0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass'; flt.Q.value = q || 1.2;
    flt.frequency.setValueAtTime(f0, t);
    if(f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(40,f1), t+dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak*cueGain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(dest());
    src.start(t); src.stop(t + dur + 0.02);
  }

  /* 大剣の斬撃に掛けるごく浅いゆらぎ。同じ振りが毎回まったく同じだと
     連撃が機械的に聞こえるが、重量感が変わるほど動かしてもいけない。
     上へ跳ねる幅を +4% に抑えてあるのは、高い側へ寄るほど下記の
     「鳥の鳴き声」問題へ逆戻りするため。 */
  function gsVary(){ return 0.96 + Math.random()*0.08; }

  /* 足音の共通引数。ゆらぎは周波数 ±4% / 音量 ±12% までで、
     「同じ靴で歩いているが完全に同じ音ではない」程度に留める。
     run(0〜1)は歩き→全力疾走で、速いほど強く踏む */
  function footArgs(o){
    o = o || {};
    const run = Math.max(0, Math.min(1, o.run || 0));
    return { v: 0.96 + Math.random()*0.08,
             r: (0.78 + 0.42*run) * (0.94 + Math.random()*0.12) };
  }

  /* 素材別の被弾/撃破音。dealDamageToEnemy()/finishEnemyDeath()
     (07-ai-combat.js)が敵のtheme/bossキーから割り出したmaterialを
     渡してくる - 石を殴って肉打撃音、のような見た目と音のちぐはぐを
     防ぐための分岐。未対応/不明なmaterial(既定のflesh)は元からあった
     単一の打撃音のまま。 */
  /* 武器の当たり方の薄い層(GXR-004-5)。材質の音に重ねる: 斬る = 刃が抜ける / 叩き割る = 低い圧 / 突く = 短い芯 / 魔力 = 響き */
  function hitByTouch(touch, big, blow){
    const k = big ? 1.3 : 1;
    if(touch === 'cleave'){ greatsword(cutCue(blow), 0); return; }   // 大剣: 通常・決め・崩しで別の音
    if(touch === 'slash') noise(0.07*k, 0.055*k, 3400, 1300, 1.4, 0.008);
    else if(touch === 'crush'){ tone('sine', 92, 44, 0.16*k, 0.11*k); noise(0.09*k, 0.06*k, 420, 140, 0.7, 0.006); }
    else if(touch === 'pierce'){ noise(0.028, 0.08*k, 2300, 1500, 2.0); tone('triangle', 310, 150, 0.06*k, 0.06*k, 0.004); }
    else if(touch === 'magic') tone('sine', 660, 330, 0.18*k, 0.04*k, 0.01);
  }
  function hitByMaterial(material, p, big){
    if(material === 'stone'){
      if(big){ noise(0.16, 0.42, 2600, 600, 2.4); tone('square', 200, 90, 0.22, 0.22); }
      else   { noise(0.08, 0.32*p, 3400, 1200, 3.0); tone('square', 300*p, 150, 0.10, 0.14); }
    } else if(material === 'metal'){
      if(big){ noise(0.09, 0.34, 3400, 1400, 3.2); tone('triangle', 1400, 700, 0.34, 0.20); tone('triangle', 2100, 1050, 0.26, 0.12, 0.02); }
      else   { noise(0.06, 0.28*p, 4200, 2000, 4.0); tone('triangle', 1800, 900, 0.24, 0.14); }
    } else if(material === 'ghost'){
      if(big){ noise(0.28, 0.24, 900, 1800, 0.7); tone('sine', 350, 120, 0.4, 0.16); }
      else   { noise(0.18, 0.18*p, 1200, 2400, 0.8); tone('sine', 500, 200, 0.3, 0.12); }
    } else if(material === 'plant'){
      if(big){ noise(0.22, 0.34, 500, 1200, 0.9); tone('sine', 140, 70, 0.28, 0.22); }
      else   { noise(0.14, 0.26*p, 600, 1400, 1.0); tone('sine', 180, 90, 0.18, 0.16); }
    } else if(material === 'wet'){
      if(big){ noise(0.20, 0.36, 700, 1800, 1.0); tone('sine', 110, 50, 0.3, 0.24); }
      else   { noise(0.12, 0.28*p, 900, 2200, 1.2); tone('sine', 150, 70, 0.2, 0.18); }
    } else if(material === 'shell'){
      if(big){ noise(0.14, 0.40, 1400, 700, 2.8); tone('triangle', 500, 250, 0.2, 0.24); }
      else   { noise(0.07, 0.30*p, 1800, 900, 3.5); tone('triangle', 700, 350, 0.12, 0.18); }
    } else {
      // flesh (既定): 元からあった打撃音そのまま
      if(big){ noise(0.20, 0.38, 1500, 300, 1.0); tone('sine', 120, 42, 0.32, 0.34); }
      else   { noise(0.10, 0.30, 2600, 700, 1.4); tone('triangle', 190*p, 60, 0.16, 0.22); }
    }
  }
  function deathByMaterial(material){
    if(material === 'stone'){
      noise(0.5, 0.30, 1200, 150, 0.9);        // 崩れ落ちる
      noise(0.15, 0.20, 3000, 800, 2.0, 0.05); // 砕けた破片
    } else if(material === 'metal'){
      tone('sawtooth', 400, 60, 0.4, 0.2);     // 動力が落ちる音程の下降
      noise(0.3, 0.25, 2000, 300, 1.5);
      tone('sine', 600, 80, 0.5, 0.18, 0.05);
    } else if(material === 'ghost'){
      tone('sine', 700, 150, 0.9, 0.18);       // 尾を引く嘆き
      noise(0.6, 0.14, 800, 1600, 0.6, 0.05);
    } else if(material === 'plant'){
      noise(0.4, 0.22, 400, 900, 0.7);         // しおれる
      tone('sine', 160, 50, 0.5, 0.14);
    } else if(material === 'wet'){
      noise(0.45, 0.26, 600, 1500, 0.8);
      tone('sawtooth', 200, 60, 0.35, 0.14);
    } else if(material === 'shell'){
      noise(0.35, 0.28, 1600, 300, 1.5);       // 甲羅が割れる
      tone('triangle', 400, 150, 0.3, 0.16);
    } else {
      // flesh (既定): 元からあった撃破音そのまま
      noise(0.30, 0.20, 900, 160, 0.8);
      tone('sawtooth', 260, 70, 0.34, 0.16);
    }
  }

  const SFX = {
    // Every attack used to fire the same generic whoosh. A greatsword, a
    // knife, a staff and a bowstring have almost nothing in common
    // acoustically, and neither does a light cut and an overhead split.
    swing(){ noise(0.16, 0.16, 1800, 500, 0.9); },          // kept as the fallback
    slashLight(){                                            // knife: fast, thin, dry
      noise(0.11, 0.15, 3200, 1400, 1.6);
      tone('triangle', 1500, 2400, 0.05, 0.05);
    },
    slashHeavy(){
      /* 刀・重い敵の斬撃(MUSIC-AUDIO-REBUILD-001 で作り直し)。
         旧版は「鳥の鳴き声のよう」だった: 5.6kHz→2.4kHz を Q5 の狭い帯域で滑らせたノイズと、
         2.1kHz→1.5kHz / 3.15kHz→2.3kHz の三角波 2 本 ―― 高い音程が滑り落ちる音を 3 本重ねていた
         (大剣は gsSwing1〜3 で先に直していたが、こちらは刀・処刑・敵の攻撃で鳴り続けていた)。
         こちらは音程を持たせない: 帯域の広い(Q 1 前後の)ノイズで鋼が通る「ザッ」を作り、
         重さは低い胴で出す。高域の三角波と、狭い帯域の高域グリッサンドは 1 本も使わない */
      const v = gsVary();
      noise(0.085, 0.26, 3000*v, 1150*v, 1.1);               // 鋼が通る(広い帯域・音程なし)
      noise(0.16, 0.15, 1300*v, 420*v, 0.8, 0.015);          // 振り抜けの空気
      noise(0.03, 0.06, 4300*v, 3700*v, 0.9, 0.004);         // 刃先のざらつき(ごく短く、ほぼ平ら)
      tone('sine', 150*v, 88*v, 0.17, 0.10, 0.02);           // 胴
    },
    slashOverhead(){                                         // the split, then the floor
      noise(0.16, 0.16, 700, 300, 0.7);                      // the heave
      SFX.slashHeavy();
      SFX.groundBurst(0.17);
    },
    groundBurst(delay){
      /* Earth breaking: a hard crack, a low body, and debris settling. Used
         by the warrior's ground split and by the archer's bomb, so the two
         land as the same event rather than as two unrelated noises. */
      const d = delay || 0;
      noise(0.05, 0.42, 3800, 1200, 2.0, d);                 // the crack
      tone('sine', 150, 42, 0.46, 0.34, d + 0.005);          // the thump
      tone('sawtooth', 90, 34, 0.38, 0.16, d + 0.01);        // and its grit
      noise(0.55, 0.22, 1400, 180, 0.6, d + 0.03);           // the collapse
      noise(0.70, 0.10, 900, 3000, 1.1, d + 0.12);           // debris raining down
    },
    /* 3 段と崩しの振り(GXR-008-4)。層の中身は greatsword.js。刃が届く瞬間に芯が来るよう、
       SWING_SFX_LEAD 秒前から風が膨らむ */
    gsSwing1(){ greatsword('gsSwing1'); },
    gsSwing2(){ greatsword('gsSwing2'); },
    gsSwing3(){ greatsword('gsSwing3'); },
    gsBreak(){ greatsword('gsBreak'); },
    /* 武器スキル 'dash'(STEP 3-A.2 以前は攻撃ボタン長押しの溜め技。
       releaseSkill → variant 'dash' → MOVE_SFX.warrior.dash)。
       ここは長く slashDraw ―― 抜刀の音 ―― を
       流用していて、その中身が
         noise(0.09, 0.20, 5200→2600, Q=4.0)   高域の狭いバンドパスの下降
         tone('triangle', 2600→5200)            5.2kHzまで駆け上がる三角波
         tone('triangle', 3400→1200)            その上からの下降
       という、通常攻撃で潰したのと同じ「高域を滑るグリッサンド」の塊
       だった。「ピィィン」「キュイーン」と聞こえていた実体がこれ。

       溜め技は踏み込みながらの一撃なので、通常攻撃の3段とは組み立てを
       変えてある: 溜めていた力が抜ける前置き(グッ……)を置いてから、
       通常のどの段よりも太い低域で振り抜く(ズォン!)。高域の三角波と
       高域の上昇ランプは1本も使わない。
       slashDraw 自体はそのまま残してある ―― 剣士の切り上げ・槍(altBasic)、
       盗賊の切り上げが使っているため。 */
    gsChargeRelease(){
      const v = gsVary();
      // 溜めが解ける気配。低く短い、音程を持たない前置き
      noise(0.13, 0.075, 260*v, 150*v, 0.6);
      // Layer 3: 空気。掃引が長く、下まで落としきる
      noise(0.34, 0.25, 1150*v, 210*v, 0.70, 0.10);
      /* Layer 1/2: 圧と胴。通常の3段より一段太い低域を持たせる。
         ただし合計のピークは命中音(hit=0.20)を越えさせない ―― 振りが
         当たりより前に出ると、当たった手応えが逆に薄くなる */
      noise(0.38, 0.19, 280*v, 88*v, 0.60, 0.11);
      tone('sine', 112*v, 46*v, 0.42, 0.145, 0.115);
      tone('sine', 68*v, 40*v, 0.34, 0.095, 0.125);
      // Layer 4: 金属。ごく短い擦過と、中域の短い鳴りだけ
      noise(0.05, 0.065, 2500*v, 1400*v, 1.2, 0.105);
      tone('sawtooth', 470*v, 270*v, 0.18, 0.032, 0.12);
    },
    // 振り下ろし技(スキル2/必殺技)。フィニッシュの振り抜きに、既存の
    // 地割れ(groundBurst)をそのまま繋いである
    gsOverhead(){
      noise(0.20, 0.13, 420, 240, 0.70);                 // 振りかぶりの溜め
      greatsword('gsSwing3', 0.07);
      SFX.groundBurst(0.30);
    },
    slashDraw(){                                             // iai: steel leaving a scabbard
      noise(0.09, 0.20, 5200, 2600, 4.0);
      tone('triangle', 2600, 5200, 0.10, 0.10);
      tone('triangle', 3400, 1200, 0.22, 0.06, 0.07);
    },
    slashSpin(){                                             // the blade carried all the way round
      noise(0.42, 0.20, 1400, 380, 0.9);
      tone('triangle', 320, 180, 0.40, 0.07, 0.05);
    },
    knifeThrow(){                                            // a whipped release
      noise(0.07, 0.16, 4200, 2000, 3.0);
      tone('square', 1800, 3200, 0.05, 0.04);
    },
    cast(){                                                  // arcane: tonal, no air
      tone('sine', 620, 1180, 0.16, 0.11);
      tone('triangle', 1240, 1860, 0.13, 0.06, 0.03);
    },
    castBig(){
      tone('sine', 180, 90, 0.55, 0.20);
      tone('triangle', 740, 1480, 0.30, 0.11, 0.04);
      noise(0.34, 0.10, 2600, 600, 1.2, 0.06);
    },
    // 詠唱弾の始まり: 魔力が集まって満ちていく、小さく昇る音(MAGE-CAST-001)。放つ音は cast / castBig
    castGather(){ tone('sine', 260, 540, 0.46, 0.055); tone('triangle', 520, 1080, 0.40, 0.022, 0.06); },
    castGatherBig(){ tone('sine', 170, 460, 0.62, 0.065); tone('triangle', 390, 980, 0.54, 0.026, 0.08); },
    castAim(){ tone('sine', 420, 520, 0.28, 0.06); },        // the marker settling
    meteor(){                                                // something arriving from above
      tone('sawtooth', 900, 90, 0.60, 0.18);
      noise(0.55, 0.30, 1800, 180, 0.7, 0.34);
      tone('sine', 70, 40, 0.50, 0.26, 0.36);
    },
    bowDraw(){ noise(0.30, 0.06, 260, 520, 0.8); tone('sawtooth', 90, 130, 0.30, 0.03); },
    bowRelease(){                                            // the string, then the shaft
      tone('triangle', 240, 120, 0.11, 0.16);
      noise(0.13, 0.13, 2600, 900, 2.2, 0.01);
    },
    // 必殺技「引き絞りの一矢」: 弓が軋む → 引き切った合図 → 重い弦と、空気を裂く音(v = 引き具合 0..1)
    bowGreatDraw(){ noise(0.70, 0.07, 180, 620, 0.9); tone('sawtooth', 62, 118, 0.80, 0.045); tone('sine', 210, 330, 0.90, 0.03, 0.10); },
    bowGreatFull(){ tone('sine', 1320, 1320, 0.42, 0.07); tone('sine', 1980, 1980, 0.34, 0.035, 0.03); },
    bowGreatRelease(v){
      const k = 0.5 + 0.5*(v == null ? 1 : v);
      tone('triangle', 190, 62, 0.26, 0.26*k); tone('sine', 84, 36, 0.50*k, 0.30*k, 0.01);
      noise(0.50*k, 0.26*k, 3800, 420, 1.1, 0.01);
    },
    // 鷹の目の鷹: 高く抜ける声 / 羽を畳んで落ちる風と爪 / 印(v = 何体目か。音が 1 段ずつ上がる)
    hawkCall(){ tone('triangle', 2350, 1750, 0.34, 0.07); tone('sawtooth', 2380, 1720, 0.30, 0.018, 0.01); noise(0.26, 0.03, 3600, 2200, 3.0, 0.02); },
    hawkStrike(){ noise(0.16, 0.20, 2400, 380, 1.0); tone('triangle', 150, 62, 0.16, 0.20); noise(0.07, 0.14, 5200, 2600, 2.5, 0.01); },
    hawkMark(v){ const f = 880 * Math.pow(1.122, Math.min(6, (v || 1) - 1)); tone('sine', f, f * 1.5, 0.13, 0.08); },
    bowVolley(){
      tone('triangle', 260, 140, 0.09, 0.12);
      noise(0.10, 0.10, 3000, 1200, 2.4, 0.01);
    },
    // arg is either a plain weight number (existing call sites, and the
    // generic player-impact ones that don't know an enemy's material) or
    // {weight, material} from dealDamageToEnemy() (07-ai-combat.js), which
    // does know what it just hit.
    hit(arg){
      const o = (arg && typeof arg === 'object') ? arg : { weight: arg };
      hitByMaterial(o.material, Math.min(2, o.weight || 1), false);
      hitByTouch(o.touch, false, o.blow);
    },
    bigHit(arg){
      const o = (arg && typeof arg === 'object') ? arg : { weight: arg };
      hitByMaterial(o.material, Math.min(2, o.weight || 1), true);
      hitByTouch(o.touch, true, o.blow);
    },
    /* ---- 足音 --------------------------------------------------------
       材質ごとに「低域・ノイズ感・短さ・硬さ・残響感」を作り分けてある。
       同じ音の音程違いにはしていない ―― 草は柔らかく短く低い、石は硬い
       高域のアタックを持つ、木は空洞の響きを持つ、というように構成音の
       本数と役割そのものが違う。

       引数は {run, v}: run は 0(歩き)〜1(全力疾走)で音量と明るさに効く。
       v は呼び出し側が作る ±4% ほどのゆらぎ ―― 「同じ靴で歩いているが
       完全に同じ音ではない」程度に留めてあり、大きなピッチのランダム化は
       していない(高い側へ跳ねると鳥のような音になるため)。

       音量はどれも戦闘SEより一段低い(ピーク 0.05〜0.13 対 攻撃 0.13〜0.20 /
       命中 0.21〜0.32)。歩いている間ずっと鳴るものなので、前に出すぎない。 */
    stepGrass(o){                                    // 柔らかい・短い・低め
      const {v, r} = footArgs(o);
      noise(0.075, 0.075*r, 900*v, 380*v, 0.7);
      noise(0.032, 0.030*r, 2100*v, 1500*v, 0.8, 0.004);   // 葉先のかすれ
    },
    stepDirt(o){                                     // 乾いた・少し粒感
      const {v, r} = footArgs(o);
      noise(0.062, 0.095*r, 700*v, 260*v, 0.8);
      noise(0.030, 0.042*r, 1800*v, 900*v, 1.0, 0.006);
    },
    stepGravel(o){                                   // 粒が散る
      const {v, r} = footArgs(o);
      noise(0.055, 0.085*r, 800*v, 300*v, 0.8);
      noise(0.028, 0.050*r, 2600*v, 1400*v, 1.2, 0.005);
      noise(0.045, 0.032*r, 2200*v, 1100*v, 1.4, 0.022);   // 遅れて転がる小石
    },
    stepWood(o){                                     // 軽い反響・少し空洞感
      const {v, r} = footArgs(o);
      noise(0.048, 0.085*r, 620*v, 250*v, 0.9);
      tone('sine', 178*v, 128*v, 0.13, 0.045*r, 0.004);    // 床板の胴鳴り
      noise(0.022, 0.030*r, 1900*v, 1200*v, 1.1, 0.003);
    },
    stepStone(o){                                    // 硬い・高域の小さなアタック
      const {v, r} = footArgs(o);
      noise(0.030, 0.100*r, 2500*v, 950*v, 1.5);           // 靴底が当たる硬い音
      noise(0.075, 0.055*r, 520*v, 200*v, 0.8, 0.004);     // その下の体
    },
    stepWetStone(o){                                 // 硬いが少し鈍い・湿ったノイズ
      const {v, r} = footArgs(o);
      noise(0.030, 0.080*r, 1700*v, 700*v, 1.3);           // 硬さは残すが暗い
      noise(0.070, 0.055*r, 430*v, 180*v, 0.8, 0.004);
      noise(0.130, 0.026*r, 900*v, 1800*v, 0.6, 0.012);    // 湿った尾
    },
    hurt(){ tone('sawtooth', 320, 90, 0.26, 0.22); noise(0.10, 0.16, 900, 300, 1.0); },
    jump(){ tone('sine', 300, 620, 0.14, 0.14); },
    land(power){ noise(0.14, 0.10 + 0.12*(power||0.5), 500, 140, 0.9); },
    dodge(){ noise(0.20, 0.13, 1200, 3000, 1.6); },
    // a distinct sting on top of the dodge whoosh for a well-timed
    // roll: a quick rising chime rather than another swoosh, so it reads
    // as "reward" and not as a louder dodge
    perfectDodge(){
      noise(0.14, 0.10, 1600, 3400, 1.8);
      tone('triangle', 900, 1800, 0.16, 0.14, 0.02);
      tone('triangle', 1350, 2700, 0.14, 0.10, 0.05);
    },
    /* ---- 戦闘の手応え(MUSIC-AUDIO-REBUILD-001) -----------------------
       以前はどれも perfectDodge(回避成功の上昇するチャイム)か bigHit(大打撃)を流用していて、
       「回避した」「崩した」「読みが当たった」が同じ音で区別できなかった。役割ごとに分ける */
    // 反撃(敵の予備動作中・攻撃後の隙に当てた): 重い一打 + 短い割れ。報酬のチャイムにはしない
    punishHit(){
      noise(0.06, 0.22, 2200, 800, 1.4);
      tone('sine', 92, 48, 0.24, 0.17, 0.005);
      noise(0.14, 0.10, 900, 260, 0.8, 0.02);
    },
    // 受け流し(戦騎士の構え・パリィ): 鋼と鋼の打ち合い。音程は揺らさず(滑らせると鳥になる)、短い鳴りで止める
    perfectBrace(){
      noise(0.05, 0.24, 3600, 2200, 1.8);
      tone('triangle', 1240, 1236, 0.30, 0.09, 0.005);
      tone('triangle', 1862, 1858, 0.22, 0.045, 0.006);
      tone('sine', 140, 90, 0.16, 0.12);
    },
    // 予測射撃の的中: 狙いが通った「コッ」+ 低い手応え。回避成功の音とは別にする
    predictiveHit(){
      tone('sine', 1500, 1480, 0.05, 0.07);
      noise(0.05, 0.16, 1800, 700, 1.2, 0.01);
      tone('sine', 120, 70, 0.20, 0.13, 0.015);
    },
    // 体幹崩し(ダウン・処刑の窓が開く): 崩れ落ちる重い音。大打撃(bigHit)とは別の「構えが砕けた」音
    postureBreak(){
      noise(0.04, 0.26, 3000, 2200, 1.4);                // 割れ
      noise(0.30, 0.30, 1600, 260, 0.8, 0.02);           // 崩れ
      tone('sine', 76, 38, 0.48, 0.24, 0.02);            // 地に落ちる重さ
      tone('triangle', 300, 190, 0.18, 0.05, 0.03);
    },
    // 敵を踏み台にした(Enemy Step): 弾む靴底の一打。大打撃の流用をやめる
    enemyStep(){
      noise(0.05, 0.18, 900, 300, 1.0);
      tone('sine', 170, 82, 0.18, 0.18);
      noise(0.10, 0.06, 600, 1100, 0.8, 0.04);           // 跳ね上がる空気(中低域)
    },
    thorn(){ noise(0.26, 0.20, 700, 180, 0.8); tone('square', 150, 70, 0.22, 0.12); },
    spore(){ noise(0.34, 0.08, 500, 220, 0.7); },
    door(){ noise(0.42, 0.16, 320, 120, 0.6); tone('sine', 90, 55, 0.42, 0.14); },
    seal(){ tone('square', 220, 70, 0.36, 0.20); noise(0.30, 0.22, 600, 150, 0.7); },
    /* 封印の装置(洋館)。倒した敵の光が届き、火が一つ灯る。n = 灯った数。数が増えるほど音が上がる(ト短調) */
    sealFlame(n){
      const f = [196, 233, 294, 392][Math.max(0, Math.min(3, (n || 1) - 1))];
      noise(0.22, 0.10, 340, 900, 0.7);                      // 火が息を吸う
      tone('sine', f, f, 0.75, 0.11, 0.03); tone('sine', f*2, f*2, 0.50, 0.075, 0.03);
      tone('triangle', f*3, f*3, 0.24, 0.04, 0.03);
    },
    // 全部灯った: 和音が開き、低く封が外れる。続けて扉の音(updateSealedRooms)
    sealRelease(){
      noise(0.40, 0.13, 300, 1100, 0.6);
      [196, 294, 392, 494].forEach((f,i)=>{ tone('sine', f, f, 1.25 - i*0.12, 0.10 - i*0.014, 0.04 + i*0.07); });
      tone('sine', 98, 49, 0.62, 0.17, 0.30); noise(0.30, 0.13, 700, 160, 0.7, 0.30);
    },
    chest(){ tone('triangle', 620, 940, 0.10, 0.16); tone('triangle', 940, 1250, 0.12, 0.14, 0.09); },
    pickup(){ tone('triangle', 880, 1320, 0.09, 0.12); },
    potion(){ tone('sine', 500, 900, 0.20, 0.16); tone('sine', 900, 1400, 0.16, 0.10, 0.14); },
    levelUp(){ [523,659,784,1047].forEach((f,i)=> tone('triangle', f, f, 0.22, 0.15, i*0.10)); },
    ultimate(){ tone('sawtooth', 90, 700, 0.42, 0.26); noise(0.5, 0.26, 400, 2600, 0.8); },
    bossWake(){ tone('sawtooth', 150, 45, 0.95, 0.30); noise(0.8, 0.18, 300, 90, 0.6); },
    // 道の敵が、近くで振る前の合図(GXR-002-6)。獣の唸り / 石の軋み / 水の跳ね。短く、振りの音より小さく
    /* 敵の予兆(GXR-008-5)。k = 大きさ。iPhone のスピーカーでも型が分かるよう、どれも 400Hz より上に芯を置く。
       突進 = 地を掻く二度 / 振り = 短く上がる刃鳴り / 大技 = 低くせり上がる / 跳びかかり = 落ちてくる風切り */
    threatRush(k = 1){ noise(0.09, 0.20*k, 620, 1100, 1.6); noise(0.12, 0.26*k, 700, 1500, 1.6, 0.13); tone('triangle', 150, 240, 0.26, 0.13*k, 0.02); },
    threatSwing(k = 1){ noise(0.11, 0.13*k, 1700, 3400, 2.4); tone('triangle', 620, 930, 0.13, 0.10*k); },
    threatHeavy(k = 1){ tone('sawtooth', 78, 128, 0.46, 0.11*k); tone('triangle', 440, 622, 0.44, 0.11*k); noise(0.4, 0.07*k, 420, 1300, 1.2); },
    threatDrop(k = 1){ tone('sine', 1180, 420, 0.34, 0.12*k); noise(0.3, 0.09*k, 2600, 900, 1.5); },
    snarl(){ tone('sawtooth', 118, 78, 0.24, 0.085); noise(0.20, 0.07, 620, 260, 1.1); },
    grind(){ noise(0.34, 0.12, 260, 120, 1.4); tone('triangle', 84, 58, 0.30, 0.09); },
    slosh(){ noise(0.26, 0.10, 900, 320, 0.8); tone('sine', 150, 90, 0.20, 0.06); },
    death(arg){ deathByMaterial(arg && arg.material); },
    ui(){ tone('square', 700, 700, 0.05, 0.07); },
    chime(){ tone('sine', 880, 880, 0.55, 0.16); tone('sine', 1320, 1320, 0.45, 0.08, 0.02); },
    // 道(新)の山道の遠い鐘(A-7)。時計塔の鐘とは違う、低く遠い一打。派手にしない
    distantBell(){ tone('sine', 196, 194, 2.6, 0.09); tone('sine', 293, 290, 2.0, 0.045, 0.02); tone('sine', 523, 520, 0.9, 0.02, 0.04); },
    // 道標の鈴(GXR-009-5): 手のひらほどの鈴がひとつ。高く、細く、長めに消える
    wayBell(){ tone('sine', 1318, 1314, 1.7, 0.085); tone('sine', 2637, 2630, 0.9, 0.03, 0.01); tone('sine', 3520, 3510, 0.35, 0.014); },
    tick(){ tone('square', 1200, 1200, 0.03, 0.05); },
    deny(){ tone('square', 220, 160, 0.16, 0.12); },
    /* 環境音。洋館シナリオは「読ませる」より「聞かせる」を優先しているので、
       物音そのものが情報になる。どれも短く、説明的になりすぎない程度に。 */
    footstepsAbove(){                                        // 頭上の床が軋む
      [0, 0.42, 0.80].forEach((d,i)=>{
        noise(0.10 - i*0.015, 0.05, 220, 90, 0.7, d);
        tone('sine', 70, 52, 0.16, 0.05, d);
      });
    },
    crockery(){                                              // 皿が落ちて割れる
      noise(0.07, 0.22, 3200, 1400, 1.4);
      noise(0.30, 0.10, 2200, 600, 1.0, 0.05);
    },
    bookFall(){ noise(0.16, 0.16, 700, 200, 0.8); tone('sine', 120, 70, 0.20, 0.07, 0.02); },
    distantDoor(){                                           // 遠くの扉が動く
      noise(0.70, 0.07, 260, 110, 0.5);
      tone('sine', 78, 58, 0.70, 0.05, 0.10);
    },
    drag(){ noise(0.90, 0.09, 340, 150, 0.6); tone('sawtooth', 58, 44, 0.95, 0.04); },
    // noiseBuffer はちょうど1秒なので、1回のバーストはそれを超えさせない
    windGust(){ noise(0.95, 0.10, 900, 260, 0.5); },
    anvil(){                                                 // 金属を打つ音(鍛冶士)
      [0, 0.30, 0.56].forEach(d=>{
        tone('triangle', 1750, 1180, 0.22, 0.10, d);
        noise(0.09, 0.09, 3400, 1600, 1.2, d);
      });
    },
    shout(){ tone('sawtooth', 260, 170, 0.34, 0.16); noise(0.16, 0.09, 1200, 500, 0.9, 0.02); },
    woodCreak(){                                             // 古い木材が風にきしむ
      tone('sawtooth', 118, 86, 0.55, 0.055);
      noise(0.50, 0.040, 300, 180, 0.8, 0.03);
      noise(0.28, 0.025, 900, 500, 1.0, 0.22);               // 荷がわずかに揺れる
    },
    /* ---- 第一章の幽霊船(GHOSTSHIP-REBUILD-002)。録音は無く、ここで合成する ---- */
    plankStep(vol){                                          // 船の床板を踏む一歩(幽霊船の兆し。GXR-009-1)
      const v = vol == null ? 1 : vol;
      noise(0.07, 0.09 * v, 420, 170, 0.8);
      tone('sine', 128, 84, 0.09, 0.07 * v);
    },
    plateClink(){                                            // 誰もいない食卓で、食器が触れ合う
      tone('sine', 2650, 2600, 0.20, 0.05);
      tone('sine', 3400, 3350, 0.16, 0.03, 0.06);
    },
    hammerKnock(vol){                                        // 遠い槌の音(船大工。後で、穴を塞いだ音だと分かる)
      const v = vol == null ? 1 : vol;
      [0, 0.42].forEach(d=>{
        noise(0.07, 0.14 * v, 420, 180, 1.2, d);
        tone('sine', 150, 90, 0.10, 0.08 * v, d);
      });
    },
    bosunWhistle(){                                          // 甲板長の号笛。高く、短く、二度
      tone('sine', 1900, 2300, 0.32, 0.09);
      tone('sine', 2300, 1700, 0.42, 0.08, 0.36);
    },
    chainRattle(){                                           // 錨の鎖が擦れる
      [0, 0.09, 0.17, 0.27].forEach(d=> noise(0.06, 0.08, 2600, 1600, 2.0, d));
      tone('triangle', 420, 380, 0.25, 0.03);
    },
    chainRun(){                                              // 鎖が一気に走る
      for(let i=0;i<10;i++) noise(0.05, 0.09 - i*0.006, 2400 - i*90, 1500, 2.0, i*0.07);
      noise(0.8, 0.05, 500, 220, 0.6);
    },
    anchorSplash(){                                          // 錨が海へ落ちる。長い水音
      noise(0.95, 0.20, 900, 140, 0.5);
      noise(0.90, 0.10, 300, 90, 0.5, 0.35);
      tone('sine', 70, 40, 0.9, 0.12, 0.05);
    },
  };

  /* ---- 環境音レイヤー ---------------------------------------------------
     場所そのものの存在感を作る音。SFXとは別のゲイン(ambientGain)を通る
     ので、戦闘音を潰さずに敷ける。

     方針は「鳴らしすぎない」。どれも単発で、鳴る間隔は呼び出し側
     (updateAmbience、02-world-common.js)が十数秒〜数十秒に散らしている。
     常時鳴り続ける床音(room tone)は意図的に作っていない ―― 静寂も
     この場所の情報なので、無音の時間を残してある。

     怪異を説明する音は置かない。分かりやすい唸り声や警告音の代わりに、
     「風が一瞬止まる」(ambienceHold)や「遠くで何かが動いたような音」
     (distantStir)のように、普通の環境音が少しだけおかしくなる方向で扱う。 */
  const AMBIENT = {
    forestWind(){                                     // 梢を渡る風。長く、薄く
      noise(0.90, 0.055, 480, 900, 0.5);
      noise(0.70, 0.030, 1400, 700, 0.6, 0.18);
    },
    leafRustle(){ noise(0.55, 0.040, 1700, 2900, 0.6); },
    distantBird(){                                    // 遠くの鳥。ごくたまに、小さく
      tone('sine', 2300, 2900, 0.05, 0.020);
      tone('sine', 2700, 2100, 0.06, 0.016, 0.09);
    },
    branchSnap(){                                     // 一瞬だけ枝が折れる
      noise(0.045, 0.075, 1300, 520, 1.7);
      tone('sine', 150, 95, 0.10, 0.030, 0.01);
    },
    distantStir(){                                    // 遠くで何かが動いたような音
      noise(0.50, 0.045, 320, 170, 0.7);
      tone('sine', 84, 66, 0.40, 0.022, 0.05);
    },
    houseCreak(){                                     // 家鳴り。木がゆっくり軋む
      tone('sawtooth', 92, 71, 0.65, 0.030);
      noise(0.55, 0.026, 250, 150, 0.8, 0.04);
    },
    floorTick(){ noise(0.05, 0.045, 480, 260, 1.1); }, // どこかで床板が一度だけ鳴る
    waterDrip(){                                      // 地下の水滴
      tone('sine', 1500, 720, 0.055, 0.045);
      noise(0.045, 0.020, 900, 400, 1.4, 0.005);
    },
    caveBreath(){ noise(0.85, 0.032, 180, 300, 0.5); },// 地下の空気が動く
    seaSwell(){                                       // 船腹に寄せる波(幽霊船)
      noise(0.95, 0.050, 260, 520, 0.5);
      noise(0.80, 0.030, 700, 380, 0.6, 0.35);
    },
    hullGroan(){                                      // 船体が低く呻く(幽霊船)
      tone('sawtooth', 62, 48, 0.9, 0.030);
      noise(0.85, 0.022, 160, 110, 0.7, 0.05);
    },
    tavernMurmur(){                                   // 酒場のざわめき。輪郭は出さない
      noise(0.75, 0.030, 380, 620, 0.6);
      tone('sine', 118, 96, 0.55, 0.018, 0.10);
    },
  };

  function ambient(name){
    if(!audioCtx || !state.sfxVolume || !ambientGain) return;
    const buf = sfxBufferCache.get(name);
    sfxDest = ambientGain;
    try{
      if(buf) playSfxBuffer(buf);
      else { const f = AMBIENT[name]; if(f) f(); }
    }catch(e){}
    finally{ sfxDest = null; }
  }

  /* ---- recorded SFX (optional, per-cue override) -------------------------
     A decoded AudioBuffer beats the synthesised cue of the same name -
     sfx() checks here first and only falls back to SFX[name] when nothing
     loaded successfully. */
  const sfxBufferCache = new Map();   // cue name -> AudioBuffer

  async function loadSfxFile(name, url){
    const ctx = audioCtx;
    if(!ctx) return;
    try{
      const res = await fetch(url);
      if(!res.ok) return;              // 404 etc. - keep the synthesised cue
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      sfxBufferCache.set(name, buf);
    }catch(err){
      console.warn(`sfx recording failed to load, using synthesis instead: ${name}`, err);
    }
  }

  function playSfxBuffer(buf){
    if(!audioCtx || !masterGain) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(dest());
    src.start();
  }

  /* 武器別の攻撃SE(core/weapon-sfx.js の表)。表に無い武器・クリップは fallbackCue(従来の割り当て)、それも無ければ 'swing'。
     鳴らした SE の名前を返す */
  function weaponSwing(weaponKey, clip, fallbackCue){
    const cue = weaponSwingCue(weaponKey, clip) || fallbackCue || 'swing';
    sfx(cue);
    return cue;
  }

  /* at = 音の鳴る場所 {x,y,z}(敵・仲間・物の音)。省く・null なら中央・元の大きさ */
  const PLACED_LIFE = 4;   // 秒。いちばん長い SE より長く取り、鳴り終わってから外す
  function sfx(name, arg, at = sfxHere){
    if(!audioCtx || !state.sfxVolume) return;
    if(isHeavyCue(name, arg)) duckForHit(audioCtx, mix);
    const place = at ? placeSound(at, ear) : null;
    const prev = sfxDest;
    if(place){
      const p = placedInput(audioCtx, mix, place);
      sfxDest = p.input;
      setTimeout(()=>{ try{ p.input.disconnect(); p.last.disconnect(); }catch(e){} }, PLACED_LIFE * 1000);
    } else if(UI_CUES.has(name)) sfxDest = mix.ui;
    if(name === 'hit' || name === 'bigHit'){
      const now = audioCtx.currentTime;
      hitTimes = hitTimes.filter(t=> now - t < HIT_STACK_SEC);
      cueGain = hitStackGain(hitTimes.length); hitTimes.push(now);
    }
    try{
      const buf = sfxBufferCache.get(name);
      if(buf) playSfxBuffer(buf);
      else if(SFX[name]) SFX[name](arg);
    }catch(e){}
    cueGain = 1; sfxDest = prev;
  }

  /* ---- background music (optional per-world file, generative otherwise) ---
     A registered BGM_TRACKS file is fetched and decoded, then exactly one
     period of its loop is copied into its own AudioBuffer, and that whole
     buffer loops on an AudioBufferSourceNode through its own gain node
     (MUSIC-BGM-TAVERN-001/002). Why not <audio loop>, and why not
     loopStart/loopEnd on the node:
       - a seamless loop. The export carries 1 s of the same music before and
         after one period (render-bgm.mjs). The copy starts at loopStart and
         its first 30 ms are blended with the music that follows loopEnd, so
         the wrap from the last sample back to the first is the music's own
         continuation - including the MP3's coding noise. Looping a whole
         buffer is the plainest path through every implementation (no
         loop-region handling, no start offset into a padded file, no
         dependence on whether the decoder strips the MP3 encoder delay:
         that only shifts which period gets copied);
       - volume on iPhone: iOS Safari ignores HTMLMediaElement.volume, so the
         BGM setting would do nothing there. A GainNode works everywhere.
     A track may have variants (BGM_VARIANTS - the tavern's party stages):
     the same piece with more instruments, same tempo and loop points.
     Switching variants in the same world crossfades at the same position in
     the loop, so the music neither cuts nor jumps back to the top.
     Only the variant that is playing is kept decoded (~18 MB for 48 s of
     stereo); going back to the same world/variant doesn't re-download it.
     If a file can't be fetched or decoded, the world falls back to the
     procedural music below - the same as having no file registered (a failed
     variant switch keeps what is already playing).
     With no file registered, procedural-bgm.js generates an ambient loop for
     that world on the WebAudio graph instead of leaving it silent. Without
     WebAudio at all (very old browsers) a registered file still plays
     through <audio loop> as before. See ASSETS.md for adding a track. */
  let bgmEl = null;
  let bgmKey = null;
  let bgmVariant = null;
  let pendingBgmEl = null;      // set when play() was blocked by autoplay policy
  let proceduralBgm = null;     // the generative engine's handle, when active
  /* Decoded-track voices (MUSIC-BGM-REGRESSION-001). Every voice that may
     still make a sound is in bgmVoices until it is cut for good (killVoice):
     its gain is zeroed and disconnected from the output, so it is silent even
     if a scheduled stop() never happens (a suspended/interrupted context, an
     implementation that ignores or rejects it). bgmCurrent plays the current
     variant; any other voice in the set is fading out, and a timer cuts it
     when the fade is over. A new switch first cuts every fading voice, so at
     most two voices exist at any time and repeated switches can't pile up.
     bgmClock is the song's timeline on the context clock - position =
     (t - origin) mod period - shared by all variants, so a switch starts the
     next variant at the very position the song is at. */
  const bgmVoices = new Set();  // {src, gain, trim, url, startedAt, fadeEnd, timer, dead}
  let bgmCurrent = null;
  let bgmClock = null;          // {origin, period} while a decoded track is looping
  let bgmToken = 0;             // bumped on every playBgm/variant/stopBgm; a late decode for an old request is dropped
  const bgmBufferCache = new Map();   // resolved URL -> Promise<{buffer, period}>
  const BGM_SEAM_BLEND = 0.03;  // s blended at the wrap-around
  const BGM_CROSSFADE = 2.0;    // s, variant switch
  const BGM_STOP_FADE = 0.08;   // s, a stop fades instead of cutting mid-waveform
  const BGM_KILL_MARGIN = 0.15; // s after a fade's end, the timer cuts the voice whatever the audio clock did
  /* 場所を移るときのフェード(MUSIC-AUDIO-REBUILD-001)。以前は 0.08 秒で切っていて、場所の切り替えで曲が瞬断していた。
     stopBgm(タイトルへ戻る)は 0.08 秒のまま(DEC-015) */
  const BGM_WORLD_FADE = 0.6;
  /* 戦闘・ボスの曲(setMusicCue)。入りは短く(戦闘の始まりを待たせない)、終わりは長く(探索の曲へ静かに戻る) */
  const BGM_CUE_IN = 0.8;
  const BGM_CUE_OUT = 2.5;
  const BGM_WORLD_DUCK = 1.0;   // 戦闘の曲が始まるとき、場所の曲を下げる時間

  function bgmVolume(){ return state.bgmVolume != null ? state.bgmVolume : 0.4; }
  function bgmUrl(key, variant){
    const v = BGM_VARIANTS[key];
    return (variant && v && v[variant]) || BGM_TRACKS[key] || null;
  }

  function setBgmVolume(v){
    state.bgmVolume = v;
    if(bgmEl) bgmEl.volume = v;
    // 戦闘の曲が鳴っている間、下げてある手続き生成の BGM は 0 のまま(戻るときにこの音量へ上げる)
    if(proceduralBgm && !(worldResume && worldResume.procedural)) proceduralBgm.setVolume(v);
    if(bgmCurrent && audioCtx){
      const g = bgmCurrent.gain.gain, t = audioCtx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(v * bgmCurrent.trim, t + 0.05);   // short ramp: no zipper click
    }
    // mid-crossfade: the outgoing variant is on its way out anyway - drop it now
    for(const f of [...bgmVoices]) if(f !== bgmCurrent) killVoice(f, 0.05);
  }

  // 0 (calm) .. 1 (thick of a fight) - see COMBAT MUSIC in 13-update-loop.js.
  // No-ops for a world playing a registered BGM file instead of the
  // procedural fallback: there's no generative layer in a fixed audio file
  // to shape, so a boss fight in that world just plays the track as-is.
  function setBgmIntensity(v){
    if(proceduralBgm) proceduralBgm.setIntensity(v);
  }

  // Safari's older decodeAudioData only takes callbacks; accept both forms
  function decodeAudio(ctx, data){
    return new Promise((resolve, reject)=>{
      try{
        const p = ctx.decodeAudioData(data, resolve, reject);
        if(p && typeof p.then === 'function') p.then(resolve, reject);
      }catch(e){ reject(e); }
    });
  }

  /* One period of the loop as its own buffer (see the block comment above).
     Without loop points the whole file is the period. */
  function makeLoopBuffer(ctx, decoded, opts){
    const rate = decoded.sampleRate, len = decoded.length;
    const ls = Number(opts && opts.loopStart), le = Number(opts && opts.loopEnd);
    if(!(le > ls && ls >= 0)) return { buffer: decoded, period: decoded.duration };
    const s = Math.round(ls * rate);
    const n = Math.min(Math.round((le - ls) * rate), len - s);
    if(!(n > 0)) return { buffer: decoded, period: decoded.duration };
    const blend = Math.max(0, Math.min(Math.round(BGM_SEAM_BLEND * rate), len - (s + n)));
    const out = ctx.createBuffer(decoded.numberOfChannels, n, rate);
    for(let c = 0; c < decoded.numberOfChannels; c++){
      const x = decoded.getChannelData(c), y = out.getChannelData(c);
      y.set(x.subarray(s, s + n));
      // wrap-around: sample n-1 is followed by x[s+n], so start from there and fade into x[s]
      for(let i = 0; i < blend; i++){
        const w = i / blend;
        y[i] = x[s + n + i] * (1 - w) + x[s + i] * w;
      }
    }
    return { buffer: out, period: n / rate };
  }

  function loadBgmBuffer(ctx, url, opts){
    if(!bgmBufferCache.has(url)){
      const job = fetch(url)
        .then(res=>{ if(!res.ok) throw new Error(`${res.status} ${url}`); return res.arrayBuffer(); })
        .then(data=>decodeAudio(ctx, data))
        .then(decoded=>makeLoopBuffer(ctx, decoded, opts));
      // a failed load may be retried on the next visit (don't drop a newer job for the same url)
      job.catch(()=>{ if(bgmBufferCache.get(url) === job) bgmBufferCache.delete(url); });
      bgmBufferCache.set(url, job);
    }
    return bgmBufferCache.get(url);
  }
  // keep only the buffer that is playing (each stage is ~18 MB decoded) - plus, during a fight, the world's
  // own track (so the music returns to it without re-decoding) and the cue tracks preloaded for this world
  function keepOnlyBgmBuffer(url){
    for(const k of [...bgmBufferCache.keys()]){
      if(k === url || (worldResume && k === worldResume.url) || cuePreloaded.has(k)) continue;
      bgmBufferCache.delete(k);
    }
  }

  function newBgmVoice(ctx, loop, opts, url, when, offset, startGain){
    const trim = opts && opts.gain != null ? Number(opts.gain) : 1;
    const gain = ctx.createGain();
    gain.gain.value = startGain == null ? bgmVolume() * trim : startGain;
    gain.connect(mix.bgm);
    const src = ctx.createBufferSource();
    src.buffer = loop.buffer;
    src.loop = true;            // the whole buffer is one period
    src.connect(gain);
    const v = { src, gain, trim, url, startedAt:when, fadeEnd:null, timer:null, dead:false };
    src.onended = ()=>killVoice(v, 0);   // tidy up after a stop that did happen
    bgmVoices.add(v);
    src.start(when, offset);
    return v;
  }

  /* Silence a voice for good (idempotent).
     fade > 0: ramp to 0 from `at` over `fade` s and schedule the stop there;
     a timer then cuts it (below) in case the scheduled stop never happens.
     fade 0: cut now - gain 0, disconnected from the output, stopped. */
  function killVoice(v, fade, at){
    if(!v || v.dead) return;
    if(v === bgmCurrent) bgmCurrent = null;
    const ctx = audioCtx;
    if(fade > 0 && ctx){
      const t = at != null ? at : ctx.currentTime;
      if(v.fadeEnd != null && v.fadeEnd <= t + fade) return;   // already going sooner
      const g = v.gain.gain;
      try{ g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade); }catch(e){}
      try{ v.src.stop(t + fade + 0.05); }catch(e){}
      v.fadeEnd = t + fade;
      clearTimeout(v.timer);
      v.timer = setTimeout(()=>killVoice(v, 0), (t - ctx.currentTime + fade + BGM_KILL_MARGIN) * 1000);
      return;
    }
    v.dead = true;
    clearTimeout(v.timer);
    bgmVoices.delete(v);
    try{ v.gain.gain.cancelScheduledValues(0); v.gain.gain.value = 0; }catch(e){}
    try{ v.gain.disconnect(); }catch(e){}
    try{ v.src.stop(); }catch(e){}       // may already be stopped (older WebKit throws on a second stop)
    try{ v.src.disconnect(); }catch(e){}
  }
  function killAllVoices(fade){
    for(const v of [...bgmVoices]) killVoice(v, fade);
    bgmCurrent = null;
    bgmClock = null;
  }
  // where the song is at time t (seconds into one period), from the shared clock
  function bgmPosition(t, period){
    if(!bgmClock) return 0;
    const p = period || bgmClock.period;
    return Math.min((((t - bgmClock.origin) % p) + p) % p, p - 1e-6);
  }

  function startBufferBgm(ctx, loop, opts, url){
    // 場所を移ったときにフェードアウト中の前の曲は、そのフェードのまま消えていく(短いフェードで上書きしない)
    // ただし下がっていく曲は 1 つだけ残す(新しい曲と合わせて 2 つまで)
    let keep = null;
    for(const v of bgmVoices) if(v.fadeEnd != null && !v.dead && (!keep || v.fadeEnd > keep.fadeEnd)) keep = v;
    for(const v of [...bgmVoices]) if(v !== keep) killVoice(v, BGM_STOP_FADE);
    bgmCurrent = null; bgmClock = null;
    const when = ctx.currentTime;
    bgmCurrent = newBgmVoice(ctx, loop, opts, url, when, 0);   // the copy begins at the top of the song
    bgmClock = { origin:when, period:loop.period };
    keepOnlyBgmBuffer(url);
  }

  /* Same piece, other instruments: start the new variant at the position
     the song is at (shared clock) and crossfade, so nothing cuts and nothing
     restarts. The outgoing variant is the only other voice left. */
  function crossfadeBufferBgm(ctx, loop, opts, url){
    const old = bgmCurrent;
    for(const v of [...bgmVoices]) if(v !== old) killVoice(v, BGM_STOP_FADE);   // an earlier switch still fading
    const t = ctx.currentTime + 0.05;
    const voice = newBgmVoice(ctx, loop, opts, url, t, bgmPosition(t, loop.period), 0);
    voice.gain.gain.setValueAtTime(0, t);
    voice.gain.gain.linearRampToValueAtTime(bgmVolume() * voice.trim, t + BGM_CROSSFADE);
    killVoice(old, BGM_CROSSFADE, t);
    bgmCurrent = voice;
    keepOnlyBgmBuffer(url);
  }

  function stopBufferBgm(){ killAllVoices(BGM_STOP_FADE); }

  /* playBgm(key[, variant]). The same key again only changes the variant
     (crossfade); a different key stops this world's music and starts the
     next one from the top. */
  function playBgm(key, variant){
    audioDiag.playCalls++;
    if(key === bgmKey){
      if(variant !== undefined) setBgmVariant(key, variant);
      return;
    }
    bgmKey = key;
    bgmVariant = variant == null ? null : variant;
    const token = ++bgmToken;
    resetMusicCue();
    if(bgmEl){ bgmEl.pause(); bgmEl = null; }
    pendingBgmEl = null;
    // 前の場所の曲はフェードで消す(瞬断しない。MUSIC-AUDIO-REBUILD-001)
    worldTrack = null;
    stopProceduralFading();
    if(proceduralBgm){ fadeOutProcedural(proceduralBgm, BGM_WORLD_FADE); proceduralBgm = null; }
    // 聞こえている曲(今の曲)だけを 0.6 秒で下げ、他(下がっていく途中の曲)は短く切る。同時に鳴るのは 2 つまで
    const heard = bgmCurrent;
    for(const v of [...bgmVoices]) killVoice(v, v === heard ? BGM_WORLD_FADE : BGM_STOP_FADE);
    bgmCurrent = null; bgmClock = null;
    const vol = bgmVolume();
    const url = bgmUrl(key, bgmVariant);
    // initAudio() is safe to call before any user gesture: it just creates a
    // suspended context, which resumeAudio() later wakes up (buildWorld('tavern')
    // runs at boot, behind character creation).
    const ctx = initAudio();
    if(url && ctx){
      const opts = BGM_TRACK_OPTIONS[key];
      const resolved = resolveAssetUrl(url);
      worldTrack = { url:resolved, opts };
      loadBgmBuffer(ctx, resolved, opts).then(loop=>{
        if(token !== bgmToken) return;          // the world/variant changed while this was loading
        // 読み終わる前に戦闘の曲へ切り替わっていた: 場所の曲は鳴らさず、ここから時計だけ進める(戻るときにその位置から)
        if(worldResume){ worldResume.clock = { origin:ctx.currentTime, period:loop.period }; return; }
        startBufferBgm(ctx, loop, opts, resolved);
      }, err=>{
        if(token !== bgmToken) return;
        console.warn(`BGM ${key}: ${url} を読めないため手続き生成の BGM に切り替えます`, err && err.message || err);
        worldTrack = null;
        // 戦闘の曲の間なら音量 0 で始め、戻るときに上げる
        proceduralBgm = startProceduralBgm(ctx, mix.bgm, key, worldResume ? 0 : bgmVolume());
        if(worldResume){ worldResume.procedural = true; worldResume.url = null; }
      });
      return;
    }
    if(url){
      // no WebAudio: stream through <audio loop> (no loop points, no iOS volume, no variants crossfade)
      const el = new Audio(resolveAssetUrl(url));
      el.loop = true;
      el.volume = vol;
      el.play().catch(()=>{ pendingBgmEl = el; });   // retried from resumeAudio()
      bgmEl = el;
      return;
    }
    // no track registered - generate one instead of leaving the world silent
    if(ctx) proceduralBgm = startProceduralBgm(ctx, mix.bgm, key, vol);
  }

  /* Change the variant of the world that is playing (no-op for another world
     or the same variant). A decoded track crossfades at the same position;
     a track still loading just loads the new variant instead. */
  function setBgmVariant(key, variant){
    if(key !== bgmKey) return;
    if(musicCue !== 'explore') return;   // 戦闘の曲の間は場所の曲の段階を替えない(酒場には戦闘の曲が無い)
    const next = variant == null ? null : variant;
    if(next === bgmVariant) return;
    const fromUrl = bgmUrl(key, bgmVariant), toUrl = bgmUrl(key, next);
    bgmVariant = next;
    if(!toUrl || fromUrl === toUrl) return;
    const ctx = audioCtx;
    if(!ctx || bgmEl){
      // <audio> fallback: restart the world with the new file
      const k = bgmKey; bgmKey = null; playBgm(k, next);
      return;
    }
    if(proceduralBgm && !bgmCurrent) return;   // this world's file failed to load: keep the procedural music
    const token = ++bgmToken;
    const opts = BGM_TRACK_OPTIONS[key];
    const resolved = resolveAssetUrl(toUrl);
    loadBgmBuffer(ctx, resolved, opts).then(loop=>{
      if(token !== bgmToken) return;
      if(bgmCurrent && bgmCurrent.url === resolved) return;   // switched away and back before the load finished
      /* Crossfade only when the old variant has really been heard. Right after
         the world started - or while the context is still suspended before the
         first tap (a save is applied after the tavern was built at boot) -
         replace it and start the right variant from the top instead. */
      // heard: the song has been playing for 0.5 s (from the shared clock - a crossfade does not restart it)
      const heard = bgmCurrent && bgmClock && ctx.state === 'running' && ctx.currentTime - bgmClock.origin >= 0.5;
      if(heard) crossfadeBufferBgm(ctx, loop, opts, resolved);
      else { stopBufferBgm(); startBufferBgm(ctx, loop, opts, resolved); }
    }, err=>{
      if(token !== bgmToken) return;
      // keep whatever is playing; the next visit retries
      console.warn(`BGM ${key}: ${toUrl} を読めないため今の曲のままにします`, err && err.message || err);
      if(!bgmCurrent) proceduralBgm = startProceduralBgm(ctx, mix.bgm, key, bgmVolume());
    });
  }

  /* Stop all game music (title screen: MUSIC-BGM-REGRESSION-001). Every
     decoded-track voice - playing, crossfading or scheduled - fades out in
     0.08 s and is then cut from the output; a load still in flight is
     dropped; the procedural engine and <audio> fallback stop too. Leaves the
     AudioContext, sound effects and the volume settings alone, and is safe to
     call any number of times. The next playBgm() starts from a clean state. */
  function stopBgm(){
    audioDiag.stopCalls++;
    bgmToken++;
    if(bgmEl){ bgmEl.pause(); bgmEl = null; }
    if(proceduralBgm){ proceduralBgm.stop(); proceduralBgm = null; }
    stopProceduralFading();   // 場所の移動で下がっている途中の手続き生成も 0.08 秒の扱い(タイトルは無音)
    stopBufferBgm();
    resetMusicCue();
    for(const k of cuePreloaded) bgmBufferCache.delete(k);   // タイトルでは戦闘の曲のデコード済みの音を持たない
    cuePreloaded.clear();
    worldTrack = null;
    bgmKey = null;
    bgmVariant = null;
    pendingBgmEl = null;
  }

  /* ---- 戦闘・ボスの曲(MUSIC-AUDIO-REBUILD-001) ----------------------------
     setMusicCue('battle' | 'boss' | 'explore', variant) をゲームの状態(core/music-state.js)から毎フレーム呼ぶ
     (同じ値なら何もしない)。BGM_CUES に登録した曲を、場所の曲の上に重ねず切り替える:
       - 探索 → 戦闘: 場所の曲を BGM_WORLD_DUCK 秒で下げ、戦闘の曲を頭から BGM_CUE_IN 秒で上げる。
         場所の曲は止めない(登録曲は同じ時計を持ち続け、手続き生成の BGM は音量 0 で動き続ける)
       - 戦闘 → 探索: 戦闘の曲を BGM_CUE_OUT 秒で下げ、場所の曲を「戦闘の間も鳴っていたとしたらの位置」から上げる
       - ボスのフェーズ(variant p1 → p2): 同じテンポ・同じ長さの変奏なので、同じ位置から 2 秒でクロスフェード
       - 戦闘 → ボス(別の曲): 前の曲を下げ、ボスの曲を頭から
     曲が読めない(未登録・404・デコード失敗)ときは場所の曲のまま(手続き生成なら setBgmIntensity の強弱がそのまま効く)。
     鳴る可能性のある音源は、これまでどおり台帳(bgmVoices)にあり、同時に鳴るのは今の曲と下がっていく曲の 2 つまで */
  let musicCue = 'explore', musicVariant = null;
  let worldResume = null;       // 戦闘の間に下げた場所の曲 {url, opts, clock, procedural}
  let worldTrack = null;        // 今の場所の登録曲 {url(resolved), opts}(読み込み中も)。手続き生成なら null
  const fadingProcedural = new Set();   // 場所の移動で下がっている途中の手続き生成の BGM

  function fadeOutProcedural(engine, fade){
    fadingProcedural.add(engine);
    engine.stop(fade);
    setTimeout(()=>fadingProcedural.delete(engine), (fade + 0.2) * 1000);
  }
  function stopProceduralFading(){
    // 下がっている途中の音量から 0.08 秒で 0 へ下げてから止める(いきなり止めるとクリックが出る)
    for(const e of fadingProcedural){ try{ e.fade(0, BGM_STOP_FADE); }catch(err){} setTimeout(()=>e.stop(), (BGM_STOP_FADE + 0.02) * 1000); }
    fadingProcedural.clear();
  }
  let cueToken = 0;
  const cuePreloaded = new Set();   // この場所のために読んでおいた戦闘の曲(resolved url)

  function cueUrl(cue, variant){
    const c = BGM_CUES[cue];
    if(!c) return null;
    return (variant && c.variants && c.variants[variant]) || c.url || null;
  }
  function resetMusicCue(){
    cueToken++;
    musicCue = 'explore'; musicVariant = null; worldResume = null;
  }

  /* 戦闘の曲を先に読んでおく(場所に入ったとき。戦闘が始まった瞬間に鳴るように)。読み込み・デコードだけで、鳴らさない */
  function preloadMusicCue(cue, variant){
    const ctx = initAudio(), url = cueUrl(cue, variant);
    if(!ctx || !url) return;
    const resolved = resolveAssetUrl(url);
    cuePreloaded.add(resolved);
    loadBgmBuffer(ctx, resolved, BGM_CUE_OPTIONS[cue]).catch(()=>{ cuePreloaded.delete(resolved); });
  }
  /* 場所を移ったとき: 前の場所のために読んだ戦闘の曲は手放す(次の preloadMusicCue で読み直す。キャッシュは HTTP 側) */
  /* 次の場所でも使う曲(戦闘の曲は全ての場所で共通)は読み直さない: 同じ同期処理(buildWorld)の中の preloadMusicCue が
     もう一度登録した曲は残し、登録されなかった曲(前の場所のボスの曲など)だけを、その後で手放す */
  function releaseMusicCues(){
    cuePreloaded.clear();
    queueMicrotask(()=>{
      for(const k of [...bgmBufferCache.keys()]){
        if(cuePreloaded.has(k) || (bgmCurrent && bgmCurrent.url === k) || (worldTrack && worldTrack.url === k)) continue;
        if(!Object.keys(BGM_CUES).some(c=>{ const x = BGM_CUES[c]; return [x.url, ...Object.values(x.variants || {})].some(u=>u && resolveAssetUrl(u) === k); })) continue;
        bgmBufferCache.delete(k);
      }
    });
  }

  function setMusicCue(cue, variant){
    const next = cue || 'explore', nv = next === 'explore' ? null : (variant == null ? null : variant);
    if(next === musicCue && nv === musicVariant) return;
    const ctx = audioCtx;
    if(bgmKey == null || !ctx || bgmEl){ musicCue = next; musicVariant = nv; return; }
    const prev = musicCue;
    musicCue = next; musicVariant = nv;
    const token = ++cueToken;
    if(next === 'explore'){ returnToWorld(ctx); return; }
    const url = cueUrl(next, nv);
    if(!url){ if(prev !== 'explore') returnToWorld(ctx); return; }
    const resolved = resolveAssetUrl(url), opts = BGM_CUE_OPTIONS[next];
    loadBgmBuffer(ctx, resolved, opts).then(loop=>{
      if(token !== cueToken) return;
      if(bgmCurrent && bgmCurrent.url === resolved) return;
      if(!worldResume) duckWorld(ctx);
      if(bgmCurrent && bgmCurrent.cue === next) crossfadeBufferBgm(ctx, loop, opts, resolved);   // ボスのフェーズ: 同じ位置から
      else startCueVoice(ctx, loop, opts, resolved);
      if(bgmCurrent) bgmCurrent.cue = next;
    }, err=>{
      if(token !== cueToken) return;
      console.warn(`BGM ${next}: ${url} を読めないため場所の曲のままにします`, err && err.message || err);
    });
  }

  // 場所の曲を下げる(止めない)。戻る位置のために時計を覚えておく
  function duckWorld(ctx){
    // 場所の曲がまだ読み込み中でも、戻る先は場所の曲(時計は読み終わったときから。playBgm の側)
    worldResume = { url:worldTrack ? worldTrack.url : null, opts:BGM_TRACK_OPTIONS[bgmKey], clock:bgmClock && bgmCurrent ? { ...bgmClock } : null, procedural:!!proceduralBgm };
    if(proceduralBgm) proceduralBgm.fade(0, BGM_WORLD_DUCK);
    if(bgmCurrent) killVoice(bgmCurrent, BGM_WORLD_DUCK);
    bgmCurrent = null;
  }

  function startCueVoice(ctx, loop, opts, url){
    const old = bgmCurrent;
    for(const v of [...bgmVoices]) if(v !== old && v.fadeEnd == null) killVoice(v, BGM_STOP_FADE);
    if(old) killVoice(old, BGM_WORLD_DUCK);
    const t = ctx.currentTime + 0.02;
    const voice = newBgmVoice(ctx, loop, opts, url, t, 0, 0);
    voice.gain.gain.setValueAtTime(0, t);
    voice.gain.gain.linearRampToValueAtTime(bgmVolume() * voice.trim, t + BGM_CUE_IN);
    bgmCurrent = voice;
    bgmClock = { origin:t, period:loop.period };
    keepOnlyBgmBuffer(url);
  }

  function returnToWorld(ctx){
    const w = worldResume;
    // 場所の曲を下げていない(戦闘の曲が読めない・読み込み中に戻った): 場所の曲はそのまま鳴っている
    if(!w) return;
    worldResume = null;
    for(const v of [...bgmVoices]) killVoice(v, v === bgmCurrent ? BGM_CUE_OUT : BGM_STOP_FADE);
    bgmCurrent = null;
    bgmClock = w.clock || null;
    if(w.procedural){ if(proceduralBgm) proceduralBgm.fade(bgmVolume(), BGM_CUE_OUT); return; }
    if(!w.url) return;
    const token = cueToken;
    loadBgmBuffer(ctx, w.url, w.opts).then(loop=>{
      if(token !== cueToken || musicCue !== 'explore') return;
      // 場所の曲の初めての読み込みが戻った後に終わった: playBgm の側がもう鳴らしている(2 つ目を作らない)
      if(bgmCurrent && bgmCurrent.url === w.url) return;
      const t = ctx.currentTime + 0.02;
      const offset = w.clock ? bgmPosition(t, loop.period) : 0;
      const voice = newBgmVoice(ctx, loop, w.opts, w.url, t, offset, 0);
      voice.gain.gain.setValueAtTime(0, t);
      voice.gain.gain.linearRampToValueAtTime(bgmVolume() * voice.trim, t + BGM_CUE_OUT);
      bgmCurrent = voice;
      if(!w.clock) bgmClock = { origin:t, period:loop.period };
      keepOnlyBgmBuffer(w.url);
    }, ()=>{});
  }

  /* bgmDebugInfo() (?dev=1 の表示用。CHARACTER-VIS-002 T-2R-1): 音が出うる BGM の数と状態。
     voices = 登録曲の音源のうち切られていないもの(クロスフェード中だけ 2)、procedural / el = 手続き生成・
     <audio> の代替が鳴っているか。total が 2 以上のまま残るなら重複 */
  function bgmDebugInfo(){
    const voices = [...bgmVoices].filter(v => !v.dead).length;
    const procedural = proceduralBgm ? 1 : 0;
    const el = (bgmEl && !bgmEl.paused) ? 1 : 0;
    return { total: voices + procedural + el, voices, procedural, el, key: bgmKey, variant: bgmVariant, cue: musicCue, cueVariant: musicVariant,
      ctx: audioCtx ? audioCtx.state : 'none', ...audioDiag };
  }

export { setSfxEar, setSfxHere, setBgmTalkDuck, setMusicCue, preloadMusicCue, releaseMusicCues, weaponSwing, suspendAudio, bgmDebugInfo, initAudio, resumeAudio, setSfxVolume, sfx, ambient, setBgmVolume, setBgmIntensity, playBgm, setBgmVariant, stopBgm };
