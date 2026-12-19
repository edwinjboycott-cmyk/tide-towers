// Tide Towers drawing: the neighbourhood grid, water, houses and towers, all drawn with canvas shapes.
(function (root) {
  const T = 52, OX = 16, OY = 90;
  const D = { T, OX, OY };
  const LAND = ['#3c6b9a', '#e2cf8e', '#8fcf6a', '#6fb556', '#5a9a48', '#7d8f4a', '#8f8a5a'];
  let speck = null;

  function landColor(g) { return LAND[Math.min(6, Math.round(g / 0.5))]; }

  D.tileCenter = (x, y) => [OX + x * T + T / 2, OY + y * T + T / 2];

  D.world = function (c, G, t) {
    const C = G.COLS, R = G.ROWS;
    if (!speck) { speck = []; let s = 9; for (let i = 0; i < 24 * 12 * 3; i++) { s = (s * 16807) % 2147483647; speck.push(s / 2147483647); } }
    // ground
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const i = y * C + x, px = OX + x * T, py = OY + y * T;
      if (G.src[i]) continue;
      const g = G.g[i];
      c.fillStyle = landColor(g); c.fillRect(px, py, T, T);
      // grass / sand specks
      c.fillStyle = g <= 0.5 ? 'rgba(160,130,70,0.35)' : 'rgba(30,80,30,0.28)';
      for (let k = 0; k < 3; k++) { const a = speck[(i * 3 + k) % speck.length], b = speck[(i * 7 + k * 5) % speck.length];
        c.fillRect(px + 6 + a * (T - 14), py + 6 + b * (T - 14), 4, 3); }
      // slopes: darken edges that drop to lower neighbours
      c.fillStyle = 'rgba(0,0,0,0.22)';
      if (y + 1 < R && G.g[i + C] < g - 0.01 && !G.src[i + C]) c.fillRect(px, py + T - 5, T, 5);
      if (y + 1 < R && G.src[i + C]) c.fillRect(px, py + T - 4, T, 4);
      if (x + 1 < C && G.g[i + 1] < g - 0.01) c.fillRect(px + T - 3, py, 3, T);
      c.fillStyle = 'rgba(255,255,255,0.12)';
      if (y > 0 && G.g[i - C] < g - 0.01) c.fillRect(px, py, T, 3);
    }
    // open water (sea / river)
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const i = y * C + x; if (!G.src[i]) continue;
      const px = OX + x * T, py = OY + y * T;
      const lvl = G.src[i] === 1 ? G.tide : G.river;
      const sh = 0.5 + 0.5 * Math.sin(t * 2 + x * 0.7 + y * 1.3);
      c.fillStyle = G.src[i] === 1 ? `rgb(${20 + 10 * sh},${70 + lvl * 25 + 12 * sh},${140 + lvl * 20})` : `rgb(${40 + 10 * sh},${90 + 15 * sh},${120 + lvl * 15})`;
      c.fillRect(px, py, T + 0.5, T + 0.5);
      c.strokeStyle = 'rgba(200,235,255,0.35)'; c.lineWidth = 2;
      c.beginPath();
      const wy = py + 14 + ((t * 18 + x * 9) % 30);
      c.moveTo(px + 6, wy); c.quadraticCurveTo(px + 16, wy - 5, px + 26, wy); c.quadraticCurveTo(px + 36, wy + 5, px + 46, wy);
      c.stroke();
    }
    // flood water on land
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const i = y * C + x; if (G.src[i]) continue;
      const h = G.h[i]; if (h < 0.025) continue;
      const px = OX + x * T, py = OY + y * T;
      const a = Math.min(0.88, 0.4 + h * 0.6);
      c.fillStyle = `rgba(${Math.max(10, 50 - h * 30)},${Math.max(70, 140 - h * 50)},${Math.max(170, 235 - h * 30)},${a})`;
      c.fillRect(px, py, T + 0.5, T + 0.5);
      if (h > 0.06) {
        c.strokeStyle = `rgba(220,240,255,${0.18 + 0.15 * Math.sin(t * 3 + i)})`; c.lineWidth = 2;
        const o = (t * 14 + i * 7) % 34;
        c.beginPath(); c.moveTo(px + 8 + o * 0.3, py + 12 + o); c.lineTo(px + 22 + o * 0.3, py + 12 + o); c.stroke();
      }
    }
    // houses and towers stand in the water
    for (const H of G.houses) house(c, G, H, t);
    for (let i = 0; i < G.N; i++) if (G.tower[i]) tower(c, G, i, G.tower[i], t);
    for (const H of G.houses) if (!H.lost && H.wet > 0.05) {
      const px = OX + H.x * T, py = OY + H.y * T, hh = Math.min(T - 8, 6 + H.wet * 34);
      c.fillStyle = 'rgba(40,120,230,0.55)'; c.fillRect(px + 2, py + T - hh, T - 4, hh);
      c.strokeStyle = 'rgba(220,240,255,0.7)'; c.lineWidth = 2; c.beginPath();
      c.moveTo(px + 4, py + T - hh + Math.sin(t * 5 + H.i) * 2); c.lineTo(px + T - 4, py + T - hh - Math.sin(t * 5 + H.i) * 2); c.stroke();
    }
    // grid lines, faint
    c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= C; x++) { c.moveTo(OX + x * T + 0.5, OY); c.lineTo(OX + x * T + 0.5, OY + R * T); }
    for (let y = 0; y <= R; y++) { c.moveTo(OX, OY + y * T + 0.5); c.lineTo(OX + C * T, OY + y * T + 0.5); }
    c.stroke();
    // health bars on top of water
    for (const H of G.houses) if (!H.lost && H.hp < 99.5) bar(c, OX + H.x * T + 6, OY + H.y * T + 3, T - 12, 6, H.hp / 100, H.hp > 50 ? '#5fe36a' : H.hp > 25 ? '#ffc93c' : '#ff4d4d');
    for (let i = 0; i < G.N; i++) { const tw = G.tower[i]; if (tw && tw.maxhp && tw.hp < tw.maxhp * 0.98) { const x = i % C, y = (i / C) | 0; bar(c, OX + x * T + 8, OY + y * T + T - 9, T - 16, 5, tw.hp / tw.maxhp, tw.hp > tw.maxhp * 0.7 ? '#9fd5ff' : tw.hp > tw.maxhp * 0.35 ? '#ffb347' : '#ff4d4d'); } }
  };

  function bar(c, x, y, w, h, f, col) {
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = col; c.fillRect(x, y, w * Math.max(0, f), h);
  }
  D.bar = bar;

  function house(c, G, H, t) {
    const px = OX + H.x * T, py = OY + H.y * T;
    if (H.lost) {
      c.fillStyle = '#6b5e55';
      for (let k = 0; k < 6; k++) c.fillRect(px + 8 + (k * 13) % 34, py + 26 + (k * 7) % 16, 10, 7);
      c.strokeStyle = '#3a302a'; c.lineWidth = 3; c.beginPath(); c.moveTo(px + 10, py + 20); c.lineTo(px + 40, py + 44); c.moveTo(px + 40, py + 22); c.lineTo(px + 14, py + 44); c.stroke();
      return;
    }
    const wob = H.wet > 0.08 ? Math.sin(t * 20 + H.i) * 1.2 : 0;
    const body = `hsl(${H.hue},55%,72%)`, roof = `hsl(${(H.hue + 180) % 360},45%,38%)`;
    c.save(); c.translate(px + wob, py);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(9, 42, 38, 5);
    c.fillStyle = body; c.fillRect(9, 22, 34, 22);
    c.fillStyle = roof; c.beginPath(); c.moveTo(4, 24); c.lineTo(26, 6); c.lineTo(48, 24); c.closePath(); c.fill();
    c.fillStyle = '#5a3a22'; c.fillRect(22, 31, 8, 13);
    const lit = G.phase === 'storm' ? '#ffe680' : '#bfe6ff';
    c.fillStyle = lit; c.fillRect(12, 27, 7, 7); c.fillRect(34, 27, 7, 7);
    c.fillStyle = '#7a4b30'; c.fillRect(35, 9, 5, 9);
    c.restore();
  }

  function tower(c, G, i, tw, t) {
    const x = i % G.COLS, y = (i / G.COLS) | 0, px = OX + x * T, py = OY + y * T;
    const K = G.TOOLS[tw.tool];
    const pop = tw.anim < 0.25 ? 1 + 0.3 * Math.sin(tw.anim / 0.25 * Math.PI) : 1;
    c.save(); c.translate(px + T / 2, py + T / 2); c.scale(pop, pop); c.translate(-T / 2, -T / 2);
    if (K.id === 'sandbag') {
      const rows = tw.lvl + 1, hurt = tw.hp / tw.maxhp;
      for (let r = 0; r < rows; r++) {
        const yy = 40 - r * 9;
        for (let k = 0; k < 3; k++) {
          const xx = 5 + k * 14 + (r % 2) * 6;
          if (xx > 36) continue;
          c.fillStyle = hurt < 0.35 && (k + r) % 2 ? '#9a7d48' : '#d8b46a';
          c.beginPath(); c.ellipse(xx + 7, yy, 8, 5, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#8a6a32'; c.lineWidth = 1.5; c.stroke();
        }
      }
    } else if (K.id === 'levee') {
      const hgt = 18 + tw.lvl * 7;
      c.fillStyle = '#6e767f'; c.beginPath(); c.moveTo(3, 48); c.lineTo(10, 48 - hgt); c.lineTo(42, 48 - hgt); c.lineTo(49, 48); c.closePath(); c.fill();
      c.fillStyle = '#aab3bc'; c.fillRect(10, 48 - hgt, 32, 6);
      c.strokeStyle = 'rgba(40,45,50,0.6)'; c.lineWidth = 1.5;
      for (let k = 1; k < tw.lvl + 1; k++) { c.beginPath(); c.moveTo(7, 48 - k * 9); c.lineTo(45, 48 - k * 9); c.stroke(); }
      if (tw.lvl >= 2) { c.fillStyle = '#ffcc33'; for (let k = 0; k < 3; k++) c.fillRect(13 + k * 10, 49 - hgt, 5, 3); }
      if (tw.hp / tw.maxhp < 0.4) { c.strokeStyle = '#2a2a2a'; c.lineWidth = 2; c.beginPath(); c.moveTo(20, 48 - hgt + 4); c.lineTo(26, 34); c.lineTo(22, 44); c.stroke(); }
    } else if (K.id === 'pump') {
      c.fillStyle = '#333'; c.fillRect(8, 38, 36, 8);
      c.fillStyle = tw.drowned ? '#7a3a33' : '#e8553e'; c.fillRect(8, 16, 30, 24);
      c.fillStyle = '#b33a28'; c.fillRect(8, 16, 30, 5);
      c.fillStyle = '#cfd6dc'; c.fillRect(36, 10, 8, 18); c.fillRect(36, 8, 14, 6);
      c.save(); c.translate(23, 30); c.rotate(tw.drowned ? 0 : t * (6 + tw.lvl * 4) * (G.pumped[i] > 0 ? 1 : 0.2));
      c.fillStyle = '#ffe9a8';
      for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillRect(-2, 0, 4, 8); }
      c.restore();
      if (tw.drowned && Math.floor(t * 4) % 2) { c.fillStyle = '#ff3b3b'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText('!', 26, 12); }
    } else if (K.id === 'garden') {
      c.fillStyle = '#5a3b22'; c.beginPath(); c.ellipse(26, 32, 21, 15, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3f8f3a';
      for (let k = 0; k < 5 + tw.lvl * 2; k++) { const a = k * 2.4, r = 4 + (k * 5) % 12; c.beginPath(); c.arc(26 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.7, 5, 0, Math.PI * 2); c.fill(); }
      const fl = ['#ff7eb6', '#ffe14d', '#b08cff'];
      for (let k = 0; k < tw.lvl * 2 + 1; k++) { const a = k * 1.9 + 0.5, r = 6 + (k * 3) % 10; c.fillStyle = fl[k % 3]; c.beginPath(); c.arc(26 + Math.cos(a) * r, 30 + Math.sin(a) * r * 0.6, 3, 0, Math.PI * 2); c.fill(); }
    }
    c.restore();
    // level pips
    if (tw.lvl > 1) { c.fillStyle = '#fff'; for (let k = 0; k < tw.lvl; k++) { c.beginPath(); c.arc(px + 8 + k * 8, py + 8, 3, 0, Math.PI * 2); c.fill(); } }
  }

  // small icon for HUD / cursors
  D.toolIcon = function (c, ti, x, y, s) {
    const fake = { COLS: 1, TOOLS: TTSim.TOOLS, pumped: [1], phase: '' };
    c.save(); c.translate(x, y); c.scale(s / T, s / T); c.translate(-OX, -OY);
    tower(c, fake, 0, { tool: ti, lvl: 1, hp: 1, maxhp: 1, anim: 1 }, performance.now() / 1000);
    c.restore();
  };

  D.rain = function (c, amount, t, W, H) {
    if (amount <= 0.001) return;
    const n = Math.min(260, Math.floor(amount * 14000));
    c.strokeStyle = 'rgba(190,215,255,0.45)'; c.lineWidth = 1.5;
    c.beginPath();
    for (let k = 0; k < n; k++) {
      const sx = (k * 97.13 + t * 60) % (W + 200) - 100, sy = (k * 61.7 + t * (700 + (k % 5) * 60)) % (H + 40) - 20;
      c.moveTo(sx, sy); c.lineTo(sx - 6, sy + 18);
    }
    c.stroke();
  };

  root.TTDraw = D;
})(window);
