// Sunset Cup Soccer — keyboard and mouse, read once per frame.
// Arrow keys / WASD move, Shift sprints, Z passes, X or Space shoots,
// P pauses, M mutes, R restarts, Enter confirms. A mouse click on the pitch
// passes towards that spot (or shoots when the click is inside the
// attacking goal mouth's neighbourhood — actually: click always passes
// towards the spot; aiming a shot is done with the keys).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let actions = 0;
  let click = null; // {x, y} in logical pitch coordinates, consumed once
  let sprint = false;

  function keyOf(e) {
    return e.code;
  }

  function onKeyDown(e) {
    const code = keyOf(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    down.add(code);
    pressed.add(code);
    if (code === 'Enter' || code === 'Space') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyM') actions |= ACTION_MUTE;
    if (code === 'KeyR') actions |= ACTION_RESTART;
  }

  function onKeyUp(e) {
    down.delete(keyOf(e));
  }

  function onBlur() {
    down.clear();
  }

  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onMouseDown(e) {
    if (e.button !== 0) return;
    click = toLogical(e);
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    /** Movement vector, normalised, from the keys held down. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of down) {
        const v = MOVE_KEYS[code];
        if (v) { x += v[0]; y += v[1]; }
      }
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return { x, y };
    },
    isSprinting() {
      return down.has('ShiftLeft') || down.has('ShiftRight');
    },
    /** True only on the frame the key went down. */
    passEdge() {
      return pressed.has('KeyZ');
    },
    shootEdge() {
      return pressed.has('KeyX');
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    /** The last click on the pitch, or null; consumed by reading. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    /** Clear per-frame edge state; called once per frame by the loop. */
    endFrame() {
      pressed.clear();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
