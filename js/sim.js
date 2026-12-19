// Tide Towers core game logic: water simulation, towers, houses, storms, money and phases.
// No DOM here, so test/sim.js can run whole games in node.
(function (root) {
  const COLS = 24, ROWS = 12, N = COLS * ROWS;
  const STORMS_PER_MAP = 4;
  const SUB = 1 / 120;           // fixed water step
  const FLOW = 0.22;             // fraction of level difference moved per step

  const TOOLS = [
    { id: 'sandbag', name: 'Sandbags', key: '1', cost: 8, kind: 'wall', h: [0.8, 1.1, 1.4], hp: [120, 180, 260], up: [0, 12, 20], color: '#d8b46a' },
    { id: 'levee', name: 'Levee', key: '2', cost: 40, kind: 'wall', h: [1.8, 2.3, 2.8], hp: [380, 560, 800], up: [0, 35, 55], color: '#9aa3ad' },
    { id: 'pump', name: 'Pump', key: '3', cost: 45, kind: 'pump', rate: [0.55, 0.9, 1.35], r: [2, 2, 3], up: [0, 40, 60], color: '#e8553e' },
    { id: 'garden', name: 'Rain Garden', key: '4', cost: 15, kind: 'garden', soak: [0.03, 0.05, 0.075], up: [0, 15, 25], color: '#4fbf5a' },
  ];

  const CARDS = [
    { id: 'pumpPower', name: 'Turbo Pumps', text: 'All pumps move 30% more water.' },
    { id: 'wallHp', name: 'Tough Bags', text: 'Sandbags and levees get 35% more strength.' },
    { id: 'cheapBags', name: 'Bulk Sand', text: 'Sandbags cost 3 less (min 5).' },
    { id: 'cheapLevee', name: 'Concrete Deal', text: 'Levees cost 25% less.' },
    { id: 'income', name: 'Town Grant', text: '+20 cash after every storm.' },
    { id: 'repairAll', name: 'Fix-It Crew', text: 'Repair all walls now and heal houses +50.' },
    { id: 'stilts', name: 'House Stilts', text: 'Houses take 30% less flood damage.' },
    { id: 'soak', name: 'Thirsty Soil', text: 'Rain gardens soak 50% more. Ground drains faster.' },
    { id: 'breakwater', name: 'Breakwater', text: 'Storm surges and floods 12% smaller.' },
    { id: 'cash', name: 'Bake Sale', text: '+90 cash right now.' },
  ];

  const DIFF = { easy: { amp: 0.82, cash: 1.25, dmg: 0.7 }, normal: { amp: 1, cash: 1, dmg: 1 }, hard: { amp: 1.15, cash: 0.9, dmg: 1.25 } };

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function stormFor(n, map, diff, rand) {
    const A = DIFF[diff].amp;
    const dur = 40 + 2 * n;
    const surges = [];
    const ns = 1 + Math.floor(n / 3);
    for (let i = 0; i < ns; i++) surges.push({ t: dur * (0.3 + 0.5 * (i + rand() * 0.6) / ns), amp: (0.3 + 0.045 * n) * A, hit: false });
    return {
      n, dur,
      rain: (0.006 + 0.0021 * n) * A,
      tideBase: 0.3, tidePeak: map.sea ? (0.85 + 0.12 * n) * A : 0.3,
      riverBase: 0.4, riverPeak: map.river ? (0.95 + 0.1 * n) * A : 0.4,
      surges: map.sea ? surges : [],
      floods: map.river ? surges.map(s => ({ t: s.t + 2, amp: s.amp * 0.8, hit: false })) : [],
    };
  }

  function createGame(opts) {
    opts = opts || {};
    const G = {
      COLS, ROWS, N, TOOLS, CARDS, STORMS_PER_MAP,
      diff: opts.diff || 'normal',
      rand: rng(opts.seed || (Date.now() & 0xffffff)),
      mapIndex: 0, stormInMap: 0, stormNo: 0,
      money: Math.round(200 * DIFF[opts.diff || 'normal'].cash), score: 0,
      phase: 'build', phaseT: 45, t: 0,
      mods: { pump: 1, wall: 1, bagCost: 0, leveeMul: 1, income: 0, houseDmg: DIFF[opts.diff || 'normal'].dmg, soak: 1, amp: 1 },
      events: [], storm: null, tide: 0.3, river: 0.4, rainNow: 0,
      cards: null, acc: 0,
      stats: { placed: 0, upgrades: 0, repairs: 0, lostTotal: 0, savedTotal: 0, storms: 0, wallsBroken: 0 },
      mapResults: [],
    };
    G.g = new Float32Array(N); G.h = new Float32Array(N); G.src = new Uint8Array(N);
    G.tower = new Array(N).fill(null); G.houseAt = new Int16Array(N).fill(-1);
    G.flux = new Float32Array(N);
    G.pumped = new Float32Array(N); // for visual: water pumped this frame per pump tile

    G.ev = (type, x, y, extra) => { G.events.push(Object.assign({ type, x, y }, extra || {})); };

    G.loadMap = function (mi) {
      const m = root.TT_MAPS[mi];
      G.mapIndex = mi; G.map = m; G.stormInMap = 0;
      G.houses = [];
      G.h.fill(0); G.tower.fill(null); G.houseAt.fill(-1); G.src.fill(0);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const c = m.rows[y][x], i = y * COLS + x;
        if (c === '~') { G.src[i] = 1; G.g[i] = 0; }
        else if (c === 'r') { G.src[i] = 2; G.g[i] = 0; }
        else if (c >= '1' && c <= '5') G.g[i] = (+c) * 0.5;
        else { G.g[i] = (c.charCodeAt(0) - 96) * 0.5; G.houseAt[i] = G.houses.length; G.houses.push({ x, y, i, hp: 100, lost: false, hue: (G.houses.length * 67) % 360, wet: 0 }); }
      }
      G.tide = 0.3; G.river = 0.4;
      for (let i = 0; i < N; i++) if (G.src[i]) G.h[i] = Math.max(0, (G.src[i] === 1 ? G.tide : G.river) - G.g[i]);
      G.distSrc = bfsFromSources();
      G.phase = 'build'; G.phaseT = mi === 0 ? 45 : 40;
      G.nextStorm = stormFor(0 + 2 * mi, m, G.diff, G.rand);
      G.ev('map', 0, 0, { name: m.name });
    };

    function bfsFromSources() {
      const d = new Int16Array(N).fill(999), q = [];
      for (let i = 0; i < N; i++) if (G.src[i]) { d[i] = 0; q.push(i); }
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = i % COLS, y = (i / COLS) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          const j = ny * COLS + nx; if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); }
        }
      }
      return d;
    }

    G.toolCost = function (ti) {
      const t = TOOLS[ti];
      if (t.id === 'sandbag') return Math.max(5, t.cost - G.mods.bagCost);
      if (t.id === 'levee') return Math.round(t.cost * G.mods.leveeMul);
      return t.cost;
    };
    G.wallH = tw => TOOLS[tw.tool].h[tw.lvl - 1];
    G.effGround = i => G.g[i] + (G.tower[i] && TOOLS[G.tower[i].tool].kind === 'wall' ? G.wallH(G.tower[i]) : 0);
    G.surface = i => G.effGround(i) + G.h[i];
    G.alive = () => G.houses.filter(h => !h.lost).length;

    // What would pressing "place" on this tile do? -> {kind:'place'|'upgrade'|'repair'|'max'|'bad', cost, msg}
    G.preview = function (ti, x, y) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return { kind: 'bad', msg: '' };
      const i = y * COLS + x, tw = G.tower[i];
      if (tw) {
        const T = TOOLS[tw.tool];
        if (tw.hp !== undefined && tw.hp < tw.maxhp * 0.7) return { kind: 'repair', cost: Math.ceil(G.toolCost(tw.tool) * 0.4), msg: 'Repair' };
        if (tw.lvl < 3) return { kind: 'upgrade', cost: T.up[tw.lvl], msg: 'Upgrade to L' + (tw.lvl + 1) };
        return { kind: 'max', msg: 'Max level' };
      }
      if (G.src[i]) return { kind: 'bad', msg: 'Open water' };
      if (G.houseAt[i] >= 0) return { kind: 'bad', msg: 'House' };
      if (G.h[i] > 0.6) return { kind: 'bad', msg: 'Too deep' };
      return { kind: 'place', cost: G.toolCost(ti), msg: TOOLS[ti].name };
    };

    G.place = function (p, ti, x, y) {
      if (G.phase !== 'build' && G.phase !== 'storm') return false;
      const pv = G.preview(ti, x, y), i = y * COLS + x;
      if (pv.kind === 'bad' || pv.kind === 'max') { G.ev('deny', x, y, { p, msg: pv.msg }); return false; }
      if (G.money < pv.cost) { G.ev('deny', x, y, { p, msg: 'Need $' + pv.cost }); return false; }
      G.money -= pv.cost;
      if (pv.kind === 'place') {
        const T = TOOLS[ti];
        const tw = { tool: ti, lvl: 1, spent: pv.cost, owner: p, anim: 0 };
        if (T.kind === 'wall') { tw.maxhp = T.hp[0] * G.mods.wall; tw.hp = tw.maxhp; }
        // water standing on the tile gets pushed to neighbours
        G.tower[i] = tw; G.stats.placed++;
        if (G.h[i] > 0 && T.kind === 'wall') spreadOut(i);
        G.ev('place', x, y, { p, tool: ti, cost: pv.cost });
      } else if (pv.kind === 'upgrade') {
        const tw = G.tower[i], T = TOOLS[tw.tool];
        tw.lvl++; tw.spent += pv.cost; tw.anim = 0; G.stats.upgrades++;
        if (T.kind === 'wall') { const f = tw.hp / tw.maxhp; tw.maxhp = T.hp[tw.lvl - 1] * G.mods.wall; tw.hp = Math.max(f, 0.7) * tw.maxhp; }
        G.ev('upgrade', x, y, { p, tool: tw.tool, lvl: tw.lvl, cost: pv.cost });
      } else {
        const tw = G.tower[i]; tw.hp = tw.maxhp; tw.spent += pv.cost; G.stats.repairs++;
        G.ev('repair', x, y, { p, cost: pv.cost });
      }
      return true;
    };

    function spreadOut(i) {
      const x = i % COLS, y = (i / COLS) | 0, nb = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const j = ny * COLS + nx; if (!G.tower[j] || TOOLS[G.tower[j].tool].kind !== 'wall') nb.push(j);
      }
      if (nb.length) for (const j of nb) G.h[j] += G.h[i] / nb.length;
      G.h[i] = 0;
    }

    G.sell = function (p, x, y) {
      if (G.phase !== 'build' && G.phase !== 'storm') return false;
      const i = y * COLS + x, tw = G.tower[i];
      if (!tw) { G.ev('deny', x, y, { p, msg: 'Nothing to sell' }); return false; }
      const back = Math.floor(tw.spent * (G.phase === 'build' ? 0.75 : 0.5));
      G.money += back; G.tower[i] = null;
      G.ev('sell', x, y, { p, cost: back });
      return true;
    };

    G.startStormNow = function () { if (G.phase === 'build') G.phaseT = Math.min(G.phaseT, 0.01); };

    function beginStorm() {
      G.storm = G.nextStorm; G.storm.t = 0;
      G.phase = 'storm'; G.phaseT = G.storm.dur;
      G.ev('stormstart', 0, 0, { n: G.stormNo });
    }

    function endStorm() {
      const alive = G.alive();
      const pay = Math.round((60 + 10 * alive + G.mods.income) * DIFF[G.diff].cash);
      G.money += pay; G.score += 25 * alive; G.stats.storms++;
      G.ev('stormend', 0, 0, { pay, alive });
      G.storm = null; G.stormNo++; G.stormInMap++;
      if (G.stormInMap >= STORMS_PER_MAP) {
        const lost = G.houses.length - alive;
        const bonus = 100 * alive + (lost === 0 ? 300 : 0);
        G.score += bonus; G.money += 100; G.stats.savedTotal += alive;
        G.mapResults.push({ name: G.map.name, alive, total: G.houses.length, bonus });
        if (G.mapIndex + 1 >= root.TT_MAPS.length) { G.phase = 'victory'; G.score += G.money; G.ev('victory', 0, 0); }
        else { G.phase = 'mapclear'; G.phaseT = 6; G.ev('mapclear', 0, 0, { alive, total: G.houses.length, bonus }); }
        return;
      }
      G.nextStorm = stormFor(G.stormInMap + 2 * G.mapIndex, G.map, G.diff, G.rand);
      // offer 3 upgrade cards
      const pool = CARDS.slice(); G.cards = [];
      while (G.cards.length < 3) G.cards.push(pool.splice(Math.floor(G.rand() * pool.length), 1)[0]);
      G.phase = 'cards'; G.cardSel = 1;
    }

    G.pickCard = function (k) {
      if (G.phase !== 'cards') return;
      const c = G.cards[k]; applyCard(c.id);
      G.ev('card', 0, 0, { name: c.name });
      G.cards = null; G.phase = 'build'; G.phaseT = 30;
    };

    function applyCard(id) {
      const M = G.mods;
      if (id === 'pumpPower') M.pump *= 1.3;
      else if (id === 'wallHp') { M.wall *= 1.35; for (const tw of G.tower) if (tw && tw.maxhp) { tw.maxhp *= 1.35; tw.hp *= 1.35; } }
      else if (id === 'cheapBags') M.bagCost += 3;
      else if (id === 'cheapLevee') M.leveeMul *= 0.75;
      else if (id === 'income') M.income += 20;
      else if (id === 'repairAll') { for (const tw of G.tower) if (tw && tw.maxhp) tw.hp = tw.maxhp; for (const h of G.houses) if (!h.lost) h.hp = Math.min(100, h.hp + 50); }
      else if (id === 'stilts') M.houseDmg *= 0.7;
      else if (id === 'soak') M.soak *= 1.5;
      else if (id === 'breakwater') M.amp *= 0.88;
      else if (id === 'cash') G.money += 90;
    }

    G.nextMap = function () { if (G.phase === 'mapclear') { G.loadMap(G.mapIndex + 1); } };

    function levels() {
      const S = G.storm;
      if (!S) { G.tide += (0.3 - G.tide) * 0.01; G.river += (0.4 - G.river) * 0.01; G.rainNow = 0; return; }
      const t = S.t, env = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, t / S.dur))), 0.8);
      const amp = G.mods.amp;
      let tide = S.tideBase + (S.tidePeak - S.tideBase) * env * amp;
      for (const s of S.surges) {
        tide += s.amp * amp * Math.exp(-Math.pow((t - s.t) / 2.6, 2));
        if (!s.hit && t > s.t - 2.5) { s.hit = true; G.ev('surge', 0, 0, {}); }
      }
      const envR = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, t - 4) / S.dur))), 0.8);
      let riv = S.riverBase + (S.riverPeak - S.riverBase) * envR * amp;
      for (const s of S.floods) {
        riv += s.amp * amp * Math.exp(-Math.pow((t - s.t) / 3, 2));
        if (!s.hit && t > s.t - 2.5) { s.hit = true; G.ev('flood', 0, 0, {}); }
      }
      G.tide = tide; G.river = riv;
      G.rainNow = S.rain * (0.35 + 0.65 * env) * amp;
    }

    function waterStep(dt) {
      const g = G.g, h = G.h, src = G.src, F = G.flux;
      const e = G._e || (G._e = new Float32Array(N));
      for (let i = 0; i < N; i++) e[i] = G.effGround(i);
      // sources hold their level
      for (let i = 0; i < N; i++) if (src[i]) h[i] = Math.max(0, (src[i] === 1 ? G.tide : G.river) - g[i]);
      // rain and soaking
      const rain = G.rainNow * dt, soakBase = 0.004 * G.mods.soak * dt;
      for (let i = 0; i < N; i++) if (!src[i]) { h[i] += rain; h[i] = Math.max(0, h[i] - (G.houseAt[i] >= 0 ? soakBase * 5 : soakBase)); }
      F.fill(0);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x, si = e[i] + h[i];
        if (x + 1 < COLS) edge(i, i + 1, si);
        if (y + 1 < ROWS) edge(i, i + COLS, si);
      }
      function edge(i, j, si) {
        const sj = e[j] + h[j];
        if (si > sj) { const f = Math.min(FLOW * (si - sj), h[i] * 0.24); F[i] -= f; F[j] += f; }
        else if (sj > si) { const f = Math.min(FLOW * (sj - si), h[j] * 0.24); F[j] -= f; F[i] += f; }
      }
      for (let i = 0; i < N; i++) { h[i] += F[i]; if (h[i] < 1e-5) h[i] = 0; }
    }

    function towers(dt) {
      const h = G.h;
      G.pumped.fill(0);
      for (let i = 0; i < N; i++) {
        const tw = G.tower[i]; if (!tw) continue;
        tw.anim += dt;
        const T = TOOLS[tw.tool], x = i % COLS, y = (i / COLS) | 0;
        if (T.kind === 'wall') {
          // pressure of water leaning on the wall from any side
          let p = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            const j = ny * COLS + nx; const d = G.g[j] + h[j] - G.g[i];
            if (d > p) p = d;
          }
          const dmg = (2.2 * p * p + (h[i] > 0.02 ? 18 * Math.min(h[i], 1) + 4 : 0)) * dt;
          tw.hp -= dmg;
          if (dmg > 0) tw.hurt = Math.min(1, (tw.hurt || 0) + dmg * 0.05);
          if (tw.hp <= 0) { G.tower[i] = null; G.stats.wallsBroken++; G.ev('wallbreak', x, y, { tool: tw.tool }); }
        } else if (T.kind === 'pump') {
          tw.drowned = h[i] > 1.1;
          if (tw.drowned) continue;
          const R = T.r[tw.lvl - 1]; let tot = 0; const cells = [];
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            if (dx * dx + dy * dy > R * R + 0.6) continue;
            const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            const j = ny * COLS + nx; if (G.src[j] || h[j] <= 0) continue;
            cells.push(j); tot += h[j];
          }
          if (tot <= 0) continue;
          const want = Math.min(tot, T.rate[tw.lvl - 1] * G.mods.pump * dt);
          for (const j of cells) h[j] = Math.max(0, h[j] - want * (h[j] / tot));
          G.pumped[i] = want / dt;
        } else if (T.kind === 'garden') {
          const s = T.soak[tw.lvl - 1] * G.mods.soak * dt;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            const j = ny * COLS + nx; if (!G.src[j]) h[j] = Math.max(0, h[j] - s * (dx || dy ? 0.6 : 1));
          }
        }
      }
    }

    function housesStep(dt) {
      for (const H of G.houses) {
        if (H.lost) continue;
        const d = G.h[H.i];
        H.wet = d;
        if (d > 0.08) {
          H.hp -= (1.5 + 12 * Math.min(d, 1.5)) * G.mods.houseDmg * dt;
          H.dmgT = (H.dmgT || 0) + dt;
          if (H.dmgT > 0.7) { H.dmgT = 0; G.ev('houseHit', H.x, H.y, {}); }
          if (H.hp <= 0) {
            H.hp = 0; H.lost = true; G.stats.lostTotal++;
            G.ev('houseLost', H.x, H.y, {});
            const lost = G.houses.length - G.alive();
            if (lost > Math.floor(G.houses.length * 0.5)) { G.phase = 'gameover'; G.ev('gameover', 0, 0); }
          }
        }
      }
    }

    G.update = function (dt) {
      dt = Math.min(dt, 0.1);
      G.t += dt;
      if (G.phase === 'cards' || G.phase === 'gameover' || G.phase === 'victory') return;
      if (G.phase === 'mapclear') { G.phaseT -= dt; if (G.phaseT <= 0) G.nextMap(); return; }
      if (G.phase === 'build') { G.phaseT -= dt; if (G.phaseT <= 0) beginStorm(); }
      else if (G.phase === 'storm') { G.storm.t += dt; G.phaseT = G.storm.dur - G.storm.t; }
      G.acc += dt;
      while (G.acc >= SUB) {
        G.acc -= SUB;
        levels(); waterStep(SUB); towers(SUB); housesStep(SUB);
        if (G.phase === 'gameover') return;
      }
      if (G.phase === 'storm' && G.storm.t >= G.storm.dur) endStorm();
    };

    G.forecast = () => G.nextStorm;
    G.loadMap(0);
    return G;
  }

  root.TTSim = { createGame, TOOLS, CARDS, COLS, ROWS };
})(typeof window !== 'undefined' ? window : globalThis);
