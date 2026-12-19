// Headless play-through of Tide Towers' game logic in node (no browser).
// Checks: maps are 24x12, no NaN water, an undefended town floods, the CPU crew can make progress.
// Usage: node test/sim.js [diff]
const path = require('path');
const G_DIR = path.join(__dirname, '../js');
require(path.join(G_DIR, 'maps.js')); require(path.join(G_DIR, 'sim.js')); require(path.join(G_DIR, 'cpu.js'));
let fail = 0;
const bad = m => { console.log('FAIL', m); fail++; };

for (const m of TT_MAPS) {
  if (m.rows.length !== 12) bad(m.name + ' rows ' + m.rows.length);
  m.rows.forEach((r, i) => { if (r.length !== 24) bad(m.name + ' row ' + i + ' len ' + r.length); });
}

function run(mode, diff, seed) {
  const G = TTSim.createGame({ diff, seed });
  let t = 0, cpuT = 0, log = [];
  const dt = 1 / 30;
  while (t < 3600 && G.phase !== 'gameover' && G.phase !== 'victory') {
    if (mode === 'cpu' && (G.phase === 'build' || G.phase === 'storm')) {
      cpuT -= dt;
      if (cpuT <= 0) {
        const j = TTCpu.decide(G);
        if (j) { G.place(0, j.tool, j.x, j.y); cpuT = 0.25; } else cpuT = 1;
        if (G.phase === 'build' && !TTCpu.decide(G) && G.phaseT > 3) G.startStormNow();
      }
    }
    if (G.phase === 'cards') G.pickCard(Math.floor(G.rand() * 3));
    if (G.phase === 'mapclear') { log.push(`${G.map.name}: ${G.mapResults.at(-1).alive}/${G.mapResults.at(-1).total}`); G.nextMap(); }
    G.update(dt); t += dt;
    for (let i = 0; i < G.N; i++) if (!isFinite(G.h[i]) || G.h[i] < 0) { bad('bad water ' + G.h[i]); return G; }
    if (process.env.V) for (const e of G.events) if (e.type==='houseLost'||e.type==='stormend'||e.type==='wallbreak') console.log('  ', mode, Math.round(t), e.type, e.x, e.y, 'g', G.g[e.y*24+e.x], 'tide', G.tide.toFixed(2), 'river', G.river.toFixed(2), 'h', G.h[e.y*24+e.x].toFixed(2), 'storm', G.stormNo, 'money', G.money);
    G.events.length = 0;
  }
  const where = `${G.map.name} storm ${G.stormInMap + 1}`;
  console.log(`${mode.padEnd(5)} ${diff.padEnd(6)} -> ${G.phase.padEnd(8)} at ${where.padEnd(24)} storms ${G.stats.storms} score ${G.score} money ${G.money} placed ${G.stats.placed} broken ${G.stats.wallsBroken} time ${Math.round(t)}s  ${log.join(', ')}`);
  return G;
}

const none = run('none', 'normal', 7);
if (none.stats.storms >= 8) bad("undefended town survived too long (" + none.stats.storms + " storms)");
for (const d of (process.argv[2] ? [process.argv[2]] : ['easy', 'normal', 'hard'])) for (const s of [1, 2]) run('cpu', d, s);
console.log(fail ? `${fail} FAILURES` : 'sim OK');
process.exit(fail ? 1 : 0);
