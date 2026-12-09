/* MUSIC-AUDIO-REBUILD-001: Studio の再生エンジン(AudioContext でも OfflineAudioContext でも同じ経路)

   音の経路(層ごとに独立。旋律・伴奏・環境音を別々に調整できる):
     音 → トラックの GainNode → パン → 層のバス ─┬→ マスター → コンプレッサー(軽く) → 出力
                              └→ 層の残響(送り) ┘
     環境音のベッド(風・地鳴り)と単発(木の葉・鳥・水滴)→ 環境音のバス
   層のバスの音量は StudioCore.busGains(バランスガード込み)。トラックの音量は StudioCore.trackGain。

   音色:
     mode 'sample' … 既存の CC0 サンプル(../sample-engine.js、MUSIC-AUDIO-001)。読み込めない音はその音だけ合成音
     mode 'synth'  … 合成音(既定。MUSIC-AUDIO-001 の決定 #6「既定は合成音、サンプルは利用者が選ぶ」を引き継ぐ)。
                     電子音に聞こえないよう、撥弦(ハープ・リュート)は Karplus-Strong で弦の減衰を作り、
                     管・弦はゆるい立ち上がり・遅れて掛かるビブラート・息/弓の雑音を持たせる
   乱数はすべて決まった種(書き出しを毎回同じにする)。 */
