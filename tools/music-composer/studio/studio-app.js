/* MUSIC-AUDIO-REBUILD-001: Studio の画面(index.html)。再生・タイムライン・層ごとの音量・譜面の編集 */
(function(){
  'use strict';
  const Core = window.StudioCore, Songs = window.StudioSongs, Player = window.StudioPlayer;
  const $ = id=>document.getElementById(id);
  const KEY = 'arpg-studio-v1';
  const store = {
    get(k, d){ try{ const v = localStorage.getItem(KEY + ':' + k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
    set(k, v){ try{ localStorage.setItem(KEY + ':' + k, JSON.stringify(v)); }catch(e){} },
    del(k){ try{ localStorage.removeItem(KEY + ':' + k); }catch(e){} }
  };
  const COLORS = { melody:'#f39aae', accomp:'#a9a2ec', ambience:'#8fd3b8' };
  const SOFT = { melody:'#fde3e9', accomp:'#e9e6fc', ambience:'#dcf3ea' };

  // ---- 状態 ----
  /* 音源の既定は合成音(MUSIC-AUDIO-001 決定 #6 / MUSIC-AUDIO-003 の段階導入。既定オフで始め、利用者が選ぶ) */
  const app = {
    songId:store.get('song', 'explore'), source:store.get('source', 'synth'), loop:true,
    song:null, base:null, phase:1, mix:null, trackState:null, guard:true,
    ctx:null, player:null, playing:false, pos:0, sel:null
  };
  if(!Songs.byId(app.songId)) app.songId = 'explore';

  function loadSong(id){
    app.songId = id; store.set('song', id);
    app.base = Core.buildSong(Songs.byId(id));
    const saved = store.get('edit:' + id, null);
    try{ app.song = saved ? Core.importSong(saved, app.base) : clone(app.base); }catch(e){ app.song = clone(app.base); }
    app.mix = store.get('mix:' + id, { ...Core.DEFAULT_MIX });
    app.trackState = store.get('tracks:' + id, { volume:{}, mute:{}, solo:{} });
    app.guard = store.get('guard', true);
    app.phase = Math.min(app.phase, app.song.phases || 1);
    app.pos = 0; app.sel = null;
    if(app.player){ stopPlayback(true); app.player.disconnect(); app.player = null; }
    renderAll();
  }
  const clone = o=>JSON.parse(JSON.stringify(o));
  function save(){
    store.set('edit:' + app.songId, Core.exportSong(app.song));
    store.set('mix:' + app.songId, app.mix);
    store.set('tracks:' + app.songId, app.trackState);
  }

  function ensurePlayer(){
    if(!app.ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      app.ctx = new AC();
      window.SampleEngine && window.SampleEngine.configure({ baseUrl:'../samples/', fallbackCtx:app.ctx });
    }
    if(app.ctx.state !== 'running') app.ctx.resume();
    if(!app.player){
      app.player = Player.create(app.ctx, { song:app.song, phase:app.phase, mode:app.source, mix:app.mix, trackState:app.trackState, guard:app.guard });
      if(app.source === 'sample') loadSamples();
    }
    return app.player;
  }
  function loadSamples(){
    if(!window.SampleEngine){ $('srcStatus').textContent = 'サンプル音源エンジンが読めません(合成音で鳴らします)'; return; }
    window.SampleEngine.configure({ baseUrl:'../samples/', fallbackCtx:app.ctx || undefined });
    $('srcStatus').textContent = 'サンプルを読み込み中…(読み終わるまでの音は合成音)';
    const t0 = performance.now();
    Player.ensureSamples(app.song, app.song.phases || 1).then(st=>{
      const info = window.SampleEngine.loadedInfo();
      const failed = Object.entries(st || {}).filter(([, v])=>v === 'failed' || v === 'partial').map(([k])=>k);
      $('srcStatus').textContent = `サンプル: ${info.files} 音 / ${(info.bytes / 1048576).toFixed(1)} MB(デコード後)/ ${Math.round(performance.now() - t0)} ms` +
        (failed.length ? ` ・読めない楽器は合成音: ${failed.join('、')}` : '');
    });
  }

  // ---- 再生(先読みのスケジューラ。25 ms ごとに 0.3 秒先まで予約) ----
  let timer = null, anchorTime = 0, anchorBeat = 0, nextBeat = 0, endAt = null, startAt = 0;
  const spb = ()=>Core.beatSec(app.song);
  const total = ()=>Core.totalBeats(app.song);
  function startPlayback(){
    const p = ensurePlayer();
    p.setSong(app.song); p.setPhase(app.phase); p.setMode(app.source); p.setMix(app.mix); p.setTrackState(app.trackState); p.setGuard(app.guard);
    const now = app.ctx.currentTime;
    anchorTime = now + 0.08; startAt = anchorTime; anchorBeat = app.pos; nextBeat = app.pos; endAt = null;
    p.startBeds(now + 0.02, null, 1.2);
    app.playing = true;
    clearInterval(timer); timer = setInterval(tick, 25);
    tick();
    $('playBtn').textContent = '⏸'; $('playBtn').setAttribute('aria-label', '一時停止');
  }
  function tick(){
    if(!app.playing) return;
    const ctx = app.ctx, s = spb(), T = total();
    const horizon = ctx.currentTime + 0.3;
    let guardN = 0;
    while(guardN++ < 8){
      const hb = anchorBeat + (horizon - anchorTime) / s;
      if(nextBeat >= hb) break;
      const to = Math.min(hb, T);
      app.player.schedule(nextBeat, to, anchorTime + (nextBeat - anchorBeat) * s);
      nextBeat = to;
      if(nextBeat >= T){
        if(app.loop){ anchorTime += (T - anchorBeat) * s; anchorBeat = 0; nextBeat = 0; }
        else { endAt = anchorTime + (T - anchorBeat) * s; break; }
      }
    }
    app.player.sweep();
  }
  function currentBeat(){
    if(!app.playing || !app.ctx) return app.pos;
    // 再生を押してから最初の音までの 0.08 秒は押した位置のまま(ループの折り返しと取り違えて末尾へ飛ばない)
    if(app.ctx.currentTime < startAt) return app.pos;
    let b = anchorBeat + (app.ctx.currentTime - anchorTime) / spb();
    if(b < 0) b += total();
    return Math.max(0, Math.min(total(), b));
  }
  function stopPlayback(resetPos){
    if(app.playing){ app.pos = currentBeat(); }
    app.playing = false; clearInterval(timer);
    if(app.player) app.player.stopAll();
    if(resetPos) app.pos = 0;
    $('playBtn').textContent = '▶'; $('playBtn').setAttribute('aria-label', '再生');
  }
  function seek(beat){
    const was = app.playing;
    stopPlayback(false);
    app.pos = Math.max(0, Math.min(total() - 0.001, beat));
    if(was) startPlayback();
  }

  // ---- 画面 ----
  function renderAll(){ renderSongSeg(); renderInfo(); renderMixer(); renderEditor(); drawTimeline(); }

  function renderSongSeg(){
    $('songSeg').innerHTML = Songs.DEFS.map(d=>`<button data-song="${d.id}" class="${d.id === app.songId ? 'on' : ''}">${d.subtitle}<small>${d.title}</small></button>`).join('');
    document.querySelectorAll('#srcSeg button').forEach(b=>b.classList.toggle('on', b.dataset.src === app.source));
    $('phaseSeg').style.display = (app.song.phases || 1) > 1 ? 'flex' : 'none';
    document.querySelectorAll('#phaseSeg button').forEach(b=>b.classList.toggle('on', Number(b.dataset.phase) === app.phase));
    if(app.source === 'synth') $('srcStatus').textContent = '合成音(既定)。サンプルを選ぶと CC0 の収録音で鳴らします';
  }
  function renderInfo(){
    const s = app.song, d = Core.durationSec(s);
    $('songInfo').innerHTML = `<b>${s.title}</b> ・ ${s.key} ・ ${s.bpm} BPM ・ ${s.bars} 小節 ・ ${fmt(d)} ループ` +
      (s.game && s.game.worlds ? ` ・ ゲーム: ${s.game.worlds.join('・')}` : s.game && s.game.cue ? ` ・ ゲーム: ${s.game.cue === 'boss' ? 'ボス戦' : '通常戦闘'}` : '');
    $('songMood').textContent = s.mood;
  }
  const fmt = sec=>`${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  function renderMixer(){
    const b = Core.busGains(app.mix, { guard:app.guard });
    $('layers').innerHTML = Core.LAYERS.map(l=>`
      <div class="mixer-layer">
        <div class="lname"><i style="background:${COLORS[l]}"></i>${Core.LAYER_LABEL[l]}</div>
        <input type="range" min="0" max="150" value="${Math.round(app.mix[l] * 100)}" data-layer="${l}" aria-label="${Core.LAYER_LABEL[l]}の音量">
        <div class="val" id="val-${l}">${Math.round(app.mix[l] * 100)}%${b.limited[l] ? '<br><span class="limited">ガード</span>' : ''}</div>
        <div class="meter"><span id="meter-${l}" style="background:${COLORS[l]}"></span></div>
      </div>`).join('');
    $('guard').checked = app.guard;
    const rows = [];
    for(const role of Core.LAYERS){
      const items = role === 'ambience' ? app.song.ambience.map(a=>({ id:a.id, name:a.name, sub:'環境音', volume:a.volume, phase:a.phase }))
        : app.song.tracks.filter(t=>t.role === role).map(t=>({ id:t.id, name:t.name, sub:`${Core.INSTRUMENT_LABEL[t.instrument] || t.instrument}・${Core.LAYER_LABEL[role]}`, volume:t.volume, phase:t.phase }));
      for(const it of items){
        const v = app.trackState.volume[it.id] != null ? app.trackState.volume[it.id] : it.volume;
        rows.push(`<div class="trk">
          <span class="dot" style="background:${COLORS[role]}"></span>
          <div class="nm">${it.name}${it.phase > 1 ? ' <span class="pill">P' + it.phase + '</span>' : ''}<small>${it.sub}</small></div>
          <input type="range" min="0" max="150" value="${Math.round(v * 100)}" data-track="${it.id}" aria-label="${it.name}の音量">
          <button class="tbtn m ${app.trackState.mute[it.id] ? 'on' : ''}" data-mute="${it.id}" aria-label="${it.name}を消音">M</button>
          <button class="tbtn s ${app.trackState.solo[it.id] ? 'on' : ''}" data-solo="${it.id}" aria-label="${it.name}だけ鳴らす">S</button>
        </div>`);
      }
    }
    $('tracks').innerHTML = rows.join('');
  }

  function renderEditor(){
    const sel = app.sel;
    $('editor').classList.toggle('on', !!sel);
    if(!sel) return;
    const { track:t, note:n } = sel, bpb = app.song.beatsPerBar;
    const bar = Math.floor(n.t / bpb) + 1, beat = +(n.t % bpb + 1).toFixed(2);
    $('selInfo').innerHTML = `<span class="pill" style="background:${SOFT[t.role]}">${Core.LAYER_LABEL[t.role]}</span> ${t.name}<br>` +
      `<b>${t.instrument === 'Drums' ? (n.m === 36 ? '低い太鼓' : '高い太鼓') : Core.midiToName(n.m, true)}</b> ・ ${bar} 小節 ${beat} 拍目 ・ 長さ ${n.d} 拍 ・ 強さ ${Math.round(n.v * 100)}%`;
  }

  // ---- タイムライン ----
  const LABEL_W = 96, RULER_H = 26;
  let hitNotes = [];
  function lanes(){
    const out = [];
    for(const role of ['melody', 'accomp']){
      for(const t of app.song.tracks.filter(x=>x.role === role)){
        out.push({ kind:'track', track:t, role, h:role === 'melody' ? 64 : t.instrument === 'Drums' ? 20 : 30 });
      }
    }
    for(const a of app.song.ambience) out.push({ kind:'amb', amb:a, role:'ambience', h:20 });
    return out;
  }
  function drawTimeline(){
    const cv = $('timeline'), box = $('timelineBox');
    const L = lanes(), H = RULER_H + L.reduce((s, l)=>s + l.h, 0) + 8;
    const W = Math.max(box.clientWidth || 600, LABEL_W + total() * 5);
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const T = total(), bpb = app.song.beatsPerBar, ppb = (W - LABEL_W - 8) / T;
    const x = b=>LABEL_W + b * ppb;
    // 小節線・セクション
    g.font = '11px -apple-system, system-ui, sans-serif'; g.textBaseline = 'middle';
    for(let bar = 0; bar <= app.song.bars; bar++){
      g.strokeStyle = bar % 4 === 0 ? '#e2ddf0' : '#f1eef8'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x(bar * bpb) + .5, RULER_H - 4); g.lineTo(x(bar * bpb) + .5, H); g.stroke();
      if(bar < app.song.bars && (ppb * bpb > 18 || bar % 2 === 0)){ g.fillStyle = '#b3aec9'; g.fillText(String(bar + 1), x(bar * bpb) + 3, 8); }
    }
    for(const s of app.song.sections){ g.fillStyle = '#7f77dd'; g.fillText(s.label, x((s.bar - 1) * bpb) + 3, 20); }
    hitNotes = [];
    let y = RULER_H;
    for(const lane of L){
      const active = lane.kind === 'track' ? (lane.track.phase || 1) <= app.phase : (lane.amb.phase || 1) <= app.phase;
      const id = lane.kind === 'track' ? lane.track.id : lane.amb.id;
      const silent = !active || app.trackState.mute[id] || (Object.values(app.trackState.solo).some(Boolean) && !app.trackState.solo[id]);
      g.globalAlpha = silent ? 0.3 : 1;
      g.fillStyle = SOFT[lane.role]; g.fillRect(0, y + 1, LABEL_W - 6, lane.h - 2);
      g.fillStyle = '#35334a'; g.font = (lane.role === 'melody' ? '600 ' : '') + '11px -apple-system, system-ui, sans-serif';
      const label = lane.kind === 'track' ? lane.track.name : lane.amb.name;
      g.fillText(label.length > 9 ? label.slice(0, 8) + '…' : label, 6, y + lane.h / 2);
      if(lane.kind === 'track') drawNotes(g, lane, y, x, ppb);
      else drawAmbience(g, lane, y, x, ppb);
      g.globalAlpha = 1;
      g.strokeStyle = '#f1eef8'; g.beginPath(); g.moveTo(0, y + lane.h + .5); g.lineTo(W, y + lane.h + .5); g.stroke();
      y += lane.h;
    }
    drawPlayhead();
  }
  function drawNotes(g, lane, y, x, ppb){
    const t = lane.track, notes = t.notes;
    if(!notes.length) return;
    const pad = 5, h = lane.h - pad * 2;
    if(t.instrument === 'Drums'){
      for(const n of notes){
        const yy = y + (n.m === 36 ? lane.h * 0.62 : lane.h * 0.3);
        g.fillStyle = COLORS.accomp; g.globalAlpha *= 1;
        g.fillRect(x(n.t), yy - 3, Math.max(2, ppb * 0.35), 6 * Math.max(0.5, n.v));
        hitNotes.push({ x:x(n.t) - 2, y:yy - 5, w:Math.max(6, ppb * 0.4), h:10, track:t, note:n });
      }
      return;
    }
    let lo = Infinity, hi = -Infinity;
    for(const n of notes){ lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
    if(hi - lo < 6){ lo -= 3; hi += 3; }
    const yOf = m=>y + pad + h - (m - lo) / (hi - lo) * h;
    const melody = lane.role === 'melody', nh = melody ? 6 : 4;
    // 旋律は音の高さの線(輪郭)を先に描く。旋律がどこにあるか一目で分かるように
    if(melody){
      g.strokeStyle = 'rgba(243,154,174,.55)'; g.lineWidth = 1.5; g.beginPath();
      let prevEnd = null;
      for(const n of notes){
        const cx = x(n.t), cy = yOf(n.m);
        if(prevEnd && n.t - prevEnd.t < 0.01) g.lineTo(cx, cy); else g.moveTo(cx, cy);
        g.lineTo(x(n.t + n.d), cy);
        prevEnd = { t:n.t + n.d };
      }
      g.stroke();
    }
    for(const n of notes){
      const nx = x(n.t), nw = Math.max(3, n.d * ppb - 1), ny = yOf(n.m) - nh / 2;
      g.fillStyle = COLORS[lane.role];
      roundRect(g, nx, ny, nw, nh, nh / 2); g.fill();
      if(app.sel && app.sel.note === n){ g.strokeStyle = '#35334a'; g.lineWidth = 2; roundRect(g, nx - 1, ny - 1, nw + 2, nh + 2, nh / 2 + 1); g.stroke(); }
      hitNotes.push({ x:nx, y:ny - 4, w:nw, h:nh + 8, track:t, note:n });
    }
  }
  function drawAmbience(g, lane, y, x, ppb){
    const a = lane.amb, vol = app.trackState.volume[a.id] != null ? app.trackState.volume[a.id] : a.volume;
    const bed = a.kind === 'wind' || a.kind === 'rumble';
    g.fillStyle = COLORS.ambience;
    if(bed){
      g.globalAlpha *= 0.25 + 0.5 * Math.min(1, vol);
      roundRect(g, x(0), y + 6, x(total()) - x(0), lane.h - 12, 4); g.fill();
    } else {
      for(let bar = 0; bar < app.song.bars; bar++){
        for(const ev of Core.ambienceEvents(app.song, a, bar)){ g.beginPath(); g.arc(x(ev.t), y + lane.h / 2, 3, 0, Math.PI * 2); g.fill(); }
      }
    }
  }
  function roundRect(g, x, y, w, h, r){
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  let headEl = null;
  function drawPlayhead(){
    const box = $('timelineBox');
    if(!headEl){ headEl = document.createElement('div'); headEl.style.cssText = 'position:absolute;top:0;bottom:0;width:2px;background:#7f77dd;pointer-events:none;border-radius:1px'; box.appendChild(headEl); }
    const W = $('timeline').clientWidth, ppb = (W - LABEL_W - 8) / total();
    headEl.style.left = (LABEL_W + currentBeat() * ppb) + 'px';
  }

  // ---- フレームごと: 再生位置・メーター ----
  function frame(){
    const b = currentBeat(), s = app.song;
    if(app.playing && endAt != null && app.ctx.currentTime > endAt + 0.5){ stopPlayback(true); }
    $('posTime').textContent = `${fmt(b * spb())} / ${fmt(Core.durationSec(s))}`;
    const bar = Math.floor(b / s.beatsPerBar) + 1;
    const sec = [...s.sections].reverse().find(x=>x.bar <= bar);
    $('posBar').textContent = `${Math.min(bar, s.bars)} / ${s.bars} 小節${sec ? ' ・ ' + sec.label : ''}`;
    $('posBarFill').style.width = (b / total() * 100) + '%';
    drawPlayhead();
    if(app.player && app.playing){
      const m = app.player.meters();
      for(const l of Core.LAYERS){ const el = $('meter-' + l); if(el) el.style.width = Math.min(100, m[l] * 600) + '%'; }
    }
    requestAnimationFrame(frame);
  }

  // ---- 操作 ----
  document.addEventListener('click', e=>{
    const t = e.target.closest('button,[data-song]');
    if(!t) return;
    if(t.dataset.song){ loadSong(t.dataset.song); return; }
    if(t.dataset.src){
      app.source = t.dataset.src; store.set('source', app.source);
      if(app.player) app.player.setMode(app.source);
      if(app.source === 'sample'){ if(app.ctx) loadSamples(); else $('srcStatus').textContent = '再生を押すとサンプルを読み込みます'; }
      renderSongSeg(); return;
    }
    if(t.dataset.phase){ app.phase = Number(t.dataset.phase); if(app.player) app.player.setPhase(app.phase); renderSongSeg(); drawTimeline(); return; }
    if(t.dataset.mute){ toggle('mute', t.dataset.mute); return; }
    if(t.dataset.solo){ toggle('solo', t.dataset.solo); return; }
    if(t.dataset.ed){ edit(t.dataset.ed); return; }
  });
  function toggle(kind, id){
    app.trackState[kind][id] = !app.trackState[kind][id];
    if(app.player) app.player.setTrackState(app.trackState);
    save(); renderMixer(); drawTimeline();
  }
  document.addEventListener('input', e=>{
    const t = e.target;
    if(t.dataset.layer){
      app.mix[t.dataset.layer] = Number(t.value) / 100;
      if(app.player) app.player.setMix(app.mix);
      const b = Core.busGains(app.mix, { guard:app.guard });
      for(const l of Core.LAYERS){ const el = $('val-' + l); if(el) el.innerHTML = `${Math.round(app.mix[l] * 100)}%${b.limited[l] ? '<br><span class="limited">ガード</span>' : ''}`; }
      save();
    } else if(t.dataset.track){
      app.trackState.volume[t.dataset.track] = Number(t.value) / 100;
      if(app.player) app.player.setTrackState(app.trackState);
      save(); drawTimeline();
    } else if(t.id === 'guard'){
      app.guard = t.checked; store.set('guard', app.guard);
      if(app.player) app.player.setGuard(app.guard);
      renderMixer();
    }
  });
  $('playBtn').onclick = ()=>{ if(app.playing) stopPlayback(false); else startPlayback(); };
  $('stopBtn').onclick = ()=>{ stopPlayback(true); };
  $('toStart').onclick = ()=>seek(0);
  $('loopBtn').onclick = ()=>{ app.loop = !app.loop; $('loopBtn').style.opacity = app.loop ? 1 : 0.4; };
  $('timeline').addEventListener('click', e=>{
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const hit = hitNotes.find(h=>px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h);
    if(hit){ app.sel = { track:hit.track, note:hit.note }; renderEditor(); drawTimeline(); ensurePlayer().audition(hit.track, hit.note); return; }
    if(px < LABEL_W) return;
    const ppb = (r.width - LABEL_W - 8) / total();
    seek((px - LABEL_W) / ppb);
  });
  function edit(op){
    const sel = app.sel; if(!sel) return;
    const { track:t, note:n } = sel, s = app.song;
    switch(op){
      case 'up': Core.transposeNote(n, 1); break;
      case 'down': Core.transposeNote(n, -1); break;
      case 'oup': Core.transposeNote(n, 12); break;
      case 'odown': Core.transposeNote(n, -12); break;
      case 'left': Core.moveNote(n, -0.5, s); break;
      case 'right': Core.moveNote(n, 0.5, s); break;
      case 'short': Core.resizeNote(n, -0.5, s); break;
      case 'long': Core.resizeNote(n, 0.5, s); break;
      case 'soft': n.v = Core.clamp(n.v - 0.1, 0.1, 1.2); break;
      case 'loud': n.v = Core.clamp(n.v + 0.1, 0.1, 1.2); break;
      case 'dup': {
        const c = { ...n, t:Math.min(n.t + n.d, Core.totalBeats(s) - n.d) };
        Core.addNote(t, c); app.sel = { track:t, note:c }; break;
      }
      case 'del': Core.deleteNote(t, n); app.sel = null; break;
      case 'play': ensurePlayer().audition(t, n); return;
      case 'close': app.sel = null; renderEditor(); drawTimeline(); return;
    }
    if(['up', 'down', 'oup', 'odown', 'soft', 'loud', 'dup'].includes(op) && app.sel) ensurePlayer().audition(app.sel.track, app.sel.note);
    save(); renderEditor(); drawTimeline();
  }
  $('exportBtn').onclick = ()=>{
    const blob = new Blob([JSON.stringify(Core.exportSong(app.song, { mix:app.mix, tracks:app.trackState }), null, 1)], { type:'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `studio-${app.song.id}.json`; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
  };
  $('importFile').onchange = async e=>{
    const f = e.target.files[0]; if(!f) return;
    try{
      const json = JSON.parse(await f.text());
      if(json.id && json.id !== app.songId) loadSong(json.id);
      app.song = Core.importSong(json, app.base);
      if(json.mix && json.mix.mix) app.mix = json.mix.mix;
      if(json.mix && json.mix.tracks) app.trackState = json.mix.tracks;
      save(); if(app.player) app.player.setSong(app.song); renderAll();
    }catch(err){ alert('読み込めません: ' + err.message); }
    e.target.value = '';
  };
  $('resetBtn').onclick = ()=>{
    if(!confirm('この曲の編集と音量を、試作曲の初期値に戻します')) return;
    store.del('edit:' + app.songId); store.del('mix:' + app.songId); store.del('tracks:' + app.songId);
    loadSong(app.songId);
  };
  window.addEventListener('resize', ()=>drawTimeline());
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && app.playing) stopPlayback(false); });

  // 確認・E2E 用(画面の状態を読むだけ)
  window.__studio = { app, currentBeat, drawTimeline, loadSong, startPlayback, stopPlayback, seek, hitNotes:()=>hitNotes.map(h=>({ x:h.x, y:h.y, w:h.w, h:h.h, track:h.track.id, role:h.track.role, t:h.note.t, m:h.note.m })) };

  loadSong(app.songId);
  requestAnimationFrame(frame);
})();
