// Input: two keyboard sets and up to 4 gamepads, turned into the same abstract buttons.
// Buttons: up down left right a (place) b (sell) prev next (tool) go (start storm) start (pause)
(function (root) {
  const KEYS = {
    k1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], a: ['Space'], b: ['KeyR'], prev: ['KeyQ'], next: ['KeyE'], go: ['KeyG'], start: ['Escape'],
      t1: ['Digit1'], t2: ['Digit2'], t3: ['Digit3'], t4: ['Digit4'] },
    k2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], a: ['Enter', 'NumpadEnter'], b: ['Backspace', 'Delete'], prev: ['Period'], next: ['Slash', 'ShiftRight'], go: ['ControlRight'], start: ['Pause'],
      t1: ['Numpad1'], t2: ['Numpad2'], t3: ['Numpad3'], t4: ['Numpad4'] },
  };
  const PADMAP = { a: [0], b: [1], prev: [4, 6], next: [2, 5, 7], go: [3], start: [9, 8], up: [12], down: [13], left: [14], right: [15] };
  const down = new Set();
  root.addEventListener('keydown', e => {
    down.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'Slash'].includes(e.code)) e.preventDefault();
  });
  root.addEventListener('keyup', e => down.delete(e.code));
  root.addEventListener('blur', () => down.clear());

  const devs = ['k1', 'k2', 'p0', 'p1', 'p2', 'p3'];
  const prev = {}, cur = {}, held = {};
  const BTN = ['up', 'down', 'left', 'right', 'a', 'b', 'prev', 'next', 'go', 'start', 't1', 't2', 't3', 't4'];
  for (const d of devs) { prev[d] = {}; cur[d] = {}; held[d] = {}; }

  function poll(dt) {
    const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
    for (const d of devs) {
      prev[d] = cur[d]; const c = {};
      if (d[0] === 'k') { for (const b of BTN) c[b] = (KEYS[d][b] || []).some(k => down.has(k)); }
      else {
        const p = pads[+d[1]];
        if (p && p.connected) {
          for (const b in PADMAP) c[b] = PADMAP[b].some(i => p.buttons[i] && p.buttons[i].pressed);
          const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
          if (ax < -0.5) c.left = true; if (ax > 0.5) c.right = true; if (ay < -0.5) c.up = true; if (ay > 0.5) c.down = true;
        }
      }
      cur[d] = c;
      for (const b of BTN) held[d][b] = c[b] ? (held[d][b] || 0) + dt : 0;
    }
  }
  const pressed = (d, b) => !!cur[d][b] && !prev[d][b];
  // menu-style repeat for directions: first press, then every 0.11 s after 0.28 s held
  function rep(d, b) {
    if (pressed(d, b)) return true;
    const h = held[d][b]; if (h < 0.28) return false;
    return Math.floor((h - 0.28) / 0.11) !== Math.floor((h - 0.28 - root.__lastDt) / 0.11);
  }
  const any = b => devs.find(d => pressed(d, b)) || null;
  root.TTInput = { poll, pressed, rep, any, devs, isDown: (d, b) => !!cur[d][b] };
})(window);