(function(root, factory){
  root.StudioPlayer = factory(root, root.StudioCore);
})(typeof window !== 'undefined' ? window : globalThis, function(root, Core){
  'use strict';

  /* 合成音の音量(強さ 1.0 のピーク)。サンプルと同じスライダー値で同じくらいの大きさになるように合わせた */
  // 合成音の音量。サンプル音源(INSTRUMENT_TRIM で揃えた後)と楽器ごとに同じ鳴り(活動時 RMS)になるよう、
  // 3 曲の楽器別ステム(render-studio.mjs --mode synth / sample)の差の平均から決めた。
  // 合成音とサンプル音源のどちらで聴いても旋律・伴奏・打楽器の釣り合いが変わらない。
  const SYNTH_GAIN = { Flute:0.054, Viola:0.090, Cello:0.108, Bass:0.124, Harp:0.140, Guitar:0.102, Bell:0.073, Drums:0.104, Piano:0.115 };
  /* sample-engine の refLevel(PROFILES と同じ値。読めないときの既定) */
  function refLevel(inst){
    const P = root.SampleEngine && root.SampleEngine.PROFILES;
    return (P && P[inst] && P[inst].refLevel) || 0.1;
  }
  const hz = m=>440 * Math.pow(2, (m - 69) / 12);

  function noiseBuffer(ctx, seconds, seed, channels){
    const r = Core.rng(seed), len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const b = ctx.createBuffer(channels || 1, len, ctx.sampleRate);
    for(let c = 0; c < (channels || 1); c++){ const d = b.getChannelData(c); for(let i = 0; i < len; i++) d[i] = r() * 2 - 1; }
    return b;
  }
  function impulse(ctx, seconds, decay, seed){
    const r = Core.rng(seed), len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for(let c = 0; c < 2; c++){
      const d = b.getChannelData(c);
      // 初期反射を少し遅らせ(8 ms)、高域ほど早く消えるよう 2 段の減衰で暗めの石造りの響きにする
      const pre = Math.floor(ctx.sampleRate * 0.008);
      let lp = 0;
      for(let i = pre; i < len; i++){
        const x = (r() * 2 - 1) * Math.pow(1 - i / len, decay);
        lp = lp + (x - lp) * (0.55 - 0.35 * i / len);
        d[i] = lp;
      }
    }
    return b;
  }

  /* Karplus-Strong の撥弦。音程・楽器ごとにバッファを作り置く(同じ音は再利用) */
  function pluckBuffer(ctx, cache, inst, midi){
    const key = inst + ':' + midi;
    if(cache.has(key)) return cache.get(key);
    const rate = ctx.sampleRate, f = hz(midi);
    const seconds = inst === 'Harp' ? 3.2 : 1.8;
    const len = Math.floor(rate * seconds), period = Math.max(2, Math.round(rate / f));
    const b = ctx.createBuffer(1, len, rate), d = b.getChannelData(0);
    const r = Core.rng(Core.hashStr(key));
    const ring = new Float32Array(period);
    // 弾く位置: 励起の雑音を軽く低域通過(ナイロン弦・ハープの柔らかい爪)
    let lp = 0;
    const soft = inst === 'Harp' ? 0.45 : 0.6;
    for(let i = 0; i < period; i++){ lp += ((r() * 2 - 1) - lp) * soft; ring[i] = lp; }
    // 減衰: 高い音ほど早く消える。ハープは長く、リュートは短く乾いた余韻
    const decay = inst === 'Harp' ? 0.9965 : 0.9925;
    const stretch = Math.pow(decay, Math.max(0, (midi - 48) / 24));
    let idx = 0, prev = 0;
    for(let i = 0; i < len; i++){
      const cur = ring[idx];
      const next = (cur + prev) * 0.5 * stretch;
      prev = cur;
      ring[idx] = next;
      d[i] = cur;
      idx = (idx + 1) % period;
    }
    // 頭のクリックを避ける 2 ms のフェードイン
    const fi = Math.floor(rate * 0.002);
    for(let i = 0; i < fi; i++) d[i] *= i / fi;
    cache.set(key, b);
    return b;
  }

  function create(ctx, options){
    const o = options || {};
    let song = o.song;
    let phase = o.phase || 1;
    let mode = o.mode || 'synth';
    let mix = { ...Core.DEFAULT_MIX, ...(o.mix || {}) };
    let trackState = o.trackState || { volume:{}, mute:{}, solo:{} };
    let guard = o.guard !== false;
    const out = o.destination || ctx.destination;
    const pluckCache = new Map();
    const voices = new Set();
    const seed = o.seed || 1;

    // ---- グラフ ----
    const master = ctx.createGain(); master.gain.value = o.masterGain != null ? o.masterGain : 0.9;
    let tailNode = master;
    if(!o.noCompressor && ctx.createDynamicsCompressor){
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 2.5; comp.attack.value = 0.01; comp.release.value = 0.25;
      master.connect(comp); tailNode = comp;
    }
    tailNode.connect(out);

    const buses = {}, analysers = {}, reverbs = {};
    for(const layer of Core.LAYERS){
      const g = ctx.createGain(); g.connect(master); buses[layer] = g;
      if(ctx.createAnalyser && !o.offline){ const a = ctx.createAnalyser(); a.fftSize = 1024; g.connect(a); analysers[layer] = a; }
      if(layer !== 'ambience'){
        const conv = ctx.createConvolver();
        conv.buffer = impulse(ctx, layer === 'melody' ? 2.6 : 2.2, 2.6, seed + (layer === 'melody' ? 11 : 23));
        const wet = ctx.createGain(); wet.gain.value = 0.9;
        conv.connect(wet); wet.connect(g);
        reverbs[layer] = conv;
      }
    }

    const trackNodes = new Map();   // track.id -> {gain, send}
    function nodesFor(tr){
      if(trackNodes.has(tr.id)) return trackNodes.get(tr.id);
      const gain = ctx.createGain();
      let tail = gain;
      if(ctx.createStereoPanner){ const p = ctx.createStereoPanner(); p.pan.value = tr.pan || 0; gain.connect(p); tail = p; }
      tail.connect(buses[tr.role] || buses.accomp);
      let send = null;
      if(reverbs[tr.role] && tr.reverb > 0){ send = ctx.createGain(); send.gain.value = tr.reverb; tail.connect(send); send.connect(reverbs[tr.role]); }
      const n = { gain, send, input:ctx.createGain() };
      n.input.connect(gain);
      trackNodes.set(tr.id, n);
      return n;
    }
    const ambNodes = new Map();     // amb.id -> gain
    function ambNode(a){
      if(ambNodes.has(a.id)) return ambNodes.get(a.id);
      const g = ctx.createGain(); g.connect(buses.ambience); ambNodes.set(a.id, g); return g;
    }

    function applyGains(ramp){
      const t = ctx.currentTime, b = Core.busGains(mix, { guard });
      for(const layer of Core.LAYERS) setParam(buses[layer].gain, b[layer], t, ramp);
      for(const tr of song.tracks) setParam(nodesFor(tr).gain.gain, Core.trackGain(tr, trackState), t, ramp);
      for(const a of song.ambience){
        const solo = trackState.solo || {}, anySolo = Object.keys(solo).some(k=>solo[k]);
        const muted = (trackState.mute || {})[a.id] || (anySolo && !solo[a.id]);
        const vol = trackState.volume && trackState.volume[a.id] != null ? trackState.volume[a.id] : a.volume;
        setParam(ambNode(a).gain, muted ? 0 : vol, t, ramp);
      }
      return b;
    }
    function setParam(p, v, t, ramp){
      if(!ramp){ p.value = v; return; }
      try{ p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + 0.06); }catch(e){ p.value = v; }
    }
    applyGains(false);

    function track(v){ voices.add(v); return v; }

    // ---- 合成音 ----
    function synthNote(tr, n, when, dur, dest){
      const inst = tr.instrument, vel = n.v, peak = (SYNTH_GAIN[inst] || 0.15) * vel;
      if(inst === 'Harp' || inst === 'Guitar' || inst === 'Piano'){
        const src = ctx.createBufferSource(); src.buffer = pluckBuffer(ctx, pluckCache, inst === 'Piano' ? 'Harp' : inst, n.m);
        const g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = (inst === 'Guitar' ? 2600 : 4200) * (0.6 + 0.4 * vel);
        const ring = inst === 'Harp' ? Math.max(dur + 0.6, 1.6) : Math.max(dur + 0.15, 0.4);
        const end = when + Math.min(ring, src.buffer.duration);
        g.gain.setValueAtTime(peak, when);
        g.gain.setValueAtTime(peak, Math.max(when, end - 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        src.connect(lp).connect(g).connect(dest);
        src.start(when); src.stop(end + 0.02);
        return track({ src, g, end });
      }
      if(inst === 'Bell'){
        const parts = [[1, 1, 3.2], [2.76, 0.45, 1.6], [5.40, 0.22, 0.9], [8.93, 0.08, 0.5]];
        const g = ctx.createGain(); g.gain.value = peak; g.connect(dest);
        let end = when;
        for(const [ratio, amp, life] of parts){
          const os = ctx.createOscillator(); os.type = 'sine'; os.frequency.value = hz(n.m) * ratio;
          const pg = ctx.createGain();
          pg.gain.setValueAtTime(0.0001, when);
          pg.gain.exponentialRampToValueAtTime(amp, when + 0.004);
          pg.gain.exponentialRampToValueAtTime(0.0001, when + life);
          os.connect(pg).connect(g); os.start(when); os.stop(when + life + 0.02);
          end = Math.max(end, when + life);
        }
        return track({ g, end });
      }
      if(inst === 'Drums'){
        const kick = n.m === 36, g = ctx.createGain(); g.connect(dest);
        const os = ctx.createOscillator(); os.type = 'sine';
        os.frequency.setValueAtTime(kick ? 105 : 230, when);
        os.frequency.exponentialRampToValueAtTime(kick ? 52 : 170, when + (kick ? 0.22 : 0.1));
        const og = ctx.createGain();
        og.gain.setValueAtTime(peak * (kick ? 1 : 0.35), when);
        og.gain.exponentialRampToValueAtTime(0.0001, when + (kick ? 0.4 : 0.16));
        os.connect(og).connect(g); os.start(when); os.stop(when + 0.45);
        const ns = ctx.createBufferSource(); ns.buffer = noiseOne;
        const bp = ctx.createBiquadFilter(); bp.type = kick ? 'lowpass' : 'bandpass';
        bp.frequency.value = kick ? 500 : 1300; bp.Q.value = kick ? 0.7 : 0.9;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(peak * (kick ? 0.35 : 0.8), when);
        ng.gain.exponentialRampToValueAtTime(0.0001, when + (kick ? 0.08 : 0.18));
        ns.connect(bp).connect(ng).connect(g); ns.start(when, (n.t * 0.137) % 0.5); ns.stop(when + 0.2);
        return track({ g, end:when + 0.45 });
      }
      // 管・弦: ゆるい立ち上がり、遅れて掛かるビブラート、息/弓の雑音
      const flute = inst === 'Flute';
      const attack = flute ? 0.07 : inst === 'Bass' ? 0.06 : 0.1;
      const release = flute ? 0.12 : inst === 'Bass' ? 0.18 : 0.25;
      const cutoff = { Flute:3200, Viola:2300, Cello:1500, Bass:620 }[inst] || 1800;
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = cutoff * (0.7 + 0.3 * vel); lp.Q.value = 0.6;
      lp.connect(g); g.connect(dest);
      const end = when + Math.max(dur, attack + 0.02) + release;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + attack);
      g.gain.setValueAtTime(peak, Math.max(when + attack, end - release));
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      const vib = ctx.createOscillator(); vib.frequency.value = flute ? 5.0 : 5.6;
      const vibDepth = ctx.createGain();
      vibDepth.gain.setValueAtTime(0, when);
      vibDepth.gain.linearRampToValueAtTime(flute ? 7 : 9, when + Math.min(0.45, dur * 0.6));   // ビブラートは音の途中から
      vib.connect(vibDepth); vib.start(when); vib.stop(end + 0.02);
      const types = flute ? [['sine', 0, 1], ['triangle', 0, 0.25]] : [['sawtooth', -6, 0.5], ['sawtooth', 6, 0.5]];
      for(const [type, det, amp] of types){
        const os = ctx.createOscillator(); os.type = type; os.frequency.value = hz(n.m); os.detune.value = det;
        vibDepth.connect(os.detune);
        const og = ctx.createGain(); og.gain.value = amp;
        os.connect(og).connect(lp); os.start(when); os.stop(end + 0.02);
      }
      // 息 / 弓の雑音(ごく小さく)
      const ns = ctx.createBufferSource(); ns.buffer = noiseOne; ns.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, hz(n.m) * (flute ? 2 : 3)); bp.Q.value = flute ? 1.2 : 0.8;
      const ng = ctx.createGain(); ng.gain.value = flute ? 0.07 : 0.03;
      ns.connect(bp).connect(ng).connect(g); ns.start(when, (n.t * 0.311) % 0.5); ns.stop(end + 0.02);
      return track({ g, end });
    }
    const noiseOne = noiseBuffer(ctx, 1.0, seed + 101, 1);

    function playNote(tr, n, when, secPerBeat){
      const dest = nodesFor(tr).input;
      const dur = n.d * secPerBeat;
      if(mode === 'sample' && root.SampleEngine){
        const v = root.SampleEngine.play(ctx, tr.instrument, n.m, when, dur, Core.noteLevel(refLevel(tr.instrument), n.v), { destination:dest });
        if(v){ stats.sample++; return track({ stop:at=>v.stop(at), end:v.end }); }
      }
      stats.synth++;
      return synthNote(tr, n, when, dur, dest);
    }
    const stats = { sample:0, synth:0 };

    /* [fromBeat, toBeat) の音を、拍 fromBeat が ctx 時刻 when に来るように予約する */
    function schedule(fromBeat, toBeat, when){
      const spb = Core.beatSec(song);
      const list = Core.eventsInRange(song, fromBeat, toBeat, phase);
      for(const { track:tr, note:n } of list) playNote(tr, n, when + (n.t - fromBeat) * spb, spb);
      // 環境音の単発(小節ごとに決まった種)
      const bpb = song.beatsPerBar;
      for(let bar = Math.floor(fromBeat / bpb); bar * bpb < toBeat; bar++){
        for(const a of Core.activeAmbience(song, phase)){
          for(const ev of Core.ambienceEvents(song, a, bar)){
            if(ev.t >= fromBeat && ev.t < toBeat) ambienceEvent(a, ev, when + (ev.t - fromBeat) * spb);
          }
        }
      }
      return list.length;
    }

    // ---- 環境音 ----
    function ambienceEvent(a, ev, when){
      const dest = ambNode(a);
      let tail = dest;
      if(ctx.createStereoPanner){ const p = ctx.createStereoPanner(); p.pan.value = ev.pan || 0; p.connect(dest); tail = p; }
      if(a.kind === 'birds'){
        // 遠くの小鳥: 短い 2 音。高域を少し落として遠くに置く(SE の distantBird と同じくらい控えめ)
        for(let i = 0; i < ev.count; i++){
          const t = when + i * 0.16, os = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
          os.type = 'sine';
          os.frequency.setValueAtTime(ev.pitch, t);
          os.frequency.exponentialRampToValueAtTime(ev.pitch * 1.22, t + 0.05);
          os.frequency.exponentialRampToValueAtTime(ev.pitch * 0.92, t + 0.11);
          lp.type = 'lowpass'; lp.frequency.value = 3200;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          os.connect(lp).connect(g).connect(tail); os.start(t); os.stop(t + 0.14);
        }
      } else if(a.kind === 'leaves'){
        const s = ctx.createBufferSource(); s.buffer = noiseOne; s.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(0.10, when + ev.len * 0.4); g.gain.linearRampToValueAtTime(0.0001, when + ev.len);
        s.connect(bp).connect(g).connect(tail); s.start(when, ev.t % 0.7); s.stop(when + ev.len + 0.02);
      } else if(a.kind === 'water'){
        const os = ctx.createOscillator(), g = ctx.createGain();
        os.frequency.setValueAtTime(ev.pitch, when); os.frequency.exponentialRampToValueAtTime(ev.pitch * 0.55, when + 0.06);
        g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(0.06, when + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
        os.connect(g).connect(tail); os.start(when); os.stop(when + 0.1);
      }
    }

    /* 環境音のベッド(風・地鳴り)。from〜to 秒、頭と終わりは fade 秒の等パワーのフェード */
    let beds = [];
    function startBeds(from, to, fade){
      stopBeds(from);
      const f = fade == null ? 1.5 : fade;
      for(const a of Core.activeAmbience(song, phase)){
        if(a.kind !== 'wind' && a.kind !== 'rumble') continue;
        const dest = ambNode(a);
        for(let ch = 0; ch < 2; ch++){
          const src = ctx.createBufferSource(); src.buffer = bedNoise; src.loop = true;
          const flt = ctx.createBiquadFilter();
          const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
          const amp = ctx.createGain(), ampLfo = ctx.createOscillator(), ampLfoGain = ctx.createGain();
          const env = ctx.createGain();
          if(a.kind === 'wind'){
            flt.type = 'bandpass'; flt.frequency.value = ch ? 620 : 480; flt.Q.value = 0.55;
            lfo.frequency.value = ch ? 0.061 : 0.083; lfoGain.gain.value = 230;
            ampLfo.frequency.value = ch ? 0.097 : 0.131; ampLfoGain.gain.value = 0.05; amp.gain.value = 0.10;
          } else {
            flt.type = 'lowpass'; flt.frequency.value = ch ? 95 : 120; flt.Q.value = 0.8;
            lfo.frequency.value = ch ? 0.043 : 0.057; lfoGain.gain.value = 30;
            ampLfo.frequency.value = ch ? 0.071 : 0.089; ampLfoGain.gain.value = 0.18; amp.gain.value = 0.42;
          }
          lfo.connect(lfoGain).connect(flt.frequency);
          ampLfo.connect(ampLfoGain).connect(amp.gain);
          let tail = env;
          if(ctx.createStereoPanner){ const p = ctx.createStereoPanner(); p.pan.value = ch ? 0.6 : -0.6; env.connect(p); tail = p; }
          tail.connect(dest);
          src.connect(flt).connect(amp).connect(env);
          // 等パワーのフェード(書き出しのつなぎ目で、終わりのフェードアウトと頭のフェードインが重なっても大きさが変わらない)
          const steps = 32, curveIn = new Float32Array(steps), curveOut = new Float32Array(steps);
          for(let i = 0; i < steps; i++){ curveIn[i] = Math.sin(i / (steps - 1) * Math.PI / 2); curveOut[i] = Math.cos(i / (steps - 1) * Math.PI / 2); }
          env.gain.value = 0;
          env.gain.setValueCurveAtTime(curveIn, from, f);
          if(to != null){ env.gain.setValueCurveAtTime(curveOut, to, f); }
          const offs = ((ch * 7.3) + (a.kind === 'wind' ? 0 : 3.1)) % 5;
          for(const n of [src, lfo, ampLfo]){ n.start(from, n === src ? offs : undefined); if(to != null) n.stop(to + f + 0.05); }
          beds.push({ src, lfo, ampLfo, env });
        }
      }
    }
    const bedNoise = noiseBuffer(ctx, 6.0, seed + 202, 1);
    function stopBeds(at){
      const t = at != null ? at : ctx.currentTime;
      for(const b of beds){
        try{ b.env.gain.cancelScheduledValues(t); b.env.gain.setValueAtTime(b.env.gain.value, t); b.env.gain.linearRampToValueAtTime(0, t + 0.3); }catch(e){}
        for(const n of [b.src, b.lfo, b.ampLfo]) try{ n.stop(t + 0.35); }catch(e){}
      }
      beds = [];
    }

    /* 予約した音を全部止める(停止ボタン)。at: ctx 時刻 */
    function stopAll(at){
      const t = at != null ? at : ctx.currentTime;
      for(const v of voices){
        try{
          if(v.stop) v.stop(t);
          if(v.g){ v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + 0.04); }
          if(v.src) v.src.stop(t + 0.06);
        }catch(e){}
      }
      voices.clear();
      stopBeds(t);
    }
    // 終わった音を手放す(長い再生でセットが大きくならないように)
    function sweep(){ const t = ctx.currentTime; for(const v of voices) if(v.end != null && v.end < t - 0.5) voices.delete(v); }

    /* 層ごとの今の大きさ(RMS)。UI のメーター */
    const meterBuf = new Float32Array(1024);
    function meters(){
      const out = {};
      for(const layer of Core.LAYERS){
        const a = analysers[layer];
        if(!a){ out[layer] = 0; continue; }
        if(a.getFloatTimeDomainData){ a.getFloatTimeDomainData(meterBuf); out[layer] = Core.rms(meterBuf); }
        else out[layer] = 0;
      }
      return out;
    }

    return {
      ctx, buses, stats,
      get song(){ return song; }, setSong(s){ song = s; applyGains(false); },
      get phase(){ return phase; }, setPhase(p){ phase = p; },
      get mode(){ return mode; }, setMode(m){ mode = m; },
      setMix(m){ mix = { ...mix, ...m }; return applyGains(true); },
      setGuard(g){ guard = g; return applyGains(true); },
      setTrackState(s){ trackState = s; applyGains(true); },
      busGains(){ return Core.busGains(mix, { guard }); },
      schedule, startBeds, stopBeds, stopAll, sweep, meters,
      /* 1 音だけ鳴らす(エディタの試聴) */
      audition(tr, n){ return playNote(tr, n, ctx.currentTime + 0.03, Core.beatSec(song)); },
      activeVoices:()=>voices.size,
      disconnect(){ try{ tailNode.disconnect(); }catch(e){} }
    };
  }

  /* 曲に要るサンプルを読む(mode 'sample' の前に)。戻り値は SampleEngine.status() */
  function ensureSamples(song, phase){
    const SE = root.SampleEngine;
    if(!SE) return Promise.resolve(null);
    const notes = [];
    for(const tr of Core.activeTracks(song, phase)) for(const n of tr.notes) notes.push({ name:tr.instrument, midi:n.m, level:Core.noteLevel(refLevel(tr.instrument), n.v) });
    return SE.ensure(notes);
  }

  /* オフラインで 1 周 + tail 秒を録る(書き出し・検算用)。チャンネルデータ(Float32Array × 2)を返す。
     環境音のベッドは 0〜P で鳴らし、P の後は fade 秒で消える(頭のフェードインと等パワーで重なる) */
  async function renderOffline(song, opts){
    const o = opts || {};
    const rate = o.rate || 44100, tail = o.tail != null ? o.tail : 6;
    const P = Core.durationSec(song);
    const Off = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    const ctx = new Off(2, Math.ceil((P + tail) * rate), rate);
    if(o.mode === 'sample') await ensureSamples(song, o.phase || 1);
    const p = create(ctx, { song, phase:o.phase || 1, mode:o.mode || 'synth', mix:o.mix, trackState:o.trackState, guard:o.guard,
      offline:true, noCompressor:!!o.noCompressor, seed:o.seed || 1 });
    const fade = o.bedFade != null ? o.bedFade : 2.5;
    p.startBeds(0, P, fade);
    p.schedule(0, Core.totalBeats(song), 0);
    const buf = await ctx.startRendering();
    return { period:P, rate, channels:[buf.getChannelData(0), buf.getChannelData(1)], stats:p.stats };
  }

  return { create, ensureSamples, renderOffline, SYNTH_GAIN };
});
