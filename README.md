# 🌊 Tide Towers

**Sandbags, levees, pumps and rain gardens versus rising flood water - a 1-4 player co-op tower defense made for the living-room TV.**

Three towns, four storms each. Rain, sea surges and river floods push water downhill tile by tile; build defences to keep it
out of the houses. If more than half a town's houses flood, it's game over. Plain HTML + JavaScript, all art drawn in code,
all sound made with Web Audio.

## Quick start
- **Open `index.html` in Chrome or Edge** (plain scripts, works straight from the file).
- Or serve it: `python3 -m http.server 8000` and open http://localhost:8000. F11 for full screen on the TV.

## How to play
- **Towns:** Pelican Point, Willow Creek, Harbor Heights.
- **Before each storm** you get build time (Y / G starts the storm early). After each storm you get cash and pick one of three upgrade cards.
- **Tools:** Sandbags ($8, low wall), Levee ($40, tall tough wall), Pump ($45, drains water in its ring), Rain Garden ($15, soaks up rain). Press place on your own tower to upgrade it (3 levels) or repair it when water wears it down.
- **Players:** 1-4 working together with shared money. Solo players get an orange CPU crew builder by default (title option "CPU crew": auto / on / off). Difficulty: easy / normal / hard.
- **Join** on the title screen: A on a controller, Space (WASD keys) or Enter (arrow keys). B / R / Backspace leaves.

| | Keyboard P1 | Keyboard P2 | Controller |
|---|---|---|---|
| Move cursor | W A S D | Arrows | D-pad / left stick |
| Place / upgrade / repair | Space | Enter | A |
| Change tool | Q / E or 1-4 | . and / (or Right Shift) | X / LB / RB |
| Sell | R | Backspace | B |
| Start storm now | G | Right Ctrl | Y |
| Pause | Esc | Esc | Start |

## How it works
`js/maps.js` (the three towns as height grids), `js/sim.js` (tile-by-tile water flow, rain, surges, towers), `js/cpu.js`
(CPU crew), `js/draw.js` + `js/main.js` (drawing, screens, loop), `js/audio.js`, `js/input.js`. Best score and settings are kept in localStorage.

## Config
Title-screen options only. To add a town, add a height grid to `js/maps.js`.

## Tests (optional)
- `node test/sim.js` - logic play-through in plain Node, no browser: checks the maps, that water never goes bad, that an undefended town floods, and CPU crew games on each difficulty.
- `PWCORE=<dir>/node_modules/playwright-core node test/shots.js . /tmp/tide-towers-shots` - screenshots in headless muted Chrome; fails on any page error.

## Ideas welcome - open an issue
New towns, tools, storm types, balance notes from real players - open an issue or a PR.
