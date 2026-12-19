// All Tide Towers sound is made here with WebAudio (no sound files).
(function (root) {
  let ctx = null, master = null, rainGain = null, noiseBuf = null, musicGain = null;
  let muted = false;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // rain bed: looping filtered noise
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.5;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    src.connect(f); f.connect(rainGain); rainGain.connect(master); src.start();
  }
  function tone(freq, dur, type, vol, slide, when) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, vol, type, sweep, when) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (when || 0);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, dur / 4)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const S = {
    init,
    setRain(v) { if (rainGain) rainGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.22, v), ctx.currentTime, 0.4); },
    move() { tone(520, 0.04, 'square', 0.03); },
    tool() { tone(700, 0.06, 'triangle', 0.1); tone(1050, 0.06, 'triangle', 0.08, 0, 0.05); },
    place(kind) {
      if (kind === 'wall') { noise(0.18, 500, 0.5); tone(110, 0.15, 'sine', 0.3, 60); }
      else if (kind === 'pump') { tone(200, 0.12, 'sawtooth', 0.12, 400); tone(400, 0.15, 'square', 0.08, 800, 0.1); }
      else { tone(660, 0.1, 'sine', 0.18); tone(880, 0.12, 'sine', 0.15, 0, 0.08); }
    },
    upgrade() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.14, 0, i * 0.06)); },
    repair() { noise(0.08, 3000, 0.2, 'highpass'); noise(0.08, 3000, 0.2, 'highpass', 0, 0.12); tone(600, 0.1, 'square', 0.06, 0, 0.2); },
    sell() { tone(900, 0.08, 'square', 0.08); tone(1350, 0.12, 'square', 0.08, 0, 0.07); },
    deny() { tone(160, 0.18, 'square', 0.1, 120); },
    surge() { noise(2.2, 200, 0.55, 'lowpass', 1400); noise(1.6, 900, 0.25, 'bandpass', 300, 0.6); tone(55, 1.2, 'sine', 0.35, 40); },
    thunder() { noise(2.5, 700, 0.6, 'lowpass', 80); noise(0.25, 4000, 0.25, 'highpass'); },
    wallbreak() { noise(0.5, 1200, 0.5, 'lowpass', 150); tone(90, 0.4, 'sawtooth', 0.2, 40); },
    houseHit() { tone(140 + Math.random() * 40, 0.12, 'triangle', 0.1, 90); },
    houseLost() { noise(1.0, 900, 0.6, 'lowpass', 100); tone(220, 0.8, 'sawtooth', 0.18, 55); tone(180, 0.8, 'sawtooth', 0.12, 45, 0.1); },
    stormStart() { tone(110, 0.6, 'sawtooth', 0.12, 80); tone(116, 0.6, 'sawtooth', 0.12, 85); noise(1.5, 300, 0.3, 'lowpass', 2000); },
    stormEnd() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.25, 'triangle', 0.15, 0, i * 0.12)); },
    card() { [659, 784, 988].forEach((f, i) => tone(f, 0.15, 'sine', 0.15, 0, i * 0.07)); },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, 0, i * 0.14)); },
    lose() { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.12, 0, i * 0.3)); },
    // tiny background music: a calm build tune or a tense storm ostinato
    music(t, mode) {
      if (!ctx || muted) return;
      const bpm = mode === 'storm' ? 140 : 96, step = 60 / bpm / 2;
      const k = Math.floor(t / step);
      if (k === S._k) return; S._k = k;
      const calm = [0, 4, 7, 9, 7, 4, 2, 4], tense = [0, 0, 3, 0, 5, 0, 3, 7];
      const seq = mode === 'storm' ? tense : calm, root = mode === 'storm' ? 98 : 196;
      const n = seq[k % 8], f = root * Math.pow(2, n / 12);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = mode === 'storm' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      const tt = ctx.currentTime; g.gain.setValueAtTime(0.5, tt); g.gain.exponentialRampToValueAtTime(0.001, tt + step * 0.9);
      o.connect(g); g.connect(musicGain); o.start(tt); o.stop(tt + step);
      if (k % 8 === 0) { const b = ctx.createOscillator(), bg = ctx.createGain(); b.type = 'sine'; b.frequency.value = root / 2;
        bg.gain.setValueAtTime(0.7, tt); bg.gain.exponentialRampToValueAtTime(0.001, tt + step * 7); b.connect(bg); bg.connect(musicGain); b.start(tt); b.stop(tt + step * 7.5); }
    },
  };
  root.TTAudio = S;
})(window);
