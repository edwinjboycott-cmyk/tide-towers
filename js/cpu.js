// CPU Crew: a helper builder for solo play (and the automated play-through test).
// decide(G) returns the next job {x, y, tool, act:'place'|'sell'} or null.
(function (root) {
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function expectedPeak(G) {
    const s = G.storm || G.nextStorm, m = G.map;
    let peak = 0;
    const su = (s.surges[0] && s.surges[0].amp) || 0, fl = (s.floods[0] && s.floods[0].amp) || 0;
    if (m.sea) peak = Math.max(peak, s.tidePeak + su);
    if (m.river) peak = Math.max(peak, s.riverPeak + fl);
    return peak * G.mods.amp;
  }

  function decide(G, budgetKeep) {
    const C = G.COLS, R = G.ROWS, T = G.TOOLS;
    const keep = budgetKeep || 0;
    const money = G.money - keep;
    const peak = expectedPeak(G) + 0.25;
    const ok = (x, y) => x >= 0 && y >= 0 && x < C && y < R;

    // 1. repair badly hurt walls
    let worst = null, wv = 0.55;
    for (let i = 0; i < G.N; i++) {
      const tw = G.tower[i]; if (!tw || !tw.maxhp) continue;
      const f = tw.hp / tw.maxhp; if (f < wv) { wv = f; worst = i; }
    }
    if (worst !== null) { const c = Math.ceil(G.toolCost(G.tower[worst].tool) * 0.4); if (money >= c) return { x: worst % C, y: (worst / C) | 0, tool: 0, act: 'place', why: 'repair' }; }

    // 2. walls in front of threatened houses (sides that face the water)
    const houses = G.houses.filter(h => !h.lost).sort((a, b) => G.g[a.i] - G.g[b.i]);
    for (const H of houses) {
      const hg = G.g[H.i];
      if (hg >= peak) continue; // safe from source water
      for (const [dx, dy] of D4) {
        const x = H.x + dx, y = H.y + dy; if (!ok(x, y)) continue;
        const j = y * C + x;
        if (G.src[j] || G.houseAt[j] >= 0) continue;
        if (G.g[j] >= peak) continue;
        const tw = G.tower[j];
        if (!tw) {
          const needLevee = G.g[j] + T[0].h[0] < peak;
          const ti = needLevee && money >= G.toolCost(1) ? 1 : 0;
          if (G.h[j] > 0.6) continue;
          if (money >= G.toolCost(ti)) return { x, y, tool: ti, act: 'place', why: 'wall' };
          return null; // save up
        }
        if (T[tw.tool].kind === 'wall' && G.g[j] + G.wallH(tw) < peak && tw.lvl < 3) {
          const c = T[tw.tool].up[tw.lvl]; if (money >= c) return { x, y, tool: tw.tool, act: 'place', why: 'raise' };
          return null;
        }
      }
    }

    // 3. pumps near wet houses / puddles
    let best = null, bv = 0.35;
    for (const H of houses) {
      let wet = 0, hasPump = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = H.x + dx, y = H.y + dy; if (!ok(x, y)) continue; const j = y * C + x;
        if (!G.src[j]) wet += G.h[j];
        if (G.tower[j] && T[G.tower[j].tool].kind === 'pump') hasPump = true;
      }
      wet += G.h[H.i] * 4 + (G.storm ? G.rainNow * 60 : 0);
      if (!hasPump && wet > bv) { bv = wet; best = H; }
    }
    if (best && money >= G.toolCost(2)) {
      let spot = null, sv = 1e9;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = best.x + dx, y = best.y + dy; if (!ok(x, y)) continue; const j = y * C + x;
        if (G.tower[j] || G.src[j] || G.houseAt[j] >= 0 || G.h[j] > 0.6) continue;
        const v = G.h[j] - G.g[j] * 0.3 + (dx && dy ? 0 : 0.1);
        if (v < sv) { sv = v; spot = { x, y }; }
      }
      if (spot) return { x: spot.x, y: spot.y, tool: 2, act: 'place', why: 'pump' };
    }

    // 4. upgrade pumps that are working hard
    for (let i = 0; i < G.N; i++) {
      const tw = G.tower[i]; if (!tw || T[tw.tool].kind !== 'pump' || tw.lvl >= 3) continue;
      if (G.pumped[i] > T[2].rate[tw.lvl - 1] * G.mods.pump * 0.8 && money >= T[2].up[tw.lvl] + 20) return { x: i % C, y: (i / C) | 0, tool: 2, act: 'place', why: 'pump+' };
    }
    return null;
  }

  // Cursor-driven CPU player used by the real game: walks to the job, then presses place.
  function makeCpuPlayer() {
    return { job: null, wait: 0.6, step: 0 };
  }
  function tickCpu(G, P, dt, place) {
    const c = P.cpu; c.wait -= dt; c.step -= dt;
    if (!c.job) {
      if (c.wait > 0) return;
      c.job = decide(G, 0); c.wait = 0.5;
      if (!c.job) { c.wait = 1.2; return; }
    }
    if (c.step > 0) return;
    c.step = 0.09;
    const j = c.job;
    if (P.x !== j.x || P.y !== j.y) {
      if (P.x !== j.x) P.x += Math.sign(j.x - P.x); else P.y += Math.sign(j.y - P.y);
      return;
    }
    P.tool = j.tool;
    place(P, j);
    c.job = null; c.wait = 0.45;
  }

  root.TTCpu = { decide, makeCpuPlayer, tickCpu };
})(typeof window !== 'undefined' ? window : globalThis);
