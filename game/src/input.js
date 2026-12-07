// Keyboard and mouse, read as one input state per frame. Movement keys, the
// pass/shoot/switch actions, pause, and the mouse: a click on a teammate
// passes to them, a click on open grass passes to that spot, and holding the
// mouse charges a shot aimed at the cursor.
export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_SWITCH = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_PAUSE = 16;
export const ACTION_RESTART = 32;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, downAt: 0, downX: 0, downY: 0 };
  let clicks = [];

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toWorld(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toWorld(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.downAt = performance.now();
    mouse.downX = p.x;
    mouse.downY = p.y;
  });
  window.addEventListener('mouseup', (event) => {
    if (!mouse.down) return;
    mouse.down = false;
    const p = toWorld(event.clientX, event.clientY);
    const held = (performance.now() - mouse.downAt) / 1000;
    clicks.push({ x: p.x, y: p.y, held, drag: Math.hypot(p.x - mouse.downX, p.y - mouse.downY) });
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    /** Normalised movement vector from WASD / arrows. */
    moveVector() {
      let x = 0;
      let y = 0;
      keys.forEach((code) => {
        const d = MOVE_KEYS[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      });
      const len = Math.hypot(x, y);
      if (len === 0) return { x: 0, y: 0 };
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    /** One-shot actions pressed since the last frame; clears them. */
    takeActions() {
      let actions = 0;
      if (pressed.has('Space') || pressed.has('KeyJ')) actions |= ACTION_PASS;
      if (pressed.has('KeyK') || pressed.has('KeyX')) actions |= ACTION_SHOOT;
      if (pressed.has('KeyQ') || pressed.has('Tab')) actions |= ACTION_SWITCH;
      if (pressed.has('Enter')) actions |= ACTION_CONFIRM;
      if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
      if (pressed.has('KeyR')) actions |= ACTION_RESTART;
      if (pressed.has('KeyM')) actions |= 64; // mute toggle, handled by the caller
      pressed.clear();
      return actions;
    },
    /** Mouse clicks since the last frame; clears them. */
    takeClicks() {
      const out = clicks;
      clicks = [];
      return out;
    },
    /** How long the mouse has been held, for a charged shot; 0 when released. */
    chargeTime() {
      if (!mouse.down) return 0;
      return (performance.now() - mouse.downAt) / 1000;
    },
  };
}
