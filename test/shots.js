// Screenshots of Tide Towers in headless Chrome (muted, fake gamepads): title, how-to, joining, building,
// a storm on each town, upgrade cards, pause, and the end screen. Fails (exit 1) on any page error.
// Usage: PWCORE=<dir>/node_modules/playwright-core node test/shots.js . <outDir>
const { chromium } = require(process.env.PWCORE || 'playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const out = process.argv[3] || '/tmp/tide-towers-shots';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(b); });
}).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await p.addInitScript(() => {
    const mk = i => ({ index: i, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    window.__pads = [mk(0), mk(1)];
    navigator.getGamepads = () => window.__pads;
    localStorage.clear();
  });
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(600);
  const shot = async n => { await p.screenshot({ path: path.join(out, n + '.png') }); console.log('shot', n); };
  const pad = async (i, btn, ms) => { await p.evaluate(([i, btn]) => { window.__pads[i].buttons[btn].pressed = true; }, [i, btn]); await p.waitForTimeout(ms || 70);
    await p.evaluate(([i, btn]) => { window.__pads[i].buttons[btn].pressed = false; }, [i, btn]); await p.waitForTimeout(70); };
  const key = async (k, ms) => { await p.keyboard.down(k); await p.waitForTimeout(ms || 70); await p.keyboard.up(k); await p.waitForTimeout(70); };
  const state = () => p.evaluate(() => window.gameHooks.state());

  await shot('01-title');
  await key('Space');                 // keyboard P1 joins
  await pad(1, 0);                    // pad 2 joins as P2
  await key('KeyS'); await key('Space');   // How to play
  await shot('02-howto-1');
  await key('KeyD'); await shot('03-howto-2');
  await key('Space');                 // back
  await key('KeyW');
  await shot('04-title-joined');
  await key('Space');                 // Play
  await p.waitForTimeout(500);
  await shot('05-build-start');
  // P1 builds a little wall with the keyboard, P2 places a pump with the pad
  for (const k of ['KeyS', 'KeyS']) await key(k);
  await key('Space'); await key('KeyD'); await key('Space'); await key('KeyD'); await key('Space');
  await key('KeyE'); await key('KeyD'); await key('Space');     // levee
  await pad(1, 5); await pad(1, 5); await pad(1, 13); await pad(1, 13); await pad(1, 0);  // pump
  await p.waitForTimeout(300);
  await shot('06-built');
  let s = await state(); console.log(JSON.stringify(s));
  if (s.money >= 200) errs.push('building did not spend money: ' + s.money);
  // let a CPU crew help both players so the run goes on; speed through storms
  await p.evaluate(() => { const S = window.TT; S.players.push({ dev: null, name: 'CPU', col: '#ff9a3c', x: 20, y: 4, tool: 0, cpu: TTCpu.makeCpuPlayer(), label: 0 }); S.G.money += 400; });
  await pad(0, 3);                    // Y: start storm now (pad 1 is not joined: use keyboard G instead)
  await key('KeyG');
  await p.waitForTimeout(9000);
  await shot('07-storm-town1');
  await p.evaluate(() => { const G = window.TT.G; G.storm.t = G.storm.dur * 0.5; G.storm.surges.forEach(s => s.t = G.storm.t + 2.4); });
  await p.waitForTimeout(2600);
  await shot('08-surge');
  await key('Escape'); await shot('09-paused'); await key('Escape');
  await p.evaluate(() => { const G = window.TT.G; G.storm.t = G.storm.dur - 0.2; });
  await p.waitForTimeout(800);
  await shot('10-cards');
  s = await state(); if (s.phase !== 'cards') errs.push('expected cards, got ' + s.phase);
  await pad(1, 15); await pad(1, 0);
  await p.waitForTimeout(400);
  await shot('11-after-card');
  // jump to the end of town 1 and on to the other towns
  for (const town of [2, 3]) {
    await p.evaluate(() => { const G = window.TT.G; G.stormInMap = 3; G.startStormNow(); });
    await p.waitForTimeout(400);
    await p.evaluate(() => { const G = window.TT.G; if (G.storm) G.storm.t = G.storm.dur - 0.1; });
    await p.waitForTimeout(800);
    await shot(`12-mapclear-${town}`);
    await key('Space', 100); await p.waitForTimeout(1600); await key('Space', 100);
    await p.waitForTimeout(500);
    await shot(`13-town${town}-build`);
    await p.evaluate(() => { window.TT.G.money += 300; window.TT.G.startStormNow(); });
    await p.waitForTimeout(12000);
    await shot(`14-town${town}-storm`);
    s = await state(); console.log(JSON.stringify(s));
  }
  // force a loss to see the end screen
  await p.evaluate(() => { const G = window.TT.G; G.phase = 'storm'; for (const h of G.houses) { h.hp = 0.01; G.h[h.i] = 1; } });
  await p.waitForTimeout(1200);
  await shot('15-end');
  s = await state(); if (s.screen !== 'end') errs.push('expected end screen, got ' + JSON.stringify(s));
  await p.waitForTimeout(1200); await key('Space'); await p.waitForTimeout(300);
  await shot('16-back-to-title');
  console.log(JSON.stringify(await state()));
  const real = errs.filter(e => !/404|favicon/.test(e));
  console.log('errors:', real.slice(0, 10));
  await b.close(); srv.close();
  process.exit(real.length ? 1 : 0);
});
