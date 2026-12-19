// Tide Towers: screens, players, HUD, effects and the main loop.
(function () {
  const W = 1280, H = 720;
  const cv = document.getElementById('c'), c = cv.getContext('2d');
  const I = TTInput, A = TTAudio, D = TTDraw, TOOLS = TTSim.TOOLS;
  const PCOL = ['#ffd23f', '#3fd0ff', '#ff6fb5', '#8cff5a'], CPUCOL = '#ff9a3c';
  const DEVNAME = { k1: 'Keys WASD', k2: 'Keys Arrows', p0: 'Pad 1', p1: 'Pad 2', p2: 'Pad 3', p3: 'Pad 4' };
  const DIFFS = ['easy', 'normal', 'hard'], CREW = ['auto', 'on', 'off'];

  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(H * s) + 'px';
  }
  addEventListener('resize', fit); fit();

  const S = {
    screen: 'title', menu: 0, howPage: 0,
    joined: [],                       // devices in join order
    diff: localStorage.getItem('tide.diff') || 'normal',
    crew: localStorage.getItem('tide.crew') || 'auto',
    best: +(localStorage.getItem('tide.best') || 0),
    G: null, players: [], paused: false, pauseSel: 0,
    fx: [], texts: [], banners: [], shake: 0, flash: 0, lightT: 3, t: 0, endT: 0, newBest: false,
  };
  window.TT = S;

  // ---------- helpers
  function txt(s, x, y, size, col, align, weight) {
    c.font = `${weight || 'bold'} ${size}px "Trebuchet MS", "DejaVu Sans", sans-serif`;
    c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText(s, x + 2, y + 3);
    c.fillStyle = col || '#fff'; c.fillText(s, x, y);
  }
  function panel(x, y, w, h, col) {
    c.fillStyle = col || 'rgba(8,22,44,0.86)';
    c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
    c.strokeStyle = 'rgba(140,200,255,0.35)'; c.lineWidth = 2; c.stroke();
  }
  const fmtT = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function particles(x, y, n, col, spd, life, grav) {
    for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random());
      S.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.4, life: life * (0.6 + Math.random() * 0.6), max: life, col, g: grav === undefined ? 600 : grav, r: 2 + Math.random() * 3 }); }
  }
  function floatText(s, x, y, col) { S.texts.push({ s, x, y, col, life: 1.3 }); }
  function banner(s, sub, col, life) { S.banners.push({ s, sub, col: col || '#fff', life: life || 2.6, max: life || 2.6 }); }

  // ---------- starting a game
  function startGame() {
    const G = TTSim.createGame({ diff: S.diff });
    S.G = G; S.players = [];
    S.joined.forEach((d, k) => S.players.push({ dev: d, name: 'P' + (k + 1), col: PCOL[k], x: 4 + k * 5, y: 5, tool: 0, label: 1.5 }));
    const crew = S.crew === 'on' || (S.crew === 'auto' && S.joined.length === 1);
    if (crew) S.players.push({ dev: null, name: 'CPU', col: CPUCOL, x: 20, y: 4, tool: 0, cpu: TTCpu.makeCpuPlayer(), label: 0 });
    S.screen = 'play'; S.paused = false; S.fx = []; S.texts = []; S.banners = [];
    S.newBest = false;
    banner(G.map.name, G.map.blurb + '  Build before the storm!', '#9fe0ff', 3.5);
  }

  function doPlace(P) {
    const ok = S.G.place(S.players.indexOf(P), P.tool, P.x, P.y);
    if (!ok) P.shakeT = 0.25;
  }

  // ---------- events from the simulation -> sound, particles, banners
  function handleEvents() {
    const G = S.G;
    for (const e of G.events) {
      const [cx, cy] = D.tileCenter(e.x, e.y);
      switch (e.type) {
        case 'place': A.place(TOOLS[e.tool].kind); particles(cx, cy + 10, 14, '#c9b07a', 160, 0.5); floatText('-$' + e.cost, cx, cy - 20, '#ffd77a'); S.shake = Math.max(S.shake, 2); break;
        case 'upgrade': A.upgrade(); particles(cx, cy, 20, '#fff6a0', 200, 0.6, 100); floatText('LEVEL ' + e.lvl, cx, cy - 22, '#fff6a0'); break;
        case 'repair': A.repair(); particles(cx, cy, 12, '#9fd5ff', 150, 0.5); floatText('Fixed -$' + e.cost, cx, cy - 22, '#9fd5ff'); break;
        case 'sell': A.sell(); floatText('+$' + e.cost, cx, cy - 20, '#7dff8a'); particles(cx, cy, 10, '#aaa', 120, 0.4); break;
        case 'deny': A.deny(); floatText(e.msg, cx, cy - 22, '#ff8080'); break;
        case 'surge': A.surge(); S.shake = Math.max(S.shake, 14); banner('STORM SURGE!', 'A big wave is coming in', '#7fd4ff', 2); S.wave = 1; break;
        case 'flood': A.surge(); S.shake = Math.max(S.shake, 10); banner('FLASH FLOOD!', 'The river is jumping its banks', '#a6e0a0', 2); break;
        case 'wallbreak': A.wallbreak(); S.shake = Math.max(S.shake, 9); particles(cx, cy, 30, e.tool === 1 ? '#9aa3ad' : '#d8b46a', 260, 0.8); particles(cx, cy, 20, '#7fc0ff', 220, 0.7); floatText('BREACH!', cx, cy - 20, '#ff6b6b'); break;
        case 'houseHit': A.houseHit(); particles(cx, cy + 12, 6, '#bfe4ff', 120, 0.4); break;
        case 'houseLost': A.houseLost(); S.shake = Math.max(S.shake, 16); particles(cx, cy, 40, '#8a6d5a', 300, 1); particles(cx, cy, 25, '#d0e8ff', 260, 0.8);
          banner('HOUSE LOST', `${G.alive()} of ${G.houses.length} still standing`, '#ff6b6b', 1.8); break;
        case 'stormstart': A.stormStart(); S.shake = 6; banner('STORM ' + (G.stormInMap + 1) + ' OF 4', stormDesc(G.storm), '#ffd23f', 2.6); break;
        case 'stormend': A.stormEnd(); banner('STORM PASSED', `+$${e.pay} for the town  •  ${e.alive} houses dry`, '#7dff8a', 2.6); break;
        case 'mapclear': A.win(); break;
        case 'map': break;
        case 'card': A.card(); banner(e.name, 'Upgrade bought. Get building!', '#ffd23f', 2); break;
        case 'gameover': A.lose(); S.shake = 20; endGame(false); break;
        case 'victory': A.win(); endGame(true); break;
      }
    }
    G.events.length = 0;
  }
  function stormDesc(st) {
    const parts = ['Rain ' + dots(st.rain / 0.035)];
    if (st.surges.length) parts.push('Sea ' + dots((st.tidePeak + st.surges[0].amp) / 2.6) + ` (${st.surges.length} surge${st.surges.length > 1 ? 's' : ''})`);
    if (st.floods.length) parts.push('River ' + dots((st.riverPeak + st.floods[0].amp) / 2.6));
    return parts.join('   ');
  }
  const dots = f => { const n = Math.max(1, Math.min(5, Math.round(f * 5))); return '●'.repeat(n) + '○'.repeat(5 - n); };

  function endGame(won) {
    const G = S.G;
    S.screen = 'end'; S.won = won; S.endT = 0;
    if (G.score > S.best) { S.best = G.score; S.newBest = true; localStorage.setItem('tide.best', G.score); }
  }

  // ---------- update per screen
  function update(dt) {
    S.t += dt;
    if (S.screen === 'title') updateTitle();
    else if (S.screen === 'how') { if (I.any('a') || I.any('b') || I.any('start')) { S.screen = 'title'; A.tool(); } if (I.any('right') || I.any('left')) { S.howPage = 1 - S.howPage; A.move(); } }
    else if (S.screen === 'play') updatePlay(dt);
    else if (S.screen === 'end') { S.endT += dt; if (S.endT > 1.5 && (I.any('a') || I.any('start'))) { S.screen = 'title'; A.tool(); } }
    // effects
    for (const p of S.fx) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    S.fx = S.fx.filter(p => p.life > 0);
    for (const t of S.texts) { t.life -= dt; t.y -= 30 * dt; }
    S.texts = S.texts.filter(t => t.life > 0);
    if (S.banners.length && !(S.G && S.G.phase === 'cards' && S.screen === 'play')) { S.banners[0].life -= dt; if (S.banners[0].life <= 0) S.banners.shift(); }
    S.shake = Math.max(0, S.shake - dt * 30); S.flash = Math.max(0, S.flash - dt * 3);
    if (S.wave) S.wave = Math.max(0, S.wave - dt * 0.6);
  }

  function updateTitle() {
    for (const d of I.devs) {
      if (!S.joined.includes(d)) {
        if (I.pressed(d, 'a') || I.pressed(d, 'start') && d[0] === 'p') {
          if (S.joined.length < 4) { S.joined.push(d); A.init(); A.tool(); }
        }
        continue;
      }
      if (I.rep(d, 'up')) { S.menu = (S.menu + 3) % 4; A.move(); }
      if (I.rep(d, 'down')) { S.menu = (S.menu + 1) % 4; A.move(); }
      const lr = I.pressed(d, 'right') ? 1 : I.pressed(d, 'left') ? -1 : 0;
      if (lr && S.menu === 2) { S.diff = DIFFS[(DIFFS.indexOf(S.diff) + lr + 3) % 3]; localStorage.setItem('tide.diff', S.diff); A.move(); }
      if (lr && S.menu === 3) { S.crew = CREW[(CREW.indexOf(S.crew) + lr + 3) % 3]; localStorage.setItem('tide.crew', S.crew); A.move(); }
      if (I.pressed(d, 'b') && S.joined.length > 1) { S.joined.splice(S.joined.indexOf(d), 1); A.sell(); continue; }
      if (I.pressed(d, 'a') || I.pressed(d, 'start')) {
        A.init();
        if (S.menu === 0) { A.tool(); startGame(); return; }
        if (S.menu === 1) { S.screen = 'how'; S.howPage = 0; A.tool(); return; }
        if (S.menu === 2) { S.diff = DIFFS[(DIFFS.indexOf(S.diff) + 1) % 3]; localStorage.setItem('tide.diff', S.diff); A.move(); }
        if (S.menu === 3) { S.crew = CREW[(CREW.indexOf(S.crew) + 1) % 3]; localStorage.setItem('tide.crew', S.crew); A.move(); }
      }
    }
  }

  function updatePlay(dt) {
    const G = S.G;
    const humans = S.players.filter(p => p.dev);
    // pause
    if (S.paused) {
      for (const P of humans) {
        if (I.rep(P.dev, 'up')) { S.pauseSel = (S.pauseSel + 2) % 3; A.move(); }
        if (I.rep(P.dev, 'down')) { S.pauseSel = (S.pauseSel + 1) % 3; A.move(); }
        if (I.pressed(P.dev, 'start')) { S.paused = false; A.tool(); return; }
        if (I.pressed(P.dev, 'a')) {
          A.tool();
          if (S.pauseSel === 0) S.paused = false; else if (S.pauseSel === 1) startGame(); else { S.screen = 'title'; A.setRain(0); }
          return;
        }
      }
      if (I.pressed('k1', 'start')) { S.paused = false; return; }
      A.setRain(0);
      return;
    }
    if (I.any('start')) { S.paused = true; S.pauseSel = 0; A.tool(); return; }

    if (G.phase === 'cards') {
      for (const P of humans) {
        if (I.pressed(P.dev, 'left')) { G.cardSel = (G.cardSel + 2) % 3; A.move(); }
        if (I.pressed(P.dev, 'right')) { G.cardSel = (G.cardSel + 1) % 3; A.move(); }
        if (I.pressed(P.dev, 'a')) { G.pickCard(G.cardSel); break; }
      }
      handleEvents(); return;
    }
    if (G.phase === 'mapclear') {
      if (G.phaseT < 4.5 && I.any('a')) G.nextMap();
      G.update(dt);
      if (G.phase === 'build') { banner(G.map.name, G.map.blurb, '#9fe0ff', 3.5); S.players.forEach((P, k) => { P.x = 6 + k * 4; P.y = 5; if (P.cpu) P.cpu.job = null; }); }
      handleEvents(); return;
    }
    for (const P of S.players) {
      P.label = Math.max(0, P.label - dt); if (P.shakeT) P.shakeT = Math.max(0, P.shakeT - dt);
      if (P.cpu) { TTCpu.tickCpu(G, P, dt, (pl, job) => doPlace(pl)); continue; }
      const d = P.dev;
      if (I.rep(d, 'left')) { P.x = Math.max(0, P.x - 1); A.move(); P.label = 1.2; }
      if (I.rep(d, 'right')) { P.x = Math.min(G.COLS - 1, P.x + 1); A.move(); P.label = 1.2; }
      if (I.rep(d, 'up')) { P.y = Math.max(0, P.y - 1); A.move(); P.label = 1.2; }
      if (I.rep(d, 'down')) { P.y = Math.min(G.ROWS - 1, P.y + 1); A.move(); P.label = 1.2; }
      if (I.pressed(d, 'next')) { P.tool = (P.tool + 1) % 4; A.tool(); P.label = 2; }
      if (I.pressed(d, 'prev')) { P.tool = (P.tool + 3) % 4; A.tool(); P.label = 2; }
      for (let k = 0; k < 4; k++) if (I.pressed(d, 't' + (k + 1))) { P.tool = k; A.tool(); P.label = 2; }
      if (I.pressed(d, 'a')) doPlace(P);
      if (I.pressed(d, 'b')) G.sell(S.players.indexOf(P), P.x, P.y);
      if (I.pressed(d, 'go') && G.phase === 'build') G.startStormNow();
    }
    G.update(dt);
    handleEvents();
    // storm ambience
    const st = G.storm;
    A.setRain(st ? G.rainNow * 9 : 0);
    if (st) {
      S.lightT -= dt;
      if (S.lightT <= 0) { S.lightT = 4 + Math.random() * (10 - G.stormInMap * 1.5); S.flash = 1; S.shake = Math.max(S.shake, 4); setTimeout(() => A.thunder(), 150 + Math.random() * 400); }
    }
    A.music(S.t, st ? 'storm' : 'calm');
  }

  // ---------- drawing
  function draw() {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#061224'; c.fillRect(0, 0, W, H);
    if (S.screen === 'title') return drawTitle();
    if (S.screen === 'how') return drawHow();
    const G = S.G;
    const sx = (Math.random() - 0.5) * S.shake, sy = (Math.random() - 0.5) * S.shake;
    c.save(); c.translate(sx, sy);
    D.world(c, G, S.t);
    if (S.wave > 0) drawWave();
    drawCursors();
    for (const p of S.fx) { c.globalAlpha = Math.max(0, p.life / p.max); c.fillStyle = p.col; c.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
    c.globalAlpha = 1;
    // storm darkness + rain
    if (G.storm) {
      c.fillStyle = `rgba(10,20,45,${0.12 + G.rainNow * 8})`; c.fillRect(0, 0, W, H);
      D.rain(c, G.rainNow, S.t, W, H);
    }
    for (const t of S.texts) { c.globalAlpha = Math.min(1, t.life * 2); txt(t.s, t.x, t.y, 22, t.col); }
    c.globalAlpha = 1;
    c.restore();
    if (S.flash > 0) { c.fillStyle = `rgba(230,240,255,${S.flash * 0.45})`; c.fillRect(0, 0, W, H); }
    drawHud();
    if (S.banners.length && G.phase !== 'cards' && S.screen !== 'end') {
      const b = S.banners[0], a = Math.min(1, b.life * 3, (b.max - b.life) * 6);
      c.globalAlpha = a; panel(W / 2 - 380, 300, 760, 120, 'rgba(6,18,40,0.88)');
      txt(b.s, W / 2, 342, 48, b.col); if (b.sub) txt(b.sub, W / 2, 390, 24, '#d8ecff', 'center', 'normal');
      c.globalAlpha = 1;
    }
    if (G.phase === 'cards') drawCards();
    if (G.phase === 'mapclear') drawMapClear();
    if (S.screen === 'end') drawEnd();
    if (S.paused) drawPause();
  }

  function drawWave() {
    const G = S.G, a = S.wave;
    c.fillStyle = `rgba(200,235,255,${0.35 * a})`;
    for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) {
      const i = y * G.COLS + x; if (G.src[i] !== 1) continue;
      const ph = Math.sin((1 - a) * 12 - x * 0.4 - y * 0.6);
      if (ph > 0.6) c.fillRect(D.OX + x * D.T, D.OY + y * D.T, D.T, D.T);
    }
  }

  function drawCursors() {
    const G = S.G;
    for (const P of S.players) {
      const px = D.OX + P.x * D.T, py = D.OY + P.y * D.T;
      const pv = G.preview(P.tool, P.x, P.y);
      const jig = P.shakeT ? Math.sin(P.shakeT * 80) * 4 : 0;
      // range ring for pumps and gardens
      const i = P.y * G.COLS + P.x, tw = G.tower[i];
      const rangeTool = tw ? TOOLS[tw.tool] : TOOLS[P.tool];
      if (rangeTool.kind === 'pump' || rangeTool.kind === 'garden') {
        const R = rangeTool.kind === 'pump' ? rangeTool.r[tw ? tw.lvl - 1 : 0] + 0.5 : 1.5;
        c.strokeStyle = P.col; c.globalAlpha = 0.45; c.setLineDash([8, 6]); c.lineWidth = 2;
        c.beginPath(); c.arc(px + D.T / 2, py + D.T / 2, R * D.T, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      }
      if (pv.kind === 'place') { c.globalAlpha = 0.5; D.toolIcon(c, P.tool, px, py, D.T); c.globalAlpha = 1; }
      const pulse = 0.5 + 0.5 * Math.sin(S.t * 6);
      const bad = pv.kind === 'bad' || pv.kind === 'max' || (pv.cost && pv.cost > G.money);
      c.strokeStyle = bad ? '#ff5a5a' : P.col; c.lineWidth = 4 + pulse * 2;
      c.strokeRect(px + 2 + jig, py + 2, D.T - 4, D.T - 4);
      // corner tag
      c.fillStyle = P.col; c.fillRect(px + jig - 2, py - 2, 30, 18);
      c.font = 'bold 14px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#111'; c.fillText(P.name, px + jig + 1, py + 7);
      // tool label
      if (P.label > 0 || pv.kind === 'upgrade' || pv.kind === 'repair') {
        let s = pv.kind === 'place' ? `${TOOLS[P.tool].name} $${pv.cost}` : pv.kind === 'upgrade' || pv.kind === 'repair' ? `${pv.msg} $${pv.cost}` : pv.msg || TOOLS[P.tool].name;
        if (P.label <= 0 && !(pv.kind === 'upgrade' || pv.kind === 'repair')) s = '';
        if (s) {
          c.font = 'bold 18px sans-serif'; const w = c.measureText(s).width + 16;
          let lx = px + D.T / 2 - w / 2; lx = Math.max(4, Math.min(W - w - 4, lx));
          const below = S.players.indexOf(P) % 2 === 1; const ly = (below && P.y < G.ROWS - 1) || P.y === 0 ? py + D.T + 4 : py - 30;
          c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(lx, ly, w, 26);
          c.fillStyle = bad ? '#ff9a9a' : P.col; c.textAlign = 'left'; c.fillText(s, lx + 8, ly + 14);
        }
      }
    }
  }

  function drawHud() {
    const G = S.G;
    c.fillStyle = 'rgba(6,16,34,0.95)'; c.fillRect(0, 0, W, 84);
    c.fillStyle = 'rgba(120,190,255,0.3)'; c.fillRect(0, 84, W, 2);
    // map + phase
    txt(G.map.name, 16, 22, 22, '#9fe0ff', 'left');
    const sn = Math.min(4, G.stormInMap + 1);
    txt(`Town ${G.mapIndex + 1}/3  •  Storm ${sn}/4`, 16, 50, 18, '#cfe3ff', 'left', 'normal');
    if (G.phase === 'build') {
      txt('BUILD ' + fmtT(G.phaseT), 16, 72, 18, '#7dff8a', 'left');
      txt('Y / G: start storm now', 150, 72, 14, '#9ab', 'left', 'normal');
    } else if (G.phase === 'storm') {
      txt('STORM ' + fmtT(G.phaseT), 16, 72, 18, '#ffd23f', 'left');
      D.bar(c, 150, 67, 190, 9, G.storm.t / G.storm.dur, '#ffd23f');
    }
    // money
    txt('$' + G.money, 440, 32, 40, '#ffe27a');
    txt('Score ' + G.score, 440, 66, 16, '#cfe3ff', 'center', 'normal');
    // houses
    const al = G.alive(), tot = G.houses.length, need = tot - Math.floor(tot * 0.5);
    drawMiniHouse(560, 16); txt(`${al}/${tot}`, 640, 34, 30, al >= need + 2 ? '#fff' : '#ff8080', 'left');
    txt(`lose if under ${need}`, 560, 68, 14, '#9ab', 'left', 'normal');
    // water levels / forecast
    if (G.phase === 'storm' || G.phase === 'build') {
      let x = 760;
      if (G.map.sea) { gauge(x, 'Sea', G.tide); x += 110; }
      if (G.map.river) { gauge(x, 'River', G.river); x += 110; }
      if (G.phase === 'build') {
        txt('Next storm', x + 8, 22, 15, '#ffd23f', 'left');
        const f = stormDesc(G.nextStorm).split('   ');
        f.forEach((s, k) => txt(s, x + 8, 42 + k * 16, 13, '#d8ecff', 'left', 'normal'));
      }
    }
    // players' tools
    let x = W - 16;
    for (let k = S.players.length - 1; k >= 0; k--) {
      const P = S.players[k];
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x - 70, 8, 66, 70);
      c.strokeStyle = P.col; c.lineWidth = 2; c.strokeRect(x - 70, 8, 66, 70);
      D.toolIcon(c, P.tool, x - 62, 14, 48);
      txt(P.name, x - 37, 70, 13, P.col);
      x -= 74;
    }
  }
  function gauge(x, name, lvl) {
    txt(name, x, 20, 14, '#9fe0ff', 'left');
    c.fillStyle = '#123'; c.fillRect(x, 32, 22, 46);
    const f = Math.min(1, lvl / 3);
    c.fillStyle = lvl > 1.5 ? '#ff6b6b' : lvl > 1 ? '#ffb347' : '#4fb2ff'; c.fillRect(x, 78 - 46 * f, 22, 46 * f);
    txt(lvl.toFixed(1) + ' m', x + 30, 58, 18, '#fff', 'left');
  }
  function drawMiniHouse(x, y) {
    c.fillStyle = '#f4c27a'; c.fillRect(x + 6, y + 16, 28, 20);
    c.fillStyle = '#b5483a'; c.beginPath(); c.moveTo(x, y + 18); c.lineTo(x + 20, y); c.lineTo(x + 40, y + 18); c.fill();
  }

  function drawCards() {
    const G = S.G;
    c.fillStyle = 'rgba(0,8,20,0.7)'; c.fillRect(0, 0, W, H);
    txt('Pick an upgrade', W / 2, 150, 46, '#ffd23f');
    txt('Left / right to choose, A / Space / Enter to take it', W / 2, 196, 20, '#cfe3ff', 'center', 'normal');
    G.cards.forEach((cd, k) => {
      const x = 170 + k * 330, y = 250, sel = G.cardSel === k;
      const lift = sel ? -12 - Math.sin(S.t * 5) * 4 : 0;
      panel(x, y + lift, 280, 260, sel ? 'rgba(40,70,120,0.95)' : 'rgba(10,26,50,0.92)');
      if (sel) { c.strokeStyle = '#ffd23f'; c.lineWidth = 5; c.beginPath(); c.roundRect(x, y + lift, 280, 260, 14); c.stroke(); }
      txt(cd.name, x + 140, y + 50 + lift, 30, sel ? '#ffd23f' : '#fff');
      wrap(cd.text, x + 140, y + 120 + lift, 240, 22, '#d8ecff');
    });
  }
  function wrap(s, x, y, w, size, col) {
    c.font = `${size}px sans-serif`;
    const words = s.split(' '); let line = '', yy = y;
    for (const wd of words) { const tt = line ? line + ' ' + wd : wd; if (c.measureText(tt).width > w) { txt(line, x, yy, size, col, 'center', 'normal'); line = wd; yy += size * 1.35; } else line = tt; }
    if (line) txt(line, x, yy, size, col, 'center', 'normal');
  }

  function drawMapClear() {
    const G = S.G, r = G.mapResults[G.mapResults.length - 1];
    c.fillStyle = 'rgba(0,10,24,0.65)'; c.fillRect(0, 0, W, H);
    panel(290, 180, 700, 340);
    txt(r.name + ' is safe!', W / 2, 240, 50, '#7dff8a');
    txt(`${r.alive} of ${r.total} houses made it`, W / 2, 310, 30, '#fff');
    txt(`Town bonus +${r.bonus} points  •  +$100`, W / 2, 360, 24, '#ffe27a', 'center', 'normal');
    txt('Next town: ' + TT_MAPS[G.mapIndex + 1].name, W / 2, 420, 26, '#9fe0ff');
    if (G.phaseT < 4.5) txt('Press A / Space / Enter to go', W / 2, 475, 20, '#cfe3ff', 'center', 'normal');
  }

  function drawPause() {
    c.fillStyle = 'rgba(0,8,20,0.7)'; c.fillRect(0, 0, W, H);
    panel(440, 200, 400, 320);
    txt('PAUSED', W / 2, 250, 50, '#ffd23f');
    ['Resume', 'Restart', 'Quit to title'].forEach((s, k) => txt((S.pauseSel === k ? '▶ ' : '') + s, W / 2, 330 + k * 56, 32, S.pauseSel === k ? '#fff' : '#8aa'));
  }

  function drawEnd() {
    const G = S.G;
    c.fillStyle = 'rgba(0,8,20,0.78)'; c.fillRect(0, 0, W, H);
    panel(240, 90, 800, 560);
    txt(S.won ? 'ALL THREE TOWNS SAVED!' : 'THE TOWN IS UNDER WATER', W / 2, 150, 44, S.won ? '#7dff8a' : '#ff7070');
    txt('Score ' + G.score, W / 2, 220, 56, '#ffe27a');
    txt(S.newBest ? 'NEW BEST!' : 'Best ' + S.best, W / 2, 270, 24, S.newBest ? '#ffd23f' : '#cfe3ff');
    const st = G.stats;
    const lines = [
      `Storms weathered: ${st.storms} of 12   (${S.diff})`,
      ...G.mapResults.map(r => `${r.name}: ${r.alive}/${r.total} houses saved`),
      `Built ${st.placed}  •  Upgrades ${st.upgrades}  •  Repairs ${st.repairs}`,
      `Walls breached ${st.wallsBroken}  •  Houses lost ${st.lostTotal}`,
    ];
    lines.forEach((s, k) => txt(s, W / 2, 330 + k * 40, 24, '#d8ecff', 'center', 'normal'));
    if (S.endT > 1.5) txt('Press A / Space / Enter for the title screen', W / 2, 610, 22, '#fff', 'center', 'normal');
  }

  // ---------- title and how-to
  function titleWater() {
    for (let k = 0; k < 4; k++) {
      c.fillStyle = `rgba(${30 + k * 15},${100 + k * 25},${190 + k * 10},${0.35 + k * 0.15})`;
      c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) c.lineTo(x, 560 + k * 38 + Math.sin(x * 0.012 + S.t * (1.2 + k * 0.4) + k) * 14);
      c.lineTo(W, H); c.fill();
    }
  }
  function drawTitle() {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1f3f'); g.addColorStop(1, '#16457a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    D.rain(c, 0.008, S.t, W, H);
    // towers silhouette
    c.fillStyle = '#0d2a4d';
    [[140, 300], [230, 380], [1010, 340], [1100, 280]].forEach(([x, y]) => { c.fillRect(x, y, 60, 600 - y); c.beginPath(); c.moveTo(x - 10, y); c.lineTo(x + 30, y - 40); c.lineTo(x + 70, y); c.fill(); });
    titleWater();
    const hoverY = Math.sin(S.t * 2) * 6;
    txt('TIDE TOWERS', W / 2, 110 + hoverY, 96, '#7fd4ff');
    txt('Hold back the flood. Save the houses.', W / 2, 180, 26, '#d8ecff', 'center', 'normal');
    const items = ['Play', 'How to play', 'Difficulty: ' + S.diff, 'CPU crew: ' + S.crew + (S.crew === 'auto' ? ' (helps when solo)' : '')];
    items.forEach((s, k) => {
      const sel = S.menu === k && S.joined.length;
      txt((sel ? '▶ ' : '') + s + (sel && k >= 2 ? '  ◀ ▶' : ''), W / 2, 260 + k * 52, sel ? 36 : 30, sel ? '#ffd23f' : '#9fb8d0');
    });
    // join slots
    for (let k = 0; k < 4; k++) {
      const x = 190 + k * 230, y = 480, d = S.joined[k];
      panel(x, y, 210, 70, d ? 'rgba(20,50,90,0.9)' : 'rgba(8,20,40,0.6)');
      if (d) { txt('P' + (k + 1), x + 34, y + 35, 30, PCOL[k]); txt(DEVNAME[d], x + 125, y + 35, 20, '#fff', 'center', 'normal'); }
      else txt(k === 0 ? 'Press A / Space / Enter' : 'Join: A / Space / Enter', x + 105, y + 35, 16, '#7d93ad', 'center', 'normal');
    }
    txt(S.joined.length ? '1-4 players work together. B / R / Backspace leaves.' : 'Press A on a controller, Space (WASD) or Enter (arrows) to join', W / 2, 590, 20, '#d8ecff', 'center', 'normal');
    if (S.best) txt('Best score ' + S.best, W / 2, 690, 20, '#ffe27a', 'center', 'normal');
  }

  function drawHow() {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1f3f'); g.addColorStop(1, '#123866'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    txt('HOW TO PLAY  ' + (S.howPage + 1) + '/2', W / 2, 50, 44, '#7fd4ff');
    if (S.howPage === 0) {
      const L = [
        'Rainstorms, sea surges and river floods hit three towns, four storms each.',
        'Water runs downhill tile by tile. Keep it out of the houses!',
        'More than half the houses flooded = game over.',
        'Between storms you get cash and pick one upgrade card.',
      ];
      L.forEach((s, k) => txt(s, W / 2, 112 + k * 36, 23, '#d8ecff', 'center', 'normal'));
      const tl = [['Sandbags', 'Cheap low wall. Upgrade = taller.'], ['Levee', 'Tall, tough wall for big surges.'], ['Pump', 'Drains puddles nearby (ring).'], ['Rain Garden', 'Soaks up rain around it.']];
      tl.forEach(([n, d], k) => {
        const x = 90 + k * 280, y = 290;
        panel(x, y, 250, 250);
        D.toolIcon(c, k, x + 85, y + 20, 80);
        txt(n, x + 125, y + 130, 26, TOOLS[k].color);
        txt('$' + TOOLS[k].cost, x + 125, y + 165, 22, '#ffe27a');
        wrap(d, x + 125, y + 200, 220, 18, '#d8ecff');
      });
      txt('Walls get worn down by deep water. Press place on a hurt wall to repair it.', W / 2, 590, 20, '#ffd23f', 'center', 'normal');
    } else {
      const rows = [
        ['', 'Keys P1', 'Keys P2', 'Controller'],
        ['Move', 'W A S D', 'Arrows', 'D-pad / stick'],
        ['Place / upgrade / repair', 'Space', 'Enter', 'A'],
        ['Change tool', 'Q / E  or 1-4', '.  /  or Shift', 'X / LB / RB'],
        ['Sell', 'R', 'Backspace', 'B'],
        ['Start storm early', 'G', 'Right Ctrl', 'Y'],
        ['Pause', 'Esc', 'Esc', 'Start'],
      ];
      rows.forEach((r, k) => r.forEach((s, j) => txt(s, [250, 560, 800, 1050][j], 140 + k * 52, k ? 24 : 26, k ? (j ? '#fff' : '#9fe0ff') : '#ffd23f', 'center', k && j ? 'normal' : 'bold')));
      txt('Solo? The orange CPU crew builds alongside you (CPU crew option).', W / 2, 540, 22, '#ff9a3c', 'center', 'normal');
    }
    txt('Left / right: page    A / Space / Enter: back', W / 2, 670, 20, '#cfe3ff', 'center', 'normal');
  }

  // ---------- loop
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    window.__lastDt = dt;
    I.poll(dt);
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.gameHooks = {
    pause: () => { S.paused = true; }, resume: () => { S.paused = false; },
    state: () => S.G ? { screen: S.screen, phase: S.G.phase, map: S.G.map.name, storm: S.G.stormNo, money: S.G.money, score: S.G.score, alive: S.G.alive(), players: S.players.length } : { screen: S.screen },
    startGame, endGame,
  };
})();
